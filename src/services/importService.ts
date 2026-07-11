/**
 * Import Service
 *
 * Dosya doğrulama, tip kontrolü, boyut kontrolü ve yükleme yönetimi.
 * Henüz OCR/AI/PDF ayrıştırma yok — sadece yükleme.
 */

import type {
  UploadFile,
  AllowedFileType,
  StorageCategory,
} from '../types';
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
} from '../types';
import {uploadFile as storageUpload} from './storageService';

let uploadIdCounter = 0;
const abortControllers = new Map<string, AbortController>();

function generateUploadId(): string {
  uploadIdCounter++;
  return `up-${Date.now()}-${uploadIdCounter}`;
}

/**
 * Dosya uzantısını döndürür.
 */
function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot === -1 ? '' : fileName.slice(dot).toLowerCase();
}

/**
 * Dosya tipini belirler.
 */
function detectFileType(
  file: File,
): {type: AllowedFileType; mimeOk: boolean} | null {
  const ext = getExtension(file.name);

  if (!ext) return null;

  for (const [type, exts] of Object.entries(ALLOWED_EXTENSIONS)) {
    if (exts.includes(ext)) {
      const mimeOk = ALLOWED_MIME_TYPES.includes(file.type);
      return {type: type as AllowedFileType, mimeOk};
    }
  }

  return null;
}

/**
 * Dosyayı doğrular. Hata varsa string, yoksa null döner.
 */
export function validateFile(file: File): string | null {
  const ext = getExtension(file.name);

  if (!ext) {
    return 'Dosya uzantısı algılanamadı.';
  }

  const detected = detectFileType(file);

  if (!detected) {
    return `Desteklenmeyen dosya türü: ${ext}. İzin verilenler: PDF, DOCX, PNG, JPG, JPEG, ZIP`;
  }

  if (file.size === 0) {
    return 'Dosya boş.';
  }

  if (file.size > MAX_FILE_SIZE) {
    const mb = (MAX_FILE_SIZE / 1024 / 1024).toFixed(0);
    return `Dosya çok büyük. Maksimum: ${mb} MB`;
  }

  return null;
}

/**
 * Dosyayı UploadFile nesnesine çevirir.
 */
export function createUploadFile(
  file: File,
  category: StorageCategory = 'temp',
): UploadFile {
  const detected = detectFileType(file);

  return {
    id: generateUploadId(),
    file,
    name: file.name,
    size: file.size,
    type: detected?.type ?? 'pdf',
    category,
    progress: 0,
    status: 'bekliyor',
  };
}

/**
 * Birden çok dosyayı doğrular ve UploadFile listesine çevirir.
 * Validasyon hatası olan dosyaları filtreler ve hata mesajlarını döner.
 */
export function processFiles(
  fileList: FileList | File[],
  category: StorageCategory = 'temp',
): {uploadFiles: UploadFile[]; errors: {name: string; error: string}[]} {
  const files = Array.from(fileList);
  const uploadFiles: UploadFile[] = [];
  const errors: {name: string; error: string}[] = [];

  for (const file of files) {
    const validationError = validateFile(file);
    if (validationError) {
      errors.push({name: file.name, error: validationError});
    } else {
      uploadFiles.push(createUploadFile(file, category));
    }
  }

  return {uploadFiles, errors};
}

/**
 * Yüklemeyi başlatır.
 * Her dosya için ilerleme callback'i çağrılır, bitince onFileComplete çağrılır.
 */
export function startUpload(
  uploadFile: UploadFile,
  onProgress: (id: string, progress: number) => void,
  onComplete: (id: string, storagePath: string) => void,
  onError: (id: string, error: string) => void,
): void {
  const controller = new AbortController();
  abortControllers.set(uploadFile.id, controller);

  onProgress(uploadFile.id, 0);

  storageUpload(
    uploadFile,
    (progress) => onProgress(uploadFile.id, progress),
    (storagePath) => onComplete(uploadFile.id, storagePath),
    (error) => onError(uploadFile.id, error),
    controller.signal,
  );
}

/**
 * Yüklemeyi iptal eder.
 */
export function cancelUpload(uploadId: string): void {
  const controller = abortControllers.get(uploadId);
  if (controller) {
    controller.abort();
    abortControllers.delete(uploadId);
  }
}

/**
 * Tüm bekleyen yüklemeleri iptal eder.
 */
export function cancelAllUploads(): void {
  for (const [id, controller] of abortControllers.entries()) {
    controller.abort();
    abortControllers.delete(id);
  }
}

/**
 * Dosya boyutunu insan tarafından okunabilir formata çevirir.
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${units[i]}`;
}