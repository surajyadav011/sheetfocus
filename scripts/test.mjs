import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPath = path.resolve(__dirname, '../src/shared/config.js');
const code = fs.readFileSync(configPath, 'utf8');

const sandbox = { globalThis: {} };
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox, { filename: 'config.js' });

const C = sandbox.FocusCellConfig;
assert.ok(C, 'FocusCellConfig should be exposed on globalThis');

const plain = (v) => JSON.parse(JSON.stringify(v));

// Default shortcut & formatting
assert.equal(C.formatShortcut(C.DEFAULT_SHORTCUT), 'Alt+S');
assert.deepEqual(plain(C.getShortcutParts(C.DEFAULT_SHORTCUT)), ['Alt', 'S']);

// Physical e.code matching (handles macOS Alt+S -> ß)
assert.equal(
  C.matchesShortcut(
    { altKey: true, ctrlKey: false, shiftKey: false, metaKey: false, code: 'KeyS', key: 'ß', repeat: false },
    C.DEFAULT_SHORTCUT
  ),
  true
);
assert.equal(
  C.matchesShortcut(
    { altKey: true, ctrlKey: false, shiftKey: false, metaKey: false, code: 'KeyS', key: 's', repeat: true },
    C.DEFAULT_SHORTCUT
  ),
  false,
  'Repeated keydown events must be ignored'
);

// Shortcut validation & collision detection
assert.equal(C.formatShortcut(C.DEFAULT_NEXT_ROW_SHORTCUT), 'Alt+Shift+N');
assert.equal(C.formatShortcut(C.DEFAULT_AUTO_COLOR_SHORTCUT), 'Alt+Shift+A');
assert.equal(C.validateShortcut({ alt: false, ctrl: false, shift: false, meta: false, code: 'KeyS', key: 'S' }).ok, false);
assert.equal(C.validateShortcut({ alt: false, ctrl: true, shift: true, meta: false, code: 'KeyH', key: 'H' }).ok, true);
assert.equal(C.validateShortcut({ alt: false, ctrl: true, shift: false, meta: false, code: 'KeyC', key: 'C' }).level, 'warning');
assert.equal(C.validateShortcut({ alt: false, ctrl: false, shift: false, meta: false, code: 'F9', key: 'F9' }).ok, true);
assert.equal(C.validateShortcut(C.DEFAULT_SHORTCUT, C.DEFAULT_SHORTCUT).ok, false, 'Must reject duplicate shortcut');
assert.equal(C.validateShortcut(C.DEFAULT_NEXT_ROW_SHORTCUT, C.DEFAULT_SHORTCUT).ok, true);
assert.equal(C.validateShortcut(C.DEFAULT_AUTO_COLOR_SHORTCUT, [C.DEFAULT_NEXT_ROW_SHORTCUT, C.DEFAULT_AUTO_COLOR_SHORTCUT]).ok, false);

// Peek hold matching
assert.equal(C.matchesPeekHold({ altKey: true, ctrlKey: false, shiftKey: false, metaKey: false }, 'Alt'), true);
assert.equal(C.matchesPeekHold({ altKey: true, ctrlKey: false, shiftKey: true, metaKey: false }, 'Alt'), false);
assert.equal(C.matchesPeekHold({ altKey: true, ctrlKey: false, shiftKey: true, metaKey: false }, 'Alt+Shift'), true);
assert.equal(C.matchesPeekHold({ altKey: false, ctrlKey: true, shiftKey: false, metaKey: false }, 'Control'), true);

// Cell address parsing (single cell & range start)
assert.deepEqual(plain(C.parseCellAddress('d14')), { col: 'D', row: '14', cell: 'D14' });
assert.deepEqual(plain(C.parseCellAddress('$B$5:D10')), { col: 'B', row: '5', cell: 'B5' });
assert.equal(C.parseCellAddress('NamedRange'), null);
assert.equal(C.parseCellAddress(''), null);

// Focus scroll reconciliation: apply measurable translation exactly once and
// retain the residual when Sheets repaints canvas contents without DOM scroll.
assert.deepEqual(plain(C.reconcilePinnedFocusRect(
  { left: 400, top: 250, width: 80, height: 24 },
  { x: -100, y: -40 },
  { x: -100, y: -40 },
  { x: 0, y: 0 }
)), { left: 400, top: 250, width: 80, height: 24 }, 'Canvas movement must not be counted twice');
assert.deepEqual(plain(C.reconcilePinnedFocusRect(
  { left: 420, top: 260, width: 80, height: 24 },
  { x: -80, y: -20 },
  { x: 0, y: 0 },
  { x: 80, y: 20 }
)), { left: 420, top: 260, width: 80, height: 24 }, 'Scrollable ancestor movement must not be counted twice');
assert.deepEqual(plain(C.reconcilePinnedFocusRect(
  { left: 500, top: 300, width: 80, height: 24 },
  { x: -48, y: -24 },
  { x: 0, y: 0 },
  { x: 0, y: 0 }
)), { left: 452, top: 276, width: 80, height: 24 }, 'Canvas repaint residual must move the pinned cell');

// Required columns parsing & formatting
assert.deepEqual(plain(C.parseRequiredColumns('a:Name, B (Phone), d; A:Duplicate, bad123')), [
  { col: 'A', label: 'Name' },
  { col: 'B', label: 'Phone' },
  { col: 'D', label: '' }
]);
assert.equal(C.formatRequiredColumn({ col: 'B', label: 'Phone' }), 'B (Phone)');
assert.equal(C.formatRequiredColumn({ col: 'D', label: '' }), 'D');

// Settings sanitization & clamping
const cleaned = C.sanitizeSettings({
  color: 'not-a-color',
  anchorDriftColor: '#zzz',
  autoColorHex: 'bad',
  autoColorScope: 'diagonal',
  autoColorEnabled: true,
  requiredColsEnabled: true,
  requiredColsSpec: 'A:Name, C:Amount',
  nextRowShortcut: { alt: true, ctrl: false, shift: true, meta: false, code: 'KeyJ', key: 'J' },
  opacity: 99,
  dimOpacity: 0.01,
  rulerHeight: 120,
  rulerOpacity: 2,
  borderThickness: 10,
  mode: 'invalid',
  peekKey: 'Space',
  peekModeEnabled: false,
  rulerEnabled: true
});
assert.equal(cleaned.color, C.DEFAULT_SETTINGS.color);
assert.equal(cleaned.anchorDriftColor, C.DEFAULT_SETTINGS.anchorDriftColor);
assert.equal(cleaned.autoColorHex, C.DEFAULT_SETTINGS.autoColorHex);
assert.equal(cleaned.autoColorScope, C.DEFAULT_SETTINGS.autoColorScope);
assert.equal(cleaned.autoColorEnabled, true);
assert.equal(cleaned.requiredColsEnabled, true);
assert.equal(cleaned.requiredColsSpec, 'A:Name, C:Amount');
assert.equal(C.formatShortcut(cleaned.nextRowShortcut), 'Alt+Shift+J');
assert.equal(cleaned.opacity, 0.55);
assert.equal(cleaned.dimOpacity, 0.08);
assert.equal(cleaned.rulerHeight, 48);
assert.equal(cleaned.rulerOpacity, 0.45);
assert.equal(cleaned.borderThickness, 4);
assert.equal(cleaned.mode, 'crosshair');
assert.equal(cleaned.peekKey, 'Alt');
assert.equal(cleaned.peekModeEnabled, false);
assert.equal(cleaned.rulerEnabled, true);
assert.equal(cleaned.autoColorOpacity, C.DEFAULT_SETTINGS.autoColorOpacity);
assert.equal(C.formatShortcut(cleaned.autoColorShortcut), 'Alt+Shift+A');

// Color helper
assert.equal(C.hexToRgba('#10b981', 0.2), 'rgba(16, 185, 129, 0.2)');

// Smart Data Validation tests
const numRule10 = C.sanitizeValidationRule({ col: 'a', type: 'number', digits: 10, label: 'ID' });
assert.equal(numRule10.col, 'A');
assert.equal(C.validateCellValue('9876543210', numRule10).ok, true);
assert.equal(C.validateCellValue('98765432101', numRule10).code, 'too_long');
assert.equal(C.validateCellValue('987654321', numRule10).code, 'too_short');
assert.equal(C.validateCellValue('98765a3210', numRule10).code, 'non_digit');

const numAny = C.sanitizeValidationRule({ col: 'C', type: 'number', digits: 0, label: 'Amount' });
assert.equal(C.validateCellValue('1,250.50', numAny).ok, true);
assert.equal(C.validateCellValue('.5', numAny).ok, true);
assert.equal(C.validateCellValue('-.25', numAny).ok, true);
assert.equal(C.validateCellValue('Rs100', numAny).code, 'not_number');

const phoneRule = C.sanitizeValidationRule({ col: 'B', type: 'phone', digits: 10, label: 'Phone' });
assert.equal(C.validateCellValue('98765 43210', phoneRule).ok, true);
assert.equal(C.validateCellValue('987654321a', phoneRule).code, 'non_digit');
assert.equal(C.validateCellValue('98765432101', phoneRule).code, 'too_long');
assert.equal(C.validateCellValue('98765', phoneRule).code, 'too_short');
const anyPhone = C.sanitizeValidationRule({ col: 'B', type: 'phone', operator: 'none' });
assert.equal(C.validateCellValue('---', anyPhone).code, 'missing_phone_digits');
assert.equal(C.validateCellValue('+1 (555) 010-2020', anyPhone).ok, true);

const amountRange = C.sanitizeValidationRule({ col: 'C', type: 'number', operator: 'between', value: '', value2: '500' });
assert.equal(C.validateCellValue('450', amountRange).ok, true);
assert.equal(C.validateCellValue('501', amountRange).code, 'out_of_range');
const phoneRange = C.sanitizeValidationRule({ col: 'B', type: 'phone', operator: 'between', value: '', value2: '12' });
assert.equal(C.validateCellValue('1234567890123', phoneRange).code, 'too_long');

const textRule = C.sanitizeValidationRule({ col: 'D', type: 'text', label: 'Name' });
assert.equal(C.validateCellValue('Suraj Yadav', textRule).ok, true);
assert.equal(C.validateCellValue('Suraj1', textRule).code, 'digit_in_text');
const exactTextRule = C.sanitizeValidationRule({ col: 'D', type: 'text', operator: 'equals', value: 'Ready' });
assert.equal(C.validateCellValue('ready', exactTextRule).ok, true);
assert.equal(C.validateCellValue('Pending', exactTextRule).code, 'text_not_equal');

const emailRule = C.sanitizeValidationRule({ col: 'E', type: 'email' });
assert.equal(C.validateCellValue('user@example.com', emailRule).ok, true);
assert.equal(C.validateCellValue('not-an-email', emailRule).code, 'bad_email');

const blankRule = C.sanitizeValidationRule({ col: 'F', type: 'notEmpty', label: 'Status' });
assert.equal(C.validateCellValue('   ', blankRule).code, 'blank');
assert.equal(C.validateCellValue('Done', blankRule).ok, true);

const uniqueRule = C.sanitizeValidationRule({ col: 'A', type: 'unique', label: 'Order ID' });
const seen = new Map([['ord-1', 'A2']]);
assert.equal(C.validateCellValue('ORD-1', uniqueRule, { seenMap: seen, cell: 'A5' }).code, 'duplicate');
assert.equal(C.validateCellValue('ORD-1', uniqueRule, { seenMap: seen, cell: 'A2' }).ok, true);
assert.equal(C.validateCellValue('ORD-2', uniqueRule, { seenMap: seen, cell: 'A5' }).ok, true);

assert.equal(C.describeValidationRule(phoneRule), 'Col B (Phone) · Phone (10 digits)');
assert.equal(C.sanitizeValidationRule({ col: '123', type: 'number' }), null);

const cleanedCompact = C.sanitizeSettings({ compactPill: true, validationEnabled: true, validationRules: [phoneRule, { col: 'BAD!' }] });
assert.equal(cleanedCompact.compactPill, true);
assert.equal(cleanedCompact.validationEnabled, true);
assert.equal(cleanedCompact.validationRules.length, 1);
assert.equal(C.DEFAULT_SETTINGS.blankFillValue, '0');
assert.equal(C.sanitizeSettings({ blankFillValue: '001' }).blankFillValue, '001');
assert.equal(C.sanitizeSettings({ blankFillValue: 'x'.repeat(501) }).blankFillValue, '0');

// Blank-only Apps Script autofill: only empty cells without formulas or merges
// are part of a write range, and a formula returning an empty string is skipped.
const gasCode = fs.readFileSync(path.resolve(__dirname, '../apps-script/Code.gs'), 'utf8');
const savedProperties = new Map();
const writes = [];
const matrix = [
  ['', 'keep me', '', 'formula returns blank', '', ''],
  ['0', '', '', '', '', '']
];
const formulaMatrix = [
  ['', '', '', '=IF(TRUE,"","")', '', ''],
  ['', '', '', '', '', '']
];
const mergedRanges = [{
  getRow: () => 1,
  getColumn: () => 5,
  getNumRows: () => 1,
  getNumColumns: () => 1
}];
const sheetMock = {
  getRange(row, column, rows, columns) {
    return {
      getRow: () => row,
      getColumn: () => column,
      getValues: () => Array.from({ length: rows }, (_, r) =>
        Array.from({ length: columns }, (_, c) => matrix[row - 1 + r][column - 1 + c])),
      getFormulas: () => Array.from({ length: rows }, (_, r) =>
        Array.from({ length: columns }, (_, c) => formulaMatrix[row - 1 + r][column - 1 + c])),
      getMergedRanges: () => mergedRanges.filter((merged) =>
        merged.getRow() <= row + rows - 1 && merged.getRow() + merged.getNumRows() - 1 >= row &&
        merged.getColumn() <= column + columns - 1 && merged.getColumn() + merged.getNumColumns() - 1 >= column),
      setValues(values) {
        writes.push({ row, column, values: plain(values) });
      }
    };
  }
};
const selectedMock = {
  getNumRows: () => 2,
  getNumColumns: () => 6,
  getValues: () => plain(matrix),
  getFormulas: () => plain(formulaMatrix),
  getMergedRanges: () => mergedRanges,
  getRow: () => 1,
  getColumn: () => 1,
  getSheet: () => sheetMock
};
const gasSandbox = {
  SpreadsheetApp: { getActiveRange: () => selectedMock },
  PropertiesService: {
    getDocumentProperties: () => ({
      getProperty: (key) => savedProperties.has(key) ? savedProperties.get(key) : null,
      setProperty: (key, value) => savedProperties.set(key, value)
    })
  }
};
vm.runInNewContext(gasCode, gasSandbox, { filename: 'apps-script/Code.gs' });
assert.equal(gasSandbox.surajSheetGetFillValue(), '0');
const fillResult = plain(gasSandbox.surajSheetFillSelectedBlanks('0'));
assert.equal(fillResult.filled, 8);
assert.equal(fillResult.skipped, 4);
assert.equal(fillResult.failed, 0);
assert.deepEqual(writes.map(({ row, column, values }) => ({ row, column, values })), [
  { row: 1, column: 1, values: [[0]] },
  { row: 1, column: 3, values: [[0]] },
  { row: 1, column: 6, values: [[0]] },
  { row: 2, column: 2, values: [[0, 0, 0, 0, 0]] }
]);
assert.equal(savedProperties.get('SURAJSHEET_BLANK_FILL_VALUE'), '0');
assert.equal(gasSandbox.surajSheetGetTypedFillValue_('001'), '001');
assert.equal(gasSandbox.surajSheetGetTypedFillValue_('0'), 0);
assert.throws(() => gasSandbox.surajSheetFillSelectedBlanks(' =SUM(A1:A2)'), /Formula values are disabled/);
assert.equal(writes.length, 4, 'Rejecting a formula fill value must not write any cells');

// Apps Script sidebar receives one-click extension requests and calls the same
// guarded server function, then posts the result back to the Sheet parent.
const sidebarHtml = fs.readFileSync(path.resolve(__dirname, '../apps-script/Sidebar.html'), 'utf8');
const sidebarScript = sidebarHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(sidebarScript, 'Apps Script sidebar client script should exist');
const sidebarElements = new Map(['fillValue', 'fillButton', 'status'].map((id) => [id, {
  value: id === 'fillValue' ? '0' : '',
  disabled: false,
  textContent: '',
  className: '',
  listeners: {},
  addEventListener(type, listener) { this.listeners[type] = listener; }
}]));
const sidebarMessages = [];
const sidebarWindow = {
  parent: { postMessage: (message, targetOrigin) => sidebarMessages.push({ message: plain(message), targetOrigin }) },
  listeners: {},
  addEventListener(type, listener) { this.listeners[type] = listener; }
};
const sidebarCalls = [];
const sidebarRun = {
  success: null,
  failure: null,
  withSuccessHandler(handler) { this.success = handler; return this; },
  withFailureHandler(handler) { this.failure = handler; return this; },
  surajSheetGetFillValue() { this.success('0'); return this; },
  surajSheetSaveFillValue(value) { sidebarCalls.push({ method: 'save', value }); return this; },
  surajSheetFillSelectedBlanks(value) {
    sidebarCalls.push({ method: 'fill', value });
    this.success({ ok: true, filled: 3, skipped: 1, failed: 0, value });
    return this;
  }
};
const sidebarSandbox = {
  document: { getElementById: (id) => sidebarElements.get(id) },
  window: sidebarWindow,
  google: { script: { run: sidebarRun } }
};
vm.runInNewContext(sidebarScript, sidebarSandbox, { filename: 'apps-script/Sidebar.html' });
const sidebarMessageHandler = sidebarWindow.listeners.message;
const parentWindow = sidebarWindow.parent;
sidebarMessageHandler({
  source: {}, origin: 'https://untrusted.example',
  data: { channel: 'SURAJSHEET_BLANK_FILL', type: 'FILL', requestId: 'bad', value: '0' }
});
assert.equal(sidebarCalls.length, 0, 'Sidebar must reject messages from non-parent origins');
sidebarMessageHandler({
  source: parentWindow, origin: 'https://docs.google.com',
  data: { channel: 'SURAJSHEET_BLANK_FILL', type: 'FILL', requestId: 'req-1', value: '0' }
});
assert.deepEqual(sidebarCalls, [{ method: 'fill', value: '0' }]);
assert.equal(sidebarMessages.length, 1);
assert.equal(sidebarMessages[0].message.type, 'RESULT');
assert.equal(sidebarMessages[0].message.requestId, 'req-1');
assert.equal(sidebarMessages[0].message.result.filled, 3);

sidebarElements.get('fillValue').value = 'N/A';
sidebarElements.get('fillButton').listeners.click();
assert.deepEqual(sidebarCalls, [
  { method: 'fill', value: '0' },
  { method: 'fill', value: 'N/A' }
], 'The original sidebar fill button must remain available alongside popup requests');
assert.match(sidebarElements.get('status').textContent, /Filled 3 blank cells/);

const popupHtml = fs.readFileSync(path.resolve(__dirname, '../src/popup/popup.html'), 'utf8');
const popupJs = fs.readFileSync(path.resolve(__dirname, '../src/popup/popup.js'), 'utf8');
assert.match(popupHtml, /id="blankFillValueInput"/);
assert.match(popupHtml, /id="blankFillButton"/);
assert.match(popupJs, /type: 'SHEETFOCUS_BLANK_FILL'/);

const contentJs = fs.readFileSync(path.resolve(__dirname, '../src/content/content.js'), 'utf8');
assert.match(contentJs, /className = 'sf-fill-chip'/, 'The on-sheet pill must expose a blank-only autofill value chip');
assert.match(contentJs, /blankFillChip\.textContent = fillValue \? `Fill \$\{fillValue\.slice\(0, 16\)\}`/, 'The pill must display the configured fill value');
assert.match(contentJs, /pill\.append\(grip, blankFillChip, focusBtn/, 'The autofill chip must appear on the left side of the pill');
assert.match(contentJs, /blankFillChip\.addEventListener\('click'/, 'Clicking the pill value must trigger autofill');
assert.match(contentJs, /requestBlankFill\(value, \(result\) =>/, 'The pill must use the same guarded sidebar bridge as the extension popup');
assert.match(contentJs, /getExactVisibleItem\('SurajSheet'/, 'The fill action should find the companion menu when the sidebar is closed');
assert.match(contentJs, /waitForExactVisibleItem\(\s*'Blank-only Autofill'/, 'The fill action should wait for and open the Apps Script sidebar on demand');
assert.match(contentJs, /waitForExactVisibleItem\(/, 'The asynchronous Google Sheets menu must be allowed time to render before the action is treated as missing');
const appsScript = fs.readFileSync(path.resolve(__dirname, '../apps-script/Code.gs'), 'utf8');
assert.match(appsScript, /return value === '' && !formula && !isMerged;/, 'Autofill must only write cells that are truly blank, without formulas, and unmerged');

console.log('All SurajSheet config unit tests passed!');
