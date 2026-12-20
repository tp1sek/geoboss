// Vývojářský režim: výrobní čísla prvků (data-ui), odkaz na procesní mapu a historii verzí.
// Zapnutí: přidejte do adresy ?dev=1 (pamatuje si to prohlížeč), vypnutí: ?dev=0.
(() => {
  const key = 'geoboss-dev';
  const flag = new URLSearchParams(location.search).get('dev');
  let enabled = flag === '1';
  try {
    if (flag === '1') localStorage.setItem(key, '1');
    else if (flag === '0') localStorage.removeItem(key);
    else enabled = localStorage.getItem(key) === '1';
  } catch {}
  if (!enabled) return;
  const root = document.documentElement;
  root.classList.add('geoboss-dev');
  for (const element of document.querySelectorAll('[data-dev-only]')) element.hidden = false;
  for (const field of document.querySelectorAll('input[data-ui],select[data-ui],textarea[data-ui]')) {
    const badge = document.createElement('small');
    badge.className = 'ui-field-code';
    badge.textContent = field.dataset.ui;
    badge.setAttribute('aria-hidden', 'true');
    field.insertAdjacentElement('afterend', badge);
  }
  for (const toggle of document.querySelectorAll('.ui-toggle')) {
    toggle.onclick = () => {
      const shown = root.classList.toggle('ui-numbers');
      for (const button of document.querySelectorAll('.ui-toggle')) button.setAttribute('aria-pressed', String(shown));
    };
  }
})();
