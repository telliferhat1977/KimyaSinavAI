/**
 * OCR Page Cache
 *
 * Caches processed OCR pages in memory to avoid redundant processing.
 * Supports lazy page loading and background prefetch.
 */

import type { PaddleOcrPageResult } from './ocrProvider';

type OcrCacheEntry = {
  data: PaddleOcrPageResult;
  timestamp: number;
  isPrefetch?: boolean;  // B4: Mark prefetch entries
};

export class OcrPageCache {
  private cache: Map<number, OcrCacheEntry> = new Map();
  private maxAgeMs: number = 5 * 60 * 1000; // 5 minutes default
  private prefetchCount: number = 0;  // B4: Track prefetch entries

  /**
   * Get a cached page result if available and not expired.
   */
  get(pageNumber: number): PaddleOcrPageResult | null {
    const entry = this.cache.get(pageNumber);
    if (!entry) return null;

    // Check if expired
    if (Date.now() - entry.timestamp > this.maxAgeMs) {
      this.cache.delete(pageNumber);
      if (entry.isPrefetch) {
        this.prefetchCount = Math.max(0, this.prefetchCount - 1);
      }
      return null;
    }

    return entry.data;
  }

  /**
   * Store a page result in the cache.
   * @param isPrefetch - If true, marks this as a prefetch entry (B4)
   */
  set(pageNumber: number, data: PaddleOcrPageResult, isPrefetch: boolean = false): void {
    // If replacing an existing prefetch entry, update counter
    const existing = this.cache.get(pageNumber);
    if (existing && existing.isPrefetch && !isPrefetch) {
      this.prefetchCount = Math.max(0, this.prefetchCount - 1);
    }
    
    if (isPrefetch && !existing) {
      this.prefetchCount++;
    }

    this.cache.set(pageNumber, {
      data,
      timestamp: Date.now(),
      isPrefetch,
    });
  }

  /**
   * Check if a page is cached.
   */
  has(pageNumber: number): boolean {
    return this.cache.has(pageNumber);
  }

  /**
   * Clear all cached entries.
   */
  clear(): void {
    this.cache.clear();
    this.prefetchCount = 0;
  }

  /**
   * Get count of cached pages.
   */
  get size(): number {
    return this.cache.size;
  }

  /**
   * B4: Get count of prefetch pages in cache.
   */
  get prefetchPages(): number {
    return this.prefetchCount;
  }
}

// Singleton instance
export const ocrPageCache = new OcrPageCache();
