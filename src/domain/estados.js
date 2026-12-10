// Flujo de estados de un registro y permisos por rol.

const REGLAS = {
  ENVIAR: { desde: ['BORRADOR', 'DEVUELTA'], a: 'ENVIADA', rol: 'registrador' },
  DEVOLVER: { desde: ['ENVIADA'], a: 'DEVUELTA', rol: 'validador' },
  VALIDAR: { desde: ['ENVIADA'], a: 'VALIDADA', rol: 'validador' },
};

export const ETIQUETA_ESTADO = { BORRADOR: 'Borrador', ENVIADA: 'Enviada', DEVUELTA: 'Devuelta', VALIDADA: 'Validada' };

export function tieneRol(usuario, rol) {
  const roles = usuario?.roles || [];
  return roles.includes('administrador') || roles.includes(rol);
}

export function puedeEditar(reg, usuario) {
  return ['BORRADOR', 'DEVUELTA'].includes(reg.estado) && tieneRol(usuario, 'registrador');
}

export function transicionar(reg, accion, usuario, comentario = '') {
  const regla = REGLAS[accion];
  if (!regla) throw new Error(`Acción desconocida: ${accion}`);
  if (!tieneRol(usuario, regla.rol)) throw new Error('No tienes permiso para esta acción.');
  if (!regla.desde.includes(reg.estado)) throw new Error(`Un registro en estado ${ETIQUETA_ESTADO[reg.estado] || reg.estado} no admite esta acción.`);
  const texto = (comentario || '').trim();
  if (accion === 'DEVOLVER' && !texto) throw new Error('Para devolver un registro hay que escribir un comentario.');
  const fechaHora = new Date().toISOString();
  return {
    registro: { ...reg, estado: regla.a, actualizadoEl: fechaHora },
    evento: { idLocal: reg.idLocal, de: reg.estado, a: regla.a, usuario: usuario.correo, fechaHora, comentario: texto },
  };
}
