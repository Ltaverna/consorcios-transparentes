"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChipSeveridad } from "@/components/severidad";
import { ejercicioDe } from "@/lib/ejercicio";
import { mensajeError, moneda } from "@/lib/formato";
import {
  api,
  type DeudoresResp,
  type GastoConsulta,
  type GrupoAgregado,
  type LiquidacionResumen,
  type ProveedorPerfil,
  type ProveedoresResp,
} from "@/lib/api";

const SEVERIDADES = ["CRÍTICO", "ALTO", "MEDIO", "BAJO"];

function porcentaje(v: number): string {
  return `${Math.round(v * 100)} %`;
}

function ChipEjercicio({
  activo,
  texto,
  onClick,
}: {
  activo: boolean;
  texto: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        "min-h-9 inline-flex items-center rounded-full px-3.5 text-sm border transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#123A5C]",
        activo ? "bg-[#123A5C] text-white border-[#123A5C]" : "bg-white border-borde-suave hover:border-[#123A5C]"
      )}
    >
      {texto}
    </button>
  );
}

function BarraPct({ pct, tono = "azul" }: { pct: number; tono?: "azul" | "rojo" }) {
  return (
    <div className="h-2 w-full rounded-full bg-[#E2E8F0]">
      <div
        className={cn("h-2 rounded-full", tono === "azul" ? "bg-[#123A5C]" : "bg-[#B42318]")}
        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
      />
    </div>
  );
}

// ---- lectura rápida

function LecturaRapida({
  proveedores,
  rubros,
  deudores,
  caja,
  cantidadPeriodos,
}: {
  proveedores: ProveedoresResp;
  rubros: GrupoAgregado[];
  deudores: DeudoresResp | null;
  caja: number | null;
  cantidadPeriodos: number;
}) {
  const total = proveedores.total_gasto;
  const topProv = proveedores.proveedores[0];
  const topRubro = rubros[0];
  const promedio = cantidadPeriodos > 0 ? total / cantidadPeriodos : 0;
  const mayorDeudor = deudores?.deudores[0];
  const lineas: string[] = [];
  lineas.push(
    `El ejercicio lleva ${cantidadPeriodos === 1 ? "1 mes analizado" : `${cantidadPeriodos} meses analizados`} y ${moneda(total)} de gasto${cantidadPeriodos > 0 ? ` (${moneda(promedio)} por mes)` : ""}.`
  );
  if (topRubro) {
    lineas.push(
      `El rubro mayor es ${topRubro.clave} con ${moneda(topRubro.total)} (${porcentaje(topRubro.total / total)} del gasto).`
    );
  }
  if (topProv) {
    lineas.push(
      `El proveedor mayor es ${topProv.proveedor} con ${moneda(topProv.total)} (${porcentaje(topProv.total / total)}), ${topProv.cantidad === 1 ? "1 gasto" : `${topProv.cantidad} gastos`}${topProv.efectivo > 0 ? ` y ${moneda(topProv.efectivo)} declarados en efectivo` : ""}.`
    );
  }
  if (deudores) {
    const meses = mayorDeudor?.meses_equivalentes;
    lineas.push(
      `La deuda abierta al ${deudores.periodo} es ${moneda(deudores.total)}${mayorDeudor ? `, concentrada en ${mayorDeudor.piso_depto} (${mayorDeudor.propietario})${meses !== null && meses !== undefined ? ` con ${meses.toLocaleString("es-AR", { maximumFractionDigits: 1 })} meses de expensa` : ""}` : ""}.`
    );
  }
  if (caja !== null && promedio > 0) {
    lineas.push(
      `Las disponibilidades cierran en ${moneda(caja)}: ${porcentaje(caja / promedio)} de lo que gasta el edificio en un mes.`
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Lectura rápida del ejercicio</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {lineas.map((l) => (
          <p key={l} className="text-sm">
            {l}
          </p>
        ))}
      </CardContent>
    </Card>
  );
}

// ---- gasto por rubro

function CardRubros({ rubros, total }: { rubros: GrupoAgregado[]; total: number }) {
  const ordenados = [...rubros].sort((a, b) => b.total - a.total);
  const top = ordenados.slice(0, 8);
  const resto = ordenados.slice(8).reduce((s, r) => s + r.total, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Gasto por rubro</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {top.length === 0 ? (
          <p className="text-sm text-tinta-suave">Sin datos.</p>
        ) : (
          top.map((r) => (
            <div key={r.clave} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span className="truncate">{r.clave}</span>
                <span className="shrink-0 tabular-nums text-tinta-suave">
                  {porcentaje(r.total / total)} · {moneda(r.total)}
                </span>
              </div>
              <BarraPct pct={(r.total / total) * 100} />
            </div>
          ))
        )}
        {resto > 0 && (
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className="text-tinta-suave">Resto de los rubros</span>
              <span className="tabular-nums text-tinta-suave">
                {porcentaje(resto / total)} · {moneda(resto)}
              </span>
            </div>
            <BarraPct pct={(resto / total) * 100} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---- proveedores del ejercicio

function FilaProveedor({
  p,
  total,
  rango,
}: {
  p: ProveedorPerfil;
  total: number;
  rango: { desde: string; hasta: string };
}) {
  const [abierto, setAbierto] = useState(false);
  const [gastos, setGastos] = useState<GastoConsulta[] | null>(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!abierto || gastos !== null) return;
    setCargando(true);
    api
      .consultarGastos({ proveedor: p.proveedor, periodo_desde: rango.desde, periodo_hasta: rango.hasta })
      .then((r) => setGastos(r.filas))
      .catch((err) => toast.error(mensajeError(err)))
      .finally(() => setCargando(false));
  }, [abierto, gastos, p.proveedor, rango.desde, rango.hasta]);

  const cuestiones = SEVERIDADES.filter((s) => (p.cuestiones[s] ?? 0) > 0);
  return (
    <>
      <tr
        role="button"
        tabIndex={0}
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setAbierto((v) => !v);
          }
        }}
        className={cn(
          "cursor-pointer border-b align-top hover:bg-black/5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#123A5C]",
          abierto && "bg-black/5"
        )}
      >
        <td className="py-1.5 pr-4">
          <span className="font-mono text-xs">{p.proveedor}</span>
          <span className="block text-xs text-tinta-suave">{p.categoria_top}</span>
        </td>
        <td className="py-1.5 pr-4 text-right tabular-nums">{p.cantidad}</td>
        <td className="py-1.5 pr-4 text-right tabular-nums font-semibold">{moneda(p.total)}</td>
        <td className="py-1.5 pr-4">
          <div className="flex flex-col gap-1">
            <span className="text-right text-xs text-tinta-suave tabular-nums">{porcentaje(p.total / total)}</span>
            <BarraPct pct={(p.total / total) * 100} />
          </div>
        </td>
        <td className="py-1.5 pr-4 text-right tabular-nums">
          {p.efectivo > 0 ? <span className="text-[#B42318]">{moneda(p.efectivo)}</span> : <span className="text-tinta-suave">—</span>}
        </td>
        <td className="py-1.5">
          {cuestiones.length === 0 ? (
            <span className="text-xs text-tinta-suave">—</span>
          ) : (
            <span className="flex flex-wrap items-center gap-1.5">
              {cuestiones.map((s) => (
                <span key={s} className="flex items-center gap-1">
                  <ChipSeveridad severidad={s} />
                  <span className="tabular-nums text-xs">{p.cuestiones[s]}</span>
                </span>
              ))}
            </span>
          )}
        </td>
      </tr>
      {abierto && (
        <tr className="border-b bg-black/5">
          <td colSpan={6} className="p-3">
            <div className="flex flex-col gap-3">
              <div>
                <p className="mb-1 text-xs uppercase tracking-wide text-tinta-suave">Cuestiones abiertas</p>
                {p.detalle_cuestiones.length === 0 ? (
                  <p className="text-sm text-tinta-suave">Sin cuestiones abiertas.</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {p.detalle_cuestiones.map((c) => (
                      <li key={c.id} className="flex items-center gap-2 text-sm">
                        <ChipSeveridad severidad={c.severidad} />
                        <a href={`/panel/hallazgos/${c.id}`} className="underline decoration-borde-suave underline-offset-2 hover:decoration-[#123A5C]">
                          {c.titulo}
                        </a>
                        <span className="text-xs text-tinta-suave">({c.estado})</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="mb-1 text-xs uppercase tracking-wide text-tinta-suave">Gastos del ejercicio</p>
                {cargando ? (
                  <Skeleton className="h-12 w-full" />
                ) : (
                  <ul className="flex flex-col gap-1">
                    {(gastos ?? []).map((g) => (
                      <li key={`${g.periodo}-${g.n}`} className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="truncate">
                          <span className="tabular-nums text-xs text-tinta-suave">{g.periodo}</span>{" "}
                          {g.concepto}
                        </span>
                        <span className="shrink-0 tabular-nums">{moneda(g.importe)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function CardProveedores({
  datos,
  rango,
}: {
  datos: ProveedoresResp;
  rango: { desde: string; hasta: string };
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Proveedores del ejercicio</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-tinta-suave tabular-nums">
          {datos.proveedores.length === 1 ? "1 proveedor" : `${datos.proveedores.length} proveedores`} · gasto total{" "}
          {moneda(datos.total_gasto)}
        </p>
        {datos.interno && datos.interno.total > 0 && (
          <p className="text-sm text-tinta-suave">
            Sueldos y movimientos internos del consorcio: {moneda(datos.interno.total)} en{" "}
            {datos.interno.cantidad === 1 ? "1 renglón" : `${datos.interno.cantidad} renglones`} — el consorcio
            mismo no es un proveedor y va aparte del ranking.
          </p>
        )}
        {datos.proveedores.length === 0 ? (
          <p className="text-sm text-tinta-suave">Sin datos.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-tinta-suave">
                  <th className="pb-2 pr-4 font-medium">Proveedor</th>
                  <th className="pb-2 pr-4 font-medium text-right">Gastos</th>
                  <th className="pb-2 pr-4 font-medium text-right">Pagado</th>
                  <th className="pb-2 pr-4 font-medium">Del gasto</th>
                  <th className="pb-2 pr-4 font-medium text-right">Efectivo</th>
                  <th className="pb-2 font-medium">Cuestiones abiertas</th>
                </tr>
              </thead>
              <tbody>
                {datos.proveedores.slice(0, 30).map((p) => (
                  <FilaProveedor key={p.proveedor} p={p} total={datos.total_gasto} rango={rango} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-tinta-suave">
          Hacé clic en una fila para ver sus cuestiones y sus gastos del ejercicio.
        </p>
      </CardContent>
    </Card>
  );
}

// ---- mayores deudores

function CardDeudores({ datos }: { datos: DeudoresResp }) {
  const top = datos.deudores[0];
  const concentrado = top && datos.total > 0 && top.deuda / datos.total >= 0.3;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mayores deudores</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-tinta-suave tabular-nums">
          Período {datos.periodo} · deuda total {moneda(datos.total)}
        </p>
        {datos.deudores.length === 0 ? (
          <p className="text-sm text-tinta-suave">Sin deuda registrada.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {datos.deudores.slice(0, 12).map((d) => (
              <div key={d.uf} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="truncate">
                    <span className="tabular-nums text-tinta-suave">{d.piso_depto}</span> {d.propietario}
                    {d.meses_equivalentes !== null && (
                      <span className="text-xs text-tinta-suave">
                        {" · "}
                        {d.meses_equivalentes.toLocaleString("es-AR", { maximumFractionDigits: 1 })} meses
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 tabular-nums">{moneda(d.deuda)}</span>
                </div>
                <BarraPct pct={datos.total > 0 ? (d.deuda / datos.total) * 100 : 0} />
              </div>
            ))}
          </div>
        )}
        {concentrado && top && (
          <p className="text-sm text-[#B42318]">
            {top.piso_depto} ({top.propietario}) concentra el {porcentaje(top.deuda / datos.total)} de toda la deuda.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ---- página

export default function PaginaEjercicio() {
  const [liquidaciones, setLiquidaciones] = useState<LiquidacionResumen[]>([]);
  const [ejercicio, setEjercicio] = useState<string>("");
  const [cargando, setCargando] = useState(true);
  const [proveedores, setProveedores] = useState<ProveedoresResp | null>(null);
  const [rubros, setRubros] = useState<GrupoAgregado[]>([]);
  const [deudores, setDeudores] = useState<DeudoresResp | null>(null);
  const [caja, setCaja] = useState<number | null>(null);

  useEffect(() => {
    api
      .listarLiquidaciones()
      .then((l) => {
        setLiquidaciones(l);
        const procesadas = l.filter((x) => x.estado === "procesada" || x.estado === "publicada");
        const enCurso = ejercicioDe(procesadas[0]?.periodo ?? "");
        if (enCurso) setEjercicio(enCurso);
      })
      .catch((err) => toast.error(mensajeError(err)));
  }, []);

  const rango = useMemo(() => {
    if (!ejercicio) return null;
    const [ini, fin] = ejercicio.split("-");
    const del = liquidaciones
      .map((l) => l.periodo)
      .filter((p) => p >= `${ini}-10` && p <= `${fin}-09`)
      .sort();
    if (del.length === 0) return null;
    return { desde: del[0], hasta: del[del.length - 1], periodos: del };
  }, [ejercicio, liquidaciones]);

  const pedidoRef = useRef(0);
  const cargar = useCallback(async () => {
    if (!rango) return;
    const mio = ++pedidoRef.current;
    setCargando(true);
    try {
      const [prov, rub, deu] = await Promise.all([
        api.perfilesProveedores(rango.desde, rango.hasta),
        api.agregados("categoria", { periodo_desde: rango.desde, periodo_hasta: rango.hasta }),
        api.deudoresConsulta(rango.hasta),
      ]);
      if (pedidoRef.current !== mio) return;
      setProveedores(prov);
      setRubros(rub.grupos);
      setDeudores(deu);
      const ultima = liquidaciones.find((l) => l.periodo === rango.hasta);
      if (ultima) {
        const det = await api.detalleLiquidacion(ultima.id);
        if (pedidoRef.current !== mio) return;
        setCaja(det.estado_financiero?.saldo_cierre ?? null);
      }
    } catch (err) {
      if (pedidoRef.current !== mio) return;
      toast.error(mensajeError(err));
    } finally {
      if (pedidoRef.current === mio) setCargando(false);
    }
  }, [rango, liquidaciones]);

  useEffect(() => {
    if (!rango) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- patrón de carga establecido; ver plan Task 12
    cargar();
  }, [rango, cargar]);

  const ejercicios = useMemo(
    () =>
      Array.from(
        new Set(
          liquidaciones
            .filter((l) => l.estado === "procesada" || l.estado === "publicada")
            .map((l) => ejercicioDe(l.periodo))
        )
      )
        .filter(Boolean)
        .sort()
        .reverse(),
    [liquidaciones]
  );

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-titulos text-xl font-bold">Ejercicio {ejercicio}</h1>

      {ejercicios.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {ejercicios.map((e) => (
            <ChipEjercicio
              key={e}
              activo={ejercicio === e}
              texto={e === ejercicios[0] ? `${e} · en curso` : e}
              onClick={() => setEjercicio(e)}
            />
          ))}
        </div>
      )}

      {cargando || !rango || !proveedores ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : (
        <>
          <LecturaRapida
            proveedores={proveedores}
            rubros={rubros}
            deudores={deudores}
            caja={caja}
            cantidadPeriodos={rango.periodos.length}
          />
          <CardRubros rubros={rubros} total={proveedores.total_gasto} />
          <CardProveedores datos={proveedores} rango={{ desde: rango.desde, hasta: rango.hasta }} />
          {deudores && <CardDeudores datos={deudores} />}
        </>
      )}
    </div>
  );
}
