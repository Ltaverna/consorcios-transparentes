import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { servidor, API } from "./msw";
import PaginaEjercicio from "@/app/panel/ejercicio/page";

// Dos períodos del ejercicio 2026-2027 y uno del ejercicio anterior (no debe entrar al rango).
const LIQS = [
  { id: 2, periodo: "2026-11", estado: "procesada", cuadra: true, sistema: "redconar", error: "" },
  { id: 1, periodo: "2026-10", estado: "procesada", cuadra: true, sistema: "redconar", error: "" },
  { id: 9, periodo: "2026-08", estado: "procesada", cuadra: true, sistema: "redconar", error: "" },
];

const PROVEEDORES = {
  rango: { desde: "2026-10", hasta: "2026-11" }, total_gasto: 3_600_000,
  interno: { total: 2_400_000, cantidad: 2 },
  proveedores: [
    { proveedor: "CROCAMO", total: 1_009_000, cantidad: 1, categoria_top: "ADMINISTRACION",
      efectivo: 1_009_000,
      cuestiones: { "CRÍTICO": 1, ALTO: 0, MEDIO: 0, BAJO: 0 },
      detalle_cuestiones: [{ id: 603, severidad: "CRÍTICO", titulo: "Honorarios en efectivo", estado: "pendiente" }] },
    { proveedor: "EDESUR", total: 191_000, cantidad: 1, categoria_top: "SERVICIOS", efectivo: 0,
      cuestiones: { "CRÍTICO": 0, ALTO: 0, MEDIO: 0, BAJO: 0 }, detalle_cuestiones: [] },
  ],
};

const RUBROS = { grupos: [
  { clave: "SUELDOS Y CARGAS SOCIALES", total: 800_000, cantidad: 2, variacion: null },
  { clave: "SERVICIOS", total: 400_000, cantidad: 3, variacion: null },
] };

const DEUDORES = { periodo: "2026-11", total: 2_000_000,
  deudores: [
    { uf: 201, piso_depto: "UC-1", propietario: "DEL VALLE", deuda: 1_200_000, meses_equivalentes: 18.1 },
    { uf: 12, piso_depto: "4-B", propietario: "PEREZ", deuda: 800_000, meses_equivalentes: 4.2 },
  ] };

const DETALLE = { id: 2, periodo: "2026-11", estado: "procesada", cuadra: true, sistema: "redconar",
  error: "", checks_ok: 30, checks_mal: 0, checks: [], totales_categoria: {},
  estado_financiero: { saldo_cierre: 600_000 }, gastos: [] };

test("la página del ejercicio: lectura rápida, rubros, proveedores y deudores", async () => {
  let urlProveedores = "";
  servidor.use(
    http.get(`${API}/liquidaciones`, () => HttpResponse.json(LIQS)),
    http.get(`${API}/liquidaciones/2`, () => HttpResponse.json(DETALLE)),
    http.get(`${API}/consulta/proveedores`, ({ request }) => {
      urlProveedores = request.url;
      return HttpResponse.json(PROVEEDORES);
    }),
    http.get(`${API}/consulta/agregados`, () => HttpResponse.json(RUBROS)),
    http.get(`${API}/consulta/deudores`, () => HttpResponse.json(DEUDORES)),
    http.get(`${API}/consulta/gastos`, () => HttpResponse.json({
      filas: [{ periodo: "2026-11", n: 37, proveedor: "CROCAMO", categoria: "ADMINISTRACION",
                concepto: "Honorarios administración", importe: 1_009_000, factura_nro: null, pagos: [] }],
      total: 1_009_000, cantidad: 1,
    })),
  );
  render(<PaginaEjercicio />);

  // default al ejercicio en curso; el rango excluye al anterior
  expect(await screen.findByText("Ejercicio 2026-2027")).toBeInTheDocument();
  await screen.findAllByText(/CROCAMO/);
  expect(urlProveedores).toContain("periodo_desde=2026-10");
  expect(urlProveedores).toContain("periodo_hasta=2026-11");

  // lectura rápida con los números del ejercicio
  expect(screen.getByText(/2 meses analizados/)).toBeInTheDocument();
  expect(screen.getByText(/El rubro mayor es SUELDOS Y CARGAS SOCIALES/)).toBeInTheDocument();
  expect(screen.getByText(/El proveedor mayor es CROCAMO/)).toBeInTheDocument();
  expect(screen.getByText(/La deuda abierta al 2026-11/)).toBeInTheDocument();
  expect(screen.getByText(/Las disponibilidades cierran en \$ 600\.000/)).toBeInTheDocument();

  // rubros con barra y porcentaje
  expect(screen.getByText("Gasto por rubro")).toBeInTheDocument();
  expect(screen.getByText("28 %")).toBeInTheDocument(); // 1.009.000 / 3.600.000 del proveedor top

  // el consorcio mismo va aparte del ranking, como pagos internos
  expect(screen.getByText(/Sueldos y movimientos internos del consorcio: \$ 2\.400\.000 en 2 renglones/)).toBeInTheDocument();

  // deudores con la concentración marcada (60 % ≥ 30 %)
  expect(screen.getByText(/concentra el 60 % de toda la deuda/)).toBeInTheDocument();
  expect(screen.getAllByText(/18,1 meses/).length).toBeGreaterThanOrEqual(2); // lectura rápida y fila

  // proveedores: efectivo en rojo y cuestiones; al expandir, el detalle con link al hallazgo
  await userEvent.click(screen.getByText("CROCAMO", { selector: "span" }));
  expect(screen.getByText("Honorarios en efectivo")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Honorarios en efectivo/ })).toHaveAttribute(
    "href", "/panel/hallazgos/603"
  );
  expect(screen.getByText(/Honorarios administración/)).toBeInTheDocument();
});
