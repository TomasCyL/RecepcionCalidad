import { test } from 'node:test';
import assert from 'node:assert/strict';
import { porcentaje, sumaFrutos, totalesDefectos, promediosLecturas, ssPromedioGeneral, exportableCalculado, precalibrePct } from '../src/domain/calculos.js';
import { regCereza, regCarozo } from './fixtures.js';

test('porcentaje de calibre, cereza lote 102726', () => { assert.equal(porcentaje(52, 200), 26); assert.equal(porcentaje(6, 200), 3); });
test('porcentaje carozo lote 102778', () => { assert.equal(porcentaje(71, 400), 17.75); assert.equal(porcentaje(1, 400), 0.25); });
test('muestra vacía o cero no da NaN', () => { assert.equal(porcentaje(5, 0), null); assert.equal(porcentaje(5, null), null); assert.equal(porcentaje(null, 200), null); });
test('sumaFrutos ignora vacíos', () => { assert.equal(sumaFrutos(regCarozo().calibres), 400); assert.equal(sumaFrutos({ a: 3, b: null, c: undefined }), 3); assert.equal(sumaFrutos({}), 0); });
test('totales de defectos carozo', () => {
  const t = totalesDefectos(regCarozo());
  assert.deepEqual(t.condicion, { frutos: 50, pct: 12.5 });
  assert.deepEqual(t.calidad, { frutos: 30, pct: 7.5 });
  assert.deepEqual(t.total, { frutos: 80, pct: 20 });
});
test('totales de defectos cereza', () => {
  const t = totalesDefectos(regCereza());
  assert.deepEqual(t.calidad, { frutos: 36, pct: 18 });
  assert.deepEqual(t.condicion, { frutos: 43, pct: 21.5 });
});
test('totales con muestra vacía dan pct null', () => {
  const t = totalesDefectos({ ...regCarozo(), totalMuestra: null });
  assert.equal(t.total.pct, null); assert.equal(t.total.frutos, 80);
});
test('promedio de presiones por grupo y general', () => {
  const p = promediosLecturas(regCarozo());
  assert.equal(p.porGrupo['Grande']['Mejilla 1'], 12.1);
  assert.equal(p.porGrupo['Grande']['SS'], 10.84);
  assert.equal(p.porGrupo['Mediano']['SS'], 10.16);
  assert.equal(p.porGrupo['Chico']['SS'], 9.32);
  assert.equal(p.general['SS'], 10.11);
});
test('promedios de sólidos solubles de cereza por grupo de color', () => {
  const p = promediosLecturas(regCereza());
  assert.equal(p.porGrupo['Dark dark (color 4 - 5)']['SS'], 18.98);
  assert.equal(p.porGrupo['Dark (color 3 - 3,5 - 3,8)']['SS'], 16.2);
  assert.equal(p.porGrupo['Light (color 2)']['SS'], 14.56);
});
test('ss general', () => { assert.equal(ssPromedioGeneral(regCereza()), 16.58); assert.equal(ssPromedioGeneral(regCarozo()), 10.11); });
test('ss general ignora lecturas vacías', () => {
  const r = regCarozo(); r.lecturas = [{ grupo: 'Grande', punto: 'SS', fruto: 1, valor: 10 }, { grupo: 'Grande', punto: 'SS', fruto: 2, valor: null }];
  assert.equal(ssPromedioGeneral(r), 10);
});
test('sin lecturas devuelve null', () => {
  assert.equal(ssPromedioGeneral({ ...regCarozo(), lecturas: 'NO_APLICA' }), null);
  assert.equal(ssPromedioGeneral({ ...regCarozo(), lecturas: null }), null);
  assert.deepEqual(promediosLecturas({ ...regCarozo(), lecturas: null }), { porGrupo: {}, general: {} });
});
test('exportable = cien menos el total de defectos y menos el precalibre (planillas reales)', () => {
  assert.equal(exportableCalculado(regCereza()), 59.5);     // 100 - (18 + 21,5) - 1 (PC: 2 de 200)
  assert.equal(exportableCalculado(regCarozo()), 79.5);     // 100 - (7,5 + 12,5) - 0,5 (PC: 2 de 400)
});
test('sin precalibre digitado solo descuentan los defectos', () => {
  const r = regCarozo(); delete r.calibres.PC;
  assert.equal(exportableCalculado(r), 80);
  assert.equal(precalibrePct(r), 0); assert.equal(precalibrePct(regCarozo()), 0.5);
});
test('exportable sin defectos es cien, sin muestra es null y nunca baja de cero', () => {
  assert.equal(exportableCalculado({ ...regCarozo(), defectos: [], calibres: {} }), 100);
  assert.equal(exportableCalculado({ ...regCarozo(), totalMuestra: null }), null);
  const r = regCarozo(); r.defectos = [{ id: 'a', tipo: 'CALIDAD', nombre: 'Russet', frutos: 300 }, { id: 'b', tipo: 'CONDICION', nombre: 'Machucón', frutos: 300 }];
  assert.equal(exportableCalculado(r), 0);
});
