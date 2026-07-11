/**
 * Learning Outcome Service
 *
 * Learning Outcome veritabanına kaydeder.
 */

import type { LearningOutcome } from "../types";
import { saveLearningOutcome } from "./learningOutcomeDatabase";

export type SaveLearningOutcomeResult = {
  success: boolean;
  outcome: LearningOutcome;
  duplicate: boolean;
  message: string;
};

/**
 * Yeni öğrenim çıktılarını kaydet.
 */
export async function addLearningOutcomes(outcomes: LearningOutcome[]): Promise<SaveLearningOutcomeResult[]> {
  const results: SaveLearningOutcomeResult[] = [];
  // For now, we are saving all outcomes. Duplicate check is handled in validation phase.
  // If ID-based update is needed, LearningOutcome type should include an ID.
  for (const outcome of outcomes) {
    saveLearningOutcome(outcome);
    results.push({
      success: true,
      outcome,
      duplicate: false, // Assumed false, as duplicates are caught in validation
      message: "Öğrenim çıktısı başarıyla eklendi.",
    });
  }
  return results;
}
