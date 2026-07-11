#!/usr/bin/env python3
"""
Gemini-based Segmentation Validation Report Generator

Uses PyMuPDF for direct text extraction (no OCR) and Gemini LLM for intelligent segmentation.
Validates the Gemini Layout Analysis pipeline:
- Header/footer filtering via LLM
- Question + sub-question grouping via LLM
- Open-ended/multiple-choice question type detection via LLM

Output: segmentation_report_gemini.json and optionally segmentation_report_gemini.html

Usage:
    python segmentation_report_gemini.py --api-key YOUR_GEMINI_API_KEY
"""

import json
import os
import sys
import time
from pathlib import Path
from datetime import datetime

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent / "backend"))

try:
    from google import genai
except ImportError:
    print("ERROR: google-genai not installed. Run: pip install google-genai")
    sys.exit(1)

try:
    import fitz  # PyMuPDF
except ImportError:
    print("ERROR: PyMuPDF not installed. Run: pip install PyMuPDF")
    sys.exit(1)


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


def find_pdf_files():
    """Find all PDF files in the project directory."""
    pdfs = []
    for p in Path(".").rglob("*.pdf"):
        # Skip temp/cache files
        if "temp" in str(p).lower() or "cache" in str(p).lower():
            continue
        pdfs.append(p)
    return sorted(pdfs)


def extract_text_from_pdf_page(pdf_path: str, page_number: int) -> dict:
    """
    Extract text from a PDF page using PyMuPDF (no OCR).
    Returns text with block info for reference.
    """
    doc = fitz.open(pdf_path)
    try:
        if page_number < 1 or page_number > doc.page_count:
            return {"text": "", "blocks": []}
        
        page = doc[page_number - 1]
        
        # Get text with formatting info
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
        
        return {
            "text": text,
            "blocks": blocks,
        }
    finally:
        doc.close()


def segment_with_gemini(text: str, client, model: str = "gemini-2.0-flash") -> dict:
    """
    Send text to Gemini for segmentation with retry/backoff.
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
            return {"questions": [], "excluded_header_footer_text": []}
            
        except Exception as e:
            error_str = str(e)
            
            # Check for rate limit (429)
            if "429" in error_str or "rate limit" in error_str.lower():
                if attempt < 2:
                    wait_time = 2 ** attempt  # Exponential backoff: 1s, 2s, 4s
                    print(f"  Rate limit hit, waiting {wait_time}s...")
                    time.sleep(wait_time)
                    continue
            
            print(f"  Gemini API error: {e}")
            return {"questions": [], "excluded_header_footer_text": []}
    
    return {"questions": [], "excluded_header_footer_text": []}


def process_all_pdfs(api_key: str, model: str = "gemini-2.0-flash"):
    """Process all PDFs and generate Gemini-based segmentation report."""
    pdf_files = find_pdf_files()
    
    report = {
        "generated_at": datetime.now().isoformat(),
        "total_pages": 0,
        "total_questions": 0,
        "belirsiz_questions": 0,
        "pages_with_no_questions": [],
        "llm_failed_pages": [],
        "pdfs": []
    }
    
    print(f"\n{'='*70}")
    print(" GEMINI SEGMENTATION REPORT (Digital PDF - No OCR)")
    print(f"{'='*70}")
    print(f"Found {len(pdf_files)} PDF files to process\n")
    
    client = genai.Client(api_key=api_key)
    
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
                        "llm_failed": False,
                        "questions": []
                    })
                    report["pages_with_no_questions"].append({
                        "pdf": pdf_path.name,
                        "page": page_num
                    })
                    continue
                
                # Send to Gemini for segmentation
                result = segment_with_gemini(text, client, model)
                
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
                        "excluded_text": excluded,  # Show what was filtered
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


def generate_html_report(report):
    """Generate an HTML visualization of the report."""
    timestamp = report['generated_at'][:19].replace('T', ' ')
    no_questions_warning = ''
    if report['pages_with_no_questions']:
        no_questions_warning = '<div class="warning"><strong>{} sayfada soru tespit edilemedi</strong> - Bu genelde bug\'a işaret eder.</div>'.format(len(report['pages_with_no_questions']))
    
    html = """<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Gemini Segmentation Report</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
            background: #f7f3ea;
            color: #202124;
        }
        .header {
            background: #235789;
            color: white;
            padding: 20px;
            border-radius: 8px;
            margin-bottom: 20px;
        }
        .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 16px;
            margin-bottom: 24px;
        }
        .stat-card {
            background: white;
            padding: 16px;
            border-radius: 8px;
            border: 1px solid #e4ded3;
        }
        .stat-value {
            font-size: 28px;
            font-weight: 900;
            color: #202124;
        }
        .stat-label {
            font-size: 12px;
            color: #687076;
            text-transform: uppercase;
        }
        .warning {
            background: #fff3cd;
            border: 1px solid #ffeaa7;
            padding: 12px;
            border-radius: 8px;
            margin-bottom: 16px;
        }
        .pdf-section {
            background: white;
            border: 1px solid #e4ded3;
            border-radius: 8px;
            margin-bottom: 16px;
            overflow: hidden;
        }
        .pdf-header {
            background: #fbfaf7;
            padding: 16px;
            border-bottom: 1px solid #e4ded3;
            font-weight: 700;
        }
        .pdf-content {
            padding: 16px;
        }
        .page-item {
            border-left: 3px solid #235789;
            padding-left: 12px;
            margin-bottom: 12px;
        }
        .page-header {
            display: flex;
            gap: 12px;
            margin-bottom: 8px;
        }
        .badge {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 11px;
            font-weight: 800;
        }
        .badge-acik { background: #d4edda; color: #155724; }
        .badge-coktan { background: #cce5ff; color: #004085; }
        .badge-belirsiz { background: #e4ded3; color: #5f5b52; }
        .question-list {
            margin-top: 8px;
            font-size: 13px;
        }
        .question-item {
            padding: 6px 0;
            border-bottom: 1px solid #f0ede6;
        }
        .no-questions {
            color: #d9534f;
            font-size: 13px;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>📊 Gemini Segmentasyon Raporu</h1>
        <p>Oluşturulma: """ + timestamp + """</p>
    </div>
    
    <div class="stats">
        <div class="stat-card">
            <div class="stat-value">""" + str(report['total_pages']) + """</div>
            <div class="stat-label">Toplam Sayfa</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">""" + str(report['total_questions']) + """</div>
            <div class="stat-label">Toplam Soru</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" style="color: #856404;">""" + str(report['belirsiz_questions']) + """</div>
            <div class="stat-label">Belirsiz Tip</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" style="color: #d9534f;">""" + str(len(report['llm_failed_pages'])) + """</div>
            <div class="stat-label">LLM Hatası</div>
        </div>
    </div>
    
    """ + no_questions_warning + """
    
    <h2>PDF Dosyaları</h2>
"""
    
    for pdf in report["pdfs"]:
        html += """
    <div class="pdf-section">
        <div class="pdf-header">""" + pdf['file_name'] + """ (""" + str(pdf['total_pages']) + """ sayfa, """ + str(pdf['total_questions']) + """ soru)</div>
        <div class="pdf-content">
"""
        for page in pdf["pages"]:
            if "error" in page:
                html += '<div class="page-item no-questions">Sayfa {}: Hata - {}</div>'.format(page["page"], page["error"])
            else:
                questions_html = '                <div class="question-list">\n' if page["questions"] else ''
                if page["questions"]:
                    for q in page["questions"][:5]:
                        tip_badge_map = {"acik_uclu": "badge-acik", "coktan_secmeli": "badge-coktan", "belirsiz": "badge-belirsiz"}
                        tip_badge = tip_badge_map.get(q['tip'], 'badge-belirsiz')
                        questions_html += '                    <div class="question-item">\n'
                        questions_html += '                        <span class="badge {}">Soru {} ({})</span>\n'.format(tip_badge, q['soru_no'], q['tip'])
                        questions_html += '                    </div>\n'
                    questions_html += '                </div>\n'
                
                html += """
            <div class="page-item">
                <div class="page-header">
                    <strong>Sayfa """ + str(page['page']) + """</strong>
                    <span class="badge">""" + str(page['questions_detected']) + """ soru</span>
                </div>
""" + questions_html + """
            </div>
"""
        
        html += '        </div>\n    </div>\n'
    
    html += """
</body>
</html>
"""
    return html


def main():
    import argparse
    
    parser = argparse.ArgumentParser(description='Gemini Segmentation Report')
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
        print("\n  Sayfalarda soru yok (kontrol edin):")
        for p in report['pages_with_no_questions'][:10]:
            print(f"    - {p['pdf']} sayfa {p['page']}")
    
    # Write HTML report
    html_path = Path("segmentation_report_gemini.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(generate_html_report(report))
    
    print(f"\n{'─'*70}")
    print(f" Rapor dosyaları:")
    print(f"   JSON: {json_path.absolute()}")
    print(f"   HTML: {html_path.absolute()}")
    print(f"{'='*70}\n")


if __name__ == "__main__":
    main()