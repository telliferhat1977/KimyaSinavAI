import * as XLSX from 'xlsx';

// Data types (kept for type-safety on what Gemini should return)
export type Grade = 9 | 10 | 11 | 12;
export type SchoolType = 'Anadolu' | 'Fen Lisesi' | 'İmam Hatip Lisesi' | 'Mesleki ve Teknik Anadolu Lisesi' | 'Sosyal Bilimler Lisesi' | 'Güzel Sanatlar Lisesi' | 'Spor Lisesi' | 'Diğer';

export interface OutcomeRecord {
  id: string;
  grade: Grade;
  schoolType: SchoolType;
  unit: string;
  learningOutcomeCode: string;
  learningOutcomeText: string;
  examNumber: number | null;
  scenarioNumber: number | null;
  schoolYear: string;
  sheetName: string;
  sourceFile: string;
  active: boolean;
}

// Configuration for header mapping
const headerAliases: Record<string, string[]> = {
  'Ünite': ['Ünite', 'ÜNİTE'],
  'Kazanım Kodu': ['Kazanım Kodu', 'KAZANIM KODU', 'KAZANIM'],
  'Kazanım Açıklaması': ['Kazanım Açıklaması', 'KAZANIM AÇIKLAMASI', 'Öğrenme Çıktısı'],
  '1. Yazılı': ['1. Yazılı', '1. YAZILI'],
  '2. Yazılı': ['2. Yazılı', '2. YAZILI'],
  'Senaryo': ['Senaryo', 'SENARYO', 'Senaryo Adı'],
  'Soru Sayısı': ['Soru Sayısı', 'SORU SAYISI', 'Soru'],
};

/**
 * ExcelParser is now responsible ONLY for technical extraction of worksheet data into a Markdown format.
 * All semantic interpretation (identifying units, outcomes, scenarios) is delegated to the AI.
 */
export class ExcelParser {

  /**
   * Extracts all worksheets from an Excel file and converts them to a single Markdown string.
   * Each worksheet is separated by a clear heading.
   * @param file The Excel file to process.
   * @returns A promise that resolves to a Markdown string representing the workbook data.
   */
  async extractWorkbookDataAsMarkdown(file: File): Promise<string> {
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data, { type: 'array' });
    let markdownOutput = "";

    for (const sheetName of workbook.SheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      const { grade, schoolType } = this.parseSheetName(sheetName);
      
      markdownOutput += `\n\n---\n\n# Worksheet: ${sheetName}\n\n`;
      if (grade) {
        markdownOutput += `## Sınıf: ${grade}\n`;
      }
      if (schoolType) {
        markdownOutput += `## Okul Tipi: ${schoolType}\n\n`;
      }
      
      const table = this.worksheetToMarkdown(worksheet, sheetName);
      markdownOutput += table;
    }
    return markdownOutput;
  }

  /**
   * Parses the sheet name to extract grade and school type.
   * @param sheetName The name of the worksheet.
   * @returns An object containing the extracted grade and school type.
   */
  private parseSheetName(sheetName: string): { grade: Grade | null; schoolType: SchoolType | null } {
    let grade: Grade | null = null;
    let schoolType: SchoolType | null = null;

    const gradeMatch = sheetName.match(/(\d{1,2})\.\s*Sınıf/);
    if (gradeMatch && gradeMatch[1]) {
      grade = parseInt(gradeMatch[1]) as Grade;
    }

    if (sheetName.toLowerCase().includes('fen lisesi')) {
      schoolType = 'Fen Lisesi';
    } else {
      schoolType = 'Anadolu'; // Default to Anadolu
    }

    return { grade, schoolType };
  }

  /**
   * Converts a single worksheet into a Markdown table.
   * @param worksheet The worksheet object from XLSX.
   * @param sheetName The name of the worksheet (for logging/error context).
   * @returns A string containing the Markdown table.
   */
  private worksheetToMarkdown(worksheet: XLSX.WorkSheet, sheetName: string): string {
    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: "" }) as string[][];

    if (data.length === 0) return "<!-- Boş worksheet -->\n";

    let markdown = "";
    
    // Convert all rows to Markdown table format
    const header = data[0].map(h => String(h || '').trim()); // Simple header assumption
    markdown += `| ${header.join(" | ")} |\n`;
    markdown += `|${header.map(() => "---").join("|")}|\n`;

    for (let i = 1; i < data.length; i++) {
        const row = data[i];
        // Ensure all cells are strings before joining
        markdown += `| ${row.map(cell => String(cell || '').trim()).join(" | ")} |\n`;
    }

    return markdown;
  }
  
  /**
   * Saves the AI-parsed records to local storage.
   * @param records The array of OutcomeRecord parsed by the AI.
   */
  static saveRecords(records: OutcomeRecord[]): void {
    localStorage.setItem('maarif-konu-soru-records', JSON.stringify(records));
  }

  /**
   * Retrieves records from local storage.
   * @returns An array of OutcomeRecord.
   */
  static getRecords(): OutcomeRecord[] {
    try {
      const raw = localStorage.getItem('maarif-konu-soru-records');
      return raw ? (JSON.parse(raw) as OutcomeRecord[]) : [];
    } catch {
      return [];
    }
  }
}
