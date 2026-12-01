# Pestaña Ejercicio: lectura rápida, rubros, proveedores y deudores (diseño, 1/12/2026)

El panel pasa a manos de un auditor del consejo: además de los hallazgos sueltos, necesita
**ver el ejercicio completo de un vistazo** — la síntesis, los rubros, los proveedores
(perfilados con sus cuestiones) y la cobranza. El formato es el de la pestaña «Análisis» de la
asamblea (`analisis.md`), profundizado con lo que el panel tiene y la asamblea no: cuestiones
abiertas por proveedor y cruce documental. **El foco es el ejercicio en curso** (octubre →
septiembre): todo defaultea al ejercicio elegido, nunca mezcla el ejercicio rendido.

## 0. Navegación

Página nueva `/panel/ejercicio`, ítem en el sidebar («Ejercicio»). La existente `/panel/analisis`
queda como está: exploración libre con buscador y variación mes a mes. Read-only, solo equipo.

## 1. API — `GET /consulta/proveedores` (equipo)

Rango por períodos (`periodo_desde`/`periodo_hasta`, AAAA-MM; default: todos los procesados).
Devuelve `{rango, total_gasto, proveedores: [...]}` ordenado por total desc, cada fila:

- `proveedor`, `total`, `cantidad` — como `agregados?por=proveedor`. **El propio consorcio no es
  un proveedor**: los sueldos y reintegros se liquidan a nombre de «Consorcio RIVADAVIA 2069»
  y van aparte, en `interno: {total, cantidad}` (el ranking lo excluye; `total_gasto` sigue
  siendo TODO el gasto del rango, internos incluidos, para que los % sean contra el gasto real).
- `categoria_top` — la categoría con mayor suma del proveedor en el rango.
- `efectivo` — suma de los gastos del proveedor declarados `Caja: CAJA / Forma: Efectivo`
  (los pagos son JSON del gasto; mismo criterio que el clasificador: efectivo nunca respaldado).
- `cuestiones` — conteo de hallazgos **abiertos** por severidad que refieren a gastos de ese
  proveedor en el rango, y `detalle_cuestiones`: `{id, severidad, titulo, estado}` para la
  ficha (link a la página del hallazgo). Mapeo: hallazgo.refs (números de gasto, string dígitos)
  → gasto de su liquidación → proveedor; se excluyen las reglas cuyos refs son UFs
  (`REGLAS_REFS_UF`). `respondido` sigue contando como abierto (mismo criterio de `analitica`).

`requiere("auditor", "consejo", "moderador")`. Volúmenes chicos: sin paginación.

## 2. Front — `/panel/ejercicio` (equipo)

Chips de ejercicio arriba (reusa `lib/ejercicio.ts` y el patrón de hallazgos): default el en
curso; el rango del elegido va a todos los endpoints. Sin librerías de gráficos: barras CSS
(mismo patrón que la página de transparencia). Cuatro cards:

- **«Lectura rápida del ejercicio»** — frases con los números del ejercicio: períodos
  analizados y gasto total con promedio mensual; rubro principal (del total por categoría);
  proveedor principal (con % del gasto); deuda abierta del último período con su mayor deudor
  en meses; disponibilidades al cierre del último período contra el gasto mensual promedio
  (del `estado.saldo_cierre` del detalle de esa liquidación).
- **«Gasto por rubro»** — tabla Rubro | Monto | % del gasto con barra horizontal (top 8,
  «Resto» agrupado). Fuente: `agregados?por=categoria` del rango.
- **«Proveedores del ejercicio»** — tabla: proveedor · categoría principal · gastos · pagado ·
  % del gasto (barra) · efectivo (si > 0, en rojo suave) · cuestiones abiertas (chips de
  severidad con conteo). Fila expandible (clic): sus gastos del rango (período, concepto,
  importe — `consultarGastos` por proveedor) y sus cuestiones con título y link.
- **«Mayores deudores»** — `GET /consulta/deudores` del último período del rango:
  uf · piso-depto · propietario · deuda · meses equivalentes · % del total (barra). Encabezado
  con período y deuda total; pie con la concentración si el top-1 supera el 30 % de la deuda.

## 3. Fuera de alcance

- Serie histórica de deuda por UF (el chat de la asamblea la usa vía `consulta_expensas`).
- Ediciones o triage desde esta página (read-only; los hallazgos se trabajan en su pestaña).
- Vista propietario: solo equipo por ahora.

