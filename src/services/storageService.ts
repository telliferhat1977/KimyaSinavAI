/**
 * Storage Service
 *
 * Yerel depolama yönetimi.
 * Henüz Supabase/gerçek backend yok, simülasyon modunda çalışır.
 * İleride Supabase Storage API'sine bağlanacak.
 */

import type {StorageCategory, UploadFile} from '../types';

const STORAGE_PREFIX = 'maarif-storage';

/**
 * Storage path oluşturur.
 * Örn: storage/books/kimya-9-ders-kitabi.pdf
 */
export function buildStoragePath(
  category: StorageCategory,
  fileName: string,
): string {
  const timestamp = Date.now();
  const sanitized = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // aksanları kaldır
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .toLowerCase();
  return `storage/${category}/${timestamp}-${sanitized}`;
}

/**
 * Dosyayı storage'a yükler.
 * Şu an simülasyon: setTimeout ile ilerleme günceller.
 * İleride: supabase.storage.from(bucket).upload() kullanılacak.
 */
export async function uploadFile(
  file: UploadFile,
  onProgress: (progress: number) => void,
  onComplete: (storagePath: string) => void,
  onError: (error: string) => void,
  abortSignal: AbortSignal,
): Promise<void> {
  const totalChunks = 20;
  const chunkDuration = Math.max(100, Math.min(300, file.size / 100000));

  for (let i = 1; i <= totalChunks; i++) {
    if (abortSignal.aborted) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, chunkDuration));
    const progress = Math.round((i / totalChunks) * 100);
    onProgress(progress);
  }

  if (abortSignal.aborted) {
    return;
  }

  const storagePath = buildStoragePath(file.category, file.name);

  // localStorage'a kayıt (geçici)
  try {
    const uploads = JSON.parse(
      localStorage.getItem(`${STORAGE_PREFIX}-uploads`) || '[]',
    );
    uploads.push({
      id: file.id,
      name: file.name,
      size: file.size,
      type: file.type,
      category: file.category,
      storagePath,
      uploadedAt: new Date().toISOString(),
    });
    localStorage.setItem(`${STORAGE_PREFIX}-uploads`, JSON.stringify(uploads));
  } catch {
    // localStorage doluysa sessizce geç
  }

  onComplete(storagePath);
}

/**
 * Daha önce yüklenmiş dosyaları getirir.
 */
export function getStoredFiles(): Array<{
  id: string;
  name: string;
  size: number;
  type: string;
  category: string;
  storagePath: string;
  uploadedAt: string;
}> {
  try {
    return JSON.parse(
      localStorage.getItem(`${STORAGE_PREFIX}-uploads`) || '[]',
    );
  } catch {
    return [];
  }
}

/**
 * Storage'dan dosya siler (localStorage kaydı).
 */
export function removeStoredFile(id: string): void {
  try {
    const uploads = JSON.parse(
      localStorage.getItem(`${STORAGE_PREFIX}-uploads`) || '[]',
    );
    const filtered = uploads.filter(
      (u: {id: string}) => u.id !== id,
    );
    localStorage.setItem(
      `${STORAGE_PREFIX}-uploads`,
      JSON.stringify(filtered),
    );
  } catch {
    // sessizce geç
  }
}