// Přihlášení do databáze (Firebase, js/../src/cloud.mjs) a ukázka geodeta bez účtu.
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
  // ===== Skutečný účet =====
  const cloudPanel = account('cloud');
  const cloudFlag = 'geoboss-cloud';
  const roleNames = {geodet:'Geodet, vidí všechny zakázky', zakaznik:'Zákazník'};
  let cloudAccount = null;
  let cloudLoading;
  let restoring = Boolean(read('localStorage', cloudFlag)); // obnovení přihlášení po načtení stránky
  const loadCloud = () => cloudLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/firebase/cloud.js';
    script.onload = () => {
      window.geoBossCloud.onAccount((next, problem) => {
        const changed = next?.uid !== cloudAccount?.uid;
        const keepView = restoring && params.has('mapa');
        restoring = false;
        if (!next && !changed) {
          if (!problem) write('localStorage', cloudFlag, null);
          if (problem) message.textContent = problem;
          return;
        }
        cloudAccount = next;
        write('localStorage', cloudFlag, next ? '1' : null);
        if (next) { email = null; profile = {}; write('sessionStorage', sessionKey, null); write('sessionStorage', accountKey, null); }
        pilotAccount = next ? {label:next.name, role:next.role === 'geodet' ? 'surveyor' : 'customer', project:next.projects[0] || ''} : currentAccount();
        root.querySelector('.pilot-current').textContent = pilotAccount.label;
        renderAccount();
        if (problem) message.textContent = problem;
        else if (next && dialog.open) { dialog.close(); profileStatus.textContent = 'Přihlášení proběhlo.'; }
        if (changed) {
          root.dispatchEvent(new CustomEvent('geoboss:cloud-account',{detail:next}));
          root.dispatchEvent(new CustomEvent('geoboss:pilot-account',{detail:{keepView}}));
        }
      });
      resolve(window.geoBossCloud);
    };
    script.onerror = () => { cloudLoading = undefined; script.remove(); reject(Object.assign(Error('cloud'),{code:'auth/network-request-failed'})); };
    document.head.append(script);
  });
  const problemText = error => ({
    'auth/invalid-credential':'E-mail nebo heslo nesouhlasí.',
    'auth/wrong-password':'E-mail nebo heslo nesouhlasí.',
    'auth/user-not-found':'E-mail nebo heslo nesouhlasí.',
    'auth/invalid-email':'Zkontrolujte tvar e-mailu.',
    'auth/user-disabled':'Účet je vypnutý. Ozvěte se správci GeoBossu.',
    'auth/too-many-requests':'Příliš mnoho pokusů. Zkuste to za chvíli, nebo si obnovte heslo.',
    'auth/network-request-failed':'Nepodařilo se připojit. Zkontrolujte internet a zkuste to znovu.'
  })[error?.code] || 'Přihlášení se nepodařilo. Zkuste to prosím znovu.';
  function renderAccount() {
    const signedIn = Boolean(email);
    root.dataset.role = pilotAccount.role;
    root.dataset.project = pilotAccount.project || siteAccount.project;
    root.querySelector('.profile-role').textContent = 'Ukázkový účet: ' + pilotAccount.label;
    evidence.setAttribute('aria-haspopup','dialog');
    opener.textContent = signedIn ? 'Můj profil' : 'Přihlásit se';
    signIn.hidden = signedIn;
    form.hidden = !signedIn;
    cloudPanel.hidden = !cloudAccount;
    if (cloudAccount) {
      signIn.hidden = true;
      opener.textContent = 'Můj profil';
      const text = (name, value) => { cloudPanel.querySelector('[data-cloud="' + name + '"]').textContent = value; };
      text('name', cloudAccount.name);
      text('email', cloudAccount.email);
      text('role', roleNames[cloudAccount.role] + (cloudAccount.role === 'zakaznik' ? ': ' + (cloudAccount.projects.map(id => window.geoBossProjects?.get(id) || id).join(', ') || 'zatím bez zakázky') : ''));
      const waiting = window.geoBossNoteImport?.count() || 0;
      account('import').hidden = !waiting;
      account('import').textContent = 'Přenést poznámky z tohoto prohlížeče (' + waiting + ')';
    }
    root.querySelector('#geoboss-account-title').textContent = signedIn || cloudAccount ? 'Můj profil' : 'Přihlášení do GeoBossu';
    note.textContent = cloudAccount ? 'Poznámky k parcelám a jejich fotky jsou uložené v databázi.'
      : signedIn ? 'Ukázkový profil. Změny se ukládají jen v tomto prohlížeči.'
      : 'Účet zakládá správce GeoBossu.';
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
    const field = cloudAccount ? account('cloud-sign-out') : email ? form.elements.namedItem('fullName') : signIn.elements.namedItem('email');
    field.focus();
  };
  account('close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => opener.focus());
  signIn.addEventListener('submit', async event => {
    event.preventDefault();
    const button = signIn.querySelector('[type=submit]');
    if (button.disabled) return;
    const password = signIn.elements.namedItem('password');
    button.disabled = true;
    message.textContent = 'Přihlašuji…';
    try {
      const cloud = await loadCloud();
      await cloud.signIn(signIn.elements.namedItem('email').value.trim(), password.value);
    } catch (error) {
      message.textContent = problemText(error);
      password.focus();
    }
    password.value = '';
    button.disabled = false;
  });
  account('reset').onclick = async () => {
    const field = signIn.elements.namedItem('email');
    if (!field.reportValidity()) return;
    message.textContent = 'Posílám…';
    try {
      await (await loadCloud()).resetPassword(field.value.trim());
      message.textContent = 'Pokud účet existuje, přijde vám e-mail s odkazem na nové heslo.';
    } catch (error) { message.textContent = error?.code === 'auth/user-not-found' ? 'Pokud účet existuje, přijde vám e-mail s odkazem na nové heslo.' : problemText(error); }
  };
  account('cloud-sign-out').onclick = async () => {
    root.dispatchEvent(new Event('geoboss:sign-out'));
    await window.geoBossCloud.signOut();
    dialog.close();
  };
  account('import').onclick = async () => {
    const button = account('import');
    button.disabled = true;
    message.textContent = 'Přenáším…';
    const {done, skipped, failed} = await window.geoBossNoteImport.run();
    button.disabled = false;
    renderAccount();
    message.textContent = 'Přeneseno: ' + done + (skipped ? ', už v databázi: ' + skipped : '') + (failed ? ', nepodařilo se: ' + failed : '') + '.';
  };
  account('demo-geodet').onclick = () => {
    email = 'geodet@example.com';
    profile = loadProfile(email);
    write('sessionStorage', sessionKey, email);
    write('sessionStorage', accountKey, 'geodet');
    signIn.reset();
    renderAccount();
    switchAccount();
    form.elements.namedItem('fullName').focus();
  };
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
  if (read('localStorage', cloudFlag)) loadCloud().catch(() => {});
})();
