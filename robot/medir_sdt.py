"""Medición temporal (solo lectura): busca una consulta de SDT más liviana para la lectura a pedido.
No escribe en ninguna parte ni imprime datos de productores."""
import base64, json, os, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
import sincronizar_lotes as s

hoy = s.hoy_chile(); ayer = hoy - timedelta(days=1)
cred = 'Basic ' + base64.b64encode(f"{os.environ['SDT_USUARIO']}:{os.environ['SDT_CLAVE']}".encode()).decode()
CB = 'https://apicloudfruit.cylfruit.com/produccion/cb/'

def pedir(ruta):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(CB + ruta + f'?_={int(t)}', headers={'Accept': 'application/json', 'Accept-Encoding': 'identity', 'Authorization': cred}), timeout=75) as r:
            crudo = r.read()
        dt = time.time() - t
        try:
            filas = s.registros(json.loads(crudo.decode('utf-8-sig')))
        except Exception:
            return f'{ruta} -> {len(crudo)/1e6:.1f} MB no legible, {dt:.1f} s'
    except urllib.error.HTTPError as e:
        return f'{ruta} -> HTTP {e.code}, {time.time()-t:.1f} s'
    except Exception as e:
        return f'{ruta} -> {type(e).__name__}, {time.time()-t:.1f} s'
    col = sorted(filas[0]) if filas and isinstance(filas[0], dict) else []
    fechas = sorted({str(f) for f in (s.a_fecha(x.get('FechaRecepcion') or x.get('Fecha')) for x in filas) if f}) if col else []
    return f'{ruta} -> {len(filas)} filas, {len(crudo)/1e6:.1f} MB, {dt:.1f} s, {fechas[:1]} a {fechas[-1:]}, {",".join(col)[:900]}'

D, G = 'CB_GenerarDataReportes/', 'CB_GenerarReportes/'
rutas = [D + 'InformeRecepcionFrutaProceso/1/%20/%20/%20/json/10125/0',
         D + 'InformeExistenciaLote/1/json/10125/0', D + 'InformeExistenciaLote/1/%20/json/10125/0',
         D + 'InformeExistenciaLote/1/%20/%20/json/10125/0', D + 'InformeExistenciaLote/1/%20/%20/%20/json/10125/0',
         G + f'InformeRecepcionFrutaProceso/1/%20/{ayer}/{hoy}/json/10125/0', G + f'InformeRecepcionFrutaProceso/1/%20/{ayer:%Y%m%d}/{hoy:%Y%m%d}/json/10125/0']
with ThreadPoolExecutor(3) as ex:
    for r in ex.map(pedir, rutas):
        print('M', r, flush=True)
