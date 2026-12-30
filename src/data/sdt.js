// Lectura de SDT a pedido, directo desde la app. Usa el usuario y la clave de SDT de quien registra:
// quedan solo en la memoria de la app mientras está abierta. Nunca se guardan ni se envían a otro lugar que no sea SDT.
import { ErrorSinConexion } from './graph.js';
import { desdeExistenciaSdt } from '../domain/lotes.js';

const URL_EXISTENCIA = 'https://apicloudfruit.cylfruit.com/produccion/cb/CB_GenerarDataReportes/InformeExistenciaLote/1/%20/%20/%20/json/10125/0';
const ESPERA_MS = 60000;

export class ErrorAccesoSdt extends Error {
  constructor(mensaje = 'SDT no aceptó el usuario o la clave.') { super(mensaje); this.name = 'ErrorAccesoSdt'; }
}

let acceso = null;
export const hayAccesoSdt = () => acceso !== null;
export function usarAccesoSdt(usuario, clave) {
  acceso = 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(`${usuario}:${clave}`)));
}
export function olvidarAccesoSdt() { acceso = null; }

// Devuelve { lotes, meta } con lo que hay ahora en SDT.
export async function leerLotesSdt({ pedir = fetch, conectado = () => navigator.onLine, ahora = () => new Date() } = {}) {
  if (!conectado()) throw new ErrorSinConexion('Sin conexión: no se puede leer SDT.');
  if (!acceso) throw new ErrorAccesoSdt('Falta entrar con el usuario de SDT.');
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
  const inicio = ahora();
  let datos;
  try {
    // SDT a veces responde desde caché: el parámetro con la hora fuerza datos frescos.
    const resp = await pedir(`${URL_EXISTENCIA}?_=${inicio.getTime()}`, { headers: { Accept: 'application/json', Authorization: acceso }, credentials: 'omit', cache: 'no-store', signal: corte.signal });
    if (resp.status === 401 || resp.status === 403) { acceso = null; throw new ErrorAccesoSdt(); }
    if (!resp.ok) throw new Error(`SDT respondió con el error ${resp.status}. Intenta de nuevo.`);
    datos = await resp.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('SDT se demoró más de un minuto en responder. Intenta de nuevo.');
    if (e.name === 'TypeError') throw new Error('No se pudo llegar a SDT. Revisa la conexión e intenta de nuevo.');
    if (e.name === 'SyntaxError') throw new Error('SDT entregó una respuesta que no se pudo leer. Intenta de nuevo.');
    throw e;
  } finally { clearTimeout(reloj); }
  const filas = Array.isArray(datos) ? datos : datos?.Data;
  if (!Array.isArray(filas) || !filas.length) throw new Error('SDT no entregó lotes. Intenta de nuevo.');
  const lotes = desdeExistenciaSdt(filas, inicio);
  return { lotes, meta: { actualizado: inicio.toISOString(), lotes: lotes.length, aviso: '', error: null } };
}
