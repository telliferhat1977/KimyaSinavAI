
// MebAiImportService.ts

import { ExcelParser } from "../../services/excelParser";
import { GeminiImportService } from "./GeminiImportService";
import { ImportValidationService } from "./ImportValidationService";
import { ImportPreviewService } from "./ImportPreviewService";
import analyzeMebDistributionPrompt from "../../ai/prompts/analyze-meb-distribution.md?raw"; // Import as raw string
import { addLearningOutcomes } from "../../services/learningOutcomeService";
import { LearningOutcome, ValidatedLearningOutcome } from "../../types";

export class MebAiImportService {
  private geminiImportService: GeminiImportService;
  private importValidationService: ImportValidationService;
  private importPreviewService: ImportPreviewService;
  private excelParser: ExcelParser;

  constructor() {
    this.geminiImportService = new GeminiImportService();
    this.importValidationService = new ImportValidationService();
    this.importPreviewService = new ImportPreviewService();
    this.excelParser = new ExcelParser();
  }

  async initiateImport(file: File, importType: "konu-soru" | "meb-soru"): Promise<any> {
    const startTime = Date.now();
    let totalRecords = 0;
    let erroneousRecords = 0;
    let successfulRecords = 0;
    let geminiOutput: any;

    try {
      if (importType !== "konu-soru") {
        throw new Error("Unsupported import type for Excel analysis.");
      }
      
      console.log(`Extracting content from "${file.name}" to Markdown...`);
      const markdownContent = await this.excelParser.extractWorkbookDataAsMarkdown(file);

      if (!markdownContent.trim()) {
        throw new Error("Excel file could not be converted to Markdown. It might be empty or in an unsupported format.");
      }

      console.log("Generated Markdown:\n", markdownContent.substring(0, 500) + "...");

      // 1. Analyze with Gemini
      geminiOutput = await this.geminiImportService.analyzeFile(markdownContent, analyzeMebDistributionPrompt);

      console.log(`Initiating import for ${importType} with file: ${file.name}`);

      const itemsToProcess: LearningOutcome[] = Array.isArray(geminiOutput) ? geminiOutput : [geminiOutput];
      totalRecords = itemsToProcess.length;

      const seenOutcomes = new Set<string>(); // Initialize Set for duplicate detection

      const validatedResults: ValidatedLearningOutcome[] = itemsToProcess.map((item: LearningOutcome) => {
        const errors = this.importValidationService.validate(item, importType, seenOutcomes);
        if (errors.length > 0) {
          erroneousRecords++;
          return { ...item, errors, isValid: false };
        } else {
          successfulRecords++;
          return { ...item, isValid: true, errors: [] };
        }
      });

      // 3. Generate Preview
      const previewData = this.importPreviewService.generatePreview(validatedResults);

      const endTime = Date.now();
      const analysisDuration = (endTime - startTime) / 1000; // in seconds

      // Log the import operation
      this.logImport({
        fileName: file.name,
        analysisDuration,
        totalRecords,
        erroneousRecords,
        successfulRecords,
        importType,
      });

      return { 
        preview: previewData,
        validatedData: validatedResults,
        importType,
        log: {
          fileName: file.name,
          analysisDuration,
          totalRecords,
          erroneousRecords,
          successfulRecords,
          importType,
        }
      };

    } catch (error) {
      console.error("Error in MebAiImportService.initiateImport:", error);
      this.logImport({
        fileName: file.name,
        analysisDuration: (Date.now() - startTime) / 1000,
        totalRecords,
        erroneousRecords: totalRecords - successfulRecords,
        successfulRecords,
        importType,
        error: (error as Error).message,
      });
      throw error; // Re-throw to be handled by the UI layer
    }
  }

  async saveImportedData(data: ValidatedLearningOutcome[]): Promise<void> {
    console.log("Saving imported data to database:", data);
    const validOutcomes = data.filter(item => item.isValid).map(item => {
        // Exclude `isValid` and `errors` properties before saving
        const { isValid, errors, ...outcomeToSave } = item;
        return outcomeToSave as LearningOutcome;
    });
    if (validOutcomes.length > 0) {
        await addLearningOutcomes(validOutcomes);
        console.log(`${validOutcomes.length} öğrenim çıktısı başarıyla kaydedildi.`);
    } else {
        console.log("Kaydedilecek geçerli öğrenim çıktısı bulunamadı.");
    }
  }

  private logImport(logData: {
    fileName: string;
    analysisDuration: number;
    totalRecords: number;
    erroneousRecords: number;
    successfulRecords: number;
    importType: "konu-soru" | "meb-soru";
    error?: string;
  }): void {
    console.log("Import Log:", logData);
    // In a real application, this would save to a dedicated log file or database
  }
}
