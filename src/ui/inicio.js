// Pantalla de inicio: nueva recepción, borradores y enviados.
import { ctx, uso } from './contexto.js';
import { h, montar, ir, confirmar } from './dom.js';
import { encabezado, franjaDemo, ETIQUETA_SYNC } from './marco.js';
import { tieneRol, ETIQUETA_ESTADO } from '../domain/estados.js';
import { FORMULARIOS } from '../domain/formularios.js';
import { NOTAS } from '../domain/clasificacion.js';

function tarjeta(reg) {
  const editable = ['BORRADOR', 'DEVUELTA'].includes(reg.estado);
  const destino = editable ? `#/registro/${reg.idLocal}/cabecera` : `#/detalle/${reg.idLocal}`;
  const cab = reg.cabecera;
  return h('a', { class: `tarjeta estado-${reg.estado.toLowerCase()}`, href: destino },
    h('div', { class: 'tarjeta-principal' },
      h('strong', {}, `${FORMULARIOS[reg.especie].nombre} · Lote ${cab.lote || 'sin número'}`),
      h('span', {}, [cab.productor, cab.variedad].filter(Boolean).join(' · ') || 'Sin productor')),
    h('div', { class: 'tarjeta-lateral' },
      h('span', { class: 'chip' }, ETIQUETA_ESTADO[reg.estado]),
      reg.nota ? h('span', { class: 'chip nota' }, `Nota ${NOTAS[reg.especie][reg.nota.final]}`) : null,
      ETIQUETA_SYNC[reg.sync] ? h('span', { class: `chip sync-${reg.sync.toLowerCase()}` }, ETIQUETA_SYNC[reg.sync]) : null),
    reg.estado === 'DEVUELTA' && reg.comentarioDevolucion ? h('p', { class: 'devolucion' }, `Devuelto: ${reg.comentarioDevolucion}`) : null,
    reg.sync === 'CONFLICTO' ? h('p', { class: 'devolucion' }, 'Este lote ya fue registrado desde otro equipo. Avisa a quien valida antes de continuar.') : null);
}

export async function pantallaInicio() {
  const registros = await ctx.db.listarRegistros();
  const abiertos = registros.filter(r => ['BORRADOR', 'DEVUELTA'].includes(r.estado));
  const enviados = registros.filter(r => ['ENVIADA', 'VALIDADA'].includes(r.estado)).slice(0, 30);
  const puedeRegistrar = tieneRol(ctx.usuario, 'registrador');

  const nueva = especie => async () => {
    if (ctx.cat.lotesSdt.some(l => l.especie === especie)) return ir(`#/nueva/${especie}`);
    const reg = ctx.db.nuevoRegistro(especie, ctx.usuario);
    await ctx.db.guardarRegistro(reg);
    await uso('NUEVO_REGISTRO', especie);
    ir(`#/registro/${reg.idLocal}/cabecera`);
  };
  const borrar = reg => async e => {
    e.preventDefault(); e.stopPropagation();
    if (await confirmar('Eliminar borrador', `Se eliminará el borrador del lote ${reg.cabecera.lote || 'sin número'}. No se puede deshacer.`, 'Eliminar')) {
      await ctx.db.eliminarRegistro(reg.idLocal);
      pantallaInicio();
    }
  };

  const sinRol = !ctx.usuario.roles.length;
  montar(
    encabezado('Recepción Calidad'), franjaDemo(),
    h('main', { class: 'pagina' },
      sinRol ? h('p', { class: 'alerta' }, 'Tu cuenta no tiene un rol asignado en la app. Pide a quien administra que te agregue.') : null,
      !ctx.listasListas && tieneRol(ctx.usuario, 'administrador')
        ? h('p', { class: 'alerta' }, 'No se pudieron leer las listas de SharePoint. ', h('a', { href: '#/mantenedores/instalacion' }, 'Ir a Instalación')) : null,
      ctx.ultimoSync?.error ? h('p', { class: 'alerta' }, `Hay datos que no se pudieron subir a SharePoint: ${ctx.ultimoSync.error}`) : null,
      puedeRegistrar ? h('section', { class: 'nuevas' },
        h('button', { class: 'btn gigante primario', onclick: nueva('CEREZA') }, 'Nueva recepción', h('strong', {}, 'Cereza')),
        h('button', { class: 'btn gigante primario', onclick: nueva('CAROZO') }, 'Nueva recepción', h('strong', {}, 'Carozo'))) : null,
      h('section', {}, h('h2', {}, `En curso (${abiertos.length})`),
        abiertos.length ? abiertos.map(r => h('div', { class: 'fila-tarjeta' }, tarjeta(r),
          r.sync === 'LOCAL' ? h('button', { class: 'btn chico', onclick: borrar(r), 'aria-label': 'Eliminar borrador' }, 'Eliminar') : null))
          : h('p', { class: 'vacio' }, 'No hay registros en curso.')),
      h('section', {}, h('h2', {}, `Enviados desde este equipo (${enviados.length})`),
        enviados.length ? enviados.map(tarjeta) : h('p', { class: 'vacio' }, 'Todavía no se envía ningún registro.'))));
}
