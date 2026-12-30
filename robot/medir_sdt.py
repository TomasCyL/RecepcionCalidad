"""Medición temporal (solo lectura): ¿la existencia de lotes trae los lotes recién recibidos? Solo imprime conteos."""
import base64, gzip, json, os, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
import sincronizar_lotes as s

cred = 'Basic ' + base64.b64encode(f"{os.environ['SDT_USUARIO']}:{os.environ['SDT_CLAVE']}".encode()).decode()
def leer(nombre):
    t = time.time()
    with urllib.request.urlopen(urllib.request.Request(f'{s.SDT_BASE}/{nombre}/1/%20/%20/%20/json/10125/0?_={int(t)}',
            headers={'Accept': 'application/json', 'Accept-Encoding': 'gzip', 'Authorization': cred, 'Origin': 'https://tomascyl.github.io'}), timeout=75) as r:
        crudo, enc, cors = r.read(), r.headers.get('Content-Encoding'), r.headers.get('Access-Control-Allow-Origin')
    dt = time.time() - t
    return s.registros(json.loads((gzip.decompress(crudo) if enc == 'gzip' else crudo).decode('utf-8-sig'))), f'{len(crudo)/1e6:.1f} MB en red ({enc}), {dt:.1f} s, permite app: {cors}'

with ThreadPoolExecutor(3) as ex:
    (rec, a), (pro, b), (exi, c) = ex.map(leer, ['InformeRecepcionFrutaProceso', 'InformeIngresoLoteAProceso', 'InformeExistenciaLote'])
print('M recepcion', a); print('M existencia', c)
hoy = s.hoy_chile()
en_pro = {s.texto(x.get('Lote')) for x in pro}
le = {}
for x in exi:
    le.setdefault(s.texto(x.get('Lote')), []).append(x)
for n in range(4):
    dia = hoy - timedelta(days=n)
    lr = {}
    for x in rec:
        if s.a_fecha(x.get('FechaRecepcion')) == dia and s.texto(x.get('Especie')).upper() in s.ESPECIES:
            lr.setdefault(s.texto(x.get('Lote')), []).append(x)
    falta = [l for l in lr if l not in le]
    comunes = [l for l in lr if l in le]
    print('M', dia, 'lotes recepción', len(lr), '| en existencia', len(comunes), '| faltan', len(falta), '| de esos ya a proceso', sum(l in en_pro for l in falta),
          '| mismos bins', sum(len({x.get('CorrelativoBin') for x in lr[l]}) == len({x.get('CorrelativoBin') for x in le[l]}) for l in comunes),
          '| misma variedad', sum(s.texto(lr[l][0].get('Variedad')) == s.texto(le[l][0].get('NomVariedad')) for l in comunes),
          '| mismo productor', sum(s.texto(lr[l][0].get('Productor')) == s.texto(le[l][0].get('NomProductor')) for l in comunes),
          '| misma hora', sum(s.a_hora(lr[l][0].get('HoraRecepcion')) == s.a_hora(le[l][0].get('HoraRececepcion')) for l in comunes),
          '| misma fecha', sum(s.a_fecha(le[l][0].get('Fecha')) == dia for l in comunes))
    if n == 0 and lr:
        ult = max(lr, key=lambda l: s.a_hora(lr[l][0].get('HoraRecepcion')))
        print('M ultimo de hoy a las', s.a_hora(lr[ult][0].get('HoraRecepcion')), 'en existencia:', ult in le)
solo = [l for l, f in le.items() if s.a_fecha(f[0].get('Fecha')) == hoy and s.texto(f[0].get('NomEspecie')).upper() in s.ESPECIES and l not in {s.texto(x.get('Lote')) for x in rec}]
print('M lotes de hoy solo en existencia', len(solo))
