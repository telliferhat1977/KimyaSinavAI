/**
 * KimyaSınav AI — Ana Uygulama
 *
 * State-based routing ile sol menü, üst bar ve içerik alanı.
 */

import { useState, useEffect } from 'react';
import './App.css';
import './src/styles.css';
import type { Page, DashboardCard, IslemKaydi, MenuItem } from './src/types';
import SoruHavuzuPage from './src/features/soru-havuzu/SoruHavuzuPage';
import PdfKitaplarPage from './src/features/pdf-kitaplar/PdfKitaplarPage';
import SinavOlusturPage from './src/features/exam/SinavOlusturPage';
import WordSablonlariPage from './src/features/templates/WordSablonlariPage';
import KonuSoruTablolariPage from './src/features/konu-soru/KonuSoruTablolariPage';
import GecmisSinavlarPage from './src/features/exam/GecmisSinavlarPage';
import AyarlarPage from './src/features/settings/AyarlarPage';
import { LLMService } from './src/services/llm/llmService';

/* ============================================
   Menü Öğeleri
   ============================================ */
const MENU_ITEMS: MenuItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '📊' },
  { id: 'soru-havuzu', label: 'Soru Havuzu', icon: '📚' },
  { id: 'pdf-kitaplar', label: 'PDF Kitaplar', icon: '📄' },
  { id: 'konu-soru', label: 'Konu-Soru Dağılım Tabloları', icon: '📋' },
  { id: 'sinav-olustur', label: 'Sınav Oluştur', icon: '✏️' },
  { id: 'word-sablonlari', label: 'Word Şablonları', icon: '📑' },
  { id: 'gecmis-sinavlar', label: 'Geçmiş Sınavlar', icon: '📂' },
  { id: 'ayarlar', label: 'Ayarlar', icon: '⚙️' },
];

/* ============================================
   Dashboard Verileri (örnek)
   ============================================ */
const DASHBOARD_CARDS: DashboardCard[] = [
  { title: 'Toplam Soru', value: 148, icon: '📚' },
  { title: 'Toplam Kitap', value: 4, icon: '📄' },
  { title: 'Hazırlanan Yazılı', value: 12, icon: '✏️' },
  { title: 'Kazanım İlişkisi', value: 34, icon: '📋' },
];

const SON_ISLEMLER: IslemKaydi[] = [
  { id: 1, islem: '9. Sınıf Kimya Bilimi Dağılım Tablosu yüklendi.', tarih: 'Bugün', durum: 'hazir' },
  { id: 2, islem: 'Word Sınav Belgesi oluşturuldu: "2026-11-1Donem-2Senaryo.docx"', tarih: 'Bugün', durum: 'hazir' },
  { id: 3, islem: 'Soru Havuzuna 12 adet organik kimya sorusu eklendi.', tarih: 'Dün', durum: 'hazir' },
];

/* ============================================
   Sayfa Bileşenleri
   ============================================ */

function DashboardPage() {
  const [aiProviderInfo, setAiProviderInfo] = useState({ provider: 'Yükleniyor...', model: '' });

  useEffect(() => {
    const updateAiStatus = () => {
      const llmService = LLMService.getInstance();
      setAiProviderInfo(llmService.getActiveProviderInfo());
    };

    // Initial load
    updateAiStatus();

    // Listen for storage changes to update AI status dynamically
    window.addEventListener('storage', updateAiStatus);

    return () => {
      window.removeEventListener('storage', updateAiStatus);
    };
  }, []);

  return (
    <>
      <div className="dashboard-grid">
        {DASHBOARD_CARDS.map((card) => (
          <div className="dash-card" key={card.title}>
            <div className="dash-card-icon">{card.icon}</div>
            <div className="dash-card-value">{card.value}</div>
            <div className="dash-card-label">{card.title}</div>
          </div>
        ))}
      </div>

      <div className="dashboard-bottom">
        <div className="dash-panel">
          <h3>Son İşlemler</h3>
          <div className="islem-listesi">
            {SON_ISLEMLER.map((islem) => (
              <div className="islem-item" key={islem.id}>
                <span className="islem-ad">{islem.islem}</span>
                <span className="islem-tarih">{islem.tarih}</span>
                <span className={`islem-durum ${islem.durum}`}>
                  {islem.durum === 'hazir' ? 'Hazır' : 'Bekliyor'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="dash-panel">
          <h3>AI Durumu</h3>
          <div className="ai-status">
            <div className="ai-dot hazir" />
            <span className="ai-label">{aiProviderInfo.provider}</span>
            <span className="ai-durum" style={{ color: '#16a34a', fontWeight: 'bold' }}>
              {aiProviderInfo.model ? `🟢 ${aiProviderInfo.model}` : 'Yükleniyor...'}
            </span>
          </div>
          <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>
            API bağlantısı başarıyla sağlandı. {aiProviderInfo.model} modeli aktif. Yapılandırmayı değiştirmek için Ayarlar sayfasını kullanabilirsiniz.
          </p>
        </div>
      </div>
    </>
  );
}

/* ============================================
   Sayfa Router
   ============================================ */
function PageContent({ page }: { page: Page }) {
  switch (page) {
    case 'dashboard':
      return <DashboardPage />;
    case 'soru-havuzu':
      return <SoruHavuzuPage />;
    case 'pdf-kitaplar':
      return <PdfKitaplarPage />;
    case 'konu-soru':
      return <KonuSoruTablolariPage />;
    case 'sinav-olustur':
      return <SinavOlusturPage />;
    case 'word-sablonlari':
      return <WordSablonlariPage />;
    case 'gecmis-sinavlar':
      return <GecmisSinavlarPage />;
    case 'ayarlar':
      return <AyarlarPage />;
    default:
      return <DashboardPage />;
  }
}

/* ============================================
   Ana Uygulama
   ============================================ */
export default function App() {
  const [activePage, setActivePage] = useState<Page>('dashboard');

  const activeLabel =
    MENU_ITEMS.find((item) => item.id === activePage)?.label ?? 'Dashboard';

  return (
    <div className="layout">
      {/* Sol Menü */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <p className="eyebrow">KimyaSınav AI</p>
          <h2>Maarif Asistanı</h2>
        </div>
        <nav className="sidebar-nav">
          {MENU_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-item${activePage === item.id ? ' active' : ''}`}
              onClick={() => setActivePage(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Ana Alan */}
      <div className="main-area">
        {/* Üst Bar */}
        <header className="topbar">
          <h1>{activeLabel}</h1>
          <div className="topbar-right">
            <span className="topbar-badge">v0.1.0</span>
          </div>
        </header>

        {/* İçerik Alanı */}
        <main className="content-area">
          <PageContent page={activePage} />
        </main>
      </div>
    </div>
  );
}
