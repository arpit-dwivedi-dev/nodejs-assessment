'use strict';

const fs = require('node:fs');
const { parse } = require('csv-parse');
const ExcelJS = require('exceljs');

//  Streams the CSV one row at a time.
async function* readCsv(filePath) {
  yield* fs.createReadStream(filePath).pipe(parse({ columns: true, bom: true, trim: true, skip_empty_lines: true }));
}

// Excel cells can be objects (rich text, links, formulas); get the plain value.
function cellValue(value) {
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    if (value.richText) return value.richText.map((part) => part.text).join('');
    return value.result ?? value.text ?? null;
  }
  return value;
}

//  Reads the first sheet of the Excel file.
async function* readXlsx(filePath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = workbook.worksheets[0];
  // ExcelJS row arrays are 1-based; preserve that indexing for headers and values.
  const header = sheet.getRow(1).values.map((h) => String(cellValue(h) ?? '').trim());
  for (let i = 2; i <= sheet.rowCount; i++) {
    const values = sheet.getRow(i).values;
    if (!values.length) continue;
    const row = {};
    header.forEach((key, col) => {
      if (key) row[key] = cellValue(values[col]);
    });
    yield row;
  }
}

// Returns rows as { header: value } for either file type.
function readRows(filePath, fileType) {
  return fileType === 'xlsx' ? readXlsx(filePath) : readCsv(filePath);
}

module.exports = { readRows };
