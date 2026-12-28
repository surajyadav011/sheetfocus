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
    { id: 'number',   label: 'Number',       needsDigits: true,  hint: 'Digits only (optional exact count)' },
    { id: 'phone',    label: 'Phone',        needsDigits: true,  hint: 'Phone digits (default 10)' },
    { id: 'text',     label: 'Text Only',    needsDigits: false, hint: 'No digits allowed' },
    { id: 'email',    label: 'Email',        needsDigits: false, hint: 'Valid email address' },
    { id: 'notEmpty', label: 'No Blank',     needsDigits: false, hint: 'Warn if left empty' },
    { id: 'unique',   label: 'No Duplicate', needsDigits: false, hint: 'Warn if repeated in column' }
  ]);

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

    // Data-Entry Column Anchor & Auto Color-Shift
    anchorEnabled: true,
    anchorAutoTrack: true,
    anchorColorShift: true,
    anchorDriftColor: '#f59e0b',

    // Auto Color Cell (complete row / complete column / both)
    autoColorEnabled: false,
    autoColorScope: 'row', // 'row' | 'col' | 'both'
    autoColorHex: '#3b82f6',

    // Required Columns Gate (manual guided flow — won't advance row until all filled)
    requiredColsEnabled: false,
    requiredColsSpec: 'A:Name, B:Phone',
    nextRowShortcut: { ...DEFAULT_NEXT_ROW_SHORTCUT },

    // Compact / Minimal Pill Mode
    compactPill: false,

    // Smart Data Validation (local check — never alters sheet data)
    validationEnabled: false,
    validationRules: [
      { id: 'default_phone', col: 'B', type: 'phone', digits: 10, allowBlank: true, label: 'Phone' }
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
    if (otherShortcut && formatShortcut(otherShortcut) === label) {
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

  function sanitizeValidationRule(raw, idx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const colRaw = String(raw.col || '').trim().toUpperCase();
    if (!/^[A-Z]{1,3}$/.test(colRaw)) return null;

    const validTypes = new Set(VALIDATION_TYPES.map((t) => t.id));
    const type = validTypes.has(raw.type) ? raw.type : 'number';

    let digits = Number(raw.digits);
    if (!Number.isFinite(digits) || digits <= 0) {
      digits = type === 'phone' ? 10 : 0;
    } else {
      digits = Math.min(30, Math.max(1, Math.round(digits)));
    }

    const id = typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 40)
      : `vr_${colRaw}_${type}_${idx}`;

    const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 24) : '';
    const allowBlank = type === 'notEmpty' ? false : (typeof raw.allowBlank === 'boolean' ? raw.allowBlank : true);

    return { id, col: colRaw, type, digits, allowBlank, label };
  }

  function sanitizeValidationRules(rawList) {
    if (!Array.isArray(rawList)) {
      return DEFAULT_SETTINGS.validationRules.map((r) => ({ ...r }));
    }
    const out = [];
    for (let i = 0; i < rawList.length && out.length < 20; i++) {
      const cleaned = sanitizeValidationRule(rawList[i], i);
      if (cleaned) out.push(cleaned);
    }
    return out;
  }

  function describeValidationRule(rule) {
    if (!rule) return '';
    const colTitle = rule.label ? `Col ${rule.col} (${rule.label})` : `Col ${rule.col}`;
    if (rule.type === 'phone') return `${colTitle} · Phone (${rule.digits || 10} digits)`;
    if (rule.type === 'number') {
      return rule.digits > 0
        ? `${colTitle} · ${rule.digits}-digit Number`
        : `${colTitle} · Number only`;
    }
    if (rule.type === 'text') return `${colTitle} · Text only`;
    if (rule.type === 'email') return `${colTitle} · Email`;
    if (rule.type === 'notEmpty') return `${colTitle} · No Blank`;
    if (rule.type === 'unique') return `${colTitle} · No Duplicate`;
    return colTitle;
  }

  /**
   * Pure local validation helper — checks a single cell value against a rule.
   * seenMap is an optional Map(normalizedValue -> firstCellAddress) for 'unique'.
   */
  function validateCellValue(rawValue, rule, context = {}) {
    if (!rule) return { ok: true };
    const value = String(rawValue == null ? '' : rawValue).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const colName = rule.label ? `Col ${rule.col} (${rule.label})` : `Col ${rule.col}`;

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
      if (rule.digits > 0) {
        const badMatch = value.match(/[^\d]/);
        if (badMatch) {
          const ch = badMatch[0];
          const isLetter = /[a-zA-Z]/.test(ch);
          return {
            ok: false,
            code: 'non_digit',
            title: isLetter ? 'Alphabet Found' : 'Invalid Character',
            message: `${colName}: "${ch}" not allowed — enter ${rule.digits} digits only.`
          };
        }
        if (value.length > rule.digits) {
          return {
            ok: false,
            code: 'too_long',
            title: 'Extra Digits',
            message: `${colName}: ${value.length} digits entered — expected exactly ${rule.digits}.`
          };
        }
        if (value.length < rule.digits) {
          return {
            ok: false,
            code: 'too_short',
            title: 'Missing Digits',
            message: `${colName}: only ${value.length} digits entered — expected ${rule.digits}.`
          };
        }
        return { ok: true };
      }

      const numRe = /^[+-]?((\d{1,3}(,\d{3})*|\d+)(\.\d+)?|\.\d+)$/;
      if (!numRe.test(value)) {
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
      return { ok: true };
    }

    if (rule.type === 'phone') {
      const alpha = value.match(/[a-zA-Z]/);
      if (alpha) {
        return {
          ok: false,
          code: 'non_digit',
          title: 'Alphabet in Phone',
          message: `${colName}: letter "${alpha[0]}" found — digits only.`
        };
      }
      const badSym = value.match(/[^\d\s+\-()]/);
      if (badSym) {
        return {
          ok: false,
          code: 'bad_symbol',
          title: 'Invalid Phone Symbol',
          message: `${colName}: "${badSym[0]}" is not valid in a phone number.`
        };
      }
      const digitsOnly = value.replace(/\D/g, '');
      const expected = rule.digits > 0 ? rule.digits : 10;
      if (digitsOnly.length > expected) {
        return {
          ok: false,
          code: 'too_long',
          title: 'Extra Digit',
          message: `${colName}: ${digitsOnly.length} digits entered — expected ${expected}.`
        };
      }
      if (digitsOnly.length < expected) {
        return {
          ok: false,
          code: 'too_short',
          title: 'Incomplete Phone',
          message: `${colName}: ${digitsOnly.length}/${expected} digits entered.`
        };
      }
      return { ok: true };
    }

    if (rule.type === 'text') {
      const digit = value.match(/\d/);
      if (digit) {
        return {
          ok: false,
          code: 'digit_in_text',
          title: 'Number in Text Column',
          message: `${colName}: digit "${digit[0]}" found — text/letters only.`
        };
      }
      return { ok: true };
    }

    if (rule.type === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        return {
          ok: false,
          code: 'bad_email',
          title: 'Invalid Email',
          message: `${colName}: "${value}" doesn't look like a valid email.`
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
          return {
            ok: false,
            code: 'duplicate',
            title: 'Duplicate Entry',
            message: `${colName}: "${value}" already entered in ${prevCell}.`
          };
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

      anchorEnabled: bool(src.anchorEnabled, DEFAULT_SETTINGS.anchorEnabled),
      anchorAutoTrack: bool(src.anchorAutoTrack, DEFAULT_SETTINGS.anchorAutoTrack),
      anchorColorShift: bool(src.anchorColorShift, DEFAULT_SETTINGS.anchorColorShift),
      anchorDriftColor: hexOr(src.anchorDriftColor, DEFAULT_SETTINGS.anchorDriftColor),

      autoColorEnabled: bool(src.autoColorEnabled, DEFAULT_SETTINGS.autoColorEnabled),
      autoColorScope: validScopes.has(src.autoColorScope) ? src.autoColorScope : DEFAULT_SETTINGS.autoColorScope,
      autoColorHex: hexOr(src.autoColorHex, DEFAULT_SETTINGS.autoColorHex),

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

  global.FocusCellConfig = Object.freeze({
    DEFAULT_SHORTCUT,
    DEFAULT_NEXT_ROW_SHORTCUT,
    DEFAULT_SETTINGS,
    COLOR_PRESETS,
    PEEK_KEY_OPTIONS,
    AUTO_COLOR_SCOPES,
    VALIDATION_TYPES,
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
    sanitizeValidationRule,
    sanitizeValidationRules,
    describeValidationRule,
    validateCellValue,
    sanitizeSettings,
    hexToRgba,
    getAccentBorderColor
  });
})(globalThis);
