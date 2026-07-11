/**
 * PaddleOCR Provider
 *
 * Communicates with the Python PaddleOCR backend service via HTTP.
 * The backend service must be running on localhost:8765.
 *
 * Features:
 * - PDF support via PyMuPDF rendering at 600 DPI
 * - Returns text, confidence, and bounding boxes per page
 * - Returns high-res image (image_base64) for OCR Layout display
 * - Preserves reading order
 * - No AI/LLM, no question detection, no JSON generation, no classification
 */

import type {OcrResult, CropMetadata} from '../../types';

/* ============================================
   PaddleOCR Page Result (from backend)
   ============================================ */
export interface PaddleOcrBlock {
  text: string;
  confidence: number;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
}

export interface PaddleOcrPageResult {
  page: number;
  text: string;
  confidence: number;
  blocks: PaddleOcrBlock[];
  questions?: PaddleOcrQuestion[];  // A2+A3: Grouped questions
  grouped_blocks?: PaddleOcrBlock[];  // Blocks with type info
  image_base64?: string;
  review_required?: boolean;  // A4: Low confidence flag
  debug?: PaddleOcrDebugInfo;
  error?: string;
}

export interface PaddleOcrDebugInfo {
  page: number;
  render_dpi: number;
  image_width: number;
  image_height: number;
  png_size_kb: number;
  ocr_time_ms: number;
  detected_blocks: number;
}

export interface PaddleOcrRegionResult {
  page: number;
  region_bbox: [number, number, number, number];
  text: string;
  confidence: number;
  blocks: PaddleOcrBlock[];
  debug?: {
    render_dpi?: number;
    region_only?: boolean;
    fast_layout?: boolean;
  };
}

export interface PaddleOcrQuestion {
  soru_no: string;
  govde: string;
  tip: 'acik_uclu' | 'coktan_secmeli' | 'belirsiz';
  alt_sorular: Array<{ harf: string; metin: string }>;
  bbox_referanslari: Array<[number, number, number, number]>;
  sayfa: number;
  review_gerekli?: boolean;
}

export interface PaddleOcrResponse {
  pages: PaddleOcrPageResult[];
  total_pages: number;
  error?: string;
}

/* ============================================
   Interface
   ============================================ */
export interface IOcrProvider {
  readonly name: string;
  recognize(image: Blob, meta: CropMetadata): Promise<OcrResult>;
}

/* ============================================
   PaddleOCR Provider
   ============================================ */
export class PaddleOcrProvider implements IOcrProvider {
  readonly name = 'paddleocr';
  private backendUrl: string;

  constructor(backendUrl: string = 'http://127.0.0.1:8765') {
    this.backendUrl = backendUrl;
  }

  /**
   * Recognize text from a cropped image using PaddleOCR.
   * This is used for individual question images from the crop engine.
   */
  async recognize(image: Blob, meta: CropMetadata): Promise<OcrResult> {
    try {
      // Convert blob to base64 for sending to backend
      const base64 = await this.blobToBase64(image);

      const response = await fetch(`${this.backendUrl}/ocr-image`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          image: base64,
          page: meta.page,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(
          (errData as any).error || `PaddleOCR backend error: ${response.status}`,
        );
      }

      const data: PaddleOcrPageResult = await response.json();

      return {
        questionId: meta.questionId,
        bookId: meta.bookId,
        page: meta.page,
        questionNumber: meta.questionNumber,
        text: data.text || '',
        confidence: data.confidence || 0,
        language: 'tr',
        blocks: data.blocks || [],
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'PaddleOCR recognition failed';
      throw new Error(`PaddleOCR error: ${message}`);
    }
  }

  /**
   * Process a PDF file directly via the backend.
   * Returns per-page OCR results with text, confidence, bounding boxes, and high-res images.
   */
  async processPdf(
    filePath: string,
    pages?: number[],
  ): Promise<PaddleOcrResponse> {
    // Prefer the base64 upload endpoint because browsers cannot share
    // blob URLs with the Python backend.
    if (filePath.startsWith('blob:')) {
      return this.processPdfBase64(filePath, pages);
    }

    const response = await fetch(`${this.backendUrl}/ocr`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        file_path: filePath,
        pages: pages || [],
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(
        (errData as any).error || `PaddleOCR backend error: ${response.status}`,
      );
    }

    return response.json();
  }

  /**
   * Upload a PDF as base64 and run OCR via the backend.
   * This avoids filesystem path issues when the frontend only has a blob URL.
   */
  async processPdfBase64(
    blobUrl: string,
    pages?: number[],
  ): Promise<PaddleOcrResponse> {
    const response = await fetch(blobUrl);
    if (!response.ok) {
      throw new Error(`Failed to load PDF blob: ${response.status}`);
    }

    const blob = await response.blob();
    const base64 = await this.blobToBase64(blob);

    const ocrResponse = await fetch(`${this.backendUrl}/ocr-pdf-base64`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        pdf_base64: base64,
        pages: pages || [],
      }),
    });

    if (!ocrResponse.ok) {
      const errData = await ocrResponse.json().catch(() => ({}));
      throw new Error(
        (errData as any).error || `PaddleOCR backend error: ${ocrResponse.status}`,
      );
    }

    return ocrResponse.json();
  }

  /**
   * Process a single PDF page via the backend.
   * Used for lazy page loading - only processes the requested page.
   * @param dpi - Optional DPI override (default: 300)
   */
  async processPdfSinglePage(
    blobUrl: string,
    pageNumber: number,
    dpi?: number,
  ): Promise<PaddleOcrPageResult> {
    const response = await fetch(blobUrl);
    if (!response.ok) {
      throw new Error(`Failed to load PDF blob: ${response.status}`);
    }

    const blob = await response.blob();
    const base64 = await this.blobToBase64(blob);

    const ocrResponse = await fetch(`${this.backendUrl}/ocr-pdf-single-page`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        pdf_base64: base64,
        page: pageNumber,
        dpi: dpi || 300,  // B1: Default 300 DPI
      }),
    });

    if (!ocrResponse.ok) {
      const errData = await ocrResponse.json().catch(() => ({}));
      throw new Error(
        (errData as any).error || `PaddleOCR backend error: ${ocrResponse.status}`,
      );
    }

    return ocrResponse.json();
  }

  /**
   * Process a specific region of a PDF page at high DPI.
   * B2: Crop-then-OCR approach - only process selected region.
   */
  async processPdfSinglePageRegion(
    blobUrl: string,
    pageNumber: number,
    bbox: [number, number, number, number],
  ): Promise<PaddleOcrRegionResult> {
    const response = await fetch(blobUrl);
    if (!response.ok) {
      throw new Error(`Failed to load PDF blob: ${response.status}`);
    }

    const blob = await response.blob();
    const base64 = await this.blobToBase64(blob);

    const ocrResponse = await fetch(`${this.backendUrl}/ocr-pdf-single-page-region`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        pdf_base64: base64,
        page: pageNumber,
        bbox: bbox,
      }),
    });

    if (!ocrResponse.ok) {
      const errData = await ocrResponse.json().catch(() => ({}));
      throw new Error(
        (errData as any).error || `Regional OCR error: ${ocrResponse.status}`,
      );
    }

    return ocrResponse.json();
  }

  /**
   * Fast low-DPI layout detection for initial page preview.
   * B2: Two-stage OCR - fast layout first, then regional high-DPI as needed.
   */
  async processOcrLayoutFast(
    blobUrl: string,
    pageNumber: number,
  ): Promise<PaddleOcrPageResult> {
    const response = await fetch(blobUrl);
    if (!response.ok) {
      throw new Error(`Failed to load PDF blob: ${response.status}`);
    }

    const blob = await response.blob();
    const base64 = await this.blobToBase64(blob);

    const ocrResponse = await fetch(`${this.backendUrl}/ocr-layout-fast`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        pdf_base64: base64,
        page: pageNumber,
      }),
    });

    if (!ocrResponse.ok) {
      const errData = await ocrResponse.json().catch(() => ({}));
      throw new Error(
        (errData as any).error || `Layout fast error: ${ocrResponse.status}`,
      );
    }

    return ocrResponse.json();
  }

  /**
   * Get cache info including prefetch status for UI display.
   * B4: Show prefetch count in cache indicator.
   */
  async getCacheStatus(): Promise<{ size: number; prefetchPending: number }> {
    try {
      const response = await fetch(`${this.backendUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) {
        const data = await response.json();
        return {
          size: 0, // Will be merged with frontend cache count
          prefetchPending: data.prefetch_pending || 0,
        };
      }
    } catch {
      // Backend not reachable
    }
    return { size: 0, prefetchPending: 0 };
  }

  /**
   * Check if the PaddleOCR backend is running.
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.backendUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(3000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Start the PaddleOCR backend process if not running.
   * Returns true if the backend is running after the attempt.
   */
  static async ensureRunning(
    backendUrl: string = 'http://127.0.0.1:8765',
  ): Promise<boolean> {
    try {
      const check = await fetch(`${backendUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      if (check.ok) return true;
    } catch {
      // Backend not running
    }

    // Backend is not running - inform the user to start it manually
    console.warn(
      'PaddleOCR backend is not running. Please start it manually:\n' +
        '  python backend/ocr_service.py\n' +
        'Or the OCR preview will use pdfjs-dist as a fallback for basic text extraction.'
    );
    return false;
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        // Remove the data URL prefix (e.g., "data:image/png;base64,")
        const base64 = result.split(',')[1] || result;
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
}