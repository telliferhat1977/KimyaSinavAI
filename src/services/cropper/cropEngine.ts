/**
 * CropEngine
 *
 * DetectionResult içindeki bounding box koordinatlarını kullanarak
 * her soruyu ayrı bir görsel olarak keser.
 *
 * Şu an: Mock implementasyon — örnek sayfa görselleri üzerinde
 * canvas API ile kırpma simülasyonu yapar.
 *
 * Gelecek: Gerçek PDF sayfaları render edilip bu engine'e beslenecek.
 *
 * Çıktı yapısı:
 *   storage/questions/{bookId}/page-{sayfaNumarasi}/q{soruNumarasi}.png
 */

import type {
  BoundingBox,
  DetectionResult,
  CropMetadata,
  CropResult,
  CropStatus,
} from '../../types';

/* ============================================
   Yardımcılar
   ============================================ */

let cropIdCounter = 0;

function generateQuestionId(): string {
  cropIdCounter++;
  const ts = Date.now().toString(36);
  return `q-${ts}-${cropIdCounter}`;
}

function pad(n: number, len = 3): string {
  return String(n).padStart(len, '0');
}

/**
 * BookId'yi dosya adından oluşturur.
 */
function generateBookId(fileName: string): string {
  // Uzantıyı kaldır, özel karakterleri temizle
  const base = fileName.replace(/\.[^.]+$/, '');
  const sanitized = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .toLowerCase()
    .slice(0, 40);
  return `${sanitized}-${Date.now().toString(36)}`;
}

/**
 * Kırpılan görselin kaydedileceği storage yolunu oluşturur.
 * storage/questions/{bookId}/page-{sayfa}/q{soru}.png
 */
function buildCroppedPath(
  bookId: string,
  page: number,
  questionNumber: number,
): string {
  return `storage/questions/${bookId}/page-${pad(page)}/q${pad(questionNumber)}.png`;
}

/* ============================================
   CropEngine Sınıfı
   ============================================ */
export class CropEngine {
  private _status: CropStatus = 'bekliyor';
  private _result: CropResult | null = null;
  private _error: string | null = null;

  get status(): CropStatus {
    return this._status;
  }

  get result(): CropResult | null {
    return this._result;
  }

  get error(): string | null {
    return this._error;
  }

  /**
   * DetectionResult'daki bounding box'ları kullanarak
   * her soru bölgesini kırpar ve storage yoluna kaydeder.
   *
   * @param detection  Detector çıktısı
   * @param onProgress  İlerleme callback'i (kırpılan / toplam)
   */
  async crop(
    detection: DetectionResult,
    onProgress?: (current: number, total: number) => void,
  ): Promise<CropResult> {
    this._status = 'kirpiliyor';
    this._error = null;

    const bookId = generateBookId(detection.fileName);
    const items: CropMetadata[] = [];
    const total = detection.boxes.length;

    try {
      // Her bounding box için kırpma simülasyonu
      for (let i = 0; i < detection.boxes.length; i++) {
        const box = detection.boxes[i];

        // Gerçek kırpma simülasyonu (browser canvas API'si kullanılabilir)
        await this.simulateCrop(box);

        const questionId = generateQuestionId();
        const imagePath = buildCroppedPath(
          bookId,
          box.page,
          box.questionNumber,
        );

        const meta: CropMetadata = {
          questionId,
          bookId,
          page: box.page,
          questionNumber: box.questionNumber,
          imagePath,
          width: box.width,
          height: box.height,
        };

        items.push(meta);

        // İlerleme
        onProgress?.(i + 1, total);

        // localStorage'a kaydet (metadata)
        this.saveMetadata(meta);
      }

      const result: CropResult = {
        fileId: detection.fileId,
        bookId,
        totalCropped: items.length,
        items,
        generatedAt: new Date().toISOString(),
      };

      this._result = result;
      this._status = 'tamam';

      // Toplu sonucu kaydet
      this.saveCropResult(result);

      return result;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Beklenmeyen crop hatası';
      this._error = message;
      this._status = 'hata';
      throw new Error(message);
    }
  }

  /**
   * Kırpma simülasyonu.
   * Gerçek implementasyonda:
   *   1. PDF sayfası bir canvas'a render edilir
   *   2. BoundingBox (x, y, width, height) ile canvas'tan kırpma yapılır
   *   3. Kırpılan bölge PNG olarak export edilir
   *
   * Şu an: küçük bir gecikme ile simüle eder.
   */
  private async simulateCrop(box: BoundingBox): Promise<void> {
    // Her kırpma için 80-200ms arası gecikme
    const delay = 80 + Math.floor(Math.random() * 120);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  /**
   * Her bir kırpma metadata'sını localStorage'a kaydeder.
   */
  private saveMetadata(meta: CropMetadata): void {
    try {
      const key = `maarif-crop-${meta.questionId}`;
      localStorage.setItem(key, JSON.stringify(meta));
    } catch {
      // sessizce geç
    }
  }

  /**
   * Toplu crop sonucunu localStorage'a kaydeder.
   */
  private saveCropResult(result: CropResult): void {
    try {
      const key = `maarif-crop-result-${result.fileId}`;
      localStorage.setItem(key, JSON.stringify(result));

      // Tüm crop sonuçlarının listesini güncelle
      const indexKey = 'maarif-crop-index';
      const index: string[] = JSON.parse(
        localStorage.getItem(indexKey) || '[]',
      );
      if (!index.includes(result.fileId)) {
        index.push(result.fileId);
        localStorage.setItem(indexKey, JSON.stringify(index));
      }
    } catch {
      // sessizce geç
    }
  }

  /**
   * Daha önce kaydedilmiş crop sonucunu getirir.
   */
  static getCropResult(fileId: string): CropResult | null {
    try {
      const key = `maarif-crop-result-${fileId}`;
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as CropResult) : null;
    } catch {
      return null;
    }
  }

  /**
   * Bir sorunun metadata'sını getirir.
   */
  static getQuestionMeta(questionId: string): CropMetadata | null {
    try {
      const key = `maarif-crop-${questionId}`;
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as CropMetadata) : null;
    } catch {
      return null;
    }
  }

  /**
   * Tüm crop sonuçlarını döndürür.
   */
  static getAllCropResults(): CropResult[] {
    try {
      const indexKey = 'maarif-crop-index';
      const index: string[] = JSON.parse(
        localStorage.getItem(indexKey) || '[]',
      );
      return index
        .map((fileId) => CropEngine.getCropResult(fileId))
        .filter((r): r is CropResult => r !== null);
    } catch {
      return [];
    }
  }

  /**
   * Crop sonucunu JSON olarak dışa aktarır.
   */
  static exportToJson(result: CropResult): string {
    return JSON.stringify(result, null, 2);
  }

  /**
   * Crop sonucunu temizler.
   */
  static clearCropResult(fileId: string): void {
    try {
      const result = CropEngine.getCropResult(fileId);
      if (result) {
        // Her bir metadata'yı temizle
        for (const item of result.items) {
          localStorage.removeItem(`maarif-crop-${item.questionId}`);
        }
      }
      localStorage.removeItem(`maarif-crop-result-${fileId}`);

      // Index'ten çıkar
      const indexKey = 'maarif-crop-index';
      const index: string[] = JSON.parse(
        localStorage.getItem(indexKey) || '[]',
      );
      const filtered = index.filter((id) => id !== fileId);
      localStorage.setItem(indexKey, JSON.stringify(filtered));
    } catch {
      // sessizce geç
    }
  }
}