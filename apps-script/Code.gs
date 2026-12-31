/**
 * SurajSheet Blank-only Autofill companion for Google Sheets.
 * Add this file and Sidebar.html to Extensions → Apps Script in a spreadsheet.
 */
const SURAJSHEET_FILL_VALUE_KEY = 'SURAJSHEET_BLANK_FILL_VALUE';
const SURAJSHEET_MAX_CELLS_PER_RUN = 1000;
const SURAJSHEET_MAX_VALUE_LENGTH = 500;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('SurajSheet')
    .addItem('Blank-only Autofill', 'surajSheetShowBlankFillSidebar')
    .addToUi();
}

function surajSheetShowBlankFillSidebar() {
  const html = HtmlService.createHtmlOutputFromFile('Sidebar')
    .setTitle('SurajSheet Blank-only Autofill');
  SpreadsheetApp.getUi().showSidebar(html);
}

function surajSheetGetFillValue() {
  const saved = PropertiesService.getDocumentProperties().getProperty(SURAJSHEET_FILL_VALUE_KEY);
  return saved === null ? '0' : saved;
}

function surajSheetSaveFillValue(value) {
  const normalized = surajSheetNormalizeFillValue_(value);
  PropertiesService.getDocumentProperties().setProperty(SURAJSHEET_FILL_VALUE_KEY, normalized);
  return normalized;
}

function surajSheetFillSelectedBlanks(value) {
  const fillValue = surajSheetSaveFillValue(value);
  const selected = SpreadsheetApp.getActiveRange();
  if (!selected) throw new Error('Select a cell or range in the sheet first.');

  const rowCount = selected.getNumRows();
  const colCount = selected.getNumColumns();
  if (!rowCount || !colCount) throw new Error('The current selection is empty.');
  if (rowCount * colCount > SURAJSHEET_MAX_CELLS_PER_RUN) {
    throw new Error(`Select up to ${SURAJSHEET_MAX_CELLS_PER_RUN.toLocaleString()} cells per run.`);
  }

  const values = selected.getValues();
  const formulas = selected.getFormulas();
  const mergedMask = surajSheetGetMergedMask_(selected, rowCount, colCount);
  const sheet = selected.getSheet();
  const top = selected.getRow();
  const left = selected.getColumn();
  let filled = 0;
  let skipped = 0;
  let failed = 0;

  // Group only adjacent blank cells. Existing values and formulas are never
  // included in a write range, so their contents remain outside our write set.
  for (let r = 0; r < rowCount; r++) {
    let c = 0;
    while (c < colCount) {
      if (!surajSheetIsBlankCell_(values[r][c], formulas[r][c], mergedMask[r][c])) {
        skipped++;
        c++;
        continue;
      }

      const start = c;
      while (c < colCount && surajSheetIsBlankCell_(values[r][c], formulas[r][c], mergedMask[r][c])) c++;
      const runLength = c - start;
      const run = sheet.getRange(top + r, left + start, 1, runLength);

      // Recheck immediately before writing in case the range changed during the scan.
      const latestValues = run.getValues()[0];
      const latestFormulas = run.getFormulas()[0];
      const latestMerged = surajSheetGetMergedMask_(run, 1, runLength)[0];
      let offset = 0;
      while (offset < runLength) {
        if (!surajSheetIsBlankCell_(latestValues[offset], latestFormulas[offset], latestMerged[offset])) {
          skipped++;
          offset++;
          continue;
        }
        const blankStart = offset;
        while (
          offset < runLength &&
          surajSheetIsBlankCell_(latestValues[offset], latestFormulas[offset], latestMerged[offset])
        ) offset++;
        const blankCount = offset - blankStart;
        try {
          sheet.getRange(top + r, left + start + blankStart, 1, blankCount)
            .setValues([Array(blankCount).fill(surajSheetGetTypedFillValue_(fillValue))]);
          filled += blankCount;
        } catch (error) {
          failed += blankCount;
        }
      }
    }
  }

  return { ok: true, filled, skipped, failed, value: fillValue };
}

function surajSheetNormalizeFillValue_(value) {
  if (value === null || value === undefined) throw new Error('Enter a value to fill.');
  const normalized = String(value);
  if (!normalized.length) throw new Error('Fill value cannot be empty.');
  if (normalized.length > SURAJSHEET_MAX_VALUE_LENGTH) {
    throw new Error(`Use a value up to ${SURAJSHEET_MAX_VALUE_LENGTH} characters.`);
  }
  if (/^\s*=/.test(normalized)) {
    throw new Error('Formula values are disabled. Enter a plain value only.');
  }
  return normalized;
}

function surajSheetGetTypedFillValue_(value) {
  // Treat ordinary numeric input (including 0) as a number, while preserving
  // identifiers such as 001 and all other user-entered values as text.
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return value;
}

function surajSheetIsBlankCell_(value, formula, isMerged) {
  return value === '' && !formula && !isMerged;
}

function surajSheetGetMergedMask_(range, rowCount, colCount) {
  const mask = Array.from({ length: rowCount }, () => Array(colCount).fill(false));
  const selectedTop = range.getRow();
  const selectedLeft = range.getColumn();
  const selectedBottom = selectedTop + rowCount - 1;
  const selectedRight = selectedLeft + colCount - 1;

  for (const merged of range.getMergedRanges()) {
    const top = Math.max(selectedTop, merged.getRow());
    const left = Math.max(selectedLeft, merged.getColumn());
    const bottom = Math.min(selectedBottom, merged.getRow() + merged.getNumRows() - 1);
    const right = Math.min(selectedRight, merged.getColumn() + merged.getNumColumns() - 1);
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) mask[row - selectedTop][col - selectedLeft] = true;
    }
  }
  return mask;
}
