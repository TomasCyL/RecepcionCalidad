// Almacenamiento local en la tablet (IndexedDB): borradores, cola de subida y catálogos.
import { FORMULARIOS } from '../domain/formularios.js';

const pedir = req => new Promise((ok, mal) => { req.onsuccess = () => ok(req.result); req.onerror = () => mal(req.error); });

export function crearAlmacen(nombreBase = 'recepcion-calidad') {
  let conexion = null;

  function abrirDB() {
    if (conexion) return conexion;
    conexion = new Promise((ok, mal) => {
      const req = indexedDB.open(nombreBase, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('registros', { keyPath: 'idLocal' });
        db.createObjectStore('cola', { keyPath: 'clave', autoIncrement: true });
        db.createObjectStore('catalogos', { keyPath: 'nombre' });
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => mal(req.error);
    });
    return conexion;
  }

  async function almacen(nombre, modo = 'readonly') {
    return (await abrirDB()).transaction(nombre, modo).objectStore(nombre);
  }

  function nuevoRegistro(especie, usuario) {
    const f = FORMULARIOS[especie];
    const ahora = new Date().toISOString();
    return {
      idLocal: crypto.randomUUID(), especie, estado: 'BORRADOR', formulario: f.codigo, version: f.version,
      cabecera: { fecha: ahora.slice(0, 10), horaIngreso: null, lote: '', productor: '', subEspecie: null, variedad: '', pulpa: null,
        bins: null, numPlanilla: null, tPulpa: null },
      transporte: null, totalMuestra: null, calibres: {}, colores: {}, defectos: [], lecturas: null,
      controles: { hidrocoolerCampo: null, esponjasMojadas: null, danoLarvario: null, polilla: null },
      cierre: { exportable: null, velocidadProceso: null, observacion: '', instrumentos: [] },
      nota: null, creadoPor: usuario.correo, creadoEl: ahora, actualizadoEl: ahora, sync: 'LOCAL',
    };
  }

  async function guardarRegistro(reg) {
    reg.actualizadoEl = new Date().toISOString();
    await pedir((await almacen('registros', 'readwrite')).put(reg));
  }

  async function obtenerRegistro(idLocal) {
    return pedir((await almacen('registros')).get(idLocal));
  }

  async function listarRegistros(filtro = {}) {
    const todos = await pedir((await almacen('registros')).getAll());
    return todos
      .filter(r => (!filtro.estado || r.estado === filtro.estado) && (!filtro.fecha || r.cabecera.fecha === filtro.fecha))
      .sort((a, b) => (a.actualizadoEl < b.actualizadoEl ? 1 : -1));
  }

  async function eliminarRegistro(idLocal) {
    await pedir((await almacen('registros', 'readwrite')).delete(idLocal));
  }

  async function lotesLocales(especie, excluirIdLocal) {
    return (await listarRegistros())
      .filter(r => r.especie === especie && r.idLocal !== excluirIdLocal && String(r.cabecera.lote || '').trim() !== '')
      .map(r => String(r.cabecera.lote).trim());
  }

  async function guardarCatalogo(nombre, datos) {
    await pedir((await almacen('catalogos', 'readwrite')).put({ nombre, datos, actualizadoEl: new Date().toISOString() }));
  }

  async function leerCatalogo(nombre) {
    const fila = await pedir((await almacen('catalogos')).get(nombre));
    return fila ? fila.datos : null;
  }

  async function leerCola() {
    return pedir((await almacen('cola')).getAll());
  }

  async function encolar(item) {
    if (item.tipo === 'REGISTRO' && (await leerCola()).some(c => c.tipo === 'REGISTRO' && c.idLocal === item.idLocal)) return;
    await pedir((await almacen('cola', 'readwrite')).add(item));
  }

  async function quitarDeCola(clave) {
    await pedir((await almacen('cola', 'readwrite')).delete(clave));
  }

  return { abrirDB, nuevoRegistro, guardarRegistro, obtenerRegistro, listarRegistros, eliminarRegistro, lotesLocales,
    guardarCatalogo, leerCatalogo, encolar, leerCola, quitarDeCola };
}

let porDefecto = null;
export const almacenLocal = () => (porDefecto ??= crearAlmacen());
