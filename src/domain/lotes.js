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

// La app es solo para la planta Los Robles: si SDT informa la planta, se dejan solo esos lotes.
function soloPlanta(lotes) {
  const planta = sinTildes(PLANTA).toUpperCase();
  const dePlanta = lotes.filter(l => sinTildes(l.planta).toUpperCase().includes(planta));
  return dePlanta.length ? dePlanta : lotes;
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
  lotes = soloPlanta(lotes);
  const actualizado = meta?.ts || null;
  const errorVigente = error?.error && (!actualizado || String(error.ts) > actualizado) ? String(error.error) : null;
  return { lotes, meta: { actualizado, lotes: lotes.length, aviso: String(meta?.aviso || ''), error: errorVigente } };
}

const DIAS_ATRAS = 3;            // los mismos días que publica el robot
const fechaIso = v => {
  const s = String(v ?? '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const local = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  return local ? `${local[3]}-${local[2]}-${local[1]}` : null;
};
const horaCorta = v => { const m = String(v ?? '').match(/(\d{1,2}):(\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
const diaChile = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

// filas: informe «Existencia Lote» de SDT, una fila por bin. Deja un registro por lote recibido, el más reciente primero.
export function desdeExistenciaSdt(filas, ahora = new Date()) {
  const hasta = diaChile(ahora);
  const desde = diaChile(new Date(ahora.getTime() - DIAS_ATRAS * 86400000));
  const lotes = new Map();
  for (const f of filas || []) {
    if (norm(f?.OrigenLote) !== 'RECEPCION') continue;        // fuera comercial, desecho y precalibre que salen del packing
    const lote = String(f.Lote ?? '').trim();
    const fecha = fechaIso(f.Fecha);
    if (!lote || !fecha || fecha < desde || fecha > hasta) continue;
    const hora = horaCorta(f.HoraRececepcion ?? f.HoraRecepcion);
    let l = lotes.get(lote);
    if (!l) {
      const hidro = norm(f.ConHidro);
      l = { l: lote, f: fecha, h: hora, p: f.NomProductor, e: f.NomEspecie, v: f.NomVariedad, b: 0, kg: 0, csg: f.CSG, g: f.GuiaSII,
        hid: hidro ? ['SI', 'SÍ', 'S', '1', 'TRUE'].includes(hidro) : null, fac: f.NomFacilitie, vistos: new Set() };
      lotes.set(lote, l);
    }
    if (hora && (!l.h || hora < l.h)) l.h = hora;
    const bin = String(f.CorrelativoBin ?? '').trim() || `fila-${l.vistos.size}`;
    if (l.vistos.has(bin)) continue;
    l.vistos.add(bin);
    l.b += 1;
    l.kg = Math.round((l.kg + (Number(f.KilosBin) || 0)) * 10) / 10;
  }
  // Este informe no dice si la recepción está cerrada: queda sin dato en vez de suponerlo.
  return soloPlanta([...lotes.values()].map(l => traducir(l)).filter(Boolean).map(l => ({ ...l, cerrado: null })))
    .sort((a, b) => `${b.fecha} ${b.hora || ''} ${b.lote}`.localeCompare(`${a.fecha} ${a.hora || ''} ${a.lote}`));
}

// Junta lo que publicó el robot con la última lectura a pedido. Manda la lectura más nueva; la otra solo completa.
export function combinarLotes(robot, pedido) {
  if (!pedido?.meta?.actualizado) return robot;
  const instante = m => (m?.actualizado ? new Date(m.actualizado).getTime() : 0);
  if (instante(robot.meta) >= instante(pedido.meta)) return robot;
  const delRobot = new Map(robot.lotes.map(l => [norm(l.lote), l]));
  const lotes = pedido.lotes.map(l => {
    const r = delRobot.get(norm(l.lote));
    delRobot.delete(norm(l.lote));
    // Si parte del lote ya entró a proceso, la existencia trae menos bins que los recibidos: se conservan los recibidos.
    return r && (r.bins ?? 0) > (l.bins ?? 0) ? { ...l, bins: r.bins, kilos: r.kilos, enProceso: true } : l;
  });
  // Lo que estaba en el robot y ya no está en existencia salió de cámara hacia el proceso.
  const desde = diaChile(new Date(instante(pedido.meta) - DIAS_ATRAS * 86400000));
  for (const l of delRobot.values()) if (l.fecha && l.fecha >= desde) lotes.push({ ...l, enProceso: true });
  return { lotes, meta: { ...pedido.meta, lotes: lotes.length } };
}

export function estadoLote(l) {
  if (l.enProceso) return 'A proceso';
  if (l.cerrado === null) return 'Recibido';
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
