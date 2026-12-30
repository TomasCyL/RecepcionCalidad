import { test } from 'node:test';
import assert from 'node:assert/strict';
import { desdeExistenciaSdt, combinarLotes, estadoLote } from '../src/domain/lotes.js';
import { leerLotesSdt, usarAccesoSdt, olvidarAccesoSdt, hayAccesoSdt } from '../src/data/sdt.js';

const AHORA = new Date('2026-12-30T14:40:00Z');          // 11:40 en Chile
const bin = (extra = {}) => ({ OrigenLote: 'Recepcion', Lote: 103408, Fecha: '2026-12-30T00:00:00', HoraRececepcion: '10:32', NomProductor: 'AGRICOLA UNO', NomEspecie: 'NECTARINES',
  NomVariedad: 'TIFFANY', CorrelativoBin: 1, KilosBin: 300.5, CSG: 123, GuiaSII: 4674, ConHidro: 'NO', NomFacilitie: 'PACKING LOS ROBLES', ...extra });
const lector = resp => ({ pedir: async (...a) => { lector.llamada = a; if (resp instanceof Error) throw resp; return resp; }, conectado: () => true, ahora: () => AHORA });
const ok = datos => ({ status: 200, ok: true, json: async () => datos });

test('agrupa los bins de la existencia en un lote', () => {
  const lotes = desdeExistenciaSdt([bin(), bin({ CorrelativoBin: 2, HoraRececepcion: '10:28' }), bin({ CorrelativoBin: 2 })], AHORA);
  assert.deepEqual(lotes, [{ lote: '103408', fecha: '2026-12-30', hora: '10:28', productor: 'AGRICOLA UNO', especie: 'CAROZO', subEspecie: 'Nectarín', variedad: 'TIFFANY',
    bins: 2, kilos: 601, csg: '123', guia: '4674', hidro: false, cerrado: null, enProceso: false, tipoRecepcion: '', planta: 'PACKING LOS ROBLES' }]);
  assert.equal(estadoLote(lotes[0]), 'Recibido');
});
test('deja fuera lo que sale del packing, otras especies y otros días', () => {
  assert.deepEqual(desdeExistenciaSdt([bin({ OrigenLote: 'Packing' }), bin({ NomEspecie: 'KIWI' }), bin({ Fecha: '2026-12-26' }), bin({ Lote: '' }), null], AHORA), []);
});
test('acepta la fecha en formato local y usa el día de Chile, no el de Londres', () => {
  const noche = new Date('2026-12-31T01:30:00Z');         // 22:30 del 30-12 en Chile
  assert.equal(desdeExistenciaSdt([bin({ Fecha: '30-12-2026' }), bin({ Lote: 2, Fecha: '31-12-2026' })], noche).map(l => l.lote).join(), '103408');
});
test('ordena del más reciente al más antiguo', () => {
  const l = desdeExistenciaSdt([bin({ Lote: 1, HoraRececepcion: '9:05' }), bin({ Lote: 2, HoraRececepcion: '10:05' }), bin({ Lote: 3, Fecha: '2026-12-29' })], AHORA);
  assert.deepEqual(l.map(x => x.lote), ['2', '1', '3']);
});

const lote = (n, extra = {}) => ({ lote: n, especie: 'CAROZO', fecha: '2026-12-30', bins: 10, kilos: 100, enProceso: false, cerrado: true, ...extra });
const con = (actualizado, ...lotes) => ({ lotes, meta: { actualizado, lotes: lotes.length, aviso: '', error: null } });

test('manda la lectura más nueva', () => {
  const robot = con('2026-12-30T13:36:00+00:00', lote('1')), pedido = con('2026-12-30T14:40:00.000Z', lote('1', { bins: 12 }), lote('2'));
  assert.deepEqual(combinarLotes(robot, pedido).lotes.map(l => [l.lote, l.bins]), [['1', 12], ['2', 10]]);
  assert.equal(combinarLotes(robot, pedido).meta.actualizado, '2026-12-30T14:40:00.000Z');
  assert.equal(combinarLotes({ ...robot, meta: { ...robot.meta, actualizado: '2026-12-30T15:00:00+00:00' } }, pedido).lotes.length, 1);
  assert.equal(combinarLotes(robot, null), robot);
  assert.equal(combinarLotes({ lotes: [], meta: null }, pedido).lotes.length, 2);
});
test('un lote que ya no está en existencia pasa a proceso y uno a medias conserva los bins recibidos', () => {
  const r = combinarLotes(con('2026-12-30T13:36:00+00:00', lote('1'), lote('2', { bins: 20, kilos: 200 }), lote('9', { fecha: '2026-12-20' })), con('2026-12-30T14:40:00.000Z', lote('2', { bins: 5, kilos: 50 })));
  assert.deepEqual(r.lotes.map(l => [l.lote, l.bins, l.kilos, l.enProceso]), [['2', 20, 200, true], ['1', 10, 100, true]]);
});

test('lee SDT con el usuario de quien registra y sin cookies', async () => {
  usarAccesoSdt('calidad', 'ñandú1');
  const { lotes, meta } = await leerLotesSdt(lector(ok({ Data: [bin()] })));
  assert.equal(lotes.length, 1);
  assert.equal(meta.actualizado, AHORA.toISOString());
  const [url, op] = lector.llamada;
  assert.ok(url.startsWith('https://apicloudfruit.cylfruit.com/') && !url.includes('calidad'));
  assert.equal(op.headers.Authorization, 'Basic ' + Buffer.from('calidad:ñandú1').toString('base64'));
  assert.equal(op.credentials, 'omit');
});
test('con la clave rechazada la olvida y pide entrar de nuevo', async () => {
  usarAccesoSdt('calidad', 'mala');
  await assert.rejects(leerLotesSdt(lector({ status: 401, ok: false })), { name: 'ErrorAccesoSdt' });
  assert.equal(hayAccesoSdt(), false);
});
test('los errores de SDT se explican y no borran el acceso', async () => {
  usarAccesoSdt('calidad', 'x');
  await assert.rejects(leerLotesSdt(lector({ status: 500, ok: false })), /error 500/);
  await assert.rejects(leerLotesSdt(lector(new TypeError('Failed to fetch'))), /No se pudo llegar a SDT/);
  await assert.rejects(leerLotesSdt(lector(ok({ Data: [] }))), /no entregó lotes/);
  await assert.rejects(leerLotesSdt({ ...lector(ok([])), conectado: () => false }), { name: 'ErrorSinConexion' });
  assert.equal(hayAccesoSdt(), true);
  olvidarAccesoSdt();
});
