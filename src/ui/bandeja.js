// Bandeja de validación: registros enviados por calidad, leídos desde SharePoint.
import { ctx } from './contexto.js';
import { h, montar, ir } from './dom.js';
import { encabezado, franjaDemo } from './marco.js';
import { fechaHoraCL } from './vista.js';
import { desdeFilas } from '../data/mapeo.js';
import { filtrarBandeja } from '../domain/listados.js';
import { tieneRol, ETIQUETA_ESTADO } from '../domain/estados.js';
import { FORMULARIOS } from '../domain/formularios.js';
import { NOTAS } from '../domain/clasificacion.js';

const filtro = { estado: 'ENVIADA', especie: '', texto: '' };

export async function pantallaBandeja() {
  if (!tieneRol(ctx.usuario, 'validador')) return ir('#/inicio');
  let registros = [];
  let error = null;
  try {
    registros = (await ctx.sp.listar('Recepciones')).map(c => desdeFilas({ cabecera: c }));
  } catch (e) {
    error = e.name === 'ErrorSinConexion' ? 'La bandeja necesita conexión. Vuelve a intentar cuando haya señal.' : e.message;
  }
  const cuerpo = h('div', {});
  const pintar = () => {
    const lista = filtrarBandeja(registros, filtro).sort((a, b) => ((a.actualizadoEl || '') < (b.actualizadoEl || '') ? 1 : -1));
    cuerpo.replaceChildren(lista.length ? h('div', { class: 'tabla-desliza' }, h('table', { class: 'tabla bandeja' },
      h('thead', {}, h('tr', {}, ['Fecha', 'Especie', 'Lote', 'Productor', 'Variedad', 'Nota', 'Estado', 'Registró', 'Enviado'].map(t => h('th', {}, t)))),
      h('tbody', {}, lista.map(r => h('tr', { class: 'fila-enlace', tabIndex: 0, onclick: () => ir(`#/detalle/${r.idLocal}`),
        onkeydown: e => { if (e.key === 'Enter') ir(`#/detalle/${r.idLocal}`); } },
        h('td', {}, (r.cabecera.fecha || '').split('-').reverse().join('-')), h('td', {}, r.cabecera.subEspecie || FORMULARIOS[r.especie].nombre),
        h('td', {}, h('a', { href: `#/detalle/${r.idLocal}` }, r.cabecera.lote)), h('td', {}, r.cabecera.productor), h('td', {}, r.cabecera.variedad),
        h('td', {}, r.nota ? NOTAS[r.especie][r.nota.final] : '—'), h('td', {}, ETIQUETA_ESTADO[r.estado] || r.estado),
        h('td', {}, r.creadoPor), h('td', {}, fechaHoraCL(r.actualizadoEl)))))))
      : h('p', { class: 'vacio' }, 'No hay registros con ese filtro.'));
  };
  const sel = (clave, opciones) => {
    const s = h('select', { 'aria-label': clave, onchange: () => { filtro[clave] = s.value; pintar(); } },
      opciones.map(([v, t]) => h('option', { value: v, selected: filtro[clave] === v }, t)));
    return s;
  };
  const buscar = h('input', { type: 'search', placeholder: 'Buscar lote o productor', value: filtro.texto, 'aria-label': 'Buscar', oninput: () => { filtro.texto = buscar.value; pintar(); } });
  montar(encabezado('Validación'), franjaDemo(),
    h('main', { class: 'pagina' },
      error ? h('p', { class: 'alerta' }, error) : null,
      h('div', { class: 'filtros' },
        sel('estado', [['ENVIADA', 'Por validar'], ['DEVUELTA', 'Devueltas'], ['VALIDADA', 'Validadas'], ['', 'Todas']]),
        sel('especie', [['', 'Todas las especies'], ['CEREZA', 'Cereza'], ['CAROZO', 'Carozo']]), buscar),
      cuerpo));
  pintar();
}
