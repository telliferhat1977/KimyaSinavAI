# PaddleOCR Kurulum ve Kullanım Kılavuzu

## Genel Bakış

Bu proje, PDF dosyalarından metin çıkarmak için **PaddleOCR** kullanır. PaddleOCR, hafif ve yüksek doğruluklu bir OCR motorudur.

## Mimarî

```
TypeScript Frontend (React)
    │
    │  HTTP POST /ocr (JSON)
    │
    ▼
Python Backend (backend/ocr_service.py)
    │
    ├── PyMuPDF (PDF → Görsel)
    │
    └── PaddleOCR (Görsel → Metin)
```

## Kurulum Adımları

### 1. Python Bağımlılıklarını Yükleyin

```bash
pip install paddlepaddle paddleocr PyMuPDF
```

> **Not**: Bu işlem 5-15 dakika sürebilir. PaddlePaddle (104 MB) ve OpenCV (45 MB) gibi büyük paketler indirilir.

### 2. OCR Backend'ini Başlatın

```bash
python backend/ocr_service.py
```

Varsayılan olarak `http://127.0.0.1:8765` adresinde çalışır.

İsteğe bağlı parametreler:
```bash
python backend/ocr_service.py --port 8765 --host 127.0.0.1
```

### 3. Backend'in Çalıştığını Doğrulayın

```bash
curl http://127.0.0.1:8765/health
```

Başarılı yanıt:
```json
{
  "status": "ok",
  "paddleocr_available": true,
  "pymupdf_available": true
}
```

## Kullanım

### Frontend'den OCR Kullanımı

OCR özellikleri `PdfKitaplarPage` üzerinden kullanılır:

1. **PDF Yükleme**: Kitap Bilgisi sekmesinden PDF dosyası seçin
2. **OCR Analizi**: "Kitabı Analiz Et" butonuna tıklayın
3. **Önizleme**: OCR Önizleme sekmesinde sonuçları görüntüleyin

### OCR Önizleme Ekranında Gösterilenler

- **Sayfa Numarası**: Her sayfanın başlığı
- **Çıkarılan Metin**: PaddleOCR tarafından tanınan metin
- **Güven Skoru**: Her sayfa için ortalama güven skoru (yüzde olarak)
  - Yeşil: ≥%80 (yüksek güven)
  - Sarı: ≥%50 (orta güven)
  - Kırmızı: <%50 (düşük güven)
- **Metin Blokları**: Her metin bloğu için:
  - Metin içeriği
  - Blok güven skoru
  - Bounding box koordinatları `[x1, y1, x2, y2]`

### Programatik Kullanım

```typescript
import { OcrEngine, PaddleOcrProvider } from './services/ocr/ocrEngine';

// Backend kontrolü
const isRunning = await OcrEngine.ensureBackendRunning();

// PDF işleme
const engine = new OcrEngine();
const results = await engine.processPdf('/path/to/file.pdf', [1, 2, 3]);

// Tek görsel OCR
const provider = new PaddleOcrProvider();
const result = await provider.recognize(imageBlob, cropMetadata);
```

## API Referansı

### `POST /ocr`

PDF dosyasını OCR ile işler.

**İstek:**
```json
{
  "file_path": "/path/to/document.pdf",
  "pages": [1, 2, 3]
}
```

**Yanıt:**
```json
{
  "pages": [
    {
      "page": 1,
      "text": "Sayfa metni...",
      "confidence": 0.95,
      "blocks": [
        {
          "text": "Metin bloğu",
          "confidence": 0.95,
          "bbox": [10.5, 20.3, 500.1, 40.2]
        }
      ]
    }
  ],
  "total_pages": 3
}
```

### `GET /health`

Backend durumunu kontrol eder.

## Sorun Giderme

### Backend Bağlantı Hatası

Backend çalışmıyorsa, frontend otomatik olarak `pdfjs-dist` fallback'ini kullanır (güven skoru ve bounding box olmadan).

### PaddleOCR Kurulumu

Eğer `pip install` başarısız olursa, aşağıdaki adımları deneyin:

```bash
pip install --upgrade pip
pip install paddlepaddle==3.3.1 paddleocr==3.7.0 PyMuPDF==1.28.0
```

### Windows'ta Uzun Yol Hatası

Eğer `pip install` sırasında "Path too long" hatası alırsanız:

```bash
# Windows'ta uzun yol desteğini etkinleştirin
# veya Python'u kısa bir yola kurun (örn. C:\Python311)
```

## Güvenlik Notları

- Backend sadece `127.0.0.1` (localhost) üzerinde çalışır
- Dış ağlardan erişime kapalıdır
- Geçici görseller işlem sonrası otomatik silinir
- OCR işlemi için dosyalar diske yazılmaz (geçici dosyalar dışında)

## Versiyon Bilgisi

- PaddleOCR: 3.7.0
- PaddlePaddle: 3.3.1
- PyMuPDF: 1.28.0
- Python: 3.8+