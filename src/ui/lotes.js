// Nueva recepción: se elige el lote entre los recibidos en SDT y la cabecera se llena sola.
import { ctx, uso, sincronizarTodo } from './contexto.js';
import { h, montar, ir, aviso } from './dom.js';
import { encabezado, franjaDemo } from './marco.js';
import { FORMULARIOS } from '../domain/formularios.js';
import { lotesPendientes, estadoLote, aplicarLote } from '../domain/lotes.js';
import { sinTildes } from '../domain/catalogo.js';
import { formatoNumero } from '../domain/numeros.js';
import { lotesConocidos } from '../data/sync.js';

const horaLocal = iso => (iso ? new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : null);
const fechaCorta = f => (f ? f.split('-').reverse().slice(0, 2).join('-') : '');

export async function pantallaLotes(especie) {
  const f = FORMULARIOS[especie];
  let busca = '';

  async function crear(lote) {
    const reg = ctx.db.nuevoRegistro(especie, ctx.usuario);
    if (lote) aplicarLote(reg, lote, ctx.cat.lotesSdtMeta?.actualizado || null);
    await ctx.db.guardarRegistro(reg);
    await uso('NUEVO_REGISTRO', lote ? `${especie} lote ${lote.lote} (SDT)` : `${especie} (lote a mano)`);
    ir(`#/registro/${reg.idLocal}/cabecera`);
  }

  async function pintar() {
    const registrados = await lotesConocidos(especie, null, { db: ctx.db });
    const pendientes = lotesPendientes(ctx.cat.lotesSdt, especie, registrados);
    const meta = ctx.cat.lotesSdtMeta;
    const filtro = sinTildes(busca);
    const visibles = pendientes.filter(l => !filtro || sinTildes(`${l.lote} ${l.productor} ${l.variedad}`).includes(filtro));
    const lista = h('div', { class: 'lista-lotes' }, visibles.length
      ? visibles.map(l => h('button', { class: 'tarjeta lote', onclick: () => crear(l) },
        h('div', { class: 'tarjeta-principal' },
          h('strong', {}, `Lote ${l.lote}`),
          h('span', {}, [l.productor, l.subEspecie, l.variedad].filter(Boolean).join(' · '))),
        h('div', { class: 'tarjeta-lateral' },
          h('span', { class: 'chip' }, estadoLote(l)),
          h('span', { class: 'chip' }, `${l.bins === null ? '—' : formatoNumero(l.bins, 0)} bins`),
          h('span', { class: 'chip' }, [fechaCorta(l.fecha), l.hora].filter(Boolean).join(' ')))))
      : h('p', { class: 'vacio' }, pendientes.length ? 'Ningún lote coincide con la búsqueda.' : 'No hay lotes recibidos sin registro de calidad.'));

    const actualizar = async e => {
      e.target.disabled = true; e.target.textContent = 'Actualizando…';
      const r = await sincronizarTodo();
      if (r.error) aviso(r.error, 'error');
      pintar();
    };
    const buscador = h('input', { type: 'search', class: 'buscador', placeholder: 'Buscar por lote, productor o variedad', 'aria-label': 'Buscar lote', value: busca,
      oninput: e => {
        busca = e.target.value;
        const filtroNuevo = sinTildes(busca);
        for (const boton of lista.querySelectorAll('.lote')) boton.hidden = Boolean(filtroNuevo) && !sinTildes(boton.textContent).includes(filtroNuevo);
      } });

    montar(
      encabezado(`Nueva recepción · ${f.nombre}`, { volver: '#/inicio' }), franjaDemo(),
      h('main', { class: 'pagina' },
        h('h1', {}, 'Elige el lote'),
        h('p', { class: 'ayuda' }, `Lotes recibidos en SDT sin registro de calidad (${pendientes.length}). `,
          meta?.actualizado ? `Leídos de SDT el ${horaLocal(meta.actualizado)} h. ` : '',
          h('button', { class: 'btn chico', onclick: actualizar }, 'Actualizar')),
        meta?.error ? h('p', { class: 'alerta' }, `La última lectura de SDT falló: ${meta.error}. La lista puede estar atrasada.`) : null,
        pendientes.length > 6 ? buscador : null,
        lista,
        h('button', { class: 'btn', onclick: () => crear(null) }, 'El lote no aparece: ingresar a mano')));
  }
  await pintar();
}
