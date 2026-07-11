# KimyaSınav AI — Mimari Dokümanı

## Mimari Yaklaşım

- Modüler yapı
- Clean Architecture
- Feature-based organizasyon
- SOLID
- DRY
- KISS

## Teknoloji Yığını

### Frontend
- React
- TypeScript
- TailwindCSS
- shadcn/ui

### Backend
- FastAPI
- Python

### Veritabanı
- PostgreSQL
- pgvector

### AI
- OpenAI API
- Embedding
- RAG
- LLM Router

### OCR
- PaddleOCR

### Word
- python-docx

### PDF
- PyMuPDF

## Modüller

Dashboard

Question Pool

Books

Learning Outcomes

Scenarios

Exam Generator

Templates

History

Settings

AI Services

OCR Services

RAG Services

## Veri Akışı

### PDF İşleme Akışı
```
PDF
 → OCR
 → Soru Ayrıştırma
 → Embedding
 → Kazanım Eşleştirme
 → Soru Havuzu
```

### Sınav Oluşturma Akışı
```
Sınav Oluştur
 → Senaryo Analizi
 → Soru Seçimi
 → AI Kontrolü
 → Word Şablonu
 → DOCX
 → PDF
```

## AI İlkesi

AI yalnızca yorum gerektiren işlerde kullanılacak.

Diğer işlemler algoritma ile çözülecek.

## Klasör Yapısı

Mevcut proje kök yapısı korunarak aşağıdaki organizasyon önerilir:

```
MaarifAsistani/
│
├── api/                          # Vercel Serverless Functions (mevcut)
│   ├── health.ts
│   ├── kazanimlar.ts
│   └── storage.ts
│
├── src/                          # Frontend kaynak kodu
│   ├── components/               # Paylaşılan UI bileşenleri
│   │   └── ui/                   # shadcn/ui bileşenleri
│   │
│   ├── features/                 # Feature-based modüller
│   │   ├── dashboard/
│   │   ├── question-pool/
│   │   ├── books/
│   │   ├── learning-outcomes/
│   │   ├── scenarios/
│   │   ├── exam-generator/
│   │   ├── templates/
│   │   ├── history/
│   │   └── settings/
│   │
│   ├── services/                 # API servis katmanı
│   │   ├── ai/
│   │   ├── ocr/
│   │   └── rag/
│   │
│   ├── hooks/                    # Custom React hooks
│   ├── lib/                      # Yardımcı fonksiyonlar
│   ├── types/                    # TypeScript tipleri
│   └── styles/                   # Global stiller
│
├── backend/                      # Python FastAPI backend
│   ├── app/
│   │   ├── api/                  # API route'ları
│   │   ├── core/                 # Yapılandırma, middleware
│   │   ├── models/               # Veritabanı modelleri
│   │   ├── services/             # İş mantığı
│   │   │   ├── ai/
│   │   │   ├── ocr/
│   │   │   └── rag/
│   │   └── schemas/              # Pydantic şemaları
│   │
│   └── tests/
│
├── docs/                         # Dokümantasyon
│   ├── AI_DEVELOPER_RULES.md
│   ├── PROJECT_CONTEXT.md
│   └── ARCHITECTURE.md
│
├── App.tsx                       # (yeniden yazılacak)
├── App.css                       # (yeniden yazılacak)
├── index.html
├── index.web.tsx
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vercel.json
```

### Klasör İlkeleri

- **src/features/**: Her modül kendi component, hook ve stilini içerir
- **src/services/**: API çağrıları ve dış servis entegrasyonları
- **backend/app/services/**: Python tarafında AI, OCR, RAG servisleri
- **api/**: Vercel serverless fonksiyonlar (geçiş sürecinde korunur, sonra backend'e taşınır)