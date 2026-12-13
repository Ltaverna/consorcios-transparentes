"use client";

import { cn } from "@/lib/utils";

/**
 * Chip seleccionable compartido (filtros, selectores de ejercicio/período).
 * Un solo patrón para todos los "elegibles" del panel.
 */
export function ChipToggle({
  activo,
  children,
  onClick,
  className,
}: {
  activo: boolean;
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        "min-h-9 inline-flex items-center rounded-full px-3.5 text-sm border transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-institucional",
        activo
          ? "bg-institucional text-white border-institucional"
          : "bg-superficie border-borde-suave text-tinta hover:border-institucional",
        className
      )}
    >
      {children}
    </button>
  );
}
