import unittest
from datetime import date
import sincronizar_lotes as r

def fila(lote, bin_, **kw):
    base = {'Lote': lote, 'CorrelativoBin': bin_, 'FechaRecepcion': '2026-12-17T00:00:00', 'HoraRecepcion': '08:15:00',
            'Productor': 'AGRICOLA UNO', 'Especie': 'CEREZAS', 'Variedad': 'LAPINS', 'KilosBin': 300.5, 'CSG': '123',
            'GuiaSII': 555, 'HidroEnfriado': 'SI', 'Cerrado': 'NO', 'TipoRecepcion': 'NORMAL', 'Facilitie': 'LOS ROBLES'}
    base.update(kw)
    return base

class Agrupar(unittest.TestCase):
    def test_un_lote_cuenta_sus_bins_y_suma_kilos(self):
        lotes = r.agrupar_lotes([fila(100, 1), fila(100, 2), fila(100, 3)], set(), date(2026, 12, 17), 3)
        self.assertEqual(len(lotes), 1)
        l = lotes[0]
        self.assertEqual((l['l'], l['b'], l['kg'], l['p'], l['e'], l['v']), ('100', 3, 901.5, 'AGRICOLA UNO', 'CEREZAS', 'LAPINS'))
        self.assertEqual((l['f'], l['h'], l['csg'], l['g'], l['fac']), ('2026-12-17', '08:15', '123', '555', 'LOS ROBLES'))

    def test_el_mismo_bin_repetido_no_se_cuenta_dos_veces(self):
        lotes = r.agrupar_lotes([fila(100, 1), fila(100, 1), fila(100, 2)], set(), date(2026, 12, 17), 3)
        self.assertEqual(lotes[0]['b'], 2)

    def test_ventana_de_dias(self):
        filas = [fila(1, 1, FechaRecepcion='2026-12-17T00:00:00'), fila(2, 1, FechaRecepcion='14-12-2026'),
                 fila(3, 1, FechaRecepcion='13/12/2026'), fila(4, 1, FechaRecepcion=None), fila(5, 1, FechaRecepcion='2026-12-18')]
        lotes = r.agrupar_lotes(filas, set(), date(2026, 12, 17), 3)
        self.assertEqual(sorted(l['l'] for l in lotes), ['1', '2'])

    def test_solo_cereza_y_carozos(self):
        filas = [fila(1, 1), fila(2, 1, Especie='NECTARINES'), fila(3, 1, Especie='NARANJAS'), fila(4, 1, Especie='KIWI'),
                 fila(5, 1, Especie='Ciruelas')]
        lotes = r.agrupar_lotes(filas, set(), date(2026, 12, 17), 3)
        self.assertEqual(sorted(l['l'] for l in lotes), ['1', '2', '5'])

    def test_estado_a_proceso_cerrado_e_hidro(self):
        filas = [fila(1, 1), fila(2, 1, Cerrado='SI', HidroEnfriado='NO'), fila(3, 1, Cerrado=True, HidroEnfriado=None)]
        lotes = {l['l']: l for l in r.agrupar_lotes(filas, {'1'}, date(2026, 12, 17), 3)}
        self.assertEqual((lotes['1']['pr'], lotes['1']['cer'], lotes['1']['hid']), (True, False, True))
        self.assertEqual((lotes['2']['pr'], lotes['2']['cer'], lotes['2']['hid']), (False, True, False))
        self.assertEqual((lotes['3']['cer'], lotes['3']['hid']), (True, None))

    def test_nombres_de_columna_alternativos_y_filas_sin_lote(self):
        filas = [{'NumeroLote': 7, 'CorrelativoBin': 1, 'FechaRecepcion': '2026-12-17', 'NomProductor': 'P', 'NomEspecie': 'CEREZAS',
                  'NomVariedad': 'REGINA'}, {'CorrelativoBin': 1, 'FechaRecepcion': '2026-12-17', 'Especie': 'CEREZAS'}]
        lotes = r.agrupar_lotes(filas, set(), date(2026, 12, 17), 3)
        self.assertEqual([(l['l'], l['p'], l['v']) for l in lotes], [('7', 'P', 'REGINA')])

    def test_orden_mas_reciente_primero(self):
        filas = [fila(1, 1, FechaRecepcion='2026-12-16', HoraRecepcion='10:00'), fila(2, 1, HoraRecepcion='07:00'), fila(3, 1, HoraRecepcion='09:30')]
        self.assertEqual([l['l'] for l in r.agrupar_lotes(filas, set(), date(2026, 12, 17), 3)], ['3', '2', '1'])

class Trozos(unittest.TestCase):
    def test_parte_en_items_bajo_el_limite_y_se_puede_reconstruir(self):
        import json
        lotes = [{'l': str(i), 'p': 'PRODUCTOR ' * 5} for i in range(500)]
        trozos = r.en_trozos(lotes, 3000)
        self.assertTrue(len(trozos) > 1)
        self.assertTrue(all(len(t) <= 3000 for t in trozos))
        self.assertEqual([x for t in trozos for x in json.loads(t)], lotes)

    def test_lista_vacia_da_un_trozo_vacio(self):
        self.assertEqual(r.en_trozos([], 3000), ['[]'])

class Lectura(unittest.TestCase):
    def test_registros_desde_objeto_o_lista(self):
        self.assertEqual(r.registros({'Columns': 'a', 'Data': [{'x': 1}]}), [{'x': 1}])
        self.assertEqual(r.registros([{'x': 2}]), [{'x': 2}])
        self.assertEqual(r.registros({'otra': 1}), [])

if __name__ == '__main__':
    unittest.main()
