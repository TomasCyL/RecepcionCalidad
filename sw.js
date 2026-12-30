// Service worker: deja la app disponible sin señal. Al cambiar VERSION se renueva la caché.
const VERSION = '1.1.0';
const CACHE = 'recepcion-calidad-v' + VERSION;
const ARCHIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'config.js',
  'css/app.css',
  'css/print.css',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'src/data/db.js',
  'src/data/graph.js',
  'src/data/listas.js',
  'src/data/mapeo.js',
  'src/data/sdt.js',
  'src/data/sp-local.js',
  'src/data/sp.js',
  'src/data/sync.js',
  'src/data/uso.js',
  'src/domain/calculos.js',
  'src/domain/catalogo.js',
  'src/domain/clasificacion.js',
  'src/domain/estados.js',
  'src/domain/formularios.js',
  'src/domain/listados.js',
  'src/domain/lotes.js',
  'src/domain/numeros.js',
  'src/domain/validaciones.js',
  'src/ui/app.js',
  'src/ui/bandeja.js',
  'src/ui/campos.js',
  'src/ui/contexto.js',
  'src/ui/defectos.js',
  'src/ui/detalle.js',
  'src/ui/dom.js',
  'src/ui/inicio.js',
  'src/ui/lotes.js',
  'src/ui/mantenedores.js',
  'src/ui/marco.js',
  'src/ui/registro.js',
  'src/ui/resumen.js',
  'src/ui/vista.js',
  'vendor/msal-browser.min.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(claves => Promise.all(claves.filter(k => k.startsWith('recepcion-calidad-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Solo se sirven desde caché los archivos propios de la app; SharePoint y el inicio de sesión siempre van a la red.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
