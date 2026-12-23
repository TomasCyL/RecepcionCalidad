#!/usr/bin/env python3
"""Robot de la app Recepción Calidad: lee de SDT las recepciones de fruta a proceso de los últimos días
y deja los lotes (productor, especie, variedad, bins, estado) en la lista RC_SDT del sitio ControlCalidadCL.

Corre en GitHub Actions (workflow «Sincronizar SDT»). Solo usa la librería estándar de Python.
Variables: SDT_USUARIO, SDT_CLAVE (secretos); GRAPH_TENANT_ID, GRAPH_CLIENT_ID; GRAPH_CLIENT_SECRET es opcional
(sin secreto se usa la credencial federada de GitHub Actions).
"""
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

# ---- Ajustes ----
# Sitio ControlCalidadCL y lista RC_SDT por su identificador: así el robot funciona con permiso sobre el sitio
# (Sites.Selected) o solo sobre la lista (Lists.SelectedOperations.Selected), sin tener que buscar el sitio.
SITIO_ID = 'cylfruit.sharepoint.com,d70d87c5-47c3-4177-9b32-1f57bbd697ba,777beaf9-1ac6-4fb4-b690-c96aacc31723'
LISTA_ID = 'bd2590e4-5677-4c26-8cca-ace909e51bcf'
SDT_BASE = 'https://apicloudfruit.cylfruit.com/produccion/cb/CB_GenerarDataReportes'
RECEPCION_URL = SDT_BASE + '/InformeRecepcionFrutaProceso/1/%20/%20/%20/json/10125/0'
PROCESO_URL = SDT_BASE + '/InformeIngresoLoteAProceso/1/%20/%20/%20/json/10125/0'
DIAS_ATRAS = 3            # se publican los lotes recibidos hoy y en los tres días anteriores
TIMEOUT_S = 240
MAX_CARACTERES = 30000    # tamaño máximo del texto de cada ítem de la lista
ESPECIES = {'CEREZAS', 'NECTARINES', 'DURAZNOS', 'CIRUELAS', 'PLUMCOT', 'CHERRY PLUM', 'DAMASCOS'}

# Para cada dato, los nombres de columna con que puede venir desde SDT.
MAPA = {
    'lote': ['Lote', 'NumeroLote', 'NroLote'],
    'bin': ['CorrelativoBin', 'Correlativo'],
    'fecha': ['FechaRecepcion', 'Fecha'],
    'hora': ['HoraRecepcion', 'Hora'],
    'productor': ['Productor', 'NomProductor', 'NombreProductor'],
    'especie': ['Especie', 'NomEspecie'],
    'variedad': ['Variedad', 'NomVariedad'],
    'kilos': ['KilosBin', 'Kilos'],
    'csg': ['CSG'],
    'guia': ['GuiaSII', 'Guia'],
    'hidro': ['HidroEnfriado'],
    'cerrado': ['Cerrado'],
    'tipo': ['TipoRecepcion'],
    'facilitie': ['Facilitie', 'NomFacilitie'],
}


def dato(fila, clave):
    for nombre in MAPA[clave]:
        if nombre in fila and fila[nombre] is not None:
            return fila[nombre]
    return None


def texto(valor):
    if valor is None:
        return ''
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    return str(valor).strip()


def a_fecha(valor):
    s = texto(valor)
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', s)
    if m:
        return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = re.match(r'^(\d{2})[-/](\d{2})[-/](\d{4})', s)
    if m:
        return date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
    return None


def a_hora(valor):
    m = re.search(r'(\d{1,2}):(\d{2})', texto(valor))
    return f'{int(m.group(1)):02d}:{m.group(2)}' if m else ''


def a_booleano(valor):
    if valor is None or texto(valor) == '':
        return None
    if isinstance(valor, bool):
        return valor
    return texto(valor).upper() in ('SI', 'SÍ', 'S', '1', 'TRUE', 'VERDADERO', 'CERRADO')


def a_numero(valor):
    try:
        return float(valor)
    except (TypeError, ValueError):
        return 0.0


def agrupar_lotes(filas, lotes_en_proceso, hoy, dias_atras):
    """Una fila de SDT es un bin. Devuelve un registro por lote, más reciente primero."""
    desde = hoy - timedelta(days=dias_atras)
    lotes = {}
    for fila in filas:
        lote = texto(dato(fila, 'lote'))
        fecha = a_fecha(dato(fila, 'fecha'))
        especie = texto(dato(fila, 'especie')).upper()
        if not lote or fecha is None or not (desde <= fecha <= hoy) or especie not in ESPECIES:
            continue
        reg = lotes.get(lote)
        if reg is None:
            reg = lotes[lote] = {
                'l': lote, 'f': fecha.isoformat(), 'h': a_hora(dato(fila, 'hora')), 'p': texto(dato(fila, 'productor')),
                'e': especie, 'v': texto(dato(fila, 'variedad')), 'b': 0, 'kg': 0.0, 'csg': texto(dato(fila, 'csg')),
                'g': texto(dato(fila, 'guia')), 'hid': a_booleano(dato(fila, 'hidro')), 'cer': bool(a_booleano(dato(fila, 'cerrado'))),
                'tr': texto(dato(fila, 'tipo')), 'fac': texto(dato(fila, 'facilitie')), 'pr': lote in lotes_en_proceso, '_bins': set(),
            }
        correlativo = texto(dato(fila, 'bin'))
        clave_bin = correlativo or f'fila-{len(reg["_bins"])}'
        if clave_bin in reg['_bins']:
            continue
        reg['_bins'].add(clave_bin)
        reg['b'] += 1
        reg['kg'] = round(reg['kg'] + a_numero(dato(fila, 'kilos')), 1)
    salida = []
    for reg in lotes.values():
        del reg['_bins']
        salida.append(reg)
    salida.sort(key=lambda x: (x['f'], x['h'], x['l']), reverse=True)
    return salida


def en_trozos(lotes, maximo):
    """Reparte la lista en textos JSON que no superan el máximo de caracteres."""
    trozos, actual = [], []
    for lote in lotes:
        if actual and len(json.dumps(actual + [lote], ensure_ascii=False, separators=(',', ':'))) > maximo:
            trozos.append(json.dumps(actual, ensure_ascii=False, separators=(',', ':')))
            actual = []
        actual.append(lote)
    trozos.append(json.dumps(actual, ensure_ascii=False, separators=(',', ':')))
    return trozos


def registros(respuesta):
    if isinstance(respuesta, list):
        return respuesta
    if isinstance(respuesta, dict):
        for clave in ('Data', 'data', 'value', 'result', 'items'):
            if isinstance(respuesta.get(clave), list):
                return respuesta[clave]
    return []


# ---- SDT ----
def sdt(url):
    credencial = base64.b64encode(f"{os.environ['SDT_USUARIO']}:{os.environ['SDT_CLAVE']}".encode()).decode()
    # SDT a veces responde desde caché: el parámetro con la hora fuerza datos frescos.
    pedido = urllib.request.Request(f'{url}?_={int(time.time())}', headers={'Accept': 'application/json', 'Authorization': f'Basic {credencial}'})
    with urllib.request.urlopen(pedido, timeout=TIMEOUT_S) as resp:
        return registros(json.loads(resp.read().decode('utf-8-sig')))


# ---- Microsoft Graph ----
def http_json(url, metodo='GET', cabeceras=None, cuerpo=None, formulario=None):
    datos = None
    cabeceras = dict(cabeceras or {})
    cabeceras.setdefault('Accept', 'application/json')
    if cuerpo is not None:
        datos = json.dumps(cuerpo).encode()
        cabeceras['Content-Type'] = 'application/json'
    if formulario is not None:
        datos = urllib.parse.urlencode(formulario).encode()
    pedido = urllib.request.Request(url, data=datos, method=metodo, headers=cabeceras)
    try:
        with urllib.request.urlopen(pedido, timeout=60) as resp:
            contenido = resp.read()
            return json.loads(contenido) if contenido else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'{metodo} {url.split("?")[0]} -> {e.code}: {e.read().decode(errors="replace")[:400]}') from None


def token_graph():
    inquilino, cliente = os.environ['GRAPH_TENANT_ID'], os.environ['GRAPH_CLIENT_ID']
    formulario = {'grant_type': 'client_credentials', 'client_id': cliente, 'scope': 'https://graph.microsoft.com/.default'}
    secreto = os.environ.get('GRAPH_CLIENT_SECRET')
    if secreto:
        formulario['client_secret'] = secreto
    else:
        oidc = http_json(os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=api://AzureADTokenExchange',
                         cabeceras={'Authorization': 'Bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
        formulario['client_assertion'] = oidc['value']
        formulario['client_assertion_type'] = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer'
    return http_json(f'https://login.microsoftonline.com/{inquilino}/oauth2/v2.0/token', 'POST', formulario=formulario)['access_token']


def publicar(textos_por_titulo):
    """Escribe cada título como un ítem {Title, Valor}; borra los ítems lotes-N que sobren."""
    graph = 'https://graph.microsoft.com/v1.0'
    cab = {'Authorization': 'Bearer ' + token_graph()}
    items = f'{graph}/sites/{SITIO_ID}/lists/{LISTA_ID}/items'
    existentes = {i['fields'].get('Title'): i['id']
                  for i in http_json(items + '?$expand=fields($select=Title)&$top=999', cabeceras=cab).get('value', [])}
    for titulo, valor in textos_por_titulo.items():
        if titulo in existentes:
            http_json(f'{items}/{existentes[titulo]}/fields', 'PATCH', cab, {'Valor': valor})
        else:
            http_json(items, 'POST', cab, {'fields': {'Title': titulo, 'Valor': valor}})
    for titulo, id_item in existentes.items():
        if titulo and titulo.startswith('lotes-') and titulo not in textos_por_titulo:
            http_json(f'{items}/{id_item}', 'DELETE', cab)


def hoy_chile():
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(ZoneInfo('America/Santiago')).date()
    except Exception:
        return (datetime.now(timezone.utc) - timedelta(hours=3)).date()


def main():
    ahora = datetime.now(timezone.utc).isoformat(timespec='seconds')
    faltan = [v for v in ('SDT_USUARIO', 'SDT_CLAVE') if not os.environ.get(v)]
    if faltan:
        print(f'ERROR: faltan los secretos {", ".join(faltan)} en el repositorio (Settings > Secrets and variables > Actions).', file=sys.stderr)
        sys.exit(1)
    try:
        filas = sdt(RECEPCION_URL)
        try:
            en_proceso = {texto(dato(f, 'lote')) for f in sdt(PROCESO_URL)}
            aviso = ''
        except Exception as e:                      # sin este informe igual se publican los lotes, sin la marca «a proceso»
            en_proceso, aviso = set(), f'No se pudo leer el ingreso a proceso: {e}'
        lotes = agrupar_lotes(filas, en_proceso, hoy_chile(), DIAS_ATRAS)
        trozos = en_trozos(lotes, MAX_CARACTERES)
        salida = {f'lotes-{n + 1}': t for n, t in enumerate(trozos)}
        salida['lotes-meta'] = json.dumps({'ok': True, 'ts': ahora, 'lotes': len(lotes), 'filasSdt': len(filas), 'trozos': len(trozos),
                                           'aviso': aviso, 'columnas': sorted(filas[0].keys()) if filas else []}, ensure_ascii=False)
        print(f'SDT leído: {len(filas)} filas, {len(lotes)} lotes de cereza y carozo en la ventana, {len(en_proceso)} lotes con ingreso a proceso. {aviso}')
        print('Columnas del informe: ' + ', '.join(sorted(filas[0].keys()) if filas else []))
        publicar(salida)
        print(f'Publicados {len(lotes)} lotes ({len(filas)} filas de SDT) en {len(trozos)} ítem(s). {aviso}')
    except Exception as e:
        print(f'ERROR: {e}', file=sys.stderr)
        try:
            publicar({'lotes-error': json.dumps({'ok': False, 'ts': ahora, 'error': str(e)[:500]}, ensure_ascii=False)})
        except Exception as e2:
            print(f'No se pudo dejar el aviso de error en SharePoint: {e2}', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
