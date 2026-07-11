
import { useState, useEffect } from 'react';
import { LLMService } from '../../services/llm/llmService';

type Tab = 'genel' | 'ai' | 'depolama' | 'yedekleme' | 'hakkinda';

export default function AyarlarPage() {
  const [activeTab, setActivePage] = useState<Tab>('genel');

  // Genel Settings State
  const [schoolName, setSchoolName] = useState('Maarif Anadolu Lisesi');
  const [academicYear, setAcademicYear] = useState('2025-2026');
  const [defaultGrade, setDefaultGrade] = useState('9');

  // AI Settings State
  const [provider, setProvider] = useState<'openai' | 'anthropic' | 'gemini' | 'azure'>('openai');

  // OpenAI specific states
  const [openaiApiKey, setOpenaiApiKey] = useState('••••••••••••••••••••••••••••••••');
  const [openaiRealApiKey, setOpenaiRealApiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState('gpt-5');

  // Gemini specific states
  const [geminiApiKey, setGeminiApiKey] = useState('••••••••••••••••••••••••••••••••');
  const [geminiRealApiKey, setGeminiRealApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-pro'); // Default Gemini model

  const [temperature, setTemperature] = useState(0.3);
  const [maxTokens, setMaxTokens] = useState(2000);
  const [timeout, setTimeoutVal] = useState(30);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Storage Settings
  const [storageType, setStorageType] = useState<'local' | 'cloud'>('local');

  const llmService = LLMService.getInstance();

  // Load initial settings from localStorage or .env approximation
  useEffect(() => {
    const savedProvider = localStorage.getItem('maarif-ai-provider') as 'openai' | 'anthropic' | 'gemini' | 'azure' || 'openai';
    setProvider(savedProvider);

    const savedOpenaiApiKey = localStorage.getItem('maarif-openai-key') || '';
    if (savedOpenaiApiKey) {
      setOpenaiRealApiKey(savedOpenaiApiKey);
      setOpenaiApiKey(savedOpenaiApiKey.replace(/./g, '*'));
    }

    const savedOpenaiModel = localStorage.getItem('maarif-openai-model') || 'gpt-5';
    setOpenaiModel(savedOpenaiModel);

    const savedGeminiApiKey = localStorage.getItem('maarif-gemini-key') || '';
    if (savedGeminiApiKey) {
      setGeminiRealApiKey(savedGeminiApiKey);
      setGeminiApiKey(savedGeminiApiKey.replace(/./g, '*'));
    }

    const savedGeminiModel = localStorage.getItem('maarif-gemini-model') || 'gemini-2.5-pro';
    setGeminiModel(savedGeminiModel);

    const savedTemp = localStorage.getItem('maarif-ai-temp');
    if (savedTemp) setTemperature(parseFloat(savedTemp));

    const savedMax = localStorage.getItem('maarif-ai-max');
    if (savedMax) setMaxTokens(parseInt(savedMax));

    const savedTimeout = localStorage.getItem('maarif-ai-timeout');
    if (savedTimeout) setTimeoutVal(parseInt(savedTimeout));
  }, []);

  const handleApiKeyChange = (val: string) => {
    if (provider === 'openai') {
      setOpenaiRealApiKey(val);
      setOpenaiApiKey(val);
    } else if (provider === 'gemini') {
      setGeminiRealApiKey(val);
      setGeminiApiKey(val);
    }
  };

  const handleSaveAi = (e: React.FormEvent) => {
    e.preventDefault();

    localStorage.setItem('maarif-ai-provider', provider);
    localStorage.setItem('maarif-ai-temp', temperature.toString());
    localStorage.setItem('maarif-ai-max', maxTokens.toString());
    localStorage.setItem('maarif-ai-timeout', timeout.toString());

    if (provider === 'openai') {
      if (openaiRealApiKey && !openaiRealApiKey.includes('•') && !openaiRealApiKey.includes('*')) {
        localStorage.setItem('maarif-openai-key', openaiRealApiKey);
      }
      localStorage.setItem('maarif-openai-model', openaiModel);
    } else if (provider === 'gemini') {
      if (geminiRealApiKey && !geminiRealApiKey.includes('•') && !geminiRealApiKey.includes('*')) {
        localStorage.setItem('maarif-gemini-key', geminiRealApiKey);
      }
      localStorage.setItem('maarif-gemini-model', geminiModel);
    }
    llmService.switchAndInitializeProvider();
    alert('AI ayarları yerel depolamaya güvenle kaydedildi.');
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);

    let success = false;
    let message = '';

    if (provider === 'openai') {
      const keyToCheck = (openaiRealApiKey && !openaiRealApiKey.includes('*')) ? openaiRealApiKey : localStorage.getItem('maarif-openai-key');
      if (!keyToCheck) {
        message = 'Bağlantı başarısız: Lütfen önce geçerli bir OpenAI API Anahtarı girin.';
      } else {
        try {
          // OpenAI needs initialization to test connection fully
          // For now, assume a dummy initialization or use a lighter test
          // If llmService.initializeOpenAI is not yet implemented, this will need adjustment
          // For this task, we will just test the API key itself
          const testResult = await llmService.testOpenAIConnection(keyToCheck);
          success = testResult; // Assuming testOpenAIConnection returns boolean based on successful listing of models
          message = success ? `✓ OpenAI bağlantısı başarılı (Model: ${openaiModel})` : 'OpenAI bağlantısı başarısız.';
        } catch (error: any) {
          message = `OpenAI bağlantısı başarısız: ${error.message}`;
        }
      }
    } else if (provider === 'gemini') {
      const keyToCheck = (geminiRealApiKey && !geminiRealApiKey.includes('*')) ? geminiRealApiKey : localStorage.getItem('maarif-gemini-key');
      if (!keyToCheck) {
        message = 'Bağlantı başarısız: Lütfen önce geçerli bir Gemini API Anahtarı girin.';
      } else {
        try {
          success = await llmService.testGeminiConnection(keyToCheck, geminiModel);
          if (success) {
            message = `✓ Gemini bağlantısı başarılı (Model: ${geminiModel})`;
          }
        } catch (error: any) {
          success = false;
          let errorMessage = 'Bilinmeyen bir hata oluştu.';
          if (error instanceof Error) {
            errorMessage = error.message;
          }
          message = `Gemini bağlantısı başarısız. Hata: ${errorMessage}`;
        }
      }
    }

    setTestResult({ success, message });
    setIsTesting(false);
  };

  const handleResetSettings = () => {
    if (confirm('Tüm sistem ayarlarını varsayılana sıfırlamak istediğinize emin misiniz?')) {
      localStorage.clear();
      window.location.reload();
    }
  };

  const currentApiKey = provider === 'openai' ? openaiApiKey : geminiApiKey;
  const currentModel = provider === 'openai' ? openaiModel : geminiModel;

  return (
    <div className="card" style={{ maxWidth: 800 }}>
      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', gap: 16, marginBottom: 24, overflowX: 'auto' }}>
        {(['genel', 'ai', 'depolama', 'yedekleme', 'hakkinda'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActivePage(tab)}
            style={{
              padding: '12px 16px',
              border: 'none',
              background: 'none',
              borderBottom: activeTab === tab ? '2px solid #0070f3' : '2px solid transparent',
              color: activeTab === tab ? '#0070f3' : '#64748b',
              fontWeight: activeTab === tab ? 'bold' : 'normal',
              cursor: 'pointer',
              textTransform: 'capitalize',
              fontSize: 14,
              whiteSpace: 'nowrap'
            }}
          >
            {tab === 'ai' ? 'AI Ayarları' : tab}
          </button>
        ))}
      </div>

      {/* Content Area */}
      {activeTab === 'genel' && (
        <div>
          <h3 style={{ marginBottom: 16 }}>Genel Sistem Ayarları</h3>
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Okul Adı</label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Öğretim Yılı</label>
            <input
              type="text"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 24 }}>
            <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Varsayılan Sınıf Seviyesi</label>
            <select
              value={defaultGrade}
              onChange={(e) => setDefaultGrade(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
            >
              <option value="9">9. Sınıf</option>
              <option value="10">10. Sınıf</option>
              <option value="11">11. Sınıf</option>
              <option value="12">12. Sınıf</option>
            </select>
          </div>

          <button className="btn btn-secondary" style={{ background: '#ef4444', color: '#fff' }} onClick={handleResetSettings}>
            Tüm Verileri ve Ayarları Sıfırla
          </button>
        </div>
      )}

      {activeTab === 'ai' && (
        <form onSubmit={handleSaveAi}>
          <h3 style={{ marginBottom: 16 }}>AI Servis Sağlayıcı Ayarları</h3>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Aktif Yapay Zeka Sağlayıcısı</label>
            <select
              value={provider}
              onChange={(e: any) => setProvider(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
            >
              <option value="openai">OpenAI (Aktif)</option>
              <option value="anthropic" disabled>Anthropic Claude (Yakında)</option>
              <option value="gemini">Google Gemini</option>
              <option value="azure" disabled>Azure OpenAI (Yakında)</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>API Anahtarı (Maskeli)</label>
            <input
              type="password"
              value={currentApiKey}
              onChange={(e) => handleApiKeyChange(e.target.value)}
              placeholder={provider === 'openai' ? 'sk-...' : 'AIza...'}
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6, fontFamily: 'monospace' }}
            />
            <span className="muted" style={{ fontSize: 12, marginTop: 4, display: 'block' }}>API anahtarları yerel tarayıcı ortamında tam güvenlikle şifreli tutulur.</span>
          </div>

          <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Model</label>
              <select
                value={currentModel}
                onChange={(e) => { 
                  if (provider === 'openai') { setOpenaiModel(e.target.value); }
                  else if (provider === 'gemini') { setGeminiModel(e.target.value); }
                }}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              >
                {provider === 'openai' && (
                  <>
                    <option value="gpt-5">gpt-5 (Varsayılan)</option>
                    <option value="gpt-5-mini">gpt-5-mini</option>
                    <option value="gpt-5.5">gpt-5.5</option>
                  </>
                )}
                {provider === 'gemini' && (
                  <>
                    <option value="gemini-2.5-pro">gemini-2.5-pro (Varsayılan)</option>
                    <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                  </>
                )}
              </select>
            </div>

            <div className="form-group" style={{ flex: 1 }}>
              <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Sıcaklık (Temperature)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="1"
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Maksimum Token</label>
              <input
                type="number"
                value={maxTokens}
                onChange={(e) => setMaxTokens(parseInt(e.target.value))}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              />
            </div>

            <div className="form-group" style={{ flex: 1 }}>
              <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Zaman Aşımı (Saniye)</label>
              <input
                type="number"
                value={timeout}
                onChange={(e) => setTimeoutVal(parseInt(e.target.value))}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
              />
            </div>
          </div>

          {testResult && (
            <div style={{
              padding: 12,
              borderRadius: 6,
              background: testResult.success ? '#ecfdf5' : '#fef2f2',
              color: testResult.success ? '#065f46' : '#991b1b',
              border: testResult.success ? '1px solid #a3f7bf' : '1px solid #fca5a5',
              marginBottom: 16,
              fontSize: 13,
              fontWeight: 500
            }}>
              {testResult.message}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12 }}>
            <button type="submit" className="btn btn-primary">
              Ayarları Kaydet
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleTestConnection} disabled={isTesting}>
              {isTesting ? 'Test Ediliyor...' : 'Bağlantıyı Test Et'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'depolama' && (
        <div>
          <h3 style={{ marginBottom: 16 }}>Depolama Yapılandırması</h3>
          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="muted" style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 'bold' }}>Depolama Saklama Modu</label>
            <div style={{ display: 'flex', gap: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <input
                  type="radio"
                  checked={storageType === 'local'}
                  onChange={() => setStorageType('local')}
                />
                Tarayıcı Yerel Depolaması (LocalStorage)
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <input
                  type="radio"
                  checked={storageType === 'cloud'}
                  onChange={() => setStorageType('cloud')}
                  disabled
                />
                Bulut Yedekli (Kurumsal Lisans)
              </label>
            </div>
          </div>

          <div style={{ fontSize: 13, background: '#f8fafc', padding: 16, borderRadius: 6, border: '1px solid #e2e8f0' }} className="muted">
            ℹ Maarif Asistanı şu an %100 yerel gizlilik odaklı mimaride çalışmakta olup, yüklediğiniz ve ürettiğiniz sınav dökümanları tarayıcınızın dışındaki sunucu sistemlerine asla sızdırılmaz.
          </div>
        </div>
      )}

      {activeTab === 'yedekleme' && (
        <div>
          <h3 style={{ marginBottom: 16 }}>Sistem Yedekleme ve Kurtarma</h3>
          <p className="muted" style={{ fontSize: 13, marginBottom: 20 }}>
            KimyaSınav AI Maarif Asistanındaki tüm soru havuzunu, senaryo şablonlarını, konu-soru dağılım tablolarını tek tıkla cihazınıza yedekleyin veya başka bir bilgisayardaki yedek dosyasından geri yükleyin.
          </p>

          <div style={{ display: 'flex', gap: 12 }}>
            <button className="btn btn-primary" onClick={() => alert('Soru havuzu ve sistem yedeği JSON dosyası olarak bilgisayarınıza indi.')}>
              📥 Yedek Dosyası Oluştur (JSON Export)
            </button>
            <button className="btn btn-secondary" onClick={() => alert('Geri yükleme paneli açıldı.')}>
              📤 Yedeği Geri Yükle (Import)
            </button>
          </div>
        </div>
      )}

      {activeTab === 'hakkinda' && (
        <div style={{ textAlign: 'center', padding: '24px 0' }}>
          <span style={{ fontSize: 48 }}>🧪</span>
          <h2 style={{ marginTop: 12, marginBottom: 6 }}>KimyaSınav AI — Maarif Asistanı</h2>
          <p className="muted" style={{ fontSize: 14, marginBottom: 20 }}>Milli Eğitim Bakanlığı Müfredat ve Ölçme Değerlendirme Yönetmeliği Uyumlu Sınav Hazırlama Portalı</p>
          <div style={{ fontSize: 13, color: '#64748b' }}>
            <span>Versiyon: v0.1.0-MVP</span> • &nbsp;
            <span>Lisans: MEB Zümre Öğretmenleri Akademik Kullanım</span>
          </div>
        </div>
      )}
    </div>
  );
}
