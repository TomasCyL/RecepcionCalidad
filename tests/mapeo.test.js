import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aFilas, desdeFilas } from '../src/data/mapeo.js';
import { calcularNota, TABLA_SEMILLA } from '../src/domain/clasificacion.js';
import { regCereza, regCarozo } from './fixtures.js';

const sinIds = r => ({ ...r, defectos: r.defectos.map(({ id, ...d }) => d), sync: null });

test('ida y vuelta conserva el registro de cereza', () => {
  const r = regCereza(); r.nota = calcularNota(r, TABLA_SEMILLA); r.estado = 'ENVIADA';
  assert.deepEqual(sinIds(desdeFilas(aFilas(r))), sinIds(r));
});
test('ida y vuelta conserva el registro de carozo', () => {
  const r = regCarozo(); r.nota = calcularNota(r, TABLA_SEMILLA);
  assert.deepEqual(sinIds(desdeFilas(aFilas(r))), sinIds(r));
});
test('ida y vuelta con secciones marcadas no aplica', () => {
  const r = regCereza(); r.transporte = 'NO_APLICA'; r.lecturas = 'NO_APLICA';
  const v = desdeFilas(aFilas(r));
  assert.equal(v.transporte, 'NO_APLICA'); assert.equal(v.lecturas, 'NO_APLICA');
});
test('lo que viene de SharePoint queda marcado como subido', () => assert.equal(desdeFilas(aFilas(regCarozo())).sync, 'SUBIDO'));
test('defecto no elegido no genera fila', () => assert.equal(aFilas(regCarozo()).defectos.length, 9));
test('calibres en cero o vacíos no generan fila', () => {
  const r = regCereza(); r.calibres.PC = 0; r.calibres.L = null;
  assert.equal(aFilas(r).calibres.length, 6);
});
test('todas las filas de detalle llevan el identificador del registro', () => {
  const f = aFilas(regCarozo());
  for (const fila of [...f.calibres, ...f.colores, ...f.defectos, ...f.lecturas]) assert.equal(fila.IdLocal, 'car-1');
});
test('la cabecera lleva planta, totales calculados y nota', () => {
  const r = regCarozo(); r.nota = calcularNota(r, TABLA_SEMILLA);
  const c = aFilas(r, '1.0.0').cabecera;
  assert.equal(c.Planta, 'Los Robles'); assert.equal(c.Title, '102778');
  assert.equal(c.PctDefCalidad, 7.5); assert.equal(c.PctDefCondicion, 12.5); assert.equal(c.PctDefTotal, 20);
  assert.equal(c.SSPromedio, 10.11); assert.equal(c.Nota, 3); assert.equal(c.NotaTexto, 'Objetado');
  assert.equal(c.FactorDecisivo, 'Sólidos solubles'); assert.equal(c.VersionTabla, 1); assert.equal(c.VersionApp, '1.0.0');
  assert.equal(c.Pulpa, 'Amarilla'); assert.equal(c.SubEspecie, 'Nectarín');
});
test('la columna Exportable lleva el valor calculado', () => {
  const r = regCarozo(); r.cierre.exportable = null;
  assert.equal(aFilas(r).cabecera.Exportable, 79.5);
});
