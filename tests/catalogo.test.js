import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordenarDefectos, agregarDefecto, renombrarDefecto, desactivarDefecto, activarDefecto, nuevaVersionTabla, leerCatalogoCSV } from '../src/domain/catalogo.js';
import { filtrarBandeja } from '../src/domain/listados.js';
import { TABLA_SEMILLA } from '../src/domain/clasificacion.js';
import { regCereza, regCarozo } from './fixtures.js';

const cat = () => [
  { id: '1', especie: 'CEREZA', tipo: 'CONDICION', nombre: 'Pudrición parda', activo: true },
  { id: '2', especie: 'CEREZA', tipo: 'CONDICION', nombre: 'Pitting', activo: true },
  { id: '3', especie: 'CEREZA', tipo: 'CALIDAD', nombre: 'Roce', activo: false },
  { id: '4', especie: 'CEREZA', tipo: 'CALIDAD', nombre: 'Russet', activo: true },
  { id: '5', especie: 'CAROZO', tipo: 'CALIDAD', nombre: 'Russet', activo: true },
];
const nombres = l => l.map(d => d.nombre);

test('ordenarDefectos excluye inactivos y otra especie', () => {
  assert.deepEqual(nombres(ordenarDefectos(cat(), 'CEREZA', {}, '')), ['Pitting', 'Pudrición parda', 'Russet']);
});
test('ordenarDefectos busca sin tildes ni mayúsculas', () => {
  assert.deepEqual(nombres(ordenarDefectos(cat(), 'CEREZA', {}, 'PUDRICION')), ['Pudrición parda']);
});
test('ordenarDefectos pone primero el más usado y desempata alfabético', () => {
  assert.deepEqual(nombres(ordenarDefectos(cat(), 'CEREZA', { Russet: 9, 'Pudrición parda': 2 }, '')), ['Russet', 'Pudrición parda', 'Pitting']);
});
test('ordenarDefectos excluye los ya elegidos', () => {
  assert.deepEqual(nombres(ordenarDefectos(cat(), 'CEREZA', {}, '', [{ tipo: 'CONDICION', nombre: 'Pitting' }])), ['Pudrición parda', 'Russet']);
});
test('agregar defecto nuevo queda activo', () => {
  const c = agregarDefecto(cat(), { especie: 'CEREZA', tipo: 'CALIDAD', nombre: ' Cracking ' });
  assert.deepEqual(c.at(-1), { id: null, especie: 'CEREZA', tipo: 'CALIDAD', nombre: 'Cracking', activo: true });
});
test('nombre repetido con distinta tilde o mayúscula se rechaza', () => {
  assert.throws(() => agregarDefecto(cat(), { especie: 'CEREZA', tipo: 'CONDICION', nombre: 'pudricion PARDA' }), /Ya existe/);
});
test('nombre repetido también contra un defecto inactivo', () => {
  assert.throws(() => agregarDefecto(cat(), { especie: 'CEREZA', tipo: 'CALIDAD', nombre: 'roce' }), /Ya existe/);
});
test('nombre vacío se rechaza', () => assert.throws(() => agregarDefecto(cat(), { especie: 'CEREZA', tipo: 'CALIDAD', nombre: '  ' }), /nombre/i));
test('el mismo nombre en otra especie o tipo se acepta', () => {
  assert.equal(agregarDefecto(cat(), { especie: 'CAROZO', tipo: 'CONDICION', nombre: 'Pitting' }).length, 6);
  assert.equal(agregarDefecto(cat(), { especie: 'CEREZA', tipo: 'CALIDAD', nombre: 'Pitting' }).length, 6);
});
test('renombrar respeta la unicidad y permite cambiar solo mayúsculas', () => {
  assert.throws(() => renombrarDefecto(cat(), '2', 'Pudrición Parda'), /Ya existe/);
  assert.equal(renombrarDefecto(cat(), '2', 'PITTING').find(d => d.id === '2').nombre, 'PITTING');
});
test('desactivar no elimina y activar lo devuelve', () => {
  const c = desactivarDefecto(cat(), '1');
  assert.equal(c.length, 5); assert.equal(c.find(d => d.id === '1').activo, false);
  assert.equal(activarDefecto(c, '1').find(d => d.id === '1').activo, true);
});
test('las funciones no modifican el catálogo original', () => { const c = cat(); desactivarDefecto(c, '1'); assert.equal(c[0].activo, true); });
test('nuevaVersionTabla sube la versión', () => {
  const t = nuevaVersionTabla(TABLA_SEMILLA, { tramos: TABLA_SEMILLA.tramos, agrupacion: TABLA_SEMILLA.agrupacion });
  assert.equal(t.version, 2);
});
test('nuevaVersionTabla rechaza una tabla con hueco', () => {
  const tramos = TABLA_SEMILLA.tramos.filter(x => !(x.especie === 'CEREZA' && x.factor === 'Partidura' && x.nota === 2));
  assert.throws(() => nuevaVersionTabla(TABLA_SEMILLA, { tramos, agrupacion: TABLA_SEMILLA.agrupacion }), /Partidura/);
});
test('leerCatalogoCSV', () => {
  const csv = 'Especie;Productor;Variedad;Pulpa\r\nCEREZA; Agrícola Uno ;Lapins;\r\n\r\ncarozo;Las Piedras Dos;Pio 712;Amarilla\r\n';
  assert.deepEqual(leerCatalogoCSV(csv), [
    { especie: 'CEREZA', productor: 'Agrícola Uno', variedad: 'Lapins', pulpa: null },
    { especie: 'CAROZO', productor: 'Las Piedras Dos', variedad: 'Pio 712', pulpa: 'Amarilla' }]);
});
test('leerCatalogoCSV elimina filas repetidas y rechaza especie desconocida', () => {
  assert.equal(leerCatalogoCSV('Especie;Productor;Variedad;Pulpa\nCEREZA;A;B;\nCEREZA;A;B;\n').length, 1);
  assert.throws(() => leerCatalogoCSV('Especie;Productor;Variedad;Pulpa\nKIWI;A;B;\n'), /línea 2/);
});
test('filtrarBandeja por estado, especie y texto', () => {
  const a = { ...regCereza(), estado: 'ENVIADA' }; const b = { ...regCarozo(), estado: 'VALIDADA' };
  assert.deepEqual(filtrarBandeja([a, b], { estado: 'ENVIADA' }).map(r => r.idLocal), ['cer-1']);
  assert.deepEqual(filtrarBandeja([a, b], { especie: 'CAROZO' }).map(r => r.idLocal), ['car-1']);
  assert.deepEqual(filtrarBandeja([a, b], { texto: '1027' }).length, 2);
  assert.deepEqual(filtrarBandeja([a, b], { texto: 'piedras dos', especie: 'CAROZO' }).map(r => r.idLocal), ['car-1']);
  assert.deepEqual(filtrarBandeja([a, b], { fecha: '2026-12-08' }), []);
});
test('renombrar un defecto lo actualiza en la agrupación de la tabla', async () => {
  const { renombrarEnAgrupacion } = await import('../src/domain/catalogo.js');
  const t = renombrarEnAgrupacion(TABLA_SEMILLA, 'CAROZO', 'Punta blanda', 'Punta muy blanda');
  assert.deepEqual(t.agrupacion.find(a => a.especie === 'CAROZO' && a.factor === 'Blando').defectos, ['Fruta blanda', 'Punta muy blanda', 'Hombro blando']);
  assert.equal(t.version, 2);
  assert.deepEqual(TABLA_SEMILLA.agrupacion.find(a => a.especie === 'CAROZO' && a.factor === 'Blando').defectos, ['Fruta blanda', 'Punta blanda', 'Hombro blando']);
});
test('renombrar un defecto que no participa en la nota no crea versión', async () => {
  const { renombrarEnAgrupacion } = await import('../src/domain/catalogo.js');
  assert.equal(renombrarEnAgrupacion(TABLA_SEMILLA, 'CAROZO', 'Russet', 'Russet leve'), null);
  assert.equal(renombrarEnAgrupacion(TABLA_SEMILLA, 'CEREZA', 'Punta blanda', 'X'), null);
});
test('catálogo agrícola de SDT: cereza y carozos con su sub-especie, sin repetidos ni otras especies', async () => {
  const { desdeCatalogoAgricola } = await import('../src/domain/catalogo.js');
  const filas = [
    { p: 'AGRICOLA UNO', csg: '1', pr: 'A', e: 'CEREZAS', v: 'LAPINS', kg: 1 },
    { p: 'AGRICOLA UNO', csg: '2', pr: 'B', e: 'CEREZAS', v: 'LAPINS', kg: 0 },
    { p: 'AGRICOLA UNO', csg: '1', pr: 'A', e: 'NECTARINES', v: 'PIO 712' },
    { p: 'AGRICOLA DOS', csg: '3', pr: 'C', e: 'CIRUELAS', v: "D'AGEN" },
    { p: 'AGRICOLA DOS', csg: '3', pr: 'C', e: 'DURAZNOS', v: 'ELEGANT LADY' },
    { p: 'AGRICOLA DOS', csg: '3', pr: 'C', e: 'PLUMCOT', v: 'X' }, { p: 'AGRICOLA DOS', csg: '3', pr: 'C', e: 'DAMASCOS', v: 'Y' },
    { p: 'AGRICOLA TRES', csg: '4', pr: 'D', e: 'NARANJAS', v: 'FUKUMOTO' }, { p: 'AGRICOLA TRES', e: 'KIWI', v: 'HAYWARD' },
    { p: '', e: 'CEREZAS', v: 'REGINA' }, { p: 'AGRICOLA TRES', e: 'CEREZAS', v: '' }, { csg: '9' },
  ];
  assert.deepEqual(desdeCatalogoAgricola(filas), [
    { especie: 'CEREZA', subEspecie: null, productor: 'AGRICOLA UNO', variedad: 'LAPINS', pulpa: null },
    { especie: 'CAROZO', subEspecie: 'Nectarín', productor: 'AGRICOLA UNO', variedad: 'PIO 712', pulpa: null },
    { especie: 'CAROZO', subEspecie: 'Ciruela', productor: 'AGRICOLA DOS', variedad: "D'AGEN", pulpa: null },
    { especie: 'CAROZO', subEspecie: 'Durazno', productor: 'AGRICOLA DOS', variedad: 'ELEGANT LADY', pulpa: null },
    { especie: 'CAROZO', subEspecie: 'Plumcot', productor: 'AGRICOLA DOS', variedad: 'X', pulpa: null },
    { especie: 'CAROZO', subEspecie: 'Damasco', productor: 'AGRICOLA DOS', variedad: 'Y', pulpa: null },
  ]);
});
