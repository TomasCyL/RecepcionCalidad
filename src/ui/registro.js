// Pasos del registro de una recepción. Cada cambio se guarda de inmediato en la tablet.
import { ctx } from './contexto.js';
import { h, montar, ir } from './dom.js';
import { encabezado, franjaDemo } from './marco.js';
import { campo, entradaNumero, entradaTexto, selector, opciones, siNo, pct, num } from './campos.js';
import { elegirDefecto, conteoUsoLocal } from './defectos.js';
import { FORMULARIOS, SUB_ESPECIES_CAROZO, PULPAS, VELOCIDADES_PROCESO } from '../domain/formularios.js';
import { porcentaje, sumaFrutos, totalesDefectos, promediosLecturas, exportableCalculado, precalibrePct } from '../domain/calculos.js';
import { puedeEditar } from '../domain/estados.js';
import { buscarLote, aplicarLote, soltarLote } from '../domain/lotes.js';
import { formatoNumero } from '../domain/numeros.js';

const tituloSeccion = (s, especie) => (s.id === 'lecturas' && especie === 'CAROZO' ? 'Presiones y sólidos solubles' : s.titulo);

export async function pantallaRegistro(idLocal, seccionId) {
  const reg = await ctx.db.obtenerRegistro(idLocal);
  if (!reg) return ir('#/inicio');
  if (!puedeEditar(reg, ctx.usuario)) return ir(`#/detalle/${idLocal}`);
  const f = FORMULARIOS[reg.especie];
  const i = f.secciones.findIndex(s => s.id === seccionId);
  if (i < 0) return ir(`#/registro/${idLocal}/cabecera`);
  const guardar = () => ctx.db.guardarRegistro(reg);
  const ruta = n => `#/registro/${idLocal}/${f.secciones[n].id}`;

  // Repinta la sección con el registro que ya está en memoria (no vuelve a leerlo de la base).
  async function pintar() {
    const cuerpo = await SECCIONES[seccionId]({ reg, f, guardar, repintar: pintar });
    const y = window.scrollY;
    montar(
      encabezado(`${f.nombre} · Lote ${reg.cabecera.lote || 'nuevo'}`, { volver: '#/inicio' }), franjaDemo(),
      h('nav', { class: 'pasos', 'aria-label': 'Secciones' }, f.secciones.map((s, n) =>
        h('a', { href: ruta(n), class: n === i ? 'actual' : '', 'aria-current': n === i ? 'step' : null }, tituloSeccion(s, reg.especie)))),
      h('main', { class: 'pagina' },
        reg.estado === 'DEVUELTA' && reg.comentarioDevolucion ? h('p', { class: 'alerta' }, `Devuelto por validación: ${reg.comentarioDevolucion}`) : null,
        h('h1', {}, tituloSeccion(f.secciones[i], reg.especie)), cuerpo),
      h('footer', { class: 'barra-pasos' },
        i > 0 ? h('a', { class: 'btn', href: ruta(i - 1) }, 'Anterior') : h('span', {}),
        i < f.secciones.length - 1
          ? h('a', { class: 'btn primario', href: ruta(i + 1) }, 'Siguiente')
          : h('a', { class: 'btn primario', href: `#/resumen/${idLocal}` }, 'Revisar y enviar')));
    window.scrollTo(0, y);
  }
  await pintar();
  window.scrollTo(0, 0);
}

const SECCIONES = {
  cabecera({ reg, f, guardar, repintar }) {
    const cab = reg.cabecera;
    const poner = clave => v => { cab[clave] = v; guardar(); };
    // En carozo, si el catálogo trae la especie de cada variedad, se filtra por la especie elegida.
    const catalogo = ctx.cat.productores.filter(p => p.especie === reg.especie && (!p.subEspecie || !cab.subEspecie || p.subEspecie === cab.subEspecie));
    const productores = [...new Set(catalogo.map(p => p.productor))].sort((a, b) => a.localeCompare(b, 'es'));
    const variedades = [...new Set(catalogo.filter(p => p.productor === cab.productor).map(p => p.variedad))].sort((a, b) => a.localeCompare(b, 'es'));
    const conCatalogo = catalogo.length > 0;
    const esNectarin = cab.subEspecie === 'Nectarín';
    const leido = ctx.cat.lotesSdtMeta?.actualizado || null;
    const hayLotes = ctx.cat.lotesSdt.length > 0;

    // Registro abierto desde un lote de SDT: esos datos no se digitan. Si SDT cambió (más bins, otro estado), se actualizan solos.
    if (reg.sdt) {
      const vigente = buscarLote(ctx.cat.lotesSdt, reg.especie, reg.sdt.lote);
      if (vigente) {
        const antes = JSON.stringify([cab, reg.sdt]);
        aplicarLote(reg, vigente, leido);
        if (JSON.stringify([cab, reg.sdt]) !== antes) guardar();
      }
      const dato = (etiqueta, valor) => h('div', { class: 'dato-sdt' }, h('span', {}, etiqueta), h('strong', {}, valor || '—'));
      return h('div', {},
        h('section', { class: 'ficha-sdt', 'aria-label': 'Datos del lote en SDT' },
          h('div', { class: 'ficha-sdt-titulo' }, h('strong', {}, `Lote ${cab.lote}`), h('span', { class: 'chip' }, reg.sdt.estado),
            h('span', { class: 'ayuda' }, vigente ? 'Datos tomados de SDT' : 'Datos tomados de SDT (el lote ya no está en la lista reciente)')),
          h('div', { class: 'ficha-sdt-datos' },
            dato('Productor', cab.productor), dato('Especie', cab.subEspecie || f.nombre), dato('Variedad', cab.variedad),
            dato(reg.especie === 'CEREZA' ? 'Bins o totes' : 'Bins', cab.bins === null ? null : formatoNumero(cab.bins, 0)),
            dato('Kilos', reg.sdt.kilos === null ? null : formatoNumero(reg.sdt.kilos, 0)), dato('Fecha', cab.fecha?.split('-').reverse().join('-')),
            dato('Hora de ingreso', cab.horaIngreso), dato('CSG', reg.sdt.csg), dato('Guía', reg.sdt.guia)),
          h('button', { class: 'btn chico', onclick: () => { soltarLote(reg); guardar(); repintar(); } }, 'Los datos no corresponden: corregir a mano')),
        h('div', { class: 'grilla-campos' },
          esNectarin ? campo('Color de pulpa', opciones({ valor: cab.pulpa, lista: PULPAS.map(p => [p, p]), alCambiar: poner('pulpa'), etiqueta: 'Color de pulpa' })) : null,
          !cab.horaIngreso && f.cabecera.includes('horaIngreso') ? campo('Hora de ingreso', entradaTexto({ valor: cab.horaIngreso, tipo: 'time', alCambiar: poner('horaIngreso'), etiqueta: 'Hora de ingreso' })) : null,
          f.cabecera.includes('numPlanilla') ? campo('N° de planilla', entradaNumero({ valor: cab.numPlanilla, entero: true, alCambiar: poner('numPlanilla'), etiqueta: 'N° de planilla' })) : null,
          campo('Temperatura de pulpa (°C)', entradaNumero({ valor: cab.tPulpa, alCambiar: poner('tPulpa'), etiqueta: 'Temperatura de pulpa' }))));
    }

    // El número se guarda mientras se escribe; recién al terminar (salir del campo o Enter) se busca en SDT,
    // para no completar con un lote más corto a medio digitar.
    const entradaLote = h('input', { type: 'text', inputmode: 'numeric', value: cab.lote ?? '', autocomplete: 'off', 'aria-label': 'Lote',
      oninput: () => { cab.lote = entradaLote.value.trim(); guardar(); },
      onchange: () => {
        const encontrado = buscarLote(ctx.cat.lotesSdt, reg.especie, cab.lote);
        if (encontrado) aplicarLote(reg, encontrado, leido);
        guardar();
        if (encontrado || hayLotes) repintar();
      } });
    const ayudaLote = hayLotes && cab.lote && !buscarLote(ctx.cat.lotesSdt, reg.especie, cab.lote) ? 'Este lote no aparece entre los recibidos en SDT. Revisa el número.' : null;
    return h('div', { class: 'grilla-campos' },
      campo('Fecha', entradaTexto({ valor: cab.fecha, tipo: 'date', alCambiar: poner('fecha'), etiqueta: 'Fecha' })),
      f.cabecera.includes('horaIngreso') ? campo('Hora de ingreso', entradaTexto({ valor: cab.horaIngreso, tipo: 'time', alCambiar: poner('horaIngreso'), etiqueta: 'Hora de ingreso' })) : null,
      campo('N° de lote', entradaLote, ayudaLote),
      f.cabecera.includes('subEspecie') ? campo('Especie', selector({ valor: cab.subEspecie, opciones: SUB_ESPECIES_CAROZO, etiqueta: 'Especie',
        alCambiar: v => {
          cab.subEspecie = v; if (v !== 'Nectarín') cab.pulpa = null;
          const sirve = p => p.especie === reg.especie && (!p.subEspecie || !v || p.subEspecie === v);
          if (ctx.cat.productores.some(p => p.especie === reg.especie) && !ctx.cat.productores.some(p => sirve(p) && p.productor === cab.productor && p.variedad === cab.variedad)) {
            cab.variedad = '';
            if (!ctx.cat.productores.some(p => sirve(p) && p.productor === cab.productor)) cab.productor = '';
          }
          guardar(); repintar();
        } })) : null,
      conCatalogo
        ? campo('Productor', selector({ valor: cab.productor, opciones: productores, etiqueta: 'Productor',
          alCambiar: v => { cab.productor = v || ''; cab.variedad = ''; guardar(); repintar(); } }))
        : campo('Productor', entradaTexto({ valor: cab.productor, alCambiar: poner('productor'), etiqueta: 'Productor' }), 'Catálogo de productores sin cargar: se escribe a mano.'),
      conCatalogo
        ? campo('Variedad', selector({ valor: cab.variedad, opciones: variedades, etiqueta: 'Variedad', vacio: cab.productor ? 'Elegir…' : 'Elige primero el productor',
          alCambiar: v => {
            cab.variedad = v || '';
            const fila = catalogo.find(p => p.productor === cab.productor && p.variedad === v);
            if (fila?.pulpa && esNectarin) cab.pulpa = fila.pulpa;
            if (fila?.subEspecie && !cab.subEspecie && f.cabecera.includes('subEspecie')) cab.subEspecie = fila.subEspecie;
            guardar(); repintar();
          } }))
        : campo('Variedad', entradaTexto({ valor: cab.variedad, alCambiar: poner('variedad'), etiqueta: 'Variedad' })),
      esNectarin ? campo('Color de pulpa', opciones({ valor: cab.pulpa, lista: PULPAS.map(p => [p, p]), alCambiar: poner('pulpa'), etiqueta: 'Color de pulpa' })) : null,
      campo(reg.especie === 'CEREZA' ? 'N° de bins o totes' : 'N° de bins', entradaNumero({ valor: cab.bins, entero: true, alCambiar: poner('bins'), etiqueta: 'Bins' })),
      f.cabecera.includes('numPlanilla') ? campo('N° de planilla', entradaNumero({ valor: cab.numPlanilla, entero: true, alCambiar: poner('numPlanilla'), etiqueta: 'N° de planilla' })) : null,
      campo('Temperatura de pulpa (°C)', entradaNumero({ valor: cab.tPulpa, alCambiar: poner('tPulpa'), etiqueta: 'Temperatura de pulpa' })));
  },

  transporte({ reg, guardar, repintar }) {
    const noAplica = reg.transporte === 'NO_APLICA';
    const t = noAplica || !reg.transporte ? {} : reg.transporte;
    const poner = clave => v => {
      if (!reg.transporte || reg.transporte === 'NO_APLICA') reg.transporte = { tipo: null, cobertura: null, reflectante: null, termo: null, seteo: null };
      reg.transporte[clave] = v;
      if (clave === 'termo' && !v) reg.transporte.seteo = null;
      guardar();
      if (clave === 'termo') repintar();
    };
    return h('div', {},
      conmutadorNoAplica(noAplica, v => { reg.transporte = v ? 'NO_APLICA' : null; guardar(); repintar(); }),
      noAplica ? null : h('div', { class: 'grilla-campos' },
        campo('Tipo', opciones({ valor: t.tipo ?? null, lista: ['Tractor', 'Camión', 'Camión termo'].map(x => [x, x]), alCambiar: poner('tipo'), etiqueta: 'Tipo de transporte' })),
        campo('Cobertura', opciones({ valor: t.cobertura ?? null, lista: ['Malla', 'Carpa', 'Sin cobertura'].map(x => [x, x]), alCambiar: poner('cobertura'), etiqueta: 'Cobertura' })),
        campo('Reflectante', siNo(t.reflectante ?? null, poner('reflectante'), 'Reflectante')),
        campo('Termo', siNo(t.termo ?? null, poner('termo'), 'Termo')),
        t.termo ? campo('Seteo (°C)', entradaNumero({ valor: t.seteo, alCambiar: poner('seteo'), etiqueta: 'Seteo' })) : null));
  },

  calibres({ reg, f, guardar }) {
    return grillaFrutos({ reg, guardar, claves: f.calibres, mapa: 'calibres', conTotal: true, titulo: 'Calibre' });
  },

  color({ reg, f, guardar }) {
    return grillaFrutos({ reg, guardar, claves: f.colores, mapa: 'colores', conTotal: false, titulo: reg.especie === 'CEREZA' ? 'Color' : '% de color de cubrimiento' });
  },

  lecturas({ reg, f, guardar, repintar }) {
    const noAplica = reg.lecturas === 'NO_APLICA';
    const g = f.gruposLectura;
    const valor = (grupo, punto, fruto) => (Array.isArray(reg.lecturas) ? reg.lecturas.find(l => l.grupo === grupo && l.punto === punto && l.fruto === fruto)?.valor ?? null : null);
    const promedios = {};
    const refrescar = () => {
      const p = promediosLecturas(reg);
      for (const [clave, el] of Object.entries(promedios)) {
        const [grupo, punto] = clave.split('|');
        el.textContent = num(grupo === '*' ? p.general[punto] : p.porGrupo[grupo]?.[punto]);
      }
    };
    const poner = (grupo, punto, fruto) => v => {
      if (!Array.isArray(reg.lecturas)) reg.lecturas = [];
      reg.lecturas = reg.lecturas.filter(l => !(l.grupo === grupo && l.punto === punto && l.fruto === fruto));
      if (v !== null) reg.lecturas.push({ grupo, punto, fruto, valor: v });
      guardar(); refrescar();
    };
    const prom = (grupo, punto) => (promedios[`${grupo}|${punto}`] = h('strong', { class: 'promedio' }, '—'));
    let contenido = null;
    if (!noAplica && g.tipo === 'SS_POR_COLOR') {
      contenido = g.grupos.map(grupo => h('fieldset', { class: 'bloque' }, h('legend', {}, grupo),
        h('div', { class: 'lecturas-fila' }, Array.from({ length: g.lecturasPorGrupo }, (_, n) =>
          entradaNumero({ valor: valor(grupo, 'SS', n + 1), alCambiar: poner(grupo, 'SS', n + 1), etiqueta: `${grupo}, lectura ${n + 1}` }))),
        h('div', { class: 'lecturas-pie' },
          h('span', {}, 'Promedio sólidos solubles: ', prom(grupo, 'SS')),
          h('label', { class: 'en-linea' }, 'Firmeza (gr-fuerza) ', entradaNumero({ valor: valor(grupo, 'Firmeza', 1), alCambiar: poner(grupo, 'Firmeza', 1), etiqueta: `${grupo}, firmeza` })))));
      contenido.push(h('p', { class: 'total-linea' }, 'Promedio general de sólidos solubles: ', prom('*', 'SS')));
    } else if (!noAplica) {
      contenido = g.grupos.map(grupo => h('fieldset', { class: 'bloque' }, h('legend', {}, `Tamaño ${grupo.toLowerCase()}`),
        h('div', { class: 'tabla-desliza' }, h('table', { class: 'tabla-lecturas' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Fruto'), g.puntos.map(p => h('th', {}, p === 'SS' ? 'S.S.' : p)))),
          h('tbody', {}, Array.from({ length: g.frutosPorGrupo }, (_, n) => h('tr', {}, h('th', {}, n + 1),
            g.puntos.map(p => h('td', {}, entradaNumero({ valor: valor(grupo, p, n + 1), alCambiar: poner(grupo, p, n + 1), etiqueta: `${grupo}, ${p}, fruto ${n + 1}` })))))),
          h('tfoot', {}, h('tr', {}, h('th', {}, 'Prom.'), g.puntos.map(p => h('td', {}, prom(grupo, p)))))))));
      contenido.push(h('div', { class: 'tabla-desliza' }, h('table', { class: 'tabla-lecturas' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), g.puntos.map(p => h('th', {}, p === 'SS' ? 'S.S.' : p)))),
        h('tbody', {}, h('tr', {}, h('th', {}, 'Promedio general'), g.puntos.map(p => h('td', {}, prom('*', p))))))));
    }
    const nodo = h('div', {},
      conmutadorNoAplica(noAplica, v => { reg.lecturas = v ? 'NO_APLICA' : null; guardar(); repintar(); }),
      noAplica ? null : h('p', { class: 'ayuda' }, reg.especie === 'CEREZA' ? 'Hasta 10 lecturas por grupo: llena las que tengas. Si un grupo no tiene fruta, déjalo vacío.' : 'Si un grupo no tiene fruta, déjalo completamente vacío.'),
      contenido);
    refrescar();
    return nodo;
  },

  async defectos({ reg, guardar, repintar }) {
    const conteoUso = await conteoUsoLocal();
    const bloque = (tipo, titulo) => {
      const propios = reg.defectos.filter(d => d.tipo === tipo);
      const subtotal = h('strong', {}, '');
      const celdas = new Map();
      const refrescar = () => {
        const t = totalesDefectos(reg)[tipo === 'CALIDAD' ? 'calidad' : 'condicion'];
        subtotal.textContent = `${t.frutos} frutos · ${pct(t.pct)}`;
        for (const [d, el] of celdas) el.textContent = pct(porcentaje(d.frutos, reg.totalMuestra));
        totalGeneral.textContent = pct(totalesDefectos(reg).total.pct);
        exportableDef.textContent = pct(exportableCalculado(reg));
      };
      refrescos.push(refrescar);
      return h('fieldset', { class: 'bloque' }, h('legend', {}, titulo),
        propios.length ? h('div', { class: 'grilla-frutos' }, propios.map(d => {
          const celda = h('span', { class: 'pct' }, '');
          celdas.set(d, celda);
          return h('div', { class: 'fila-frutos' }, h('span', { class: 'nombre' }, d.nombre),
            entradaNumero({ valor: d.frutos, entero: true, etiqueta: `${d.nombre}, número de frutos`, alCambiar: v => { d.frutos = v; guardar(); refrescos.forEach(r => r()); } }),
            celda,
            h('button', { type: 'button', class: 'btn chico', 'aria-label': `Quitar ${d.nombre}`,
              onclick: () => { reg.defectos = reg.defectos.filter(x => x !== d); guardar(); repintar(); } }, 'Quitar'));
        })) : h('p', { class: 'vacio' }, 'Sin defectos registrados.'),
        h('div', { class: 'pie-bloque' },
          h('button', { type: 'button', class: 'btn primario', onclick: async () => {
            const nombre = await elegirDefecto({ especie: reg.especie, tipo, elegidos: reg.defectos, conteoUso });
            if (!nombre) return;
            reg.defectos.push({ id: crypto.randomUUID(), tipo, nombre, frutos: null });
            await guardar(); await repintar();
            [...document.querySelectorAll('.fila-frutos')].find(f => f.querySelector('.nombre')?.textContent === nombre)?.querySelector('input')?.focus();
          } }, 'Agregar defecto'),
          h('span', {}, 'Subtotal: ', subtotal)));
    };
    const refrescos = [];
    const totalGeneral = h('strong', {}, '');
    const exportableDef = h('strong', {}, '');
    const nodo = h('div', {},
      reg.totalMuestra ? null : h('p', { class: 'alerta' }, 'Falta el total de la muestra (sección Calibres): sin eso no se pueden calcular los porcentajes.'),
      h('p', { class: 'ayuda' }, 'Agrega solo los defectos que tiene la fruta. Los que no agregues quedan en cero.'),
      bloque('CALIDAD', 'Defectos de calidad'), bloque('CONDICION', 'Defectos de condición'),
      h('p', { class: 'total-linea' }, 'Total defectos calidad + condición: ', totalGeneral, ' · Precalibre: ', h('strong', {}, pct(precalibrePct(reg))), ' · Exportable: ', exportableDef));
    refrescos.forEach(r => r());
    return nodo;
  },

  controles({ reg, guardar }) {
    const c = reg.controles;
    const poner = clave => v => { c[clave] = v; guardar(); };
    return h('div', { class: 'grilla-campos' }, campo('Presencia de polilla', siNo(c.polilla, poner('polilla'), 'Presencia de polilla')));
  },

  cierre({ reg, guardar }) {
    const c = reg.cierre;
    const poner = clave => v => { c[clave] = v; guardar(); };
    return h('div', { class: 'grilla-campos' },
      h('div', { class: 'campo' }, h('span', {}, reg.especie === 'CEREZA' ? '% exportable' : 'Estimado exportable'),
        h('strong', { class: 'valor-calculado' }, pct(exportableCalculado(reg))),
        h('small', {}, `Se calcula solo: 100 % − defectos ${pct(totalesDefectos(reg).total.pct)} − precalibre ${pct(precalibrePct(reg))}.`)),
      reg.especie === 'CEREZA' ? campo('Velocidad de proceso', selector({ valor: c.velocidadProceso, opciones: VELOCIDADES_PROCESO, alCambiar: v => poner('velocidadProceso')(v || null), etiqueta: 'Velocidad de proceso' })) : null,
      campo('Instrumentos de medición', entradaTexto({ valor: (c.instrumentos || []).join(', '), etiqueta: 'Instrumentos',
        alCambiar: v => poner('instrumentos')(v.split(',').map(x => x.trim()).filter(Boolean)) }), 'Códigos separados por coma.'),
      h('label', { class: 'campo ancho' }, h('span', {}, 'Observación'),
        h('textarea', { rows: 3, value: c.observacion || '', 'aria-label': 'Observación', oninput: e => poner('observacion')(e.target.value) })));
  },
};

function conmutadorNoAplica(valor, alCambiar) {
  return h('label', { class: 'conmutador' },
    h('input', { type: 'checkbox', checked: valor, onchange: e => alCambiar(e.target.checked) }), ' No aplica en esta recepción');
}

function grillaFrutos({ reg, guardar, claves, mapa, conTotal, titulo }) {
  const celdas = {};
  const pie = h('p', { class: 'total-linea' }, '');
  const refrescar = () => {
    for (const k of claves) celdas[k].textContent = pct(porcentaje(reg[mapa][k] ?? 0, reg.totalMuestra));
    const suma = sumaFrutos(reg[mapa]);
    const total = reg.totalMuestra;
    pie.textContent = total ? `Suman ${suma} de ${total} frutos${suma === total ? '. Cuadra.' : `. ${suma < total ? 'Faltan' : 'Sobran'} ${Math.abs(total - suma)}.`}` : `Suman ${suma} frutos. Falta el total de la muestra${conTotal ? '' : ' (sección Calibres)'}.`;
    pie.className = `total-linea ${total && suma === total ? 'ok' : 'mal'}`;
  };
  const nodo = h('div', {},
    conTotal ? h('div', { class: 'grilla-campos' }, campo('Total de frutos de la muestra',
      entradaNumero({ valor: reg.totalMuestra, entero: true, etiqueta: 'Total de frutos de la muestra', alCambiar: v => { reg.totalMuestra = v; guardar(); refrescar(); } }))) : null,
    h('div', { class: 'grilla-frutos' },
      h('div', { class: 'fila-frutos cabeza' }, h('span', {}, titulo), h('span', {}, 'N° frutos'), h('span', {}, '%')),
      claves.map(k => {
        celdas[k] = h('span', { class: 'pct' }, '');
        return h('div', { class: 'fila-frutos' }, h('span', { class: 'nombre' }, k),
          entradaNumero({ valor: reg[mapa][k] ?? null, entero: true, etiqueta: `${titulo} ${k}, número de frutos`,
            alCambiar: v => { if (v === null) delete reg[mapa][k]; else reg[mapa][k] = v; guardar(); refrescar(); } }),
          celdas[k]);
      })),
    pie);
  refrescar();
  return nodo;
}
