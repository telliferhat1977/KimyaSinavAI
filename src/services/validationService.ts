/**
 * Validation Service
 *
 * Sınav kalite kontrolü: puan, süre, zorluk dağılımı, tekrar, güven.
 */

import type { Exam, ValidationResult } from '../types';

export type DifficultyStatus = 'OK' | 'WARNING' | 'ERROR';

export interface ValidationWarning {
  code: string;
  message: string;
  severity: 'info' | 'warning' | 'error';
}

export interface ExamValidationInput {
  expectedDifficultyDistribution: { kolay: number; orta: number; zor: number };
  expectedTotalMinutes?: number;
  minConfidence: number;
}

/* ============================================
   Yardımcı: ID benzersiz mi
   ============================================ */

function hasDuplicateQuestions(questions: Exam['questions']): boolean {
  const ids = new Set<string>();
  for (const q of questions) {
    if (ids.has(q.id)) return true;
    ids.add(q.id);
  }
  return false;
}

function countDuplicateOutcomes(questions: Exam['questions']): number {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const key = q.learningOutcomeCode || 'OTHER';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let duplicates = 0;
  for (const count of counts.values()) {
    if (count > 1) duplicates += count - 1;
  }
  return duplicates;
}

/* ============================================
   Puan dengele
   ============================================ */

function distributeScores(questions: Exam['questions'], expectedTotal: number): number[] {
  const n = questions.length;
  if (n === 0) return [];

  let scores = questions.map((q) => q.suggestedScore || 1);
  const total = scores.reduce((a, b) => a + b, 0);

  if (total === 0) {
    scores = scores.map(() => Math.floor(expectedTotal / n));
    const remainder = expectedTotal - scores.reduce((a, b) => a + b, 0);
    for (let i = 0; i < remainder; i++) scores[i] += 1;
    return scores;
  }

  if (total !== expectedTotal) {
    const factor = expectedTotal / total;
    scores = scores.map((s) => Math.round(s * factor));
    let currentTotal = scores.reduce((a, b) => a + b, 0);
    let idx = 0;
    while (currentTotal !== expectedTotal && idx < scores.length) {
      if (currentTotal < expectedTotal) {
        scores[idx] += 1;
        currentTotal += 1;
      } else if (currentTotal > expectedTotal && scores[idx] > 0) {
        scores[idx] -= 1;
        currentTotal -= 1;
      }
      idx = (idx + 1) % scores.length;
    }
  }

  return scores;
}

/* ============================================
   Validation
   ============================================ */

export function validateExam(
  exam: Exam,
  input: ExamValidationInput,
): ValidationResult {
  const warnings: ValidationWarning[] = [];
  const expectedKolay = input.expectedDifficultyDistribution.kolay;
  const expectedOrta = input.expectedDifficultyDistribution.orta;
  const expectedZor = input.expectedDifficultyDistribution.zor;
  const expectedTotalMinutes = input.expectedTotalMinutes ?? 40;
  const minConfidence = input.minConfidence;

  const totalQuestions = exam.questions.length;
  const kolayCount = exam.questions.filter((q) => q.difficulty === 'kolay').length;
  const ortaCount = exam.questions.filter((q) => q.difficulty === 'orta').length;
  const zorCount = exam.questions.filter((q) => q.difficulty === 'zor').length;

  const difficultyOk =
    kolayCount === expectedKolay &&
    ortaCount === expectedOrta &&
    zorCount === expectedZor;

  const duplicateQuestions = hasDuplicateQuestions(exam.questions);
  if (duplicateQuestions) {
    warnings.push({
      code: 'DUPLICATE_QUESTION',
      message: 'Sınavda aynı soru birden fazla geçiyor.',
      severity: 'error',
    });
  }

  const duplicateOutcomes = countDuplicateOutcomes(exam.questions);
  if (duplicateOutcomes > 0) {
    warnings.push({
      code: 'DUPLICATE_OUTCOME',
      message: `Aynı kazanımdan ${duplicateOutcomes} adet fazladan soru var.`,
      severity: 'warning',
    });
  }

  const lowConfidenceQuestions: string[] = [];
  for (const q of exam.questions) {
    if ((q.confidence || 0) < minConfidence) {
      lowConfidenceQuestions.push(`Soru ${exam.questions.indexOf(q) + 1}`);
    }
  }
  if (lowConfidenceQuestions.length > 0) {
    warnings.push({
      code: 'LOW_CONFIDENCE',
      message: `${lowConfidenceQuestions.length} sorunun AI güven skoru %80'in altında: ${lowConfidenceQuestions.join(', ')}`,
      severity: 'warning',
    });
  }

  const estimatedMinutes = exam.questions.reduce((acc, q) => acc + (q.estimatedMinutes || 0), 0);
  if (estimatedMinutes > expectedTotalMinutes) {
    warnings.push({
      code: 'TIME_EXCEEDED',
      message: `Toplam süre ${estimatedMinutes} dk. İstenen ${expectedTotalMinutes} dk.`,
      severity: 'warning',
    });
  }

  let totalScore = exam.questions.reduce((acc, q) => acc + (q.suggestedScore || 0), 0);
  const scores = distributeScores(exam.questions, 100);
  const balancedTotal = scores.reduce((a, b) => a + b, 0);

  const result: ValidationResult = {
    totalScore: balancedTotal,
    estimatedMinutes,
    difficultyStatus: difficultyOk ? 'OK' : 'WARNING',
    duplicateQuestions: duplicateQuestions ? 1 : 0,
    duplicateOutcomes,
    warnings,
  };

  return result;
}