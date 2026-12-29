// Prohlížeč fotek: klepnutí na náhled u trasy nebo parcely otevře fotku přes mapu, listuje se mezi fotkami téhož okna.
(() => {
  const root = document.getElementById('geoboss-app');
  const viewer = root?.querySelector('#photo-viewer');
  if (!viewer) return;
  const image = viewer.querySelector('img');
  const caption = viewer.querySelector('.viewer-caption');
  const button = name => viewer.querySelector('[data-viewer="' + name + '"]');
  let list = null, index = 0;
  // Náhledy se čtou vždy znovu, seznam se může při změně v databázi překreslit.
  const thumbs = () => [...list.querySelectorAll('a.photo-thumb')];
  const show = next => {
    const photos = thumbs();
    if (!photos.length) { viewer.close(); return; }
    index = (next + photos.length) % photos.length;
    const {href, title, dataset} = photos[index];
    image.src = href;
    image.alt = title;
    caption.textContent = (photos.length > 1 ? (index + 1) + ' / ' + photos.length + ' · ' : '') + title + (dataset.where ? ' · ' + dataset.where : '');
    const placed = dataset.where && dataset.where !== 'bez umístění';
    button('map').hidden = !placed;
    button('place').hidden = !dataset.where || 'locked' in dataset;
    button('place').textContent = placed ? 'Změnit místo' : 'Umístit na trase';
    button('rename').hidden = !photos[index].closest('li').querySelector('button.photo-name');
    button('previous').hidden = button('next').hidden = photos.length < 2;
  };
  root.addEventListener('click', event => {
    const thumb = event.target.closest?.('a.photo-thumb');
    if (!thumb || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    list = thumb.closest('.saved-files');
    show(thumbs().indexOf(thumb));
    if (!viewer.open) viewer.showModal();
    button('close').focus();
  });
  const leave = name => {
    const id = thumbs()[index]?.dataset.photo;
    viewer.close();
    root.dispatchEvent(new CustomEvent('geoboss:' + name, {detail: id}));
  };
  button('map').onclick = () => leave('photo-show');
  button('place').onclick = () => leave('photo-place');
  button('rename').onclick = () => {
    const name = thumbs()[index]?.closest('li').querySelector('button.photo-name');
    viewer.close();
    name?.click();
  };
  button('close').onclick = () => viewer.close();
  button('previous').onclick = () => show(index - 1);
  button('next').onclick = () => show(index + 1);
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(index - 1);
    else if (event.key === 'ArrowRight') show(index + 1);
    else if (event.key === 'Escape') { event.preventDefault(); viewer.close(); }
    else return;
    event.stopPropagation(); // šipky by jinak posouvaly mapu a Esc zavíral okno pod fotkou
  });
  viewer.addEventListener('click', event => { if (event.target === viewer || event.target.matches('.viewer-stage')) viewer.close(); });
  viewer.addEventListener('close', () => {
    image.removeAttribute('src');
    if (list?.isConnected) thumbs()[index]?.focus();
  });
  // Přejetí prstem doleva a doprava
  let startX = null, startY = 0;
  viewer.addEventListener('touchstart', event => {
    startX = event.touches.length === 1 ? event.touches[0].clientX : null;
    startY = event.touches[0].clientY;
  }, {passive: true});
  viewer.addEventListener('touchend', event => {
    if (startX === null || (window.visualViewport?.scale ?? 1) > 1.05) return;
    const x = event.changedTouches[0].clientX - startX, y = event.changedTouches[0].clientY - startY;
    startX = null;
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) show(index + (x < 0 ? 1 : -1));
  });
})();
