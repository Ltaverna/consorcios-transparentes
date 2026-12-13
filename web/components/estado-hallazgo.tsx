import { CHIP_BASE } from "@/components/chip-base";

type EstadoHallazgo = "pendiente" | "preguntado" | "respondido" | "descartado" | "cerrado" | (string & {});

const CLASES_POR_ESTADO: Record<string, string> = {
  // Pendiente es neutro: el azul de marca queda reservado para "seleccionado".
  pendiente: "bg-fondo text-tinta-suave ring-1 ring-inset ring-borde-suave",
  preguntado: "bg-alerta-tinte text-alerta",
  respondido: "bg-info-tinte text-info",
  descartado: "bg-[#E2E8F0] text-[#475569]",
  cerrado: "bg-exito-tinte text-exito",
};

const CLASES_POR_DEFECTO = "bg-[#E2E8F0] text-[#475569]";

// Etiqueta para mostrar; el valor interno no cambia.
const ETIQUETAS: Record<string, string> = {
  pendiente: "Pendiente",
  preguntado: "Preguntado",
  respondido: "Respondido",
  descartado: "Descartado",
  cerrado: "Cerrado",
};

/** Chip visual que indica el estado de un hallazgo dentro de su ciclo de vida. */
export function ChipEstado({ estado }: { estado: EstadoHallazgo }) {
  const clases = CLASES_POR_ESTADO[estado] ?? CLASES_POR_DEFECTO;

  return <span className={`${CHIP_BASE} ${clases}`}>{ETIQUETAS[estado] ?? estado}</span>;
}
