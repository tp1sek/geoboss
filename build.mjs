// Sestaví statický web do složky public/ pro Vercel. Leaflet a fonty bere z node_modules.
import {buildSync} from 'esbuild';
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
const out = 'public';
rmSync(out, {recursive: true, force: true});
mkdirSync(out);
for (const item of ['index.html','landing.html','mapa.html','evidence.html','procesni-mapa.html','mapa-aplikace.html','css','js','img','data','dokumentace','favicon.ico','apple-touch-icon.png','site.webmanifest']) {
  try { cpSync(item, `${out}/${item}`, {recursive: true}); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
const leaflet = 'node_modules/leaflet/dist';
mkdirSync(`${out}/vendor/leaflet`, {recursive: true});
for (const file of ['leaflet.js','leaflet.css']) cpSync(`${leaflet}/${file}`, `${out}/vendor/leaflet/${file}`);
cpSync(`${leaflet}/images`, `${out}/vendor/leaflet/images`, {recursive: true});
mkdirSync(`${out}/fonts`, {recursive: true});
for (const [, name] of readFileSync('css/fonts.css', 'utf8').matchAll(/\/fonts\/([\w-]+\.woff2)/g)) {
  const pkg = name.startsWith('inter') ? '@fontsource-variable/inter' : name.startsWith('dm-mono') ? '@fontsource/dm-mono' : '@fontsource/dm-sans';
  cpSync(`node_modules/${pkg}/files/${name}`, `${out}/fonts/${name}`);
}
buildSync({entryPoints: ['src/trial.mjs'], bundle: true, minify: true, format: 'iife', target: 'es2022', outfile: `${out}/vendor/firebase/trial.js`, legalComments: 'linked'});
// Ukázka se smyšlenou obcí Geobossov: stejná aplikace, jen s jinými daty a kreslenou mapou.
const swap = (page, from, to) => { if (!page.includes(from)) throw Error('Ukázka: chybí ' + from); return page.replace(from, () => to); };
let demo = readFileSync('mapa.html', 'utf8');
demo = swap(demo, '<html', '<html data-ukazka="geobossov"');
demo = demo.replace(/<title>[^<]*<\/title>/, '<title>Ukázka: Geobossov | GeoBoss</title>').replace(/<link rel="canonical"[^>]*>/, '');
demo = swap(demo, '<script src="/data/elpe-routes.js"></script>', '<script src="/data/geobossov.js"></script>');
demo = swap(demo, '<script src="/js/mapa-app.js"></script>', '<script src="/js/geobossov-mapa.js"></script>\n<script src="/js/mapa-app.js"></script>');
demo = swap(demo, '<div class="trial-bar"', '<div class="demo-bar"><strong>Ukázka</strong><span>: smyšlená obec Geobossov</span></div>\n<div class="trial-bar"');
writeFileSync(`${out}/geobossov.html`, demo);
console.log('GeoBoss sestaven do public/');
