(function () {
  'use strict';

  const Config = globalThis.FocusCellConfig;
  const STORAGE_AREA = chrome.storage.sync || chrome.storage.local;
  const STORAGE_AREA_NAME = chrome.storage.sync ? 'sync' : 'local';

  // State
  let settings = Config.sanitizeSettings(Config.DEFAULT_SETTINGS);
  let recordingTarget = null; // null | 'focus' | 'nextRow'
  let editingRuleId = null;   // null | rule.id being edited in form
  let previewRow = 2;         // active cursor cell in mini-sheet
  let previewCol = 3;
  let focusPreviewRow = null; // Focus stays anchored until its toggle is turned off.
  let focusPreviewCol = null;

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
  const autoOpacitySlider = document.getElementById('autoOpacitySlider');
  const autoOpacityValue = document.getElementById('autoOpacityValue');

  const toggleValidation = document.getElementById('toggleValidation');
  const validationControls = document.getElementById('validationControls');
  const valRuleCountBadge = document.getElementById('valRuleCountBadge');
  const valColInput = document.getElementById('valColInput');
  const valTypeSelect = document.getElementById('valTypeSelect');
  const valOperatorSelect = document.getElementById('valOperatorSelect');
  const valValueRow = document.getElementById('valValueRow');
  const valPrimaryField = document.getElementById('valPrimaryField');
  const valSecondaryField = document.getElementById('valSecondaryField');
  const valValueLabel = document.getElementById('valValueLabel');
  const valValueInput = document.getElementById('valValueInput');
  const valValue2Input = document.getElementById('valValue2Input');
  const valLabelInput = document.getElementById('valLabelInput');
  const valAllowBlankWrap = document.getElementById('valAllowBlankWrap');
  const valAllowBlankCheck = document.getElementById('valAllowBlankCheck');
  const valCancelEditBtn = document.getElementById('valCancelEditBtn');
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
  const quickJumpUis = [
    {
      toggle: document.getElementById('quickJumpAddToggle'),
      editor: document.getElementById('quickJumpEditor'),
      input: document.getElementById('quickJumpInput'),
      add: document.getElementById('quickJumpAddBtn'),
      list: document.getElementById('quickJumpList'),
      feedback: document.getElementById('quickJumpFeedback')
    },
    {
      toggle: document.getElementById('settingsQuickJumpAddToggle'),
      editor: document.getElementById('settingsQuickJumpEditor'),
      input: document.getElementById('settingsQuickJumpInput'),
      add: document.getElementById('settingsQuickJumpAddBtn'),
      list: document.getElementById('settingsQuickJumpList'),
      feedback: document.getElementById('settingsQuickJumpFeedback')
    }
  ];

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
  const autoColorShortcutRecorderBtn = document.getElementById('autoColorShortcutRecorderBtn');
  const autoColorShortcutRecorderKeys = document.getElementById('autoColorShortcutRecorderKeys');
  const autoColorShortcutRecorderState = document.getElementById('autoColorShortcutRecorderState');
  const autoColorShortcutRecorderFeedback = document.getElementById('autoColorShortcutRecorderFeedback');
  const resetAutoColorShortcutBtn = document.getElementById('resetAutoColorShortcutBtn');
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

  function applyFocusColor(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    savePatch({ color: hex });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { color: hex });
  }

  function applyAutoColor(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    savePatch({ autoColorHex: hex });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { autoColorHex: hex });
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
      btn.addEventListener('click', () => applyFocusColor(preset.hex));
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
          if (!settings.focusActive) {
            focusPreviewRow = r;
            focusPreviewCol = c;
          }
          renderMiniSheetHighlight();
        });
        miniSheet.appendChild(cell);
      }
    }
  }

  function renderMiniSheetHighlight() {
    const active = settings.extensionEnabled;
    const focusOn = active && settings.focusActive;
    const autoOn = active && settings.autoColorEnabled;

    const fMode = settings.mode;
    const fRow = focusOn && (fMode === 'crosshair' || fMode === 'row' || fMode === 'spotlight');
    const fCol = focusOn && (fMode === 'crosshair' || fMode === 'col' || fMode === 'spotlight');
    const fDim = focusOn && fMode === 'spotlight';

    const aScope = settings.autoColorScope || 'both';
    const aRow = autoOn && (aScope === 'row' || aScope === 'both');
    const aCol = autoOn && (aScope === 'col' || aScope === 'both');

    // If neither is ON yet, show a subtle Focus preview on clicked cell so users can pick style
    const demoMode = active && !focusOn && !autoOn;
    const dRow = demoMode && (fMode === 'crosshair' || fMode === 'row' || fMode === 'spotlight');
    const dCol = demoMode && (fMode === 'crosshair' || fMode === 'col' || fMode === 'spotlight');
    const dDim = demoMode && fMode === 'spotlight';

    const fTargetR = focusPreviewRow || previewRow;
    const fTargetC = focusPreviewCol || previewCol;
    const pinnedFocus = `${COLS[fTargetC - 1]}${fTargetR}`;
    const activeCell = `${COLS[previewCol - 1]}${previewRow}`;
    if (focusOn && autoOn) {
      previewCellBadge.textContent = `Focus ${pinnedFocus} · Auto ${activeCell}`;
    } else if (focusOn) {
      previewCellBadge.textContent = `Focus pinned · ${pinnedFocus}`;
    } else if (autoOn) {
      previewCellBadge.textContent = `Auto · ${COLS[previewCol - 1]}${previewRow}`;
    } else {
      previewCellBadge.textContent = `Click a cell · ${COLS[previewCol - 1]}${previewRow}`;
    }

    for (const el of miniSheet.querySelectorAll('.ms-cell')) {
      el.classList.remove('is-band', 'is-dim', 'is-active', 'has-ring', 'is-auto-band', 'is-auto-active');
      const r = Number(el.dataset.row || 0);
      const c = Number(el.dataset.col || 0);
      if (!active) continue;

      const isAutoCell = autoOn && r === previewRow && c === previewCol;
      const inAutoBand = autoOn && ((r === previewRow && aRow) || (c === previewCol && aCol));

      const isFocusCell = (focusOn || demoMode) && r === fTargetR && c === fTargetC;
      const inFocusBand = (focusOn && ((r === fTargetR && fRow) || (c === fTargetC && fCol))) ||
                          (demoMode && ((r === fTargetR && dRow) || (c === fTargetC && dCol)));
      const inFocusDim = (focusOn && fDim) || (demoMode && dDim);

      if (inAutoBand) el.classList.add('is-auto-band');
      if (isAutoCell) el.classList.add('is-auto-active');

      if (isFocusCell) {
        el.classList.add('is-active');
        if (settings.showActiveBorder) el.classList.add('has-ring');
      } else if (inFocusBand) {
        el.classList.add('is-band');
      } else if (inFocusDim && r > 0 && c > 0 && !inAutoBand) {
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
  function populateOperatorOptions(type, selectedOp) {
    const ops = Config.getOperatorsForType(type);
    valOperatorSelect.innerHTML = '';
    for (const op of ops) {
      const opt = document.createElement('option');
      opt.value = op.id;
      opt.textContent = op.label;
      valOperatorSelect.appendChild(opt);
    }
    const match = ops.find((o) => o.id === selectedOp);
    valOperatorSelect.value = match ? match.id : ops[0].id;
  }

  function syncValConditionInputs() {
    const type = valTypeSelect.value;
    const op = valOperatorSelect.value;
    const meta = Config.getOperatorMeta(type, op);

    const showBlankToggle = type !== 'notEmpty';
    valAllowBlankWrap.classList.toggle('is-hidden', !showBlankToggle);

    if (meta.input === 'none') {
      valValueRow.classList.add('is-hidden');
      valValueRow.classList.remove('is-range');
      valSecondaryField.classList.add('is-hidden');
      return;
    }

    valValueRow.classList.remove('is-hidden');
    if (meta.input === 'range') {
      valValueRow.classList.add('is-range');
      valValueLabel.textContent = type === 'phone' ? 'Min Digits' : 'Min Value';
      valValueInput.type = 'number';
      valValueInput.placeholder = meta.placeholder || 'Min';
      valSecondaryField.classList.remove('is-hidden');
      valValue2Input.type = 'number';
      valValue2Input.placeholder = meta.placeholder2 || 'Max';
    } else if (meta.input === 'digits') {
      valValueRow.classList.remove('is-range');
      valSecondaryField.classList.add('is-hidden');
      valValueLabel.textContent = type === 'text' ? 'Characters' : 'Digits';
      valValueInput.type = 'number';
      valValueInput.placeholder = meta.placeholder || '10';
      if (type === 'phone' && op === 'digits_eq' && !valValueInput.value) {
        valValueInput.value = '10';
      }
    } else if (meta.input === 'number') {
      valValueRow.classList.remove('is-range');
      valSecondaryField.classList.add('is-hidden');
      valValueLabel.textContent = 'Number Value';
      valValueInput.type = 'text';
      valValueInput.placeholder = meta.placeholder || 'e.g. 100';
    } else {
      valValueRow.classList.remove('is-range');
      valSecondaryField.classList.add('is-hidden');
      valValueLabel.textContent = op === 'in_list'
        ? 'Options (comma-separated)'
        : op === 'regex'
          ? 'Regex Pattern'
          : type === 'email'
            ? 'Domain'
            : 'Match Text';
      valValueInput.type = 'text';
      valValueInput.placeholder = meta.placeholder || '';
    }
  }

  function resetValForm() {
    editingRuleId = null;
    valColInput.value = '';
    valLabelInput.value = '';
    valValueInput.value = '';
    valValue2Input.value = '';
    valAllowBlankCheck.checked = true;
    valAddRuleBtn.textContent = '+ Add Rule';
    valAddRuleBtn.classList.remove('is-editing');
    valCancelEditBtn.classList.add('is-hidden');
    syncValConditionInputs();
  }

  function loadRuleIntoForm(rule) {
    editingRuleId = rule.id;
    valColInput.value = rule.col;
    valTypeSelect.value = rule.type;
    populateOperatorOptions(rule.type, rule.operator);
    valLabelInput.value = rule.label || '';
    valValueInput.value = rule.value || '';
    valValue2Input.value = rule.value2 || '';
    valAllowBlankCheck.checked = rule.allowBlank !== false;
    valAddRuleBtn.textContent = 'Save Rule';
    valAddRuleBtn.classList.add('is-editing');
    valCancelEditBtn.classList.remove('is-hidden');
    syncValConditionInputs();
    valFeedback.className = 'val-feedback';
    valFeedback.textContent = `Editing Col ${rule.col} rule — click Save Rule to update.`;
    valColInput.focus();
  }

  function addPresetRule(preset) {
    const existing = Array.isArray(settings.validationRules) ? settings.validationRules : [];
    if (existing.length >= 25) return;
    const rule = Config.sanitizeValidationRule({
      ...preset,
      id: `vr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    });
    if (!rule) return;
    savePatch({ validationEnabled: true, validationRules: [...existing, rule] });
    valFeedback.className = 'val-feedback is-ok';
    valFeedback.textContent = `Added preset: ${Config.describeValidationRule(rule)}`;
  }

  function renderValidationRules() {
    const rules = Array.isArray(settings.validationRules) ? settings.validationRules : [];
    valRuleCountBadge.textContent = String(rules.length);
    valRulesList.innerHTML = '';

    if (!rules.length) {
      const box = document.createElement('div');
      box.className = 'val-empty-box';

      const msg = document.createElement('div');
      msg.className = 'val-empty-text';
      msg.textContent = 'No validation rules yet. Add one above or use a quick preset:';

      const presets = document.createElement('div');
      presets.className = 'val-presets';
      const quickList = [
        { title: '+ Phone 10d',     rule: { col: 'B', type: 'phone',  operator: 'digits_eq', value: '10', label: 'Phone' } },
        { title: '+ Amount > 0',    rule: { col: 'C', type: 'number', operator: 'gt',        value: '0',  label: 'Amount' } },
        { title: '+ No Duplicate',  rule: { col: 'A', type: 'unique', operator: 'none',      value: '',   label: 'ID' } },
        { title: '+ Email',         rule: { col: 'D', type: 'email',  operator: 'none',      value: '',   label: 'Email' } }
      ];
      for (const p of quickList) {
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.className = 'val-preset-btn';
        pb.textContent = p.title;
        pb.addEventListener('click', () => addPresetRule(p.rule));
        presets.appendChild(pb);
      }

      box.append(msg, presets);
      valRulesList.appendChild(box);
      return;
    }

    for (const rule of rules) {
      const typeMeta = Config.VALIDATION_TYPES.find((t) => t.id === rule.type);
      const card = document.createElement('div');
      card.className = 'val-rule-card';
      if (rule.enabled === false) card.classList.add('is-muted');

      const colBadge = document.createElement('span');
      colBadge.className = `val-rule-col t-${rule.type}`;
      colBadge.textContent = rule.col;

      const meta = document.createElement('div');
      meta.className = 'val-rule-meta';

      const top = document.createElement('div');
      top.className = 'val-rule-top';
      const name = document.createElement('span');
      name.className = 'val-rule-name';
      name.textContent = rule.label || (typeMeta ? typeMeta.label : rule.type);
      const tag = document.createElement('span');
      tag.className = 'val-rule-tag';
      tag.textContent = typeMeta ? typeMeta.tag : rule.type.toUpperCase();
      top.append(name, tag);

      const cond = document.createElement('div');
      cond.className = 'val-rule-cond';
      const blankNote = rule.type !== 'notEmpty' && rule.allowBlank === false ? ' · Required' : '';
      cond.textContent = `${Config.describeValidationCondition(rule)}${blankNote}`;

      meta.append(top, cond);

      const actions = document.createElement('div');
      actions.className = 'val-rule-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = `val-icon-btn ${rule.enabled !== false ? 'is-on' : ''}`;
      toggleBtn.title = rule.enabled !== false ? 'Disable rule' : 'Enable rule';
      toggleBtn.textContent = rule.enabled !== false ? '●' : '○';
      toggleBtn.addEventListener('click', () => {
        const next = rules.map((r) => (r.id === rule.id ? { ...r, enabled: r.enabled === false } : r));
        savePatch({ validationRules: next });
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'val-icon-btn';
      editBtn.title = 'Edit rule';
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', () => loadRuleIntoForm(rule));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'val-icon-btn is-del';
      delBtn.title = 'Delete rule';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        if (editingRuleId === rule.id) resetValForm();
        savePatch({ validationRules: rules.filter((r) => r.id !== rule.id) });
      });

      actions.append(toggleBtn, editBtn, delBtn);
      card.append(colBadge, meta, actions);
      valRulesList.appendChild(card);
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

  function renderQuickJumpColumns() {
    const entries = settings.quickJumpColumns || [];
    for (const ui of quickJumpUis) {
      ui.list.replaceChildren();
      if (!entries.length) {
        const empty = document.createElement('span');
        empty.className = 'quick-jump-empty';
        empty.textContent = 'No saved columns yet. Click + and add one, e.g. C.';
        ui.list.appendChild(empty);
        continue;
      }
      for (const entry of entries) {
        const chip = document.createElement('span');
        chip.className = 'quick-jump-chip';

        const jump = document.createElement('button');
        jump.type = 'button';
        jump.className = 'quick-jump-chip-go';
        jump.textContent = entry.label ? `${entry.label} · ${entry.col}` : entry.col;
        jump.title = entry.label
          ? `${entry.label} (column ${entry.col}) — jump on the active row`
          : `Jump to column ${entry.col} on the active row`;
        jump.setAttribute('aria-label', entry.label
          ? `Jump to ${entry.label}, column ${entry.col}, on the active row`
          : `Jump to column ${entry.col} on the active row`);
        jump.addEventListener('click', () => sendToActiveSheet('SHEETFOCUS_JUMP_TO_COLUMN', { column: entry.col }));

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'quick-jump-chip-remove';
        remove.textContent = '×';
        remove.title = `Remove ${entry.col}`;
        remove.setAttribute('aria-label', `Remove quick-jump column ${entry.col}`);
        remove.addEventListener('click', () => {
          savePatch({ quickJumpColumns: entries.filter((item) => item.col !== entry.col) });
        });

        chip.append(jump, remove);
        ui.list.appendChild(chip);
      }
    }
  }

  function addQuickJumpColumn(ui) {
    const entry = Config.parseQuickJumpColumn(ui.input.value);
    if (!entry) {
      ui.feedback.className = 'quick-jump-feedback is-error';
      ui.feedback.textContent = 'Enter one valid column, like C or C:Phone (A–XFD).';
      ui.input.focus();
      return;
    }
    const existing = settings.quickJumpColumns || [];
    const existingIndex = existing.findIndex((item) => item.col === entry.col);
    if (existingIndex >= 0) {
      const previous = existing[existingIndex];
      if (!entry.label || entry.label === previous.label) {
        ui.feedback.className = 'quick-jump-feedback is-error';
        ui.feedback.textContent = entry.label
          ? `${entry.col} is already saved with that name.`
          : `${entry.col} is already saved. Add a name like ${entry.col}:Phone to label it.`;
        ui.input.focus();
        return;
      }
      const updated = existing.map((item, index) => index === existingIndex ? entry : item);
      savePatch({ quickJumpColumns: updated });
      ui.input.value = '';
      ui.editor.hidden = true;
      ui.toggle.setAttribute('aria-expanded', 'false');
      ui.toggle.textContent = '+';
      ui.toggle.title = 'Add a quick-jump column';
      ui.feedback.className = 'quick-jump-feedback';
      ui.feedback.textContent = `Updated ${entry.col} name to “${entry.label}”.`;
      return;
    }
    if (existing.length >= 150) {
      ui.feedback.className = 'quick-jump-feedback is-error';
      ui.feedback.textContent = 'You reached the 150 saved-column limit.';
      return;
    }

    savePatch({ quickJumpColumns: [...existing, entry] });
    ui.input.value = '';
    ui.editor.hidden = true;
    ui.toggle.setAttribute('aria-expanded', 'false');
    ui.toggle.textContent = '+';
    ui.toggle.title = 'Add a quick-jump column';
    ui.feedback.className = 'quick-jump-feedback';
    ui.feedback.textContent = `Added ${entry.col}. Click its chip to jump on the active row.`;
  }

  function renderUI() {
    if (settings.focusActive && focusPreviewRow === null) {
      focusPreviewRow = previewRow;
      focusPreviewCol = previewCol;
    }
    const focusHex = settings.color || '#10b981';
    const autoHex = settings.autoColorHex || '#3b82f6';
    const ringHex = Config.getAccentBorderColor(focusHex);
    const autoRingHex = Config.getAccentBorderColor(autoHex);
    const shortcutLabel = Config.formatShortcut(settings.shortcut);

    document.documentElement.style.setProperty('--accent', focusHex);
    document.documentElement.style.setProperty('--accent-fill', Config.hexToRgba(focusHex, settings.opacity));
    document.documentElement.style.setProperty('--accent-edge', Config.hexToRgba(focusHex, Math.min(0.75, settings.opacity + 0.25)));
    document.documentElement.style.setProperty('--accent-glow', Config.hexToRgba(focusHex, 0.30));
    document.documentElement.style.setProperty('--ring-color', ringHex);
    document.documentElement.style.setProperty('--auto-fill', Config.hexToRgba(autoHex, settings.autoColorOpacity));
    document.documentElement.style.setProperty('--auto-ring', autoRingHex);
    document.documentElement.style.setProperty('--dim-fill', `rgba(2, 6, 23, ${Math.min(0.62, settings.dimOpacity + 0.14)})`);
    document.documentElement.style.setProperty('--preview-ring-w', `${Math.min(3, settings.borderThickness)}px`);

    appEl.classList.toggle('is-off', !settings.extensionEnabled);
    appEl.classList.toggle('is-ready', settings.extensionEnabled && !settings.focusActive && !settings.autoColorEnabled);
    appEl.classList.toggle('is-focus-on', settings.extensionEnabled && (settings.focusActive || settings.autoColorEnabled));

    masterToggle.checked = settings.extensionEnabled;
    masterLabel.textContent = settings.extensionEnabled ? 'ON' : 'OFF';

    if (!settings.extensionEnabled) {
      statusLabel.textContent = 'Disabled · Complete OFF';
    } else if (settings.focusActive && settings.autoColorEnabled) {
      statusLabel.textContent = `Focus pinned + Auto Color ON`;
    } else if (settings.autoColorEnabled) {
      const sText = settings.autoColorScope === 'row' ? 'Row' : settings.autoColorScope === 'col' ? 'Col' : 'Both';
      statusLabel.textContent = `Auto Color (${sText}) · ${Config.formatShortcut(settings.autoColorShortcut)} to toggle`;
    } else if (settings.focusActive) {
      const focusCell = focusPreviewRow ? `${COLS[focusPreviewCol - 1]}${focusPreviewRow}` : 'active cell';
      statusLabel.textContent = `Focus pinned · ${focusCell} · ${shortcutLabel} to toggle`;
    } else {
      statusLabel.textContent = `Ready · ${shortcutLabel}${settings.peekModeEnabled ? ` · Hold ${settings.peekKey}` : ''}`;
    }

    // Focus CTA (Lock/Unlock)
    focusCtaBtn.classList.toggle('is-active', settings.extensionEnabled && settings.focusActive);
    if (settings.focusActive && settings.extensionEnabled) {
      focusCtaTitle.textContent = 'Focus is Pinned';
      focusCtaSub.textContent = 'Stays on its original cell while Auto Color follows clicks';
    } else {
      focusCtaTitle.textContent = 'Pin Focus to Active Cell';
      focusCtaSub.textContent = 'Focus stays here; Auto Color can follow other selections';
    }
    renderKeycaps(ctaKeycaps, settings.shortcut);

    // Focus Mode swatches & mode cards (100% independent of Auto Focus)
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

    // Auto Color follows the active cell with independent color, intensity, and scope.
    toggleAutoColor.checked = settings.autoColorEnabled;
    autoColorControls.classList.toggle('is-disabled', !settings.autoColorEnabled);
    autoScopeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.scope === settings.autoColorScope));
    const lowerAutoHex = autoHex.toLowerCase();
    autoColorDots.forEach((b) => b.classList.toggle('is-selected', b.dataset.color.toLowerCase() === lowerAutoHex));
    autoColorCustomInput.value = autoHex;
    const autoOpacityPct = Math.round(settings.autoColorOpacity * 100);
    autoOpacitySlider.value = String(autoOpacityPct);
    autoOpacityValue.textContent = `${autoOpacityPct}%`;
    syncSliderFill(autoOpacitySlider);

    toggleValidation.checked = settings.validationEnabled;
    validationControls.classList.toggle('is-disabled', !settings.validationEnabled);
    syncValConditionInputs();
    renderValidationRules();

    toggleReqCols.checked = settings.requiredColsEnabled;
    reqColsControls.classList.toggle('is-disabled', !settings.requiredColsEnabled);
    if (document.activeElement !== reqColsInput) {
      reqColsInput.value = settings.requiredColsSpec || '';
    }
    if (!settings.requiredColsEnabled) {
      reqShortcutBadge.textContent = Config.formatShortcut(settings.nextRowShortcut);
    } else {
      reqShortcutBadge.textContent = Config.formatShortcut(settings.nextRowShortcut);
    }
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
    renderQuickJumpColumns();

    // Settings tab
    if (recordingTarget !== 'focus') {
      renderKeycaps(recorderKeys, settings.shortcut);
      recorderState.textContent = 'Click to change';
    }
    if (recordingTarget !== 'nextRow') {
      renderKeycaps(nextRowRecorderKeys, settings.nextRowShortcut);
      renderKeycaps(autoColorShortcutRecorderKeys, settings.autoColorShortcut);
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
      focusPreviewRow = previewRow;
      focusPreviewCol = previewCol;
      savePatch({ extensionEnabled: true, focusActive: true });
      return;
    }
    if (!settings.focusActive) {
      focusPreviewRow = previewRow;
      focusPreviewCol = previewCol;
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

  // Focus & Style (independent of Auto Focus)
  modeCards.forEach((card) => card.addEventListener('click', () => {
    const mode = card.dataset.mode;
    savePatch({ mode });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { mode });
  }));
  customColorInput.addEventListener('input', () => applyFocusColor(customColorInput.value));
  opacitySlider.addEventListener('input', () => {
    const opacity = Number(opacitySlider.value) / 100;
    syncSliderFill(opacitySlider);
    savePatch({ opacity });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { opacity });
  });
  dimSlider.addEventListener('input', () => {
    const dimOpacity = Number(dimSlider.value) / 100;
    syncSliderFill(dimSlider);
    savePatch({ dimOpacity });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { dimOpacity });
  });

  // Entry Tools — Auto Focus (completely independent color & scope)
  toggleAutoColor.addEventListener('change', () => {
    savePatch({ autoColorEnabled: toggleAutoColor.checked });
    sendToActiveSheet('SHEETFOCUS_SET_AUTO_COLOR', { enabled: toggleAutoColor.checked });
  });
  autoScopeBtns.forEach((btn) => btn.addEventListener('click', () => {
    const autoColorScope = btn.dataset.scope;
    savePatch({ autoColorScope });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { autoColorScope });
  }));
  autoColorDots.forEach((btn) => btn.addEventListener('click', () => applyAutoColor(btn.dataset.color)));
  autoColorCustomInput.addEventListener('input', () => applyAutoColor(autoColorCustomInput.value));
  autoOpacitySlider.addEventListener('input', () => {
    const autoColorOpacity = Number(autoOpacitySlider.value) / 100;
    autoOpacityValue.textContent = `${autoOpacitySlider.value}%`;
    syncSliderFill(autoOpacitySlider);
    savePatch({ autoColorOpacity });
    sendToActiveSheet('SHEETFOCUS_APPLY_STYLE', { autoColorOpacity });
  });

  // Smart Data Validation Rule Builder
  toggleValidation.addEventListener('change', () => savePatch({ validationEnabled: toggleValidation.checked }));
  valTypeSelect.addEventListener('change', () => {
    valValueInput.value = '';
    valValue2Input.value = '';
    populateOperatorOptions(valTypeSelect.value);
    syncValConditionInputs();
  });
  valOperatorSelect.addEventListener('change', syncValConditionInputs);
  valCancelEditBtn.addEventListener('click', () => {
    resetValForm();
    valFeedback.className = 'val-feedback';
    valFeedback.textContent = 'Edit cancelled.';
  });

  function saveValidationRuleFromForm() {
    const col = valColInput.value.trim().toUpperCase();
    if (!/^[A-Z]{1,3}$/.test(col)) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Enter a valid column letter (e.g. A, B, AA).';
      valColInput.focus();
      return;
    }

    const type = valTypeSelect.value;
    const operator = valOperatorSelect.value;
    const opMeta = Config.getOperatorMeta(type, operator);
    const val1 = valValueInput.value.trim();
    const val2 = valValue2Input.value.trim();
    if (opMeta.input !== 'none' && opMeta.input !== 'range' && !val1) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Enter a value for this condition.';
      valValueInput.focus();
      return;
    }
    if (opMeta.input === 'range' && !val1 && !val2) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Enter a minimum, a maximum, or both.';
      valValueInput.focus();
      return;
    }
    if (opMeta.input === 'range') {
      const values = [val1, val2].filter(Boolean);
      const isPhoneRange = type === 'phone';
      const validRange = values.every((v) => isPhoneRange ? /^\d+$/.test(v) : Number.isFinite(Config.parseFlexibleNumber(v)));
      if (!validRange) {
        valFeedback.className = 'val-feedback is-error';
        valFeedback.textContent = isPhoneRange ? 'Phone digit limits must be whole numbers.' : 'Range limits must be valid numbers.';
        valValueInput.focus();
        return;
      }
    }
    if (opMeta.input === 'range' && val1 && val2 && Number.isFinite(Number(val1)) && Number.isFinite(Number(val2)) && Number(val1) > Number(val2)) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Minimum must be less than or equal to maximum.';
      valValueInput.focus();
      return;
    }
    if (opMeta.input === 'digits' && (!/^\d+$/.test(val1) || Number(val1) < 1)) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Enter a whole number greater than zero.';
      valValueInput.focus();
      return;
    }
    if (opMeta.input === 'number' && !Number.isFinite(Config.parseFlexibleNumber(val1))) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Enter a valid number (for example 100 or 12.5).';
      valValueInput.focus();
      return;
    }
    if (operator === 'regex') {
      try { new RegExp(val1); } catch (_) {
        valFeedback.className = 'val-feedback is-error';
        valFeedback.textContent = 'That regular expression is not valid.';
        valValueInput.focus();
        return;
      }
    }

    const existing = Array.isArray(settings.validationRules) ? settings.validationRules : [];
    const isEditing = Boolean(editingRuleId);
    if (!isEditing && existing.length >= 25) {
      valFeedback.className = 'val-feedback is-error';
      valFeedback.textContent = 'Maximum 25 rules reached — remove one first.';
      return;
    }

    const rule = Config.sanitizeValidationRule({
      id: editingRuleId || `vr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      col,
      type,
      operator,
      value: val1,
      value2: val2,
      digits: opMeta.input === 'digits' ? Math.round(Number(val1)) : 0,
      allowBlank: type === 'notEmpty' ? false : valAllowBlankCheck.checked,
      enabled: true,
      label: valLabelInput.value.trim()
    });
    if (!rule) return;

    const nextRules = isEditing
      ? existing.map((r) => (r.id === editingRuleId ? rule : r))
      : [...existing, rule];

    savePatch({
      validationEnabled: true,
      validationRules: nextRules
    });

    resetValForm();
    valFeedback.className = 'val-feedback is-ok';
    valFeedback.textContent = `${isEditing ? 'Updated' : 'Added'}: ${Config.describeValidationRule(rule)}`;
  }

  valAddRuleBtn.addEventListener('click', saveValidationRuleFromForm);
  [valColInput, valLabelInput, valValueInput, valValue2Input].forEach((el) => {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveValidationRuleFromForm();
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
  document.getElementById('blankFillSetupBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://github.com/surajyadav011/sheetfocus/blob/main/apps-script/README.md' });
  });
  for (const ui of quickJumpUis) {
    ui.toggle.title = 'Add a quick-jump column';
    ui.toggle.addEventListener('click', () => {
      ui.editor.hidden = !ui.editor.hidden;
      ui.toggle.setAttribute('aria-expanded', String(!ui.editor.hidden));
      ui.toggle.textContent = ui.editor.hidden ? '+' : '−';
      ui.toggle.title = ui.editor.hidden ? 'Add a quick-jump column' : 'Close column editor';
      if (!ui.editor.hidden) ui.input.focus();
    });
    ui.add.addEventListener('click', () => addQuickJumpColumn(ui));
    ui.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addQuickJumpColumn(ui);
      }
    });
  }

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

  // Independent shortcut recorders.
  function getRecorderEls(target) {
    if (target === 'autoColor') {
      return { btn: autoColorShortcutRecorderBtn, keys: autoColorShortcutRecorderKeys, state: autoColorShortcutRecorderState, feedback: autoColorShortcutRecorderFeedback, current: settings.autoColorShortcut, other: [settings.shortcut, settings.nextRowShortcut], field: 'autoColorShortcut' };
    }
    if (target === 'nextRow') {
      return {
        btn: nextRowRecorderBtn,
        keys: nextRowRecorderKeys,
        state: nextRowRecorderState,
        feedback: nextRowRecorderFeedback,
        current: settings.nextRowShortcut,
        other: [settings.shortcut, settings.autoColorShortcut],
        field: 'nextRowShortcut'
      };
    }
    return {
      btn: shortcutRecorderBtn,
      keys: recorderKeys,
      state: recorderState,
      feedback: recorderFeedback,
      current: settings.shortcut,
      other: [settings.nextRowShortcut, settings.autoColorShortcut],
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
    renderKeycaps(ui.keys, settings[ui.field] || ui.current);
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

  autoColorShortcutRecorderBtn.addEventListener('click', () => {
    if (recordingTarget === 'autoColor') stopRecording('Cancelled — keeping previous shortcut.', '');
    else startRecording('autoColor');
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

  resetAutoColorShortcutBtn.addEventListener('click', () => {
    savePatch({ autoColorShortcut: { ...Config.DEFAULT_AUTO_COLOR_SHORTCUT } });
    if (recordingTarget === 'autoColor') stopRecording();
    renderKeycaps(autoColorShortcutRecorderKeys, settings.autoColorShortcut);
    autoColorShortcutRecorderFeedback.className = 'recorder-feedback is-ok';
    autoColorShortcutRecorderFeedback.textContent = 'Reset to default shortcut: Alt+Shift+A';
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
  populateOperatorOptions(valTypeSelect.value);
  syncValConditionInputs();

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
