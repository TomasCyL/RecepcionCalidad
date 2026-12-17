// Sesión Microsoft (MSAL) y llamadas a Microsoft Graph. Solo corre en el navegador.
import { CONFIG } from '../../config.js';

export class ErrorSinConexion extends Error {
  constructor(mensaje = 'Sin conexión') { super(mensaje); this.name = 'ErrorSinConexion'; }
}

let cliente = null;
let cuenta = null;

async function msalCliente() {
  if (cliente) return cliente;
  if (!CONFIG.clientId || !CONFIG.tenantId) throw new Error('Falta completar config.js (tenantId y clientId).');
  cliente = new globalThis.msal.PublicClientApplication({
    auth: {
      clientId: CONFIG.clientId,
      authority: `https://login.microsoftonline.com/${CONFIG.tenantId}`,
      redirectUri: location.origin + location.pathname.replace(/index\.html$/, ''),
    },
    cache: { cacheLocation: 'localStorage' },
  });
  await cliente.initialize();
  return cliente;
}

// Devuelve el usuario con sesión, o null si se redirigió a iniciar sesión.
export async function iniciarSesion() {
  const c = await msalCliente();
  const vuelta = await c.handleRedirectPromise();
  cuenta = vuelta?.account || c.getActiveAccount() || c.getAllAccounts()[0] || null;
  if (!cuenta) {
    if (!navigator.onLine) throw new ErrorSinConexion('Para el primer inicio de sesión se necesita conexión.');
    await c.loginRedirect({ scopes: CONFIG.scopes });
    return null;
  }
  c.setActiveAccount(cuenta);
  return { correo: (cuenta.username || '').toLowerCase(), nombre: cuenta.name || cuenta.username };
}

export async function cerrarSesion() {
  const c = await msalCliente();
  await c.logoutRedirect({ account: cuenta });
}

async function token() {
  const c = await msalCliente();
  try {
    return (await c.acquireTokenSilent({ scopes: CONFIG.scopes, account: cuenta })).accessToken;
  } catch (e) {
    if (!navigator.onLine) throw new ErrorSinConexion();
    if (e instanceof globalThis.msal.InteractionRequiredAuthError) {
      await c.acquireTokenRedirect({ scopes: CONFIG.scopes, account: cuenta });
    }
    throw e;
  }
}

export async function graphFetch(ruta, opciones = {}) {
  if (!navigator.onLine) throw new ErrorSinConexion();
  const url = ruta.startsWith('http') ? ruta : `https://graph.microsoft.com/v1.0${ruta}`;
  const cabeceras = {
    Authorization: `Bearer ${await token()}`,
    Prefer: 'HonorNonIndexedQueriesWarningMayFailRandomly',
  };
  if (opciones.body !== undefined) cabeceras['Content-Type'] = 'application/json';
  let resp;
  try {
    resp = await fetch(url, { method: opciones.method || 'GET', headers: cabeceras,
      body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined });
  } catch {
    throw new ErrorSinConexion();
  }
  if (resp.status === 204) return null;
  if (!resp.ok) {
    const detalle = await resp.text().catch(() => '');
    throw new Error(`Error de SharePoint (${resp.status}): ${detalle.slice(0, 300)}`);
  }
  return resp.json();
}

const sitios = {};
export async function idSitio(sitePath = CONFIG.sitePath) {
  if (sitios[sitePath]) return sitios[sitePath];
  const clave = `rc.sitioId.${sitePath}`;
  const cache = localStorage.getItem(clave);
  if (cache) return (sitios[sitePath] = cache);
  const sitio = await graphFetch(`/sites/${CONFIG.siteHostname}:${sitePath}?$select=id`);
  localStorage.setItem(clave, sitio.id);
  return (sitios[sitePath] = sitio.id);
}
