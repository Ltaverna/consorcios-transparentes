"use client";

import { ChipSeveridad } from "@/components/severidad";
import { ChipEstado } from "@/components/estado-hallazgo";
import { moneda } from "@/lib/formato";
import type { HallazgoResumen } from "@/lib/api";

/**
 * Lista de hallazgos como una sola superficie con filas divididas (no una tarjeta
 * por ítem). Cada fila abre el drawer de detalle con un botón real; si se pasa
 * `alSeleccionar`, el checkbox es hermano del botón (no anidado), para no romper
 * la semántica accesible.
 */
export function ListaHallazgos({
  filas,
  alAbrir,
  seleccionados,
  alSeleccionar,
}: {
  filas: HallazgoResumen[];
  alAbrir: (id: number) => void;
  seleccionados?: Set<number>;
  alSeleccionar?: (id: number, marcado: boolean) => void;
}) {
  if (filas.length === 0) {
    return (
      <div className="rounded-xl border border-borde-suave bg-superficie py-12 text-center">
        <p className="text-tinta-suave text-sm">No hay hallazgos con estos filtros.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-borde-suave bg-superficie divide-y divide-borde-suave">
      {filas.map((fila) => {
        const marcada = seleccionados?.has(fila.id) ?? false;
        return (
          <div
            key={fila.id}
            data-sel={marcada}
            className="flex items-start gap-3 px-3 sm:px-4 transition-colors hover:bg-institucional/[0.03] data-[sel=true]:bg-institucional/[0.05]"
          >
            {alSeleccionar && (
              <input
                type="checkbox"
                checked={marcada}
                aria-label={`Seleccionar ${fila.titulo}`}
                onChange={(e) => alSeleccionar(fila.id, e.target.checked)}
                className="mt-4 size-4 shrink-0 cursor-pointer accent-institucional outline-none focus-visible:ring-2 focus-visible:ring-institucional"
              />
            )}
            <button
              type="button"
              onClick={() => alAbrir(fila.id)}
              className="min-w-0 flex-1 flex items-start gap-3 py-3 text-left outline-none rounded-md focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-institucional"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <ChipSeveridad severidad={fila.severidad} />
                  <span className="font-medium text-tinta truncate">{fila.titulo}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-tinta-suave">
                  <ChipEstado estado={fila.estado} />
                  {fila.publicado && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-exito-tinte text-exito">
                      Publicado
                    </span>
                  )}
                  <span className="text-borde-suave">·</span>
                  <span>{fila.periodo}</span>
                </div>
              </div>
              <span className="shrink-0 pt-0.5 font-medium tabular-nums text-tinta">
                {moneda(fila.monto)}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
