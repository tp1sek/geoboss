// Demo přihlášení a profil (jen v tomto prohlížeči, bez serveru).
(() => {
  const root = document.getElementById('geoboss-app');
  const account = action => root.querySelector('[data-account="' + action + '"]');
  const dialog = root.querySelector('#geoboss-account');
  const signIn = account('sign-in');
  const form = account('profile');
  const opener = account('open');
  const evidence = account('evidence');
  const note = root.querySelector('.account-note');
  const message = root.querySelector('.account-message');
  const profileStatus = root.querySelector('.profile-status');
  const sessionKey = 'geoboss-demo-email';
  const profileKey = email => 'geoboss-demo-profile:' + email;
  const read = (storage, key) => {
    try { return window[storage].getItem(key); } catch { return null; }
  };
  const write = (storage, key, value) => {
    try {
      if (value === null) window[storage].removeItem(key);
      else window[storage].setItem(key, value);
      return true;
    } catch { return false; }
  };
  const loadProfile = email => {
    try { return JSON.parse(read('localStorage', profileKey(email))) || {}; }
    catch { return {}; }
  };
  const params = new URLSearchParams(location.search);
  const requestedSite = params.get('areal');
  const siteKey = ['jihlava','bacovice'].includes(requestedSite) ? requestedSite : 'firma';
  const siteAccount = window.geoBossPilot[siteKey];
  const accountKey = 'geoboss-demo-account';
  if (params.get('ucet') === 'geodet') write('sessionStorage', accountKey, 'geodet');
  const currentAccount = () => read('sessionStorage', accountKey) === 'geodet' ? window.geoBossPilot.geodet : siteAccount;
  let pilotAccount = currentAccount();
  const switchAccount = () => {
    const next = currentAccount();
    if (next === pilotAccount) return;
    pilotAccount = next;
    root.querySelector('.pilot-current').textContent = pilotAccount.label;
    renderAccount();
    root.dispatchEvent(new Event('geoboss:pilot-account'));
  };
  let email = read('sessionStorage', sessionKey);
  let profile = email ? loadProfile(email) : {};
  function renderAccount() {
    const signedIn = Boolean(email);
    root.dataset.role = pilotAccount.role;
    root.dataset.project = pilotAccount.project || siteAccount.project;
    root.querySelector('.profile-role').textContent = 'Ukázkový účet: ' + pilotAccount.label;
    evidence.setAttribute('aria-haspopup','dialog');
    opener.textContent = signedIn ? 'Můj profil' : 'Přihlásit se';
    signIn.hidden = signedIn;
    form.hidden = !signedIn;
    root.querySelector('#geoboss-account-title').textContent = signedIn ? 'Můj profil' : 'Přihlášení do Geobossu';
    note.textContent = signedIn
      ? 'Ukázkový profil. Změny se ukládají jen v tomto prohlížeči.'
      : 'Ukázka přihlášení. Použijte testovací e-mail. Aplikace neposílá ověřovací zprávu.';
    form.elements.namedItem('email').value = email || '';
    form.elements.namedItem('fullName').value = profile.fullName || '';
    form.elements.namedItem('jobTitle').value = profile.jobTitle || '';
    message.textContent = '';
  }
  evidence.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!root.dispatchEvent(new Event('geoboss:open-evidence',{cancelable:true}))) event.preventDefault();
  };
  opener.onclick = () => {
    profileStatus.textContent = '';
    renderAccount();
    dialog.showModal();
    const field = email ? form.elements.namedItem('fullName') : signIn.elements.namedItem('email');
    field.focus();
  };
  account('close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => opener.focus());
  signIn.addEventListener('submit', event => {
    event.preventDefault();
    email = signIn.elements.namedItem('email').value.trim().toLowerCase();
    profile = loadProfile(email);
    write('sessionStorage', sessionKey, email);
    write('sessionStorage', accountKey, signIn.elements.namedItem('demoAccount').value || null);
    signIn.reset();
    renderAccount();
    switchAccount();
    form.elements.namedItem('fullName').focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const nameField = form.elements.namedItem('fullName');
    const fullName = nameField.value.trim();
    if (!fullName) {
      message.textContent = 'Zadejte jméno a příjmení.';
      nameField.focus();
      return;
    }
    profile = {fullName, jobTitle: form.elements.namedItem('jobTitle').value.trim()};
    const saved = write('localStorage', profileKey(email), JSON.stringify(profile));
    renderAccount();
    if (saved) {
      dialog.close();
      profileStatus.textContent = 'Profil uložen.';
    } else {
      message.textContent = 'Profil platí do obnovení stránky. Prohlížeč blokuje místní úložiště.';
    }
  });
  account('sign-out').onclick = () => {
    email = null;
    profile = {};
    write('sessionStorage', sessionKey, null);
    write('sessionStorage', accountKey, null);
    root.dispatchEvent(new Event('geoboss:sign-out'));
    renderAccount();
    switchAccount();
    dialog.close();
  };
  root.querySelector('.pilot-current').textContent = pilotAccount.label;
  renderAccount();
  root.dispatchEvent(new Event('geoboss:pilot-account'));
})();
