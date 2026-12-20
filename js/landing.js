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
    .concat('', data.get('message').trim()).join('\r\n');
  const link = document.createElement('a');
  link.href = inquiry.action + '?subject=' + encodeURIComponent('Poptávka GeoBoss') + '&body=' + encodeURIComponent(body);
  link.click();
});
