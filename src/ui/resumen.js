// Resumen antes de enviar: validaciones, nota y envío.
import { ctx, sincronizarTodo, uso } from './contexto.js';
import { h, montar, ir, aviso, confirmar } from './dom.js';
import { encabezado, franjaDemo } from './marco.js';
import { vistaRegistro } from './vista.js';
import { FORMULARIOS } from '../domain/formularios.js';
import { validarRegistro } from '../domain/validaciones.js';
import { calcularNota } from '../domain/clasificacion.js';
import { exportableCalculado } from '../domain/calculos.js';
import { puedeEditar, transicionar } from '../domain/estados.js';
import { lotesConocidos } from '../data/sync.js';

export async function pantallaResumen(idLocal) {
  const reg = await ctx.db.obtenerRegistro(idLocal);
  if (!reg) return ir('#/inicio');
  if (!puedeEditar(reg, ctx.usuario)) return ir(`#/detalle/${idLocal}`);
  const f = FORMULARIOS[reg.especie];
  const lotes = await lotesConocidos(reg.especie, reg.idLocal, { db: ctx.db });
  const { errores, avisos } = validarRegistro(reg, { lotesExistentes: lotes, parametros: ctx.cat.parametros, lotesSdt: ctx.cat.lotesSdt });
  const nota = calcularNota(reg, ctx.cat.clasificacion);
  const conFrutos = reg.defectos.filter(d => d.frutos > 0).length;
  const seccion = id => (id === 'lecturas' && reg.especie === 'CAROZO' ? 'Presiones y sólidos solubles' : f.secciones.find(s => s.id === id)?.titulo || id);

  const enviar = async boton => {
    if (avisos.length && !(await confirmar('Hay avisos', `${avisos.map(a => a.mensaje).join(' ')} ¿Enviar de todas formas?`, 'Enviar igual'))) return;
    boton.disabled = true;
    const { registro, evento } = transicionar(reg, 'ENVIAR', ctx.usuario);
    registro.nota = nota;
    registro.cierre = { ...registro.cierre, exportable: exportableCalculado(registro) };
    registro.sync = 'PENDIENTE';
    delete registro.comentarioDevolucion;
    await ctx.db.guardarRegistro(registro);
    await ctx.db.encolar({ tipo: 'REGISTRO', idLocal: registro.idLocal });
    await ctx.db.encolar({ tipo: 'EVENTO', payload: evento });
    await uso('ENVIAR', `${reg.especie} lote ${reg.cabecera.lote}`);
    const r = await sincronizarTodo();
    if (r.conflictos) aviso('El lote ya estaba registrado desde otro equipo. Quedó marcado como conflicto.', 'error');
    else if (r.error) aviso(`El registro quedó guardado en este equipo, pero no se pudo subir: ${r.error}`, 'error');
    else if (r.pendientes) aviso('Registro enviado. Sin señal: se sincronizará solo al volver la conexión.');
    else aviso('Registro enviado y sincronizado.');
    ir('#/inicio');
  };

  const botonEnviar = h('button', { class: 'btn primario', disabled: errores.length > 0, onclick: e => enviar(e.currentTarget) }, 'Enviar registro');
  montar(
    encabezado(`Resumen · Lote ${reg.cabecera.lote || 'nuevo'}`, { volver: `#/registro/${idLocal}/cierre` }), franjaDemo(),
    h('main', { class: 'pagina' },
      errores.length ? h('section', { class: 'hallazgos errores' }, h('h2', {}, `Falta corregir (${errores.length})`),
        h('ul', {}, errores.map(e => h('li', {}, h('a', { href: `#/registro/${idLocal}/${e.seccion}` }, seccion(e.seccion)), ': ', e.mensaje)))) : null,
      avisos.length ? h('section', { class: 'hallazgos avisos' }, h('h2', {}, 'Avisos'),
        h('ul', {}, avisos.map(a => h('li', {}, h('a', { href: `#/registro/${idLocal}/${a.seccion}` }, seccion(a.seccion)), ': ', a.mensaje)))) : null,
      !errores.length ? h('p', { class: 'correcto' }, 'Todo cuadra. El registro está listo para enviar.') : null,
      h('p', { class: 'ayuda' }, conFrutos === 1 ? 'Registraste 1 defecto; el resto queda en cero.' : `Registraste ${conFrutos} defectos; el resto queda en cero.`),
      vistaRegistro({ ...reg, nota })),
    h('footer', { class: 'barra-pasos' }, h('a', { class: 'btn', href: `#/registro/${idLocal}/cabecera` }, 'Volver a editar'), botonEnviar));
}
