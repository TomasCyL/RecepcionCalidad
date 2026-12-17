// Definición de las planillas de recepción (campos fijos de cada formulario).

const defs = (tipo, nombres) => nombres.map(nombre => ({ tipo, nombre }));

const SECCIONES_BASE = [
  { id: 'cabecera', titulo: 'Cabecera', obligatoria: true },
  { id: 'transporte', titulo: 'Transporte', obligatoria: false },
  { id: 'calibres', titulo: 'Calibres', obligatoria: true },
  { id: 'color', titulo: 'Color', obligatoria: true },
  { id: 'lecturas', titulo: 'Sólidos solubles y firmeza', obligatoria: false },
  { id: 'defectos', titulo: 'Defectos', obligatoria: false },
  { id: 'controles', titulo: 'Controles', obligatoria: true },
  { id: 'cierre', titulo: 'Cierre', obligatoria: true },
];

export const VELOCIDADES_PROCESO = ['LENTO', 'NORMAL', 'RAPIDO'];
export const PLANTA = 'Los Robles';
export const SUB_ESPECIES_CAROZO = ['Nectarín', 'Durazno', 'Ciruela', 'Plumcot', 'Cherry plum', 'Damasco'];
export const PULPAS = ['Amarilla', 'Blanca'];

export const FORMULARIOS = {
  CEREZA: {
    especie: 'CEREZA', nombre: 'Cereza', codigo: 'CCA-RLR-001', version: '7',
    calibres: ['PC', 'L', 'XL', 'J', '2J', '3J', '4J', '5J', '6J'],
    colores: ['Rojo (2)', 'Rojo caoba (3 - 3,3)', 'Caoba (3,5)', 'Caoba (3,8)', 'Caoba oscuro (4)', 'Negro (5)'],
    gruposLectura: {
      tipo: 'SS_POR_COLOR',
      grupos: ['Dark dark (color 4 - 5)', 'Dark (color 3 - 3,5 - 3,8)', 'Light (color 2)'],
      lecturasPorGrupo: 10, puntos: ['SS'], extra: 'Firmeza',
    },
    cabecera: ['fecha', 'horaIngreso', 'lote', 'productor', 'variedad', 'bins', 'tPulpa'],
    defectosSemilla: [
      ...defs('CALIDAD', ['Daño trips', 'Daño granizo', 'Daño larvario', 'Deforme', 'Falta de color', 'Fruto doble', 'Guata blanca',
        'Herida cicatrizada', 'Hijuelo', 'Mancha café', 'Partidura <50', 'Residuo producto / tierra', 'Roce', 'Russet', 'Sin pedicelo',
        'Sutura cerrada <50', 'Otros']),
      ...defs('CONDICION', ['Pitting', 'Sobremadurez', 'Sutura abierta >50', 'Fruto deshidratado', 'Pedicelo deshidratado',
        'Partidura de agua', 'Herida abierta', 'Pudrición parda', 'Pudrición negra', 'Daño de pájaro', 'Blando al tacto', 'Machucón',
        'Fruta blanda', 'Piel de lagarto', 'Partidura apical', 'Media luna', 'D. larvario', 'Otros']),
    ],
    secciones: SECCIONES_BASE.filter(s => s.id !== 'controles'),
  },
  CAROZO: {
    especie: 'CAROZO', nombre: 'Carozo', codigo: 'CCA-RLR-020', version: '3', codigoPresiones: 'CCA-RLR-068', versionPresiones: '2',
    calibres: ['28', '32', '36', '40', '44', '48', '52', '56', '60', '66', '72', '78', '84', '88', '98', '108', 'PC', 'SC'],
    colores: ['0 a 30 %', '30 a 50 %', '50 a 75 %', '75 a 100 %'],
    gruposLectura: {
      tipo: 'PRESIONES', grupos: ['Grande', 'Mediano', 'Chico'], frutosPorGrupo: 5,
      puntos: ['Mejilla 1', 'Mejilla 2', 'Hombro', 'Quilla', 'Punta', 'SS'],
    },
    cabecera: ['fecha', 'lote', 'subEspecie', 'productor', 'variedad', 'bins', 'numPlanilla', 'tPulpa'],
    defectosSemilla: [
      ...defs('CONDICION', ['Pudrición', 'Pudrición Penicillium', 'Carozo partido', 'Desgarro peduncular', 'Fruto deshidratado',
        'Sobremadurez', 'Machucón', 'Fruta blanda', 'Heridas abiertas', 'Partidura de quilla', 'Partidura peduncular',
        'Herida insecto/pájaro', 'Hombro blando', 'Punta blanda', 'Quemado de sol', 'Otros']),
      ...defs('CALIDAD', ['Color de fondo verde', 'Herida cicatrizada (>1 cm2)', 'Fruta deforme', 'Falta de color de cubrimiento',
        'Inking', 'Ramaleo (>1 cm2)', 'Roce (>1 cm2)', 'Golpe de sol leve', 'Manchas', 'Russet', 'Virosis', 'D. larvario', 'Otros']),
    ],
    secciones: SECCIONES_BASE.filter(s => s.id !== 'transporte'),
  },
};
