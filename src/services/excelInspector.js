"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspectExcel = inspectExcel;
exports.generateHtmlReport = generateHtmlReport;
var XLSX = require("xlsx");
function getColumnLetter(colIndex) {
    var dividend = colIndex + 1;
    var columnName = '';
    var modulo;
    while (dividend > 0) {
        modulo = (dividend - 1) % 26;
        columnName = String.fromCharCode(65 + modulo) + columnName;
        dividend = Math.floor((dividend - modulo) / 26);
    }
    return columnName;
}
function getColumnIndex(columnLetter) {
    var col = 0;
    for (var i = 0; i < columnLetter.length; i++) {
        col = col * 26 + (columnLetter.charCodeAt(i) - ('A'.charCodeAt(0) - 1));
    }
    return col - 1;
}
function inspectExcel(filePath) {
    var workbook = XLSX.readFile(filePath);
    var inspectorReport = {
        fileName: filePath.split(/[\\/]/).pop() || filePath,
        worksheets: [],
        parserRecommendation: {
            headerRow: null,
            sectionUnitRows: [],
            learningOutcomeRecordsRows: [],
            columnMappings: {},
            potentialParsingRisks: [],
        },
    };
    workbook.SheetNames.forEach(function (sheetName) {
        var worksheet = workbook.Sheets[sheetName];
        var range = XLSX.utils.decode_range(worksheet['!ref'] || "A1:A1");
        var totalRows = range.e.r + 1;
        var totalColumns = range.e.c + 1;
        var allColumnLetters = [];
        for (var c = 0; c < totalColumns; c++) {
            allColumnLetters.push(getColumnLetter(c));
        }
        var mergedRanges = worksheet['!merges'] || [];
        var allCellsDetails = {};
        var first30RowsPreview = [];
        var learningOutcomeCodeLocations = [];
        var learningOutcomeRegex = /KİM\.\d+\.\d+\.\d+/;
        // Heuristics for header, unit rows, scenario/exam columns
        var detectedHeaderRows = [];
        var unitRows = [];
        var scenarioColumns = [];
        var examColumns = [];
        var _loop_1 = function (r) {
            var rowCells = [];
            var rowIsEmpty = true;
            var headerCandidateScore = 0;
            var unitCandidate = false;
            var _loop_2 = function (c) {
                var cellAddress = XLSX.utils.encode_cell({ r: r, c: c });
                var cell = worksheet[cellAddress];
                var isMerged = mergedRanges.some(function (m) {
                    return r >= m.s.r && r <= m.e.r &&
                        c >= m.s.c && c <= m.e.c;
                });
                var cellInfo = {
                    address: cellAddress,
                    value: cell ? cell.v : undefined,
                    type: cell ? cell.t : 'z', // 'z' for blank
                    isEmpty: !cell || cell.v === undefined || cell.v === null || (typeof cell.v === 'string' && cell.v.trim() === ''),
                    isMerged: isMerged,
                    formattedValue: cell ? XLSX.utils.format_cell(cell) : undefined,
                };
                allCellsDetails[cellAddress] = cellInfo;
                rowCells.push(cellInfo);
                if (!cellInfo.isEmpty) {
                    rowIsEmpty = false;
                    if (cellInfo.type === 's' && typeof cellInfo.value === 'string') {
                        var cellValueUpper = String(cellInfo.value).toUpperCase();
                        // Header detection heuristic
                        if (r < 10) { // Consider first 10 rows for header detection
                            if (cellValueUpper.length > 2 && !/\d/.test(cellValueUpper)) { // Non-numeric, reasonable length
                                headerCandidateScore++;
                            }
                        }
                        // Unit row detection heuristic
                        if (cellValueUpper.includes('ÜNİTE') || cellValueUpper.includes('KONU') || cellValueUpper.includes('TEMA')) {
                            unitCandidate = true;
                        }
                        // Learning outcome code detection
                        if (learningOutcomeRegex.test(cellInfo.value)) {
                            learningOutcomeCodeLocations.push(cellInfo.address);
                        }
                        // Scenario and Exam column detection (based on header row values)
                        if (r === 0 || r === 1) { // Potentially check the first two rows for column headers
                            if (cellValueUpper.includes('SENARYO') && !scenarioColumns.includes(getColumnLetter(c))) {
                                scenarioColumns.push(getColumnLetter(c));
                            }
                            if ((cellValueUpper.includes('1. YAZILI') || cellValueUpper.includes('2. YAZILI')) && !examColumns.includes(getColumnLetter(c))) {
                                examColumns.push(getColumnLetter(c));
                            }
                        }
                    }
                }
            };
            for (var c = 0; c < totalColumns; c++) {
                _loop_2(c);
            }
            first30RowsPreview.push(rowCells);
            if (!rowIsEmpty && r < 10 && headerCandidateScore > (totalColumns / 3)) { // If more than 1/3 of columns have string values, it's a potential header
                if (!detectedHeaderRows.includes(r + 1)) {
                    detectedHeaderRows.push(r + 1);
                }
            }
            if (unitCandidate && !unitRows.includes(r + 1)) {
                unitRows.push(r + 1);
            }
        };
        // Analyze up to 30 rows for initial heuristics and preview
        for (var r = 0; r < Math.min(totalRows, 30); r++) {
            _loop_1(r);
        }
        // If no header detected, assume the first non-empty row after unit rows (if any) or simply the first non-empty row as header.
        if (detectedHeaderRows.length === 0) {
            for (var r = 0; r < totalRows; r++) {
                var rowHasContent = false;
                for (var c = 0; c < totalColumns; c++) {
                    var cellAddress = XLSX.utils.encode_cell({ r: r, c: c });
                    var cell = worksheet[cellAddress];
                    if (cell && cell.v !== undefined && cell.v !== null && (typeof cell.v !== 'string' || cell.v.trim() !== '')) {
                        rowHasContent = true;
                        break;
                    }
                }
                if (rowHasContent) {
                    detectedHeaderRows.push(r + 1);
                    break;
                }
            }
        }
        inspectorReport.worksheets.push({
            name: sheetName,
            totalRows: totalRows,
            totalColumns: totalColumns,
            hiddenRows: [], // Not supported by xlsx, leaving empty
            hiddenColumns: [], // Not supported by xlsx, leaving empty
            mergedRanges: mergedRanges,
            first30RowsPreview: first30RowsPreview,
            allColumnLetters: allColumnLetters,
            allCellsDetails: allCellsDetails,
            detectedHeaderRows: detectedHeaderRows,
            learningOutcomeCodeLocations: learningOutcomeCodeLocations,
            unitRows: unitRows,
            scenarioColumns: scenarioColumns,
            examColumns: examColumns,
        });
    });
    // Populate parser recommendation based on inspection
    if (inspectorReport.worksheets.length > 0) {
        var firstSheet = inspectorReport.worksheets[0]; // Focus on the first sheet for general recommendation
        if (firstSheet.detectedHeaderRows.length > 0) {
            inspectorReport.parserRecommendation.headerRow = firstSheet.detectedHeaderRows[0];
        }
        else {
            // Fallback: If no strong header detected, suggest the first non-empty row
            for (var r = 0; r < firstSheet.totalRows; r++) {
                var rowIsEmpty = true;
                for (var c = 0; c < firstSheet.totalColumns; c++) {
                    var cellAddress = XLSX.utils.encode_cell({ r: r, c: c });
                    if (firstSheet.allCellsDetails[cellAddress] && !firstSheet.allCellsDetails[cellAddress].isEmpty) {
                        rowIsEmpty = false;
                        break;
                    }
                }
                if (!rowIsEmpty) {
                    inspectorReport.parserRecommendation.headerRow = r + 1;
                    break;
                }
            }
        }
        inspectorReport.parserRecommendation.sectionUnitRows = firstSheet.unitRows;
        // Simple heuristic for learning outcome records rows: rows that contain a learning outcome code and are not header/unit rows.
        var headerRowIndex_1 = inspectorReport.parserRecommendation.headerRow ? inspectorReport.parserRecommendation.headerRow - 1 : -1;
        var sectionUnitRowIndexes_1 = new Set(inspectorReport.parserRecommendation.sectionUnitRows.map(function (r) { return r - 1; }));
        firstSheet.learningOutcomeCodeLocations.forEach(function (address) {
            var cellRef = XLSX.utils.decode_cell(address);
            if (cellRef.r !== headerRowIndex_1 && !sectionUnitRowIndexes_1.has(cellRef.r)) {
                if (!inspectorReport.parserRecommendation.learningOutcomeRecordsRows.includes(cellRef.r + 1)) {
                    inspectorReport.parserRecommendation.learningOutcomeRecordsRows.push(cellRef.r + 1);
                }
            }
        });
        // Potential parsing risks
        if (firstSheet.mergedRanges.length > 0) {
            inspectorReport.parserRecommendation.potentialParsingRisks.push("Merged cells present, which can complicate parsing and data extraction.");
        }
        if (firstSheet.detectedHeaderRows.length > 1) {
            inspectorReport.parserRecommendation.potentialParsingRisks.push("Multiple potential header rows detected, which may require careful selection.");
        }
        if (firstSheet.scenarioColumns.length > 0 || firstSheet.examColumns.length > 0) {
            inspectorReport.parserRecommendation.potentialParsingRisks.push("Specific 'Scenario' or 'Exam' columns detected, ensure these are handled correctly in parsing logic.");
        }
        // Placeholder for column mappings - this would need more context-specific logic
        // For now, it can be a simple mapping based on detected headers if any
        if (inspectorReport.parserRecommendation.headerRow !== null) {
            var headerRowIndex_2 = inspectorReport.parserRecommendation.headerRow - 1;
            var headerCells = firstSheet.first30RowsPreview[headerRowIndex_2];
            if (headerCells) {
                headerCells.forEach(function (cell, colIndex) {
                    if (cell && cell.value) {
                        var key = String(cell.value).trim();
                        // Basic mapping for known columns
                        if (key.includes('Kazanım') || key.includes('Öğrenim Çıktısı')) {
                            inspectorReport.parserRecommendation.columnMappings['learningOutcomeCode'] = getColumnLetter(colIndex);
                        }
                        else if (key.includes('Ünite')) {
                            inspectorReport.parserRecommendation.columnMappings['unit'] = getColumnLetter(colIndex);
                        }
                        else if (key.includes('Senaryo')) {
                            inspectorReport.parserRecommendation.columnMappings['scenario'] = getColumnLetter(colIndex);
                        }
                        else if (key.includes('1. Yazılı')) {
                            inspectorReport.parserRecommendation.columnMappings['exam1'] = getColumnLetter(colIndex);
                        }
                        else if (key.includes('2. Yazılı')) {
                            inspectorReport.parserRecommendation.columnMappings['exam2'] = getColumnLetter(colIndex);
                        }
                        else {
                            inspectorReport.parserRecommendation.columnMappings[key] = getColumnLetter(colIndex);
                        }
                    }
                });
            }
        }
    }
    return inspectorReport;
}
// Helper to generate HTML for the cell preview
function generateHtmlPreview(sheetName, previewData) {
    var html = "<h3>Worksheet: ".concat(sheetName, " - First 30 Rows Preview</h3>");
    html += '<table border="1" style="border-collapse: collapse; white-space: nowrap;">';
    // Generate column headers (A, B, C...)
    if (previewData.length > 0) {
        html += '<thead><tr><th></th>'; // Empty corner cell
        for (var c = 0; c < previewData[0].length; c++) {
            html += "<th>".concat(getColumnLetter(c), "</th>");
        }
        html += '</tr></thead>';
    }
    html += '<tbody>';
    previewData.forEach(function (row, rIdx) {
        html += "<tr><th>".concat(rIdx + 1, "</th>"); // Row number header
        row.forEach(function (cell) {
            var style = '';
            if (cell.isMerged) {
                style += 'background-color: #f0f0f0;'; // Light grey for merged cells
            }
            if (cell.isEmpty) {
                style += 'color: #ccc;'; // Lighter text for empty cells
            }
            html += "<td style=\"".concat(style, "\" title=\"Address: ").concat(cell.address, ", Type: ").concat(cell.type, ", Merged: ").concat(cell.isMerged, "\">").concat(cell.formattedValue !== undefined ? cell.formattedValue : '&nbsp;', "</td>");
        });
        html += '</tr>';
    });
    html += '</tbody></table>';
    return html;
}
// Function to generate the full HTML report
function generateHtmlReport(report) {
    var html = "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n    <meta charset=\"UTF-8\">\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n    <title>Excel Inspector Report - ".concat(report.fileName, "</title>\n    <style>\n        body { font-family: sans-serif; line-height: 1.6; margin: 20px; }\n        h1, h2, h3 { color: #333; }\n        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }\n        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; vertical-align: top; }\n        th { background-color: #f2f2f2; }\n        .merged { background-color: #e0e0e0; }\n        .empty { color: #999; }\n        pre { background-color: #f4f4f4; padding: 10px; border: 1px solid #ddd; overflow-x: auto; }\n        .risk { color: red; font-weight: bold; }\n    </style>\n</head>\n<body>\n    <h1>Excel Inspector Report for: ").concat(report.fileName, "</h1>\n\n    <h2>Parser Recommendation</h2>\n    <p>This section provides recommendations based on the inspection for potential parsing logic.</p>\n    <ul>\n        <li><strong>Suggested Header Row:</strong> Row ").concat(report.parserRecommendation.headerRow || 'N/A', "</li>\n        <li><strong>Suggested Section/Unit Rows:</strong> ").concat(report.parserRecommendation.sectionUnitRows.length > 0 ? report.parserRecommendation.sectionUnitRows.join(', ') : 'None detected', "</li>\n        <li><strong>Suggested Learning Outcome Record Rows:</strong> ").concat(report.parserRecommendation.learningOutcomeRecordsRows.length > 0 ? report.parserRecommendation.learningOutcomeRecordsRows.join(', ') : 'None detected', "</li>\n        <li><strong>Column Mappings:</strong>\n            <ul>\n                ").concat(Object.entries(report.parserRecommendation.columnMappings).map(function (_a) {
        var key = _a[0], value = _a[1];
        return "<li>".concat(key, ": ").concat(value, "</li>");
    }).join(''), "\n            </ul>\n        </li>\n        <li><strong>Potential Parsing Risks:</strong>\n            <ul>\n                ").concat(report.parserRecommendation.potentialParsingRisks.length > 0 ? report.parserRecommendation.potentialParsingRisks.map(function (risk) { return "<li class=\"risk\">".concat(risk, "</li>"); }).join('') : 'None identified', "\n            </ul>\n        </li>\n    </ul>\n\n    <hr>\n\n    <h2>Worksheet Details</h2>\n");
    report.worksheets.forEach(function (sheet) {
        html += "\n        <h3>Worksheet: ".concat(sheet.name, "</h3>\n        <ul>\n            <li><strong>Total Rows:</strong> ").concat(sheet.totalRows, "</li>\n            <li><strong>Total Columns:</strong> ").concat(sheet.totalColumns, "</li>\n            <li><strong>All Column Letters:</strong> ").concat(sheet.allColumnLetters.join(", "), "</li>\n            <li><strong>Detected Header Rows (based on heuristics):</strong> ").concat(sheet.detectedHeaderRows.length > 0 ? sheet.detectedHeaderRows.join(", ") : "None detected", "</li>\n            <li><strong>Unit Rows (based on heuristics):</strong> ").concat(sheet.unitRows.length > 0 ? sheet.unitRows.join(", ") : "None detected", "</li>\n            <li><strong>Scenario Columns:</strong> ").concat(sheet.scenarioColumns.length > 0 ? sheet.scenarioColumns.join(", ") : "None detected", "</li>\n            <li><strong>Exam Columns:</strong> ").concat(sheet.examColumns.length > 0 ? sheet.examColumns.join(", ") : "None detected", "</li>\n            <li><strong>Merged Ranges:</strong>\n                <ul>\n                    ").concat(sheet.mergedRanges.length > 0 ? sheet.mergedRanges.map(function (mr) { return "<li>".concat(XLSX.utils.encode_range(mr), "</li>"); }).join("") : "<li>None</li>", "\n                </ul>\n            </li>\n            <li><strong>Learning Outcome Code Locations:</strong> ").concat(sheet.learningOutcomeCodeLocations.length > 0 ? sheet.learningOutcomeCodeLocations.join(", ") : "None detected", "</li>\n        </ul>\n        \n        <h4>All Cells Details (First 30 Rows - for full details, see JSON report)</h4>\n        <p>Showing details for the first 30 rows. Each cell provides Address, Value, Type, Empty status, and Merged status on hover.</p>\n        ").concat(generateHtmlPreview(sheet.name, sheet.first30RowsPreview), "\n\n        <h4>Full Cell Details (JSON format - up to 100 cells for brevity)</h4>\n        <pre>").concat(JSON.stringify(Object.fromEntries(Object.entries(sheet.allCellsDetails).slice(0, 100)), null, 2), "</pre>\n        <hr>\n        ");
    });
    html += "\n    </body>\n    </html>";
    return html;
}
