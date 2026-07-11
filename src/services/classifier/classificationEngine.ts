/**
 * ClassificationEngine
 *
 * ParserEngine tarafından oluşturulan QuestionDTO'ları
 * LLMService üzerinden MEB Kimya kazanımlarıyla eşleştirir.
 *
 * Özellikler:
 * - LLMService.classifyQuestion() kullanır
 * - Confidence %80'in altında ise reviewRequired=true
 * - Hata olursa PENDING_REVIEW olarak kaydeder
 * - Sonuçları localStorage'a kaydeder
 */

import type {
  QuestionDTO,
  ClassificationResult,
  ClassificationProcessResult,
  ParseResult,
} from '../../types';
import {LLMService} from '../llm/llmService';

/* ============================================
   Yardımcılar
   ============================================ */

function classifierStorageKey(fileId: string): string {
  return `maarif-classifier-${fileId}`;
}

/* ============================================
   ClassificationEngine Sınıfı
   ============================================ */
export class ClassificationEngine {
  private llm: LLMService;

  constructor(llm?: LLMService) {
    this.llm = llm ?? new LLMService();
  }

  /**
   * Parser sonucunu alıp her soruyu sınıflandırır.
   *
   * @param parseResult ParserEngine çıktısı
   * @param onProgress İlerleme callback (işlenen / toplam)
   */
  async classify(
    parseResult: ParseResult,
    onProgress?: (current: number, total: number) => void,
  ): Promise<ClassificationProcessResult> {
    const items: ClassificationResult[] = [];
    const errors: Array<{questionId: string; error: string}> = [];
    const total = parseResult.items.length;

    for (let i = 0; i < total; i++) {
      const dto = parseResult.items[i];

      try {
        const result = await this.llm.classifyQuestion(dto);
        items.push(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Sınıflandırma hatası';
        errors.push({questionId: dto.id, error: message});

        // Hata olsa da kaydet — PENDING_REVIEW olarak işaretle
        items.push({
          questionId: dto.id,
          questionNumber: dto.questionNumber,
          learningOutcomeCode: '',
          learningOutcomeText: '',
          confidence: 0,
          difficulty: 'Orta',
          bloomLevel: '',
          estimatedMinutes: 0,
          reason: `Hata: ${message}`,
          reviewRequired: true,
        });
      }

      onProgress?.(i + 1, total);
    }

    const result: ClassificationProcessResult = {
      fileId: parseResult.fileId,
      totalClassified: items.length,
      items,
      errors,
      generatedAt: new Date().toISOString(),
    };

    this.saveToStorage(result);
    return result;
  }

  /**
   * Classification sonucunu localStorage'a kaydeder.
   */
  private saveToStorage(result: ClassificationProcessResult): void {
    try {
      const key = classifierStorageKey(result.fileId);
      localStorage.setItem(key, JSON.stringify(result));

      // Index
      const indexKey = 'maarif-classifier-index';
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
   * Kaydedilmiş sonucu getirir.
   */
  static getResult(fileId: string): ClassificationProcessResult | null {
    try {
      const key = classifierStorageKey(fileId);
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as ClassificationProcessResult) : null;
    } catch {
      return null;
    }
  }

  /**
   * Tüm sonuçları getirir.
   */
  static getAllResults(): ClassificationProcessResult[] {
    try {
      const indexKey = 'maarif-classifier-index';
      const index: string[] = JSON.parse(localStorage.getItem(indexKey) || '[]');
      return index
        .map((fileId) => ClassificationEngine.getResult(fileId))
        .filter((r): r is ClassificationProcessResult => r !== null);
    } catch {
      return [];
    }
  }

  /**
   * JSON olarak dışa aktarır.
   */
  static exportToJson(result: ClassificationProcessResult): string {
    return JSON.stringify(result, null, 2);
  }

  /**
   * Sonucu temizler.
   */
  static clearResult(fileId: string): void {
    try {
      localStorage.removeItem(classifierStorageKey(fileId));

      const indexKey = 'maarif-classifier-index';
      const index: string[] = JSON.parse(localStorage.getItem(indexKey) || '[]');
      const filtered = index.filter((id) => id !== fileId);
      localStorage.setItem(indexKey, JSON.stringify(filtered));
    } catch {
      // sessizce geç
    }
  }
}