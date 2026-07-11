/**
 * WordExportEngine
 *
 * Aktif Word şablonunu yükler, sınav sorusunu DOCX olarak oluşturur ve indirir.
 */

import { Document, Packer, Paragraph, ImageRun, AlignmentType, HeadingLevel } from 'docx';
import type { Exam, Template } from '../types';
import { getActiveTemplate as getActiveTemplateFromDb } from './templateDatabase';

const EXAM_STORAGE_PREFIX = 'maarif-exams';

/* ============================================
   Storage path oluştur
   ============================================ */

function buildExamStoragePath(exam: Exam): string {
  // Extract Year, e.g. "2025-2026" -> "2026"
  let year = '2026';
  if (exam.schoolYear) {
    if (exam.schoolYear.includes('-')) {
      year = exam.schoolYear.split('-')[1];
    } else {
      year = exam.schoolYear.replace(/\D/g, '');
    }
  }
  if (!year) year = '2026';

  // Extract Scenario Number from scenarioTitle or scenarioId, e.g., "Senaryo 2" -> "2"
  let scenarioNum = '2';
  const scMatch = (exam.scenarioTitle || '').match(/\d+/);
  if (scMatch) {
    scenarioNum = scMatch[0];
  } else {
    const idMatch = (exam.scenarioId || '').match(/\d+/);
    if (idMatch) {
      scenarioNum = idMatch[0];
    }
  }

  const grade = exam.grade || 11;
  const semester = exam.semester || 1;

  // Pattern: storage/exams/[Year]-[Grade]-[Semester]Donem-[ScenarioNumber]Senaryo.docx
  // e.g. storage/exams/2026-11-1Donem-2Senaryo.docx
  return `storage/exams/${year}-${grade}-${semester}Donem-${scenarioNum}Senaryo.docx`;
}

/* ============================================
   Şablon ve görsel yükle
   ============================================ */

async function loadTemplateBlob(template: Template): Promise<Blob | null> {
  try {
    const stored = JSON.parse(localStorage.getItem('maarif-templates-uploads') || '[]');
    const record = stored.find((u: any) => u.storagePath === template.filePath);
    if (!record?.dataUrl) {
      return null;
    }
    const res = await fetch(record.dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

async function loadImageBlob(imagePath: string): Promise<Blob | null> {
  try {
    const stored = JSON.parse(localStorage.getItem('maarif-storage-uploads') || '[]');
    const record = stored.find((u: any) => u.storagePath === imagePath);
    if (!record?.dataUrl) {
      return null;
    }
    const res = await fetch(record.dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

/* ============================================
   Word oluştur
   ============================================ */

export async function generateExamDocx(exam: Exam): Promise<{ success: boolean; filePath?: string; error?: string }> {
  const activeTemplate: Template | null = await getActiveTemplateFromDb();
  if (!activeTemplate) {
    return { success: false, error: 'Aktif Word şablonu bulunamadı. Lütfen önce bir şablon aktifleştirin.' };
  }

  const templateBlob = await loadTemplateBlob(activeTemplate);
  if (!templateBlob) {
    return { success: false, error: 'Aktif şablon dosyası okunamadı.' };
  }

  const children: any[] = [];

  // Başlık
  children.push(
    new Paragraph({
      text: exam.title,
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
    }),
  );

  // Sorular
  for (let i = 0; i < exam.questions.length; i++) {
    const q = exam.questions[i];

    // Soru numarası
    children.push(
      new Paragraph({
        text: `Soru ${i + 1}`,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 300, after: 200 },
      }),
    );

    // Soru metni
    children.push(
      new Paragraph({
        text: q.questionText,
        spacing: { after: 200 },
      }),
    );

    // Görsel varsa ekle
    if (q.questionImage) {
      const imageBlob = await loadImageBlob(q.questionImage);
      if (imageBlob) {
        const arr = await imageBlob.arrayBuffer();
        const uint8 = new Uint8Array(arr);
        children.push(
          new Paragraph({
            children: [
              // @ts-ignore - docx tip tanımı uyumsuz, runtime'da çalışır
              new ImageRun({
                data: uint8,
                transformation: {
                  width: 400,
                  height: 300,
                },
              }),
            ],
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
          }),
        );
      }
    }

    // Şıklar (A, B, C, D, E)
    const choiceKeys = ['A', 'B', 'C', 'D', 'E'] as const;
    for (const letter of choiceKeys) {
      children.push(
        new Paragraph({
          text: `${letter}) ${q.choices[letter]}`,
          spacing: { after: 100 },
        }),
      );
    }

    // Soru sonu boşluk
    children.push(
      new Paragraph({
        text: '',
        spacing: { after: 300 },
      }),
    );
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  // DOCX blob oluştur (tarayıcı uyumlu)
  const blob = await Packer.toBlob(doc);

  // storage/exams/ dizinine kaydet
  const filePath = buildExamStoragePath(exam);
  try {
    const exams = JSON.parse(localStorage.getItem(`${EXAM_STORAGE_PREFIX}-files`) || '[]');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    exams.push({
      id: `exam-file-${Date.now()}`,
      filePath,
      dataUrl,
      examId: exam.id,
      title: exam.title,
      createdAt: new Date().toISOString(),
    });

    localStorage.setItem(`${EXAM_STORAGE_PREFIX}-files`, JSON.stringify(exams));
  } catch {
    // sessizce geç
  }

  return { success: true, filePath };
}

/* ============================================
   İndir
   ============================================ */

export async function downloadExamDocx(
  exam: Exam,
  onProgress?: (progress: number) => void,
): Promise<{ success: boolean; filePath?: string; error?: string }> {
  onProgress?.(10);
  const result = await generateExamDocx(exam);
  onProgress?.(80);

  if (!result.success) {
    return result;
  }

  const filePath = result.filePath!;

  try {
    const exams = JSON.parse(localStorage.getItem(`${EXAM_STORAGE_PREFIX}-files`) || '[]');
    const record = exams.find((e: any) => e.filePath === filePath);
    if (record?.dataUrl) {
      const link = document.createElement('a');
      link.href = record.dataUrl;
      link.download = `sinav-${exam.grade}.sinif-${exam.semester}.donem-${exam.examNumber}.docx`;
      link.click();
    } else {
      return { success: false, error: 'Dosya verisi bulunamadı.' };
    }
  } catch {
    return { success: false, error: 'İndirme sırasında hata oluştu.' };
  }

  onProgress?.(100);
  return { success: true, filePath };
}