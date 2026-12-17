import { test } from 'node:test';
import assert from 'node:assert/strict';
import { desdeLotesSdt, estadoLote, lotesPendientes, buscarLote, aplicarLote, soltarLote, CAMPOS_SDT } from '../src/domain/lotes.js';
import { validarRegistro } from '../src/domain/validaciones.js';
import { regCereza } from './fixtures.js';

const crudo = (l, extra = {}) => ({ l, f: '2026-12-17', h: '08:15', p: 'AGRICOLA UNO', e: 'CEREZAS', v: 'LAPINS', b: 24, kg: 7200.5, csg: '123', g: '555',
  hid: true, cer: false, tr: 'NORMAL', fac: 'LOS ROBLES', pr: false, ...extra });
const items = (...grupos) => [
  ...grupos.map((g, i) => ({ Title: `lotes-${i + 1}`, Valor: JSON.stringify(g) })),
  { Title: 'lotes-meta', Valor: JSON.stringify({ ok: true, ts: '2026-12-17T12:00:00+00:00', lotes: grupos.flat().length, aviso: '' }) },
];

test('junta los trozos y traduce cada lote', () => {
  const { lotes, meta } = desdeLotesSdt(items([crudo('100')], [crudo('200', { e: 'NECTARINES', v: 'VENUS' })]));
  assert.equal(lotes.length, 2);
  assert.deepEqual(lotes[0], { lote: '100', fecha: '2026-12-17', hora: '08:15', productor: 'AGRICOLA UNO', especie: 'CEREZA', subEspecie: null, variedad: 'LAPINS',
    bins: 24, kilos: 7200.5, csg: '123', guia: '555', hidro: true, cerrado: false, enProceso: false, tipoRecepcion: 'NORMAL', planta: 'LOS ROBLES' });
  assert.deepEqual([lotes[1].especie, lotes[1].subEspecie], ['CAROZO', 'Nectarín']);
  assert.deepEqual(meta, { actualizado: '2026-12-17T12:00:00+00:00', lotes: 2, aviso: '', error: null });
});
test('ignora ítems ajenos, texto que no es JSON y especies que la app no usa', () => {
  const { lotes } = desdeLotesSdt([{ Title: 'otra-cosa', Valor: '[{"l":"9"}]' }, { Title: 'lotes-1', Valor: 'no es json' },
    { Title: 'lotes-2', Valor: JSON.stringify([crudo('100'), crudo('300', { e: 'KIWI' }), { p: 'sin lote' }]) }]);
  assert.deepEqual(lotes.map(l => l.lote), ['100']);
});
test('sin ítems no hay lotes ni fecha de lectura', () => {
  assert.deepEqual(desdeLotesSdt([]), { lotes: [], meta: { actualizado: null, lotes: 0, aviso: '', error: null } });
});
test('un error del robot más nuevo que la última lectura buena queda a la vista', () => {
  const con = (tsError) => desdeLotesSdt([...items([crudo('100')]), { Title: 'lotes-error', Valor: JSON.stringify({ ok: false, ts: tsError, error: 'SDT no responde' }) }]).meta.error;
  assert.equal(con('2026-12-17T12:05:00+00:00'), 'SDT no responde');
  assert.equal(con('2026-12-17T11:00:00+00:00'), null);
});
test('si hay lotes de Los Robles solo se muestran esos; si la planta no viene, todos', () => {
  const dos = desdeLotesSdt(items([crudo('100'), crudo('200', { fac: 'PACKING EXTERNO' })])).lotes;
  assert.deepEqual(dos.map(l => l.lote), ['100']);
  const sinPlanta = desdeLotesSdt(items([crudo('100', { fac: '' }), crudo('200', { fac: 'OTRA' })])).lotes;
  assert.deepEqual(sinPlanta.map(l => l.lote), ['100', '200']);
});

test('estado del lote', () => {
  assert.equal(estadoLote({ enProceso: true, cerrado: true }), 'A proceso');
  assert.equal(estadoLote({ enProceso: false, cerrado: true }), 'Recepcionado');
  assert.equal(estadoLote({ enProceso: false, cerrado: false }), 'En pesaje');
});

test('pendientes: los de la especie que todavía no tienen registro de calidad', () => {
  const { lotes } = desdeLotesSdt(items([crudo('100'), crudo('101'), crudo('200', { e: 'CIRUELAS' })]));
  assert.deepEqual(lotesPendientes(lotes, 'CEREZA', [' 101 ']).map(l => l.lote), ['100']);
  assert.deepEqual(lotesPendientes(lotes, 'CAROZO', []).map(l => l.lote), ['200']);
});
test('buscar un lote por número dentro de la especie', () => {
  const { lotes } = desdeLotesSdt(items([crudo('100'), crudo('200', { e: 'CIRUELAS' })]));
  assert.equal(buscarLote(lotes, 'CEREZA', ' 100 ').productor, 'AGRICOLA UNO');
  assert.equal(buscarLote(lotes, 'CEREZA', '200'), null);
  assert.equal(buscarLote(lotes, 'CEREZA', ''), null);
});

test('aplicar un lote llena la cabecera y deja esos campos tomados de SDT', () => {
  const { lotes } = desdeLotesSdt(items([crudo('200', { e: 'NECTARINES', v: 'VENUS', b: 30 })]));
  const reg = { especie: 'CAROZO', cabecera: { fecha: '2026-12-01', horaIngreso: null, lote: '', productor: 'X', subEspecie: null, variedad: 'Y', pulpa: 'Blanca', bins: null, numPlanilla: 7, tPulpa: 3 } };
  aplicarLote(reg, lotes[0], '2026-12-17T12:00:00+00:00');
  assert.deepEqual(reg.cabecera, { fecha: '2026-12-17', horaIngreso: '08:15', lote: '200', productor: 'AGRICOLA UNO', subEspecie: 'Nectarín', variedad: 'VENUS', pulpa: null,
    bins: 30, numPlanilla: 7, tPulpa: 3 });
  assert.deepEqual(reg.sdt, { lote: '200', estado: 'En pesaje', kilos: 7200.5, csg: '123', guia: '555', hidro: true, leido: '2026-12-17T12:00:00+00:00' });
  assert.deepEqual(CAMPOS_SDT, ['lote', 'fecha', 'horaIngreso', 'productor', 'subEspecie', 'variedad', 'bins']);
});
test('aplicar el mismo lote otra vez conserva la pulpa ya elegida', () => {
  const { lotes } = desdeLotesSdt(items([crudo('200', { e: 'NECTARINES', v: 'VENUS' })]));
  const reg = { especie: 'CAROZO', cabecera: { pulpa: null } };
  aplicarLote(reg, lotes[0], 't1'); reg.cabecera.pulpa = 'Amarilla';
  aplicarLote(reg, { ...lotes[0], bins: 31, enProceso: true }, 't2');
  assert.deepEqual([reg.cabecera.pulpa, reg.cabecera.bins, reg.sdt.estado], ['Amarilla', 31, 'A proceso']);
});
test('un lote sin hora en SDT no borra la hora ya digitada', () => {
  const { lotes } = desdeLotesSdt(items([crudo('100', { h: '' })]));
  const reg = { especie: 'CEREZA', cabecera: { horaIngreso: '09:40' } };
  aplicarLote(reg, lotes[0], 't');
  assert.equal(reg.cabecera.horaIngreso, '09:40');
});
test('soltar el lote permite digitar a mano y conserva lo ya llenado', () => {
  const { lotes } = desdeLotesSdt(items([crudo('100')]));
  const reg = { especie: 'CEREZA', cabecera: {} };
  aplicarLote(reg, lotes[0], 't'); soltarLote(reg);
  assert.equal(reg.sdt, null); assert.equal(reg.cabecera.productor, 'AGRICOLA UNO');
});

test('aviso al enviar un lote que no está entre los recibidos en SDT', () => {
  const { lotes } = desdeLotesSdt(items([crudo('100')]));
  const avisos = (reg, lotesSdt) => validarRegistro(reg, { lotesExistentes: [], parametros: {}, lotesSdt }).avisos.map(a => a.codigo);
  const reg = regCereza();                                   // lote 102726, digitado a mano
  assert.ok(avisos(reg, lotes).includes('LOTE_NO_EN_SDT'));
  assert.ok(!avisos(reg, []).includes('LOTE_NO_EN_SDT'));    // sin lista de SDT no hay contra qué comparar
  reg.cabecera.lote = '100';
  assert.ok(!avisos(reg, lotes).includes('LOTE_NO_EN_SDT'));
});
