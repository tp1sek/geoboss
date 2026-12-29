// Mapa, vyhledávání, trasy, přílohy a evidence tras.
(() => {
  const root = document.getElementById('geoboss-app');
  const select = selector => root.querySelector(selector);
  const village = window.geoBossVillage; // ukázka se smyšlenou obcí (geobossov.html), bez ČÚZK a databáze
  // Informace o trase se ukazují ve vyskakovacím okně po kliknutí na trasu v mapě nebo v seznamu.
  const routePopup = root.querySelector('#route-popup');
  // Okno trasy je panel vpravo (na mobilu zespodu), mapa zůstává ovladatelná.
  root.querySelector('.layout').append(routePopup);
  routePopup.addEventListener('close',() => {
    stopPlacing();
    if (selected >= 0 && !draft) { selected = -1; renderRoutes(); }
  });
  routePopup.querySelector('[data-route-popup="close"]').onclick = () => routePopup.close();
  document.addEventListener('keydown',event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]:modal')) return;
    if (placing) stopPlacing();
    else if (routePopup.open) routePopup.close();
  });
  const input = select('#address');
  const results = select('#address-results');
  const addressStatus = select('#address-status');
  const mapStatus = select('#map-status');
  const locate = select('[data-action="locate"]');
  const toolsPanel = select('.map-tools');
  const toolsToggle = select('.tools-toggle');
  const mapToolbar = select('#map-toolbar');
  const toolsOpen = () => toolsToggle.getAttribute('aria-expanded') === 'true';
  const setToolsOpen = open => {
    toolsToggle.setAttribute('aria-expanded',String(open));
    toolsPanel.dataset.toolsOpen = String(open);
  };
  toolsToggle.onclick = () => {
    const open = !toolsOpen();
    if (open) {
      stopSearch();
      addressStatus.textContent = '';
    }
    setToolsOpen(open);
  };
  document.addEventListener('pointerdown', event => {
    if (toolsOpen() && !toolsToggle.contains(event.target) && !mapToolbar.contains(event.target)) setToolsOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toolsOpen()) {
      setToolsOpen(false);
      toolsToggle.focus();
    }
  });
  mapToolbar.addEventListener('click', event => {
    if (toolsOpen() && event.target.closest('[data-action="locate"]')) {
      setToolsOpen(false);
      toolsToggle.focus();
    }
  });
  window.addEventListener('hashchange', () => setToolsOpen(false));
  if (!window.L) {
    mapStatus.textContent = 'Mapu se nepodařilo načíst. Obnovte stránku.';
    return;
  }
  input.disabled = locate.disabled = toolsToggle.disabled = false;
  const initialCenter = village ? village.places[0].point : [49.431,15.223];
  const initialZoom = 16;
  const map = L.map('live-map', {zoomControl:false,scrollWheelZoom:true,maxZoom:21}).setView(initialCenter,initialZoom);
  new ResizeObserver(() => map.invalidateSize({pan:false,debounceMoveend:true})).observe(map.getContainer());
  map.attributionControl.setPosition('bottomleft'); // vpravo by zdroj zakrývalo okno trasy
  map.attributionControl.setPrefix(false); // jen zdroje map (ČÚZK), licence Leafletu zůstává v jeho souboru
  if (village) {
    const [[west,south],,[east,north]] = village.border.features[0].geometry.coordinates[0];
    map.setMinZoom(15);
    map.setMaxBounds(L.latLngBounds([south,west],[north,east]).pad(.15));
  }
  root.leafletMap = map; // pro ovládání z horní lišty (js/mapa-nav.js)
  // Sdílený odkaz ?mapa=šířka,délka,přiblížení otevře mapu na stejném výřezu.
  let sharedView = (() => {
    const [lat,lng,zoom] = (new URLSearchParams(location.search).get('mapa') || '').split(',').map(Number);
    return [lat,lng,zoom].every(Number.isFinite) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? {center:[lat,lng],zoom:Math.min(Math.max(zoom,3),21)} : null;
  })();
  // Mapa je přes celou obrazovku, takže posun a přiblížení prstem fungují vždy (bez tlačítka Ovládat mapu).
  select('#map-gestures').hidden = true;
  L.control.zoom({position:'bottomright',zoomInTitle:'Přiblížit',zoomOutTitle:'Oddálit'}).addTo(map);
  L.control.scale({imperial:false}).addTo(map);
  // Formát uvedení zdroje a odkaz na podmínky vyžaduje ČÚZK (Podmínky poskytování síťových služeb).
  const credits = village ? '' : 'ČÚZK – on-line · <a href="https://www.cuzk.gov.cz/Predpisy/Podminky-poskytovani-prostor-dat-a-sitovych-sluzeb/Podminky-poskytovani-sitovych-sluzeb-CUZK.aspx" target="_blank" rel="noopener">podmínky užití</a>';
  const tiles = (service, maxNativeZoom) => L.tileLayer(
    'https://ags.cuzk.gov.cz/arcgis1/rest/services/' + service + '/MapServer/tile/{z}/{y}/{x}',
    {attribution:credits,maxNativeZoom,maxZoom:21,noWrap:true}
  );
  const topo = village ? window.geoBossVillageMap('topo') : tiles('ZTM_WM',19);
  const aerial = village ? window.geoBossVillageMap('aerial') : tiles('ORTOFOTO_WM',20);
  const cadastral = village ? window.geoBossVillageMap('cadastral') : L.tileLayer.wms('https://services.cuzk.gov.cz/wms/local-km-wms.asp',{
    layers:'hranice_parcel,obrazy_parcel,dalsi_p_mapy',version:'1.1.1',format:'image/png',transparent:false,attribution:credits,maxZoom:21
  });
  const baseMaps = {aerial,topo,cadastral};
  const cadastralNumbers = L.tileLayer.wms('https://services.cuzk.gov.cz/wms/local-km-wms.asp',{
    layers:'parcelni_cisla',version:'1.1.1',format:'image/png',transparent:true,minZoom:19,maxZoom:21,zIndex:2
  });
  let base = aerial.addTo(map);
  const refreshParcelNumbers = () => {
    const detailed = map.getZoom() >= 19;
    map.getContainer().classList.toggle('show-parcel-numbers',detailed);
    if (detailed && base === cadastral && !village) cadastralNumbers.addTo(map);
    else cadastralNumbers.remove();
  };
  map.on('zoomend',refreshParcelNumbers);
  refreshParcelNumbers();
  const settlementPane = map.createPane('settlements');
  settlementPane.style.zIndex = '385';
  settlementPane.style.pointerEvents = 'none';
  settlementPane.setAttribute('aria-hidden','true');
  const settlementLayer = L.layerGroup().addTo(map);
  const geonames = 'https://ags.cuzk.gov.cz/arcgis/rest/services/GEONAMES/Geonames/MapServer/0/query';
  const settlementPriority = new Map(['Hlavní město','Krajské město','Město','Městys','Obec'].map((type,index) => [type,index]));
  let settlementTimer, settlementRequest;
  const refreshSettlements = () => {
    clearTimeout(settlementTimer);
    settlementRequest?.abort();
    if (base !== aerial || village) {
      settlementLayer.clearLayers();
      return;
    }
    settlementTimer = setTimeout(async () => {
      const controller = settlementRequest = new AbortController();
      const bounds = map.getBounds();
      const zoom = map.getZoom();
      const types = [...settlementPriority.keys()].slice(0,zoom <= 8 ? 2 : zoom <= 10 ? 3 : 5);
      const params = new URLSearchParams({
        where:'druh IN (' + types.map(type => "'" + type + "'").join(',') + ')',
        geometry:bounds.toBBoxString(),geometryType:'esriGeometryEnvelope',inSR:'4326',
        spatialRel:'esriSpatialRelIntersects',outSR:'4326',outFields:'jmeno,druh',
        resultRecordCount:'2000',f:'geojson'
      });
      try {
        const response = await fetch(geonames + '?' + params,{signal:controller.signal});
        if (!response.ok) return;
        const data = await response.json();
        if (controller.signal.aborted || data.type !== 'FeatureCollection') return;
        const features = data.features.sort((a,b) => settlementPriority.get(a.properties.druh) - settlementPriority.get(b.properties.druh));
        const placed = [];
        settlementLayer.clearLayers();
        for (const feature of features) {
          const {jmeno:name,druh:type} = feature.properties;
          const coordinates = feature.geometry?.coordinates;
          if (!name || feature.geometry?.type !== 'Point' || !coordinates?.slice(0,2).every(Number.isFinite)) continue;
          const point = [coordinates[1],coordinates[0]];
          const {x,y} = map.latLngToContainerPoint(point);
          const city = settlementPriority.get(type) < 3;
          const halfWidth = name.length * (city ? 4.5 : 4) + 5;
          if (placed.some(label => Math.abs(label.x-x) < label.halfWidth+halfWidth && Math.abs(label.y-y) < 22)) continue;
          placed.push({x,y,halfWidth});
          const label = document.createElement('span');
          label.textContent = name;
          label.className = city ? 'settlement-label city' : 'settlement-label';
          L.marker(point,{pane:'settlements',interactive:false,keyboard:false,
            icon:L.divIcon({html:label,className:'settlement-icon',iconSize:[0,0]})}).addTo(settlementLayer);
        }
      } catch {
        // The orthophoto remains usable if the place-name service is unavailable.
      }
    },160);
  };
  map.on('moveend',refreshSettlements);
  refreshSettlements();
  const basemapSelect = select('[data-action="basemap"]');
  const setBasemap = key => {
    basemapSelect.value = key;
    root.querySelectorAll('input[name="basemap"]').forEach(radio => { radio.checked = radio.value === key; });
    map.getContainer().classList.toggle('cadastral-basemap',key === 'cadastral');
    const next = baseMaps[key];
    if (next === base) return;
    map.removeLayer(base);
    base = next.addTo(map);
    refreshParcelNumbers();
    refreshSettlements();
  };
  basemapSelect.onchange = event => setBasemap(event.target.value);
  root.querySelectorAll('input[name="basemap"]').forEach(radio => { radio.onchange = () => setBasemap(radio.value); });
  L.DomEvent.disableClickPropagation(select('.map-basemaps'));
  L.DomEvent.disableScrollPropagation(select('.map-basemaps'));

  const searchable = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('cs');
  const companyKey = value => searchable(value).trim().replace(/\s+/g,' ');
  const ruian = 'https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/MapServer';
  const endpoint = ruian + '/exts/GeocodeSOE';
  const aresEndpoint = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty';
  const query = async (operation, parameters, signal) => {
    if (village) { // hledá se jen v ulicích a domech smyšlené obce
      const place = village.places[Number(parameters.magicKey?.split('_')[1])];
      return {candidates:place ? [{location:{y:place.point[0],x:place.point[1]}}] : []};
    }
    const url = endpoint + '/' + operation + '?' + new URLSearchParams({...parameters,f:'json'});
    const response = await fetch(url,{signal});
    if (!response.ok) throw Error('Request failed');
    const data = await response.json();
    if (data.error) throw Error('Search service error');
    return data;
  };
  let timer, request, addressMarker, active = -1, suggestions = [], lookingUp = false;
  const closeResults = () => {
    suggestions = [];
    active = -1;
    results.replaceChildren();
    results.hidden = true;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  };
  const stopSearch = () => {
    clearTimeout(timer);
    request?.abort();
    closeResults();
    lookingUp = false;
  };
  const showSearchMarker = (point,text,zoom) => {
    addressMarker?.remove();
    addressMarker = L.circleMarker([point.y,point.x],{radius:7,color:'#fff',weight:2,fillColor:'#e52329',fillOpacity:1}).addTo(map);
    const label = document.createElement('span');
    label.textContent = text;
    addressMarker.bindPopup(label);
    map.setView([point.y,point.x],zoom);
    addressMarker.openPopup();
  };
  const findCompanyAddress = async (item,signal) => {
    if (Number.isSafeInteger(item.addressCode) && item.addressCode > 0) {
      const params = new URLSearchParams({where:'kod = ' + item.addressCode,outFields:'kod',returnGeometry:'true',outSR:'4326',f:'json'});
      const response = await fetch(ruian + '/1/query?' + params,{signal});
      if (response.ok) {
        const data = await response.json();
        const point = data.features?.[0]?.geometry;
        if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) return point;
      }
    }
    if (!item.address) return null;
    const data = await query('findAddressCandidates',{SingleLine:item.address,outSR:'4326',maxLocations:'1'},signal);
    const match = data.candidates?.[0];
    return match?.score === 100 ? match.location : null;
  };
  const choose = async item => {
    stopSearch();
    input.value = item.text;
    if (item.company) {
      addressMarker?.remove();
      addressStatus.textContent = '';
      const count = selectCompany(item.company,item.text);
      if (count || !item.ico) return;
      const controller = request = new AbortController();
      addressStatus.textContent = 'Hledám sídlo firmy…';
      try {
        const point = await findCompanyAddress(item,controller.signal);
        if (controller.signal.aborted) return;
        if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) {
          showSearchMarker(point,item.text + ' · sídlo dle ARES' + (item.address ? ' · ' + item.address : ''),18);
          addressStatus.textContent = 'Zobrazené sídlo firmy z ARES. K této firmě zatím nejsou přiřazené žádné trasy.';
        } else addressStatus.textContent = 'Firma nalezena v ARES. Polohu sídla se nepodařilo určit.';
      } catch (error) {
        if (error.name !== 'AbortError') addressStatus.textContent = 'Firma nalezena v ARES. Sídlo se nepodařilo zobrazit.';
      }
      return;
    }
    if (companyFilter) clearCompany(false);
    const controller = request = new AbortController();
    addressStatus.textContent = 'Hledám polohu…';
    try {
      const data = await query('findAddressCandidates', {
        SingleLine:item.text,magicKey:item.magicKey,outSR:'4326',maxLocations:'1'
      }, controller.signal);
      if (controller.signal.aborted) return;
      const point = data.candidates?.[0]?.location;
      if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) {
        addressStatus.textContent = 'Pro tuto položku se nepodařilo najít polohu.';
        return;
      }
      showSearchMarker(point,item.text,{Obec:14,Ulice:17,AdresniMisto:19}[item.type] ?? 17);
      addressStatus.textContent = '';
    } catch (error) {
      if (error.name !== 'AbortError') addressStatus.textContent = 'Místo se nepodařilo zobrazit. Zkuste to znovu.';
    }
  };
  const showSuggestions = entries => {
    closeResults();
    suggestions = entries;
    suggestions.forEach((item,index) => {
      const option = document.createElement('div');
      option.id = 'address-option-' + index;
      option.dataset.ui = 'MAP-11';
      option.setAttribute('role','option');
      option.setAttribute('aria-selected','false');
      const typeLabel = {Obec:'obec',Ulice:'ulice',AdresniMisto:'adresa'}[item.type];
      option.textContent = item.ico
        ? [item.text,item.city,'IČO ' + item.ico,'ARES'].filter(Boolean).join(' · ')
        : item.text + ' · ' + (item.company ? 'uložené trasy firmy' : typeLabel);
      option.onclick = () => choose(item);
      results.append(option);
    });
    results.hidden = suggestions.length === 0;
    input.setAttribute('aria-expanded',String(suggestions.length > 0));
  };
  const localCompanySuggestions = text => {
    const terms = companyKey(text).split(' ');
    const matches = new Map();
    for (const route of visibleRoutes()) {
      const name = String(route.company ?? '').trim();
      const key = companyKey(name);
      if (key && terms.every(term => key.includes(term)) && !matches.has(key)) matches.set(key,name);
    }
    return [...matches].slice(0,5).map(([company,text]) => ({company,text}));
  };
  const toCompanySuggestion = row => ({
    company:companyKey(row.obchodniJmeno),text:row.obchodniJmeno,ico:row.ico,
    city:row.sidlo?.nazevObce,address:row.sidlo?.textovaAdresa,addressCode:row.sidlo?.kodAdresnihoMista
  });
  const companyByIco = async (ico,signal) => {
    if (village) return [];
    const response = await fetch(aresEndpoint + '/' + ico,{signal});
    if (response.status === 404) return [];
    if (!response.ok) throw Error('ARES');
    const row = await response.json();
    return row.obchodniJmeno && row.ico ? [toCompanySuggestion(row)] : [];
  };
  const registeredCompanySuggestions = async (text,signal) => {
    if (village) return [];
    const response = await fetch(aresEndpoint + '/vyhledat',{
      method:'POST',headers:{'Content-Type':'application/json'},signal,
      body:JSON.stringify({obchodniJmeno:text,start:0,pocet:12})
    });
    if (!response.ok) throw Error('ARES');
    const data = await response.json();
    const exactName = name => companyKey(name).replace(/[.,]/g,'').replace(/\s+(s\s*r\s*o|a\s*s)$/,'');
    return (data.ekonomickeSubjekty || []).filter(row => row.obchodniJmeno && row.ico)
      .map(toCompanySuggestion).sort((a,b) => Number(exactName(b.text) === exactName(text)) - Number(exactName(a.text) === exactName(text)));
  };
  const placeSuggestions = async (text,table,type,limit,signal) => {
    if (village) {
      const terms = searchable(text).split(/\s+/);
      return village.places.map((place,index) => ({text:place.text,type:place.type,magicKey:'ukazka_' + index}))
        .filter(place => place.type === type && terms.every(term => searchable(place.text).includes(term))).slice(0,limit);
    }
    const data = await query('tables/' + table + '/suggest',{text,maxSuggestions:String(limit)},signal);
    return (data.suggestions || []).filter(item => item.text && item.magicKey).map(item => ({
      ...item,type,
      magicKey:item.magicKey.includes('_') ? item.magicKey : table + '_' + item.magicKey
    }));
  };
  input.addEventListener('input', () => {
    stopSearch();
    addressStatus.textContent = '';
    const text = input.value.trim();
    if (text.length < 2) return;
    const ico = text.replace(/^(?:IČO?|ICO?)[:\s]*/iu,'').replace(/\s/g,'');
    const byIco = /^\d{8}$/.test(ico);
    const local = byIco ? [] : localCompanySuggestions(text);
    lookingUp = true;
    showSuggestions(local);
    timer = setTimeout(async () => {
      const controller = request = new AbortController();
      if (!local.length) addressStatus.textContent = byIco ? 'Hledám IČO v ARES…' : 'Hledám adresy, obce a firmy…';
      const numbered = /\d/.test(text);
      const [addresses,municipalities,companies] = await Promise.allSettled([
        byIco ? [] : placeSuggestions(text,numbered ? 1 : 4,numbered ? 'AdresniMisto' : 'Ulice',5,controller.signal),
        numbered ? [] : placeSuggestions(text,12,'Obec',4,controller.signal),
        byIco ? companyByIco(ico,controller.signal) : text.length >= 3 ? registeredCompanySuggestions(text,controller.signal) : []
      ]);
      if (controller.signal.aborted) return;
      lookingUp = false;
      const selectedSuggestion = suggestions[active];
      const registered = (companies.value ?? []).filter(row => !local.some(item => item.company === row.company));
      showSuggestions([...local,...(municipalities.value ?? []),...(addresses.value ?? []),...registered.slice(0,6)]);
      if (selectedSuggestion) {
        active = suggestions.indexOf(selectedSuggestion);
        if (active >= 0) {
          const option = results.children[active];
          option.setAttribute('aria-selected','true');
          input.setAttribute('aria-activedescendant',option.id);
        }
      }
      if (suggestions.length) addressStatus.textContent = '';
      else if ([addresses,municipalities,companies].some(result => result.status === 'rejected')) {
        addressStatus.textContent = 'Část vyhledávání je dočasně nedostupná. Zkuste to znovu.';
      } else addressStatus.textContent = byIco ? 'V ARES nebyla nalezena firma s tímto IČO.' : 'Žádná adresa, obec ani firma nebyla nalezena.';
    },450);
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') { stopSearch(); addressStatus.textContent = ''; return; }
    if (!suggestions.length) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(suggestions[Math.max(0,active)]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      active = active < 0 && event.key === 'ArrowUp' ? suggestions.length - 1 :
        (active + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length;
      [...results.children].forEach((option,index) => option.setAttribute('aria-selected',String(index === active)));
      input.setAttribute('aria-activedescendant',results.children[active].id);
      results.children[active].scrollIntoView({block:'nearest'});
    }
  });
  document.addEventListener('pointerdown', event => {
    if (!select('.address-search').contains(event.target) && (lookingUp || !results.hidden)) {
      stopSearch();
      addressStatus.textContent = '';
    }
  });

  const currentPosition = L.layerGroup().addTo(map);
  locate.onclick = () => {
    if (!navigator.geolocation) {
      mapStatus.textContent = 'Tento prohlížeč nepodporuje zjištění polohy.';
      return;
    }
    locate.disabled = true;
    mapStatus.textContent = 'Zjišťuji polohu…';
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const point = [coords.latitude,coords.longitude];
      const accuracy = Math.max(1,Math.round(coords.accuracy));
      currentPosition.clearLayers();
      const area = L.circle(point,{radius:accuracy,color:'#116dc1',weight:1,fillOpacity:.12}).addTo(currentPosition);
      L.circleMarker(point,{radius:8,color:'#fff',weight:2,fillColor:'#116dc1',fillOpacity:1}).addTo(currentPosition);
      map.fitBounds(area.getBounds(),{padding:[25,25],maxZoom:19});
      mapStatus.textContent = 'Poloha zařízení · odhad přesnosti ± ' + accuracy + ' m';
      locate.disabled = false;
    }, error => {
      mapStatus.textContent = error.code === 1
        ? 'Povolte přístup k poloze v nastavení prohlížeče.'
        : 'Polohu se nepodařilo zjistit. Zkuste to znovu venku.';
      locate.disabled = false;
    }, {enableHighAccuracy:true,timeout:12000,maximumAge:0});
  };

  const networks = [
    {type:'Chranicka',label:'Chráničky',color:'#006c68'},
    {type:'Sloup',label:'Sloupy VO',color:'#721993'},
    {type:'Pasmo',label:'Ochranná pásma',color:'#a64b00'},
    {type:'Elektro',label:'Elektřina',color:'#b41d28'},
    {type:'Plyn',label:'Plyn',color:'#e6b300'},
    {type:'Vodovod',label:'Vodovod',color:'#1468c7'},
    {type:'Optika',label:'Optika',color:'#823fa1'},
    {type:'Kanalizace',label:'Kanalizace',color:'#805331'}
  ];
  const networkByType = new Map(networks.map(network => [network.type,network]));
  const unassignedStyle = {label:'Bez přiřazeného typu',color:'#a7bacb'};
  const styleFor = type => networkByType.get(type) ?? unassignedStyle;
  const swatch = network => {
    const mark = document.createElement('span');
    mark.className = 'swatch';
    mark.style.setProperty('--route',network.color);
    mark.setAttribute('aria-hidden','true');
    return mark;
  };
  const selectedTypes = new Set(networks.map(network => network.type));
  const typeCheckboxes = new Map();
  const typeIsVisible = type => type == null || selectedTypes.has(type);
  const networkFilters = select('.network-filters');
  const narrowLayout = matchMedia('(max-width:615px)');
  const placeNetworkFilters = () => {
    select('.layer-panel').append(networkFilters);
  };
  narrowLayout.addEventListener('change',placeNetworkFilters);
  placeNetworkFilters();
  const legend = select('.network-legend:not(.layer-legend)');
  const networkType = select('#network-type');
  const legendList = select('.layer-legend');
  const unassignedItem = document.createElement('li');
  unassignedItem.append(swatch(unassignedStyle),unassignedStyle.label);
  networks.forEach((network,index) => {
    const item = document.createElement('li');
    item.append(swatch(network),network.label);
    legend.append(item);
    const copy = document.createElement('li');
    copy.append(swatch(network),network.label);
    legendList.append(copy);
    const label = document.createElement('label');
    label.className = 'layer-checkbox';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = true;
    checkbox.dataset.ui = 'MAP-' + (15 + index);
    checkbox.onchange = () => {
      if (checkbox.checked) selectedTypes.add(network.type);
      else {
        selectedTypes.delete(network.type);
        if (routes[selected]?.type === network.type) selected = -1;
      }
      renderRoutes();
      drawDraft();
    };
    label.append(checkbox,swatch(network),network.label);
    networkFilters.querySelector('.layer-types').append(label);
    typeCheckboxes.set(network.type,checkbox);
    networkType.add(new Option(network.label,network.type));
  });
  // Souhrn vybraných typů sítí v nadpisu a hromadné zapnutí/vypnutí.
  const typeSummary = select('.type-summary');
  const updateTypeSummary = () => {
    const count = [...typeCheckboxes.values()].filter(box => box.checked).length;
    typeSummary.textContent = count === typeCheckboxes.size ? 'všechny' : count ? count + ' z ' + typeCheckboxes.size : 'žádné';
  };
  networkFilters.addEventListener('change',updateTypeSummary);
  networkFilters.querySelectorAll('[data-types]').forEach(button => button.onclick = () => {
    const show = button.dataset.types === 'all';
    typeCheckboxes.forEach(box => { if (box.checked !== show) { box.checked = show; box.onchange(); } });
    updateTypeSummary();
  });
  legendList.append(unassignedItem);
  const pilot = Boolean(window.geoBossPilot);
  const routes = [];
  const storage = village ? 'geoboss-ukazka-geobossov' : pilot ? 'geoboss-elpe-private-demo-grid-1710-v1' : 'geoboss-map-drafts-v1';
  const projects = new Map(village?.projects ?? [
    ['firma','ELPE – Myslotínská 1978'],
    ['jihlava','ELPE – Jihlava, Na Bělidle'],
    ['bacovice','Bácovice – veřejné osvětlení']
  ]);
  window.geoBossProjects = projects;
  if (village) select('#pilot-project').replaceChildren(...[...projects].map(([key,name]) => new Option(name,key)));
  let cloudAccount = null; // účet z databáze, viz geoboss:cloud-account
  const isProjectRoute = route => cloudAccount?.role === 'zakaznik' ? cloudAccount.projects.includes(route.project) : projects.has(route.project) && (village || route.project === 'bacovice' || route.company === 'ELPE');
  const canView = route => Boolean(route) && (!pilot || root.dataset.role === 'surveyor' ||
    root.dataset.role === 'customer' && isProjectRoute(route));
  const visibleRoutes = () => routes.filter(canView);
  const importId = route => route?.project === 'firma' && route.company === 'ELPE' &&
    typeof route.note === 'string' ? route.note.match(/DSPS 52\/2026 · .* · CAD ([0-9A-F]+) ·/)?.[1] : undefined;
  const importedById = new Map(window.geoBossElpeRoutes.map(route => [importId(route),route]));
  // Otisk dodaných dat. Když se data/elpe-routes.js změní, prohlížeč nahradí svou starou kopii
  // dodaných tras novou verzí a ponechá jen trasy, které uživatel sám vytvořil (mají createdAt).
  const dataVersionKey = storage + ':data-version';
  const dataVersion = (() => {
    const text = JSON.stringify(window.geoBossElpeRoutes);
    let hash = 0;
    for (let index = 0; index < text.length; index++) hash = Math.imul(hash,31) + text.charCodeAt(index) | 0;
    return String(hash >>> 0);
  })();
  let storedRoutesSnapshot = null;
  try {
    storedRoutesSnapshot = localStorage.getItem(storage);
    let saved = JSON.parse(storedRoutesSnapshot) ?? window.geoBossElpeRoutes;
    if (Array.isArray(saved) && storedRoutesSnapshot !== null && localStorage.getItem(dataVersionKey) !== dataVersion) {
      saved = [...window.geoBossElpeRoutes,...saved.filter(route => Number.isFinite(route?.createdAt))];
      storedRoutesSnapshot = JSON.stringify(saved);
      localStorage.setItem(storage,storedRoutesSnapshot);
      localStorage.setItem(dataVersionKey,dataVersion);
    } else if (Array.isArray(saved)) {
      const knownProjects = new Set(saved.map(route => route?.project));
      saved.push(...window.geoBossElpeRoutes.filter(route => !knownProjects.has(route.project)));
    }
    if (Array.isArray(saved)) routes.push(...saved.map(route => {
      if (!route) return route;
      const imported = importedById.get(importId(route));
      const type = route.type === 'CAD' || route.type == null ? imported?.type ?? null : route.type;
      return {...route,type,drawingInfo:route.drawingInfo ?? imported?.drawingInfo};
    }).filter(route =>
      route && (route.type == null || networkByType.has(route.type)) && Array.isArray(route.points) && route.points.length >= (route.shape === 'Point' ? 1 : 2) &&
      route.points.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite))));
  } catch {}
  const layer = L.layerGroup().addTo(map);
  const drawingSymbolsLayer = L.layerGroup();
  const draftLayer = L.layerGroup().addTo(map);
  const buttons = Object.fromEntries([...root.querySelectorAll('[data-action]')].map(node => [node.dataset.action,node]));
  ['start','start-import','networks','boundaries','basemap','measure','print-map'].forEach(name => {buttons[name].disabled = false;});
  const measurementLayer = L.layerGroup().addTo(map);
  const measurementPanel = select('.measurement-panel');
  const measurementResult = select('#measurement-result');
  const distanceFormat = new Intl.NumberFormat('cs-CZ',{maximumFractionDigits:1});
  const measurementPoints = [];
  const finishMeasurement = buttons['finish-measure'];
  const measurementOutline = L.polyline([],{color:'#25272d',weight:6,interactive:false});
  const measurementLine = L.polyline([],{color:'#63efed',weight:3,interactive:false});
  let measurementDistance = 0;
  let measuring = false;
  const setMeasuring = active => {
    measuring = active;
    buttons.measure.setAttribute('aria-pressed',String(active));
    map.getContainer().classList.toggle('measuring',active);
  };
  const clearMeasurement = () => {
    setMeasuring(false);
    measurementPoints.length = 0;
    measurementDistance = 0;
    finishMeasurement.disabled = true;
    finishMeasurement.hidden = false;
    measurementLayer.clearLayers();
    measurementPanel.hidden = true;
  };
  finishMeasurement.onclick = () => {
    setMeasuring(false);
    finishMeasurement.hidden = true;
    buttons['clear-measure'].textContent = 'Smazat měření';
  };
  buttons.measure.onclick = () => {
    if (measuring) {
      if (measurementPoints.length > 1) finishMeasurement.click();
      else clearMeasurement();
      return;
    }
    clearMeasurement();
    setMeasuring(true);
    measurementPanel.hidden = false;
    measurementResult.textContent = 'Klepněte na první bod v mapě.';
    buttons['clear-measure'].textContent = 'Zrušit měření';
    measurementLayer.addLayer(measurementOutline).addLayer(measurementLine);
    measurementOutline.setLatLngs([]);
    measurementLine.setLatLngs([]);
    setToolsOpen(false);
  };
  buttons['clear-measure'].onclick = clearMeasurement;
  map.on('click',event => {
    if (!measuring) return;
    const previous = measurementPoints.at(-1);
    if (previous?.equals(event.latlng)) return;
    measurementPoints.push(event.latlng);
    L.circleMarker(event.latlng,{radius:5,color:'#25272d',fillColor:'#63efed',
      weight:2,fillOpacity:1,interactive:false}).addTo(measurementLayer);
    if (!previous) {
      measurementResult.textContent = 'Klepněte na další bod v mapě.';
      return;
    }
    measurementDistance += map.distance(previous,event.latlng);
    measurementOutline.setLatLngs(measurementPoints);
    measurementLine.setLatLngs(measurementPoints);
    measurementResult.textContent = 'Celková vzdálenost: ' + distanceFormat.format(measurementDistance) + ' m';
    finishMeasurement.disabled = false;
  });
  const printHeading = select('.print-map-heading p');
  const printLegend = select('.print-map-legend');
  const prepareMapPrint = () => {
    const {x:width,y:height} = map.getSize();
    root.style.setProperty('--print-map-width',width + 'px');
    root.style.setProperty('--print-map-height',height + 'px');
    root.style.setProperty('--print-map-scale',String(Math.min(695 / width,800 / height)));
    const basemapName = basemapSelect.selectedOptions[0].textContent;
    printHeading.textContent = [basemapName,new Intl.DateTimeFormat('cs-CZ').format(new Date()),
      ...(village ? ['Ukázka · smyšlená obec Geobossov'] : window.geoBossPilot ? ['ELPE · soukromé demo'] : [])].join(' · ');
    printLegend.replaceChildren();
    if (map.hasLayer(layer)) {
      for (const network of networks.filter(network => selectedTypes.has(network.type))) {
        const item = document.createElement('li');
        item.append(swatch(network),network.label);
        printLegend.append(item);
      }
    }
  };
  window.addEventListener('beforeprint',prepareMapPrint);
  buttons['print-map'].onclick = () => {
    setToolsOpen(false);
    prepareMapPrint();
    window.print();
  };
  let draft = null, selected = -1, editingRoute = -1, editingPoint = -1;
  const streetField = select('#route-street');
  const cityField = select('#route-city');
  const companyField = select('#route-company');
  const noteField = select('#route-note');
  const parcelIdsField = select('#route-parcel-ids');
  const parcelIdPattern = /^\d{1,15}$/;
  const attachmentInput = select('#route-attachment-input');
  const attachmentStatus = select('.attachment-status');
  const attachmentTypes = new Set(attachmentInput.accept.split(','));
  let savingRoute = false;
  let attachmentDatabase;
  const openAttachmentDatabase = () => {
    attachmentDatabase ??= new Promise((resolve,reject) => {
      const request = indexedDB.open('geoboss-route-attachments',1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => {
      attachmentDatabase = undefined;
      throw error;
    });
    return attachmentDatabase;
  };
  const writeAttachmentFiles = async (added, removed) => {
    if (!added.length && !removed.length) return;
    const db = await openAttachmentDatabase();
    await new Promise((resolve,reject) => {
      const transaction = db.transaction('files','readwrite');
      const files = transaction.objectStore('files');
      for (const {id,file} of added) files.put(file,id);
      for (const {id} of removed) files.delete(id);
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
    });
  };
  const discardAttachmentFiles = files => {
    writeAttachmentFiles([],files).catch(() => {});
  };
  const readAttachmentFile = async id => {
    if (village && id.startsWith('ukazka-')) return (await fetch('/img/geobossov/' + id.slice(7) + '.webp')).blob();
    const db = await openAttachmentDatabase();
    return new Promise((resolve,reject) => {
      const request = db.transaction('files').objectStore('files').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  };
  const storedAttachments = route => Array.isArray(route?.attachments) ? route.attachments : [];
  const renderDraftFiles = () => {
    const list = select('.draft-files');
    list.replaceChildren();
    draft.attachments.forEach(({name},index) => {
      const row = document.createElement('li');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.ui = 'TRA-29';
      remove.textContent = 'Odebrat';
      remove.setAttribute('aria-label','Odebrat přílohu ' + name);
      remove.onclick = () => {
        if (savingRoute) return;
        draft.attachments.splice(index,1);
        attachmentStatus.textContent = '';
        renderDraftFiles();
        (list.children[index]?.querySelector('button') ?? attachmentInput).focus();
      };
      row.append(label(name),remove);
      list.append(row);
    });
  };
  // ===== Názvy fotek a PDF =====
  // Přípona zůstává uložená, ale uživateli se nezobrazuje.
  const extension = name => (/\.(jpe?g|png|webp|gif|avif|pdf)$/i.exec(name) || [''])[0];
  const label = name => name.slice(0,name.length - extension(name).length) || name;
  const nameDialog = select('#photo-names');
  let nameUrls = [], finishNames = null;
  // Zobrazí názvy k úpravě. Vrátí nové názvy včetně přípon, při zrušení null.
  const askNames = (items, title, action) => new Promise(resolve => {
    if (finishNames) { resolve(null); return; }
    finishNames = resolve;
    nameDialog.querySelector('.names-title').textContent = title;
    nameDialog.querySelector('[data-names="save"]').textContent = action;
    nameDialog.querySelector('.names-list').replaceChildren(...items.map(({name,file,src}) => {
      const row = document.createElement('label'), input = document.createElement('input');
      if (file?.type.startsWith('image/')) { src = URL.createObjectURL(file); nameUrls.push(src); }
      const picture = document.createElement(src ? 'img' : 'span');
      picture.className = 'names-picture';
      if (src) { picture.src = src; picture.alt = ''; } else picture.textContent = 'PDF';
      input.type = 'text';
      input.maxLength = 100;
      input.value = label(name);
      input.dataset.name = name;
      input.dataset.ui = 'FOT-12';
      input.setAttribute('aria-label','Název: ' + label(name));
      input.autocomplete = 'off';
      input.onfocus = () => input.select();
      row.append(picture,input);
      return row;
    }));
    nameDialog.querySelector('.names-shared').hidden = !trial || !items[0].file;
    nameDialog.showModal();
    nameDialog.querySelector('input').focus();
  });
  const closeNames = names => {
    const done = finishNames;
    finishNames = null;
    if (nameDialog.open) nameDialog.close();
    nameUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
    done?.(names);
  };
  nameDialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    closeNames([...nameDialog.querySelectorAll('input')].map(({value,dataset}) => {
      const text = value.replace(/\s+/g,' ').trim();
      return text ? text + extension(dataset.name) : dataset.name;
    }));
  };
  nameDialog.querySelector('[data-names="cancel"]').onclick = () => closeNames(null);
  nameDialog.addEventListener('close',() => closeNames(null));
  // Před nahráním nabídne pojmenování. Vrátí soubory s novými názvy, při zrušení null.
  const nameFiles = async files => {
    const items = files.map(file => ({name:file.name || 'fotka.jpg',file}));
    const names = await askNames(items,files.length === 1 ? 'Jak soubor pojmenovat?' : 'Jak soubory pojmenovat?',files.length === 1 ? 'Přidat' : 'Přidat vše (' + files.length + ')');
    return names && files.map((file,index) => new File([file],names[index],{type:file.type,lastModified:file.lastModified}));
  };
  // Název pod fotkou, klepnutím se upraví.
  const nameButton = (name, code, source, action) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'photo-name';
    button.dataset.ui = code;
    button.textContent = label(name);
    button.title = label(name) + ' (klepnutím přejmenujete)';
    button.setAttribute('aria-label','Přejmenovat ' + label(name));
    button.onclick = async () => {
      const [next] = await askNames([{name,src:source()}],'Přejmenovat','Uložit název') || [];
      if (next && next !== name) await action(next);
    };
    return button;
  };
  attachmentInput.onchange = async () => {
    let files = [...attachmentInput.files];
    attachmentInput.value = '';
    if (!draft || !canEdit() || savingRoute || !files.length) return;
    if (files.some(file => !attachmentTypes.has(file.type) || !file.size || file.size > 15000000)) {
      attachmentStatus.textContent = 'Vyberte podporované fotky nebo PDF do 15 MB.';
      return;
    }
    if (draft.attachments.length + files.length > 10) {
      attachmentStatus.textContent = 'K jedné trase lze přidat nejvýše 10 příloh.';
      return;
    }
    const current = draft;
    files = await nameFiles(files);
    if (!files || draft !== current || savingRoute) return;
    draft.attachments.push(...files.map(file => ({id:crypto.randomUUID(),name:file.name,file})));
    attachmentStatus.textContent = '';
    renderDraftFiles();
  };
  // ===== Společná databáze na připojeném počítači (jednorázový odkaz ?zkouska=kód) =====
  let trial = null, trialFiles = [];
  let trusted = false; // počítač připojený odkazem smí měnit a mazat i starší záznamy
  const mayChange = file => !file.shared || trusted || Date.now() - file.time < 3300000;
  const trialBlobs = new Map();
  const routeKey = route => {
    const text = JSON.stringify([route.project,route.type,route.shape ?? null,route.points]);
    let a = 5381, b = 52711;
    for (let index = 0; index < text.length; index++) {
      const code = text.charCodeAt(index);
      a = Math.imul(a,33) ^ code;
      b = Math.imul(b,31) ^ code;
    }
    return (a >>> 0).toString(16).padStart(8,'0') + (b >>> 0).toString(16).padStart(8,'0');
  };
  const trialOf = route => { const key = trial && route ? routeKey(route) : null; return trialFiles.filter(file => file.trasa === key); };
  const readTrialFile = id => {
    if (!trialBlobs.has(id)) trialBlobs.set(id,trial.read(id).catch(error => { trialBlobs.delete(id); throw error; }));
    return trialBlobs.get(id);
  };
  // ===== Poloha fotek na trase =====
  const place = window.geoBossPhotoPlace;
  const photoLayer = L.layerGroup().addTo(map);
  const photoUrls = new Map();
  const isLine = route => Boolean(route) && route.shape !== 'Point' && route.shape !== 'Polygon' && route.points.length > 1;
  const routeFiles = route => {
    const files = [...storedAttachments(route).filter(file => !(trial && file.moved)),
      ...trialOf(route).map(file => ({...file,shared:true,point:Number.isFinite(file.lat) ? [file.lat,file.lon] : undefined}))];
    if (!isLine(route)) return files;
    return files.map(file => ({...file,metres:file.point ? place.snap(route.points,file.point).metres : null}))
      .sort((a,b) => (a.metres ?? Infinity) - (b.metres ?? Infinity) || 0);
  };
  const metresText = metres => distanceFormat.format(Math.round(metres)) + ' m od začátku';
  let highlighted = null;
  const renderPhotoMarkers = () => {
    photoLayer.clearLayers();
    const route = routes[selected];
    if (!isLine(route) || !canView(route) || draft) return;
    const files = routeFiles(route).filter(file => file.point && !(placing?.current?.id === file.id));
    if (!files.length && !placing) return;
    L.marker(route.points[0],{interactive:false,keyboard:false,icon:L.divIcon({className:'photo-start',html:'<span>0 m</span>',iconSize:[0,0]})}).addTo(photoLayer);
    // Fotky, které by se na obrazovce překrývaly, se spojí do jedné značky s počtem.
    const large = map.getZoom() >= 18, gap = large ? 40 : 14, groups = [];
    for (const file of files) {
      const spot = map.latLngToLayerPoint(file.point);
      const near = groups.find(group => group.spot.distanceTo(spot) < gap);
      if (near) near.files.push(file); else groups.push({spot,files:[file]});
    }
    for (const group of groups) {
      const [first] = group.files, count = group.files.length;
      const icon = document.createElement('span');
      icon.className = large ? 'photo-pin' : 'photo-dot';
      if (group.files.some(file => file.id === highlighted)) icon.classList.add('highlighted');
      if (large && photoUrls.has(first.id)) icon.style.backgroundImage = 'url("' + photoUrls.get(first.id) + '")';
      if (count > 1) icon.append(Object.assign(document.createElement('b'),{textContent:count}));
      const marker = L.marker(first.point,{zIndexOffset:500,draggable:count === 1 && mayChange(first) && !placing && matchMedia('(pointer:fine)').matches,
        title:(count > 1 ? 'Počet fotek: ' + count : label(first.name)) + ', ' + metresText(first.metres),
        icon:L.divIcon({className:'photo-marker',html:icon,iconSize:[0,0]})}).addTo(photoLayer);
      let dragged = false;
      marker.on('click',event => {
        L.DomEvent.stop(event);
        if (!placing && !dragged) select('#route-popup .saved-files [data-photo="' + first.id + '"]')?.click();
      });
      marker.on('drag',() => { dragged = true; marker.setLatLng(place.snap(route.points,[marker.getLatLng().lat,marker.getLatLng().lng]).point); });
      marker.on('dragend',() => { const {lat,lng} = marker.getLatLng(); savePhotoPoint(route,first,[lat,lng]); });
    }
  };
  map.on('zoomend',() => renderPhotoMarkers());
  const savePhotoPoint = async (route, file, point) => {
    const target = routes.indexOf(route) >= 0 ? routes.indexOf(route) : selected;
    const rounded = point.map(value => +value.toFixed(8));
    try {
      if (file.shared) await trial.place(file.id,rounded);
      else {
        const next = [...routes];
        next[target] = {...next[target],attachments:storedAttachments(next[target]).map(item => item.id === file.id ? {...item,point:rounded} : item)};
        if (!storeRoutes(next,true)) throw Error('Úložiště');
      }
      if (selected === target) renderSavedFiles(routes[target]);
      return true;
    } catch {
      popupPhotoStatus.textContent = 'Místo fotky se nepodařilo uložit. Zkuste to znovu.';
      renderPhotoMarkers();
      return false;
    }
  };
  // Umístění klepnutím do trasy, vlastní polohou nebo vzdáleností od začátku.
  let placing = null;
  const placePanel = select('.place-panel');
  const placeStatus = placePanel.querySelector('.place-status');
  const placeInput = placePanel.querySelector('input');
  const showPlacing = () => {
    placing.current = placing.queue[placing.done];
    const {id,name} = placing.current;
    placePanel.hidden = false;
    placePanel.querySelector('.place-count').textContent = placing.queue.length > 1 ? 'Fotka ' + (placing.done + 1) + ' z ' + placing.queue.length : label(name);
    const image = placePanel.querySelector('img');
    image.hidden = !photoUrls.has(id);
    if (photoUrls.has(id)) image.src = photoUrls.get(id);
    placeStatus.textContent = '';
    placeInput.value = '';
    placeInput.max = Math.round(place.length(routes[selected].points));
    placeInput.placeholder = '0–' + placeInput.max;
    renderPhotoMarkers();
  };
  const stopPlacing = () => {
    if (!placing) return;
    placing = null;
    placePanel.hidden = true;
    root.classList.remove('placing-photo');
    map.getContainer().classList.remove('placing');
    renderPhotoMarkers();
  };
  const startPlacing = files => {
    const route = routes[selected];
    if (!isLine(route) || !files.length || draft) return;
    if (measuring) clearMeasurement();
    placing = {queue:files,done:0,current:null,busy:false};
    root.classList.add('placing-photo');
    map.getContainer().classList.add('placing');
    map.fitBounds(L.latLngBounds(route.points),{paddingTopLeft:[40,70],paddingBottomRight:[40,190],maxZoom:20});
    showPlacing();
  };
  const nextPlacing = () => {
    if (!placing) return;
    placing.done++;
    if (placing.done >= placing.queue.length) stopPlacing(); else showPlacing();
  };
  const placeAt = async point => {
    if (!placing || placing.busy) return;
    placing.busy = true;
    const saved = await savePhotoPoint(routes[selected],placing.current,point);
    if (!placing) return;
    placing.busy = false;
    if (saved) nextPlacing(); else placeStatus.textContent = 'Uložení se nepodařilo. Zkuste to znovu.';
  };
  map.on('click',event => { if (placing) placeAt(place.snap(routes[selected].points,[event.latlng.lat,event.latlng.lng]).point); });
  placePanel.querySelector('[data-place="skip"]').onclick = nextPlacing;
  placePanel.querySelector('[data-place="stop"]').onclick = stopPlacing;
  placePanel.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const metres = Number(placeInput.value);
    if (placeInput.value === '' || !Number.isFinite(metres)) return;
    placeAt(place.at(routes[selected].points,metres));
  };
  placePanel.querySelector('[data-place="here"]').onclick = () => {
    if (!navigator.geolocation) { placeStatus.textContent = 'Zařízení polohu nenabízí.'; return; }
    placeStatus.textContent = 'Zjišťuji polohu…';
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (!placing) return;
      const found = place.snap(routes[selected].points,[coords.latitude,coords.longitude]);
      if (found.distance > 50) placeStatus.textContent = 'Jste ' + distanceFormat.format(Math.round(found.distance)) + ' m od trasy. Klepněte na místo ručně.';
      else placeAt(found.point);
    },() => { placeStatus.textContent = 'Polohu se nepodařilo zjistit. Klepněte na místo ručně.'; },{enableHighAccuracy:true,timeout:15000});
  };
  root.addEventListener('geoboss:photo-place',event => {
    const file = routeFiles(routes[selected]).find(item => item.id === event.detail);
    if (file) startPlacing([file]);
  });
  root.addEventListener('geoboss:photo-show',event => {
    const file = routeFiles(routes[selected]).find(item => item.id === event.detail);
    if (!file?.point) return;
    highlighted = file.id;
    const zoom = Math.max(map.getZoom(),19), narrow = matchMedia('(max-width:615px)').matches;
    const shift = narrow ? [0,map.getSize().y * .22] : [Math.min(210,map.getSize().x * .2),0];
    map.setView(map.unproject(map.project(file.point,zoom).add(shift),zoom),zoom);
    renderPhotoMarkers();
    setTimeout(() => { if (highlighted === file.id) { highlighted = null; renderPhotoMarkers(); } },4000);
  });
  // GPS z fotek: do 50 m od trasy se fotka umístí sama, jinak se GeoBoss zeptá.
  const pointsFromGps = async (route, files) => isLine(route) ? Promise.all(files.map(async file => {
    const gps = file.type === 'image/jpeg' ? await place.readGps(file) : null;
    const found = gps && place.snap(route.points,gps);
    return found && found.distance <= 50 ? found.point.map(value => +value.toFixed(8)) : null;
  })) : files.map(() => null);
  const askForPlaces = (target, ids) => {
    if (selected !== target || !isLine(routes[target])) return;
    const missing = routeFiles(routes[target]).filter(file => ids.has(file.id) && !file.point);
    const placed = ids.size - missing.length;
    if (missing.length) startPlacing(missing);
    if (placed) popupPhotoStatus.textContent += ' Podle GPS umístěno: ' + placed + '.';
  };
  // Křížek v rohu fotky nebo PDF. Před smazáním se vždy zeptá.
  const deleteButton = (name, shared, code, action) => {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'photo-remove';
    remove.dataset.ui = code;
    remove.textContent = '×';
    remove.title = 'Smazat';
    remove.setAttribute('aria-label','Smazat ' + label(name));
    remove.onclick = async () => {
      if (!confirm('Opravdu smazat „' + label(name) + '“?' + (shared ? ' Zmizí na všech počítačích.' : '') + ' Smazání nejde vrátit.')) return;
      remove.disabled = true;
      try { await action(); } finally { remove.disabled = false; }
    };
    return remove;
  };
  const savedFileUrls = [];
  let markerTimer;
  const renderSavedFiles = route => {
    for (const url of savedFileUrls.splice(0)) URL.revokeObjectURL(url);
    photoUrls.clear();
    const list = select('.saved-files');
    list.replaceChildren();
    const files = routeFiles(route);
    select('.route-attachments').hidden = !files.length;
    const unplaced = isLine(route) ? files.filter(file => !file.point && mayChange(file) && !/\.pdf$/i.test(file.name)) : [];
    const placeButton = select('[data-place="missing"]');
    placeButton.hidden = !unplaced.length;
    placeButton.textContent = 'Umístit na trase (' + unplaced.length + ')';
    placeButton.onclick = () => startPlacing(unplaced);
    renderPhotoMarkers();
    for (const {id,name,shared,metres,time} of files) {
      const editable = mayChange({shared,time});
      const row = document.createElement('li');
      row.textContent = name;
      list.append(row);
      const remove = !editable ? '' : deleteButton(name,shared,'TRA-37',async () => {
        try {
          if (shared) await trial.remove(id);
          else {
            const target = routes.indexOf(route), next = [...routes];
            if (target < 0) throw Error('Trasa');
            next[target] = {...route,attachments:storedAttachments(route).filter(item => item.id !== id)};
            if (!storeRoutes(next,true)) throw Error('Úložiště');
            discardAttachmentFiles([{id}]);
            if (selected === target) renderSavedFiles(routes[target]);
          }
          popupPhotoStatus.textContent = 'Smazáno: ' + label(name);
        } catch { popupPhotoStatus.textContent = 'Smazání se nepodařilo. Obnovte stránku a zkuste to znovu.'; }
      });
      const rename = !editable ? Object.assign(document.createElement('span'),{className:'photo-name',textContent:label(name)}) : nameButton(name,'TRA-38',() => photoUrls.get(id),async next => {
        try {
          if (shared) await trial.rename(id,next);
          else {
            const target = routes.indexOf(route), changed = [...routes];
            if (target < 0) throw Error('Trasa');
            changed[target] = {...route,attachments:storedAttachments(route).map(item => item.id === id ? {...item,name:next} : item)};
            if (!storeRoutes(changed,true)) throw Error('Úložiště');
            if (selected === target) renderSavedFiles(routes[target]);
          }
          popupPhotoStatus.textContent = 'Přejmenováno: ' + label(next);
        } catch { popupPhotoStatus.textContent = 'Přejmenování se nepodařilo. Obnovte stránku a zkuste to znovu.'; }
      });
      (shared ? readTrialFile(id) : readAttachmentFile(id)).then(file => {
        if (!row.isConnected) return;
        if (!(file instanceof Blob) || !attachmentTypes.has(file.type)) throw Error('Příloha');
        const url = URL.createObjectURL(file);
        savedFileUrls.push(url);
        const link = document.createElement('a');
        link.href = url;
        link.dataset.ui = 'TRA-30';
        if (file.type.startsWith('image/')) {
          // Fotka se ukáže jako náhled, klepnutím se otevře v plné velikosti.
          link.target = '_blank';
          link.rel = 'noopener';
          link.className = 'photo-thumb';
          link.title = label(name);
          const image = document.createElement('img');
          image.src = url;
          image.alt = label(name);
          image.loading = 'lazy';
          link.append(image);
          link.dataset.photo = id;
          row.classList.add('photo-item');
          photoUrls.set(id,url);
        } else {
          link.download = name;
          link.textContent = 'Otevřít PDF';
        }
        row.replaceChildren(link,rename);
        if (isLine(route) && file.type.startsWith('image/')) {
          if (!editable) link.dataset.locked = '';
          link.dataset.where = metres === null ? 'bez umístění' : metresText(metres);
          row.append(Object.assign(document.createElement('small'),{className:'photo-where',textContent:metres === null ? 'bez místa' : Math.round(metres) + ' m'}));
          clearTimeout(markerTimer);
          markerTimer = setTimeout(() => {
            renderPhotoMarkers();
            const image = placePanel.querySelector('img');
            if (placing && image.hidden && photoUrls.has(placing.current.id)) { image.src = photoUrls.get(placing.current.id); image.hidden = false; }
          },60);
        }
        row.append(remove);
      }).catch(() => {
        if (row.isConnected) row.replaceChildren(label(name) + ' · soubor je nedostupný',remove);
      });
    }
  };
  const canEdit = () => root.dataset.role === 'surveyor';
  // Přidání fotky přímo z vyskakovacího okna trasy (zákazník i geodet).
  const popupPhotoInput = select('#popup-photo-input');
  const popupPhotoStatus = select('.popup-photo-status');
  popupPhotoInput.onchange = async () => {
    let files = [...popupPhotoInput.files];
    popupPhotoInput.value = '';
    const target = selected;
    const route = routes[target];
    if (!files.length || !route || draft || savingRoute) return;
    if (files.some(file => !attachmentTypes.has(file.type) || !file.size || file.size > 15000000)) {
      popupPhotoStatus.textContent = 'Vyberte fotky (JPG, PNG, WebP) nebo PDF do 15 MB.';
      return;
    }
    if (trial) {
      if (trialOf(route).length + files.length > 10) {
        popupPhotoStatus.textContent = 'K jedné trase lze přidat nejvýše 10 příloh.';
        return;
      }
      files = await nameFiles(files);
      if (!files || routes[target] !== route) return;
      popupPhotoStatus.textContent = 'Nahrávám do databáze…';
      let text, ids;
      try {
        const points = await pointsFromGps(route,files);
        ids = new Set(await trial.add(routeKey(route),files,points));
        text = files.length === 1 ? 'Fotka je uložená v databázi.' : 'V databázi uloženo souborů: ' + files.length + '.';
      } catch (error) {
        text = error?.code === 'geoboss/pdf' ? 'PDF může mít nejvýše 0,9 MB.'
          : error?.code === 'geoboss/photo' ? 'Fotku se nepodařilo zpracovat. Zkuste JPG nebo PNG.'
          : error?.code === 'permission-denied' ? 'Tento počítač už není připojený k databázi.'
          : 'Nahrání se nepodařilo. Zkontrolujte připojení a zkuste to znovu.';
      }
      if (selected === target) popupPhotoStatus.textContent = text;
      if (ids) setTimeout(() => askForPlaces(target,ids),300);
      return;
    }
    const existing = storedAttachments(route);
    if (existing.length + files.length > 10) {
      popupPhotoStatus.textContent = 'K jedné trase lze přidat nejvýše 10 příloh.';
      return;
    }
    files = await nameFiles(files);
    if (!files || routes[target] !== route || draft || savingRoute) return;
    const added = files.map(file => ({id:crypto.randomUUID(),name:file.name,file}));
    popupPhotoStatus.textContent = 'Ukládám…';
    savingRoute = true;
    try {
      await writeAttachmentFiles(added,[]);
    } catch {
      popupPhotoStatus.textContent = 'Fotku se nepodařilo uložit. Zkontrolujte volné místo v prohlížeči.';
      return;
    } finally {
      savingRoute = false;
    }
    const next = [...routes];
    const points = await pointsFromGps(route,files);
    next[target] = {...route,attachments:[...existing,...added.map(({id,name},index) => ({id,name,...(points[index] ? {point:points[index]} : {})}))]};
    if (!storeRoutes(next,true)) {
      discardAttachmentFiles(added);
      popupPhotoStatus.textContent = select('.save-status').textContent || 'Fotku se nepodařilo uložit.';
      return;
    }
    popupPhotoStatus.textContent = (added.length === 1 ? 'Přidáno' : 'Přidáno souborů: ' + added.length) +
      (village ? '. V ukázce to zůstane jen ve vašem prohlížeči.' : ', ale jen v tomto prohlížeči. Společná databáze teď není dostupná, ostatní to neuvidí.');
    if (selected === target) renderSavedFiles(routes[target]);
    askForPlaces(target,new Set(added.filter(item => item.file.type !== 'application/pdf').map(item => item.id)));
  };
  const pointForm = select('.point-form');
  const pointError = select('.point-error');
  const importPanel = select('.point-import');
  const importForm = select('.import-form');
  const importFile = select('#route-import-file');
  const importStatus = select('.import-status');
  let pendingImport = null;
  const pointFields = Object.fromEntries(['latitude','longitude','depth'].map(name => [name,pointForm.elements.namedItem(name)]));
  const numberText = number => String(number).replace('.',',');
  const depthInCm = metres => numberText(Number((metres * 100).toPrecision(15)));
  const showPoints = (list, points, depths, sources, editable = false, heights = []) => {
    list.replaceChildren();
    points.forEach(([latitude,longitude],index) => {
      const item = document.createElement('li');
      item.dataset.ui = 'TRA-21';
      const depth = document.createElement('span');
      const metres = depths?.[index];
      depth.textContent = Number.isFinite(heights[index]) ? 'Výška ' + numberText(heights[index]) + ' m Bpv' : Number.isFinite(metres) ? 'Hloubka ' + depthInCm(metres) + ' cm' : 'Hloubka nezadaná';
      const source = {map:' · vybráno v mapě',import:' · import CSV'}[sources?.[index]] || '';
      item.append(numberText(latitude) + ' / ' + numberText(longitude) + source, depth);
      if (editable) {
        const actions = document.createElement('div');
        actions.className = 'point-actions';
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Upravit bod';
      edit.dataset.ui = 'TRA-22';
        edit.setAttribute('aria-label','Upravit bod ' + (index + 1));
        edit.onclick = () => editPoint(index);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Odebrat';
      remove.dataset.ui = 'TRA-23';
        remove.setAttribute('aria-label','Odebrat bod ' + (index + 1));
        remove.onclick = () => removePoint(index);
        actions.append(edit,remove);
        item.append(actions);
      }
      list.append(item);
    });
  };
  const parseDecimal = value => {
    const text = value.trim().replace(',','.');
    return /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ? Number(text) : NaN;
  };
  const pointIssue = (latitude,longitude,depth) => {
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 85.05112878) {
      return ['latitude','Zadejte zeměpisnou šířku v rozsahu zobrazení mapy (−85,05112878° až 85,05112878°).'];
    }
    if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) {
      return ['longitude','Zadejte zeměpisnou délku od −180° do 180°.'];
    }
    if (depth !== null && (!Number.isFinite(depth) || depth < 0)) {
      return ['depth','Zadejte hloubku v centimetrech jako nezáporné číslo.'];
    }
    return null;
  };
  const drawDraft = () => {
    draftLayer.clearLayers();
    select('.edit').hidden = !draft;
    select('.start-actions').hidden = Boolean(draft);
    select('.items').hidden = Boolean(draft);
    if (draft && routePopup.open) routePopup.close();
    if (!draft) return;
    importPanel.hidden = editingRoute >= 0;
    buttons['load-points'].disabled = editingPoint >= 0 || pendingImport === draft;
    const {points,depths,sources} = draft;
    select('.count').textContent = 'Počet bodů: ' + points.length;
    buttons.save.disabled = savingRoute || points.length < 2 || editingPoint >= 0;
    buttons['apply-point'].textContent = editingPoint < 0 ? 'Přidat bod' : 'Potvrdit změnu bodu';
    buttons['cancel-point-edit'].hidden = editingPoint < 0;
    buttons.undo.disabled = points.length === 0;
    showPoints(select('.draft-points'),points,depths,sources,true);
    const color = styleFor(networkType.value).color;
    if (points.length >= 2) drawLine(draftLayer,points,color,5);
    points.forEach(point => L.circleMarker(point,{radius:5,color,fillOpacity:1,interactive:false}).addTo(draftLayer));
  };
  const drawLine = (target,points,color,weight,onClick,dashArray) => {
    L.polyline(points,{color:'#25272d',opacity:.75,weight:weight+1.25,dashArray,interactive:false}).addTo(target);
    L.polyline(points,{color,weight,dashArray,interactive:false}).addTo(target);
    if (!onClick) return;
    const hit = L.polyline(points,{
      className:'route-hit',weight:16,opacity:0,interactive:true,bubblingMouseEvents:false
    }).addTo(target);
    hit.on('click',() => {
      if (!draft && !measuring) onClick();
    });
  };
  let companyFilter = null;
  const matchesCompany = route => !companyFilter || companyKey(route.company) === companyFilter.key;
  const clearCompany = (resetInput = true) => {
    if (companyFilter) addressMarker?.remove();
    companyFilter = null;
    if (resetInput) {
      stopSearch();
      input.value = '';
      addressStatus.textContent = '';
    }
    renderRoutes();
    drawDraft();
  };
  select('#clear-company').onclick = () => clearCompany();
  const selectCompany = (key,name) => {
    companyFilter = {key,name};
    selected = -1;
    if (!map.hasLayer(layer)) buttons.networks.click();
    const matching = visibleRoutes().filter(matchesCompany);
    renderRoutes();
    drawDraft();
    if (matching.length) {
      const bounds = L.latLngBounds(matching.flatMap(route => route.points));
      map.stop().fitBounds(bounds,{padding:[40,40],maxZoom:19});
    }
    return matching.length;
  };
  map.createPane('boundaries');
  const boundaryPane = map.getPane('boundaries');
  boundaryPane.style.zIndex = '375';
  boundaryPane.style.pointerEvents = 'none';
  const parcelLabels = map.createPane('parcelLabels');
  parcelLabels.style.zIndex = '390';
  parcelLabels.style.pointerEvents = 'none';
  // Parcely jsou klikací (poznámka a fotky), hranice obcí ne.
  const parcelPane = map.createPane('parcels');
  parcelPane.style.zIndex = '380';
  const parcelStyle = feature => hasParcelNote(feature.properties?.id)
    ? {color:'#f5b800',weight:3,dashArray:null,fill:true,fillColor:'#ffd43b',fillOpacity:0.45}
    : {color:'#ffdf44',weight:2,dashArray:'5 5',fill:true,fillColor:'#ffdf44',fillOpacity:0};
  // Čísla parcel vznikají až od přiblížení 19, kde jsou vidět. Stovky skrytých štítků by zpomalovaly mapu.
  const labelZoom = 19;
  const parcelCanvas = L.canvas({pane:'parcels',padding:0.2});
  const boundaryLayer = (data, parcels = false) => L.geoJSON(data,{
    pane:parcels ? 'parcels' : 'boundaries', interactive:false, ...(parcels ? {renderer:parcelCanvas} : {}), attribution:credits,
    style:feature => parcels ? parcelStyle(feature) : ({color:'#ffdf44',weight:feature.properties?.nazev ? 3 : 2,
      dashArray:feature.properties?.nazev ? '10 7' : '5 5',fill:false}),
    onEachFeature:(feature,layer) => { if (map.getZoom() >= labelZoom) labelParcel(feature,layer,parcels); }
  });
  function labelParcel(feature, layer, parcels) {
    const number = feature.properties?.cisloparcely;
    if (!number || layer.getTooltip()) return;
    const label = document.createElement('span');
    label.textContent = number;
    const noted = parcels && hasParcelNote(String(feature.properties.id));
    layer.bindTooltip(label,{pane:'parcelLabels',permanent:true,direction:'center',
      className:'parcel-number' + (parcels ? ' parcel-number-link' : '') + (noted ? ' has-note' : '')});
    if (!parcels) return;
    // Okno parcely se otevře jen klepnutím přímo na parcelní číslo.
    label.setAttribute('role','button');
    label.tabIndex = 0;
    label.title = 'Parcela ' + number + ': poznámka a fotky';
    const open = event => {
      L.DomEvent.stop(event);
      if (measuring || draft || placing) return;
      openParcel(String(feature.properties.id),String(number),layer.getCenter());
    };
    L.DomEvent.disableClickPropagation(label);
    label.addEventListener('click',open);
    label.addEventListener('keydown',event => { if (event.key === 'Enter' || event.key === ' ') open(event); });
  }
  const boundaryStatus = select('#boundary-status');
  const boundaryOptions = select('#boundary-options');
  const municipalityBoundaries = select('#boundary-municipalities');
  const parcelBoundaries = select('#boundary-parcels');
  const boundaryTypes = [
    {id:12,fields:'nazev',checkbox:municipalityBoundaries,minZoom:11,name:'obcí'},
    {id:5,fields:'id,cisloparcely',checkbox:parcelBoundaries,minZoom:17,name:'parcel'}
  ];
  let boundaryTimer, boundaryRequest;
  const fetchBoundaries = async (id, fields, filters, signal) => {
    if (village) {
      if (id === 12) return village.border;
      const [west,south,east,north] = filters.geometry.split(',').map(Number);
      return {...village.parcels,features:village.parcels.features.filter(({geometry}) => {
        const ring = geometry.coordinates[0], xs = ring.map(point => point[0]), ys = ring.map(point => point[1]);
        return Math.min(...xs) < east && Math.max(...xs) > west && Math.min(...ys) < north && Math.max(...ys) > south;
      })};
    }
    const params = new URLSearchParams({where:'1=1',outFields:fields,outSR:'4326',
      f:'geojson',resultRecordCount:'1500',...filters});
    const response = await fetch(ruian + '/' + id + '/query?' + params,{signal});
    if (!response.ok) throw Error('RÚIAN');
    const data = await response.json();
    if (data.type !== 'FeatureCollection') throw Error('RÚIAN');
    return data;
  };
  const loadBoundaries = async () => {
    const zoom = map.getZoom();
    const controller = new AbortController();
    boundaryRequest = controller;
    const viewport = {geometry:map.getBounds().toBBoxString(),geometryType:'esriGeometryEnvelope',
      inSR:'4326',spatialRel:'esriSpatialRelIntersects'};
    const messages = [];
    const active = boundaryTypes.filter(type => type.checkbox.checked && zoom >= type.minZoom);
    for (const type of boundaryTypes) {
      if (type.checkbox.checked && zoom < type.minZoom) messages.push('Pro hranice ' + type.name + ' přibližte mapu.');
    }
    const results = await Promise.allSettled(active.map(type => {
      const filters = type.id === 12 ? {
        ...viewport,maxAllowableOffset:zoom >= 17 ? '0.000002' : '0.00002'
      } : viewport;
      return fetchBoundaries(type.id,type.fields,filters,controller.signal);
    }));
    if (controller.signal.aborted) return;
    results.forEach((result,index) => {
      const type = active[index];
      if (result.status === 'rejected') {
        messages.push('Hranice ' + type.name + ' se nepodařilo aktualizovat.');
        return;
      }
      const updated = boundaryLayer(result.value,type.id === 5).addTo(map);
      type.layer?.remove();
      type.layer = updated;
      if (type.id === 5 && result.value.features.length >= 1500) {
        messages.push('Pro zobrazení všech parcel v oblasti mapu více přibližte.');
      }
    });
    scaleParcelPins();
    boundaryStatus.textContent = messages.join(' ');
    boundaryStatus.hidden = !boundaryStatus.textContent;
  };
  const refreshBoundaries = () => {
    clearTimeout(boundaryTimer);
    boundaryRequest?.abort();
    for (const type of boundaryTypes) {
      if (!type.checkbox.checked || map.getZoom() < type.minZoom) {
        type.layer?.remove();
        type.layer = undefined;
      }
    }
    if (boundaryTypes.some(type => type.checkbox.checked)) boundaryTimer = setTimeout(loadBoundaries,180);
  };
  map.on('moveend',refreshBoundaries);

  // ===== Poznámky a fotky k parcelám (přihlášení v databázi, ukázka jen v prohlížeči) =====
  const parcelNotesKey = village ? 'geoboss-ukazka-poznamky' : 'geoboss-parcel-notes';
  let parcelNotes = (() => {
    try {
      const stored = JSON.parse(localStorage.getItem(parcelNotesKey));
      return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {...village?.notes};
    } catch { return {...village?.notes}; }
  })();
  const saveParcelNotes = () => {
    try { localStorage.setItem(parcelNotesKey,JSON.stringify(parcelNotes)); return true; }
    catch { return false; }
  };
  const localNotes = parcelNotes;
  let stopNotes = null;
  // Poznámka patří k nejbližší zakázce. Podle ní pravidla databáze určují, kdo ji uvidí.
  const nearestProject = center => {
    const allowed = cloudAccount.role === 'geodet' || cloudAccount.shared ? null : new Set(cloudAccount.projects);
    let best = null, distance = Infinity;
    for (const route of routes) {
      if (!projects.has(route.project) || allowed && !allowed.has(route.project)) continue;
      for (const point of route.points) {
        const metres = map.distance(center,point);
        if (metres < distance) { distance = metres; best = route.project; }
      }
    }
    if (best && distance <= 5000) return best;
    return allowed ? null : 'ostatni';
  };
  function hasParcelNote(id) {
    const record = parcelNotes[id];
    return Boolean(record && (record.note?.trim() || record.attachments?.length));
  }
  const parcelPopup = select('#parcel-popup');
  const parcelNote = select('#parcel-note');
  const parcelStatus = select('.parcel-status');
  const parcelFiles = select('.parcel-files');
  const parcelPhotoInput = select('#parcel-photo-input');
  const parcelDelete = select('[data-parcel="delete"]');
  const parcelPins = select('#parcel-note-pins');
  const parcelPinLayer = L.layerGroup();
  const parcelPinIcon = L.divIcon({className:'parcel-note-pin',html:'<span></span>',iconSize:[0,0]});
  let openParcelId = null;
  let parcelFileUrls = [];

  const restyleParcels = () => boundaryTypes.find(type => type.id === 5)?.layer?.eachLayer(layer => {
    layer.setStyle(parcelStyle(layer.feature));
    layer.getTooltip()?.getElement()?.classList.toggle('has-note',hasParcelNote(String(layer.feature.properties?.id)));
  });
  const renderParcelPins = () => {
    parcelPinLayer.clearLayers();
    for (const [id,record] of Object.entries(parcelNotes)) {
      if (!hasParcelNote(id) || !Array.isArray(record.center)) continue;
      const parts = [record.note?.trim() ? 'poznámka' : '',record.attachments?.length ? 'fotky: ' + record.attachments.length : ''].filter(Boolean);
      const marker = L.marker(record.center,{icon:parcelPinIcon,title:'Parcela ' + record.number + ' (' + parts.join(', ') + ')',keyboard:true,riseOnHover:true})
        .on('click',event => { L.DomEvent.stop(event); openParcel(id,record.number,L.latLng(record.center)); })
        .addTo(parcelPinLayer);
      marker.parcelId = id;
    }
    scaleParcelPins();
  };
  // Značka je tečka, která s přiblížením mírně roste. Jakmile je vidět číslo parcely, tečka je součástí žlutého štítku.
  const parcelPinSizes = {17:6,18:7,19:8,20:9,21:10};
  const scaleParcelPins = () => {
    const zoom = map.getZoom();
    const holder = map.getContainer();
    holder.classList.toggle('pins-off',!parcelPins.checked);
    holder.style.setProperty('--pin-size',(parcelPinSizes[Math.round(zoom)] ?? 5) + 'px');
    if (!parcelPins.checked || zoom < 11) { parcelPinLayer.remove(); return; }
    parcelPinLayer.addTo(map);
    const labelled = new Set();
    if (zoom >= 19) boundaryTypes.find(type => type.id === 5)?.layer?.eachLayer(layer => labelled.add(String(layer.feature.properties?.id)));
    parcelPinLayer.eachLayer(marker => { const element = marker.getElement(); if (element) element.hidden = labelled.has(marker.parcelId); });
  };
  parcelPins.onchange = scaleParcelPins;
  map.on('zoomend',() => {
    if (map.getZoom() >= labelZoom) {
      const view = map.getBounds().pad(0.1);
      boundaryTypes.find(type => type.id === 5)?.layer?.eachLayer(layer => { if (view.intersects(layer.getBounds())) labelParcel(layer.feature,layer,true); });
    }
    scaleParcelPins();
  });

  const renderParcelFiles = record => {
    parcelFileUrls.forEach(URL.revokeObjectURL);
    parcelFileUrls = [];
    const files = record?.attachments || [];
    select('.parcel-attachments').hidden = !files.length;
    parcelFiles.replaceChildren();
    for (const {id,name} of files) {
      const row = document.createElement('li');
      row.textContent = name;
      parcelFiles.append(row);
      const parcel = openParcelId;
      const remove = mayDeleteNote(parcel) ? deleteButton(name,Boolean(cloudAccount),'PAR-07',async () => {
        const current = parcelNotes[parcel];
        if (!current || openParcelId !== parcel) return;
        if (cloudAccount) { await cloudWrite(() => window.geoBossCloud.removePhoto(parcel,current,id),'Smazáno: ' + label(name)); return; }
        const attachments = current.attachments.filter(item => item.id !== id);
        if (!commitParcel(current.note || attachments.length ? {...current,attachments} : null)) return;
        discardAttachmentFiles([{id}]);
        renderParcelFiles(parcelNotes[parcel]);
        parcelStatus.textContent = 'Smazáno: ' + label(name);
      }) : '';
      let source;
      const rename = mayDeleteNote(parcel) ? nameButton(name,'PAR-08',() => source,async next => {
        const current = parcelNotes[parcel];
        if (!current || openParcelId !== parcel) return;
        if (cloudAccount) { await cloudWrite(() => window.geoBossCloud.renamePhoto(parcel,id,next),'Přejmenováno: ' + label(next)); return; }
        if (!commitParcel({...current,attachments:current.attachments.map(item => item.id === id ? {...item,name:next} : item)})) return;
        renderParcelFiles(parcelNotes[parcel]);
        parcelStatus.textContent = 'Přejmenováno: ' + label(next);
      }) : Object.assign(document.createElement('span'),{className:'photo-name',textContent:label(name)});
      (cloudAccount ? window.geoBossCloud.readPhoto(parcel,id) : readAttachmentFile(id)).then(file => {
        if (!file) throw Error('Příloha');
        if (!row.isConnected || !(file instanceof Blob) || !attachmentTypes.has(file.type)) return;
        const url = URL.createObjectURL(file);
        parcelFileUrls.push(url);
        const link = document.createElement('a');
        link.href = url;
        if (file.type.startsWith('image/')) {
          link.target = '_blank';
          link.rel = 'noopener';
          link.className = 'photo-thumb';
          link.title = label(name);
          const image = document.createElement('img');
          image.src = url;
          image.alt = label(name);
          link.append(image);
          row.classList.add('photo-item');
          source = url;
        } else {
          link.download = name;
          link.textContent = 'Otevřít PDF';
        }
        row.replaceChildren(link,rename,remove);
      }).catch(() => { row.replaceChildren(name + (cloudAccount ? ' (nepodařilo se načíst)' : ' (soubor není v tomto prohlížeči)'),remove); });
    }
  };
  const mayDeleteNote = id => hasParcelNote(id) &&
    (!cloudAccount || cloudAccount.role === 'geodet' || !cloudAccount.shared && parcelNotes[id].owner === cloudAccount.uid);
  // Uloženou poznámku může přepsat jen připojený počítač, prázdnou doplní kdokoli.
  const lockNote = id => {
    const locked = Boolean(cloudAccount?.shared && cloudAccount.role !== 'geodet' && parcelNotes[id]?.note);
    parcelNote.readOnly = locked;
    select('[data-parcel="save"]').hidden = locked;
  };
  const renderParcelSubtitle = record => {
    select('.parcel-subtitle').textContent = !cloudAccount ? 'Ukázka: poznámka a fotky zůstanou jen v tomto prohlížeči.'
      : cloudAccount.shared ? (record ? 'Uloženo v databázi, naposledy ' + new Date(record.updatedAt).toLocaleString('cs-CZ',{dateStyle:'medium',timeStyle:'short'}) : 'Poznámka a fotky se uloží do společné databáze.')
      : record?.author ? 'Naposledy upravil(a) ' + record.author + ', ' + new Date(record.updatedAt).toLocaleString('cs-CZ',{dateStyle:'medium',timeStyle:'short'})
      : 'Poznámku uvidí geodeti a zákazník této zakázky.';
  };
  function openParcel(id, number, center) {
    openParcelId = id;
    const record = parcelNotes[id];
    select('.parcel-title').textContent = 'Parcela ' + number;
    parcelNote.value = record?.note || '';
    parcelStatus.textContent = '';
    parcelDelete.hidden = !mayDeleteNote(id);
    lockNote(id);
    parcelPopup.dataset.number = number;
    parcelPopup.dataset.center = JSON.stringify([+center.lat.toFixed(7),+center.lng.toFixed(7)]);
    renderParcelSubtitle(record);
    renderParcelFiles(record);
    if (!parcelPopup.open) parcelPopup.showModal();
    select('.parcel-title').focus();
  }
  const parcelRecord = () => {
    const id = openParcelId;
    const current = parcelNotes[id] || {attachments:[]};
    return {...current,number:parcelPopup.dataset.number,center:JSON.parse(parcelPopup.dataset.center)};
  };
  const commitParcel = record => {
    const previous = parcelNotes[openParcelId];
    if (record) parcelNotes[openParcelId] = {...record,updatedAt:Date.now()};
    else delete parcelNotes[openParcelId];
    if (!saveParcelNotes()) {
      if (previous) parcelNotes[openParcelId] = previous; else delete parcelNotes[openParcelId];
      parcelStatus.textContent = 'Poznámku se nepodařilo uložit. Zkontrolujte volné místo v prohlížeči.';
      return false;
    }
    parcelDelete.hidden = !hasParcelNote(openParcelId);
    restyleParcels();
    renderParcelPins();
    return true;
  };
  select('[data-parcel="close"]').onclick = () => parcelPopup.close();
  parcelPopup.addEventListener('click',event => { if (event.target === parcelPopup) parcelPopup.close(); });
  // Zápis do databáze. Mapu a seznam pak obnoví živé sledování (watchNotes).
  const cloudWrite = async (action, doneText) => {
    const id = openParcelId;
    const say = text => { if (openParcelId === id) parcelStatus.textContent = text; };
    say('Ukládám…');
    try {
      await action(id);
      say(doneText);
      return true;
    } catch (error) {
      say(error?.code === 'geoboss/pdf' ? 'PDF může mít nejvýše 0,9 MB.'
        : error?.code === 'geoboss/photo' || error?.name === 'InvalidStateError' ? 'Fotku se nepodařilo zpracovat. Zkuste JPG nebo PNG.'
        : error?.code === 'permission-denied' ? 'K této parcele nemáte oprávnění zapisovat.'
        : 'Uložení se nepodařilo. Zkontrolujte připojení a zkuste to znovu.');
      return false;
    }
  };
  const cloudRecord = () => {
    const record = parcelRecord();
    record.project = parcelNotes[openParcelId]?.project ?? nearestProject(record.center);
    if (!record.project) parcelStatus.textContent = 'Poznámku lze přidat jen v okolí vašich zakázek.';
    return record.project ? record : null;
  };
  select('[data-parcel="save"]').onclick = () => {
    if (!openParcelId) return;
    if (cloudAccount) {
      const record = cloudRecord();
      if (!record) return;
      record.note = parcelNote.value.trim().slice(0,2000);
      const isNew = !parcelNotes[openParcelId];
      if (isNew && !record.note) { parcelStatus.textContent = 'Poznámka je prázdná.'; return; }
      cloudWrite(id => window.geoBossCloud.saveNote(id,record,isNew),'Poznámka je uložená v databázi.');
      return;
    }
    const record = parcelRecord();
    record.note = parcelNote.value.trim().slice(0,2000);
    if (commitParcel(record.note || record.attachments?.length ? record : null)) {
      parcelStatus.textContent = record.note ? 'Poznámka je uložená.' : 'Poznámka je prázdná.';
    }
  };
  parcelDelete.onclick = () => {
    if (!openParcelId || !confirm('Smazat poznámku a všechny fotky u této parcely?')) return;
    if (cloudAccount) {
      const record = parcelNotes[openParcelId];
      cloudWrite(id => window.geoBossCloud.removeNote(id,record),'Poznámka a fotky jsou smazané.').then(done => { if (done) parcelNote.value = ''; });
      return;
    }
    const files = parcelNotes[openParcelId]?.attachments || [];
    if (commitParcel(null)) {
      discardAttachmentFiles(files);
      parcelNote.value = '';
      renderParcelFiles(null);
      parcelStatus.textContent = 'Poznámka a fotky jsou smazané.';
    }
  };
  parcelPhotoInput.onchange = async () => {
    let files = [...parcelPhotoInput.files];
    parcelPhotoInput.value = '';
    if (!files.length || !openParcelId) return;
    if (files.some(file => !attachmentTypes.has(file.type) || !file.size || file.size > 15000000)) {
      parcelStatus.textContent = 'Vyberte fotky (JPG, PNG, WebP) nebo PDF do 15 MB.';
      return;
    }
    const parcel = openParcelId;
    if ((parcelNotes[parcel]?.attachments?.length || 0) + files.length > 10) {
      parcelStatus.textContent = 'K jedné parcele lze přidat nejvýše 10 příloh.';
      return;
    }
    files = await nameFiles(files);
    if (!files || openParcelId !== parcel) return;
    const record = parcelRecord();
    record.attachments = record.attachments || [];
    if (cloudAccount) {
      const target = cloudRecord();
      if (!target) return;
      target.note = parcelNote.value.trim().slice(0,2000);
      const isNew = !parcelNotes[openParcelId];
      cloudWrite(id => window.geoBossCloud.addPhotos(id,target,files,isNew),files.length === 1 ? 'Fotka je uložená v databázi.' : 'Uloženo souborů: ' + files.length + '.');
      return;
    }
    const added = files.map(file => ({id:crypto.randomUUID(),name:file.name || 'fotka.jpg',file}));
    parcelStatus.textContent = 'Ukládám…';
    try {
      await writeAttachmentFiles(added,[]);
    } catch {
      parcelStatus.textContent = 'Fotku se nepodařilo uložit. Zkontrolujte volné místo v prohlížeči.';
      return;
    }
    record.attachments = [...record.attachments,...added.map(({id,name}) => ({id,name}))];
    if (parcelNote.value.trim()) record.note = parcelNote.value.trim().slice(0,2000);
    if (!commitParcel(record)) { discardAttachmentFiles(added); return; }
    renderParcelFiles(parcelNotes[openParcelId]);
    parcelStatus.textContent = (added.length === 1 ? 'Přidáno' : 'Přidáno souborů: ' + added.length) + (village ? '. V ukázce to zůstane jen ve vašem prohlížeči.' : ', ale jen v tomto prohlížeči. Ostatní to neuvidí.');
  };
  renderParcelPins();
  const showNotes = notes => {
    const before = openParcelId && JSON.stringify(parcelNotes[openParcelId]?.attachments || []);
    parcelNotes = notes;
    restyleParcels();
    renderParcelPins();
    root.dispatchEvent(new Event('geoboss:notes-shown'));
    if (!parcelPopup.open || !openParcelId) return;
    const record = notes[openParcelId];
    parcelDelete.hidden = !mayDeleteNote(openParcelId);
    lockNote(openParcelId);
    if (parcelNote.readOnly) parcelNote.value = record?.note || '';
    renderParcelSubtitle(record);
    if (JSON.stringify(record?.attachments || []) !== before) renderParcelFiles(record);
  };
  root.addEventListener('geoboss:cloud-account',event => {
    stopNotes?.();
    stopNotes = null;
    if (parcelPopup.open) parcelPopup.close();
    cloudAccount = event.detail;
    showNotes(cloudAccount ? {} : localNotes);
    if (cloudAccount) stopNotes = window.geoBossCloud.watchNotes(showNotes,() => {
      select('.profile-status').textContent = 'Poznámky z databáze se nepodařilo načíst.';
    });
  });
  // Jednorázový přenos poznámek uložených dřív jen v tomto prohlížeči. Místní kopie zůstává.
  const pendingNotes = () => cloudAccount ? Object.entries(localNotes).filter(([id,record]) =>
    (record.note?.trim() || record.attachments?.length) && Array.isArray(record.center) && !record.moved && !parcelNotes[id] && nearestProject(record.center)) : [];
  window.geoBossNoteImport = {
    count:() => pendingNotes().length,
    async run() {
      const result = {done:0,skipped:0,failed:0};
      for (const [id,record] of pendingNotes()) {
        if (parcelNotes[id]) { result.skipped++; continue; }
        try {
          const target = {...record,project:nearestProject(record.center)};
          const files = [];
          for (const item of record.attachments || []) {
            const file = await readAttachmentFile(item.id);
            if (file instanceof Blob) files.push(new File([file],item.name,{type:file.type}));
          }
          if (files.length) await window.geoBossCloud.addPhotos(id,target,files,true);
          else await window.geoBossCloud.saveNote(id,target,true);
          record.moved = true;
          try { localStorage.setItem(parcelNotesKey,JSON.stringify(localNotes)); } catch {}
          result.done++;
        } catch { result.failed++; }
      }
      return result;
    }
  };

  buttons.boundaries.onclick = () => {
    boundaryOptions.hidden = !boundaryOptions.hidden;
    buttons.boundaries.setAttribute('aria-expanded',String(!boundaryOptions.hidden));
  };
  boundaryOptions.onchange = () => {
    const enabled = municipalityBoundaries.checked || parcelBoundaries.checked;
    buttons.boundaries.textContent = enabled ? 'Hranice ✓' : 'Hranice';
    boundaryStatus.hidden = !enabled;
    refreshBoundaries();
  };
  // Výchozí pohled: ortofoto se zapnutými hranicemi obcí a parcel.
  boundaryOptions.onchange();
  const routeNumber = index => routes.slice(0,index+1).filter(route => route.project === routes[index].project).length;
  const focusProject = project => {
    setBasemap('aerial');
    if (sharedView) {
      map.setView(sharedView.center,sharedView.zoom);
      sharedView = null;
      return;
    }
    setBasemap('aerial');
    const points = visibleRoutes().filter(route => route.project === project).flatMap(route => route.points);
    if (points.length) map.fitBounds(points,{padding:[28,28],maxZoom:19});
  };
  root.focusProject = focusProject; // přiblížení na zakázku z oznámení
  const routeProject = (container, project, evidence = false) => {
    const details = document.createElement('details');
    details.className = 'route-project';
    const previous = container.querySelector('.route-project[data-project="' + project + '"]');
    details.dataset.project = project;
    details.open = Boolean(previous?.open);
    details.dataset.ui = evidence ? 'EVI-08' : 'TRA-32';
    const summary = document.createElement('summary');
    summary.textContent = projects.get(project);
    if (!evidence) summary.onclick = () => { if (!details.open) focusProject(project); };
    const list = document.createElement(evidence ? 'ol' : 'div');
    list.className = 'project-routes';
    details.append(summary);
    if (project === 'jihlava') {
      const history = select('#jihlava-history').content.cloneNode(true);
      history.firstElementChild.open = Boolean(previous?.querySelector('.historical-record[open]'));
      details.append(history);
    }
    if (project === 'bacovice') {
      const report = document.createElement('p');
      report.textContent = 'Zaměřená trasa CYKY 4×10 · 1 203,07 m podle technické zprávy DSPS.';
      details.append(report);
    }
    details.append(list);
    return {details,list};
  };
  const routeButton = index => select('.items').querySelector('[data-route-index="' + index + '"]');
  const refreshDrawingSymbols = () => {
    drawingSymbolsLayer.clearLayers();
    if (map.getZoom() < 18) return;
    const projectIds = new Set(visibleRoutes().filter(route => matchesCompany(route) && typeIsVisible(route.type)).map(route => route.project));
    for (const symbol of window.geoBossDrawingSymbols ?? []) {
      if (!projectIds.has(symbol.project)) continue;
      const arrow = symbol.block === 'PE';
      let lines = symbol.lines;
      if (arrow) {
        const tip = map.project(lines[2][1]);
        const end = map.project(lines[0][0]);
        const span = tip.distanceTo(end);
        if (span > 0 && span < 11) {
          const scale = 11 / span;
          lines = lines.map(line => line.map(point =>
            map.unproject(tip.add(map.project(point).subtract(tip).multiplyBy(scale)))
          ));
        }
        L.polyline(lines,{color:'#fff',weight:3.5,interactive:false}).addTo(drawingSymbolsLayer);
      }
      L.polyline(lines,{color:symbol.color,weight:1.55,interactive:false,
        className:arrow ? 'drawing-symbol drawing-arrow' : 'drawing-symbol'}).addTo(drawingSymbolsLayer);
    }
  };
  map.on('zoomend',refreshDrawingSymbols);
  const renderRoutes = () => {
    queueMicrotask(renderPhotoMarkers);
    layer.clearLayers();
    if (example && selectedTypes.has(example.type)) drawLine(layer,examplePoints,networkByType.get(example.type).color,6);
    const items = select('.items');
    const groups = new Map([...projects.keys()].map(key => [key,routeProject(items,key)]));
    items.replaceChildren();
    select('.empty').hidden = visibleRoutes().length > 0;
    select('.company-filter').hidden = !companyFilter;
    if (companyFilter) {
      select('#company-filter-label').textContent = companyFilter.name + ' · počet tras: ' + visibleRoutes().filter(matchesCompany).length;
    }
    const activeRoute = canView(routes[selected]) ? routes[selected] : null;
    if (!activeRoute && routePopup.open) routePopup.close();
    const notePanel = select('.route-note');
    const note = typeof activeRoute?.note === 'string' ? activeRoute.note : '';
    notePanel.hidden = !note;
    select('.route-note p').textContent = note;
    const drawingInfo = activeRoute?.drawingInfo;
    select('.drawing-info').hidden = !drawingInfo;
    if (drawingInfo) {
      select('.drawing-source').textContent = drawingInfo.source;
      const labels = drawingInfo.nearbyLabels;
      select('.drawing-caption').textContent = activeRoute.label ? '' : labels.length
        ? 'Popisky v okolí úseku. Jejich přiřazení k úseku vyžaduje ověření.'
        : 'V bezprostředním okolí úseku nebyl nalezen popisek.';
      select('.drawing-labels').replaceChildren(...labels.map(text => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
      }));
    }
    renderSavedFiles(activeRoute);
    const facts = select('.route-facts');
    facts.replaceChildren();
    if (activeRoute) {
      const depthValues = (activeRoute.depths ?? []).filter(Number.isFinite);
      let length = 0;
      if (activeRoute.shape !== 'Point' && activeRoute.shape !== 'Polygon') {
        activeRoute.points.forEach((point,index) => { if (index) length += map.distance(activeRoute.points[index - 1],point); });
      }
      const depthText = !depthValues.length ? 'nezadaná'
        : Math.min(...depthValues) === Math.max(...depthValues) ? depthInCm(depthValues[0]) + ' cm'
        : depthInCm(Math.min(...depthValues)) + '–' + depthInCm(Math.max(...depthValues)) + ' cm';
      [['Síť',styleFor(activeRoute.type).label],
       ['Místo',[activeRoute.street,activeRoute.city].filter(Boolean).join(', ')],
       ['Firma',activeRoute.company],
       ['Délka',length ? distanceFormat.format(length) + ' m' : ''],
       ['Hloubka',activeRoute.shape === 'Polygon' ? '' : depthText]].forEach(([term,value]) => {
        if (!value) return;
        const dt = document.createElement('dt'); dt.textContent = term;
        const dd = document.createElement('dd'); dd.textContent = value;
        facts.append(dt,dd);
      });
    }
    if (activeRoute) {
      select('.selected-route-title').textContent = activeRoute.label ?? ('Úsek ' + routeNumber(selected) + ' · ' + styleFor(activeRoute.type).label);
    }
    routes.forEach((route,index) => {
      if (!canView(route)) return;
      const network = styleFor(route.type);
      if (index !== editingRoute && matchesCompany(route) && typeIsVisible(route.type)) {
        if (index === selected) {
          // Zvýraznění vybrané trasy: světlá záře pod čarou nebo bodem.
          if (route.shape === 'Point') {
            L.circleMarker(route.points[0],{radius:18,color:'#ff2a36',weight:3,fillColor:'#ff2a36',fillOpacity:.35,
              interactive:false,className:'route-halo'}).addTo(layer);
          } else if (route.shape === 'Polygon') {
            route.parts.forEach(part => L.polygon(part,{color:'#ff2a36',weight:4,fillColor:'#ff2a36',fillOpacity:.2,
              interactive:false,className:'route-halo'}).addTo(layer));
          } else {
            L.polyline(route.points,{color:'#ff2a36',weight:16,opacity:.75,lineCap:'round',lineJoin:'round',
              interactive:false,className:'route-halo'}).addTo(layer);
          }
        }
        const openRoute = () => { if (!measuring && !draft && !placing) routeButton(index)?.click(); };
        if (route.shape === 'Point') {
          L.circleMarker(route.points[0],{color:network.color,radius:index===selected ? 9 : 6,
            fillColor:'#fff',fillOpacity:1,bubblingMouseEvents:true}).on('click',openRoute).addTo(layer);
        } else if (route.shape === 'Polygon') {
          route.parts.forEach(part => L.polygon(part,{color:network.color,weight:1,fillOpacity:.08,
            className:'protection-boundary'}).on('click',openRoute).addTo(layer));
        } else drawLine(layer,route.points,network.color,index === selected ? 3.5 : route.type === 'Chranicka' ? 1.4 : 2,openRoute,route.drawingDash);
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'item';
      button.dataset.ui = 'TRA-20';
      button.dataset.routeIndex = index;
      button.hidden = !matchesCompany(route) || !typeIsVisible(route.type);
      button.append(swatch(network),route.label ? route.label + ' · ' + routeNumber(index) : isProjectRoute(route) ? (route.type ? network.label + ' · úsek ' : 'Úsek ') + routeNumber(index) : network.label + ' · ' + (route.street || 'trasa ' + (index + 1)));
      button.setAttribute('aria-pressed',String(index === selected));
      button.onclick = () => {
        if (!matchesCompany(route)) clearCompany();
        if (!typeIsVisible(route.type)) typeCheckboxes.get(route.type)?.click();
        selected = index;
        if (!map.hasLayer(layer)) buttons.networks.click();
        // Trasa se přiblíží tak, aby ji nezakrylo okno vpravo (na mobilu dole).
        const mapSize = map.getSize();
        const narrowView = matchMedia('(max-width:615px)').matches;
        map.fitBounds(L.latLngBounds(route.points),{paddingTopLeft:[40,40],
          paddingBottomRight:narrowView ? [40,Math.round(mapSize.y * 0.55)] : [Math.min(420,mapSize.x * 0.5),40],maxZoom:20});
        renderRoutes();
        const current = routeButton(index);
        const group = current?.closest('details');
        if (group) group.open = true;
        stopPlacing();
        popupPhotoStatus.textContent = '';
        if (!routePopup.open) routePopup.show();
        select('.selected-route-title').focus();
      };
      if (isProjectRoute(route)) {
        if (button.hidden) return;
        groups.get(route.project).list.append(button);
      } else items.append(button);
    });
    refreshDrawingSymbols();
    drawingSymbolsLayer.addTo(layer);
    for (const {details,list} of groups.values()) {
      if (list.childElementCount || details.dataset.project === 'jihlava' && cloudAccount?.role !== 'zakaznik') items.append(details);
    }
  };
  buttons.networks.onchange = () => {
    if (buttons.networks.checked) layer.addTo(map);
    else layer.remove();
  };
  const resetPointForm = () => {
    editingPoint = -1;
    pointForm.reset();
    pointFields.depth.required = true;
    pointError.textContent = '';
  };
  const beginDraft = index => {
    if (!canEdit() || savingRoute) return;
    const route = routes[index];
    editingRoute = index;
    draft = route ? {
      points:route.points.map(point => [...point]),
      depths:route.points.map((_, i) => route.depths?.[i] ?? null),
      sources:route.points.map((_, i) => route.sources?.[i] ?? null),
      attachments:[...storedAttachments(route)]
    } : {points:[],depths:[],sources:[],attachments:[]};
    networkType.querySelector('option[value=""]')?.remove();
    if (route && route.type == null) networkType.prepend(new Option('Vyberte typ sítě',''));
    networkType.value = route ? route.type ?? '' : networks[0].type;
    select('.pilot-project').hidden = !pilot;
    select('#pilot-project').value = route?.project || (village ? 'voda' : 'obec');
    streetField.value = route?.street || '';
    cityField.value = route?.city || '';
    noteField.value = route?.note || '';
    attachmentInput.value = '';
    attachmentStatus.textContent = '';
    renderDraftFiles();
    parcelIdsField.value = (route?.parcelIds || []).join(', ');
    companyField.value = route?.company || '';
    const title = select('.edit-title');
    title.textContent = route ? 'Úprava trasy' : 'Nová trasa';
    select('.save-status').textContent = '';
    resetPointForm();
    importPanel.open = false;
    importForm.reset();
    importStatus.textContent = '';
    renderRoutes();
    drawDraft();
    title.focus();
  };
  buttons.start.onclick = () => beginDraft(-1);
  buttons['start-import'].onclick = () => {
    if (!canEdit()) return;
    beginDraft(-1);
    importPanel.open = true;
    importFile.focus();
  };
  buttons['edit-route'].onclick = () => { if (routes[selected]) beginDraft(selected); };
  // anyRole: ukládá i zákazník (přidání fotky k trase z vyskakovacího okna).
  const storeRoutes = (next, anyRole = false) => {
    if (!anyRole && !canEdit()) return false;
    try {
      if (localStorage.getItem(storage) !== storedRoutesSnapshot) {
        select('.save-status').textContent = 'Trasy se změnily v jiné kartě. Před další úpravou obnovte stránku.';
        return false;
      }
      const updatedSnapshot = JSON.stringify(next);
      localStorage.setItem(storage,updatedSnapshot);
      storedRoutesSnapshot = updatedSnapshot;
      localStorage.setItem(dataVersionKey,dataVersion);
    }
    catch {
      select('.save-status').textContent = 'Změnu se nepodařilo uložit do prohlížeče.';
      return false;
    }
    routes.splice(0,routes.length,...next);
    return true;
  };
  buttons['delete-route'].onclick = () => {
    if (!canEdit() || draft || savingRoute || !routes[selected]) return;
    const network = styleFor(routes[selected].type);
    if (!window.confirm('Smazat trasu ' + (selected + 1) + ' (' + network.label + ')?')) return;
    const files = storedAttachments(routes[selected]);
    if (!storeRoutes(routes.filter((_, index) => index !== selected))) return;
    discardAttachmentFiles(files);
    selected = -1;
    renderRoutes();
    select('.save-status').textContent = 'Trasa smazána.';
    buttons.start.focus();
  };
  const editPoint = index => {
    resetPointForm();
    editingPoint = index;
    const [latitude,longitude] = draft.points[index];
    pointFields.latitude.value = numberText(latitude);
    pointFields.longitude.value = numberText(longitude);
    const depth = draft.depths[index];
    pointFields.depth.value = Number.isFinite(depth) ? depthInCm(depth) : '';
    pointFields.depth.required = Number.isFinite(depth);
    drawDraft();
    pointFields.latitude.focus();
  };
  const removePoint = index => {
    resetPointForm();
    for (const field of ['points','depths','sources']) draft[field].splice(index,1);
    drawDraft();
    buttons['apply-point'].focus();
  };
  buttons['cancel-point-edit'].onclick = () => {
    resetPointForm();
    drawDraft();
    pointFields.latitude.focus();
  };
  const samePoint = (first,second) => first?.[0] === second?.[0] && first?.[1] === second?.[1];
  const readSurveyCsv = (text,lastPoint) => {
    const rows = text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/).map((value,index) => ({
      value:value.trim(),line:index+1
    })).filter(row => row.value);
    const heading = rows.shift()?.value || '';
    const separator = heading.includes(';') ? ';' : heading.includes('\t') ? '\t' : ',';
    const columns = value => value.split(separator).map(cell => cell.trim().replace(/^"([^"]*)"$/,'$1'));
    const keys = columns(heading).map(value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase());
    const indexes = [
      keys.findIndex(key => ['sirka','latitude'].includes(key)),
      keys.findIndex(key => ['delka','longitude'].includes(key)),
      keys.findIndex(key => ['hloubka_cm','depth_cm'].includes(key))
    ];
    if (keys.length !== 3 || indexes.includes(-1)) {
      throw Error('První řádek musí obsahovat sloupce sirka, delka a hloubka_cm. Použijte vzor CSV.');
    }
    if (!rows.length) throw Error('Soubor neobsahuje žádné body.');
    if (rows.length > 2000) throw Error('Jeden soubor může obsahovat nejvýše 2 000 bodů.');
    const points = [], depths = [];
    let previous = lastPoint;
    for (const {value,line} of rows) {
      const cells = columns(value);
      if (cells.length !== 3) throw Error('Řádek ' + line + ' musí mít tři sloupce.');
      const [latitude,longitude,depth] = indexes.map(index => parseDecimal(cells[index]));
      const issue = pointIssue(latitude,longitude,depth);
      if (issue) throw Error('Řádek ' + line + ' · ' + issue[1]);
      const point = [latitude,longitude];
      if (samePoint(previous,point)) throw Error('Řádek ' + line + ' opakuje souřadnice předchozího bodu.');
      points.push(point);
      depths.push(depth / 100);
      previous = point;
    }
    return {points,depths};
  };
  importForm.addEventListener('submit', async event => {
    event.preventDefault();
    const current = draft;
    const file = importFile.files[0];
    if (!current || editingRoute >= 0 || editingPoint >= 0 || !file || pendingImport === current) return;
    if (file.size > 1024 * 1024) {
      importStatus.textContent = 'Soubor smí mít nejvýše 1 MB.';
      return;
    }
    pendingImport = current;
    buttons['load-points'].disabled = true;
    importStatus.textContent = 'Načítám soubor…';
    try {
      const text = await file.text();
      if (draft !== current || editingPoint >= 0) return;
      const {points,depths} = readSurveyCsv(text,current.points.at(-1));
      current.points.push(...points);
      current.depths.push(...depths);
      current.sources.push(...points.map(() => 'import'));
      drawDraft();
      map.fitBounds(L.latLngBounds(current.points),{padding:[40,40],maxZoom:20});
      importForm.reset();
      importStatus.textContent = 'Načteno bodů: ' + points.length + '. Zkontrolujte trasu a uložte ji.';
    } catch (error) {
      if (draft === current) importStatus.textContent = error.message || 'Soubor se nepodařilo načíst.';
    } finally {
      if (pendingImport === current) pendingImport = null;
      if (draft === current) buttons['load-points'].disabled = editingPoint >= 0;
    }
  });
  pointForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!draft) return;
    const latitude = parseDecimal(pointFields.latitude.value);
    const longitude = parseDecimal(pointFields.longitude.value);
    const priorDepth = draft.depths[editingPoint];
    const depthText = pointFields.depth.value.trim();
    const depth = !depthText && editingPoint >= 0 && priorDepth === null ? null : parseDecimal(depthText);
    const invalid = (field, message) => {
      pointError.textContent = message;
      field.focus();
    };
    const issue = pointIssue(latitude,longitude,depth);
    if (issue) return invalid(pointFields[issue[0]],issue[1]);
    const point = [latitude,longitude];
    const index = editingPoint < 0 ? draft.points.length : editingPoint;
    if ((index > 0 && samePoint(draft.points[index - 1],point)) || samePoint(draft.points[index + 1],point)) {
      return invalid(pointFields.latitude,'Dva sousední body trasy musí mít odlišné souřadnice.');
    }
    const source = samePoint(draft.points[index],point) ? draft.sources[index] : 'coordinates';
    draft.points[index] = point;
    draft.depths[index] = depth === null ? null : depth / 100;
    draft.sources[index] = source;
    resetPointForm();
    drawDraft();
    if (draft.points.length === 1) map.setView([latitude,longitude],19);
    else map.fitBounds(L.latLngBounds(draft.points),{padding:[40,40],maxZoom:20});
    pointFields.latitude.focus();
  });
  networkType.onchange = drawDraft;
  buttons.undo.onclick = () => removePoint(draft.points.length - 1);
  const finishDraft = (restoreFocus = true) => {
    resetPointForm();
    draft = null;
    editingRoute = -1;
    importPanel.open = false;
    importForm.reset();
    importStatus.textContent = '';
    renderRoutes();
    drawDraft();
    if (restoreFocus) (routeButton(selected) ?? buttons.start).focus();
  };
  buttons.cancel.onclick = () => {if (!savingRoute) finishDraft();};
  root.addEventListener('geoboss:sign-out',() => {if (draft) finishDraft(false);});
  buttons.save.onclick = async () => {
    if (!canEdit() || savingRoute || !draft || draft.points.length < 2 || editingPoint >= 0) return;
    if (draft.points.some((point,index) => index > 0 && samePoint(point,draft.points[index - 1]))) {
      select('.save-status').textContent = 'Před uložením upravte nebo odeberte sousední body se stejnými souřadnicemi.';
      return;
    }
    const parcelIds = [...new Set(parcelIdsField.value.split(/[\s,;]+/).filter(Boolean))];
    if (parcelIds.some(id => !parcelIdPattern.test(id))) {
      select('.save-status').textContent = 'Zadejte číselné identifikátory parcel RÚIAN oddělené čárkou.';
      return;
    }
    const target = editingRoute < 0 ? routes.length : editingRoute;
    const currentDraft = draft;
    const originalFiles = storedAttachments(routes[target]);
    const added = draft.attachments.filter(attachment => attachment.file);
    const attachments = draft.attachments.map(({id,name,point,moved}) => ({id,name,...(point ? {point} : {}),...(moved ? {moved} : {})}));
    const removed = originalFiles.filter(old => !attachments.some(file => file.id === old.id));
    const next = [...routes];
    next[target] = {
      ...routes[target], type:networkType.value || null, ...draft, parcelIds, attachments,
      ...(pilot ? {project:select('#pilot-project').value} : {}),
      street:streetField.value.trim(), city:cityField.value.trim(), company:companyField.value.trim(), note:noteField.value.trim(),
      createdAt:routes[target]?.createdAt ?? (editingRoute < 0 ? Date.now() : null)
    };
    if (added.length) {
      savingRoute = buttons.save.disabled = attachmentInput.disabled = true;
      try {
        await writeAttachmentFiles(added,[]);
      } catch {
        select('.save-status').textContent = 'Přílohy se nepodařilo uložit. Zkontrolujte volné místo v prohlížeči.';
        return;
      } finally {
        savingRoute = attachmentInput.disabled = false;
        drawDraft();
      }
    }
    if (draft !== currentDraft || !storeRoutes(next)) {
      discardAttachmentFiles(added);
      return;
    }
    discardAttachmentFiles(removed);
    if (!matchesCompany(routes[target])) clearCompany();
    if (!selectedTypes.has(routes[target].type)) typeCheckboxes.get(routes[target].type)?.click();
    if (!map.hasLayer(layer)) buttons.networks.click();
    selected = target;
    select('.save-status').textContent = 'Trasa uložena. Zobrazí se i po přepnutí podkladu.';
    finishDraft();
  };
  const evidenceDialog = select('#route-evidence');
  const evidenceQuery = select('#evidence-query');
  const evidenceList = select('.evidence-list');
  const dateFormat = new Intl.DateTimeFormat('cs-CZ',{dateStyle:'medium',timeStyle:'short'});
  const renderEvidence = () => {
    const terms = searchable(evidenceQuery.value).trim().split(/\s+/).filter(Boolean);
    const matching = routes.map((route,index) => ({route,index})).filter(({route}) =>
      canView(route) && terms.every(term => searchable([route.street,route.city,route.company].join(' ')).includes(term))
    ).sort((a,b) => (b.route.createdAt || 0) - (a.route.createdAt || 0) || b.index - a.index);
    const groups = new Map([...projects.keys()].map(key => [key,routeProject(evidenceList,key,true)]));
    evidenceList.replaceChildren();
    select('.evidence-results').textContent = matching.length
      ? 'Počet tras: ' + matching.length
      : visibleRoutes().length ? 'Žádné trasy neodpovídají hledání.' : 'Zatím tu nejsou žádné uložené trasy.';
    matching.forEach(({route,index}) => {
      const network = styleFor(route.type);
      const row = document.createElement('li');
      row.className = 'evidence-row';
      row.dataset.ui = 'EVI-05';
      const title = document.createElement('strong');
      title.className = 'evidence-title';
      title.append(swatch(network),route.label ? route.label + ' · ' + routeNumber(index) : isProjectRoute(route) ? (route.type ? network.label + ' · úsek ' : 'Úsek ') + routeNumber(index) : [route.street,route.city].filter(Boolean).join(', ') || network.label + ' · trasa ' + (index + 1));
      const subtitle = document.createElement('small');
      subtitle.textContent = [route.street || route.city ? network.label : '',route.company,
        Number.isFinite(route.createdAt) ? dateFormat.format(route.createdAt) : 'Datum nezapsáno'].filter(Boolean).join(' · ');
      row.append(title,subtitle);
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = 'Zobrazit na mapě';
      open.dataset.ui = 'EVI-04';
      open.disabled = Boolean(draft);
      open.onclick = () => {
        evidenceDialog.close();
        if (!matchesCompany(route)) clearCompany();
        if (!typeIsVisible(route.type)) typeCheckboxes.get(route.type)?.click();
        routeButton(index)?.click();
      };
      row.append(open);
      if (isProjectRoute(route)) groups.get(route.project).list.append(row);
      else evidenceList.append(row);
    });
    for (const {details,list} of groups.values()) {
      if (!list.childElementCount) continue;
      const group = document.createElement('li');
      group.className = 'evidence-project';
      group.append(details);
      evidenceList.append(group);
    }
  };
  const hasUnsavedRouteChanges = () => {
    if (!draft) return false;
    if (importFile.files.length || Object.values(pointFields).some(field => field.value.trim())) return true;
    const original = routes[editingRoute];
    const originalFiles = storedAttachments(original);
    if (draft.attachments.length !== originalFiles.length ||
        draft.attachments.some((file,index) => file.id !== originalFiles[index]?.id)) return true;
    if (parcelIdsField.value.trim() !== (original?.parcelIds || []).join(', ')) return true;
    if (!original) return draft.points.length > 0 || Boolean(streetField.value.trim() || cityField.value.trim() || companyField.value.trim() || noteField.value.trim());
    return (pilot && select('#pilot-project').value !== original.project) || (networkType.value || null) !== (original.type ?? null) ||
      streetField.value.trim() !== (original.street || '') ||
      cityField.value.trim() !== (original.city || '') ||
      noteField.value.trim() !== (original.note || '') ||
      companyField.value.trim() !== (original.company || '') ||
      draft.points.length !== original.points.length ||
      draft.points.some((point,index) => !samePoint(point,original.points[index]) ||
        draft.depths[index] !== (original.depths?.[index] ?? null) ||
        draft.sources[index] !== (original.sources?.[index] ?? null));
  };
  root.querySelectorAll('[data-go-home]').forEach(link => {
    link.addEventListener('click',event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (hasUnsavedRouteChanges() && !window.confirm('Zahodit neuložené změny trasy a vrátit se na úvodní stránku?')) {
        event.preventDefault();
      }
    });
  });
  evidenceQuery.addEventListener('input',renderEvidence);
  select('[data-evidence="close"]').onclick = () => evidenceDialog.close();
  root.addEventListener('geoboss:open-evidence',event => {
    renderEvidence();
    evidenceDialog.showModal();
    event.preventDefault();
    select('#route-evidence-title').focus();
  });
  const evidenceExamples = new Map([
    ['myslotinska',{address:'Myslotínská 1978, Pelhřimov',type:'Elektro',point:[49.413118980446605,15.220268790285234]}],
    ['k-silu',{address:'K Silu 1154, Pelhřimov',type:'Optika',point:[49.409646780282394,15.220866023985097]}],
    ['horni-namesti',{address:'Horní náměstí 300, Humpolec',type:'Vodovod',point:[49.540948346912124,15.360415408363618]}],
    ['dolni-namesti',{address:'Dolní náměstí 253, Humpolec',type:'Plyn',point:[49.5420781017894,15.358970484593806]}],
  ]);
  const example = evidenceExamples.get(new URLSearchParams(location.search).get('ukazka'));
  let examplePoints;
  if (example) {
    const [lat,lon] = example.point;
    examplePoints = [[lat + .00018,lon - .0003],[lat + .00018,lon - .00012],[lat + .00005,lon - .00003],example.point];
    showSearchMarker({y:lat,x:lon},example.address,18);
    map.fitBounds(L.latLngBounds(examplePoints),{padding:[35,35],maxZoom:19});
    const panel = select('.demo-address-panel');
    panel.querySelector('strong').textContent = networkByType.get(example.type).label + ' · ' + example.address;
    panel.hidden = false;
  }
  root.addEventListener('geoboss:pilot-account',event => {
    if (!event.detail?.keepView) requestAnimationFrame(() => focusProject(root.dataset.project));
    stopSearch();
    input.value = '';
    addressStatus.textContent = '';
    addressMarker?.remove();
    selected = -1;
    if (evidenceDialog.open) evidenceDialog.close();
    if (companyFilter) clearCompany();
    if (draft) finishDraft(false);
    else renderRoutes();
  });
  renderRoutes();

  // Databáze se připojí každému. Kód z odkazu navíc dovolí měnit a mazat starší záznamy, zapamatuje se
  // a z adresy zmizí, aby se omylem nesdílel. ?zkouska=konec ho zapomene.
  const connectKey = 'geoboss-databaze';
  let trialCode = null;
  try { trialCode = localStorage.getItem(connectKey); } catch {}
  const address = new URL(location.href);
  const linkCode = address.searchParams.get('zkouska');
  if (linkCode) {
    trialCode = linkCode === 'konec' ? null : linkCode;
    try { if (trialCode) localStorage.setItem(connectKey,trialCode); else localStorage.removeItem(connectKey); } catch {}
    address.searchParams.delete('zkouska');
    history.replaceState(null,'',address);
  }
  if (!/^[\w-]{10,60}$/.test(trialCode ?? '')) trialCode = null;
  if (!village) {
    const bar = select('.trial-bar');
    const info = bar.querySelector('span');
    // Fotky a poznámky uložené dřív jen v prohlížeči připojeného počítače se přenesou samy.
    // V prohlížeči zůstanou, jen se označí jako přenesené. Zámek brání dvojímu přenosu ze dvou karet.
    const moveLocal = async () => {
      for (const index of routes.keys()) {
        for (const item of storedAttachments(routes[index]).filter(file => !file.moved)) {
          if (draft || savingRoute) return;
          try {
            const file = await readAttachmentFile(item.id);
            if (!(file instanceof Blob)) continue;
            await trial.add(routeKey(routes[index]),[new File([file],item.name,{type:file.type})],[item.point]);
            const next = [...routes];
            next[index] = {...next[index],attachments:storedAttachments(next[index]).map(other => other.id === item.id ? {...other,moved:true} : other)};
            storeRoutes(next,true);
          } catch {}
        }
      }
      await window.geoBossNoteImport.run();
      if (routes[selected] && !draft) renderSavedFiles(routes[selected]);
    };
    const moveOnce = () => {
      if (!trusted) return;
      if (navigator.locks) navigator.locks.request('geoboss-prenos',{ifAvailable:true},lock => lock && moveLocal()).catch(() => {});
      else moveLocal().catch(() => {});
    };
    const lost = error => {
      if (!trial) return;
      trial = null;
      root.dispatchEvent(new CustomEvent('geoboss:cloud-account',{detail:null}));
      bar.hidden = false;
      info.textContent = error?.code === 'permission-denied' ? 'Společná databáze je vypnutá. Fotky zůstanou jen v tomto prohlížeči.' : 'Databáze teď neodpovídá. Obnovte stránku.';
    };
    const script = document.createElement('script');
    script.src = '/vendor/firebase/trial.js';
    script.onerror = () => {
      bar.hidden = false; info.textContent = 'Databázi se nepodařilo načíst. Obnovte stránku.'; };
    script.onload = async () => {
      if (trialCode) {
        try { trusted = await window.geoBossTrial(trialCode).check(); }
        catch (error) {
          if (error?.code === 'permission-denied') try { localStorage.removeItem(connectKey); } catch {}
          trialCode = null;
        }
      }
      select('.connected-note').hidden = !trusted;
      trial = window.geoBossTrial(trialCode);
      window.geoBossCloud = trial.notes;
      root.dispatchEvent(new CustomEvent('geoboss:cloud-account',{detail:{role:trusted ? 'geodet' : 'navstevnik',shared:true,projects:[]}}));
      root.addEventListener('geoboss:notes-shown',moveOnce,{once:true});
      trial.watch(files => {
        const before = JSON.stringify(trialOf(routes[selected]).map(file => [file.id,file.name,file.lat,file.lon]));
        trialFiles = files;
        if (routes[selected] && JSON.stringify(trialOf(routes[selected]).map(file => [file.id,file.name,file.lat,file.lon])) !== before) renderSavedFiles(routes[selected]);
      },lost);
    };
    document.head.append(script);
  }
})();

