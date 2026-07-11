#!/usr/bin/env python3
"""
Gemini-based PDF Segmentation Service

Uses PyMuPDF for text extraction (no OCR needed - digital PDFs only)
Uses Gemini API for intelligent question segmentation.

Features:
- Extract text directly from PDF using PyMuPDF (page.get_text("dict"))
- Send text to Gemini Flash for structured question segmentation
- Filter headers/footers automatically
- Detect open-ended vs multiple-choice questions
- Extract sub-questions and choices
- Retry/backoff for rate limiting
"""

import argparse
import json
import os
import re
import sys
import time
import traceback
from pathlib import Path
from typing import Optional, List, Dict, Any

try:
    from google import genai
    GENAI_AVAILABLE = True
except ImportError:
    GENAI_AVAILABLE = False
    genai = None

try:
    import fitz  # PyMuPDF
    PYMUPDF_AVAILABLE = True
except ImportError:
    PYMUPDF_AVAILABLE = False
    fitz = None


# JSON Schema for Gemini structured output
SEGMENTATION_RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "soru_no": {"type": "string"},
                    "govde": {"type": "string"},
                    "tip": {
                        "type": "string",
                        "enum": ["acik_uclu", "coktan_secmeli", "belirsiz"]
                    },
                    "alt_sorular": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "harf": {"type": "string"},
                                "metin": {"type": "string"}
                            },
                            "required": ["harf", "metin"]
                        }
                    },
                    "sikler": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "harf": {"type": "string"},
                                "metin": {"type": "string"}
                            },
                            "required": ["harf", "metin"]
                        }
                    }
                },
                "required": ["soru_no", "govde", "tip", "alt_sorular"]
            }
        },
        "excluded_header_footer_text": {
            "type": "array",
            "items": {"type": "string"}
        }
    },
    "required": ["questions", "excluded_header_footer_text"]
}


SEGMENTATION_PROMPT_TEMPLATE = """
Aşağıdaki PDF sayfasından çıkarılmış ham metni analiz et. Sana verilen metni kullanarak soruları segmente et.

Kurallar:
1. Ad Soyad, Sınıf, Numara, Tarih, sayfa başlığı/dipnotu, yayınevi adı gibi kimlik/header/footer içerikleri asla soru olarak sayma.
2. "9. SINIF", "9 SINIF", "1. DÖNEM", "Sınıf: 9" gibi ifadeler soru numarası DEĞİLDİR. Bunlar header bilgileridir.
3. Sadece gerçek soru numaralandırmasını tanı: "1.", "1)", "Soru 1", "Soru 1:" gibi formatlarda başlayan metinler.
4. Alt maddeler (a, b, c) ile şıkları (A, B, C, D, E) birbirine karıştırma.
   - Alt maddeler: "a)", "b)", "c)" gibi küçük harflerle başlar
   - Şıklar: "A)", "B)", "C)" gibi büyük harflerle başlar
5. Şıklı sorularda hemen altında "A)", "B)", "C)" gibi gösterimi olan şıkları "sikler" dizisine ekle.
6. Açık uçlu sorularda "..............", "_______" gibi satır kalıpları vardır.

Çıktıyı SADECE şu JSON şemasına uygun olarak ver, başka hiçbir metin ekleme:

{
  "questions": [
    {
      "soru_no": "1",
      "govde": "...",
      "tip": "acik_uclu | coktan_secmeli | belirsiz",
      "alt_sorular": [{"harf": "a", "metin": "..."}],
      "sikler": [{"harf": "A", "metin": "..."}]
    }
  ],
  "excluded_header_footer_text": ["Ad Soyad", "9. SINIF", ...]
}

Metin:
{text}
"""


def extract_text_from_pdf_page(pdf_path: str, page_number: int) -> Dict[str, Any]:
    """
    Extract text from a PDF page using PyMuPDF.
    Returns text with block info but no OCR needed.
    """
    if not PYMUPDF_AVAILABLE:
        raise RuntimeError("PyMuPDF is not installed. Run: pip install PyMuPDF")
    
    doc = fitz.open(pdf_path)
    try:
        if page_number < 1 or page_number > doc.page_count:
            return {"text": "", "blocks": [], "page_height": 0}
        
        page = doc[page_number - 1]
        
        # Get text with formatting info (for potential bbox use later)
        text_dict = page.get_text("dict")
        
        # Extract plain text
        text = page.get_text("text")
        
        # Extract blocks with bbox for reference
        blocks = []
        for block in text_dict.get("blocks", []):
            if block.get("type") == 0:  # Text block
                block_text = ""
                for line in block.get("lines", []):
                    for span in line.get("spans", []):
                        block_text += span.get("text", "")
                    block_text += "\n"
                
                blocks.append({
                    "text": block_text.strip(),
                    "bbox": block.get("bbox", [0, 0, 0, 0])
                })
        
        page_rect = page.rect
        return {
            "text": text,
            "blocks": blocks,
            "page_height": page_rect.height,
            "page_width": page_rect.width
        }
    finally:
        doc.close()


def get_gemini_client(api_key: str) -> Any:
    """Get Gemini client instance."""
    if not GENAI_AVAILABLE:
        raise RuntimeError("google-genai not installed. Run: pip install google-genai")
    return genai.Client(api_key=api_key)


def segment_with_gemini(text: str, client: Any, model: str = "gemini-2.0-flash") -> Optional[Dict]:
    """
    Send text to Gemini for segmentation.
    Returns structured response or None on failure.
    """
    prompt = SEGMENTATION_PROMPT_TEMPLATE.replace("{text}", text)
    
    for attempt in range(3):
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config={
                    "response_mime_type": "application/json",
                    "response_schema": SEGMENTATION_RESPONSE_SCHEMA,
                }
            )
            
            # Parse JSON response
            if response.text:
                return json.loads(response.text)
            return None
            
        except Exception as e:
            error_str = str(e)
            
            # Check for rate limit (429)
            if "429" in error_str or "rate limit" in error_str.lower():
                if attempt < 2:
                    wait_time = 2 ** attempt  # Exponential backoff: 1s, 2s, 4s
                    print(f"  Rate limit hit, waiting {wait_time}s...")
                    time.sleep(wait_time)
                    continue
            
            # Other errors - don't retry
            print(f"  Gemini API error: {e}")
            return None
    
    return None


def process_all_pdfs(api_key: str, model: str = "gemini-2.0-flash", dpi: int = 300):
    """Process all PDFs and generate Gemini-based segmentation report."""
    pdf_files = []
    for p in Path(".").rglob("*.pdf"):
        if "temp" in str(p).lower() or "cache" in str(p).lower():
            continue
        pdf_files.append(p)
    pdf_files = sorted(pdf_files)
    
    report = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "total_pages": 0,
        "total_questions": 0,
        "belirsiz_questions": 0,
        "pages_with_no_questions": [],
        "llm_failed_pages": [],  # New: track LLM failures
        "pdfs": []
    }
    
    print(f"\n{'='*70}")
    print(" GEMINI SEGMENTATION REPORT (Digital PDF - No OCR)")
    print(f"{'='*70}")
    print(f"Found {len(pdf_files)} PDF files to process\n")
    
    client = get_gemini_client(api_key)
    
    for pdf_path in pdf_files:
        print(f"\n{'─'*70}")
        print(f"Processing: {pdf_path.name}")
        
        pdf_report = {
            "file_name": pdf_path.name,
            "file_path": str(pdf_path),
            "total_pages": 0,
            "total_questions": 0,
            "belirsiz_questions": 0,
            "pages": []
        }
        
        # Get page count
        doc = fitz.open(str(pdf_path))
        page_count = doc.page_count
        doc.close()
        
        pdf_report["total_pages"] = page_count
        
        for page_num in range(1, page_count + 1):
            print(f"  Page {page_num}/{page_count}...", end=" ", flush=True)
            
            try:
                # Extract text using PyMuPDF (no OCR!)
                page_data = extract_text_from_pdf_page(str(pdf_path), page_num)
                text = page_data.get("text", "")
                
                if not text.strip():
                    print("✗ (empty page)")
                    pdf_report["pages"].append({
                        "page": page_num,
                        "text_length": 0,
                        "questions_detected": 0,
                        "llm_failed": True
                    })
                    report["llm_failed_pages"].append({
                        "pdf": pdf_path.name,
                        "page": page_num,
                        "reason": "empty_page"
                    })
                    continue
                
                # Send to Gemini for segmentation
                result = segment_with_gemini(text, client, model)
                
                if result is None:
                    print("✗ LLM failed")
                    pdf_report["pages"].append({
                        "page": page_num,
                        "text_length": len(text),
                        "questions_detected": 0,
                        "llm_failed": True
                    })
                    report["llm_failed_pages"].append({
                        "pdf": pdf_path.name,
                        "page": page_num,
                        "reason": "api_error"
                    })
                    continue
                
                questions = result.get("questions", [])
                excluded = result.get("excluded_header_footer_text", [])
                
                # Track pages with no questions
                if len(questions) == 0:
                    report["pages_with_no_questions"].append({
                        "pdf": pdf_path.name,
                        "page": page_num
                    })
                
                belirsiz_count = sum(1 for q in questions if q.get("tip") == "belirsiz")
                
                page_report = {
                    "page": page_num,
                    "text_length": len(text),
                    "questions_detected": len(questions),
                    "belirsiz_questions": belirsiz_count,
                    "llm_failed": False,
                    "questions": []
                }
                
                # Add question details
                for q in questions:
                    page_report["questions"].append({
                        "soru_no": q.get("soru_no"),
                        "tip": q.get("tip"),
                        "alt_soru_sayisi": len(q.get("alt_sorular", [])),
                        "sik_sayisi": len(q.get("sikler", [])),
                        "govde_onizleme": q.get("govde", "")[:100] + "..." if len(q.get("govde", "")) > 100 else q.get("govde", ""),
                    })
                
                pdf_report["pages"].append(page_report)
                pdf_report["total_questions"] += len(questions)
                pdf_report["belirsiz_questions"] += belirsiz_count
                
                print(f"✓ {len(questions)} soru, {belirsiz_count} belirsiz tip")
                
            except Exception as e:
                print(f"✗ Hata: {e}")
                pdf_report["pages"].append({
                    "page": page_num,
                    "error": str(e),
                    "llm_failed": True
                })
                report["llm_failed_pages"].append({
                    "pdf": pdf_path.name,
                    "page": page_num,
                    "reason": str(e)
                })
        
        report["pdfs"].append(pdf_report)
        report["total_pages"] += pdf_report["total_pages"]
        report["total_questions"] += pdf_report["total_questions"]
        report["belirsiz_questions"] += pdf_report["belirsiz_questions"]
    
    return report


def main():
    parser = argparse.ArgumentParser(description='Gemini Segmentation Service')
    parser.add_argument('--api-key', required=True, help='Gemini API key')
    parser.add_argument('--model', default='gemini-2.0-flash', help='Gemini model to use')
    args = parser.parse_args()
    
    report = process_all_pdfs(args.api_key, args.model)
    
    # Write JSON report
    json_path = Path("segmentation_report_gemini.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)
    
    print(f"\n{'='*70}")
    print(" ÖZET İSTATİSTİKLER")
    print(f"{'='*70}")
    print(f" Toplam Sayfa:          {report['total_pages']}")
    print(f" Toplam Soru:           {report['total_questions']}")
    print(f" Belirsiz Tip:          {report['belirsiz_questions']}")
    print(f" LLM Hatası Sayısı:   {len(report['llm_failed_pages'])}")
    print(f" Soru Yoksayfa:         {len(report['pages_with_no_questions'])}")
    
    if report['pages_with_no_questions']:
        print("\n  Sayfalarda soru yok:")
        for p in report['pages_with_no_questions'][:10]:
            print(f"    - {p['pdf']} sayfa {p['page']}")
    
    print(f"\n{'─'*70}")
    print(f" Rapor dosyası: {json_path.absolute()}")
    print(f"{'='*70}\n")


if __name__ == '__main__':
    main()