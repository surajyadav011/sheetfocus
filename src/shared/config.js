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

    // Data-Entry Column Anchor & Auto Color-Shift ("Don't lose your column")
    anchorEnabled: true,
    anchorAutoTrack: true,
    anchorColorShift: true,
    anchorDriftColor: '#f59e0b'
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

  function validateShortcut(shortcut) {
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
    const trimmed = label.trim().split(':')[0]; // For ranges like B5:D10, anchor start cell B5
    const match = trimmed.match(/^\$?([A-Za-z]+)\$?(\d+)$/);
    if (!match) return null;
    return {
      col: match[1].toUpperCase(),
      row: match[2],
      cell: `${match[1].toUpperCase()}${match[2]}`
    };
  }

  function sanitizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validModes = new Set(['crosshair', 'row', 'col', 'spotlight']);
    const validPeekKeys = new Set(PEEK_KEY_OPTIONS.map((o) => o.id));
    const shortcutSrc = src.shortcut && typeof src.shortcut === 'object' ? src.shortcut : DEFAULT_SHORTCUT;
    const hexRegex = /^#[0-9a-fA-F]{6}$/;

    const hex = typeof src.color === 'string' && hexRegex.test(src.color)
      ? src.color
      : DEFAULT_SETTINGS.color;
    const driftHex = typeof src.anchorDriftColor === 'string' && hexRegex.test(src.anchorDriftColor)
      ? src.anchorDriftColor
      : DEFAULT_SETTINGS.anchorDriftColor;

    const clamp = (val, min, max, fallback) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, n));
    };

    const bool = (val, fallback) => (typeof val === 'boolean' ? val : fallback);

    return {
      extensionEnabled: bool(src.extensionEnabled, DEFAULT_SETTINGS.extensionEnabled),
      focusActive: bool(src.focusActive, DEFAULT_SETTINGS.focusActive),
      shortcut: {
        alt: Boolean(shortcutSrc.alt),
        ctrl: Boolean(shortcutSrc.ctrl),
        shift: Boolean(shortcutSrc.shift),
        meta: Boolean(shortcutSrc.meta),
        code: typeof shortcutSrc.code === 'string' && shortcutSrc.code ? shortcutSrc.code : DEFAULT_SHORTCUT.code,
        key: normalizeKeyLabel(shortcutSrc.code, shortcutSrc.key) || DEFAULT_SHORTCUT.key
      },
      color: hex,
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
      anchorDriftColor: driftHex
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
    DEFAULT_SETTINGS,
    COLOR_PRESETS,
    PEEK_KEY_OPTIONS,
    normalizeKeyLabel,
    isModifierOnlyKey,
    getShortcutParts,
    formatShortcut,
    eventToShortcut,
    validateShortcut,
    matchesShortcut,
    matchesPeekHold,
    parseCellAddress,
    sanitizeSettings,
    hexToRgba,
    getAccentBorderColor
  });
})(globalThis);
