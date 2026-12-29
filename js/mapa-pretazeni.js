// Přetažení fotek z plochy nebo složky do otevřeného okna trasy či parcely.
// Soubory předá stejnému poli jako tlačítko Přidat fotku, takže platí stejné kontroly i ukládání.
(() => {
  const root = document.getElementById('geoboss-app');
  if (!root) return;
  const targets = [['#parcel-popup', '#parcel-photo-input'], ['#route-popup', '#popup-photo-input']]
    .map(([dialog, input]) => ({dialog: root.querySelector(dialog), input: root.querySelector(input)}));
  const toast = root.querySelector('.share-toast');
  const openTarget = () => targets.find(({dialog}) => dialog.open);
  const hasFiles = event => [...(event.dataTransfer?.types ?? [])].includes('Files');
  let depth = 0, toastTimer;
  const mark = on => {
    const open = on ? openTarget() : null;
    for (const {dialog} of targets) dialog.classList.toggle('drop-ready', dialog === open?.dialog);
  };
  const say = text => {
    clearTimeout(toastTimer);
    toast.textContent = text;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
  };
  addEventListener('dragenter', event => { if (hasFiles(event)) { depth++; mark(true); } });
  addEventListener('dragleave', event => { if (hasFiles(event) && --depth <= 0) { depth = 0; mark(false); } });
  addEventListener('dragover', event => {
    if (!hasFiles(event)) return;
    event.preventDefault(); // jinak by prohlížeč fotku otevřel místo stránky
    event.dataTransfer.dropEffect = openTarget() ? 'copy' : 'none';
  });
  addEventListener('drop', event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth = 0;
    mark(false);
    const open = openTarget();
    if (!open) { say('Nejdřív klepněte na trasu nebo číslo parcely, pak fotku přetáhněte.'); return; }
    if (root.querySelector('#photo-names').open) { say('Nejdřív potvrďte názvy vybraných fotek.'); return; }
    if (!event.dataTransfer.files.length) return;
    const files = new DataTransfer();
    for (const file of event.dataTransfer.files) files.items.add(file);
    open.input.files = files.files;
    open.input.dispatchEvent(new Event('change', {bubbles: true}));
  });
})();
