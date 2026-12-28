(function () {
  'use strict';

  const Config = globalThis.FocusCellConfig;
  const STORAGE_AREA = chrome.storage.sync || chrome.storage.local;
  const STORAGE_AREA_NAME = chrome.storage.sync ? 'sync' : 'local';

  // State
  let settings = Config.sanitizeSettings(Config.DEFAULT_SETTINGS);
  let recordingTarget = null; // null | 'focus' | 'nextRow'
  let previewRow = 2; // 1..4
  let previewCol = 3; // 1..5 (C)

  // Elements
  const appEl = document.getElementById('app');
  const statusLabel = document.getElementById('statusLabel');
  const masterToggle = document.getElementById('masterToggle');
  const masterLabel = document.getElementById('masterLabel');
  const miniSheet = document.getElementById('miniSheet');
  const previewCellBadge = document.getElementById('previewCellBadge');

  const tabsNav = document.getElementById('tabsNav');
  const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
  const panels = {
    focus: document.getElementById('panel-focus'),
    tools: document.getElementById('panel-tools'),
    settings: document.getElementById('panel-settings')
  };

  const focusCtaBtn = document.getElementById('focusCtaBtn');
  const focusCtaTitle = document.getElementById('focusCtaTitle');
  const focusCtaSub = document.getElementById('focusCtaSub');
  const ctaKeycaps = document.getElementById('ctaKeycaps');

  const modeCards = Array.from(document.querySelectorAll('.mode-card'));
  const swatchRow = document.getElementById('swatchRow');
  const customColorInput = document.getElementById('customColorInput');
  const hexReadout = document.getElementById('hexReadout');

  const opacitySlider = document.getElementById('opacitySlider');
  const opacityValue = document.getElementById('opacityValue');
  const dimSection = document.getElementById('dimSection');
  const dimSlider = document.getElementById('dimSlider');
  const dimValue = document.getElementById('dimValue');

  // Entry Tools controls
  const toggleAutoColor = document.getElementById('toggleAutoColor');
  const autoColorControls = document.getElementById('autoColorControls');
  const autoScopeBtns = Array.from(document.querySelectorAll('#autoScopePills button'));
  const autoColorDots = Array.from(document.querySelectorAll('.auto-dot'));
  const autoColorCustomInput = document.getElementById('autoColorCustomInput');

  const toggleValidation = document.getElementById('toggleValidation');
  const validationControls = document.getElementById('validationControls');
  const valColInput = document.getElementById('valColInput');
  const valTypeSelect = document.getElementById('valTypeSelect');
  const valDigitsInput = document.getElementById('valDigitsInput');
  const valLabelInput = document.getElementById('valLabelInput');
  const valAddRuleBtn = document.getElementById('valAddRuleBtn');
  const valRulesList = document.getElementById('valRulesList');
  const valFeedback = document.getElementById('valFeedback');
  const valClearDupesBtn = document.getElementById('valClearDupesBtn');

  const toggleReqCols = document.getElementById('toggleReqCols');
  const reqColsControls = document.getElementById('reqColsControls');
  const reqColsInput = document.getElementById('reqColsInput');
  const reqParsedPreview = document.getElementById('reqParsedPreview');
  const reqShortcutBadge = document.getElementById('reqShortcutBadge');
  const resetReqProgressBtn = document.getElementById('resetReqProgressBtn');
  const skipRowNowBtn = document.getElementById('skipRowNowBtn');

  const togglePeek = document.getElementById('togglePeek');
  const peekControls = document.getElementById('peekControls');
  const peekKeyPills = document.getElementById('peekKeyPills');

  const toggleRuler = document.getElementById('toggleRuler');
  const rulerControls = document.getElementById('rulerControls');
  const rulerHeightSlider = document.getElementById('rulerHeightSlider');
  const rulerHeightValue = document.getElementById('rulerHeightValue');
  const rulerOpacitySlider = document.getElementById('rulerOpacitySlider');
  const rulerOpacityValue = document.getElementById('rulerOpacityValue');

  const toggleAnchor = document.getElementById('toggleAnchor');
  const anchorControls = document.getElementById('anchorControls');
  const toggleAnchorAuto = document.getElementById('toggleAnchorAuto');
  const toggleAnchorShift = document.getElementById('toggleAnchorShift');
  const driftBtns = Array.from(document.querySelectorAll('.drift-dot'));
  const clearAnchorBtn = document.getElementById('clearAnchorBtn');

  const toggleQuickCopy = document.getElementById('toggleQuickCopy');

  // Settings controls
  const shortcutRecorderBtn = document.getElementById('shortcutRecorderBtn');
  const recorderKeys = document.getElementById('recorderKeys');
  const recorderState = document.getElementById('recorderState');
  const recorderFeedback = document.getElementById('recorderFeedback');
  const resetShortcutBtn = document.getElementById('resetShortcutBtn');

  const nextRowRecorderBtn = document.getElementById('nextRowRecorderBtn');
  const nextRowRecorderKeys = document.getElementById('nextRowRecorderKeys');
  const nextRowRecorderState = document.getElementById('nextRowRecorderState');
  const nextRowRecorderFeedback = document.getElementById('nextRowRecorderFeedback');
  const resetNextRowBtn = document.getElementById('resetNextRowBtn');

  const toggleBorder = document.getElementById('toggleBorder');
  const thicknessRow = document.getElementById('thicknessRow');
  const thicknessBtns = Array.from(document.querySelectorAll('#thicknessPills button'));

  const toggleSmooth = document.getElementById('toggleSmooth');
  const togglePill = document.getElementById('togglePill');
  const toggleCompactPill = document.getElementById('toggleCompactPill');
  const toggleCellBadge = document.getElementById('toggleCellBadge');
  const toggleToasts = document.getElementById('toggleToasts');

  // ---------------------------------------------------------------------------
  // Build Dynamic Elements
  // ---------------------------------------------------------------------------
  const SAMPLE_DATA = [
    ['Q1', '142', '280', '94', '✓'],
    ['Q2', '186', '310', '118', '✓'],
    ['Q3', '214', '395', '142', '•'],
    ['Q4', '258', '420', '165', '•']
  ];
  const COLS = ['A', 'B', 'C', 'D', 'E'];

  function applyUnifiedColor(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    savePatch({ color: hex, autoColorHex: hex });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { color: hex });
  }

  function buildSwatches() {
    const customLabel = swatchRow.querySelector('.swatch-custom');
    for (const preset of Config.COLOR_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.dataset.hex = preset.hex.toLowerCase();
      btn.title = preset.name;
      btn.style.setProperty('--sw-color', preset.hex);
      btn.addEventListener('click', () => applyUnifiedColor(preset.hex));
      swatchRow.insertBefore(btn, customLabel);
    }
  }

  function buildPeekKeyPills() {
    peekKeyPills.innerHTML = '';
    for (const opt of Config.PEEK_KEY_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.key = opt.id;
      btn.textContent = opt.id;
      btn.title = opt.label;
      btn.addEventListener('click', () => savePatch({ peekKey: opt.id }));
      peekKeyPills.appendChild(btn);
    }
  }

  function buildMiniSheet() {
    miniSheet.innerHTML = '';
    const corner = document.createElement('div');
    corner.className = 'ms-cell ms-head';
    miniSheet.appendChild(corner);

    for (let c = 1; c <= 5; c++) {
      const hd = document.createElement('div');
      hd.className = 'ms-cell ms-head';
      hd.dataset.col = String(c);
      hd.textContent = COLS[c - 1];
      miniSheet.appendChild(hd);
    }

    for (let r = 1; r <= 4; r++) {
      const rowHd = document.createElement('div');
      rowHd.className = 'ms-cell ms-head';
      rowHd.dataset.row = String(r);
      rowHd.textContent = String(r);
      miniSheet.appendChild(rowHd);

      for (let c = 1; c <= 5; c++) {
        const cell = document.createElement('div');
        cell.className = 'ms-cell ms-data';
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.textContent = SAMPLE_DATA[r - 1][c - 1];
        cell.addEventListener('click', () => {
          previewRow = r;
          previewCol = c;
          renderMiniSheetHighlight();
        });
        miniSheet.appendChild(cell);
      }
    }
  }

  function renderMiniSheetHighlight() {
    const active = settings.extensionEnabled;
    let showRow = false;
    let showCol = false;
    let showDim = false;

    if (active) {
      if (!settings.focusActive && settings.autoColorEnabled) {
        showRow = settings.autoColorScope === 'row' || settings.autoColorScope === 'both';
        showCol = settings.autoColorScope === 'col' || settings.autoColorScope === 'both';
      } else {
        const mode = settings.mode;
        showRow = mode === 'crosshair' || mode === 'row' || mode === 'spotlight';
        showCol = mode === 'crosshair' || mode === 'col' || mode === 'spotlight';
        showDim = mode === 'spotlight';
      }
    }

    previewCellBadge.textContent = `Click a cell · ${COLS[previewCol - 1]}${previewRow}`;

    for (const el of miniSheet.querySelectorAll('.ms-cell')) {
      el.classList.remove('is-band', 'is-dim', 'is-active', 'has-ring');
      const r = Number(el.dataset.row || 0);
      const c = Number(el.dataset.col || 0);
      if (!active) continue;

      if (r === previewRow && c === previewCol) {
        el.classList.add('is-active');
        if (settings.showActiveBorder) el.classList.add('has-ring');
        continue;
      }
      if ((r === previewRow && showRow) || (c === previewCol && showCol)) {
        el.classList.add('is-band');
      } else if (showDim && r > 0 && c > 0) {
        el.classList.add('is-dim');
      }
    }
  }

  function renderKeycaps(container, shortcut) {
    container.innerHTML = '';
    const parts = Config.getShortcutParts(shortcut);
    parts.forEach((part, idx) => {
      if (idx > 0) {
        const plus = document.createElement('span');
        plus.className = 'kbd-plus';
        plus.textContent = '+';
        container.appendChild(plus);
      }
      const k = document.createElement('kbd');
      k.className = 'kbd';
      k.textContent = part;
      container.appendChild(k);
    });
  }

  function syncSliderFill(inputEl) {
    const min = Number(inputEl.min);
    const max = Number(inputEl.max);
    const val = Number(inputEl.value);
    const pct = ((val - min) / (max - min)) * 100;
    inputEl.style.setProperty('--pct', `${pct}%`);
  }

  // ---------------------------------------------------------------------------
  // Render UI
  // ---------------------------------------------------------------------------
  function syncValDigitsField() {
    const type = valTypeSelect.value;
    const needsDigits = type === 'number' || type === 'phone';
    valDigitsInput.disabled = !needsDigits;
    if (!needsDigits) {
      valDigitsInput.value = '';
      valDigitsInput.placeholder = '—';
    } else if (type === 'phone') {
      valDigitsInput.placeholder = '10';
      if (!valDigitsInput.value) valDigitsInput.value = '10';
    } else {
      valDigitsInput.placeholder = 'Any';
    }
  }

  function renderValidationRules() {
    const rules = Array.isArray(settings.validationRules) ? settings.validationRules : [];
    valRulesList.innerHTML = '';
    if (!rules.length) {
      const empty = document.createElement('div');
      empty.className = 'val-empty';
      empty.textContent = 'No rules yet — add one above (e.g. A · Phone · 10 digits).';
      valRulesList.appendChild(empty);
      return;
    }

    for (const rule of rules) {
      const row = document.createElement('div');
      row.className = 'val-rule-item';

      const text = document.createElement('span');
      text.textContent = Config.describeValidationRule(rule);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'val-rule-del';
      delBtn.title = 'Remove rule';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        const nextRules = rules.filter((r) => r.id !== rule.id);
        savePatch({ validationRules: nextRules });
      });

      row.append(text, delBtn);
      valRulesList.appendChild(row);
    }
  }

  function renderReqPreviewChips() {
    const list = Config.parseRequiredColumns(settings.requiredColsSpec);
    reqParsedPreview.innerHTML = '';
    if (!list.length) {
      const span = document.createElement('span');
      span.className = 'req-chip-empty';
      span.textContent = 'Enter at least 1 valid column (e.g. A, D or B:Name)';
      reqParsedPreview.appendChild(span);
      return;
    }
    for (const rc of list) {
      const pill = document.createElement('span');
      pill.className = 'req-chip-pill';
      pill.textContent = Config.formatRequiredColumn(rc);
      reqParsedPreview.appendChild(pill);
    }
  }

  function renderUI() {
    const focusHex = settings.color || '#10b981';
    const liveHex = focusHex;
    const ringHex = Config.getAccentBorderColor(liveHex);
    const shortcutLabel = Config.formatShortcut(settings.shortcut);
    const nextRowLabel = Config.formatShortcut(settings.nextRowShortcut);

    document.documentElement.style.setProperty('--accent', liveHex);
    document.documentElement.style.setProperty('--accent-fill', Config.hexToRgba(liveHex, settings.opacity));
    document.documentElement.style.setProperty('--accent-edge', Config.hexToRgba(liveHex, Math.min(0.75, settings.opacity + 0.25)));
    document.documentElement.style.setProperty('--accent-glow', Config.hexToRgba(liveHex, 0.30));
    document.documentElement.style.setProperty('--ring-color', ringHex);
    document.documentElement.style.setProperty('--dim-fill', `rgba(2, 6, 23, ${Math.min(0.62, settings.dimOpacity + 0.14)})`);
    document.documentElement.style.setProperty('--preview-ring-w', `${Math.min(3, settings.borderThickness)}px`);

    appEl.classList.toggle('is-off', !settings.extensionEnabled);
    appEl.classList.toggle('is-ready', settings.extensionEnabled && !settings.focusActive && !settings.autoColorEnabled);
    appEl.classList.toggle('is-focus-on', settings.extensionEnabled && (settings.focusActive || settings.autoColorEnabled));

    masterToggle.checked = settings.extensionEnabled;
    masterLabel.textContent = settings.extensionEnabled ? 'ON' : 'OFF';

    if (!settings.extensionEnabled) {
      statusLabel.textContent = 'Disabled · Complete OFF';
    } else if (settings.autoColorEnabled) {
      const sText = settings.autoColorScope === 'row' ? 'Row' : settings.autoColorScope === 'col' ? 'Col' : 'Both';
      statusLabel.textContent = `Auto Color (${sText}) · Skip ${nextRowLabel}`;
    } else if (settings.focusActive) {
      statusLabel.textContent = `Focusing · ${shortcutLabel} to exit`;
    } else {
      statusLabel.textContent = `Ready · ${shortcutLabel}${settings.peekModeEnabled ? ` · Hold ${settings.peekKey}` : ''}`;
    }

    // Focus CTA
    focusCtaBtn.classList.toggle('is-active', settings.extensionEnabled && settings.focusActive);
    if (settings.focusActive && settings.extensionEnabled) {
      focusCtaTitle.textContent = 'Focus Mode is Active';
      focusCtaSub.textContent = 'Click or press shortcut to return to normal';
    } else {
      focusCtaTitle.textContent = 'Activate Focus Mode';
      focusCtaSub.textContent = 'Click any cell to highlight row & column';
    }
    renderKeycaps(ctaKeycaps, settings.shortcut);

    // Modes & Colors (always reflect Focus Mode color in Focus tab swatches)
    modeCards.forEach((c) => c.classList.toggle('is-selected', c.dataset.mode === settings.mode));
    const lowerFocusHex = focusHex.toLowerCase();
    hexReadout.textContent = focusHex.toUpperCase();
    customColorInput.value = focusHex;
    for (const sw of swatchRow.querySelectorAll('.swatch')) {
      sw.classList.toggle('is-selected', sw.dataset.hex === lowerFocusHex);
    }

    // Sliders
    const opPct = Math.round(settings.opacity * 100);
    opacitySlider.value = String(opPct);
    opacityValue.textContent = `${opPct}%`;
    syncSliderFill(opacitySlider);

    const dmPct = Math.round(settings.dimOpacity * 100);
    dimSlider.value = String(dmPct);
    dimValue.textContent = `${dmPct}%`;
    syncSliderFill(dimSlider);
    dimSection.classList.toggle('is-hidden', settings.mode !== 'spotlight');

    // Entry Tools tab
    toggleAutoColor.checked = settings.autoColorEnabled;
    autoColorControls.classList.toggle('is-disabled', !settings.autoColorEnabled);
    autoScopeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.scope === settings.autoColorScope));
    const lowerAutoHex = (settings.color || '#10b981').toLowerCase();
    autoColorDots.forEach((b) => b.classList.toggle('is-selected', b.dataset.color.toLowerCase() === lowerAutoHex));
    autoColorCustomInput.value = settings.color || '#10b981';

    toggleValidation.checked = settings.validationEnabled;
    validationControls.classList.toggle('is-disabled', !settings.validationEnabled);
    syncValDigitsField();
    renderValidationRules();

    toggleReqCols.checked = settings.requiredColsEnabled;
    reqColsControls.classList.toggle('is-disabled', !settings.requiredColsEnabled);
    if (document.activeElement !== reqColsInput) {
      reqColsInput.value = settings.requiredColsSpec || '';
    }
    reqShortcutBadge.textContent = nextRowLabel;
    renderReqPreviewChips();

    togglePeek.checked = settings.peekModeEnabled;
    peekControls.classList.toggle('is-disabled', !settings.peekModeEnabled);
    for (const btn of peekKeyPills.querySelectorAll('button')) {
      btn.classList.toggle('is-active', btn.dataset.key === settings.peekKey);
    }

    toggleRuler.checked = settings.rulerEnabled;
    rulerControls.classList.toggle('is-disabled', !settings.rulerEnabled);
    rulerHeightSlider.value = String(settings.rulerHeight);
    rulerHeightValue.textContent = `${settings.rulerHeight}px`;
    syncSliderFill(rulerHeightSlider);

    const roPct = Math.round(settings.rulerOpacity * 100);
    rulerOpacitySlider.value = String(roPct);
    rulerOpacityValue.textContent = `${roPct}%`;
    syncSliderFill(rulerOpacitySlider);

    toggleAnchor.checked = settings.anchorEnabled;
    anchorControls.classList.toggle('is-disabled', !settings.anchorEnabled);
    toggleAnchorAuto.checked = settings.anchorAutoTrack;
    toggleAnchorShift.checked = settings.anchorColorShift;
    const lowerDrift = (settings.anchorDriftColor || '#f59e0b').toLowerCase();
    driftBtns.forEach((b) => b.classList.toggle('is-selected', b.dataset.color.toLowerCase() === lowerDrift));

    toggleQuickCopy.checked = settings.quickCopyEnabled;

    // Settings tab
    if (recordingTarget !== 'focus') {
      renderKeycaps(recorderKeys, settings.shortcut);
      recorderState.textContent = 'Click to change';
    }
    if (recordingTarget !== 'nextRow') {
      renderKeycaps(nextRowRecorderKeys, settings.nextRowShortcut);
      nextRowRecorderState.textContent = 'Click to change';
    }
    toggleBorder.checked = settings.showActiveBorder;
    thicknessRow.classList.toggle('is-disabled', !settings.showActiveBorder);
    thicknessBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.width) === settings.borderThickness));

    toggleSmooth.checked = settings.smoothAnimation;
    togglePill.checked = settings.showFloatingPill;
    toggleCompactPill.checked = settings.compactPill;
    toggleCellBadge.checked = settings.showCellBadge;
    toggleToasts.checked = settings.showToasts;

    renderMiniSheetHighlight();
  }

  // ---------------------------------------------------------------------------
  // Persistence & Messaging
  // ---------------------------------------------------------------------------
  function savePatch(patch) {
    settings = Config.sanitizeSettings({ ...settings, ...patch });
    renderUI();
    try {
      STORAGE_AREA.set(patch, () => {
        void chrome.runtime.lastError;
        try {
          chrome.runtime.sendMessage({ type: 'FOCUS_CELL_BADGE_SYNC', settings }, () => {
            void chrome.runtime.lastError;
          });
        } catch (_) {}
      });
    } catch (_) {}
  }

  function sendToActiveSheet(type, extra = {}) {
    if (!chrome.tabs || !chrome.tabs.query) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.id || !tab.url || !tab.url.startsWith('https://docs.google.com/spreadsheets/')) return;
      chrome.tabs.sendMessage(tab.id, { type, ...extra }, () => void chrome.runtime.lastError);
    });
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------
  masterToggle.addEventListener('change', () => {
    const enabled = masterToggle.checked;
    if (!enabled) {
      savePatch({ extensionEnabled: false, focusActive: false });
      sendToActiveSheet('SHEETFOCUS_SET_MASTER', { enabled: false });
    } else {
      savePatch({ extensionEnabled: true });
      sendToActiveSheet('SHEETFOCUS_SET_MASTER', { enabled: true });
    }
  });

  focusCtaBtn.addEventListener('click', () => {
    if (!settings.extensionEnabled) {
      savePatch({ extensionEnabled: true, focusActive: true });
      return;
    }
    savePatch({ focusActive: !settings.focusActive });
  });

  // Tabs
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      const idx = btn.dataset.idx;
      tabsNav.style.setProperty('--tab-idx', idx);
      tabBtns.forEach((b) => {
        const active = b.dataset.tab === tab;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      Object.entries(panels).forEach(([k, el]) => {
        el.classList.toggle('is-active', k === tab);
      });
      if (recordingTarget && tab !== 'settings') stopRecording();
    });
  });

  // Focus & Style
  modeCards.forEach((card) => card.addEventListener('click', () => {
    const mode = card.dataset.mode;
    const scopeMap = { crosshair: 'both', row: 'row', col: 'col' };
    const patch = { mode };
    if (settings.autoColorEnabled && scopeMap[mode]) {
      patch.autoColorScope = scopeMap[mode];
    }
    savePatch(patch);
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', patch);
  }));
  customColorInput.addEventListener('input', () => applyUnifiedColor(customColorInput.value));
  opacitySlider.addEventListener('input', () => {
    const opacity = Number(opacitySlider.value) / 100;
    syncSliderFill(opacitySlider);
    savePatch({ opacity });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { opacity });
  });
  dimSlider.addEventListener('input', () => {
    syncSliderFill(dimSlider);
    savePatch({ dimOpacity: Number(dimSlider.value) / 100 });
  });

  // Entry Tools
  toggleAutoColor.addEventListener('change', () => savePatch({ autoColorEnabled: toggleAutoColor.checked }));
  autoScopeBtns.forEach((btn) => btn.addEventListener('click', () => {
    const scope = btn.dataset.scope;
    const modeMap = { both: 'crosshair', row: 'row', col: 'col' };
    const patch = { autoColorScope: scope, mode: modeMap[scope] || settings.mode };
    savePatch(patch);
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', patch);
  }));
  autoColorDots.forEach((btn) => btn.addEventListener('click', () => applyUnifiedColor(btn.dataset.color)));
  autoColorCustomInput.addEventListener('input', () => applyUnifiedColor(autoColorCustomInput.value));

  toggleValidation.addEventListener('change', () => savePatch({ validationEnabled: toggleValidation.checked }));
  valTypeSelect.addEventListener('change', syncValDigitsField);
  function addValidationRuleFromForm() {
    const col = valColInput.value.trim().toUpperCase();
    if (!/^[A-Z]{1,3}$/.test(col)) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Enter a valid column letter (e.g. A, B, AA).';
      valColInput.focus();
      return;
    }
    const existing = Array.isArray(settings.validationRules) ? settings.validationRules : [];
    const type = valTypeSelect.value;
    const isReplacing = existing.some((r) => r.col === col && r.type === type);
    if (!isReplacing && existing.length >= 20) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Maximum 20 rules reached — remove one first.';
      return;
    }
    const rawDigits = Number(valDigitsInput.value);
    const digits = (type === 'number' || type === 'phone') && Number.isFinite(rawDigits) && rawDigits > 0
      ? Math.min(30, Math.round(rawDigits))
      : (type === 'phone' ? 10 : 0);

    const rule = Config.sanitizeValidationRule({
      id: `vr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      col,
      type,
      digits,
      allowBlank: type !== 'notEmpty',
      label: valLabelInput.value.trim()
    });
    if (!rule) return;

    const filtered = existing.filter((r) => !(r.col === rule.col && r.type === rule.type));
    savePatch({
      validationEnabled: true,
      validationRules: [...filtered, rule]
    });

    valColInput.value = '';
    valLabelInput.value = '';
    valFeedback.className = 'val-feedback is-ok';
    valFeedback.textContent = `${isReplacing ? 'Updated' : 'Added'}: ${Config.describeValidationRule(rule)}`;
  }

  valAddRuleBtn.addEventListener('click', addValidationRuleFromForm);
  [valColInput, valDigitsInput, valLabelInput].forEach((el) => {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addValidationRuleFromForm();
      }
    });
  });
  valClearDupesBtn.addEventListener('click', () => sendToActiveSheet('SHEETFOCUS_CLEAR_VALIDATION_CACHE'));

  toggleReqCols.addEventListener('change', () => savePatch({ requiredColsEnabled: toggleReqCols.checked }));
  reqColsInput.addEventListener('input', () => savePatch({ requiredColsSpec: reqColsInput.value }));
  resetReqProgressBtn.addEventListener('click', () => sendToActiveSheet('SHEETFOCUS_CLEAR_REQUIRED_PROGRESS'));
  skipRowNowBtn.addEventListener('click', () => sendToActiveSheet('SHEETFOCUS_SKIP_ROW'));

  togglePeek.addEventListener('change', () => savePatch({ peekModeEnabled: togglePeek.checked }));
  toggleRuler.addEventListener('change', () => {
    const enabled = toggleRuler.checked;
    savePatch({ rulerEnabled: enabled });
    sendToActiveSheet('SHEETFOCUS_SET_RULER', { enabled });
  });
  rulerHeightSlider.addEventListener('input', () => {
    syncSliderFill(rulerHeightSlider);
    savePatch({ rulerHeight: Number(rulerHeightSlider.value) });
  });
  rulerOpacitySlider.addEventListener('input', () => {
    syncSliderFill(rulerOpacitySlider);
    savePatch({ rulerOpacity: Number(rulerOpacitySlider.value) / 100 });
  });

  toggleAnchor.addEventListener('change', () => savePatch({ anchorEnabled: toggleAnchor.checked }));
  toggleAnchorAuto.addEventListener('change', () => savePatch({ anchorAutoTrack: toggleAnchorAuto.checked }));
  toggleAnchorShift.addEventListener('change', () => savePatch({ anchorColorShift: toggleAnchorShift.checked }));
  driftBtns.forEach((btn) => btn.addEventListener('click', () => savePatch({ anchorDriftColor: btn.dataset.color })));
  clearAnchorBtn.addEventListener('click', () => sendToActiveSheet('SHEETFOCUS_CLEAR_ANCHOR'));

  toggleQuickCopy.addEventListener('change', () => savePatch({ quickCopyEnabled: toggleQuickCopy.checked }));

  // Settings
  toggleBorder.addEventListener('change', () => savePatch({ showActiveBorder: toggleBorder.checked }));
  thicknessBtns.forEach((btn) => btn.addEventListener('click', () => savePatch({ borderThickness: Number(btn.dataset.width) })));
  toggleSmooth.addEventListener('change', () => savePatch({ smoothAnimation: toggleSmooth.checked }));
  togglePill.addEventListener('change', () => savePatch({ showFloatingPill: togglePill.checked }));
  toggleCompactPill.addEventListener('change', () => {
    const compact = toggleCompactPill.checked;
    savePatch({ compactPill: compact });
    sendToActiveSheet('SHEETFOCUS_SET_COMPACT', { compact });
  });
  toggleCellBadge.addEventListener('change', () => savePatch({ showCellBadge: toggleCellBadge.checked }));
  toggleToasts.addEventListener('change', () => savePatch({ showToasts: toggleToasts.checked }));

  // Dual Shortcut Recorders (Focus Toggle + Skip Next Row)
  function getRecorderEls(target) {
    if (target === 'nextRow') {
      return {
        btn: nextRowRecorderBtn,
        keys: nextRowRecorderKeys,
        state: nextRowRecorderState,
        feedback: nextRowRecorderFeedback,
        current: settings.nextRowShortcut,
        other: settings.shortcut,
        field: 'nextRowShortcut'
      };
    }
    return {
      btn: shortcutRecorderBtn,
      keys: recorderKeys,
      state: recorderState,
      feedback: recorderFeedback,
      current: settings.shortcut,
      other: settings.nextRowShortcut,
      field: 'shortcut'
    };
  }

  function startRecording(target) {
    if (recordingTarget) stopRecording();
    recordingTarget = target;
    const ui = getRecorderEls(target);
    ui.btn.classList.add('is-recording');
    ui.keys.innerHTML = '<span style="color:#94a3b8;font-size:11.5px">Press keys…</span>';
    ui.state.textContent = 'Esc to cancel';
    ui.feedback.className = 'recorder-feedback';
    ui.feedback.textContent = target === 'nextRow'
      ? 'Press a unique modifier + key combo (e.g. Alt+Shift+N, Ctrl+Shift+Down).'
      : 'Hold Alt, Ctrl, or Cmd and press any key (e.g. Alt+F, Ctrl+Shift+H).';
  }

  function stopRecording(feedbackText, feedbackTone = '') {
    if (!recordingTarget) return;
    const ui = getRecorderEls(recordingTarget);
    recordingTarget = null;
    ui.btn.classList.remove('is-recording');
    renderKeycaps(ui.keys, ui.current);
    ui.state.textContent = 'Click to change';
    if (feedbackText) {
      ui.feedback.className = `recorder-feedback ${feedbackTone ? `is-${feedbackTone}` : ''}`;
      ui.feedback.textContent = feedbackText;
    }
  }

  shortcutRecorderBtn.addEventListener('click', () => {
    if (recordingTarget === 'focus') stopRecording('Cancelled — keeping previous shortcut.', '');
    else startRecording('focus');
  });

  nextRowRecorderBtn.addEventListener('click', () => {
    if (recordingTarget === 'nextRow') stopRecording('Cancelled — keeping previous shortcut.', '');
    else startRecording('nextRow');
  });

  resetShortcutBtn.addEventListener('click', () => {
    savePatch({ shortcut: { ...Config.DEFAULT_SHORTCUT } });
    if (recordingTarget === 'focus') stopRecording();
    renderKeycaps(recorderKeys, settings.shortcut);
    recorderFeedback.className = 'recorder-feedback is-ok';
    recorderFeedback.textContent = 'Reset to default shortcut: Alt+S';
  });

  resetNextRowBtn.addEventListener('click', () => {
    savePatch({ nextRowShortcut: { ...Config.DEFAULT_NEXT_ROW_SHORTCUT } });
    if (recordingTarget === 'nextRow') stopRecording();
    renderKeycaps(nextRowRecorderKeys, settings.nextRowShortcut);
    nextRowRecorderFeedback.className = 'recorder-feedback is-ok';
    nextRowRecorderFeedback.textContent = 'Reset to default shortcut: Alt+Shift+N';
  });

  window.addEventListener('keydown', (e) => {
    if (!recordingTarget) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      stopRecording('Cancelled — keeping previous shortcut.', '');
      return;
    }

    const ui = getRecorderEls(recordingTarget);

    if (Config.isModifierOnlyKey(e.key)) {
      const held = [];
      if (e.ctrlKey) held.push('Ctrl');
      if (e.altKey) held.push('Alt');
      if (e.metaKey) held.push('Cmd');
      if (e.shiftKey) held.push('Shift');
      ui.keys.innerHTML = held
        .map((p) => `<kbd class="kbd">${p}</kbd>`)
        .join('<span class="kbd-plus">+</span>') + '<span class="kbd-plus">+</span><span style="color:#64748b;font-size:11px">…</span>';
      return;
    }

    const candidate = Config.eventToShortcut(e);
    const check = Config.validateShortcut(candidate, ui.other);
    if (!check.ok) {
      ui.feedback.className = 'recorder-feedback is-error';
      ui.feedback.textContent = check.message;
      return;
    }

    savePatch({ [ui.field]: candidate });
    stopRecording(check.message, check.level);
  }, true);

  // Init
  buildSwatches();
  buildPeekKeyPills();
  buildMiniSheet();

  STORAGE_AREA.get(null, (data) => {
    settings = Config.sanitizeSettings(
      data && Object.keys(data).length ? { ...Config.DEFAULT_SETTINGS, ...data } : Config.DEFAULT_SETTINGS
    );
    renderUI();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== STORAGE_AREA_NAME) return;
    const patch = {};
    for (const [key, change] of Object.entries(changes)) {
      if (change && Object.prototype.hasOwnProperty.call(change, 'newValue')) {
        patch[key] = change.newValue;
      }
    }
    if (!Object.keys(patch).length) return;
    settings = Config.sanitizeSettings({ ...settings, ...patch });
    renderUI();
  });
})();
