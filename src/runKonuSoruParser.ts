import { runKonuSoruParser } from './services/konuSoruParser';

const inputPath = 'C:\\Users\\FERHAT\\MaarifAsistani\\sample-data\\Kimya Ortaöğretim (1).xlsx';
const outputPath = 'C:\\Users\\FERHAT\\MaarifAsistani\\sample-data\\konu-soru-2025-2026.json';

runKonuSoruParser(inputPath, outputPath);