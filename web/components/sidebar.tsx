"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SearchCheck, FileSpreadsheet, Building2, BookOpen, BarChart3, Gauge, Menu, Scale, Vote, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

interface SidebarProps {
  rol: string;
  nombre: string;
  pendientes: number;
  activa: string;
}

const SECCIONES = [
  { href: "/panel/hallazgos", texto: "Hallazgos", Icono: SearchCheck },
  { href: "/panel/liquidaciones", texto: "Liquidaciones", Icono: FileSpreadsheet },
  { href: "/panel/ejercicio", texto: "Ejercicio", Icono: Scale },
  { href: "/panel/analisis", texto: "Análisis", Icono: BarChart3 },
  { href: "/panel/transparencia", texto: "Transparencia", Icono: Gauge },
  { href: "/panel/consorcio", texto: "Consorcio", Icono: Building2 },
  { href: "/panel/reglamento", texto: "Reglamento", Icono: BookOpen },
];

function Marca() {
  return (
    <div className="px-4 pt-5 pb-4 border-b border-white/12">
      <p className="font-titulos font-semibold leading-tight tracking-tight">
        Consorcio Transparente
      </p>
      <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-white/55">
        Panel de auditoría
      </p>
    </div>
  );
}

function Nav({ activa, pendientes }: { activa: string; pendientes: number }) {
  return (
    <nav className="flex flex-col gap-0.5 px-2 py-3">
      {SECCIONES.map(({ href, texto, Icono }) => {
        const activo = activa.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={activo ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
              activo
                ? "bg-white/12 text-white font-medium"
                : "text-white/70 hover:text-white hover:bg-white/[0.06]"
            )}
          >
            <Icono className={cn("w-4 h-4 shrink-0", activo ? "text-white" : "text-white/70")} />
            <span>{texto}</span>
            {texto === "Hallazgos" && pendientes > 0 && (
              <span
                aria-label={pendientes === 1 ? "1 pendiente" : `${pendientes} pendientes`}
                className="ml-auto bg-critico text-white rounded-full px-2 py-0.5 text-xs font-medium tabular-nums"
              >
                {pendientes}
              </span>
            )}
          </Link>
        );
      })}
      <div className="mt-3 mb-1 px-3">
        <span className="text-[11px] uppercase tracking-[0.14em] text-white/40">Externo</span>
      </div>
      <a
        href="https://asamblea.neuralcore.dev"
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/70 hover:text-white hover:bg-white/[0.06] transition-colors"
      >
        <Vote className="w-4 h-4 shrink-0" />
        <span>Asamblea</span>
        <ExternalLink className="w-3.5 h-3.5 ml-auto text-white/40" />
      </a>
    </nav>
  );
}

function Pie({ nombre, rol }: { nombre: string; rol: string }) {
  async function salir() {
    try {
      await api.salir();
    } catch {
      // igual redirigimos: no queremos dejar al usuario varado en el panel
    } finally {
      window.location.href = "/entrar";
    }
  }

  return (
    <div className="mt-auto px-4 py-4 border-t border-white/15 flex flex-col gap-2">
      <p className="text-xs opacity-75">
        {nombre} · {rol}
      </p>
      <button
        onClick={salir}
        className="text-left text-sm opacity-90 hover:opacity-100 underline-offset-2 hover:underline"
      >
        Salir
      </button>
    </div>
  );
}

export function Sidebar({ rol, nombre, pendientes, activa }: SidebarProps) {
  const pathname = usePathname();
  const activaEfectiva = activa || pathname || "";
  const [abierta, setAbierta] = useState(false);
  const seccionActiva = SECCIONES.find((s) => activaEfectiva.startsWith(s.href));
  const tituloActivo = seccionActiva?.texto ?? "Panel";

  return (
    <>
      <aside className="hidden md:flex w-52 shrink-0 min-h-screen flex-col bg-institucional text-white">
        <Marca />
        <Nav activa={activaEfectiva} pendientes={pendientes} />
        <Pie nombre={nombre} rol={rol} />
      </aside>

      <header className="md:hidden fixed top-0 inset-x-0 z-40 h-12 flex items-center gap-1 px-2 bg-institucional text-white shadow-sm">
        <button
          aria-label="Abrir menú"
          onClick={() => setAbierta(true)}
          className="p-2 rounded-md hover:bg-white/10 transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="font-titulos font-medium tracking-tight">{tituloActivo}</span>
      </header>

      <Sheet open={abierta} onOpenChange={setAbierta}>
        <SheetContent
          side="left"
          className="bg-institucional text-white border-none p-0 flex flex-col"
        >
          <SheetTitle className="sr-only">Menú del panel</SheetTitle>
          <Marca />
          <Nav activa={activaEfectiva} pendientes={pendientes} />
          <Pie nombre={nombre} rol={rol} />
        </SheetContent>
      </Sheet>
    </>
  );
}
