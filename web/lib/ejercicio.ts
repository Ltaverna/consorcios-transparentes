/** El ejercicio contable del consorcio va de octubre a septiembre
 *  (decisión registrada en docs/ESTADO.md, 1/12/2026): "2026-11" → "2026-2027",
 *  "2026-05" → "2025-2026". Recibe el período en formato AAAA-MM. */
export function ejercicioDe(periodo: string): string {
  const [anioStr, mes] = periodo.split("-");
  const anio = Number(anioStr);
  if (!anio || !mes) return "";
  return mes >= "10" ? `${anio}-${anio + 1}` : `${anio - 1}-${anio}`;
}
