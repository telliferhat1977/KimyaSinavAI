/**
 * Question Pool Database
 *
 * localStorage tabanlı basit veritabanı implementasyonu.
 * İleride Supabase'e geçiş yapılacak.
 */

import type { Question } from '../types';

const STORAGE_KEY = 'maarif-question-pool';

/**
 * Tüm soruları getir.
 */
export function getAllQuestions(): Question[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/**
 * Soru kaydet (ekle veya güncelle).
 */
export function saveQuestion(question: Question): void {
  try {
    const existing = getAllQuestions();
    const idx = existing.findIndex((q) => q.id === question.id);
    if (idx >= 0) {
      existing[idx] = question;
    } else {
      existing.push(question);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // sessizce geç
  }
}

/**
 * Soru sil.
 */
export function deleteQuestion(id: string): void {
  try {
    const existing = getAllQuestions();
    const filtered = existing.filter((q) => q.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // sessizce geç
  }
}

/**
 * Aynı questionText'te soru var mı kontrol et.
 */
export function existsByQuestionText(questionText: string): boolean {
  try {
    const existing = getAllQuestions();
    return existing.some(
      (q) => q.questionText.trim().toLowerCase() === questionText.trim().toLowerCase(),
    );
  } catch {
    return false;
  }
}