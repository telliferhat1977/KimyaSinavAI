import { useState, useEffect } from 'react';
import type { Exam } from '../../types';
import { getExams } from '../../services/examService';

interface StorageExamFile {
  id: string;
  filePath: string;
  dataUrl: string;
  examId: string;
  title: string;
  createdAt: string;
}

export default function GecmisSinavlarPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [examFiles, setExamFiles] = useState<StorageExamFile[]>([]);

  useEffect(() => {
    // Load generated docx files from localStorage
    const savedFiles = JSON.parse(localStorage.getItem('maarif-exams-files') || '[]');
    setExamFiles(savedFiles);

    // Also load raw exams from database
    const loadExams = async () => {
      const data = await getExams();
      setExams(data);
    };
    loadExams();
  }, []);

  const handleDownload = (record: StorageExamFile) => {
    const link = document.createElement('a');
    link.href = record.dataUrl;
    link.download = record.filePath.split('/').pop() || 'sinav.docx';
    link.click();
  };

  const handleDeleteFile = (id: string) => {
    if (confirm('Bu sınav belgesi kaydını silmek istediğinize emin misiniz? (Orijinal sınav verisi silinmeyecektir)')) {
      const updated = examFiles.filter(f => f.id !== id);
      setExamFiles(updated);
      localStorage.setItem('maarif-exams-files', JSON.stringify(updated));
    }
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h2>Geçmiş Sınavlar ve Belge Çıktıları</h2>
      </div>

      <p className="muted" style={{ marginBottom: 24 }}>
        Daha önce oluşturulmuş yazılı sınavları inceleyin ve ürettiğiniz Microsoft Word (.docx) belgelerini tekrar indirin.
      </p>

      {/* Üretilen DOCX Listesi */}
      <h3 style={{ margin: '24px 0 12px 0' }}>📄 Hazır Word Sınav Belgeleri</h3>
      {examFiles.length === 0 ? (
        <div style={{ padding: '30px 0', border: '1px dashed #cbd5e1', borderRadius: 8, textAlign: 'center' }} className="muted">
          Henüz üretilmiş bir Word sınav belgesi (.docx) bulunamadı. "Sınav Oluştur" sayfasından yeni sınav üretebilirsiniz.
        </div>
      ) : (
        <div style={{ overflowX: 'auto', marginBottom: 40 }}>
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Sınav Adı</th>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Yol</th>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Tarih</th>
                <th style={{ padding: 12, textAlign: 'center', fontSize: 13 }}>İşlem</th>
              </tr>
            </thead>
            <tbody>
              {examFiles.map((file) => (
                <tr key={file.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: 12, fontSize: 13, fontWeight: 500 }}>{file.title}</td>
                  <td style={{ padding: 12, fontSize: 13 }}><code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: 4 }}>{file.filePath}</code></td>
                  <td style={{ padding: 12, fontSize: 13, color: '#64748b' }}>{new Date(file.createdAt).toLocaleString('tr-TR')}</td>
                  <td style={{ padding: 12, fontSize: 13, textAlign: 'center' }}>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                      <button className="btn btn-primary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => handleDownload(file)}>
                        ⬇ İndir
                      </button>
                      <button className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 12, background: '#ef4444', color: '#fff' }} onClick={() => handleDeleteFile(file.id)}>
                        Sil
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Kayıtlı Sınavlar */}
      <h3 style={{ margin: '24px 0 12px 0' }}>📋 Kayıtlı Sistem Sınavları</h3>
      {exams.length === 0 ? (
        <div style={{ padding: '30px 0', border: '1px dashed #cbd5e1', borderRadius: 8, textAlign: 'center' }} className="muted">
          Sistemde tanımlı sınav bulunmamaktadır.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Sınıf</th>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Dönem / Sıra</th>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Yıl</th>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Soru Sayısı</th>
                <th style={{ padding: 12, textAlign: 'left', fontSize: 13 }}>Senaryo</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((ex) => (
                <tr key={ex.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: 12, fontSize: 13 }}>{ex.grade}. Sınıf</td>
                  <td style={{ padding: 12, fontSize: 13, fontWeight: 500 }}>{ex.semester}. Dönem - {ex.examNumber}. Yazılı</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{ex.schoolYear}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{ex.questions.length} Soru</td>
                  <td style={{ padding: 12, fontSize: 13, color: '#0f766e' }}>{ex.scenarioTitle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}