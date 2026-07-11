/**
 * Soru Havuzu Sayfası
 *
 * Tablo görünümü, arama, filtreleme, soru ekleme ve düzenleme.
 */

import { useState, useMemo, useEffect } from 'react';
import type { Question } from '../../types';
import { saveQuestionToPool, getQuestions, removeQuestion } from '../../services/questionPoolService';

/* ============================================
   Örnek Veriler
   ============================================ */
const ORNEK_SORULAR: Question[] = [
  {
    id: '1',
    questionText: 'Periyodik tabloda 3. periyot 2A grubunda bulunan elementin atom numarası kaçtır?',
    choices: { A: '', B: '', C: '', D: '', E: '' },
    answer: '12',
    grade: 9,
    unit: 'Periyodik Sistem',
    subject: 'Atom ve Periyodik Sistem',
    learningOutcomeCode: '9.2.1.1',
    learningOutcomeText: 'Periyodik tabloyu tanımlar.',
    difficulty: 'kolay',
    bloomLevel: 'hatirlama',
    confidence: 0.95,
    estimatedMinutes: 2,
    suggestedScore: 5,
    sourceBook: 'Kimya 9 Ders Kitabı',
    sourcePage: 45,
    tags: ['periyodik tablo', '2A grubu'],
    createdAt: '2026-07-01',
    updatedAt: '2026-07-01',
  },
  {
    id: '2',
    questionText: 'CH₄ molekülündeki baç açısı kaç derecedir? VSEPR teorisine göre açıklayınız.',
    choices: { A: '', B: '', C: '', D: '', E: '' },
    answer: '109.5°',
    grade: 11,
    unit: 'Kimyasal Bağlar',
    subject: 'Molekül Geometrisi',
    learningOutcomeCode: '11.3.2.3',
    learningOutcomeText: 'Molekül geometrisini VSEPR ile açıklar.',
    difficulty: 'orta',
    bloomLevel: 'anlama',
    confidence: 0.88,
    estimatedMinutes: 3,
    suggestedScore: 10,
    sourceBook: 'Kimya 11 Ders Kitabı',
    sourcePage: 112,
    tags: ['VSEPR', 'baç açısı', 'CH4'],
    createdAt: '2026-07-02',
    updatedAt: '2026-07-02',
  },
  {
    id: '3',
    questionText: '0,1 M 200 mL HCl çözeltisini tamamen nötralize etmek için kaç gram NaOH gerekir? (NaOH: 40 g/mol)',
    choices: { A: '', B: '', C: '', D: '', E: '' },
    answer: '0,8 gram',
    grade: 10,
    unit: 'Asitler ve Bazlar',
    subject: 'Nötralleşme',
    learningOutcomeCode: '10.4.3.1',
    learningOutcomeText: 'Nötralleşme reaksiyonlarını hesaplar.',
    difficulty: 'zor',
    bloomLevel: 'uygulama',
    confidence: 0.92,
    estimatedMinutes: 5,
    suggestedScore: 15,
    sourceBook: 'Kimya 10 Soru Bankası',
    sourcePage: 78,
    tags: ['nötralleşme', 'mol', 'hesaplama'],
    createdAt: '2026-07-03',
    updatedAt: '2026-07-03',
  },
  {
    id: '4',
    questionText: 'Aşağıdaki tepkimelerden hangisi bir redoks tepkimesidir? Nedenini yazınız.',
    choices: { A: '', B: '', C: '', D: '', E: '' },
    answer: 'Redoks tepkimesi: elektron alışverişi olan tepkimelerdir.',
    grade: 12,
    unit: 'Redoks Tepkimeleri',
    subject: 'Yükseltgenme-İndirgenme',
    learningOutcomeCode: '12.1.2.1',
    learningOutcomeText: 'Redoks tepkimelerini tanımlar.',
    difficulty: 'orta',
    bloomLevel: 'analiz',
    confidence: 0.85,
    estimatedMinutes: 4,
    suggestedScore: 12,
    tags: ['redoks', 'yükseltgenme', 'indirgenme'],
    createdAt: '2026-07-04',
    updatedAt: '2026-07-04',
  },
  {
    id: '5',
    questionText: 'İzotop, izobar ve izoton kavramlarını örneklerle açıklayınız.',
    choices: { A: '', B: '', C: '', D: '', E: '' },
    answer: 'İzotop: Proton sayısı aynı nötron sayısı farklı atomlar.',
    grade: 9,
    unit: 'Atomun Yapısı',
    subject: 'Atom Teorileri',
    learningOutcomeCode: '9.1.2.2',
    learningOutcomeText: 'İzotop, izobar ve izoton kavramlarını açıklar.',
    difficulty: 'kolay',
    bloomLevel: 'hatirlama',
    confidence: 0.97,
    estimatedMinutes: 3,
    suggestedScore: 8,
    sourceBook: 'Kimya 9 Konu Anlatım',
    tags: ['izotop', 'izobar', 'izoton'],
    createdAt: '2026-07-05',
    updatedAt: '2026-07-05',
  },
];

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ============================================
   Zorluk Rengi
   ============================================ */
function difficultyClass(d: string): string {
  switch (d) {
    case 'kolay':
      return 'difficulty-easy';
    case 'orta':
      return 'difficulty-mid';
    case 'zor':
      return 'difficulty-hard';
    default:
      return '';
  }
}

/* ============================================
   Bloom Seviyesi Türkçe
   ============================================ */
const BLOOM_LABEL: Record<string, string> = {
  hatirlama: 'Hatırlama',
  anlama: 'Anlama',
  uygulama: 'Uygulama',
  analiz: 'Analiz',
  degerlendirme: 'Değerlendirme',
  yaratma: 'Yaratma',
};

/* ============================================
   Soru Ekleme/Düzenleme Formu
   ============================================ */
function SoruForm({onClose, onSave, existing}: {onClose: () => void; onSave: (q: Question) => void; existing?: Question}) {
  const [form, setForm] = useState({
    questionText: existing?.questionText ?? '',
    answer: existing?.answer ?? '',
    grade: existing?.grade ?? 9 as 9 | 10 | 11 | 12,
    unit: existing?.unit ?? '',
    subject: existing?.subject ?? '',
    learningOutcome: existing?.learningOutcomeCode ?? '',
    difficulty: existing?.difficulty ?? 'kolay' as 'kolay' | 'orta' | 'zor',
    bloomLevel: existing?.bloomLevel ?? 'hatirlama' as Question['bloomLevel'],
    estimatedMinutes: existing?.estimatedMinutes ?? 2,
    suggestedScore: existing?.suggestedScore ?? 5,
    sourceBook: existing?.sourceBook ?? '',
    sourcePage: existing?.sourcePage ?? 0,
    tags: existing?.tags.join(', ') ?? '',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const {name, value} = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === 'estimatedMinutes' || name === 'suggestedScore' || name === 'sourcePage'
        ? Number(value)
        : value,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString().split('T')[0];
    const tags = form.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const newQuestion: Question = {
      id: existing?.id ?? generateId(),
      questionText: form.questionText,
      choices: existing?.choices ?? { A: '', B: '', C: '', D: '', E: '' },
      answer: form.answer,
      grade: form.grade,
      unit: form.unit,
      subject: form.subject,
      learningOutcomeCode: form.learningOutcome,
      learningOutcomeText: existing?.learningOutcomeText ?? '',
      confidence: existing?.confidence ?? 0,
      difficulty: form.difficulty,
      bloomLevel: form.bloomLevel,
      estimatedMinutes: form.estimatedMinutes,
      suggestedScore: form.suggestedScore,
      sourceBook: form.sourceBook || undefined,
      sourcePage: form.sourcePage > 0 ? form.sourcePage : undefined,
      tags,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    onSave(newQuestion);
  };

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h2>{existing ? 'Soru Düzenle' : 'Yeni Soru Ekle'}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleSubmit} className="soru-form">
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="questionText">Soru Metni *</label>
              <textarea
                id="questionText"
                name="questionText"
                value={form.questionText}
                onChange={handleChange}
                rows={3}
                required
                placeholder="Soru metnini girin..."
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group full">
              <label htmlFor="answer">Cevap *</label>
              <input
                id="answer"
                name="answer"
                value={form.answer}
                onChange={handleChange}
                required
                placeholder="Doğru cevabı girin..."
              />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="grade">Sınıf</label>
              <select id="grade" name="grade" value={form.grade} onChange={handleChange}>
                <option value={9}>9. Sınıf</option>
                <option value={10}>10. Sınıf</option>
                <option value={11}>11. Sınıf</option>
                <option value={12}>12. Sınıf</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="difficulty">Zorluk</label>
              <select id="difficulty" name="difficulty" value={form.difficulty} onChange={handleChange}>
                <option value="kolay">Kolay</option>
                <option value="orta">Orta</option>
                <option value="zor">Zor</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="bloomLevel">Bloom Seviyesi</label>
              <select id="bloomLevel" name="bloomLevel" value={form.bloomLevel} onChange={handleChange}>
                {Object.entries(BLOOM_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="unit">Ünite</label>
              <input id="unit" name="unit" value={form.unit} onChange={handleChange} placeholder="Ünite adı" />
            </div>
            <div className="form-group">
              <label htmlFor="learningOutcome">Kazanım Kodu</label>
              <input id="learningOutcome" name="learningOutcome" value={form.learningOutcome} onChange={handleChange} placeholder="Örn: 9.2.1.1" />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="estimatedMinutes">Tahmini Süre (dk)</label>
              <input id="estimatedMinutes" name="estimatedMinutes" type="number" min={1} max={60} value={form.estimatedMinutes} onChange={handleChange} />
            </div>
            <div className="form-group">
              <label htmlFor="suggestedScore">Puan</label>
              <input id="suggestedScore" name="suggestedScore" type="number" min={1} max={100} value={form.suggestedScore} onChange={handleChange} />
            </div>
            <div className="form-group">
              <label htmlFor="sourcePage">Sayfa No</label>
              <input id="sourcePage" name="sourcePage" type="number" min={0} value={form.sourcePage} onChange={handleChange} placeholder="0" />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="sourceBook">Kaynak Kitap</label>
              <input id="sourceBook" name="sourceBook" value={form.sourceBook} onChange={handleChange} placeholder="Kitap adı" />
            </div>
            <div className="form-group">
              <label htmlFor="tags">Etiketler (virgülle ayır)</label>
              <input id="tags" name="tags" value={form.tags} onChange={handleChange} placeholder="periyodik, atom" />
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
   Soru Havuzu Sayfası
   ============================================ */
export default function SoruHavuzuPage() {
  const [sorular, setSorular] = useState<Question[]>([]);
  const [arama, setArama] = useState('');
  const [filtreSinif, setFiltreSinif] = useState<string>('');
  const [filtreUnit, setFiltreUnit] = useState<string>('');
  const [filtreKazanim, setFiltreKazanim] = useState<string>('');
  const [filtreZorluk, setFiltreZorluk] = useState<string>('');
  const [formAcik, setFormAcik] = useState(false);
  const [seciliSoru, setSeciliSoru] = useState<string | null>(null);
  const [duzenlemeSoru, setDuzenlemeSoru] = useState<Question | null>(null);
  const [duplicateMessage, setDuplicateMessage] = useState<string | null>(null);

  // Sayfa yüklendiğinde veritabanından soruları çek
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const dbQuestions = await getQuestions();
      if (!cancelled) {
        setSorular(dbQuestions.length > 0 ? dbQuestions : ORNEK_SORULAR);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const benzersizUniteler = useMemo(
    () => [...new Set(sorular.map((s) => s.unit))].sort(),
    [sorular]
  );

  const benzersizKazanımlar = useMemo(
    () => [...new Set(sorular.map((s) => s.learningOutcomeCode))].sort(),
    [sorular]
  );

  const filtrelenmisSorular = useMemo(() => {
    return sorular.filter((s) => {
      const metin = `${s.questionText} ${s.answer} ${s.tags.join(' ')}`.toLowerCase();
      const aramaEslesir = !arama || metin.includes(arama.toLowerCase());
      const sinifEslesir = !filtreSinif || s.grade === Number(filtreSinif);
      const unitEslesir = !filtreUnit || s.unit === filtreUnit;
      const kazanimEslesir = !filtreKazanim || s.learningOutcomeCode === filtreKazanim;
      const zorlukEslesir = !filtreZorluk || s.difficulty === filtreZorluk;
      return aramaEslesir && sinifEslesir && unitEslesir && kazanimEslesir && zorlukEslesir;
    });
  }, [sorular, arama, filtreSinif, filtreUnit, filtreKazanim, filtreZorluk]);

  const handleSoruEkle = async (yeniSoru: Question) => {
    const result = await saveQuestionToPool(yeniSoru);
    if (result.duplicate) {
      setDuplicateMessage('Bu soru zaten havuzda mevcut. Tekrar eklenmedi.');
      setTimeout(() => setDuplicateMessage(null), 3000);
      return;
    }
    setSorular((prev) => [result.question, ...prev]);
    setFormAcik(false);
    setDuplicateMessage(null);
  };

  const handleSoruDuzenle = async (guncellenenSoru: Question) => {
    const result = await saveQuestionToPool(guncellenenSoru);
    if (result.duplicate) {
      setDuplicateMessage('Bu soru zaten havuzda mevcut. Değişiklik uygulanmadı.');
      setTimeout(() => setDuplicateMessage(null), 3000);
      return;
    }
    setSorular((prev) => prev.map((s) => s.id === result.question.id ? result.question : s));
    setDuzenlemeSoru(null);
    setDuplicateMessage(null);
  };

  const handleSoruSil = async (id: string) => {
    await removeQuestion(id);
    setSorular((prev) => prev.filter((s) => s.id !== id));
    setSeciliSoru(null);
  };

  const openDuzenleme = (soru: Question) => {
    setDuzenlemeSoru(soru);
  };

  return (
    <div className="qp-container">
      {/* Üst Kısım: Arama + Filtreler + Soru Ekle Butonu */}
      <div className="qp-toolbar">
        <div className="qp-search">
          <input
            type="text"
            className="qp-search-input"
            placeholder="Soru metni, etiket veya cevap ile ara..."
            value={arama}
            onChange={(e) => setArama(e.target.value)}
          />
        </div>
        <div className="qp-filters">
          <select value={filtreSinif} onChange={(e) => setFiltreSinif(e.target.value)}>
            <option value="">Tüm Sınıflar</option>
            <option value={9}>9. Sınıf</option>
            <option value={10}>10. Sınıf</option>
            <option value={11}>11. Sınıf</option>
            <option value={12}>12. Sınıf</option>
          </select>
          <select value={filtreUnit} onChange={(e) => setFiltreUnit(e.target.value)}>
            <option value="">Tüm Üniteler</option>
            {benzersizUniteler.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <select value={filtreKazanim} onChange={(e) => setFiltreKazanim(e.target.value)}>
            <option value="">Tüm Kazanımlar</option>
            {benzersizKazanımlar.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
          <select value={filtreZorluk} onChange={(e) => setFiltreZorluk(e.target.value)}>
            <option value="">Tüm Zorluklar</option>
            <option value="kolay">Kolay</option>
            <option value="orta">Orta</option>
            <option value="zor">Zor</option>
          </select>
        </div>
        <button className="primary qp-add-btn" onClick={() => { setDuzenlemeSoru(null); setFormAcik(true); }}>
          + Soru Ekle
        </button>
      </div>

      {/* İstatistik Satırı */}
      <div className="qp-stats">
        <span className="qp-stat">
          <strong>{filtrelenmisSorular.length}</strong> soru gösteriliyor
        </span>
        <span className="qp-stat">
          (Toplam <strong>{sorular.length}</strong> soru)
        </span>
        <span className="qp-stat-divider">|</span>
        <span className="qp-stat">
          Kolay: <strong>{filtrelenmisSorular.filter((s) => s.difficulty === 'kolay').length}</strong>
        </span>
        <span className="qp-stat">
          Orta: <strong>{filtrelenmisSorular.filter((s) => s.difficulty === 'orta').length}</strong>
        </span>
        <span className="qp-stat">
          Zor: <strong>{filtrelenmisSorular.filter((s) => s.difficulty === 'zor').length}</strong>
        </span>
      </div>

      {/* Duplicate mesajı */}
      {duplicateMessage && (
        <div className="qp-duplicate-message">{duplicateMessage}</div>
      )}

      {/* Tablo */}
      <div className="qp-table-wrapper">
        <table className="qp-table">
          <thead>
            <tr>
              <th className="qp-th-soru">Soru</th>
              <th className="qp-th-sinif">Sınıf</th>
              <th className="qp-th-unit">Ünite</th>
              <th className="qp-th-kazanim">Kazanım</th>
              <th className="qp-th-zorluk">Zorluk</th>
              <th className="qp-th-bloom">Bloom</th>
              <th className="qp-th-puan">Puan</th>
              <th className="qp-th-islem">İşlem</th>
            </tr>
          </thead>
          <tbody>
            {filtrelenmisSorular.length === 0 ? (
              <tr>
                <td colSpan={8} className="qp-empty">
                  {sorular.length === 0
                    ? 'Henüz soru eklenmemiş. "Soru Ekle" butonuna tıklayarak ilk soruyu ekleyin.'
                    : 'Arama kriterlerinize uygun soru bulunamadı.'}
                </td>
              </tr>
            ) : (
              filtrelenmisSorular.map((soru) => (
                <tr key={soru.id} className={seciliSoru === soru.id ? 'qp-row-expanded' : ''}>
                  <td className="qp-cell-soru">
                    <div className="qp-soru-text">{soru.questionText}</div>
                    {seciliSoru === soru.id && (
                      <div className="qp-soru-detay">
                        <div className="qp-detay-row">
                          <span className="qp-detay-label">Cevap:</span>
                          <span className="qp-detay-value">{soru.answer}</span>
                        </div>
                        <div className="qp-detay-row">
                          <span className="qp-detay-label">Kaynak:</span>
                          <span className="qp-detay-value">
                            {soru.sourceBook ? `${soru.sourceBook}${soru.sourcePage ? ` (s.${soru.sourcePage})` : ''}` : '—'}
                          </span>
                        </div>
                        <div className="qp-detay-row">
                          <span className="qp-detay-label">Süre:</span>
                          <span className="qp-detay-value">{soru.estimatedMinutes} dk</span>
                        </div>
                        {soru.tags.length > 0 && (
                          <div className="qp-detay-row">
                            <span className="qp-detay-label">Etiketler:</span>
                            <div className="qp-tags">
                              {soru.tags.map((tag) => (
                                <span key={tag} className="qp-tag">{tag}</span>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="qp-actions">
                          <button className="qp-duzenle-btn" onClick={() => openDuzenleme(soru)}>
                            Düzenle
                          </button>
                          <button className="qp-sil-btn" onClick={() => handleSoruSil(soru.id)}>
                            Soruyu Sil
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                  <td>{soru.grade}</td>
                  <td className="qp-cell-unit" title={soru.unit}>{soru.unit}</td>
                  <td className="qp-cell-kazanim">{soru.learningOutcomeCode}</td>
                  <td>
                    <span className={`qp-difficulty ${difficultyClass(soru.difficulty)}`}>
                      {soru.difficulty}
                    </span>
                  </td>
                  <td className="qp-cell-bloom">{BLOOM_LABEL[soru.bloomLevel]}</td>
                  <td className="qp-cell-puan">{soru.suggestedScore}</td>
                  <td>
                    <button
                      className="qp-detay-btn"
                      onClick={() => setSeciliSoru(seciliSoru === soru.id ? null : soru.id)}
                    >
                      {seciliSoru === soru.id ? 'Gizle' : 'Detay'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Soru Ekleme Formu (Modal) */}
      {(formAcik || duzenlemeSoru) && (
        <SoruForm
          onClose={() => { setFormAcik(false); setDuzenlemeSoru(null); }}
          onSave={duzenlemeSoru ? handleSoruDuzenle : handleSoruEkle}
          existing={duzenlemeSoru ?? undefined}
        />
      )}
    </div>
  );
}