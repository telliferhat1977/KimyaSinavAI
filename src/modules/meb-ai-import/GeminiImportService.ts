
// GeminiImportService.ts

import { LLMService } from "../../services/llm/llmService";

export class GeminiImportService {
  private llmService: LLMService;

  constructor() {
    this.llmService = LLMService.getInstance();
  }

  async analyzeFile(markdownContent: string, promptContent: string): Promise<any> {
    const fullPrompt = `${promptContent}\n\nMetin:\n${markdownContent}`;

    try {
      const geminiResponse = await this.llmService.generateContent(fullPrompt);
      
      console.log("===== GEMINI RAW RESPONSE START =====");
      console.log(geminiResponse);
      console.log("===== GEMINI RAW RESPONSE END =====");

      // Return the raw response and stop.
      return geminiResponse;

    } catch (error: any) {
      console.error("Error during Gemini analysis:", error);
      throw error;
    }
  }
}
