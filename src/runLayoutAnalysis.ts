/**
 * Layout Analysis Test
 *
 * Sadece ilk sayfadaki OCR metin bloklarını bounding box koordinatları
 * ile birlikte konsola yazdırır.
 *
 * Kullanım:
 *   npx tsx src/runLayoutAnalysis.ts <pdf-dosya-yolu>
 *
 * Örnek:
 *   npx tsx src/runLayoutAnalysis.ts "C:\yol\dosya.pdf"
 */

/* ============================================
   PDF Sayfasındaki Her Bir Metin Bloğu
   ============================================ */
interface TextBlock {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

/* ============================================
    Ana Fonksiyon
   ============================================ */
async function analyzeLayout(pdfPath: string): Promise<void> {
  console.log('\n========================================');
  console.log('  LAYOUT ANALYSIS TEST');
  console.log('  Sadece sayfa 1 — Bounding Box Görüntüleme');
  console.log('========================================\n');

  // pdfjs-dist'i import et
  const pdfjsLib = await import('pdfjs-dist');
  const pdfjs = (pdfjsLib as any).pdfjs ?? pdfjsLib;

  // Web worker yolunu ayarla
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url,
  ).toString();

  // PDF'i yükle
  console.log(`Dosya: ${pdfPath}\n`);
  const loadingTask = pdfjs.getDocument(pdfPath);
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  console.log(`Toplam sayfa: ${totalPages}`);
  console.log(`İşlenen sayfa: 1 (yalnızca ilk sayfa)\n`);

  // Sadece 1. sayfayı al
  const page = await pdf.getPage(1);

  // Sayfa boyutunu al (point cinsinden)
  const viewport = page.getViewport({ scale: 1.0 });
  const pageWidth = viewport.width;
  const pageHeight = viewport.height;

  console.log(`Sayfa boyutu: ${pageWidth.toFixed(1)} x ${pageHeight.toFixed(1)} pt\n`);

  // Metin içeriğini al (her item bounding box bilgisi taşır)
  const content = await page.getTextContent();

  const blocks: TextBlock[] = [];

  for (const item of content.items) {
    // pdfjs text item'larının yapısı:
    // { str, transform: [a, b, c, d, tx, ty], width, height? }
    const tx = (item as any).transform?.[4] ?? 0;  // x coordinate
    const ty = (item as any).transform?.[5] ?? 0;  // y coordinate
    const w = (item as any).width ?? 0;
    // pdfjs'de height her item'da olmayabilir, font'tan alınabilir
    const h = (item as any).height ?? 0;
    const str = (item as any).str ?? '';

    // pdfjs'de y koordinatı sayfanın ALTINDAN itibaren ölçülür.
    // Yukarıdan ölçülen y koordinatı: pageHeight - ty
    // Gerçek OCR motorları gibi yukarıdan başlayan koordinat sistemi:
    const yFromTop = pageHeight - ty - h;

    blocks.push({
      x: tx,
      y: yFromTop,
      width: w,
      height: h,
      text: str,
    });
  }

  // Sonuçları yazdır
  console.log('Sayfa 1 — OCR Metin Blokları (Bounding Box):');
  console.log('----------------------------------------');

  if (blocks.length === 0) {
    console.log('(Bu sayfada metin bulunamadı)');
  }

  // Küçük metin parçalarını grupla (yakın olanları)
  // Önce yukarıdan aşağıya, sonra soldan sağa sırala
  blocks.sort((a, b) => {
    const yDiff = a.y - b.y;
    if (Math.abs(yDiff) > 5) return yDiff;
    return a.x - b.x;
  });

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const textPreview = b.text.length > 80
      ? b.text.substring(0, 80) + '...'
      : b.text;

    console.log(`\nBlok ${i + 1}:`);
    console.log(`  Konum    : x=${b.x.toFixed(1)}  y=${b.y.toFixed(1)}`);
    console.log(`  Boyut    : ${b.width.toFixed(1)} x ${b.height.toFixed(1)} pt`);
    console.log(`  Metin    : "${textPreview}"`);
  }

  console.log(`\n----------------------------------------`);
  console.log(`Toplam metin bloğu: ${blocks.length}`);
  console.log('========================================\n');
}

/* ============================================
   Çalıştırma
   ============================================ */
const pdfPath = process.argv[2];

if (!pdfPath) {
  console.error('\n❌ HATA: PDF dosya yolu belirtilmedi.');
  console.error('\nKullanım:');
  console.error('  npx tsx src/runLayoutAnalysis.ts <pdf-dosya-yolu>');
  console.error('\nÖrnek:');
  console.error('  npx tsx src/runLayoutAnalysis.ts "C:\\Users\\FERHAT\\Downloads\\kimya-soru.pdf"\n');
  process.exit(1);
}

analyzeLayout(pdfPath).catch((err) => {
  console.error('\n❌ HATA:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});