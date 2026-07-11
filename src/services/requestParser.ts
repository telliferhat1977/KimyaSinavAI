/**
 * Request Parser
 *
 * Doğal dildeki sınav isteğini parametrelere dönüştürür.
 * AI kullanmadan regex ve keyword matching ile çalışır.
 */

import type { Scenario } from '../types';

export interface ParsedExamRequest {
  grade: 9 | 10 | 11 | 12;
  semester: 1 | 2;
  scenarioId: string;
  scenarioTitle: string;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
  totalMinutes: number;
  totalScore: number;
  schoolYear: string;
}

/* ============================================
   Yardımcı:çıkarıcılar
   ============================================ */

function extractNumber(text: string, patterns: RegExp[]): number | undefined {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num >= 0) return num;
    }
  }
  return undefined;
}

function findScenarioByText(text: string, scenarios: Scenario[]): { id: string; title: string } | null {
  // Senaryo başlığında geçen kelimeleri bul
  const lowerText = text.toLowerCase();
  
  // Önce aktif senaryoyu dene
  const activeScenario = scenarios.find(s => s.active);
  if (activeScenario) {
    const titleWords = activeScenario.title.toLowerCase().split(/\s+/);
    const matchCount = titleWords.filter(word => lowerText.includes(word)).length;
    if (matchCount >= 2) {
      return { id: activeScenario.id, title: activeScenario.title };
    }
  }

  // Tüm senaryoları dene
  for (const scenario of scenarios) {
    const titleWords = scenario.title.toLowerCase().split(/\s+/);
    const matchCount = titleWords.filter(word => lowerText.includes(word)).length;
    if (matchCount >= 2) {
      return { id: scenario.id, title: scenario.title };
    }
  }

  return null;
}

/* ============================================
   Ana Parser
   ============================================ */

export function parseExamRequest(
  text: string,
  scenarios: Scenario[],
): Partial<ParsedExamRequest> {
  const lowerText = text.toLowerCase();
  const result: Partial<ParsedExamRequest> = {};

  // Sınıf (grade) çıkar
  const gradeMatch = lowerText.match(/(\d+)\s*\.?\s*sınıf/);
  if (gradeMatch && gradeMatch[1]) {
    const grade = parseInt(gradeMatch[1], 10) as 9 | 10 | 11 | 12;
    if ([9, 10, 11, 12].includes(grade)) {
      result.grade = grade;
    }
  }

  // Dönem (semester) çıkar
  if (lowerText.includes('1. dönem') || lowerText.includes('birinci dönem')) {
    result.semester = 1;
  } else if (lowerText.includes('2. dönem') || lowerText.includes('ikinci dönem')) {
    result.semester = 2;
  }

  // Senaryo çıkar
  const scenario = findScenarioByText(text, scenarios);
  if (scenario) {
    result.scenarioId = scenario.id;
    result.scenarioTitle = scenario.title;
  }

  // Soru sayıları çıkar
  // Pattern: "X kolay Y orta Z zor" veya "X kolay, Y orta, Z zor"
  const easyMatch = lowerText.match(/(\d+)\s*kolay/);
  const mediumMatch = lowerText.match(/(\d+)\s*orta/);
  const hardMatch = lowerText.match(/(\d+)\s*zor/);

  if (easyMatch && easyMatch[1]) result.easyCount = parseInt(easyMatch[1], 10);
  if (mediumMatch && mediumMatch[1]) result.mediumCount = parseInt(mediumMatch[1], 10);
  if (hardMatch && hardMatch[1]) result.hardCount = parseInt(hardMatch[1], 10);

  // Eğer sadece toplam soru sayısı verilmişse ve dağılım belirtilmemişse
  const totalQuestionsMatch = lowerText.match(/(\d+)\s*soru/);
  if (totalQuestionsMatch && totalQuestionsMatch[1] && !easyMatch && !mediumMatch && !hardMatch) {
    const total = parseInt(totalQuestionsMatch[1], 10);
    result.easyCount = Math.floor(total / 3);
    result.mediumCount = Math.floor(total / 3);
    result.hardCount = total - result.easyCount - result.mediumCount;
  }

  // Süre çıkar
  const timeMatch = lowerText.match(/(\d+)\s*dakika/);
  if (timeMatch && timeMatch[1]) {
    result.totalMinutes = parseInt(timeMatch[1], 10);
  }

  // Puan çıkar
  const scoreMatch = lowerText.match(/(\d+)\s*puan/);
  if (scoreMatch && scoreMatch[1]) {
    result.totalScore = parseInt(scoreMatch[1], 10);
  }

  // Okul yılı çıkar
  const yearMatch = lowerText.match(/(\d{4})\s*-\s*(\d{4})/);
  if (yearMatch) {
    result.schoolYear = `${yearMatch[1]}-${yearMatch[2]}`;
  }

  return result;
}

/* ============================================
   Varsayılan değerler
   ============================================ */

export function getDefaultRequest(): ParsedExamRequest {
  const now = new Date();
  const currentYear = now.getFullYear();
  const nextYear = currentYear + 1;
  
  return {
    grade: 9,
    semester: 1,
    scenarioId: '',
    scenarioTitle: '',
    easyCount: 2,
    mediumCount: 3,
    hardCount: 2,
    totalMinutes: 40,
    totalScore: 100,
    schoolYear: `${currentYear}-${nextYear}`,
  };
}