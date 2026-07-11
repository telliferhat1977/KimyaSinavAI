/**
 * Sınav Oluştur Sayfası
 *
 * Senaryo + Question Pool + Zorluk dağılımı ile sınav oluşturma ve önizleme.
 */

import { useState, useEffect } from 'react';
import type { Exam, Scenario, Question } from '../../types';
import {
  selectQuestionsForScenario,
  replaceExamQuestion,
  removeExamQuestion,
  addRandomQuestionFromPool,
  getExams,
} from '../../services/examService';
import { downloadExamDocx } from '../../services/wordExportEngine';
import { validateExam } from '../../services/validationService';
import { listScenarios } from '../../services/scenarioService';
import { getQuestions } from '../../services/questionPoolService';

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
];

/* ============================================
   Sınav Oluşturma Formu
   ============================================ */
function SinavOlusturForm({onCreate}: {onCreate: (exam: Exam) => void}) {
  const [form, setForm] = useState({
    grade: 9 as 9 | 10 | 11 | 12,
    semester: 1 as 1 | 2,
    examNumber: 1,
    schoolYear: '',
    scenarioId: '',
    scenarioTitle: '',
  });
  const [kolay, setKolay] = useState(2);
  const [orta, setOrta] = useState(3);
  const [zor, setZor] = useState(2);
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [senaryolar, setSenaryolar] = useState<Scenario[]>([]);

  useEffect(() => {
    const load = async () => {
      const list = await listScenarios();
      setSenaryolar(list);
      if (list.length > 0 && !form.scenarioId) {
        const active = list.find((s) => s.active) || list[0];
        setForm((prev) => ({
          ...prev,
          scenarioId: active.id,
          scenarioTitle: active.title,
        }));
      }
    };
    load();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const {name, value} = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === 'grade' || name === 'semester' || name === 'examNumber'
        ? Number(value)
        : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHata(null);

    const total = kolay + orta + zor;
    if (total === 0) {
      setHata('Lütfen en az bir soru seçin.');
      return;
    }

    setYukleniyor(true);
    try {
      const result = await selectQuestionsForScenario({
        grade: form.grade,
        semester: form.semester,
        examNumber: form.examNumber,
        scenarioId: form.scenarioId,
        scenarioTitle: form.scenarioTitle,
        schoolYear: form.schoolYear,
        difficultyDistribution: { kolay, orta, zor },
      });

      if (!result.success) {
        setHata(result.message);
        setYukleniyor(false);
        return;
      }

      if (result.exam) {
        onCreate(result.exam);
      }
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Sınav oluşturulurken hata oluştu.');
    } finally {
      setYukleniyor(false);
    }
  };

  return (
    <div className="exam-create-card">
      <h2 className="exam-create-title">Yeni Sınav Oluştur</h2>
      <form onSubmit={handleSubmit} className="exam-form">
        {hata && <div className="exam-error">{hata}</div>}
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
            <label htmlFor="scenarioId">Senaryo *</label>
            <select
              id="scenarioId"
              name="scenarioId"
              value={form.scenarioId}
              onChange={(e) => {
                const selected = senaryolar.find((s) => s.id === e.target.value);
                setForm((prev) => ({
                  ...prev,
                  scenarioId: e.target.value,
                  scenarioTitle: selected?.title || '',
                }));
              }}
              required
            >
              {senaryolar.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} {s.active ? '(Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="form-row exam-distribution">
          <div className="form-group">
            <label htmlFor="kolay">Kolay Soru Sayısı</label>
            <input
              id="kolay"
              name="kolay"
              type="number"
              min={0}
              max={20}
              value={kolay}
              onChange={(e) => setKolay(Number(e.target.value))}
            />
          </div>
          <div className="form-group">
            <label htmlFor="orta">Orta Soru Sayısı</label>
            <input
              id="orta"
              name="orta"
              type="number"
              min={0}
              max={20}
              value={orta}
              onChange={(e) => setOrta(Number(e.target.value))}
            />
          </div>
          <div className="form-group">
            <label htmlFor="zor">Zor Soru Sayısı</label>
            <input
              id="zor"
              name="zor"
              type="number"
              min={0}
              max={20}
              value={zor}
              onChange={(e) => setZor(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="primary" disabled={yukleniyor}>
            {yukleniyor ? 'Oluşturuluyor...' : 'Sınav Oluştur'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ============================================
   Sınav Önizleme
   ============================================ */

function SinavOnizleme({
  exam,
  onClose,
  yenidenOlustur,
}: {
  exam: Exam;
  onClose: () => void;
  yenidenOlustur: () => void;
}) {
  const [currentExam, setCurrentExam] = useState<Exam>(exam);
  const [mesaj, setMesaj] = useState<string | null>(null);
  const [indiriliyor, setIndiriliyor] = useState(false);
  const [validation, setValidation] = useState<ReturnType<typeof validateExam> | null>(null);
  const [onayliyor, setOnayliyor] = useState(false);

  const handleReplace = async (index: number) => {
    const result = await replaceExamQuestion(currentExam.id, index);
    if (result.success && result.exam) {
      setCurrentExam(result.exam);
      setMesaj('Soru değiştirildi.');
      setTimeout(() => setMesaj(null), 3000);
    } else {
      setMesaj(result.message);
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  const handleRemove = async (index: number) => {
    const result = await removeExamQuestion(currentExam.id, index);
    if (result.success && result.exam) {
      setCurrentExam(result.exam);
      setMesaj('Soru kaldırıldı.');
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  const handleAddRandom = async () => {
    const result = await addRandomQuestionFromPool(currentExam.id);
    if (result.success && result.exam) {
      setCurrentExam(result.exam);
      setMesaj('Yeni soru eklendi.');
      setTimeout(() => setMesaj(null), 3000);
    } else {
      setMesaj(result.message);
      setTimeout(() => setMesaj(null), 3000);
    }
  };

  const handleDownload = async () => {
    setIndiriliyor(true);
    try {
      const result = await downloadExamDocx(currentExam, (progress) => {
        // İlerleme durumu gerekirse gösterilebilir
      });
      if (!result.success) {
        setMesaj(result.error || 'İndirme sırasında hata oluştu.');
        setTimeout(() => setMesaj(null), 3000);
      }
    } catch {
      setMesaj('İndirme sırasında hata oluştu.');
      setTimeout(() => setMesaj(null), 3000);
    } finally {
      setIndiriliyor(false);
    }
  };

  const handleValidate = async () => {
    setOnayliyor(true);
    try {
      const result = validateExam(currentExam, {
        expectedDifficultyDistribution: currentExam.difficultyDistribution,
        expectedTotalMinutes: currentExam.questions.reduce((acc, q) => acc + q.estimatedMinutes, 0),
        minConfidence: 0.8,
      });
      setValidation(result);
    } catch {
      setMesaj('Doğrulama sırasında hata oluştu.');
      setTimeout(() => setMesaj(null), 3000);
    } finally {
      setOnayliyor(false);
    }
  };

  return (
    <div className="exam-preview">
      <div className="exam-preview-header">
        <div>
          <h2 className="exam-preview-title">{currentExam.title}</h2>
          <p className="exam-preview-meta">
            {currentExam.questions.length} soru • Toplam süre:{' '}
            {currentExam.questions.reduce((acc, q) => acc + q.estimatedMinutes, 0)} dk
          </p>
        </div>
        <div className="exam-preview-actions">
          <button className="secondary" onClick={yenidenOlustur}>
            Yeniden Oluştur
          </button>
          <button className="secondary" onClick={onClose}>
            Kapat
          </button>
        </div>
      </div>

      {mesaj && <div className="exam-message">{mesaj}</div>}

      <div className="exam-questions">
        {currentExam.questions.map((q, idx) => (
          <div key={q.id} className="exam-question-card">
            <div className="exam-question-header">
              <div className="exam-question-number">Soru {idx + 1}</div>
              <div className="exam-question-meta">
                <span className={`exam-badge exam-badge-${q.difficulty}`}>
                  {q.difficulty.toUpperCase()}
                </span>
                <span className="exam-meta-item">Kazanım: {q.learningOutcomeCode}</span>
                <span className="exam-meta-item">Süre: {q.estimatedMinutes} dk</span>
                <span className="exam-meta-item">Güven: %{Math.round(q.confidence * 100)}</span>
              </div>
              <div className="exam-question-actions">
                <button
                  className="exam-action-btn"
                  onClick={() => handleReplace(idx)}
                  title="Değiştir"
                >
                  🔄 Değiştir
                </button>
                <button
                  className="exam-action-btn exam-action-remove"
                  onClick={() => handleRemove(idx)}
                  title="Kaldır"
                >
                  🗑️ Kaldır
                </button>
              </div>
            </div>
            <div className="exam-question-body">
              <p className="exam-question-text">{q.questionText}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="exam-preview-footer">
        <button className="primary" onClick={handleAddRandom}>
          + Rastgele Soru Ekle
        </button>
        <button className="secondary" onClick={handleValidate} disabled={onayliyor}>
          {onayliyor ? 'Kontrol ediliyor...' : 'Kontrol Et'}
        </button>
        <button className="primary" onClick={handleDownload} disabled={indiriliyor}>
          {indiriliyor ? 'Hazırlanıyor...' : 'Word Oluştur'}
        </button>
      </div>

      {validation && (
        <div className="validation-panel">
          <h3>Doğrulama sonucu</h3>
          <div className="validation-metrics">
            <div className="validation-metric">
              <span>Toplam Puan:</span>
              <strong>{validation.totalScore}</strong>
            </div>
            <div className="validation-metric">
              <span>Tahmini Süre:</span>
              <strong>{validation.estimatedMinutes} dk</strong>
            </div>
            <div className="validation-metric">
              <span>Zorluk Dağılımı:</span>
              <strong>{validation.difficultyStatus}</strong>
            </div>
            <div className="validation-metric">
              <span>Tekrar Soru:</span>
              <strong>{validation.duplicateQuestions}</strong>
            </div>
            <div className="validation-metric">
              <span>Tekrar Kazanım:</span>
              <strong>{validation.duplicateOutcomes}</strong>
            </div>
          </div>
          {validation.warnings.length > 0 && (
            <div className="validation-warnings">
              {validation.warnings.map((w, idx) => (
                <div key={idx} className={`validation-warning validation-warning-${w.severity}`}>
                  {w.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================
   Ana Sayfa
   ============================================ */

export default function SinavOlusturPage() {
  const [createdExam, setCreatedExam] = useState<Exam | null>(null);

  const handleCreate = (exam: Exam) => {
    setCreatedExam(exam);
  };

  return (
    <div className="exam-container">
      <div className="exam-header">
        <div>
          <h1 className="exam-title">Sınav Oluştur</h1>
          <p className="exam-desc">
            Senaryo, soru havuzu ve zorluk dağılımı ile otomatik sınav oluşturun.
          </p>
        </div>
      </div>

      {!createdExam ? (
        <SinavOlusturForm onCreate={handleCreate} />
      ) : (
        <SinavOnizleme
          exam={createdExam}
          onClose={() => setCreatedExam(null)}
          yenidenOlustur={() => setCreatedExam(null)}
        />
      )}
    </div>
  );
}