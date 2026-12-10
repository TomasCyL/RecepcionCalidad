# App de registro de recepción de calidad — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App web instalable en tablet para que calidad registre la recepción de cereza y carozo sin papel, con cálculos, validaciones, nota de clasificación y flujo de validación.

**Architecture:** PWA estática sin paso de compilación (HTML + módulos ES de JavaScript), publicada en GitHub Pages. La lógica de negocio vive en módulos puros (`src/domain`) probados con `node --test`. Los registros se guardan primero en IndexedDB de la tablet y una cola los sube a listas de SharePoint del sitio ControlCalidadCL vía Microsoft Graph, con inicio de sesión MSAL (cuenta Microsoft de C&L).

**Tech Stack:** JavaScript ES2022 (módulos nativos), MSAL Browser 3.x (copia local en `vendor/`), Microsoft Graph v1.0, IndexedDB, Service Worker, `node --test` (Node 20+), `fake-indexeddb` solo para pruebas.

**Spec:** https://claude.ai/artifact/AoHVnCnVAWCNRcK7zgNwem («Diseño: app de registro de recepción de calidad», aprobado por Tomás el 10-12-2026)

## Global Constraints

- Idioma de toda la interfaz: español neutro/chileno. Números con coma decimal y punto de miles al mostrar; la entrada acepta coma o punto.
- Paleta C&L: vino `#500015`, dorado `#D4A437`, crema `#FAF6F1`; tipografía Calibri con respaldo `Carlito, Arial, sans-serif`.
- Planta única: `Los Robles`. Especies: `CEREZA` y `CAROZO` (carozo lleva sub-especie: nectarín, durazno, ciruela, plumcot, cherry plum). En nectarines la variedad lleva color de pulpa.
- Formularios y versiones que se guardan en cada registro: cereza `CCA-RLR-001 v7`; carozo `CCA-RLR-020 v3` y presiones `CCA-RLR-068 v2`.
- Estados: `BORRADOR`, `ENVIADA`, `DEVUELTA`, `VALIDADA`. El ingreso a SDT queda fuera de esta versión.
- Roles: `registrador`, `validador`, `administrador`. Solo entra quien está en la lista `Roles`.
- Todo dato se guarda en listas NUEVAS del sitio SharePoint `ControlCalidadCL`. No tocar `Recepción_CP26` ni `Control proceso cerezas`. Nada de datos en GitHub.
- Registro de uso obligatorio desde la primera versión (lista `Registro_Uso`).
- Un lote no se registra dos veces para la misma especie.
- Defecto no elegido = cero (no genera fila). Un defecto con registros no se borra, solo se desactiva.
- Temperatura: dato sin rango de aviso; el rango existe como parámetro vacío.
- Nota final = el factor con peor nota. Valor límite de un tramo queda en la mejor nota.
- Sin dependencias en tiempo de ejecución salvo MSAL. Sin frameworks.

## Review Focus

1. **Entrada con coma decimal** («16,2», «0,5»): debe leerse como 16.2 y 0.5; texto vacío es «sin dato», no cero. → prueba en Task 2.
2. **Muestra en cero o vacía**: los porcentajes no deben dar `NaN`/`Infinity`; deben devolver `null` y bloquear el envío. → pruebas en Task 2 y Task 3.
3. **Mismo lote registrado sin señal en dos tablets**: al sincronizar, la segunda debe quedar marcada como conflicto visible, no duplicarse ni perderse. → prueba en Task 8.
4. **Tablet que se cierra o pierde señal a mitad de la subida**: reintentar no debe crear filas repetidas (subida idempotente por `IdLocal`). → prueba en Task 8.
5. **Tabla de clasificación o defecto cambiado mientras hay borradores**: el borrador conserva sus defectos ya elegidos aunque se desactiven, y la nota se recalcula con la versión vigente al enviar y esa versión queda guardada. → pruebas en Task 4 y Task 6.

---

## Estructura de archivos

```
index.html                     Contenedor único de la app
manifest.webmanifest           Instalación en tablet
sw.js                          Caché para uso sin señal
config.js                      tenantId, clientId, sitio, versión (lo completa Tomás)
css/app.css                    Estilos (paleta C&L, botones grandes para dedo)
css/print.css                  Formato de planilla para PDF (imprimir → guardar como PDF)
vendor/msal-browser.min.js     MSAL local (funciona sin señal)
src/domain/formularios.js      Definición de cada planilla: calibres, colores, defectos semilla, secciones
src/domain/numeros.js          Lectura y formato de números chilenos
src/domain/calculos.js         Porcentajes, sumatorias, promedios
src/domain/validaciones.js     Reglas de envío
src/domain/clasificacion.js    Tramos, agrupación de defectos, nota, revisión de huecos y cruces
src/domain/estados.js          Transiciones permitidas por rol
src/data/db.js                 IndexedDB: borradores, cola, catálogos en caché
src/data/graph.js              Sesión MSAL y llamadas a Graph
src/data/listas.js             Esquema de las listas y su creación
src/data/mapeo.js              Registro ↔ filas de SharePoint
src/data/sync.js               Cola de subida idempotente y descarga de catálogos
src/data/uso.js                Registro de uso
src/ui/app.js                  Arranque, sesión, navegación
src/ui/inicio.js               Pantalla de inicio
src/ui/registro.js             Pasos del registro
src/ui/defectos.js             Selector de defectos
src/ui/resumen.js              Resumen, nota y envío
src/ui/bandeja.js              Bandeja de validación
src/ui/detalle.js              Detalle, historial, PDF
src/ui/mantenedores.js         Defectos, clasificación, agrupación, roles, catálogo
tests/*.test.js                Una por módulo de dominio y de datos
package.json                   "type":"module", script "test": "node --test tests/"
```

Modelo `Registro` (objeto en memoria e IndexedDB; lo usan todas las tareas):

```js
{
  idLocal: string,            // crypto.randomUUID(), creado en la tablet
  especie: 'CEREZA'|'CAROZO',
  estado: 'BORRADOR'|'ENVIADA'|'DEVUELTA'|'VALIDADA',
  formulario: string, version: string,
  cabecera: { fecha, horaIngreso, lote, productor, subEspecie, variedad, pulpa, bins, numPlanilla, tPulpa },
  transporte: null | 'NO_APLICA' | { tipo, cobertura, reflectante, termo, seteo },
  totalMuestra: number|null,
  calibres: { [calibre]: number },        // N° de frutos
  colores:  { [categoria]: number },
  defectos: [{ id, tipo: 'CALIDAD'|'CONDICION', nombre, frutos }],
  lecturas: null | 'NO_APLICA' | [{ grupo, punto, fruto, valor }],
  controles: { hidrocoolerCampo, esponjasMojadas, danoLarvario, polilla },   // booleanos
  cierre: { exportable, velocidadProceso, observacion, instrumentos: string[] },
  nota: null | { final, factorDecisivo, detalle: [...], versionTabla },
  creadoPor, creadoEl, actualizadoEl,
  sync: 'LOCAL'|'PENDIENTE'|'SUBIDO'|'CONFLICTO'
}
```

---

### Task 1: Base del proyecto y definición de formularios

**Files:**
- Create: `package.json`, `src/domain/formularios.js`, `src/domain/numeros.js`
- Test: `tests/formularios.test.js`, `tests/numeros.test.js`

**Interfaces:**
- Produces:
  - `FORMULARIOS: { CEREZA: Formulario, CAROZO: Formulario }` donde `Formulario = { codigo, version, calibres: string[], colores: string[], gruposLectura, defectosSemilla: [{tipo, nombre}], secciones: [{id, obligatoria: boolean}] }`
  - `leerNumero(texto: string): number|null`
  - `formatoNumero(valor: number|null, decimales = 1): string`

- [ ] **Step 1: Escribir las pruebas que fallan**

```js
// tests/formularios.test.js
test('calibres de cereza', () => assert.deepEqual(FORMULARIOS.CEREZA.calibres, ['PC','L','XL','J','2J','3J','4J','5J']));
test('calibres de carozo', () => assert.deepEqual(FORMULARIOS.CAROZO.calibres,
  ['28','32','36','40','44','48','52','56','60','66','72','78','84','88','98','108','PC','SC']));
test('colores', () => {
  assert.deepEqual(FORMULARIOS.CEREZA.colores, ['Rojo (2)','Rojo caoba (3 - 3,3)','Caoba (3,5)','Caoba (3,8)','Caoba oscuro (4)','Negro (5)']);
  assert.deepEqual(FORMULARIOS.CAROZO.colores, ['0 a 30 %','30 a 50 %','50 a 75 %','75 a 100 %']);
});
test('secciones obligatorias', () => {
  const ob = f => f.secciones.filter(s => s.obligatoria).map(s => s.id);
  assert.deepEqual(ob(FORMULARIOS.CEREZA), ['cabecera','calibres','color','controles','cierre']);
  assert.deepEqual(ob(FORMULARIOS.CAROZO), ['cabecera','calibres','color','controles','cierre']);
});
test('carozo no tiene transporte', () => assert.ok(!FORMULARIOS.CAROZO.secciones.some(s => s.id === 'transporte')));
test('sin defectos semilla repetidos por tipo', () => { /* nombre+tipo únicos en ambas especies */ });

// tests/numeros.test.js
test('coma y punto', () => { assert.equal(leerNumero('16,2'), 16.2); assert.equal(leerNumero('16.2'), 16.2); assert.equal(leerNumero(' 0,5 '), 0.5); });
test('vacío o texto es null', () => { assert.equal(leerNumero(''), null); assert.equal(leerNumero('abc'), null); assert.equal(leerNumero('-'), null); });
test('formato chileno', () => { assert.equal(formatoNumero(1234.5), '1.234,5'); assert.equal(formatoNumero(null), ''); assert.equal(formatoNumero(11.1, 2), '11,10'); });
```

- [ ] **Step 2: Ejecutar y confirmar que fallan** — `npm test` → FAIL (módulos no existen)

- [ ] **Step 3: Implementar `formularios.js` y `numeros.js`**

Valores fijos de las planillas:
- Cereza `codigo: 'CCA-RLR-001'`, `version: '7'`; `gruposLectura: { tipo: 'SS_POR_COLOR', grupos: ['Dark dark (color 5)','Dark (color 3 - 3,5 - 4)','Light (color 2)'], lecturasPorGrupo: 10, extra: 'firmeza' }`.
- Carozo `codigo: 'CCA-RLR-020'`, `version: '3'`, `codigoPresiones: 'CCA-RLR-068'`, `versionPresiones: '2'`; `gruposLectura: { tipo: 'PRESIONES', grupos: ['Grande','Mediano','Chico'], frutosPorGrupo: 5, puntos: ['Mejilla 1','Mejilla 2','Hombro','Quilla','Punta','SS'] }`.
- Defectos semilla cereza, CALIDAD: Daño trips, Daño granizo, Daño larvario, Deforme, Falta de color, Fruto doble, Guata blanca, Herida cicatrizada, Hijuelo, Mancha café, Partidura <50, Residuo producto / tierra, Roce, Russet, Sin pedicelo, Sutura cerrada <50, Otros.
- Defectos semilla cereza, CONDICION: Pitting, Sobremadurez, Sutura abierta >50, Fruto deshidratado, Pedicelo deshidratado, Partidura de agua, Herida abierta, Pudrición parda, Pudrición negra, Daño de pájaro, Blando al tacto, Machucón, Fruta blanda, Piel de lagarto, Partidura apical, Media luna, D. larvario, Otros.
- Defectos semilla carozo, CONDICION: Pudrición, Pudrición Penicillium, Carozo partido, Desgarro peduncular, Fruto deshidratado, Sobremadurez, Machucón, Fruta blanda, Heridas abiertas, Partidura de quilla, Partidura peduncular, Herida insecto/pájaro, Hombro blando, Punta blanda, Quemado de sol, Otros.
- Defectos semilla carozo, CALIDAD: Color de fondo verde, Herida cicatrizada (>1 cm2), Fruta deforme, Falta de color de cubrimiento, Inking, Ramaleo (>1 cm2), Roce (>1 cm2), Golpe de sol leve, Manchas, Russet, Virosis, D. larvario, Otros.
- Secciones cereza: cabecera, transporte (plegable), calibres, color, lecturas (plegable), defectos, controles, cierre. Carozo: igual sin transporte.

- [ ] **Step 4: Ejecutar** — `npm test` → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: definición de formularios y números chilenos"`

---

### Task 2: Cálculos

**Files:**
- Create: `src/domain/calculos.js`
- Test: `tests/calculos.test.js`

**Interfaces:**
- Consumes: modelo `Registro`.
- Produces:
  - `porcentaje(frutos: number, total: number|null): number|null` (dos decimales; `null` si total es `null` o 0)
  - `sumaFrutos(mapa: {[k]: number}): number`
  - `totalesDefectos(reg): { calidad: {frutos, pct}, condicion: {frutos, pct}, total: {frutos, pct} }`
  - `promediosLecturas(reg): { porGrupo: {[grupo]: {[punto]: number}}, general: {[punto]: number} }` (cereza usa el punto `'SS'`)
  - `ssPromedioGeneral(reg): number|null`

- [ ] **Step 1: Pruebas que fallan** (datos de las planillas reales del 09-12-2026)

```js
test('porcentaje de calibre, cereza lote 102726', () => { assert.equal(porcentaje(52, 200), 26); assert.equal(porcentaje(6, 200), 3); });
test('porcentaje carozo lote 102778', () => { assert.equal(porcentaje(71, 400), 17.75); assert.equal(porcentaje(1, 400), 0.25); });
test('muestra vacía o cero no da NaN', () => { assert.equal(porcentaje(5, 0), null); assert.equal(porcentaje(5, null), null); });
test('totales de defectos carozo', () => {
  // condición 50 frutos y calidad 30 frutos sobre 400
  const t = totalesDefectos(regCarozo);
  assert.deepEqual(t.condicion, { frutos: 50, pct: 12.5 });
  assert.deepEqual(t.calidad, { frutos: 30, pct: 7.5 });
  assert.deepEqual(t.total, { frutos: 80, pct: 20 });
});
test('promedio de presiones por grupo y general', () => {
  // Grande, Mejilla 1: 12,5 11 13,5 12,5 11 → 12,1
  assert.equal(promediosLecturas(regCarozo).porGrupo['Grande']['Mejilla 1'], 12.1);
});
test('ss general ignora lecturas vacías', () => { /* lecturas con valor null no cuentan en el promedio */ });
test('sin lecturas devuelve null', () => assert.equal(ssPromedioGeneral({ ...regCarozo, lecturas: 'NO_APLICA' }), null));
```

- [ ] **Step 2: Ejecutar y ver fallar** — `npm test`
- [ ] **Step 3: Implementar `calculos.js`** — redondeo a dos decimales con `Math.round(x * 100) / 100`.
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: cálculos de porcentajes, sumatorias y promedios"`

---

### Task 3: Validaciones de envío

**Files:**
- Create: `src/domain/validaciones.js`
- Test: `tests/validaciones.test.js`

**Interfaces:**
- Consumes: `FORMULARIOS`, `calculos.js`.
- Produces: `validarRegistro(reg, ctx: { lotesExistentes: string[], parametros: { tMin: number|null, tMax: number|null } }): { errores: Hallazgo[], avisos: Hallazgo[] }` con `Hallazgo = { codigo, seccion, mensaje }`. Errores bloquean el envío; avisos piden confirmación.

Códigos de error: `CABECERA_INCOMPLETA`, `MUESTRA_VACIA`, `CALIBRES_NO_SUMAN`, `COLOR_NO_SUMA`, `LOTE_DUPLICADO`, `DEFECTO_SUPERA_MUESTRA`, `SECCION_A_MEDIAS`, `VALOR_IMPOSIBLE`, `PULPA_FALTANTE`.
Códigos de aviso: `EXPORTABLE_NO_CUADRA` (diferencia mayor a 5 puntos entre `cierre.exportable` y `100 - total.pct`), `TEMPERATURA_FUERA_DE_RANGO` (solo si `tMin`/`tMax` no son `null`).

- [ ] **Step 1: Pruebas que fallan**

```js
test('registro completo de cereza pasa sin errores', () => assert.equal(validarRegistro(regCerezaOk, ctx).errores.length, 0));
test('calibres que no suman la muestra', () => { /* total 200, calibres suman 198 → CALIBRES_NO_SUMAN */ });
test('color que no suma la muestra', () => { /* → COLOR_NO_SUMA */ });
test('muestra en cero bloquea', () => { /* totalMuestra 0 → MUESTRA_VACIA */ });
test('lote duplicado', () => { /* ctx.lotesExistentes = ['102726'] → LOTE_DUPLICADO */ });
test('defecto con más frutos que la muestra', () => { /* frutos 201 de 200 → DEFECTO_SUPERA_MUESTRA */ });
test('transporte a medias', () => { /* transporte {tipo:'Camión'} sin el resto → SECCION_A_MEDIAS; 'NO_APLICA' pasa */ });
test('lecturas a medias', () => { /* grupo con 7 de 10 lecturas → SECCION_A_MEDIAS */ });
test('nectarín sin pulpa', () => { /* subEspecie 'Nectarín', pulpa vacía → PULPA_FALTANTE */ });
test('valor negativo', () => { /* lectura -1 → VALOR_IMPOSIBLE */ });
test('temperatura sin parámetro no avisa', () => { /* tMin/tMax null, tPulpa 40 → sin aviso */ });
test('exportable que no cuadra avisa, no bloquea', () => { /* exportable 95, defectos 20 % → aviso EXPORTABLE_NO_CUADRA, errores 0 */ });
```

- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar `validarRegistro`** — cabecera obligatoria: cereza `fecha, horaIngreso, lote, productor, variedad, bins, tPulpa`; carozo `fecha, lote, subEspecie, productor, variedad, bins, numPlanilla, tPulpa`.
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: validaciones de envío"`

---

### Task 4: Nota de clasificación

**Files:**
- Create: `src/domain/clasificacion.js`
- Test: `tests/clasificacion.test.js`

**Interfaces:**
- Consumes: `calculos.js`.
- Produces:
  - `NOTAS = { CAROZO: ['Premium','Especial','Convencional','Objetado','Rechazado'], CEREZA: ['0','1','2','3','4 (Objetado)','5 (Rechazado)'] }`
  - `Tramo = { especie, factor, nota: number /* índice en NOTAS */, desde: number|null, hasta: number|null, incluyeDesde: boolean, incluyeHasta: boolean }`
  - `TablaClasificacion = { version: number, tramos: Tramo[], agrupacion: [{ especie, factor, origen: 'DEFECTOS'|'SS'|'EXPORTABLE', defectos: string[] }] }`
  - `TABLA_SEMILLA: TablaClasificacion` (version 1)
  - `valorFactor(reg, grupo): number|null`
  - `calcularNota(reg, tabla): { final: number, factorDecisivo: string, detalle: [{ factor, valor, nota, tramo }], versionTabla: number } | null`
  - `revisarTabla(tabla, especie): [{ factor, tipo: 'HUECO'|'CRUCE', desde, hasta }]`

Tramos semilla (copiados del diseño aprobado):

| Carozo | Premium | Especial | Convencional | Objetado | Rechazado |
|---|---|---|---|---|---|
| Sólidos solubles | >16 | [14, 16] | [12, 14) | [10, 12) | <10 |
| Fruta verde | <6 | [6, 8] | (8, 10] | (10, 40] | >40 |
| Pudrición | <2 | [2, 4] | (4, 6] | (6, 10] | >10 |
| Machucón, Herida abierta, Sobre maduro, Partidura, Carozo partido, Blando | <4 | [4, 6] | (6, 10] | (10, 15] | >15 |
| Exportable | >85 | [77, 85] | [61, 77) | [40, 61) | <40 |

| Cereza | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Sólidos solubles | ≥18 | [16, 18) | [14, 16) | [12, 14) | [10, 12) | <10 |
| Sin pedicelo | ≤4 | (4, 10] | (10, 12] | (12, 14] | (14, 16] | >16 |
| Partidura, Fruta blanda, Machucón | ≤2 | (2, 6] | (6, 8] | (8, 10] | (10, 15) | ≥15 |
| Pudrición, Daño de pájaro | [0, 0] | (0, 4] | (4, 8] | (8, 10] | (10, 15) | ≥15 |
| Exportable | >85 | [80, 85] | [75, 80) | [60, 75) | [40, 60) | <40 |

Agrupación semilla:
- Cereza: Partidura = Partidura <50 + Partidura apical + Partidura de agua + Sutura abierta >50; Pudrición = Pudrición parda + Pudrición negra; Sin pedicelo, Daño de pájaro, Fruta blanda, Machucón = defecto del mismo nombre.
- Carozo: Blando = Fruta blanda + Punta blanda + Hombro blando; Partidura = Partidura de quilla + Partidura peduncular; Pudrición = Pudrición + Pudrición Penicillium; Fruta verde = Color de fondo verde; Herida abierta = Heridas abiertas; Sobre maduro = Sobremadurez; Machucón, Carozo partido = mismo nombre.
- Sólidos solubles = `ssPromedioGeneral(reg)`; Exportable = `reg.cierre.exportable`.

- [ ] **Step 1: Pruebas que fallan**

```js
test('nectarín lote 102778: Objetado por sólidos solubles', () => {
  const n = calcularNota(regCarozo, TABLA_SEMILLA);       // SS promedio 11,10; exportable 80
  assert.equal(NOTAS.CAROZO[n.final], 'Objetado');
  assert.equal(n.factorDecisivo, 'Sólidos solubles');
  assert.equal(n.versionTabla, 1);
});
test('cereza lote 102726: nota 4 por partidura 12 %', () => {
  const n = calcularNota(regCereza, TABLA_SEMILLA);       // Partidura <50: 12 frutos + Partidura apical: 12 frutos, de 200
  assert.equal(n.final, 4); assert.equal(n.factorDecisivo, 'Partidura');
});
test('valor límite queda en la mejor nota', () => {
  // carozo machucón 6 % → Especial; 10 % → Convencional; 4 % → Especial
  // carozo exportable 85 → Especial; 60,5 → Objetado; cereza SS 10 → nota 4
});
test('hueco original de pudrición de carozo queda cubierto', () => { /* 7 % → Objetado */ });
test('factor sin dato no participa', () => { /* lecturas NO_APLICA → detalle no incluye Sólidos solubles */ });
test('sin ningún factor evaluable devuelve null', () => {});
test('la tabla semilla no tiene huecos ni cruces', () => {
  assert.deepEqual(revisarTabla(TABLA_SEMILLA, 'CAROZO'), []);
  assert.deepEqual(revisarTabla(TABLA_SEMILLA, 'CEREZA'), []);
});
test('revisarTabla detecta hueco y cruce', () => { /* quitar un tramo → HUECO; duplicar un rango → CRUCE */ });
test('defecto desactivado ya elegido sigue sumando a su factor', () => {});
```

- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar** — `calcularNota` toma, por factor, el tramo que contiene el valor; `final` es el índice máximo; si empatan, `factorDecisivo` es el primero según el orden de la tabla. `revisarTabla` recorre el eje de 0 a 100 (sólidos solubles de 0 a 40) y reporta intervalos sin tramo o con más de uno.
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: nota de clasificación con tramos y agrupación de defectos"`

---

### Task 5: Estados y permisos

**Files:**
- Create: `src/domain/estados.js`
- Test: `tests/estados.test.js`

**Interfaces:**
- Produces:
  - `puedeEditar(reg, usuario: { correo, roles: string[] }): boolean`
  - `transicionar(reg, accion: 'ENVIAR'|'DEVOLVER'|'VALIDAR', usuario, comentario?: string): { registro, evento: { idLocal, de, a, usuario, fechaHora, comentario } }` — lanza `Error` con mensaje en español si no está permitida.

Reglas: `ENVIAR` desde `BORRADOR` o `DEVUELTA` (rol registrador); `DEVOLVER` desde `ENVIADA` (rol validador, comentario obligatorio); `VALIDAR` desde `ENVIADA` (rol validador). `VALIDADA` no admite ninguna acción. El administrador tiene los tres roles. Editable solo en `BORRADOR` y `DEVUELTA`.

- [ ] **Step 1: Pruebas que fallan** — una por cada transición permitida, y: devolver sin comentario falla; validar desde `BORRADOR` falla; registrador no puede validar; `VALIDADA` no se edita ni transiciona; el evento lleva `de`, `a`, `usuario` y `fechaHora` ISO.
- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: flujo de estados y permisos por rol"`

---

### Task 6: Almacenamiento local en la tablet

**Files:**
- Create: `src/data/db.js`
- Modify: `package.json` (devDependency `fake-indexeddb`)
- Test: `tests/db.test.js`

**Interfaces:**
- Produces (todas `async`):
  - `abrirDB(): IDBDatabase` — base `recepcion-calidad`, versión 1; almacenes `registros` (clave `idLocal`, índice `lote_especie`), `cola` (clave autoincremental), `catalogos` (clave `nombre`), `eventos` (clave autoincremental).
  - `nuevoRegistro(especie, usuario): Registro` (estado `BORRADOR`, `sync: 'LOCAL'`, formulario y versión desde `FORMULARIOS`)
  - `guardarRegistro(reg): void` (actualiza `actualizadoEl`)
  - `obtenerRegistro(idLocal): Registro|undefined`
  - `listarRegistros(filtro?: { estado?, fecha? }): Registro[]`
  - `lotesLocales(especie, excluirIdLocal): string[]`
  - `guardarCatalogo(nombre, datos): void` / `leerCatalogo(nombre): any|null` — nombres: `defectos`, `clasificacion`, `productores`, `roles`, `parametros`
  - `encolar(item: { tipo: 'REGISTRO'|'EVENTO'|'USO', idLocal?, payload }): void`, `leerCola(): item[]`, `quitarDeCola(clave): void`

- [ ] **Step 1: Pruebas que fallan** — crear y recuperar un borrador; `guardarRegistro` dos veces no duplica; `lotesLocales` excluye el propio registro; un borrador conserva un defecto elegido aunque el catálogo `defectos` lo marque inactivo después; la cola conserva el orden de llegada.
- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar** con IndexedDB nativo envuelto en promesas.
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: almacenamiento local de borradores, cola y catálogos"`

---

### Task 7: Sesión Microsoft, listas de SharePoint y mapeo

**Files:**
- Create: `config.js`, `vendor/msal-browser.min.js`, `src/data/graph.js`, `src/data/listas.js`, `src/data/mapeo.js`
- Test: `tests/mapeo.test.js`, `tests/listas.test.js`

**Interfaces:**
- Produces:
  - `config.js`: `export const CONFIG = { tenantId: '', clientId: '', siteHostname: '', sitePath: '/sites/ControlCalidadCL', appVersion: '1.0.0', scopes: ['Sites.ReadWrite.All','User.Read'] }`
  - `graph.js`: `iniciarSesion(): Promise<{correo, nombre}>`, `cerrarSesion()`, `graphFetch(ruta: string, opciones?): Promise<any>` (token silencioso con respaldo a redirección; lanza `ErrorSinConexion` si no hay red), `idSitio(): Promise<string>`
  - `listas.js`: `ESQUEMA: { [nombreLista]: [{ nombre, tipo: 'text'|'number'|'dateTime'|'boolean'|'note' }] }`, `listasFaltantes(existentes: string[]): string[]`, `crearListasFaltantes(): Promise<string[]>`
  - `mapeo.js`: `aFilas(reg): { cabecera: obj, calibres: obj[], colores: obj[], defectos: obj[], lecturas: obj[] }` y `desdeFilas(filas): Registro`

Listas y columnas (`ESQUEMA`); todas las de detalle llevan `IdLocal`:
- `Recepciones`: IdLocal, Especie, SubEspecie, Estado, Formulario, VersionFormulario, Planta, Fecha, HoraIngreso, Lote, Productor, Variedad, Pulpa, Bins, NumPlanilla, TPulpa, TransporteTipo, TransporteCobertura, Reflectante, Termo, Seteo, TotalMuestra, PctDefCalidad, PctDefCondicion, PctDefTotal, SSPromedio, Exportable, VelocidadProceso, HidrocoolerCampo, EsponjasMojadas, DanoLarvario, Polilla, Nota, NotaTexto, FactorDecisivo, VersionTabla, Observacion, Instrumentos, CreadoPor, CreadoEl, VersionApp
- `Recepciones_Calibres`: IdLocal, Calibre, Frutos
- `Recepciones_Color`: IdLocal, Categoria, Frutos
- `Recepciones_Defectos`: IdLocal, Tipo, Defecto, Frutos
- `Recepciones_Lecturas`: IdLocal, Grupo, Punto, Fruto, Valor
- `Catalogo_Defectos`: Especie, Tipo, Defecto, Activo
- `Tabla_Clasificacion`: Version, Vigente, Contenido (note, JSON de `TablaClasificacion`), CambiadoPor, CambiadoEl
- `Catalogo_Productores`: Especie, Productor, Variedad, Pulpa, Activo
- `Parametros`: Clave, Valor
- `Roles`: Correo, Rol
- `Historial`: IdLocal, De, A, Usuario, FechaHora, Comentario
- `Registro_Uso`: Usuario, Accion, FechaHora, VersionApp, Detalle

- [ ] **Step 1: Pruebas que fallan**

```js
test('ida y vuelta conserva el registro', () => assert.deepEqual(desdeFilas(aFilas(regCereza)), regCereza));
test('defecto no elegido no genera fila', () => assert.equal(aFilas(regCarozo).defectos.length, regCarozo.defectos.length));
test('calibres en cero no generan fila', () => {});
test('la cabecera lleva Planta "Los Robles" y totales calculados', () => {});
test('listasFaltantes', () => assert.deepEqual(listasFaltantes(Object.keys(ESQUEMA).slice(1)), [Object.keys(ESQUEMA)[0]]));
test('el esquema no incluye listas existentes', () => {
  assert.ok(!('Recepción_CP26' in ESQUEMA)); assert.ok(!('Control proceso cerezas' in ESQUEMA));
});
```

- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar `mapeo.js` y `listas.js`** (puros) y `graph.js` (MSAL `PublicClientApplication`, `cacheLocation: 'localStorage'`, autoridad `https://login.microsoftonline.com/${tenantId}`; `crearListasFaltantes` usa `POST /sites/{id}/lists` con `columns`).
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Verificación manual** — con `config.js` completo, abrir la app, iniciar sesión, ejecutar `crearListasFaltantes()` desde la pantalla de instalación (Task 11) y confirmar en SharePoint que existen las doce listas y que `Recepción_CP26` no cambió.
- [ ] **Step 6: Commit** — `git commit -m "feat: sesión Microsoft, esquema de listas y mapeo a SharePoint"`

---

### Task 8: Sincronización y registro de uso

**Files:**
- Create: `src/data/sync.js`, `src/data/uso.js`
- Test: `tests/sync.test.js`

**Interfaces:**
- Consumes: `db.js`, `mapeo.js`, `graphFetch`.
- Produces:
  - `sincronizar(deps = { graphFetch, db }): Promise<{ subidos: number, conflictos: number, pendientes: number }>`
  - `descargarCatalogos(deps): Promise<void>` (defectos, clasificación vigente, productores, roles, parámetros → `guardarCatalogo`)
  - `lotesRemotos(especie, deps): Promise<string[]>`
  - `registrarUso(accion: string, detalle?: string): Promise<void>` — acciones: `INICIO_SESION`, `NUEVO_REGISTRO`, `ENVIAR`, `VALIDAR`, `DEVOLVER`, `PDF`, `MANTENEDOR_DEFECTOS`, `MANTENEDOR_CLASIFICACION`, `MANTENEDOR_ROLES`, `IMPORTAR_CATALOGO`

Algoritmo de `sincronizar` (lo determina el diseño, no las firmas):
1. Por cada ítem `REGISTRO` de la cola, consultar `Recepciones` filtrando por `IdLocal`.
2. Si existe: actualizar cabecera y reemplazar las filas de detalle de ese `IdLocal` (borrar y volver a crear).
3. Si no existe: consultar por `Lote` + `Especie`. Si hay otro `IdLocal` con ese lote → marcar el registro local `sync: 'CONFLICTO'`, no subir, dejarlo fuera de la cola y contarlo.
4. Si no hay conflicto: crear cabecera y detalle; marcar `sync: 'SUBIDO'`; quitar de la cola.
5. `ErrorSinConexion` en cualquier punto: detener, dejar el ítem en la cola, devolver `pendientes`.
6. Ítems `EVENTO` y `USO`: crear fila y quitar de la cola.

- [ ] **Step 1: Pruebas que fallan** (con `graphFetch` simulado en memoria)

```js
test('sube un registro pendiente y lo marca SUBIDO', async () => {});
test('reintentar tras un corte no duplica filas', async () => {
  // graphFetch falla al crear la tercera fila de detalle; segunda llamada a sincronizar() termina;
  // en la lista simulada hay exactamente una cabecera y el detalle completo
});
test('mismo lote desde otra tablet queda en CONFLICTO y no se sube', async () => {});
test('sin conexión deja todo en la cola', async () => { /* pendientes === 1, sync sigue 'PENDIENTE' */ });
test('registrarUso sin señal encola y sube después', async () => {});
```

- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: sincronización idempotente y registro de uso"`

---

### Task 9: Pantallas de registro (inicio, pasos, defectos, resumen)

**Files:**
- Create: `index.html`, `css/app.css`, `src/ui/app.js`, `src/ui/inicio.js`, `src/ui/registro.js`, `src/ui/defectos.js`, `src/ui/resumen.js`
- Test: `tests/defectos-orden.test.js`

**Interfaces:**
- Consumes: todo `src/domain` y `src/data`.
- Produces:
  - `ordenarDefectos(catalogo: [{tipo, nombre, activo}], conteoUso: {[nombre]: number}, texto: string): [{tipo, nombre}]` — solo activos, filtrados por `texto` sin distinguir tildes ni mayúsculas, ordenados por uso descendente y luego alfabético.
  - Rutas por hash: `#/inicio`, `#/registro/{idLocal}/{seccion}`, `#/resumen/{idLocal}`, `#/bandeja`, `#/detalle/{idLocal}`, `#/mantenedores`.

Comportamiento fijo:
- Inicio: dos botones grandes «Nueva recepción · Cereza» y «Nueva recepción · Carozo»; lista de borradores del día y de enviados con su estado; indicador «Pendiente de sincronizar» o «Conflicto de lote».
- Registro: una sección por pantalla en el orden de `FORMULARIOS[especie].secciones`; campos numéricos con `inputmode="decimal"` y altura mínima de 48 px; guardado automático en cada cambio (`guardarRegistro`); productor y variedad desde el catálogo `productores` con búsqueda, no texto libre; porcentaje calculado al lado de cada N° de frutos; pie con suma parcial contra el total de la muestra.
- Secciones plegables (`transporte`, `lecturas`): interruptor «No aplica».
- Defectos: botón «Agregar defecto» abre el selector con buscador; solo se muestran los elegidos, cada uno con N° de frutos, porcentaje y botón quitar.
- Resumen: totales, hallazgos de `validarRegistro` (errores en vino, avisos en dorado), nota de `calcularNota` con el detalle por factor y el factor decisivo, texto «Registraste N defectos; el resto queda en cero», y botón «Enviar» deshabilitado si hay errores. Enviar ejecuta `transicionar(reg,'ENVIAR')`, guarda la nota en el registro, encola `REGISTRO` y `EVENTO`, llama `registrarUso('ENVIAR')` y `sincronizar()`.

- [ ] **Step 1: Prueba que falla** — `ordenarDefectos`: excluye inactivos; «pudricion» encuentra «Pudrición parda»; el de más uso va primero; empate se resuelve alfabético.
- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar las pantallas**
- [ ] **Step 4: Ejecutar** — `npm test` → PASS
- [ ] **Step 5: Verificación manual en navegador (ventana de 1024 × 768)** — digitar la planilla de cereza del lote 102726 y la de carozo del lote 102778 completas. Esperado: porcentajes iguales a los de las planillas (por ejemplo 2J = 26 %, calibre 60 de carozo = 17,75 %), defectos de carozo 12,5 % + 7,5 % = 20 %, nota carozo «Objetado» por sólidos solubles, nota cereza «4 (Objetado)» por partidura. Cerrar la pestaña a mitad de un registro y confirmar que el borrador se recupera.
- [ ] **Step 6: Commit** — `git commit -m "feat: pantallas de registro, selector de defectos y resumen"`

---

### Task 10: Validación, detalle y PDF

**Files:**
- Create: `src/ui/bandeja.js`, `src/ui/detalle.js`, `css/print.css`
- Test: `tests/bandeja.test.js`

**Interfaces:**
- Consumes: `transicionar`, `sync.js`, `mapeo.desdeFilas`.
- Produces: `filtrarBandeja(registros, filtro: { estado?, especie?, fecha?, texto? }): Registro[]` (texto busca en lote y productor).

Comportamiento fijo:
- Bandeja (visible solo con rol validador): lee `Recepciones` con `Estado = ENVIADA` desde SharePoint; columnas fecha, lote, productor, variedad, especie, nota, registrado por.
- Detalle: registro completo de solo lectura, nota con detalle por factor, historial de la lista `Historial`; botones «Validar» y «Devolver» (este exige comentario). Tras la acción: actualizar `Estado`, crear fila en `Historial`, `registrarUso`.
- Un registro `DEVUELTA` aparece en el inicio de quien lo creó con el comentario del validador, y se puede editar y reenviar.
- PDF: botón «Descargar PDF» abre la vista de impresión (`window.print()`); `print.css` reproduce el orden de la planilla, con código y versión del formulario, planta, responsable (usuario y fecha-hora de envío), validador y fecha-hora, instrumentos y nota.

- [ ] **Step 1: Prueba que falla** — `filtrarBandeja` por estado, por especie y por texto de lote.
- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Verificación manual** — enviar un registro, devolverlo con comentario, corregir, reenviar, validar; confirmar cuatro filas en `Historial` y que el registro validado no se puede editar. Generar el PDF y revisar que cabe en una hoja carta por formulario.
- [ ] **Step 6: Commit** — `git commit -m "feat: bandeja de validación, detalle con historial y PDF"`

---

### Task 11: Mantenedores

**Files:**
- Create: `src/ui/mantenedores.js`, `src/domain/catalogo.js`
- Test: `tests/catalogo.test.js`

**Interfaces:**
- Produces (`catalogo.js`, puro):
  - `agregarDefecto(catalogo, { especie, tipo, nombre }): catalogo` — lanza `Error('Ya existe un defecto con ese nombre')` si coincide especie + tipo + nombre sin distinguir tildes ni mayúsculas.
  - `renombrarDefecto(catalogo, id, nombreNuevo): catalogo` — misma regla de unicidad.
  - `desactivarDefecto(catalogo, id): catalogo`, `activarDefecto(catalogo, id): catalogo` — no existe función de borrado.
  - `nuevaVersionTabla(tablaActual, cambios, usuario): TablaClasificacion` — `version + 1`; lanza `Error` con la lista de `revisarTabla` si quedan huecos o cruces.
  - `leerCatalogoCSV(texto: string): [{ especie, productor, variedad, pulpa }]` — columnas `Especie;Productor;Variedad;Pulpa`, separador `;`.

Pantallas (solo rol administrador), una pestaña cada una:
- **Defectos:** por especie y tipo; agregar, renombrar, activar o desactivar.
- **Clasificación:** grilla factor × nota con desde/hasta editables; al guardar muestra huecos y cruces y no deja guardar si existen; cada guardado crea una fila nueva en `Tabla_Clasificacion` con `Vigente = true` y deja la anterior en `false`.
- **Agrupación:** por factor, casillas con los defectos que le suman.
- **Roles:** correo y rol.
- **Parámetros:** `tMin`, `tMax` (vacíos de inicio).
- **Catálogo de productores:** importar archivo CSV exportado del mantenedor de SDT; reemplaza el contenido de `Catalogo_Productores`.
- **Instalación:** botón «Crear listas faltantes» (`crearListasFaltantes`) y «Cargar valores iniciales» (defectos semilla y `TABLA_SEMILLA` si las listas están vacías).

- [ ] **Step 1: Pruebas que fallan** — nombre repetido con distinta tilde o mayúscula se rechaza; el mismo nombre en otra especie o tipo se acepta; desactivar no elimina; `nuevaVersionTabla` sube la versión y rechaza una tabla con hueco; `leerCatalogoCSV` ignora líneas vacías y espacios sobrantes.
- [ ] **Step 2: Ejecutar y ver fallar**
- [ ] **Step 3: Implementar**
- [ ] **Step 4: Ejecutar** → PASS
- [ ] **Step 5: Verificación manual** — cambiar un tramo, enviar un registro nuevo y confirmar que guarda `VersionTabla = 2` mientras el registro anterior conserva `1`.
- [ ] **Step 6: Commit** — `git commit -m "feat: mantenedores de defectos, clasificación, roles y catálogo"`

---

### Task 12: Instalación en tablet, uso sin señal y publicación

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `icons/icon-192.png`, `icons/icon-512.png`, `README.md`
- Modify: `index.html` (registro del service worker), `src/ui/app.js` (eventos `online`/`offline`)

**Interfaces:**
- Consumes: `sincronizar`, `descargarCatalogos`.

Comportamiento fijo:
- `sw.js`: caché `recepcion-calidad-v{appVersion}` con todos los archivos de la app; estrategia «caché primero» para archivos propios; nunca cachea llamadas a `graph.microsoft.com` ni a `login.microsoftonline.com`; al activarse borra cachés de versiones anteriores.
- `manifest.webmanifest`: `name: 'Recepción Calidad C&L'`, `short_name: 'Recepción'`, `display: 'standalone'`, `orientation: 'any'`, `theme_color: '#500015'`, `background_color: '#FAF6F1'`.
- Al recuperar señal (`online`) y al abrir la app: `sincronizar()` y luego `descargarCatalogos()`. Sin señal la app abre con los catálogos en caché y la última sesión.
- `README.md`: pasos de publicación para Tomás — crear repositorio en GitHub (cuenta TomasCyL), activar GitHub Pages, agregar el URI de redirección de la página en el registro de Entra, completar `config.js`, abrir la pantalla Instalación, cargar la lista `Roles`.

- [ ] **Step 1: Implementar**
- [ ] **Step 2: Verificación manual sin señal** — abrir la app, activar modo sin conexión en las herramientas del navegador, recargar: la app abre. Crear y enviar un registro: queda «Pendiente de sincronizar». Volver a conectar: sube solo y aparece una única cabecera en `Recepciones`.
- [ ] **Step 3: Verificación manual en tablet** — instalar desde el navegador, registrar una recepción de cada especie de punta a punta.
- [ ] **Step 4: Ejecutar toda la suite** — `npm test` → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: instalación en tablet, uso sin señal e instrucciones de publicación"`
