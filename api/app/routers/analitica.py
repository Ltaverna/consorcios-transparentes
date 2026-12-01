from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ct.model import ejercicio_de

from .. import analitica, models, security
from ..db import get_db

router = APIRouter(prefix="/analitica", tags=["analitica"])
ROLES = ("auditor", "consejo", "moderador", "propietario")


@router.get("/indice")
def indice(desde: str = "", hasta: str = "", ejercicio: str = "",
           db: Session = Depends(get_db),
           s: dict = Depends(security.requiere(*ROLES))):
    if ejercicio:
        # el ejercicio va de octubre a septiembre ('2026-2027' → 2026-10 … 2027-09)
        try:
            ini, fin = ejercicio.split("-")
            desde, hasta = f"{ini}-10", f"{fin}-09"
        except ValueError:
            raise HTTPException(422, "El ejercicio debe ser AAAA-AAAA, por ejemplo 2026-2027")
    elif not (desde or hasta):
        # sin rango explícito: el ejercicio del período más reciente (el en curso)
        ultima = (db.query(models.Liquidacion.periodo)
                    .filter(models.Liquidacion.estado.in_(("procesada", "publicada")))
                    .order_by(models.Liquidacion.periodo.desc()).first())
        if ultima:
            ini, fin = ejercicio_de(ultima[0]).split("-")
            desde, hasta = f"{ini}-10", f"{fin}-09"
    return analitica.metricas(db, desde, hasta, solo_publicado=s["rol"] == "propietario")


@router.get("/gastos")
def gastos(periodo: str, estado: str = "", db: Session = Depends(get_db),
           s: dict = Depends(security.requiere(*ROLES))):
    if estado and estado not in analitica.ESTADOS_GASTO:
        raise HTTPException(422, "Estado inválido; válidos: " + ", ".join(analitica.ESTADOS_GASTO))
    solo_pub = s["rol"] == "propietario"
    estados_liq = ("publicada",) if solo_pub else ("procesada", "publicada")
    liq = (db.query(models.Liquidacion).filter_by(periodo=periodo)
             .filter(models.Liquidacion.estado.in_(estados_liq)).first())
    if not liq:
        raise HTTPException(404, "No hay liquidación de ese período")
    filas, _hs, _abiertos = analitica.evaluar_liquidacion(db, liq, solo_pub)
    out = []
    for g, est, halls, dd in filas:
        if estado and est != estado:
            continue
        out.append({"n": g.n, "proveedor": g.proveedor, "categoria": g.categoria,
                    "concepto": g.concepto[:160], "importe": g.importe, "estado": est,
                    "hallazgos": [{"id": h.id, "severidad": h.severidad, "estado": h.estado,
                                   "titulo": h.titulo} for h in halls],
                    "documentos": [{"id": d.id, "tipo": d.tipo,
                                    "archivo": d.archivo_key.rsplit("/", 1)[-1]} for d in dd]})
    return {"periodo": periodo, "gastos": out}
