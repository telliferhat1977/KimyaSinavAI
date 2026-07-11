/**
 * Template Service
 *
 * Şablon yükleme, listeleme, düzenleme ve aktifleştirme.
 */

import type { Template } from '../types';
import {
  getAllTemplates,
  saveTemplate,
  deleteTemplate as dbDeleteTemplate,
  existsByName,
  getActiveTemplate,
} from './templateDatabase';

const TEMPLATES_STORAGE_PREFIX = 'maarif-templates';

/**
 * DOCX dosyasını storage'a kaydet.
 */
export async function uploadTemplate(
  file: File,
  onProgress?: (progress: number) => void,
): Promise<string> {
  // Dosya uzantısı kontrolü
  const fileName = file.name.toLowerCase();
  if (!fileName.endsWith('.docx')) {
    throw new Error('Sadece DOCX dosyaları yüklenebilir.');
  }

  // localStorage'a kayıt simülasyonu
  const timestamp = Date.now();
  const sanitized = file.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .toLowerCase();

  const storagePath = `storage/templates/${timestamp}-${sanitized}`;

  // localStorage'a kayıt (local blob URL)
  try {
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const uploads = JSON.parse(
      localStorage.getItem(`${TEMPLATES_STORAGE_PREFIX}-uploads`) || '[]',
    );

    uploads.push({
      id: `tmpl-${timestamp}`,
      name: file.name,
      size: file.size,
      type: file.type,
      storagePath,
      dataUrl,
      uploadedAt: new Date().toISOString(),
    });

    localStorage.setItem(`${TEMPLATES_STORAGE_PREFIX}-uploads`, JSON.stringify(uploads));
  } catch {
    // sessizce geç
  }

  return storagePath;
}

/**
 * Yüklenmiş şablonları getir.
 */
export function getUploadedTemplateFiles(): Array<{
  id: string;
  name: string;
  size: number;
  type: string;
  storagePath: string;
  uploadedAt: string;
}> {
  try {
    return JSON.parse(
      localStorage.getItem(`${TEMPLATES_STORAGE_PREFIX}-uploads`) || '[]',
    );
  } catch {
    return [];
  }
}

/**
 * Yeni şablon kaydet.
 */
export async function createTemplate(params: {
  templateName: string;
  schoolName: string;
  description: string;
  file: File;
}): Promise<{ success: boolean; template?: Template; duplicate?: boolean; message: string }> {
  // Aynı isimde şablon var mı kontrol et
  const exists = existsByName(params.templateName);
  if (exists) {
    return {
      success: false,
      duplicate: true,
      message: `"${params.templateName}" isimli şablon zaten mevcut.`,
    };
  }

  const storagePath = await uploadTemplate(params.file);

  const newTemplate: Template = {
    id: `tmpl-${Date.now()}`,
    templateName: params.templateName,
    schoolName: params.schoolName,
    description: params.description,
    uploadDate: new Date().toISOString().split('T')[0],
    filePath: storagePath,
    active: false,
  };

  saveTemplate(newTemplate);

  return {
    success: true,
    template: newTemplate,
    message: 'Şablon başarıyla yüklendi.',
  };
}

/**
 * Şablonu yeniden adlandır.
 */
export async function renameTemplate(
  id: string,
  newName: string,
): Promise<{ success: boolean; message: string }> {
  const templates = getAllTemplates();
  const template = templates.find((t) => t.id === id);

  if (!template) {
    return { success: false, message: 'Şablon bulunamadı.' };
  }

  // Yeni isimde başka şablon var mı
  const exists = existsByName(newName);
  if (exists && template.templateName.toLowerCase() !== newName.toLowerCase()) {
    return {
      success: false,
      message: `"${newName}" isminde başka bir şablon zaten mevcut.`,
    };
  }

  template.templateName = newName;
  saveTemplate(template);

  return { success: true, message: 'Şablon yeniden adlandırıldı.' };
}

/**
 * Şablonu sil.
 */
export async function removeTemplate(id: string): Promise<{ success: boolean; message: string }> {
  const templates = getAllTemplates();
  const template = templates.find((t) => t.id === id);

  if (!template) {
    return { success: false, message: 'Şablon bulunamadı.' };
  }

  dbDeleteTemplate(id);
  return { success: true, message: 'Şablon silindi.' };
}

/**
 * Şablonu aktifleştir.
 */
export async function activateTemplate(id: string): Promise<{ success: boolean; message: string }> {
  const templates = getAllTemplates();
  const target = templates.find((t) => t.id === id);

  if (!target) {
    return { success: false, message: 'Şablon bulunamadı.' };
  }

  // Tüm şablonları pasif yap
  templates.forEach((t) => {
    t.active = false;
  });

  // Seçilen şablonu aktif yap
  target.active = true;
  saveTemplate(target);

  return { success: true, message: `"${target.templateName}" aktif şablon olarak ayarlandı.` };
}

/**
 * Tüm şablonları listele.
 */
export async function listTemplates(): Promise<Template[]> {
  return getAllTemplates();
}

/**
 * Aktif şablonu getir.
 */
export async function getActiveTemplateForExam(): Promise<Template | null> {
  return getActiveTemplate();
}