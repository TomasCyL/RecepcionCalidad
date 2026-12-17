// Lotes recibidos en SDT (los publica el robot en la lista RC_SDT): lectura, estado y llenado de la cabecera.
import { ESPECIES_SDT, sinTildes } from './catalogo.js';
import { PLANTA } from './formularios.js';

// Campos de la cabecera que vienen de SDT cuando el registro se abre desde un lote.
export const CAMPOS_SDT = ['lote', 'fecha', 'horaIngreso', 'productor', 'subEspecie', 'variedad', 'bins'];

const norm = v => String(v ?? '').trim().toUpperCase();
const numero = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function traducir(c) {
  const destino = ESPECIES_SDT[norm(c?.e)];
  const lote = String(c?.l ?? '').trim();
  if (!destino || !lote) return null;
  return { lote, fecha: c.f || null, hora: c.h || null, productor: String(c.p ?? '').trim(), especie: destino[0], subEspecie: destino[1],
    variedad: String(c.v ?? '').trim(), bins: numero(c.b), kilos: numero(c.kg), csg: String(c.csg ?? ''), guia: String(c.g ?? ''),
    hidro: typeof c.hid === 'boolean' ? c.hid : null, cerrado: c.cer === true, enProceso: c.pr === true, tipoRecepcion: String(c.tr ?? ''), planta: String(c.fac ?? '') };
}

// items: filas { Title, Valor } de la lista RC_SDT.
export function desdeLotesSdt(items) {
  let lotes = [];
  let meta = null;
  let error = null;
  const leer = texto => { try { return JSON.parse(texto); } catch { return null; } };
  const orden = t => Number(String(t).split('-')[1]) || 0;
  for (const item of [...(items || [])].sort((a, b) => orden(a.Title) - orden(b.Title))) {
    const titulo = String(item.Title || '');
    if (!titulo.startsWith('lotes-')) continue;
    const valor = leer(item.Valor);
    if (titulo === 'lotes-meta') meta = valor;
    else if (titulo === 'lotes-error') error = valor;
    else if (Array.isArray(valor)) lotes.push(...valor.map(traducir).filter(Boolean));
  }
  // La app es solo para la planta Los Robles: si SDT informa la planta, se dejan solo esos lotes.
  const planta = sinTildes(PLANTA).toUpperCase();
  const dePlanta = lotes.filter(l => sinTildes(l.planta).toUpperCase().includes(planta));
  if (dePlanta.length) lotes = dePlanta;
  const actualizado = meta?.ts || null;
  const errorVigente = error?.error && (!actualizado || String(error.ts) > actualizado) ? String(error.error) : null;
  return { lotes, meta: { actualizado, lotes: lotes.length, aviso: String(meta?.aviso || ''), error: errorVigente } };
}

export function estadoLote(l) {
  if (l.enProceso) return 'A proceso';
  return l.cerrado ? 'Recepcionado' : 'En pesaje';
}

export function lotesPendientes(lotes, especie, registrados) {
  const ya = new Set((registrados || []).map(norm));
  return (lotes || []).filter(l => l.especie === especie && !ya.has(norm(l.lote)));
}

export function buscarLote(lotes, especie, numeroLote) {
  const buscado = norm(numeroLote);
  if (!buscado) return null;
  return (lotes || []).find(l => l.especie === especie && norm(l.lote) === buscado) || null;
}

export function aplicarLote(reg, l, leido) {
  const cab = reg.cabecera;
  const mismo = reg.sdt?.lote === l.lote && cab.variedad === l.variedad;
  cab.lote = l.lote;
  if (l.fecha) cab.fecha = l.fecha;
  if (l.hora) cab.horaIngreso = l.hora;
  cab.productor = l.productor;
  cab.subEspecie = l.subEspecie;
  cab.variedad = l.variedad;
  cab.bins = l.bins;
  if (!mismo) cab.pulpa = null;
  reg.sdt = { lote: l.lote, estado: estadoLote(l), kilos: l.kilos, csg: l.csg, guia: l.guia, hidro: l.hidro, leido };
  return reg;
}

export function soltarLote(reg) {
  reg.sdt = null;
  return reg;
}
