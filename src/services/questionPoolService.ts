/**
 * Question Pool Service
 *
 * Parser ve ClassificationEngine'den gelen verileri
 * Question Pool veritabanına kaydeder.
 */

import type { Question } from '../types';
import { getAllQuestions, saveQuestion, existsByQuestionText } from './questionPoolDatabase';

export type SaveQuestionResult = {
  success: boolean;
  question: Question;
  duplicate: boolean;
  message: string;
};

/**
 * Yeni soruyu kaydet.
 * Aynı questionText varsa duplicate=true döner ve kaydetmez.
 */
export async function saveQuestionToPool(question: Question): Promise<SaveQuestionResult> {
  // Basit duplicate kontrolü: aynı soru metni var mı?
  const duplicate = existsByQuestionText(question.questionText);

  if (duplicate) {
    return {
      success: true,
      question,
      duplicate: true,
      message: 'Bu soru zaten havuzda mevcut.',
    };
  }

  // Yeni kayıt: veritabanına ekle
  saveQuestion(question);

  return {
    success: true,
    question,
    duplicate: false,
    message: 'Soru başarıyla havuzda eklendi.',
  };
}

/**
 * Tüm soruları getir.
 */
export async function getQuestions(): Promise<Question[]> {
  return getAllQuestions();
}

/**
 * Soru sil.
 */
export async function removeQuestion(id: string): Promise<void> {
  // deleteQuestion import edilmeli; database modülünden.
  // Burada modüler yapı için tekrar import ediyoruz.
  const { deleteQuestion } = await import('./questionPoolDatabase');
  return deleteQuestion(id);
}