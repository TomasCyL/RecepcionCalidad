# Recepción Calidad C&L

App web instalable para que calidad registre en tablet la recepción de cereza y carozo (planta Los Robles), sin papel. Reemplaza las planillas CCA-RLR-001, CCA-RLR-020 y CCA-RLR-068.

- Funciona sin señal: guarda en la tablet y sincroniza sola al volver la conexión.
- Calcula porcentajes, sumatorias, promedios y la nota de clasificación (manda el factor con peor nota).
- Flujo: Borrador → Enviada → Devuelta o Validada. El ingreso a SDT queda para una etapa posterior.
- Los datos se guardan en listas del sitio de SharePoint ControlCalidadCL. En GitHub solo está el código.

## Probarla sin configurar nada (modo demostración)

Mientras `config.js` no tenga `clientId`, la app abre en modo demostración: no pide inicio de sesión, quien entra es administrador y los datos quedan solo en ese equipo. Sirve para mostrarla a calidad antes de publicarla.

Para abrirla en un computador: en la carpeta del proyecto ejecutar `python -m http.server 8080` y entrar a `http://localhost:8080`.

## Publicación (una sola vez)

1. **GitHub.** Crear un repositorio en la cuenta TomasCyL, subir todo el contenido de esta carpeta y activar GitHub Pages (rama principal, carpeta raíz). La dirección queda como `https://tomascyl.github.io/<repositorio>/`.
2. **Entra ID.** En el registro de aplicación que usan las otras apps (o uno nuevo de tipo «Aplicación de página única»), agregar como URI de redirección la dirección exacta de GitHub Pages. Permisos delegados de Microsoft Graph: `Sites.ReadWrite.All` y `User.Read`, con consentimiento de administrador.
3. **config.js.** Completar `tenantId`, `clientId` y `siteHostname` (por ejemplo `cylfruit.sharepoint.com`). `sitePath` ya apunta a `/sites/ControlCalidadCL`.
4. **Instalación.** Entrar a la app con tu cuenta, ir a Mantenedores → Instalación y presionar, en orden, «Crear listas faltantes» y «Cargar valores iniciales». Esto crea doce listas nuevas y no toca `Recepción_CP26` ni `Control proceso cerezas`.
5. **Roles.** En Mantenedores → Roles, agregar los correos de quienes registran (`registrador`) y de quien valida (`validador`). Mientras la lista Roles esté vacía, cualquier persona de C&L que entre queda como administradora; por eso «Cargar valores iniciales» te deja a ti como administrador de inmediato.
6. **Productores.** En Mantenedores → Productores, importar un CSV exportado del mantenedor de SDT con las columnas `Especie;Productor;Variedad;Pulpa` (Especie: CEREZA o CAROZO). Sin catálogo, productor y variedad se escriben a mano.
7. **Tablet.** Abrir la dirección en Chrome o Edge, iniciar sesión una vez con señal y elegir «Instalar aplicación» o «Agregar a la pantalla de inicio».

## Publicar una versión nueva

Cambiar el mismo número en `config.js` (`appVersion`) y en `sw.js` (`VERSION`) y subir los archivos. Las tablets toman la versión nueva la siguiente vez que abran la app con señal. Si se agregan archivos, hay que sumarlos a la lista de `sw.js` (la prueba `tests/sw.test.js` avisa si falta alguno).

## Listas de SharePoint

`Recepciones` (una fila por recepción, con totales y nota), `Recepciones_Calibres`, `Recepciones_Color`, `Recepciones_Defectos`, `Recepciones_Lecturas` (detalle en formato largo, unidas por `IdLocal`), `Catalogo_Defectos`, `Tabla_Clasificacion` (una fila por versión), `Catalogo_Productores`, `RC_Parametros`, `Roles`, `Historial` y `Registro_Uso`.

Las fechas se guardan como texto en formato ISO (`2026-12-09`, `2026-12-09T14:20:00.000Z`); en Power BI hay que convertir el tipo de dato. Un defecto que no aparece en `Recepciones_Defectos` para una recepción vale cero.

## Pruebas

`npm install` y luego `npm test`. Cubren cálculos, validaciones, nota de clasificación, estados, almacenamiento local, mapeo a SharePoint y sincronización, usando los datos de las planillas reales de los lotes 102726 y 102778.

## Estructura

- `src/domain/`: reglas de negocio sin interfaz (formularios, cálculos, validaciones, clasificación, estados, catálogo).
- `src/data/`: almacenamiento en la tablet, sesión Microsoft, listas de SharePoint y sincronización.
- `src/ui/`: pantallas.

## Lotes desde SDT (robot)

Desde la versión 1.0.8 la app ofrece los lotes recibidos en SDT: al elegir uno, la cabecera (lote, productor, especie, variedad, bins, fecha y hora) se llena sola.

- `robot/sincronizar_lotes.py` lee de SDT el informe de recepción de fruta a proceso (y el de ingreso a proceso) y deja los lotes de los últimos tres días en la lista `RC_SDT` del sitio ControlCalidadCL, en ítems `lotes-1`, `lotes-2`… y `lotes-meta`.
- `.github/workflows/sincronizar-sdt.yml` lo corre solo cada cinco minutos y también a pedido (Actions > Sincronizar SDT > Run workflow).
- GitHub no asegura ese horario (puede pasar horas sin correr). Por eso, desde la versión 1.1.0 la app lee SDT a pedido, ver más abajo.
- Estado del lote: «En pesaje» (recepción abierta), «Recepcionado» (recepción cerrada), «Recibido» (leído a pedido: ese informe no dice si la recepción está cerrada), «A proceso» (el lote ya salió hacia el proceso).

### Lectura a pedido (versión 1.1.0)

En «Elige el lote», el botón **Traer lotes de SDT ahora** consulta SDT directo desde la app (informe Existencia Lote, solo origen Recepción, últimos tres días). También se lee sola al entrar a esa pantalla, si ya se entró a SDT.

- Quien registra entra con su usuario de SDT una vez por apertura de la app. La clave queda solo en memoria: no se guarda en el equipo, en SharePoint ni en este repositorio.
- Lo leído se junta con lo que publicó el robot; manda la lectura más nueva (`combinarLotes`).
- Código: `src/data/sdt.js` (consulta) y `desdeExistenciaSdt` en `src/domain/lotes.js`.
- Si algún día se agrega una política de contenido (CSP), `connect-src` debe incluir `https://apicloudfruit.cylfruit.com`.

Para que funcione hace falta, una sola vez:

1. Lista `RC_SDT` en ControlCalidadCL con una columna `Valor` (varias líneas de texto).
2. Secretos `SDT_USUARIO` y `SDT_CLAVE` en el repositorio (Settings > Secrets and variables > Actions).
3. En Entra, en el registro del robot (`GRAPH_CLIENT_ID` del workflow): credencial federada para este repositorio (rama main) y permiso de escritura solo sobre la lista `RC_SDT` (`Lists.SelectedOperations.Selected`).

Mientras eso no esté, la app funciona igual con el lote digitado a mano.
