// Estado compartido de la app: usuario, almacenamiento, acceso a SharePoint y catálogos en memoria.
import { CONFIG } from '../../config.js';
import { sincronizar, descargarCatalogos, refrescarMisRegistros, defectosSemilla } from '../data/sync.js';
import { registrarUso } from '../data/uso.js';
import { TABLA_SEMILLA } from '../domain/clasificacion.js';

export const ctx = {
  usuario: null, db: null, sp: null, spAgro: null, demo: false, listasListas: true,
  cat: { defectos: defectosSemilla(), clasificacion: TABLA_SEMILLA, productores: [], productoresMeta: null, lotesSdt: [], lotesSdtMeta: null, roles: [], parametros: { tMin: null, tMax: null } },
  ultimoSync: null,
};

export const deps = () => ({ db: ctx.db, sp: ctx.sp, spAgro: ctx.spAgro, versionApp: CONFIG.appVersion });

export async function cargarCatalogosDeCache() {
  for (const nombre of Object.keys(ctx.cat)) {
    const datos = await ctx.db.leerCatalogo(nombre);
    if (datos) ctx.cat[nombre] = datos;
  }
}

export function asignarRoles() {
  const propios = ctx.cat.roles.filter(r => r.correo === ctx.usuario.correo).map(r => r.rol);
  // Si la lista Roles está vacía (instalación nueva), quien entra queda como administrador para poder configurarla.
  ctx.usuario.roles = ctx.demo || ctx.cat.roles.length === 0 ? ['administrador'] : propios;
}

// Sube lo pendiente y baja catálogos. Nunca lanza: sin señal la app sigue con lo guardado.
export async function sincronizarTodo() {
  let resultado = { subidos: 0, conflictos: 0, pendientes: 0 };
  try {
    resultado = await sincronizar(deps());
    if (!resultado.pendientes) {
      await descargarCatalogos(deps());
      await refrescarMisRegistros(deps());
      ctx.listasListas = true;
    }
  } catch (e) {
    if (e.name !== 'ErrorSinConexion') { ctx.listasListas = false; resultado.error = e.message; }
  }
  await cargarCatalogosDeCache();
  asignarRoles();
  ctx.ultimoSync = resultado;
  return resultado;
}

export const uso = (accion, detalle = '') => registrarUso(accion, detalle, { db: ctx.db, usuario: ctx.usuario, versionApp: CONFIG.appVersion });
