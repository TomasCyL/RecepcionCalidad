import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESQUEMA, listasFaltantes, definicionLista } from '../src/data/listas.js';
import { aFilas } from '../src/data/mapeo.js';
import { regCereza } from './fixtures.js';

test('son trece listas', () => assert.equal(Object.keys(ESQUEMA).length, 13));
test('listasFaltantes', () => assert.deepEqual(listasFaltantes(Object.keys(ESQUEMA).slice(1)), [Object.keys(ESQUEMA)[0]]));
test('listasFaltantes sin distinguir mayúsculas', () => assert.deepEqual(listasFaltantes(Object.keys(ESQUEMA).map(n => n.toUpperCase())), []));
test('el esquema no incluye listas existentes', () => {
  assert.ok(!('Recepción_CP26' in ESQUEMA)); assert.ok(!('Control proceso cerezas' in ESQUEMA));
});
test('toda columna que escribe el mapeo existe en el esquema', () => {
  const f = aFilas(regCereza());
  const cols = lista => new Set(['Title', ...ESQUEMA[lista].map(c => c.nombre)]);
  for (const k of Object.keys(f.cabecera)) assert.ok(cols('Recepciones').has(k), `Recepciones.${k}`);
  for (const k of Object.keys(f.calibres[0])) assert.ok(cols('Recepciones_Calibres').has(k), k);
  for (const k of Object.keys(f.colores[0])) assert.ok(cols('Recepciones_Color').has(k), k);
  for (const k of Object.keys(f.defectos[0])) assert.ok(cols('Recepciones_Defectos').has(k), k);
  for (const k of Object.keys(f.lecturas[0])) assert.ok(cols('Recepciones_Lecturas').has(k), k);
});
test('definición de lista para Graph', () => {
  const d = definicionLista('Recepciones_Calibres');
  assert.equal(d.displayName, 'Recepciones_Calibres'); assert.equal(d.list.template, 'genericList');
  assert.deepEqual(d.columns.find(c => c.name === 'Frutos'), { name: 'Frutos', number: {} });
  assert.deepEqual(d.columns.find(c => c.name === 'IdLocal'), { name: 'IdLocal', text: {}, indexed: true });
});
test('la lista de parámetros usa un nombre propio para no chocar con la lista Parametros que ya existe en el sitio', () => {
  assert.ok('RC_Parametros' in ESQUEMA); assert.ok(!('Parametros' in ESQUEMA));
});
