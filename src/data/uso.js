// Registro de uso de la app (lista Registro_Uso). Se encola para funcionar también sin señal.
export async function registrarUso(accion, detalle, { db, usuario, versionApp }) {
  await db.encolar({ tipo: 'USO', payload: {
    usuario: usuario?.correo || '', accion, detalle: detalle || '', fechaHora: new Date().toISOString(), versionApp: versionApp || '',
  } });
}
