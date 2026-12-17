// Arranque de la app: sesión, catálogos y navegación.
import { CONFIG } from '../../config.js';
import { almacenLocal } from '../data/db.js';
import { crearSPLocal } from '../data/sp-local.js';
import { ctx, cargarCatalogosDeCache, asignarRoles, sincronizarTodo, uso } from './contexto.js';
import { h, montar, aviso } from './dom.js';
import { pantallaInicio } from './inicio.js';
import { pantallaLotes } from './lotes.js';
import { pantallaRegistro } from './registro.js';
import { pantallaResumen } from './resumen.js';
import { pantallaBandeja } from './bandeja.js';
import { pantallaDetalle } from './detalle.js';
import { pantallaMantenedores } from './mantenedores.js';

const RUTAS = [
  [/^#\/registro\/([^/]+)\/([^/]+)$/, pantallaRegistro],
  [/^#\/resumen\/([^/]+)$/, pantallaResumen],
  [/^#\/detalle\/([^/]+)$/, pantallaDetalle],
  [/^#\/bandeja$/, pantallaBandeja],
  [/^#\/mantenedores(?:\/([^/]+))?$/, pantallaMantenedores],
  [/^#\/nueva\/(CEREZA|CAROZO)$/, pantallaLotes],
  [/^#\/inicio$/, pantallaInicio],
];

async function navegar() {
  const ruta = location.hash || '#/inicio';
  for (const [patron, pantalla] of RUTAS) {
    const m = ruta.match(patron);
    if (!m) continue;
    try {
      await pantalla(...m.slice(1).map(p => (p === undefined ? p : decodeURIComponent(p))));
    } catch (e) {
      console.error(e);
      montar(h('div', { class: 'pagina' }, h('h1', {}, 'Algo falló'), h('p', {}, e.message), h('a', { class: 'btn', href: '#/inicio' }, 'Volver al inicio')));
    }
    return;
  }
  location.hash = '#/inicio';
}

async function arrancar() {
  ctx.db = almacenLocal();
  ctx.demo = !CONFIG.clientId;
  if (ctx.demo) {
    ctx.usuario = { correo: 'demo@cylfruit.com', nombre: 'Demostración', roles: ['administrador'] };
    ctx.sp = crearSPLocal(ctx.db);
  } else {
    const { iniciarSesion, graphFetch, idSitio } = await import('../data/graph.js');
    const { crearSP } = await import('../data/sp.js');
    const sesion = await iniciarSesion();
    if (!sesion) return;                       // se redirigió a la página de inicio de sesión
    ctx.usuario = { ...sesion, roles: [] };
    ctx.sp = crearSP({ graphFetch, idSitio: () => idSitio() });
    ctx.spAgro = crearSP({ graphFetch, idSitio: () => idSitio(CONFIG.catalogoSdtSitePath) });
    ctx.graph = { graphFetch, idSitio: () => idSitio() };
  }
  await cargarCatalogosDeCache();
  asignarRoles();
  window.addEventListener('hashchange', navegar);
  window.addEventListener('online', async () => {
    const r = await sincronizarTodo();
    if (r.subidos) aviso(`Se sincronizaron ${r.subidos} registro(s) pendientes.`);
    if (r.conflictos) aviso('Hay un registro con conflicto de lote. Revísalo en el inicio.', 'error');
    if ((location.hash || '#/inicio') === '#/inicio') navegar();
  });
  window.addEventListener('offline', () => { if ((location.hash || '#/inicio') === '#/inicio') navegar(); });
  await navegar();
  await uso('INICIO_SESION');
  await sincronizarTodo();
  if ((location.hash || '#/inicio') === '#/inicio') navegar();
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

arrancar().catch(e => {
  console.error(e);
  montar(h('div', { class: 'pagina' }, h('h1', {}, 'No se pudo iniciar'), h('p', {}, e.message),
    h('button', { class: 'btn primario', onclick: () => location.reload() }, 'Reintentar')));
});
