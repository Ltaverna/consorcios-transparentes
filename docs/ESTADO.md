# Estado del proyecto (1 de diciembre de 2026)
> Este documento es la **bitácora**: qué se hizo en cada ciclo, qué se decidió y qué falta. La
> documentación de referencia del sistema vive aparte:
> [ORIGEN](ORIGEN.md) (por qué existe) · [ARQUITECTURA](ARQUITECTURA.md) (cómo está construido) ·
> [PIPELINE](PIPELINE.md) (del portal al índice) · [FUNCIONALIDADES](FUNCIONALIDADES.md) (qué hace) ·
> [USO](USO.md) (cómo se usa) · [ANALISIS-RIVADAVIA-2069](ANALISIS-RIVADAVIA-2069.md) (qué encontró) ·
> [reglas](reglas.md) · [DEPLOY](DEPLOY.md) · [MCP](MCP.md) / [MCP-TOKENS](MCP-TOKENS.md).

## Pestaña Ejercicio (1/12/2026)
- Nueva pestaña del panel `/panel/ejercicio` (spec `2026-12-01-proveedores-deudores-design.md`): el análisis del ejercicio en un solo lugar, formato de la pestaña «Análisis» de la asamblea profundizado con lo que el panel tiene y la asamblea no. **Defaultea al ejercicio en curso** (chips para cambiar):
  - **Lectura rápida**: meses analizados, gasto total con promedio mensual, rubro mayor, proveedor mayor (con efectivo declarado), deuda abierta con su mayor deudor en meses, disponibilidades al cierre contra el gasto mensual.
  - **Gasto por rubro** con barras (top 8 + resto).
  - **Proveedores del ejercicio**: ranking con % del gasto, efectivo en rojo y cuestiones abiertas por severidad; fila expandible con sus gastos del rango y sus cuestiones con link al hallazgo. **El propio consorcio no figura**: sus sueldos y reintegros («Consorcio RIVADAVIA 2069», $9,7M en el ejercicio en curso) van como nota de pagos internos (decisión del dueño, 1/12).
  - **Mayores deudores** del último período, con la concentración marcada si el top-1 supera el 30 % de la deuda.
- API: `GET /consulta/proveedores` (perfil del rango por proveedor: total, cantidad, categoría principal, efectivo declarado por `Caja: CAJA`, cuestiones abiertas por severidad con `detalle_cuestiones` para la ficha; refs de UF no clasifican) y `estado_financiero.saldo_cierre` en el detalle de liquidación (la caja de la lectura rápida). API 235 tests · web 66.

## Ciclo completitud + índice legible (1/12/2026)
- **Verificación de completitud de comprobantes**: backfill `--desde 2025-10` re-listando los 14
  meses contra el portal y re-descargando todos los adjuntos: los conteos por mes coinciden 1:1
  con lo ya ingestado (85/83/90/72/71/86/63/75/58/68/84/85/83 + nov 64) — no falta ningún
  comprobante subido por la administración; los "sin adjuntos" que quedan es porque no los subió.
  Nota técnica: el portal re-genera los PDF en cada descarga (bytes distintos), así que el hash
  determinista del ZIP cambia siempre y el worker re-subirá el período corriente a diario. Endurecimiento
  futuro anotado: comparar por nombre+tamaño de archivos en vez de bytes.
- **Embeddings**: la `CT_EMBEDDINGS_API_KEY` de `api/.env` estaba vencida (OpenAI 401, por eso
  estaba comentada); se apuntó a la `OPENAI_API_KEY` del `.env` raíz (verificada) y se corrió el
  backfill: 1.056 + 58 embebidos, quedan 11 NULL (documentos sin texto extraíble). La búsqueda
  semántica y la tool MCP `buscar_semantico` vuelven a responder.
- **Índice de transparencia legible**: escala interpretativa junto al número (≥80 «Transparente»,
  50-79 «Con deudas de información», 30-49 «Poco transparente», <30 «Opaco»; hoy: nov 38 y oct 51)
  y trayectoria mensual del ejercicio en el panel (oct 51 → nov 44, con delta). El clasificador se
  validó contra noviembre: los $2,44M de los 4 CRÍTICOS caen en «inconsistencia» y no cuentan como
  trazables ni respaldados. Web 65 tests.

## Ciclo auditoría del cruce + ejercicio contable (1/12/2026)
- El panel pasa a un auditor del consejo: revisión completa de los 567 hallazgos de la base
  para no mostrar información falsa. Tres defectos del cruce corregidos en `comprobantes.py`,
  todos con casos reales como tests (motor 183 · API 232):
  1. El **listado de movimientos** del Galicia (adjunto del gasto bancario) se clasificaba como
     "pago" con el importe más grande del texto — el saldo de la cuenta: el famoso "Transferencia
     por $11.450.064 para un gasto de $440.980" era el saldo bancario del 11/11. Ahora es tipo
     `listado` y no participa del matching.
  2. **Pagos agrupados**: una transferencia que paga varias facturas del mes (VEP de ARCA con la
     DJ + el SIRE IVA, $2.152.813,46 exacto; extinguidores ×3; Montastruc ×2) y las transferencias
     de **haberes** que agrupan a los dos empleados con descuentos/adelantos ya no se reportan como
     "se pagó de más": se reconocen por subconjunto del proveedor o por marca de haberes; la
     diferencia queda como MEDIO neutro ("pedir el detalle de adelantos y descuentos").
  3. **Destinatario** en el layout MercadoPago: el regex tomaba "Cuenta Banco" como nombre (el real
     va antes del CUIT): "Gustavo David Lopez Mareco", "Soluciones En Exti" y "Ciniello Facundo"
     ahora se ven bien en los CRÍTICOS de pago a tercero. Recibos de haberes: tipo propio con el
     SUELDO NETO (antes el costo total empleador).
- Resultado del reproceso de los 14 períodos (todos cuadran, 28-32 checks por mes): "Transferencia
  por" de 16 → 2 (quedan los reales: Navarro $1.350.000 contra honorarios de $135.000 en efectivo,
  Saczewiczyk $2.552.000 contra factura de $2.000.000), "no está respaldada" de 53 → 23 (cayeron
  los ~30 de sueldos; quedan anticipos de Peñaloza y comprobantes que no están), "Cuenta Banco" 0.
- **El ejercicio contable va de octubre a septiembre** (decisión del dueño): `ct.model.ejercicio_de`
  y las reglas históricas comparan dentro del ejercicio (`cargar_serie` filtra); los duplicados de
  documentos siguen cruzando ejercicios. La API expone `ejercicio` en liquidaciones y hallazgos con
  filtro `?ejercicio=`, y `/analitica/indice` acepta el ejercicio y **defaultea al en curso**
  (2026-2027: 38/100, 10 CRÍTICOS abiertos; ejercicio cerrado 2025-2026: 30/100, rendido en la
  ordinaria del 17/11). Pendiente para el front: selector visible de ejercicio.

## Ciclo formato 2026-11 e ingesta de noviembre (1/12/2026)
- Noviembre 2026 estrenó en el estado de cuentas el encabezado "1er/2do Venc hasta `<fecha>`" (la detección de la cola con dos vencimientos buscaba el texto "2° Vto" de 2026-10) y la clase F "ARREG ASC Y CALFAC PISO 10,9,8" — la primera fuera del rango A-E del parser. La corrida diaria quedó `no_cuadra` (3 verificaciones del estado de cuentas fallando en todas las UFs). Dos fixes en `redconar.py`: la marca "2do Venc" y `RE_CLASE` extendida a A-F. Fixture real `redconar_202611.txt` + test. Motor: 170 tests.
- Rebuild de api/worker/mcp y corrida del worker: liquidación 2026-11 **procesada con cuadre 30/30** y cruce de comprobantes de 64 documentos (18 hallazgos de cruce); 32 hallazgos en total, 5 CRÍTICOS: honorarios de administración de $1.009.000 facturados por Crocamo — su CUIT y domicilio en el padrón de proveedores coinciden con los de la administración Almazare — cobrados "Caja: CAJA, Forma: Efectivo"; dos pagos de CABRAL ROJAS ($500.000 y $420.000) a la cuenta de una tercera persona; y el FLOW de las cámaras a nombre del encargado. La serie 2026-01 → 2026-11 está completa y cuadrada al centavo. Todo pendiente de triage en el panel; el propietario no ve nada hasta que se publique.

## Ciclo auth Bearer del worker (24/09/2026)
- El worker de sincronización le hablaba a la API por su URL pública (`api-consorcio.neuralcore.dev`) y
  fallaba intermitente por el DNS embebido de Docker (`error de red: No address associated with hostname`):
  bajaba del portal pero no podía subir. Ahora habla por la **red interna** (`CT_API_URL=http://api:8080`,
  en el `.env` raíz) y autentica por `Authorization: Bearer`. Spec/plan:
  `docs/superpowers/specs/2026-09-20-bearer-auth-worker-design.md`,
  `docs/superpowers/plans/2026-09-24-bearer-auth-worker.md`.
- `api/app/security.py` `sesion()` acepta el JWT por header además de la cookie (cookie primero → navegador
  intacto). `engine/ct/sincronizar.py` `ApiPanel` parsea el token del `Set-Cookie` del login y lo manda como
  Bearer (el `CookieJar` descarta la cookie por el `Domain` sobre HTTP interno). API 196 · motor 154 tests.
- Desplegado y verificado: corrida manual con código 0, los 43 gastos de agosto sin `error de red` ni `401`.
  No hay período nuevo en el portal (sigue en 2026-08); cuando septiembre se publique, la ingesta ya es
  confiable.

## Ciclo D-QR (7/09/2026)
- El motor lee el QR de ARCA de facturas e imágenes (`engine/ct/qr.py`, spec
  `docs/superpowers/specs/2026-09-07-qr-arca-design.md`): datos autoritativos (emisor, importe,
  fecha, numeración, receptor) que pisan lo parseado del texto, con dos cross-checks nuevos
  (`qr-texto` ALTO: el texto no coincide con el QR; `qr-numeracion` MEDIO: la factura adjunta no
  es la citada — tolera citas sin punto de venta). Dependencia opcional (pyzbar/libzbar0 en la
  imagen; sin ella el motor sigue igual). Motor: 135 tests.
- Re-cruce real: 26/575 documentos con QR legible a 200 dpi (mejora futura: más DPI/páginas);
  1 hallazgo nuevo (Maxicopy abril). Los 2 falsos positivos del 6/09 (EDESUR/Tecno Sim) fueron
  además corregidos de raíz en el parser. OCR de manuscritos: solo ~5 docs ciegos quedan,
  se evalúa si hace falta. Pendiente opcional: constatación online ARCA (WSCDC).

## Ciclo de UX (6/09/2026)
- Auditoría completa (`docs/superpowers/specs/2026-09-06-auditoria-ux.md`: 28 hallazgos, 15 principios)
  y arreglados los 22 de severidad 4-2 + 4 menores de las revisiones, en 4 frentes: hallazgos escala al
  triage real (búsqueda, orden, lote, filtros en URL, sin pérdida de scroll), mi-unidad móvil (carga
  paralela, hallazgos colapsados, visor de comprobantes en dialog), PWA/login (start_url "/", tab
  propietario por defecto), y transversales (teclado en transparencia, guards de carrera, títulos por
  página, aria). Web: 64 tests. Sev 1 anotados en la spec, no hechos.
- Backlog motor (caso Saczewiczyk, 6/09): extraer "inicio de actividades" del texto de la factura para
  enriquecer la regla de numeración baja; regla simple de correlatividad (mismo emisor, números
  consecutivos en meses consecutivos). Los 3 hallazgos de numeración quedaron en "preguntado" con la
  pregunta para la administración.

## Índice de transparencia compuesto (6/09/2026)
- El índice pasa a score compuesto 0-100: documentación 30% + conciliación 30% + trazabilidad 20% +
  consistencia 10% (las `no_cuadra` cuentan en el denominador) + explicaciones 10%, menos 2 puntos por
  CRÍTICO abierto (tope 25). Constantes con nombre en `analitica.py`; el índice se redondea sobre los
  productos crudos (reproducible al entero desde la fórmula publicada). Spec:
  `docs/superpowers/specs/2026-09-06-indice-compuesto-design.md`.
- Desglose visible en el panel, en mi-unidad y en el MCP (con la cuenta de la penalización).
  Vista propietario: solo sobre publicadas, sin conteos de no_cuadra. API 188 · web 44 tests.
- Pendiente de deploy. Pesos configurables desde el panel: anotado para después.

## Backfill de la serie histórica (6/09/2026)
- `ct sincronizar --desde AAAA-MM` (spec `docs/superpowers/specs/2026-09-06-backfill-sincronizacion-design.md`):
  el pipeline mensual corre para todos los períodos del portal desde la fecha, del más viejo al más nuevo.
  El worker diario no cambia. Motor: 106 tests.
- Corrido el 6/09 con `--desde 2025-11`: **2026-01 a 2026-08 procesadas y cuadradas al centavo** (serie de
  8 meses en la base; julio y agosto reprocesadas con la serie completa). **2025-11 y 2025-12 en `no_cuadra`
  por diferencias reales del documento** (noviembre: +$149.000 entre gastos y egresos; diciembre: $300
  corridos entre columnas A y B). El 6/09 el dueño decidió **eliminarlas de la base**: el período auditable
  arranca en 2026-01. Los PDFs quedan en la carpeta privada; futuros backfills usar `--desde 2026-01`.
  El reclamo a la administración por esos dos meses puede hacerse por fuera del sistema.
- Foto post-backfill: índice de transparencia 15/100 (ene-ago), 366 hallazgos abiertos
  (36 CRÍTICO · 121 ALTO · 199 MEDIO · 10 BAJO), triage pendiente.

## Qué existe y funciona
- **API del panel** (`api/`, rama `panel-api`): FastAPI + SQLAlchemy sobre Postgres (SQLite en dev/tests). Persiste
  liquidaciones, gastos, documentos y hallazgos con estados (pendiente/preguntado/respondido/descartado/cerrado) e
  historial; auth por roles (auditor/consejo/moderador) y por código de unidad; ingesta con cuadre obligatorio
  (también en el reproceso: no_cuadra limpia y despublica, reprocesar retira informes); comprobantes por ZIP con
  cruce; publicación de informes HTML/Excel a storage (R2 o disco); vista del propietario. 168 pruebas de API +
  73 del motor. Ver `api/README.md`. Spec: `docs/superpowers/specs/2026-09-04-panel-rivadavia-design.md`.
- **Panel web** (`web/`, rama `panel-web`): Next.js + Tailwind + shadcn/ui, theme institucional claro elegido con
  mockups. Login doble (equipo y código de unidad), liquidaciones con subida de PDF/ZIP y detalle con cuadre,
  hallazgos con filtros/drawer/página propia y acciones de auditor, consorcio (umbrales, códigos), vista del
  propietario con informe embebido. 29 pruebas (Vitest+MSW). Ver `web/README.md`. Deploy: `docs/DEPLOY.md` (API)
  + Plan 3 pendiente para el front.
  Nota deploy: setear `CT_COOKIE_DOMINIO=.neuralcore.dev` (sin eso el panel no recibe la cookie — ver docs/DEPLOY.md).
- **Motor** (`engine/ct`): parser de liquidaciones Redconar/"Mis Expensas" (formatos 2024 y 2025+), ~30 verificaciones de cuadre,
  reglas de detección (`rules.py`, catálogo en `docs/reglas.md`), cruce de comprobantes factura ↔ pago ↔ liquidación (`comprobantes.py`),
  descarga de comprobantes desde el portal (`portal.py`, comando `ct descargar`), informe Excel y HTML con marca (`informe.py`).
- **Caso piloto**: Consorcio Rivadavia 2069 (CABA), administración Almazare. Julio y agosto 2026 cuadran 100 %; el motor reproduce
  los 20 hallazgos de la auditoría manual (10 críticos en agosto, entre ellos pagos a la propietaria de 13-B por facturas de terceros,
  factura de Flow a nombre del encargado pagada como sueldo, 68 % de la liquidez en efectivo, 34 % del gasto en unidades privadas).
- **App de asamblea** (`apps/asamblea`): votación por doble mayoría (unidades + porcentual), presentes, mociones en pestañas, agenda de la
  convocatoria del 3/09/2026, preguntas con comprobante, proposiciones art. 2060 con objeciones, documentos, PIN de moderador 2069,
  exportación xlsx/PDF, sincronización entre teléfonos vía Apps Script + Google Sheet.
  - Publicada en https://asamblea.neuralcore.dev (Cloudflare Pages, proyecto `votacion-rivadavia`, cuenta 2fc07d6ef1fc55d3ed725a811cc572fb).
    Deploy: `npx wrangler login` y luego `npx wrangler pages deploy apps/asamblea --project-name votacion-rivadavia --branch main`
    (subir solo `index.html`; ver `apps/asamblea/deploy/LEEME.txt`).
  - Sheet de datos: https://docs.google.com/spreadsheets/d/1_FDA3-h5mtFomq_cERUPTrWFgaYHF2G1Fap_G2Xo-Tw/edit
  - Apps Script /exec: la URL está embebida en `index.html`. El `Code.gs` vigente ya está pegado en Apps Script (4/09/2026).
- **Plan de producto**: `docs/plan-producto.html`. Tres puertas: consejo de propietarios (autoservicio), servicio de auditoría, administrador
  transparente. Competencia relevada (Octopus, Redconar, ConsorcioAbierto, Dominium, AsambleasVirtuales, etc.): nadie cruza comprobantes ni
  trabaja para el propietario. Ventaja: independencia + del hallazgo a la decisión en asamblea.

## Decisiones tomadas
- Repo personal (Ltaverna), no Bold. Datos del consorcio fuera del repo (`~/consorcio-transparente-privado`).
- Stack objetivo (plan, sección técnica): web en Cloudflare Pages + Workers, Postgres (Neon/Supabase) con filas por consorcio,
  documentos en R2 con enlace firmado, roles consejo / propietario / moderador / auditor, propietarios entran con código por unidad.
- Backend del motor en Python; la generación de informes sale del modelo, no de datos a mano.
- Hallazgos = hechos con documento + qué pedir. Sin conclusiones acusatorias.
- Nombre "Consorcio Transparente" es provisorio.
- Etapa 1 (4/09/2026): panel solo para Rivadavia 2069; multi-consorcio después. Dominios same-site:
  `panel-consorcio.neuralcore.dev` (front, Plan 2) y `api-consorcio.neuralcore.dev` (API; arranca en máquina
  propia con cloudflared tunnel, Fly.io `eze` como upgrade). Los hallazgos declaran clave estable en el motor
  para sobrevivir reprocesos. Diferidos conscientes: revocación de tokens, Alembic y lock por período (van con el deploy/multiusuario).
- El reglamento de copropiedad (escaneado, 38 págs) está bajado del portal y digitalizado por OCR en
  `~/consorcio-transparente-privado/reglamento/` (4/09/2026).

## Artefactos publicados en claude.ai (referencia)
- Informe de expensas agosto 2026 (id 376c810b…), app votación/asamblea (64d40cb3…), plan de producto (50335d0b…).

## Producción (5/09/2026) — Plan 3 completo, EN VIVO
- **Panel**: https://panel-consorcio.neuralcore.dev (Cloudflare Worker `panel-consorcio`, deploy `cd web && npm run deploy:cf`;
  custom domain declarado en `web/wrangler.jsonc`). **API**: https://api-consorcio.neuralcore.dev (tunnel cloudflared
  `consorcio`, servicio systemd `cloudflared-consorcio` — esta máquina usa el patrón un-servicio-por-tunnel).
- **Modo provisorio en esta máquina** (decisión 5/09): en lugar de Neon/R2, Postgres 16 en contenedor + documentos a
  disco (`CT_STORAGE_DIR=/srv/storage`), vía `docker-compose.override.yml` (fuera de git) y volúmenes en `datos-api/`.
  Migrar a Neon/R2 después = `pg_dump`/restore + copiar `datos-api/storage` al bucket + editar `api/.env`.
- **Datos reales cargados por la API pública**: julio y agosto 2026 procesados (cuadre 30/30 ambos), comprobantes
  cruzados (68 y 82 documentos), informes HTML y xlsx publicados, 84 hallazgos (ago: 10 CRÍTICOS — coincide con la
  auditoría manual), vista del propietario verificada (informe inline, xlsx descarga, comprobante con attachment).
- **ZIP real medido**: 5–7 s (19 MB, vía Cloudflare) — el endpoint sincrónico queda como está (umbral era 90 s).
- Usuario auditor: taverna.lucas@gmail.com. Cuenta de Cloudflare real: 115a2f9419ee3033fde16851a506c0d6 (la nota
  anterior decía 2fc07d6…; el tunnel y el worker viven en 115a2f94…). Fase A mergeada a main: IP real tras proxy,
  descarga forzada, `proxy.ts`, Alembic (`866ed55c8961`; orden build → migrate → up), adapter OpenNext.

- **Reglamento + transparencia al propietario** (5/09, rama `reglamento-propietarios`; spec
  `docs/superpowers/specs/2026-09-05-reglamento-y-comprobantes-propietario-design.md`): el reglamento de
  copropiedad es consultable en `/reglamento` (transcripción con react-markdown + PDF descargable; subida
  del auditor en Consorcio), y los propietarios ven los hallazgos publicados en `/mi-unidad` con sus
  comprobantes descargables (solo refs de origen "comprobantes" — el review cazó la colisión con las UFs
  de morosidad). Tests: api 106 · web 40.
- **Consulta de datos** (5/09, rama `consulta-datos`; spec
  `docs/superpowers/specs/2026-09-05-consulta-datos-design.md`): endpoints `/consulta/gastos` y
  `/consulta/agregados` (variación intra-rango), vista analítica en `/panel/analisis` (ranking de
  proveedores, categorías, buscador con total), y servidor MCP read-only en
  `mcp-consorcio.neuralcore.dev` (13 tools: gastos, agregados, hallazgos, liquidaciones, reglamento, comprobantes con texto extraído, deudores y resumen mensual; token secreto en el path,
  DEPLOY.md §10) para consultar en lenguaje natural desde Claude Code, claude.ai y ChatGPT.
- **Búsqueda semántica** (6/09, rama `busqueda-semantica`; spec
  `docs/superpowers/specs/2026-09-06-busqueda-semantica-design.md`): embeddings OpenAI
  (`text-embedding-3-small`) guardados en pgvector en la columna `documentos.embedding`; se
  pueblan solos en cada ingesta de comprobantes. Endpoint `/consulta/semantica?q=&k=5` (equipo).
  Tool MCP `buscar_semantico` (14 tools en total). Backfill con `python cli.py embeddings`
  (solo NULL) o `python cli.py embeddings --todos` (re-embeber todo al cambiar de modelo).
  Requiere `CT_EMBEDDINGS_API_KEY` en `api/.env`; sin ella la búsqueda degrada a 503 y la
  ingesta sigue sin romper. Ver DEPLOY.md §10 para la configuración de la key.
- **Reglas históricas — ciclo A** (6/09, rama `main`; spec
  `docs/superpowers/specs/2026-09-06-reglas-historicas-design.md`): tres reglas nuevas del motor
  (`historia_duplicado`, `historia_salto`, `historia_concentracion`) que comparan la liquidación actual
  contra toda la serie acumulada; umbrales editables en la configuración del panel (`salto_puntos_medio`,
  `salto_puntos_alto`, `salto_importe_min`, `concentracion_proveedor`); recálculo automático e idempotente
  al final de `procesar()` y de `cruzar_comprobantes()` (origen `"historia"`). Motor 73 tests · API 168 tests.
- **Cruce endurecido — ciclo C** (6/09, rama `main`; spec
  `docs/superpowers/specs/2026-09-06-endurecer-cruce-design.md`): cinco endurecimientos calibrados con
  los casos reales de agosto 2026: (1) `historia_duplicado` re-etiqueta duplicados donde la suma cabe en
  el total facturado como posible pago en cuotas (MEDIO, clave estable); (2) `chequear_pagos_declarados`
  detecta transferencias declaradas sin comprobante propio de esa fecha (caso Roth 21-08); (3)
  `chequear_importe_factura` cruza el importe leído de las facturas adjuntas contra el gasto, el
  `factura_importe` y el total del proveedor en el mes (caso Flow, CSI); (4) `_match_gasto` desempata
  por número de factura o fecha antes de marcar atribución incierta (hallazgo BAJO); (5) regla
  `certificador` sobre la liquidación sola (Roth certifica y ejecuta — MEDIO, área Obras / contratación).
  Motor 99 tests · API 168 tests. **Pendiente de deploy + reproceso de julio y agosto** (re-etiqueta
  los duplicados de Roth y Saczewiczyk como cuotas MEDIO y agrega los hallazgos nuevos).
- **Índice de transparencia — ciclo E** (6/09, rama `main`; spec
  `docs/superpowers/specs/2026-09-06-indice-transparencia-design.md`): módulo puro
  `api/app/analitica.py` con 5 estados por gasto (`verificado`, `requiere_explicacion`,
  `anomalia`, `inconsistencia`, `sin_informacion`) calculados en tiempo real a partir de
  documentos + hallazgos abiertos + triage, sin almacenar nada; índice = % del dinero
  trazable de punta a punta (gastos verificados sobre total). Endpoints `/analitica/indice`
  (métricas globales y por período, con rango opcional) y `/analitica/gastos?periodo&estado`
  (drill-down por gasto con hallazgos y documentos) — misma compuerta de rol que `/hallazgos`;
  propietario recibe solo lo publicado. Dos tools MCP: `indice_transparencia` y `estado_gastos`
  (total: 16 herramientas; ver `docs/MCP.md`). En el panel web: página `panel/transparencia`
  con índice grande, tres barras de progreso (trazable / con factura / pagos respaldados),
  tabla de estados con drill-down interactivo y card de cuestiones por severidad; en `mi-unidad`:
  card Transparencia visible al propietario con el índice y los conteos (se oculta en silencio
  si no hay períodos publicados o hay error de red). Motor 99 tests · API 180 tests · web 44.
  **Pendiente de deploy** (api + worker + mcp + web con `npm run deploy:cf`).
  Próximos ciclos: B (prorrateo vs escritura del reglamento) → D (OCR de imágenes/recibos manuscritos).
- **Prorrateo vs escritura — ciclo B** (7/09, rama `main`; spec
  `docs/superpowers/specs/2026-09-07-prorrateo-escritura-design.md`): `engine/ct/escritura.py` parsea los
  porcentuales de dominio del art. 6° de la transcripción del reglamento (`consorcio/reglamento.md` en storage)
  y la regla `prorrateo_escritura` compara la clase A de cada UF (tolerancia 0,01 por el truncado a 2 decimales),
  UFs faltantes/sobrantes, las cocheras como grupo contra la Complementaria I (tolerancia escalada) y la sanidad
  de la propia transcripción (suma 100,0000%). Corre dentro de `procesar()` (mismo upsert origen `"liquidacion"`,
  con try/except: la ingesta jamás se cae por esto); `analitica.REGLAS_REFS_UF` la excluye del clasificador de
  gastos (sus refs son UFs). Smoke real: los 10 meses (nov-2025 a ago-2026) dan cero hallazgos — la administración
  prorratea exactamente la escritura truncada. Motor 151 tests · API 192 tests. **Pendiente de deploy + re-subir
  el reglamento.md al panel + reproceso**. Pendiente anotado: analizar qué distribución es la clase D (fuera de
  alcance del ciclo; la B parece ser la de cocheras).
- **Reglas de mercado + normativa + PWA** (5/09, rama `reglas-mercado`; spec
  `docs/superpowers/specs/2026-09-05-reglas-mercado-design.md`): tres reglas nuevas del motor calibradas
  contra los gastos reales (`sueldo_mercado` con detección de SAC, `honorarios_mercado`, `abonos_mercado`
  con exclusión de pólizas) — referencias en la Config del panel, 0 = apagada; biblioteca de normativa
  (escala SUTERH/acuerdo/honorarios, legible por cualquier sesión, subida del auditor); visor embebido
  para propietarios en hallazgos publicados; panel instalable como PWA (manifest + monograma CT).
  Referencias cargadas y validadas el 5/09 (escala SUTERH ago-2026, honorarios AIERH Clase C, topes de abonos); julio/agosto reprocesados: 2 hallazgos de mercado nuevos en julio (SAC anotado, ascensores sobre tope), agosto limpio.
  La transcripción del reglamento fue revisada contra el escaneo (5/09): porcentuales reconstruidos
  suman 100,0000% exacto; re-subir al panel.
- **Portabilidad total en compose** (5/09, rama `portabilidad-compose`; spec
  `docs/superpowers/specs/2026-09-05-portabilidad-compose-design.md`): el stack entero (API + Postgres +
  worker + tunnel) corre con `docker compose up -d`; la sincronización diaria vive en el servicio `worker`
  (APScheduler 06:30 AR + corrida al arrancar, `api/worker.py`) y el tunnel en el servicio `tunnel`
  (cloudflared con credenciales en `./cloudflared/`, gitignoreada). Migrar de máquina = DEPLOY.md §9.
  Sin systemd: los units `ct-sincronizar` y `cloudflared-consorcio` se retiran en el switchover.
- **Sincronización mensual automática** (5/09, rama `sincronizacion-mensual`; spec
  `docs/superpowers/specs/2026-09-05-sincronizacion-mensual-design.md`): worker diario 06:30
  (servicio `worker` de compose, DEPLOY.md §8) corre `ct sincronizar` — baja del portal la liquidación nueva
  (`ct descargar-liquidacion`, POST a `/fees/expensesViewer.php`) y los comprobantes, y los ingesta a la API
  con el bot `robot@consorcio-transparente.local` (estado idempotente en `$CT_PRIVADO/sincronizacion.json`,
  ZIP determinista por hash). **Nunca publica.** El engine pasa de 31 a 45 tests.

## Pendientes inmediatos
0. **OAuth 2.1 del MCP (etapa 2, diseño pendiente)**: hoy el acceso individual es por tokens con nombre
   revocables (`cli.py mcp-token`, 6/09); si el grupo de usuarios del MCP crece, subir a OAuth con login
   del panel (authorization server + PKCE + registro dinámico — anotado en la spec de tokens).
1. **Triage de hallazgos en el panel**: los 84 están `pendiente`; revisar y publicar los que correspondan.
2. **Migrar a Neon + R2** cuando Lucas cree las cuentas (hoy todo local en esta máquina; ver "Modo provisorio").
3. **SSO de Google del equipo: implementado** (5/09, rama `sso-google`; spec
   `docs/superpowers/specs/2026-09-05-sso-google-design.md`): botón de GIS en `/entrar` + `POST /auth/login-google`
   con verificación del ID token (JWKS, RS256) y alta previa obligatoria; identidad anclada al email (decisión
   registrada). Convive con la clave; propietarios siguen con código. Para encenderlo: `CT_GOOGLE_CLIENT_ID` en
   `api/.env` y `NEXT_PUBLIC_GOOGLE_CLIENT_ID` en `web/.env.production` (el client ID está en el `.env` raíz;
   el secret de al lado no se usa). Requiere los JavaScript origins del panel en el OAuth client de Google.
4. Segundo sistema de liquidación (hace falta un PDF de una administración que no use Redconar).
5. Reglas por comparación con mercado (escala SUTERH, honorarios de referencia, abonos).
6. La contraseña de Redconar se cambia al terminar el proyecto (decisión del usuario); mientras tanto `ct descargar` la pide por consola o
   la toma de `CT_REDCONAR_USUARIO` / `CT_REDCONAR_CLAVE`, sin guardarla.

**Seguimiento post-merge**: KPIs/badge en vivo durante el triage. Resueltos el 5/09 (rama `visor-gating-rol`,
spec `docs/superpowers/specs/2026-09-05-visor-y-gating-rol-design.md`): el visor de comprobantes volvió con
`?vista=1` (inline solo para roles del equipo; descarga forzada intacta) y el panel es de solo lectura para
consejo/moderador (contexto `useRol`). Suites: api 94 · web 34. Nota de máquina: Node 22.11 (los tests de web
necesitan `NODE_OPTIONS='--experimental-require-module'`; conviene ≥ 22.12).

## Cómo correr
```bash
cd engine
python3 -m pytest -q tests
python3 -m ct analizar "$CT_PRIVADO/liquidaciones/2026-08-31-19_06_13-RIVADAVIA 2069.pdf" \
  --anterior "$CT_PRIVADO/liquidaciones/2026-07-28-120402-RIVADAVIA 2069.pdf" \
  --comprobantes "$CT_PRIVADO/Comprobantes Rivadavia 2069" --manifiesto "$CT_PRIVADO/Comprobantes Rivadavia 2069/manifest.json" \
  --mes 2026-08 --excel informe.xlsx --html informe.html --marca "Consorcio Transparente"
python3 -m ct descargar listar --carpeta "$CT_PRIVADO/Comprobantes Rivadavia 2069"
```
Requisitos: Python 3.10+, `poppler-utils` (pdftotext), `pip install openpyxl pytest`. Para la app: Node (npx wrangler).
