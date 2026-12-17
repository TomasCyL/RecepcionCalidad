// Mantenedores (solo administrador): defectos, clasificación, agrupación, roles, parámetros, productores e instalación.
import { ctx, sincronizarTodo, uso } from './contexto.js';
import { h, montar, ir, aviso, confirmar, pedirTexto } from './dom.js';
import { encabezado, franjaDemo } from './marco.js';
import { campo, entradaNumero, selector } from './campos.js';
import { fechaHoraCL } from './vista.js';
import { tieneRol } from '../domain/estados.js';
import { NOTAS, TABLA_SEMILLA } from '../domain/clasificacion.js';
import { agregarDefecto, renombrarDefecto, nuevaVersionTabla, leerCatalogoCSV, renombrarEnAgrupacion, sinTildes } from '../domain/catalogo.js';
import { defectosSemilla } from '../data/sync.js';
import { crearListasFaltantes, ESQUEMA } from '../data/listas.js';

const PESTANAS = [['defectos', 'Defectos'], ['clasificacion', 'Clasificación'], ['agrupacion', 'Agrupación'], ['roles', 'Roles'],
  ['parametros', 'Parámetros'], ['productores', 'Productores'], ['instalacion', 'Instalación']];
const ESPECIES = [['CEREZA', 'Cereza'], ['CAROZO', 'Carozo']];
const estado = { especie: 'CEREZA' };

export async function pantallaMantenedores(pestana = 'defectos') {
  if (!tieneRol(ctx.usuario, 'administrador')) return ir('#/inicio');
  if (!PANELES[pestana]) return ir('#/mantenedores');
  const repintar = () => pantallaMantenedores(pestana);
  const cuerpo = await PANELES[pestana](repintar);
  montar(encabezado('Mantenedores'), franjaDemo(),
    h('nav', { class: 'pasos' }, PESTANAS.map(([id, t]) => h('a', { href: `#/mantenedores/${id}`, class: id === pestana ? 'actual' : '' }, t))),
    h('main', { class: 'pagina' }, cuerpo));
}

const selectorEspecie = repintar => h('div', { class: 'opciones' }, ESPECIES.map(([v, t]) =>
  h('button', { type: 'button', class: `opcion ${estado.especie === v ? 'activa' : ''}`, onclick: () => { estado.especie = v; repintar(); } }, t)));

async function intentar(accion, mensajeOk) {
  try {
    await accion();
    await sincronizarTodo();
    if (mensajeOk) aviso(mensajeOk);
    return true;
  } catch (e) {
    aviso(e.name === 'ErrorSinConexion' ? 'Los mantenedores necesitan conexión.' : e.message, 'error');
    return false;
  }
}

// La primera vez, los valores iniciales se copian a SharePoint para poder editarlos.
async function asegurarDefectosEnSP() {
  if ((await ctx.sp.listar('Catalogo_Defectos')).length) return;
  await ctx.sp.crearVarios('Catalogo_Defectos', defectosSemilla().map(d => ({ Title: d.nombre, Especie: d.especie, Tipo: d.tipo, Defecto: d.nombre, Activo: true })));
  await sincronizarTodo();
}

async function guardarTabla(nueva) {
  for (const fila of (await ctx.sp.listar('Tabla_Clasificacion')).filter(f => f.Vigente)) await ctx.sp.actualizar('Tabla_Clasificacion', fila.id, { Vigente: false });
  await ctx.sp.crear('Tabla_Clasificacion', { Title: `Versión ${nueva.version}`, Version: nueva.version, Vigente: true, Contenido: JSON.stringify(nueva),
    CambiadoPor: ctx.usuario.correo, CambiadoEl: new Date().toISOString() });
}

const PANELES = {
  async defectos(repintar) {
    const bloque = (tipo, titulo) => {
      const lista = ctx.cat.defectos.filter(d => d.especie === estado.especie && d.tipo === tipo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      const agregar = async () => {
        const nombre = await pedirTexto(`Nuevo defecto de ${titulo.toLowerCase()}`, 'Nombre del defecto');
        if (!nombre) return;
        if (await intentar(async () => {
          await asegurarDefectosEnSP();
          agregarDefecto(ctx.cat.defectos, { especie: estado.especie, tipo, nombre });
          await ctx.sp.crear('Catalogo_Defectos', { Title: nombre, Especie: estado.especie, Tipo: tipo, Defecto: nombre, Activo: true });
          await uso('MANTENEDOR_DEFECTOS', `Agregó ${nombre}`);
        }, 'Defecto agregado.')) repintar();
      };
      const renombrar = d => async () => {
        const nombre = await pedirTexto('Renombrar defecto', 'Nuevo nombre', d.nombre);
        if (!nombre || nombre === d.nombre) return;
        if (await intentar(async () => {
          await asegurarDefectosEnSP();
          const actual = ctx.cat.defectos.find(x => x.especie === d.especie && x.tipo === d.tipo && x.nombre === d.nombre);
          renombrarDefecto(ctx.cat.defectos, ctx.cat.defectos.indexOf(actual), nombre);
          await ctx.sp.actualizar('Catalogo_Defectos', actual.id, { Defecto: nombre, Title: nombre });
          const tabla = renombrarEnAgrupacion(ctx.cat.clasificacion, d.especie, d.nombre, nombre);
          if (tabla) await guardarTabla(tabla);
          await uso('MANTENEDOR_DEFECTOS', `Renombró ${d.nombre} a ${nombre}`);
        }, 'Defecto renombrado.')) repintar();
      };
      const alternar = d => async () => {
        if (await intentar(async () => {
          await asegurarDefectosEnSP();
          const actual = ctx.cat.defectos.find(x => x.especie === d.especie && x.tipo === d.tipo && x.nombre === d.nombre);
          await ctx.sp.actualizar('Catalogo_Defectos', actual.id, { Activo: !d.activo });
          await uso('MANTENEDOR_DEFECTOS', `${d.activo ? 'Desactivó' : 'Activó'} ${d.nombre}`);
        })) repintar();
      };
      return h('fieldset', { class: 'bloque' }, h('legend', {}, `${titulo} (${lista.filter(d => d.activo).length} activos)`),
        h('table', { class: 'tabla' }, h('tbody', {}, lista.map(d => h('tr', { class: d.activo ? '' : 'inactivo' },
          h('td', {}, d.nombre), h('td', {}, d.activo ? 'Activo' : 'Inactivo'),
          h('td', { class: 'celda-acciones' }, h('button', { class: 'btn chico', onclick: renombrar(d) }, 'Renombrar'),
            h('button', { class: 'btn chico', onclick: alternar(d) }, d.activo ? 'Desactivar' : 'Activar')))))),
        h('button', { class: 'btn primario', onclick: agregar }, 'Agregar defecto'));
    };
    return h('div', {}, h('h1', {}, 'Defectos'),
      h('p', { class: 'ayuda' }, 'Un defecto con registros no se borra: se desactiva y deja de ofrecerse en registros nuevos.'),
      selectorEspecie(repintar), bloque('CALIDAD', 'Calidad'), bloque('CONDICION', 'Condición'));
  },

  async clasificacion(repintar) {
    const tabla = ctx.cat.clasificacion;
    const tramos = JSON.parse(JSON.stringify(tabla.tramos));
    const notas = NOTAS[estado.especie];
    const factores = tabla.agrupacion.filter(a => a.especie === estado.especie).map(a => a.factor);
    const celda = t => {
      const limite = clave => entradaNumero({ valor: t[clave], etiqueta: `${t.factor}, ${notas[t.nota]}, ${clave}`, clase: 'mini', alCambiar: v => { t[clave] = v; } });
      const incluye = clave => {
        const s = h('select', { class: 'mini', 'aria-label': `${t.factor}, ${notas[t.nota]}, ${clave}`, onchange: () => { t[clave] = s.value === '1'; } },
          h('option', { value: '1', selected: t[clave] }, '≤'), h('option', { value: '0', selected: !t[clave] }, '<'));
        return s;
      };
      return h('td', {}, h('div', { class: 'tramo' }, limite('desde'), incluye('incluyeDesde'), h('span', {}, 'valor'), incluye('incluyeHasta'), limite('hasta')));
    };
    const guardar = async () => {
      if (await intentar(async () => {
        const nueva = nuevaVersionTabla(tabla, { tramos, agrupacion: tabla.agrupacion });
        await guardarTabla(nueva);
        await uso('MANTENEDOR_CLASIFICACION', `Versión ${nueva.version}`);
      }, 'Tabla guardada como nueva versión.')) repintar();
    };
    return h('div', {}, h('h1', {}, `Tabla de clasificación · versión ${tabla.version}`),
      h('p', { class: 'ayuda' }, 'Cada tramo va de «desde» a «hasta». Deja un extremo vacío si no tiene límite. Al guardar se revisa que no queden valores sin nota ni con dos notas. Los registros ya enviados conservan la versión con que se calificaron.'),
      selectorEspecie(repintar),
      h('div', { class: 'tabla-desliza' }, h('table', { class: 'tabla clasificacion' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Factor'), notas.map(n => h('th', {}, n)))),
        h('tbody', {}, factores.map(factor => h('tr', {}, h('th', {}, factor),
          notas.map((_, n) => { const t = tramos.find(x => x.especie === estado.especie && x.factor === factor && x.nota === n); return t ? celda(t) : h('td', {}, '—'); })))))),
      h('button', { class: 'btn primario', onclick: guardar }, 'Guardar nueva versión'));
  },

  async agrupacion(repintar) {
    const tabla = ctx.cat.clasificacion;
    const agrupacion = JSON.parse(JSON.stringify(tabla.agrupacion));
    const nombres = [...new Set(ctx.cat.defectos.filter(d => d.especie === estado.especie && d.activo).map(d => d.nombre))].sort((a, b) => a.localeCompare(b, 'es'));
    const guardar = async () => {
      if (await intentar(async () => {
        const nueva = nuevaVersionTabla(tabla, { tramos: tabla.tramos, agrupacion });
        await guardarTabla(nueva);
        await uso('MANTENEDOR_CLASIFICACION', `Agrupación, versión ${nueva.version}`);
      }, 'Agrupación guardada como nueva versión.')) repintar();
    };
    return h('div', {}, h('h1', {}, 'Defectos que suman a cada factor'),
      h('p', { class: 'ayuda' }, 'Sólidos solubles usa el promedio general de las lecturas y Exportable usa el valor del cierre.'),
      selectorEspecie(repintar),
      agrupacion.filter(a => a.especie === estado.especie && a.origen === 'DEFECTOS').map(a => h('fieldset', { class: 'bloque' }, h('legend', {}, a.factor),
        h('div', { class: 'casillas' }, [...new Set([...a.defectos, ...nombres])].map(n => h('label', {},
          h('input', { type: 'checkbox', checked: a.defectos.includes(n),
            onchange: e => { a.defectos = e.target.checked ? [...a.defectos, n] : a.defectos.filter(x => x !== n); } }), ' ', n))))),
      h('button', { class: 'btn primario', onclick: guardar }, 'Guardar nueva versión'));
  },

  async roles(repintar) {
    const roles = ctx.cat.roles;
    let correo = ''; let rol = 'registrador';
    const agregar = async () => {
      const limpio = correo.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)) return aviso('Escribe un correo válido.', 'error');
      if (roles.some(r => r.correo === limpio && r.rol === rol)) return aviso('Esa persona ya tiene ese rol.', 'error');
      if (await intentar(async () => {
        await ctx.sp.crear('Roles', { Title: limpio, Correo: limpio, Rol: rol });
        await uso('MANTENEDOR_ROLES', `Agregó ${limpio} como ${rol}`);
      }, 'Rol agregado.')) repintar();
    };
    const quitar = r => async () => {
      if (r.rol === 'administrador' && roles.filter(x => x.rol === 'administrador').length === 1) return aviso('No se puede quitar al único administrador.', 'error');
      if (!(await confirmar('Quitar rol', `${r.correo} dejará de ser ${r.rol}.`, 'Quitar'))) return;
      if (await intentar(async () => {
        await ctx.sp.borrar('Roles', r.id);
        await uso('MANTENEDOR_ROLES', `Quitó ${r.correo} de ${r.rol}`);
      }, 'Rol quitado.')) repintar();
    };
    return h('div', {}, h('h1', {}, 'Roles'),
      roles.length ? h('table', { class: 'tabla' }, h('thead', {}, h('tr', {}, h('th', {}, 'Correo'), h('th', {}, 'Rol'), h('th', {}, ''))),
        h('tbody', {}, roles.map(r => h('tr', {}, h('td', {}, r.correo), h('td', {}, r.rol),
          h('td', { class: 'celda-acciones' }, h('button', { class: 'btn chico', onclick: quitar(r) }, 'Quitar'))))))
        : h('p', { class: 'alerta' }, 'La lista de roles está vacía: por ahora cualquier persona que entre es administradora. Agrega primero tu correo como administrador.'),
      h('div', { class: 'grilla-campos' },
        campo('Correo', h('input', { type: 'email', 'aria-label': 'Correo', oninput: e => { correo = e.target.value; } })),
        campo('Rol', selector({ valor: rol, opciones: ['registrador', 'validador', 'administrador'], etiqueta: 'Rol', alCambiar: v => { rol = v || 'registrador'; } }))),
      h('button', { class: 'btn primario', onclick: agregar }, 'Agregar'));
  },

  async parametros(repintar) {
    const p = { ...ctx.cat.parametros };
    const guardar = async () => {
      if (p.tMin !== null && p.tMax !== null && p.tMin > p.tMax) return aviso('El mínimo no puede ser mayor que el máximo.', 'error');
      if (await intentar(async () => {
        const filas = await ctx.sp.listar('RC_Parametros');
        for (const clave of ['tMin', 'tMax']) {
          const fila = filas.find(f => f.Clave === clave);
          const Valor = p[clave] === null ? '' : String(p[clave]);
          if (fila) await ctx.sp.actualizar('RC_Parametros', fila.id, { Valor });
          else await ctx.sp.crear('RC_Parametros', { Title: clave, Clave: clave, Valor });
        }
        await uso('MANTENEDOR_PARAMETROS', `tMin ${p.tMin ?? 'vacío'}, tMax ${p.tMax ?? 'vacío'}`);
      }, 'Parámetros guardados.')) repintar();
    };
    return h('div', {}, h('h1', {}, 'Parámetros'),
      h('p', { class: 'ayuda' }, 'Rango de temperatura de pulpa para avisar al enviar. Si se dejan vacíos, la temperatura solo se registra como dato.'),
      h('div', { class: 'grilla-campos' },
        campo('Temperatura mínima (°C)', entradaNumero({ valor: p.tMin, etiqueta: 'Temperatura mínima', alCambiar: v => { p.tMin = v; } })),
        campo('Temperatura máxima (°C)', entradaNumero({ valor: p.tMax, etiqueta: 'Temperatura máxima', alCambiar: v => { p.tMax = v; } }))),
      h('button', { class: 'btn primario', onclick: guardar }, 'Guardar'));
  },

  async productores(repintar) {
    const actuales = ctx.cat.productores;
    const importar = async e => {
      const archivo = e.target.files[0];
      if (!archivo) return;
      let filas;
      try { filas = leerCatalogoCSV(await archivo.text()); } catch (err) { e.target.value = ''; return aviso(err.message, 'error'); }
      if (!(await confirmar('Importar catálogo', `Se reemplazará el catálogo actual (${actuales.length} filas) por ${filas.length} filas del archivo.`, 'Importar'))) { e.target.value = ''; return; }
      if (await intentar(async () => {
        const viejas = await ctx.sp.listar('Catalogo_Productores');
        if (viejas.length) await ctx.sp.borrarVarios('Catalogo_Productores', viejas.map(f => f.id));
        await ctx.sp.crearVarios('Catalogo_Productores', filas.map(f => ({ Title: f.productor, Especie: f.especie, Productor: f.productor, Variedad: f.variedad, Pulpa: f.pulpa, Activo: true })));
        await uso('IMPORTAR_CATALOGO', `${filas.length} filas`);
      }, `Catálogo importado: ${filas.length} filas.`)) repintar();
    };
    const resumen = ESPECIES.map(([v, t]) => {
      const propias = actuales.filter(p => p.especie === v);
      return `${t}: ${new Set(propias.map(p => sinTildes(p.productor))).size} productores, ${propias.length} combinaciones productor-variedad`;
    });
    const meta = ctx.cat.productoresMeta;
    const deSdt = meta?.origen === 'SDT';
    return h('div', {}, h('h1', {}, 'Catálogo de productores y variedades'),
      deSdt
        ? h('p', { class: 'correcto' }, `Se lee automáticamente del catálogo de SDT que publica Producción Agrícola (lista AG_Catalogo). Última publicación: ${meta.actualizado ? fechaHoraCL(meta.actualizado) : 'sin fecha'}.`)
        : h('p', { class: 'alerta' }, ctx.demo ? 'En modo demostración el catálogo se importa por archivo.' : 'No se pudo leer el catálogo de SDT de Producción Agrícola; se usa el catálogo importado por archivo.'),
      h('ul', {}, resumen.map(r => h('li', {}, r))),
      h('p', { class: 'ayuda' }, deSdt
        ? 'La app lo vuelve a leer cada vez que se abre con señal. Si falta un productor o una variedad, hay que actualizarlo en SDT y publicar desde el Mantenedor de Producción Agrícola.'
        : 'Importa un archivo CSV separado por punto y coma, con las columnas: Especie;Productor;Variedad;Pulpa. Especie debe decir CEREZA o CAROZO.'),
      deSdt ? null : campo('Archivo CSV', h('input', { type: 'file', accept: '.csv,text/csv', onchange: importar })));
  },

  async instalacion(repintar) {
    const crearListas = async () => {
      if (await intentar(async () => {
        const creadas = await crearListasFaltantes(ctx.graph);
        aviso(creadas.length ? `Listas creadas: ${creadas.join(', ')}.` : 'Todas las listas ya existían.');
      })) repintar();
    };
    const cargarIniciales = async () => {
      if (await intentar(async () => {
        await asegurarDefectosEnSP();
        if (!(await ctx.sp.listar('Tabla_Clasificacion')).length) await guardarTabla(TABLA_SEMILLA);
        if (!(await ctx.sp.listar('Roles')).length) await ctx.sp.crear('Roles', { Title: ctx.usuario.correo, Correo: ctx.usuario.correo, Rol: 'administrador' });
      }, 'Valores iniciales cargados.')) repintar();
    };
    return h('div', {}, h('h1', {}, 'Instalación'),
      h('ol', { class: 'pasos-instalacion' },
        h('li', {}, h('p', {}, `Crear en SharePoint las ${Object.keys(ESQUEMA).length} listas que usa la app. No toca listas existentes.`),
          ctx.demo ? h('p', { class: 'ayuda' }, 'No aplica en modo demostración.') : h('button', { class: 'btn primario', onclick: crearListas }, 'Crear listas faltantes')),
        h('li', {}, h('p', {}, 'Cargar los defectos de las planillas, la tabla de clasificación inicial y dejarte como administrador (solo si esas listas están vacías).'),
          h('button', { class: 'btn primario', onclick: cargarIniciales }, 'Cargar valores iniciales')),
        h('li', {}, h('p', {}, 'Agregar a las personas en Roles e importar el catálogo de productores.'))),
      h('p', { class: 'ayuda' }, `Versión de la app: ${(await import('../../config.js')).CONFIG.appVersion}. Listas: ${Object.keys(ESQUEMA).join(', ')}.`));
  },
};
