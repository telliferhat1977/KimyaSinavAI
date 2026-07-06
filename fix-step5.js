const fs = require('fs');
let text = fs.readFileSync('App.tsx', 'utf8');

const startMarker = '{step === 5 && senaryoPlani &&';
const start = text.indexOf(startMarker);
if (start === -1) {
  console.log('Marker not found!');
  process.exit(1);
}

const endMarker = '        </section>\n      </section>';
const end = text.indexOf(endMarker, start);

const newBlock = `{step === 5 && (
            <>
              <h2>Sınav planı</h2>
              <div className="summary">
                <strong>
                  {secilenBrans} \u2022 {secilenSinif}. sınıf
                  {secilenFenLisesi ? ' (Fen Lisesi)' : ''} {' '}
                  {secilenDonem}. dönem \u2022 {secilenSenaryo}. senaryo
                </strong>
                <span>{secilenSoruTipi}</span>
                {!kazanimYukleniyor && !kazanimHata && (
                  <span>{toplamSoruSayisi} soru</span>
                )}
              </div>

              <div className="upload-box">
                <label htmlFor="file-upload">PDF / Excel dosyası yükle</label>
                <input
                  accept=".pdf,.xlsx,.xls"
                  id="file-upload"
                  onChange={handleFileChange}
                  type="file"
                />
                <button
                  className="primary"
                  disabled={uploading || !selectedFile}
                  onClick={handleUpload}>
                  {uploading ? 'Yükleniyor...' : "Supabase'e gönder"}
                </button>
                <p className="status">{storageStatus}</p>
              </div>

              <h3>Kazanım dağılımı</h3>
              {kazanimYukleniyor && (
                <p className="muted">Kazanımlar yükleniyor\u2026</p>
              )}
              {kazanimHata && <p className="status">{kazanimHata}</p>}
              {!kazanimYukleniyor && !kazanimHata && kazanimlar?.length === 0 && (
                <p className="muted">
                  Bu senaryo için kazanım verisi bulunamadı.
                </p>
              )}
              {kazanimlar && kazanimlar.length > 0 && (
                <div className="outcomes">
                  {kazanimlar.map((kazanim, i) => (
                    <article key={\`\${kazanim.kod}-\${i}\`}>
                      <strong>{kazanim.kod}</strong>
                      <p>{kazanim.aciklama}</p>
                      <span>{kazanim.soruSayisi} soru hazırlanacak</span>
                    </article>
                  ))}
                </div>
              )}

              <button className="secondary" onClick={reset}>
                Yeni istek
              </button>
            </>
          )}`;

const newText = text.substring(0, start) + newBlock + '\n' + text.substring(end);
fs.writeFileSync('App.tsx', newText, 'utf8');
console.log('Done!');
