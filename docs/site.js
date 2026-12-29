(() => {
  const focusButton = document.querySelector('#focus-toggle');
  const autoButton = document.querySelector('#auto-toggle');
  const cells = Array.from(document.querySelectorAll('.sheet-grid [data-cell]'));
  const address = document.querySelector('#active-address');
  const value = document.querySelector('#active-value');
  const status = document.querySelector('#demo-status');
  const grid = document.querySelector('.sheet-grid');
  const focusValues = { C2: '$ 9,800', C3: '$ 18,420', C4: '$ 6,250', C5: '$ 12,100', A2: 'Northstar', B2: 'Review', D2: 'Mia', A3: 'Aperture', B3: 'Proposal', D3: 'Sam', A4: 'Meridian', B4: 'Qualified', D4: 'Noah', A5: 'Fieldwork', B5: 'Review', D5: 'Iris' };
  let active = 'C3';
  let focusCell = null;

  function render() {
    const focus = focusButton.getAttribute('aria-pressed') === 'true';
    const auto = autoButton.getAttribute('aria-pressed') === 'true';
    const [focusCol, focusRow] = (focus ? focusCell : active);
    const [autoCol, autoRow] = active;
    grid.classList.toggle('focus-on', focus);
    grid.classList.toggle('auto-on', auto);
    for (const cell of cells) {
      const cellAddress = cell.dataset.cell;
      const cellCol = cellAddress[0];
      const cellRow = cellAddress.slice(1);
      const isFocusCell = focus && cellAddress === focusCell;
      const isAutoCell = auto && cellAddress === active;
      cell.classList.toggle('focus-row', focus && cellRow === focusRow && !isFocusCell);
      cell.classList.toggle('focus-col', focus && cellCol === focusCol && !isFocusCell);
      cell.classList.toggle('focus-cell', isFocusCell);
      cell.classList.toggle('auto-row', auto && cellRow === autoRow && !isAutoCell);
      cell.classList.toggle('auto-col', auto && cellCol === autoCol && !isAutoCell);
      cell.classList.toggle('auto-cell', isAutoCell);
    }
    address.textContent = active;
    value.textContent = focusValues[active] || '';
    status.textContent = focus || auto ? (focus && auto ? `Focus ${focusCell} + Auto ON` : focus ? `Focus pinned ${focusCell}` : 'Auto Color ON') : 'Ready';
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
  for (const cell of cells) {
    cell.addEventListener('click', () => {
      active = cell.dataset.cell;
      render();
    });
  }
  render();
})();
