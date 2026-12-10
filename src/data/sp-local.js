// Modo demostración: mismas operaciones que SharePoint, pero guardadas solo en este equipo.
export function crearSPLocal(db) {
  const leer = async () => (await db.leerCatalogo('demo-sp')) || {};
  const grabar = listas => db.guardarCatalogo('demo-sp', listas);
  const api = {
    async listar(lista, filtro = {}) {
      return ((await leer())[lista] || []).filter(f => Object.entries(filtro).every(([k, v]) => f[k] === v)).map(f => ({ ...f }));
    },
    async crear(lista, campos) {
      const listas = await leer();
      const fila = { id: crypto.randomUUID(), ...campos };
      (listas[lista] ??= []).push(fila);
      await grabar(listas);
      return { ...fila };
    },
    async crearVarios(lista, filas) {
      const listas = await leer();
      (listas[lista] ??= []).push(...filas.map(f => ({ id: crypto.randomUUID(), ...f })));
      await grabar(listas);
    },
    async actualizar(lista, id, campos) {
      const listas = await leer();
      Object.assign((listas[lista] || []).find(f => f.id === id) || {}, campos);
      await grabar(listas);
    },
    async borrar(lista, id) { await api.borrarVarios(lista, [id]); },
    async borrarVarios(lista, ids) {
      const listas = await leer();
      listas[lista] = (listas[lista] || []).filter(f => !ids.includes(f.id));
      await grabar(listas);
    },
  };
  return api;
}
