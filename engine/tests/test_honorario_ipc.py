"""Regla histórica: honorario de administración vs IPC acumulado de su meseta."""
from ct.model import Liquidacion, Gasto
from ct.rules import Config
from ct import ipc
from ct.historia import evaluar_historia, _honorario_admin


def _liq(periodo, honorario):
    g = Gasto(n=1, categoria="GASTOS DE ADMINISTRACION", proveedor="ADMIN SA",
              concepto=f"HONORARIOS ADMINISTRACIÓN. - Período: {periodo}", columna="A",
              importe=honorario)
    return Liquidacion(sistema="test", periodo=periodo, gastos=[g])


def _hon(liq, serie, cfg=None):
    cfg = cfg or Config()
    return [h for h in evaluar_historia(liq, serie, cfg) if h.regla == "historia_honorario_ipc"]


def test_ipc_a_aaaamm():
    assert ipc.a_aaaamm("Noviembre 2026") == "2026-11"
    assert ipc.a_aaaamm("Setiembre 2026") == "2026-09"
    assert ipc.a_aaaamm("2026-11") == "2026-11"
    assert ipc.a_aaaamm("basura") is None


def test_ipc_acumulado():
    acc, faltan = ipc.acumulado("2025-10", "2025-11")
    assert round(acc, 4) == 0.025 and faltan == []
    acc2, faltan2 = ipc.acumulado("2025-11", "2026-02")      # dic+ene+feb
    assert faltan2 == [] and round(acc2, 4) == round(1.028 * 1.029 * 1.029 - 1, 4)
    acc3, faltan3 = ipc.acumulado("2026-10", "2026-11")      # nov-26 sin publicar
    assert faltan3 == ["2026-11"] and acc3 == 0.0


def test_honorario_admin_detecta_solo_administracion():
    liq = Liquidacion(sistema="t", periodo="Agosto 2026", gastos=[
        Gasto(1, "GASTOS DE ADMINISTRACION", "ADMIN", "HONORARIOS ADMINISTRACIÓN", "A", 700000.0),
        Gasto(2, "GASTOS CONTABLES", "CONTADOR", "HONORARIOS PROFESIONALES LIQUIDACION DE SUELDOS", "A", 60000.0),
    ])
    assert _honorario_admin(liq) == 700000.0


def test_salto_grande_sobre_ipc_flaggea_alto():
    # oct-26 775.799 -> nov-26 1.009.000 (+30%); IPC de nov-26 aún sin publicar
    serie = [_liq("Octubre 2026", 775799.0)]
    hs = _hon(_liq("Noviembre 2026", 1009000.0), serie)
    assert len(hs) == 1 and hs[0].severidad == "ALTO"
    assert "30" in hs[0].titulo and hs[0].clave == "honorario-ipc|2026-11"


def test_nov25_sube_muy_por_encima_del_ipc():
    # oct-25 493.659 -> nov-25 600.000 (+21,5%) vs IPC nov-25 2,5%
    serie = [_liq("Octubre 2025", 493659.0)]
    hs = _hon(_liq("Noviembre 2025", 600000.0), serie)
    assert len(hs) == 1 and hs[0].severidad == "ALTO"


def test_aumento_en_linea_con_ipc_no_flaggea():
    # meseta 600.000 (nov,dic,ene) -> feb 650.553 (+8,4%); IPC dic+ene+feb ~8,8% => no flaggea
    serie = [_liq("Noviembre 2025", 600000.0), _liq("Diciembre 2025", 600000.0),
             _liq("Enero 2026", 600000.0)]
    assert _hon(_liq("Febrero 2026", 650553.0), serie) == []


def test_serie_vacia_no_flaggea():
    assert _hon(_liq("Noviembre 2026", 1009000.0), []) == []
