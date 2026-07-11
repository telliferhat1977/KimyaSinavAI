// ImportPreviewService.ts
export class ImportPreviewService {
  constructor() {}

  generatePreview(data: any[]): any {
    console.log("Generating import preview");

    const totalRecords = data.length;
    const successfulRecords = data.filter(item => item.isValid).length;
    const erroneousRecords = data.filter(item => !item.isValid).length;

    const uniqueUnits = new Set<string>();
    const uniqueScenarios = new Set<number>();
    const uniqueLearningOutcomeCodes = new Set<string>();

    data.filter(item => item.isValid).forEach(item => {
      if (item.unit) uniqueUnits.add(item.unit);
      if (item.scenarioNumber !== null && item.scenarioNumber !== undefined) uniqueScenarios.add(item.scenarioNumber);
      if (item.learningOutcomeCode) uniqueLearningOutcomeCodes.add(item.learningOutcomeCode);
    });

    return {
      totalRecords,
      successfulRecords,
      erroneousRecords,
      totalUnits: uniqueUnits.size,
      totalScenarios: uniqueScenarios.size,
      totalLearningOutcomes: uniqueLearningOutcomeCodes.size,
      // Optionally, include a sample of valid and invalid data for detailed preview
      sampleValidData: data.filter(item => item.isValid).slice(0, 5),
      sampleInvalidData: data.filter(item => !item.isValid).slice(0, 5),
      fullData: data,
    };
  }
}
