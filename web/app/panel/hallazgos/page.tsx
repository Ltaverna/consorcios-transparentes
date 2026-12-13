"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ChipToggle } from "@/components/chip-toggle";
import { ListaHallazgos } from "@/components/hallazgos/lista";
import { DrawerHallazgo } from "@/components/hallazgos/drawer";
import { cn } from "@/lib/utils";
import { mensajeError, moneda } from "@/lib/formato";
import { ejercicioDe } from "@/lib/ejercicio";
import {
  api,
  type HallazgoResumen,
  type LiquidacionResumen,
} from "@/lib/api";

const SEVERIDADES = ["CRÍTICO", "ALTO", "MEDIO", "BAJO"];
const ESTADOS = ["pendiente", "preguntado", "respondido", "descartado", "cerrado"];

const PESO_SEVERIDAD: Record<string, number> = { "CRÍTICO": 0, ALTO: 1, MEDIO: 2, BAJO: 3 };

type Orden = "severidad" | "monto" | "fecha";
const ORDENES: { valor: Orden; texto: string }[] = [
  { valor: "severidad", texto: "Severidad" },
  { valor: "monto", texto: "Monto" },
  { valor: "fecha", texto: "Fecha" },
];

const CLASE_SELECT =
  "min-h-9 rounded-lg border border-borde-suave bg-superficie px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-institucional";

function comparador(orden: Orden) {
  return (a: HallazgoResumen, b: HallazgoResumen): number => {
    if (orden === "monto") return b.monto - a.monto || b.id - a.id;
    if (orden === "fecha") return b.periodo.localeCompare(a.periodo) || b.id - a.id;
    const pesoA = PESO_SEVERIDAD[a.severidad] ?? 99;
    const pesoB = PESO_SEVERIDAD[b.severidad] ?? 99;
    return pesoA - pesoB || b.monto - a.monto || b.id - a.id;
  };
}

function hallazgos(n: number): string {
  return n === 1 ? "1 hallazgo" : `${n} hallazgos`;
}

function GrupoFiltro({
  etiqueta,
  opciones,
  valores,
  alCambiar,
  textoDe,
}: {
  etiqueta: string;
  opciones: string[];
  valores: string[];
  alCambiar: (v: string[]) => void;
  textoDe?: (op: string) => string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs uppercase tracking-wide text-tinta-suave">{etiqueta}</span>
      <div className="flex flex-wrap gap-2">
        {opciones.map((op) => {
          const activo = valores.includes(op);
          return (
            <ChipToggle
              key={op}
              activo={activo}
              onClick={() => alCambiar(activo ? valores.filter((v) => v !== op) : [...valores, op])}
            >
              {textoDe ? textoDe(op) : op}
            </ChipToggle>
          );
        })}
      </div>
    </div>
  );
}

/** Una estadística dentro de la tira (sin tarjeta propia; divisores separan). */
function Stat({
  etiqueta,
  valor,
  tono = "normal",
}: {
  etiqueta: string;
  valor: string;
  tono?: "normal" | "critico" | "exito";
}) {
  const color = tono === "critico" ? "text-critico" : tono === "exito" ? "text-exito" : "text-tinta";
  return (
    <div className="px-4 py-3 sm:px-5 sm:py-4">
      <div className="text-[11px] uppercase tracking-[0.12em] text-tinta-suave">{etiqueta}</div>
      <div className={cn("font-titulos text-3xl font-semibold tabular-nums leading-tight", color)}>
        {valor}
      </div>
    </div>
  );
}

function ContenidoHallazgos() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [filas, setFilas] = useState<HallazgoResumen[]>([]);
  const [liquidaciones, setLiquidaciones] = useState<LiquidacionResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [abiertoId, setAbiertoId] = useState<number | null>(null);

  // Filtros multi-selección, restaurados desde la URL al montar.
  const [severidades, setSeveridades] = useState<string[]>(() => searchParams.getAll("severidad"));
  const [estados, setEstados] = useState<string[]>(() => searchParams.getAll("estado"));
  const [ejerciciosElegidos, setEjerciciosElegidos] = useState<string[]>(() => searchParams.getAll("ejercicio"));
  const [periodosElegidos, setPeriodosElegidos] = useState<string[]>(() => searchParams.getAll("periodo"));
  const [reglasElegidas, setReglasElegidas] = useState<string[]>(() => searchParams.getAll("regla"));
  const [busqueda, setBusqueda] = useState(() => searchParams.get("q") ?? "");
  const [orden, setOrden] = useState<Orden>(() => {
    const o = searchParams.get("orden");
    return o === "monto" || o === "fecha" ? o : "severidad";
  });
  // Filtros secundarios (Período, Regla) colapsados por defecto; abiertos si ya venían activos.
  const [mostrarMas, setMostrarMas] = useState(
    () => searchParams.getAll("periodo").length > 0 || searchParams.getAll("regla").length > 0
  );

  // Al abrir sin filtros, la pantalla se ajusta al ejercicio en curso; lo anterior es
  // historial aprobado en asamblea (queda archivado, consultable eligiéndolo).
  const defaultEjercicioAplicado = useRef(false);
  const huboFiltroInicial = useRef(
    searchParams.getAll("ejercicio").length > 0 ||
      searchParams.getAll("severidad").length > 0 ||
      searchParams.getAll("estado").length > 0 ||
      searchParams.getAll("periodo").length > 0 ||
      searchParams.getAll("regla").length > 0 ||
      !!searchParams.get("q")
  );

  // Selección para operaciones en lote.
  const [seleccionados, setSeleccionados] = useState<Set<number>>(new Set());
  const [estadoLote, setEstadoLote] = useState("preguntado");
  const [accionLote, setAccionLote] = useState<"estado" | "publicar" | null>(null);
  const [ejecutandoLote, setEjecutandoLote] = useState(false);

  // La carga trae todo sin filtros: los KPIs son globales y el filtrado es en memoria.
  const pedidoRef = useRef(0);
  const cargar = useCallback(async () => {
    const mio = ++pedidoRef.current;
    setCargando(true);
    setError(null);
    try {
      const res = await api.listarHallazgos();
      if (pedidoRef.current !== mio) return;
      setFilas(res);
    } catch (err) {
      if (pedidoRef.current !== mio) return;
      const mensaje = mensajeError(err);
      toast.error(mensaje);
      setError(mensaje);
    } finally {
      if (pedidoRef.current === mio) setCargando(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- patrón de carga establecido; ver plan Task 12
    cargar();
  }, [cargar]);

  useEffect(() => {
    api
      .listarLiquidaciones()
      .then(setLiquidaciones)
      .catch((err) => toast.error(mensajeError(err)));
  }, []);

  // Los filtros viven en la URL: sobreviven a navegar al detalle y volver.
  // La escritura se debouncea (~300 ms) para no reescribir la URL tecla a tecla
  // mientras se busca; el filtrado en memoria sigue siendo inmediato.
  useEffect(() => {
    const temporizador = setTimeout(() => {
      const p = new URLSearchParams();
      for (const v of severidades) p.append("severidad", v);
      for (const v of estados) p.append("estado", v);
      for (const v of ejerciciosElegidos) p.append("ejercicio", v);
      for (const v of periodosElegidos) p.append("periodo", v);
      for (const v of reglasElegidas) p.append("regla", v);
      if (busqueda) p.set("q", busqueda);
      if (orden !== "severidad") p.set("orden", orden);
      const qs = p.toString();
      if (qs !== searchParams.toString()) {
        router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
      }
    }, 300);
    return () => clearTimeout(temporizador);
  }, [severidades, estados, ejerciciosElegidos, periodosElegidos, reglasElegidas, busqueda, orden, pathname, router, searchParams]);

  // Cambiar filtros o búsqueda limpia la selección de lote: evita operar sobre
  // filas seleccionadas que ya no se ven.
  const firmaFiltros = JSON.stringify([severidades, estados, ejerciciosElegidos, periodosElegidos, reglasElegidas, busqueda]);
  const firmaRef = useRef(firmaFiltros);
  useEffect(() => {
    if (firmaRef.current === firmaFiltros) return;
    firmaRef.current = firmaFiltros;
    if (seleccionados.size > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacción puntual a un cambio de filtros, guardada por firma
      setSeleccionados(new Set());
      setAccionLote(null);
      toast.info("Selección limpiada al cambiar los filtros");
    }
  }, [firmaFiltros, seleccionados]);

  const periodos = Array.from(new Set(liquidaciones.map((l) => l.periodo))).sort().reverse();
  // Ejercicios (octubre → septiembre), el en curso primero y marcado en el chip.
  const ejercicios = Array.from(new Set(periodos.map(ejercicioDe))).filter(Boolean).sort().reverse();
  const reglas = useMemo(
    () => Array.from(new Set(filas.map((f) => f.regla))).sort(),
    [filas]
  );

  // El ejercicio en curso es el primero (orden descendente). Al abrir sin filtros,
  // se selecciona solo una vez, cuando ya cargaron los ejercicios.
  const ejercicioActual = ejercicios[0];
  useEffect(() => {
    if (defaultEjercicioAplicado.current || !ejercicioActual) return;
    defaultEjercicioAplicado.current = true;
    if (!huboFiltroInicial.current) {
      setEjerciciosElegidos([ejercicioActual]);
    }
  }, [ejercicioActual]);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const lista = filas.filter(
      (f) =>
        (severidades.length === 0 || severidades.includes(f.severidad)) &&
        (estados.length === 0 || estados.includes(f.estado)) &&
        (ejerciciosElegidos.length === 0 || ejerciciosElegidos.includes(ejercicioDe(f.periodo))) &&
        (periodosElegidos.length === 0 || periodosElegidos.includes(f.periodo)) &&
        (reglasElegidas.length === 0 || reglasElegidas.includes(f.regla)) &&
        (q === "" || f.titulo.toLowerCase().includes(q) || f.regla.toLowerCase().includes(q))
    );
    return lista.sort(comparador(orden));
  }, [filas, severidades, estados, ejerciciosElegidos, periodosElegidos, reglasElegidas, busqueda, orden]);

  const totalFiltrado = filtradas.reduce((suma, f) => suma + f.monto, 0);

  // KPIs sobre el ejercicio elegido (el contexto temporal que se mira); el resto de los
  // filtros no los mueve: dentro del contexto significan siempre lo mismo.
  const baseKpis = useMemo(
    () => (ejerciciosElegidos.length === 0
      ? filas
      : filas.filter((f) => ejerciciosElegidos.includes(ejercicioDe(f.periodo)))),
    [filas, ejerciciosElegidos]
  );
  const criticos = baseKpis.filter((f) => f.severidad === "CRÍTICO").length;
  const pendientes = baseKpis.filter((f) => f.estado === "pendiente").length;
  const publicados = baseKpis.filter((f) => f.publicado).length;

  // Tras un triage en el drawer: la fila se actualiza en memoria y la recarga
  // corre en segundo plano (la lista nunca se desmonta ni pierde el scroll).
  // router.refresh() revalida el layout del panel: el badge de pendientes de
  // la sidebar se recalcula en el servidor.
  const alCambiarDrawer = useCallback(
    (actualizado?: HallazgoResumen) => {
      if (actualizado) {
        setFilas((previas) =>
          previas.map((f) =>
            f.id === actualizado.id
              ? { ...f, estado: actualizado.estado, publicado: actualizado.publicado }
              : f
          )
        );
      }
      cargar();
      router.refresh();
    },
    [cargar, router]
  );

  function alSeleccionar(id: number, marcado: boolean) {
    setSeleccionados((previos) => {
      const siguientes = new Set(previos);
      if (marcado) siguientes.add(id);
      else siguientes.delete(id);
      return siguientes;
    });
  }

  async function ejecutarLote() {
    if (!accionLote) return;
    const ids = Array.from(seleccionados);
    setEjecutandoLote(true);
    const fallidos: number[] = [];
    for (const id of ids) {
      try {
        if (accionLote === "estado") await api.cambiarEstado(id, estadoLote, "");
        else await api.publicarHallazgo(id, true);
      } catch {
        fallidos.push(id);
      }
    }
    setEjecutandoLote(false);
    setAccionLote(null);
    if (fallidos.length === 0) {
      toast.success(
        accionLote === "estado"
          ? `Se cambiaron ${hallazgos(ids.length)} a ${estadoLote}`
          : `Se marcaron ${hallazgos(ids.length)} para publicar`,
        { description: "Si el informe del período ya estaba publicado, volvé a publicarlo para que refleje este cambio." }
      );
      setSeleccionados(new Set());
    } else {
      toast.error(`${fallidos.length} de ${ids.length} fallaron; quedan seleccionados para reintentar`);
      setSeleccionados(new Set(fallidos));
    }
    cargar();
    router.refresh(); // el badge de pendientes de la sidebar se recalcula en el servidor
  }

  const primeraCarga = filas.length === 0 && cargando;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h1 className="font-titulos text-2xl font-semibold tracking-tight">Hallazgos</h1>
        {ejerciciosElegidos.length > 0 && (
          <span className="text-sm text-tinta-suave">Ejercicio {ejerciciosElegidos.join(", ")}</span>
        )}
      </div>

      <div className="grid grid-cols-1 divide-y divide-borde-suave overflow-hidden rounded-xl border border-borde-suave bg-superficie sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
        <Stat etiqueta="Críticos" valor={String(criticos)} tono={criticos > 0 ? "critico" : "normal"} />
        <Stat etiqueta="Pendientes" valor={String(pendientes)} />
        <Stat etiqueta="Publicados" valor={String(publicados)} tono="exito" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Buscar por título o regla"
          placeholder="Buscar por título o regla…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className={cn(CLASE_SELECT, "flex-1 min-w-48")}
        />
        <label className="flex items-center gap-2 text-sm text-tinta-suave">
          Ordenar por
          <select
            value={orden}
            onChange={(e) => setOrden(e.target.value as Orden)}
            className={cn(CLASE_SELECT, "text-tinta")}
          >
            {ORDENES.map((o) => (
              <option key={o.valor} value={o.valor}>{o.texto}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-4">
        {ejercicios.length > 0 && (
          <GrupoFiltro
            etiqueta="Ejercicio"
            opciones={ejercicios}
            valores={ejerciciosElegidos}
            alCambiar={setEjerciciosElegidos}
            textoDe={(e) => (e === ejercicios[0] ? `${e} · en curso` : e)}
          />
        )}
        <GrupoFiltro etiqueta="Severidad" opciones={SEVERIDADES} valores={severidades} alCambiar={setSeveridades} />
        <GrupoFiltro etiqueta="Estado" opciones={ESTADOS} valores={estados} alCambiar={setEstados} />
        {(periodos.length > 0 || reglas.length > 0) && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-transparent select-none" aria-hidden>
              Más
            </span>
            <button
              type="button"
              aria-expanded={mostrarMas}
              onClick={() => setMostrarMas((v) => !v)}
              className="min-h-9 inline-flex items-center gap-2 rounded-full border border-borde-suave bg-superficie px-3.5 text-sm text-tinta transition-colors cursor-pointer outline-none hover:border-institucional focus-visible:ring-2 focus-visible:ring-institucional"
            >
              {mostrarMas ? "Menos filtros" : "Más filtros"}
              {periodosElegidos.length + reglasElegidas.length > 0 && (
                <span className="rounded-full bg-institucional px-1.5 py-0.5 text-xs text-white tabular-nums">
                  {periodosElegidos.length + reglasElegidas.length}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {mostrarMas && (periodos.length > 0 || reglas.length > 0) && (
        <div className="flex flex-wrap gap-x-6 gap-y-4 rounded-xl border border-borde-suave bg-superficie p-4">
          {periodos.length > 0 && (
            <GrupoFiltro etiqueta="Período" opciones={periodos} valores={periodosElegidos} alCambiar={setPeriodosElegidos} />
          )}
          {reglas.length > 0 && (
            <GrupoFiltro etiqueta="Regla" opciones={reglas} valores={reglasElegidas} alCambiar={setReglasElegidas} />
          )}
        </div>
      )}

      {seleccionados.size > 0 && (
        <div
          role="toolbar"
          aria-label="Acciones en lote"
          className="sticky top-14 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-institucional bg-superficie p-3 shadow-sm md:top-2"
        >
          <span className="text-sm font-semibold">
            {seleccionados.size === 1 ? "1 seleccionado" : `${seleccionados.size} seleccionados`}
          </span>
          <label className="flex items-center gap-2 text-sm text-tinta-suave">
            Nuevo estado
            <select
              value={estadoLote}
              onChange={(e) => setEstadoLote(e.target.value)}
              className={cn(CLASE_SELECT, "text-tinta")}
            >
              {ESTADOS.map((e) => (
                <option key={e} value={e}>{e}</option>
              ))}
            </select>
          </label>
          <Button type="button" size="sm" variant="outline" onClick={() => setAccionLote("estado")}>
            Cambiar estado
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setAccionLote("publicar")}>
            Publicar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSeleccionados(new Set());
              setAccionLote(null);
            }}
          >
            Quitar selección
          </Button>
          {accionLote && (
            <div className="flex w-full flex-wrap items-center gap-2 border-t border-borde-suave pt-2">
              <p className="text-sm">
                {accionLote === "estado" ? (
                  <>Cambiar {hallazgos(seleccionados.size)} a <strong>{estadoLote}</strong></>
                ) : (
                  <>Publicar {hallazgos(seleccionados.size)} en el informe</>
                )}
              </p>
              <Button type="button" size="sm" onClick={ejecutarLote} disabled={ejecutandoLote}>
                {ejecutandoLote ? "Aplicando…" : "Confirmar"}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setAccionLote(null)} disabled={ejecutandoLote}>
                Cancelar
              </Button>
            </div>
          )}
        </div>
      )}

      {!primeraCarga && !error && (
        <p className="text-sm text-tinta-suave">
          {filtradas.length === filas.length
            ? `${hallazgos(filas.length)} · ${moneda(totalFiltrado)}`
            : `Mostrando ${filtradas.length} de ${hallazgos(filas.length)} · ${moneda(totalFiltrado)}`}
        </p>
      )}

      {primeraCarga ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : error && filas.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-borde-suave bg-superficie py-10 text-center">
          <p className="text-tinta-suave">{error}</p>
          <Button variant="outline" onClick={cargar}>
            Reintentar
          </Button>
        </div>
      ) : (
        <ListaHallazgos
          filas={filtradas}
          alAbrir={setAbiertoId}
          seleccionados={seleccionados}
          alSeleccionar={alSeleccionar}
        />
      )}

      <DrawerHallazgo
        id={abiertoId}
        alCerrar={() => setAbiertoId(null)}
        alCambiar={alCambiarDrawer}
      />
    </div>
  );
}

export default function HallazgosPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      }
    >
      <ContenidoHallazgos />
    </Suspense>
  );
}
