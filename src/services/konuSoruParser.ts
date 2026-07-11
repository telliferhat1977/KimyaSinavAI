import * as XLSX from 'xlsx';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

// ============================================================
// Types
// ============================================================

export interface KonuSoruRecord {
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

interface ScenarioColumn {
  examNumber: number;
  scenarioNumber: number;
  colIndex: number;
  totalQuestions: number;
}

interface SheetConfig {
  headerRow: number;       // 0-based row index for column headers
  dataStartRow: number;    // 0-based row index where data starts
  themeCol: number;        // 0-based column index for theme
  topicCol: number | null; // 0-based column index for topic (null if not present)
  outcomeCol: number;      // 0-based column index for learning outcome
  scenarioCols: ScenarioColumn[];
}

// ============================================================
// Helpers
// ============================================================

function getColumnLetter(colIndex: number): string {
  let dividend = colIndex + 1;
  let columnName = '';
  while (dividend > 0) {
    const modulo = (dividend - 1) % 26;
    columnName = String.fromCharCode(65 + modulo) + columnName;
    dividend = Math.floor((dividend - modulo) / 26);
  }
  return columnName;
}

function isMergedCell(row: number, col: number, merges: XLSX.Range[]): boolean {
  return merges.some(m => row >= m.s.r && row <= m.e.r && col >= m.s.c && col <= m.e.c);
}

function getMergeStart(row: number, col: number, merges: XLSX.Range[]): { r: number; c: number } | null {
  for (const m of merges) {
    if (row >= m.s.r && row <= m.e.r && col >= m.s.c && col <= m.e.c) {
      return { r: m.s.r, c: m.s.c };
    }
  }
  return null;
}

function getCellValue(worksheet: XLSX.WorkSheet, row: number, col: number): string {
  const address = XLSX.utils.encode_cell({ r: row, c: col });
  const cell = worksheet[address];
  if (!cell || cell.v === undefined || cell.v === null) return '';
  return String(cell.v).trim();
}

function parseGradeFromSheetName(sheetName: string): number {
  const match = sheetName.match(/(\d{1,2})\.\s*Sınıf/);
  if (match && match[1]) {
    return parseInt(match[1], 10);
  }
  return 0;
}

function determineSchoolType(sheetName: string): string {
  return sheetName.toLowerCase().includes('fen lisesi') ? 'Fen Lisesi' : 'Anadolu Lisesi';
}

function extractThemeName(raw: string): string {
  // Clean up theme names like "1. TEMA: ETKİLEŞİM" -> "ETKİLEŞİM"
  let cleaned = raw.replace(/^\d+\s*\.\s*TEMA\s*:\s*/i, '').trim();
  // Remove trailing commas
  cleaned = cleaned.replace(/,+$/, '').trim();
  return cleaned;
}

// ============================================================
// Scenario column detection
// ============================================================

function detectScenarioColumns(
  worksheet: XLSX.WorkSheet,
  totalCols: number,
  headerRow: number   // Row 3 (0-based) with "Öğrenme Alanı | Konu | Öğrenme Çıktısı | 1. Yazılı ... | 2. Yazılı ..."
): ScenarioColumn[] {
  const scenarios: ScenarioColumn[] = [];
  let currentExam = 0;
  let examStartCol = -1;

  // First pass: find "1. Yazılı" and "2. Yazılı" columns in the header row
  const examBoundaries: { examNumber: number; startCol: number; endCol: number }[] = [];

  for (let c = 0; c < totalCols; c++) {
    const headerVal = getCellValue(worksheet, headerRow, c).toUpperCase();

    if (headerVal.includes('1. YAZILI') || headerVal.includes('1.YAZILI')) {
      examBoundaries.push({ examNumber: 1, startCol: c, endCol: totalCols - 1 });
    }
    if (headerVal.includes('2. YAZILI') || headerVal.includes('2.YAZILI')) {
      examBoundaries.push({ examNumber: 2, startCol: c, endCol: totalCols - 1 });
    }
  }

  // Set endCol for exam 1 to be just before exam 2 starts
  if (examBoundaries.length === 2) {
    examBoundaries[0].endCol = examBoundaries[1].startCol - 1;
  }

  // Second pass: scan the scenario sub-header row (headerRow + 1) for scenario columns
  const scenarioRow = headerRow + 1; // Row 4 (0-based)

  for (const exam of examBoundaries) {
    for (let c = exam.startCol; c <= exam.endCol; c++) {
      const cellVal = getCellValue(worksheet, scenarioRow, c).toUpperCase();
      if (!cellVal) continue;

      const scenarioMatch = cellVal.match(/(\d+)\s*\.\s*SENARYO/i);
      if (scenarioMatch) {
        const scenarioNum = parseInt(scenarioMatch[1], 10);
        // Extract total questions from header like "1. Senaryo (8 SORU)"
        const totalMatch = cellVal.match(/\((\d+)\s*SORU\)/i);
        const totalQuestions = totalMatch ? parseInt(totalMatch[1], 10) : 0;

        scenarios.push({
          examNumber: exam.examNumber,
          scenarioNumber: scenarioNum,
          colIndex: c,
          totalQuestions,
        });
      }
    }
  }

  // Filter out scenarios with 0 total questions
  return scenarios.filter(s => s.totalQuestions > 0);
}

// ============================================================
// Sheet structure detection
// ============================================================

function detectSheetStructure(
  worksheet: XLSX.WorkSheet,
  sheetName: string,
  totalRows: number,
  totalCols: number
): SheetConfig | null {
  // Find the header row (row containing "Öğrenme Çıktısı" or "Kazanımlar" or "Öğrenme Alanı")
  let headerRow = -1;
  let dataStartRow = -1;
  let themeCol = -1;
  let topicCol: number | null = -1;
  let outcomeCol = -1;

  for (let r = 0; r < Math.min(totalRows, 10); r++) {
    const rowVal = getCellValue(worksheet, r, 0).toUpperCase();
    const rowVal1 = getCellValue(worksheet, r, 1).toUpperCase();

    if (
      rowVal.includes('ÖĞRENME ALANI') ||
      rowVal.includes('ÖĞRENME ALANI')
    ) {
      headerRow = r;
      themeCol = 0;

      // Check if column 1 is topic or outcome
      if (rowVal1.includes('KONU') || rowVal1.includes('KAZANIMLAR')) {
        topicCol = 1;
        outcomeCol = 2;
      } else if (rowVal1.includes('ÖĞRENME ÇIKTISI') || rowVal1.includes('ÖĞRENME ÇIKTISI')) {
        topicCol = null;
        outcomeCol = 1;
      } else {
        topicCol = null;
        outcomeCol = 1;
      }

      dataStartRow = r + 2; // Skip the sub-header row with scenario details
      break;
    }
  }

  if (headerRow === -1) {
    // Fallback: try to find based on other patterns
    for (let r = 0; r < Math.min(totalRows, 10); r++) {
      const rowVal = getCellValue(worksheet, r, 0).toUpperCase();
      if (rowVal.includes('ÖĞRENME')) {
        headerRow = r;
        themeCol = 0;
        topicCol = null;
        outcomeCol = 1;
        dataStartRow = r + 2;
        break;
      }
    }
  }

  if (headerRow === -1) return null;

  // Scenario column headers are in the row after the main header row (sub-header)
  // detectScenarioColumns uses headerRow to find exam boundaries, then headerRow+1 for scenario cells
  const scenarioCols = detectScenarioColumns(worksheet, totalCols, headerRow);

  return {
    headerRow,
    dataStartRow,
    themeCol,
    topicCol,
    outcomeCol,
    scenarioCols,
  };
}

// ============================================================
// Main parser
// ============================================================

export function parseKonuSoruExcel(filePath: string): KonuSoruRecord[] {
  const workbook = XLSX.readFile(filePath);
  const allRecords: KonuSoruRecord[] = [];

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1:A1');
    const totalRows = range.e.r + 1;
    const totalCols = range.e.c + 1;
    const merges: XLSX.Range[] = worksheet['!merges'] || [];

    const grade = parseGradeFromSheetName(sheetName);
    const schoolType = determineSchoolType(sheetName);

    const config = detectSheetStructure(worksheet, sheetName, totalRows, totalCols);
    if (!config) {
      console.warn(`[WARN] Could not detect structure for sheet: ${sheetName}, skipping.`);
      continue;
    }

    console.log(`\n=== Sheet: ${sheetName} ===`);
    console.log(`  Grade: ${grade}, SchoolType: ${schoolType}`);
    console.log(`  Header Row: ${config.headerRow}, Data Start: ${config.dataStartRow}`);
    console.log(`  Theme Col: ${config.themeCol}, Topic Col: ${config.topicCol}, Outcome Col: ${config.outcomeCol}`);
    console.log(`  Scenario Columns: ${config.scenarioCols.map(s => `Exam${s.examNumber}-Sc${s.scenarioNumber}(Col ${getColumnLetter(s.colIndex)})`).join(', ')}`);

    // Forward-fill state
    let currentTheme = '';
    let currentTopic = '';

    // Track statistics
    let rowCount = 0;
    let skippedRows = 0;
    let recordCount = 0;

    for (let r = config.dataStartRow; r < totalRows; r++) {
      // Check if row is empty
      let rowHasContent = false;
      for (let c = 0; c < totalCols; c++) {
        const val = getCellValue(worksheet, r, c);
        if (val !== '') {
          rowHasContent = true;
          break;
        }
      }

      if (!rowHasContent) {
        skippedRows++;
        continue;
      }

      rowCount++;

      // Get theme with forward-fill
      const themeRaw = getCellValue(worksheet, r, config.themeCol);
      if (themeRaw !== '') {
        currentTheme = extractThemeName(themeRaw);
      }
      // If theme is empty, check if this is a merged cell
      else {
        const mergeStart = getMergeStart(r, config.themeCol, merges);
        if (mergeStart) {
          const mergedVal = getCellValue(worksheet, mergeStart.r, mergeStart.c);
          if (mergedVal !== '') {
            currentTheme = extractThemeName(mergedVal);
          }
        }
      }

      // Get topic with forward-fill (if topic column exists)
      if (config.topicCol !== null) {
        const topicRaw = getCellValue(worksheet, r, config.topicCol);
        if (topicRaw !== '') {
          currentTopic = topicRaw.replace(/,+$/, '').trim();
        } else {
          const mergeStart = getMergeStart(r, config.topicCol, merges);
          if (mergeStart) {
            const mergedVal = getCellValue(worksheet, mergeStart.r, mergeStart.c);
            if (mergedVal !== '') {
              currentTopic = mergedVal.replace(/,+$/, '').trim();
            }
          }
        }
      } else {
        // For 10. Sınıf, extract topic from theme name
        // Theme is like "1. TEMA: ETKİLEŞİM" - no separate topic column
        currentTopic = '';
      }

      // Get learning outcome
      const outcomeRaw = getCellValue(worksheet, r, config.outcomeCol);
      if (outcomeRaw === '') {
        // Check if merged
        const mergeStart = getMergeStart(r, config.outcomeCol, merges);
        if (mergeStart) {
          const mergedVal = getCellValue(worksheet, mergeStart.r, mergeStart.c);
          if (mergedVal === '') {
            skippedRows++;
            continue;
          }
        } else {
          skippedRows++;
          continue;
        }
      }

      // Parse learning outcome code and text
      let learningOutcomeCode = '';
      let learningOutcomeText = '';

      // Try to extract code pattern like "9.1.1." or "KİM.10.1.1."
      const codeMatch = outcomeRaw.match(/((?:KİM\.)?\d+\.\d+\.\d+(?:\.\d+)?)/);
      if (codeMatch) {
        learningOutcomeCode = codeMatch[1];
        learningOutcomeText = outcomeRaw.replace(codeMatch[1], '').replace(/^[\.\s]+/, '').trim();
      } else {
        // Try another pattern: "11.1.1.1. Atomu kuantum modeliyle açıklar."
        const altMatch = outcomeRaw.match(/^(\d+\.\d+\.\d+\.\d+)\s*\.?\s*(.*)/);
        if (altMatch) {
          learningOutcomeCode = altMatch[1];
          learningOutcomeText = altMatch[2].trim();
        } else {
          // No code found, use the whole text as outcome text
          learningOutcomeText = outcomeRaw;
        }
      }

      // Clean up learningOutcomeCode - ensure it has KİM. prefix for 10+ grades
      if (learningOutcomeCode && !learningOutcomeCode.startsWith('KİM.') && grade >= 10) {
        learningOutcomeCode = `KİM.${learningOutcomeCode}`;
      }

      // For each scenario column with a value, create a record
      for (const sc of config.scenarioCols) {
        const questionCountStr = getCellValue(worksheet, r, sc.colIndex);
        if (questionCountStr === '') continue;

        const questionCount = parseInt(questionCountStr, 10);
        if (isNaN(questionCount) || questionCount <= 0) continue;

        const record: KonuSoruRecord = {
          id: uuidv4(),
          grade,
          worksheet: sheetName,
          schoolType,
          theme: currentTheme,
          topic: currentTopic,
          learningOutcomeCode,
          learningOutcomeText,
          examNumber: sc.examNumber,
          scenarioNumber: sc.scenarioNumber,
          questionCount,
          source: 'MEB Konu-Soru Dağılım Tablosu',
          active: true,
        };

        allRecords.push(record);
        recordCount++;
      }
    }

    console.log(`  Data rows: ${rowCount}, Skipped: ${skippedRows}, Records created: ${recordCount}`);
  }

  return allRecords;
}

// ============================================================
// Validation
// ============================================================

export function validateRecords(records: KonuSoruRecord[]): string[] {
  const errors: string[] = [];

  // Check for empty themes
  const emptyThemes = records.filter(r => !r.theme);
  if (emptyThemes.length > 0) {
    errors.push(`Found ${emptyThemes.length} records with empty theme.`);
  }

  // Check for empty learning outcome codes
  const emptyCodes = records.filter(r => !r.learningOutcomeCode);
  if (emptyCodes.length > 0) {
    errors.push(`Found ${emptyCodes.length} records with empty learningOutcomeCode.`);
  }

  // Check for empty learning outcome texts
  const emptyTexts = records.filter(r => !r.learningOutcomeText);
  if (emptyTexts.length > 0) {
    errors.push(`Found ${emptyTexts.length} records with empty learningOutcomeText.`);
  }

  // Check for invalid question counts
  const invalidQC = records.filter(r => r.questionCount <= 0);
  if (invalidQC.length > 0) {
    errors.push(`Found ${invalidQC.length} records with invalid questionCount (<= 0).`);
  }

  // Check for invalid exam numbers
  const invalidExam = records.filter(r => ![1, 2].includes(r.examNumber));
  if (invalidExam.length > 0) {
    errors.push(`Found ${invalidExam.length} records with invalid examNumber (not 1 or 2).`);
  }

  // Check for invalid scenario numbers
  const invalidSc = records.filter(r => r.scenarioNumber < 1 || r.scenarioNumber > 10);
  if (invalidSc.length > 0) {
    errors.push(`Found ${invalidSc.length} records with invalid scenarioNumber.`);
  }

  // Check for invalid grades
  const invalidGrade = records.filter(r => ![9, 10, 11, 12].includes(r.grade));
  if (invalidGrade.length > 0) {
    errors.push(`Found ${invalidGrade.length} records with invalid grade.`);
  }

  return errors;
}

// ============================================================
// Report generation
// ============================================================

export function generateReport(records: KonuSoruRecord[], filePath: string): void {
  const uniqueWorksheets = new Set(records.map(r => r.worksheet));
  const uniqueThemes = new Set(records.map(r => r.theme));
  const uniqueTopics = new Set(records.map(r => r.topic).filter(t => t));
  const uniqueOutcomes = new Set(records.map(r => r.learningOutcomeCode).filter(c => c));

  console.log('\n========================================');
  console.log('         PARSING REPORT');
  console.log('========================================');
  console.log(`  Output file: ${filePath}`);
  console.log(`  Total worksheets: ${uniqueWorksheets.size}`);
  console.log(`  Total themes: ${uniqueThemes.size}`);
  console.log(`  Total topics: ${uniqueTopics.size}`);
  console.log(`  Total learning outcomes: ${uniqueOutcomes.size}`);
  console.log(`  Total records created: ${records.length}`);
  console.log('');

  // Per-worksheet breakdown
  for (const ws of uniqueWorksheets) {
    const wsRecords = records.filter(r => r.worksheet === ws);
    const wsThemes = new Set(wsRecords.map(r => r.theme));
    const wsTopics = new Set(wsRecords.map(r => r.topic).filter(t => t));
    const wsOutcomes = new Set(wsRecords.map(r => r.learningOutcomeCode).filter(c => c));
    console.log(`  [${ws}] Records: ${wsRecords.length}, Themes: ${wsThemes.size}, Topics: ${wsTopics.size}, Outcomes: ${wsOutcomes.size}`);
  }

  console.log('');

  // First 5 records
  console.log('  First 5 records:');
  console.log('  --------------------');
  for (let i = 0; i < Math.min(5, records.length); i++) {
    const r = records[i];
    console.log(`  ${JSON.stringify(r, null, 4)}`);
    console.log('  ---');
  }

  // Validation
  const errors = validateRecords(records);
  if (errors.length > 0) {
    console.log('\n  VALIDATION ERRORS:');
    for (const err of errors) {
      console.log(`  ❌ ${err}`);
    }
  } else {
    console.log('\n  ✅ All validations passed!');
  }

  console.log('========================================\n');
}

// ============================================================
// Main entry point
// ============================================================

export function runKonuSoruParser(inputPath: string, outputPath: string): KonuSoruRecord[] {
  console.log('========================================');
  console.log('  KONU-SORU DAĞILIM TABLOSU PARSER');
  console.log('========================================');
  console.log(`  Input:  ${inputPath}`);
  console.log(`  Output: ${outputPath}`);
  console.log('');

  const records = parseKonuSoruExcel(inputPath);

  // Ensure output directory exists
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Write JSON output
  fs.writeFileSync(outputPath, JSON.stringify(records, null, 2), 'utf-8');
  console.log(`\n✅ JSON file written to: ${outputPath}`);

  // Generate report
  generateReport(records, outputPath);

  return records;
}