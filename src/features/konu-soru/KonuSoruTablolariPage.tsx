import { useState, useMemo } from 'react';

/* ============================================
   KonuSoruRecord — matches JSON schema exactly
   ============================================ */
interface KonuSoruRecord {
  id: string;
  grade: number;
  worksheet: string;
  schoolType: string;
  theme: string;
  topic: string;
  learningOutcomeCode: string;
  learningOutcomeText: string;
  examNumber: number;
  scenarioNumber: number;
  questionCount: number;
  source: string;
  active: boolean;
}

/* ============================================
   Styles (inline — no external dependency)
   ============================================ */
const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 24,
  },
  uploadArea: {
    padding: 32,
    border: '2px dashed #cbd5e1',
    borderRadius: 12,
    background: '#f8fafc',
    textAlign: 'center' as const,
    transition: 'all 0.2s ease',
  },
  uploadActive: {
    borderColor: '#235789',
    background: '#eff6ff',
  },
  uploadIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  uploadText: {
    fontSize: 16,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 4,
  },
  uploadHint: {
    fontSize: 13,
    color: '#94a3b8',
    marginBottom: 16,
  },
  uploadInput: {
    padding: '10px 16px',
    borderRadius: 8,
    border: '1px solid #cbd5e1',
    background: '#fff',
    fontSize: 14,
    cursor: 'pointer',
    maxWidth: 360,
    margin: '0 auto',
    display: 'block',
  },
  fileInfo: {
    marginTop: 12,
    fontSize: 13,
    color: '#16a34a',
    fontWeight: 600,
  },
  error: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    background: '#fef2f2',
    border: '1px solid #fecaca',
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: 600,
  },
  filters: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: 12,
    padding: 20,
    background: '#f1f5f9',
    borderRadius: 12,
    border: '1px solid #e2e8f0',
  },
  filterGroup: {
    flex: '1 1 200px',
    minWidth: 160,
  },
  filterLabel: {
    display: 'block',
    fontSize: 12,
    fontWeight: 700,
    color: '#64748b',
    marginBottom: 4,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.3px',
  },
  filterSelect: {
    width: '100%',
    padding: '9px 12px',
    border: '1px solid #cbd5e1',
    borderRadius: 8,
    fontSize: 14,
    background: '#fff',
    color: '#1e293b',
    cursor: 'pointer',
    outline: 'none',
    transition: 'border-color 0.15s',
  },
  headerInfo: {
    fontSize: 13,
    color: '#64748b',
    padding: '4px 0',
  },
  headerInfoStrong: {
    color: '#1e293b',
    fontWeight: 700,
  },
  tableWrapper: {
    overflowX: 'auto' as const,
    borderRadius: 12,
    border: '1px solid #e2e8f0',
    background: '#fff',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontSize: 14,
  },
  thead: {
    position: 'sticky' as const,
    top: 0,
    zIndex: 10,
  },
  th: {
    padding: '14px 16px',
    textAlign: 'left' as const,
    fontSize: 12,
    fontWeight: 800,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.5px',
    color: '#475569',
    background: '#f8fafc',
    borderBottom: '2px solid #e2e8f0',
    whiteSpace: 'nowrap' as const,
  },
  thTheme: {
    width: '18%',
  },
  thOutcomeCode: {
    width: '17%',
  },
  thOutcome: {
    width: '50%',
  },
  thCount: {
    width: '15%',
    textAlign: 'center' as const,
  },
  td: {
    padding: '12px 16px',
    borderBottom: '1px solid #f1f5f9',
    color: '#1e293b',
    verticalAlign: 'top' as const,
    lineHeight: 1.5,
  },
  tdTheme: {
    fontWeight: 600,
    color: '#0f172a',
  },
  tdCount: {
    textAlign: 'center' as const,
    fontWeight: 700,
    color: '#235789',
    fontSize: 16,
  },
  trHover: {
    transition: 'background 0.12s ease',
  },
  tfoot: {
    fontWeight: 700,
    background: '#f1f5f9',
  },
  tdFooterLabel: {
    padding: '12px 16px',
    fontSize: 14,
    fontWeight: 700,
    color: '#1e293b',
    textAlign: 'center' as const,
    borderBottom: 'none',
    borderTop: '2px solid #e2e8f0',
    verticalAlign: 'middle' as const,
  },
  tdFooterCount: {
    padding: '12px 16px',
    fontSize: 16,
    fontWeight: 700,
    color: '#235789',
    textAlign: 'center' as const,
    borderBottom: 'none',
    borderTop: '2px solid #e2e8f0',
    verticalAlign: 'middle' as const,
  },
  emptyMessage: {
    padding: '48px 24px',
    textAlign: 'center' as const,
    color: '#94a3b8',
    fontSize: 15,
    fontWeight: 600,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 12,
    opacity: 0.4,
  },
} as const;

/* ============================================
   Component
   ============================================ */
export default function KonuSoruTablolariPage() {
  const [records, setRecords] = useState<KonuSoruRecord[]>([]);
  const [metadata, setMetadata] = useState<{ examPeriod: number } | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [uploadError, setUploadError] = useState<string>('');
  const [dragOver, setDragOver] = useState(false);

  // Filters
  const [filterGrade, setFilterGrade] = useState<string>('');
  const [filterSchoolType, setFilterSchoolType] = useState<string>('');
  const [filterExam, setFilterExam] = useState<string>('');
  const [filterScenario, setFilterScenario] = useState<string>('');

  /* ---------- JSON file handling ---------- */

  const loadJsonFile = (file: File) => {
    setUploadError('');
    setFileName('');
    setMetadata(null);

    if (!file.name.endsWith('.json')) {
      setUploadError('Lütfen geçerli bir .json dosyası seçin.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const data = JSON.parse(text);

        // Support both old format (array) and new format (metadata + records)
        let recordsData: KonuSoruRecord[];
        let meta: { examPeriod: number } | null = null;

        if (Array.isArray(data)) {
          // Legacy format — direct array
          recordsData = data;
        } else if (data && data.metadata && Array.isArray(data.records)) {
          // New format — metadata + records
          meta = { examPeriod: data.metadata.examPeriod };
          recordsData = data.records;
        } else {
          throw new Error('JSON dosyası geçersiz formatta. metadata + records veya dizi (array) olmalıdır.');
        }

        // Basic validation — check at least one record has required fields
        if (recordsData.length > 0) {
          const first = recordsData[0];
          const required = ['grade', 'schoolType', 'theme', 'learningOutcomeText', 'examNumber', 'scenarioNumber', 'questionCount'];
          const missing = required.filter((f) => !(f in first));
          if (missing.length > 0) {
            throw new Error(`JSON dosyasında eksik alanlar: ${missing.join(', ')}`);
          }
        }

        setRecords(recordsData);
        setMetadata(meta);
        setFileName(file.name);
      } catch (err: any) {
        setUploadError(`Dosya okunamadı: ${err.message}`);
        setRecords([]);
        setMetadata(null);
        setFileName('');
      }
    };
    reader.onerror = () => {
      setUploadError('Dosya okunurken bir hata oluştu.');
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadJsonFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      loadJsonFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  /* ---------- Derived filter options ---------- */

  const grades = useMemo(
    () => Array.from(new Set(records.map((r) => r.grade))).sort((a, b) => a - b),
    [records],
  );
  const schoolTypes = useMemo(
    () => Array.from(new Set(records.map((r) => r.schoolType))).sort(),
    [records],
  );
  const scenarios = useMemo(
    () => Array.from(new Set(records.map((r) => r.scenarioNumber))).sort((a, b) => a - b),
    [records],
  );

  /* ---------- Filtering ---------- */

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (filterGrade && r.grade !== Number(filterGrade)) return false;
      if (filterSchoolType && r.schoolType !== filterSchoolType) return false;
      if (filterExam && r.examNumber !== Number(filterExam)) return false;
      if (filterScenario && r.scenarioNumber !== Number(filterScenario)) return false;
      return true;
    });
  }, [records, filterGrade, filterSchoolType, filterExam, filterScenario]);

  const totalQuestionCount = useMemo(() => {
    return filtered.reduce((sum, r) => sum + r.questionCount, 0);
  }, [filtered]);

  /* ---------- Render ---------- */

  return (
    <div style={styles.container}>
      {/* ---- Header ---- */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 22 }}>Konu-Soru Dağılım Tabloları</h2>
        {records.length > 0 && (
          <button
            className="btn btn-secondary"
            onClick={() => {
              setRecords([]);
              setFileName('');
              setUploadError('');
              setFilterGrade('');
              setFilterSchoolType('');
              setFilterExam('');
              setFilterScenario('');
            }}
          >
            ✕ Verileri Temizle
          </button>
        )}
      </div>

      {/* ---- JSON Upload ---- */}
      <div
        style={{
          ...styles.uploadArea,
          ...(dragOver ? styles.uploadActive : {}),
        }}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <div style={styles.uploadIcon}>📋</div>
        <div style={styles.uploadText}>
          {fileName ? `📄 ${fileName}` : 'Müfredat JSON Dosyası Seçin'}
        </div>
        <div style={styles.uploadHint}>
          {fileName
            ? `${records.length} kayıt yüklendi`
            : 'Sürükleyip bırakın veya dosya seçmek için tıklayın'}
        </div>
        <input
          type="file"
          accept=".json"
          onChange={handleFileChange}
          style={styles.uploadInput}
        />
        {!fileName && records.length === 0 && (
          <div style={{ marginTop: 12, fontSize: 12, color: '#94a3b8' }}>
            Desteklenen format: *.json
          </div>
        )}
        {uploadError && <div style={styles.error}>{uploadError}</div>}
      </div>

      {/* ---- Filters (only when data loaded) ---- */}
      {records.length > 0 && (
        <>
          <div style={styles.filters}>
            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>Sınıf</label>
              <select
                value={filterGrade}
                onChange={(e) => setFilterGrade(e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">Tümü</option>
                {grades.map((g) => (
                  <option key={g} value={g}>
                    {g}. Sınıf
                  </option>
                ))}
              </select>
            </div>

            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>Okul Tipi</label>
              <select
                value={filterSchoolType}
                onChange={(e) => setFilterSchoolType(e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">Tümü</option>
                {schoolTypes.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>Sınav Dönemi</label>
              <select
                value={filterExam}
                onChange={(e) => setFilterExam(e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">Tümü</option>
                <option value="1">{metadata?.examPeriod === 1 ? '1. Dönem 1. Sınav' : '2. Dönem 1. Sınav'}</option>
                <option value="2">{metadata?.examPeriod === 1 ? '1. Dönem 2. Sınav' : '2. Dönem 2. Sınav'}</option>
              </select>
            </div>

            <div style={styles.filterGroup}>
              <label style={styles.filterLabel}>Senaryo</label>
              <select
                value={filterScenario}
                onChange={(e) => setFilterScenario(e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">Tümü</option>
                {scenarios.map((s) => (
                  <option key={s} value={s}>
                    Senaryo {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ---- Result Info ---- */}
          <div style={styles.headerInfo}>
            Gösterilen:{' '}
            <span style={styles.headerInfoStrong}>
              {filtered.length}
            </span>{' '}
            kayıt
          </div>

          {/* ---- Table ---- */}
          {filtered.length === 0 ? (
            <div style={styles.emptyMessage}>
              <div style={styles.emptyIcon}>🔍</div>
              Seçilen filtrelere uygun kayıt bulunamadı.
            </div>
          ) : (
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead style={styles.thead}>
                  <tr>
                    <th style={{ ...styles.th, ...styles.thTheme }}>Tema</th>
                    <th style={{ ...styles.th, ...styles.thOutcomeCode }}>Öğrenme Çıktısı No</th>
                    <th style={{ ...styles.th, ...styles.thOutcome }}>Öğrenme Çıktısı</th>
                    <th style={{ ...styles.th, ...styles.thCount }}>Soru Sayısı</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((record) => (
                    <tr
                      key={record.id}
                      style={styles.trHover}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLElement).style.background = '#f8fafc';
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLElement).style.background = '';
                      }}
                    >
                      <td style={{ ...styles.td, ...styles.tdTheme }}>{record.theme}</td>
                      <td style={styles.td}>{record.learningOutcomeCode}</td>
                      <td style={styles.td}>{record.learningOutcomeText}</td>
                      <td style={{ ...styles.td, ...styles.tdCount }}>{record.questionCount}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={styles.tfoot}>
                    <td style={styles.tdFooterLabel} colSpan={3}>TOPLAM SORU SAYISI</td>
                    <td style={styles.tdFooterCount}>{totalQuestionCount}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}

      {/* ---- Empty state (no file loaded) ---- */}
      {records.length === 0 && !uploadError && (
        <div style={styles.emptyMessage}>
          <div style={styles.emptyIcon}>📂</div>
          Henüz bir müfredat dosyası yüklenmedi.
          <div style={{ fontSize: 13, marginTop: 8, color: '#94a3b8' }}>
            Yukarıdaki JSON yükleme alanını kullanarak{' '}
            <strong>konu-soru-2025-2026.json</strong> dosyasını seçin.
          </div>
        </div>
      )}
    </div>
  );
}