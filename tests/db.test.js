import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAlmacen } from '../src/data/db.js';

let n = 0;
const nuevo = () => crearAlmacen('prueba-' + (++n));
const usuario = { correo: 'calidad@cylfruit.com', roles: ['registrador'] };

test('nuevo registro de cereza nace como borrador local con su formulario', async () => {
  const db = nuevo();
  const r = db.nuevoRegistro('CEREZA', usuario);
  assert.equal(r.estado, 'BORRADOR'); assert.equal(r.sync, 'LOCAL'); assert.equal(r.formulario, 'CCA-RLR-001'); assert.equal(r.version, '7');
  assert.equal(r.creadoPor, 'calidad@cylfruit.com'); assert.match(r.idLocal, /^[0-9a-f-]{36}$/);
  assert.deepEqual(r.defectos, []); assert.equal(r.totalMuestra, null); assert.equal(r.transporte, null); assert.equal(r.lecturas, null);
});
test('dos registros nuevos tienen identificadores distintos', () => {
  const db = nuevo(); assert.notEqual(db.nuevoRegistro('CAROZO', usuario).idLocal, db.nuevoRegistro('CAROZO', usuario).idLocal);
});
test('guardar y recuperar un borrador', async () => {
  const db = nuevo(); const r = db.nuevoRegistro('CAROZO', usuario); r.cabecera.lote = '102778';
  await db.guardarRegistro(r);
  const leido = await db.obtenerRegistro(r.idLocal);
  assert.equal(leido.cabecera.lote, '102778'); assert.ok(leido.actualizadoEl);
});
test('guardar dos veces no duplica', async () => {
  const db = nuevo(); const r = db.nuevoRegistro('CAROZO', usuario);
  await db.guardarRegistro(r); r.totalMuestra = 400; await db.guardarRegistro(r);
  const todos = await db.listarRegistros();
  assert.equal(todos.length, 1); assert.equal(todos[0].totalMuestra, 400);
});
test('listar filtra por estado', async () => {
  const db = nuevo(); const a = db.nuevoRegistro('CEREZA', usuario); const b = db.nuevoRegistro('CEREZA', usuario); b.estado = 'ENVIADA';
  await db.guardarRegistro(a); await db.guardarRegistro(b);
  assert.equal((await db.listarRegistros({ estado: 'ENVIADA' })).length, 1);
});
test('lotesLocales excluye el propio registro y la otra especie', async () => {
  const db = nuevo();
  const a = db.nuevoRegistro('CEREZA', usuario); a.cabecera.lote = '1';
  const b = db.nuevoRegistro('CEREZA', usuario); b.cabecera.lote = '2';
  const c = db.nuevoRegistro('CAROZO', usuario); c.cabecera.lote = '3';
  for (const r of [a, b, c]) await db.guardarRegistro(r);
  assert.deepEqual(await db.lotesLocales('CEREZA', a.idLocal), ['2']);
});
test('un borrador conserva un defecto elegido aunque el catálogo lo desactive', async () => {
  const db = nuevo();
  await db.guardarCatalogo('defectos', [{ id: 1, especie: 'CEREZA', tipo: 'CALIDAD', nombre: 'Roce', activo: true }]);
  const r = db.nuevoRegistro('CEREZA', usuario); r.defectos.push({ id: 'x', tipo: 'CALIDAD', nombre: 'Roce', frutos: 3 });
  await db.guardarRegistro(r);
  await db.guardarCatalogo('defectos', [{ id: 1, especie: 'CEREZA', tipo: 'CALIDAD', nombre: 'Roce', activo: false }]);
  assert.deepEqual((await db.obtenerRegistro(r.idLocal)).defectos, [{ id: 'x', tipo: 'CALIDAD', nombre: 'Roce', frutos: 3 }]);
  assert.equal((await db.leerCatalogo('defectos'))[0].activo, false);
});
test('catálogo inexistente devuelve null', async () => assert.equal(await nuevo().leerCatalogo('roles'), null));
test('la cola conserva el orden de llegada y se puede vaciar', async () => {
  const db = nuevo();
  await db.encolar({ tipo: 'REGISTRO', idLocal: 'a' }); await db.encolar({ tipo: 'EVENTO', payload: { x: 1 } }); await db.encolar({ tipo: 'USO', payload: {} });
  const cola = await db.leerCola();
  assert.deepEqual(cola.map(c => c.tipo), ['REGISTRO', 'EVENTO', 'USO']);
  await db.quitarDeCola(cola[0].clave);
  assert.deepEqual((await db.leerCola()).map(c => c.tipo), ['EVENTO', 'USO']);
});
test('encolar dos veces el mismo registro deja un solo ítem', async () => {
  const db = nuevo();
  await db.encolar({ tipo: 'REGISTRO', idLocal: 'a' }); await db.encolar({ tipo: 'REGISTRO', idLocal: 'a' });
  assert.equal((await db.leerCola()).length, 1);
});
