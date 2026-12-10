// Utilidades mínimas para armar la interfaz sin librerías.

export function h(tag, props = {}, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function montar(...nodos) {
  const app = document.getElementById('app');
  app.replaceChildren(...nodos.flat().filter(Boolean));
  window.scrollTo(0, 0);
}

export function aviso(texto, tipo = 'ok') {
  document.querySelector('.aviso-flotante')?.remove();
  const el = h('div', { class: `aviso-flotante ${tipo}`, role: 'status' }, texto);
  document.body.append(el);
  setTimeout(() => el.remove(), 4000);
}

// Ventana modal. Devuelve una promesa con el valor de la acción elegida (o null si se cierra).
export function modal({ titulo, cuerpo, acciones = [{ texto: 'Cerrar', valor: null }] }) {
  return new Promise(resolver => {
    const cerrar = valor => { fondo.remove(); resolver(valor); };
    const fondo = h('div', { class: 'modal-fondo', onclick: e => { if (e.target === fondo) cerrar(null); } },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
        h('h2', {}, titulo),
        h('div', { class: 'modal-cuerpo' }, cuerpo),
        h('div', { class: 'modal-acciones' }, acciones.map(a =>
          h('button', { class: `btn ${a.clase || ''}`, type: 'button', onclick: () => cerrar(typeof a.valor === 'function' ? a.valor() : a.valor) }, a.texto)))));
    document.body.append(fondo);
    fondo.querySelector('input, textarea, button')?.focus();
  });
}

export const confirmar = (titulo, texto, textoSi = 'Sí, continuar') => modal({
  titulo, cuerpo: h('p', {}, texto),
  acciones: [{ texto: 'Cancelar', valor: false }, { texto: textoSi, valor: true, clase: 'primario' }],
});

export function pedirTexto(titulo, etiqueta, inicial = '') {
  const campo = h('textarea', { rows: 3, value: inicial, 'aria-label': etiqueta });
  return modal({
    titulo, cuerpo: h('label', { class: 'campo' }, h('span', {}, etiqueta), campo),
    acciones: [{ texto: 'Cancelar', valor: null }, { texto: 'Aceptar', valor: () => campo.value.trim(), clase: 'primario' }],
  });
}

export const ir = ruta => { location.hash = ruta; };
