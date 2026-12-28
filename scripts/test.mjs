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
assert.equal(C.validateShortcut({ alt: false, ctrl: false, shift: false, meta: false, code: 'KeyS', key: 'S' }).ok, false);
assert.equal(C.validateShortcut({ alt: false, ctrl: true, shift: true, meta: false, code: 'KeyH', key: 'H' }).ok, true);
assert.equal(C.validateShortcut({ alt: false, ctrl: true, shift: false, meta: false, code: 'KeyC', key: 'C' }).level, 'warning');
assert.equal(C.validateShortcut({ alt: false, ctrl: false, shift: false, meta: false, code: 'F9', key: 'F9' }).ok, true);
assert.equal(C.validateShortcut(C.DEFAULT_SHORTCUT, C.DEFAULT_SHORTCUT).ok, false, 'Must reject duplicate shortcut');
assert.equal(C.validateShortcut(C.DEFAULT_NEXT_ROW_SHORTCUT, C.DEFAULT_SHORTCUT).ok, true);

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
assert.equal(cleaned.autoColorScope, 'row');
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

// Color helper
assert.equal(C.hexToRgba('#10b981', 0.2), 'rgba(16, 185, 129, 0.2)');

console.log('All SheetFocus config unit tests passed!');
