/**
 * PDF.js Worker Configuration
 * 
 * Configures the PDF.js worker for pdfjs-dist 6.1.200 with Vite.
 * This must be called before the first call to getDocument().
 */

import { GlobalWorkerOptions } from 'pdfjs-dist';

let workerConfigured = false;

export function configurePdfWorker(): void {
  if (workerConfigured) return;
  
  // For pdfjs-dist 6.1.200 with Vite, the worker path must be set via URL
  GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url,
  ).toString();
  
  workerConfigured = true;
}
