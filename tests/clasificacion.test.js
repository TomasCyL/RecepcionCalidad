import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOTAS, TABLA_SEMILLA, calcularNota, revisarTabla, valorFactor } from '../src/domain/clasificacion.js';
import { regCereza, regCarozo } from './fixtures.js';

const carozoCon = (defectos, extra = {}) => ({ ...regCarozo(), lecturas: 'NO_APLICA', cierre: { exportable: 90 },
  defectos: defectos.map(([nombre, frutos], i) => ({ id: 'x' + i, tipo: 'CONDICION', nombre, frutos })), ...extra });
const notaCarozo = reg => NOTAS.CAROZO[calcularNota(reg, TABLA_SEMILLA).final];
const clon = () => JSON.parse(JSON.stringify(TABLA_SEMILLA));

test('nectarín lote 102778: Objetado por sólidos solubles', () => {
  const n = calcularNota(regCarozo(), TABLA_SEMILLA);
  assert.equal(NOTAS.CAROZO[n.final], 'Objetado');
  assert.equal(n.factorDecisivo, 'Sólidos solubles');
  assert.equal(n.versionTabla, 1);
  assert.equal(n.detalle.find(d => d.factor === 'Sólidos solubles').valor, 10.11);
  assert.equal(NOTAS.CAROZO[n.detalle.find(d => d.factor === 'Exportable').nota], 'Especial');
  assert.equal(n.detalle.find(d => d.factor === 'Blando').valor, 4);
});
test('cereza lote 102726: nota 4 por partidura 12 %', () => {
  const n = calcularNota(regCereza(), TABLA_SEMILLA);
  assert.equal(n.final, 4); assert.equal(n.factorDecisivo, 'Partidura');
  assert.equal(n.detalle.find(d => d.factor === 'Partidura').valor, 12);
  assert.equal(n.detalle.find(d => d.factor === 'Exportable').nota, 4);   // 59,5 % con el precalibre descontado
  assert.equal(n.detalle.find(d => d.factor === 'Sólidos solubles').nota, 1);
});
test('valor límite queda en la mejor nota: carozo machucón', () => {
  assert.equal(notaCarozo(carozoCon([['Machucón', 24]])), 'Especial');      // 6 %
  assert.equal(notaCarozo(carozoCon([['Machucón', 40]])), 'Convencional');  // 10 %
  assert.equal(notaCarozo(carozoCon([['Machucón', 16]])), 'Especial');      // 4 %
  assert.equal(notaCarozo(carozoCon([['Machucón', 60]])), 'Objetado');      // 15 %
  assert.equal(notaCarozo(carozoCon([['Machucón', 61]])), 'Rechazado');
});
test('valor límite: exportable de carozo (calculado desde los defectos y el precalibre)', () => {
  const con = frutos => notaCarozo(carozoCon([['Russet', frutos]]));   // Russet no suma a ningún factor: solo mueve el exportable; el precalibre de la planilla resta 0,5
  assert.equal(con(58), 'Especial');      // 14,5 % de defectos + 0,5 % de precalibre → exportable 85
  assert.equal(con(57), 'Premium');       // exportable 85,25
  assert.equal(con(156), 'Objetado');     // exportable 60,5
  assert.equal(con(239), 'Rechazado');    // exportable 39,75
});
test('la nota ignora un exportable digitado y usa el calculado', () => {
  const n = calcularNota({ ...regCarozo(), lecturas: 'NO_APLICA', cierre: { exportable: 99 } }, TABLA_SEMILLA);
  assert.equal(n.detalle.find(d => d.factor === 'Exportable').valor, 79.5);
});
test('valor límite: sólidos solubles de cereza en 10 es nota 4', () => {
  const r = regCereza(); r.defectos = []; r.cierre.exportable = 90;
  r.lecturas = [{ grupo: 'Light (color 2)', punto: 'SS', fruto: 1, valor: 10 }];
  assert.equal(calcularNota(r, TABLA_SEMILLA).final, 4);
  r.lecturas[0].valor = 9.9; assert.equal(calcularNota(r, TABLA_SEMILLA).final, 5);
});
test('hueco original de pudrición de carozo queda cubierto', () => assert.equal(notaCarozo(carozoCon([['Pudrición', 28]])), 'Objetado'));
test('cereza pudrición: cero es nota 0 y cualquier fruto es nota 1', () => {
  const r = regCereza(); r.defectos = []; r.lecturas = 'NO_APLICA'; r.cierre.exportable = 90;
  assert.equal(calcularNota(r, TABLA_SEMILLA).final, 0);
  r.defectos = [{ id: 'a', tipo: 'CONDICION', nombre: 'Pudrición parda', frutos: 1 }];
  const n = calcularNota(r, TABLA_SEMILLA); assert.equal(n.final, 1); assert.equal(n.factorDecisivo, 'Pudrición');
});
test('agrupación: blando de carozo suma fruta, punta y hombro', () => {
  const g = TABLA_SEMILLA.agrupacion.find(a => a.especie === 'CAROZO' && a.factor === 'Blando');
  assert.equal(valorFactor(carozoCon([['Fruta blanda', 4], ['Punta blanda', 4], ['Hombro blando', 4]]), g), 3);
});
test('factor sin dato no participa', () => {
  const n = calcularNota({ ...regCarozo(), lecturas: 'NO_APLICA' }, TABLA_SEMILLA);
  assert.ok(!n.detalle.some(d => d.factor === 'Sólidos solubles'));
  assert.equal(NOTAS.CAROZO[n.final], 'Especial');
});
test('sin ningún factor evaluable devuelve null', () => {
  assert.equal(calcularNota({ ...regCarozo(), lecturas: 'NO_APLICA', totalMuestra: null, cierre: { exportable: null } }, TABLA_SEMILLA), null);
});
test('empate: decide el primer factor en el orden de la tabla', () => {
  const n = calcularNota(carozoCon([['Machucón', 24], ['Sobremadurez', 24]]), TABLA_SEMILLA);
  assert.equal(n.factorDecisivo, 'Machucón');
});
test('el detalle explica el tramo aplicado', () => {
  const d = calcularNota(regCarozo(), TABLA_SEMILLA).detalle.find(x => x.factor === 'Sólidos solubles');
  assert.equal(d.tramo, '10 a menos de 12');
});
test('la tabla semilla no tiene huecos ni cruces', () => {
  assert.deepEqual(revisarTabla(TABLA_SEMILLA, 'CAROZO'), []);
  assert.deepEqual(revisarTabla(TABLA_SEMILLA, 'CEREZA'), []);
});
test('revisarTabla detecta hueco', () => {
  const t = clon();
  t.tramos = t.tramos.filter(x => !(x.especie === 'CAROZO' && x.factor === 'Pudrición' && x.nota === 3));
  const h = revisarTabla(t, 'CAROZO');
  assert.equal(h.length, 1); assert.deepEqual({ factor: h[0].factor, tipo: h[0].tipo, desde: h[0].desde, hasta: h[0].hasta },
    { factor: 'Pudrición', tipo: 'HUECO', desde: 6, hasta: 10 });
});
test('revisarTabla detecta cruce en el valor límite', () => {
  const t = clon();
  const x = t.tramos.find(x => x.especie === 'CAROZO' && x.factor === 'Machucón' && x.nota === 2);
  x.incluyeDesde = true;    // 6 queda en Especial y en Convencional, como en la tabla original
  const h = revisarTabla(t, 'CAROZO');
  assert.equal(h.length, 1); assert.equal(h[0].tipo, 'CRUCE'); assert.equal(h[0].desde, 6); assert.equal(h[0].hasta, 6);
});
test('defecto desactivado ya elegido sigue sumando a su factor', () => {
  // la nota depende solo de los defectos guardados en el registro, no del catálogo vigente
  assert.equal(notaCarozo(carozoCon([['Carozo partido', 80]])), 'Rechazado');
});
