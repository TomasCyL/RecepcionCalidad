// Configuración de la app. Estos valores los completa el administrador una sola vez.
export const CONFIG = {
  tenantId: '5946134b-9789-4d13-86c4-e01684301b6a',                // Id. de directorio (inquilino) de Entra
  clientId: '10fd9db5-58cc-4b64-b3a9-ad33ab097b51',                // Id. de aplicación (cliente) del registro en Entra
  siteHostname: 'cylfruit.sharepoint.com',            // por ejemplo: cylfruit.sharepoint.com
  sitePath: '/sites/ControlCalidadCL',
  catalogoSdtSitePath: '/sites/ProduccinAgrcola',   // sitio donde Producción Agrícola publica el catálogo de SDT (lista AG_Catalogo)
  appVersion: '1.0.9',
  scopes: ['Sites.ReadWrite.All', 'User.Read'],
};
