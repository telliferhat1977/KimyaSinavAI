/**
 * Learning Outcome Database
 *
 * localStorage tabanlı basit veritabanı implementasyonu.
 */

import type { LearningOutcome } from "../types";

const STORAGE_KEY = "maarif-learning-outcomes";

/**
 * Tüm öğrenim çıktılarını getir.
 */
export function getAllLearningOutcomes(): LearningOutcome[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/**
 * Öğrenim çıktısı kaydet (ekle veya güncelle).
 */
export function saveLearningOutcome(outcome: LearningOutcome): void {
  try {
    const existing = getAllLearningOutcomes();
    // For simplicity, we are adding new outcomes. If an update logic is needed,
    // an ID should be added to LearningOutcome type and used here.
    existing.push(outcome);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // sessizce geç
  }
}

/**
 * Aynı kazanım kodu ve sınıfa sahip öğrenim çıktısı var mı kontrol et.
 */
export function existsByLearningOutcomeCode(grade: number, learningOutcomeCode: string): boolean {
  try {
    const existing = getAllLearningOutcomes();
    return existing.some(
      (lo) => lo.grade === grade && lo.learningOutcomeCode.trim().toLowerCase() === learningOutcomeCode.trim().toLowerCase()
    );
  } catch {
    return false;
  }
}
