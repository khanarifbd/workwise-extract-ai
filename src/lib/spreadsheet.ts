// Reading an uploaded spreadsheet (.xlsx or .csv) as rows of text cells.

import { parseCsv } from './subJobImport';

export const isSpreadsheetFile = (file: { name: string; type?: string }) => {
  const name = file.name.toLowerCase();
  return name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')
    || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    || file.type === 'application/vnd.ms-excel' || file.type === 'text/csv';
};

/** Rows of the first sheet that holds anything. */
export const readSpreadsheetRows = async (file: File): Promise<string[][]> => {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv')) return parseCsv(await file.text());
  if (name.endsWith('.xls')) {
    throw new Error(`${file.name} is an old-style .xls file. Open it in Excel, choose Save As > Excel Workbook (.xlsx) and upload that.`);
  }
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error(`${file.name} could not be opened as an Excel workbook. Save it again as .xlsx and upload that.`);
  }
  const sheet = workbook.worksheets.find((ws) => ws.actualRowCount > 0);
  if (!sheet) return [];
  const rows: string[][] = [];
  for (let r = 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const cells: string[] = [];
    for (let c = 1; c <= sheet.columnCount; c++) cells.push(String(row.getCell(c).text ?? '').trim());
    rows.push(cells);
  }
  return rows;
};

/** The rows as plain text, one line per row, cells separated by tabs. */
export const rowsToText = (rows: string[][]) =>
  rows.filter((r) => r.some(Boolean)).map((r) => r.join('\t')).join('\n');
