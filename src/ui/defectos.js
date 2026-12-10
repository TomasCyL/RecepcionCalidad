// Selector de defectos: solo se muestran en el registro los que se eligen aquí.
import { ctx } from './contexto.js';
import { h } from './dom.js';
import { ordenarDefectos } from '../domain/catalogo.js';

export async function conteoUsoLocal() {
  const conteo = {};
  for (const r of await ctx.db.listarRegistros()) for (const d of r.defectos || []) conteo[d.nombre] = (conteo[d.nombre] || 0) + 1;
  return conteo;
}

export function elegirDefecto({ especie, tipo, elegidos, conteoUso }) {
  return new Promise(resolver => {
    const cerrar = valor => { fondo.remove(); resolver(valor); };
    const lista = h('div', { class: 'lista-defectos' });
    const pintar = texto => {
      const opciones = ordenarDefectos(ctx.cat.defectos, especie, conteoUso, texto, elegidos).filter(d => d.tipo === tipo);
      lista.replaceChildren(...(opciones.length
        ? opciones.map(d => h('button', { type: 'button', class: 'btn defecto', onclick: () => cerrar(d.nombre) }, d.nombre))
        : [h('p', { class: 'vacio' }, 'No hay defectos que coincidan.')]));
    };
    const buscador = h('input', { type: 'search', placeholder: 'Buscar defecto', 'aria-label': 'Buscar defecto', oninput: () => pintar(buscador.value) });
    const fondo = h('div', { class: 'modal-fondo', onclick: e => { if (e.target === fondo) cerrar(null); } },
      h('div', { class: 'modal ancho', role: 'dialog', 'aria-modal': 'true' },
        h('h2', {}, `Agregar defecto de ${tipo === 'CALIDAD' ? 'calidad' : 'condición'}`),
        buscador, lista,
        h('div', { class: 'modal-acciones' }, h('button', { type: 'button', class: 'btn', onclick: () => cerrar(null) }, 'Cancelar'))));
    pintar('');
    document.body.append(fondo);
  });
}
