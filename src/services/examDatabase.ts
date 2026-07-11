/**
 * Exam Database
 *
 * localStorage tabanlı sınav yönetimi.
 */

import type { Exam } from '../types';

const STORAGE_KEY = 'maarif-exams';

export function getAllExams(): Exam[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExam(exam: Exam): void {
  try {
    const existing = getAllExams();
    const idx = existing.findIndex((e) => e.id === exam.id);
    if (idx >= 0) {
      existing[idx] = exam;
    } else {
      existing.push(exam);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // sessizce geç
  }
}

export function deleteExam(id: string): void {
  try {
    const existing = getAllExams();
    const filtered = existing.filter((e) => e.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // sessizce geç
  }
}