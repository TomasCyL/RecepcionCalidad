// Nueva recepción: se elige el lote entre los recibidos en SDT y la cabecera se llena sola.
import { ctx, uso, traerLotesSdt } from './contexto.js';
import { h, montar, ir, aviso, modal } from './dom.js';
import { encabezado, franjaDemo } from './marco.js';
import { FORMULARIOS } from '../domain/formularios.js';
import { lotesPendientes, estadoLote, aplicarLote } from '../domain/lotes.js';
import { sinTildes } from '../domain/catalogo.js';
import { formatoNumero } from '../domain/numeros.js';
import { lotesConocidos } from '../data/sync.js';
import { hayAccesoSdt, usarAccesoSdt } from '../data/sdt.js';

const horaLocal = iso => (iso ? new Date(iso).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : null);
const fechaCorta = f => (f ? f.split('-').reverse().slice(0, 2).join('-') : '');

const RECIENTE_MS = 60000;      // al entrar de nuevo antes de un minuto no se vuelve a leer SDT

// Pide el usuario de SDT una vez por apertura de la app. Devuelve false si se cancela.
async function pedirAcceso(mensaje) {
  const usuario = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  const clave = h('input', { type: 'password', autocomplete: 'off' });
  const datos = await modal({
    titulo: 'Entrar a SDT',
    cuerpo: h('div', { class: 'modal-cuerpo' },
      mensaje ? h('p', { class: 'alerta' }, mensaje) : null,
      h('label', { class: 'campo' }, h('span', {}, 'Usuario de SDT'), usuario),
      h('label', { class: 'campo' }, h('span', {}, 'Clave de SDT'), clave),
      h('p', { class: 'ayuda' }, 'Se pide una vez cada vez que se abre la app. No queda guardada en el equipo.')),
    acciones: [{ texto: 'Cancelar', valor: null }, { texto: 'Entrar', valor: () => [usuario.value.trim(), clave.value], clase: 'primario' }],
  });
  clave.value = '';
  if (!datos || !datos[0] || !datos[1]) return false;
  usarAccesoSdt(...datos);
  return true;
}

export async function pantallaLotes(especie) {
  const f = FORMULARIOS[especie];
  const ruta = location.hash;
  let busca = '';
  let leyendo = false;

  // Lee SDT en el momento. Si falta el usuario o SDT lo rechaza, lo pide y vuelve a intentar.
  async function leerSdt() {
    if (leyendo) return;
    let mensaje = '';
    for (;;) {
      if (!hayAccesoSdt() && !(await pedirAcceso(mensaje))) return;
      leyendo = true;
      await pintar();
      try {
        const { lotes } = await traerLotesSdt();
        const n = lotes.filter(l => l.especie === especie).length;
        aviso(`SDT leído: ${n} lote${n === 1 ? '' : 's'} de ${f.nombre.toLowerCase()} en los últimos días.`);
      } catch (e) {
        if (e.name === 'ErrorAccesoSdt' && location.hash === ruta) { mensaje = e.message; continue; }
        aviso(e.message, 'error');
      } finally { leyendo = false; }
      if (location.hash === ruta) await pintar();
      return;
    }
  }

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
          meta?.actualizado ? `Última lectura de SDT: ${horaLocal(meta.actualizado)} h.` : 'Todavía no se lee SDT.'),
        ctx.demo ? null : h('button', { class: 'btn primario', disabled: leyendo, onclick: leerSdt }, leyendo ? 'Leyendo SDT…' : 'Traer lotes de SDT ahora'),
        meta?.error ? h('p', { class: 'alerta' }, `La última lectura de SDT falló: ${meta.error}. La lista puede estar atrasada.`) : null,
        pendientes.length > 6 ? buscador : null,
        lista,
        h('button', { class: 'btn', onclick: () => crear(null) }, 'El lote no aparece: ingresar a mano')));
  }
  await pintar();
  const ultima = ctx.cat.lotesSdtMeta?.actualizado ? new Date(ctx.cat.lotesSdtMeta.actualizado).getTime() : 0;
  if (!ctx.demo && hayAccesoSdt() && navigator.onLine && Date.now() - ultima > RECIENTE_MS) leerSdt();
}
