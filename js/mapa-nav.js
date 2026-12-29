// Horní lišta s ikonami: vysouvací panely (Vrstvy, Hledat, Trasy) a rychlé akce
// (Legenda, Měření, Tisk, Evidence, Moje poloha).
(() => {
  const root = document.getElementById('geoboss-app');
  if (!root) return;
  const select = selector => root.querySelector(selector);
  const narrow = matchMedia('(max-width:615px)');
  const openers = [...root.querySelectorAll('[data-panel-open]')];
  const panels = [...root.querySelectorAll('.side-panel')];
  let current = null;

  const setPanel = (name, {focus = true} = {}) => {
    current = name;
    for (const panel of panels) panel.hidden = panel.id !== 'panel-' + name;
    for (const opener of openers) opener.setAttribute('aria-expanded', String(opener.dataset.panelOpen === name));
    root.dataset.panel = name || '';
    if (!name || !focus) return;
    const panel = select('#panel-' + name);
    if (name === 'hledat') { select('#address')?.focus(); return; }
    const heading = panel.querySelector('h2');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus();
  };
  const closePanel = () => {
    const last = current;
    setPanel(null);
    if (last) select('[data-panel-open="' + last + '"]')?.focus();
  };

  for (const opener of openers) {
    opener.onclick = () => current === opener.dataset.panelOpen ? closePanel() : setPanel(opener.dataset.panelOpen);
  }
  for (const button of root.querySelectorAll('[data-panel-close]')) button.onclick = closePanel;
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !current || document.querySelector('dialog[open]')) return;
    if (event.target.closest?.('#address') && select('#address').value) return;
    closePanel();
  });

  // Na mobilu panel po výběru trasy nebo adresy uhne, aby byla vidět mapa.
  select('.side-panels').addEventListener('click', event => {
    if (!narrow.matches) return;
    if (event.target.closest('button.item, #address-results [role="option"], #address-results button')) {
      setTimeout(() => setPanel(null, {focus: false}), 0);
    }
  });

  const clickAction = name => select('[data-action="' + name + '"]')?.click();
  const measureButton = select('[data-action="measure"]');
  const measureNav = select('[data-nav-action="measure"]');
  const syncMeasure = () => measureNav.setAttribute('aria-pressed', measureButton.getAttribute('aria-pressed') || 'false');
  new MutationObserver(syncMeasure).observe(measureButton, {attributes: true, attributeFilter: ['aria-pressed']});

  const actions = {
    measure: () => { if (narrow.matches) setPanel(null, {focus: false}); clickAction('measure'); },
    print: () => { setPanel(null, {focus: false}); clickAction('print-map'); },
    evidence: () => select('[data-account="evidence"]')?.click(),
    locate: () => clickAction('locate'),
  };
  for (const button of root.querySelectorAll('[data-nav-action]')) {
    button.addEventListener('click', () => actions[button.dataset.navAction]?.());
  }

  // Geodet při kreslení trasy potřebuje panel Trasy otevřený.
  const edit = select('.edit');
  new MutationObserver(() => { if (!edit.hidden && current !== 'trasy') setPanel('trasy', {focus: false}); })
    .observe(edit, {attributes: true, attributeFilter: ['hidden']});

  // Na začátku je vidět celá mapa, panely se otevírají z lišty.
  setPanel(null, {focus: false});
})();
