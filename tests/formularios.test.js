import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMULARIOS } from '../src/domain/formularios.js';

test('calibres de cereza', () => assert.deepEqual(FORMULARIOS.CEREZA.calibres, ['PC', 'L', 'XL', 'J', '2J', '3J', '4J', '5J', '6J']));
test('calibres de carozo', () => assert.deepEqual(FORMULARIOS.CAROZO.calibres,
  ['28', '32', '36', '40', '44', '48', '52', '56', '60', '66', '72', '78', '84', '88', '98', '108', 'PC', 'SC']));
test('colores', () => {
  assert.deepEqual(FORMULARIOS.CEREZA.colores, ['Rojo (2)', 'Rojo caoba (3 - 3,3)', 'Caoba (3,5)', 'Caoba (3,8)', 'Caoba oscuro (4)', 'Negro (5)']);
  assert.deepEqual(FORMULARIOS.CAROZO.colores, ['0 a 30 %', '30 a 50 %', '50 a 75 %', '75 a 100 %']);
});
test('secciones obligatorias', () => {
  const ob = f => f.secciones.filter(s => s.obligatoria).map(s => s.id);
  assert.deepEqual(ob(FORMULARIOS.CEREZA), ['cabecera', 'calibres', 'color', 'cierre']);
  assert.deepEqual(ob(FORMULARIOS.CAROZO), ['cabecera', 'calibres', 'color', 'controles', 'cierre']);
});
test('carozo no tiene transporte', () => assert.ok(!FORMULARIOS.CAROZO.secciones.some(s => s.id === 'transporte')));
test('cereza tiene transporte plegable', () => assert.equal(FORMULARIOS.CEREZA.secciones.find(s => s.id === 'transporte').obligatoria, false));
test('códigos y versiones de formulario', () => {
  assert.equal(FORMULARIOS.CEREZA.codigo, 'CCA-RLR-001'); assert.equal(FORMULARIOS.CEREZA.version, '7');
  assert.equal(FORMULARIOS.CAROZO.codigo, 'CCA-RLR-020'); assert.equal(FORMULARIOS.CAROZO.version, '3');
  assert.equal(FORMULARIOS.CAROZO.codigoPresiones, 'CCA-RLR-068'); assert.equal(FORMULARIOS.CAROZO.versionPresiones, '2');
});
test('sin defectos semilla repetidos por tipo', () => {
  for (const f of Object.values(FORMULARIOS)) {
    const claves = f.defectosSemilla.map(d => `${d.tipo}|${d.nombre.toLowerCase()}`);
    assert.equal(new Set(claves).size, claves.length);
  }
});
test('defectos semilla clave existen', () => {
  const tiene = (f, tipo, nombre) => f.defectosSemilla.some(d => d.tipo === tipo && d.nombre === nombre);
  assert.ok(tiene(FORMULARIOS.CEREZA, 'CALIDAD', 'Sin pedicelo'));
  assert.ok(tiene(FORMULARIOS.CEREZA, 'CONDICION', 'Partidura apical'));
  assert.ok(tiene(FORMULARIOS.CAROZO, 'CONDICION', 'Punta blanda'));
  assert.ok(tiene(FORMULARIOS.CAROZO, 'CALIDAD', 'Color de fondo verde'));
});
test('cereza no tiene sección de controles; carozo conserva la de polilla', () => {
  assert.ok(!FORMULARIOS.CEREZA.secciones.some(s => s.id === 'controles'));
  assert.ok(FORMULARIOS.CAROZO.secciones.some(s => s.id === 'controles'));
});
test('la velocidad de proceso se elige entre LENTO, NORMAL y RAPIDO', async () => {
  const { VELOCIDADES_PROCESO } = await import('../src/domain/formularios.js');
  assert.deepEqual(VELOCIDADES_PROCESO, ['LENTO', 'NORMAL', 'RAPIDO']);
});
