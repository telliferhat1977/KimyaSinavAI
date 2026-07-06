import {createClient} from '@supabase/supabase-js';
import * as XLSX from 'xlsx';

type ApiRequest = {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

type KazanimItem = {
  kod: string;
  aciklama: string;
  soruSayisi: number;
};

const getString = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

// Her sınıf için Excel sayfa adı eşlemesi
const SHEET_MAP: Record<string, {normal: string; fen?: string}> = {
  '9':  {normal: '9. Sınıf'},
  '10': {normal: '10. Sınıf'},
  '11': {normal: '11. Sınıf', fen: '11. Sınıf Fen Lisesi'},
  '12': {normal: '12. Sınıf', fen: '12. Sınıf Fen Lisesi'},
};

// 9. Sınıf'ta 3 meta sütunu var (alan, konu, kazanım); diğerlerinde 2 (alan, kazanım)
const META_OFFSET: Record<string, number> = {'9': 3};

// "9.1.1. Kimya biliminin..." → {kod: "9.1.1", aciklama: "Kimya biliminin..."}
// "KİM.10.1.1. Kimyasal..." → {kod: "KİM.10.1.1", aciklama: "Kimyasal..."}
function parseKazanimMetni(metin: string): {kod: string; aciklama: string} {
  const m = metin
    .trim()
    .match(/^([A-ZÜÇŞÖĞİa-z0-9]+(?:\.[A-ZÜÇŞÖĞİa-z0-9]+)+)\.\s+([\s\S]+)/);
  if (m) {
    return {
      kod: m[1],
      aciklama: m[2].replace(/\s+/g, ' ').trim(),
    };
  }
  return {kod: '—', aciklama: metin.trim()};
}

export default async function handler(
  request: ApiRequest,
  response: ApiResponse,
) {
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  response.setHeader('Access-Control-Allow-Origin', '*');

  const sinif = getString(request.query?.sinif);
  const donem = parseInt(getString(request.query?.donem) ?? '', 10);
  const senaryo = parseInt(getString(request.query?.senaryo) ?? '', 10);
  const fenLisesi = getString(request.query?.fenLisesi) === 'true';

  if (!sinif || !SHEET_MAP[sinif] || isNaN(donem) || isNaN(senaryo)) {
    response
      .status(400)
      .json({error: 'sinif, donem ve senaryo parametreleri zorunlu.'});
    return;
  }

  const {normal, fen} = SHEET_MAP[sinif];
  const sayfaAdi = fenLisesi && fen ? fen : normal;

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'maarif-files';

  if (!supabaseUrl || !serviceRoleKey) {
    response.status(500).json({error: 'Supabase ortam değişkenleri eksik.'});
    return;
  }

  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {persistSession: false},
    });

    // Sabit dosya yolu: kazanim-tablolari/Kimya.xlsx
    const {data: blob, error: dlError} = await supabase.storage
      .from(bucket)
      .download('kazanim-tablolari/Kimya.xlsx');

    if (dlError || !blob) {
      response.status(404).json({
        error:
          "Excel dosyası bulunamadı. Lütfen Supabase'teki \"maarif-files\" bucket'ına " +
          '"kazanim-tablolari/Kimya.xlsx" yoluna yükleyin.',
      });
      return;
    }

    const wb = XLSX.read(await blob.arrayBuffer(), {type: 'array'});

    if (!wb.SheetNames.includes(sayfaAdi)) {
      response
        .status(404)
        .json({error: `"${sayfaAdi}" sayfası Excel'de bulunamadı.`});
      return;
    }

    const ws = wb.Sheets[sayfaAdi];
    const satirlar = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
    });

    // Sütun konumlarını hesapla
    const metaOffset = META_OFFSET[sinif] ?? 2;
    const kazanimSutunu = metaOffset - 1;
    const senaryoSutunu = metaOffset + (donem - 1) * 10 + (senaryo - 1);

    // Veri satırları 5. indeksten başlar (0: başlık, 1: ders, 2: sınıf, 3: alan başlıkları, 4: senaryo başlıkları)
    const kazanimlar: KazanimItem[] = [];
    for (let i = 5; i < satirlar.length; i++) {
      const satir = satirlar[i] as unknown[];
      const metin = String(satir[kazanimSutunu] ?? '').trim();
      const soruSayisi = Number(satir[senaryoSutunu] ?? 0);

      if (!metin || soruSayisi <= 0) continue;

      kazanimlar.push({...parseKazanimMetni(metin), soruSayisi});
    }

    const toplamSoruSayisi = kazanimlar.reduce((t, k) => t + k.soruSayisi, 0);
    response.status(200).json({kazanimlar, toplamSoruSayisi});
  } catch (err) {
    response.status(500).json({
      error: err instanceof Error ? err.message : 'Beklenmeyen hata.',
    });
  }
}
