/**
 * PDF Kitaplar — Çok Adımlı İş Akışı (Gemini-based)
 *
 * Sekmeler:
 * 1. Kitap Bilgisi
 * 2. Gemini Layout (Metin çıkarma + LLM segmentasyon)
 * 3. Soru Testi (Soru Bölütleme)
 * 4. AI Analizi
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { formatFileSize } from '../../services/importService';
import { segmentQuestions } from '../../services/questionSegmentationService';
import type { SegmentationResult, SegmentedQuestion } from '../../services/questionSegmentationService';
import { LLMService } from '../../services/llm/llmService';
import type { PaddleOcrPageResult, PaddleOcrResponse, PaddleOcrDebugInfo, PaddleOcrQuestion } from '../../services/ocr/ocrProvider';
import { OcrLayoutTab } from './OcrLayoutTab';

/* ============================================
   Yardımcılar
   ============================================ */

function fileIcon(type: string): string {
  switch (type) {
    case 'pdf':
      return '📕';
    default:
      return '📁';
  }
}

/* ============================================
   Sekme Tipi
   ============================================ */

type TabId = 'kitap-bilgisi' | 'gemini-layout' | 'sorular' | 'ai-analizi';

interface KitapBilgisi {
  file: File | null;
  fileName: string;
  fileSize: number;
  totalPages: number;
}

/* ============================================
   PDF Sayfası Verisi (Gemini-based)
   ============================================ */
interface GeminiPage {
  pageNumber: number;
  text: string;
  textLength: number;
  questionsDetected: number;
  questions: SegmentedQuestion[];
  llm_failed?: boolean;
}

/* ============================================
   PDF Provider instance (singleton)
   ============================================ */

/* ============================================
   Helper: Get total pages from PDF (for display only)
   ============================================ */
async function getTotalPages(file: File): Promise<number> {
  const pdfjsLib = await import('pdfjs-dist');
  const pdfjs = (pdfjsLib as any).pdfjs ?? pdfjsLib;
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  return pdf.numPages;
}

/* ============================================
   Gemini ile PDF İşleme
   ============================================ */
async function processPdfWithGemini(
  file: File,
  maxPages: number,
): Promise<{ totalPages: number; pages: GeminiPage[] }> {
  // Get total pages for display
  const totalPages = await getTotalPages(file);
  
  // Configure PDF.js worker before first getDocument() call
  const pdfWorker = await import('../../services/pdfWorker');
  pdfWorker.configurePdfWorker();
  
  const pdfjsLib = await import('pdfjs-dist');
  const pdfjs = (pdfjsLib as any).pdfjs ?? pdfjsLib;
  
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  
  const pages: GeminiPage[] = [];
  const pagesToProcess = Math.min(maxPages, totalPages);
  
  for (let i = 1; i <= pagesToProcess; i++) {
    try {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const text = textContent.items.map((item: any) => item.str).join('\n');
      
      pages.push({
        pageNumber: i,
        text,
        textLength: text.length,
        questionsDetected: 0,
        questions: [],
      });
    } catch (err) {
      console.error(`Page ${i} extraction error:`, err);
      pages.push({
        pageNumber: i,
        text: '',
        textLength: 0,
        questionsDetected: 0,
        questions: [],
        llm_failed: true,
      });
    }
  }
  
  return { totalPages, pages };
}

/* ============================================
   Sekme Barı Bileşeni
   ============================================ */
function TabBar({
  active,
  onChange,
  disabledIds = [],
}: {
  active: TabId;
  onChange: (id: TabId) => void;
  disabledIds?: TabId[];
}) {
  const tabs: { id: TabId; label: string; short?: string }[] = [
    { id: 'kitap-bilgisi', label: 'Kitap Bilgisi' },
    { id: 'gemini-layout', label: 'Gemini Layout' },
    { id: 'sorular', label: 'Soru Testi' },
    { id: 'ai-analizi', label: 'AI Analizi', short: 'Yakında' },
  ];

  return (
    <div className="pdf-tabs">
      <div className="pdf-tabs-list" role="tablist">
        {tabs.map((tab) => {
          const disabled = disabledIds.includes(tab.id);
          return (
            <button
              key={tab.id}
              className={`pdf-tab${active === tab.id ? ' pdf-tab-active' : ''}${disabled ? ' pdf-tab-disabled' : ''}`}
              disabled={disabled}
              onClick={() => !disabled && onChange(tab.id)}
              aria-selected={active === tab.id}
              aria-disabled={disabled}
              title={disabled ? 'Bu özellik yakında eklenecek.' : tab.label}
            >
              <span>{tab.label}</span>
              {disabled && <span className="pdf-tab-badge">Yakında</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================
   Kitap Bilgisi Sekmesi
   ============================================ */
function KitapBilgisiTab({
  kitap,
  onKitapChange,
  onAnalyze,
  analyzing,
}: {
  kitap: KitapBilgisi;
  onKitapChange: (kitap: KitapBilgisi) => void;
  onAnalyze: () => void;
  analyzing: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (!file) return;
      if (file.type !== 'application/pdf') {
        alert('Lütfen sadece PDF dosyası seçin.');
        return;
      }
      onKitapChange({
        file,
        fileName: file.name,
        fileSize: file.size,
        totalPages: 0,
      });
    },
    [onKitapChange],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer.files.length > 0) {
        handleFiles(Array.from(e.dataTransfer.files));
      }
    },
    [handleFiles],
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(Array.from(e.target.files));
    }
  };

  return (
    <div className="pdf-tab-panel">
      <div className="pdf-upload-area">
        <div
          className="pdf-drop-zone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          style={{ cursor: 'pointer' }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            onChange={handleInputChange}
            style={{ display: 'none' }}
          />
          <div className="pdf-drop-icon">📕</div>
          <div className="pdf-drop-text">
            PDF dosyasını sürükleyip bırakın veya seçmek için tıklayın
          </div>
          <div className="pdf-drop-hint">Sadece PDF — Maksimum 50 MB</div>
        </div>

        {kitap.file && (
          <div className="pdf-file-card">
            <div className="pdf-file-icon">{fileIcon('pdf')}</div>
            <div className="pdf-file-meta">
              <div className="pdf-file-name">{kitap.fileName}</div>
              <div className="pdf-file-details">
                <span>{formatFileSize(kitap.fileSize)}</span>
                <span className="pdf-sep">•</span>
                <span>
                  {kitap.totalPages > 0
                    ? `${kitap.totalPages} sayfa`
                    : 'Sayfa sayısı alınıyor...'}
                </span>
              </div>
            </div>
            <button
              className="pdf-analyze-btn"
              disabled={analyzing}
              onClick={onAnalyze}
            >
              {analyzing ? 'Analiz Ediliyor...' : 'Kitabı Analiz Et'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================
   Gemini Layout Sekmesi
   ============================================ */
function GeminiLayoutTab({
  totalPages,
  pdfFile,
  onAnalyzeEntireBook,
  analyzing,
}: {
  totalPages: number;
  pdfFile: File | null;
  onAnalyzeEntireBook?: () => void;
  analyzing?: boolean;
}) {
  const [state, setState] = useState({
    selectedPage: null as number | null,
    zoomPercent: 100,
  });
  
  const [pages, setPages] = useState<GeminiPage[]>([]);
  const [loadingPage, setLoadingPage] = useState<number | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [excludedTexts, setExcludedTexts] = useState<string[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);

  const currentPageData = state.selectedPage
    ? pages.find(p => p.pageNumber === state.selectedPage) || null
    : null;

  // Process a single page with Gemini
  const processPageGemini = useCallback(async (pageNumber: number) => {
    if (!pdfFile) return null;
    
    setLoadingPage(pageNumber);
    setGeminiError(null);
    
    try {
      // Extract text using pdfjs
      const pdfWorker = await import('../../services/pdfWorker');
      pdfWorker.configurePdfWorker();
      
      const pdfjsLib = await import('pdfjs-dist');
      const pdfjs = (pdfjsLib as any).pdfjs ?? pdfjsLib;
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = textContent.items.map((item: any) => item.str).join('\n');
      
      // Get LLM service
      const llmService = LLMService.getInstance();
      
      // Segment with Gemini
      const result = await segmentQuestionsFromText(text, llmService);
      
      if (result) {
        setExcludedTexts(result.excluded);
        return {
          pageNumber,
          text,
          textLength: text.length,
          questionsDetected: result.questions.length,
          questions: result.questions,
        };
      }
      
      return {
        pageNumber,
        text,
        textLength: text.length,
        questionsDetected: 0,
        questions: [],
        llm_failed: true,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini işlemi başarısız';
      setGeminiError(`Sayfa ${pageNumber} hatası: ${message}`);
      return null;
    } finally {
      setLoadingPage(null);
    }
  }, [pdfFile]);

  const handlePageSelect = useCallback(
    async (pageNumber: number) => {
      setState(prev => ({ ...prev, selectedPage: pageNumber }));
      
      // Process if not already processed
      if (!pages.find(p => p.pageNumber === pageNumber)) {
        const pageData = await processPageGemini(pageNumber);
        if (pageData) {
          setPages(prev => [...prev, pageData]);
        }
      }
    },
    [pages, processPageGemini],
  );

  const renderPageThumbnails = () => {
    const pageThumbs = [];
    for (let i = 1; i <= totalPages; i++) {
      const isProcessed = pages.find(p => p.pageNumber === i);
      const isLoading = loadingPage === i;
      const isActive = state.selectedPage === i;
      
      pageThumbs.push(
        <button
          key={i}
          className={`pdf-tab-btn${isActive ? ' pdf-tab-btn-active' : ''}${isLoading ? ' pdf-tab-btn-loading' : ''}`}
          onClick={() => handlePageSelect(i)}
          disabled={isLoading}
        >
          <span>Sayfa {i}</span>
        </button>
      );
    }
    return pageThumbs;
  };

  return (
    <div className="pdf-tab-panel">
      {loadingPage && (
        <div className="pdf-loading-overlay">
          <div className="pdf-loading-content">
            <div className="pdf-loading-spinner" />
            <span>Sayfa {loadingPage} Gemini tarafından işleniyor...</span>
          </div>
        </div>
      )}

      {geminiError && <div className="pdf-error">{geminiError}</div>}

      {totalPages === 0 && (
        <div className="pdf-empty">
          <div className="pdf-empty-icon">📕</div>
          <div className="pdf-empty-title">PDF yüklenmedi</div>
          <div className="pdf-empty-desc">
            Lütfen önce Kitap Bilgisi sekmesinden bir PDF dosyası yükleyin.
          </div>
        </div>
      )}

      {totalPages > 0 && (
        <div className="pdf-layout-container">
          <div className="pdf-layout-sidebar">
            <div className="pdf-layout-sidebar-header">
              <span>Sayfalar ({totalPages})</span>
            </div>
            <div className="pdf-layout-page-thumbs">
              {renderPageThumbnails()}
            </div>
          </div>

          <div className="pdf-layout-main">
            {state.selectedPage && (
              <div className="pdf-layout-content">
                <div className="pdf-layout-page-header">
                  Sayfa {state.selectedPage}
                  {currentPageData && (
                    <span className="pdf-layout-question-count">
                      {currentPageData.questionsDetected} soru tespit edildi
                    </span>
                  )}
                </div>
                
                {currentPageData && (
                  <div style={{ padding: 16 }}>
                    <div style={{ marginBottom: 16 }}>
                      <strong>Metin ({currentPageData.textLength} karakter)</strong>
                    </div>
                    
                    {currentPageData.llm_failed && (
                      <div style={{ color: '#d9534f', marginBottom: 16 }}>
                        ⚠️ LLM işleme hatası - metin doğrudan gösteriliyor
                      </div>
                    )}
                    
                    {excludedTexts.length > 0 && (
                      <div style={{ 
                        background: '#fff3cd', 
                        padding: 8, 
                        marginBottom: 16,
                        borderRadius: 4,
                        fontSize: 12,
                      }}>
                        <strong>Filtrelenen metinler:</strong> {excludedTexts.join(', ')}
                      </div>
                    )}
                    
                    {currentPageData.questions.length > 0 && (
                      <div>
                        <strong>Tespit Edilen Sorular:</strong>
                        <div style={{ marginTop: 8 }}>
                          {currentPageData.questions.map((q, idx) => (
                            <div 
                              key={idx} 
                              style={{ 
                                padding: 8, 
                                border: '1px solid #ddd',
                                marginBottom: 8,
                                borderRadius: 4,
                              }}
                            >
                              <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
                                <strong>Soru {q.questionNumber}</strong>
                                <span style={{
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: 11,
                                  background: q.type === 'acik_uclu' ? '#d4edda' : 
                                           q.type === 'coktan_secmeli' ? '#cce5ff' : '#e4ded3',
                                }}>
                                  {q.type === 'acik_uclu' ? 'Açık Uçlu' : 
                                   q.type === 'coktan_secmeli' ? 'Çoktan Seçmeli' : 'Belirsiz'}
                                </span>
                              </div>
                              <div style={{ fontSize: 13 }}>
                                {q.text.substring(0, 150)}...
                              </div>
                              {q.subQuestions.length > 0 && (
                                <div style={{ fontSize: 11, color: '#666', marginTop: 4 }}>
                                  Alt sorular: {q.subQuestions.map(sq => sq.harf).join(', ')}
                                </div>
                              )}
                              {q.choices.length > 0 && (
                                <div style={{ fontSize: 11, color: '#666', marginTop: 4 }}>
                                  Şıklar: {q.choices.length} adet
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {!currentPageData.questions.length && !currentPageData.llm_failed && (
                      <div style={{ color: '#666' }}>
                        Bu sayfada soru tespit edilmedi.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Helper function to segment text with Gemini
async function segmentQuestionsFromText(
  text: string, 
  llmService: LLMService
): Promise<{ questions: SegmentedQuestion[]; excluded: string[] } | null> {
  const SEGMENTATION_PROMPT = `
Aşağıdaki PDF sayfasından çıkarılmış ham metni analiz et. Sana verilen metni kullanarak soruları segmente et.

Kurallar:
1. Ad Soyad, Sınıf, Numara, Tarih, sayfa başlığı/dipnotu, yayınevi adı gibi kimlik/header/footer içerikleri asla soru olarak sayma.
2. "9. SINIF", "9 SINIF", "1. DÖNEM", "Sınıf: 9" gibi ifadeler soru numarası DEĞİLDİR. Bunlar header bilgileridir.
3. Sadece gerçek soru numaralandırmasını tanı: "1.", "1)", "Soru 1", "Soru 1:" gibi formatlarda başlayan metinler.
4. Alt maddeler (a, b, c) ile şıkları (A, B, C, D, E) birbirine karıştırma.
   - Alt maddeler: "a)", "b)", "c)" gibi küçük harflerle başlar
   - Şıklar: "A)", "B)", "C)" gibi büyük harflerle başlar
5. Şıklı sorularda hemen altında "A)", "B)", "C)" gibi gösterimi olan şıkları "sikler" dizisine ekle.
6. Açık uçlu sorularda "..............", "_______" gibi satır kalıpları vardır.

Çıktıyı SADECE şu JSON şemasına uygun olarak ver:

{
  "questions": [
    {
      "soru_no": "1",
      "govde": "...",
      "tip": "acik_uclu | coktan_secmeli | belirsiz",
      "alt_sorular": [{"harf": "a", "metin": "..."}],
      "sikler": [{"harf": "A", "metin": "..."}]
    }
  ],
  "excluded_header_footer_text": ["Ad Soyad", "9. SINIF", ...]
}

Metin:
${text}
`;

  try {
    const response = await llmService.generateContent(SEGMENTATION_PROMPT);
    
    // Try to parse JSON response
    try {
      const parsed = JSON.parse(response);
      const questions = parsed.questions || [];
      const excluded = parsed.excluded_header_footer_text || [];
      
      const formattedQuestions: SegmentedQuestion[] = questions.map((q: any) => ({
        questionNumber: q.soru_no,
        pageNumber: 1, // Will be set by caller
        text: q.govde,
        type: q.tip,
        subQuestions: q.alt_sorular || [],
        choices: q.sikler || [],
      }));
      
      return { questions: formattedQuestions, excluded };
    } catch {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const questions = parsed.questions || [];
        const excluded = parsed.excluded_header_footer_text || [];
        
        const formattedQuestions: SegmentedQuestion[] = questions.map((q: any) => ({
          questionNumber: q.soru_no,
          pageNumber: 1,
          text: q.govde,
          type: q.tip,
          subQuestions: q.alt_sorular || [],
          choices: q.sikler || [],
        }));
        
        return { questions: formattedQuestions, excluded };
      }
    }
  } catch (error) {
    console.error(`Gemini error:`, error);
  }
  
  return null;
}

/* ============================================
   Soru Testi Sekmesi (Soru Bölütleme)
   ============================================ */
function SoruTestiTab({
  pages,
  loading,
  error,
  segmentationResult,
  onSegment,
}: {
  pages: GeminiPage[];
  loading: boolean;
  error: string | null;
  segmentationResult: SegmentationResult | null;
  onSegment: () => void;
}) {
  return (
    <div className="pdf-tab-panel">
      {loading && (
        <div className="pdf-loading">
          <div className="pdf-loading-spinner" />
          <span>Sorular bölütleniyor...</span>
        </div>
      )}

      {error && <div className="pdf-error">{error}</div>}

      {!loading && !error && pages.length === 0 && (
        <div className="pdf-empty">
          <div className="pdf-empty-icon">🔎</div>
          <div className="pdf-empty-title">Soru testi için veri yok</div>
          <div className="pdf-empty-desc">
            Lütfen önce Kitap Bilgisi sekmesinden bir kitap yükleyin ve analiz edin.
          </div>
        </div>
      )}

      {!loading && !error && pages.length > 0 && !segmentationResult && (
        <div className="pdf-empty">
          <div className="pdf-empty-icon">🧩</div>
          <div className="pdf-empty-title">Soru bölütleme hazır</div>
          <div className="pdf-empty-desc">
            İlk sayfalardaki soruları otomatik olarak tespit etmek için
            aşağıdaki butona tıklayın.
          </div>
          <button
            className="pdf-analyze-btn"
            style={{ marginTop: 12 }}
            onClick={onSegment}
          >
            Soruları Bölütle
          </button>
        </div>
      )}

      {!loading && !error && segmentationResult && (
        <div className="sq-container">
          <div className="sq-header">
            <div className="sq-header-info">
              <span className="sq-header-title">
                Bölütleme Sonucu
              </span>
              <span className="sq-header-count">
                {segmentationResult.totalQuestions} soru tespit edildi
                (ilk {segmentationResult.totalPages} sayfa)
              </span>
            </div>
            <button
              className="pdf-copy-btn"
              onClick={onSegment}
            >
              🔄 Tekrar Bölütle
            </button>
          </div>

          <div className="sq-list">
            {segmentationResult.questions.map((q, idx) => (
              <div key={idx} className="sq-card">
                <div className="sq-card-header">
                  <div className="sq-card-header-left">
                    <span className="sq-card-number">
                      Soru {q.questionNumber}
                    </span>
                    <span className="sq-card-page">
                      Sayfa: {q.pageNumber}
                    </span>
                  </div>
                  <div className="sq-card-header-right">
                    <span className={`sq-badge ${q.type === 'acik_uclu' ? 'sq-badge-acik' : 
                        q.type === 'coktan_secmeli' ? 'sq-badge-coktan' : 'sq-badge-belirsiz'}`}>
                      {q.type === 'acik_uclu' ? 'Açık Uçlu' : 
                       q.type === 'coktan_secmeli' ? 'Çoktan Seçmeli' : 'Belirsiz'}
                    </span>
                  </div>
                </div>
                <div className="sq-card-body">
                  {q.text}
                </div>
                {q.subQuestions.length > 0 && (
                  <div className="sq-card-subquestions">
                    Alt sorular: {q.subQuestions.map(sq => sq.harf).join(', ')}
                  </div>
                )}
                {q.choices.length > 0 && (
                  <div className="sq-card-choices">
                    Şıklar: {q.choices.length} adet
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================
   Yakında Bileşeni
   ============================================ */
function YakindaPanel({ title }: { title: string }) {
  return (
    <div className="pdf-tab-panel">
      <div className="pdf-empty">
        <div className="pdf-empty-icon">🚧</div>
        <div className="pdf-empty-title">Bu özellik yakında eklenecek.</div>
        <div className="pdf-empty-desc">{title}</div>
      </div>
    </div>
  );
}

/* ============================================
   PDF Kitaplar Sayfası
   ============================================ */
export default function PdfKitaplarPage() {
  const [activeTab, setActiveTab] = useState<TabId>('kitap-bilgisi');
  const [kitap, setKitap] = useState<KitapBilgisi>({
    file: null,
    fileName: '',
    fileSize: 0,
    totalPages: 0,
  });
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [geminiPages, setGeminiPages] = useState<GeminiPage[]>([]);
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  // Soru bölütleme state
  const [segmentationResult, setSegmentationResult] =
    useState<SegmentationResult | null>(null);
  const [segmentLoading, setSegmentLoading] = useState(false);
  const [segmentError, setSegmentError] = useState<string | null>(null);

  const disabledTabs: TabId[] = ['ai-analizi'];

  const handleAnalyze = useCallback(async () => {
    if (!kitap.file) return;
    setAnalyzing(true);
    setAnalyzeError(null);
    setGeminiPages([]);
    setGeminiError(null);
    setSegmentationResult(null);
    setSegmentError(null);

    try {
      // Lazy loading: Only count pages, don't full analysis
      const totalPages = await getTotalPages(kitap.file);
      setKitap((prev) => ({ ...prev, totalPages }));
      setGeminiLoading(false);
      setActiveTab('gemini-layout');
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Analiz sırasında hata oluştu.';
      setAnalyzeError(message);
    } finally {
      setAnalyzing(false);
    }
  }, [kitap.file]);

  // Analyze entire book with Gemini
  const handleAnalyzeEntireBook = useCallback(async () => {
    if (!kitap.file) return;
    setGeminiLoading(true);
    setGeminiError(null);

    try {
      const { pages } = await processPdfWithGemini(kitap.file, kitap.totalPages);
      
      // Now segment each page
      const llmService = LLMService.getInstance();
      const segmented = await Promise.all(
        pages.map(async (page) => {
          if (page.text) {
            const result = await segmentQuestionsFromText(page.text, llmService);
            if (result) {
              return {
                ...page,
                questions: result.questions.map((q: SegmentedQuestion) => ({
                  ...q,
                  pageNumber: page.pageNumber,
                })),
              };
            }
          }
          return page;
        })
      );
      
      setGeminiPages(segmented);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gemini işlemi başarısız oldu.';
      setGeminiError(message);
    } finally {
      setGeminiLoading(false);
    }
  }, [kitap.file, kitap.totalPages]);

  const handleSegmentQuestions = useCallback(async () => {
    if (geminiPages.length === 0) return;
    setSegmentLoading(true);
    setSegmentError(null);
    setSegmentationResult(null);

    try {
      // Build segmentation result from already processed pages
      const allQuestions: SegmentedQuestion[] = geminiPages.flatMap(p => 
        p.questions.map(q => ({ ...q, pageNumber: p.pageNumber }))
      );
      
      const result: SegmentationResult = {
        questions: allQuestions,
        totalQuestions: allQuestions.length,
        totalPages: geminiPages.length,
        rawPages: geminiPages.map(p => ({ pageNumber: p.pageNumber, text: p.text })),
        failedPages: geminiPages.filter(p => p.llm_failed).map(p => p.pageNumber),
      };
      
      setSegmentationResult(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Soru bölütleme sırasında hata oluştu.';
      setSegmentError(message);
    } finally {
      setSegmentLoading(false);
    }
  }, [geminiPages]);

  return (
    <div className="pdf-container">
      <TabBar
        active={activeTab}
        onChange={setActiveTab}
        disabledIds={disabledTabs}
      />

      <div className="pdf-tab-content">
        {activeTab === 'kitap-bilgisi' && (
          <KitapBilgisiTab
            kitap={kitap}
            onKitapChange={setKitap}
            onAnalyze={handleAnalyze}
            analyzing={analyzing}
          />
        )}

        {activeTab === 'gemini-layout' && (
          <GeminiLayoutTab
            totalPages={kitap.totalPages}
            pdfFile={kitap.file}
            onAnalyzeEntireBook={handleAnalyzeEntireBook}
            analyzing={geminiLoading}
          />
        )}

        {activeTab === 'sorular' && (
          <SoruTestiTab
            pages={geminiPages}
            loading={segmentLoading}
            error={segmentError}
            segmentationResult={segmentationResult}
            onSegment={handleSegmentQuestions}
          />
        )}

        {activeTab === 'ai-analizi' && (
          <YakindaPanel title="AI Analizi sekmesi çok yakında eklenecek." />
        )}
      </div>

      {analyzeError && (
        <div className="pdf-error-row">
          <span>{analyzeError}</span>
          <button
            className="pdf-error-clear"
            onClick={() => setAnalyzeError(null)}
          >
            Kapat
          </button>
        </div>
      )}
    </div>
  );
}