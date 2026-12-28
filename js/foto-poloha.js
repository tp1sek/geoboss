// Poloha fotek na trase: čtení GPS z fotky (EXIF) a přichycení bodu na čáru trasy.
window.geoBossPhotoPlace = (() => {
  // Vrátí [šířka, délka] uloženou ve fotce JPEG, nebo null.
  const readGps = async file => {
    try {
      const view = new DataView(await file.slice(0, 262144).arrayBuffer());
      if (view.getUint16(0) !== 0xFFD8) return null;
      let offset = 2;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset), size = view.getUint16(offset + 2);
        if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) return null;
        if (marker === 0xFFE1 && view.getUint32(offset + 4) === 0x45786966) return fromTiff(view, offset + 10);
        offset += 2 + size;
      }
    } catch {}
    return null;
  };
  const fromTiff = (view, start) => {
    const little = view.getUint16(start) === 0x4949;
    const u16 = at => view.getUint16(start + at, little), u32 = at => view.getUint32(start + at, little);
    const entries = at => {
      const found = new Map();
      for (let index = 0, count = u16(at); index < count; index++) found.set(u16(at + 2 + index * 12), at + 2 + index * 12);
      return found;
    };
    const pointer = entries(u32(4)).get(0x8825);
    if (pointer === undefined) return null;
    const gps = entries(u32(pointer + 8));
    if (![1, 2, 3, 4].every(tag => gps.has(tag))) return null;
    const degrees = tag => {
      const at = u32(gps.get(tag) + 8);
      const part = index => u32(at + index * 8) / (u32(at + index * 8 + 4) || 1);
      return part(0) + part(1) / 60 + part(2) / 3600;
    };
    const letter = tag => String.fromCharCode(view.getUint8(start + gps.get(tag) + 8));
    const lat = degrees(2) * (letter(1) === 'S' ? -1 : 1), lon = degrees(4) * (letter(3) === 'W' ? -1 : 1);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? [lat, lon] : null;
  };

  // Výpočty v metrech na malém území (rovinná náhrada kolem začátku trasy).
  const plane = points => {
    const [lat0, lon0] = points[0], ky = 111195, kx = ky * Math.cos(lat0 * Math.PI / 180);
    return {to: ([lat, lon]) => [(lon - lon0) * kx, (lat - lat0) * ky], from: ([x, y]) => [lat0 + y / ky, lon0 + x / kx]};
  };
  // Nejbližší místo trasy: souřadnice, metry od začátku a vzdálenost od zadaného bodu.
  const snap = (points, target) => {
    const {to, from} = plane(points), [px, py] = to(target);
    let best = null, walked = 0;
    for (let index = 1; index < points.length; index++) {
      const [ax, ay] = to(points[index - 1]), [bx, by] = to(points[index]);
      const dx = bx - ax, dy = by - ay, length = Math.hypot(dx, dy);
      const share = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (length * length))) : 0;
      const x = ax + dx * share, y = ay + dy * share, distance = Math.hypot(px - x, py - y);
      if (!best || distance < best.distance) best = {point: from([x, y]), metres: walked + length * share, distance};
      walked += length;
    }
    return best;
  };
  const length = points => {
    const {to} = plane(points);
    return points.slice(1).reduce((sum, point, index) => {
      const [ax, ay] = to(points[index]), [bx, by] = to(point);
      return sum + Math.hypot(bx - ax, by - ay);
    }, 0);
  };
  // Bod v dané vzdálenosti od začátku trasy.
  const at = (points, metres) => {
    const {to, from} = plane(points);
    let left = Math.max(0, metres);
    for (let index = 1; index < points.length; index++) {
      const [ax, ay] = to(points[index - 1]), [bx, by] = to(points[index]);
      const size = Math.hypot(bx - ax, by - ay);
      if (left <= size && size) return from([ax + (bx - ax) * left / size, ay + (by - ay) * left / size]);
      left -= size;
    }
    return points.at(-1);
  };
  return {readGps, snap, length, at};
})();
