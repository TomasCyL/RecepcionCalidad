// Nota de clasificación de la recepción: tramos por factor, agrupación de defectos y nota final.
import { porcentaje, ssPromedioGeneral } from './calculos.js';
import { formatoNumero } from './numeros.js';

export const NOTAS = {
  CAROZO: ['Premium', 'Especial', 'Convencional', 'Objetado', 'Rechazado'],
  CEREZA: ['0', '1', '2', '3', '4 (Objetado)', '5 (Rechazado)'],
};

const esNumero = v => typeof v === 'number' && Number.isFinite(v);

// Notación compacta: '<4', '<=4', '>16', '>=18', '[4,6]', '(6,10]', '[12,14)'.
export function leerTramo(texto) {
  const t = texto.replace(/\s/g, '');
  let m;
  if ((m = t.match(/^(<=|<|>=|>)(-?[\d.]+)$/))) {
    const n = Number(m[2]);
    if (m[1][0] === '<') return { desde: null, hasta: n, incluyeDesde: false, incluyeHasta: m[1] === '<=' };
    return { desde: n, hasta: null, incluyeDesde: m[1] === '>=', incluyeHasta: false };
  }
  if ((m = t.match(/^([\[(])(-?[\d.]+),(-?[\d.]+)([\])])$/))) {
    return { desde: Number(m[2]), hasta: Number(m[3]), incluyeDesde: m[1] === '[', incluyeHasta: m[4] === ']' };
  }
  throw new Error(`Tramo no reconocido: ${texto}`);
}

const fila = (especie, factores, tramos) =>
  factores.flatMap(factor => tramos.map((t, nota) => ({ especie, factor, nota, ...leerTramo(t) })));

const DEF_CAROZO = ['<4', '[4,6]', '(6,10]', '(10,15]', '>15'];
const DEF_CEREZA = ['<=2', '(2,6]', '(6,8]', '(8,10]', '(10,15)', '>=15'];
const PUD_CEREZA = ['[0,0]', '(0,4]', '(4,8]', '(8,10]', '(10,15)', '>=15'];

const grupo = (especie, factor, origen, defectos = []) => ({ especie, factor, origen, defectos });

export const TABLA_SEMILLA = {
  version: 1,
  tramos: [
    ...fila('CAROZO', ['Sólidos solubles'], ['>16', '[14,16]', '[12,14)', '[10,12)', '<10']),
    ...fila('CAROZO', ['Fruta verde'], ['<6', '[6,8]', '(8,10]', '(10,40]', '>40']),
    ...fila('CAROZO', ['Machucón', 'Herida abierta'], DEF_CAROZO),
    ...fila('CAROZO', ['Pudrición'], ['<2', '[2,4]', '(4,6]', '(6,10]', '>10']),
    ...fila('CAROZO', ['Sobre maduro', 'Partidura', 'Carozo partido', 'Blando'], DEF_CAROZO),
    ...fila('CAROZO', ['Exportable'], ['>85', '[77,85]', '[61,77)', '[40,61)', '<40']),
    ...fila('CEREZA', ['Sólidos solubles'], ['>=18', '[16,18)', '[14,16)', '[12,14)', '[10,12)', '<10']),
    ...fila('CEREZA', ['Sin pedicelo'], ['<=4', '(4,10]', '(10,12]', '(12,14]', '(14,16]', '>16']),
    ...fila('CEREZA', ['Partidura'], DEF_CEREZA),
    ...fila('CEREZA', ['Pudrición', 'Daño de pájaro'], PUD_CEREZA),
    ...fila('CEREZA', ['Fruta blanda', 'Machucón'], DEF_CEREZA),
    ...fila('CEREZA', ['Exportable'], ['>85', '[80,85]', '[75,80)', '[60,75)', '[40,60)', '<40']),
  ],
  agrupacion: [
    grupo('CAROZO', 'Sólidos solubles', 'SS'),
    grupo('CAROZO', 'Fruta verde', 'DEFECTOS', ['Color de fondo verde']),
    grupo('CAROZO', 'Machucón', 'DEFECTOS', ['Machucón']),
    grupo('CAROZO', 'Herida abierta', 'DEFECTOS', ['Heridas abiertas']),
    grupo('CAROZO', 'Pudrición', 'DEFECTOS', ['Pudrición', 'Pudrición Penicillium']),
    grupo('CAROZO', 'Sobre maduro', 'DEFECTOS', ['Sobremadurez']),
    grupo('CAROZO', 'Partidura', 'DEFECTOS', ['Partidura de quilla', 'Partidura peduncular']),
    grupo('CAROZO', 'Carozo partido', 'DEFECTOS', ['Carozo partido']),
    grupo('CAROZO', 'Blando', 'DEFECTOS', ['Fruta blanda', 'Punta blanda', 'Hombro blando']),
    grupo('CAROZO', 'Exportable', 'EXPORTABLE'),
    grupo('CEREZA', 'Sólidos solubles', 'SS'),
    grupo('CEREZA', 'Sin pedicelo', 'DEFECTOS', ['Sin pedicelo']),
    grupo('CEREZA', 'Partidura', 'DEFECTOS', ['Partidura <50', 'Partidura apical', 'Partidura de agua', 'Sutura abierta >50']),
    grupo('CEREZA', 'Pudrición', 'DEFECTOS', ['Pudrición parda', 'Pudrición negra']),
    grupo('CEREZA', 'Daño de pájaro', 'DEFECTOS', ['Daño de pájaro']),
    grupo('CEREZA', 'Fruta blanda', 'DEFECTOS', ['Fruta blanda']),
    grupo('CEREZA', 'Machucón', 'DEFECTOS', ['Machucón']),
    grupo('CEREZA', 'Exportable', 'EXPORTABLE'),
  ],
};

export function valorFactor(reg, g) {
  if (g.origen === 'SS') return ssPromedioGeneral(reg);
  if (g.origen === 'EXPORTABLE') return esNumero(reg.cierre?.exportable) ? reg.cierre.exportable : null;
  const frutos = (reg.defectos || []).filter(d => g.defectos.includes(d.nombre)).reduce((s, d) => s + (esNumero(d.frutos) ? d.frutos : 0), 0);
  return porcentaje(frutos, reg.totalMuestra);
}

export function contiene(t, v) {
  const sobre = t.desde === null || v > t.desde || (t.incluyeDesde && v === t.desde);
  const bajo = t.hasta === null || v < t.hasta || (t.incluyeHasta && v === t.hasta);
  return sobre && bajo;
}

export function textoTramo(t) {
  const n = v => formatoNumero(v, Number.isInteger(v) ? 0 : 1);
  if (t.desde === null) return `${t.incluyeHasta ? 'hasta' : 'menos de'} ${n(t.hasta)}`;
  if (t.hasta === null) return `${t.incluyeDesde ? n(t.desde) + ' o más' : 'más de ' + n(t.desde)}`;
  if (t.desde === t.hasta) return n(t.desde);
  return `${t.incluyeDesde ? '' : 'más de '}${n(t.desde)} a ${t.incluyeHasta ? '' : 'menos de '}${n(t.hasta)}`;
}

export function calcularNota(reg, tabla) {
  const detalle = [];
  for (const g of tabla.agrupacion.filter(a => a.especie === reg.especie)) {
    const valor = valorFactor(reg, g);
    if (valor === null) continue;
    const tramo = tabla.tramos.find(t => t.especie === reg.especie && t.factor === g.factor && contiene(t, valor));
    if (!tramo) continue;
    detalle.push({ factor: g.factor, valor, nota: tramo.nota, tramo: textoTramo(tramo) });
  }
  if (!detalle.length) return null;
  const peor = detalle.reduce((a, b) => (b.nota > a.nota ? b : a));
  return { final: peor.nota, factorDecisivo: peor.factor, detalle, versionTabla: tabla.version };
}

// Revisa que cada factor cubra todo su eje sin huecos ni cruces.
export function revisarTabla(tabla, especie) {
  const hallazgos = [];
  for (const g of tabla.agrupacion.filter(a => a.especie === especie)) {
    const tramos = tabla.tramos.filter(t => t.especie === especie && t.factor === g.factor);
    const max = g.origen === 'SS' ? 40 : 100;
    const cortes = [...new Set([0, max, ...tramos.flatMap(t => [t.desde, t.hasta]).filter(v => v !== null && v >= 0 && v <= max)])].sort((a, b) => a - b);
    const puntos = [];
    cortes.forEach((c, i) => { puntos.push([c, c]); if (i < cortes.length - 1) puntos.push([c, cortes[i + 1]]); });
    let abierto = null;
    const cerrar = () => { if (abierto) { hallazgos.push(abierto); abierto = null; } };
    for (const [a, b] of puntos) {
      const n = tramos.filter(t => contiene(t, (a + b) / 2)).length;
      const tipo = n === 0 ? 'HUECO' : n > 1 ? 'CRUCE' : null;
      if (!tipo) { cerrar(); continue; }
      if (abierto && abierto.tipo === tipo) abierto.hasta = b;
      else { cerrar(); abierto = { factor: g.factor, tipo, desde: a, hasta: b }; }
    }
    cerrar();
  }
  return hallazgos;
}
