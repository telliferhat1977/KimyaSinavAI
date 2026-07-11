/**
 * Word Şablonları Sayfası
 *
 * Sınav şablonu yükleme, listeleme, düzenleme ve aktifleştirme.
 */

import { useState, useMemo, useEffect } from 'react';
import type { Template } from '../../types';
import {
  createTemplate as serviceCreateTemplate,
  listTemplates,
  renameTemplate as serviceRenameTemplate,
  removeTemplate as serviceRemoveTemplate,
  activateTemplate as serviceActivateTemplate,
} from '../../services/templateService';

/* ============================================
   Örnek Veriler
   ============================================ */
const ORNEK_SABLONLAR: Template[] = [
  {
    id: 'tmpl-1',
    templateName: 'Varsayılan Sınav Şablonu',
    schoolName: 'Genel Lise',
    description: 'Standart 10 soruluk sınav şablonu',
    uploadDate: '2026-07-01',
    filePath: 'storage/templates/1-varsayilan-sinav-sablonu.docx',
    active: true,
  },
  {
    id: 'tmpl-2',
    templateName: 'Kimya Vize Şablonu',
    schoolName: 'Kimya Bölümü',
    description: 'Kimya vize sınavı için özel şablon',
    uploadDate: '2026-07-02',
    filePath: 'storage/templates/2-kimya-vize-sablonu.docx',
    active: false,
  },
];

/* ============================================
   Şablon Ekleme Formu
   ============================================ */
function SablonEkleForm({onClose, onSave}: {onClose: () => void; onSave: (t: Template) => void}) {
  const [form, setForm] = useState({
    templateName: '',
    schoolName: '',
    description: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const {name, value} = e.target;
    setForm((prev) => ({...prev, [name]: value}));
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
      setHata('Lütfen bir DOCX dosyası seçin.');
      return;
    }

    setYukleniyor(true);
    try {
      const result = await serviceCreateTemplate({
        templateName: form.templateName,
        schoolName: form.schoolName,
        description: form.description,
        file,
      });

      if (result.duplicate) {
        setHata(result.message);
        setYukleniyor(false);
        return;
      }

      if (result.template) {
        onSave(result.template);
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
          <h2>Yeni Şablon Ekle</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} className="sablon-form">
          {hata && <div className="sablon-error">{hata}</div>}
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="templateName">Şablon Adı *</label>
              <input
                id="templateName"
                name="templateName"
                value={form.templateName}
                onChange={handleChange}
                required
                placeholder="Örn: 2025 Vize Sınavı"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="schoolName">Okul / Bölüm *</label>
              <input
                id="schoolName"
                name="schoolName"
                value={form.schoolName}
                onChange={handleChange}
                required
                placeholder="Örn: Fen Lisesi - Kimya"
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="description">Açıklama</label>
              <textarea
                id="description"
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={3}
                placeholder="Şablon açıklaması..."
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="file">DOCX Dosyası *</label>
              <input
                id="file"
                name="file"
                type="file"
                accept=".docx"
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
   Yeniden Adlandırma Formu
   ============================================ */
function YenidenAdlandirForm({
  template,
  onClose,
  onSave,
}: {
  template: Template;
  onClose: () => void;
  onSave: (id: string, newName: string) => void;
}) {
  const [name, setName] = useState(template.templateName);
  const [hata, setHata] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHata(null);
    if (!name.trim()) {
      setHata('Şablon adı boş olamaz.');
      return;
    }
    onSave(template.id, name.trim());
  };

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h2>Şablonu Yeniden Adlandır</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} className="sablon-form">
          {hata && <div className="sablon-error">{hata}</div>}
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="templateName">Yeni Ad</label>
              <input
                id="templateName"
                name="templateName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="secondary" onClick={onClose}>İptal</button>
            <button type="submit" className="primary">Kaydet</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================
   Şablon Listesi Sayfası
   ============================================ */
export default function WordSablonlariPage() {
  const [sablonlar, setSablonlar] = useState<Template[]>([]);
  const [formAcik, setFormAcik] = useState(false);
  const [yenidenAdlandirma, setYenidenAdlandirma] = useState<Template | null>(null);
  const [onizleme, setOnizleme] = useState<Template | null>(null);
  const [mesaj, setMesaj] = useState<string | null>(null);

  // Sayfa yüklendiğinde listeyi çek
  useEffect(() => {
    const load = async () => {
      const templates = await listTemplates();
      setSablonlar(templates);
    };
    load();
  }, []);

  const handleCreate = async (yeni: Template) => {
    setSablonlar((prev) => [yeni, ...prev]);
    setFormAcik(false);
    setMesaj('Şablon başarıyla eklendi.');
    setTimeout(() => setMesaj(null), 3000);
  };

  const handleRename = async (id: string, newName: string) => {
    const result = await serviceRenameTemplate(id, newName);
    if (result.success) {
      setSablonlar((prev) =>
        prev.map((s) => (s.id === id ? {...s, templateName: newName} : s)),
      );
      setYenidenAdlandirma(null);
      setMesaj('Şablon yeniden adlandırıldı.');
      setTimeout(() => setMesaj(null), 3000);
    } else {
      setMesaj(result.message);
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Şablonu silmek istediğinize emin misiniz?')) return;
    const result = await serviceRemoveTemplate(id);
    if (result.success) {
      setSablonlar((prev) => prev.filter((s) => s.id !== id));
      setMesaj('Şablon silindi.');
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  const handleActivate = async (id: string) => {
    const result = await serviceActivateTemplate(id);
    if (result.success) {
      setSablonlar((prev) =>
        prev.map((s) => ({...s, active: s.id === id})),
      );
      setMesaj(result.message);
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  return (
    <div className="template-container">
      {/* Üst Toolbar */}
      <div className="template-toolbar">
        <div>
          <h1 className="template-title">Word Şablonları</h1>
          <p className="template-desc">Sınav şablonlarını yönetin. Aktif şablon sınav oluştururken kullanılır.</p>
        </div>
        <button className="primary template-add-btn" onClick={() => setFormAcik(true)}>
          + Yeni Şablon
        </button>
      </div>

      {/* Mesaj */}
      {mesaj && <div className="template-message">{mesaj}</div>}

      {/* Şablon Listesi */}
      <div className="template-list">
        {sablonlar.length === 0 ? (
          <div className="template-empty">
            Henüz şablon yüklenmemiş. "Yeni Şablon" butonuna tıklayarak ilk şablonu ekleyin.
          </div>
        ) : (
          sablonlar.map((sablon) => (
            <div
              key={sablon.id}
              className={`template-card ${sablon.active ? 'template-card-active' : ''}`}
            >
              <div className="template-card-header">
                <div className="template-card-title">
                  {sablon.templateName}
                  {sablon.active && <span className="template-badge-active">Aktif</span>}
                </div>
                <div className="template-card-actions">
                  <button
                    className="template-activate-btn"
                    onClick={() => handleActivate(sablon.id)}
                    disabled={sablon.active}
                  >
                    {sablon.active ? 'Aktif' : 'Aktif Yap'}
                  </button>
                  <button
                    className="template-rename-btn"
                    onClick={() => setOnizleme(sablon)}
                    style={{ background: '#0e7490', color: '#fff' }}
                  >
                    Önizle
                  </button>
                  <button
                    className="template-rename-btn"
                    onClick={() => setYenidenAdlandirma(sablon)}
                  >
                    Yeniden Adlandır
                  </button>
                  <button
                    className="template-delete-btn"
                    onClick={() => handleDelete(sablon.id)}
                  >
                    Sil
                  </button>
                </div>
              </div>
              <div className="template-card-body">
                <div className="template-meta">
                  <span>Okul: {sablon.schoolName}</span>
                  <span>Tarih: {sablon.uploadDate}</span>
                  <span>Path: {sablon.filePath}</span>
                </div>
                {sablon.description && (
                  <p className="template-description">{sablon.description}</p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Şablon Ekleme Formu */}
      {formAcik && (
        <SablonEkleForm
          onClose={() => setFormAcik(false)}
          onSave={handleCreate}
        />
      )}

      {/* Yeniden Adlandırma Formu */}
      {yenidenAdlandirma && (
        <YenidenAdlandirForm
          template={yenidenAdlandirma}
          onClose={() => setYenidenAdlandirma(null)}
          onSave={handleRename}
        />
      )}

      {/* Önizleme Modalı */}
      {onizleme && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 600 }}>
            <div className="modal-header">
              <h2>Şablon Önizleme: {onizleme.templateName}</h2>
              <button className="modal-close" onClick={() => setOnizleme(null)}>✕</button>
            </div>
            <div className="modal-body" style={{ padding: 20 }}>
              <div style={{ border: '2px double #cbd5e1', padding: 24, background: '#fff', borderRadius: 6, fontFamily: 'serif' }}>
                <div style={{ textAlign: 'center', fontWeight: 'bold', fontSize: 16, marginBottom: 12 }}>
                  T.C. KİMLİK NO / ADI SOYADI / SINIFI / NO
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #111', paddingBottom: 8, marginBottom: 16, fontSize: 13 }}>
                  <span>{onizleme.schoolName || 'KİMYA LİSESİ'}</span>
                  <span>1. DÖNEM 1. SINAVI</span>
                </div>
                <div style={{ border: '1px solid #cbd5e1', height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 14 }}>
                  [Sınav Soruları Bu Alana Otomatik Yerleştirilir]
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20, fontSize: 12, borderTop: '1px dashed #cbd5e1', paddingTop: 10 }}>
                  <span>Süre: 40 DK</span>
                  <span>Puan: 100</span>
                </div>
              </div>
              <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setOnizleme(null)}>Kapat</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
