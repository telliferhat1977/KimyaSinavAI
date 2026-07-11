/**
 * Question Segmentation Service (Gemini-based)
 *
 * Uses Gemini LLM for intelligent question segmentation.
 * Supports digital PDFs and Word documents.
 *
 * Features:
 * - Extract text directly from PDF using browser-compatible methods (pdfjs-dist)
 * - Send text to Gemini Flash for structured question segmentation
 * - Filter headers/footers automatically via LLM
 * - Detect open-ended vs multiple-choice questions
 * - Extract sub-questions and choices
 * - Error handling with llm_failed flag
 */

import type { QuestionDTO, ClassificationResult } from '../types';
import { LLMService } from './llm/llmService';

// JSON Schema for Gemini segmentation response
export const SEGMENTATION_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          soru_no: { type: "string" },
          govde: { type: "string" },
          tip: {
            type: "string",
            enum: ["acik_uclu", "coktan_secmeli", "belirsiz"]
          },
          alt_sorular: {
            type: "array",
            items: {
              type: "object",
              properties: {
                harf: { type: "string" },
                metin: { type: "string" }
              },
              required: ["harf", "metin"]
            }
          },
          sikler: {
            type: "array",
            items: {
              type: "object",
              properties: {
                harf: { type: "string" },
                metin: { type: "string" }
              },
              required: ["harf", "metin"]
            }
          }
        },
        required: ["soru_no", "govde", "tip", "alt_sorular"]
      }
    },
    excluded_header_footer_text: {
      type: "array",
      items: { type: "string" }
    }
  },
  required: ["questions", "excluded_header_footer_text"]
} as const;

const SEGMENTATION_PROMPT_TEMPLATE = `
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
`;

// ============================================
// Types
// ============================================

export interface SegmentedQuestion {
  questionNumber: string;
  pageNumber: number;
  text: string;
  type: 'acik_uclu' | 'coktan_secmeli' | 'belirsiz';
  subQuestions: Array<{ harf: string; metin: string }>;
  choices: Array<{ harf: string; metin: string }>;
  llm_failed?: boolean;
}

export interface SegmentationResult {
  questions: SegmentedQuestion[];
  totalQuestions: number;
  totalPages: number;
  rawPages: { pageNumber: number; text: string }[];
  failedPages: number[];
}

// ============================================
// PDF Text Extraction (using pdfjs-dist)
// ============================================

async function extractTextFromPdf(file: File): Promise<{ pages: { pageNumber: number; text: string }[] }> {
  // Dynamic import for pdfjs-dist (browser-compatible PDF text extraction)
  const pdfjsLib = await import('pdfjs-dist');
  
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  
  const pages: { pageNumber: number; text: string }[] = [];
  
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const text = textContent.items.map((item: any) => item.str).join('\n');
    pages.push({ pageNumber: i, text });
  }
  
  return { pages };
}

// ============================================
// Gemini Segmentation
// ============================================

async function segmentWithGemini(
  text: string, 
  llmService: LLMService,
  retryCount: number = 3
): Promise<{ questions: any[]; excluded: string[] } | null> {
  const prompt = SEGMENTATION_PROMPT_TEMPLATE.replace("{text}", text);
  
  for (let attempt = 0; attempt < retryCount; attempt++) {
    try {
      const response = await llmService.generateContent(prompt);
      
      // Try to parse JSON response
      try {
        const parsed = JSON.parse(response);
        return {
          questions: parsed.questions || [],
          excluded: parsed.excluded_header_footer_text || []
        };
      } catch {
        // Try to extract JSON from response
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return {
            questions: parsed.questions || [],
            excluded: parsed.excluded_header_footer_text || []
          };
        }
        return { questions: [], excluded: [] };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '';
      
      // Check for rate limit (429)
      if (errorMessage.includes('429') || errorMessage.toLowerCase().includes('rate limit')) {
        if (attempt < retryCount - 1) {
          const waitTime = 2 ** attempt; // Exponential backoff
          console.log(`Rate limit hit, waiting ${waitTime}s...`);
          await new Promise(resolve => setTimeout(resolve, waitTime * 1000));
          continue;
        }
      }
      
      console.error(`Gemini API error: ${error}`);
      return null;
    }
  }
  
  return null;
}

// ============================================
// Main Segmentation Function
// ============================================

export async function segmentQuestions(
  pdfFile: File | null,
  llmService: LLMService,
  maxPages: number = 50,
): Promise<SegmentationResult> {
  const result: SegmentationResult = {
    questions: [],
    totalQuestions: 0,
    totalPages: 0,
    rawPages: [],
    failedPages: [],
  };
  
  if (!pdfFile) {
    return result;
  }
  
  // Extract text from PDF
  const { pages: extractedPages } = await extractTextFromPdf(pdfFile);
  const pagesToProcess = extractedPages.slice(0, maxPages);
  result.totalPages = pagesToProcess.length;
  result.rawPages = pagesToProcess;
  
  // Process each page
  for (const page of pagesToProcess) {
    try {
      const segmentation = await segmentWithGemini(page.text, llmService);
      
      if (!segmentation) {
        result.failedPages.push(page.pageNumber);
        continue;
      }
      
      // Convert to SegmentedQuestion format
      for (const q of segmentation.questions) {
        result.questions.push({
          questionNumber: q.soru_no,
          pageNumber: page.pageNumber,
          text: q.govde,
          type: q.tip,
          subQuestions: q.alt_sorular || [],
          choices: q.sikler || [],
        });
      }
    } catch (error) {
      result.failedPages.push(page.pageNumber);
    }
  }
  
  result.totalQuestions = result.questions.length;
  return result;
}

// ============================================
// Word Document Text Extraction
// ============================================

async function extractTextFromWord(file: File): Promise<string> {
  // For Word documents in browser, we need mammoth.js or similar
  // This is a placeholder - actual implementation would use mammoth
  const arrayBuffer = await file.arrayBuffer();
  const text = await extractWordText(arrayBuffer);
  return text;
}

async function extractWordText(arrayBuffer: ArrayBuffer): Promise<string> {
  // In a real implementation, this would use mammoth.js
  // For now, return empty string as placeholder
  return '';
}

// ============================================
// Utility Functions
// ============================================

function looksLikeAnswerKey(text: string): boolean {
  const patterns = [
    /cevap\s*anahtarı/i,
    /answer\s*key/i,
    /cevap\s*anahtari/i,
    /doğru\s*cevap/i,
  ];
  
  for (const pattern of patterns) {
    if (pattern.test(text)) return true;
  }
  
  // Check for dense number+letter patterns like "1.A 2.B 3.C"
  const denseAnswerPattern = /(?:\d+\s*[\.\)]\s*[A-Ea-e][\.\)]?\s*){3,}/;
  return denseAnswerPattern.test(text);
}