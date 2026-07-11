/**
 * Exam Service
 *
 * Sınav oluşturma: Senaryo + Question Pool + Zorluk dağılımı.
 */

import type { Exam, ExamQuestion, Scenario, Question } from '../types';
import { getQuestions } from './questionPoolService';
import { getActiveScenario as getActiveScenarioFromDb } from './scenarioDatabase';
import { saveExam, getAllExams } from './examDatabase';

const EXAM_STORAGE_PREFIX = 'maarif-exams';

/* ============================================
   Yardımcı: Rastgele seçim (Fisher-Yates)
   ============================================ */

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ============================================
   Kazanıma göre soru grupla
   ============================================ */

function groupQuestionsByOutcome(questions: Question[]): Map<string, Question[]> {
  const map = new Map<string, Question[]>();
  for (const q of questions) {
    const key = q.learningOutcomeCode || 'OTHER';
    if (!map.has(key)) {
      map.set(key, []);
    }
    map.get(key)!.push(q);
  }
  return map;
}

/* ============================================
   Zorluk dağılımına göre soru seç
   ============================================ */

export async function selectQuestionsForScenario(params: {
  grade: 9 | 10 | 11 | 12;
  semester: 1 | 2;
  examNumber: number;
  scenarioId: string;
  scenarioTitle: string;
  schoolYear: string;
  difficultyDistribution: { kolay: number; orta: number; zor: number };
}): Promise<{ success: boolean; exam?: Exam; message: string }> {
  // Aktif senaryo kontrolü
  const scenario: Scenario | null = await getActiveScenarioFromDb();

  if (!scenario) {
    return { success: false, message: 'Aktif senaryo bulunamadı.' };
  }

  // Tüm soruları çek
  const allQuestions = await getQuestions();

  // Senaryodaki kazanımlara ait soruları filtrele
  let pool = allQuestions.filter((q: Question) => {
    if (q.grade !== params.grade) return false;
    const lo = q.learningOutcomeCode || '';
    return scenario.learningOutcomes.includes(lo);
  });

  // Tekrar eden soruları temizle (id bazlı benzersiz)
  const uniqueMap = new Map<string, Question>();
  for (const q of pool) {
    uniqueMap.set(q.id, q);
  }
  pool = Array.from(uniqueMap.values());

  // Kazanım bazlı da benzersiz olmalı (aynı kazanımdan en fazla bir soru)
  const byOutcome = groupQuestionsByOutcome(pool);
  const selectedByOutcome = new Map<string, Question>();
  for (const [outcome, qs] of byOutcome.entries()) {
    const shuffled = shuffle(qs);
    if (shuffled.length > 0) {
      selectedByOutcome.set(outcome, shuffled[0]);
    }
  }

  // İstenen kolay/orta/zor sayıları
  const kolayNeed = params.difficultyDistribution.kolay;
  const ortaNeed = params.difficultyDistribution.orta;
  const zorNeed = params.difficultyDistribution.zor;

  // Seçim havuzları
  const kolayPool = shuffle(
    Array.from(selectedByOutcome.values()).filter((q) => q.difficulty === 'kolay'),
  );
  const ortaPool = shuffle(
    Array.from(selectedByOutcome.values()).filter((q) => q.difficulty === 'orta'),
  );
  const zorPool = shuffle(
    Array.from(selectedByOutcome.values()).filter((q) => q.difficulty === 'zor'),
  );

  const selected: ExamQuestion[] = [];
  const usedIds = new Set<string>();

  // Kolay
  for (const q of kolayPool) {
    if (selected.filter((x) => x.difficulty === 'kolay').length >= kolayNeed) break;
    if (!usedIds.has(q.id)) {
      usedIds.add(q.id);
      selected.push(q as ExamQuestion);
    }
  }

  // Orta
  for (const q of ortaPool) {
    if (selected.filter((x) => x.difficulty === 'orta').length >= ortaNeed) break;
    if (!usedIds.has(q.id)) {
      usedIds.add(q.id);
      selected.push(q as ExamQuestion);
    }
  }

  // Zor
  for (const q of zorPool) {
    if (selected.filter((x) => x.difficulty === 'zor').length >= zorNeed) break;
    if (!usedIds.has(q.id)) {
      usedIds.add(q.id);
      selected.push(q as ExamQuestion);
    }
  }

  // Toplam soru sayısı kontrolü
  const totalNeeded = kolayNeed + ortaNeed + zorNeed;
  if (selected.length < totalNeeded) {
    return {
      success: false,
      message: `Yeterli soru bulunamadı. İstenen: ${totalNeeded}, bulunan: ${selected.length}.`,
    };
  }

  const now = new Date().toISOString().split('T')[0];
  const exam: Exam = {
    id: `exam-${Date.now()}`,
    title: `${params.grade}. Sınıf ${params.semester}. Dönem ${params.examNumber}. Sınav (${params.schoolYear})`,
    grade: params.grade,
    semester: params.semester,
    examNumber: params.examNumber,
    schoolYear: params.schoolYear,
    scenarioId: params.scenarioId,
    scenarioTitle: params.scenarioTitle,
    questions: selected,
    difficultyDistribution: {
      kolay: kolayNeed,
      orta: ortaNeed,
      zor: zorNeed,
    },
    createdAt: now,
    updatedAt: now,
  };

  saveExam(exam);

  return { success: true, exam, message: 'Sınav başarıyla oluşturuldu.' };
}

/* ============================================
   Mevcut sınavları getir
   ============================================ */

export async function getExams(): Promise<Exam[]> {
  return getAllExams();
}

/* ============================================
   Soru değiştir (mevcut soruyu havuzdan değiştir)
   ============================================ */

export async function replaceExamQuestion(
  examId: string,
  questionIndex: number,
): Promise<{ success: boolean; exam?: Exam; message: string }> {
  const exams = getAllExams();
  const exam = exams.find((e) => e.id === examId);

  if (!exam) {
    return { success: false, message: 'Sınav bulunamadı.' };
  }

  const currentQuestion = exam.questions[questionIndex];
  if (!currentQuestion) {
    return { success: false, message: 'Soru bulunamadı.' };
  }

  const allQuestions = await getQuestions();

  // Aynı kazanımlar + aynı zorluk + farklı id
  const candidates = allQuestions.filter((q: Question) => {
    if (q.id === currentQuestion.id) return false;
    if (q.learningOutcomeCode !== currentQuestion.learningOutcomeCode) return false;
    if (q.difficulty !== currentQuestion.difficulty) return false;
    if (q.grade !== currentQuestion.grade) return false;
    const existingIds = new Set(exam.questions.map((eq) => eq.id));
    if (existingIds.has(q.id)) return false;
    return true;
  });

  if (candidates.length === 0) {
    return { success: false, message: 'Değiştirilecek uygun soru bulunamadı.' };
  }

  const replacement = shuffle(candidates)[0];
  const newQuestions = [...exam.questions];
  newQuestions[questionIndex] = replacement as ExamQuestion;

  exam.questions = newQuestions;
  exam.updatedAt = new Date().toISOString().split('T')[0];
  saveExam(exam);

  return { success: true, exam, message: 'Soru değiştirildi.' };
}

/* ============================================
   Soru kaldır
   ============================================ */

export async function removeExamQuestion(
  examId: string,
  questionIndex: number,
): Promise<{ success: boolean; exam?: Exam; message: string }> {
  const exams = getAllExams();
  const exam = exams.find((e) => e.id === examId);

  if (!exam) {
    return { success: false, message: 'Sınav bulunamadı.' };
  }

  if (questionIndex < 0 || questionIndex >= exam.questions.length) {
    return { success: false, message: 'Geçersiz soru indeksi.' };
  }

  const newQuestions = exam.questions.filter((_, idx) => idx !== questionIndex);
  exam.questions = newQuestions;
  exam.updatedAt = new Date().toISOString().split('T')[0];
  saveExam(exam);

  return { success: true, exam, message: 'Soru kaldırıldı.' };
}

/* ============================================
   Havuzdan rastgele soru ekle
   ============================================ */

export async function addRandomQuestionFromPool(
  examId: string,
): Promise<{ success: boolean; exam?: Exam; message: string }> {
  const exams = getAllExams();
  const exam = exams.find((e) => e.id === examId);

  if (!exam) {
    return { success: false, message: 'Sınav bulunamadı.' };
  }

  const allQuestions = await getQuestions();
  const existingIds = new Set(exam.questions.map((q) => q.id));

  // Sonradan eklenen soru zaten kullanılmış olabilir
  const candidates = allQuestions.filter((q: Question) => {
    if (existingIds.has(q.id)) return false;
    if (q.grade !== exam.grade) return false;
    const lo = q.learningOutcomeCode || '';
    const scenario = exams.find((e) => e.id === examId);
    if (!scenario) return false;
    return scenario.scenarioId === exam.scenarioId;
  });

  if (candidates.length === 0) {
    return { success: false, message: 'Havuzda uygun yeni soru bulunamadı.' };
  }

  const newQ = shuffle(candidates)[0] as ExamQuestion;
  exam.questions = [...exam.questions, newQ];
  exam.updatedAt = new Date().toISOString().split('T')[0];
  saveExam(exam);

  return { success: true, exam, message: 'Yeni soru eklendi.' };
}