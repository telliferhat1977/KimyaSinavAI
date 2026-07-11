import * as XLSX from 'xlsx';

const filePath = 'C:\\Users\\FERHAT\\MaarifAsistani\\sample-data\\Kimya Ortaöğretim (1).xlsx';
const workbook = XLSX.readFile(filePath);

for (const sheetName of workbook.SheetNames) {
  const worksheet = workbook.Sheets[sheetName];
  const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1:A1');
  const totalRows = range.e.r + 1;
  const totalCols = range.e.c + 1;

  console.log(`\n========== ${sheetName} ==========`);
  console.log(`Total rows: ${totalRows}, Total cols: ${totalCols}`);

  // Print rows 0-6 to understand structure
  for (let r = 0; r < Math.min(totalRows, 8); r++) {
    const row: string[] = [];
    for (let c = 0; c < Math.min(totalCols, 25); c++) {
      const address = XLSX.utils.encode_cell({ r, c });
      const cell = worksheet[address];
      const val = cell ? String(cell.v).trim() : '';
      row.push(val.substring(0, 30));
    }
    console.log(`Row ${r}: ${row.join(' | ')}`);
  }
}