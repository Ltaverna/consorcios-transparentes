"""El ejercicio del consorcio va de octubre a septiembre (decisión del dueño, 1/12/2026):
la serie histórica de las reglas se restringe al ejercicio del período, y liquidaciones,
hallazgos e índice lo exponen (el índice defaultea al ejercicio en curso)."""
from app import models
from app.ingesta import cargar_serie
from app.routers import hallazgos as rh
from app.storage import LocalStorage
from ct.model import ejercicio_de, fin_ejercicio, inicio_ejercicio

from .conftest import FIXTURES


def test_corte_del_ejercicio():
    assert ejercicio_de("2026-10") == "2026-2027"
    assert ejercicio_de("2026-11") == "2026-2027"
    assert ejercicio_de("2026-05") == "2025-2026"
    assert ejercicio_de("2026-09") == "2025-2026"
    assert ejercicio_de("2025-10") == "2025-2026"
    assert (inicio_ejercicio("2026-11"), fin_ejercicio("2026-11")) == ("2026-10", "2027-09")
    assert (inicio_ejercicio("2026-01"), fin_ejercicio("2026-01")) == ("2025-10", "2026-09")


def _procesada(db, tmp_path, periodo, fixture):
    st = LocalStorage(str(tmp_path))
    key = f"liquidaciones/{periodo}.txt"
    st.guardar(key, (FIXTURES / fixture).read_bytes())
    liq = models.Liquidacion(periodo=periodo, archivo_key=key, estado="procesada")
    db.add(liq)
    db.commit()
    return st, liq


def test_serie_de_historia_queda_en_el_ejercicio(db, tmp_path):
    # agosto cierra el ejercicio 2025-2026; octubre abre el 2026-2027
    st, _ = _procesada(db, tmp_path, "2026-08", "redconar_202608.txt")
    _procesada(db, tmp_path, "2026-10", "redconar_202610.txt")
    serie_nov = cargar_serie(db, st, "2026-11")
    assert [l.periodo for l in serie_nov] == ["Octubre 2026"]    # noviembre no compara contra agosto
    serie_sep = cargar_serie(db, st, "2026-09")
    assert [l.periodo for l in serie_sep] == ["Agosto 2026"]     # septiembre sí ve agosto


def test_hallazgos_filtran_y_exponen_el_ejercicio(db, tmp_path):
    _, l1 = _procesada(db, tmp_path, "2026-08", "redconar_202608.txt")
    _, l2 = _procesada(db, tmp_path, "2026-11", "redconar_202611.txt")
    db.add_all([models.Hallazgo(liquidacion_id=l1.id, clave="a", regla="prueba", severidad="ALTO", titulo="del ejercicio anterior"),
                models.Hallazgo(liquidacion_id=l2.id, clave="b", regla="prueba", severidad="ALTO", titulo="del ejercicio en curso")])
    db.commit()
    out = rh.listar(ejercicio="2026-2027", db=db, s={"rol": "auditor"})
    assert [h["titulo"] for h in out] == ["del ejercicio en curso"]
    assert out[0]["ejercicio"] == "2026-2027"
    todo = rh.listar(db=db, s={"rol": "auditor"})
    assert len(todo) == 2
