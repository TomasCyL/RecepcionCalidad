// Reglas que se revisan antes de enviar un registro.
import { buscarLote } from './lotes.js';
import { FORMULARIOS } from './formularios.js';
import { sumaFrutos } from './calculos.js';

const esNumero = v => typeof v === 'number' && Number.isFinite(v);
const vacio = v => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
const normLote = v => String(v ?? '').trim().toUpperCase();

const ETIQUETAS = {
  fecha: 'fecha', horaIngreso: 'hora de ingreso', lote: 'lote', productor: 'productor', variedad: 'variedad', bins: 'bins',
  tPulpa: 'temperatura de pulpa', subEspecie: 'especie', numPlanilla: 'número de planilla',
};

export function validarRegistro(reg, ctx = {}) {
  const f = FORMULARIOS[reg.especie];
  const errores = [];
  const avisos = [];
  const err = (codigo, seccion, mensaje) => errores.push({ codigo, seccion, mensaje });
  const avi = (codigo, seccion, mensaje) => avisos.push({ codigo, seccion, mensaje });
  const cab = reg.cabecera || {};

  // Cabecera
  const faltan = f.cabecera.filter(c => vacio(cab[c]));
  if (faltan.length) err('CABECERA_INCOMPLETA', 'cabecera', `Falta completar: ${faltan.map(c => ETIQUETAS[c]).join(', ')}.`);
  if (cab.subEspecie === 'Nectarín' && vacio(cab.pulpa)) err('PULPA_FALTANTE', 'cabecera', 'En nectarines hay que indicar el color de pulpa.');
  const lote = normLote(cab.lote);
  if (lote && (ctx.lotesExistentes || []).map(normLote).includes(lote)) {
    err('LOTE_DUPLICADO', 'cabecera', `El lote ${cab.lote} ya tiene un registro de ${f.nombre.toLowerCase()}.`);
  }

  // Muestra, calibres y color
  const total = reg.totalMuestra;
  if (!esNumero(total) || total <= 0) {
    err('MUESTRA_VACIA', 'calibres', 'Falta el total de frutos de la muestra.');
  } else {
    const sc = sumaFrutos(reg.calibres);
    if (sc !== total) err('CALIBRES_NO_SUMAN', 'calibres', `Los calibres suman ${sc} frutos y la muestra es de ${total}.`);
    const so = sumaFrutos(reg.colores);
    if (so !== total) err('COLOR_NO_SUMA', 'color', `El color suma ${so} frutos y la muestra es de ${total}.`);
    for (const d of reg.defectos || []) {
      if (esNumero(d.frutos) && d.frutos > total) err('DEFECTO_SUPERA_MUESTRA', 'defectos', `«${d.nombre}» tiene más frutos que la muestra.`);
    }
  }

  const sinFrutos = (reg.defectos || []).filter(d => !esNumero(d.frutos) || d.frutos <= 0);
  if (sinFrutos.length) err('DEFECTO_SIN_FRUTOS', 'defectos', `Falta el número de frutos en: ${sinFrutos.map(d => d.nombre).join(', ')}. Complétalo o quita el defecto.`);

  // Secciones plegables
  if (f.secciones.some(s => s.id === 'transporte') && reg.transporte !== 'NO_APLICA') {
    const t = reg.transporte;
    const completo = t && !vacio(t.tipo) && !vacio(t.cobertura) && typeof t.reflectante === 'boolean' && typeof t.termo === 'boolean'
      && (!t.termo || esNumero(t.seteo));
    if (!completo) err('SECCION_A_MEDIAS', 'transporte', 'Transporte: complétalo entero o márcalo como «No aplica».');
  }
  if (reg.lecturas !== 'NO_APLICA') {
    if (!Array.isArray(reg.lecturas) || !lecturasCompletas(reg.lecturas, f.gruposLectura)) {
      err('SECCION_A_MEDIAS', 'lecturas', 'Lecturas: completa los grupos que empezaste o marca la sección como «No aplica».');
    }
  }

  // Valores imposibles
  const numeros = [
    ...Object.values(reg.calibres || {}), ...Object.values(reg.colores || {}), ...(reg.defectos || []).map(d => d.frutos),
    ...(Array.isArray(reg.lecturas) ? reg.lecturas.map(l => l.valor) : []), cab.bins, total,
  ].filter(esNumero);
  if (numeros.some(n => n < 0)) err('VALOR_IMPOSIBLE', 'calibres', 'Hay valores negativos.');

  // Controles y cierre
  const ctrl = reg.controles || {};
  const exigidos = reg.especie === 'CEREZA' ? [] : ['polilla'];
  if (exigidos.some(c => typeof ctrl[c] !== 'boolean')) err('CONTROLES_INCOMPLETOS', 'controles', 'Falta responder los controles (sí o no).');

  // Avisos
  const p = ctx.parametros || {};
  if (esNumero(cab.tPulpa) && ((esNumero(p.tMin) && cab.tPulpa < p.tMin) || (esNumero(p.tMax) && cab.tPulpa > p.tMax))) {
    avi('TEMPERATURA_FUERA_DE_RANGO', 'cabecera', 'La temperatura de pulpa está fuera del rango definido.');
  }
  // El lote no está entre los recibidos que informa SDT (solo se compara si esa lista está cargada).
  if (ctx.lotesSdt?.length && String(cab.lote ?? '').trim() && !buscarLote(ctx.lotesSdt, reg.especie, cab.lote)) {
    avi('LOTE_NO_EN_SDT', 'cabecera', `El lote ${cab.lote} no aparece entre los recibidos en SDT. Revisa el número.`);
  }
  return { errores, avisos };
}

function lecturasCompletas(lecturas, g) {
  const porGrupo = g.tipo === 'SS_POR_COLOR' ? g.lecturasPorGrupo : g.frutosPorGrupo;
  let algunGrupo = false;
  for (const grupo of g.grupos) {
    const delGrupo = lecturas.filter(l => l.grupo === grupo && g.puntos.includes(l.punto) && esNumero(l.valor));
    if (delGrupo.length === 0) continue;
    algunGrupo = true;
    // Sólidos solubles por color (cereza): valen las lecturas que haya, hasta el máximo. Las presiones de carozo van completas.
    if (g.tipo === 'SS_POR_COLOR') continue;
    for (const punto of g.puntos) {
      if (delGrupo.filter(l => l.punto === punto).length !== porGrupo) return false;
    }
  }
  return algunGrupo;
}
