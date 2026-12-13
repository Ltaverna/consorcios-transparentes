"""Colapso de hallazgos que dicen literalmente lo mismo (misma regla/severidad/título):
une las referencias de gasto y suma el monto SOLO sobre gastos distintos. Casos reales:
AGC (6 facturas idénticas emitidas después del pago, oct-2025), FLOW/MATHIL (una frase por
comprobante sobre gastos distintos) y los "pago en cuotas" duplicados textualmente sobre el
mismo gasto (bug de doble emisión)."""
from ct.rules import Hallazgo, colapsar


def _h(titulo, refs, monto=0.0, severidad="MEDIO", regla="fechas", evidencia=""):
    return Hallazgo(regla, severidad, "Área", titulo, evidencia, monto, "Pedir X.", list(refs))


def test_colapsa_gastos_distintos_sumando_monto_y_uniendo_refs():
    # AGC oct-2025: misma frase sobre 6 gastos distintos → un hallazgo con el total
    hs = [_h("Factura de AGC emitida 5 días después del pago", ["20"], 1240.0),
          _h("Factura de AGC emitida 5 días después del pago", ["17"], 620.0),
          _h("Factura de AGC emitida 5 días después del pago", ["18"], 620.0),
          _h("Factura de AGC emitida 5 días después del pago", ["19"], 620.0),
          _h("Factura de AGC emitida 5 días después del pago", ["21"], 620.0),
          _h("Factura de AGC emitida 5 días después del pago", ["22"], 620.0)]
    out = colapsar(hs)
    assert len(out) == 1
    assert out[0].monto == 1240.0 + 620.0 * 5
    assert sorted(out[0].refs) == ["17", "18", "19", "20", "21", "22"]


def test_duplicado_textual_sobre_el_mismo_gasto_no_vuelve_a_sumar():
    # "pago en cuotas" emitido dos veces sobre el gasto 34, y una factura FLOW contada dos veces
    hs = [_h("Posible pago en cuotas de la factura X", ["34"], 0.0, regla="historia"),
          _h("Posible pago en cuotas de la factura X", ["34"], 0.0, regla="historia")]
    out = colapsar(hs)
    assert len(out) == 1 and out[0].refs == ["34"] and out[0].monto == 0.0

    hs = [_h("La factura de FLOW está a nombre de Ramón", ["5"], 89516.0, regla="comprobantes"),
          _h("La factura de FLOW está a nombre de Ramón", ["5"], 89516.0, regla="comprobantes")]
    out = colapsar(hs)
    assert len(out) == 1 and out[0].monto == 89516.0   # no se duplica


def test_no_une_titulos_ni_severidades_distintas():
    hs = [_h("Factura de AGC emitida 5 días después del pago", ["17"], 620.0),
          _h("Factura de AGC emitida 9 días después del pago", ["18"], 620.0, severidad="ALTO")]
    assert len(colapsar(hs)) == 2


def test_junta_las_evidencias_de_gastos_distintos():
    hs = [_h("Factura de AGC emitida después del pago", ["17"], 620.0, evidencia="Factura 1 del 01-10"),
          _h("Factura de AGC emitida después del pago", ["18"], 620.0, evidencia="Factura 2 del 03-10")]
    out = colapsar(hs)
    assert len(out) == 1
    assert "Factura 1 del 01-10" in out[0].evidencia and "Factura 2 del 03-10" in out[0].evidencia


def test_idempotente():
    hs = [_h("T", ["1"], 10.0), _h("T", ["2"], 20.0)]
    una = colapsar(hs)
    assert colapsar(una) == una


def test_preserva_orden_y_lista_vacia():
    assert colapsar([]) == []
    hs = [_h("B", ["1"], 1.0), _h("A", ["2"], 2.0)]
    assert [h.titulo for h in colapsar(hs)] == ["B", "A"]
