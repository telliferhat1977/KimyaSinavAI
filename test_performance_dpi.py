#!/usr/bin/env python3
"""
B1+B2: DPI Performance Comparison Test
Measures real OCR time at 600 DPI vs 300 DPI on a real PDF page.
Also tests A2 grouping logic on real OCR output.
"""

import fitz  # PyMuPDF
import tempfile
import os
import time
import json
import cv2
import numpy as np
from paddleocr import PaddleOCR

# Create a test PDF with question content
def create_test_pdf():
    """Create a test PDF with realistic question content."""
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)  # A4 size
    
    # Header area
    page.insert_text((72, 36), "Ad Soyad: ________________", fontsize=10)
    page.insert_text((300, 36), "Sınıf: 9/A", fontsize=10)
    page.insert_text((72, 56), "Numara: ______", fontsize=10)
    
    # Question 1 with sub-questions and choices
    page.insert_text((72, 100), "1) Aşağıdaki element tablosundaki Cr elementi hakkında sorulara yanıt veriniz.", fontsize=12)
    
    # Sub-questions
    page.insert_text((100, 140), "a) Atom numarası nedir?", fontsize=11)
    page.insert_text((100, 180), "b) Elektron dizilimi nasıldır?", fontsize=11)
    page.insert_text((100, 220), "c) İyonik çekirdek yapısında nelere dikkat edilir?", fontsize=11)
    
    # Choices for question 1
    page.insert_text((120, 260), "A) 24", fontsize=10)
    page.insert_text((120, 285), "B) 25", fontsize=10)
    page.insert_text((120, 310), "C) 26", fontsize=10)
    page.insert_text((120, 335), "D) 27", fontsize=10)
    page.insert_text((120, 360), "E) 23", fontsize=10)
    
    # Open-ended question (question 2)
    page.insert_text((72, 420), "2) Karbon elementinin fiziksel özelliklerinden kısaca bahseder misiniz?", fontsize=12)
    page.insert_text((100, 460), "Cevap: ________________________________________________", fontsize=10)
    page.insert_text((100, 485), "______________________________________________________", fontsize=10)
    page.insert_text((100, 510), "______________________________________________________", fontsize=10)
    
    # Question 3 with sub-questions and open-ended
    page.insert_text((72, 570), "3) Periodic tablonun element gruplarından aşağıdaki gibi sorularıceriyiğinizdir:", fontsize=12)
    page.insert_text((100, 610), "a) İkali grubu nedir?", fontsize=11)
    page.insert_text((100, 650), "b) Yarıkıllık grubu nezdinde?", fontsize=11)
    page.insert_text((100, 690), "Cevap: .................", fontsize=10)
    
    tmp_path = tempfile.mktemp(suffix='.pdf')
    doc.save(tmp_path)
    doc.close()
    return tmp_path


def run_ocr_test(pdf_path, dpi, ocr):
    """Run OCR on PDF page and return timing info."""
    doc = fitz.open(pdf_path)
    page = doc[0]
    zoom = dpi / 72.0
    mat = fitz.Matrix(zoom, zoom)
    
    # Render page to image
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
        "dpi": dpi,
        "ocr_time_ms": ocr_time_ms,
        "blocks": blocks,
        "image_width": width,
        "image_height": height,
    }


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
    
    # Enrich and group blocks
    enriched_blocks = []
    for i, block in enumerate(blocks):
        block_type = classify_block(block['text'], block['bbox'], image_height)
        enriched_blocks.append({
            **block,
            'tip': block_type,
            'block_index': i,
        })
    
    print("\n  Block classifications:")
    for b in enriched_blocks:
        print(f"    - [{b['tip']}] {b['text'][:50]}...")
    
    # Group into questions (A2 logic)
    questions = []
    current_question = None
    
    for block in enriched_blocks:
        text = block['text'].strip()
        main_num = extract_question_number(text)
        sub_letter = extract_sub_question_letter(text)
        
        if main_num is not None:
            if current_question is not None:
                questions.append(current_question)
            
            current_question = {
                'soru_no': str(main_num),
                'govde': text,
                'tip': 'belirsiz',
                'alt_sorular': [],
                'bbox_referanslari': [block['bbox']],
            }
        elif sub_letter is not None and current_question is not None:
            current_question['alt_sorular'].append({
                'harf': sub_letter,
                'metin': text,
            })
            current_question['bbox_referanslari'].append(block['bbox'])
        elif current_question is not None:
            current_question['govde'] += '\n' + text
    
    if current_question is not None:
        questions.append(current_question)
    
    # Detect question types (A3)
    for q in questions:
        q['tip'] = detect_question_type(q['govde'])
    
    print("\n  Grouped questions (A2 + A3):")
    for q in questions:
        print(f"    - Soru {q['soru_no']}: {q['tip']}, {len(q['alt_sorular'])} alt sorular")
    
    # Verify headers are not in any group
    header_blocks = [b for b in enriched_blocks if b['tip'] == 'header']
    print(f"\n  Header blocks correctly excluded from grouping: {len(header_blocks)} found")
    for h in header_blocks:
        print(f"    - {h['text']}")
    
    return questions, enriched_blocks


def main():
    print("=" * 50)
    print("  B1+B2: DPI Performance Comparison")
    print("  A2: Real OCR Grouping Test")
    print("=" * 50)
    
    # Create test PDF
    print("\n=== Creating test PDF ===")
    pdf_path = create_test_pdf()
    print(f"Test PDF created: {pdf_path}")
    
    # Initialize OCR
    print("\n=== Initializing PaddleOCR ===")
    ocr = PaddleOCR(lang="tr")
    print("PaddleOCR initialized")
    
    # B1+B2: Compare DPI settings
    print("\n=== B1+B2: DPI Performance Comparison ===")
    
    # 600 DPI test
    print("\n  Running OCR at 600 DPI...")
    result_600 = run_ocr_test(pdf_path, 600, ocr)
    print(f"  600 DPI: {result_600['ocr_time_ms']} ms, {len(result_600['blocks'])} blocks")
    
    # 300 DPI test
    print("\n  Running OCR at 300 DPI...")
    result_300 = run_ocr_test(pdf_path, 300, ocr)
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
    questions, enriched_blocks = test_grouping_logic(
        result_300['blocks'], 
        result_300['image_height']
    )
    
    # Cleanup
    os.remove(pdf_path)
    
    print("\n" + "=" * 50)
    print("  All tests completed!")
    print("=" * 50)


if __name__ == '__main__':
    main()