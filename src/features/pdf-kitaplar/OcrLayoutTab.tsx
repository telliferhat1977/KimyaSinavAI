/**
 * OCR Layout Tab (Gemini-based)
 * 
 * Uses Gemini LLM for question segmentation instead of PaddleOCR.
 * Displays questions detected by Gemini with filtering info.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import type { BlockTip, SoruTip } from '../../types';

/* ============================================
   Gemini Page Result
   ============================================ */
type GeminiPage = {
  pageNumber: number;
  text: string;
  textLength: number;
  questionsDetected: number;
  questions: Array<{
    soru_no: string;
    tip: SoruTip;
    govde: string;
    alt_sorular: Array<{ harf: string; metin: string }>;
    sikler: Array<{ harf: string; metin: string }>;
  }>;
  llm_failed?: boolean;
};

/* ============================================
   Layout Tab Controls
   ============================================ */
export type LayoutTabControls = {
  showTextBlock: boolean;
  showQuestions: boolean;
};

type LayoutTabState = {
  selectedPage: number | null;
  controls: LayoutTabControls;
};

type LazyPageState = {
  processedPages: Map<number, GeminiPage>;
  loadingPages: Set<number>;
};

// Question type colors
const QUESTION_TYPE_COLORS: Record<SoruTip, string> = {
  acik_uclu: '#5CB85C',
  coktan_secmeli: '#4A90D9',
  belirsiz: '#999999',
};

/* ============================================
// Main Component
============================================ */
export function OcrLayoutTab({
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
  const [state, setState] = useState<LayoutTabState>({
    selectedPage: null,
    controls: {
      showTextBlock: true,
      showQuestions: true,
    },
  });

  const lazyStateRef = useRef<LazyPageState>({
    processedPages: new Map(),
    loadingPages: new Set(),
  });

  const [loadingPage, setLoadingPage] = useState<number | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  const [pages, setPages] = useState<GeminiPage[]>([]);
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
      const { LLMService } = await import('../../services/llm/llmService');
      const llmService = LLMService.getInstance();
      
      // Segment with Gemini
      const result = await segmentPageWithGemini(text, llmService);
      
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
          className={`ocr-layout-page-btn${isActive ? ' ocr-layout-page-btn-active' : ''}${isLoading ? ' ocr-layout-page-btn-loading' : ''}`}
          onClick={() => handlePageSelect(i)}
          disabled={isLoading}
        >
          <span>Sayfa {i}</span>
          {isProcessed && (
            <span className="ocr-layout-page-status ocr-layout-page-cached">✓</span>
          )}
          {isLoading && (
            <span className="ocr-layout-page-status ocr-layout-page-loading-spinner" />
          )}
          {!isProcessed && !isLoading && (
            <span className="ocr-layout-page-status ocr-layout-page-pending">○</span>
          )}
        </button>
      );
    }
    return pageThumbs;
  };

  const updateControls = useCallback(
    (partial: Partial<LayoutTabControls>) => {
      setState((prev) => ({
        ...prev,
        controls: { ...prev.controls, ...partial },
      }));
    },
    [],
  );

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
        <div className="ocr-layout-container">
          <div className="ocr-layout-toolbar">
            <div className="ocr-layout-toolbar-group">
              <label className="ocr-layout-checkbox">
                <input
                  type="checkbox"
                  checked={state.controls.showTextBlock}
                  onChange={(e) => updateControls({ showTextBlock: e.target.checked })}
                />
                Metin Bloğu
              </label>
              <label className="ocr-layout-checkbox">
                <input
                  type="checkbox"
                  checked={state.controls.showQuestions}
                  onChange={(e) => updateControls({ showQuestions: e.target.checked })}
                />
                Sorular
              </label>
            </div>

            {onAnalyzeEntireBook && (
              <button
                className="ocr-layout-analyze-all-btn"
                onClick={onAnalyzeEntireBook}
                disabled={analyzing}
                title="Tüm kitabı analiz et"
              >
                {analyzing ? 'Analiz ediliyor...' : 'Kitabı Analiz Et'}
              </button>
            )}
          </div>

          <div className="ocr-layout-main">
            <div className="ocr-layout-page-list">
              <div className="ocr-layout-page-list-header">
                <span>Sayfalar ({totalPages})</span>
              </div>
              {renderPageThumbnails()}
            </div>

            <div className="ocr-layout-viewport" ref={containerRef}>
              {state.selectedPage && currentPageData ? (
                <div style={{ padding: 16 }}>
                  <div className="ocr-layout-page-header">
                    Sayfa {state.selectedPage}
                    {currentPageData && (
                      <span className="ocr-layout-question-count">
                        {currentPageData.questionsDetected} soru tespit edildi
                      </span>
                    )}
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
                  
                  {state.controls.showTextBlock && (
                    <div style={{ marginBottom: 16 }}>
                      <strong>Metin ({currentPageData.textLength} karakter)</strong>
                      <div style={{ 
                        background: '#f5f5f5', 
                        padding: 8, 
                        borderRadius: 4,
                        marginTop: 8,
                        fontSize: 12,
                        maxHeight: 200,
                        overflow: 'auto',
                      }}>
                        {currentPageData.text.substring(0, 500)}...
                      </div>
                    </div>
                  )}
                  
                  {state.controls.showQuestions && currentPageData.questions.length > 0 && (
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
                              <strong>Soru {q.soru_no}</strong>
                              <span style={{
                                padding: '2px 6px',
                                borderRadius: 4,
                                fontSize: 11,
                                background: QUESTION_TYPE_COLORS[q.tip] || '#999',
                                color: '#fff',
                              }}>
                                {q.tip === 'acik_uclu' ? 'Açık Uçlu' : 
                                 q.tip === 'coktan_secmeli' ? 'Çoktan Seçmeli' : 'Belirsiz'}
                              </span>
                            </div>
                            <div style={{ fontSize: 13 }}>
                              {q.govde.substring(0, 150)}...
                            </div>
                            {q.alt_sorular.length > 0 && (
                              <div style={{ fontSize: 11, color: '#666', marginTop: 4 }}>
                                Alt sorular: {q.alt_sorular.map(sq => sq.harf).join(', ')}
                              </div>
                            )}
                            {q.sikler.length > 0 && (
                              <div style={{ fontSize: 11, color: '#666', marginTop: 4 }}>
                                Şıklar: {q.sikler.length} adet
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
              ) : (
                !state.selectedPage && (
                  <div className="pdf-empty">
                    <div className="pdf-empty-title">Sayfa seçin</div>
                    <div className="pdf-empty-desc">
                      Soldaki sayfalardan birini seçerek analiz başlatın.
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Helper function to segment text with Gemini
async function segmentPageWithGemini(
  text: string, 
  llmService: any
): Promise<{ questions: any[]; excluded: string[] } | null> {
  const SEGMENTATION_PROMPT = `
Aşağıdaki PDF sayfasından çıkarılmış ham metni analiz et. Sana verilen metni kullanarak soruları segmente et.

Kurallar:
1. Ad Soyad, Sınıf, Numara, Tarih, sayfa başlığı/dipnotu, yayınevi adı gibi kimlik/header/footer içerikleri asla soru olarak sayma.
2. "9. SINIF", "9 SINIF", "1. DÖNEM", "Sınıf: 9" gibi ifadeler soru numarası DEĞİLDİR. Bunlar header bilgileridir.
3. Sadece gerçek soru numaralandırmasını tanı: "1.", "1)", "Soru 1", "Soru 1:" gibi formatlarda başlayan metinler.
4. Alt maddeler (a, b, c) ile şıkları (A, B, C, D, E) birbirine karıştırma.
5. Şıklı sorularda hemen altında "A)", "B)", "C)" gibi gösterimi olan şıkları "sikler" dizisine ekle.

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
    
    try {
      const parsed = JSON.parse(response);
      return {
        questions: parsed.questions || [],
        excluded: parsed.excluded_header_footer_text || []
      };
    } catch {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          questions: parsed.questions || [],
          excluded: parsed.excluded_header_footer_text || []
        };
      }
    }
  } catch (error) {
    console.error(`Gemini error:`, error);
  }
  
  return null;
}