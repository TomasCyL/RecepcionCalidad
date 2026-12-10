// Vista de solo lectura de un registro, con el orden de la planilla. Se usa en el resumen, el detalle y el PDF.
import { h } from './dom.js';
import { pct, num } from './campos.js';
import { FORMULARIOS, PLANTA } from '../domain/formularios.js';
import { porcentaje, sumaFrutos, totalesDefectos, promediosLecturas } from '../domain/calculos.js';
import { NOTAS } from '../domain/clasificacion.js';

const dato = (etiqueta, valor) => h('div', { class: 'dato' }, h('span', {}, etiqueta), h('strong', {}, valor === null || valor === undefined || valor === '' ? '—' : String(valor)));
const siNoTexto = v => (v === true ? 'Sí' : v === false ? 'No' : '—');
const fechaCL = iso => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '—');

export function tarjetaNota(especie, nota) {
  if (!nota) return h('section', { class: 'nota-tarjeta sin' }, h('h2', {}, 'Nota de clasificación'), h('p', {}, 'Todavía no hay datos suficientes para calcular la nota.'));
  return h('section', { class: `nota-tarjeta nivel-${Math.min(nota.final, 5)}` },
    h('h2', {}, 'Nota de clasificación'),
    h('p', { class: 'nota-final' }, NOTAS[especie][nota.final]),
    h('p', {}, `Definida por: ${nota.factorDecisivo}. Tabla versión ${nota.versionTabla}.`),
    h('table', { class: 'tabla' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Factor'), h('th', {}, 'Valor'), h('th', {}, 'Tramo'), h('th', {}, 'Nota'))),
      h('tbody', {}, nota.detalle.map(d => h('tr', { class: d.factor === nota.factorDecisivo ? 'decisivo' : '' },
        h('td', {}, d.factor), h('td', {}, num(d.valor)), h('td', {}, d.tramo), h('td', {}, NOTAS[especie][d.nota]))))));
}

function tablaFrutos(titulo, claves, mapa, total) {
  return h('table', { class: 'tabla' },
    h('thead', {}, h('tr', {}, h('th', {}, titulo), h('th', {}, 'N° frutos'), h('th', {}, '%'))),
    h('tbody', {}, claves.map(k => h('tr', {}, h('td', {}, k), h('td', {}, mapa[k] ?? 0), h('td', {}, pct(porcentaje(mapa[k] ?? 0, total)))))),
    h('tfoot', {}, h('tr', {}, h('th', {}, 'Total'), h('th', {}, sumaFrutos(mapa)), h('th', {}, pct(porcentaje(sumaFrutos(mapa), total))))));
}

function tablaDefectos(titulo, lista, total, fila) {
  return h('table', { class: 'tabla' },
    h('thead', {}, h('tr', {}, h('th', {}, titulo), h('th', {}, 'N° frutos'), h('th', {}, '%'))),
    h('tbody', {}, lista.length ? lista.map(d => h('tr', {}, h('td', {}, d.nombre), h('td', {}, d.frutos ?? '—'), h('td', {}, pct(porcentaje(d.frutos, total)))))
      : h('tr', {}, h('td', { colSpan: 3 }, 'Sin defectos registrados'))),
    h('tfoot', {}, h('tr', {}, h('th', {}, 'Total'), h('th', {}, fila.frutos), h('th', {}, pct(fila.pct)))));
}

function bloqueLecturas(reg, f) {
  if (reg.lecturas === 'NO_APLICA') return h('p', {}, 'No aplica en esta recepción.');
  if (!Array.isArray(reg.lecturas) || !reg.lecturas.length) return h('p', {}, 'Sin lecturas.');
  const g = f.gruposLectura;
  const p = promediosLecturas(reg);
  const puntos = g.tipo === 'SS_POR_COLOR' ? ['SS', 'Firmeza'] : g.puntos;
  const nombre = x => (x === 'SS' ? 'Sólidos solubles' : x);
  const lecturasDe = (grupo, punto) => reg.lecturas.filter(l => l.grupo === grupo && l.punto === punto).sort((a, b) => a.fruto - b.fruto).map(l => num(l.valor)).join(' · ');
  return h('table', { class: 'tabla' },
    h('thead', {}, h('tr', {}, h('th', {}, g.tipo === 'SS_POR_COLOR' ? 'Grupo de color' : 'Tamaño'), h('th', {}, 'Medición'), h('th', {}, 'Lecturas'), h('th', {}, 'Promedio'))),
    h('tbody', {}, g.grupos.filter(grupo => p.porGrupo[grupo]).flatMap(grupo => puntos.filter(x => p.porGrupo[grupo][x] !== undefined).map(x =>
      h('tr', {}, h('td', {}, grupo), h('td', {}, nombre(x)), h('td', {}, lecturasDe(grupo, x)), h('td', {}, num(p.porGrupo[grupo][x])))))),
    h('tfoot', {}, puntos.filter(x => p.general[x] !== undefined && x !== 'Firmeza').map(x =>
      h('tr', {}, h('th', { colSpan: 3 }, `Promedio general · ${nombre(x)}`), h('th', {}, num(p.general[x]))))));
}

export function vistaRegistro(reg, { historial = [] } = {}) {
  const f = FORMULARIOS[reg.especie];
  const cab = reg.cabecera;
  const tot = totalesDefectos(reg);
  const t = reg.transporte;
  const envio = historial.filter(e => e.A === 'ENVIADA').at(-1);
  const validacion = historial.filter(e => e.A === 'VALIDADA').at(-1);
  return h('article', { class: 'planilla' },
    h('header', { class: 'planilla-cabeza' },
      h('div', {}, h('strong', {}, 'C&L Fruit'), h('span', {}, `Planta ${PLANTA}`)),
      h('h2', {}, reg.especie === 'CEREZA' ? 'Control de calidad recepción' : 'Registro de recepción de carozos'),
      h('div', {}, h('span', {}, `Código ${reg.formulario}`), h('span', {}, `Versión ${reg.version}`),
        reg.especie === 'CAROZO' ? h('span', {}, `Presiones ${f.codigoPresiones} v${f.versionPresiones}`) : null)),
    h('section', { class: 'datos' },
      dato('Fecha', fechaCL(cab.fecha)), reg.especie === 'CEREZA' ? dato('Hora de ingreso', cab.horaIngreso) : dato('N° de planilla', cab.numPlanilla),
      dato('Lote', cab.lote), dato('Productor', cab.productor),
      dato('Especie', reg.especie === 'CEREZA' ? 'Cereza' : cab.subEspecie), dato('Variedad', cab.variedad),
      cab.subEspecie === 'Nectarín' ? dato('Pulpa', cab.pulpa) : null,
      dato('Bins', cab.bins), dato('T° de pulpa', cab.tPulpa === null ? null : `${num(cab.tPulpa)} °C`), dato('Total de la muestra', reg.totalMuestra)),
    reg.especie === 'CEREZA' ? h('section', {}, h('h3', {}, 'Transporte'),
      t === 'NO_APLICA' ? h('p', {}, 'No aplica en esta recepción.') : !t ? h('p', {}, 'Sin completar.')
        : h('div', { class: 'datos' }, dato('Tipo', t.tipo), dato('Cobertura', t.cobertura), dato('Reflectante', siNoTexto(t.reflectante)),
          dato('Termo', siNoTexto(t.termo)), t.termo ? dato('Seteo', `${num(t.seteo)} °C`) : null)) : null,
    h('div', { class: 'dos-columnas' },
      h('section', {}, h('h3', {}, 'Distribución de calibre'), tablaFrutos('Calibre', f.calibres, reg.calibres, reg.totalMuestra)),
      h('section', {}, h('h3', {}, 'Distribución de color'), tablaFrutos('Color', f.colores, reg.colores, reg.totalMuestra))),
    h('section', {}, h('h3', {}, reg.especie === 'CEREZA' ? 'Sólidos solubles y firmeza' : 'Firmezas y sólidos solubles'), bloqueLecturas(reg, f)),
    h('div', { class: 'dos-columnas' },
      h('section', {}, h('h3', {}, 'Defectos de calidad'), tablaDefectos('Defecto', reg.defectos.filter(d => d.tipo === 'CALIDAD'), reg.totalMuestra, tot.calidad)),
      h('section', {}, h('h3', {}, 'Defectos de condición'), tablaDefectos('Defecto', reg.defectos.filter(d => d.tipo === 'CONDICION'), reg.totalMuestra, tot.condicion))),
    h('section', { class: 'datos' },
      dato('Total defectos calidad + condición', pct(tot.total.pct)),
      dato(reg.especie === 'CEREZA' ? '% exportable' : 'Estimado exportable', reg.cierre.exportable === null ? null : pct(reg.cierre.exportable)),
      reg.especie === 'CEREZA' ? [dato('Hidrocooler de campo', siNoTexto(reg.controles.hidrocoolerCampo)), dato('Esponjas mojadas', siNoTexto(reg.controles.esponjasMojadas)),
        dato('Daño larvario', siNoTexto(reg.controles.danoLarvario)), dato('Velocidad de proceso', reg.cierre.velocidadProceso)]
        : dato('Presencia de polilla', siNoTexto(reg.controles.polilla)),
      dato('Instrumentos', (reg.cierre.instrumentos || []).join(', '))),
    h('section', {}, h('h3', {}, 'Observación'), h('p', {}, reg.cierre.observacion || '—')),
    tarjetaNota(reg.especie, reg.nota),
    h('footer', { class: 'datos firmas' },
      dato('Responsable', reg.creadoPor), dato('Enviado', envio ? fechaHoraCL(envio.FechaHora) : '—'),
      dato('Validado por', validacion ? validacion.Usuario : '—'), dato('Validado', validacion ? fechaHoraCL(validacion.FechaHora) : '—')));
}

export function fechaHoraCL(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
