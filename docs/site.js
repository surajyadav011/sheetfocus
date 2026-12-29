(() => {
  const focusButton = document.querySelector('#focus-toggle');
  const autoButton = document.querySelector('#auto-toggle');
  const cells = Array.from(document.querySelectorAll('.sheet-grid [data-cell]'));
  const address = document.querySelector('#active-address');
  const value = document.querySelector('#active-value');
  const status = document.querySelector('#demo-status');
  const focusAddress = document.querySelector('#focus-address');
  const autoAddress = document.querySelector('#auto-address');
  const grid = document.querySelector('.sheet-grid');
  const focusValues = { C2: '$ 9,800', C3: '$ 18,420', C4: '$ 6,250', C5: '$ 12,100', A2: 'Northstar', B2: 'Review', D2: 'Mia', A3: 'Aperture', B3: 'Proposal', D3: 'Sam', A4: 'Meridian', B4: 'Qualified', D4: 'Noah', A5: 'Fieldwork', B5: 'Review', D5: 'Iris' };
  let active = 'C3';
  let focusCell = null;

  function render() {
    const focus = focusButton.getAttribute('aria-pressed') === 'true';
    const auto = autoButton.getAttribute('aria-pressed') === 'true';
    const [focusCol, focusRow] = (focus ? focusCell : active);
    const [autoCol, autoRow] = active;
    const autoPausedOnFocus = focus && auto && focusCell === active;
    const showAuto = auto && !autoPausedOnFocus;
    grid.classList.toggle('focus-on', focus);
    grid.classList.toggle('auto-on', showAuto);
    for (const cell of cells) {
      const cellAddress = cell.dataset.cell;
      const cellCol = cellAddress[0];
      const cellRow = cellAddress.slice(1);
      const isFocusCell = focus && cellAddress === focusCell;
      const isAutoCell = auto && cellAddress === active;
      cell.classList.toggle('focus-row', focus && cellRow === focusRow && !isFocusCell);
      cell.classList.toggle('focus-col', focus && cellCol === focusCol && !isFocusCell);
      cell.classList.toggle('focus-cell', isFocusCell);
      cell.classList.toggle('auto-row', showAuto && cellRow === autoRow && !isAutoCell);
      cell.classList.toggle('auto-col', showAuto && cellCol === autoCol && !isAutoCell);
      cell.classList.toggle('auto-cell', showAuto && isAutoCell);
    }
    address.textContent = active;
    value.textContent = focusValues[active] || '';
    status.textContent = focus || auto ? (focus && auto ? autoPausedOnFocus ? `Focus ${focusCell} · Auto paused` : `Focus ${focusCell} + Auto ON` : focus ? `Focus pinned ${focusCell}` : 'Auto Color ON') : 'Ready';
    focusAddress.hidden = !focus;
    focusAddress.textContent = focus ? `F:${focusCell}` : 'F:—';
    autoAddress.hidden = !auto;
    autoAddress.textContent = auto ? `A:${active}` : 'A:—';
    autoAddress.title = autoPausedOnFocus ? 'Auto Color is paused while selection matches pinned Focus' : `Auto Color current cell ${active}`;
  }

  focusButton.addEventListener('click', () => {
    const enabling = focusButton.getAttribute('aria-pressed') !== 'true';
    focusCell = enabling ? active : null;
    focusButton.setAttribute('aria-pressed', enabling);
    render();
  });
  autoButton.addEventListener('click', () => {
    autoButton.setAttribute('aria-pressed', autoButton.getAttribute('aria-pressed') !== 'true');
    render();
  });
  focusAddress.addEventListener('click', () => {
    if (!focusCell) return;
    active = focusCell;
    render();
  });
  autoAddress.addEventListener('click', () => {
    if (autoButton.getAttribute('aria-pressed') !== 'true') return;
    render();
  });
  for (const cell of cells) {
    cell.addEventListener('click', () => {
      active = cell.dataset.cell;
      render();
    });
  }
  render();
})();
