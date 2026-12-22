// Poptávkový formulář: sestaví e-mail a otevře poštovní aplikaci.
const inquiry = document.querySelector('#inquiry-form');
inquiry.addEventListener('submit', event => {
  event.preventDefault();
  for (const field of inquiry.querySelectorAll('[required]:not([type=checkbox])')) {
    if (!field.value.trim()) {
      field.value = '';
      field.reportValidity();
      return;
    }
  }
  const data = new FormData(inquiry);
  const fields = [['Jméno a příjmení', 'name'], ['Telefon', 'phone'], ['E-mail', 'email']];
  const body = fields.map(([label, key]) => [label, data.get(key).trim()])
    .filter(([, value]) => value).map(([label, value]) => label + ': ' + value)
    .concat(data.getAll('site').length ? 'Sítě: ' + data.getAll('site').join(', ') : [], '', data.get('message').trim()).join('\r\n');
  const link = document.createElement('a');
  link.href = inquiry.action + '?subject=' + encodeURIComponent('Poptávka GeoBoss') + '&body=' + encodeURIComponent(body);
  link.click();
  document.querySelector('#inquiry-help').firstChild.data = 'Poptávku teď odešlete ve svém e-mailu. Pokud se neotevřel, napište nám na ';
});

// Plovoucí lišta, tlačítko nahoru, postupné zobrazení a počítadla.
const header = document.querySelector('.site-header');
const toTop = document.querySelector('.to-top');
const endBand = document.querySelector('.cta-band');
let lastY = scrollY;
const onScroll = () => {
  header?.classList.toggle('scrolled', scrollY > 30);
  // Lišta se při posunu dolů schová, nahoru vrátí; na konci stránky zůstává schovaná.
  const atEnd = endBand && endBand.getBoundingClientRect().top < 110;
  if (atEnd) header?.classList.add('away');
  else if (scrollY < 200) header?.classList.remove('away');
  else if (Math.abs(scrollY - lastY) > 6) header?.classList.toggle('away', scrollY > lastY);
  if (Math.abs(scrollY - lastY) > 6) lastY = scrollY;
  toTop?.classList.toggle('show', scrollY > 700);
};
addEventListener('scroll', onScroll, {passive: true});
onScroll();
toTop?.addEventListener('click', () => scrollTo({top: 0, behavior: 'smooth'}));

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const countUp = el => {
  const end = Number(el.dataset.count);
  if (reduced || end < 2) return;
  const start = performance.now();
  const tick = now => {
    const t = Math.min((now - start) / 900, 1);
    el.textContent = Math.round(end * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
const seen = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('in');
    entry.target.querySelectorAll('[data-count]').forEach(countUp);
    seen.unobserve(entry.target);
  }
}, {threshold: .18});
document.querySelectorAll('.reveal').forEach(el => seen.observe(el));

// Interaktivní ukázka sítí.
const figure = document.querySelector('.net-figure');
if (figure) {
  const tip = document.querySelector('.net-tip');
  const chips = [...document.querySelectorAll('.net-chip')];
  const spots = [...figure.querySelectorAll('.spot')];
  let locked = null;
  const show = net => {
    figure.classList.toggle('focus', Boolean(net));
    figure.querySelectorAll('[data-net]').forEach(el => el.classList.toggle('on', el.dataset.net === net));
    chips.forEach(chip => {
      chip.classList.toggle('on', chip.dataset.net === net);
      chip.setAttribute('aria-pressed', chip.dataset.net === net);
    });
    const spot = spots.find(s => s.dataset.net === net);
    tip.textContent = net ? (spot?.getAttribute('aria-label') ?? '') : 'Vyberte síť nebo bod v mapě.';
  };
  const pick = net => { locked = locked === net ? null : net; show(locked); };
  for (const el of [...chips, ...spots]) {
    el.addEventListener('mouseenter', () => show(el.dataset.net));
    el.addEventListener('mouseleave', () => show(locked));
    el.addEventListener('click', () => pick(el.dataset.net));
    el.addEventListener('keydown', e => { if (el.tagName !== 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(el.dataset.net); } });
  }
}

// Přepínač Pro koho je GeoBoss.
const tabs = [...document.querySelectorAll('.aud-tabs [role=tab]')];
const selectTab = tab => {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  }
};
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', e => {
    const step = {ArrowRight: 1, ArrowLeft: -1}[e.key];
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    selectTab(next); next.focus();
  });
});
