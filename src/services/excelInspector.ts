
import * as XLSX from 'xlsx';

interface CellInfo {
    address: string;
    value: any;
    type: string;
    isEmpty: boolean;
    isMerged: boolean;
    formattedValue?: string;
}

interface MergedRange {
    s: { r: number; c: number; }; // start: row, col
    e: { r: number; c: number; }; // end: row, col
}

interface WorksheetReport {
    name: string;
    totalRows: number;
    totalColumns: number;
    hiddenRows: number[]; // Not directly supported by xlsx, will be an empty array for now
    hiddenColumns: number[]; // Not directly supported by xlsx, will be an empty array for now
    mergedRanges: MergedRange[];
    first30RowsPreview: CellInfo[][];
    allColumnLetters: string[];
    allCellsDetails: { [address: string]: CellInfo };
    detectedHeaderRows: number[];
    learningOutcomeCodeLocations: string[];
    unitRows: number[];
    scenarioColumns: string[];
    examColumns: string[];
}

interface InspectorReport {
    fileName: string;
    worksheets: WorksheetReport[];
    parserRecommendation: ParserRecommendation;
}

interface ParserRecommendation {
    headerRow: number | null;
    sectionUnitRows: number[];
    learningOutcomeRecordsRows: number[];
    columnMappings: { [key: string]: string | null };
    potentialParsingRisks: string[];
}

function getColumnLetter(colIndex: number): string {
    let dividend = colIndex + 1;
    let columnName = '';
    let modulo;

    while (dividend > 0) {
        modulo = (dividend - 1) % 26;
        columnName = String.fromCharCode(65 + modulo) + columnName;
        dividend = Math.floor((dividend - modulo) / 26);
    }
    return columnName;
}

function getColumnIndex(columnLetter: string): number {
    let col = 0;
    for (let i = 0; i < columnLetter.length; i++) {
        col = col * 26 + (columnLetter.charCodeAt(i) - ('A'.charCodeAt(0) - 1));
    }
    return col - 1;
}

export function inspectExcel(filePath: string): InspectorReport {
    const workbook = XLSX.readFile(filePath);
    const inspectorReport: InspectorReport = {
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

    workbook.SheetNames.forEach(sheetName => {
        const worksheet = workbook.Sheets[sheetName];
        const range = XLSX.utils.decode_range(worksheet['!ref'] || "A1:A1");

        const totalRows = range.e.r + 1;
        const totalColumns = range.e.c + 1;

        const allColumnLetters: string[] = [];
        for (let c = 0; c < totalColumns; c++) {
            allColumnLetters.push(getColumnLetter(c));
        }

        const mergedRanges: MergedRange[] = worksheet['!merges'] || [];
        const allCellsDetails: { [address: string]: CellInfo } = {};
        const first30RowsPreview: CellInfo[][] = [];

        const learningOutcomeCodeLocations: string[] = [];
        const learningOutcomeRegex = /KİM\.\d+\.\d+\.\d+/;

        // Heuristics for header, unit rows, scenario/exam columns
        const detectedHeaderRows: number[] = [];
        const unitRows: number[] = [];
        const scenarioColumns: string[] = [];
        const examColumns: string[] = [];

        // Analyze up to 30 rows for initial heuristics and preview
        for (let r = 0; r < Math.min(totalRows, 30); r++) {
            const rowCells: CellInfo[] = [];
            let rowIsEmpty = true;
            let headerCandidateScore = 0;
            let unitCandidate = false;

            for (let c = 0; c < totalColumns; c++) {
                const cellAddress = XLSX.utils.encode_cell({ r, c });
                const cell = worksheet[cellAddress];
                const isMerged = mergedRanges.some(m =>
                    r >= m.s.r && r <= m.e.r &&
                    c >= m.s.c && c <= m.e.c
                );

                const cellInfo: CellInfo = {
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
                        const cellValueUpper = String(cellInfo.value).toUpperCase();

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
        }

        // If no header detected, assume the first non-empty row after unit rows (if any) or simply the first non-empty row as header.
        if (detectedHeaderRows.length === 0) {
            for (let r = 0; r < totalRows; r++) {
                let rowHasContent = false;
                for (let c = 0; c < totalColumns; c++) {
                    const cellAddress = XLSX.utils.encode_cell({ r, c });
                    const cell = worksheet[cellAddress];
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
            totalRows,
            totalColumns,
            hiddenRows: [], // Not supported by xlsx, leaving empty
            hiddenColumns: [], // Not supported by xlsx, leaving empty
            mergedRanges,
            first30RowsPreview,
            allColumnLetters,
            allCellsDetails,
            detectedHeaderRows,
            learningOutcomeCodeLocations,
            unitRows,
            scenarioColumns,
            examColumns,
        });
    });

    // Populate parser recommendation based on inspection
    if (inspectorReport.worksheets.length > 0) {
        const firstSheet = inspectorReport.worksheets[0]; // Focus on the first sheet for general recommendation
        if (firstSheet.detectedHeaderRows.length > 0) {
            inspectorReport.parserRecommendation.headerRow = firstSheet.detectedHeaderRows[0];
        } else {
            // Fallback: If no strong header detected, suggest the first non-empty row
            for (let r = 0; r < firstSheet.totalRows; r++) {
                let rowIsEmpty = true;
                for (let c = 0; c < firstSheet.totalColumns; c++) {
                    const cellAddress = XLSX.utils.encode_cell({ r, c });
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
        const headerRowIndex = inspectorReport.parserRecommendation.headerRow ? inspectorReport.parserRecommendation.headerRow - 1 : -1;
        const sectionUnitRowIndexes = new Set(inspectorReport.parserRecommendation.sectionUnitRows.map(r => r - 1));

        firstSheet.learningOutcomeCodeLocations.forEach(address => {
            const cellRef = XLSX.utils.decode_cell(address);
            if (cellRef.r !== headerRowIndex && !sectionUnitRowIndexes.has(cellRef.r)) {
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
            const headerRowIndex = inspectorReport.parserRecommendation.headerRow - 1;
            const headerCells = firstSheet.first30RowsPreview[headerRowIndex];
            if (headerCells) {
                headerCells.forEach((cell, colIndex) => {
                    if (cell && cell.value) {
                        const key = String(cell.value).trim();
                        // Basic mapping for known columns
                        if (key.includes('Kazanım') || key.includes('Öğrenim Çıktısı')) {
                            inspectorReport.parserRecommendation.columnMappings['learningOutcomeCode'] = getColumnLetter(colIndex);
                        } else if (key.includes('Ünite')) {
                            inspectorReport.parserRecommendation.columnMappings['unit'] = getColumnLetter(colIndex);
                        } else if (key.includes('Senaryo')) {
                            inspectorReport.parserRecommendation.columnMappings['scenario'] = getColumnLetter(colIndex);
                        } else if (key.includes('1. Yazılı')) {
                            inspectorReport.parserRecommendation.columnMappings['exam1'] = getColumnLetter(colIndex);
                        } else if (key.includes('2. Yazılı')) {
                            inspectorReport.parserRecommendation.columnMappings['exam2'] = getColumnLetter(colIndex);
                        } else {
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
function generateHtmlPreview(sheetName: string, previewData: CellInfo[][]): string {
    let html = `<h3>Worksheet: ${sheetName} - First 30 Rows Preview</h3>`;
    html += '<table border="1" style="border-collapse: collapse; white-space: nowrap;">';
    
    // Generate column headers (A, B, C...)
    if (previewData.length > 0) {
        html += '<thead><tr><th></th>'; // Empty corner cell
        for (let c = 0; c < previewData[0].length; c++) {
            html += `<th>${getColumnLetter(c)}</th>`;
        }
        html += '</tr></thead>';
    }

    html += '<tbody>';
    previewData.forEach((row, rIdx) => {
        html += `<tr><th>${rIdx + 1}</th>`; // Row number header
        row.forEach(cell => {
            let style = '';
            if (cell.isMerged) {
                style += 'background-color: #f0f0f0;'; // Light grey for merged cells
            }
            if (cell.isEmpty) {
                style += 'color: #ccc;'; // Lighter text for empty cells
            }
            html += `<td style="${style}" title="Address: ${cell.address}, Type: ${cell.type}, Merged: ${cell.isMerged}">${cell.formattedValue !== undefined ? cell.formattedValue : '&nbsp;'}</td>`;
        });
        html += '</tr>';
    });
    html += '</tbody></table>';
    return html;
}

// Function to generate the full HTML report
export function generateHtmlReport(report: InspectorReport): string {
    let html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Excel Inspector Report - ${report.fileName}</title>
    <style>
        body { font-family: sans-serif; line-height: 1.6; margin: 20px; }
        h1, h2, h3 { color: #333; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; vertical-align: top; }
        th { background-color: #f2f2f2; }
        .merged { background-color: #e0e0e0; }
        .empty { color: #999; }
        pre { background-color: #f4f4f4; padding: 10px; border: 1px solid #ddd; overflow-x: auto; }
        .risk { color: red; font-weight: bold; }
    </style>
</head>
<body>
    <h1>Excel Inspector Report for: ${report.fileName}</h1>

    <h2>Parser Recommendation</h2>
    <p>This section provides recommendations based on the inspection for potential parsing logic.</p>
    <ul>
        <li><strong>Suggested Header Row:</strong> Row ${report.parserRecommendation.headerRow || 'N/A'}</li>
        <li><strong>Suggested Section/Unit Rows:</strong> ${report.parserRecommendation.sectionUnitRows.length > 0 ? report.parserRecommendation.sectionUnitRows.join(', ') : 'None detected'}</li>
        <li><strong>Suggested Learning Outcome Record Rows:</strong> ${report.parserRecommendation.learningOutcomeRecordsRows.length > 0 ? report.parserRecommendation.learningOutcomeRecordsRows.join(', ') : 'None detected'}</li>
        <li><strong>Column Mappings:</strong>
            <ul>
                ${Object.entries(report.parserRecommendation.columnMappings).map(([key, value]) => `<li>${key}: ${value}</li>`).join('')}
            </ul>
        </li>
        <li><strong>Potential Parsing Risks:</strong>
            <ul>
                ${report.parserRecommendation.potentialParsingRisks.length > 0 ? report.parserRecommendation.potentialParsingRisks.map(risk => `<li class="risk">${risk}</li>`).join('') : 'None identified'}
            </ul>
        </li>
    </ul>

    <hr>

    <h2>Worksheet Details</h2>
`;

    report.worksheets.forEach(sheet => {
        html += `
        <h3>Worksheet: ${sheet.name}</h3>
        <ul>
            <li><strong>Total Rows:</strong> ${sheet.totalRows}</li>
            <li><strong>Total Columns:</strong> ${sheet.totalColumns}</li>
            <li><strong>All Column Letters:</strong> ${sheet.allColumnLetters.join(", ")}</li>
            <li><strong>Detected Header Rows (based on heuristics):</strong> ${sheet.detectedHeaderRows.length > 0 ? sheet.detectedHeaderRows.join(", ") : "None detected"}</li>
            <li><strong>Unit Rows (based on heuristics):</strong> ${sheet.unitRows.length > 0 ? sheet.unitRows.join(", ") : "None detected"}</li>
            <li><strong>Scenario Columns:</strong> ${sheet.scenarioColumns.length > 0 ? sheet.scenarioColumns.join(", ") : "None detected"}</li>
            <li><strong>Exam Columns:</strong> ${sheet.examColumns.length > 0 ? sheet.examColumns.join(", ") : "None detected"}</li>
            <li><strong>Merged Ranges:</strong>
                <ul>
                    ${sheet.mergedRanges.length > 0 ? sheet.mergedRanges.map(mr => `<li>${XLSX.utils.encode_range(mr)}</li>`).join("") : "<li>None</li>"}
                </ul>
            </li>
            <li><strong>Learning Outcome Code Locations:</strong> ${sheet.learningOutcomeCodeLocations.length > 0 ? sheet.learningOutcomeCodeLocations.join(", ") : "None detected"}</li>
        </ul>
        
        <h4>All Cells Details (First 30 Rows - for full details, see JSON report)</h4>
        <p>Showing details for the first 30 rows. Each cell provides Address, Value, Type, Empty status, and Merged status on hover.</p>
        ${generateHtmlPreview(sheet.name, sheet.first30RowsPreview)}

        <h4>Full Cell Details (JSON format - up to 100 cells for brevity)</h4>
        <pre>${JSON.stringify(Object.fromEntries(Object.entries(sheet.allCellsDetails).slice(0, 100)), null, 2)}</pre>
        <hr>
        `;
    });

    html += `
    </body>
    </html>`;
    return html;
}
