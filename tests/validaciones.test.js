import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarRegistro } from '../src/domain/validaciones.js';
import { regCereza, regCarozo } from './fixtures.js';

const ctx = { lotesExistentes: [], parametros: { tMin: null, tMax: null } };
const codigos = h => h.map(x => x.codigo);
const errores = (reg, c = ctx) => codigos(validarRegistro(reg, c).errores);

test('registro completo de cereza pasa sin errores', () => assert.deepEqual(errores(regCereza()), []));
test('registro completo de carozo pasa sin errores', () => assert.deepEqual(errores(regCarozo()), []));
test('cabecera incompleta', () => { const r = regCereza(); r.cabecera.lote = ''; assert.ok(errores(r).includes('CABECERA_INCOMPLETA')); });
test('carozo exige número de planilla y sub-especie', () => { const r = regCarozo(); r.cabecera.numPlanilla = null; assert.ok(errores(r).includes('CABECERA_INCOMPLETA')); });
test('calibres que no suman la muestra', () => { const r = regCereza(); r.calibres.PC = 0; assert.ok(errores(r).includes('CALIBRES_NO_SUMAN')); });
test('color que no suma la muestra', () => { const r = regCarozo(); r.colores['0 a 30 %'] = 11; assert.ok(errores(r).includes('COLOR_NO_SUMA')); });
test('muestra en cero bloquea y no reporta sumas', () => {
  const r = regCereza(); r.totalMuestra = 0;
  const e = errores(r); assert.ok(e.includes('MUESTRA_VACIA')); assert.ok(!e.includes('CALIBRES_NO_SUMAN'));
});
test('muestra vacía bloquea', () => { const r = regCereza(); r.totalMuestra = null; assert.ok(errores(r).includes('MUESTRA_VACIA')); });
test('lote duplicado', () => assert.ok(errores(regCereza(), { ...ctx, lotesExistentes: ['102726'] }).includes('LOTE_DUPLICADO')));
test('lote duplicado ignora espacios y mayúsculas', () => {
  const r = regCereza(); r.cabecera.lote = ' a12 ';
  assert.ok(errores(r, { ...ctx, lotesExistentes: ['A12'] }).includes('LOTE_DUPLICADO'));
});
test('defecto con más frutos que la muestra', () => { const r = regCereza(); r.defectos[0].frutos = 201; assert.ok(errores(r).includes('DEFECTO_SUPERA_MUESTRA')); });
test('transporte a medias', () => { const r = regCereza(); r.transporte = { tipo: 'Camión' }; assert.ok(errores(r).includes('SECCION_A_MEDIAS')); });
test('transporte sin responder en cereza', () => { const r = regCereza(); r.transporte = null; assert.ok(errores(r).includes('SECCION_A_MEDIAS')); });
test('transporte no aplica pasa', () => { const r = regCereza(); r.transporte = 'NO_APLICA'; assert.deepEqual(errores(r), []); });
test('carozo no exige transporte', () => { const r = regCarozo(); r.transporte = null; assert.deepEqual(errores(r), []); });
test('cereza: un grupo de sólidos solubles acepta diez lecturas o menos', () => {
  const r = regCereza(); r.lecturas = r.lecturas.filter(l => !(l.grupo === 'Light (color 2)' && l.punto === 'SS' && l.fruto > 7));
  assert.deepEqual(errores(r), []);
});
test('carozo: las presiones de un grupo empezado van completas', () => {
  const r = regCarozo(); r.lecturas = r.lecturas.filter(l => !(l.grupo === 'Chico' && l.punto === 'Punta' && l.fruto > 3));
  assert.ok(errores(r).includes('SECCION_A_MEDIAS'));
});
test('lecturas sin responder', () => { const r = regCarozo(); r.lecturas = null; assert.ok(errores(r).includes('SECCION_A_MEDIAS')); });
test('lecturas no aplica pasa', () => { const r = regCarozo(); r.lecturas = 'NO_APLICA'; assert.deepEqual(errores(r), []); });
test('un grupo de lecturas completamente vacío se acepta', () => {
  const r = regCarozo(); r.lecturas = r.lecturas.filter(l => l.grupo !== 'Chico'); assert.deepEqual(errores(r), []);
});
test('nectarín sin pulpa', () => { const r = regCarozo(); r.cabecera.pulpa = null; assert.ok(errores(r).includes('PULPA_FALTANTE')); });
test('durazno sin pulpa pasa', () => { const r = regCarozo(); r.cabecera.subEspecie = 'Durazno'; r.cabecera.pulpa = null; assert.deepEqual(errores(r), []); });
test('valor negativo', () => { const r = regCarozo(); r.lecturas[0].valor = -1; assert.ok(errores(r).includes('VALOR_IMPOSIBLE')); });
test('controles sin responder', () => { const r = regCarozo(); r.controles.polilla = null; assert.ok(errores(r).includes('CONTROLES_INCOMPLETOS')); });
test('temperatura sin parámetro no avisa', () => {
  const r = regCereza(); r.cabecera.tPulpa = 40;
  assert.ok(!codigos(validarRegistro(r, ctx).avisos).includes('TEMPERATURA_FUERA_DE_RANGO'));
});
test('temperatura con parámetro avisa', () => {
  const r = regCereza(); r.cabecera.tPulpa = 40;
  const v = validarRegistro(r, { ...ctx, parametros: { tMin: 0, tMax: 25 } });
  assert.ok(codigos(v.avisos).includes('TEMPERATURA_FUERA_DE_RANGO')); assert.deepEqual(codigos(v.errores), []);
});
test('cada hallazgo trae sección y mensaje', () => {
  const r = regCereza(); r.totalMuestra = 0;
  for (const h of validarRegistro(r, ctx).errores) { assert.ok(h.seccion); assert.ok(h.mensaje.length > 5); }
});
test('defecto elegido sin número de frutos bloquea', () => {
  const r = regCarozo(); r.defectos.push({ id: 'z', tipo: 'CALIDAD', nombre: 'Virosis', frutos: null });
  const v = validarRegistro(r, ctx);
  assert.ok(codigos(v.errores).includes('DEFECTO_SIN_FRUTOS'));
  assert.match(v.errores.find(e => e.codigo === 'DEFECTO_SIN_FRUTOS').mensaje, /Virosis/);
});
test('defecto elegido con cero frutos bloquea', () => {
  const r = regCarozo(); r.defectos[0].frutos = 0; assert.ok(errores(r).includes('DEFECTO_SIN_FRUTOS'));
});
test('cereza no exige controles', () => {
  const r = regCereza(); r.controles = { hidrocoolerCampo: null, esponjasMojadas: null, danoLarvario: null, polilla: null };
  assert.deepEqual(errores(r), []);
});
test('el exportable no se digita: un registro sin exportable guardado pasa', () => {
  const r = regCarozo(); r.cierre.exportable = null; assert.deepEqual(errores(r), []);
  assert.deepEqual(codigos(validarRegistro(r, ctx).avisos), []);
});
