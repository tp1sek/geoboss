// Demo účty pilotu. Načítá se v <head>, aby přesměrování proběhlo před vykreslením.
if (new URLSearchParams(location.search).get('demo') === 'evidence') location.replace('/evidence.html');
window.geoBossPilot = {
  firma:{label:'ELPE · demo účet',role:'customer',project:'firma'},
  bacovice:{label:'Bácovice · veřejné osvětlení',role:'customer',project:'bacovice'},
  jihlava:{label:'ELPE · demo účet',role:'customer',project:'jihlava'},
  geodet:{label:'Geodet · ukázkový účet',role:'surveyor',project:''} // přihlášení s volbou Geodet nebo adresa ?ucet=geodet
};
// Ukázka se smyšlenou obcí: zákazník vidí celý Geobossov, geodet v něm může i kreslit.
if (document.documentElement.dataset.ukazka === 'geobossov') {
  window.geoBossPilot.firma = window.geoBossPilot.bacovice = window.geoBossPilot.jihlava = {label:'Geobossov · ukázkový účet',role:'customer',project:'voda'};
}
