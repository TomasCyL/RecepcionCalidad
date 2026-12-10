// Filtros de las listas de registros (inicio y bandeja de validación).
import { sinTildes } from './catalogo.js';

export function filtrarBandeja(registros, filtro = {}) {
  const texto = sinTildes(filtro.texto || '');
  return registros.filter(r =>
    (!filtro.estado || r.estado === filtro.estado)
    && (!filtro.especie || r.especie === filtro.especie)
    && (!filtro.fecha || r.cabecera.fecha === filtro.fecha)
    && (!texto || sinTildes(r.cabecera.lote).includes(texto) || sinTildes(r.cabecera.productor).includes(texto)));
}
