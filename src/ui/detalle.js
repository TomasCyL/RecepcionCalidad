// Detalle de un registro: vista completa, historial, validación y PDF.
import { ctx, uso, sincronizarTodo } from './contexto.js';
import { h, montar, ir, aviso, pedirTexto, confirmar } from './dom.js';
import { encabezado, franjaDemo } from './marco.js';
import { vistaRegistro, fechaHoraCL } from './vista.js';
import { desdeFilas } from '../data/mapeo.js';
import { tieneRol, transicionar, ETIQUETA_ESTADO } from '../domain/estados.js';

async function cargarRemoto(idLocal) {
  const [cabecera] = await ctx.sp.listar('Recepciones', { IdLocal: idLocal });
  if (!cabecera) return null;
  const [calibres, colores, defectos, lecturas, historial] = await Promise.all(
    ['Recepciones_Calibres', 'Recepciones_Color', 'Recepciones_Defectos', 'Recepciones_Lecturas', 'Historial'].map(l => ctx.sp.listar(l, { IdLocal: idLocal })));
  return { reg: desdeFilas({ cabecera, calibres, colores, defectos, lecturas }), fila: cabecera,
    historial: historial.sort((a, b) => (a.FechaHora < b.FechaHora ? -1 : 1)) };
}

export async function pantallaDetalle(idLocal) {
  const local = await ctx.db.obtenerRegistro(idLocal);
  let remoto = null;
  try { remoto = await cargarRemoto(idLocal); } catch (e) { if (e.name !== 'ErrorSinConexion' && !local) throw e; }
  const reg = remoto?.reg || local;
  if (!reg) return ir('#/inicio');
  const historial = remoto?.historial || [];
  const puedeValidar = remoto && reg.estado === 'ENVIADA' && tieneRol(ctx.usuario, 'validador');

  const aplicar = async (accion, comentario = '') => {
    const { registro, evento } = transicionar(reg, accion, ctx.usuario, comentario);
    await ctx.sp.actualizar('Recepciones', remoto.fila.id, { Estado: registro.estado, ActualizadoEl: registro.actualizadoEl });
    await ctx.sp.crear('Historial', { Title: idLocal, IdLocal: idLocal, De: evento.de, A: evento.a, Usuario: evento.usuario, FechaHora: evento.fechaHora, Comentario: evento.comentario });
    if (local) {
      local.estado = registro.estado;
      if (accion === 'DEVOLVER') local.comentarioDevolucion = comentario;
      await ctx.db.guardarRegistro(local);
    }
    await uso(accion, `${reg.especie} lote ${reg.cabecera.lote}`);
    sincronizarTodo();
    aviso(accion === 'VALIDAR' ? 'Registro validado.' : 'Registro devuelto a calidad.');
    ir('#/bandeja');
  };
  const validar = async () => {
    if (await confirmar('Validar registro', `Se validará el lote ${reg.cabecera.lote}. Después no se podrá modificar.`, 'Validar')) await aplicar('VALIDAR');
  };
  const devolver = async () => {
    const comentario = await pedirTexto('Devolver a calidad', 'Indica qué hay que corregir');
    if (comentario === null) return;
    if (!comentario) return aviso('Para devolver hay que escribir un comentario.', 'error');
    await aplicar('DEVOLVER', comentario);
  };

  montar(
    encabezado(`Lote ${reg.cabecera.lote} · ${ETIQUETA_ESTADO[reg.estado] || reg.estado}`, { volver: tieneRol(ctx.usuario, 'validador') ? '#/bandeja' : '#/inicio' }), franjaDemo(),
    h('main', { class: 'pagina' },
      !remoto ? h('p', { class: 'alerta no-imprimir' }, 'Se muestra la copia guardada en este equipo; todavía no está en SharePoint o no hay señal.') : null,
      h('div', { class: 'acciones no-imprimir' },
        h('button', { class: 'btn', onclick: async () => { await uso('PDF', `${reg.especie} lote ${reg.cabecera.lote}`); window.print(); } }, 'Descargar PDF'),
        puedeValidar ? h('button', { class: 'btn', onclick: devolver }, 'Devolver') : null,
        puedeValidar ? h('button', { class: 'btn primario', onclick: validar }, 'Validar') : null),
      vistaRegistro(reg, { historial }),
      h('section', { class: 'no-imprimir' }, h('h2', {}, 'Historial'),
        historial.length ? h('table', { class: 'tabla' },
          h('thead', {}, h('tr', {}, ['Fecha y hora', 'Cambio', 'Usuario', 'Comentario'].map(t => h('th', {}, t)))),
          h('tbody', {}, historial.map(e => h('tr', {}, h('td', {}, fechaHoraCL(e.FechaHora)),
            h('td', {}, `${ETIQUETA_ESTADO[e.De] || e.De} → ${ETIQUETA_ESTADO[e.A] || e.A}`), h('td', {}, e.Usuario), h('td', {}, e.Comentario || '')))))
          : h('p', { class: 'vacio' }, 'Sin movimientos registrados todavía.'))));
}
