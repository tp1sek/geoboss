// Hledání v ukázkové evidenci tras.
const query = document.querySelector('#evidence-query');
const rows = [...document.querySelectorAll('#demo-routes > li')];
const resultCount = document.querySelector('.result-count');
const searchable = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('cs');
query.addEventListener('input', () => {
  const terms = searchable(query.value).trim().split(/\s+/).filter(Boolean);
  let count = 0;
  rows.forEach(row => {
    const text = searchable([row.dataset.street,row.dataset.city,row.dataset.company].join(' '));
    row.hidden = !terms.every(term => text.includes(term));
    if (!row.hidden) count++;
  });
  resultCount.textContent = count ? 'Počet tras: ' + count : 'Žádné trasy neodpovídají hledání.';
});
