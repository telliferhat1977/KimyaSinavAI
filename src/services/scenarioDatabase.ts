/**
 * Scenario Database
 *
 * localStorage tabanlı senaryo yönetimi.
 * İleride Supabase'e geçiş yapılacak.
 */

import type { Scenario } from '../types';

const STORAGE_KEY = 'maarif-scenarios';

/**
 * Tüm senaryoları getir.
 */
export function getAllScenarios(): Scenario[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/**
 * Aktif senaryoyu getir.
 */
export function getActiveScenario(): Scenario | null {
  const scenarios = getAllScenarios();
  return scenarios.find((s) => s.active) || null;
}

/**
 * Senaryo kaydet (ekle veya güncelle).
 */
export function saveScenario(scenario: Scenario): void {
  try {
    const existing = getAllScenarios();
    const idx = existing.findIndex((s) => s.id === scenario.id);
    if (idx >= 0) {
      existing[idx] = scenario;
    } else {
      existing.push(scenario);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // sessizce geç
  }
}

/**
 * Senaryo sil.
 */
export function deleteScenario(id: string): void {
  try {
    const existing = getAllScenarios();
    const filtered = existing.filter((s) => s.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // sessizce geç
  }
}

/**
 * Aynı başlıkta senaryo var mı kontrol et.
 */
export function existsByTitle(title: string): boolean {
  try {
    const existing = getAllScenarios();
    return existing.some(
      (s) => s.title.trim().toLowerCase() === title.trim().toLowerCase(),
    );
  } catch {
    return false;
  }
}