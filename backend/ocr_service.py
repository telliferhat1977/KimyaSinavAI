"""
PaddleOCR Backend Service

A standalone Python HTTP server that wraps PaddleOCR for PDF processing.
Communicates with the TypeScript frontend via JSON over HTTP.

Usage:
    python backend/ocr_service.py [--port PORT] [--dpi DPI]

Endpoints:
    POST /ocr
        Body: { "file_path": "/path/to/pdf", "pages": [1,2,3], "dpi": 300 }
        Response: {
            "pages": [
                {
                    "page": 1,
                    "text": "...",
                    "confidence": 0.95,
                    "blocks": [...],
                    "image_base64": "...",
                    "questions": [...],  # Grouped questions
                    "grouped_blocks": [...],  # Blocks with group info
                    "review_required": bool  # Low confidence flag
                }
            ]
        }

    POST /ocr-pdf-single-page
        Body: { "pdf_base64": "...", "page": 1 }
        Response: Single page OCR result for lazy loading.

    POST /ocr-pdf-single-page-region
        Body: { "pdf_base64": "...", "page": 1, "bbox": [x1, y1, x2, y2] }
        Response: High-DPI OCR for cropped region only.

    POST /ocr-layout-fast
        Body: { "pdf_base64": "...", "page": 1 }
        Response: Fast low-DPI layout detection (no full OCR text).

    GET /health
        Response: { "status": "ok", "paddleocr_available": true }
"""

import argparse
import base64
import json
import os
import re
import shutil
import sys
import tempfile
import time
import traceback
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from typing import TYPE_CHECKING, Optional, List, Dict, Any

# Import block classifier
from ocr_block_classifier import (
    classify_block,
    extract_question_number,
    extract_sub_question_letter,
    detect_question_type,
)

# Try to import PaddleOCR - auto-install if missing
try:
    from paddleocr import PaddleOCR
    PADDLEOCR_AVAILABLE = True
except ImportError:
    PADDLEOCR_AVAILABLE = False
    PaddleOCR = None

try:
    import fitz  # PyMuPDF
    PYMUPDF_AVAILABLE = True
except ImportError:
    PYMUPDF_AVAILABLE = False
    fitz = None

# Try to import OpenCV for preprocessing
try:
    import cv2
    import numpy as np
    OPENCV_AVAILABLE = True
except ImportError:
    OPENCV_AVAILABLE = False
    cv2 = None
    np = None

if TYPE_CHECKING:
    from paddleocr import PaddleOCR


# ============================================================
# Global OCR instance (lazy init)
# ============================================================
_ocr_instance: Optional[object] = None
_config_dpi: int = 300  # Default configurable DPI

# DPI constants for different use cases
HIGH_DPI = 600  # For regional OCR
LOW_DPI = 150   # For fast layout detection


def get_ocr():
    """Get or create the global PaddleOCR instance."""
    global _ocr_instance
    if _ocr_instance is None:
        if not PADDLEOCR_AVAILABLE:
            raise RuntimeError(
                "PaddleOCR is not installed. Run: pip install paddlepaddle paddleocr"
            )
        # Initialize with Turkish language support using PaddleOCR 2.x API
        _ocr_instance = PaddleOCR(lang="tr")
    return _ocr_instance


# ============================================================
# Image Preprocessing (for OCR only)
# ============================================================

def preprocess_image_for_ocr(image_path: str) -> str:
    """
    Apply preprocessing to improve OCR quality.
    Returns path to preprocessed image (temporary file).
    """
    if not OPENCV_AVAILABLE:
        return image_path
    
    img = cv2.imread(image_path, cv2.IMREAD_COLOR)
    if img is None:
        return image_path
    
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.fastNlMeansDenoising(gray, h=30, templateWindowSize=7, searchWindowSize=21)
    thresh = cv2.adaptiveThreshold(
        denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
    )
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    processed = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)
    
    fd, tmp_path = tempfile.mkstemp(suffix='.png')
    os.close(fd)
    cv2.imwrite(tmp_path, processed)
    
    return tmp_path


# ============================================================
# Turkish OCR Post-Processing
# ============================================================

def fix_turkish_characters(text: str) -> str:
    """
    Apply post-processing fixes for common Turkish OCR character errors.
    PaddleOCR with lang='tr' should handle most cases, but these are fallback corrections.
    """
    if not text:
        return text
    
    # Fix "igin" -> "için" (g -> ç after i when word ends with -in)
    text = re.sub(r'(\bi)gin\b', r'\1çin', text)
    
    # Fix "iginde" -> "içinde"
    text = re.sub(r'(\bi)ginde\b', r'\1çinde', text)
    
    # Fix "gerekgelendirerek" / "gerekcelendirerek" -> "gerekçelendirerek"
    text = re.sub(r'\bgerekg(e|ü)lendirerek\b', r'gerekçelendirerek', text, flags=re.IGNORECASE)
    text = re.sub(r'\bgerekcelendirerek\b', r'gerekçelendirerek', text, flags=re.IGNORECASE)
    
    # Fix "ozelligini" -> "özelliğini"
    text = re.sub(r'ozellik( i| İ|ini)\b', r'özelliğ\1', text, flags=re.IGNORECASE)
    text = re.sub(r'ozelligini\b', r'özelliğini', text, flags=re.IGNORECASE)
    text = re.sub(r'4 özelligini', r'4 özelliğini', text, flags=re.IGNORECASE)
    
    # Fix "kag" -> "kaç" (k-a-ç misread as k-a-g)
    text = re.sub(r'\bkag(\s|$)', r'kaç\1', text)
    
    return text


# ============================================================
# Block Classification (A1)
# ============================================================

def group_into_questions_with_ids(enriched_blocks: List[Dict]) -> List[Dict]:
    """
    Group blocks into questions with group_id assignment.
    Assigns group_id to each block for visualization linking.
    Returns questions list and modifies enriched_blocks in-place with group_id.
    """
    questions = []
    current_question = None
    
    for block in enriched_blocks:
        block_tip = block.get('tip', 'belirsiz')
        
        # Skip header and footer blocks - they should not be part of any question
        if block_tip in ('header', 'footer'):
            continue
        
        text = block['text'].strip()
        main_num = extract_question_number(text)
        sub_letter = extract_sub_question_letter(text)
        
        if main_num is not None:
            # This is a main question start
            if current_question is not None:
                questions.append(current_question)
            
            current_question = {
                'soru_no': str(main_num),
                'govde': text,
                'tip': 'belirsiz',  # Will be set after type detection
                'alt_sorular': [],
                'bbox_referanslari': [block['bbox']],
                'sayfa': 1,
                'review_gerekli': False,  # Will be set if low confidence blocks
            }
            # Assign group_id to this block
            block['group_id'] = len(questions)
        elif sub_letter is not None and current_question is not None:
            # This is a sub-question
            current_question['alt_sorular'].append({
                'harf': sub_letter,
                'metin': text,
            })
            current_question['bbox_referanslari'].append(block['bbox'])
            # Assign group_id to this block
            block['group_id'] = len(questions)
        elif current_question is not None:
            # Additional text for current question (continuation)
            current_question['govde'] += '\n' + text
            # Also add the bbox for continuation blocks to maintain consistency
            current_question['bbox_referanslari'].append(block['bbox'])
            # Assign group_id to this block
            block['group_id'] = len(questions)
    
    if current_question is not None:
        questions.append(current_question)
    
    # Detect question types (A3)
    for q in questions:
        q['tip'] = detect_question_type(q['govde'])
        
        # Check for low confidence blocks (A4)
        for bbox in q['bbox_referanslari']:
            for block in enriched_blocks:
                if block['bbox'] == bbox and block['confidence'] < 0.75:
                    q['review_gerekli'] = True
                    break
    
    return questions


def classify_and_enrich_blocks(
    blocks: List[Dict],
    image_height: int,
    image_width: int,
) -> tuple[List[Dict], List[Dict]]:
    """
    Classify blocks and group them into questions.
    Returns (enriched_blocks, grouped_questions, visual_labels).
    """
    # First pass: classify individual blocks
    enriched_blocks = []
    visual_labels = []  # Separate collection for gorsel_etiket blocks
    
    for i, block in enumerate(blocks):
        # Apply Turkish character fix to each block text
        fixed_text = fix_turkish_characters(block['text'])
        
        block_type = classify_block(fixed_text, block['bbox'], image_height)
        enriched_block = {
            **block,
            'text': fixed_text,  # Use the fixed text
            'tip': block_type,
            'block_index': i,
        }
        enriched_blocks.append(enriched_block)
        
        # Collect visual labels separately so they don't get lost
        if block_type == 'gorsel_etiket':
            visual_labels.append({
                'text': fixed_text,
                'bbox': block['bbox'],
                'confidence': block['confidence'],
            })
    
    # Second pass: group into questions with group_id
    questions = group_into_questions_with_ids(enriched_blocks)
    
    return enriched_blocks, questions, visual_labels


def group_into_questions(enriched_blocks: List[Dict]) -> List[Dict]:
    """
    Group blocks into questions with their sub-questions.
    Excludes header and footer blocks from grouping.
    
    Rules:
    - A) Main question pattern: ^\\d+[\\.\\)]\\s+
    - B) Sub-question pattern: ^[a-z][\\.\\)]\\s+
    - Exclude blocks with tip='header' or tip='footer'
    """
    questions = []
    current_question = None
    
    for block in enriched_blocks:
        block_tip = block.get('tip', 'belirsiz')
        
        # Skip header and footer blocks - they should not be part of any question
        if block_tip in ('header', 'footer'):
            continue
        
        text = block['text'].strip()
        main_num = extract_question_number(text)
        sub_letter = extract_sub_question_letter(text)
        
        if main_num is not None:
            # This is a main question start
            if current_question is not None:
                questions.append(current_question)
            
            current_question = {
                'soru_no': str(main_num),
                'govde': text,
                'tip': 'belirsiz',  # Will be set after type detection
                'alt_sorular': [],
                'bbox_referanslari': [block['bbox']],
                'sayfa': 1,
                'review_gerekli': False,  # Will be set if low confidence blocks
            }
        elif sub_letter is not None and current_question is not None:
            # This is a sub-question
            current_question['alt_sorular'].append({
                'harf': sub_letter,
                'metin': text,
            })
            current_question['bbox_referanslari'].append(block['bbox'])
        elif current_question is not None:
            # Additional text for current question (continuation)
            current_question['govde'] += '\n' + text
            # Also add the bbox for continuation blocks to maintain consistency
            current_question['bbox_referanslari'].append(block['bbox'])
    
    if current_question is not None:
        questions.append(current_question)
    
    # Detect question types (A3)
    for q in questions:
        q['tip'] = detect_question_type(q['govde'])
        
        # Check for low confidence blocks (A4)
        for bbox in q['bbox_referanslari']:
            for block in enriched_blocks:
                if block['bbox'] == bbox and block['confidence'] < 0.75:
                    q['review_gerekli'] = True
                    break
    
    return questions


# ============================================================
# Regional OCR (B2)
# ============================================================

def ocr_region_from_image(image_path: str, bbox: List[float]) -> Dict[str, Any]:
    """
    Perform OCR on a specific region of an image.
    bbox: [x1, y1, x2, y2] in image coordinates.
    """
    ocr = get_ocr()
    
    # Read image and crop region
    if not OPENCV_AVAILABLE:
        # Fallback: just do full OCR
        result = ocr.ocr(image_path)
    else:
        img = cv2.imread(image_path)
        if img is None:
            return {'text': '', 'confidence': 0.0, 'blocks': []}
        
        x1, y1, x2, y2 = [int(v) for v in bbox]
        cropped = img[y1:y2, x1:x2]
        
        fd, tmp_path = tempfile.mkstemp(suffix='.png')
        os.close(fd)
        cv2.imwrite(tmp_path, cropped)
        
        result = ocr.ocr(tmp_path)
        os.remove(tmp_path)
    
    # Process result
    if result is None or (isinstance(result, list) and len(result) == 0):
        return {'text': '(boş bölge)', 'confidence': 0.0, 'blocks': []}
    
    result_page = result[0] if isinstance(result, list) else result
    blocks = []
    all_texts = []
    confidences = []
    
    for line in result_page:
        if isinstance(line, (list, tuple)) and len(line) >= 2:
            poly = line[0] if len(line) > 0 else []
            text_conf = line[1] if len(line) > 1 else ('', 0.0)
            
            if isinstance(text_conf, (list, tuple)) and len(text_conf) >= 2:
                text = fix_turkish_characters(text_conf[0])
                conf = float(text_conf[1])
            else:
                text = ''
                conf = 0.0
        else:
            continue
        
        blocks.append({
            'text': text,
            'confidence': round(conf, 4),
            'bbox': [0, 0, 0, 0],  # Relative to cropped region
        })
        all_texts.append(text)
        confidences.append(conf)
    
    overall_conf = sum(confidences) / len(confidences) if confidences else 0.0
    
    return {
        'text': '\n'.join(all_texts),
        'confidence': round(overall_conf, 4),
        'blocks': blocks,
    }


# ============================================================
# PDF Processing
# ============================================================

def pdf_page_to_image(pdf_path: str, page_number: int, dpi: int = 300) -> Optional[tuple]:
    """
    Convert a PDF page to a temporary PNG image at specified DPI.
    Returns: (temp_image_path, width, height, dpi, png_size_kb) or None on failure.
    """
    if not PYMUPDF_AVAILABLE:
        raise RuntimeError("PyMuPDF is not installed. Run: pip install PyMuPDF")

    doc = fitz.open(pdf_path)
    try:
        if page_number < 1 or page_number > doc.page_count:
            return None

        page = doc[page_number - 1]
        zoom = dpi / 72.0
        mat = fitz.Matrix(zoom, zoom)
        pix = page.get_pixmap(matrix=mat, alpha=False)

        width = pix.width
        height = pix.height

        fd, tmp_path = tempfile.mkstemp(suffix='.png')
        os.close(fd)
        pix.save(tmp_path)
        
        png_size_kb = os.path.getsize(tmp_path) / 1024
        
        return (tmp_path, width, height, dpi, png_size_kb)
    finally:
        doc.close()


def process_pdf_page(
    pdf_path: str,
    page_number: int,
    dpi: int = 300,
) -> dict:
    """
    Process a single PDF page with PaddleOCR.
    Returns dict with page, text, confidence, blocks, questions, grouped_blocks.
    """
    ocr = get_ocr()

    result_tuple = pdf_page_to_image(pdf_path, page_number, dpi)
    if result_tuple is None:
        return {
            "page": page_number,
            "text": "",
            "confidence": 0.0,
            "blocks": [],
            "questions": [],
            "grouped_blocks": [],
            "image_base64": None,
            "review_required": False,
            "debug": {
                "page": page_number,
                "render_dpi": dpi,
                "image_width": 0,
                "image_height": 0,
                "png_size_kb": 0,
                "ocr_time_ms": 0,
                "detected_blocks": 0,
            },
        }

    img_path, width, height, used_dpi, png_size_kb = result_tuple

    try:
        ocr_start = time.time()
        preprocessed_path = preprocess_image_for_ocr(img_path)
        ocr_result = ocr.ocr(preprocessed_path)
        ocr_time_ms = int((time.time() - ocr_start) * 1000)
        
        if preprocessed_path != img_path:
            try:
                os.remove(preprocessed_path)
            except OSError:
                pass
        
        if ocr_result is None or (isinstance(ocr_result, list) and len(ocr_result) == 0):
            with open(img_path, 'rb') as f:
                img_base64 = base64.b64encode(f.read()).decode('utf-8')
            
            return {
                "page": page_number,
                "text": "(boş sayfa)",
                "confidence": 0.0,
                "blocks": [],
                "questions": [],
                "grouped_blocks": [],
                "image_base64": img_base64,
                "review_required": False,
                "debug": {
                    "page": page_number,
                    "render_dpi": used_dpi,
                    "image_width": width,
                    "image_height": height,
                    "png_size_kb": round(png_size_kb, 2),
                    "ocr_time_ms": ocr_time_ms,
                    "detected_blocks": 0,
                },
            }
        
        result_page = ocr_result[0] if isinstance(ocr_result, list) else ocr_result
        
        if not result_page:
            with open(img_path, 'rb') as f:
                img_base64 = base64.b64encode(f.read()).decode('utf-8')
            
            return {
                "page": page_number,
                "text": "(boş sayfa)",
                "confidence": 0.0,
                "blocks": [],
                "questions": [],
                "grouped_blocks": [],
                "image_base64": img_base64,
                "review_required": False,
                "debug": {
                    "page": page_number,
                    "render_dpi": used_dpi,
                    "image_width": width,
                    "image_height": height,
                    "png_size_kb": round(png_size_kb, 2),
                    "ocr_time_ms": ocr_time_ms,
                    "detected_blocks": 0,
                },
            }
        
        with open(img_path, 'rb') as f:
            img_base64 = base64.b64encode(f.read()).decode('utf-8')
        
        blocks = []
        all_texts = []
        confidences = []
        
        for line in result_page:
            if isinstance(line, (list, tuple)) and len(line) >= 2:
                poly = line[0] if len(line) > 0 else []
                text_conf = line[1] if len(line) > 1 else ('', 0.0)
                
                if isinstance(text_conf, (list, tuple)) and len(text_conf) >= 2:
                    text = text_conf[0]
                    conf = float(text_conf[1])
                else:
                    text = ''
                    conf = 0.0
            elif isinstance(line, dict):
                text = line.get('text', '')
                conf = float(line.get('confidence', 0.0))
                poly = line.get('bbox', [])
            else:
                continue
            
            x1, y1, x2, y2 = 0, 0, 0, 0
            if poly and len(poly) >= 2:
                if isinstance(poly[0], (list, tuple)):
                    x_coords = [p[0] for p in poly if isinstance(p, (list, tuple)) and len(p) >= 2]
                    y_coords = [p[1] for p in poly if isinstance(p, (list, tuple)) and len(p) >= 2]
                else:
                    x_coords = poly[0::2]
                    y_coords = poly[1::2]
                
                if x_coords and y_coords:
                    x1, y1 = min(x_coords), min(y_coords)
                    x2, y2 = max(x_coords), max(y_coords)
            
            blocks.append({
                "text": text,
                "confidence": round(conf, 4),
                "bbox": [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
            })
            all_texts.append(text)
            confidences.append(conf)
        
        overall_conf = sum(confidences) / len(confidences) if confidences else 0.0
        full_text = "\n".join(all_texts)
        
        # A1+A2+A3: Classify and group blocks
        enriched_blocks, questions, visual_labels = classify_and_enrich_blocks(blocks, height, width)
        
        # Apply Turkish character fix to all_texts for full_text
        full_text = fix_turkish_characters(full_text)
        
        # A4: Check for review-required (low confidence blocks)
        review_required = any(
            b['confidence'] < 0.75 and b['tip'] not in ('header', 'footer')
            for b in enriched_blocks
        )
        
        return {
            "page": page_number,
            "text": full_text,
            "confidence": round(overall_conf, 4),
            "blocks": enriched_blocks,
            "questions": questions,
            "grouped_blocks": enriched_blocks,
            "gorsel_etiketler": visual_labels,  # B5: Add visual labels separately
            "image_base64": img_base64,
            "review_required": review_required,
            "debug": {
                "page": page_number,
                "render_dpi": used_dpi,
                "image_width": width,
                "image_height": height,
                "png_size_kb": round(png_size_kb, 2),
                "ocr_time_ms": ocr_time_ms,
                "detected_blocks": len(blocks),
            },
        }
    finally:
        try:
            os.remove(img_path)
        except OSError:
            pass


# ============================================================
# HTTP Server
# ============================================================

# Track prefetch status
prefetch_status = {
    'pending_count': 0,
    'prefetch_pages': set(),  # Pages in prefetch queue
}

class OcrRequestHandler(BaseHTTPRequestHandler):
    """HTTP request handler for the OCR service."""

    def _send_json(self, data: dict, status: int = 200):
        """Send a JSON response."""
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))

    def do_OPTIONS(self):
        """Handle CORS preflight."""
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        """Handle GET requests."""
        if self.path == '/health':
            self._send_json({
                "status": "ok",
                "paddleocr_available": PADDLEOCR_AVAILABLE,
                "pymupdf_available": PYMUPDF_AVAILABLE,
                "opencv_available": OPENCV_AVAILABLE,
                "python_version": sys.version,
                "default_dpi": _config_dpi,
                "prefetch_pending": prefetch_status['pending_count'],
            })
        else:
            self._send_json({"error": "Not found"}, 404)

    def do_POST(self):
        """Handle POST requests."""
        if self.path == '/ocr-pdf-base64':
            self._handle_ocr_pdf_base64()
            return

        if self.path == '/ocr-pdf-single-page':
            self._handle_ocr_single_page()
            return

        if self.path == '/ocr-pdf-single-page-region':
            self._handle_ocr_region()
            return

        if self.path == '/ocr-layout-fast':
            self._handle_ocr_layout_fast()
            return

        if self.path != '/ocr':
            self._send_json({"error": "Not found"}, 404)
            return

        content_length = int(self.headers.get('Content-Length', 0))
        if content_length == 0:
            self._send_json({"error": "Empty request body"}, 400)
            return

        body = self.rfile.read(content_length)
        try:
            request = json.loads(body)
        except json.JSONDecodeError:
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        file_path = request.get('file_path', '')
        pages = request.get('pages', [])
        dpi = request.get('dpi', _config_dpi)

        if not file_path:
            self._send_json({"error": "Missing 'file_path' in request"}, 400)
            return

        if not os.path.isfile(file_path):
            self._send_json({"error": f"File not found: {file_path}"}, 400)
            return

        if not pages:
            try:
                doc = fitz.open(file_path)
                pages = list(range(1, doc.page_count + 1))
                doc.close()
            except Exception:
                self._send_json({"error": "Could not determine page count"}, 400)
                return

        try:
            results = []
            for page_num in pages:
                try:
                    page_result = process_pdf_page(file_path, page_num, dpi)
                    debug = page_result.get('debug', {})
                    print(f"\n=== Page {debug.get('page', page_num)} ===")
                    print(f"Render DPI: {debug.get('render_dpi', dpi)}")
                    print(f"Image Width: {debug.get('image_width', 0)}")
                    print(f"Image Height: {debug.get('image_height', 0)}")
                    print(f"PNG Size: {debug.get('png_size_kb', 0)} KB")
                    print(f"OCR Time: {debug.get('ocr_time_ms', 0)} ms")
                    print(f"Detected Blocks: {debug.get('detected_blocks', 0)}")
                    results.append(page_result)
                except Exception:
                    traceback.print_exc()
                    raise

            self._send_json({
                "pages": results,
                "total_pages": len(results),
            })
        except Exception as e:
            self._send_json({
                "error": str(e),
                "traceback": traceback.format_exc(),
            }, 500)

    def _handle_ocr_pdf_base64(self):
        """Handle PDF uploaded as base64 JSON."""
        content_length = int(self.headers.get('Content-Length', 0))
        if content_length == 0:
            self._send_json({"error": "Empty request body"}, 400)
            return

        try:
            body = self.rfile.read(content_length)
            request = json.loads(body)
        except (json.JSONDecodeError, Exception):
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        pdf_base64 = request.get('pdf_base64', '')
        pages = request.get('pages', [])
        dpi = request.get('dpi', _config_dpi)

        if not pdf_base64:
            self._send_json({"error": "Missing 'pdf_base64' in request"}, 400)
            return

        tmp_path = None
        try:
            pdf_bytes = base64.b64decode(pdf_base64)
            fd, tmp_path = tempfile.mkstemp(suffix='.pdf')
            os.close(fd)
            with open(tmp_path, 'wb') as f:
                f.write(pdf_bytes)

            if not pages:
                try:
                    doc = fitz.open(tmp_path)
                    pages = list(range(1, doc.page_count + 1))
                    doc.close()
                except Exception:
                    self._send_json({"error": "Could not determine page count"}, 400)
                    return

            results = []
            for page_num in pages:
                try:
                    page_result = process_pdf_page(tmp_path, page_num, dpi)
                    debug = page_result.get('debug', {})
                    print(f"\n=== Page {debug.get('page', page_num)} ===")
                    print(f"Render DPI: {debug.get('render_dpi', dpi)}")
                    print(f"Image Width: {debug.get('image_width', 0)}")
                    print(f"Image Height: {debug.get('image_height', 0)}")
                    print(f"PNG Size: {debug.get('png_size_kb', 0)} KB")
                    print(f"OCR Time: {debug.get('ocr_time_ms', 0)} ms")
                    print(f"Detected Blocks: {debug.get('detected_blocks', 0)}")
                    results.append(page_result)
                except Exception:
                    traceback.print_exc()
                    raise

            self._send_json({
                "pages": results,
                "total_pages": len(results),
            })
        except Exception as e:
            self._send_json({
                "error": str(e),
                "traceback": traceback.format_exc(),
            }, 500)
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    def _handle_ocr_single_page(self):
        """Handle single page OCR processing for lazy loading."""
        content_length = int(self.headers.get('Content-Length', 0))
        if content_length == 0:
            self._send_json({"error": "Empty request body"}, 400)
            return

        try:
            body = self.rfile.read(content_length)
            request = json.loads(body)
        except (json.JSONDecodeError, Exception):
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        pdf_base64 = request.get('pdf_base64', '')
        page_number = request.get('page', 0)
        dpi = request.get('dpi', _config_dpi)

        if not pdf_base64:
            self._send_json({"error": "Missing 'pdf_base64' in request"}, 400)
            return

        if not page_number or page_number < 1:
            self._send_json({"error": "Missing or invalid 'page' in request"}, 400)
            return

        tmp_path = None
        try:
            pdf_bytes = base64.b64decode(pdf_base64)
            fd, tmp_path = tempfile.mkstemp(suffix='.pdf')
            os.close(fd)
            with open(tmp_path, 'wb') as f:
                f.write(pdf_bytes)

            page_result = process_pdf_page(tmp_path, page_number, dpi)
            
            debug = page_result.get('debug', {})
            print(f"\n=== Page {debug.get('page', page_number)} (lazy load, DPI={dpi}) ===")
            print(f"Render DPI: {debug.get('render_dpi', dpi)}")
            print(f"Image Width: {debug.get('image_width', 0)}")
            print(f"Image Height: {debug.get('image_height', 0)}")
            print(f"PNG Size: {debug.get('png_size_kb', 0)} KB")
            print(f"OCR Time: {debug.get('ocr_time_ms', 0)} ms")
            print(f"Detected Blocks: {debug.get('detected_blocks', 0)}")

            self._send_json(page_result)
        except Exception as e:
            self._send_json({
                "error": str(e),
                "traceback": traceback.format_exc(),
            }, 500)
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    def _handle_ocr_region(self):
        """Handle regional OCR for crop-then-OCR approach."""
        content_length = int(self.headers.get('Content-Length', 0))
        if content_length == 0:
            self._send_json({"error": "Empty request body"}, 400)
            return

        try:
            body = self.rfile.read(content_length)
            request = json.loads(body)
        except (json.JSONDecodeError, Exception):
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        pdf_base64 = request.get('pdf_base64', '')
        page_number = request.get('page', 0)
        bbox = request.get('bbox', [])

        if not pdf_base64:
            self._send_json({"error": "Missing 'pdf_base64' in request"}, 400)
            return

        if not page_number or page_number < 1:
            self._send_json({"error": "Missing or invalid 'page' in request"}, 400)
            return

        if not bbox or len(bbox) != 4:
            self._send_json({"error": "Missing or invalid 'bbox' in request (need [x1,y1,x2,y2])"}, 400)
            return

        tmp_path = None
        try:
            pdf_bytes = base64.b64decode(pdf_base64)
            fd, tmp_path = tempfile.mkstemp(suffix='.pdf')
            os.close(fd)
            with open(tmp_path, 'wb') as f:
                f.write(pdf_bytes)

            # Get image at HIGH DPI for regional OCR
            result_tuple = pdf_page_to_image(tmp_path, page_number, HIGH_DPI)
            if result_tuple is None:
                self._send_json({"error": "Could not render page"}, 500)
                return

            img_path, width, height, dpi, png_size_kb = result_tuple

            # Perform OCR on region only
            region_result = ocr_region_from_image(img_path, bbox)

            os.remove(img_path)

            print(f"\n=== Regional OCR (Page {page_number}, HIGH DPI={HIGH_DPI}) ===")
            print(f"Region bbox: {bbox}")

            self._send_json({
                "page": page_number,
                "region_bbox": bbox,
                "text": region_result['text'],
                "confidence": region_result['confidence'],
                "blocks": region_result['blocks'],
                "debug": {
                    "render_dpi": dpi,
                    "region_only": True,
                },
            })
        except Exception as e:
            self._send_json({
                "error": str(e),
                "traceback": traceback.format_exc(),
            }, 500)
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    def _handle_ocr_layout_fast(self):
        """Handle fast low-DPI layout detection (no full OCR, just bounding boxes)."""
        content_length = int(self.headers.get('Content-Length', 0))
        if content_length == 0:
            self._send_json({"error": "Empty request body"}, 400)
            return

        try:
            body = self.rfile.read(content_length)
            request = json.loads(body)
        except (json.JSONDecodeError, Exception):
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        pdf_base64 = request.get('pdf_base64', '')
        page_number = request.get('page', 0)

        if not pdf_base64:
            self._send_json({"error": "Missing 'pdf_base64' in request"}, 400)
            return

        if not page_number or page_number < 1:
            self._send_json({"error": "Missing or invalid 'page' in request"}, 400)
            return

        tmp_path = None
        try:
            pdf_bytes = base64.b64decode(pdf_base64)
            fd, tmp_path = tempfile.mkstemp(suffix='.pdf')
            os.close(fd)
            with open(tmp_path, 'wb') as f:
                f.write(pdf_bytes)

            # Render at LOW DPI for fast layout detection
            result_tuple = pdf_page_to_image(tmp_path, page_number, LOW_DPI)
            if result_tuple is None:
                self._send_json({"error": "Could not render page"}, 500)
                return

            img_path, width, height, dpi, png_size_kb = result_tuple

            # Just get layout info (bounding boxes) without full OCR
            ocr = get_ocr()
            ocr_result = ocr.ocr(img_path)

            os.remove(img_path)

            # Extract blocks but with low-confidence markers
            blocks = []
            all_texts = []

            if ocr_result and len(ocr_result) > 0:
                result_page = ocr_result[0] if isinstance(ocr_result, list) else ocr_result
                for line in result_page:
                    if isinstance(line, (list, tuple)) and len(line) >= 2:
                        poly = line[0] if len(line) > 0 else []
                        text_conf = line[1] if len(line) > 1 else ('', 0.0)
                        
                        if isinstance(text_conf, (list, tuple)) and len(text_conf) >= 2:
                            text = text_conf[0]
                            conf = float(text_conf[1])
                        else:
                            text = ''
                            conf = 0.0
                        
                        x1, y1, x2, y2 = 0, 0, 0, 0
                        if poly and len(poly) >= 2:
                            if isinstance(poly[0], (list, tuple)):
                                x_coords = [p[0] for p in poly if isinstance(p, (list, tuple)) and len(p) >= 2]
                                y_coords = [p[1] for p in poly if isinstance(p, (list, tuple)) and len(p) >= 2]
                            else:
                                x_coords = poly[0::2]
                                y_coords = poly[1::2]
                            
                            if x_coords and y_coords:
                                x1, y1 = min(x_coords), min(y_coords)
                                x2, y2 = max(x_coords), max(y_coords)
                        
                        blocks.append({
                            "text": text,
                            "confidence": round(conf, 4),
                            "bbox": [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
                            "tip": classify_block(text, [x1, y1, x2, y2], height),
                        })
                        all_texts.append(text)

            print(f"\n=== Fast Layout (Page {page_number}, DPI={LOW_DPI}) ===")
            print(f"Detected {len(blocks)} blocks (layout-only)")

            self._send_json({
                "page": page_number,
                "text": "\n".join(all_texts),
                "confidence": 0.5,
                "blocks": blocks,
                "layout_only": True,
                "debug": {
                    "page": page_number,
                    "render_dpi": dpi,
                    "image_width": width,
                    "image_height": height,
                    "fast_layout": True,
                },
            })
        except Exception as e:
            self._send_json({
                "error": str(e),
                "traceback": traceback.format_exc(),
            }, 500)
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    def log_message(self, format, *args):
        """Suppress default logging."""
        pass


def main():
    global _config_dpi
    
    parser = argparse.ArgumentParser(description='PaddleOCR HTTP Service')
    parser.add_argument('--port', type=int, default=8765,
                      help='Port to listen on (default: 8765)')
    parser.add_argument('--host', type=str, default='127.0.0.1',
                      help='Host to bind to (default: 127.0.0.1)')
    parser.add_argument('--dpi', type=int, default=300,
                      help='Default DPI for OCR (default: 300)')
    args = parser.parse_args()

    _config_dpi = args.dpi

    if not PADDLEOCR_AVAILABLE:
        print("ERROR: PaddleOCR is not installed.")
        print("Installing required packages...")
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", 
                           str(Path(__file__).parent / "requirements_paddleocr_2.txt")])
        print("Installation complete. Please restart the service.")
        sys.exit(1)

    if not PYMUPDF_AVAILABLE:
        print("ERROR: PyMuPDF is not installed.")
        print("Installing...")
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install", "PyMuPDF"])
        print("Installation complete. Please restart the service.")
        sys.exit(1)

    server = HTTPServer((args.host, args.port), OcrRequestHandler)
    print(f"PaddleOCR Service running on http://{args.host}:{args.port}")
    print(f"Health check: http://{args.host}:{args.port}/health")
    print(f"Default DPI: {_config_dpi}")
    print("Press Ctrl+C to stop.")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
        server.shutdown()


if __name__ == '__main__':
    main()