// Conversión entre un registro de la app y las filas de las listas de SharePoint.
import { PLANTA } from '../domain/formularios.js';
import { totalesDefectos, ssPromedioGeneral, exportableCalculado } from '../domain/calculos.js';
import { NOTAS } from '../domain/clasificacion.js';

const esNumero = v => typeof v === 'number' && Number.isFinite(v);
const estadoSeccion = v => (v === 'NO_APLICA' ? 'NO_APLICA' : v ? 'DATOS' : '');

export function aFilas(reg, versionApp = '') {
  const id = reg.idLocal;
  const cab = reg.cabecera;
  const tr = reg.transporte && reg.transporte !== 'NO_APLICA' ? reg.transporte : {};
  const tot = totalesDefectos(reg);
  const cabecera = {
    Title: String(cab.lote ?? ''), IdLocal: id, Especie: reg.especie, SubEspecie: cab.subEspecie, Estado: reg.estado,
    Formulario: reg.formulario, VersionFormulario: reg.version, Planta: PLANTA, Fecha: cab.fecha, HoraIngreso: cab.horaIngreso,
    Lote: String(cab.lote ?? ''), Productor: cab.productor, Variedad: cab.variedad, Pulpa: cab.pulpa,
    Bins: cab.bins, NumPlanilla: cab.numPlanilla, TPulpa: cab.tPulpa,
    TransporteEstado: estadoSeccion(reg.transporte), TransporteTipo: tr.tipo ?? null, TransporteCobertura: tr.cobertura ?? null,
    Reflectante: tr.reflectante ?? null, Termo: tr.termo ?? null, Seteo: tr.seteo ?? null,
    TotalMuestra: reg.totalMuestra, LecturasEstado: estadoSeccion(reg.lecturas),
    PctDefCalidad: tot.calidad.pct, PctDefCondicion: tot.condicion.pct, PctDefTotal: tot.total.pct, SSPromedio: ssPromedioGeneral(reg),
    Exportable: exportableCalculado(reg), VelocidadProceso: reg.cierre.velocidadProceso,
    HidrocoolerCampo: reg.controles.hidrocoolerCampo, EsponjasMojadas: reg.controles.esponjasMojadas,
    DanoLarvario: reg.controles.danoLarvario, Polilla: reg.controles.polilla,
    Nota: reg.nota ? reg.nota.final : null, NotaTexto: reg.nota ? NOTAS[reg.especie][reg.nota.final] : null,
    FactorDecisivo: reg.nota ? reg.nota.factorDecisivo : null, VersionTabla: reg.nota ? reg.nota.versionTabla : null,
    NotaDetalle: reg.nota ? JSON.stringify(reg.nota.detalle) : null,
    Observacion: reg.cierre.observacion ?? '', Instrumentos: (reg.cierre.instrumentos || []).join('; '),
    CreadoPor: reg.creadoPor, CreadoEl: reg.creadoEl, ActualizadoEl: reg.actualizadoEl, VersionApp: versionApp,
  };
  const pares = (mapa, columna) => Object.entries(mapa || {}).filter(([, v]) => esNumero(v) && v > 0)
    .map(([k, v]) => ({ IdLocal: id, [columna]: k, Frutos: v }));
  return {
    cabecera,
    calibres: pares(reg.calibres, 'Calibre'),
    colores: pares(reg.colores, 'Categoria'),
    defectos: (reg.defectos || []).filter(d => esNumero(d.frutos) && d.frutos > 0)
      .map(d => ({ IdLocal: id, Tipo: d.tipo, Defecto: d.nombre, Frutos: d.frutos })),
    lecturas: Array.isArray(reg.lecturas)
      ? reg.lecturas.filter(l => esNumero(l.valor)).map(l => ({ IdLocal: id, Grupo: l.grupo, Punto: l.punto, Fruto: l.fruto, Valor: l.valor }))
      : [],
  };
}

export function desdeFilas({ cabecera: c, calibres = [], colores = [], defectos = [], lecturas = [] }) {
  const n = v => v ?? null;
  const transporte = c.TransporteEstado === 'NO_APLICA' ? 'NO_APLICA'
    : c.TransporteEstado === 'DATOS' ? { tipo: n(c.TransporteTipo), cobertura: n(c.TransporteCobertura), reflectante: n(c.Reflectante), termo: n(c.Termo), seteo: n(c.Seteo) }
      : null;
  const lect = c.LecturasEstado === 'NO_APLICA' ? 'NO_APLICA'
    : c.LecturasEstado === 'DATOS' ? lecturas.map(l => ({ grupo: l.Grupo, punto: l.Punto, fruto: l.Fruto, valor: l.Valor }))
      : null;
  return {
    idLocal: c.IdLocal, especie: c.Especie, estado: c.Estado, formulario: c.Formulario, version: c.VersionFormulario,
    cabecera: { fecha: n(c.Fecha), horaIngreso: n(c.HoraIngreso), lote: n(c.Lote), productor: n(c.Productor), subEspecie: n(c.SubEspecie),
      variedad: n(c.Variedad), pulpa: n(c.Pulpa), bins: n(c.Bins), numPlanilla: n(c.NumPlanilla), tPulpa: n(c.TPulpa) },
    transporte, totalMuestra: n(c.TotalMuestra),
    calibres: Object.fromEntries(calibres.map(f => [f.Calibre, f.Frutos])),
    colores: Object.fromEntries(colores.map(f => [f.Categoria, f.Frutos])),
    defectos: defectos.map(d => ({ id: `${d.Tipo}|${d.Defecto}`, tipo: d.Tipo, nombre: d.Defecto, frutos: d.Frutos })),
    lecturas: lect,
    controles: { hidrocoolerCampo: n(c.HidrocoolerCampo), esponjasMojadas: n(c.EsponjasMojadas), danoLarvario: n(c.DanoLarvario), polilla: n(c.Polilla) },
    cierre: { exportable: n(c.Exportable), velocidadProceso: n(c.VelocidadProceso), observacion: c.Observacion ?? '',
      instrumentos: c.Instrumentos ? String(c.Instrumentos).split('; ').filter(Boolean) : [] },
    nota: esNumero(c.Nota) ? { final: c.Nota, factorDecisivo: c.FactorDecisivo, detalle: c.NotaDetalle ? JSON.parse(c.NotaDetalle) : [], versionTabla: c.VersionTabla } : null,
    creadoPor: n(c.CreadoPor), creadoEl: n(c.CreadoEl), actualizadoEl: n(c.ActualizadoEl), sync: 'SUBIDO',
  };
}
