// Cálculos de la planilla: porcentajes, sumatorias y promedios.

const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const esNumero = v => typeof v === 'number' && Number.isFinite(v);

export function porcentaje(frutos, total) {
  if (!esNumero(frutos) || !esNumero(total) || total <= 0) return null;
  return r2((frutos / total) * 100);
}

export function sumaFrutos(mapa) {
  return Object.values(mapa || {}).reduce((s, v) => s + (esNumero(v) ? v : 0), 0);
}

export function totalesDefectos(reg) {
  const suma = tipo => (reg.defectos || []).filter(d => d.tipo === tipo).reduce((s, d) => s + (esNumero(d.frutos) ? d.frutos : 0), 0);
  const calidad = suma('CALIDAD');
  const condicion = suma('CONDICION');
  const fila = frutos => ({ frutos, pct: porcentaje(frutos, reg.totalMuestra) });
  return { calidad: fila(calidad), condicion: fila(condicion), total: fila(calidad + condicion) };
}

function lecturasValidas(reg) {
  return Array.isArray(reg.lecturas) ? reg.lecturas.filter(l => esNumero(l.valor)) : [];
}

export function promediosLecturas(reg) {
  const acum = {};      // grupo -> punto -> [suma, n]
  const gen = {};       // punto -> [suma, n]
  for (const l of lecturasValidas(reg)) {
    const g = (acum[l.grupo] ??= {});
    const a = (g[l.punto] ??= [0, 0]); a[0] += l.valor; a[1] += 1;
    const b = (gen[l.punto] ??= [0, 0]); b[0] += l.valor; b[1] += 1;
  }
  const cerrar = m => Object.fromEntries(Object.entries(m).map(([k, [s, n]]) => [k, r2(s / n)]));
  return {
    porGrupo: Object.fromEntries(Object.entries(acum).map(([g, m]) => [g, cerrar(m)])),
    general: cerrar(gen),
  };
}

export function ssPromedioGeneral(reg) {
  const v = promediosLecturas(reg).general['SS'];
  return v === undefined ? null : v;
}

// % de precalibre: frutos del calibre PC sobre el total de la muestra.
export function precalibrePct(reg) {
  return porcentaje(reg.calibres?.PC ?? 0, reg.totalMuestra);
}

// % exportable: cien menos el total de defectos de calidad y condición, menos el precalibre. No se digita.
export function exportableCalculado(reg) {
  const defectos = totalesDefectos(reg).total.pct;
  const precalibre = precalibrePct(reg);
  return defectos === null || precalibre === null ? null : r2(Math.max(0, 100 - defectos - precalibre));
}
