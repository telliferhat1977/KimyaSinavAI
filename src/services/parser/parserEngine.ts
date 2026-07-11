/**
 * ParserEngine
 *
 * OCR çıktısını yapılandırılmış QuestionDTO'ya dönüştürür.
 *
 * Özellikler:
 * - OCR metninden soru metnini ayıklar
 * - A/B/C/D/E şıklarını farklı formatlardan tanır
 * - Görsel varlığını tespit eder
 * - Hata olursa kaydeder, akışı durdurur
 * - Sonuçları localStorage'a kaydeder
 */

import type {QuestionDTO, ParseResult, ParseStatus, OcrResult, OcrProcessResult} from '../../types';

/* ============================================
   Yardımcılar
   ============================================ */

function parserStorageKey(fileId: string): string {
  return `maarif-parser-${fileId}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* ============================================
   ParserEngine Sınıfı
   ============================================ */
export class ParserEngine {
  private _status: ParseStatus = 'bekliyor';
  private _result: ParseResult | null = null;
  private _error: string | null = null;

  get status(): ParseStatus {
    return this._status;
  }

  get result(): ParseResult | null {
    return this._result;
  }

  get error(): string | null {
    return this._error;
  }

  /**
   * OCR sonucunu parse edip QuestionDTO listesi oluşturur.
   *
   * @param ocrResult  OcrEngine çıktısı
   * @param onProgress İlerleme callback (işlenen / toplam)
   */
  async parse(
    ocrResult: OcrProcessResult,
    onProgress?: (current: number, total: number) => void,
  ): Promise<ParseResult> {
    this._status = 'ayristiriliyor';
    this._error = null;

    const items: QuestionDTO[] = [];
    const errors: Array<{questionId: string; error: string}> = [];
    const total = ocrResult.items.length;

    for (let i = 0; i < total; i++) {
      const ocrItem = ocrResult.items[i];

      try {
        const dto = this.parseOcrItem(ocrItem);
        items.push(dto);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Parse hatası';
        errors.push({questionId: ocrItem.questionId, error: message});

        // Hata olsa da kaydet
        items.push(this.createFailedDto(ocrItem, message));
      }

      onProgress?.(i + 1, total);
    }

    const result: ParseResult = {
      fileId: ocrResult.fileId,
      bookId: ocrResult.bookId,
      totalParsed: items.length,
      items,
      errors,
      generatedAt: new Date().toISOString(),
    };

    this._result = result;
    this._status = errors.length === total ? 'hata' : 'tamam';

    if (this._status === 'hata') {
      this._error = 'Tüm sorular parse edilemedi.';
    }

    this.saveToStorage(result);
    return result;
  }

  /**
   * Tek bir OCR sonucunu QuestionDTO'ya dönüştürür.
   */
  private parseOcrItem(ocrItem: OcrResult): QuestionDTO {
    const {text, confidence, questionId, bookId, page, questionNumber} = ocrItem;

    // Şıkları ayıkle
    const {questionText, choices} = this.extractChoices(text);

    // Görsel kontrolü
    const hasImage = /\[GÖRSEL\]|\[RESIM\]|\[IMAGE\]|görsel|resim/i.test(text);
    const imagePath = ocrItem.bookId ? `storage/questions/${bookId}/page-${String(page).padStart(3,'0')}/q${String(questionNumber).padStart(3,'0')}.png` : '';

    // Parse durumu
    const hasValidChoices = Object.values(choices).some((v) => v.trim().length > 0);
    const parseStatus: QuestionDTO['parseStatus'] = hasValidChoices ? 'SUCCESS' : 'PARTIAL';

    return {
      id: questionId,
      bookId,
      page,
      questionNumber,
      questionText: questionText.trim(),
      choices,
      hasImage,
      imagePath,
      ocrConfidence: confidence,
      parseStatus,
    };
  }

  /**
   * OCR metninden soru metni ve şıkları ayıklar.
   *
   * Desteklenen şık formatları:
   * - A)
   * - A.
   * - A-
   * - (A)
   * - a)
   * - A)
   */
  private extractChoices(text: string): {
    questionText: string;
    choices: {A: string; B: string; C: string; D: string; E: string};
  } {
    const choices: {A: string; B: string; C: string; D: string; E: string} = {
      A: '',
      B: '',
      C: '',
      D: '',
      E: '',
    };

    // Şık kalıpları (büyük/küçük harf duyarlı, en yaygını önce)
    const choicePatterns = [
      /(?:^|\n)\s*([A-E])[.)]\s*(.+?)(?=(?:\n\s*[A-E][.)]\s*)|$)/gi,
      /(?:^|\n)\s*\(?([A-E])\)[.)]?\s*(.+?)(?=(?:\n\s*\(?[A-E]\)?[.)]?\s*)|$)/gi,
      /(?:^|\n)\s*([A-E])\s*-\s*(.+?)(?=(?:\n\s*[A-E]\s*-\s*)|$)/gi,
    ];

    let matches: Array<{letter: string; text: string}> = [];

    for (const pattern of choicePatterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        const letter = match[1].toUpperCase();
        const choiceText = match[2].trim();
        if (!matches.some((m) => m.letter === letter)) {
          matches.push({letter, text: choiceText});
        }
      }
      if (matches.length >= 2) break;
    }

    // Şıkları doldur
    for (const match of matches) {
      choices[match.letter as keyof typeof choices] = match.text;
    }

    // Soru metni: ilk şıkten önceki kısım
    const firstChoiceIndex = this.findFirstChoiceIndex(text);
    let questionText = '';
    if (firstChoiceIndex >= 0) {
      questionText = text.slice(0, firstChoiceIndex);
    } else {
      questionText = text;
    }

    // Temizlik
    questionText = questionText
      .replace(/\[GÖRSEL\]|\[RESIM\]|\[IMAGE\]/gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return {questionText, choices};
  }

  /**
   * Metinde ilk şık kalıbasının başladığı yeri bulur.
   */
  private findFirstChoiceIndex(text: string): number {
    const patterns = [
      /\n\s*A[.)]\s/,
      /\n\s*\(A\)\s/,
      /\n\s*A\s*-\s/,
    ];

    let minIndex = -1;
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match && match.index !== undefined) {
        if (minIndex === -1 || match.index < minIndex) {
          minIndex = match.index;
        }
      }
    }

    return minIndex;
  }

  /**
   * Başarısız parse durumunda basit DTO oluşturur.
   */
  private createFailedDto(ocrItem: OcrResult, error: string): QuestionDTO {
    return {
      id: ocrItem.questionId,
      bookId: ocrItem.bookId,
      page: ocrItem.page,
      questionNumber: ocrItem.questionNumber,
      questionText: ocrItem.text,
      choices: {A: '', B: '', C: '', D: '', E: ''},
      hasImage: false,
      imagePath: '',
      ocrConfidence: ocrItem.confidence,
      parseStatus: 'FAILED',
    };
  }

  /**
   * Parse sonucunu localStorage'a kaydeder.
   */
  private saveToStorage(result: ParseResult): void {
    try {
      const key = parserStorageKey(result.fileId);
      localStorage.setItem(key, JSON.stringify(result));

      // Index
      const indexKey = 'maarif-parser-index';
      const index: string[] = JSON.parse(localStorage.getItem(indexKey) || '[]');
      if (!index.includes(result.fileId)) {
        index.push(result.fileId);
        localStorage.setItem(indexKey, JSON.stringify(index));
      }
    } catch {
      // sessizce geç
    }
  }

  /**
   * Kaydedilmiş parse sonucunu getirir.
   */
  static getResult(fileId: string): ParseResult | null {
    try {
      const key = parserStorageKey(fileId);
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as ParseResult) : null;
    } catch {
      return null;
    }
  }

  /**
   * Tüm parse sonuçlarını getirir.
   */
  static getAllResults(): ParseResult[] {
    try {
      const indexKey = 'maarif-parser-index';
      const index: string[] = JSON.parse(localStorage.getItem(indexKey) || '[]');
      return index
        .map((fileId) => ParserEngine.getResult(fileId))
        .filter((r): r is ParseResult => r !== null);
    } catch {
      return [];
    }
  }

  /**
   * Parse sonucunu JSON olarak dışa aktarır.
   */
  static exportToJson(result: ParseResult): string {
    return JSON.stringify(result, null, 2);
  }

  /**
   * Parse sonucunu temizler.
   */
  static clearResult(fileId: string): void {
    try {
      const result = ParserEngine.getResult(fileId);
      if (result) {
        localStorage.removeItem(parserStorageKey(fileId));
      }

      const indexKey = 'maarif-parser-index';
      const index: string[] = JSON.parse(localStorage.getItem(indexKey) || '[]');
      const filtered = index.filter((id) => id !== fileId);
      localStorage.setItem(indexKey, JSON.stringify(filtered));
    } catch {
      // sessizce geç
    }
  }

  /**
   * OCR sonucunu doğrudan parse eder (kısa yol).
   */
  static async quickParse(ocrResult: OcrProcessResult): Promise<ParseResult> {
    const engine = new ParserEngine();
    return engine.parse(ocrResult);
  }
}