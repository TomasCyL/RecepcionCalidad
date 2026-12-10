import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAlmacen } from '../src/data/db.js';
import { sincronizar, descargarCatalogos, refrescarMisRegistros, lotesConocidos } from '../src/data/sync.js';
import { registrarUso } from '../src/data/uso.js';
import { TABLA_SEMILLA } from '../src/domain/clasificacion.js';
import { regCereza, regCarozo } from './fixtures.js';
import { spFalso } from './sp-falso.js';

let n = 0;
async function preparar(reg = regCarozo()) {
  const db = crearAlmacen('sync-' + (++n)); const sp = spFalso();
  reg.estado = 'ENVIADA'; reg.sync = 'PENDIENTE';
  await db.guardarRegistro(reg); await db.encolar({ tipo: 'REGISTRO', idLocal: reg.idLocal });
  return { db, sp, reg, deps: { db, sp, versionApp: '1.0.0' } };
}

test('sube un registro pendiente y lo marca SUBIDO', async () => {
  const { db, sp, reg, deps } = await preparar();
  const r = await sincronizar(deps);
  assert.deepEqual(r, { subidos: 1, conflictos: 0, pendientes: 0 });
  assert.equal(sp.listas.Recepciones.length, 1); assert.equal(sp.listas.Recepciones[0].Lote, '102778');
  assert.equal(sp.listas.Recepciones_Calibres.length, 18); assert.equal(sp.listas.Recepciones_Defectos.length, 9);
  assert.equal(sp.listas.Recepciones_Lecturas.length, 90); assert.equal(sp.listas.Recepciones_Color.length, 4);
  assert.equal((await db.obtenerRegistro(reg.idLocal)).sync, 'SUBIDO'); assert.equal((await db.leerCola()).length, 0);
});
test('reintentar tras un corte no duplica filas', async () => {
  const { db, sp, reg, deps } = await preparar();
  sp.estado.fallarEnLlamada = 12;                       // se corta en medio del detalle
  const r1 = await sincronizar(deps);
  assert.equal(r1.pendientes, 1); assert.equal((await db.obtenerRegistro(reg.idLocal)).sync, 'PENDIENTE');
  const r2 = await sincronizar(deps);
  assert.equal(r2.subidos, 1);
  assert.equal(sp.listas.Recepciones.length, 1); assert.equal(sp.listas.Recepciones_Calibres.length, 18);
  assert.equal(sp.listas.Recepciones_Color.length, 4); assert.equal(sp.listas.Recepciones_Defectos.length, 9);
  assert.equal(sp.listas.Recepciones_Lecturas.length, 90);
});
test('reenviar un registro corregido actualiza, no duplica', async () => {
  const { db, sp, reg, deps } = await preparar();
  await sincronizar(deps);
  reg.defectos = reg.defectos.slice(0, 2); reg.cierre.exportable = 88; reg.sync = 'PENDIENTE';
  await db.guardarRegistro(reg); await db.encolar({ tipo: 'REGISTRO', idLocal: reg.idLocal });
  await sincronizar(deps);
  assert.equal(sp.listas.Recepciones.length, 1); assert.equal(sp.listas.Recepciones[0].Exportable, 88);
  assert.equal(sp.listas.Recepciones_Defectos.length, 2);
});
test('mismo lote desde otra tablet queda en CONFLICTO y no se sube', async () => {
  const { db, sp, reg, deps } = await preparar();
  sp.listas.Recepciones = [{ id: '900', IdLocal: 'otra-tablet', Lote: '102778', Especie: 'CAROZO' }];
  const r = await sincronizar(deps);
  assert.deepEqual(r, { subidos: 0, conflictos: 1, pendientes: 0 });
  assert.equal(sp.listas.Recepciones.length, 1); assert.equal((await db.obtenerRegistro(reg.idLocal)).sync, 'CONFLICTO');
  assert.equal((await db.leerCola()).length, 0);
});
test('el mismo lote en otra especie no es conflicto', async () => {
  const { sp, deps } = await preparar();
  sp.listas.Recepciones = [{ id: '900', IdLocal: 'otra', Lote: '102778', Especie: 'CEREZA' }];
  assert.equal((await sincronizar(deps)).subidos, 1);
});
test('sin conexión deja todo en la cola', async () => {
  const { db, sp, reg, deps } = await preparar();
  sp.estado.sinConexion = true;
  assert.deepEqual(await sincronizar(deps), { subidos: 0, conflictos: 0, pendientes: 1 });
  assert.equal((await db.obtenerRegistro(reg.idLocal)).sync, 'PENDIENTE'); assert.equal((await db.leerCola()).length, 1);
});
test('los eventos de historial suben a la lista Historial', async () => {
  const { db, sp, deps } = await preparar();
  await db.encolar({ tipo: 'EVENTO', payload: { idLocal: 'car-1', de: 'BORRADOR', a: 'ENVIADA', usuario: 'a@b.cl', fechaHora: '2026-12-10T10:00:00Z', comentario: '' } });
  await sincronizar(deps);
  assert.deepEqual({ ...sp.listas.Historial[0], id: undefined },
    { id: undefined, Title: 'car-1', IdLocal: 'car-1', De: 'BORRADOR', A: 'ENVIADA', Usuario: 'a@b.cl', FechaHora: '2026-12-10T10:00:00Z', Comentario: '' });
});
test('registrarUso sin señal encola y sube después', async () => {
  const db = crearAlmacen('sync-' + (++n)); const sp = spFalso(); sp.estado.sinConexion = true;
  const deps = { db, sp, versionApp: '1.0.0' };
  await registrarUso('ENVIAR', 'lote 1', { db, usuario: { correo: 'a@b.cl' }, versionApp: '1.0.0' });
  assert.equal((await sincronizar(deps)).pendientes, 1);
  sp.estado.sinConexion = false; await sincronizar(deps);
  assert.equal(sp.listas.Registro_Uso.length, 1);
  assert.equal(sp.listas.Registro_Uso[0].Accion, 'ENVIAR'); assert.equal(sp.listas.Registro_Uso[0].Usuario, 'a@b.cl');
  assert.equal(sp.listas.Registro_Uso[0].VersionApp, '1.0.0');
});
test('descargarCatalogos usa los valores semilla si las listas están vacías', async () => {
  const db = crearAlmacen('sync-' + (++n)); const sp = spFalso();
  await descargarCatalogos({ db, sp });
  assert.equal((await db.leerCatalogo('clasificacion')).version, 1);
  assert.ok((await db.leerCatalogo('defectos')).some(d => d.especie === 'CEREZA' && d.nombre === 'Pitting' && d.activo));
  assert.deepEqual(await db.leerCatalogo('parametros'), { tMin: null, tMax: null });
});
test('descargarCatalogos toma la tabla vigente, defectos, roles y parámetros de SharePoint', async () => {
  const db = crearAlmacen('sync-' + (++n)); const sp = spFalso();
  sp.listas.Tabla_Clasificacion = [
    { id: '1', Version: 1, Vigente: false, Contenido: JSON.stringify(TABLA_SEMILLA) },
    { id: '2', Version: 2, Vigente: true, Contenido: JSON.stringify({ ...TABLA_SEMILLA, version: 2 }) }];
  sp.listas.Catalogo_Defectos = [{ id: '5', Especie: 'CAROZO', Tipo: 'CALIDAD', Defecto: 'Nuevo', Activo: false }];
  sp.listas.Roles = [{ id: '7', Correo: 'Tomas@CylFruit.com', Rol: 'administrador' }];
  sp.listas.RC_Parametros = [{ id: '8', Clave: 'tMax', Valor: '25' }];
  sp.listas.Recepciones = [{ id: '9', IdLocal: 'z', Lote: '55', Especie: 'CEREZA' }];
  await descargarCatalogos({ db, sp });
  assert.equal((await db.leerCatalogo('clasificacion')).version, 2);
  assert.deepEqual(await db.leerCatalogo('defectos'), [{ id: '5', especie: 'CAROZO', tipo: 'CALIDAD', nombre: 'Nuevo', activo: false }]);
  assert.deepEqual(await db.leerCatalogo('roles'), [{ id: '7', correo: 'tomas@cylfruit.com', rol: 'administrador' }]);
  assert.deepEqual(await db.leerCatalogo('parametros'), { tMin: null, tMax: 25 });
  assert.deepEqual(await lotesConocidos('CEREZA', 'otro', { db }), ['55']);
  assert.deepEqual(await lotesConocidos('CEREZA', 'z', { db }), []);
});
test('refrescar trae la devolución con el comentario del validador', async () => {
  const { db, sp, reg, deps } = await preparar(regCereza());
  await sincronizar(deps);
  sp.listas.Recepciones[0].Estado = 'DEVUELTA';
  sp.listas.Historial = [{ id: '50', IdLocal: reg.idLocal, De: 'ENVIADA', A: 'DEVUELTA', FechaHora: '2026-12-10T12:00:00Z', Comentario: 'Revisar calibres' }];
  await refrescarMisRegistros(deps);
  const local = await db.obtenerRegistro(reg.idLocal);
  assert.equal(local.estado, 'DEVUELTA'); assert.equal(local.comentarioDevolucion, 'Revisar calibres');
});
test('un error que no es de conexión en un ítem no bloquea los siguientes', async () => {
  const { db, sp, reg } = await preparar();
  const cola = await db.leerCola(); await db.quitarDeCola(cola[0].clave);
  await db.encolar({ tipo: 'USO', payload: { usuario: 'a@b.cl', accion: 'INICIO_SESION', fechaHora: 'x', versionApp: '1' } });
  await db.encolar({ tipo: 'REGISTRO', idLocal: reg.idLocal });
  const crear = sp.crear.bind(sp);
  sp.crear = async (lista, campos) => { if (lista === 'Registro_Uso') throw new Error('Error de SharePoint (403)'); return crear(lista, campos); };
  const r = await sincronizar({ db, sp, versionApp: '1.0.0' });
  assert.equal(r.subidos, 1); assert.equal(r.pendientes, 1); assert.match(r.error, /403/);
  assert.equal(sp.listas.Recepciones.length, 1);
  assert.deepEqual((await db.leerCola()).map(c => c.tipo), ['USO']);
});
