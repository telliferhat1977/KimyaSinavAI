/**
 * Question Detector Service
 *
 * PDF sayfalarındaki soru bölgelerini tespit eder.
 *
 * Şu an: Mock implementasyon — örnek bounding box verileri döndürür.
 * Gelecek: Gerçek görüntü işleme/ML modeli buraya eklenecek.
 *
 * Değiştirmeden yeni strateji eklemek için IDetectorStrategy arayüzünü kullan.
 */

import type {BoundingBox, DetectionResult, DetectionStatus} from '../../types';

/* ============================================
   Strategy Interface
   ============================================ */
export interface IDetectorStrategy {
  name: string;
  detect(file: File, totalPages: number): Promise<BoundingBox[]>;
}

/* ============================================
   Mock Strategy (şu anki implementasyon)
   ============================================ */
export class MockDetectorStrategy implements IDetectorStrategy {
  name = 'mock';

  async detect(file: File, totalPages: number): Promise<BoundingBox[]> {
    // Gerçek PDF işleme simülasyonu: her sayfa için 2-4 soru
    const boxes: BoundingBox[] = [];
    const soruAdedi = [2, 3, 4];
    const a4Genislik = 595;  // A4 piksel (72 DPI)
    const a4Yukseklik = 842;

    for (let page = 1; page <= totalPages; page++) {
      const soruSayisi = soruAdedi[page % soruAdedi.length];
      const soruAraligi = Math.floor(a4Yukseklik / (soruSayisi + 2));
      const marginX = 50;
      const soruGenislik = a4Genislik - marginX * 2;
      const soruYukseklik = Math.floor(soruAraligi * 0.75);

      for (let q = 0; q < soruSayisi; q++) {
        // Her soruya küçük rastgele kayma ekle (gerçekçi görünsün)
        const offsetX = Math.floor(Math.random() * 30) + marginX;
        const offsetY = Math.floor(Math.random() * 20) + (q + 1) * soruAraligi;
        const w = soruGenislik - Math.floor(Math.random() * 40);
        const h = soruYukseklik + Math.floor(Math.random() * 60);

        boxes.push({
          page,
          questionNumber: q + 1,
          x: offsetX,
          y: offsetY,
          width: w,
          height: h,
        });
      }
    }

    return boxes;
  }
}

/* ============================================
   Detector Sınıfı
   ============================================ */
export class QuestionDetector {
  private strategy: IDetectorStrategy;
  private _status: DetectionStatus = 'bekliyor';
  private _result: DetectionResult | null = null;
  private _error: string | null = null;

  constructor(strategy?: IDetectorStrategy) {
    this.strategy = strategy ?? new MockDetectorStrategy();
  }

  get status(): DetectionStatus {
    return this._status;
  }

  get result(): DetectionResult | null {
    return this._result;
  }

  get error(): string | null {
    return this._error;
  }

  /**
   * Stratejiyi değiştirir (ileride gerçek algoritma için).
   */
  setStrategy(strategy: IDetectorStrategy): void {
    this.strategy = strategy;
  }

  /**
   * PDF dosyası üzerinde soru bölgesi tespiti yapar.
   *
   * @param file  PDF dosyası
   * @param fileId  UploadFile.id
   * @param totalPages  PDF'deki toplam sayfa sayısı (henüz gerçek PDF okuma yok)
   */
  async detect(
    file: File,
    fileId: string,
    totalPages: number,
  ): Promise<DetectionResult> {
    this._status = 'taranıyor';
    this._error = null;

    try {
      // Her sayfa için küçük bir gecikme (gerçek işlem simülasyonu)
      const delayPerPage = 150 + Math.floor(Math.random() * 200);

      // Zamanlayıcı: her sayfayı işliyormuş gibi
      for (let p = 1; p <= totalPages; p++) {
        await new Promise((resolve) => setTimeout(resolve, delayPerPage));
        // İlerleme callback'i burada çağrılabilir
      }

      const boxes = await this.strategy.detect(file, totalPages);

      const result: DetectionResult = {
        fileId,
        fileName: file.name,
        totalPages,
        boxes,
        generatedAt: new Date().toISOString(),
      };

      this._result = result;
      this._status = 'tamam';

      // localStorage'a kaydet
      this.saveToStorage(result);

      return result;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Beklenmeyen detector hatası';
      this._error = message;
      this._status = 'hata';
      throw new Error(message);
    }
  }

  /**
   * Detection sonucunu JSON olarak localStorage'a kaydeder.
   */
  private saveToStorage(result: DetectionResult): void {
    try {
      const key = `maarif-detection-${result.fileId}`;
      localStorage.setItem(key, JSON.stringify(result));
    } catch {
      // localStorage doluysa sessizce geç
    }
  }

  /**
   * Daha önce kaydedilmiş detection sonucunu getirir.
   */
  static getStoredResult(fileId: string): DetectionResult | null {
    try {
      const key = `maarif-detection-${fileId}`;
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as DetectionResult) : null;
    } catch {
      return null;
    }
  }

  /**
   * Detection sonucu JSON string olarak döndürür (export için).
   */
  static exportToJson(result: DetectionResult): string {
    return JSON.stringify(result, null, 2);
  }

  /**
   * Dosya adından sayfa sayısını tahmin eder.
   * Geçici çözüm — gerçek PDF okuma gelince kaldırılacak.
   */
  static estimatePageCount(fileName: string, fileSize: number): number {
    // PDF boyutuna göre sayfa sayısı tahmini (yaklaşık 50KB/sayfa)
    const estimatedFromSize = Math.max(1, Math.ceil(fileSize / 50000));
    // Dosya adındaki sayıyı dene
    const numberMatch = fileName.match(/(\d+)\s*sayfa/i);
    if (numberMatch) {
      return Math.min(parseInt(numberMatch[1], 10), 200);
    }
    // 10 sayfadan az ise varsayılan
    return Math.min(estimatedFromSize, 50);
  }
}