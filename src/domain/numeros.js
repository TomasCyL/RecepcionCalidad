// Lectura y formato de números con convención chilena (coma decimal, punto de miles).

export function leerNumero(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null;
  if (texto === null || texto === undefined) return null;
  const limpio = String(texto).trim().replace(',', '.');
  if (limpio === '' || !/^-?\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

export function formatoNumero(valor, decimales = 1) {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '';
  const [entero, fraccion] = Math.abs(valor).toFixed(decimales).split('.');
  const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (valor < 0 ? '-' : '') + miles + (fraccion ? ',' + fraccion : '');
}
