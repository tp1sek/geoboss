// Kreslená mapa smyšlené obce Geobossov pro ukázku. Nahrazuje mapové podklady ČÚZK ve třech vzhledech.
window.geoBossVillageMap = style => {
  const {size: [W, H], origin, ...model} = window.geoBossVillage.drawing;
  const KY = 111195, KX = KY * Math.cos(origin[0] * Math.PI / 180);
  const toGeo = ([x, y]) => L.latLng(origin[0] - y / KY, origin[1] + x / KX);
  const aerial = style === 'aerial', topo = style === 'topo';
  const look = {
    aerial: {ground: '#83a055', forest: '#46642f', garden: '#8fae5e', water: '#3f6f7e', shore: '#6f8a57', road: '#8e9092', edge: '#a9a08a', square: '#b9ab95', yard: '#a8a294', drive: '#b3a893', pitch: '#6fa14a', text: '#fff', halo: '#191e30'},
    topo: {ground: '#f4f1e4', forest: '#c5dcae', garden: '#e9eed3', water: '#a9d3ec', shore: '#8fc0de', road: '#fff', edge: '#b7ab93', square: '#efe2c8', yard: '#e6e0d2', drive: '#fff', pitch: '#cfe5b4', text: '#3a3f4d', halo: '#fff'},
    cadastral: {ground: '#fff', road: '#fff', text: '#444b5c', halo: '#fff'}
  }[style];
  const boxOf = (points, margin = 0) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, y] of points) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    return [a - margin, b - margin, c + margin, d + margin];
  };
  const trace = (g, points, close = true) => {
    points.forEach(([x, y], index) => index ? g.lineTo(x, y) : g.moveTo(x, y));
    if (close) g.closePath();
  };
  // Každá položka má ohraničení, dlaždice kreslí jen to, co do ní zasahuje.
  const items = [];
  const add = (points, margin, draw, from = 0) => items.push({box: boxOf(points, margin), draw, from});
  const area = (points, fill, stroke, width = 1, holes = []) => add(points, 2, (g, px) => {
    g.beginPath(); trace(g, points); holes.forEach(hole => trace(g, hole));
    if (fill) { g.fillStyle = fill; g.fill('evenodd'); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = width / px; g.stroke(); }
  });
  const shade = (hex, by) => '#' + [1, 3, 5].map(at => Math.max(0, Math.min(255, parseInt(hex.slice(at, at + 2), 16) + by)).toString(16).padStart(2, '0')).join('');

  if (style !== 'cadastral') {
    for (const field of model.fields) {
      const crop = field.k === 'pole';
      add(field.p, 1, (g, px, view) => {
        g.save();
        g.beginPath(); trace(g, field.p); field.h.forEach(hole => trace(g, hole));
        g.fillStyle = aerial ? field.c : crop ? '#f7f2dc' : '#e6efd0';
        g.fill('evenodd');
        if (aerial) {
          // Řádky na poli, na louce jen jemné pruhy po seči
          g.clip('evenodd');
          const cos = Math.cos(field.a), sin = Math.sin(field.a), gap = crop ? 5 : 11;
          g.strokeStyle = crop ? '#5d5a2a22' : '#ffffff10';
          g.lineWidth = crop ? 1.6 : 5;
          const along = [[view[0], view[1]], [view[2], view[1]], [view[2], view[3]], [view[0], view[3]]].map(([x, y]) => x * -sin + y * cos);
          const reach = [[view[0], view[1]], [view[2], view[1]], [view[2], view[3]], [view[0], view[3]]].map(([x, y]) => x * cos + y * sin);
          const s = Math.min(...reach), e = Math.max(...reach);
          g.beginPath();
          for (let v = Math.floor(Math.min(...along) / gap) * gap; v < Math.max(...along); v += gap) {
            g.moveTo(s * cos - v * sin, s * sin + v * cos); g.lineTo(e * cos - v * sin, e * sin + v * cos);
          }
          g.stroke();
        } else { g.strokeStyle = '#d5cfb4'; g.lineWidth = .8 / px; g.stroke(); }
        g.restore();
      });
    }
    model.forest.forEach(points => area(points, look.forest));
    model.gardens.forEach((points, index) => area(points, aerial ? shade(look.garden, (index * 37) % 19 - 9) : look.garden, aerial ? '#5f7a3c66' : '#d2d8b4', 1));
    model.yards.forEach(points => area(points, look.yard));
    model.squares.forEach(points => area(points, look.square));
    add(model.stream, 6, g => {
      g.lineCap = g.lineJoin = 'round';
      for (const [color, width] of aerial ? [[look.shore, 6], [look.water, 2.6]] : [[look.water, 3]]) {
        g.beginPath(); trace(g, model.stream, false); g.strokeStyle = color; g.lineWidth = width; g.stroke();
      }
    });
    add(model.pond, 6, (g, px) => {
      g.beginPath(); trace(g, model.pond);
      g.lineJoin = 'round'; g.strokeStyle = look.shore; g.lineWidth = aerial ? 5 : 1.5 / px; g.stroke();
      if (aerial) {
        const light = g.createLinearGradient(60, 290, 215, 400);
        light.addColorStop(0, '#5b8c98'); light.addColorStop(1, '#2f5a69'); g.fillStyle = light;
      } else g.fillStyle = look.water;
      g.fill();
    });
    add(model.pitch, 3, (g, px) => {
      const [[x0, y0], , [x1, y1]] = model.pitch.length === 4 ? [model.pitch[1], 0, model.pitch[3]] : model.pitch;
      const left = Math.min(x0, x1), top = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
      g.fillStyle = look.pitch; g.fillRect(left, top, w, h);
      if (aerial) { g.fillStyle = '#ffffff14'; for (let x = left; x < left + w; x += 20) g.fillRect(x, top, 10, h); }
      g.strokeStyle = aerial ? '#fffffFcc' : '#7fae5c'; g.lineWidth = Math.max(.5, 1 / px);
      g.strokeRect(left + 3, top + 3, w - 6, h - 6);
      g.beginPath(); g.moveTo(left + w / 2, top + 3); g.lineTo(left + w / 2, top + h - 3); g.moveTo(left + w / 2 + 9, top + h / 2); g.arc(left + w / 2, top + h / 2, 9, 0, 7); g.stroke();
    });
    for (const drive of model.drives) add(drive, 3, g => { g.beginPath(); trace(g, drive, false); g.strokeStyle = look.drive; g.lineWidth = 3; g.lineCap = 'butt'; g.stroke(); });
  } else {
    model.parcels.forEach(parcel => area(parcel.p, null, '#2b3040', 1.1));
  }
  // Silnice: krajnice, povrch, středová čára
  const allRoads = model.roads.flatMap(road => road.p);
  const roadPass = (color, extra, only = () => true, dash) => add(allRoads, 8, (g, px) => {
    g.lineCap = dash ? 'butt' : 'round'; g.lineJoin = 'round'; g.setLineDash(dash || []);
    for (const road of model.roads) if (only(road)) { g.beginPath(); trace(g, road.p, false); g.strokeStyle = color; g.lineWidth = dash ? extra : road.w + (typeof extra === 'function' ? extra(px) : extra); g.stroke(); }
    g.setLineDash([]);
  });
  if (aerial) { roadPass(look.edge, 3.6); roadPass('#c9c5bb', 2.4); roadPass(look.road, 0); roadPass('#ffffffb0', .22, road => road.w > 6, [4, 5]); }
  else if (topo) { roadPass(look.edge, px => 2 / px); roadPass(look.road, 0); roadPass('#f3cf7a', -1.6, road => road.w > 6); }
  else { roadPass('#2b3040', px => 4.8 + 1.6 / px); roadPass('#fff', 4.8); }

  // Budovy se stínem a sedlovou střechou
  const sun = [.62, .5];
  for (const building of model.buildings) {
    const p = building.p, height = building.h, special = !['dum', 'kulna'].includes(building.k);
    if (aerial) add(p, height + 2, g => {
      const shift = p.map(([x, y]) => [x + sun[0] * height, y + sun[1] * height]);
      g.fillStyle = '#1b231a55'; g.beginPath(); trace(g, p); g.fill();
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.beginPath(); trace(g, [p[i], p[j], shift[j], shift[i]]); g.fill(); }
    });
    add(p, 2, (g, px) => {
      if (!aerial) {
        g.beginPath(); trace(g, p);
        g.fillStyle = topo ? special ? '#c98a72' : '#d9a893' : special ? '#f3d2c8' : '#f8e5dd'; g.fill();
        g.strokeStyle = topo ? '#9a6a55' : '#2b3040'; g.lineWidth = 1 / px; g.stroke();
        return;
      }
      if (building.k === 'silo') {
        const cx = (p[0][0] + p[2][0]) / 2, cy = (p[0][1] + p[2][1]) / 2, r = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) / 2;
        const light = g.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r);
        light.addColorStop(0, shade(building.c, 35)); light.addColorStop(1, shade(building.c, -35));
        g.fillStyle = light; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
        return;
      }
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const tower = building.k === 'vez';
      if (tower) {
        const c = mid(p[0], p[2]);
        [22, -10, -34, 4].forEach((tone, i) => { g.beginPath(); trace(g, [p[i], p[(i + 1) % 4], c]); g.fillStyle = shade(building.c, tone); g.fill(); });
        g.fillStyle = '#e9c65a'; g.beginPath(); g.arc(c[0], c[1], .8, 0, 7); g.fill();
        return;
      }
      const a = mid(p[0], p[3]), b = mid(p[1], p[2]);
      const lit = (p[0][1] + p[1][1]) < (p[2][1] + p[3][1]) ? 1 : -1;
      g.beginPath(); trace(g, [p[0], p[1], b, a]); g.fillStyle = shade(building.c, 16 * lit); g.fill();
      g.beginPath(); trace(g, [a, b, p[2], p[3]]); g.fillStyle = shade(building.c, -20 * lit); g.fill();
      if (px > 4) {
        g.strokeStyle = '#00000018'; g.lineWidth = .12; g.beginPath();
        const n = Math.floor(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) / .9);
        for (let i = 1; i < n; i++) { const t = i / n; g.moveTo(p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t); g.lineTo(p[3][0] + (p[2][0] - p[3][0]) * t, p[3][1] + (p[2][1] - p[3][1]) * t); }
        g.stroke();
      }
      g.strokeStyle = shade(building.c, 48); g.lineWidth = .35; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
      if (building.k === 'dum') {
        const x = a[0] + (b[0] - a[0]) * .3, y = a[1] + (b[1] - a[1]) * .3;
        g.fillStyle = '#5a3a30'; g.fillRect(x - .5, y - .5, 1, 1);
      }
    });
  }
  if (style !== 'cadastral') model.trees.forEach(([x, y, r], index) => add([[x, y]], r * 2.4, g => {
    if (!aerial) { g.fillStyle = '#a9c98a'; g.beginPath(); g.arc(x, y, r * .55, 0, 7); g.fill(); return; }
    const tone = (index * 53) % 27 - 13;
    g.fillStyle = '#15200f4d'; g.beginPath(); g.arc(x + r * .7, y + r * .6, r, 0, 7); g.fill();
    g.fillStyle = shade('#4f7434', tone); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = shade('#6d9444', tone); g.beginPath(); g.arc(x - r * .25, y - r * .28, r * .6, 0, 7); g.fill();
  }));
  // Popisky ulic, čísla domů a název obce
  const text = (g, px, value, x, y, sizePx, angle = 0, weight = 600) => {
    g.save(); g.translate(x, y); g.rotate(angle); g.scale(1 / px, 1 / px);
    g.font = weight + ' ' + sizePx + 'px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = look.halo; g.strokeText(value, 0, 0);
    g.fillStyle = look.text; g.fillText(value, 0, 0); g.restore();
  };
  for (const road of model.roads) for (const share of road.p.length > 60 ? [.3, .62] : [.45]) {
    const at = Math.round((road.p.length - 1) * share), [x, y] = road.p[at], [x2, y2] = road.p[Math.min(at + 2, road.p.length - 1)];
    let angle = Math.atan2(y2 - y, x2 - x);
    if (angle > Math.PI / 2) angle -= Math.PI; if (angle < -Math.PI / 2) angle += Math.PI;
    add([[x, y]], 70, (g, px) => text(g, px, road.n, x, y, 12.5, angle), 17);
  }
  add([[700, 400]], 260, (g, px) => { if (px < 1.4) text(g, px, 'Geobossov', 700, 400, 20, 0, 800); });
  if (!aerial) for (const {p, n} of model.buildings) if (n) {
    const x = (p[0][0] + p[2][0]) / 2, y = (p[0][1] + p[2][1]) / 2;
    if (topo) add([[x, y]], 8, (g, px) => text(g, px, String(n), x, y, 11), 19);
  }

  const Layer = L.GridLayer.extend({
    createTile(coords) {
      const tile = document.createElement('canvas'), ratio = Math.min(2, devicePixelRatio || 1), size = this.getTileSize().x;
      tile.width = tile.height = size * ratio;
      const g = tile.getContext('2d');
      const start = this._map.unproject(coords.scaleBy(this.getTileSize()), coords.z), end = this._map.unproject(coords.add([1, 1]).scaleBy(this.getTileSize()), coords.z);
      const x0 = (start.lng - origin[1]) * KX, y0 = (origin[0] - start.lat) * KY, x1 = (end.lng - origin[1]) * KX, y1 = (origin[0] - end.lat) * KY;
      const px = size / (x1 - x0), py = size / (y1 - y0), view = [x0, y0, x1, y1];
      g.fillStyle = look.ground; g.fillRect(0, 0, tile.width, tile.height);
      g.setTransform(px * ratio, 0, 0, py * ratio, -x0 * px * ratio, -y0 * py * ratio);
      for (const item of items) {
        const b = item.box;
        if (coords.z < item.from || b[0] > x1 || b[2] < x0 || b[1] > y1 || b[3] < y0) continue;
        item.draw(g, px, view);
      }
      return tile;
    }
  });
  const bounds = L.latLngBounds(toGeo([0, H]), toGeo([W, 0]));
  return new Layer({attribution: 'Smyšlená obec i sítě', minZoom: 15, maxZoom: 21, noWrap: true, keepBuffer: 1, bounds: bounds.pad(.5)});
};
