"""Medición temporal (solo lectura): cuánto demora SDT en entregar las recepciones filtradas por fecha
y si acepta consultas directas desde el sitio de la app. No escribe en ninguna parte ni imprime datos de productores."""
import base64, json, os, time, urllib.error, urllib.request
from datetime import timedelta
import sincronizar_lotes as s

hoy = s.hoy_chile()
desde = hoy - timedelta(days=1)
cred = 'Basic ' + base64.b64encode(f"{os.environ['SDT_USUARIO']}:{os.environ['SDT_CLAVE']}".encode()).decode()

def pedir(nombre, d, h):
    url = f'{s.SDT_BASE}/{nombre}/1/%20/{d}/{h}/json/10125/0?_={int(time.time())}'
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Accept': 'application/json', 'Authorization': cred}), timeout=120) as r:
            filas = s.registros(json.loads(r.read().decode('utf-8-sig')))
    except urllib.error.HTTPError as e:
        return f'HTTP {e.code} en {time.time()-t:.1f} s'
    except Exception as e:
        return f'{type(e).__name__} en {time.time()-t:.1f} s'
    fechas = sorted({f for f in (s.a_fecha(s.dato(x, 'fecha')) for x in filas) if f})
    rango = f'{fechas[0]} a {fechas[-1]}' if fechas else 'sin fechas'
    return f'{len(filas)} filas, {len({s.texto(s.dato(x, "lote")) for x in filas})} lotes, {rango}, {time.time()-t:.1f} s'

for formato in ('%Y-%m-%d', '%d-%m-%Y', '%Y%m%d'):
    print('Recepción', formato, '->', pedir('InformeRecepcionFrutaProceso', desde.strftime(formato), hoy.strftime(formato)), flush=True)
print('Recepción sin filtro ->', pedir('InformeRecepcionFrutaProceso', '%20', '%20'), flush=True)
print('Proceso sin filtro ->', pedir('InformeIngresoLoteAProceso', '%20', '%20'), flush=True)
print('Proceso %Y-%m-%d ->', pedir('InformeIngresoLoteAProceso', desde.isoformat(), hoy.isoformat()), flush=True)

req = urllib.request.Request(s.SDT_BASE + '/InformeRecepcionFrutaProceso/1/%20/%20/%20/json/10125/0', method='OPTIONS', headers={
    'Origin': 'https://tomascyl.github.io', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization'})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        codigo, cab = r.status, r.headers
except urllib.error.HTTPError as e:
    codigo, cab = e.code, e.headers
print('Consulta directa desde la app ->', codigo, {k: v for k, v in cab.items() if k.lower().startswith('access-control')})
