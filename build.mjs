// Sestaví statický web do složky public/ pro Vercel. Leaflet a fonty bere z node_modules.
import {buildSync} from 'esbuild';
import {cpSync, mkdirSync, readFileSync, rmSync} from 'node:fs';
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
buildSync({entryPoints: ['src/cloud.mjs'], bundle: true, minify: true, format: 'iife', target: 'es2022', outfile: `${out}/vendor/firebase/cloud.js`, legalComments: 'linked'});
console.log('GeoBoss sestaven do public/');
