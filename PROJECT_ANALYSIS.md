# PROJECT ANALYSIS — Maarif Sınav Asistanı

> **Analiz Tarihi:** 7 Temmuz 2026  
> **Analist:** Senior Full Stack Software Architect  
> **Proje:** MaarifSınavAsistani (KimyaSınavAI)  
> **Durum:** İlk versiyon (v0.0.1)

---

## 1. Proje Özeti

Maarif Sınav Asistanı, **Kimya öğretmenleri** için tasarlanmış bir sınav hazırlık aracıdır.  
Öğretmenlerin sınıf, dönem ve senaryo seçerek **kazanım tablolarını** görüntülemesini ve  
sınav PDF/Excel dosyalarını Supabase'e yüklemesini sağlar.

**Mevcut Durum:** MVP aşamasında, temel işlevler çalışıyor ancak önemli mimari sorunlar var.

---

## 2. Klasör Yapısı

```
MaarifAsistani/
├── api/                          # Vercel Serverless Functions
│   ├── health.ts                 #   Health check endpoint
│   ├── kazanimlar.ts             #   Kazanım sorgulama (Supabase + Excel)
│   └── storage.ts                #   Supabase Storage işlemleri
│
├── node_modules/                 # Bağımlılıklar (gitignore'da olmalı)
├── .vite/                        # Vite önbellek (gitignore'da olmalı)
│
├── App.tsx                       # Ana React Native bileşeni (SORUNLU)
├── App.css                       # Stil dosyası (web için)
├── index.html                    # Web giriş noktası
├── index.web.tsx                 # Web React render başlangıcı
│
├── fix-step5.js                  # Geçici düzeltme scripti (SORUNLU)
├── Kimya Ortaöğretim (1).xlsx    # Kazanım verileri (SORUNLU)
│
├── package.json                  # Bağımlılıklar
├── tsconfig.json                 # TypeScript yapılandırması
├── vite.config.ts                # Vite yapılandırması
├── vercel.json                   # Vercel deployment
│
├── .env.example                  # Ortam değişkenleri şablonu
├── .eslintignore                 # ESLint istisnaları
├── .eslintrc.js                  # ESLint yapılandırması
├── .gitignore                    # Git istisnaları
├── .prettierrc.js                # Prettier yapılandırması
├── .watchmanconfig               # Watchman (React Native için)
│
├── Python_Veri_Bilimi_Yol_Haritasi.md   # (Eğitim dokümanı)
├── seviye1_python_tekrari.py            # (Eğitim dokümanı)
├── ornek_dosya.txt                      # (Eğitim dokümanı)
│
└── package-lock.json             # Bağımlılık kilidi
```

---

## 3. Teknolojiler

| Teknoloji | Versiyon | Kullanım Amacı | Durum |
|-----------|----------|----------------|-------|
| **React** | 19.2.3 | UI framework | ✅ |
| **React Native** | - | Mobil UI (import edilmiş) | ❌ Kullanılmıyor |
| **TypeScript** | 5.8.3 | Tip güvenliği | ✅ |
| **Vite** | 8.1.3 | Build tool / Dev server | ✅ |
| **Supabase JS** | 2.110.0 | Backend (Storage, Auth) | ✅ |
| **xlsx** | 0.18.5 | Excel dosyası okuma | ✅ |
| **Vercel** | - | Deployment | ✅ |
| **ESLint** | 8.x | Kod kalitesi | ⚠️ Eksik yapılandırma |
| **Prettier** | 2.8.8 | Kod formatlama | ⚠️ Eksik yapılandırma |

---

## 4. Güçlü Yönler

### 4.1 Mimari
- ✅ **Supabase entegrasyonu** — Storage ve potansiyel auth için hazır altyapı
- ✅ **Vercel Serverless Functions** — API'ler ayrı endpoint'ler olarak yapılandırılmış
- ✅ **TypeScript kullanımı** — Tip güvenliği mevcut
- ✅ **Vite build sistemi** — Modern ve hızlı derleme

### 4.2 Veri İşleme
- ✅ **Excel kazanım ayrıştırma** — `parseKazanimMetni()` regex ile başarılı parsing
- ✅ **Senaryo bazlı sorgulama** — 9-12. sınıf, dönem, senaryo desteği
- ✅ **Fen Lisesi / Normal Lise ayrımı** — Sayfa adı eşlemesi yapılmış
- ✅ **CORS yapılandırması** — API'lerde CORS başlıkları mevcut

### 4.3 UI/UX
- ✅ **Responsive tasarım** — CSS media query ile mobil uyum
- ✅ **Temiz CSS değişkenleri** — `:root` üzerinde renk/font tanımları
- ✅ **Adım adım akış** — Side panel'de adım göstergesi

### 4.4 Deployment
- ✅ **Vercel hazır** — `vercel.json` yapılandırması mevcut
- ✅ **Environment variables** — `.env.example` ile dokümante edilmiş

---

## 5. Sorunlar (Technical Debt)

### 🔴 KRİTİK — Hemen Çözülmeli

| # | Sorun | Dosya | Açıklama |
|---|-------|-------|----------|
| **S1** | **React Native / Web Karmaşası** | `App.tsx` | `react-native`, `react-native-safe-area-context`, `@react-native/new-app-screen` import edilmiş ama proje **Vite ile web'e derleniyor**. Bu paketler `package.json`'da bile yok. `App.tsx` çalışmaz. |
| **S2** | **Eksik Bağımlılıklar** | `App.tsx` | `react-native-safe-area-context`, `@react-native/new-app-screen` import edilmiş ama `package.json`'da tanımlı değil. `npm install` sonrası derleme hatası alınır. |
| **S3** | **App.tsx İçeriği Boş** | `App.tsx` | Mevcut `App.tsx` sadece React Native boilerplate içeriyor. **Kullanıcı arayüzü yok.** CSS'de tanımlı class'lar (`app-shell`, `topbar`, `workspace`, `side-panel`, `main-panel`, `option-grid` vb.) hiçbir yerde kullanılmıyor. |

### 🟡 YÜKSEK — Kısa Vadede Çözülmeli

| # | Sorun | Dosya | Açıklama |
|---|-------|-------|----------|
| **S4** | **fix-step5.js Script Bağımlılığı** | `fix-step5.js` | App.tsx'i manuel olarak düzelten bir script. Bu, **sürdürülemez** bir yaklaşım. Script'in içindeki JSX kodu App.tsx'e taşınmalı. |
| **S5** | **API Route Yapılandırması Eksik** | `vite.config.ts` | Vite dev server'da API'ler proxy'lenmemiş. `api/` klasörü Vercel'de serverless function olarak çalışır ama **lokal geliştirmede API'ler çalışmaz.** |
| **S6** | **Excel Dosyası Proje Kökünde** | `Kimya Ortaöğretim (1).xlsx` | 1.2 MB'lık Excel dosyası proje kökünde duruyor. **Git'e eklenmeli veya Supabase'e taşınmalı.** Dosya adında boşluk ve parantez var. |
| **S7** | **.env Dosyası Eksik** | Kök dizin | `.env.example` var ama `.env` yok. **Lokal geliştirme için gerekli.** |
| **S8** | **Supabase Auth Kullanılmıyor** | `api/storage.ts` | Service Role Key ile doğrudan bağlanılıyor. **Kullanıcı authentication'ı yok.** Herkes API'ye erişebilir. |

### 🟠 ORTA — Planlanmalı

| # | Sorun | Dosya | Açıklama |
|---|-------|-------|----------|
| **S9** | **Hata Yönetimi Eksik** | `api/kazanimlar.ts` | Hatalar `console.error` ile loglanmıyor. Sadece response dönülüyor. |
| **S10** | **TypeScript Tip Eksiklikleri** | `api/*.ts` | `ApiRequest`, `ApiResponse` tipleri manuel tanımlanmış. Vercel'in `VercelRequest`, `VercelResponse` tipleri kullanılmalı. |
| **S11** | **ESLint/Prettier Uyumsuzluğu** | `.eslintrc.js`, `.prettierrc.js` | ESLint eski versiyon (8.x), Prettier eski (2.8.8). Yapılandırmalar eksik. |
| **S12** | **Test Yok** | - | Projede **hiçbir test dosyası yok.** Unit test, integration test, e2e test yok. |
| **S13** | **CSS Sınıfları Kullanılmıyor** | `App.css` | 297 satırlık CSS'in büyük kısmı (`option-grid`, `option-card`, `upload-box`, `outcomes` vb.) **hiçbir component tarafından kullanılmıyor.** |
| **S14** | **.gitignore Eksik** | `.gitignore` | `node_modules/` dışında `.vite/`, `.env`, `dist/` eklenmemiş olabilir. |

### 🔵 DÜŞÜK — İyileştirme

| # | Sorun | Açıklama |
|---|-------|----------|
| **S15** | **Dosya Adında Türkçe Karakter** | `Kimya Ortaöğretim (1).xlsx` — boşluk ve parantez sorun çıkarabilir |
| **S16** | **Sabit String'ler** | API'lerde hata mesajları sabit string olarak yazılmış, i18n desteği yok |
| **S17** | **Watchman Gereksiz** | `.watchmanconfig` React Native için, web projesinde gereksiz |
| **S18** | **Eğitim Dosyaları Proje İçinde** | `Python_Veri_Bilimi_Yol_Haritasi.md`, `seviye1_python_tekrari.py` proje dosyası değil |

---

## 6. Gereksiz / Kullanılmayan Dosyalar

| Dosya | Durum | Açıklama |
|-------|-------|----------|
| `.watchmanconfig` | ❌ Gereksiz | React Native watchman config, web projesinde kullanılmaz |
| `fix-step5.js` | ❌ Geçici çözüm | Manuel düzeltme scripti, kalıcı çözümle değiştirilmeli |
| `Kimya Ortaöğretim (1).xlsx` | ⚠️ Taşınmalı | Supabase Storage'da olmalı, proje kökünde değil |
| `Python_Veri_Bilimi_Yol_Haritasi.md` | ❌ Proje dışı | Eğitim dokümanı, ayrı repo'ya taşınmalı |
| `seviye1_python_tekrari.py` | ❌ Proje dışı | Eğitim dokümanı, ayrı repo'ya taşınmalı |
| `ornek_dosya.txt` | ❌ Test dosyası | Python eğitimi sırasında oluştu, silinmeli |

---

## 7. Kullanılmayan Component'ler / Import'lar

| Import | Dosya | Durum |
|--------|-------|-------|
| `NewAppScreen` from `@react-native/new-app-screen` | `App.tsx` | ❌ Paket yok, kullanılmıyor |
| `StatusBar` from `react-native` | `App.tsx` | ❌ Web'de çalışmaz |
| `useColorScheme` from `react-native` | `App.tsx` | ❌ Web'de çalışmaz |
| `SafeAreaProvider` from `react-native-safe-area-context` | `App.tsx` | ❌ Paket yok, web'de çalışmaz |
| `useSafeAreaInsets` from `react-native-safe-area-context` | `App.tsx` | ❌ Paket yok, web'de çalışmaz |
| `StyleSheet` from `react-native` | `App.tsx` | ❌ Web'de çalışmaz |

---

## 8. Kullanılmayan API Endpoint'leri

| Endpoint | Dosya | Kullanım | Durum |
|----------|-------|----------|-------|
| `GET /api/health` | `api/health.ts` | Health check | ✅ Kullanılabilir |
| `GET /api/kazanimlar` | `api/kazanimlar.ts` | Kazanım sorgulama | ✅ Kullanılabilir |
| `GET /api/storage` | `api/storage.ts` | Dosya listeleme | ✅ Kullanılabilir |
| `POST /api/storage` | `api/storage.ts` | Signed URL oluşturma | ✅ Kullanılabilir |

**Not:** Tüm API'ler teknik olarak çalışır durumda ancak **frontend'den çağrılmıyor** çünkü App.tsx'te UI yok.

---

## 9. Mevcut Veri Modeli

### Supabase Storage
```
Bucket: maarif-files
└── kazanim-tablolari/
    └── Kimya.xlsx          # Excel kazanım tablosu
```

### Excel Yapısı (Kazanım Tablosu)
```
Sayfalar: 9. Sınıf, 10. Sınıf, 11. Sınıf, 11. Sınıf Fen Lisesi,
          12. Sınıf, 12. Sınıf Fen Lisesi

Sütun Yapısı:
  - 9. Sınıf:    [Alan, Konu, Kazanım, 1.D1, 1.D2, ..., 2.D1, ...]
  - 10+ Sınıf:   [Alan, Kazanım, 1.D1, 1.D2, ..., 2.D1, ...]
  - Veri satırları: 5. indeksten başlar
```

### API Response Formatı
```typescript
// GET /api/kazanimlar?sinif=10&donem=1&senaryo=1&fenLisesi=false
{
  kazanimlar: [
    { kod: "KİM.10.1.1", aciklama: "Kimyasal...", soruSayisi: 3 }
  ],
  toplamSoruSayisi: 25
}
```

---

## 10. KimyaSınav AI İçin Uygun Olmayan Bölümler

| Bölüm | Sorun | Öneri |
|-------|-------|-------|
| **React Native Import'ları** | Web projesinde React Native kullanılamaz | Tamamen kaldırılmalı, yerine React Web component'leri yazılmalı |
| **App.tsx İçeriği** | Sadece RN boilerplate, gerçek UI yok | Sıfırdan React Web UI yazılmalı |
| **fix-step5.js** | Geçici script, sürdürülemez | Kalıcı çözümle değiştirilmeli |
| **API Tip Tanımları** | Manuel tipler, Vercel tipleri kullanılmamış | `@vercel/node` tiplerine geçilmeli |
| **Auth Eksikliği** | Service Role Key açıkta, güvenlik zaafiyeti | JWT auth veya API key eklenmeli |
| **Test Eksikliği** | Hiç test yok | Jest + React Testing Library eklenmeli |

---

## 11. Refactor Önerileri

### Öncelik 1: Kritik (Hemen)
1. **App.tsx'i yeniden yaz** — React Native import'larını kaldır, React Web component'i oluştur
2. **Eksik paketleri yükle** veya kullanılmayan import'ları temizle
3. **fix-step5.js'deki JSX'i** App.tsx'e taşı ve script'i sil

### Öncelik 2: Yüksek (1-2 Hafta)
4. **Vite proxy yapılandırması** ekle (lokal API geliştirme için)
5. **Excel dosyasını** Supabase Storage'a taşı ve projeden kaldır
6. **.env dosyası** oluştur ve `.env.example`'ı güncelle
7. **API tiplerini** Vercel'in resmi tipleriyle değiştir

### Öncelik 3: Orta (1 Ay)
8. **Supabase Auth** ekle (öğretmen girişi)
9. **Hata loglama** mekanizması ekle
10. **ESLint/Prettier** yapılandırmasını güncelle
11. **Test altyapısı** kur (Jest + RTL)

### Öncelik 4: Düşük (2+ Ay)
12. **Eğitim dosyalarını** ayrı repo'ya taşı
13. **i18n desteği** ekle
14. **CI/CD pipeline** kur (GitHub Actions)

---

## 12. Riskler

| Risk | Seviye | Açıklama | Mitigasyon |
|------|--------|----------|------------|
| **App.tsx derlenmez** | 🔴 Kritik | React Native import'ları web'de çalışmaz | Hemen refactor yapılmalı |
| **Güvenlik açığı** | 🔴 Kritik | Service Role Key client tarafında kullanılabilir | Auth katmanı eklenmeli |
| **Veri kaybı** | 🟡 Yüksek | Excel dosyası sadece lokal | Supabase Storage'a taşınmalı |
| **Bağımlılık çakışması** | 🟡 Yüksek | React 19 + eski paket uyumsuzlukları | `npm audit` yapılmalı |
| **Ölçeklenemez API** | 🟡 Yüksek | Service Role Key ile tüm bucket'a erişim | Row Level Security (RLS) eklenmeli |

---

## 13. Sprint 1 İçin Öneriler

### Sprint 1 Hedefi: "Çalışan MVP"
**Tahmini Süre:** 1-2 hafta

| Task | Açıklama | Öncelik |
|------|----------|---------|
| **T1** | App.tsx'i React Web'e çevir (React Native import'larını kaldır) | 🔴 Kritik |
| **T2** | CSS class'larını kullanan UI component'lerini oluştur | 🔴 Kritik |
| **T3** | fix-step5.js'deki kodu App.tsx'e taşı, script'i sil | 🔴 Kritik |
| **T4** | Vite proxy yapılandırması ekle (lokal API için) | 🟡 Yüksek |
| **T5** | Excel dosyasını Supabase Storage'a yükle, projeden kaldır | 🟡 Yüksek |
| **T6** | .env dosyası oluştur, .gitignore'u güncelle | 🟡 Yüksek |
| **T7** | Eğitim dosyalarını projeden çıkar | 🔵 Düşük |

### Sprint 1 Sonrası Beklenen Durum
```
- Çalışan bir web arayüzü
- Kazanım sorgulama çalışıyor
- Dosya yükleme çalışıyor
- Lokal geliştirme ortamı hazır
- Temiz dosya yapısı
```

---

## 14. Ek Notlar

- Proje **Kimya dersi** için özel olarak tasarlanmış. Gelecekte diğer dersler için genişletilebilir.
- Excel dosyası MEB kazanım tablosu formatında. Diğer dersler için de benzer yapı kullanılabilir.
- Supabase'in RLS (Row Level Security) özelliği ile öğretmen bazında yetkilendirme yapılabilir.
- Vercel'in Edge Functions'ı ile API performansı artırılabilir.
- React 19'un yeni özellikleri (Server Components, Actions) kullanılabilir.

---

*Rapor sonu — Analiz tamamlandı.*