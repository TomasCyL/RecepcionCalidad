import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const sw = readFileSync('sw.js', 'utf8');
const lista = [...sw.matchAll(/^\s+'([^']+)',$/gm)].map(m => m[1]).filter(a => a !== './');

test('todos los archivos de la caché existen', () => { for (const a of lista) assert.ok(existsSync(a), a); });
test('la caché incluye todos los módulos, estilos y la librería de sesión', () => {
  const esperados = ['index.html', 'config.js', 'manifest.webmanifest', 'vendor/msal-browser.min.js',
    ...['css', 'src/domain', 'src/data', 'src/ui'].flatMap(d => readdirSync(d).map(f => `${d}/${f}`))];
  for (const a of esperados) assert.ok(lista.includes(a), `falta ${a}`);
});
test('la versión de la caché coincide con la de la app', async () => {
  const { CONFIG } = await import('../config.js');
  assert.equal(sw.match(/const VERSION = '([^']+)'/)[1], CONFIG.appVersion);
});
test('no intercepta SharePoint ni el inicio de sesión', () => assert.match(sw, /url\.origin !== self\.location\.origin\) return/));
