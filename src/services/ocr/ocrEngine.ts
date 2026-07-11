/**
 * OcrEngine
 *
 * Integrates with the PaddleOCR backend service for text recognition.
 * Supports both individual image OCR and full PDF processing.
 *
 * Features:
 * - Uses PaddleOcrProvider as the only OCR engine
 * - Returns text, confidence scores, and bounding boxes per page
 * - Preserves reading order
 * - No AI/LLM, no question detection, no JSON generation, no classification
 * - Results are cached in localStorage
 */

import type {OcrResult, OcrProcessResult, OcrStatus, CropResult, CropMetadata} from '../../types';
import {PaddleOcrProvider, type PaddleOcrPageResult} from './ocrProvider';

/* ============================================
   Yardımcılar
   ============================================ */

function ocrStorageKey(fileId: string): string {
  return `maarif-ocr-${fileId}`;
}

function buildOcrImagePath(meta: CropMetadata): string {
  const page = String(meta.page).padStart(3, '0');
  const q = String(meta.questionNumber).padStart(3, '0');
  return `storage/questions/${meta.bookId}/page-${page}/q${q}.png`;
}

/* ============================================
   OcrEngine Sınıfı
   ============================================ */
export class OcrEngine {
  private provider: PaddleOcrProvider;
  private _status: OcrStatus = 'bekliyor';
  private _result: OcrProcessResult | null = null;
  private _error: string | null = null;

  constructor(provider?: PaddleOcrProvider) {
    this.provider = provider ?? new PaddleOcrProvider();
  }

  get status(): OcrStatus {
    return this._status;
  }

  get result(): OcrProcessResult | null {
    return this._result;
  }

  get error(): string | null {
    return this._error;
  }

  /**
   * Ensure the PaddleOCR backend is running.
   * If not, attempts to start it or warns the user.
   */
  static async ensureBackendRunning(): Promise<boolean> {
    return PaddleOcrProvider.ensureRunning();
  }

  /**
   * Process a PDF file directly via PaddleOCR backend.
   * Returns per-page results with text, confidence, and bounding boxes.
   */
  async processPdf(
    filePath: string,
    pages?: number[],
    onProgress?: (current: number, total: number) => void,
  ): Promise<PaddleOcrPageResult[]> {
    this._status = 'isleniyor';
    this._error = null;

    try {
      const response = await this.provider.processPdf(filePath, pages);
      const results = response.pages || [];

      if (onProgress && results.length > 0) {
        onProgress(results.length, results.length);
      }

      this._status = 'tamam';
      return results;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'PDF OCR işlemi başarısız';
      this._error = message;
      this._status = 'hata';
      throw err;
    }
  }

  /**
   * Birden fazla crop sonucunu sırayla OCR ile işler.
   *
   * @param cropResult  CropEngine çıktısı
   * @param onProgress  İlerleme callback (işlenen / toplam)
   */
  async process(
    cropResult: CropResult,
    onProgress?: (current: number, total: number) => void,
  ): Promise<OcrProcessResult> {
    this._status = 'isleniyor';
    this._error = null;

    const items: OcrResult[] = [];
    const errors: Array<{questionId: string; error: string}> = [];
    const total = cropResult.items.length;

    for (let i = 0; i < total; i++) {
      const meta = cropResult.items[i];

      try {
        // In production, load the actual cropped image blob
        // For now, we load from the stored image path
        const imageBlob = await this.loadImageBlob(meta.imagePath);

        const ocrResult = await this.provider.recognize(imageBlob, meta);
        items.push(ocrResult);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Beklenmeyen OCR hatası';
        errors.push({questionId: meta.questionId, error: message});
      }

      onProgress?.(i + 1, total);
    }

    const result: OcrProcessResult = {
      fileId: cropResult.fileId,
      bookId: cropResult.bookId,
      totalProcessed: items.length,
      items,
      errors,
      generatedAt: new Date().toISOString(),
    };

    this._result = result;
    this._status = errors.length === total ? 'hata' : 'tamam';

    if (this._status === 'hata') {
      this._error = 'Tüm sorular için OCR başarısız oldu.';
    }

    this.saveToStorage(result);
    return result;
  }

  /**
   * Load an image blob from a storage path.
   * For browser environments, fetches from the public URL.
   */
  private async loadImageBlob(imagePath: string): Promise<Blob> {
    try {
      const response = await fetch(imagePath);
      if (!response.ok) {
        throw new Error(`Failed to load image: ${response.status}`);
      }
      return response.blob();
    } catch {
      // Fallback: return an empty blob
      console.warn(`Could not load image at ${imagePath}, using empty blob`);
      return new Blob([''], {type: 'image/png'});
    }
  }

  /**
   * OCR sonucunu localStorage'a kaydeder.
   */
  private saveToStorage(result: OcrProcessResult): void {
    try {
      const key = ocrStorageKey(result.fileId);
      localStorage.setItem(key, JSON.stringify(result));

      // İndex güncelle
      const indexKey = 'maarif-ocr-index';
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
   * Kaydedilmiş OCR sonucunu getirir.
   */
  static getResult(fileId: string): OcrProcessResult | null {
    try {
      const key = ocrStorageKey(fileId);
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as OcrProcessResult) : null;
    } catch {
      return null;
    }
  }

  /**
   * Tüm OCR sonuçlarını getirir.
   */
  static getAllResults(): OcrProcessResult[] {
    try {
      const indexKey = 'maarif-ocr-index';
      const index: string[] = JSON.parse(localStorage.getItem(indexKey) || '[]');
      return index
        .map((fileId) => OcrEngine.getResult(fileId))
        .filter((r): r is OcrProcessResult => r !== null);
    } catch {
      return [];
    }
  }

  /**
   * OCR sonucunu JSON olarak dışa aktarır.
   */
  static exportToJson(result: OcrProcessResult): string {
    return JSON.stringify(result, null, 2);
  }

  /**
   * OCR sonucunu temizler.
   */
  static clearResult(fileId: string): void {
    try {
      const result = OcrEngine.getResult(fileId);
      if (result) {
        localStorage.removeItem(ocrStorageKey(fileId));
      }

      const indexKey = 'maarif-ocr-index';
      const index: string[] = JSON.parse(localStorage.getItem(indexKey) || '[]');
      const filtered = index.filter((id) => id !== fileId);
      localStorage.setItem(indexKey, JSON.stringify(filtered));
    } catch {
      // sessizce geç
    }
  }
}

export {PaddleOcrProvider} from './ocrProvider';
export type {PaddleOcrPageResult, PaddleOcrBlock, PaddleOcrResponse} from './ocrProvider';