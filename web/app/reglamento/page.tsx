"use client";

import { ReglamentoView } from "@/components/reglamento-view";

// Standalone (propietarios llegan desde /mi-unidad): header propio, sin sidebar del panel.
// Los auditores usan /panel/reglamento, que hereda el layout con sidebar.
export default function PaginaReglamento() {
  return (
    <div className="min-h-screen bg-fondo">
      <header className="bg-[#123A5C] text-white px-6 py-3 flex justify-between items-center">
        <span className="font-titulos font-bold">Consorcio Transparente</span>
      </header>
      <div className="p-6">
        <ReglamentoView />
      </div>
    </div>
  );
}
