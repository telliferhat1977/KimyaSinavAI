// ImportValidationService.ts
export class ImportValidationService {
  constructor() {}

  validate(data: any, importType: "konu-soru" | "meb-soru", seenOutcomes?: Set<string>): string[] {
    const errors: string[] = [];

    if (importType === "konu-soru") {
      // Validate required fields
      if (data.grade === undefined || data.grade === null) errors.push("Eksik veya geçersiz 'grade'.");
      if (!data.schoolType) errors.push("Eksik 'schoolType'.");
      if (!data.unit) errors.push("Eksik 'unit'.");
      if (!data.learningOutcomeCode) errors.push("Eksik 'learningOutcomeCode'.");
      if (!data.learningOutcomeText) errors.push("Eksik 'learningOutcomeText'.");
      // examNumber and scenarioNumber can be null, so check if they are explicitly undefined but not null
      if (data.examNumber === undefined) errors.push("Eksik 'examNumber'.");
      if (data.scenarioNumber === undefined) errors.push("Eksik 'scenarioNumber'.");

      // Check for duplicate learning outcomes
      if (seenOutcomes && data.learningOutcomeCode) {
        const uniqueKey = `${data.grade}-${data.schoolType}-${data.unit}-${data.learningOutcomeCode}`;
        if (seenOutcomes.has(uniqueKey)) {
          errors.push(`Tekrar eden kazanım kodu tespit edildi: ${data.learningOutcomeCode}.`);
        } else {
          seenOutcomes.add(uniqueKey);
        }
      }
    } else if (importType === "meb-soru") {
      // Example validation for MEB Örnek Soruları
      if (!data.questionNumber) {
        errors.push("Boş soru numarası.");
      }
      if (!data.learningOutcome) {
        errors.push("Eksik öğrenme çıktısı.");
      }
    }

    return errors;
  }
}
