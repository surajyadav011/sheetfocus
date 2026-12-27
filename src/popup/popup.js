(function () {
  'use strict';

  const Config = globalThis.FocusCellConfig;
  const STORAGE_AREA = chrome.storage.sync || chrome.storage.local;

  // State
  let settings = Config.sanitizeSettings(Config.DEFAULT_SETTINGS);
  let isRecording = false;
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

  const toggleBorder = document.getElementById('toggleBorder');
  const thicknessRow = document.getElementById('thicknessRow');
  const thicknessBtns = Array.from(document.querySelectorAll('#thicknessPills button'));

  const toggleSmooth = document.getElementById('toggleSmooth');
  const togglePill = document.getElementById('togglePill');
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

  function buildSwatches() {
    const customLabel = swatchRow.querySelector('.swatch-custom');
    for (const preset of Config.COLOR_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.dataset.hex = preset.hex.toLowerCase();
      btn.title = preset.name;
      btn.style.setProperty('--sw-color', preset.hex);
      btn.addEventListener('click', () => savePatch({ color: preset.hex }));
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
    const mode = settings.mode;
    const active = settings.extensionEnabled;
    const showRow = active && (mode === 'crosshair' || mode === 'row' || mode === 'spotlight');
    const showCol = active && (mode === 'crosshair' || mode === 'col' || mode === 'spotlight');
    const showDim = active && mode === 'spotlight';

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
  function renderUI() {
    const hex = settings.color || '#10b981';
    const ringHex = Config.getAccentBorderColor(hex);
    const shortcutLabel = Config.formatShortcut(settings.shortcut);

    document.documentElement.style.setProperty('--accent', hex);
    document.documentElement.style.setProperty('--accent-fill', Config.hexToRgba(hex, settings.opacity));
    document.documentElement.style.setProperty('--accent-edge', Config.hexToRgba(hex, Math.min(0.75, settings.opacity + 0.25)));
    document.documentElement.style.setProperty('--accent-glow', Config.hexToRgba(hex, 0.30));
    document.documentElement.style.setProperty('--ring-color', ringHex);
    document.documentElement.style.setProperty('--dim-fill', `rgba(2, 6, 23, ${Math.min(0.62, settings.dimOpacity + 0.14)})`);
    document.documentElement.style.setProperty('--preview-ring-w', `${Math.min(3, settings.borderThickness)}px`);

    appEl.classList.toggle('is-off', !settings.extensionEnabled);
    appEl.classList.toggle('is-ready', settings.extensionEnabled && !settings.focusActive);
    appEl.classList.toggle('is-focus-on', settings.extensionEnabled && settings.focusActive);

    masterToggle.checked = settings.extensionEnabled;
    masterLabel.textContent = settings.extensionEnabled ? 'ON' : 'OFF';

    if (!settings.extensionEnabled) {
      statusLabel.textContent = 'Disabled · Complete OFF';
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

    // Modes & Colors
    modeCards.forEach((c) => c.classList.toggle('is-selected', c.dataset.mode === settings.mode));
    const lowerHex = hex.toLowerCase();
    hexReadout.textContent = hex.toUpperCase();
    customColorInput.value = hex;
    for (const sw of swatchRow.querySelectorAll('.swatch')) {
      sw.classList.toggle('is-selected', sw.dataset.hex === lowerHex);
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
    if (!isRecording) {
      renderKeycaps(recorderKeys, settings.shortcut);
      recorderState.textContent = 'Click to change';
    }
    toggleBorder.checked = settings.showActiveBorder;
    thicknessRow.classList.toggle('is-disabled', !settings.showActiveBorder);
    thicknessBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.width) === settings.borderThickness));

    toggleSmooth.checked = settings.smoothAnimation;
    togglePill.checked = settings.showFloatingPill;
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
    STORAGE_AREA.set(patch, () => {
      try {
        chrome.runtime.sendMessage({ type: 'FOCUS_CELL_BADGE_SYNC', settings });
      } catch (_) {}
    });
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
      if (isRecording && tab !== 'settings') stopRecording();
    });
  });

  // Focus & Style
  modeCards.forEach((card) => card.addEventListener('click', () => savePatch({ mode: card.dataset.mode })));
  customColorInput.addEventListener('input', () => {
    if (/^#[0-9a-fA-F]{6}$/.test(customColorInput.value)) savePatch({ color: customColorInput.value });
  });
  opacitySlider.addEventListener('input', () => {
    syncSliderFill(opacitySlider);
    savePatch({ opacity: Number(opacitySlider.value) / 100 });
  });
  dimSlider.addEventListener('input', () => {
    syncSliderFill(dimSlider);
    savePatch({ dimOpacity: Number(dimSlider.value) / 100 });
  });

  // Entry Tools
  togglePeek.addEventListener('change', () => savePatch({ peekModeEnabled: togglePeek.checked }));
  toggleRuler.addEventListener('change', () => savePatch({ rulerEnabled: toggleRuler.checked }));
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
  toggleCellBadge.addEventListener('change', () => savePatch({ showCellBadge: toggleCellBadge.checked }));
  toggleToasts.addEventListener('change', () => savePatch({ showToasts: toggleToasts.checked }));

  // Shortcut Recorder
  function startRecording() {
    isRecording = true;
    shortcutRecorderBtn.classList.add('is-recording');
    recorderKeys.innerHTML = '<span style="color:#94a3b8;font-size:11.5px">Press keys…</span>';
    recorderState.textContent = 'Esc to cancel';
    recorderFeedback.className = 'recorder-feedback';
    recorderFeedback.textContent = 'Hold Alt, Ctrl, or Cmd and press any key (e.g. Alt+F, Ctrl+Shift+H).';
  }

  function stopRecording(feedbackText, feedbackTone = '') {
    isRecording = false;
    shortcutRecorderBtn.classList.remove('is-recording');
    renderKeycaps(recorderKeys, settings.shortcut);
    recorderState.textContent = 'Click to change';
    if (feedbackText) {
      recorderFeedback.className = `recorder-feedback ${feedbackTone ? `is-${feedbackTone}` : ''}`;
      recorderFeedback.textContent = feedbackText;
    }
  }

  shortcutRecorderBtn.addEventListener('click', () => {
    if (isRecording) stopRecording('Cancelled — keeping previous shortcut.', '');
    else startRecording();
  });

  resetShortcutBtn.addEventListener('click', () => {
    savePatch({ shortcut: { ...Config.DEFAULT_SHORTCUT } });
    stopRecording('Reset to default shortcut: Alt+S', 'ok');
  });

  window.addEventListener('keydown', (e) => {
    if (!isRecording) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      stopRecording('Cancelled — keeping previous shortcut.', '');
      return;
    }

    if (Config.isModifierOnlyKey(e.key)) {
      const held = [];
      if (e.ctrlKey) held.push('Ctrl');
      if (e.altKey) held.push('Alt');
      if (e.metaKey) held.push('Cmd');
      if (e.shiftKey) held.push('Shift');
      recorderKeys.innerHTML = held
        .map((p) => `<kbd class="kbd">${p}</kbd>`)
        .join('<span class="kbd-plus">+</span>') + '<span class="kbd-plus">+</span><span style="color:#64748b;font-size:11px">…</span>';
      return;
    }

    const candidate = Config.eventToShortcut(e);
    const check = Config.validateShortcut(candidate);
    if (!check.ok) {
      recorderFeedback.className = 'recorder-feedback is-error';
      recorderFeedback.textContent = check.message;
      return;
    }

    savePatch({ shortcut: candidate });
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

  chrome.storage.onChanged.addListener((_changes, areaName) => {
    if (areaName !== 'sync' && areaName !== 'local') return;
    STORAGE_AREA.get(null, (data) => {
      settings = Config.sanitizeSettings({ ...Config.DEFAULT_SETTINGS, ...(data || {}) });
      renderUI();
    });
  });
})();
