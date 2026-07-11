/**
 * Senaryolar Sayfası
 *
 * Senaryo yükleme, listeleme, görüntüleme ve aktifleştirme.
 */

import { useState, useEffect } from 'react';
import type { Scenario } from '../../types';
import {
  createScenario as serviceCreateScenario,
  listScenarios,
  removeScenario as serviceRemoveScenario,
  activateScenario as serviceActivateScenario,
} from '../../services/scenarioService';

/* ============================================
   Örnek Veriler
   ============================================ */
const ORNEK_SENARYOLAR: Scenario[] = [
  {
    id: 'scn-1',
    title: '9. Sınıf 1. Dönem 1. Sınav',
    grade: 9,
    semester: 1,
    examNumber: 1,
    schoolYear: '2025-2026',
    sourceFile: 'senaryo_9_1_1.pdf',
    filePath: 'storage/scenarios/1-senaryo-9-1-1.pdf',
    uploadDate: '2026-07-01',
    active: true,
    learningOutcomes: ['KİM.9.1.1', 'KİM.9.1.2', 'KİM.9.2.1'],
  },
  {
    id: 'scn-2',
    title: '11. Sınıf 2. Dönem 2. Sınav',
    grade: 11,
    semester: 2,
    examNumber: 2,
    schoolYear: '2025-2026',
    sourceFile: 'senaryo_11_2_2.docx',
    filePath: 'storage/scenarios/2-senaryo-11-2-2.docx',
    uploadDate: '2026-07-02',
    active: false,
    learningOutcomes: ['KİM.11.1.2', 'KİM.11.1.3', 'KİM.11.2.1'],
  },
];

/* ============================================
   Senaryo Ekleme Formu
   ============================================ */
function SenaryoEkleForm({onClose, onSave}: {onClose: () => void; onSave: (s: Scenario) => void}) {
  const [form, setForm] = useState({
    title: '',
    grade: 9 as 9 | 10 | 11 | 12,
    semester: 1 as 1 | 2,
    examNumber: 1,
    schoolYear: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const {name, value} = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === 'grade' || name === 'semester' || name === 'examNumber'
        ? Number(value)
        : value,
    }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setHata(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHata(null);

    if (!file) {
      setHata('Lütfen bir PDF veya DOCX dosyası seçin.');
      return;
    }

    setYukleniyor(true);
    try {
      const result = await serviceCreateScenario({
        title: form.title,
        grade: form.grade,
        semester: form.semester,
        examNumber: form.examNumber,
        schoolYear: form.schoolYear,
        file,
      });

      if (result.duplicate) {
        setHata(result.message);
        setYukleniyor(false);
        return;
      }

      if (result.scenario) {
        onSave(result.scenario);
      }
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Yükleme sırasında hata oluştu.');
    } finally {
      setYukleniyor(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h2>Yeni Senaryo Ekle</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} className="scenario-form">
          {hata && <div className="scenario-error">{hata}</div>}
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="title">Senaryo Başlığı *</label>
              <input
                id="title"
                name="title"
                value={form.title}
                onChange={handleChange}
                required
                placeholder="Örn: 9. Sınıf 1. Dönem 1. Sınav"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="grade">Sınıf *</label>
              <select id="grade" name="grade" value={form.grade} onChange={handleChange}>
                <option value={9}>9. Sınıf</option>
                <option value={10}>10. Sınıf</option>
                <option value={11}>11. Sınıf</option>
                <option value={12}>12. Sınıf</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="semester">Dönem *</label>
              <select id="semester" name="semester" value={form.semester} onChange={handleChange}>
                <option value={1}>1. Dönem</option>
                <option value={2}>2. Dönem</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="examNumber">Sınav No *</label>
              <input
                id="examNumber"
                name="examNumber"
                type="number"
                min={1}
                max={10}
                value={form.examNumber}
                onChange={handleChange}
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="schoolYear">Okul Yılı *</label>
              <input
                id="schoolYear"
                name="schoolYear"
                value={form.schoolYear}
                onChange={handleChange}
                required
                placeholder="Örn: 2025-2026"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="file">Dosya (PDF/DOCX) *</label>
              <input
                id="file"
                name="file"
                type="file"
                accept=".pdf,.docx"
                onChange={handleFileChange}
                required
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="secondary" onClick={onClose}>İptal</button>
            <button type="submit" className="primary" disabled={yukleniyor}>
              {yukleniyor ? 'Yükleniyor...' : 'Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================
   Senaryo Detay Modal
   ============================================ */
function SenaryoDetay({senaryo, onClose}: {senaryo: Scenario; onClose: () => void}) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Senaryo Detayı</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="scenario-detail">
          <div className="scenario-detail-row">
            <span className="scenario-detail-label">Başlık:</span>
            <span className="scenario-detail-value">{senaryo.title}</span>
          </div>
          <div className="scenario-detail-row">
            <span className="scenario-detail-label">Sınıf:</span>
            <span className="scenario-detail-value">{senaryo.grade}. Sınıf</span>
          </div>
          <div className="scenario-detail-row">
            <span className="scenario-detail-label">Dönem:</span>
            <span className="scenario-detail-value">{senaryo.semester}. Dönem</span>
          </div>
          <div className="scenario-detail-row">
            <span className="scenario-detail-label">Sınav No:</span>
            <span className="scenario-detail-value">{senaryo.examNumber}</span>
          </div>
          <div className="scenario-detail-row">
            <span className="scenario-detail-label">Okul Yılı:</span>
            <span className="scenario-detail-value">{senaryo.schoolYear}</span>
          </div>
          <div className="scenario-detail-row">
            <span className="scenario-detail-label">Dosya:</span>
            <span className="scenario-detail-value">{senaryo.sourceFile}</span>
          </div>
          <div className="scenario-detail-row">
            <span className="scenario-detail-label">Yükleme Tarihi:</span>
            <span className="scenario-detail-value">{senaryo.uploadDate}</span>
          </div>
          {senaryo.learningOutcomes.length > 0 && (
            <div className="scenario-detail-section">
              <h3>Kazanım Kodları</h3>
              <div className="scenario-outcomes">
                {senaryo.learningOutcomes.map((outcome) => (
                  <span key={outcome} className="scenario-outcome-tag">{outcome}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================
   Senaryo Listesi Sayfası
   ============================================ */
export default function SenaryolarPage() {
  const [senaryolar, setSenaryolar] = useState<Scenario[]>([]);
  const [formAcik, setFormAcik] = useState(false);
  const [detaySenaryo, setDetaySenaryo] = useState<Scenario | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const scenarios = await listScenarios();
      setSenaryolar(scenarios);
    };
    load();
  }, []);

  const handleCreate = (yeni: Scenario) => {
    setSenaryolar((prev) => [yeni, ...prev]);
    setFormAcik(false);
    setMesaj('Senaryo başarıyla yüklendi.');
    setTimeout(() => setMesaj(null), 3000);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Senaryoyu silmek istediğinize emin misiniz?')) return;
    const result = await serviceRemoveScenario(id);
    if (result.success) {
      setSenaryolar((prev) => prev.filter((s) => s.id !== id));
      setMesaj('Senaryo silindi.');
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  const handleActivate = async (id: string) => {
    const result = await serviceActivateScenario(id);
    if (result.success) {
      setSenaryolar((prev) =>
        prev.map((s) => ({...s, active: s.id === id})),
      );
      setMesaj(result.message);
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  return (
    <div className="scenario-container">
      {/* Üst Toolbar */}
      <div className="scenario-toolbar">
        <div>
          <h1 className="scenario-title">Senaryolar</h1>
          <p className="scenario-desc">MEB Kimya Ortak Yazılı Senaryolarını yükleyin ve yönetin.</p>
        </div>
        <button className="primary scenario-add-btn" onClick={() => setFormAcik(true)}>
          + Yeni Senaryo
        </button>
      </div>

      {/* Mesaj */}
      {mesaj && <div className="scenario-message">{mesaj}</div>}

      {/* Senaryo Listesi */}
      <div className="scenario-list">
        {senaryolar.length === 0 ? (
          <div className="scenario-empty">
            Henüz senaryo yüklenmemiş. "Yeni Senaryo" butonuna tıklayarak ilk senaryoyu ekleyin.
          </div>
        ) : (
          senaryolar.map((senaryo) => (
            <div
              key={senaryo.id}
              className={`scenario-card ${senaryo.active ? 'scenario-card-active' : ''}`}
            >
              <div className="scenario-card-header">
                <div className="scenario-card-title">
                  {senaryo.title}
                  {senaryo.active && <span className="scenario-badge-active">Aktif</span>}
                </div>
                <div className="scenario-card-actions">
                  <button
                    className="scenario-activate-btn"
                    onClick={() => handleActivate(senaryo.id)}
                    disabled={senaryo.active}
                  >
                    {senaryo.active ? 'Aktif' : 'Aktif Yap'}
                  </button>
                  <button
                    className="scenario-view-btn"
                    onClick={() => setDetaySenaryo(senaryo)}
                  >
                    Görüntüle
                  </button>
                  <button
                    className="scenario-delete-btn"
                    onClick={() => handleDelete(senaryo.id)}
                  >
                    Sil
                  </button>
                </div>
              </div>
              <div className="scenario-card-body">
                <div className="scenario-meta">
                  <span>Sınıf: {senaryo.grade}</span>
                  <span>Dönem: {senaryo.semester}</span>
                  <span>Sınav: {senaryo.examNumber}</span>
                  <span>Yılı: {senaryo.schoolYear}</span>
                </div>
                {senaryo.learningOutcomes.length > 0 && (
                  <div className="scenario-outcomes-preview">
                    {senaryo.learningOutcomes.slice(0, 3).map((outcome) => (
                      <span key={outcome} className="scenario-outcome-tag">{outcome}</span>
                    ))}
                    {senaryo.learningOutcomes.length > 3 && (
                      <span className="scenario-outcome-more">
                        +{senaryo.learningOutcomes.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Senaryo Ekleme Formu */}
      {formAcik && (
        <SenaryoEkleForm
          onClose={() => setFormAcik(false)}
          onSave={handleCreate}
        />
      )}

      {/* Senaryo Detay */}
      {detaySenaryo && (
        <SenaryoDetay
          senaryo={detaySenaryo}
          onClose={() => setDetaySenaryo(null)}
        />
      )}
    </div>
  );
}