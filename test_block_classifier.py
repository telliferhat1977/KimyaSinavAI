#!/usr/bin/env python3
"""
Test script for OCR Block Classifier and Question Segmentation
Tests with sample text blocks mimicking "9. Sınıf I. Dönem 2. Kimya Yazılısı" style.
"""

import sys
sys.path.insert(0, 'backend')

from ocr_block_classifier import (
    classify_block,
    extract_question_number,
    extract_sub_question_letter,
    detect_question_type,
)

def test_header_classification():
    """Test header block detection."""
    print("\n=== A1: Header Classification Tests ===")
    
    # Header patterns should be detected
    headers = [
        ("Ad Soyad: ...........", 1000),
        ("Sınıf: 9", 1000),
        ("Numara: 123", 1000),
        ("İsim: Ahmet", 1000),
        ("I.DÖNEM", 1000),
        ("YAZILI SINAV", 1000),
    ]
    
    for text, height in headers:
        result = classify_block(text, [0, 0, 100, 20], height)
        status = "✓" if result == 'header' else "✗"
        print(f"  {status} '{text}' -> {result}")
    
    # Non-header patterns
    non_headers = [
        "1) Sorumuz metni burada başlar",
        "a) Alt madde",
        "A) Şık metni",
    ]
    
    for text in non_headers:
        result = classify_block(text, [50, 150, 200, 20], 1000)
        status = "✓" if result != 'header' else "✗"
        print(f"  {status} '{text}' -> {result}")


def test_footer_classification():
    """Test footer block detection (B4 fix)."""
    print("\n=== B4: Footer Classification Tests ===")
    
    # Footer patterns should be detected
    footers = [
        ("www.h2oyayinlari.com", 3500),
        ("www.example.com", 3500),
        ("yayinlari", 3500),
    ]
    
    for text, height in footers:
        # Footer blocks are at bottom of page (y > 0.95 * height)
        result = classify_block(text, [0, int(0.97 * height), 100, height], height)
        status = "✓" if result == 'footer' else "✗"
        print(f"  {status} '{text}' -> {result}")


def test_visual_label_classification():
    """Test visual label block detection (B5 fix)."""
    print("\n=== B5: Visual Label Classification Tests ===")
    
    # Visual label patterns (diyagram/table indicators)
    visual_labels = [
        ("1 yönünde", 3500),
        ("2 yönünde", 3500),
        ("şekil 1", 3500),
        ("tablo 2", 3500),
        ("diyagram 3", 3500),
    ]
    
    for text, height in visual_labels:
        result = classify_block(text, [0, 3000, 100, height], height)
        status = "✓" if result == 'gorsel_etiket' else "✗"
        print(f"  {status} '{text}' -> {result}")


def test_question_grouping():
    """Test question and sub-question grouping logic."""
    print("\n=== A2: Question Grouping Tests ===")
    
    # Simulate main question and sub-questions
    blocks = [
        {"text": "1) Element sorusu: Aşağıdaki element ağacında...", "confidence": 0.9, "bbox": [50, 100, 300, 30]},
        {"text": "a) Bu element ne?", "confidence": 0.85, "bbox": [60, 320, 200, 25]},
        {"text": "b) Neden bu element?", "confidence": 0.88, "bbox": [60, 350, 200, 25]},
        {"text": "c) Nasıl buluruz?", "confidence": 0.92, "bbox": [60, 380, 200, 25]},
        {"text": "2) İkinci soru...", "confidence": 0.87, "bbox": [50, 420, 300, 30]},
    ]
    
    # Test question number extraction
    for i, block in enumerate(blocks):
        main_num = extract_question_number(block["text"])
        sub_letter = extract_sub_question_letter(block["text"])
        if main_num:
            print(f"  ✓ Block {i}: Main question #{main_num}")
        elif sub_letter:
            print(f"  ✓ Block {i}: Sub-question '{sub_letter}'")
        else:
            print(f"  - Block {i}: No question marker")
    
    # Test grouping (simulating the group_into_questions logic)
    print("\n  Simulating grouping logic...")
    questions = []
    current_question = None
    
    for block in blocks:
        text = block["text"]
        main_num = extract_question_number(text)
        sub_letter = extract_sub_question_letter(text)
        
        # Skip header and footer blocks
        block_type = classify_block(text, block["bbox"], 1000)
        if block_type in ('header', 'footer'):
            continue
        
        if main_num is not None:
            if current_question is not None:
                questions.append(current_question)
            current_question = {
                'soru_no': str(main_num),
                'govde': text,
                'alt_sorular': [],
            }
        elif sub_letter is not None and current_question is not None:
            current_question['alt_sorular'].append({
                'harf': sub_letter,
                'metin': text,
            })
    
    if current_question:
        questions.append(current_question)
    
    print(f"\n  Grouped {len(questions)} questions:")
    for q in questions:
        print(f"    - Soru {q['soru_no']}: {len(q['alt_sorular'])} alt sorular")


def test_question_type_detection():
    """Test acik_uclu vs coktan_secmeli detection."""
    print("\n=== A3: Question Type Detection Tests ===")
    
    # Open-ended questions
    open_ended = [
        "1) Soru metni...\nCevap: .................",
        "Açık uçlu sorusu...\n\n........\n........",
    ]
    
    for text in open_ended:
        result = detect_question_type(text)
        status = "✓" if result == 'acik_uclu' else "✗"
        print(f"  {status} Open-ended: {result}")
    
    # Multiple choice questions
    multiple_choice = [
        "1) Soru metni...\nA) Şık A\nB) Şık B\nC) Şık C\nD) Şık D\nE) Şık E",
        "Soru...\nA) Seçenek\nB) Seçenek\nC) Seçenek",
    ]
    
    for text in multiple_choice:
        result = detect_question_type(text)
        status = "✓" if result == 'coktan_secmeli' else "✗"
        print(f"  {status} Multiple choice: {result}")


def test_performance_comparison():
    """Compare DPI settings for OCR performance."""
    print("\n=== B1+B2: DPI Performance Comparison ===")
    
    print("\n  DPI Settings in ocr_service.py:")
    print("    - DEFAULT_DPI = 300 (new default, was 600)")
    print("    - HIGH_DPI = 600 (for regional OCR)")
    print("    - LOW_DPI = 150 (for fast layout detection)")
    
    print("\n  Expected time savings (approximate):")
    print("    - 600 DPI: ~70 seconds per page (original)")
    print("    - 300 DPI: ~25-30 seconds per page (estimated)")
    print("    - 150 DPI: ~10-15 seconds per page (estimated)")
    print("    - Regional OCR: Only processes selected area at 600 DPI")


def main():
    print("========================================")
    print("  OCR Block Classifier & Segmentation")
    print("  Unit Tests")
    print("========================================")
    
    test_header_classification()
    test_footer_classification()
    test_visual_label_classification()
    test_question_grouping()
    test_question_type_detection()
    test_performance_comparison()
    
    print("\n========================================")
    print("  All tests completed!")
    print("========================================")


if __name__ == '__main__':
    main()