"""IPC mensual (INDEC, variación mensual nacional) para contrastar aumentos contra la inflación.

MANTENER AL DÍA: agregar cada mes nuevo cuando el INDEC lo publica (mediados del mes siguiente).
Valores en fracción (0.025 = 2,5 %). Fuente: INDEC / compilaciones públicas.
"""
from __future__ import annotations
import re
from typing import Optional

# "AAAA-MM" -> variación mensual (fracción).
IPC_MENSUAL: dict[str, float] = {
    "2025-11": 0.025, "2025-12": 0.028,
    "2026-01": 0.029, "2026-02": 0.029, "2026-03": 0.034, "2026-04": 0.026,
    "2026-05": 0.021, "2026-06": 0.019, "2026-07": 0.021, "2026-08": 0.017,
    "2026-09": 0.019, "2026-10": 0.0217,
    # 2026-11: pendiente de publicación al 12/2026
}

_MESES = {
    "enero": 1, "febrero": 2, "marzo": 3, "abril": 4, "mayo": 5, "junio": 6,
    "julio": 7, "agosto": 8, "septiembre": 9, "setiembre": 9, "octubre": 10,
    "noviembre": 11, "diciembre": 12,
}


def a_aaaamm(periodo: str) -> Optional[str]:
    """'Noviembre 2026' -> '2026-11'. '2026-11' se devuelve igual. None si no se entiende."""
    p = (periodo or "").strip().lower()
    if re.fullmatch(r"\d{4}-\d{2}", p):
        return p
    m = re.match(r"([a-záéíóúñ]+)\s+(\d{4})", p)
    if m and m.group(1) in _MESES:
        return f"{int(m.group(2)):04d}-{_MESES[m.group(1)]:02d}"
    return None


def _siguiente(aaaamm: str) -> str:
    y, mo = int(aaaamm[:4]), int(aaaamm[5:7])
    mo += 1
    if mo == 13:
        y, mo = y + 1, 1
    return f"{y:04d}-{mo:02d}"


def acumulado(desde_excl: str, hasta_incl: str) -> tuple[float, list[str]]:
    """IPC acumulado (fracción) sobre los meses del rango (desde_excl, hasta_incl].
    Devuelve (acumulado, meses_faltantes): si faltan meses en la tabla, el acumulado es
    solo sobre los presentes y se listan los que faltan."""
    factor = 1.0
    faltan: list[str] = []
    m = _siguiente(desde_excl)
    while m <= hasta_incl:
        if m in IPC_MENSUAL:
            factor *= 1 + IPC_MENSUAL[m]
        else:
            faltan.append(m)
        m = _siguiente(m)
    return factor - 1, faltan


def ultimo_mes() -> Optional[str]:
    return max(IPC_MENSUAL) if IPC_MENSUAL else None


def mensual(aaaamm: str) -> Optional[float]:
    return IPC_MENSUAL.get(aaaamm)
