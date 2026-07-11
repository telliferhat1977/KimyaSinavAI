#!/usr/bin/env python3
"""
B1+B2: DPI Performance Comparison Test on Real PDF
Measures real OCR time at 600 DPI vs 300 DPI on the H2O PDF page with Cr elementi question.
Also tests A2 grouping logic on real OCR output.
"""

import fitz  # PyMuPDF
import tempfile
import os
import re
import time
import json
import cv2
import numpy as np
from paddleocr import PaddleOCR

# Real PDF path - find dynamically to handle special characters
import pathlib
# Find the H2O PDF file
_h2o_pdfs = [f for f in pathlib.Path('.').glob('*.pdf') if 'H2O' in f.name and 'kimya' in f.name.lower()]
REAL_PDF_PATH = str(_h2o_pdfs[0]) if _h2o_pdfs else None


def find_cr_question_page(pdf_path):
    """Find which page contains the Cr elementi question."""
    doc = fitz.open(pdf_path)
    
    for page_num in range(doc.page_count):
        page = doc[page_num]
        text = page.get_text()
        if 'cr' in text.lower() and 'element' in text.lower():
            doc.close()
            return page_num + 1  # 1-indexed
        # Also check for "24Cr" pattern
        if '24cr' in text.lower():
            doc.close()
            return page_num + 1
    
    doc.close()
    return 1  # Default to first page


def run_ocr_test(pdf_path, page_number, dpi, ocr):
    """Run OCR on PDF page and return timing info (always fresh, no cache)."""
    doc = fitz.open(pdf_path)
    page = doc[page_number - 1]  # 1-indexed to 0-indexed
    zoom = dpi / 72.0
    mat = fitz.Matrix(zoom, zoom)
    
    # Render page to image (fresh render, no cache)
    pix = page.get_pixmap(matrix=mat, alpha=False)
    img_path = tempfile.mktemp(suffix='.png')
    pix.save(img_path)
    doc.close()
    
    # Get image dimensions
    img = cv2.imread(img_path)
    height, width = img.shape[:2]
    
    # Run OCR and measure time
    start = time.time()
    result = ocr.ocr(img_path)
    ocr_time_ms = int((time.time() - start) * 1000)
    
    # Extract blocks
    blocks = []
    if result and len(result) > 0:
        result_page = result[0] if isinstance(result, list) else result
        for line in result_page:
            if isinstance(line, (list, tuple)) and len(line) >= 2:
                poly = line[0] if len(line) > 0 else []
                text_conf = line[1] if len(line) > 1 else ('', 0.0)
                
                if isinstance(text_conf, (list, tuple)) and len(text_conf) >= 2:
                    text = text_conf[0]
                    conf = float(text_conf[1])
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
    
    # Cleanup
    os.remove(img_path)
    
    return {
        "page": page_number,
        "dpi": dpi,
        "ocr_time_ms": ocr_time_ms,
        "blocks": blocks,
        "image_width": width,
        "image_height": height,
    }


def fix_turkish_characters(text: str) -> str:
    """
    Apply post-processing fixes for common Turkish OCR character errors.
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
    text = re.sub(r'ozelligini\b', r'özelliğini', text, flags=re.IGNORECASE)
    text = re.sub(r'4 özelligini', r'4 özelliğini', text, flags=re.IGNORECASE)
    
    # Fix "kag" -> "kaç" (k-a-ç misread as k-a-g)
    text = re.sub(r'\bkag(\s|$)', r'kaç\1', text)
    
    return text


def detect_question_type_enhanced(govde, alt_sorular):
    """Enhanced question type detection - considers sub-questions as open-ended."""
    # If question has sub-questions (a/b/c), it's open-ended
    if alt_sorular and len(alt_sorular) > 0:
        return 'acik_uclu'
    
    # Check for keywords indicating open-ended
    govde_lower = govde.lower()
    if any(kw in govde_lower for kw in ['gerekçelendirerek', 'yaziniz', 'cevabiniz', 'aciklayiniz']):
        return 'acik_uclu'
    
    return 'belirsiz'


def test_grouping_logic(blocks, image_height):
    """Test A2 grouping logic with real OCR output."""
    import sys
    sys.path.insert(0, 'backend')
    from ocr_block_classifier import (
        classify_block,
        extract_question_number,
        extract_sub_question_letter,
        detect_question_type,
    )
    
    # Enrich blocks
    enriched_blocks = []
    visual_labels = []
    for i, block in enumerate(blocks):
        # Apply Turkish character fix
        fixed_text = fix_turkish_characters(block['text'])
        block_type = classify_block(fixed_text, block['bbox'], image_height)
        enriched_blocks.append({
            **block,
            'text': fixed_text,
            'tip': block_type,
            'block_index': i,
        })
        # Collect visual labels
        if block_type == 'gorsel_etiket':
            visual_labels.append({
                'text': fixed_text,
                'bbox': block['bbox'],
                'confidence': block['confidence'],
            })
    
    # Sort blocks by vertical position (top to bottom), then horizontal (left to right)
    enriched_blocks.sort(key=lambda b: (b['bbox'][1], b['bbox'][0]))
    
    print("\n  Block classifications (first 20 blocks):")
    for b in enriched_blocks[:20]:
        x1, y1, x2, y2 = b['bbox']
        print(f"    - [{b['tip']}] y={y1:4.0f} x={x1:4.0f} | {b['text'][:55]}...")
    
    # Group into questions (A2 logic) - handle multi-column layout
    questions = []
    current_parent_question = None
    current_sub_question_idx = None
    
    for block in enriched_blocks:
        block_tip = block.get('tip', 'belirsiz')
        
        # Skip header and footer blocks
        if block_tip in ('header', 'footer'):
            continue
        
        text = block['text'].strip()
        main_num = extract_question_number(text)
        sub_letter = extract_sub_question_letter(text)
        
        if main_num is not None:
            # New main question - reset tracking
            current_sub_question_idx = None
            current_parent_question = None
            
            # New main question
            q = {
                'soru_no': str(main_num),
                'govde': text,
                'tip': 'belirsiz',
                'alt_sorular': [],
                'bbox_referanslari': [block['bbox']],
                'center_x': (block['bbox'][0] + block['bbox'][2]) / 2,
                'min_y': block['bbox'][1],
                'max_y': block['bbox'][3],
            }
            questions.append(q)
        elif sub_letter is not None:
            # New sub-question - attach to parent question
            block_center_x = (block['bbox'][0] + block['bbox'][2]) / 2
            block_y = block['bbox'][1]
            
            # Find the question that is:
            # 1. Above this sub-question (max_y < block_y)
            # 2. In the same column (center_x within 150px)
            best_match = None
            best_y_distance = float('inf')
            
            for q in questions:
                x_distance = abs(block_center_x - q['center_x'])
                y_distance = block_y - q['max_y']
                
                if x_distance < 150 and y_distance > 0 and y_distance < best_y_distance:
                    best_match = q
                    best_y_distance = y_distance
            
            if best_match is not None:
                current_sub_question_idx = len(best_match['alt_sorular'])
                current_parent_question = best_match
                best_match['alt_sorular'].append({
                    'harf': sub_letter,
                    'metin': text,
                })
                best_match['bbox_referanslari'].append(block['bbox'])
                if block['bbox'][3] > best_match['max_y']:
                    best_match['max_y'] = block['bbox'][3]
        elif current_parent_question is not None and current_sub_question_idx is not None:
            # Continuation text - attach to the current sub-question
            if len(current_parent_question['alt_sorular']) > current_sub_question_idx:
                current_parent_question['alt_sorular'][current_sub_question_idx]['metin'] += '\n' + text
        elif questions:
            # Continuation text - attach to the nearest question in same column (search backward)
            block_left_x = block['bbox'][0]
            
            # Find the nearest question above this block in the same column (use left edge)
            best_q = None
            best_y_distance = float('inf')
            
            for q in reversed(questions):  # Search from most recent backward
                y_distance = block['bbox'][1] - q['max_y']
                # Use left edge (x1) for column matching
                q_left_x = q['bbox_referanslari'][0][0] if q['bbox_referanslari'] else q['center_x'] - 100
                x_distance = abs(block_left_x - q_left_x)
                
                if x_distance < 150 and y_distance > 0 and y_distance < best_y_distance:
                    best_q = q
                    best_y_distance = y_distance
            
            if best_q is not None:
                best_q['govde'] += '\n' + text
                best_q['bbox_referanslari'].append(block['bbox'])  # Add bbox for consistency
                if block['bbox'][3] > best_q['max_y']:
                    best_q['max_y'] = block['bbox'][3]
    
    # Detect question types (A3) - enhanced version
    for q in questions:
        q['tip'] = detect_question_type_enhanced(q['govde'], q['alt_sorular'])
    
    print("\n  Grouped questions (A2 + A3):")
    for q in questions:
        print(f"    - Soru {q['soru_no']}: {q['tip']}, {len(q['alt_sorular'])} alt sorular")
        for alt in q['alt_sorular']:
            print(f"        - {alt['harf']}) {alt['metin'][:55]}...")
    
    # Verify headers are not in any group
    header_blocks = [b for b in enriched_blocks if b['tip'] == 'header']
    footer_blocks = [b for b in enriched_blocks if b['tip'] == 'footer']
    visual_label_blocks = [b for b in enriched_blocks if b['tip'] == 'gorsel_etiket']
    print(f"\n  Header blocks correctly excluded from grouping: {len(header_blocks)} found")
    for h in header_blocks[:5]:
        print(f"    - {h['text']}")
    print(f"\n  Footer blocks correctly excluded from grouping: {len(footer_blocks)} found")
    for f in footer_blocks[:5]:
        print(f"    - {f['text']}")
    print(f"\n  Visual label blocks collected separately: {len(visual_label_blocks)} found")
    for v in visual_labels[:5]:
        print(f"    - {v['text']}")
    
    return questions, enriched_blocks, visual_labels


def main():
    print("=" * 60)
    print("  B1+B2: DPI Performance Comparison on Real PDF")
    print("  A2: Real OCR Grouping Test")
    print("=" * 60)
    
    # Find the page with Cr elementi question
    print(f"\n=== Finding Cr elementi question page ===")
    if not os.path.exists(REAL_PDF_PATH):
        print(f"ERROR: PDF file not found: {REAL_PDF_PATH}")
        return
    
    page_number = find_cr_question_page(REAL_PDF_PATH)
    print(f"Using page {page_number} from: {REAL_PDF_PATH}")
    
    # Initialize OCR
    print("\n=== Initializing PaddleOCR ===")
    ocr = PaddleOCR(lang="tr")
    print("PaddleOCR initialized (fresh instance - no caching)")
    
    # B1+B2: Compare DPI settings
    print("\n=== B1+B2: DPI Performance Comparison ===")
    
    # 600 DPI test (fresh, no cache)
    print(f"\n  Running OCR on page {page_number} at 600 DPI...")
    result_600 = run_ocr_test(REAL_PDF_PATH, page_number, 600, ocr)
    print(f"  600 DPI: {result_600['ocr_time_ms']} ms, {len(result_600['blocks'])} blocks")
    
    # 300 DPI test (fresh, no cache)
    print(f"\n  Running OCR on page {page_number} at 300 DPI...")
    result_300 = run_ocr_test(REAL_PDF_PATH, page_number, 300, ocr)
    print(f"  300 DPI: {result_300['ocr_time_ms']} ms, {len(result_300['blocks'])} blocks")
    
    # Performance comparison
    print("\n=== Performance Comparison ===")
    print(f"  600 DPI time: {result_600['ocr_time_ms']} ms")
    print(f"  300 DPI time: {result_300['ocr_time_ms']} ms")
    if result_300['ocr_time_ms'] > 0:
        speedup = result_600['ocr_time_ms'] / result_300['ocr_time_ms']
        print(f"  Speedup factor: {speedup:.2f}x faster at 300 DPI")
    
    # A2: Grouping test with real OCR output (use 300 DPI results)
    print("\n=== A2: Real OCR Grouping Test ===")
    questions, enriched_blocks, visual_labels = test_grouping_logic(
        result_300['blocks'], 
        result_300['image_height']
    )
    
    # Show raw OCR output and final JSON
    print("\n" + "=" * 60)
    print("  RAW OCR OUTPUT (all blocks, sorted by position):")
    print("=" * 60)
    # Sort blocks by y then x for display
    sorted_blocks = sorted(result_300['blocks'], key=lambda b: (b['bbox'][1], b['bbox'][0]))
    for i, block in enumerate(sorted_blocks):
        x1, y1, x2, y2 = block['bbox']
        # Apply Turkish fix for display
        fixed_text = fix_turkish_characters(block['text'])
        print(f"{i+1:2d}. [y={y1:4.0f}] [{block['confidence']:.2f}] {fixed_text}")
    
    # Clean up internal tracking fields from questions for JSON output
    clean_questions = []
    for q in questions:
        clean_q = {k: v for k, v in q.items() if k not in ['center_x', 'min_y', 'max_y']}
        clean_questions.append(clean_q)
    
    print("\n" + "=" * 60)
    print("  FINAL JSON OUTPUT:")
    print("=" * 60)
    
    # Create final JSON structure with Turkish fixes applied to raw_blocks_sample
    fixed_blocks_sample = []
    for block in sorted_blocks[:30]:
        fixed_blocks_sample.append({
            **block,
            'text': fix_turkish_characters(block['text']),
        })
    
    final_result = {
        "page": page_number,
        "dpi_used": 300,
        "ocr_time_ms": result_300['ocr_time_ms'],
        "total_blocks": len(result_300['blocks']),
        "questions": clean_questions,
        "gorsel_etiketler": visual_labels,
        "raw_blocks_sample": fixed_blocks_sample
    }
    
    print(json.dumps(final_result, indent=2, ensure_ascii=False))
    
    print("\n" + "=" * 60)
    print("  All tests completed!")
    print("=" * 60)


if __name__ == '__main__':
    main()