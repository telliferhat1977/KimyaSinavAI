// src/services/llm/GeminiProvider.ts

import { GoogleGenerativeAI } from "@google/generative-ai";

interface GeminiConfig {
  apiKey: string;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  timeout: number;
}

export class GeminiProvider {
  private genAI: GoogleGenerativeAI | null = null;
  private config: GeminiConfig | null = null;

  constructor() {}

  public initialize(config: GeminiConfig): void {
    this.config = config;
    this.genAI = new GoogleGenerativeAI(config.apiKey);
  }

  public async generateContent(prompt: string): Promise<string> {
    if (!this.genAI || !this.config) {
      throw new Error("GeminiProvider not initialized. Call initialize() first.");
    }

    const model = this.genAI.getGenerativeModel({ model: this.config.model });

    try {
      const result = await model.generateContent(prompt);
      const response = result.response;
      const text = response.text();
      return text;
    } catch (error) {
      console.error("Error calling Gemini API:", error);
      if (error instanceof Error && 'response' in error && typeof error.response === 'object' && error.response !== null && 'status' in error.response) {
        console.error("HTTP Status:", (error.response as any).status);
      }
      if (error instanceof Error && 'response' in error && typeof error.response === 'object' && error.response !== null && 'text' in error.response) {
        try {
          const errorResponseText = await (error.response as any).text();
          console.error("Response Body:", errorResponseText);
        } catch (parseError) {
          console.error("Error parsing response body:", parseError);
        }
      }
      throw error;
    }
  }

  public async testConnection(apiKey: string, modelName: string): Promise<boolean> {
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: modelName });
      const testPrompt = "ping";
      const result = await model.generateContent(testPrompt);
      const responseText = result.response.text();
      if (!responseText) {
        throw new Error("Empty response from Gemini during connection test.");
      }
      return true;
    } catch (error) {
      console.error("Gemini connection test failed:", error);
      if (error instanceof Error && "response" in error && typeof error.response === "object" && error.response !== null && "status" in error.response) {
        console.error("HTTP Status:", (error.response as any).status);
      }
      if (error instanceof Error && "response" in error && typeof error.response === "object" && error.response !== null && "text" in error.response) {
        try {
          const errorResponseText = await (error.response as any).text();
          console.error("Response Body:", errorResponseText);
        } catch (parseError) {
          console.error("Error parsing response body:", parseError);
        }
      }
      return false;
    }
  }
}