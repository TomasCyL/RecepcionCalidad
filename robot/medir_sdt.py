"""Medición temporal (solo lectura): cómo distinguir en la existencia los lotes recibidos de los de precalibre. Solo imprime conteos."""
import base64, gzip, json, os, time, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
import sincronizar_lotes as s
cred = 'Basic ' + base64.b64encode(f"{os.environ['SDT_USUARIO']}:{os.environ['SDT_CLAVE']}".encode()).decode()
def leer(nombre):
    with urllib.request.urlopen(urllib.request.Request(f'{s.SDT_BASE}/{nombre}/1/%20/%20/%20/json/10125/0?_={int(time.time())}', headers={'Accept': 'application/json', 'Accept-Encoding': 'gzip', 'Authorization': cred}), timeout=75) as r:
        return s.registros(json.loads(gzip.decompress(r.read()).decode('utf-8-sig')))
with ThreadPoolExecutor(2) as ex:
    rec, exi = ex.map(leer, ['InformeRecepcionFrutaProceso', 'InformeExistenciaLote'])
desde = s.hoy_chile() - timedelta(days=3)
recibidos = {s.texto(x.get('Lote')): x for x in rec}
def tipo(v): return 'vacío' if s.texto(v) in ('', '0') else 'con dato'
c = Counter(); plantas = Counter()
for x in exi:
    if (s.a_fecha(x.get('Fecha')) or s.hoy_chile() - timedelta(days=99)) < desde or s.texto(x.get('NomEspecie')).upper() not in s.ESPECIES: continue
    l = s.texto(x.get('Lote')); r = recibidos.get(l)
    c[('en recepción' if r else 'NO en recepción', 'origen=' + s.texto(x.get('OrigenLote')), 'tipoFruta=' + s.texto(x.get('TipoFruta')), 'planRecep ' + tipo(x.get('PlanillaRecepcion')), 'planPack ' + tipo(x.get('PlanillaProcPacking')))] += 1
    if r: plantas[s.texto(r.get('Facilitie')) == s.texto(x.get('NomFacilitie')), s.texto(r.get('GuiaSII')) == s.texto(x.get('GuiaSII')), s.texto(r.get('CSG')) == s.texto(x.get('CSG')), r.get('KilosBin') is not None, type(x.get('ConHidro')).__name__, s.texto(x.get('ConHidro'))[:5], s.texto(r.get('HidroEnfriado'))[:5]] += 1
for k, v in c.most_common(12): print('M', v, k)
print('M igual(planta, guía, csg), hidro:'); [print('M', v, k) for k, v in plantas.most_common(8)]
