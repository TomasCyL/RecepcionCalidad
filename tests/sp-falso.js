// SharePoint simulado en memoria para probar la sincronización.
export class SinConexion extends Error { constructor() { super('Sin conexión'); this.name = 'ErrorSinConexion'; } }

export function spFalso() {
  const listas = {};
  let sig = 1;
  const estado = { fallarEnLlamada: null, llamadas: 0, sinConexion: false };
  const paso = () => {
    estado.llamadas += 1;
    if (estado.sinConexion || estado.llamadas === estado.fallarEnLlamada) throw new SinConexion();
  };
  const tabla = n => (listas[n] ??= []);
  return {
    listas, estado,
    async listar(lista, filtro = {}) {
      paso();
      return tabla(lista).filter(f => Object.entries(filtro).every(([k, v]) => f[k] === v)).map(f => ({ ...f }));
    },
    async crear(lista, campos) { paso(); const fila = { id: String(sig++), ...campos }; tabla(lista).push(fila); return { ...fila }; },
    async crearVarios(lista, filas) { for (const f of filas) await this.crear(lista, f); },
    async actualizar(lista, id, campos) { paso(); Object.assign(tabla(lista).find(f => f.id === id), campos); },
    async borrar(lista, id) { paso(); listas[lista] = tabla(lista).filter(f => f.id !== id); },
    async borrarVarios(lista, ids) { for (const id of ids) await this.borrar(lista, id); },
  };
}
