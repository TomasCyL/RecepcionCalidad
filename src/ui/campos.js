// Campos de formulario reutilizables (pensados para tablet: grandes y con teclado numérico).
import { h } from './dom.js';
import { leerNumero, formatoNumero } from '../domain/numeros.js';

export function entradaNumero({ valor, alCambiar, entero = false, etiqueta = '', clase = '' }) {
  const inicial = valor === null || valor === undefined ? '' : String(valor).replace('.', ',');
  const input = h('input', {
    type: 'text', inputMode: entero ? 'numeric' : 'decimal', autocomplete: 'off', class: `num ${clase}`, value: inicial, 'aria-label': etiqueta,
    oninput: () => {
      const texto = input.value.trim();
      let n = leerNumero(texto);
      if (n !== null && entero && !Number.isInteger(n)) n = null;
      input.classList.toggle('invalido', texto !== '' && n === null);
      alCambiar(n);
    },
    onfocus: () => input.select(),
  });
  return input;
}

// Un <label> solo envuelve controles de texto; los grupos de botones van en un <div> para que tocar el título no active un botón.
export const campo = (etiqueta, control, ayuda = null) =>
  h(['INPUT', 'SELECT', 'TEXTAREA'].includes(control.tagName) ? 'label' : 'div', { class: 'campo' },
    h('span', {}, etiqueta), control, ayuda ? h('small', {}, ayuda) : null);

export function entradaTexto({ valor, alCambiar, tipo = 'text', etiqueta = '' }) {
  const input = h('input', { type: tipo, value: valor ?? '', autocomplete: 'off', 'aria-label': etiqueta, oninput: () => alCambiar(input.value) });
  return input;
}

export function selector({ valor, opciones, alCambiar, etiqueta = '', vacio = 'Elegir…' }) {
  const lista = opciones.includes(valor) || !valor ? opciones : [valor, ...opciones];
  const sel = h('select', { 'aria-label': etiqueta, onchange: () => alCambiar(sel.value || null) },
    h('option', { value: '' }, vacio), lista.map(o => h('option', { value: o, selected: o === valor }, o)));
  return sel;
}

// Botones de opción única (por ejemplo Sí / No).
export function opciones({ valor, lista, alCambiar, etiqueta = '' }) {
  const grupo = h('div', { class: 'opciones', role: 'group', 'aria-label': etiqueta });
  const pintar = () => grupo.replaceChildren(...lista.map(([v, texto]) =>
    h('button', { type: 'button', class: `opcion ${v === valor ? 'activa' : ''}`, 'aria-pressed': String(v === valor),
      onclick: () => { valor = v; pintar(); alCambiar(v); } }, texto)));
  pintar();
  return grupo;
}

export const siNo = (valor, alCambiar, etiqueta) => opciones({ valor, lista: [[true, 'Sí'], [false, 'No']], alCambiar, etiqueta });

export const pct = v => (v === null || v === undefined ? '—' : `${formatoNumero(v, 2).replace(/,?0+$/, '')} %`);
export const num = (v, d = 2) => (v === null || v === undefined ? '—' : formatoNumero(v, d).replace(/,?0+$/, ''));
