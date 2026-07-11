
import { inspectExcel, generateHtmlReport } from './services/excelInspector';
import * as fs from 'fs';
import * as path from 'path';

const excelFilePath = 'C:\\Users\\FERHAT\\MaarifAsistani\\sample-data\\Kimya Ortaöğretim (1).xlsx';
const outputDir = path.join(__dirname, '..', 'reports');

if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

const inspectorReport = inspectExcel(excelFilePath);

// Save JSON report
const jsonReportPath = path.join(outputDir, 'inspector-report.json');
fs.writeFileSync(jsonReportPath, JSON.stringify(inspectorReport, null, 4));
console.log(`JSON report saved to: ${jsonReportPath}`);

// Generate and save HTML report
const htmlReport = generateHtmlReport(inspectorReport);
const htmlReportPath = path.join(outputDir, 'inspector-report.html');
fs.writeFileSync(htmlReportPath, htmlReport);
console.log(`HTML report saved to: ${htmlReportPath}`);

console.log("Excel inspection complete.");
