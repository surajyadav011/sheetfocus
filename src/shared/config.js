(function (global) {
  'use strict';

  const DEFAULT_SHORTCUT = Object.freeze({
    alt: true,
    ctrl: false,
    shift: false,
    meta: false,
    code: 'KeyS',
    key: 'S'
  });

  const DEFAULT_NEXT_ROW_SHORTCUT = Object.freeze({
    alt: true,
    ctrl: false,
    shift: true,
    meta: false,
    code: 'KeyN',
    key: 'N'
  });

  const DEFAULT_AUTO_COLOR_SHORTCUT = Object.freeze({
    alt: true,
    ctrl: false,
    shift: true,
    meta: false,
    code: 'KeyA',
    key: 'A'
  });

  const COLOR_PRESETS = Object.freeze([
    { id: 'emerald', name: 'Excel Emerald', hex: '#10b981', ring: '#059669' },
    { id: 'azure',   name: 'Sheets Blue',   hex: '#3b82f6', ring: '#1d4ed8' },
    { id: 'amber',   name: 'Warm Amber',    hex: '#f59e0b', ring: '#d97706' },
    { id: 'violet',  name: 'Royal Violet',  hex: '#8b5cf6', ring: '#6d28d9' },
    { id: 'rose',    name: 'Coral Rose',    hex: '#f43f5e', ring: '#e11d48' },
    { id: 'cyan',    name: 'Frost Cyan',    hex: '#06b6d4', ring: '#0891b2' }
  ]);

  const PEEK_KEY_OPTIONS = Object.freeze([
    { id: 'Alt',       label: 'Alt (Hold)' },
    { id: 'Control',   label: 'Ctrl (Hold)' },
    { id: 'Alt+Shift', label: 'Alt + Shift' },
    { id: 'Shift',     label: 'Shift (Hold)' }
  ]);

  const AUTO_COLOR_SCOPES = Object.freeze([
    { id: 'row',  label: 'Row' },
    { id: 'col',  label: 'Column' },
    { id: 'both', label: 'Both' }
  ]);

  const VALIDATION_TYPES = Object.freeze([
    { id: 'number',   label: 'Number',       tag: 'NUM',  defaultOp: 'none',      hint: 'Numbers, decimals, comparisons & digit rules' },
    { id: 'phone',    label: 'Phone',        tag: 'TEL',  defaultOp: 'digits_eq', hint: 'Phone digits with exact/min/max length' },
    { id: 'text',     label: 'Text Only',    tag: 'TXT',  defaultOp: 'none',      hint: 'Letters only, length, contains or regex' },
    { id: 'email',    label: 'Email',        tag: 'MAIL', defaultOp: 'none',      hint: 'Valid email address & optional domain' },
    { id: 'date',     label: 'Date',         tag: 'DATE', defaultOp: 'none',      hint: 'Valid date (DD/MM/YYYY or YYYY-MM-DD)' },
    { id: 'list',     label: 'Allowed List', tag: 'LIST', defaultOp: 'in_list',   hint: 'Comma-separated allowed choices' },
    { id: 'notEmpty', label: 'No Blank',     tag: 'REQ',  defaultOp: 'none',      hint: 'Warn if left empty' },
    { id: 'unique',   label: 'No Duplicate', tag: 'UNIQ', defaultOp: 'none',      hint: 'Warn if value repeats in column' }
  ]);

  const VALIDATION_OPERATORS = Object.freeze({
    number: [
      { id: 'none',       label: 'None (Any number)',       input: 'none' },
      { id: 'eq',         label: 'Equal to (=)',            input: 'number', placeholder: 'e.g. 100' },
      { id: 'neq',        label: 'Not equal to (≠)',        input: 'number', placeholder: 'e.g. 0' },
      { id: 'gt',         label: 'More than (>)',           input: 'number', placeholder: 'e.g. 0' },
      { id: 'gte',        label: 'Greater or equal (≥)',    input: 'number', placeholder: 'e.g. 100' },
      { id: 'lt',         label: 'Less than (<)',           input: 'number', placeholder: 'e.g. 5000' },
      { id: 'lte',        label: 'Less or equal (≤)',       input: 'number', placeholder: 'e.g. 1000' },
      { id: 'between',    label: 'Between (Min – Max)',     input: 'range',  placeholder: 'Min', placeholder2: 'Max' },
      { id: 'digits_eq',  label: 'Exact digits (=)',        input: 'digits', placeholder: 'e.g. 10' },
      { id: 'digits_gte', label: 'Min digits (≥)',          input: 'digits', placeholder: 'e.g. 4' },
      { id: 'digits_lte', label: 'Max digits (≤)',          input: 'digits', placeholder: 'e.g. 6' }
    ],
    phone: [
      { id: 'digits_eq',  label: 'Exact digits (=)',        input: 'digits', placeholder: '10' },
      { id: 'digits_gte', label: 'Min digits (≥)',          input: 'digits', placeholder: '8' },
      { id: 'digits_lte', label: 'Max digits (≤)',          input: 'digits', placeholder: '12' },
      { id: 'between',    label: 'Digit range (Min – Max)', input: 'range',  placeholder: 'Min', placeholder2: 'Max' },
      { id: 'none',       label: 'None (Valid phone)',      input: 'none' }
    ],
    text: [
      { id: 'none',        label: 'None (Letters only)',    input: 'none' },
      { id: 'min_len',     label: 'Min characters (≥)',     input: 'digits', placeholder: 'e.g. 3' },
      { id: 'max_len',     label: 'Max characters (≤)',     input: 'digits', placeholder: 'e.g. 40' },
      { id: 'exact_len',   label: 'Exact characters (=)',   input: 'digits', placeholder: 'e.g. 5' },
      { id: 'contains',    label: 'Must contain text',      input: 'text',   placeholder: 'e.g. INV' },
      { id: 'equals',      label: 'Must equal text',        input: 'text',   placeholder: 'e.g. Pending' },
      { id: 'not_equals',  label: 'Must not equal text',    input: 'text',   placeholder: 'e.g. N/A' },
      { id: 'starts_with', label: 'Starts with',            input: 'text',   placeholder: 'e.g. Mr.' },
      { id: 'ends_with',   label: 'Ends with',              input: 'text',   placeholder: 'e.g. Ltd' },
      { id: 'regex',       label: 'Matches regex pattern',  input: 'text',   placeholder: 'e.g. ^[A-Z]{2}\\d+$' }
    ],
    email: [
      { id: 'none',      label: 'None (Valid email)',       input: 'none' },
      { id: 'ends_with', label: 'Must match domain',        input: 'text', placeholder: 'e.g. @gmail.com' }
    ],
    date: [
      { id: 'none', label: 'Valid date (DD/MM/YYYY)', input: 'none' }
    ],
    list: [
      { id: 'in_list', label: 'One of allowed values', input: 'text', placeholder: 'e.g. Yes, No, Pending' }
    ],
    notEmpty: [
      { id: 'none', label: 'Must not be empty', input: 'none' }
    ],
    unique: [
      { id: 'none', label: 'No duplicate in column', input: 'none' }
    ]
  });

  const DEFAULT_SETTINGS = Object.freeze({
    extensionEnabled: true,
    focusActive: false,
    shortcut: { ...DEFAULT_SHORTCUT },
    color: '#10b981',
    opacity: 0.16,
    dimOpacity: 0.24,
    mode: 'crosshair', // 'crosshair' | 'row' | 'col' | 'spotlight'
    showActiveBorder: true,
    borderThickness: 2,
    smoothAnimation: true,
    showFloatingPill: true,
    showToasts: true,
    showCellBadge: true,

    // Peek Mode (Hold-to-Focus)
    peekModeEnabled: true,
    peekKey: 'Alt', // 'Alt' | 'Control' | 'Alt+Shift' | 'Shift'

    // Reading Ruler Mode (horizontal mouse-following guide without selecting)
    rulerEnabled: false,
    rulerHeight: 24,
    rulerOpacity: 0.18,

    // Quick Copy Coordinate (click cell badge or Alt+C)
    quickCopyEnabled: true,
    // Saved quick-jump targets; capped to keep Chrome sync storage within quota.
    quickJumpColumns: [],

    // Data-Entry Column Anchor & Auto Color-Shift
    anchorEnabled: true,
    anchorAutoTrack: true,
    anchorColorShift: true,
    anchorDriftColor: '#f59e0b',

    // Auto Color Cell / Auto Focus (follows every click with its own independent color & scope)
    autoColorEnabled: false,
    autoColorScope: 'both', // 'row' | 'col' | 'both'
    autoColorHex: '#3b82f6',
    autoColorOpacity: 0.16,
    autoColorShortcut: { ...DEFAULT_AUTO_COLOR_SHORTCUT },

    // Required Columns Gate (manual guided flow — won't advance row until all filled)
    requiredColsEnabled: false,
    requiredColsSpec: 'A:Name, B:Phone',
    nextRowShortcut: { ...DEFAULT_NEXT_ROW_SHORTCUT },

    // Compact / Minimal Pill Mode
    compactPill: false,

    // Smart Data Validation (local check — never alters sheet data)
    validationEnabled: false,
    validationRules: [
      {
        id: 'default_phone',
        col: 'B',
        type: 'phone',
        operator: 'digits_eq',
        value: '10',
        value2: '',
        digits: 10,
        allowBlank: true,
        enabled: true,
        label: 'Phone'
      }
    ]
  });

  const RESERVED_COMBOS = new Set([
    'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+A',
    'Ctrl+S', 'Ctrl+P', 'Ctrl+F', 'Ctrl+W', 'Ctrl+T', 'Ctrl+N',
    'Ctrl+R', 'Ctrl+L', 'Ctrl+Tab', 'Ctrl+Shift+T', 'Ctrl+Shift+I',
    'Meta+C', 'Meta+V', 'Meta+X', 'Meta+Z', 'Meta+A', 'Meta+S',
    'Meta+P', 'Meta+F', 'Meta+W', 'Meta+T', 'Meta+N', 'Meta+R',
    'Meta+Q'
  ]);

  function normalizeKeyLabel(code, key) {
    if (code && code.startsWith('Key')) {
      return code.slice(3).toUpperCase();
    }
    if (code && code.startsWith('Digit')) {
      return code.slice(5);
    }
    if (code === 'Space') return 'Space';
    if (code === 'Backquote') return '`';
    if (code === 'Minus') return '-';
    if (code === 'Equal') return '=';
    if (code === 'BracketLeft') return '[';
    if (code === 'BracketRight') return ']';
    if (code === 'Backslash') return '\\';
    if (code === 'Semicolon') return ';';
    if (code === 'Quote') return "'";
    if (code === 'Comma') return ',';
    if (code === 'Period') return '.';
    if (code === 'Slash') return '/';
    if (key && key.length === 1) return key.toUpperCase();
    return key || code || '';
  }

  function isModifierOnlyKey(key) {
    return (
      key === 'Control' ||
      key === 'Alt' ||
      key === 'Shift' ||
      key === 'Meta' ||
      key === 'OS' ||
      key === 'AltGraph'
    );
  }

  function getShortcutParts(shortcut) {
    const s = shortcut || DEFAULT_SHORTCUT;
    const parts = [];
    if (s.ctrl) parts.push('Ctrl');
    if (s.alt) parts.push('Alt');
    if (s.meta) parts.push('Cmd');
    if (s.shift) parts.push('Shift');
    const keyLabel = normalizeKeyLabel(s.code, s.key);
    if (keyLabel) parts.push(keyLabel);
    return parts;
  }

  function formatShortcut(shortcut) {
    return getShortcutParts(shortcut).join('+');
  }

  function eventToShortcut(e) {
    if (!e || isModifierOnlyKey(e.key)) return null;
    return {
      alt: Boolean(e.altKey),
      ctrl: Boolean(e.ctrlKey),
      shift: Boolean(e.shiftKey),
      meta: Boolean(e.metaKey),
      code: e.code || '',
      key: normalizeKeyLabel(e.code, e.key)
    };
  }

  function validateShortcut(shortcut, otherShortcut) {
    if (!shortcut || !shortcut.key) {
      return { ok: false, level: 'error', message: 'Press a modifier + key combination.' };
    }
    const isFunctionKey = /^F([1-9]|1[0-2])$/.test(shortcut.code || '');
    const hasPrimaryModifier = shortcut.alt || shortcut.ctrl || shortcut.meta;
    if (!hasPrimaryModifier && !isFunctionKey) {
      return {
        ok: false,
        level: 'error',
        message: 'Include Alt, Ctrl, or Cmd so normal typing stays unaffected.'
      };
    }
    const label = formatShortcut(shortcut);
    const otherShortcuts = Array.isArray(otherShortcut) ? otherShortcut : (otherShortcut ? [otherShortcut] : []);
    if (otherShortcuts.some((other) => formatShortcut(other) === label)) {
      return {
        ok: false,
        level: 'error',
        message: `${label} is already assigned to the other shortcut.`
      };
    }
    if (RESERVED_COMBOS.has(label)) {
      return {
        ok: true,
        level: 'warning',
        message: `${label} is a common browser/Sheets shortcut and may conflict.`
      };
    }
    if (shortcut.ctrl && shortcut.alt && !shortcut.shift) {
      return {
        ok: true,
        level: 'warning',
        message: 'Ctrl+Alt combinations can trigger AltGr characters on some keyboards.'
      };
    }
    return { ok: true, level: 'ok', message: `Shortcut ready: ${label}` };
  }

  function matchesShortcut(e, shortcut) {
    if (!e || !shortcut || e.repeat) return false;
    if (Boolean(e.altKey) !== Boolean(shortcut.alt)) return false;
    if (Boolean(e.ctrlKey) !== Boolean(shortcut.ctrl)) return false;
    if (Boolean(e.shiftKey) !== Boolean(shortcut.shift)) return false;
    if (Boolean(e.metaKey) !== Boolean(shortcut.meta)) return false;

    if (shortcut.code && e.code) {
      return e.code === shortcut.code;
    }
    return normalizeKeyLabel(e.code, e.key) === normalizeKeyLabel(shortcut.code, shortcut.key);
  }

  function matchesPeekHold(e, peekKey) {
    if (!e) return false;
    if (peekKey === 'Alt') {
      return Boolean(e.altKey) && !e.ctrlKey && !e.shiftKey && !e.metaKey;
    }
    if (peekKey === 'Control') {
      return Boolean(e.ctrlKey) && !e.altKey && !e.shiftKey && !e.metaKey;
    }
    if (peekKey === 'Alt+Shift') {
      return Boolean(e.altKey) && Boolean(e.shiftKey) && !e.ctrlKey && !e.metaKey;
    }
    if (peekKey === 'Shift') {
      return Boolean(e.shiftKey) && !e.altKey && !e.ctrlKey && !e.metaKey;
    }
    return false;
  }

  function parseCellAddress(label) {
    if (!label || typeof label !== 'string') return null;
    const trimmed = label.trim().split(':')[0];
    const match = trimmed.match(/^\$?([A-Za-z]+)\$?(\d+)$/);
    if (!match) return null;
    return {
      col: match[1].toUpperCase(),
      row: match[2],
      cell: `${match[1].toUpperCase()}${match[2]}`
    };
  }

  /**
   * Parses required column specification string into ordered unique column entries.
   * Supports: "A, D", "B:Name, D:Phone", "B (Name), D (Phone)", "A; C; F"
   */
  function parseRequiredColumns(spec) {
    if (!spec || typeof spec !== 'string') return [];
    const tokens = spec.split(/[,;\n]+/);
    const seen = new Set();
    const out = [];

    for (const raw of tokens) {
      const part = raw.trim();
      if (!part) continue;

      let col = '';
      let label = '';

      // Pattern 1: "B:Name" or "B - Name" or "B=Name"
      const mColon = part.match(/^([A-Za-z]{1,3})\s*[:=\-]\s*(.+)$/);
      // Pattern 2: "B (Name)"
      const mParen = part.match(/^([A-Za-z]{1,3})\s*\(([^)]+)\)$/);
      // Pattern 3: bare column letter "B"
      const mBare = part.match(/^([A-Za-z]{1,3})$/);

      if (mColon) {
        col = mColon[1].toUpperCase();
        label = mColon[2].trim().slice(0, 24);
      } else if (mParen) {
        col = mParen[1].toUpperCase();
        label = mParen[2].trim().slice(0, 24);
      } else if (mBare) {
        col = mBare[1].toUpperCase();
      } else {
        continue;
      }

      if (!col || seen.has(col)) continue;
      seen.add(col);
      out.push({ col, label });
    }

    return out;
  }

  function formatRequiredColumn(entry) {
    if (!entry) return '';
    return entry.label ? `${entry.col} (${entry.label})` : entry.col;
  }

  function parseQuickJumpColumn(value) {
    if (typeof value !== 'string') return null;
    const entries = parseRequiredColumns(value.trim());
    if (entries.length !== 1) return null;
    const entry = entries[0];
    let number = 0;
    for (const char of entry.col) number = number * 26 + char.charCodeAt(0) - 64;
    return number >= 1 && number <= 16384 ? entry : null;
  }

  function sanitizeQuickJumpColumns(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    const seen = new Set();
    for (const item of value) {
      const source = typeof item === 'string'
        ? item
        : item && typeof item === 'object'
          ? `${item.col || ''}${item.label ? `:${item.label}` : ''}`
          : '';
      const entry = parseQuickJumpColumn(source);
      if (!entry || seen.has(entry.col)) continue;
      seen.add(entry.col);
      out.push({ col: entry.col, label: entry.label.slice(0, 24) });
      if (out.length >= 150) break;
    }
    return out;
  }

  function getOperatorsForType(type) {
    return VALIDATION_OPERATORS[type] || VALIDATION_OPERATORS.number;
  }

  function getOperatorMeta(type, operatorId) {
    const ops = getOperatorsForType(type);
    return ops.find((o) => o.id === operatorId) || ops[0];
  }

  function sanitizeValidationRule(raw, idx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const colRaw = String(raw.col || '').trim().toUpperCase();
    if (!/^[A-Z]{1,3}$/.test(colRaw)) return null;

    const typeMeta = VALIDATION_TYPES.find((t) => t.id === raw.type) || VALIDATION_TYPES[0];
    const type = typeMeta.id;
    const ops = getOperatorsForType(type);
    const validOps = new Set(ops.map((o) => o.id));

    // Migrate legacy v1.3.x rules cleanly when operator is missing
    let operator = typeof raw.operator === 'string' && validOps.has(raw.operator) ? raw.operator : '';
    let legacyDigits = Number(raw.digits);
    if (!Number.isFinite(legacyDigits) || legacyDigits < 0) legacyDigits = 0;

    if (!operator) {
      if (type === 'phone') {
        operator = 'digits_eq';
      } else if (type === 'number' && legacyDigits > 0) {
        operator = 'digits_eq';
      } else {
        operator = typeMeta.defaultOp || 'none';
      }
    }

    const opMeta = getOperatorMeta(type, operator);

    let value = raw.value != null ? String(raw.value).trim().slice(0, 160) : '';
    let value2 = raw.value2 != null ? String(raw.value2).trim().slice(0, 40) : '';

    if (!value && opMeta.input === 'digits') {
      if (legacyDigits > 0) value = String(Math.min(30, Math.round(legacyDigits)));
      else if (type === 'phone' && operator === 'digits_eq') value = '10';
    }

    // Normalize digits count for legacy compatibility
    let digits = 0;
    if (opMeta.input === 'digits') {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) {
        digits = Math.min(type === 'text' ? 500 : 30, Math.round(n));
        value = String(digits);
      } else if (type === 'phone' && operator === 'digits_eq') {
        digits = 10;
        value = '10';
      } else {
        value = '';
      }
    } else if (opMeta.input === 'none') {
      value = '';
      value2 = '';
    }

    const id = typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 40)
      : `vr_${colRaw}_${type}_${idx}`;

    const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 24) : '';
    const allowBlank = type === 'notEmpty' ? false : (typeof raw.allowBlank === 'boolean' ? raw.allowBlank : true);
    const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : true;

    return { id, col: colRaw, type, operator, value, value2, digits, allowBlank, enabled, label };
  }

  function sanitizeValidationRules(rawList) {
    if (!Array.isArray(rawList)) {
      return DEFAULT_SETTINGS.validationRules.map((r) => ({ ...r }));
    }
    const out = [];
    for (let i = 0; i < rawList.length && out.length < 25; i++) {
      const cleaned = sanitizeValidationRule(rawList[i], i);
      if (cleaned) out.push(cleaned);
    }
    return out;
  }

  function describeValidationCondition(rule) {
    if (!rule) return '';
    const v = rule.value || '';
    const v2 = rule.value2 || '';
    switch (rule.operator) {
      case 'eq':          return v ? `= ${v}` : 'Equal';
      case 'neq':         return v ? `≠ ${v}` : 'Not equal';
      case 'gt':          return v ? `> ${v}` : 'More than';
      case 'gte':         return v ? `≥ ${v}` : 'At least';
      case 'lt':          return v ? `< ${v}` : 'Less than';
      case 'lte':         return v ? `≤ ${v}` : 'At most';
      case 'between':     return rule.type === 'phone' ? `${v || '0'}–${v2 || '∞'} digits` : `${v || '−∞'} to ${v2 || '∞'}`;
      case 'digits_eq':   return `${v || 10} digits`;
      case 'digits_gte':  return `≥ ${v || 1} digits`;
      case 'digits_lte':  return `≤ ${v || 1} digits`;
      case 'min_len':     return `≥ ${v || 1} chars`;
      case 'max_len':     return `≤ ${v || 1} chars`;
      case 'exact_len':   return `${v || 1} chars`;
      case 'contains':    return v ? `Contains "${v}"` : 'Contains';
      case 'equals':      return v ? `= "${v}"` : 'Equals text';
      case 'not_equals':  return v ? `≠ "${v}"` : 'Not equal text';
      case 'starts_with': return v ? `Starts "${v}"` : 'Starts with';
      case 'ends_with':   return v ? (rule.type === 'email' ? `Domain ${v}` : `Ends "${v}"`) : 'Ends with';
      case 'regex':       return v ? `Regex /${v}/` : 'Regex';
      case 'in_list':     return v ? `In [${v}]` : 'Allowed list';
      default: {
        if (rule.type === 'number') return 'Any number';
        if (rule.type === 'phone') return 'Valid phone';
        if (rule.type === 'text') return 'Letters only';
        if (rule.type === 'email') return 'Valid email';
        if (rule.type === 'date') return 'Valid date';
        if (rule.type === 'notEmpty') return 'Required';
        if (rule.type === 'unique') return 'No duplicate';
        return 'Check';
      }
    }
  }

  function describeValidationRule(rule) {
    if (!rule) return '';
    const colTitle = rule.label ? `Col ${rule.col} (${rule.label})` : `Col ${rule.col}`;
    const typeMeta = VALIDATION_TYPES.find((t) => t.id === rule.type);
    const cond = describeValidationCondition(rule);
    return `${colTitle} · ${typeMeta ? typeMeta.label : rule.type} (${cond})`;
  }

  function parseFlexibleNumber(str) {
    const cleaned = String(str || '').replace(/,/g, '').trim();
    if (!cleaned || !/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(cleaned)) return NaN;
    return Number(cleaned);
  }

  function isValidDateString(str) {
    const s = String(str || '').trim();
    // Support YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, DD-MM-YYYY
    let y, m, d;
    let m1 = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (m1) {
      y = Number(m1[1]); m = Number(m1[2]); d = Number(m1[3]);
    } else {
      let m2 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
      if (!m2) return false;
      d = Number(m2[1]); m = Number(m2[2]); y = Number(m2[3]);
    }
    if (y < 1900 || y > 2199 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  /**
   * Pure local validation helper — checks a single cell value against a rule.
   * seenMap is an optional Map(normalizedValue -> firstCellAddress) for 'unique'.
   */
  function validateCellValue(rawValue, rule, context = {}) {
    if (!rule || rule.enabled === false) return { ok: true };
    const value = String(rawValue == null ? '' : rawValue).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const colName = rule.label ? `Col ${rule.col} (${rule.label})` : `Col ${rule.col}`;
    const op = rule.operator || 'none';

    if (!value) {
      if (rule.type === 'notEmpty' || !rule.allowBlank) {
        return {
          ok: false,
          code: 'blank',
          title: 'Blank Cell',
          message: `${colName} should not be left empty.`
        };
      }
      return { ok: true };
    }

    if (rule.type === 'number') {
      const isDigitOp = op === 'digits_eq' || op === 'digits_gte' || op === 'digits_lte';
      if (isDigitOp) {
        const badMatch = value.match(/[^\d]/);
        if (badMatch) {
          const ch = badMatch[0];
          const isLetter = /[a-zA-Z]/.test(ch);
          return {
            ok: false,
            code: 'non_digit',
            title: isLetter ? 'Alphabet Found' : 'Invalid Character',
            message: `${colName}: "${ch}" not allowed — digits only.`
          };
        }
        const target = Number(rule.value || rule.digits || 0);
        if (target > 0) {
          if (op === 'digits_eq') {
            if (value.length > target) {
              return { ok: false, code: 'too_long', title: 'Extra Digits', message: `${colName}: ${value.length} digits entered — expected exactly ${target}.` };
            }
            if (value.length < target) {
              return { ok: false, code: 'too_short', title: 'Missing Digits', message: `${colName}: only ${value.length} digits — expected ${target}.` };
            }
          } else if (op === 'digits_gte' && value.length < target) {
            return { ok: false, code: 'too_short', title: 'Too Few Digits', message: `${colName}: ${value.length} digits — minimum ${target} required.` };
          } else if (op === 'digits_lte' && value.length > target) {
            return { ok: false, code: 'too_long', title: 'Too Many Digits', message: `${colName}: ${value.length} digits — maximum ${target} allowed.` };
          }
        }
        return { ok: true };
      }

      const num = parseFlexibleNumber(value);
      if (!Number.isFinite(num)) {
        const alpha = value.match(/[a-zA-Z]/);
        return {
          ok: false,
          code: 'not_number',
          title: alpha ? 'Text in Number Column' : 'Invalid Number',
          message: alpha
            ? `${colName}: letter "${alpha[0]}" found — numbers only.`
            : `${colName}: "${value}" is not a valid number.`
        };
      }

      const v1 = parseFlexibleNumber(rule.value);
      const v2 = parseFlexibleNumber(rule.value2);

      if (op === 'eq' && Number.isFinite(v1) && num !== v1) {
        return { ok: false, code: 'not_equal', title: 'Must Equal Target', message: `${colName}: ${value} ≠ ${rule.value} (must equal ${rule.value}).` };
      }
      if (op === 'neq' && Number.isFinite(v1) && num === v1) {
        return { ok: false, code: 'equal_disallowed', title: 'Disallowed Value', message: `${colName}: value must not be equal to ${rule.value}.` };
      }
      if (op === 'gt' && Number.isFinite(v1) && !(num > v1)) {
        return { ok: false, code: 'not_gt', title: 'Too Small', message: `${colName}: ${value} must be more than ${rule.value}.` };
      }
      if (op === 'gte' && Number.isFinite(v1) && !(num >= v1)) {
        return { ok: false, code: 'not_gte', title: 'Below Minimum', message: `${colName}: ${value} must be ≥ ${rule.value}.` };
      }
      if (op === 'lt' && Number.isFinite(v1) && !(num < v1)) {
        return { ok: false, code: 'not_lt', title: 'Too High', message: `${colName}: ${value} must be less than ${rule.value}.` };
      }
      if (op === 'lte' && Number.isFinite(v1) && !(num <= v1)) {
        return { ok: false, code: 'not_lte', title: 'Exceeds Maximum', message: `${colName}: ${value} must be ≤ ${rule.value}.` };
      }
      if (op === 'between') {
        const hasMin = Number.isFinite(v1);
        const hasMax = Number.isFinite(v2);
        if (hasMin && hasMax) {
          const lo = Math.min(v1, v2);
          const hi = Math.max(v1, v2);
          if (num < lo || num > hi) {
            return { ok: false, code: 'out_of_range', title: 'Out of Range', message: `${colName}: ${value} must be between ${lo} and ${hi}.` };
          }
        } else if (hasMin && num < v1) {
          return { ok: false, code: 'out_of_range', title: 'Below Range', message: `${colName}: ${value} must be ≥ ${v1}.` };
        } else if (hasMax && num > v2) {
          return { ok: false, code: 'out_of_range', title: 'Above Range', message: `${colName}: ${value} must be ≤ ${v2}.` };
        }
      }
      return { ok: true };
    }

    if (rule.type === 'phone') {
      const alpha = value.match(/[a-zA-Z]/);
      if (alpha) {
        return { ok: false, code: 'non_digit', title: 'Alphabet in Phone', message: `${colName}: letter "${alpha[0]}" found — digits only.` };
      }
      const badSym = value.match(/[^\d\s+\-()]/);
      if (badSym) {
        return { ok: false, code: 'bad_symbol', title: 'Invalid Phone Symbol', message: `${colName}: "${badSym[0]}" is not valid in a phone number.` };
      }
      const digitsOnly = value.replace(/\D/g, '');
      if (!digitsOnly.length) {
        return { ok: false, code: 'missing_phone_digits', title: 'Phone Digits Required', message: `${colName}: enter at least one phone digit.` };
      }
      if (op === 'none') return { ok: true };

      const target = Number(rule.value || rule.digits || 10);
      if (op === 'digits_eq') {
        if (digitsOnly.length > target) {
          return { ok: false, code: 'too_long', title: 'Extra Digit', message: `${colName}: ${digitsOnly.length} digits entered — expected ${target}.` };
        }
        if (digitsOnly.length < target) {
          return { ok: false, code: 'too_short', title: 'Incomplete Phone', message: `${colName}: ${digitsOnly.length}/${target} digits entered.` };
        }
      } else if (op === 'digits_gte' && digitsOnly.length < target) {
        return { ok: false, code: 'too_short', title: 'Too Few Digits', message: `${colName}: ${digitsOnly.length} digits — minimum ${target}.` };
      } else if (op === 'digits_lte' && digitsOnly.length > target) {
        return { ok: false, code: 'too_long', title: 'Extra Digits', message: `${colName}: ${digitsOnly.length} digits — maximum ${target}.` };
      } else if (op === 'between') {
        const lo = Number(rule.value);
        const hi = Number(rule.value2);
        if (Number.isFinite(lo) && lo > 0 && digitsOnly.length < lo) {
          return { ok: false, code: 'too_short', title: 'Too Few Digits', message: `${colName}: ${digitsOnly.length} digits — expected ${lo}–${hi || '∞'}.` };
        }
        if (Number.isFinite(hi) && hi > 0 && digitsOnly.length > hi) {
          return { ok: false, code: 'too_long', title: 'Extra Digits', message: `${colName}: ${digitsOnly.length} digits — expected ${lo || 0}–${hi}.` };
        }
      }
      return { ok: true };
    }

    if (rule.type === 'text') {
      if (op !== 'regex') {
        const digit = value.match(/\d/);
        if (op === 'none' && digit) {
          return { ok: false, code: 'digit_in_text', title: 'Number in Text Column', message: `${colName}: digit "${digit[0]}" found — text/letters only.` };
        }
      }
      const n = Number(rule.value);
      if (op === 'min_len' && Number.isFinite(n) && n > 0 && value.length < n) {
        return { ok: false, code: 'too_short', title: 'Too Short', message: `${colName}: ${value.length} chars — minimum ${n}.` };
      }
      if (op === 'max_len' && Number.isFinite(n) && n > 0 && value.length > n) {
        return { ok: false, code: 'too_long', title: 'Too Long', message: `${colName}: ${value.length} chars — maximum ${n}.` };
      }
      if (op === 'exact_len' && Number.isFinite(n) && n > 0 && value.length !== n) {
        return { ok: false, code: value.length > n ? 'too_long' : 'too_short', title: 'Wrong Length', message: `${colName}: ${value.length} chars — expected exactly ${n}.` };
      }
      if (op === 'contains' && rule.value && !value.toLowerCase().includes(rule.value.toLowerCase())) {
        return { ok: false, code: 'missing_text', title: 'Missing Keyword', message: `${colName}: must contain "${rule.value}".` };
      }
      if (op === 'equals' && rule.value && value.toLowerCase() !== rule.value.toLowerCase()) {
        return { ok: false, code: 'text_not_equal', title: 'Text Must Match', message: `${colName}: must equal "${rule.value}".` };
      }
      if (op === 'not_equals' && rule.value && value.toLowerCase() === rule.value.toLowerCase()) {
        return { ok: false, code: 'text_equal_disallowed', title: 'Text Not Allowed', message: `${colName}: "${rule.value}" is not allowed.` };
      }
      if (op === 'starts_with' && rule.value && !value.toLowerCase().startsWith(rule.value.toLowerCase())) {
        return { ok: false, code: 'bad_prefix', title: 'Wrong Start', message: `${colName}: must start with "${rule.value}".` };
      }
      if (op === 'ends_with' && rule.value && !value.toLowerCase().endsWith(rule.value.toLowerCase())) {
        return { ok: false, code: 'bad_suffix', title: 'Wrong Ending', message: `${colName}: must end with "${rule.value}".` };
      }
      if (op === 'regex' && rule.value) {
        try {
          const re = new RegExp(rule.value);
          if (!re.test(value)) {
            return { ok: false, code: 'regex_fail', title: 'Format Mismatch', message: `${colName}: "${value}" doesn't match pattern /${rule.value}/.` };
          }
        } catch (_) {
          return { ok: false, code: 'invalid_regex', title: 'Invalid Regex Rule', message: `${colName}: pattern /${rule.value}/ is invalid.` };
        }
      }
      return { ok: true };
    }

    if (rule.type === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        return { ok: false, code: 'bad_email', title: 'Invalid Email', message: `${colName}: "${value}" doesn't look like a valid email.` };
      }
      if (op === 'ends_with' && rule.value) {
        const suffix = rule.value.startsWith('@') ? rule.value.toLowerCase() : `@${rule.value.toLowerCase()}`;
        if (!value.toLowerCase().endsWith(suffix)) {
          return { ok: false, code: 'bad_domain', title: 'Wrong Email Domain', message: `${colName}: email must end with ${suffix}.` };
        }
      }
      return { ok: true };
    }

    if (rule.type === 'date') {
      if (!isValidDateString(value)) {
        return { ok: false, code: 'bad_date', title: 'Invalid Date', message: `${colName}: "${value}" — use DD/MM/YYYY or YYYY-MM-DD.` };
      }
      return { ok: true };
    }

    if (rule.type === 'list') {
      const items = String(rule.value || '')
        .split(/[,;|]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (items.length && !items.some((item) => item.toLowerCase() === value.toLowerCase())) {
        return {
          ok: false,
          code: 'not_in_list',
          title: 'Invalid Option',
          message: `${colName}: "${value}" not in [${items.slice(0, 5).join(', ')}${items.length > 5 ? ', …' : ''}].`
        };
      }
      return { ok: true };
    }

    if (rule.type === 'unique') {
      const seenMap = context.seenMap;
      const cell = context.cell || '';
      if (seenMap && typeof seenMap.get === 'function') {
        const key = value.toLowerCase();
        const prevCell = seenMap.get(key);
        if (prevCell && prevCell !== cell) {
          return { ok: false, code: 'duplicate', title: 'Duplicate Entry', message: `${colName}: "${value}" already entered in ${prevCell}.` };
        }
      }
      return { ok: true };
    }

    return { ok: true };
  }

  function sanitizeShortcut(shortcutSrc, fallback) {
    const src = shortcutSrc && typeof shortcutSrc === 'object' ? shortcutSrc : fallback;
    return {
      alt: Boolean(src.alt),
      ctrl: Boolean(src.ctrl),
      shift: Boolean(src.shift),
      meta: Boolean(src.meta),
      code: typeof src.code === 'string' && src.code ? src.code : fallback.code,
      key: normalizeKeyLabel(src.code, src.key) || fallback.key
    };
  }

  function sanitizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validModes = new Set(['crosshair', 'row', 'col', 'spotlight']);
    const validPeekKeys = new Set(PEEK_KEY_OPTIONS.map((o) => o.id));
    const validScopes = new Set(AUTO_COLOR_SCOPES.map((o) => o.id));
    const hexRegex = /^#[0-9a-fA-F]{6}$/;

    const hexOr = (val, fallback) => (typeof val === 'string' && hexRegex.test(val) ? val : fallback);
    const clamp = (val, min, max, fallback) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, n));
    };
    const bool = (val, fallback) => (typeof val === 'boolean' ? val : fallback);

    return {
      extensionEnabled: bool(src.extensionEnabled, DEFAULT_SETTINGS.extensionEnabled),
      focusActive: bool(src.focusActive, DEFAULT_SETTINGS.focusActive),
      shortcut: sanitizeShortcut(src.shortcut, DEFAULT_SHORTCUT),
      color: hexOr(src.color, DEFAULT_SETTINGS.color),
      opacity: clamp(src.opacity, 0.05, 0.55, DEFAULT_SETTINGS.opacity),
      dimOpacity: clamp(src.dimOpacity, 0.08, 0.65, DEFAULT_SETTINGS.dimOpacity),
      mode: validModes.has(src.mode) ? src.mode : DEFAULT_SETTINGS.mode,
      showActiveBorder: bool(src.showActiveBorder, DEFAULT_SETTINGS.showActiveBorder),
      borderThickness: Math.round(clamp(src.borderThickness, 1, 4, DEFAULT_SETTINGS.borderThickness)),
      smoothAnimation: bool(src.smoothAnimation, DEFAULT_SETTINGS.smoothAnimation),
      showFloatingPill: bool(src.showFloatingPill, DEFAULT_SETTINGS.showFloatingPill),
      showToasts: bool(src.showToasts, DEFAULT_SETTINGS.showToasts),
      showCellBadge: bool(src.showCellBadge, DEFAULT_SETTINGS.showCellBadge),

      peekModeEnabled: bool(src.peekModeEnabled, DEFAULT_SETTINGS.peekModeEnabled),
      peekKey: validPeekKeys.has(src.peekKey) ? src.peekKey : DEFAULT_SETTINGS.peekKey,

      rulerEnabled: bool(src.rulerEnabled, DEFAULT_SETTINGS.rulerEnabled),
      rulerHeight: Math.round(clamp(src.rulerHeight, 12, 48, DEFAULT_SETTINGS.rulerHeight)),
      rulerOpacity: clamp(src.rulerOpacity, 0.06, 0.45, DEFAULT_SETTINGS.rulerOpacity),

      quickCopyEnabled: bool(src.quickCopyEnabled, DEFAULT_SETTINGS.quickCopyEnabled),
      quickJumpColumns: sanitizeQuickJumpColumns(src.quickJumpColumns),

      anchorEnabled: bool(src.anchorEnabled, DEFAULT_SETTINGS.anchorEnabled),
      anchorAutoTrack: bool(src.anchorAutoTrack, DEFAULT_SETTINGS.anchorAutoTrack),
      anchorColorShift: bool(src.anchorColorShift, DEFAULT_SETTINGS.anchorColorShift),
      anchorDriftColor: hexOr(src.anchorDriftColor, DEFAULT_SETTINGS.anchorDriftColor),

      autoColorEnabled: bool(src.autoColorEnabled, DEFAULT_SETTINGS.autoColorEnabled),
      autoColorScope: validScopes.has(src.autoColorScope) ? src.autoColorScope : DEFAULT_SETTINGS.autoColorScope,
      autoColorHex: hexOr(src.autoColorHex, DEFAULT_SETTINGS.autoColorHex),
      autoColorOpacity: clamp(src.autoColorOpacity, 0.05, 0.55, DEFAULT_SETTINGS.autoColorOpacity),
      autoColorShortcut: sanitizeShortcut(src.autoColorShortcut, DEFAULT_AUTO_COLOR_SHORTCUT),

      requiredColsEnabled: bool(src.requiredColsEnabled, DEFAULT_SETTINGS.requiredColsEnabled),
      requiredColsSpec: typeof src.requiredColsSpec === 'string'
        ? src.requiredColsSpec.slice(0, 180)
        : DEFAULT_SETTINGS.requiredColsSpec,
      nextRowShortcut: sanitizeShortcut(src.nextRowShortcut, DEFAULT_NEXT_ROW_SHORTCUT),

      compactPill: bool(src.compactPill, DEFAULT_SETTINGS.compactPill),

      validationEnabled: bool(src.validationEnabled, DEFAULT_SETTINGS.validationEnabled),
      validationRules: sanitizeValidationRules(src.validationRules)
    };
  }

  function hexToRgba(hex, alpha) {
    const clean = (hex || '#10b981').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean;
    const r = parseInt(full.slice(0, 2), 16) || 16;
    const g = parseInt(full.slice(2, 4), 16) || 185;
    const b = parseInt(full.slice(4, 6), 16) || 129;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getAccentBorderColor(hex) {
    const preset = COLOR_PRESETS.find((p) => p.hex.toLowerCase() === (hex || '').toLowerCase());
    return preset ? preset.ring : hex;
  }

  // Reconcile a pinned viewport rect with the observed movement of the same
  // selected cell. The base rect already includes the measurable canvas/scroll
  // translation, so only the unexplained residual movement should be added.
  function reconcilePinnedFocusRect(pinnedRect, activeDelta, canvasDelta, scrollOffset) {
    if (!pinnedRect) return null;
    const canvasX = Number(canvasDelta?.x) || 0;
    const canvasY = Number(canvasDelta?.y) || 0;
    const scrollX = Number(scrollOffset?.x) || 0;
    const scrollY = Number(scrollOffset?.y) || 0;
    const activeX = Number(activeDelta?.x) || 0;
    const activeY = Number(activeDelta?.y) || 0;
    const expectedX = Math.abs(canvasX) > 0.5 ? canvasX : -scrollX;
    const expectedY = Math.abs(canvasY) > 0.5 ? canvasY : -scrollY;
    return {
      ...pinnedRect,
      left: pinnedRect.left + activeX - expectedX,
      top: pinnedRect.top + activeY - expectedY
    };
  }

  global.FocusCellConfig = Object.freeze({
    DEFAULT_SHORTCUT,
    DEFAULT_NEXT_ROW_SHORTCUT,
    DEFAULT_AUTO_COLOR_SHORTCUT,
    DEFAULT_SETTINGS,
    COLOR_PRESETS,
    PEEK_KEY_OPTIONS,
    AUTO_COLOR_SCOPES,
    VALIDATION_TYPES,
    VALIDATION_OPERATORS,
    getOperatorsForType,
    getOperatorMeta,
    normalizeKeyLabel,
    isModifierOnlyKey,
    getShortcutParts,
    formatShortcut,
    eventToShortcut,
    validateShortcut,
    matchesShortcut,
    matchesPeekHold,
    parseCellAddress,
    parseRequiredColumns,
    formatRequiredColumn,
    parseQuickJumpColumn,
    sanitizeQuickJumpColumns,
    sanitizeValidationRule,
    sanitizeValidationRules,
    describeValidationCondition,
    describeValidationRule,
    validateCellValue,
    parseFlexibleNumber,
    sanitizeSettings,
    hexToRgba,
    getAccentBorderColor,
    reconcilePinnedFocusRect
  });
})(globalThis);
