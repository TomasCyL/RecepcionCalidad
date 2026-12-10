// Encabezado común de todas las pantallas.
import { ctx } from './contexto.js';
import { h } from './dom.js';
import { tieneRol } from '../domain/estados.js';

export function encabezado(titulo, { volver = null } = {}) {
  const enLinea = navigator.onLine;
  return h('header', { class: 'encabezado no-imprimir' },
    volver ? h('a', { class: 'volver', href: volver, 'aria-label': 'Volver' }, '‹') : null,
    h('div', { class: 'titulo' }, h('strong', {}, titulo), h('small', {}, `${ctx.usuario.nombre} · Planta Los Robles`)),
    h('nav', {},
      h('a', { href: '#/inicio' }, 'Inicio'),
      tieneRol(ctx.usuario, 'validador') ? h('a', { href: '#/bandeja' }, 'Validar') : null,
      tieneRol(ctx.usuario, 'administrador') ? h('a', { href: '#/mantenedores' }, 'Mantenedores') : null),
    h('span', { class: `senal ${enLinea ? 'ok' : 'sin'}` }, enLinea ? 'Con señal' : 'Sin señal'));
}

export function franjaDemo() {
  return ctx.demo ? h('p', { class: 'franja-demo no-imprimir' },
    'Modo demostración: los datos quedan solo en este equipo. Completa config.js para conectar con SharePoint.') : null;
}

export const ETIQUETA_SYNC = { LOCAL: '', PENDIENTE: 'Pendiente de sincronizar', SUBIDO: 'Sincronizado', CONFLICTO: 'Conflicto de lote' };
