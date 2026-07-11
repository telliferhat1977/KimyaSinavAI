export type Page =
  | 'dashboard'
  | 'soru-havuzu'
  | 'pdf-kitaplar'
  | 'konu-soru'
  | 'sinav-olustur'
  | 'word-sablonlari'
  | 'gecmis-sinavlar'
  | 'ayarlar';

export type DashboardCard = {
  title: string;
  value: string | number;
  icon: string;
};

export type IslemKaydi = {
  id: number;
  islem: string;
  tarih: string;
  durum: string;
};

export type MenuItem = {
  id: Page;
  label: string;
  icon: string;
};

export type Question = {
  id: string;
  questionText: string;
  choices: {
    A: string;
    B: string;
    C: string;
    D: string;
    E: string;
  };
  answer: string;
  questionImage?: string;
  grade: 9 | 10 | 11 | 12;
  unit: string;
  subject: string;
  learningOutcomeCode: string;
  learningOutcomeText: string;
  difficulty: 'kolay' | 'orta' | 'zor';
  bloomLevel: 'hatirlama' | 'anlama' | 'uygulama' | 'analiz' | 'degerlendirme' | 'yaratma';
  confidence: number;
  estimatedMinutes: number;
  suggestedScore: number;
  sourceBook?: string;
  sourcePage?: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export type AllowedFileType = 'pdf' | 'docx' | 'png' | 'jpg' | 'jpeg' | 'zip';

export type StorageCategory = 'books' | 'images' | 'temp';

export type UploadFile = {
  id: string;
  file: File;
  name: string;
  size: number;
  type: AllowedFileType;
  category: StorageCategory;
  progress: number;
  status: 'bekliyor' | 'yukleniyor' | 'tamam' | 'hata' | 'iptal';
  error?: string;
  storagePath?: string;
  startedAt?: number;
};

export const ALLOWED_EXTENSIONS: Record<AllowedFileType, string[]> = {
  pdf: ['.pdf'],
  docx: ['.docx'],
  png: ['.png'],
  jpg: ['.jpg', '.jpeg'],
  jpeg: ['.jpg', '.jpeg'],
  zip: ['.zip'],
};

export const ALLOWED_MIME_TYPES: string[] = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'application/zip',
  'application/x-zip-compressed',
];

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export const STORAGE_PATHS: Record<StorageCategory, string> = {
  books: 'storage/books/',
  images: 'storage/images/',
  temp: 'storage/temp/',
};

/* ============================================
   Detector Tipleri
   ============================================ */

export type BoundingBox = {
  page: number;
  questionNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DetectionResult = {
  fileId: string;
  fileName: string;
  totalPages: number;
  boxes: BoundingBox[];
  generatedAt: string;
};

export type DetectionStatus =
  | 'bekliyor'
  | 'taranıyor'
  | 'tamam'
  | 'hata';

/* ============================================
   Cropper Tipleri
   ============================================ */

export type CropMetadata = {
  questionId: string;
  bookId: string;
  page: number;
  questionNumber: number;
  imagePath: string;
  width: number;
  height: number;
};

export type CropResult = {
  fileId: string;
  bookId: string;
  totalCropped: number;
  items: CropMetadata[];
  generatedAt: string;
};

export type CropStatus =
  | 'bekliyor'
  | 'kirpiliyor'
  | 'tamam'
  | 'hata';

/* ============================================
   OCR Tipleri
   ============================================ */

export type BlockTip = 'header' | 'soru_govdesi' | 'alt_soru' | 'sik' | 'belirsiz';

export type SoruTip = 'acik_uclu' | 'coktan_secmeli' | 'belirsiz';

export interface PaddleOcrQuestion {
  soru_no: string;
  govde: string;
  tip: SoruTip;
  alt_sorular: Array<{ harf: string; metin: string }>;
  bbox_referanslari: Array<[number, number, number, number]>;
  sayfa: number;
  review_gerekli?: boolean;
}

export type OcrResult = {
  questionId: string;
  bookId: string;
  page: number;
  questionNumber: number;
  text: string;
  confidence: number;
  language: string;
  reviewRequired?: boolean;
  blocks?: Array<{
    text: string;
    confidence: number;
    bbox: [number, number, number, number];
    tip?: BlockTip;
    blockIndex?: number;
    lowConfidence?: boolean;
  }>;
  questions?: Array<{
    soru_no: string;
    govde: string;
    tip: SoruTip;
    alt_sorular: Array<{ harf: string; metin: string }>;
    bbox_referanslari: Array<[number, number, number, number]>;
    sayfa: number;
    review_gerekli?: boolean;
  }>;
  grouped_blocks?: Array<{
    text: string;
    confidence: number;
    bbox: [number, number, number, number];
    tip: BlockTip;
    block_index?: number;
    group_id?: number;
  }>;
};

export type OcrProcessResult = {
  fileId: string;
  bookId: string;
  totalProcessed: number;
  items: OcrResult[];
  errors: Array<{
    questionId: string;
    error: string;
  }>;
  generatedAt: string;
};

export type OcrStatus =
  | 'bekliyor'
  | 'isleniyor'
  | 'tamam'
  | 'hata';

/* ============================================
   Parser Tipleri
   ============================================ */

export type QuestionDTO = {
  id: string;
  bookId: string;
  page: number;
  questionNumber: number;
  questionText: string;
  choices: {
    A: string;
    B: string;
    C: string;
    D: string;
    E: string;
  };
  hasImage: boolean;
  imagePath: string;
  ocrConfidence: number;
  parseStatus: 'SUCCESS' | 'PARTIAL' | 'FAILED';
};

export type ParseResult = {
  fileId: string;
  bookId: string;
  totalParsed: number;
  items: QuestionDTO[];
  errors: Array<{
    questionId: string;
    error: string;
  }>;
  generatedAt: string;
};

export type ParseStatus =
  | 'bekliyor'
  | 'ayristiriliyor'
  | 'tamam'
  | 'hata';

/* ============================================
   Classification Tipleri
   ============================================ */

export type QuestionStatus =
  | 'TASLAK'
  | 'AI_ANALIZ'
  | 'BEKLIYOR'
  | 'ONAYLANDI'
  | 'REVIZE'
  | 'PUBLISHED';

export type ClassificationResult = {
  questionId: string;
  questionNumber: number;
  learningOutcomeCode: string;
  learningOutcomeText: string;
  confidence: number;
  difficulty: 'Kolay' | 'Orta' | 'Zor';
  bloomLevel: string;
  estimatedMinutes: number;
  reason: string;
  reviewRequired: boolean;
};

export type ClassificationProcessResult = {
  fileId: string;
  totalClassified: number;
  items: ClassificationResult[];
  errors: Array<{
    questionId: string;
    error: string;
  }>;
  generatedAt: string;
};

/* ============================================
   Template Tipleri
   ============================================ */

export type Template = {
  id: string;
  templateName: string;
  schoolName: string;
  description: string;
  uploadDate: string;
  filePath: string;
  active: boolean;
};

/* ============================================
   Scenario Tipleri
   ============================================ */

export type Scenario = {
  id: string;
  title: string;
  grade: 9 | 10 | 11 | 12;
  semester: 1 | 2;
  examNumber: number;
  schoolYear: string;
  sourceFile: string;
  filePath: string;
  uploadDate: string;
  active: boolean;
  learningOutcomes: string[];
  sheetName?: string;
  schoolType?: string;
};

export type LearningOutcome = {
  grade: number;
  schoolType: string;
  unit: string;
  learningOutcomeCode: string;
  learningOutcomeText: string;
  examNumber: number | null;
  scenarioNumber: number | null;
};

export type ValidatedLearningOutcome = LearningOutcome & { isValid: boolean; errors: string[]; };

/* ============================================
   Validation Tipleri
   ============================================ */

export type ValidationResult = {
  totalScore: number;
  estimatedMinutes: number;
  difficultyStatus: 'OK' | 'WARNING' | 'ERROR';
  duplicateQuestions: number;
  duplicateOutcomes: number;
  warnings: Array<{
    code: string;
    message: string;
    severity: 'info' | 'warning' | 'error';
  }>;
};

/* ============================================
   Exam Tipleri
   ============================================ */

export type ExamQuestion = {
  id: string;
  questionText: string;
  choices: {
    A: string;
    B: string;
    C: string;
    D: string;
    E: string;
  };
  answer: string;
  questionImage?: string;
  grade: 9 | 10 | 11 | 12;
  unit: string;
  subject: string;
  learningOutcomeCode: string;
  learningOutcomeText: string;
  difficulty: 'kolay' | 'orta' | 'zor';
  bloomLevel: 'hatirlama' | 'anlama' | 'uygulama' | 'analiz' | 'degerlendirme' | 'yaratma';
  confidence: number;
  estimatedMinutes: number;
  suggestedScore: number;
  sourceBook?: string;
  sourcePage?: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export type Exam = {
  id: string;
  title: string;
  grade: 9 | 10 | 11 | 12;
  semester: 1 | 2;
  examNumber: number;
  schoolYear: string;
  scenarioId: string;
  scenarioTitle: string;
  questions: ExamQuestion[];
  difficultyDistribution: {
    kolay: number;
    orta: number;
    zor: number;
  };
  createdAt: string;
  updatedAt: string;
};