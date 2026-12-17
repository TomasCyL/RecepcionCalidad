// Cola de subida a SharePoint (idempotente) y descarga de catálogos.
import { aFilas } from './mapeo.js';
import { FORMULARIOS } from '../domain/formularios.js';
import { TABLA_SEMILLA } from '../domain/clasificacion.js';
import { leerNumero } from '../domain/numeros.js';
import { desdeCatalogoAgricola } from '../domain/catalogo.js';
import { desdeLotesSdt } from '../domain/lotes.js';

const DETALLE = [['Recepciones_Calibres', 'calibres'], ['Recepciones_Color', 'colores'], ['Recepciones_Defectos', 'defectos'], ['Recepciones_Lecturas', 'lecturas']];
const normLote = v => String(v ?? '').trim().toUpperCase();

async function subirRegistro(reg, { sp, versionApp }) {
  const filas = aFilas(reg, versionApp);
  const propios = await sp.listar('Recepciones', { IdLocal: reg.idLocal });
  if (propios.length) {
    const { IdLocal, ...campos } = filas.cabecera;
    await sp.actualizar('Recepciones', propios[0].id, campos);
  } else {
    const mismoLote = await sp.listar('Recepciones', { Lote: filas.cabecera.Lote, Especie: reg.especie });
    if (mismoLote.some(f => f.IdLocal !== reg.idLocal)) return 'CONFLICTO';
    await sp.crear('Recepciones', filas.cabecera);
  }
  for (const [lista, clave] of DETALLE) {
    const viejas = await sp.listar(lista, { IdLocal: reg.idLocal });
    if (viejas.length) await sp.borrarVarios(lista, viejas.map(f => f.id));
    if (filas[clave].length) await sp.crearVarios(lista, filas[clave].map(f => ({ Title: reg.idLocal, ...f })));
  }
  return 'SUBIDO';
}

export async function sincronizar({ db, sp, versionApp = '' }) {
  const resultado = { subidos: 0, conflictos: 0, pendientes: 0 };
  const cola = await db.leerCola();
  for (let i = 0; i < cola.length; i++) {
    const item = cola[i];
    try {
      if (item.tipo === 'REGISTRO') {
        const reg = await db.obtenerRegistro(item.idLocal);
        if (reg) {
          const fin = await subirRegistro(reg, { sp, versionApp });
          reg.sync = fin;
          await db.guardarRegistro(reg);
          if (fin === 'CONFLICTO') resultado.conflictos += 1; else resultado.subidos += 1;
        }
      } else if (item.tipo === 'EVENTO') {
        const e = item.payload;
        await sp.crear('Historial', { Title: e.idLocal, IdLocal: e.idLocal, De: e.de, A: e.a, Usuario: e.usuario, FechaHora: e.fechaHora, Comentario: e.comentario || '' });
      } else if (item.tipo === 'USO') {
        const u = item.payload;
        await sp.crear('Registro_Uso', { Title: u.accion, Usuario: u.usuario, Accion: u.accion, FechaHora: u.fechaHora, VersionApp: u.versionApp, Detalle: u.detalle || '' });
      }
      await db.quitarDeCola(item.clave);
    } catch (e) {
      if (e.name === 'ErrorSinConexion') { resultado.pendientes += cola.length - i; break; }
      // Un error propio de un ítem (permisos, lista faltante) no debe frenar a los que vienen detrás.
      resultado.pendientes += 1;
      resultado.error ??= e.message;
    }
  }
  return resultado;
}

export function defectosSemilla() {
  return Object.values(FORMULARIOS).flatMap(f => f.defectosSemilla.map(d => ({ id: null, especie: f.especie, tipo: d.tipo, nombre: d.nombre, activo: true })));
}

export async function descargarCatalogos({ db, sp, spAgro = null }) {
  const defectos = await sp.listar('Catalogo_Defectos');
  await db.guardarCatalogo('defectos', defectos.length
    ? defectos.map(d => ({ id: d.id, especie: d.Especie, tipo: d.Tipo, nombre: d.Defecto, activo: d.Activo !== false }))
    : defectosSemilla());

  const tablas = (await sp.listar('Tabla_Clasificacion')).filter(t => t.Vigente).sort((a, b) => b.Version - a.Version);
  await db.guardarCatalogo('clasificacion', tablas.length ? JSON.parse(tablas[0].Contenido) : TABLA_SEMILLA);

  // Productores y variedades: primero el catálogo de SDT que publica Producción Agrícola; si no está, el importado por archivo.
  let productores = [];
  let meta = null;
  if (spAgro) {
    try {
      const filas = [];
      let actualizado = null;
      for (const item of await spAgro.listar('AG_Catalogo')) {
        const titulo = String(item.Title || '');
        if (!titulo.startsWith('catalogo-')) continue;
        let valor;
        try { valor = JSON.parse(item.Valor); } catch { continue; }
        if (titulo === 'catalogo-meta') actualizado = valor?.ts || null;
        else if (Array.isArray(valor)) filas.push(...valor);
      }
      productores = desdeCatalogoAgricola(filas);
      if (productores.length) meta = { origen: 'SDT', filas: productores.length, actualizado };
    } catch (e) {
      if (e.name === 'ErrorSinConexion') throw e;
    }
  }
  if (!productores.length) {
    productores = (await sp.listar('Catalogo_Productores')).filter(p => p.Activo !== false)
      .map(p => ({ especie: p.Especie, subEspecie: null, productor: p.Productor, variedad: p.Variedad, pulpa: p.Pulpa || null }));
    meta = { origen: 'ARCHIVO', filas: productores.length, actualizado: null };
  }
  await db.guardarCatalogo('productores', productores);
  await db.guardarCatalogo('productoresMeta', meta);

  const roles = await sp.listar('Roles');
  await db.guardarCatalogo('roles', roles.map(r => ({ id: r.id, correo: String(r.Correo || '').trim().toLowerCase(), rol: String(r.Rol || '').trim().toLowerCase() })));

  const parametros = { tMin: null, tMax: null };
  for (const p of await sp.listar('RC_Parametros')) if (p.Clave in parametros) parametros[p.Clave] = leerNumero(p.Valor);
  await db.guardarCatalogo('parametros', parametros);

  // Lotes recibidos en SDT (los deja el robot). Si la lista aún no existe, la app sigue con ingreso manual.
  try {
    const { lotes, meta: metaLotes } = desdeLotesSdt(await sp.listar('RC_SDT'));
    await db.guardarCatalogo('lotesSdt', lotes);
    await db.guardarCatalogo('lotesSdtMeta', metaLotes);
  } catch (e) {
    if (e.name === 'ErrorSinConexion') throw e;
    await db.guardarCatalogo('lotesSdt', []);
    await db.guardarCatalogo('lotesSdtMeta', { actualizado: null, lotes: 0, aviso: '', error: e.message });
  }

  const recepciones = await sp.listar('Recepciones', {}, ['IdLocal', 'Lote', 'Especie']);
  await db.guardarCatalogo('lotes', recepciones.map(r => ({ idLocal: r.IdLocal, lote: r.Lote, especie: r.Especie })));
}

// Lotes ya registrados (en SharePoint según la última descarga, más los de esta tablet).
export async function lotesConocidos(especie, excluirIdLocal, { db }) {
  const remotos = ((await db.leerCatalogo('lotes')) || [])
    .filter(l => l.especie === especie && l.idLocal !== excluirIdLocal).map(l => String(l.lote));
  const locales = await db.lotesLocales(especie, excluirIdLocal);
  return [...new Map([...remotos, ...locales].map(l => [normLote(l), l])).values()];
}

// Trae el estado actual de los registros de esta tablet (por ejemplo, una devolución del validador).
export async function refrescarMisRegistros({ db, sp }) {
  for (const reg of await db.listarRegistros()) {
    if (reg.sync !== 'SUBIDO' || reg.estado === 'VALIDADA') continue;
    const [fila] = await sp.listar('Recepciones', { IdLocal: reg.idLocal });
    if (!fila || fila.Estado === reg.estado) continue;
    reg.estado = fila.Estado;
    if (fila.Estado === 'DEVUELTA') {
      const hist = (await sp.listar('Historial', { IdLocal: reg.idLocal })).filter(h => h.A === 'DEVUELTA')
        .sort((a, b) => (a.FechaHora < b.FechaHora ? 1 : -1));
      reg.comentarioDevolucion = hist[0]?.Comentario || '';
    }
    await db.guardarRegistro(reg);
  }
}
