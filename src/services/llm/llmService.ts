import type {QuestionDTO, ClassificationResult} from '../../types';
import { GeminiProvider } from "./GeminiProvider";
import { OpenAI } from "openai";

/* ============================================
   Interface
   ============================================ */
export interface ILLMService {
  classifyQuestion(question: QuestionDTO): Promise<ClassificationResult>;
  generateContent(prompt: string): Promise<string>;
  getActiveProviderInfo(): { provider: string; model: string };
}

/* ============================================
   Mock Provider
   ============================================ */
export class MockLLMService implements ILLMService {
  async classifyQuestion(question: QuestionDTO): Promise<ClassificationResult> {
    // Mock: soru metnine göre rastgele kazanım ve zorluk seviyesi
    const mockLearningOutcomes = [
      {code: 'KB.9.1', text: 'Kimyasal tepkimelerde kütle etkisi'},
      {code: 'KB.9.2', text: 'Asit-baz tepkimeleri'},
      {code: 'KB.10.1', text: 'Gaz kanunları ve Kişisel Bağıntı'},
      {code: 'KB.10.2', text: 'Atom yapısı ve periyodik sistem'},
      {code: 'KB.11.1', text: 'Termokimya ve enerji değişimleri'},
      {code: 'KB.11.2', text: 'Kimya ve equilibrium'},
    ];

    const mockBloomLevels = [
      'hatirlama',
      'anlama',
      'uygulama',
      'analiz',
      'degerlendirme',
      'yaratma',
    ];

    const difficultyRoll = Math.random();
    const difficulty: 'Kolay' | 'Orta' | 'Zor' =
      difficultyRoll < 0.33 ? 'Kolay' : difficultyRoll < 0.66 ? 'Orta' : 'Zor';

    const lo = mockLearningOutcomes[Math.floor(Math.random() * mockLearningOutcomes.length)];
    const bloom = mockBloomLevels[Math.floor(Math.random() * mockBloomLevels.length)];
    const confidence = 0.75 + Math.random() * 0.24; // 0.75 - 0.99

    console.log(`[AI] Provider: Mock, Model: Mock, Duration: N/A, Status: Success`);

    return {
      questionId: question.id,
      questionNumber: question.questionNumber,
      learningOutcomeCode: lo.code,
      learningOutcomeText: lo.text,
      confidence: Math.round(confidence * 100) / 100,
      difficulty,
      bloomLevel: bloom,
      estimatedMinutes: Math.floor(Math.random() * 10) + 3,
      reason: `Soru metni analiz edildi. ${lo.text} kazanımıyla ilişkilendirildi.`,
      reviewRequired: confidence < 0.8,
    };
  }

  async generateContent(prompt: string): Promise<string> {
    console.log(`[AI] Mock Provider generating content for prompt: ${prompt.substring(0, 50)}...`);
    return `Mock response for: ${prompt.substring(0, 100)}...`;
  }

  getActiveProviderInfo(): { provider: string; model: string } {
    return { provider: "Mock", model: "Mock" };
  }
}

/* ============================================
   OpenAI Provider
   ============================================ */
export class OpenAILLMService implements ILLMService {
  private openai: OpenAI | null = null;
  private model: string;
  private apiKey: string;

  constructor(apiKey: string, model: string = 'gpt-4o-mini') {
    this.apiKey = apiKey;
    this.model = model;
    this.initialize(apiKey);
  }

  public initialize(apiKey: string) {
    this.openai = new OpenAI({
      apiKey: apiKey,
      dangerouslyAllowBrowser: true,
    });
  }

  public getActiveProviderInfo(): { provider: string; model: string } {
    return { provider: "OpenAI", model: this.model };
  }

  async classifyQuestion(question: QuestionDTO): Promise<ClassificationResult> {
    if (!this.openai) {
      throw new Error("OpenAI service not initialized.");
    }
    const prompt = this.buildPrompt(question);

    const startTime = performance.now();
    console.log(`[AI] Request Started - Provider: OpenAI, Model: ${this.model}`);

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'system',
            content:
              'Sen bir kimya sınav soruları sınıflandırma asistanısın. ' +
              'Sadece JSON formatında cevap ver. Başka metin yazma.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.2,
        max_tokens: 300,
      });

      const content = response.choices?.[0]?.message?.content ?? '';
      const result = this.parseResponse(content, question.id);

      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      console.log(`[AI] Request Finished - Provider: OpenAI, Model: ${this.model}, Duration: ${duration} s, Status: Success`);
      return result;
    } catch (err) {
      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      const message = err instanceof Error ? err.message : 'OpenAI hatası';
      console.error(`[AI] Request Finished - Provider: OpenAI, Model: ${this.model}, Duration: ${duration} s, Status: Error: ${message}`);
      throw new Error(message);
    }
  }

  async generateContent(prompt: string): Promise<string> {
    if (!this.openai) {
      throw new Error("OpenAI service not initialized.");
    }
    const startTime = performance.now();
    console.log(`[AI] Request Started - Provider: OpenAI, Model: ${this.model} (generateContent)`);

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      });

      const content = response.choices?.[0]?.message?.content ?? '';
      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      console.log(`[AI] Request Finished - Provider: OpenAI, Model: ${this.model}, Duration: ${duration} s, Status: Success (generateContent)`);
      return content;
    } catch (err) {
      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      const message = err instanceof Error ? err.message : 'OpenAI hatası';
      console.error(`[AI] Request Finished - Provider: OpenAI, Model: ${this.model}, Duration: ${duration} s, Status: Error: ${message} (generateContent)`);
      throw new Error(message);
    }
  }

  async testConnection(): Promise<boolean> {
    if (!this.openai) {
      return false; // Not initialized, so connection cannot be tested.
    }
    try {
      await this.openai.models.list();
      return true;
    } catch (error) {
      console.error("OpenAI connection test failed:", error);
      return false;
    }
  }

  private buildPrompt(question: QuestionDTO): string {
    const choicesText = Object.entries(question.choices)
      .filter(([, v]) => v.trim())
      .map(([k, v]) => `${k}) ${v}`)
      .join('\n');

    return `\nAşağıdaki kimya sınav sorusunu MEB kazanımlarıyla eşleştir:\n\nSoru: ${question.questionText}\n\n${choicesText ? `Şıklar:\n${choicesText}\n` : ''}\n\nCevabı şu JSON formatta ver:\n{\n  \"learningOutcomeCode\": \"KB.9.1\",\n  \"learningOutcomeText\": \"Kazanım metni\",\n  \"confidence\": 0.95,\n  \"difficulty\": \"Kolay|Orta|Zor\",\n  \"bloomLevel\": \"hatirlama|anlama|uygulama|analiz|degerlendirme|yaratma\",\n  \"estimatedMinutes\": 6,\n  \"reason\": \"Kısa açıklama\"\n}\n`.trim();
  }

  private parseResponse(content: string, questionId: string): ClassificationResult {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('JSON bulunamadı');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        questionId,
        questionNumber: 0,
        learningOutcomeCode: String(parsed.learningOutcomeCode ?? ''),
        learningOutcomeText: String(parsed.learningOutcomeText ?? ''),
        confidence: Number(parsed.confidence ?? 0),
        difficulty: this.normalizeDifficulty(parsed.difficulty),
        bloomLevel: String(parsed.bloomLevel ?? ''),
        estimatedMinutes: Number(parsed.estimatedMinutes ?? 5),
        reason: String(parsed.reason ?? ''),
        reviewRequired: Number(parsed.confidence ?? 0) < 0.8,
      };
    } catch (err) {
      throw new Error(`JSON parse hatası: ${err instanceof Error ? err.message : 'Bilinmiyor'}`);
    }
  }

  private normalizeDifficulty(
    value: string | undefined,
  ): 'Kolay' | 'Orta' | 'Zor' {
    const v = String(value ?? '').toLowerCase();
    if (v.includes('kolay') || v.includes('easy') || v.includes('düşük')) return 'Kolay';
    if (v.includes('zor') || v.includes('hard') || v.includes('yüksek')) return 'Zor';
    return 'Orta';
  }
}

/* ============================================
   Gemini LLM Service (Wrapper for GeminiProvider)
   ============================================ */
export class GeminiLLMService implements ILLMService {
  private geminiProvider: GeminiProvider;
  private model: string;

  constructor(apiKey: string, model: string = 'gemini-2.5-pro', temperature: number = 0.3, maxOutputTokens: number = 2000, timeout: number = 30) {
    this.geminiProvider = new GeminiProvider();
    this.model = model;
    this.geminiProvider.initialize({
      apiKey,
      model,
      temperature,
      maxOutputTokens,
      timeout,
    });
  }

  public getActiveProviderInfo(): { provider: string; model: string } {
    return { provider: "Gemini", model: this.model };
  }

  async classifyQuestion(question: QuestionDTO): Promise<ClassificationResult> {
    const prompt = this.buildPrompt(question);

    const startTime = performance.now();
    console.log(`[AI] Request Started - Provider: Gemini, Model: ${this.model}`);

    try {
      const content = await this.geminiProvider.generateContent(prompt);
      const result = this.parseResponse(content, question.id);

      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      console.log(`[AI] Request Finished - Provider: Gemini, Model: ${this.model}, Duration: ${duration} s, Status: Success`);
      return result;
    } catch (err) {
      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      const message = err instanceof Error ? err.message : 'Gemini hatası';
      console.error(`[AI] Request Finished - Provider: Gemini, Model: ${this.model}, Duration: ${duration} s, Status: Error: ${message}`);
      throw new Error(message);
    }
  }

  async generateContent(prompt: string): Promise<string> {
    const startTime = performance.now();
    console.log(`[AI] Request Started - Provider: Gemini, Model: ${this.model} (generateContent)`);

    try {
      const content = await this.geminiProvider.generateContent(prompt);
      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      console.log(`[AI] Request Finished - Provider: Gemini, Model: ${this.model}, Duration: ${duration} s, Status: Success (generateContent)`);
      return content;
    } catch (err) {
      const endTime = performance.now();
      const duration = ((endTime - startTime) / 1000).toFixed(2);
      const message = err instanceof Error ? err.message : 'Gemini hatası';
      console.error(`[AI] Request Finished - Provider: Gemini, Model: ${this.model}, Duration: ${duration} s, Status: Error: ${message} (generateContent)`);
      throw new Error(message);
    }
  }

  async testConnection(apiKey: string, modelName: string): Promise<boolean> {
    return this.geminiProvider.testConnection(apiKey, modelName);
  }

  private buildPrompt(question: QuestionDTO): string {
    const choicesText = Object.entries(question.choices)
      .filter(([, v]) => v.trim())
      .map(([k, v]) => `${k}) ${v}`)
      .join('\n');

    return `\nAşağıdaki kimya sınav sorusunu MEB kazanımlarıyla eşleştir:\n\nSoru: ${question.questionText}\n\n${choicesText ? `Şıklar:\n${choicesText}\n` : ''}\n\nCevabı şu JSON formatta ver:\n{\n  \"learningOutcomeCode\": \"KB.9.1\",\n  \"learningOutcomeText\": \"Kazanım metni\",\n  \"confidence\": 0.95,\n  \"difficulty\": \"Kolay|Orta|Zor\",\n  \"bloomLevel\": \"hatirlama|anlama|uygulama|analiz|degerlendirme|yaratma\",\n  \"estimatedMinutes\": 6,\n  \"reason\": \"Kısa açıklama\"\n}\n`.trim();
  }

  private parseResponse(content: string, questionId: string): ClassificationResult {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('JSON bulunamadı');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        questionId,
        questionNumber: 0,
        learningOutcomeCode: String(parsed.learningOutcomeCode ?? ''),
        learningOutcomeText: String(parsed.learningOutcomeText ?? ''),
        confidence: Number(parsed.confidence ?? 0),
        difficulty: this.normalizeDifficulty(parsed.difficulty),
        bloomLevel: String(parsed.bloomLevel ?? ''),
        estimatedMinutes: Number(parsed.estimatedMinutes ?? 5),
        reason: String(parsed.reason ?? ''),
        reviewRequired: Number(parsed.confidence ?? 0) < 0.8,
      };
    } catch (err) {
      throw new Error(`JSON parse hatası: ${err instanceof Error ? err.message : 'Bilinmiyor'}`);
    }
  }

  private normalizeDifficulty(
    value: string | undefined,
  ): 'Kolay' | 'Orta' | 'Zor' {
    const v = String(value ?? '').toLowerCase();
    if (v.includes('kolay') || v.includes('easy') || v.includes('düşük')) return 'Kolay';
    if (v.includes('zor') || v.includes('hard') || v.includes('yüksek')) return 'Zor';
    return 'Orta';
  }
}

/* ============================================
   LLMService Factory
   ============================================ */
export class LLMService {
  private static instance: LLMService;
  private activeProvider: ILLMService;

  private constructor() {
    this.activeProvider = this.initializeActiveProvider();
  }

  public static getInstance(): LLMService {
    if (!LLMService.instance) {
      LLMService.instance = new LLMService();
    }
    return LLMService.instance;
  }

  private initializeActiveProvider(): ILLMService {
    const savedProvider = localStorage.getItem('maarif-ai-provider') as 'openai' | 'gemini' | null;
    const openaiApiKey = localStorage.getItem('maarif-openai-key') || '';
    const openaiModel = localStorage.getItem('maarif-openai-model') || 'gpt-5';
    const geminiApiKey = localStorage.getItem('maarif-gemini-key') || '';
    const geminiModel = localStorage.getItem('maarif-gemini-model') || 'gemini-2.5-pro';
    const temperature = parseFloat(localStorage.getItem('maarif-ai-temp') || '0.3');
    const maxTokens = parseInt(localStorage.getItem('maarif-ai-max') || '2000');
    const timeout = parseInt(localStorage.getItem('maarif-ai-timeout') || '30');

    console.log(`[AI] Initializing LLMService with provider: ${savedProvider}`);

    if (savedProvider === 'openai' && openaiApiKey) {
      return new OpenAILLMService(openaiApiKey, openaiModel);
    } else if (savedProvider === 'gemini' && geminiApiKey) {
      return new GeminiLLMService(geminiApiKey, geminiModel, temperature, maxTokens, timeout);
    } else {
      console.warn('[AI] No valid AI provider found in settings. Defaulting to MockLLMService.');
      return new MockLLMService();
    }
  }

  public switchAndInitializeProvider(): void {
    this.activeProvider = this.initializeActiveProvider();
  }

  public getActiveProviderInfo(): { provider: string; model: string } {
    return this.activeProvider.getActiveProviderInfo();
  }

  async classifyQuestion(question: QuestionDTO): Promise<ClassificationResult> {
    console.log(`[AI] AIManager: Selected Provider: ${this.activeProvider.getActiveProviderInfo().provider}, Selected Model: ${this.activeProvider.getActiveProviderInfo().model}`);
    return this.activeProvider.classifyQuestion(question);
  }

  async generateContent(prompt: string): Promise<string> {
    console.log(`[AI] AIManager: Selected Provider: ${this.activeProvider.getActiveProviderInfo().provider}, Selected Model: ${this.activeProvider.getActiveProviderInfo().model} (generateContent)`);
    return this.activeProvider.generateContent(prompt);
  }

  async testOpenAIConnection(apiKey: string): Promise<boolean> {
    const tempOpenAIProvider = new OpenAILLMService(apiKey);
    return tempOpenAIProvider.testConnection();
  }

  async testGeminiConnection(apiKey: string, modelName: string): Promise<boolean> {
    const tempGeminiProvider = new GeminiLLMService(apiKey, modelName);
    return tempGeminiProvider.testConnection(apiKey, modelName);
  }
}
