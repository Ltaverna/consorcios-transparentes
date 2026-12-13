"""Pruebas del cruce de comprobantes.

Las pruebas con documentos reales corren solo si existe la carpeta local del piloto (datos privados, fuera del repo).
"""
import os
from datetime import date

import pytest

from ct.comprobantes import cuit_valido, nombre_vinculado, cargar_manifiesto_redconar, cruzar
from ct.redconar import parse_text

FIX = os.path.join(os.path.dirname(__file__), "fixtures")
CARPETA = os.path.join(os.environ.get("CT_PRIVADO", os.path.expanduser("~/consorcio-transparente-privado")), "Comprobantes Rivadavia 2069")
MANIFEST = os.path.join(CARPETA, "manifest.json")


def test_cuit_valido():
    assert cuit_valido("33600391459")      # consorcio
    assert cuit_valido("27178395691")      # persona física
    assert cuit_valido("30712121749")
    assert not cuit_valido("23000000000")  # relleno de una factura de servicios
    assert not cuit_valido("33600391450")  # dígito verificador incorrecto


def test_nombre_vinculado_tolera_ortografia():
    nombres = {"Gonzales Ramon": "empleado", "ACOSTA ROSANA": "propietario de 13-B"}
    assert nombre_vinculado("RAMON GONZALEZ\nRIVADAVIA AV. 2069 1 D", nombres) == ("Gonzales Ramon", "empleado")
    assert nombre_vinculado("Razón social: Hermelinda Rosana Acosta", nombres)[1] == "propietario de 13-B"
    assert nombre_vinculado("CONSORCIO DE PROPIETARIOS AV RIVADAVIA 2067 69 71", nombres) is None


@pytest.mark.skipif(not (os.path.isdir(CARPETA) and os.path.exists(MANIFEST)), reason="documentos del piloto no disponibles")
def test_cruce_agosto_2026_detecta_los_casos_conocidos():
    liq = parse_text(open(os.path.join(FIX, "redconar_202608.txt"), encoding="utf-8").read())
    items = cargar_manifiesto_redconar(MANIFEST, CARPETA, mes="2026-08")
    docs, hs = cruzar(liq, items)
    assert len(docs) >= 80
    titulos = " | ".join(h.titulo for h in hs)
    assert "SACZEWICZYK" in titulos and "Acosta" in titulos           # pago a la propietaria
    assert "LEV RENTAL" in titulos                                     # factura a nombre de la propietaria
    assert "Gonzales Ramon (empleado)" in titulos                     # Flow a nombre del encargado
    assert "MATHIL" in titulos                                         # pagado a otra empresa
    assert "1.350.000" in titulos and "Devolución" in titulos          # error de pago y devolución
    assert any("anterior a la factura" in h.titulo for h in hs)        # Peñaloza
    # sin falsos positivos conocidos
    assert not any("EDESUR" in h.titulo and "tercero" in h.titulo for h in hs)
    assert not any("METROGAS" in h.titulo and "tercero" in h.titulo for h in hs)
    crit = [h for h in hs if h.severidad == "CRÍTICO"]
    assert 5 <= len(crit) <= 9


@pytest.mark.skipif(not (os.path.isdir(CARPETA) and os.path.exists(MANIFEST)), reason="documentos del piloto no disponibles")
def test_factura_y_pago_a_la_misma_persona_se_informan_juntos():
    """FLOW (factura a nombre de Ramón + pago a su cuenta) y LEV (factura a nombre de Acosta +
    pago a su cuenta) son UN hecho cada uno, no dos críticos: se consolidan en el hallazgo de
    la factura y NO aparece además un "pago a tercero que no es el emisor" para la misma
    persona. Saczewiczyk, en cambio (pago a Acosta sin factura a su nombre), sigue informándose
    como pago a tercero."""
    liq = parse_text(open(os.path.join(FIX, "redconar_202608.txt"), encoding="utf-8").read())
    items = cargar_manifiesto_redconar(MANIFEST, CARPETA, mes="2026-08")
    docs, hs = cruzar(liq, items)
    # FLOW: un solo crítico, que menciona factura a nombre del empleado Y el pago a su cuenta
    flow = [h for h in hs if "FLOW" in h.titulo and h.severidad == "CRÍTICO"]
    assert len(flow) == 1
    assert "Gonzales Ramon (empleado)" in flow[0].titulo and "a su cuenta" in flow[0].titulo
    assert not any("FLOW" in h.titulo and "que no es el emisor" in h.titulo for h in hs)
    # LEV: ídem con la propietaria
    assert any("LEV RENTAL" in h.titulo and "a su cuenta" in h.titulo for h in hs)
    assert not any("LEV RENTAL" in h.titulo and "que no es el emisor" in h.titulo for h in hs)
    # Saczewiczyk: no hay factura a su nombre → sigue como pago a tercero
    assert any("SACZEWICZYK" in h.titulo and "que no es el emisor" in h.titulo for h in hs)


@pytest.mark.skipif(not (os.path.isdir(CARPETA) and os.path.exists(MANIFEST)), reason="documentos del piloto no disponibles")
def test_cruce_julio_2026_efectivo_y_terceros():
    liq = parse_text(open(os.path.join(FIX, "redconar_202607.txt"), encoding="utf-8").read())
    items = cargar_manifiesto_redconar(MANIFEST, CARPETA, mes="2026-07")
    docs, hs = cruzar(liq, items)
    t = " | ".join(h.titulo for h in hs)
    assert "C.S.I" in t and "efectivo" in t
    assert "LOPEZ RAMIREZ" in t
    assert not any("SOLVER" in h.titulo or "DESTAPACIONES" in h.titulo for h in hs if "tercero" in h.titulo or "emisor" in h.titulo)


@pytest.mark.skipif(not (os.path.isdir(CARPETA) and os.path.exists(MANIFEST)), reason="documentos del piloto no disponibles")
def test_cruce_noviembre_2026_sin_falsos_conocidos():
    """Noviembre 2026: el listado del Galicia ya no es un "pago" de $11,4M (era el saldo
    de la cuenta), el sueldo respaldado por la transferencia de haberes agrupada ya no
    pide comprobante, y los CRÍTICOS reales siguen."""
    from ct.comprobantes import cargar_manifiesto_redconar as _cargar
    liq = parse_text(open(os.path.join(FIX, "redconar_202611.txt"), encoding="utf-8").read())
    items = _cargar(MANIFEST, CARPETA, mes="2026-11")
    docs, hs = cruzar(liq, items)
    t = " | ".join(h.titulo for h in hs)
    assert "11.450.064" not in t and "11.450.063" not in t        # falso del listado bancario
    assert "por $2.194.878 no está respaldada" not in t           # falso del sueldo (haberes del mes)
    assert "Transferencia por $300.000" not in t                  # pasó a MEDIO de haberes
    assert any("Sueldo liquidado en $214.575" in h.titulo for h in hs)
    assert any(h.severidad == "CRÍTICO" and "CROCAMO" in h.titulo for h in hs)
    assert any(h.severidad == "CRÍTICO" and "Barrios Martinez" in h.titulo for h in hs)
    # FLOW: factura a nombre de Ramón + pago a su cuenta, consolidado en un solo crítico
    assert any(h.severidad == "CRÍTICO" and "FLOW" in h.titulo
               and "Gonzales Ramon (empleado)" in h.titulo and "a su cuenta" in h.titulo for h in hs)
    # el sueldo de Miguel: neto liquidado $2.194.878, transferido $1.744.877
    assert any("diferencia de $450.001" in h.titulo for h in hs)


@pytest.mark.skipif(not (os.path.isdir(CARPETA) and os.path.exists(MANIFEST)), reason="documentos del piloto no disponibles")
def test_cruce_marzo_2026_sin_falsos_de_pago_agrupado():
    """Marzo 2026: el VEP de ARCA paga la DJ + el SIRE IVA ($2.152.813,46 exacto), y la
    transferencia de $244.500 paga las tres facturas de extinguidores y la de $141.800
    las dos de Montastruc: ninguno es un pago de más."""
    from ct.comprobantes import cargar_manifiesto_redconar as _cargar
    liq = parse_text(open(os.path.join(FIX, "redconar_202603.txt"), encoding="utf-8").read())
    items = _cargar(MANIFEST, CARPETA, mes="2026-03")
    docs, hs = cruzar(liq, items)
    assert not any("Se pagó de más" in (h.evidencia or "") for h in hs)
