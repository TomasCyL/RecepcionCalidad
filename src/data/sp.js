// Acceso a las listas de SharePoint mediante Microsoft Graph.
const comilla = v => `'${String(v).replace(/'/g, "''")}'`;

export function crearSP({ graphFetch, idSitio }) {
  const base = async lista => `/sites/${await idSitio()}/lists/${encodeURIComponent(lista)}/items`;

  async function listar(lista, filtro = {}, columnas = null) {
    const partes = Object.entries(filtro).map(([k, v]) => `fields/${k} eq ${typeof v === 'number' || typeof v === 'boolean' ? v : comilla(v)}`);
    const expand = columnas ? `fields($select=${columnas.join(',')})` : 'fields';
    let url = `${await base(lista)}?$expand=${expand}&$top=999${partes.length ? '&$filter=' + encodeURIComponent(partes.join(' and ')) : ''}`;
    const filas = [];
    while (url) {
      const pagina = await graphFetch(url);
      for (const item of pagina.value || []) filas.push({ ...item.fields, id: item.id });
      url = pagina['@odata.nextLink'] || null;
    }
    return filas;
  }

  async function crear(lista, campos) {
    const item = await graphFetch(await base(lista), { method: 'POST', body: { fields: limpiar(campos) } });
    return { ...item.fields, id: item.id };
  }

  async function actualizar(lista, id, campos) {
    await graphFetch(`${await base(lista)}/${id}/fields`, { method: 'PATCH', body: campos });
  }

  async function borrar(lista, id) {
    await graphFetch(`${await base(lista)}/${id}`, { method: 'DELETE' });
  }

  // Lotes de hasta 20 operaciones por llamada ($batch de Graph).
  async function enLotes(peticiones) {
    for (let i = 0; i < peticiones.length; i += 20) {
      const grupo = peticiones.slice(i, i + 20).map((p, n) => ({ id: String(n + 1), ...p }));
      const resp = await graphFetch('/$batch', { method: 'POST', body: { requests: grupo } });
      const malas = (resp.responses || []).filter(r => r.status >= 400);
      if (malas.length) throw new Error(`Error de SharePoint (${malas[0].status}) al guardar el detalle.`);
    }
  }

  async function crearVarios(lista, filas) {
    const url = await base(lista);
    await enLotes(filas.map(f => ({ method: 'POST', url, headers: { 'Content-Type': 'application/json' }, body: { fields: limpiar(f) } })));
  }

  async function borrarVarios(lista, ids) {
    const url = await base(lista);
    await enLotes(ids.map(id => ({ method: 'DELETE', url: `${url}/${id}` })));
  }

  return { listar, crear, crearVarios, actualizar, borrar, borrarVarios };
}

// Al crear, SharePoint no acepta campos nulos: se omiten.
function limpiar(campos) {
  return Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== null && v !== undefined));
}
