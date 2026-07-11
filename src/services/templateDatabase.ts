/**
 * Template Database
 *
 * localStorage tabanlı şablon yönetimi.
 * İleride Supabase'e geçiş yapılacak.
 */

import type { Template } from '../types';

const STORAGE_KEY = 'maarif-templates';

/**
 * Tüm şablonları getir.
 */
export function getAllTemplates(): Template[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/**
 * Aktif şablonu getir.
 */
export function getActiveTemplate(): Template | null {
  const templates = getAllTemplates();
  return templates.find((t) => t.active) || null;
}

/**
 * Şablon kaydet (ekle veya güncelle).
 */
export function saveTemplate(template: Template): void {
  try {
    const existing = getAllTemplates();
    const idx = existing.findIndex((t) => t.id === template.id);
    if (idx >= 0) {
      existing[idx] = template;
    } else {
      existing.push(template);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // sessizce geç
  }
}

/**
 * Şablon sil.
 */
export function deleteTemplate(id: string): void {
  try {
    const existing = getAllTemplates();
    const filtered = existing.filter((t) => t.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // sessizce geç
  }
}

/**
 * Aynı isimde şablon var mı kontrol et.
 */
export function existsByName(templateName: string): boolean {
  try {
    const existing = getAllTemplates();
    return existing.some(
      (t) => t.templateName.trim().toLowerCase() === templateName.trim().toLowerCase(),
    );
  } catch {
    return false;
  }
}

/**
 * İsme göre şablon bul.
 */
export function findByName(templateName: string): Template | null {
  try {
    const existing = getAllTemplates();
    return existing.find(
      (t) => t.templateName.trim().toLowerCase() === templateName.trim().toLowerCase(),
    ) || null;
  } catch {
    return null;
  }
}