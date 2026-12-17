// Reglas de los mantenedores: catálogo de defectos, versiones de la tabla de clasificación e importación de productores.
import { revisarTabla } from './clasificacion.js';

export const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function ordenarDefectos(catalogo, especie, conteoUso = {}, texto = '', elegidos = []) {
  const busca = sinTildes(texto);
  const ya = new Set(elegidos.map(d => `${d.tipo}|${d.nombre}`));
  return catalogo
    .filter(d => d.activo && d.especie === especie && !ya.has(`${d.tipo}|${d.nombre}`) && sinTildes(d.nombre).includes(busca))
    .sort((a, b) => (conteoUso[b.nombre] || 0) - (conteoUso[a.nombre] || 0) || a.nombre.localeCompare(b.nombre, 'es'));
}

function exigirUnico(catalogo, { especie, tipo, nombre }, excluirIndice = -1) {
  const limpio = String(nombre ?? '').trim();
  if (!limpio) throw new Error('El defecto necesita un nombre.');
  const repetido = catalogo.some((d, i) => i !== excluirIndice && d.especie === especie && d.tipo === tipo && sinTildes(d.nombre) === sinTildes(limpio));
  if (repetido) throw new Error('Ya existe un defecto con ese nombre.');
  return limpio;
}

export function agregarDefecto(catalogo, { especie, tipo, nombre }) {
  const limpio = exigirUnico(catalogo, { especie, tipo, nombre });
  return [...catalogo, { id: null, especie, tipo, nombre: limpio, activo: true }];
}

const indiceDe = (catalogo, ref) => (typeof ref === 'number' ? ref : catalogo.findIndex(d => d.id === ref));

export function renombrarDefecto(catalogo, ref, nombreNuevo) {
  const i = indiceDe(catalogo, ref);
  const limpio = exigirUnico(catalogo, { ...catalogo[i], nombre: nombreNuevo }, i);
  return catalogo.map((d, n) => (n === i ? { ...d, nombre: limpio } : d));
}

const conActivo = (catalogo, ref, activo) => { const i = indiceDe(catalogo, ref); return catalogo.map((d, n) => (n === i ? { ...d, activo } : d)); };
export const desactivarDefecto = (catalogo, ref) => conActivo(catalogo, ref, false);
export const activarDefecto = (catalogo, ref) => conActivo(catalogo, ref, true);

export function nuevaVersionTabla(tablaActual, { tramos, agrupacion }) {
  const nueva = { version: tablaActual.version + 1, tramos, agrupacion };
  const problemas = ['CAROZO', 'CEREZA'].flatMap(e => revisarTabla(nueva, e).map(p => ({ ...p, especie: e })));
  if (problemas.length) {
    const texto = problemas.map(p => `${p.especie === 'CAROZO' ? 'Carozo' : 'Cereza'}, ${p.factor}: ${p.tipo === 'HUECO' ? 'sin nota' : 'dos notas'} entre ${p.desde} y ${p.hasta}`).join('; ');
    throw new Error(`La tabla tiene tramos por corregir. ${texto}.`);
  }
  return nueva;
}

export function leerCatalogoCSV(texto) {
  const lineas = String(texto).replace(/^﻿/, '').split(/\r?\n/);
  const filas = new Map();
  lineas.forEach((linea, i) => {
    if (i === 0 || !linea.trim()) return;
    const [especie, productor, variedad, pulpa] = linea.split(';').map(c => (c ?? '').trim());
    const esp = sinTildes(especie).toUpperCase();
    if (!['CEREZA', 'CAROZO'].includes(esp) || !productor || !variedad) {
      throw new Error(`Revisa la línea ${i + 1}: se espera Especie (CEREZA o CAROZO);Productor;Variedad;Pulpa.`);
    }
    filas.set(`${esp}|${sinTildes(productor)}|${sinTildes(variedad)}`, { especie: esp, productor, variedad, pulpa: pulpa || null });
  });
  return [...filas.values()];
}

// Si el defecto renombrado suma a algún factor de la nota, devuelve una nueva versión de la tabla; si no, null.
export function renombrarEnAgrupacion(tabla, especie, viejo, nuevo) {
  if (!tabla.agrupacion.some(a => a.especie === especie && a.defectos.includes(viejo))) return null;
  const agrupacion = tabla.agrupacion.map(a => (a.especie === especie ? { ...a, defectos: a.defectos.map(d => (d === viejo ? nuevo : d)) } : a));
  return { version: tabla.version + 1, tramos: tabla.tramos, agrupacion };
}

// Catálogo que publica el Mantenedor de Producción Agrícola desde SDT: filas { p: productor, e: especie, v: variedad, ... }.
export const ESPECIES_SDT = {
  CEREZAS: ['CEREZA', null], NECTARINES: ['CAROZO', 'Nectarín'], DURAZNOS: ['CAROZO', 'Durazno'], CIRUELAS: ['CAROZO', 'Ciruela'],
  PLUMCOT: ['CAROZO', 'Plumcot'], 'CHERRY PLUM': ['CAROZO', 'Cherry plum'], DAMASCOS: ['CAROZO', 'Damasco'],
};

export function desdeCatalogoAgricola(filas) {
  const unicas = new Map();
  for (const f of filas || []) {
    const destino = ESPECIES_SDT[String(f?.e ?? '').trim().toUpperCase()];
    const productor = String(f?.p ?? '').trim();
    const variedad = String(f?.v ?? '').trim();
    if (!destino || !productor || !variedad) continue;
    const [especie, subEspecie] = destino;
    const clave = `${especie}|${subEspecie}|${sinTildes(productor)}|${sinTildes(variedad)}`;
    if (!unicas.has(clave)) unicas.set(clave, { especie, subEspecie, productor, variedad, pulpa: null });
  }
  return [...unicas.values()];
}
