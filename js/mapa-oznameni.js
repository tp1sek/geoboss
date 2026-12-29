// Oznámení (ukázková data pilotu). Po napojení na server je bude posílat databáze
// podle zakázek, ke kterým má uživatel přístup.
(() => {
  const root = document.getElementById('geoboss-app');
  if (!root) return;
  const list = root.querySelector('.notice-list');
  const badge = root.querySelector('.nav-badge');
  const village = window.geoBossVillage;
  const storageKey = village ? 'geoboss-ukazka-oznameni' : 'geoboss-notices-read';
  const historyUrl = 'https://docs.google.com/spreadsheets/d/1OvC06Stt6jRWMJNVA-OSkMXw_nPEF7MPQTVFLFlggy0/edit';

  const notices = village?.notices ?? [
    {id: 'n-vykop-jihlava', kind: 'warning', time: 'dnes 7:12', title: 'Plánovaný výkop u vašich sítí',
      text: 'ELPE – Jihlava, Na Bělidle: stavební firma ohlásila výkop na 22.–23. 12. ve vzdálenosti do 2 m od vodovodu. Doporučujeme objednat vytyčení.',
      action: {label: 'Ukázat v mapě', project: 'jihlava'}},
    {id: 'n-zamereni-myslotinska', kind: 'survey', time: 'včera 16:40', title: 'Nové zaměření v zakázce',
      text: 'ELPE – Myslotínská 1978: geodet doplnil 12 úseků elektro a 3 chráničky podle výkresu DSPS 52/2026.',
      action: {label: 'Ukázat v mapě', project: 'firma'}},
    {id: 'n-foto-bacovice', kind: 'photo', time: 'včera 9:05', title: 'Nová fotka u trasy',
      text: 'Bácovice, veřejné osvětlení: k rozvaděči byla přidána fotka z kontroly.',
      action: {label: 'Ukázat v mapě', project: 'bacovice'}},
    {id: 'n-vytyceni', kind: 'done', time: '18. 12.', title: 'Vytyčení sítí potvrzeno',
      text: 'Žádost o vytyčení pro stavbu přípojky v Pelhřimově je potvrzená na 7. 1. 2027 v 8:00.'},
    {id: 'n-verze-0182', kind: 'info', time: '21. 12.', title: 'Nová verze GeoBossu',
      text: 'Přibyla oznámení, nové logo a jednodušší ovládání mapy na mobilu.',
      action: {label: 'Historie verzí', href: historyUrl}},
  ];
  const icons = {
    warning: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
    survey: '<path d="M4 18c3 0 3-6 6-6s3 6 6 6 3-12 4-12"/>',
    photo: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    done: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  };

  const readIds = () => { try { return new Set(JSON.parse(localStorage.getItem(storageKey)) || []); } catch { return new Set(); } };
  const saveRead = ids => { try { localStorage.setItem(storageKey, JSON.stringify([...ids])); } catch {} };

  const render = () => {
    const read = readIds();
    const unread = notices.filter(notice => !read.has(notice.id)).length;
    badge.hidden = !unread;
    badge.textContent = unread > 9 ? '9+' : String(unread);
    badge.closest('button').setAttribute('aria-label', unread ? `Oznámení, nepřečtených ${unread}` : 'Oznámení');
    list.replaceChildren(...notices.map(notice => {
      const item = document.createElement('li');
      item.className = 'notice notice-' + notice.kind + (read.has(notice.id) ? '' : ' unread');
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      icon.classList.add('notice-icon');
      icon.innerHTML = icons[notice.kind]; // pevné ikony z tohoto souboru, ne data od uživatele
      const body = document.createElement('div');
      body.className = 'notice-body';
      const head = document.createElement('div');
      head.className = 'notice-head';
      const title = document.createElement('strong');
      title.textContent = notice.title;
      const time = document.createElement('small');
      time.textContent = notice.time;
      head.append(title, time);
      const text = document.createElement('p');
      text.textContent = notice.text;
      body.append(head, text);
      if (notice.action) {
        const action = document.createElement(notice.action.href ? 'a' : 'button');
        action.className = 'notice-action';
        action.textContent = notice.action.label;
        if (notice.action.href) {
          action.href = notice.action.href;
          action.target = '_blank';
          action.rel = 'noopener noreferrer';
        } else {
          action.type = 'button';
          action.onclick = () => {
            root.querySelector('[data-panel-open="oznameni"]').click();
            root.focusProject?.(notice.action.project);
          };
        }
        body.append(action);
      }
      item.append(icon, body);
      item.addEventListener('click', () => {
        const ids = readIds();
        if (ids.has(notice.id)) return;
        ids.add(notice.id);
        saveRead(ids);
        render();
      });
      return item;
    }));
  };
  root.querySelector('[data-notices-read]').onclick = () => { saveRead(new Set(notices.map(notice => notice.id))); render(); };
  render();
})();
