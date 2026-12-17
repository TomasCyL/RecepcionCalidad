// Las pantallas no tienen pruebas unitarias: al menos, que ningún módulo quede con un error de sintaxis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

test('todos los módulos de la app pasan la revisión de sintaxis', () => {
  const archivos = ['sw.js', 'config.js', ...['src/ui', 'src/domain', 'src/data'].flatMap(d => readdirSync(d).filter(a => a.endsWith('.js')).map(a => `${d}/${a}`))];
  for (const a of archivos) assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', a], { stdio: 'pipe' }), `error de sintaxis en ${a}`);
});
