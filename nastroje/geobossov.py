"""Vygeneruje smyšlenou obec Geobossov pro ukázku: data/geobossov.js.
Spuštění: pip install shapely && python3 nastroje/geobossov.py
Vše je v metrech (x doprava, y dolů), na konci se převede na zeměpisné souřadnice. Souřadnice nic neznamenají."""
import json, math, random
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union, split

random.seed(2026)
LAT0, LON0 = 49.505, 15.405
KY = 111195.0
KX = KY * math.cos(math.radians(LAT0))
W, H = 1500, 1040
geo = lambda p: [round(LAT0 - p[1] / KY, 8), round(LON0 + p[0] / KX, 8)]
r1 = lambda pts: [[round(x, 1), round(y, 1)] for x, y in pts]

def smooth(points, step=8):
    out, p = [], [points[0]] + points + [points[-1]]
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        n = max(2, int(math.dist(b, c) / step))
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t
                                    + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return LineString(out + [points[-1]])

STREETS = {
    'Hlavní': (7, [(-20, 610), (180, 590), (380, 545), (560, 520), (700, 512), (860, 528), (1040, 505), (1250, 470), (1520, 455)]),
    'Kostelní': (5.5, [(700, 512), (706, 420), (740, 310), (790, 200), (840, 60), (850, -20)]),
    'Školní': (5.5, [(640, 515), (622, 620), (650, 740), (700, 860), (715, 1060)]),
    'Geodetická': (5, [(380, 545), (372, 440), (420, 335), (540, 290), (740, 310)]),
    'Kabelová': (5, [(1040, 505), (1050, 400), (1000, 290), (900, 235), (790, 200)]),
    'Trubní': (5, [(650, 740), (780, 722), (900, 690), (960, 610), (985, 512)]),
    'K Rybníku': (4.5, [(372, 440), (270, 420), (165, 380)]),
}
streets = {n: (w, smooth(p)) for n, (w, p) in STREETS.items()}
extent = box(0, 0, W, H)
road_area = unary_union([l.buffer(w / 2) for w, l in streets.values()])
verge = unary_union([l.buffer(w / 2 + 2.4) for w, l in streets.values()])

def at(line, d, off=0.0):
    d = max(0.01, min(line.length - 0.01, d))
    a, b = line.interpolate(max(0, d - 1)), line.interpolate(min(line.length, d + 1))
    dx, dy = b.x - a.x, b.y - a.y
    n = math.hypot(dx, dy)
    p = line.interpolate(d)
    return p.x - dy / n * off, p.y + dx / n * off, math.atan2(dy, dx)

# Veřejná místa
square = Polygon([(655, 440), (702, 432), (775, 442), (782, 508), (700, 509), (652, 509)]).difference(road_area.buffer(.1))
pond = Polygon(smooth([(60, 330), (110, 285), (185, 300), (215, 345), (170, 362), (120, 400), (62, 385), (60, 330)], 5).coords).buffer(0)
stream = smooth([(150, 385), (200, 470), (225, 560), (300, 660), (450, 760), (560, 850), (610, 940), (630, 1060)], 8)
pitch = box(842, 760, 942, 824)
forest = Polygon(smooth([(-10, -10), (330, -10), (300, 90), (200, 150), (90, 190), (-10, 180), (-10, -10)], 12).coords).buffer(0)
forest2 = Polygon(smooth([(1240, 1050), (1290, 900), (1400, 830), (1510, 800), (1510, 1050), (1240, 1050)], 12).coords).buffer(0)

def rect(cx, cy, w, d, ang):
    c, s = math.cos(ang), math.sin(ang)
    return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]

ROOFS = ['#a5482f', '#b2573a', '#94402c', '#8a4a38', '#7d5b4b', '#6b6a6c', '#b86844', '#9b3d2b']
buildings, parcels, trees, drives = [], [], [], []
def build(cx, cy, w, d, ang, kind='dum', roof=None, number=None, h=4.5):
    buildings.append({'p': r1(rect(cx, cy, w, d, ang)), 'k': kind, 'c': roof or random.choice(ROOFS), 'n': number, 'h': h})

taken = [box(648, 428, 788, 512), pond.buffer(4), stream.buffer(4), pitch.buffer(4), box(1090, 560, 1300, 690), box(560, 600, 612, 700)]
# Významné stavby
build(735, 470, 26, 12, .05, 'kostel', '#7a3a2c', h=9)
build(752, 471, 8.5, 8.5, .05, 'vez', '#4f7f73', h=20)
build(672, 455, 24, 12, 0.1, 'urad', '#8d4030', 1, 8)
build(592, 645, 38, 14, 1.45, 'skola', '#8a4a38', 60, 9)
build(1130, 600, 58, 18, -.12, 'hala', '#8b9199', h=7)
build(1205, 590, 58, 18, -.12, 'hala', '#7f868f', h=7)
build(1165, 640, 34, 13, -.12, 'hala', '#9a5a44', h=6)
build(1250, 632, 13, 13, 0, 'silo', '#b9bec6', h=14)

number, parcel_no = 2, 40
house_parcels = []
def frontage(name, side, start, end):
    global number, parcel_no
    width, line = streets[name]
    d = start
    front = width / 2 + 2.4
    while d < end - 18:
        step = random.uniform(21, 30)
        for depth in (random.uniform(40, 52), 32):
            edges = [at(line, d + step * k / 4) + (0,) for k in range(5)]
            inner = [at(line, d + step * k / 4, side * front)[:2] for k in range(5)]
            outer = [at(line, d + step * k / 4, side * (front + depth))[:2] for k in range(5)]
            poly = Polygon(inner + outer[::-1])
            if poly.is_valid and poly.area > 380 and extent.contains(poly) and not any(poly.buffer(-.6).intersects(t) for t in taken) \
                    and poly.intersection(verge).area < 1:
                break
        else:
            d += 6
            continue
        taken.append(poly)
        w, dep = min(step - 7, random.uniform(10, 14)), random.uniform(8, 10)
        back = front + 5 + dep / 2 + random.uniform(0, 3)
        x, y, a = at(line, d + step / 2 + random.uniform(-1.5, 1.5), side * back)
        build(x, y, w, dep, a, number=number)
        gx, gy, _ = at(line, d + 3.2, side * (front + depth * .55))
        if random.random() < .75:
            build(gx, gy, 4.5, random.uniform(5, 8), a, 'kulna', random.choice(['#7d5b4b', '#8b8d90', '#94402c']), h=2.6)
        e, f = at(line, d + 2.6, side * width / 2)[:2], at(line, d + 2.6, side * (front + 14))[:2]
        drives.append(r1([e, f]))
        parcels.append({'id': 900000 + parcel_no, 'n': f'{parcel_no}/1' if parcel_no % 3 == 0 else str(parcel_no), 'poly': poly, 'k': 'dum', 'street': name, 'cp': number})
        house_parcels.append((name, side, d + step / 2, number, (x, y), front))
        for _ in range(random.randint(1, 4)):
            tx, ty, _a = at(line, d + random.uniform(3, step - 3), side * (front + random.uniform(depth * .5, depth - 3)))
            trees.append((tx, ty, random.uniform(1.6, 3.4)))
        number += 1
        parcel_no += 1
        d += step

frontage('Hlavní', -1, 215, 640); frontage('Hlavní', 1, 215, 640)
frontage('Hlavní', -1, 815, 1180); frontage('Hlavní', 1, 760, 1130)
frontage('Kostelní', 1, 78, 400); frontage('Kostelní', -1, 78, 400)
frontage('Školní', 1, 14, 380); frontage('Školní', -1, 14, 380)
frontage('Geodetická', 1, 12, 470); frontage('Geodetická', -1, 12, 470)
frontage('Kabelová', -1, 14, 400); frontage('Kabelová', 1, 14, 400)
frontage('Trubní', 1, 14, 400); frontage('Trubní', -1, 14, 400)
frontage('K Rybníku', -1, 12, 190); frontage('K Rybníku', 1, 12, 190)

def add_parcel(poly, kind, label=None):
    global parcel_no
    if poly.geom_type != 'Polygon':
        for part in getattr(poly, 'geoms', []):
            if part.geom_type == 'Polygon' and part.area > 300: add_parcel(part, kind)
        return None
    parcels.append({'id': 900000 + parcel_no, 'n': str(parcel_no), 'poly': poly, 'k': kind, 'label': label})
    parcel_no += 1
    return parcels[-1]

church = box(717, 455, 763, 486)
squares = [g for g in square.difference(verge).geoms if g.area > 200]
for g in squares: add_parcel(g.difference(church), 'namesti')
p_church = add_parcel(church, 'kostel')
p_pond = add_parcel(pond.buffer(5).difference(verge), 'rybnik')
p_pitch = add_parcel(pitch.buffer(5), 'hriste')
p_farm = add_parcel(box(1090, 560, 1300, 690), 'dvur')
p_school = add_parcel(box(560, 600, 612, 700).difference(verge), 'skola')

# Pole, louky a lesy kolem obce
rest = extent.difference(unary_union([verge, stream.buffer(3)] + [p['poly'].buffer(.2) for p in parcels]))
cuts = [[(-50, 235), (420, 270), (760, 60)], [(560, -50), (585, 300)], [(1100, -50), (1130, 480)], [(1130, 250), (1600, 200)],
        [(-50, 800), (330, 700)], [(330, 1100), (360, 680)], [(760, 1100), (800, 730)], [(1010, 1100), (1010, 560)], [(1010, 790), (1600, 740)], [(1320, 1100), (1330, 450)]]
pieces = [rest]
for cut in cuts:
    line, nxt = LineString(cut), []
    for piece in pieces:
        for g in (piece.geoms if hasattr(piece, 'geoms') else [piece]):
            try: nxt += list(split(g, line).geoms)
            except Exception: nxt.append(g)
    pieces = nxt
fields = []
COLORS = ['#b5a65f', '#8f9f4d', '#a89a55', '#7f9648', '#c0b06c', '#94a653', '#9c8b52', '#86a04f']
for g in pieces:
    g = g.simplify(.6)
    if g.geom_type != 'Polygon' or g.area < 250: continue
    big = g.area > 9000
    core = g.representative_point()
    wood = forest.contains(core) or forest2.contains(core)
    kind = 'pole' if big and not wood else 'louka'
    fields.append({'p': r1(g.exterior.coords), 'h': [r1(i.coords) for i in g.interiors], 'c': random.choice(COLORS) if kind == 'pole' else '#7c9a51',
                   'k': kind, 'a': round(random.uniform(0, 3.1), 2)})
    if big or g.area > 900: add_parcel(g, kind)

def scatter(area, gap, lo, hi, tries=6000):
    x0, y0, x1, y1 = area.bounds
    pts = []
    for _ in range(tries):
        x, y = random.uniform(x0, x1), random.uniform(y0, y1)
        if area.contains(Point(x, y)) and all((x - a) ** 2 + (y - b) ** 2 > gap * gap for a, b, _r in pts[-400:]): pts.append((x, y, random.uniform(lo, hi)))
    return pts
trees += scatter(forest.intersection(extent), 6.2, 3, 5) + scatter(forest2.intersection(extent), 6.2, 3, 5)
occupied = unary_union([Polygon(b['p']) for b in buildings]).buffer(1.5).union(verge).union(pond)
trees += [t for t in scatter(stream.buffer(11).difference(stream.buffer(3)), 9, 2, 4, 900)]
trees += [t for t in scatter(pond.buffer(14).difference(pond.buffer(3)), 8, 2.4, 4.4, 700)]
trees += [(x, y, 2.6) for x in range(1150, 1300, 11) for y in range(735, 800, 11)]            # sad
trees += [(662 + 11 * i, 501 - .4 * i, 2.5) for i in range(3)] + [(765, 455, 3.2), (770, 480, 3)]  # lípy na návsi
d = 60
while d < 1500:  # alej podél silnice
    for s in (-1, 1):
        if d < 200 or d > 1200: trees.append((*at(streets['Hlavní'][1], d, s * 7.5)[:2], 2.8))
    d += 17
trees = [t for t in trees if not occupied.contains(Point(t[0], t[1])) and extent.contains(Point(t[0], t[1]))]

# ===== Sítě =====
routes = []
def off(name, o, a=0.0, b=None, step=14):
    line = streets[name][1]
    b = line.length if b is None else b
    n = max(2, int(abs(b - a) / step))
    return [at(line, a + (b - a) * k / n, o)[:2] for k in range(n + 1)]
def depth(base, count, spread=.12):
    return [round(base + random.uniform(-spread, spread), 2) for _ in range(count)]
def route(project, kind, label, street, company, pts, base, note, **more):
    clean = [pts[0]] + [q for p, q in zip(pts, pts[1:]) if math.dist(p, q) > .5]
    routes.append({'project': project, 'type': kind, 'label': label, 'street': street, 'city': 'Geobossov', 'company': company,
                   'points': [geo(p) for p in clean], 'depths': depth(base, len(clean)) if base else [None] * len(clean), 'note': note, **more})
    return clean
VODA, PLYN, ELE, OPT, OBEC = 'Vodárna Geobossov', 'Plynárna Geobossov', 'Elektra Geobossov', 'Světlovod Geobossov', 'Obec Geobossov'
ends = {'Hlavní': (205, 1200), 'Kostelní': (0, 395), 'Školní': (0, 375), 'Geodetická': (0, None), 'Kabelová': (0, None), 'Trubní': (0, None), 'K Rybníku': (0, 195)}
VN = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
WATER = ['Litina DN 150, po rekonstrukci v roce 2021.', 'PE 100 DN 90. Šoupě je pod poklopem u náměstí.', 'PVC DN 100 z roku 1996.', 'PE 100 DN 90, uloženo s vyhledávacím vodičem.', 'PE 100 DN 90 z roku 2018.', 'PVC DN 100. V místě křížení s plynem je potrubí v chráničce.', 'PE 100 DN 63, konec řadu s hydrantem u rybníka.']
lines = {}
JOIN = {'Kostelní': ('Hlavní', None), 'Školní': ('Hlavní', None), 'Geodetická': ('Hlavní', 'Kostelní'), 'Kabelová': ('Hlavní', 'Kostelní'), 'Trubní': ('Školní', 'Hlavní'), 'K Rybníku': ('Geodetická', None)}
def joined(key, name, pts):
    # Konce vedlejších ulic se napojí na stejnou síť v ulici, do které ústí.
    for at_end, parent in enumerate(JOIN.get(name, (None, None))):
        if not parent or (key, parent) not in lines: continue
        main = LineString(lines[key, parent]); own = streets[name][0] / 2 + 6
        while len(pts) > 3 and main.distance(Point(pts[-1 if at_end else 0])) < own: pts = pts[:-1] if at_end else pts[1:]
        q = main.interpolate(main.project(Point(pts[-1 if at_end else 0])))
        pts = pts + [(q.x, q.y)] if at_end else [(q.x, q.y)] + pts
    return pts
for i, (name, (a, b)) in enumerate(ends.items()):
    w = streets[name][0]
    lines['v', name] = route('voda', 'Vodovod', f'Vodovodní řad {VN[i]}', name, VODA, joined('v', name, off(name, w / 2 + .9, a, b)), 1.5, WATER[i])
    lines['k', name] = route('voda', 'Kanalizace', f'Stoka {VN[i]}', name, VODA, joined('k', name, off(name, .6, a, b)), 2.3, ['Kamenina DN 300, spád 12 ‰.', 'PVC DN 250, spád 9 ‰.', 'PVC DN 300, odtok k čistírně.'][i % 3])
    if name != 'K Rybníku':
        lines['p', name] = route('energie', 'Plyn', f'Plynovod STL {VN[i]}', name, PLYN, joined('p', name, off(name, -(w / 2 + .9), a, b)), 1.0, 'PE 100 DN 63, tlak do 4 bar. Nad potrubím je žlutá výstražná fólie.')
    lines['e', name] = route('energie', 'Elektro', f'Kabel NN {i + 1}', name, ELE, joined('e', name, off(name, w / 2 + 2, a, b)), .7, 'AYKY 3×120+70 v pískovém loži, krytý červenou fólií.')
for name in ('Hlavní', 'Kostelní', 'Školní', 'Kabelová'):
    a, b = ends[name]; w = streets[name][0]
    lines['o', name] = route('obec', 'Optika', f'Optická trasa {name}', name, OPT, joined('o', name, off(name, -(w / 2 + 2), a, b)), .6, 'HDPE 40/33, dvě trubky (oranžová a modrá), jedna je rezervní.')
# Vodojem, čistírna, trafostanice
build(1010, 150, 11, 11, 0, 'silo', '#c3cad4', h=6)
build(560, 905, 22, 13, .5, 'hala', '#6d8f86', h=5)
build(1100, 570, 5, 4, .1, 'trafo', '#5c6470', h=4)
kab = streets['Kabelová'][1]; near = kab.project(Point(1000, 290))
route('voda', 'Vodovod', 'Přívod z vodojemu', 'Kabelová', VODA, [(1010, 156), (1016, 200), (1012, 250), at(kab, near, 3.4)[:2]], 1.7, 'Litina DN 200 z vodojemu 150 m³ nad obcí.')
sk = streets['Školní'][1]; q = sk.project(Point(690, 840))
route('voda', 'Kanalizace', 'Odtok na čistírnu', 'Školní', VODA, [at(sk, q, .6)[:2], (640, 868), (590, 890), (570, 902)], 2.8, 'Hlavní přítok na čistírnu odpadních vod, DN 400.')
vtl = [(1500, 330), (1380, 345), (1230, 360), (1120, 400), (1066, 420), (1053, 421)]
route('energie', 'Plyn', 'Přívod plynu do obce', 'Kabelová', PLYN, vtl, 1.2, 'Ocel DN 150. Výkop v ochranném pásmu je potřeba předem ohlásit.')
zone = LineString(vtl).buffer(4, cap_style=2)
part = [geo(p) for p in zone.exterior.coords]
routes.append({'project': 'energie', 'type': 'Pasmo', 'label': 'Ochranné pásmo plynovodu', 'street': 'Kabelová', 'city': 'Geobossov', 'company': PLYN,
               'shape': 'Polygon', 'points': part, 'parts': [part], 'depths': [None] * len(part), 'note': '4 m na každou stranu od potrubí.'})
hv = [(1500, 625), (1400, 590), (1310, 552), (1200, 549), (1108, 553), (1101, 568)]
route('energie', 'Elektro', 'Kabel VN k trafostanici', 'Hlavní', ELE, hv, 1.0, '22-AXEKVCEY 3×1×120. Pozor, vysoké napětí.')
for name, d in (('Hlavní', 420), ('Hlavní', 690), ('Kostelní', 150), ('Školní', 130), ('Geodetická', 200), ('Kabelová', 180), ('Trubní', 210)):
    w = streets[name][0]
    route('obec' if name in ('Hlavní', 'Kostelní') else 'energie', 'Chranicka', 'Chránička pod vozovkou', name, OBEC if name in ('Hlavní', 'Kostelní') else ELE,
          [at(streets[name][1], d, -(w / 2 + 2.6))[:2], at(streets[name][1], d, w / 2 + 2.6)[:2]], 1.1, 'AROT DN 110, připravená pro další kabely.', drawingDash='4 3')
# Přípojky v Geodetické ulici
for name, side, d, cp, house, front in house_parcels:
    if name == 'Geodetická':
        w, line = streets[name]
        route('voda', 'Vodovod', f'Přípojka k č. p. {cp}', name, VODA, [at(line, d, w / 2 + .9)[:2], at(line, d, side * front)[:2], (house[0] + 1, house[1])], 1.3, 'PE DN 32, vodoměrná šachta za plotem.')
# Lampy veřejného osvětlení
lamps, k = [], 1
for name in ('Hlavní', 'Kostelní', 'Školní', 'Geodetická', 'Kabelová'):
    a, b = ends[name]; w, line = streets[name]; b = b or line.length; d = a + 22
    while d < b - 8:
        x, y, _ = at(line, d, w / 2 + 1.7)
        lamps.append([round(x, 1), round(y, 1)])
        routes.append({'project': 'obec', 'type': 'Sloup', 'label': f'Lampa VO {k:02d}', 'street': name, 'city': 'Geobossov', 'company': OBEC, 'shape': 'Point',
                       'points': [geo((x, y))], 'depths': [None], 'note': random.choice(['LED 28 W, výška 6 m.', 'LED 28 W, výška 6 m. Vyměněno v roce 2024.', 'LED 42 W, výška 8 m.'])})
        k += 1; d += 58

# Fotky u tras (obrázky v img/geobossov)
def photo(label, *items):
    r = next(x for x in routes if x['label'] == label)
    r['attachments'] = [{'id': 'ukazka-' + f, 'name': n + '.webp', **({'point': r['points'][round((len(r['points']) - 1) * share)]} if share is not None else {})} for f, n, share in items]
cips = [r['label'] for r in routes if r['label'].startswith('Přípojka')]
photo('Vodovodní řad A', ('vykop-voda', 'Odkrytý řad před zásypem', .22), ('hydrant', 'Hydrant u návsi', .55), ('zamereni', 'Zaměření před zásypem', .8))
photo('Vodovodní řad B', ('soupe', 'Šoupě u kostela', .2))
photo(cips[1], ('vodomer', 'Vodoměrná šachta, stav 418 m³', 1))
photo('Stoka C', ('poklop', 'Revizní šachta Š3', .4))
photo('Kabel NN 1', ('vykop-elektro', 'Kabel s výstražnou fólií', .3), ('rozvadec', 'Rozpojovací skříň R2', .62))
photo('Kabel VN k trafostanici', ('trafostanice', 'Trafostanice TS 1', 1))
photo('Plynovod STL A', ('vykop-plyn', 'Svar před tlakovou zkouškou', .45))
photo('Přívod plynu do obce', ('plyn', 'Označník plynovodu', .45))
photo('Optická trasa Kostelní', ('optika', 'Pokládka trubek pro optiku', .5))
photo('Lampa VO 05', ('lampa', 'Nové LED svítidlo', None))
NOTES = {
    'Vodovodní řad A': 'Litina DN 150, rekonstrukce 2021. Před výkopem uzavřít šoupě u návsi a den předem informovat obyvatele Hlavní ulice.',
    'Vodovodní řad B': 'PE 100 DN 90. Šoupě u kostela se otevírá 12 otáčkami doleva, naposledy protočené v říjnu 2026.',
    cips[1]: 'PE DN 32. Vodoměrná šachta je 1 m za plotem, klíč má majitel domu.',
    'Stoka C': 'PVC DN 300. Šachta Š3 pročištěná v srpnu 2026, další kontrola na jaře 2027.',
    'Kabel NN 1': 'AYKY 3×120+70 v pískovém loži pod červenou fólií. Ve skříni R2 je volný jeden vývod.',
    'Kabel VN k trafostanici': '22 kV, pozor na vysoké napětí. Do vzdálenosti 1 m od kabelu kopat jen ručně.',
    'Plynovod STL A': 'PE 100 DN 63. Tlaková zkouška proběhla v pořádku 14. 5. 2026, protokol má plynárna.',
    'Přívod plynu do obce': 'Ocel DN 150. Trasu v poli ukazují žluté označníky, výkop v ochranném pásmu je nutné předem ohlásit.',
    'Optická trasa Kostelní': 'HDPE 40/33: v oranžové trubce je kabel, modrá je rezervní pro obecní kamery.',
    'Lampa VO 05': 'LED 28 W, výška 6 m. Vyměněno v září 2026 po bouřce, záruka do roku 2031.'}
for r in routes: r['note'] = NOTES.get(r['label'], r['note'])

def record(p, project, note, *photos):
    c = p['poly'].representative_point()
    return str(p['id']), {'number': p['n'], 'project': project, 'center': geo((c.x, c.y)), 'note': note, 'updatedAt': 1797840000000,
                          'attachments': [{'id': 'ukazka-' + f, 'name': n + '.webp'} for f, n in photos]}
by = {p['cp']: p for p in parcels if p.get('cp')}
some = [c for n, s, d, c, h, f in house_parcels if n == 'Geodetická']
notes = dict([record(p_church, 'obec', 'Kostel na návsi. Před každým výkopem se ozvat na obecní úřad.', ('kostel', 'Kostel na návsi')),
              record(p_pond, 'voda', 'Obecní rybník. Přístup s technikou jen od ulice K Rybníku.'),
              record(by[some[2]], 'voda', 'Majitel žádá zavolat den předem, na zahradě je pes.'),
              record(p_farm, 'energie', 'Zemědělský dvůr. Pod vjezdem vede kabel VN.')])

places = [{'text': 'Geobossov', 'type': 'Obec', 'point': geo((700, 520))}]
for n, (w, line) in streets.items():
    a, b = ends[n]; x, y, _ = at(line, (a + (b or line.length)) / 2)
    places.append({'text': f'{n}, Geobossov', 'type': 'Ulice', 'point': geo((x, y))})
for n, s, d, cp, h, f in house_parcels:
    places.append({'text': f'{n} {cp}, Geobossov', 'type': 'AdresniMisto', 'point': geo(h)})
notices = [
    {'id': 'g-vykop', 'kind': 'warning', 'time': 'dnes 7:12', 'title': 'Plánovaný výkop u vašich sítí', 'text': 'Hlavní ulice: stavební firma ohlásila výkop do 2 m od vodovodu. Doporučujeme objednat vytyčení.', 'action': {'label': 'Ukázat v mapě', 'project': 'voda'}},
    {'id': 'g-zamereni', 'kind': 'survey', 'time': 'včera 16:40', 'title': 'Nové zaměření', 'text': 'Geodet doplnil přípojky v Geodetické ulici.', 'action': {'label': 'Ukázat v mapě', 'project': 'voda'}},
    {'id': 'g-foto', 'kind': 'photo', 'time': 'včera 9:05', 'title': 'Nová fotka u trasy', 'text': 'K trafostanici TS 1 přibyla fotka z kontroly.', 'action': {'label': 'Ukázat v mapě', 'project': 'energie'}},
    {'id': 'g-hotovo', 'kind': 'done', 'time': '18. 12.', 'title': 'Vytyčení sítí potvrzeno', 'text': 'Vytyčení pro novou přípojku v Kabelové ulici je domluvené na 8:00.'}]
drawing = {
    'size': [W, H], 'origin': [LAT0, LON0], 'fields': fields, 'forest': [r1(f.intersection(extent).exterior.coords) for f in (forest, forest2)],
    'gardens': [r1(p['poly'].exterior.coords) for p in parcels if p['k'] == 'dum'], 'yards': [r1(p_farm['poly'].exterior.coords)],
    'pond': r1(pond.exterior.coords), 'stream': r1(stream.coords), 'pitch': r1(list(pitch.exterior.coords)[:4]), 'squares': [r1(g.exterior.coords) for g in squares],
    'roads': [{'n': n, 'w': w, 'p': r1(l.coords)} for n, (w, l) in streets.items()], 'drives': drives, 'buildings': buildings,
    'trees': [[round(a, 1), round(b, 1), round(c, 1)] for a, b, c in trees], 'lamps': lamps,
    'parcels': [{'n': p['n'], 'p': r1(p['poly'].exterior.coords)} for p in parcels]}
features = [{'type': 'Feature', 'properties': {'id': p['id'], 'cisloparcely': p['n']},
             'geometry': {'type': 'Polygon', 'coordinates': [[geo(c)[::-1] for c in ring.coords] for ring in [p['poly'].exterior, *p['poly'].interiors]]}} for p in parcels]
border = [geo(c)[::-1] for c in extent.buffer(-4).exterior.coords]
village = {'name': 'Geobossov', 'projects': [['voda', 'Vodovod a kanalizace'], ['energie', 'Elektřina a plyn'], ['obec', 'Osvětlení a optika']],
           'places': places, 'notices': notices, 'notes': notes, 'parcels': {'type': 'FeatureCollection', 'features': features},
           'border': {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {'nazev': 'Geobossov'}, 'geometry': {'type': 'Polygon', 'coordinates': [border]}}]},
           'drawing': drawing}
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':'))
target = Path(__file__).resolve().parent.parent / 'data' / 'geobossov.js'
target.write_text('// Smyšlená obec pro ukázku. Generuje nastroje/geobossov.py, ručně neupravovat.\nwindow.geoBossElpeRoutes = ' + dump(routes) + ';\nwindow.geoBossVillage = ' + dump(village) + ';\n', encoding='utf-8')
print('domů', number - 2, 'parcel', len(parcels), 'tras', len(routes), 'stromů', len(trees), 'polí', len(fields), 'kB', target.stat().st_size // 1024)
