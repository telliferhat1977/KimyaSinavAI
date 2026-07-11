"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
var excelInspector_1 = require("./services/excelInspector");
var fs = require("fs");
var path = require("path");
var excelFilePath = 'C:\\Users\\FERHAT\\MaarifAsistani\\sample-data\\Kimya Ortaöğretim (1).xlsx';
var outputDir = path.join(__dirname, '..', 'reports');
if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}
var inspectorReport = (0, excelInspector_1.inspectExcel)(excelFilePath);
// Save JSON report
var jsonReportPath = path.join(outputDir, 'inspector-report.json');
fs.writeFileSync(jsonReportPath, JSON.stringify(inspectorReport, null, 4));
console.log("JSON report saved to: ".concat(jsonReportPath));
// Generate and save HTML report
var htmlReport = (0, excelInspector_1.generateHtmlReport)(inspectorReport);
var htmlReportPath = path.join(outputDir, 'inspector-report.html');
fs.writeFileSync(htmlReportPath, htmlReport);
console.log("HTML report saved to: ".concat(htmlReportPath));
console.log("Excel inspection complete.");
