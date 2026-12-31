(function () {
  'use strict';

  if (window.__SHEETFOCUS_INITIALIZED__) return;
  window.__SHEETFOCUS_INITIALIZED__ = true;

  const Config = globalThis.FocusCellConfig;
  if (!Config) return;

  const STORAGE_AREA = chrome.storage.sync || chrome.storage.local;
  const STORAGE_AREA_NAME = chrome.storage.sync ? 'sync' : 'local';

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  let settings = Config.sanitizeSettings(Config.DEFAULT_SETTINGS);
  let lastClickPoint = null;
  let lastPointerY = null;
  let lastPointerX = null;
  let lastCellRect = null;
  let lastDetectedCellAddress = '';
  let lastActiveCellLabel = '';
  let lastActiveParsed = null; // { col, row, cell }

  // Peek mode state (temporary hold-to-focus on active cell)
  let isPeeking = false;
  let peekDelayTimer = null;

  // Latest active cell while Focus mode is enabled.
  let lockedFocusRect = null;  // { left, top, width, height }
  let lockedFocusCell = '';    // e.g. 'R6'
  let lockedFocusScrollSnapshot = null;

  // Data-entry Anchor state
  let anchorInfo = null;       // { col, row, cell, pinned }
  let isDrifted = false;

  // Required Columns Gate state (per row number -> { COL: boolean })
  const rowCompletion = new Map();
  let gateJumping = false;
  let gateTimer = null;
  let formulaSyncTimer = null;

  // Smart Data Validation state (local session cache — zero sheet mutation)
  const seenValuesByCol = new Map(); // col -> Map(normalizedVal -> firstCell)
  const cellValuesByAddr = new Map(); // cellAddr -> { col, key } (prevents false-positive duplicates on edit)
  let validationDebounceTimer = null;
  let valPopupTimer = null;
  let lastValidationIssueKey = '';
  let bubblePointerDownPos = null;

  // Timers & observers
  let detectTimerIds = [];
  let rafId = null;
  let rulerRafId = null;
  let isScrolling = false;
  let scrollSettleTimer = null;
  let canvasBlockedWarned = false;
  let toastTimer = null;
  let cellBadgeObserver = null;
  let pillDragState = null;

  const isFollowWanted = () =>
    Boolean(settings.extensionEnabled && (settings.autoColorEnabled || isPeeking));

  const isOverlayWanted = () =>
    Boolean(settings.extensionEnabled && (settings.focusActive || isFollowWanted()));

  const getRequiredCols = () =>
    settings.extensionEnabled && settings.requiredColsEnabled
      ? Config.parseRequiredColumns(settings.requiredColsSpec)
      : [];

  // ---------------------------------------------------------------------------
  // Shadow DOM Root & Styles
  // ---------------------------------------------------------------------------
  const host = document.createElement('div');
  host.id = 'sheetfocus-host';
  const shadow = host.attachShadow({ mode: 'open' });

  const SHADOW_CSS = `
    *, *::before, *::after {
      box-sizing: border-box;
    }

    :host {
      all: initial;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }

    .sf-viewport {
      position: fixed;
      top: 0;
      left: 0;
      width: 0;
      height: 0;
      overflow: hidden;
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      transition: opacity 170ms cubic-bezier(0.22, 1, 0.36, 1), visibility 170ms linear;
      z-index: 1;
    }

    .sf-viewport.is-visible {
      opacity: 1;
      visibility: visible;
    }

    .sf-band,
    .sf-dim,
    .sf-ring {
      position: absolute;
      pointer-events: none;
      will-change: left, top, width, height, opacity;
    }

    .sf-viewport.is-smooth:not(.is-scrolling) .sf-band,
    .sf-viewport.is-smooth:not(.is-scrolling) .sf-dim,
    .sf-viewport.is-smooth:not(.is-scrolling) .sf-ring {
      transition:
        left 115ms cubic-bezier(0.2, 0.9, 0.3, 1),
        top 115ms cubic-bezier(0.2, 0.9, 0.3, 1),
        width 115ms cubic-bezier(0.2, 0.9, 0.3, 1),
        height 115ms cubic-bezier(0.2, 0.9, 0.3, 1),
        opacity 160ms ease,
        background-color 220ms ease,
        border-color 220ms ease,
        box-shadow 220ms ease;
    }

    .sf-band {
      background-color: var(--sf-live-fill, rgba(16, 185, 129, 0.16));
    }

    .sf-band-row-left,
    .sf-band-row-right {
      border-top: 1px solid var(--sf-live-edge, rgba(16, 185, 129, 0.32));
      border-bottom: 1px solid var(--sf-live-edge, rgba(16, 185, 129, 0.32));
    }

    .sf-band-col-top,
    .sf-band-col-bottom {
      border-left: 1px solid var(--sf-live-edge, rgba(16, 185, 129, 0.32));
      border-right: 1px solid var(--sf-live-edge, rgba(16, 185, 129, 0.32));
    }

    .sf-dim {
      background-color: var(--sf-dim, rgba(15, 23, 42, 0.24));
      opacity: 0;
    }

    .sf-ring {
      border-style: solid;
      border-width: var(--sf-border-w, 2px);
      border-color: var(--sf-live-ring, #059669);
      border-radius: 2px;
      box-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.65),
        0 0 14px var(--sf-live-glow, rgba(16, 185, 129, 0.38));
    }

    /* Independent Auto Color Cell / Auto Focus layer (follows every click) */
    .sf-auto-viewport {
      z-index: 1;
    }

    .sf-focus-viewport {
      z-index: 2;
    }

    .sf-auto-viewport .sf-band {
      background-color: var(--sf-auto-fill, rgba(59, 130, 246, 0.16));
    }

    .sf-auto-viewport .sf-band-row-left,
    .sf-auto-viewport .sf-band-row-right {
      border-top-color: var(--sf-auto-edge, rgba(59, 130, 246, 0.32));
      border-bottom-color: var(--sf-auto-edge, rgba(59, 130, 246, 0.32));
    }

    .sf-auto-viewport .sf-band-col-top,
    .sf-auto-viewport .sf-band-col-bottom {
      border-left-color: var(--sf-auto-edge, rgba(59, 130, 246, 0.32));
      border-right-color: var(--sf-auto-edge, rgba(59, 130, 246, 0.32));
    }

    .sf-auto-viewport .sf-ring {
      border-color: var(--sf-auto-ring, #1d4ed8);
      box-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.55),
        0 0 12px var(--sf-auto-glow, rgba(59, 130, 246, 0.34));
    }

    /* Subtle dashed pin accent on locked Focus ring */
    .sf-focus-viewport .sf-ring {
      border-style: solid;
    }

    /* Reading Ruler layer */
    .sf-ruler-viewport[hidden],
    .sf-viewport[hidden] {
      display: none !important;
    }

    .sf-ruler-viewport {
      position: fixed;
      top: 0;
      left: 0;
      width: 0;
      height: 0;
      overflow: hidden;
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      z-index: 2;
    }

    .sf-ruler-viewport.is-visible {
      opacity: 1;
      visibility: visible;
      transition: opacity 90ms ease;
    }

    .sf-ruler-bar {
      position: absolute;
      left: 0;
      right: 0;
      top: 0;
      height: var(--sf-ruler-h, 24px);
      background: var(--sf-ruler-fill, rgba(16, 185, 129, 0.18));
      border-top: 1.5px solid var(--sf-ruler-edge, rgba(16, 185, 129, 0.55));
      border-bottom: 1.5px solid var(--sf-ruler-edge, rgba(16, 185, 129, 0.55));
      box-shadow: 0 2px 10px rgba(2, 6, 23, 0.08);
      transform: translate3d(0, 0, 0);
      will-change: transform;
    }

    .sf-ruler-bar::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      top: 50%;
      height: 1px;
      background: var(--sf-ruler-edge, rgba(16, 185, 129, 0.35));
      opacity: 0.45;
      transform: translateY(-50%);
    }

    /* On-sheet floating control pill */
    .sf-pill {
      position: fixed;
      top: 10px;
      left: 50%;
      transform: translateX(-50%) translateY(0);
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 37px;
      padding: 0 9px 0 7px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.92);
      backdrop-filter: blur(14px) saturate(165%);
      -webkit-backdrop-filter: blur(14px) saturate(165%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow:
        0 10px 28px rgba(2, 6, 23, 0.32),
        0 2px 6px rgba(2, 6, 23, 0.18),
        inset 0 1px 0 rgba(255, 255, 255, 0.08);
      color: #f8fafc;
      font-size: 11.5px;
      font-weight: 500;
      line-height: 1;
      pointer-events: auto;
      user-select: none;
      z-index: 4;
      transition:
        opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 180ms ease,
        border-color 200ms ease,
        box-shadow 200ms ease;
    }

    .sf-pill.is-hidden {
      opacity: 0;
      pointer-events: none;
      transform: translateX(-50%) translateY(-10px) scale(0.96);
    }

    .sf-pill.is-active {
      border-color: var(--sf-pill-border, rgba(16, 185, 129, 0.55));
      box-shadow:
        0 10px 28px rgba(2, 6, 23, 0.36),
        0 0 0 1px var(--sf-pill-glow, rgba(16, 185, 129, 0.25)),
        inset 0 1px 0 rgba(255, 255, 255, 0.10);
    }

    .sf-pill.is-disabled {
      background: rgba(15, 23, 42, 0.68);
      border-color: rgba(148, 163, 184, 0.20);
      opacity: 0.78;
    }

    .sf-pill.is-disabled:hover {
      opacity: 1;
    }

    .sf-pill.is-dragging {
      cursor: grabbing !important;
      transition: none !important;
      box-shadow: 0 16px 36px rgba(2, 6, 23, 0.45);
    }

    .sf-drag-grip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 24px;
      cursor: grab;
      color: rgba(148, 163, 184, 0.52);
      border-radius: 6px;
      transition: color 150ms ease;
    }

    .sf-drag-grip:hover {
      color: #e2e8f0;
    }

    .sf-focus-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 24px;
      padding: 0 7px 0 5px;
      border-radius: 999px;
      cursor: pointer;
      transition: background-color 150ms ease, opacity 150ms ease;
    }

    .sf-focus-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.08);
    }

    .sf-focus-btn:disabled {
      cursor: default;
      opacity: 0.6;
    }

    .sf-focus-btn.is-on {
      background: var(--sf-live-fill, rgba(16, 185, 129, 0.16));
      box-shadow: inset 0 0 0 1px var(--sf-live-edge, rgba(16, 185, 129, 0.32));
    }

    .sf-auto-btn {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: inherit;
      font: inherit;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 24px;
      padding: 0 8px;
      border-radius: 999px;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 150ms ease, border-color 150ms ease, opacity 150ms ease;
    }

    .sf-auto-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.08);
    }

    .sf-auto-btn:disabled {
      cursor: default;
      opacity: 0.6;
    }

    .sf-auto-btn.is-on {
      background: var(--sf-auto-fill, rgba(59, 130, 246, 0.16));
      border-color: var(--sf-auto-edge, rgba(59, 130, 246, 0.32));
    }

    .sf-auto-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #64748b;
      flex-shrink: 0;
    }

    .sf-auto-btn.is-on .sf-auto-dot {
      background: var(--sf-auto-accent, #3b82f6);
      box-shadow: 0 0 7px var(--sf-auto-accent, #3b82f6);
    }

    .sf-dot {
      position: relative;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #64748b;
      transition: background-color 180ms ease, box-shadow 180ms ease;
      flex-shrink: 0;
    }

    .sf-pill.is-ready .sf-dot {
      background: #94a3b8;
    }

    .sf-pill.is-active .sf-dot {
      background: var(--sf-live-accent, #10b981);
      box-shadow: 0 0 8px var(--sf-live-accent, #10b981);
    }

    .sf-pill.is-active .sf-dot::after {
      content: '';
      position: absolute;
      inset: -3px;
      border-radius: 50%;
      border: 1.5px solid var(--sf-live-accent, #10b981);
      animation: sfPulse 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }

    @keyframes sfPulse {
      0% { transform: scale(0.75); opacity: 0.9; }
      70% { transform: scale(1.65); opacity: 0; }
      100% { transform: scale(1.65); opacity: 0; }
    }

    .sf-label {
      letter-spacing: -0.01em;
      white-space: nowrap;
      font-weight: 600;
    }

    .sf-meta-badge {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 21px;
      padding: 0 7px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.09);
      border: 1px solid rgba(255, 255, 255, 0.13);
      color: #e2e8f0;
      font: inherit;
      font-size: 10.5px;
      font-weight: 600;
      letter-spacing: 0.02em;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      cursor: pointer;
      transition: background-color 150ms ease, border-color 150ms ease, transform 120ms ease;
    }

    .sf-meta-badge:hover {
      background: rgba(255, 255, 255, 0.16);
      border-color: rgba(255, 255, 255, 0.28);
    }

    .sf-meta-badge:active {
      transform: scale(0.95);
    }

    .sf-meta-badge.is-cell {
      background: var(--sf-live-chip, rgba(16, 185, 129, 0.22));
      border-color: var(--sf-live-edge, rgba(16, 185, 129, 0.45));
      color: #f8fafc;
    }

    .sf-meta-badge.is-focus-address {
      background: var(--sf-live-fill, rgba(16, 185, 129, 0.16));
      border-color: var(--sf-live-edge, rgba(16, 185, 129, 0.32));
      color: #f8fafc;
    }

    .sf-meta-badge.is-auto-address {
      background: var(--sf-auto-fill, rgba(59, 130, 246, 0.16));
      border-color: var(--sf-auto-edge, rgba(59, 130, 246, 0.32));
      color: #f8fafc;
    }

    .sf-anchor-chip {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 21px;
      padding: 0 7px;
      border-radius: 999px;
      background: var(--sf-drift-chip, rgba(245, 158, 11, 0.22));
      border: 1px solid var(--sf-drift-edge, rgba(245, 158, 11, 0.55));
      color: #fef3c7;
      font: inherit;
      font-size: 10.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      cursor: pointer;
      transition: transform 140ms ease, background-color 150ms ease;
      animation: sfChipPop 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .sf-anchor-chip:hover {
      background: var(--sf-drift-edge, rgba(245, 158, 11, 0.38));
      transform: translateY(-0.5px);
    }

    .sf-anchor-chip.is-hidden {
      display: none;
    }

    /* Required columns live progress chips */
    .sf-req-group {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }

    .sf-req-group.is-hidden {
      display: none;
    }

    .sf-req-chip {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      padding: 0 6px;
      border-radius: 6px;
      background: rgba(245, 158, 11, 0.16);
      border: 1px solid rgba(245, 158, 11, 0.42);
      color: #fde68a;
      font: inherit;
      font-size: 10px;
      font-weight: 700;
      cursor: pointer;
      transition: transform 120ms ease, background-color 150ms ease, border-color 150ms ease;
      white-space: nowrap;
    }

    .sf-req-chip:hover {
      transform: translateY(-0.5px);
      background: rgba(245, 158, 11, 0.28);
    }

    .sf-req-chip.is-done {
      background: rgba(16, 185, 129, 0.24);
      border-color: rgba(16, 185, 129, 0.55);
      color: #a7f3d0;
    }

    .sf-req-chip.is-current {
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.45);
    }

    @keyframes sfChipPop {
      from { opacity: 0; transform: scale(0.85); }
      to { opacity: 1; transform: scale(1); }
    }

    .sf-icon-btn {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: #94a3b8;
      width: 24px;
      height: 24px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease, transform 120ms ease;
      flex-shrink: 0;
    }

    .sf-icon-btn:hover {
      background: rgba(255, 255, 255, 0.10);
      color: #f8fafc;
    }

    .sf-icon-btn:active {
      transform: scale(0.92);
    }

    .sf-icon-btn.is-on {
      background: var(--sf-pill-chip, rgba(16, 185, 129, 0.22));
      border-color: var(--sf-pill-border, rgba(16, 185, 129, 0.48));
      color: #f8fafc;
    }

    .sf-icon-btn.is-pinned {
      background: var(--sf-drift-chip, rgba(245, 158, 11, 0.22));
      border-color: var(--sf-drift-edge, rgba(245, 158, 11, 0.52));
      color: #fde68a;
    }

    .sf-icon-btn.is-hidden {
      display: none;
    }

    .sf-pill.is-disabled .sf-tools-group {
      display: none;
    }

    .sf-tools-group {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }

    .sf-jump-group {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      max-width: min(245px, 34vw);
    }

    .sf-jump-list {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .sf-jump-list::-webkit-scrollbar {
      display: none;
    }

    .sf-jump-chip,
    .sf-jump-add {
      appearance: none;
      flex: 0 0 auto;
      height: 24px;
      padding: 0 9px;
      border: 1px solid rgba(52, 211, 153, 0.42);
      border-radius: 7px;
      color: #d1fae5;
      background: rgba(16, 185, 129, 0.13);
      font: inherit;
      font-size: 10.5px;
      font-weight: 650;
      line-height: 1;
      white-space: nowrap;
      cursor: pointer;
      transition: background-color 140ms ease, border-color 140ms ease, transform 120ms ease;
    }

    .sf-jump-chip {
      max-width: 165px;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sf-jump-chip:hover,
    .sf-jump-add:hover {
      border-color: rgba(52, 211, 153, 0.8);
      background: rgba(16, 185, 129, 0.25);
    }

    .sf-jump-add[aria-expanded="true"] {
      border-color: rgba(52, 211, 153, 0.9);
      background: rgba(16, 185, 129, 0.3);
      box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.12);
    }

    .sf-jump-chip:active,
    .sf-jump-add:active {
      transform: scale(0.96);
    }

    .sf-jump-add {
      width: 24px;
      padding: 0;
      border-radius: 50%;
      font-size: 16px;
      font-weight: 700;
    }

    .sf-jump-editor {
      position: absolute;
      top: calc(100% + 8px);
      right: 54px;
      z-index: 10;
      display: none;
      align-items: center;
      gap: 6px;
      width: min(285px, calc(100vw - 24px));
      padding: 8px;
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 11px;
      background: rgba(15, 23, 42, 0.97);
      box-shadow: 0 10px 28px rgba(2, 6, 23, 0.42);
      backdrop-filter: blur(12px);
    }

    .sf-jump-editor.is-open {
      display: flex;
    }

    .sf-jump-input {
      box-sizing: border-box;
      min-width: 0;
      flex: 1;
      height: 28px;
      padding: 0 8px;
      border: 1px solid rgba(148, 163, 184, 0.32);
      border-radius: 7px;
      outline: none;
      color: #f8fafc;
      background: rgba(30, 41, 59, 0.92);
      font: inherit;
      font-size: 11px;
    }

    .sf-jump-input:focus {
      border-color: #34d399;
      box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.18);
    }

    .sf-jump-save {
      appearance: none;
      flex: 0 0 auto;
      height: 28px;
      padding: 0 9px;
      border: 1px solid rgba(52, 211, 153, 0.48);
      border-radius: 7px;
      color: #d1fae5;
      background: rgba(16, 185, 129, 0.2);
      font: inherit;
      font-size: 10px;
      font-weight: 700;
      cursor: pointer;
    }

    .sf-jump-save:hover {
      background: rgba(16, 185, 129, 0.32);
    }

    .sf-divider {
      width: 1px;
      height: 16px;
      background: rgba(255, 255, 255, 0.13);
      flex-shrink: 0;
      margin: 0 2px;
    }

    .sf-switch {
      appearance: none;
      position: relative;
      width: 36px;
      height: 20px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: #334155;
      cursor: pointer;
      padding: 0;
      flex-shrink: 0;
      transition: background-color 200ms ease, border-color 200ms ease, box-shadow 200ms ease;
    }

    .sf-switch:hover {
      border-color: rgba(255, 255, 255, 0.28);
    }

    .sf-switch::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #f8fafc;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      transition: transform 240ms cubic-bezier(0.34, 1.4, 0.5, 1);
    }

    .sf-switch[aria-checked="true"] {
      background: var(--sf-accent, #10b981);
      border-color: transparent;
      box-shadow: 0 0 10px var(--sf-pill-glow, rgba(16, 185, 129, 0.38));
    }

    .sf-switch[aria-checked="true"]::after {
      transform: translateX(16px);
    }

    /* Toast HUD */
    .sf-toast {
      position: fixed;
      bottom: 52px;
      left: 50%;
      transform: translateX(-50%) translateY(14px) scale(0.96);
      display: inline-flex;
      align-items: center;
      gap: 9px;
      padding: 9px 15px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.94);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 14px 36px rgba(2, 6, 23, 0.42);
      color: #f8fafc;
      font-size: 12.5px;
      font-weight: 500;
      letter-spacing: -0.01em;
      pointer-events: none;
      opacity: 0;
      z-index: 5;
      transition:
        opacity 210ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 230ms cubic-bezier(0.22, 1, 0.36, 1);
      white-space: nowrap;
    }

    .sf-toast.is-visible {
      opacity: 1;
      transform: translateX(-50%) translateY(0) scale(1);
    }

    .sf-toast-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #94a3b8;
      flex-shrink: 0;
    }

    .sf-toast.is-on .sf-toast-dot {
      background: var(--sf-accent, #10b981);
      box-shadow: 0 0 10px var(--sf-accent, #10b981);
    }

    .sf-toast.is-off .sf-toast-dot {
      background: #64748b;
    }

    .sf-toast.is-warn .sf-toast-dot {
      background: var(--sf-drift, #f59e0b);
      box-shadow: 0 0 8px var(--sf-drift, #f59e0b);
    }

    .sf-toast kbd {
      display: inline-flex;
      align-items: center;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.10);
      border: 1px solid rgba(255, 255, 255, 0.16);
      font-family: inherit;
      font-size: 10.5px;
      font-weight: 600;
      color: #e2e8f0;
    }

    /* Compact / Minimal Pill Bubble Mode */
    .sf-collapse-btn {
      appearance: none;
      border: 0;
      background: transparent;
      color: rgba(148, 163, 184, 0.72);
      width: 22px;
      height: 22px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      flex-shrink: 0;
      transition: background-color 150ms ease, color 150ms ease, transform 140ms ease;
    }

    .sf-collapse-btn:hover {
      background: rgba(255, 255, 255, 0.10);
      color: #f8fafc;
    }

    .sf-bubble-btn {
      display: none;
      appearance: none;
      border: 0;
      background: transparent;
      width: 100%;
      height: 100%;
      padding: 0;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      border-radius: 50%;
    }

    .sf-pill.is-compact {
      width: 34px;
      height: 34px;
      padding: 0;
      gap: 0;
      justify-content: center;
      border-radius: 50%;
      cursor: grab;
    }

    .sf-pill.is-compact .sf-drag-grip,
    .sf-pill.is-compact .sf-focus-btn,
    .sf-pill.is-compact .sf-auto-btn,
    .sf-pill.is-compact .sf-tools-group,
    .sf-pill.is-compact .sf-jump-editor,
    .sf-pill.is-compact .sf-divider,
    .sf-pill.is-compact .sf-switch,
    .sf-pill.is-compact .sf-collapse-btn {
      display: none !important;
    }

    .sf-pill.is-compact .sf-bubble-btn {
      display: inline-flex;
    }

    .sf-pill.is-compact.has-val-alert {
      border-color: rgba(244, 63, 94, 0.75);
      box-shadow: 0 8px 24px rgba(2, 6, 23, 0.42), 0 0 0 2px rgba(244, 63, 94, 0.28);
    }

    .sf-pill.is-compact.has-val-alert .sf-dot {
      background: #f43f5e !important;
      box-shadow: 0 0 10px rgba(244, 63, 94, 0.85) !important;
    }

    /* Smart Data Validation Small Warning Pop-up */
    .sf-val-popup {
      position: fixed;
      right: 20px;
      bottom: 48px;
      max-width: 300px;
      display: flex;
      align-items: flex-start;
      gap: 9px;
      padding: 10px 11px 10px 11px;
      border-radius: 12px;
      background: rgba(15, 23, 42, 0.96);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(244, 63, 94, 0.52);
      box-shadow:
        0 14px 36px rgba(2, 6, 23, 0.48),
        0 0 0 1px rgba(244, 63, 94, 0.16);
      color: #f8fafc;
      font-size: 11.5px;
      line-height: 1.35;
      pointer-events: auto;
      opacity: 0;
      transform: translateY(10px) scale(0.96);
      transition:
        opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 210ms cubic-bezier(0.22, 1, 0.36, 1);
      z-index: 6;
    }

    .sf-val-popup[hidden] {
      display: none !important;
    }

    .sf-val-popup.is-visible {
      opacity: 1;
      transform: translateY(0) scale(1);
    }

    .sf-val-icon {
      width: 22px;
      height: 22px;
      border-radius: 7px;
      background: rgba(244, 63, 94, 0.18);
      border: 1px solid rgba(244, 63, 94, 0.42);
      color: #fda4af;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 1px;
    }

    .sf-val-body {
      min-width: 0;
      flex: 1;
    }

    .sf-val-head {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 2px;
    }

    .sf-val-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #fecdd3;
      letter-spacing: -0.01em;
    }

    .sf-val-cell {
      padding: 1px 5px;
      border-radius: 5px;
      background: rgba(244, 63, 94, 0.22);
      border: 1px solid rgba(244, 63, 94, 0.38);
      color: #fff1f2;
      font-size: 9.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .sf-val-msg {
      color: #e2e8f0;
      font-size: 11px;
      word-break: break-word;
    }

    .sf-val-close {
      appearance: none;
      border: 0;
      background: transparent;
      color: rgba(148, 163, 184, 0.72);
      width: 18px;
      height: 18px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      flex-shrink: 0;
      font-size: 14px;
      line-height: 1;
    }

    .sf-val-close:hover {
      background: rgba(255, 255, 255, 0.10);
      color: #f8fafc;
    }
  `;

  const styleEl = document.createElement('style');
  styleEl.textContent = SHADOW_CSS;
  shadow.appendChild(styleEl);

  // Layer 1: Focus Mode overlay stays pinned to the captured cell.
  const viewport = document.createElement('div');
  viewport.className = 'sf-viewport sf-focus-viewport';
  viewport.hidden = true;

  const dimTL = createDiv('sf-dim');
  const dimTR = createDiv('sf-dim');
  const dimBL = createDiv('sf-dim');
  const dimBR = createDiv('sf-dim');

  const bandRowLeft = createDiv('sf-band sf-band-row-left');
  const bandRowRight = createDiv('sf-band sf-band-row-right');
  const bandColTop = createDiv('sf-band sf-band-col-top');
  const bandColBottom = createDiv('sf-band sf-band-col-bottom');
  const activeRing = createDiv('sf-ring');

  viewport.append(
    dimTL, dimTR, dimBL, dimBR,
    bandRowLeft, bandRowRight, bandColTop, bandColBottom,
    activeRing
  );

  // Layer 2: Auto Color Cell / Auto Focus Overlay (follows every click independently)
  const autoViewport = document.createElement('div');
  autoViewport.className = 'sf-viewport sf-auto-viewport';
  autoViewport.hidden = true;

  const autoBandRowLeft = createDiv('sf-band sf-band-row-left');
  const autoBandRowRight = createDiv('sf-band sf-band-row-right');
  const autoBandColTop = createDiv('sf-band sf-band-col-top');
  const autoBandColBottom = createDiv('sf-band sf-band-col-bottom');
  const autoActiveRing = createDiv('sf-ring');

  autoViewport.append(
    autoBandRowLeft, autoBandRowRight, autoBandColTop, autoBandColBottom,
    autoActiveRing
  );

  // Reading Ruler overlay
  const rulerViewport = document.createElement('div');
  rulerViewport.className = 'sf-ruler-viewport';
  rulerViewport.hidden = true;
  const rulerBar = createDiv('sf-ruler-bar');
  rulerViewport.appendChild(rulerBar);

  // On-sheet floating toggle pill
  const pill = document.createElement('div');
  pill.className = 'sf-pill is-hidden';
  pill.setAttribute('role', 'toolbar');
  pill.setAttribute('aria-label', 'SurajSheet Controls');

  const grip = document.createElement('span');
  grip.className = 'sf-drag-grip';
  grip.title = 'Drag to reposition';
  grip.innerHTML = `<svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor" aria-hidden="true">
    <circle cx="2" cy="2.5" r="1.1"/><circle cx="6" cy="2.5" r="1.1"/>
    <circle cx="2" cy="7" r="1.1"/><circle cx="6" cy="7" r="1.1"/>
    <circle cx="2" cy="11.5" r="1.1"/><circle cx="6" cy="11.5" r="1.1"/>
  </svg>`;

  const focusBtn = document.createElement('button');
  focusBtn.type = 'button';
  focusBtn.className = 'sf-focus-btn';

  const dotEl = document.createElement('span');
  dotEl.className = 'sf-dot';
  const labelEl = document.createElement('span');
  labelEl.className = 'sf-label';
  labelEl.textContent = 'Focus';
  focusBtn.append(dotEl, labelEl);

  const focusCellBadge = document.createElement('button');
  focusCellBadge.type = 'button';
  focusCellBadge.className = 'sf-meta-badge is-focus-address';
  focusCellBadge.style.display = 'none';
  focusCellBadge.textContent = 'F:—';

  const autoBtn = document.createElement('button');
  autoBtn.type = 'button';
  autoBtn.className = 'sf-auto-btn';
  autoBtn.setAttribute('aria-pressed', 'false');
  const autoDot = document.createElement('span');
  autoDot.className = 'sf-auto-dot';
  const autoLabel = document.createElement('span');
  autoLabel.textContent = 'Auto';
  autoBtn.append(autoDot, autoLabel);

  const metaBadge = document.createElement('button');
  metaBadge.type = 'button';
  metaBadge.className = 'sf-meta-badge';
  metaBadge.textContent = 'Alt+S';

  const quickJumpGroup = document.createElement('span');
  quickJumpGroup.className = 'sf-jump-group';
  const quickJumpList = document.createElement('span');
  quickJumpList.className = 'sf-jump-list';
  quickJumpList.setAttribute('aria-label', 'Saved quick column jumps');
  const quickJumpAdd = document.createElement('button');
  quickJumpAdd.type = 'button';
  quickJumpAdd.className = 'sf-jump-add';
  quickJumpAdd.textContent = '+';
  quickJumpAdd.title = 'Add a quick column jump';
  quickJumpAdd.setAttribute('aria-label', 'Add a quick column jump');
  quickJumpAdd.setAttribute('aria-expanded', 'false');
  quickJumpGroup.append(quickJumpList, quickJumpAdd);

  const quickJumpEditor = document.createElement('div');
  quickJumpEditor.className = 'sf-jump-editor';
  const quickJumpInput = document.createElement('input');
  quickJumpInput.type = 'text';
  quickJumpInput.className = 'sf-jump-input';
  quickJumpInput.maxLength = 40;
  quickJumpInput.placeholder = 'Jump column e.g. C or C:Phone';
  quickJumpInput.setAttribute('aria-label', 'Column letter and optional name');
  const quickJumpSave = document.createElement('button');
  quickJumpSave.type = 'button';
  quickJumpSave.className = 'sf-jump-save';
  quickJumpSave.textContent = 'Add';
  quickJumpEditor.append(quickJumpInput, quickJumpSave);

  const reqGroup = document.createElement('span');
  reqGroup.className = 'sf-req-group is-hidden';

  const skipRowBtn = document.createElement('button');
  skipRowBtn.type = 'button';
  skipRowBtn.className = 'sf-icon-btn is-hidden';
  skipRowBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>
  </svg>`;

  const anchorChip = document.createElement('button');
  anchorChip.type = 'button';
  anchorChip.className = 'sf-anchor-chip is-hidden';

  const toolsGroup = document.createElement('span');
  toolsGroup.className = 'sf-tools-group';

  const rulerBtn = document.createElement('button');
  rulerBtn.type = 'button';
  rulerBtn.className = 'sf-icon-btn';
  rulerBtn.title = 'Reading Ruler — horizontal mouse guide (without selecting cells)';
  rulerBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M3 7h18M3 17h18"/>
    <path d="M3 12h18" stroke-dasharray="2.5 2.5" stroke-opacity="0.7"/>
  </svg>`;

  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'sf-icon-btn';
  pinBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 17v5"/>
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>
  </svg>`;

  toolsGroup.append(focusCellBadge, metaBadge, quickJumpGroup, reqGroup, skipRowBtn, anchorChip, rulerBtn, pinBtn);

  const divider = document.createElement('span');
  divider.className = 'sf-divider';

  const masterSwitch = document.createElement('button');
  masterSwitch.type = 'button';
  masterSwitch.className = 'sf-switch';
  masterSwitch.setAttribute('role', 'switch');
  masterSwitch.setAttribute('aria-checked', 'true');
  masterSwitch.title = 'Master On/Off — completely disables extension & shortcuts when off';

  const collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'sf-collapse-btn';
  collapseBtn.title = 'Collapse to compact bubble';
  collapseBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/>
    <line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>
  </svg>`;

  const bubbleBtn = document.createElement('button');
  bubbleBtn.type = 'button';
  bubbleBtn.className = 'sf-bubble-btn';
  bubbleBtn.title = 'SurajSheet — click to expand (drag to move)';
  const bubbleDot = document.createElement('span');
  bubbleDot.className = 'sf-dot';
  bubbleBtn.appendChild(bubbleDot);

  pill.append(grip, focusBtn, autoBtn, toolsGroup, divider, masterSwitch, collapseBtn, bubbleBtn);
  pill.appendChild(quickJumpEditor);

  // Toast HUD
  const toast = document.createElement('div');
  toast.className = 'sf-toast';
  const toastDot = document.createElement('span');
  toastDot.className = 'sf-toast-dot';
  const toastText = document.createElement('span');
  toast.append(toastDot, toastText);

  // Smart Data Validation Pop-up Card
  const valPopup = document.createElement('div');
  valPopup.className = 'sf-val-popup';
  valPopup.setAttribute('role', 'alert');
  valPopup.hidden = true;

  const valIcon = document.createElement('span');
  valIcon.className = 'sf-val-icon';
  valIcon.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>`;

  const valBody = document.createElement('div');
  valBody.className = 'sf-val-body';
  const valHead = document.createElement('div');
  valHead.className = 'sf-val-head';
  const valTitle = document.createElement('span');
  valTitle.className = 'sf-val-title';
  const valCellBadge = document.createElement('span');
  valCellBadge.className = 'sf-val-cell';
  valHead.append(valTitle, valCellBadge);
  const valMsg = document.createElement('div');
  valMsg.className = 'sf-val-msg';
  valBody.append(valHead, valMsg);

  const valCloseBtn = document.createElement('button');
  valCloseBtn.type = 'button';
  valCloseBtn.className = 'sf-val-close';
  valCloseBtn.title = 'Dismiss warning';
  valCloseBtn.textContent = '×';
  valCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hideValidationPopup();
  });

  valPopup.append(valIcon, valBody, valCloseBtn);

  shadow.append(autoViewport, viewport, rulerViewport, pill, toast, valPopup);
  (document.documentElement || document.body).appendChild(host);

  function createDiv(cls) {
    const el = document.createElement('div');
    el.className = cls;
    return el;
  }

  // ---------------------------------------------------------------------------
  // Formula Bar & Required Columns Tracking (Zero Data Mutation!)
  // ---------------------------------------------------------------------------
  function cleanCellText(raw) {
    return String(raw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  }

  function readActiveCellValue() {
    // 1. Check live in-place cell editor first (captures value right before Enter commits!)
    const editor = document.querySelector('#waffle-rich-text-editor');
    if (editor) {
      const er = editor.getBoundingClientRect();
      const focused = document.activeElement === editor || editor.contains(document.activeElement);
      if (focused && er.width > 0 && er.height > 0) {
        return cleanCellText(typeof editor.value === 'string' ? editor.value : editor.textContent);
      }
    }

    // 2. Check Formula Bar value (shows selected cell's committed text/formula)
    const fbInput =
      document.querySelector('#t-formula-bar-input .cell-input') ||
      document.querySelector('#t-formula-bar-input');
    if (fbInput) {
      return cleanCellText(typeof fbInput.value === 'string' ? fbInput.value : fbInput.textContent);
    }

    return '';
  }

  function columnNumber(col) {
    let n = 0;
    for (const ch of String(col || '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64;
    return n;
  }

  function columnLabel(number) {
    let n = number;
    let label = '';
    while (n > 0) {
      n--;
      label = String.fromCharCode(65 + (n % 26)) + label;
      n = Math.floor(n / 26);
    }
    return label;
  }

  function validatePastedGrid(text, startCell) {
    const start = Config.parseCellAddress(startCell);
    if (!start) return;
    const rows = String(text || '').replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    const startCol = columnNumber(start.col);
    const stagedSeen = new Map();
    let firstFailure = null;

    for (let rowOffset = 0; rowOffset < rows.length && !firstFailure; rowOffset++) {
      const values = rows[rowOffset].split('\t');
      for (let colOffset = 0; colOffset < values.length; colOffset++) {
        const col = columnLabel(startCol + colOffset);
        const cell = `${col}${Number(start.row) + rowOffset}`;
        const rules = (settings.validationRules || []).filter((rule) => rule && rule.enabled !== false && rule.col === col);
        for (const rule of rules) {
          if (String(values[colOffset]).trim().startsWith('=')) continue;
          const baseSeen = rule.type === 'unique' ? getSeenMapForCol(col) : undefined;
          let seenMap = baseSeen;
          if (rule.type === 'unique') {
            if (!stagedSeen.has(col)) stagedSeen.set(col, new Map(baseSeen || []));
            seenMap = stagedSeen.get(col);
          }
          const result = Config.validateCellValue(values[colOffset], rule, { seenMap, cell });
          if (!result.ok) {
            firstFailure = { cell, result };
            break;
          }
          if (rule.type === 'unique' && values[colOffset].trim()) {
            seenMap.set(values[colOffset].trim().toLowerCase(), cell);
          }
        }
        if (firstFailure) break;
      }
    }

    // Remember pasted unique values for later session checks after Sheets applies the paste.
    setTimeout(() => {
      for (let rowOffset = 0; rowOffset < rows.length; rowOffset++) {
        const values = rows[rowOffset].split('\t');
        for (let colOffset = 0; colOffset < values.length; colOffset++) {
          const col = columnLabel(startCol + colOffset);
          if ((settings.validationRules || []).some((rule) => rule && rule.enabled !== false && rule.type === 'unique' && rule.col === col)) {
            recordSeenValue(col, `${col}${Number(start.row) + rowOffset}`, values[colOffset]);
          }
        }
      }
    }, 90);

    if (firstFailure) showValidationPopup(firstFailure.cell, firstFailure.result, 5000);
  }

  function isColFilled(row, col) {
    const entry = rowCompletion.get(String(row));
    return Boolean(entry && entry[col]);
  }

  function setColFilled(row, col, filled) {
    const key = String(row);
    let entry = rowCompletion.get(key);
    if (!entry) {
      entry = {};
      rowCompletion.set(key, entry);
      if (rowCompletion.size > 500) {
        const oldest = rowCompletion.keys().next().value;
        rowCompletion.delete(oldest);
      }
    }
    entry[col] = Boolean(filled);
  }

  function syncCurrentCellCompletionFromFormulaBar() {
    const reqCols = getRequiredCols();
    if (!reqCols.length || !lastActiveParsed) return;
    if (!reqCols.some((c) => c.col === lastActiveParsed.col)) return;

    const val = readActiveCellValue();
    const filled = Boolean(val);
    if (isColFilled(lastActiveParsed.row, lastActiveParsed.col) !== filled) {
      setColFilled(lastActiveParsed.row, lastActiveParsed.col, filled);
      updatePillUI();
    }
  }

  function renderRequiredChips() {
    const reqCols = getRequiredCols();
    const nextLabel = Config.formatShortcut(settings.nextRowShortcut);

    if (!settings.extensionEnabled || !reqCols.length) {
      reqGroup.classList.add('is-hidden');
      skipRowBtn.classList.add('is-hidden');
      return;
    }

    reqGroup.classList.remove('is-hidden');
    skipRowBtn.classList.remove('is-hidden');
    skipRowBtn.title = `Skip to next row (${nextLabel})`;

    const activeRow = lastActiveParsed ? lastActiveParsed.row : null;
    const activeCol = lastActiveParsed ? lastActiveParsed.col : null;

    reqGroup.innerHTML = '';
    for (const rc of reqCols.slice(0, 4)) {
      const done = activeRow ? isColFilled(activeRow, rc.col) : false;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'sf-req-chip';
      if (done) chip.classList.add('is-done');
      if (rc.col === activeCol) chip.classList.add('is-current');
      chip.textContent = `${rc.col}${done ? '✓' : '○'}`;
      chip.title = `${Config.formatRequiredColumn(rc)} — ${done ? 'Filled' : 'Required'}${activeRow ? ` (click to jump to ${rc.col}${activeRow})` : ''}`;
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        if (activeRow) jumpToCellAddress(`${rc.col}${activeRow}`, { silent: true });
      });
      reqGroup.appendChild(chip);
    }

    if (reqCols.length > 4) {
      const more = document.createElement('span');
      more.className = 'sf-req-chip';
      more.textContent = `+${reqCols.length - 4}`;
      reqGroup.appendChild(more);
    }
  }

  function skipToNextRow(source = 'shortcut') {
    if (!settings.extensionEnabled) return;
    const reqCols = getRequiredCols();
    const current = Config.parseCellAddress(readActiveCellLabel() || lastActiveCellLabel);
    const nextRow = current ? String(Number(current.row) + 1) : '2';
    const targetCol = reqCols.length ? reqCols[0].col : (current ? current.col : 'A');
    const target = `${targetCol}${nextRow}`;

    gateJumping = true;
    jumpToCellAddress(target, { silent: true });
    setTimeout(() => { gateJumping = false; }, 180);

    const prevText = current ? `Row ${current.row}` : 'row';
    if (source !== 'silent') {
      showToast(`Skipped ${escapeHtml(prevText)} → <strong>${escapeHtml(target)}</strong>`, 'on', 1350);
    }
  }

  function enforceRequiredGateAfterCommit(current, liveVal, triggerKey) {
    const reqCols = getRequiredCols();
    if (!reqCols.length || !current || gateJumping) return;

    const isReqCol = reqCols.some((c) => c.col === current.col);
    if (!isReqCol) return;

    // Record exact value right as Enter/Tab was pressed!
    if (triggerKey === 'Enter' || triggerKey === 'Tab') {
      setColFilled(current.row, current.col, Boolean(liveVal));
      updatePillUI();
    }

    const missing = reqCols.filter((rc) => !isColFilled(current.row, rc.col));
    const nextLabel = Config.formatShortcut(settings.nextRowShortcut);

    if (gateTimer) clearTimeout(gateTimer);
    gateTimer = setTimeout(() => {
      if (!settings.extensionEnabled || !settings.requiredColsEnabled || gateJumping) return;

      if (missing.length > 0) {
        const nextMissing = missing[0];
        const target = `${nextMissing.col}${current.row}`;
        const filledCount = reqCols.length - missing.length;

        gateJumping = true;
        jumpToCellAddress(target, { silent: true });
        setTimeout(() => { gateJumping = false; }, 180);

        const missingLabel = Config.formatRequiredColumn(nextMissing);
        showToast(
          `${filledCount}/${reqCols.length} done — fill <strong>${escapeHtml(missingLabel)}</strong> &nbsp;<kbd>${escapeHtml(nextLabel)}</kbd> skip`,
          'warn',
          1900
        );
      } else if (triggerKey === 'Enter' || triggerKey === 'Tab') {
        const nextRow = String(Number(current.row) + 1);
        const target = `${reqCols[0].col}${nextRow}`;

        gateJumping = true;
        jumpToCellAddress(target, { silent: true });
        setTimeout(() => { gateJumping = false; }, 180);

        showToast(`Row ${escapeHtml(current.row)} complete ✓ → <strong>${escapeHtml(target)}</strong>`, 'on', 1400);
      }
    }, 85);
  }

  // ---------------------------------------------------------------------------
  // Theme & UI Synchronization
  // ---------------------------------------------------------------------------
  function recomputeDriftState() {
    if (!settings.anchorEnabled || !anchorInfo || !lastActiveParsed) {
      isDrifted = false;
      return;
    }
    isDrifted = lastActiveParsed.col !== anchorInfo.col;
  }

  function applyThemeVars() {
    const focusHex = settings.color || '#10b981';
    const focusRing = Config.getAccentBorderColor(focusHex);
    const driftHex = settings.anchorDriftColor || '#f59e0b';
    const useDrift = isDrifted && settings.anchorEnabled && settings.anchorColorShift;
    const autoBaseHex = settings.autoColorHex || '#3b82f6';
    const autoHex = useDrift ? driftHex : autoBaseHex;
    const autoRing = Config.getAccentBorderColor(autoHex);

    const fillAlpha = settings.opacity;
    const edgeAlpha = Math.min(0.75, fillAlpha + 0.16);
    const autoFillAlpha = settings.autoColorOpacity;
    const autoEdgeAlpha = Math.min(0.75, autoFillAlpha + 0.16);
    const pillHex = settings.focusActive ? focusHex : (settings.autoColorEnabled ? autoHex : focusHex);

    host.style.setProperty('--sf-accent', focusHex);
    host.style.setProperty('--sf-drift', driftHex);
    host.style.setProperty('--sf-drift-edge', Config.hexToRgba(driftHex, 0.58));
    host.style.setProperty('--sf-drift-glow', Config.hexToRgba(driftHex, 0.32));
    host.style.setProperty('--sf-drift-chip', Config.hexToRgba(driftHex, 0.22));

    // Focus Mode CSS tokens
    host.style.setProperty('--sf-live-accent', focusHex);
    host.style.setProperty('--sf-live-fill', Config.hexToRgba(focusHex, fillAlpha));
    host.style.setProperty('--sf-live-edge', Config.hexToRgba(focusHex, edgeAlpha));
    host.style.setProperty('--sf-live-ring', focusRing);
    host.style.setProperty('--sf-live-glow', Config.hexToRgba(focusHex, 0.38));
    host.style.setProperty('--sf-live-chip', Config.hexToRgba(focusHex, 0.24));

    // Auto Color Cell / Auto Focus CSS tokens (completely independent!)
    host.style.setProperty('--sf-auto-fill', Config.hexToRgba(autoHex, autoFillAlpha));
    host.style.setProperty('--sf-auto-edge', Config.hexToRgba(autoHex, autoEdgeAlpha));
    host.style.setProperty('--sf-auto-accent', autoHex);
    host.style.setProperty('--sf-auto-ring', autoRing);
    host.style.setProperty('--sf-auto-glow', Config.hexToRgba(autoHex, 0.36));

    host.style.setProperty('--sf-dim', `rgba(15, 23, 42, ${settings.dimOpacity})`);
    host.style.setProperty('--sf-border-w', `${settings.borderThickness}px`);
    host.style.setProperty('--sf-pill-border', Config.hexToRgba(pillHex, 0.52));
    host.style.setProperty('--sf-pill-glow', Config.hexToRgba(pillHex, 0.32));
    host.style.setProperty('--sf-pill-chip', Config.hexToRgba(pillHex, 0.22));

    host.style.setProperty('--sf-ruler-h', `${settings.rulerHeight}px`);
    host.style.setProperty('--sf-ruler-fill', Config.hexToRgba(focusHex, settings.rulerOpacity));
    host.style.setProperty('--sf-ruler-edge', Config.hexToRgba(focusHex, Math.min(0.85, settings.rulerOpacity + 0.34)));

    viewport.classList.toggle('is-smooth', Boolean(settings.smoothAnimation));
    autoViewport.classList.toggle('is-smooth', Boolean(settings.smoothAnimation));
  }

  function updatePillUI() {
    recomputeDriftState();
    applyThemeVars();

    const shortcutLabel = Config.formatShortcut(settings.shortcut);
    const active = isOverlayWanted();

    const pillVisible = Boolean(settings.showFloatingPill);
    pill.classList.toggle('is-hidden', !pillVisible);
    pill.classList.toggle('is-compact', Boolean(settings.compactPill));
    masterSwitch.setAttribute('aria-checked', settings.extensionEnabled ? 'true' : 'false');
    focusBtn.setAttribute('aria-pressed', settings.focusActive ? 'true' : 'false');
    focusBtn.classList.toggle('is-on', settings.extensionEnabled && settings.focusActive);
    autoBtn.setAttribute('aria-pressed', settings.autoColorEnabled ? 'true' : 'false');
    autoBtn.classList.toggle('is-on', settings.extensionEnabled && settings.autoColorEnabled);
    renderPillQuickJumps();
    autoBtn.title = settings.autoColorEnabled
      ? `Auto Color is ON (${settings.autoColorScope}) · ${Config.formatShortcut(settings.autoColorShortcut)} to turn off`
      : `Auto Color is OFF · ${Config.formatShortcut(settings.autoColorShortcut)} to turn on`;
    bubbleBtn.title = settings.extensionEnabled
      ? `SurajSheet (${active ? 'ON' : 'Ready'})${lastActiveCellLabel ? ` · ${lastActiveCellLabel}` : ''} — click to expand`
      : 'SurajSheet (OFF) — click to expand';

    if (!settings.extensionEnabled) {
      pill.classList.add('is-disabled');
      pill.classList.remove('is-ready', 'is-active');
      quickJumpEditor.classList.remove('is-open');
      quickJumpAdd.setAttribute('aria-expanded', 'false');
      focusBtn.disabled = true;
      autoBtn.disabled = true;
      focusCellBadge.style.display = 'none';
      metaBadge.style.display = 'none';
      labelEl.textContent = 'Focus OFF';
      masterSwitch.title = 'Turn SurajSheet ON';
      return;
    }

    pill.classList.remove('is-disabled');
    focusBtn.disabled = false;
    autoBtn.disabled = false;
    masterSwitch.title = 'Turn SurajSheet completely OFF';

    const showFocusAddress = Boolean(settings.focusActive && lockedFocusCell);
    focusCellBadge.style.display = showFocusAddress ? 'inline-flex' : 'none';
    if (showFocusAddress) {
      focusCellBadge.textContent = `F:${lockedFocusCell}`;
      focusCellBadge.title = `Click to jump back to pinned Focus cell ${lockedFocusCell}`;
    }

    metaBadge.style.display = 'inline-flex';
    if (settings.autoColorEnabled && lastActiveCellLabel) {
      const focusAddress = Config.parseCellAddress(lockedFocusCell)?.cell;
      const activeAddress = Config.parseCellAddress(lastActiveCellLabel)?.cell;
      const sameAsFocus = Boolean(focusAddress && activeAddress && settings.focusActive && focusAddress === activeAddress);
      metaBadge.textContent = `A:${lastActiveCellLabel}`;
      metaBadge.classList.remove('is-cell', 'is-focus-address');
      metaBadge.classList.add('is-auto-address');
      metaBadge.title = sameAsFocus
        ? `Auto Color pauses on pinned Focus cell ${lockedFocusCell}`
        : `Click to jump to Auto Color's current cell ${lastActiveCellLabel}`;
    } else if (settings.showCellBadge && lastActiveCellLabel) {
      metaBadge.textContent = lastActiveCellLabel;
      metaBadge.classList.remove('is-auto-address', 'is-focus-address');
      metaBadge.classList.toggle('is-cell', Boolean(settings.quickCopyEnabled));
      metaBadge.title = settings.quickCopyEnabled
        ? `Click to copy ${lastActiveCellLabel} (or press Alt+C)`
        : `Active cell: ${lastActiveCellLabel}`;
    } else {
      metaBadge.textContent = Config.formatShortcut(settings.shortcut);
      metaBadge.classList.remove('is-cell', 'is-auto-address', 'is-focus-address');
      metaBadge.title = `Focus shortcut: ${Config.formatShortcut(settings.shortcut)}`;
    }

    const rulerOn = Boolean(settings.extensionEnabled && settings.rulerEnabled);
    rulerBtn.classList.toggle('is-on', rulerOn);
    rulerBtn.setAttribute('aria-pressed', rulerOn ? 'true' : 'false');
    rulerBtn.title = rulerOn
      ? 'Reading Ruler: ON — click to turn OFF'
      : 'Reading Ruler: OFF — click to enable horizontal mouse guide';
    pinBtn.style.display = settings.anchorEnabled ? 'inline-flex' : 'none';
    pinBtn.classList.toggle('is-pinned', Boolean(anchorInfo));
    pinBtn.title = anchorInfo
      ? `Anchored to ${anchorInfo.cell} (Col ${anchorInfo.col}) — click or Alt+P to ${anchorInfo.pinned ? 'unpin' : 'lock'}`
      : 'Pin Anchor Column (Alt+P) — alerts you when drifting to another column';

    if (settings.anchorEnabled && anchorInfo && isDrifted) {
      anchorChip.classList.remove('is-hidden');
      anchorChip.textContent = `↩ ${anchorInfo.cell}`;
      anchorChip.title = `You were editing Col ${anchorInfo.col} (${anchorInfo.cell}) — click to jump back`;
    } else {
      anchorChip.classList.add('is-hidden');
    }

    renderRequiredChips();

    if (active) {
      pill.classList.add('is-active');
      pill.classList.remove('is-ready');

      if (settings.focusActive) {
        labelEl.textContent = 'Focus';
      } else if (isPeeking && !settings.autoColorEnabled) {
        labelEl.textContent = 'Peek';
      } else {
        labelEl.textContent = 'Focus';
      }

      focusBtn.title = settings.focusActive
        ? `Pinned on ${lockedFocusCell || 'active cell'} — click or press ${shortcutLabel} to turn Focus off`
        : `Click or press ${shortcutLabel} to pin Focus on the active cell`;

    } else {
      pill.classList.add('is-ready');
      pill.classList.remove('is-active');
      labelEl.textContent = 'Focus';
      focusBtn.title = `Focus is OFF · click or press ${shortcutLabel} to pin the active cell`;

    }
  }

  function renderPillQuickJumps() {
    const scrollLeft = quickJumpList.scrollLeft;
    quickJumpList.replaceChildren();
    for (const entry of settings.quickJumpColumns || []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'sf-jump-chip';
      chip.textContent = entry.label ? `Jump ${entry.label} (${entry.col})` : `Jump ${entry.col}`;
      chip.title = entry.label
        ? `Jump to ${entry.label} (${entry.col}) on the active row`
        : `Jump to column ${entry.col} on the active row`;
      chip.setAttribute('aria-label', entry.label
        ? `Jump to ${entry.label}, column ${entry.col}, on the active row`
        : `Jump to column ${entry.col} on the active row`);
      chip.addEventListener('click', (event) => {
        event.stopPropagation();
        if (!settings.extensionEnabled) return;
        const active = Config.parseCellAddress(readActiveCellLabel() || lastActiveCellLabel);
        if (!active) {
          showToast('Select a cell first, then click a saved column', 'warn', 1450);
          return;
        }
        jumpToCellAddress(`${entry.col}${active.row}`);
      });
      quickJumpList.appendChild(chip);
    }
    quickJumpList.scrollLeft = scrollLeft;
  }

  function savePillQuickJump() {
    const entry = Config.parseQuickJumpColumn(quickJumpInput.value);
    if (!entry) {
      showToast('Enter a column like C or C:Phone', 'warn', 1600);
      quickJumpInput.focus();
      return;
    }
    const entries = settings.quickJumpColumns || [];
    const index = entries.findIndex((item) => item.col === entry.col);
    if (index >= 0) {
      const previous = entries[index];
      if (!entry.label || entry.label === previous.label) {
        showToast(`${entry.col} is already saved. Use ${entry.col}:Name to label it.`, 'warn', 1750);
        quickJumpInput.focus();
        return;
      }
      persistSettings({ quickJumpColumns: entries.map((item, itemIndex) => itemIndex === index ? entry : item) });
      showToast(`Updated jump name: <strong>${escapeHtml(entry.label)}</strong>`, 'on', 1300);
    } else {
      if (entries.length >= 150) {
        showToast('Saved column limit reached (150)', 'warn', 1500);
        return;
      }
      persistSettings({ quickJumpColumns: [...entries, entry] });
      showToast(`Saved quick jump <strong>${escapeHtml(entry.label || entry.col)}</strong>`, 'on', 1300);
    }
    quickJumpInput.value = '';
    quickJumpEditor.classList.remove('is-open');
    quickJumpAdd.setAttribute('aria-expanded', 'false');
    quickJumpInput.blur();
  }

  function showToast(htmlContent, tone = 'on', duration = 1450) {
    if (!settings.showToasts) return;
    if (toastTimer) clearTimeout(toastTimer);
    toast.className = `sf-toast is-${tone} is-visible`;
    toastText.innerHTML = htmlContent;
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, duration);
  }

  function persistSettings(patch) {
    settings = Config.sanitizeSettings({ ...settings, ...patch });
    updatePillUI();
    try {
      STORAGE_AREA.set(patch, () => {
        void chrome.runtime.lastError;
        try {
          chrome.runtime.sendMessage({ type: 'FOCUS_CELL_BADGE_SYNC', settings }, () => {
            void chrome.runtime.lastError;
          });
        } catch (_) {}
      });
    } catch (_) {
      // Extension context may have been reloaded; ignore cleanly until page refresh
    }
  }

  // ---------------------------------------------------------------------------
  // Clipboard & Native Name-Box Navigation
  // ---------------------------------------------------------------------------
  function copyTextToClipboard(text) {
    if (!text) return false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
      return true;
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      return true;
    } catch (_) {
      return false;
    }
  }

  function quickCopyActiveCoordinate() {
    if (!settings.extensionEnabled || !settings.quickCopyEnabled) return;
    const coord = readActiveCellLabel() || lastActiveCellLabel;
    if (!coord) {
      showToast('Select a cell first to copy coordinate', 'warn', 1300);
      return;
    }
    copyTextToClipboard(coord);
    showToast(`Copied <strong>${escapeHtml(coord)}</strong> to clipboard`, 'on', 1200);
  }

  function jumpToCellAddress(cellAddress, options = {}) {
    const nb = document.getElementById('t-name-box');
    if (!nb || !cellAddress) {
      copyTextToClipboard(cellAddress);
      if (!options.silent) {
        showToast(`Copied <strong>${escapeHtml(cellAddress)}</strong> — paste in Name Box`, 'warn', 1600);
      }
      return;
    }
    try {
      nb.focus();
      nb.value = cellAddress;
      nb.dispatchEvent(new Event('input', { bubbles: true }));
      nb.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true
      }));
      nb.dispatchEvent(new KeyboardEvent('keyup', {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
      }));
      if (!options.silent) {
        showToast(`Back to <strong>${escapeHtml(cellAddress)}</strong> (Col ${escapeHtml(Config.parseCellAddress(cellAddress)?.col || '')})`, 'on', 1250);
      }
      setTimeout(() => {
        syncActiveCellState();
        if (isOverlayWanted()) scheduleDetect({ preferFull: true, burst: true });
      }, 90);
    } catch (_) {
      copyTextToClipboard(cellAddress);
      if (!options.silent) showToast(`Copied <strong>${escapeHtml(cellAddress)}</strong>`, 'warn', 1400);
    }
  }

  function setAnchorFromCurrent(pinned = true) {
    if (!settings.extensionEnabled || !settings.anchorEnabled) return;
    const label = readActiveCellLabel() || lastActiveCellLabel;
    const parsed = Config.parseCellAddress(label);
    if (!parsed) {
      showToast('Select a valid cell (e.g. D14) to pin anchor', 'warn', 1400);
      return;
    }
    if (pinned && anchorInfo && anchorInfo.pinned && anchorInfo.col === parsed.col) {
      anchorInfo = null;
      updatePillUI();
      showToast('Column Anchor cleared', 'off', 1100);
      return;
    }
    anchorInfo = { ...parsed, pinned };
    updatePillUI();
    if (pinned) {
      showToast(`Pinned entry column <strong>Col ${escapeHtml(parsed.col)}</strong> (${escapeHtml(parsed.cell)})`, 'on', 1500);
    }
  }

  // ---------------------------------------------------------------------------
  // Smart Data Validation Engine (Local Check — zero sheet data mutation)
  // ---------------------------------------------------------------------------
  function getSeenMapForCol(col) {
    let map = seenValuesByCol.get(col);
    if (!map) {
      map = new Map();
      seenValuesByCol.set(col, map);
    }
    return map;
  }

  function recordSeenValue(col, cell, rawValue) {
    const val = cleanCellText(rawValue);
    const map = getSeenMapForCol(col);

    // If this cell previously held a different value, release its old key so re-use isn't a false duplicate
    const prev = cellValuesByAddr.get(cell);
    if (prev && prev.col === col && map.get(prev.key) === cell) {
      map.delete(prev.key);
    }

    if (!val) {
      cellValuesByAddr.delete(cell);
      return;
    }

    const key = val.toLowerCase();
    cellValuesByAddr.set(cell, { col, key });
    if (cellValuesByAddr.size > 2000) {
      const oldestCell = cellValuesByAddr.keys().next().value;
      cellValuesByAddr.delete(oldestCell);
    }

    if (!map.has(key)) {
      if (map.size > 1000) {
        const oldest = map.keys().next().value;
        map.delete(oldest);
      }
      map.set(key, cell);
    }
  }

  function cancelValidationDebounce() {
    if (validationDebounceTimer) {
      clearTimeout(validationDebounceTimer);
      validationDebounceTimer = null;
    }
  }

  function clearValidationCaches() {
    seenValuesByCol.clear();
    cellValuesByAddr.clear();
    cancelValidationDebounce();
  }

  function showValidationPopup(cellAddr, result, duration = 3600) {
    if (!settings.extensionEnabled || !settings.validationEnabled || !result || result.ok) return;
    const issueKey = `${cellAddr}:${result.code}:${result.message}`;
    lastValidationIssueKey = issueKey;

    if (valPopupTimer) clearTimeout(valPopupTimer);
    valTitle.textContent = result.title || 'Check Value';
    valCellBadge.textContent = cellAddr || '';
    valCellBadge.style.display = cellAddr ? 'inline-flex' : 'none';
    valMsg.textContent = result.message || '';
    valPopup.hidden = false;
    valPopup.style.display = 'flex';
    // Force reflow for crisp pop-in transition
    void valPopup.offsetWidth;
    valPopup.classList.add('is-visible');
    pill.classList.add('has-val-alert');

    valPopupTimer = setTimeout(() => {
      hideValidationPopup();
    }, duration);
  }

  function hideValidationPopup() {
    cancelValidationDebounce();
    if (valPopupTimer) {
      clearTimeout(valPopupTimer);
      valPopupTimer = null;
    }
    lastValidationIssueKey = '';
    valPopup.classList.remove('is-visible');
    valPopup.hidden = true;
    valPopup.style.display = 'none';
    pill.classList.remove('has-val-alert');
  }

  function validateCellAgainstRules(parsed, rawValue, options = {}) {
    if (!settings.extensionEnabled || !settings.validationEnabled || !parsed) return;
    const rules = Array.isArray(settings.validationRules) ? settings.validationRules : [];
    const matching = rules.filter((r) => r && r.col === parsed.col);
    if (!matching.length) return;

    const cleanVal = cleanCellText(rawValue);
    let firstFailure = null;

    for (const rule of matching) {
      const seenMap = rule.type === 'unique' ? getSeenMapForCol(parsed.col) : undefined;
      const res = Config.validateCellValue(cleanVal, rule, { seenMap, cell: parsed.cell });
      if (!res.ok) {
        firstFailure = res;
        break;
      }
    }

    if (firstFailure) {
      if (options.live) {
        // Suppress errors that can naturally resolve as user keeps typing the value
        const suppressLive = new Set([
          'too_short', 'blank', 'not_gt', 'not_gte', 'not_equal',
          'out_of_range', 'bad_email', 'bad_domain', 'bad_date',
          'not_in_list', 'regex_fail', 'missing_text', 'bad_prefix',
          'bad_suffix', 'duplicate'
        ]);
        if (suppressLive.has(firstFailure.code)) return;
        const key = `${parsed.cell}:${firstFailure.code}:${firstFailure.message}`;
        if (key === lastValidationIssueKey) return;
      }
      showValidationPopup(parsed.cell, firstFailure, options.live ? 2600 : 4000);
    } else {
      // Valid value: record for duplicate tracking on commit (including releasing old key on clear)
      if (!options.live) {
        recordSeenValue(parsed.col, parsed.cell, cleanVal);
      }
      if (lastValidationIssueKey.startsWith(`${parsed.cell}:`)) {
        hideValidationPopup();
      }
    }
  }

  function scheduleLiveValidation() {
    if (!settings.extensionEnabled || !settings.validationEnabled) return;
    if (validationDebounceTimer) clearTimeout(validationDebounceTimer);
    validationDebounceTimer = setTimeout(() => {
      validationDebounceTimer = null;
      const parsed = Config.parseCellAddress(readActiveCellLabel() || lastActiveCellLabel);
      if (!parsed) return;
      const editor = document.querySelector('#waffle-rich-text-editor');
      if (!editor) return;
      const focused = document.activeElement === editor || editor.contains(document.activeElement);
      if (!focused) return;
      const liveVal = cleanCellText(editor.textContent);
      validateCellAgainstRules(parsed, liveVal, { live: true });
    }, 220);
  }

  function isExternalUiInputFocused() {
    const el = shadow.activeElement || document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function isCellEditorFocused() {
    const editor = document.querySelector('#waffle-rich-text-editor');
    if (!editor) return false;
    return document.activeElement === editor || editor.contains(document.activeElement);
  }

  function clampPillIntoViewport() {
    if (!pill.style.left || pill.style.transform !== 'none') return;
    const maxLeft = Math.max(8, window.innerWidth - pill.offsetWidth - 8);
    const maxTop = Math.max(6, window.innerHeight - pill.offsetHeight - 8);
    const curLeft = parseFloat(pill.style.left) || 8;
    const curTop = parseFloat(pill.style.top) || 10;
    pill.style.left = `${Math.min(maxLeft, Math.max(8, curLeft))}px`;
    pill.style.top = `${Math.min(maxTop, Math.max(6, curTop))}px`;
  }

  function endPillDrag() {
    if (!pillDragState) return;
    pillDragState = null;
    pill.classList.remove('is-dragging');
  }
  function readActiveCellLabel() {
    const nb = document.getElementById('t-name-box');
    if (!nb) return '';
    const val = (nb.value !== undefined ? nb.value : nb.textContent || '').trim();
    if (!val || val.length > 24) return '';
    return val;
  }

  function normalizeCellAddress(value) {
    const parsed = Config.parseCellAddress(value);
    return parsed ? parsed.cell : String(value || '').trim();
  }

  function syncActiveCellState() {
    const next = readActiveCellLabel();
    if (next === lastActiveCellLabel) return false;
    cancelValidationDebounce();
    lastActiveCellLabel = next;
    lastActiveParsed = Config.parseCellAddress(next);
    updatePillUI();

    if (formulaSyncTimer) clearTimeout(formulaSyncTimer);
    if (settings.requiredColsEnabled) {
      formulaSyncTimer = setTimeout(syncCurrentCellCompletionFromFormulaBar, 90);
    }
    return true;
  }

  function syncNameBoxObserver() {
    if (cellBadgeObserver) {
      cellBadgeObserver.disconnect();
      cellBadgeObserver = null;
    }
    const nb = document.getElementById('t-name-box');
    if (!nb) return;
    lastActiveCellLabel = readActiveCellLabel();
    lastActiveParsed = Config.parseCellAddress(lastActiveCellLabel);
    updatePillUI();

    cellBadgeObserver = new MutationObserver(() => {
      if (!settings.extensionEnabled) return;
      if (syncActiveCellState() && isOverlayWanted()) {
        scheduleDetect({ preferFull: false, burst: true });
      }
    });
    cellBadgeObserver.observe(nb, { attributes: true, childList: true, characterData: true, subtree: true });
  }

  // ---------------------------------------------------------------------------
  // Overlay Rendering (Crosshair, Auto Color Cell & Reading Ruler)
  // ---------------------------------------------------------------------------
  function hideFocusOverlay() {
    viewport.classList.remove('is-visible');
    viewport.hidden = true;
    viewport.style.display = 'none';
    viewport.style.width = '0px';
    viewport.style.height = '0px';
  }

  function hideAutoOverlay() {
    autoViewport.classList.remove('is-visible');
    autoViewport.hidden = true;
    autoViewport.style.display = 'none';
    autoViewport.style.width = '0px';
    autoViewport.style.height = '0px';
  }

  function hideOverlay() {
    clearDetectTimers();
    hideFocusOverlay();
    hideAutoOverlay();
  }

  function cancelRulerRaf() {
    if (rulerRafId) {
      cancelAnimationFrame(rulerRafId);
      rulerRafId = null;
    }
  }

  function hideRuler(options = {}) {
    cancelRulerRaf();
    rulerViewport.classList.remove('is-visible');
    rulerViewport.hidden = true;
    rulerViewport.style.display = 'none';
    rulerViewport.style.width = '0px';
    rulerViewport.style.height = '0px';
    rulerBar.style.transform = 'translate3d(0, -9999px, 0)';
    if (options.clearPointer) {
      lastPointerX = null;
      lastPointerY = null;
    }
  }

  function updateReadingRuler() {
    if (!settings.extensionEnabled || !settings.rulerEnabled) {
      hideRuler({ clearPointer: true });
      return;
    }
    if (lastPointerY === null) {
      hideRuler();
      return;
    }
    const surface = findGridSurface();
    if (!surface || surface.clipRect.width < 40 || surface.clipRect.height < 40) {
      hideRuler();
      return;
    }
    const c = surface.clipRect;
    if (
      lastPointerY < c.top || lastPointerY > c.top + c.height ||
      (lastPointerX !== null && (lastPointerX < c.left || lastPointerX > c.left + c.width))
    ) {
      hideRuler();
      return;
    }
    rulerViewport.hidden = false;
    rulerViewport.style.display = 'block';
    rulerViewport.style.left = `${c.left}px`;
    rulerViewport.style.top = `${c.top}px`;
    rulerViewport.style.width = `${c.width}px`;
    rulerViewport.style.height = `${c.height}px`;

    const h = settings.rulerHeight;
    const relY = Math.max(0, Math.min(c.height - h, lastPointerY - c.top - h / 2));
    rulerBar.style.transform = `translate3d(0, ${relY}px, 0)`;
    rulerViewport.classList.add('is-visible');
  }

  function setBox(el, left, top, width, height, visible) {
    if (!visible || width <= 0 || height <= 0) {
      el.style.opacity = '0';
      el.style.width = '0px';
      el.style.height = '0px';
      return;
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.opacity = '1';
  }

  function renderFocusLayer(cellRect, clipRect) {
    if (!settings.extensionEnabled || !settings.focusActive || !cellRect || !clipRect) {
      hideFocusOverlay();
      return;
    }

    viewport.hidden = false;
    viewport.style.display = 'block';
    viewport.style.left = `${clipRect.left}px`;
    viewport.style.top = `${clipRect.top}px`;
    viewport.style.width = `${clipRect.width}px`;
    viewport.style.height = `${clipRect.height}px`;

    const relLeft = cellRect.left - clipRect.left;
    const relTop = cellRect.top - clipRect.top;
    const relRight = relLeft + cellRect.width;
    const relBottom = relTop + cellRect.height;

    const cW = clipRect.width;
    const cH = clipRect.height;

    if (relRight <= 0 || relBottom <= 0 || relLeft >= cW || relTop >= cH) {
      hideFocusOverlay();
      return;
    }

    const x1 = Math.max(0, relLeft);
    const y1 = Math.max(0, relTop);
    const x2 = Math.min(cW, relRight);
    const y2 = Math.min(cH, relBottom);
    const cellW = Math.max(0, x2 - x1);
    const cellH = Math.max(0, y2 - y1);

    const mode = settings.mode;
    const showRow = mode === 'crosshair' || mode === 'row' || mode === 'spotlight';
    const showCol = mode === 'crosshair' || mode === 'col' || mode === 'spotlight';
    const showDim = mode === 'spotlight';

    setBox(bandRowLeft, 0, y1, x1, cellH, showRow);
    setBox(bandRowRight, x2, y1, cW - x2, cellH, showRow);
    setBox(bandColTop, x1, 0, cellW, y1, showCol);
    setBox(bandColBottom, x1, y2, cellW, cH - y2, showCol);

    setBox(dimTL, 0, 0, x1, y1, showDim);
    setBox(dimTR, x2, 0, cW - x2, y1, showDim);
    setBox(dimBL, 0, y2, x1, cH - y2, showDim);
    setBox(dimBR, x2, y2, cW - x2, cH - y2, showDim);

    setBox(activeRing, x1, y1, cellW, cellH, Boolean(settings.showActiveBorder));
    viewport.classList.add('is-visible');
  }

  function renderAutoLayer(cellRect, clipRect) {
    if (!isFollowWanted() || !cellRect || !clipRect) {
      hideAutoOverlay();
      return;
    }

    const pinnedAddress = Config.parseCellAddress(lockedFocusCell)?.cell;
    const activeAddress = Config.parseCellAddress(lastActiveCellLabel)?.cell;
    if (settings.focusActive && pinnedAddress && pinnedAddress === activeAddress) {
      hideAutoOverlay();
      return;
    }

    autoViewport.hidden = false;
    autoViewport.style.display = 'block';
    autoViewport.style.left = `${clipRect.left}px`;
    autoViewport.style.top = `${clipRect.top}px`;
    autoViewport.style.width = `${clipRect.width}px`;
    autoViewport.style.height = `${clipRect.height}px`;

    const relLeft = cellRect.left - clipRect.left;
    const relTop = cellRect.top - clipRect.top;
    const relRight = relLeft + cellRect.width;
    const relBottom = relTop + cellRect.height;

    const cW = clipRect.width;
    const cH = clipRect.height;

    if (relRight <= 0 || relBottom <= 0 || relLeft >= cW || relTop >= cH) {
      hideAutoOverlay();
      return;
    }

    const x1 = Math.max(0, relLeft);
    const y1 = Math.max(0, relTop);
    const x2 = Math.min(cW, relRight);
    const y2 = Math.min(cH, relBottom);
    const cellW = Math.max(0, x2 - x1);
    const cellH = Math.max(0, y2 - y1);

    const scope = settings.autoColorScope || 'both';
    const showRow = isPeeking && !settings.autoColorEnabled ? true : (scope === 'row' || scope === 'both');
    const showCol = isPeeking && !settings.autoColorEnabled ? true : (scope === 'col' || scope === 'both');

    setBox(autoBandRowLeft, 0, y1, x1, cellH, showRow);
    setBox(autoBandRowRight, x2, y1, cW - x2, cellH, showRow);
    setBox(autoBandColTop, x1, 0, cellW, y1, showCol);
    setBox(autoBandColBottom, x1, y2, cellW, cH - y2, showCol);

    setBox(autoActiveRing, x1, y1, cellW, cellH, Boolean(settings.showActiveBorder));
    autoViewport.classList.add('is-visible');
  }

  function refreshLockedFocusLayer() {
    if (!settings.extensionEnabled || !settings.focusActive || !lockedFocusRect) {
      hideFocusOverlay();
      return;
    }
    const surface = findGridSurface();
    if (!surface || surface.clipRect.width < 40 || surface.clipRect.height < 40) return;
    renderFocusLayer(resolvePinnedFocusRect(surface), surface.clipRect);
  }

  function captureFocusScrollSnapshot(surface) {
    const ancestors = [];
    for (let el = surface && surface.canvas; el && el.parentElement; el = el.parentElement) {
      const style = window.getComputedStyle(el);
      const scrollable = /(auto|scroll|overlay)/.test(`${style.overflowX} ${style.overflowY}`);
      if (scrollable && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
        ancestors.push({ el, left: el.scrollLeft, top: el.scrollTop });
      }
      if (el === document.body) break;
    }
    return {
      windowX: window.scrollX,
      windowY: window.scrollY,
      canvasLeft: surface?.canvasRect?.left || 0,
      canvasTop: surface?.canvasRect?.top || 0,
      ancestors
    };
  }

  function getPinnedScrollOffset() {
    if (!lockedFocusScrollSnapshot) return { x: 0, y: 0 };
    const snapshot = lockedFocusScrollSnapshot;
    let x = window.scrollX - snapshot.windowX;
    let y = window.scrollY - snapshot.windowY;
    for (const entry of snapshot.ancestors) {
      if (!entry.el || !entry.el.isConnected) continue;
      x += entry.el.scrollLeft - entry.left;
      y += entry.el.scrollTop - entry.top;
    }
    return { x, y };
  }

  function resolvePinnedFocusRect(surface) {
    if (!lockedFocusRect) return null;
    if (!lockedFocusScrollSnapshot) return { ...lockedFocusRect };
    const offset = getPinnedScrollOffset();
    const canvasDeltaX = surface ? surface.canvasRect.left - lockedFocusScrollSnapshot.canvasLeft : 0;
    const canvasDeltaY = surface ? surface.canvasRect.top - lockedFocusScrollSnapshot.canvasTop : 0;
    const leftShift = Math.abs(canvasDeltaX) > 0.5 ? canvasDeltaX : -offset.x;
    const topShift = Math.abs(canvasDeltaY) > 0.5 ? canvasDeltaY : -offset.y;
    return { ...lockedFocusRect, left: lockedFocusRect.left + leftShift, top: lockedFocusRect.top + topShift };
  }

  // ---------------------------------------------------------------------------
  // Grid Surface & Active Cell Detection
  // ---------------------------------------------------------------------------
  function findGridSurface() {
    const container =
      document.getElementById('waffle-grid-container') ||
      document.querySelector('.grid-container') ||
      document.querySelector('#docs-editor');

    const canvases = container
      ? Array.from(container.querySelectorAll('canvas'))
      : Array.from(document.querySelectorAll('canvas'));

    let bestCanvas = null;
    let bestArea = 0;

    for (const c of canvases) {
      if (c.width < 100 || c.height < 100) continue;
      const r = c.getBoundingClientRect();
      if (r.width < 160 || r.height < 120) continue;
      const area = r.width * r.height;
      if (area > bestArea) {
        bestArea = area;
        bestCanvas = c;
      }
    }

    if (!bestCanvas) return null;

    const canvasRect = bestCanvas.getBoundingClientRect();
    let clipRect = {
      left: canvasRect.left,
      top: canvasRect.top,
      right: canvasRect.right,
      bottom: canvasRect.bottom
    };

    if (container) {
      const cr = container.getBoundingClientRect();
      if (cr.width > 160 && cr.height > 120) {
        clipRect = {
          left: Math.max(clipRect.left, cr.left),
          top: Math.max(clipRect.top, cr.top),
          right: Math.min(clipRect.right, cr.right),
          bottom: Math.min(clipRect.bottom, cr.bottom)
        };
      }
    }

    clipRect.left = Math.max(0, clipRect.left);
    clipRect.top = Math.max(0, clipRect.top);
    clipRect.right = Math.min(window.innerWidth, clipRect.right);
    clipRect.bottom = Math.min(window.innerHeight, clipRect.bottom);

    return {
      canvas: bestCanvas,
      canvasRect,
      clipRect: {
        left: clipRect.left,
        top: clipRect.top,
        width: Math.max(0, clipRect.right - clipRect.left),
        height: Math.max(0, clipRect.bottom - clipRect.top)
      }
    };
  }

  function detectFromDomBorders(clipRect) {
    const selectors = [
      '#waffle-grid-container .active-cell-border',
      '#waffle-grid-container .selection-border',
      '.grid-container .active-cell-border',
      '.grid-container .selection-border'
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      if (!nodes.length) continue;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let found = 0;
      for (const el of nodes) {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          continue;
        }
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.right < clipRect.left || r.left > clipRect.left + clipRect.width) continue;
        if (r.bottom < clipRect.top || r.top > clipRect.top + clipRect.height) continue;
        minX = Math.min(minX, r.left);
        minY = Math.min(minY, r.top);
        maxX = Math.max(maxX, r.right);
        maxY = Math.max(maxY, r.bottom);
        found++;
      }
      const w = maxX - minX;
      const h = maxY - minY;
      if (found > 0 && w >= 12 && h >= 10 && w < clipRect.width * 0.98 && h < clipRect.height * 0.98) {
        return { left: minX, top: minY, width: w, height: h };
      }
    }
    return null;
  }

  function detectFromActiveEditor(clipRect) {
    const editor = document.querySelector('#waffle-rich-text-editor, .cell-input');
    if (!editor) return null;
    const holder = editor.closest('.input-box') || editor;
    const r = holder.getBoundingClientRect();
    if (r.width < 12 || r.height < 10) return null;
    if (r.left < clipRect.left - 5 || r.top < clipRect.top - 5) return null;
    if (r.left > clipRect.left + clipRect.width || r.top > clipRect.top + clipRect.height) return null;
    if (r.top < 10 && r.left < 10) return null;
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  function isBorderBlueStrong(r, g, b) {
    return b >= 145 && (b - r) >= 62 && (b - g) >= 30 && r <= 128 && g >= 50 && g <= 188;
  }

  function isBorderBlueSoft(r, g, b) {
    return b >= 145 && (b - r) >= 42 && (b - g) >= 18 && r <= 178 && g >= 50 && g <= 212;
  }

  function findSelectionRectInBuffer(data, bufW, bufH, dprX, dprY, seedX, seedY) {
    const isStrong = (x, y) => {
      if (x < 0 || y < 0 || x >= bufW || y >= bufH) return false;
      const idx = (y * bufW + x) * 4;
      return isBorderBlueStrong(data[idx], data[idx + 1], data[idx + 2]);
    };

    const isSoft = (x, y) => {
      if (x < 0 || y < 0 || x >= bufW || y >= bufH) return false;
      const idx = (y * bufW + x) * 4;
      return isBorderBlueSoft(data[idx], data[idx + 1], data[idx + 2]);
    };

    const edgeRatioH = (x1, x2, y) => {
      if (x2 <= x1 || y < 0 || y >= bufH) return 0;
      const step = Math.max(1, Math.floor((x2 - x1) / 36));
      let hits = 0;
      let total = 0;
      for (let x = x1; x <= x2; x += step) {
        total++;
        if (isSoft(x, y) || isSoft(x, y - 1) || isSoft(x, y + 1)) hits++;
      }
      return total ? hits / total : 0;
    };

    const edgeRatioV = (y1, y2, x) => {
      if (y2 <= y1 || x < 0 || x >= bufW) return 0;
      const step = Math.max(1, Math.floor((y2 - y1) / 28));
      let hits = 0;
      let total = 0;
      for (let y = y1; y <= y2; y += step) {
        total++;
        if (isSoft(x, y) || isSoft(x - 1, y) || isSoft(x + 1, y)) hits++;
      }
      return total ? hits / total : 0;
    };

    const interiorIsMostlyNotSolidBlue = (x1, y1, x2, y2) => {
      const w = x2 - x1;
      const h = y2 - y1;
      if (w < 12 || h < 10) return false;
      const padX = Math.max(3, Math.round(5 * dprX));
      const padY = Math.max(3, Math.round(5 * dprY));
      if (x1 + padX >= x2 - padX || y1 + padY >= y2 - padY) return true;

      let blueCount = 0;
      let samples = 0;
      for (let r = 1; r <= 3; r++) {
        const sy = Math.round(y1 + padY + ((h - 2 * padY) * r) / 4);
        for (let c = 1; c <= 4; c++) {
          const sx = Math.round(x1 + padX + ((w - 2 * padX) * c) / 5);
          samples++;
          if (isStrong(sx, sy)) blueCount++;
        }
      }
      return blueCount / Math.max(1, samples) < 0.45;
    };

    const validateAndSnap = (candX1, candY1, candX2, candY2) => {
      const minW = Math.round(14 * dprX);
      const minH = Math.round(11 * dprY);
      if (candX2 - candX1 < minW || candY2 - candY1 < minH) return null;
      if (candX2 - candX1 > bufW * 0.985 && candY2 - candY1 > bufH * 0.985) return null;

      let thickness = 0;
      const midX = Math.round((candX1 + candX2) / 2);
      for (let dy = -1; dy <= Math.ceil(9 * dprY); dy++) {
        if (isStrong(midX, candY1 + dy)) thickness++;
        else if (thickness > 0) break;
      }
      if (thickness > Math.max(8, Math.ceil(7 * dprY))) return null;

      const rTop = edgeRatioH(candX1 + 2, candX2 - 2, candY1);
      const rBot = edgeRatioH(candX1 + 2, candX2 - 2, candY2);
      const rLeft = edgeRatioV(candY1 + 2, candY2 - 2, candX1);
      const rRight = edgeRatioV(candY1 + 2, candY2 - 2, candX2);

      if (rTop < 0.62 || rBot < 0.62 || rLeft < 0.62 || rRight < 0.62) return null;
      if (!interiorIsMostlyNotSolidBlue(candX1, candY1, candX2, candY2)) return null;

      let top = candY1;
      while (top > 0 && isSoft(midX, top - 1) && candY1 - top < 4) top--;
      let bot = candY2;
      while (bot < bufH - 1 && isSoft(midX, bot + 1) && bot - candY2 < 4) bot++;
      const midY = Math.round((top + bot) / 2);
      let left = candX1;
      while (left > 0 && isSoft(left - 1, midY) && candX1 - left < 4) left--;
      let right = candX2;
      while (right < bufW - 1 && isSoft(right + 1, midY) && right - candX2 < 4) right++;

      return { x1: left, y1: top, x2: right, y2: bot, score: rTop + rBot + rLeft + rRight };
    };

    if (
      typeof seedX === 'number' && typeof seedY === 'number' &&
      seedX >= 0 && seedY >= 0 && seedX < bufW && seedY < bufH
    ) {
      const sx = Math.round(seedX);
      const sy = Math.round(seedY);
      const maxScanX = Math.min(bufW - 1, Math.round(620 * dprX));
      const maxScanY = Math.min(bufH - 1, Math.round(320 * dprY));

      let top = -1, bot = -1, left = -1, right = -1;
      for (let d = 1; d <= maxScanY; d++) {
        if (top === -1 && sy - d >= 0 && isStrong(sx, sy - d)) top = sy - d;
        if (bot === -1 && sy + d < bufH && isStrong(sx, sy + d)) bot = sy + d;
        if (top !== -1 && bot !== -1) break;
      }
      for (let d = 1; d <= maxScanX; d++) {
        if (left === -1 && sx - d >= 0 && isStrong(sx - d, sy)) left = sx - d;
        if (right === -1 && sx + d < bufW && isStrong(sx + d, sy)) right = sx + d;
        if (left !== -1 && right !== -1) break;
      }
      if (top !== -1 && bot !== -1 && left !== -1 && right !== -1) {
        const hit = validateAndSnap(left, top, right, bot);
        if (hit) return hit;
      }
    }

    const minRun = Math.max(12, Math.round(22 * dprX));
    const maxEdgeSpanY = Math.round(bufH * 0.96);
    const stepY = Math.max(1, Math.round(2 * dprY));
    const stepX = Math.max(1, Math.round(2 * dprX));

    let best = null;
    const seenKeys = new Set();

    for (let y = 0; y < bufH; y += stepY) {
      let x = 0;
      while (x < bufW) {
        if (!isStrong(x, y)) {
          x += stepX;
          continue;
        }
        let runStart = x;
        while (runStart > 0 && isSoft(runStart - 1, y)) runStart--;
        let runEnd = x;
        while (runEnd < bufW - 1 && isSoft(runEnd + 1, y)) runEnd++;

        if (runEnd - runStart >= minRun) {
          const probeX = Math.round((runStart + runEnd) / 2);
          let vThick = 0;
          for (let ty = -2; ty <= Math.ceil(8 * dprY); ty++) {
            if (isStrong(probeX, y + ty)) vThick++;
          }
          if (vThick <= Math.max(7, Math.ceil(6 * dprY))) {
            let traceL = runStart;
            let traceR = runEnd;
            const probeY = Math.min(bufH - 1, y + Math.max(4, Math.round(5 * dprY)));
            for (let dx = -2; dx <= 2; dx++) {
              if (isStrong(runStart + dx, probeY)) { traceL = runStart + dx; break; }
            }
            for (let dx = -2; dx <= 2; dx++) {
              if (isStrong(runEnd + dx, probeY)) { traceR = runEnd + dx; break; }
            }

            if (isSoft(traceL, probeY) && isSoft(traceR, probeY)) {
              const limitY = Math.min(bufH - 1, y + maxEdgeSpanY);
              let endY = probeY;
              let miss = 0;
              for (let yy = probeY; yy <= limitY; yy++) {
                const lHit = isSoft(traceL, yy) || isSoft(traceL + 1, yy) || isSoft(traceL - 1, yy);
                const rHit = isSoft(traceR, yy) || isSoft(traceR + 1, yy) || isSoft(traceR - 1, yy);
                if (lHit && rHit) {
                  endY = yy;
                  miss = 0;
                } else {
                  miss++;
                  if (miss > 4) break;
                }
              }

              const key = `${Math.round(traceL / 4)}:${Math.round(y / 4)}:${Math.round(traceR / 4)}:${Math.round(endY / 4)}`;
              if (!seenKeys.has(key) && endY - y >= Math.round(11 * dprY)) {
                seenKeys.add(key);
                const hit = validateAndSnap(traceL, y, traceR, endY);
                if (hit && (!best || hit.score > best.score + 0.08)) {
                  best = hit;
                  if (hit.score >= 3.85) return best;
                }
              }
            }
          }
        }
        x = runEnd + stepX;
      }
    }

    return best;
  }

  function detectFromCanvas(surface, options = {}) {
    const { canvas, canvasRect } = surface;
    const dprX = canvas.width / canvasRect.width;
    const dprY = canvas.height / canvasRect.height;

    let ctx;
    try {
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    } catch (_) {
      return null;
    }
    if (!ctx) return null;

    const readSubRect = (cssX, cssY, cssW, cssH, seedCssX, seedCssY) => {
      const rx = Math.max(0, Math.floor(cssX * dprX));
      const ry = Math.max(0, Math.floor(cssY * dprY));
      const rw = Math.min(canvas.width - rx, Math.ceil(cssW * dprX));
      const rh = Math.min(canvas.height - ry, Math.ceil(cssH * dprY));
      if (rw < 20 || rh < 20) return null;

      let img;
      try {
        img = ctx.getImageData(rx, ry, rw, rh);
      } catch (_) {
        if (!canvasBlockedWarned) {
          canvasBlockedWarned = true;
          showToast('Canvas read restricted by browser settings', 'warn', 2400);
        }
        return null;
      }

      const sx = typeof seedCssX === 'number' ? (seedCssX * dprX) - rx : undefined;
      const sy = typeof seedCssY === 'number' ? (seedCssY * dprY) - ry : undefined;
      const hit = findSelectionRectInBuffer(img.data, rw, rh, dprX, dprY, sx, sy);
      if (!hit) return null;

      return {
        left: canvasRect.left + (rx + hit.x1) / dprX,
        top: canvasRect.top + (ry + hit.y1) / dprY,
        width: (hit.x2 - hit.x1) / dprX,
        height: (hit.y2 - hit.y1) / dprY
      };
    };

    if (!options.preferFull && options.seed) {
      const sx = options.seed.x - canvasRect.left;
      const sy = options.seed.y - canvasRect.top;
      if (sx >= 0 && sy >= 0 && sx <= canvasRect.width && sy <= canvasRect.height) {
        const res = readSubRect(sx - 280, sy - 140, 560, 280, sx, sy);
        if (res) return res;
      }
    }

    if (!options.preferFull && lastCellRect) {
      const lx = lastCellRect.left - canvasRect.left;
      const ly = lastCellRect.top - canvasRect.top;
      const padX = Math.max(220, lastCellRect.width * 1.8);
      const padY = Math.max(120, lastCellRect.height * 2.5);
      const res = readSubRect(
        lx - padX,
        ly - padY,
        lastCellRect.width + padX * 2,
        lastCellRect.height + padY * 2
      );
      if (res) return res;
    }

    return readSubRect(0, 0, canvasRect.width, canvasRect.height);
  }

  function runDetection(options = {}) {
    if (!isOverlayWanted()) {
      hideOverlay();
      return false;
    }

    const surface = findGridSurface();
    if (!surface || surface.clipRect.width < 40 || surface.clipRect.height < 40) {
      if (settings.focusActive) hideFocusOverlay();
      if (isFollowWanted()) hideAutoOverlay();
      return false;
    }

    syncActiveCellState();

    // Focus captures one cell. Auto Color keeps scanning and following the current selection.
    const needsFocusCapture = Boolean(settings.focusActive && !lockedFocusRect);
    const needLiveScan = Boolean(options.captureLock) || isFollowWanted() || settings.focusActive || needsFocusCapture;
    if (!needLiveScan) {
      hideAutoOverlay();
      if (settings.focusActive && lockedFocusRect) {
        renderFocusLayer(resolvePinnedFocusRect(surface), surface.clipRect);
        return true;
      }
      hideFocusOverlay();
      return false;
    }

    let rect = detectFromDomBorders(surface.clipRect);
    if (!rect) {
      rect = detectFromCanvas(surface, {
        preferFull: Boolean(options.preferFull),
        seed: options.seed || lastClickPoint
      });
    }
    if (!rect) {
      rect = detectFromActiveEditor(surface.clipRect);
    }

    if (rect) {
      const activeAddress = Config.parseCellAddress(lastActiveCellLabel)?.cell || lastActiveCellLabel;
      if (
        options.scroll && settings.focusActive && lockedFocusRect && lastCellRect &&
        lastDetectedCellAddress && lastDetectedCellAddress === activeAddress
      ) {
        // Keep the pinned cell aligned with the grid when Sheets scrolls its canvas content.
        // resolvePinnedFocusRect already applies the measurable canvas/ancestor translation.
        // Subtract that expected movement from the active cell's observed movement so the same
        // scroll delta is not applied twice (the old code did this when the canvas itself moved).
        const pinned = resolvePinnedFocusRect(surface);
        const scrollOffset = getPinnedScrollOffset();
        const canvasDeltaX = surface.canvasRect.left - lockedFocusScrollSnapshot.canvasLeft;
        const canvasDeltaY = surface.canvasRect.top - lockedFocusScrollSnapshot.canvasTop;
        lockedFocusRect = Config.reconcilePinnedFocusRect(
          pinned,
          { x: rect.left - lastCellRect.left, y: rect.top - lastCellRect.top },
          { x: canvasDeltaX, y: canvasDeltaY },
          scrollOffset
        );
        lockedFocusScrollSnapshot = captureFocusScrollSnapshot(surface);
      }
      lastCellRect = { ...rect };
      lastDetectedCellAddress = activeAddress;

      if (settings.focusActive && (options.captureLock || !lockedFocusRect)) {
        lockedFocusRect = { ...rect };
        lockedFocusScrollSnapshot = captureFocusScrollSnapshot(surface);
        if (lastActiveCellLabel) lockedFocusCell = normalizeCellAddress(lastActiveCellLabel);
        renderFocusLayer(resolvePinnedFocusRect(surface), surface.clipRect);
        updatePillUI();
      } else if (settings.focusActive && lockedFocusRect) {
        renderFocusLayer(resolvePinnedFocusRect(surface), surface.clipRect);
      }

      if (isFollowWanted()) {
        renderAutoLayer(rect, surface.clipRect);
      } else {
        hideAutoOverlay();
      }
      return true;
    }

    if (settings.focusActive && lockedFocusRect) {
      renderFocusLayer(resolvePinnedFocusRect(surface), surface.clipRect);
    } else if (settings.focusActive) {
      hideFocusOverlay();
    }
    lastCellRect = null;
    lastDetectedCellAddress = '';
    if (isFollowWanted()) hideAutoOverlay();
    return false;
  }

  function clearDetectTimers() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    for (const id of detectTimerIds) {
      clearTimeout(id);
    }
    detectTimerIds = [];
  }

  function scheduleDetect(options = {}) {
    if (!isOverlayWanted()) return;
    clearDetectTimers();

    rafId = requestAnimationFrame(() => {
      rafId = null;
      const found = runDetection(options);
      if (options.burst || !found) {
        detectTimerIds.push(
          setTimeout(() => runDetection({ ...options, preferFull: !found }), 42),
          setTimeout(() => runDetection({ ...options, preferFull: true }), 115)
        );
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Toggle Actions
  // ---------------------------------------------------------------------------
  function cancelPeekTimer() {
    if (peekDelayTimer) {
      clearTimeout(peekDelayTimer);
      peekDelayTimer = null;
    }
  }

  function endPeek() {
    cancelPeekTimer();
    if (!isPeeking) return;
    isPeeking = false;
    updatePillUI();
    if (!settings.autoColorEnabled) {
      hideAutoOverlay();
    }
    if (!settings.focusActive) {
      hideFocusOverlay();
    }
  }

  function toggleFocusMode(source = 'shortcut') {
    if (!settings.extensionEnabled) return;
    cancelPeekTimer();
    isPeeking = false;

    const nextActive = !settings.focusActive;
    const shortcutLabel = Config.formatShortcut(settings.shortcut);

    if (nextActive) {
      // Pin Focus to the selected cell; Auto Color remains free to follow later selections.
      lockedFocusRect = null;
      lockedFocusScrollSnapshot = null;
      lockedFocusCell = normalizeCellAddress(readActiveCellLabel() || lastActiveCellLabel);
      persistSettings({ focusActive: true });

      const seed = lastClickPoint && Date.now() - lastClickPoint.ts < 30000 ? lastClickPoint : null;
      const found = runDetection({ preferFull: !seed, seed, captureLock: true });
      scheduleDetect({ preferFull: true, seed, captureLock: true, burst: true });

      if (found) {
        showToast(
          `Focus ON${lockedFocusCell ? ` · <strong>${escapeHtml(lockedFocusCell)}</strong>` : ''} &nbsp;<kbd>${escapeHtml(shortcutLabel)}</kbd> to turn off`,
          'on',
          1700
        );
      } else {
        showToast(`Focus ON — pinning selected cell &nbsp;<kbd>${escapeHtml(shortcutLabel)}</kbd> to turn off`, 'on', 2000);
      }
    } else {
      lockedFocusRect = null;
      lockedFocusScrollSnapshot = null;
      lockedFocusCell = '';
      hideFocusOverlay();
      persistSettings({ focusActive: false });
      if (source !== 'silent') {
        showToast(
          settings.autoColorEnabled
            ? 'Focus OFF (Auto Color still following clicks)'
            : 'Focus OFF',
          'off',
          1350
        );
      }
    }
  }

  function setAutoColorEnabled(enabled, options = {}) {
    if (!settings.extensionEnabled || settings.autoColorEnabled === enabled) return;
    if (options.persist !== false) persistSettings({ autoColorEnabled: enabled });
    else settings.autoColorEnabled = enabled;
    if (enabled) scheduleDetect({ preferFull: true, burst: true });
    else hideAutoOverlay();
    updatePillUI();
    if (options.notify) {
      showToast(`Auto Color ${enabled ? 'ON' : 'OFF'} · ${escapeHtml(Config.formatShortcut(settings.autoColorShortcut))}`, enabled ? 'on' : 'off', 1300);
    }
  }

  function setMasterEnabled(nextEnabled) {
    if (nextEnabled === settings.extensionEnabled) return;
    cancelPeekTimer();
    isPeeking = false;

    if (!nextEnabled) {
      lastCellRect = null;
      lockedFocusRect = null;
      lockedFocusScrollSnapshot = null;
      lockedFocusCell = '';
      hideOverlay();
      hideRuler({ clearPointer: true });
      hideValidationPopup();
      persistSettings({ extensionEnabled: false, focusActive: false });
      showToast('SurajSheet completely OFF', 'off', 1300);
    } else {
      const shortcutLabel = Config.formatShortcut(settings.shortcut);
      persistSettings({ extensionEnabled: true });
      if (settings.rulerEnabled) updateReadingRuler();
      if (settings.autoColorEnabled) scheduleDetect({ preferFull: true, burst: true });
      showToast(`SurajSheet ON — press <kbd>${escapeHtml(shortcutLabel)}</kbd> to toggle Focus`, 'on', 1600);
    }
  }

  function setRulerEnabled(nextEnabled, options = {}) {
    const enabled = Boolean(nextEnabled);
    if (!enabled) {
      settings = Config.sanitizeSettings({ ...settings, rulerEnabled: false });
      hideRuler({ clearPointer: true });
      updatePillUI();
      if (options.persist !== false) {
        persistSettings({ rulerEnabled: false });
      }
      if (options.notify !== false) {
        showToast('Reading Ruler OFF', 'off', 1100);
      }
      return;
    }
    if (!settings.extensionEnabled) return;
    settings = Config.sanitizeSettings({ ...settings, rulerEnabled: true });
    updatePillUI();
    if (options.persist !== false) {
      persistSettings({ rulerEnabled: true });
    }
    updateReadingRuler();
    if (options.notify !== false) {
      showToast('Reading Ruler ON — move cursor to audit rows', 'on', 1400);
    }
  }

  function toggleRuler() {
    if (!settings.extensionEnabled) return;
    setRulerEnabled(!settings.rulerEnabled, { persist: true, notify: true });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // ---------------------------------------------------------------------------
  // Keyboard & Pointer Listeners (Capture phase)
  // ---------------------------------------------------------------------------
  window.addEventListener('paste', (e) => {
    if (!settings.extensionEnabled || !settings.validationEnabled || !e.clipboardData || isExternalUiInputFocused()) return;
    const text = e.clipboardData.getData('text/plain');
    if (text == null || text === '') return;
    const startCell = readActiveCellLabel() || lastActiveCellLabel;
    if (!Config.parseCellAddress(startCell)) return;
    // Read-only warning: never cancel or rewrite the user's paste.
    validatePastedGrid(text, startCell);
  }, true);

  window.addEventListener('keydown', (e) => {
    if (!settings.extensionEnabled) return;

    // The quick-jump input/buttons live in our Shadow DOM. Handle their keys
    // locally before the sheet's validation, row-gate, and shortcut handlers.
    const quickJumpFocused = shadow.activeElement === quickJumpInput ||
      shadow.activeElement === quickJumpSave ||
      shadow.activeElement === quickJumpAdd ||
      quickJumpList.contains(shadow.activeElement);
    if (quickJumpFocused) return;

    // 1. Main Focus Toggle Shortcut (default Alt+S)
    if (Config.matchesShortcut(e, settings.shortcut)) {
      cancelPeekTimer();
      e.preventDefault();
      e.stopPropagation();
      toggleFocusMode('shortcut');
      return;
    }

    // Auto Color Cell has its own toggle and shortcut; it never changes Focus Cell settings.
    if (Config.matchesShortcut(e, settings.autoColorShortcut)) {
      cancelPeekTimer();
      e.preventDefault();
      e.stopPropagation();
      setAutoColorEnabled(!settings.autoColorEnabled, { persist: true, notify: true });
      return;
    }

    // 2. Skip / Go to Next Complete Row Shortcut (default Alt+Shift+N, customizable!)
    if (Config.matchesShortcut(e, settings.nextRowShortcut)) {
      cancelPeekTimer();
      e.preventDefault();
      e.stopPropagation();
      skipToNextRow('shortcut');
      return;
    }

    // 3. Quick Copy Coordinate (Alt+C)
    if (settings.quickCopyEnabled && !e.repeat && e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && e.code === 'KeyC') {
      cancelPeekTimer();
      e.preventDefault();
      e.stopPropagation();
      quickCopyActiveCoordinate();
      return;
    }

    // 4. Pin/Unpin Data-Entry Anchor Column (Alt+P)
    if (settings.anchorEnabled && !e.repeat && e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && e.code === 'KeyP') {
      cancelPeekTimer();
      e.preventDefault();
      e.stopPropagation();
      setAnchorFromCurrent(true);
      return;
    }

    // 5. Peek Mode (Hold-to-Focus — works even when Focus Mode is locked elsewhere!)
    if (settings.peekModeEnabled && !settings.autoColorEnabled && Config.isModifierOnlyKey(e.key)) {
      if (Config.matchesPeekHold(e, settings.peekKey) && !isPeeking && !peekDelayTimer) {
        const delay = settings.peekKey === 'Alt+Shift' ? 70 : 170;
        peekDelayTimer = setTimeout(() => {
          peekDelayTimer = null;
          if (!settings.extensionEnabled || settings.autoColorEnabled) return;
          isPeeking = true;
          updatePillUI();
          const seed = lastClickPoint && Date.now() - lastClickPoint.ts < 30000 ? lastClickPoint : null;
          runDetection({ preferFull: !seed, seed });
          scheduleDetect({ preferFull: true, seed, burst: true });
        }, delay);
      }
      return;
    }

    if (!Config.isModifierOnlyKey(e.key)) {
      cancelPeekTimer();
    }

    // 6. Smart Data Validation on commit (ignore Sheets modal inputs like Name Box / Find bar)
    const externalInputFocused = isExternalUiInputFocused();
    if (
      settings.validationEnabled &&
      !externalInputFocused &&
      !e.ctrlKey && !e.altKey && !e.metaKey &&
      (e.key === 'Enter' || e.key === 'Tab' || e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
    ) {
      cancelValidationDebounce();
      const current = Config.parseCellAddress(readActiveCellLabel() || lastActiveCellLabel);
      if (current) {
        const isCommitKey = e.key === 'Enter' || e.key === 'Tab' || isCellEditorFocused();
        const liveVal = readActiveCellValue();
        // Avoid blank-cell spam when simply arrow-browsing over empty rows
        if (isCommitKey || liveVal) {
          validateCellAgainstRules(current, liveVal, { live: false });
        }
      }
    }

    // 6b. Required Columns Gate check (captures live value before Sheets commits on Enter/Tab!)
    if (
      settings.requiredColsEnabled &&
      !externalInputFocused &&
      !gateJumping &&
      !e.ctrlKey && !e.altKey && !e.metaKey &&
      (e.key === 'Enter' || e.key === 'Tab' || e.key === 'ArrowDown')
    ) {
      const current = Config.parseCellAddress(readActiveCellLabel() || lastActiveCellLabel);
      const liveVal = readActiveCellValue();
      if (current && Number.isFinite(Number(current.row)) && Number(current.row) >= 1) {
        enforceRequiredGateAfterCommit(current, liveVal, e.key);
      }
    }

    // 7. Auto-Anchor Tracking
    if (
      settings.anchorEnabled &&
      settings.anchorAutoTrack &&
      !externalInputFocused &&
      (!anchorInfo || !anchorInfo.pinned) &&
      !e.ctrlKey && !e.altKey && !e.metaKey
    ) {
      const isDataKey = (e.key.length === 1 && !Config.isModifierOnlyKey(e.key)) ||
        e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Delete';
      if (isDataKey) {
        const parsed = Config.parseCellAddress(readActiveCellLabel() || lastActiveCellLabel);
        if (parsed) {
          anchorInfo = { ...parsed, pinned: false };
          updatePillUI();
        }
      }
    }

    // 8. Clear completion flag when user hits Delete/Backspace on a required cell
    if (
      (settings.requiredColsEnabled || settings.validationEnabled) &&
      !externalInputFocused &&
      (e.key === 'Backspace' || e.key === 'Delete') &&
      !e.ctrlKey && !e.metaKey &&
      lastActiveParsed
    ) {
      if (settings.requiredColsEnabled) {
        setTimeout(syncCurrentCellCompletionFromFormulaBar, 60);
      }
      if (settings.validationEnabled && !isCellEditorFocused()) {
        // Clearing whole cell in non-edit mode releases duplicate tracking cleanly
        recordSeenValue(lastActiveParsed.col, lastActiveParsed.cell, '');
      }
    }

    // 9. Follow navigation keys while overlay is visible
    if (isOverlayWanted()) {
      const navKeys = new Set([
        'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
        'Tab', 'Enter', 'Home', 'End', 'PageUp', 'PageDown', 'Escape'
      ]);
      if (navKeys.has(e.key) || e.ctrlKey || e.metaKey) {
        scheduleDetect({ preferFull: e.ctrlKey || e.metaKey || e.key === 'Home' || e.key === 'End', burst: true });
      }
    }
  }, true);

  window.addEventListener('keyup', (e) => {
    if (!settings.extensionEnabled) return;
    if (peekDelayTimer || isPeeking) {
      if (!Config.matchesPeekHold(e, settings.peekKey)) {
        endPeek();
      }
    }
    if (settings.validationEnabled && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const isEditKey = e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete';
      if (isEditKey) scheduleLiveValidation();
    }
  }, true);

  window.addEventListener('blur', () => {
    endPeek();
    endPillDrag();
    hideRuler();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      endPeek();
      endPillDrag();
      hideRuler();
    }
  });

  window.addEventListener('pointerdown', (e) => {
    if (e.composedPath && e.composedPath().includes(host)) return;
    lastClickPoint = { x: e.clientX, y: e.clientY, ts: Date.now() };
    if (settings.extensionEnabled && (isFollowWanted() || settings.focusActive)) {
      scheduleDetect({ seed: lastClickPoint, burst: true });
    }
  }, true);

  window.addEventListener('pointerup', (e) => {
    if (e.composedPath && e.composedPath().includes(host)) return;
    if (settings.extensionEnabled && (isFollowWanted() || settings.focusActive)) {
      scheduleDetect({ seed: { x: e.clientX, y: e.clientY }, preferFull: false, burst: true });
    }
  }, true);

  window.addEventListener('pointermove', (e) => {
    if (pillDragState) {
      const dx = e.clientX - pillDragState.startX;
      const dy = e.clientY - pillDragState.startY;
      const nextLeft = Math.min(window.innerWidth - pill.offsetWidth - 8, Math.max(8, pillDragState.originLeft + dx));
      const nextTop = Math.min(window.innerHeight - pill.offsetHeight - 8, Math.max(6, pillDragState.originTop + dy));
      pill.style.left = `${nextLeft}px`;
      pill.style.top = `${nextTop}px`;
      return;
    }

    if (!settings.extensionEnabled || !settings.rulerEnabled) {
      hideRuler({ clearPointer: true });
      return;
    }
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    if (rulerRafId) return;
    rulerRafId = requestAnimationFrame(() => {
      rulerRafId = null;
      if (!settings.extensionEnabled || !settings.rulerEnabled) {
        hideRuler({ clearPointer: true });
        return;
      }
      updateReadingRuler();
    });
  }, { capture: true, passive: true });

  window.addEventListener('pointerleave', () => {
    hideRuler();
  });

  window.addEventListener('wheel', () => {
    if (!settings.extensionEnabled) {
      hideRuler({ clearPointer: true });
      return;
    }
    if (settings.rulerEnabled) updateReadingRuler();
    else hideRuler({ clearPointer: true });
    if (!isOverlayWanted()) return;
    isScrolling = true;
    viewport.classList.add('is-scrolling');
    if (scrollSettleTimer) clearTimeout(scrollSettleTimer);
    scheduleDetect({ preferFull: false, scroll: true });
    scrollSettleTimer = setTimeout(() => {
      isScrolling = false;
      viewport.classList.remove('is-scrolling');
      runDetection({ preferFull: true, scroll: true });
    }, 150);
  }, { capture: true, passive: true });

  window.addEventListener('scroll', () => {
    if (!settings.extensionEnabled) {
      hideRuler({ clearPointer: true });
      return;
    }
    if (settings.rulerEnabled) updateReadingRuler();
    else hideRuler({ clearPointer: true });
    if (!isOverlayWanted()) return;
    isScrolling = true;
    viewport.classList.add('is-scrolling');
    if (scrollSettleTimer) clearTimeout(scrollSettleTimer);
    runDetection({ preferFull: false, scroll: true });
    scrollSettleTimer = setTimeout(() => {
      isScrolling = false;
      viewport.classList.remove('is-scrolling');
      runDetection({ preferFull: true, scroll: true });
    }, 140);
  }, { capture: true, passive: true });

  window.addEventListener('resize', () => {
    clampPillIntoViewport();
    if (!settings.extensionEnabled) {
      hideRuler({ clearPointer: true });
      return;
    }
    if (settings.rulerEnabled) updateReadingRuler();
    else hideRuler({ clearPointer: true });
    if (isOverlayWanted()) scheduleDetect({ preferFull: true, burst: true });
  }, { passive: true });

  // Pill controls
  focusBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFocusMode('pill');
  });

  autoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setAutoColorEnabled(!settings.autoColorEnabled, { persist: true, notify: true });
  });

  metaBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!settings.extensionEnabled) return;
    if (settings.showCellBadge && settings.autoColorEnabled && lastActiveCellLabel) {
      jumpToCellAddress(lastActiveCellLabel);
      return;
    }
    if (settings.showCellBadge && lastActiveCellLabel && settings.quickCopyEnabled) {
      quickCopyActiveCoordinate();
    } else {
      toggleFocusMode('pill');
    }
  });

  quickJumpAdd.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!settings.extensionEnabled) return;
    const isOpening = !quickJumpEditor.classList.contains('is-open');
    quickJumpEditor.classList.toggle('is-open', isOpening);
    quickJumpAdd.setAttribute('aria-expanded', String(isOpening));
    quickJumpAdd.title = isOpening ? 'Close quick column jump editor' : 'Add a quick column jump';
    if (isOpening) quickJumpInput.focus();
  });

  quickJumpEditor.addEventListener('click', (e) => e.stopPropagation());
  quickJumpSave.addEventListener('click', (e) => {
    e.stopPropagation();
    savePillQuickJump();
  });
  quickJumpInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      savePillQuickJump();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      quickJumpEditor.classList.remove('is-open');
      quickJumpAdd.setAttribute('aria-expanded', 'false');
      quickJumpInput.blur();
    } else {
      e.stopPropagation();
    }
  });

  focusCellBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    if (settings.extensionEnabled && settings.focusActive && lockedFocusCell) {
      jumpToCellAddress(lockedFocusCell);
    }
  });

  skipRowBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    skipToNextRow('pill');
  });

  anchorChip.addEventListener('click', (e) => {
    e.stopPropagation();
    if (anchorInfo) jumpToCellAddress(anchorInfo.cell);
  });

  rulerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleRuler();
  });

  pinBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setAnchorFromCurrent(true);
  });

  masterSwitch.addEventListener('click', (e) => {
    e.stopPropagation();
    setMasterEnabled(!settings.extensionEnabled);
  });

  function setCompactPill(nextCompact, persist = true) {
    const val = Boolean(nextCompact);
    if (persist) {
      persistSettings({ compactPill: val });
    } else {
      settings = Config.sanitizeSettings({ ...settings, compactPill: val });
      updatePillUI();
    }
    requestAnimationFrame(clampPillIntoViewport);
  }

  collapseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setCompactPill(true, true);
    showToast('Compact bubble ON — click bubble to expand', 'on', 1250);
  });

  bubbleBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    bubblePointerDownPos = { x: e.clientX, y: e.clientY };
    const rect = pill.getBoundingClientRect();
    pillDragState = {
      startX: e.clientX,
      startY: e.clientY,
      originLeft: rect.left,
      originTop: rect.top
    };
    pill.classList.add('is-dragging');
    pill.style.transform = 'none';
    pill.style.left = `${rect.left}px`;
    pill.style.top = `${rect.top}px`;
    bubbleBtn.setPointerCapture?.(e.pointerId);
  });

  bubbleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (bubblePointerDownPos) {
      const dist = Math.hypot(e.clientX - bubblePointerDownPos.x, e.clientY - bubblePointerDownPos.y);
      bubblePointerDownPos = null;
      if (dist > 6) return; // Was a drag, not a click
    }
    setCompactPill(false, true);
  });

  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = pill.getBoundingClientRect();
    pillDragState = {
      startX: e.clientX,
      startY: e.clientY,
      originLeft: rect.left,
      originTop: rect.top
    };
    pill.classList.add('is-dragging');
    pill.style.transform = 'none';
    pill.style.left = `${rect.left}px`;
    pill.style.top = `${rect.top}px`;
    grip.setPointerCapture?.(e.pointerId);
  });

  window.addEventListener('pointerup', endPillDrag, true);
  window.addEventListener('pointercancel', endPillDrag, true);

  // ---------------------------------------------------------------------------
  // Storage & Runtime Message Sync
  // ---------------------------------------------------------------------------
  function applyIncomingSettings(raw, notify = false) {
    const prevEnabled = settings.extensionEnabled;
    const prevActive = settings.focusActive;
    const prevAuto = settings.autoColorEnabled;
    const prevRuler = settings.rulerEnabled;
    settings = Config.sanitizeSettings(raw);

    if (!settings.extensionEnabled) {
      settings.focusActive = false;
      isPeeking = false;
      cancelPeekTimer();
      hideValidationPopup();
    }

    if (!settings.validationEnabled || !Array.isArray(settings.validationRules) || !settings.validationRules.length) {
      hideValidationPopup();
    }

    if (!settings.requiredColsEnabled && gateTimer) {
      clearTimeout(gateTimer);
      gateTimer = null;
    }

    if (!settings.anchorEnabled) {
      isDrifted = false;
    }

    updatePillUI();

    if (!settings.extensionEnabled || !settings.rulerEnabled) {
      hideRuler({ clearPointer: true });
      if (notify && prevRuler && !settings.rulerEnabled && settings.extensionEnabled) {
        showToast('Reading Ruler OFF', 'off', 1100);
      }
    } else {
      updateReadingRuler();
      if (notify && !prevRuler && settings.rulerEnabled) {
        showToast('Reading Ruler ON — move cursor to audit rows', 'on', 1400);
      }
    }

    if (!isOverlayWanted()) {
      lastCellRect = null;
      lockedFocusRect = null;
      lockedFocusScrollSnapshot = null;
      lockedFocusCell = '';
      hideOverlay();
      if (notify && prevEnabled && !settings.extensionEnabled) {
        showToast('SurajSheet completely OFF', 'off', 1200);
      } else if (notify && prevActive && !settings.focusActive) {
        showToast('Focus Unlocked', 'off', 1100);
      }
    } else {
      if (!settings.focusActive) {
        lockedFocusRect = null;
        lockedFocusScrollSnapshot = null;
        lockedFocusCell = '';
        hideFocusOverlay();
      } else if (!prevActive && settings.focusActive) {
        // Newly enabled via popup — capture and pin the current active cell.
        lockedFocusRect = null;
        lockedFocusScrollSnapshot = null;
        lockedFocusCell = normalizeCellAddress(readActiveCellLabel() || lastActiveCellLabel);
        scheduleDetect({ preferFull: true, captureLock: true, burst: true });
      } else {
        refreshLockedFocusLayer();
      }

      if (!isFollowWanted()) {
        hideAutoOverlay();
      } else {
        scheduleDetect({ preferFull: true, burst: true });
      }

      if (notify && !prevActive && settings.focusActive) {
        const s = Config.formatShortcut(settings.shortcut);
        showToast(`Focus ON${lockedFocusCell ? ` · <strong>${escapeHtml(lockedFocusCell)}</strong>` : ''} &nbsp;<kbd>${escapeHtml(s)}</kbd> to turn off`, 'on', 1500);
      } else if (notify && !prevAuto && settings.autoColorEnabled) {
        const scopeName = settings.autoColorScope === 'row'
          ? 'Complete Row'
          : settings.autoColorScope === 'col'
            ? 'Complete Column'
            : 'Row + Column';
        showToast(`Auto Color ON (${scopeName})`, 'on', 1400);
      }
    }
  }

  STORAGE_AREA.get(null, (data) => {
    const merged = data && Object.keys(data).length
      ? { ...Config.DEFAULT_SETTINGS, ...data }
      : Config.DEFAULT_SETTINGS;
    applyIncomingSettings(merged, false);
    syncNameBoxObserver();
    setTimeout(syncNameBoxObserver, 1800);
  });

  // Apply storage changes directly to avoid async get() stale-read races
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== STORAGE_AREA_NAME) return;
    const patch = {};
    for (const [key, change] of Object.entries(changes)) {
      if (change && Object.prototype.hasOwnProperty.call(change, 'newValue')) {
        patch[key] = change.newValue;
      }
    }
    if (!Object.keys(patch).length) return;
    applyIncomingSettings({ ...settings, ...patch }, true);
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;
    if (message.type === 'SHEETFOCUS_PING') {
      sendResponse({
        ok: true,
        extensionEnabled: settings.extensionEnabled,
        focusActive: settings.focusActive,
        autoColorEnabled: settings.autoColorEnabled,
        rulerEnabled: settings.rulerEnabled,
        activeCell: lastActiveCellLabel,
        anchor: anchorInfo
      });
      return false;
    }
    if (message.type === 'SHEETFOCUS_JUMP_TO_COLUMN') {
      const entry = Config.parseQuickJumpColumn(String(message.column || ''));
      const active = Config.parseCellAddress(readActiveCellLabel() || lastActiveCellLabel);
      if (!entry) {
        sendResponse({ ok: false, error: 'That column is not valid.' });
        return false;
      }
      if (!active) {
        showToast('Select a cell first, then choose a quick-jump column', 'warn', 1500);
        sendResponse({ ok: false, error: 'Select a cell first.' });
        return false;
      }
      const target = `${entry.col}${active.row}`;
      jumpToCellAddress(target);
      sendResponse({ ok: true, cell: target });
      return false;
    }
    if (message.type === 'SHEETFOCUS_TOGGLE_FOCUS') {
      toggleFocusMode('popup');
      sendResponse({ ok: true, focusActive: settings.focusActive });
      return false;
    }
    if (message.type === 'SHEETFOCUS_SET_MASTER') {
      setMasterEnabled(Boolean(message.enabled));
      sendResponse({ ok: true, extensionEnabled: settings.extensionEnabled });
      return false;
    }
    if (message.type === 'SHEETFOCUS_SET_RULER') {
      setRulerEnabled(Boolean(message.enabled), { persist: false, notify: true });
      sendResponse({ ok: true, rulerEnabled: settings.rulerEnabled });
      return false;
    }
    if (message.type === 'SHEETFOCUS_SET_AUTO_COLOR') {
      setAutoColorEnabled(Boolean(message.enabled), { persist: false, notify: false });
      sendResponse({ ok: true, autoColorEnabled: settings.autoColorEnabled });
      return false;
    }
    if (message.type === 'SHEETFOCUS_SET_COMPACT') {
      setCompactPill(Boolean(message.compact), false);
      sendResponse({ ok: true, compactPill: settings.compactPill });
      return false;
    }
    if (message.type === 'SHEETFOCUS_APPLY_STYLE') {
      const stylePatch = {};
      if (typeof message.color === 'string') stylePatch.color = message.color;
      if (typeof message.autoColorHex === 'string') stylePatch.autoColorHex = message.autoColorHex;
      if (typeof message.mode === 'string') stylePatch.mode = message.mode;
      if (typeof message.autoColorScope === 'string') stylePatch.autoColorScope = message.autoColorScope;
      if (typeof message.opacity === 'number') stylePatch.opacity = message.opacity;
      if (typeof message.autoColorOpacity === 'number') stylePatch.autoColorOpacity = message.autoColorOpacity;
      if (typeof message.dimOpacity === 'number') stylePatch.dimOpacity = message.dimOpacity;
      applyIncomingSettings({ ...settings, ...stylePatch }, false);
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === 'SHEETFOCUS_CLEAR_VALIDATION_CACHE') {
      clearValidationCaches();
      hideValidationPopup();
      showToast('Duplicate memory cleared', 'off', 1100);
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === 'SHEETFOCUS_CLEAR_ANCHOR') {
      anchorInfo = null;
      updatePillUI();
      showToast('Column Anchor cleared', 'off', 1100);
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === 'SHEETFOCUS_CLEAR_REQUIRED_PROGRESS') {
      rowCompletion.clear();
      updatePillUI();
      showToast('Required-column row progress reset', 'off', 1100);
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === 'SHEETFOCUS_SKIP_ROW') {
      skipToNextRow('popup');
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });
})();
