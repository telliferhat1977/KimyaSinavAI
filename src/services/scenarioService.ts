/**
 * Scenario Service
 *
 * Senaryo yükleme, listeleme, düzenleme ve aktifleştirme.
 */

import type { Scenario } from '../types';
import {
  getAllScenarios,
  saveScenario,
  deleteScenario as dbDeleteScenario,
  existsByTitle,
  getActiveScenario,
} from './scenarioDatabase';

const SCENARIO_STORAGE_PREFIX = 'maarif-scenarios';

/**
 * Dosya içeriğinden kazanım kodlarını ayıkla.
 * Örnek: KİM.9.1.1, KİM.10.2.4
 */
export function extractLearningOutcomes(text: string): string[] {
  const regex = /KİM\.\d{1,2}\.\d{1,2}\.\d{1,2}/gi;
  const matches = text.match(regex) || [];
  const unique = [...new Set(matches.map((m) => m.toUpperCase()))];
  return unique.sort();
}

/**
 * DOCX dosyasını okuma simülasyonu.
 * Gerçek implementasyonda backend'de python-docx ile okunacak.
 */
export async function readDocxFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

/**
 * PDF dosyasını okuma simülasyonu.
 * Gerçek implementasyonda backend'de PyMuPDF ile okunacak.
 */
export async function readPdfFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

/**
 * Dosyayı storage'a kaydet.
 */
export async function uploadScenarioFile(
  file: File,
  onProgress?: (progress: number) => void,
): Promise<string> {
  const fileName = file.name.toLowerCase();
  if (!fileName.endsWith('.pdf') && !fileName.endsWith('.docx')) {
    throw new Error('Sadece PDF ve DOCX dosyaları yüklenebilir.');
  }

  const timestamp = Date.now();
  const sanitized = file.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .toLowerCase();

  const storagePath = `storage/scenarios/${timestamp}-${sanitized}`;

  try {
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const uploads = JSON.parse(
      localStorage.getItem(`${SCENARIO_STORAGE_PREFIX}-uploads`) || '[]',
    );

    uploads.push({
      id: `scn-${timestamp}`,
      name: file.name,
      size: file.size,
      type: file.type,
      storagePath,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    });

    localStorage.setItem(`${SCENARIO_STORAGE_PREFIX}-uploads`, JSON.stringify(uploads));
  } catch {
    // sessizce geç
  }

  return storagePath;
}

/**
 * Yüklenmiş senaryo dosyalarını getir.
 */
export function getUploadedScenarioFiles(): Array<{
  id: string;
  name: string;
  size: number;
  type: string;
  storagePath: string;
  uploadedAt: string;
}> {
  try {
    return JSON.parse(
      localStorage.getItem(`${SCENARIO_STORAGE_PREFIX}-uploads`) || '[]',
    );
  } catch {
    return [];
  }
}

/**
 * Yeni senaryo oluştur.
 */
export async function createScenario(params: {
  title: string;
  grade: 9 | 10 | 11 | 12;
  semester: 1 | 2;
  examNumber: number;
  schoolYear: string;
  file: File;
}): Promise<{ success: boolean; scenario?: Scenario; duplicate?: boolean; message: string }> {
  const exists = existsByTitle(params.title);
  if (exists) {
    return {
      success: false,
      duplicate: true,
      message: `"${params.title}" isimli senaryo zaten mevcut.`,
    };
  }

  const storagePath = await uploadScenarioFile(params.file);

  let fileContent = '';
  try {
    if (params.file.name.toLowerCase().endsWith('.docx')) {
      fileContent = await readDocxFile(params.file);
    } else {
      fileContent = await readPdfFile(params.file);
    }
  } catch {
    fileContent = '';
  }

  const learningOutcomes = extractLearningOutcomes(fileContent);

  const newScenario: Scenario = {
    id: `scn-${Date.now()}`,
    title: params.title,
    grade: params.grade,
    semester: params.semester,
    examNumber: params.examNumber,
    schoolYear: params.schoolYear,
    sourceFile: params.file.name,
    uploadDate: new Date().toISOString().split('T')[0],
    filePath: storagePath,
    active: false,
    learningOutcomes,
  };

  saveScenario(newScenario);

  return {
    success: true,
    scenario: newScenario,
    message: 'Senaryo başarıyla yüklendi.',
  };
}

/**
 * Senaryoyu sil.
 */
export async function removeScenario(id: string): Promise<{ success: boolean; message: string }> {
  const scenarios = getAllScenarios();
  const scenario = scenarios.find((s) => s.id === id);

  if (!scenario) {
    return { success: false, message: 'Senaryo bulunamadı.' };
  }

  dbDeleteScenario(id);
  return { success: true, message: 'Senaryo silindi.' };
}

/**
 * Senaryoyu aktifleştir.
 */
export async function activateScenario(id: string): Promise<{ success: boolean; message: string }> {
  const scenarios = getAllScenarios();
  const target = scenarios.find((s) => s.id === id);

  if (!target) {
    return { success: false, message: 'Senaryo bulunamadı.' };
  }

  scenarios.forEach((s) => {
    s.active = false;
  });

  target.active = true;
  saveScenario(target);

  return {
    success: true,
    message: `"${target.title}" aktif senaryo olarak ayarlandı.`,
  };
}

/**
 * Tüm senaryoları listele.
 */
export async function listScenarios(): Promise<Scenario[]> {
  return getAllScenarios();
}

/**
 * Aktif senaryoyu getir.
 */
export async function getActiveScenarioForExam(): Promise<Scenario | null> {
  return getActiveScenario();
}