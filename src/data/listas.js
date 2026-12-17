// Esquema de las listas de SharePoint que usa la app (todas nuevas, sitio ControlCalidadCL).

const c = (nombre, tipo = 'text', indexada = false) => ({ nombre, tipo, indexada });
const t = (...n) => n.map(x => c(x));
const num = (...n) => n.map(x => c(x, 'number'));
const bool = (...n) => n.map(x => c(x, 'boolean'));

export const ESQUEMA = {
  Recepciones: [
    c('IdLocal', 'text', true), c('Especie'), c('SubEspecie'), c('Estado', 'text', true), ...t('Formulario', 'VersionFormulario', 'Planta', 'Fecha', 'HoraIngreso'),
    c('Lote', 'text', true), ...t('Productor', 'Variedad', 'Pulpa'), ...num('Bins', 'NumPlanilla', 'TPulpa'),
    ...t('TransporteEstado', 'TransporteTipo', 'TransporteCobertura'), ...bool('Reflectante', 'Termo'), ...num('Seteo', 'TotalMuestra'),
    c('LecturasEstado'), ...num('PctDefCalidad', 'PctDefCondicion', 'PctDefTotal', 'SSPromedio', 'Exportable'), c('VelocidadProceso'),
    ...bool('HidrocoolerCampo', 'EsponjasMojadas', 'DanoLarvario', 'Polilla'), c('Nota', 'number'), ...t('NotaTexto', 'FactorDecisivo'),
    c('VersionTabla', 'number'), c('NotaDetalle', 'note'), c('Observacion', 'note'), ...t('Instrumentos', 'CreadoPor', 'CreadoEl', 'ActualizadoEl', 'VersionApp'),
  ],
  Recepciones_Calibres: [c('IdLocal', 'text', true), c('Calibre'), c('Frutos', 'number')],
  Recepciones_Color: [c('IdLocal', 'text', true), c('Categoria'), c('Frutos', 'number')],
  Recepciones_Defectos: [c('IdLocal', 'text', true), c('Tipo'), c('Defecto'), c('Frutos', 'number')],
  Recepciones_Lecturas: [c('IdLocal', 'text', true), c('Grupo'), c('Punto'), c('Fruto', 'number'), c('Valor', 'number')],
  Catalogo_Defectos: [...t('Especie', 'Tipo', 'Defecto'), c('Activo', 'boolean')],
  Tabla_Clasificacion: [c('Version', 'number'), c('Vigente', 'boolean'), c('Contenido', 'note'), ...t('CambiadoPor', 'CambiadoEl')],
  Catalogo_Productores: [...t('Especie', 'Productor', 'Variedad', 'Pulpa'), c('Activo', 'boolean')],
  RC_Parametros: t('Clave', 'Valor'),
  RC_SDT: [c('Valor', 'note')],
  Roles: t('Correo', 'Rol'),
  Historial: [c('IdLocal', 'text', true), ...t('De', 'A', 'Usuario', 'FechaHora'), c('Comentario', 'note')],
  Registro_Uso: [...t('Usuario', 'Accion', 'FechaHora', 'VersionApp'), c('Detalle', 'note')],
};

export function listasFaltantes(existentes) {
  const hay = new Set(existentes.map(n => n.toLowerCase()));
  return Object.keys(ESQUEMA).filter(n => !hay.has(n.toLowerCase()));
}

export function definicionLista(nombre) {
  const columnas = ESQUEMA[nombre].map(col => {
    const def = { name: col.nombre };
    if (col.tipo === 'number') def.number = {};
    else if (col.tipo === 'boolean') def.boolean = {};
    else if (col.tipo === 'note') def.text = { allowMultipleLines: true };
    else def.text = {};
    if (col.indexada) def.indexed = true;
    return def;
  });
  return { displayName: nombre, columns: columnas, list: { template: 'genericList' } };
}

export async function crearListasFaltantes({ graphFetch, idSitio }) {
  const sitio = await idSitio();
  const actuales = await graphFetch(`/sites/${sitio}/lists?$select=displayName&$top=500`);
  const faltan = listasFaltantes((actuales.value || []).map(l => l.displayName));
  for (const nombre of faltan) {
    await graphFetch(`/sites/${sitio}/lists`, { method: 'POST', body: definicionLista(nombre) });
  }
  return faltan;
}
