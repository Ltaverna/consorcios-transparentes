"use client";

import { useEffect, useState } from "react";
import { api, type HonorarioIpcPunto } from "@/lib/api";
import { mensajeError } from "@/lib/formato";

const W = 720;
const H = 240;
const PAD = { t: 16, r: 60, b: 28, l: 36 };

function etiquetaMes(periodo: string): string {
  const [a, m] = periodo.split("-");
  const meses = ["", "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${meses[Number(m)] ?? m} ${a.slice(2)}`;
}

function polilinea(serie: HonorarioIpcPunto[], clave: "honorario_idx" | "ipc_idx", ymin: number, ymax: number): string {
  const n = serie.length;
  const ancho = W - PAD.l - PAD.r;
  const alto = H - PAD.t - PAD.b;
  return serie
    .map((p, i) => {
      const v = p[clave] ?? ymin;
      const x = PAD.l + (n <= 1 ? 0 : (i / (n - 1)) * ancho);
      const y = PAD.t + (1 - (v - ymin) / (ymax - ymin || 1)) * alto;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function GraficoHonorarioIpc() {
  const [serie, setSerie] = useState<HonorarioIpcPunto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    api
      .honorarioIpc()
      .then((r) => vivo && setSerie(r.serie))
      .catch((e) => vivo && setError(mensajeError(e)));
    return () => {
      vivo = false;
    };
  }, []);

  if (error) {
    return (
      <section className="rounded-xl border border-borde-suave bg-superficie p-5">
        <h2 className="font-titulos font-semibold tracking-tight">Honorario de administración vs. inflación</h2>
        <p className="mt-2 text-sm text-tinta-suave">{error}</p>
      </section>
    );
  }
  if (!serie) {
    return <div className="h-64 w-full animate-pulse rounded-xl border border-borde-suave bg-superficie" />;
  }
  if (serie.length < 2) {
    return null;
  }

  const ymin = 100;
  const ymax = Math.max(...serie.flatMap((p) => [p.honorario_idx ?? 100, p.ipc_idx])) * 1.06;
  const ult = serie[serie.length - 1];
  const honPct = Math.round((ult.honorario_idx ?? 100) - 100);
  const ipcPct = Math.round(ult.ipc_idx - 100);
  const alto = H - PAD.t - PAD.b;
  const yDe = (v: number) => PAD.t + (1 - (v - ymin) / (ymax - ymin || 1)) * alto;

  return (
    <section className="rounded-xl border border-borde-suave bg-superficie p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="font-titulos font-semibold tracking-tight">Honorario de administración vs. inflación</h2>
        <span className="text-xs text-tinta-suave">base 100 = {etiquetaMes(serie[0].periodo)} · IPC INDEC</span>
      </div>

      <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-0.5 w-4 bg-institucional" aria-hidden />
          Honorario <strong className="tabular-nums text-institucional">+{honPct}%</strong>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-0.5 w-4 bg-tinta-suave" aria-hidden style={{ borderTop: "1px dashed" }} />
          IPC <strong className="tabular-nums">+{ipcPct}%</strong>
        </span>
        {honPct > ipcPct && (
          <span className="text-critico">
            El honorario corrió <strong>{honPct - ipcPct} puntos</strong> por encima del IPC.
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 w-full"
        role="img"
        aria-label={`El honorario de administración acumuló +${honPct}% y el IPC +${ipcPct}% desde ${etiquetaMes(
          serie[0].periodo
        )}.`}
      >
        {[100, Math.round((ymin + ymax) / 2), Math.round(ymax)].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yDe(v)} y2={yDe(v)} stroke="#E3E8EF" strokeWidth={1} />
            <text x={PAD.l - 6} y={yDe(v) + 3} textAnchor="end" className="fill-[#5B6B7C]" fontSize={10}>
              {v}
            </text>
          </g>
        ))}
        {serie.map((p, i) => {
          if (i % 2 !== 0 && i !== serie.length - 1) return null;
          const x = PAD.l + (i / (serie.length - 1)) * (W - PAD.l - PAD.r);
          return (
            <text key={p.periodo} x={x} y={H - 8} textAnchor="middle" className="fill-[#5B6B7C]" fontSize={10}>
              {etiquetaMes(p.periodo)}
            </text>
          );
        })}
        <polyline points={polilinea(serie, "ipc_idx", ymin, ymax)} fill="none" stroke="#5B6B7C" strokeWidth={1.5} strokeDasharray="4 3" />
        <polyline points={polilinea(serie, "honorario_idx", ymin, ymax)} fill="none" stroke="#123A5C" strokeWidth={2.5} strokeLinejoin="round" />
        <circle
          cx={W - PAD.r}
          cy={yDe(ult.honorario_idx ?? 100)}
          r={3.5}
          fill="#123A5C"
        />
      </svg>
      {ult.ipc_incompleto && (
        <p className="text-xs text-tinta-suave">* El IPC del último mes aún no fue publicado por el INDEC.</p>
      )}
    </section>
  );
}
