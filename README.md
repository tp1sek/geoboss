# GeoBoss 0.1.103

Statické demo mapové evidence inženýrských sítí: úvodní stránka, mapová aplikace, ukázková evidence a procesní mapa. Nepotřebuje build ani server, stačí statický hosting.

## Spuštění na počítači

Otevři složku projektu v terminálu a spusť:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Úvodní stránka je na http://127.0.0.1:8080/, aplikace na http://127.0.0.1:8080/mapa.html. Pro nasazení na testovací server nastav tuto složku jako kořen statického webu. Cesty začínají `/`, takže web musí běžet v kořeni domény, ne v podsložce.

## Struktura

```
index.html            úvodní stránka (landing)
mapa.html             mapová aplikace
evidence.html         ukázková evidence tras (statický seznam)
procesni-mapa.html    procesní mapa pro vývoj (noindex)
landing.html          jen přesměrování na / kvůli starým odkazům

css/                  styly: landing, mapa, evidence, fonts, dev-tools
js/
  pilot-config.js     demo účty (zákazník ELPE, Bácovice, geodet)
  mapa-app.js         mapa, vyhledávání, trasy, import CSV, přílohy, evidence
  mapa-account.js     demo přihlášení a profil
  landing.js          poptávkový formulář (mailto)
  evidence.js         hledání v ukázkové evidenci
  dev-tools.js        vývojářský režim (výrobní čísla)
data/elpe-routes.js   data zakázek (trasy a značky z výkresů)
img/                  obrázky a ikony
fonts/                DM Sans a DM Mono (lokálně, bez Google Fonts)
vendor/leaflet/       Leaflet 1.9.4 (lokálně, bez CDN)
dokumentace/          procesní mapa jako obrázek
```

## Demo účty

- Bez přihlášení je aplikace v roli **zákazník** (ELPE). Zakázku, na kterou se mapa přiblíží, určuje `?areal=jihlava` nebo `?areal=bacovice`.
- **Geodet** (přidávání, úpravy a mazání tras, import CSV): v dialogu Přihlásit se vyber „Geodet“, nebo otevři `/mapa.html?ucet=geodet`. Odhlášení vrátí roli zákazníka.
- Přihlášení je jen simulace. Trasy, profil a přílohy se ukládají do úložiště prohlížeče (localStorage a IndexedDB).

## Vývojářský režim

Otevři libovolnou stránku s `?dev=1`. Prohlížeč si to zapamatuje a zobrazí tlačítko Výrobní čísla a odkazy na procesní mapu a historii verzí. Vypnutí: `?dev=0`.

## Aktualizace dat

Nová data stačí nahrát do `data/elpe-routes.js`. Aplikace si spočítá otisk dat a při změně nahradí starou kopii v prohlížeči. Trasy, které uživatel sám vytvořil, zůstanou zachované. Úpravy dodaných tras se při aktualizaci dat přepíšou.

## Externí služby

Mapové podklady, hranice, vyhledávání adres a názvy obcí poskytuje ČÚZK (RÚIAN, ZTM, ortofoto, katastr). Vyhledávání firem používá ARES. Bez internetu se mapa načte, ale bez podkladů. Poptávkový formulář otevírá poštovní aplikaci.

## Nasazení (Vercel + GitHub)

Projekt na Vercelu je napojený na GitHub. Každý push do větve `main` se nasadí na produkci, push do jiné větve vytvoří náhled. Vercel spouští `npm install` a `npm run build`. Build složí web do složky `public/` a Leaflet a fonty vezme z npm.

## Mapa aplikace

Stránka `mapa-aplikace.html` popisuje ovládání aplikace. Při každé změně ovládání (nové tlačítko, panel, okno nebo postup) ji aktualizujte spolu s verzí.

## Databáze (Firebase)

Projekt `geoboss-ab95c`: Authentication (e-mail a heslo) a Firestore ve Frankfurtu. Kód je v `src/cloud.mjs`, sestaví se do `vendor/firebase/cloud.js` a načítá se jen při přihlášení. Pravidla přístupu jsou ve `firebase/firestore.rules`; po změně se musí publikovat v konzoli (Firestore → Rules).

Účet zakládá jen správce:

1. Authentication → Users → Add user (e-mail a heslo).
2. Firestore → kolekce `users` → dokument s ID = User UID a poli `name` (text), `role` (`geodet` nebo `zakaznik`) a `projects` (pole ID zakázek: `firma`, `jihlava`, `bacovice`; u geodeta prázdné).

V databázi jsou poznámky k parcelám a jejich fotky (zmenšené do 700 kB). Trasy a jejich fotky zatím ne.
