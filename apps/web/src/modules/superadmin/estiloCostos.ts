// Plata y números (Descuentos, Precios y campañas, Costos, Orbi y Wizard): lo que suman a la hoja común (./estilo.ts).
// Una idea para las cinco: el número manda, lo que está por pasarse va primero y con color, y lo demás se queda quieto.
export const ESTILO_COSTOS = `
/* ─── Lo que comparten ─────────────────────────────────────────────────────── */
/* La barra de algo que no pide nada es gris: el azul queda para lo que se toca y el color, para lo que hay que mirar. */
.sa-panel { --co-barra: color-mix(in srgb, var(--color-text) 34%, var(--color-bg)); }
@media (min-width: 769px) { .co-aire > :not(.sa-encabezado) ~ :not(.sa-velo, .sa-flotante) { margin-top: 14px; } }
/* Lo que ya no corre se lee igual, sin reclamar nada. */
.co-lista tr:has([data-quieto]) :is(td, b, span, strong):not(.sa-apagado) { color: var(--color-muted); }
.co-lista .sa-fila:has([data-quieto]) :is(.sa-fila-titulo, .sa-monto) { color: var(--color-muted); }
.co-lista tr:has([data-quieto]) b, .co-lista .sa-fila [data-quieto] { font-weight: 550 !important; }
/* Sobre la fila marcada, el gris más claro no llega a leerse bien. */
@media (hover: hover) { :is(.co-aire, .co-lista) .sa-tabla tr[data-toca]:hover .sa-apagado { color: var(--color-muted); } }
.co-indice { display: inline-flex; align-items: center; gap: 10px; }
.co-indice u { display: block; width: 72px; height: 6px; border-radius: 3px; background: var(--color-surface-alt); text-decoration: none; overflow: hidden; }
.co-indice i { display: block; height: 100%; border-radius: 3px; background: var(--co-barra); }
.co-indice b { min-width: 4ch; font-weight: 600; color: var(--color-text); text-align: right; }
.co-indice[data-tono="amber"] i { background: var(--color-warning); }
.co-indice[data-tono="red"] i { background: var(--color-error); }
.co-indice[data-tono="amber"] b { color: var(--chip-warning-fg); }
.co-indice[data-tono="red"] b { color: var(--chip-error-fg); }
.co-entero { white-space: normal; }
/* El estado va después de una columna alineada a la derecha: sin este aire se le pega. */
@media (min-width: 1240px) { .co-campanias .sa-tabla :is(th, td):nth-child(7) { padding-left: 32px; } .co-codigos .sa-tabla :is(th, td):nth-child(4) { padding-left: 26px; } }
/* El interruptor: prendido, lleno y azul; apagado, hueco. Se distingue también sin ver el color. */
.sa-panel input.co-llave[type="checkbox"] { appearance: none; -webkit-appearance: none; position: relative; flex: none; width: 42px; height: 24px; margin: 0; border: 2px solid var(--color-subtle); border-radius: 12px; background: transparent; cursor: pointer; transition: background-color 160ms ease, border-color 160ms ease; }
.sa-panel input.co-llave[type="checkbox"]::before { content: ''; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--color-subtle); transition: transform 160ms ease, background-color 160ms ease; }
.sa-panel input.co-llave[type="checkbox"]:checked { border-color: var(--color-primary); background: var(--color-primary); }
.sa-panel input.co-llave[type="checkbox"]:checked::before { transform: translateX(18px); background: var(--color-on-primary); }
.sa-panel [data-trabado] input.co-llave[type="checkbox"]:not(:checked) { border: 2px dashed var(--color-border-strong); cursor: not-allowed; }
.sa-panel [data-trabado] input.co-llave[type="checkbox"]:not(:checked)::before { background: var(--color-border-strong); }

/* ─── Cuadros ──────────────────────────────────────────────────────────────── */
/* Los formularios largos dejan sus botones siempre a la vista. */
.co-firme { position: sticky; bottom: 0; z-index: 1; display: grid; gap: 12px; margin: 4px -24px -24px; padding: 14px 24px 18px; border-top: 1px solid var(--color-border); background: var(--color-bg); }
.co-al-lado { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
.co-suelto { display: inline-flex; flex-wrap: wrap; gap: 0 12px; }
/* Un error se lee como error, no como una pista más. */
.co-mal label > span:last-child { color: var(--chip-error-fg) !important; }
.co-linea { display: flex; align-items: center; gap: 10px 14px; flex-wrap: wrap; font-weight: 400; }
.co-interruptor { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 3px 12px; align-items: center; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); cursor: pointer; }
.co-interruptor > .sa-nota { grid-column: 2; }
/* Varios precios de una vez: el nombre a la izquierda, un campo por columna y los rótulos una sola vez, arriba. */
.co-editar { display: grid; grid-template-columns: 92px repeat(var(--cols), minmax(0, 1fr)); gap: 18px 12px; align-items: start; }
.co-editar[data-grupos] { grid-template-columns: minmax(0, 1.55fr) repeat(var(--cols), minmax(0, 1fr)); }
.co-editar > div, .co-editar > fieldset { display: contents; }
.co-editar legend { padding: 0; }
.co-editar-cab > span { align-self: end; margin-bottom: -10px; font-size: 13px; line-height: 1.4; color: var(--color-muted); }
.co-editar-cab > span b { display: block; font-size: 14px; font-weight: 600; color: var(--color-text); }
.co-editar-nombre { padding-top: calc((var(--sa-campo) - 20px) / 2) !important; font-size: 14px; font-weight: 600; line-height: 20px; color: var(--color-text); }
.co-editar-nombre small { display: block; font-size: 13px; font-weight: 400; line-height: 1.4; color: var(--color-muted); text-wrap: pretty; }
.co-editar-campo { min-width: 0; }
.co-editar-campo input { width: 100%; }
.co-editar-campo small { display: block; margin-top: 5px; font-size: 13px; line-height: 1.4; color: var(--color-muted); text-wrap: balance; }
.co-editar-fijo { display: flex; align-items: center; min-height: var(--sa-campo); font-size: 14px; color: var(--color-muted); }

/* ─── Descuentos ───────────────────────────────────────────────────────────── */
/* El código es lo que se busca y se copia: es lo único grande de la fila. */
.co-codigo { display: inline-flex; align-items: center; gap: 4px; }
.co-codigo b { font-size: 17px; font-weight: 750; letter-spacing: -0.015em; line-height: 1.3; color: var(--color-text); white-space: nowrap; }
.co-fila-codigo { font-size: 18px; font-weight: 750; letter-spacing: -0.02em; }
.co-copiar { display: grid; place-items: center; width: 30px; height: 30px; margin: -6px 0; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--color-subtle); }
.co-copiar[data-hecho] { color: var(--color-success); }
@media (hover: hover) { .co-copiar:not([data-hecho]):hover { background: var(--color-surface-alt); color: var(--color-primary); } }
.co-rebaja { font-size: 15px; font-weight: 700; letter-spacing: -0.01em; color: var(--color-text); }
.co-trato { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px 20px; flex-wrap: wrap; }
.co-trato strong { display: block; font-size: 52px; font-weight: 800; line-height: 0.95; letter-spacing: -0.06em; font-variant-numeric: normal; color: var(--color-text); }
.co-trato > div > span { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 12px; margin-top: 8px; font-size: 14px; color: var(--color-muted); }
.sa-cuadro input.co-campo-codigo { width: 100%; height: 50px !important; font-size: 21px !important; font-weight: 750; letter-spacing: -0.005em; }
.sa-cuadro input.co-campo-codigo::placeholder { font-weight: 450; }
.co-queda { margin-left: 4px; font-size: 14px; color: var(--color-muted); }
.co-queda strong { margin: 0 3px 0 6px; font-size: 22px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; color: var(--color-text); }
.co-queda[data-mal] strong { color: var(--chip-error-fg); }
/* Los destinatarios de un correo, adentro de un solo campo. */
.co-mails { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-height: var(--sa-campo); padding: 5px 6px 5px 12px; border: 1px solid var(--color-border-strong); border-radius: 9px; background: var(--color-bg); }
.co-mails:has(> span) { padding-left: 6px; }
.co-mails:has(> input:focus) { border-color: var(--color-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent); }
.sa-cuadro .co-mails > input:focus { outline: none; box-shadow: none; }
.co-mails > span { display: inline-flex; align-items: center; gap: 2px; max-width: 100%; padding-left: 9px; border-radius: 7px; background: var(--color-surface-alt); color: var(--color-text); font-size: 13px; line-height: 26px; }
.co-mails > span > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.co-mails > span button { flex: none; display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 7px; background: transparent; color: var(--color-muted); }
.co-mails > input { flex: 1; min-width: 150px; height: 26px; padding: 0; border: 0; outline: none; background: transparent; color: var(--color-text); font-family: inherit; font-size: 14px; }
.co-mails > input::placeholder { color: var(--color-subtle); opacity: 1; }
.co-ofrecer { display: grid; gap: 10px; padding-top: 18px; border-top: 1px solid var(--color-border); }
.co-ofrecer > * { margin: 0; }
.co-ofrecer-pie { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px 16px; }

/* ─── Precios ──────────────────────────────────────────────────────────────── */
.co-listas { display: grid; gap: 40px 64px; align-items: start; }
.co-listas > :first-child { max-width: 560px; }
@media (min-width: 1200px) { .co-listas { grid-template-columns: minmax(0, 5fr) minmax(0, 8fr); } .co-listas > :first-child { max-width: none; } }
.co-precios { width: 100%; border-collapse: collapse; }
.co-precios th { font-weight: 400; text-align: left; }
.co-precios thead th { padding: 10px 0 10px 28px; font-size: 13px; line-height: 1.4; color: var(--color-muted); vertical-align: bottom; border-bottom: 1px solid var(--color-border); }
.co-precios thead th b { display: block; font-weight: 600; color: var(--color-text); }
.co-precios :is(td, thead th:not(:first-child)) { text-align: right; }
.co-precios tbody :is(th, td) { padding: 12px 0 13px 28px; font-size: 14px; line-height: 1.4; vertical-align: baseline; border-bottom: 1px solid var(--color-border); }
.co-precios tbody tr:last-child :is(th, td) { border-bottom: 0; }
.co-precios tr > :first-child { padding-left: 0; }
.co-precios tbody th { font-weight: 600; color: var(--color-text); }
.co-precios td b { display: block; font-size: 20px; font-weight: 750; letter-spacing: -0.035em; line-height: 1.3; color: var(--color-text); white-space: nowrap; }
.co-precios small { display: block; font-size: 13px; font-weight: 400; line-height: 1.45; color: var(--color-muted); text-wrap: pretty; }
.co-precios tr[data-suma] td b { font-size: 15px; font-weight: 600; letter-spacing: -0.015em; }

/* ─── Costos ───────────────────────────────────────────────────────────────── */
.co-controles { display: flex; align-items: center; gap: 10px; }
.co-total { display: grid; grid-template-columns: minmax(250px, 5fr) minmax(0, 9fr); gap: 24px 48px; align-items: end; padding: 8px 0 4px; }
.co-total > div > span { display: block; font-size: 14px; font-weight: 500; color: var(--color-muted); }
.co-total strong { display: block; margin-top: 6px; font-size: clamp(44px, 4.6vw, 60px); font-weight: 800; line-height: 1; letter-spacing: -0.055em; font-variant-numeric: normal; color: var(--color-text); white-space: nowrap; }
.co-total strong small { font-size: 0.36em; font-weight: 500; letter-spacing: 0; color: var(--color-muted); vertical-align: 0.95em; margin-right: 0.1em; }
.co-total p { margin: 12px 0 0; font-size: 14px; color: var(--color-muted); }
.co-total p b { font-weight: 600; color: var(--color-text); }
.co-total-carga { min-height: 150px; }
.co-meses { display: flex; align-items: flex-end; gap: 14px; height: 148px; margin: 0; padding: 0; list-style: none; }
.co-meses li { flex: 1; min-width: 0; max-width: 76px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; font-size: 13px; line-height: 1.3; }
.co-meses:not([data-muchos]) { justify-content: flex-end; }
.co-meses b { font-weight: 500; color: var(--color-muted); margin-bottom: 5px; white-space: nowrap; }
.co-meses b em { display: none; font-style: normal; }
.co-meses i { flex: none; display: block; min-height: 2px; border-radius: 3px 3px 0 0; background: var(--color-border-strong); }
.co-meses span { margin-top: 6px; color: var(--color-muted); }
.co-meses li:last-child :is(b, span) { font-weight: 600; color: var(--color-text); }
.co-meses li:last-child i { background: var(--chart-1); }
/* Doce meses en una ventana angosta: el monto va sin centavos (el exacto queda al pasar el mouse). */
@media (max-width: 1360px) {
  .co-meses[data-muchos] { gap: 8px; }
  .co-meses[data-muchos] li:not(:last-child) b > span { display: none; }
  .co-meses[data-muchos] li:not(:last-child) b em { display: inline; }
  .co-meses[data-muchos] li:last-child b { align-self: flex-end; }
}
.co-gasto { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 40px 64px; align-items: start; }
@media (max-width: 1199px) {
  .co-gasto { grid-template-columns: minmax(0, 1fr); }
  .co-gasto > .sa-columna { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 40px; align-items: start; }
}
.co-trazo { display: inline-block; vertical-align: middle; }
.co-trazo polyline { stroke: var(--color-subtle); }
.co-trazo circle { fill: var(--color-text); }
.co-sube { font-weight: 500; color: var(--chip-error-fg); white-space: nowrap; }
.co-baja { color: var(--color-body); white-space: nowrap; }
.co-medidas { display: grid; gap: 18px; }
.sa-medidor > b small { display: block; margin-top: 1px; font-size: 13px; font-weight: 400; color: var(--color-muted); }
:is(.co-medidas, .co-cupo) .sa-medidor:not([data-tono]) > div > i { background: var(--co-barra); }
.co-medidas .sa-medidor > span { font-size: 15px; font-weight: 600; color: var(--color-text); }
.co-medidas .sa-medidor[data-tono="amber"] > span { color: var(--chip-warning-fg); }
.co-medidas .sa-medidor[data-tono="red"] > span { color: var(--chip-error-fg); }
.co-alerta > div { position: relative; }
.co-alerta[data-pendiente] > div { padding-left: 18px; }
.co-alerta[data-pendiente] > div::before { content: ''; position: absolute; left: 0; top: 6px; width: 8px; height: 8px; border-radius: 50%; background: var(--color-warning); }
.co-alerta[data-pendiente] b { font-weight: 600; }
.co-alerta:not([data-pendiente]) b { font-weight: 400; color: var(--color-body); }
/* Un botón que se lee como texto: en una lista de avisos, tres con borde pesaban más que los avisos. */
@media (hover: hover) { .co-liso:hover { text-decoration: underline; text-underline-offset: 3px; } }
.co-panel { display: inline-block; margin-top: 2px; font-size: 13.5px; font-weight: 500; }
/* Lo que está por pasarse: arriba, de lo más lleno a lo menos, con las barras una debajo de la otra. */
.co-apretados { margin: 0 0 32px; padding: 0; list-style: none; }
.co-apretados li { display: grid; grid-template-columns: 74px minmax(0, 5fr) minmax(0, 7fr) 172px; gap: 4px 20px; align-items: center; padding: 11px 0; border-bottom: 1px solid var(--color-border); }
.co-apretados strong { font-size: 28px; font-weight: 800; letter-spacing: -0.05em; line-height: 1.1; font-variant-numeric: normal; color: var(--chip-warning-fg); }
.co-apretados b { display: block; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
.co-apretados small, .co-apretados li > span { display: block; font-size: 13px; line-height: 1.4; color: var(--color-muted); }
.co-apretados li > span { text-align: right; }
.co-apretados u { display: block; height: 8px; border-radius: 4px; background: var(--color-surface-alt); text-decoration: none; overflow: hidden; }
.co-apretados u i { display: block; height: 100%; border-radius: 4px; background: var(--color-warning); }
.co-apretados li[data-tono="red"] strong { color: var(--chip-error-fg); }
.co-apretados li[data-tono="red"] u i { background: var(--color-error); }
/* Y abajo todo lo demás, servicio por servicio y sin barras: se consulta. */
.co-usos { columns: 3 270px; column-gap: 56px; }
.co-uso { break-inside: avoid; padding-bottom: 28px; }
.co-uso h3 { margin: 0 0 3px; padding-bottom: 7px; border-bottom: 1px solid var(--color-border); font-size: 14px; font-weight: 600; color: var(--color-text); }
.co-uso-cuerpo { margin: 0; }
.co-uso-cuerpo > div { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; padding: 6px 0; font-size: 14px; line-height: 1.4; }
.co-uso-cuerpo dt { min-width: 0; color: var(--color-body); }
.co-uso-cuerpo dt small { display: block; font-size: 13px; color: var(--color-muted); }
.co-uso-cuerpo dd { flex: none; margin: 0; color: var(--color-text); text-align: right; }
.co-uso-cuerpo dd[data-tono] { font-weight: 600; color: var(--chip-warning-fg); }
.co-uso-cuerpo dd[data-tono="red"] { color: var(--chip-error-fg); }

/* ─── Orbi ─────────────────────────────────────────────────────────────────── */
.co-vistas { min-width: 0; margin-top: -8px; }
/* Andando es un renglón. */
.co-orbi { display: flex; align-items: center; justify-content: space-between; gap: 10px 24px; flex-wrap: wrap; }
.co-orbi-que { flex: 1 1 320px; display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 16px; min-width: 0; }
.co-orbi h2 { margin: 0; font-size: 18px; font-weight: 750; letter-spacing: -0.032em; line-height: 1.3; color: var(--color-text); }
.co-orbi-que > .sa-nota { font-size: 14px; }
/* Apagado, no se puede no ver. */
.co-orbi[data-mal] { display: grid; gap: 24px; padding: 30px 32px; border-radius: 14px; background: var(--color-error); color: var(--color-on-primary); }
.co-orbi[data-mal] :is(h2, p, dt, dd, a) { color: inherit; }
.co-orbi[data-mal] .co-orbi-que { display: grid; gap: 10px; }
.co-orbi[data-mal] h2 { font-size: clamp(34px, 4vw, 52px); font-weight: 800; letter-spacing: -0.055em; line-height: 1; }
.co-orbi[data-mal] .co-orbi-que > p { margin: 0; max-width: 74ch; font-size: 15px; line-height: 1.5; overflow-wrap: anywhere; }
.co-orbi[data-mal] .co-orbi-que > h2 + p { font-size: 18px; font-weight: 600; line-height: 1.4; letter-spacing: -0.015em; }
.co-orbi-datos { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px 32px; margin: 12px 0 0; }
.co-orbi-datos dt { font-size: 14px; line-height: 1.4; }
.co-orbi-datos dd { margin: 1px 0 0; font-size: 15px; font-weight: 650; line-height: 1.4; overflow-wrap: anywhere; }
.co-orbi-ayuda { display: inline-flex; align-items: center; gap: 6px; justify-self: start; font-size: 15px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.co-orbi-hacer { display: flex; align-items: center; gap: 12px 20px; flex-wrap: wrap; }
.co-orbi-hacer .sa-nota { flex: 1 1 320px; max-width: 74ch; }
.co-orbi[data-mal] :focus-visible { outline-color: var(--color-on-primary); }
/* Vacío no ocupa lugar, pero sigue estando: así el lector de pantalla anuncia lo que aparezca. */
.co-orbi-resultado:empty { position: absolute; }

/* ─── Wizard ───────────────────────────────────────────────────────────────── */
/* El número que importa, grande; los otros lo acompañan apoyados en la misma línea. */
@media (min-width: 769px) {
  .co-manda .sa-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .co-manda .sa-grid:has(> :nth-child(4):last-child) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .co-manda .sa-kpi-acento { grid-column: 1 / -1; }
  .co-manda .sa-kpi-acento + .sa-kpi { padding-left: 0; }
  .co-manda .sa-kpi-valor { font-size: 24px; letter-spacing: -0.04em; }
  .co-manda .sa-kpi-acento .sa-kpi-valor { font-size: 52px; line-height: 1; letter-spacing: -0.06em; }
}
@media (min-width: 1200px) {
  .co-manda .sa-grid { grid-template-columns: minmax(0, 1.5fr) repeat(4, minmax(0, 1fr)); }
  .co-manda .sa-grid:has(> :nth-child(4):last-child) { grid-template-columns: minmax(0, 1.5fr) repeat(3, minmax(0, 1fr)); }
  .co-manda .sa-kpi-acento { grid-column: auto; }
  .co-manda .sa-kpi-acento + .sa-kpi { padding-left: 24px; }
  .co-manda .sa-kpi:not(.sa-kpi-acento) { padding-top: 25px; }
}
/* Dónde se cae la gente: lo que sigue va apagado y la peor caída es lo único con color. Se ve antes de leer. */
.co-embudo { display: grid; gap: 14px; margin: 0; padding: 4px 0 0; list-style: none; }
.co-embudo li { display: grid; grid-template-columns: minmax(0, 1fr) auto 88px; align-items: baseline; gap: 5px 12px; font-size: 14px; }
.co-paso { font-weight: 500; color: var(--color-text); }
.co-caida { font-size: 13px; color: var(--color-muted); white-space: nowrap; }
.co-caida em { font-style: normal; }
.co-cuantos { display: flex; align-items: baseline; justify-content: flex-end; gap: 8px; }
.co-cuantos b { font-size: 16px; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
.co-cuantos small { min-width: 5ch; font-size: 13px; color: var(--color-muted); text-align: right; }
.co-tramo { grid-column: 1 / -1; display: flex; gap: 2px; height: 22px; }
.co-tramo i, .co-tramo u { display: block; height: 100%; border-radius: 4px; text-decoration: none; }
.co-tramo i { background: color-mix(in srgb, var(--chart-1) 34%, var(--color-bg)); }
.co-tramo u { background: var(--color-surface-alt); }
.co-embudo li[data-peor] .co-paso { font-weight: 700; }
.co-embudo li[data-peor] .co-caida { font-size: 15px; font-weight: 700; letter-spacing: -0.01em; color: var(--chip-error-fg); }
.co-embudo li[data-peor] .co-tramo u { background: var(--color-error); }
/* Qué se puede crear: el nombre, cómo está y, abajo, qué pasa por estar así. */
.co-modulos { max-width: 560px; margin: -8px 0 0; }
.co-modulos > label { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 3px 12px; padding: 14px 0; border-bottom: 1px solid var(--color-border); cursor: pointer; }
.co-modulos > label[data-trabado] { cursor: default; }
.co-modulos > label:last-of-type { border-bottom: 0; }
/* Para quien solo mira: el mismo renglón, sin la llave. */
.co-modulos > .co-quieto { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 3px 12px; padding: 14px 0; border-bottom: 1px solid var(--color-border); }
.co-modulos > .co-quieto:last-of-type { border-bottom: 0; }
.co-modulos b { font-size: 15px; font-weight: 650; letter-spacing: -0.01em; line-height: 1.4; color: var(--color-text); }
.co-modulos em { font-style: normal; font-size: 14px; font-weight: 600; color: var(--color-text); }
.co-modulos em[data-cerrado] { font-weight: 400; color: var(--color-muted); }
.co-modulos small { grid-column: 1 / -1; font-size: 13px; line-height: 1.45; color: var(--color-muted); text-wrap: pretty; }
.co-pie { padding: 14px 0 0; border-top: 1px solid var(--color-border); line-height: 1.7; }
.co-pie .sa-codigo { -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.co-elegido { color: var(--chip-primary-fg) !important; font-weight: 650; }
/* De dónde sale el número: queda pegado abajo, a la vista de la fila que se tocó. */
@media (min-width: 769px) { .co-friccion > .sa-solo-compu { position: sticky; bottom: 0; z-index: 2; } }
.co-desglose { display: grid; gap: 10px; padding: 18px 0 20px; border-top: 1px solid var(--color-border-strong); background: var(--sa-suelo); }
.co-desglose .sa-reparto { max-width: 620px; }
.co-cuatro .sa-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.co-cuatro .sa-kpi:nth-child(odd) { padding-left: 0; }
.co-cuatro .sa-kpi-valor { font-size: 26px; }
.co-senales { margin-top: 22px; border-top: 1px solid var(--color-border); }
.co-senales .sa-renglon > div { max-width: 460px; }
.co-senales .sa-renglon > :last-child { margin-left: auto; }
.co-senales .sa-monto { font-size: 18px; }
.co-votos { display: inline-flex; gap: 16px; font-size: 15px; font-weight: 600; color: var(--color-text); }
.co-votos > span { display: inline-flex; align-items: center; gap: 6px; }
.co-votos svg { color: var(--color-muted); }
.co-pregunta { display: block; max-width: 480px; line-height: 1.45; color: var(--color-text); }

/* ─── Orbi · Uso ───────────────────────────────────────────────────────────── */
.co-voto { display: inline-flex; vertical-align: middle; }
.co-mes { display: inline-flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 500; color: var(--color-body); }
.co-grupos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 32px 56px; }
.co-grupos .sa-datos { margin-top: 8px; }
.co-grupos dt { color: var(--color-text); }
.co-grupos dt small { display: block; font-size: 13px; line-height: 1.4; color: var(--color-muted); }
.co-cupo-de { display: inline-flex; align-items: center; justify-content: flex-end; gap: 6px 14px; flex-wrap: wrap; }
.co-volver { display: inline-flex; align-items: center; gap: 6px; margin-left: -2px; padding: 4px 8px 4px 0; border: 0; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1.4; }
@media (hover: hover) { .co-volver:hover { color: var(--color-text); } }
.co-nombre { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; margin: 6px 0 0; font-size: 26px; font-weight: 800; letter-spacing: -0.045em; line-height: 1.2; color: var(--color-text); }
.co-nombre span { font-size: 14px; font-weight: 400; letter-spacing: 0; color: var(--color-muted); }
.co-cupo { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 20px 56px; align-items: end; }
.co-cupo .sa-cifra { margin-bottom: 14px; }
.co-cupo .sa-cifra strong { letter-spacing: -0.045em; }
.co-nada { margin: 0; font-size: 14px; color: var(--color-muted); }
/* Cada mensaje es un renglón que se abre. En la compu, en columnas. */
.co-fichas { margin: 0; padding: 0; list-style: none; }
.co-ficha { position: relative; display: grid; grid-template-columns: 126px minmax(110px, 1fr) minmax(130px, 1.4fr) 50px 62px 66px 80px 86px 108px 16px; align-items: center; gap: 0 18px; width: 100%; min-height: 58px; padding: 8px 0; border: 0; border-bottom: 1px solid var(--color-border); background: transparent; color: var(--color-body); font: inherit; font-size: 13.5px; line-height: 1.4; text-align: left; }
.co-ficha-cab { min-height: 0; padding-top: 10px; padding-bottom: 10px; font-size: 12.5px; font-weight: 500; color: var(--color-muted); }
.co-ficha small { display: block; font-size: 12.5px; color: var(--color-muted); white-space: nowrap; }
.co-ficha em { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); font-style: normal; white-space: nowrap; }
.co-solo-angosto { display: none; }
.co-f-quien, .co-f-tools { min-width: 0; overflow-wrap: anywhere; color: var(--color-text); }
.co-ficha-cab > span { color: var(--color-muted); }
.co-f-nums { display: contents; }
.co-f-nums > span, .co-f-costo { text-align: right; }
.co-ficha > svg { color: var(--color-subtle); transition: transform 160ms ease; }
.co-ficha[aria-expanded="true"] > svg { transform: rotate(180deg); }
.co-fichas li[data-abierta] .co-ficha { border-bottom-color: transparent; }
@media (hover: hover) { button.co-ficha:hover { background: var(--color-surface); } }
.co-ficha-detalle { display: grid; gap: 22px; padding: 6px 0 28px; border-bottom: 1px solid var(--color-border-strong); }
.co-ficha-detalle > * { min-width: 0; }
.co-datos { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px 20px; margin: 6px 0 0; }
.co-datos .co-ancho { grid-column: span 2; }
.co-datos dt { font-size: 13px; color: var(--color-muted); }
.co-datos dd { margin: 0; font-weight: 500; color: var(--color-text); overflow-wrap: anywhere; }
.co-vueltas { margin: 6px 0 0; padding: 0; list-style: none; }
.co-vueltas > li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; padding: 11px 0; border-top: 1px solid var(--color-border); }
.co-vueltas > li > b { font-weight: 500; color: var(--color-text); overflow-wrap: anywhere; }
.co-vueltas > li > .sa-nota, .co-vueltas ul { grid-column: 1 / -1; }
.co-vuelta-ms { font-weight: 500; color: var(--color-text); }
.co-vueltas ul { display: flex; flex-wrap: wrap; gap: 6px 20px; margin: 6px 0 0; padding: 0; list-style: none; }
.co-vueltas ul li { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.co-mas { padding: 14px 0 0; }
.co-charla { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; list-style: none; }
.co-charla li { max-width: 86%; }
.co-charla li[data-de="orbi"] { align-self: flex-end; }
.co-charla small { display: block; margin: 0 4px 4px; font-size: 12.5px; color: var(--color-muted); }
.co-charla small b { font-weight: 600; color: var(--color-body); }
.co-charla p { margin: 0; padding: 10px 14px; border-radius: 14px 14px 14px 4px; background: var(--color-surface-alt); color: var(--color-text); font-size: 14.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.co-charla li[data-de="orbi"] p { border-radius: 14px 14px 4px 14px; background: var(--color-primary); color: var(--color-on-primary); }
.co-motivos { margin: 0; padding: 0; border: 0; }
.co-motivos legend { padding: 0 0 4px; font-size: 14px; font-weight: 600; color: var(--color-text); }
.co-motivos label { display: flex; align-items: flex-start; gap: 12px; padding: 10px 0; cursor: pointer; }
.co-motivos label + label { border-top: 1px solid var(--color-border); }
.co-motivos input { flex: none; width: 18px; height: 18px; margin: 1px 0 0; accent-color: var(--color-primary); }
.co-motivos b { display: block; font-weight: 500; color: var(--color-text); }
.co-motivos small { display: block; font-size: 13px; line-height: 1.45; color: var(--color-muted); }

/* Sin lugar para diez columnas, el mensaje se cuenta en dos renglones (tres en
   el celular) y las cifras chicas quedan adentro, al abrirlo. */
@media (max-width: 1360px) {
  .co-ficha-cab { display: none; }
  .co-solo-angosto { display: block; }
  .co-ficha { grid-template-columns: minmax(0, 1fr) 336px auto 16px; gap: 2px 16px; padding: 12px 0; align-items: baseline; }
  .co-ficha > svg { grid-area: 1 / 4 / span 2 / 5; align-self: center; }
  .co-f-tools { grid-area: 1 / 1; font-size: 14.5px; font-weight: 500; }
  .co-f-quien { grid-area: 2 / 1; color: var(--color-muted); }
  .co-ficha .co-f-quien small { display: inline; font-size: inherit; white-space: normal; }
  .co-ficha .co-f-quien small::before { content: ' · '; }
  .co-f-nums { grid-area: 1 / 2; display: flex; flex-wrap: wrap; gap: 0 12px; color: var(--color-muted); }
  .co-f-nums > span { text-align: left; }
  .co-f-nums small { display: none; }
  .co-ficha em { position: static; width: auto; height: auto; overflow: visible; clip-path: none; }
  .co-f-fecha { grid-area: 2 / 2; color: var(--color-muted); }
  .co-f-costo { grid-area: 1 / 3; }
  .co-f-estado { grid-area: 2 / 3; text-align: right; }
}

/* ═══ Teléfonos ═════════════════════════════════════════════════════════════ */
@media (max-width: 768px) {
  .co-manda .sa-grid, .co-cuatro .sa-grid { gap: 0 !important; }
  .co-manda .sa-kpi:last-child { grid-column: auto; }
  /* Los !important son porque globals.css fija en el teléfono las columnas, el aire y el tamaño de todas las cifras. */
  :is(.co-manda, .co-cuatro) .sa-kpi { padding: 14px 16px !important; }
  .co-par .sa-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  .co-manda .sa-kpi-acento .sa-kpi-valor { font-size: 38px !important; line-height: 1.05; }

  /* Cuadros: los dos botones en un renglón, arriba del borde redondo del teléfono. */
  .sa-cuadro:has(.co-firme) { padding-bottom: 0; }
  .co-firme { margin: 4px -20px -24px; padding: 12px 20px calc(14px + env(safe-area-inset-bottom, 0px)); }
  .sa-cuadro .co-firme .sa-acciones { flex-direction: row; flex-wrap: nowrap; }
  .sa-cuadro .co-firme .sa-acciones > button { flex: 1 1 0; width: auto; padding: 0 10px !important; }
  .sa-cuadro .co-firme .sa-acciones > button:last-child { flex-grow: 1.7; }
  .co-al-lado { grid-template-columns: minmax(0, 1fr); }
  .co-interruptor { min-height: 44px; font-size: 15px; grid-template-columns: minmax(0, 1fr) auto; }
  .co-interruptor > input { grid-area: 1 / 2; }
  .co-interruptor > .sa-nota { grid-column: 1 / -1; }
  .co-editar, .co-editar[data-grupos] { grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 6px 10px; }
  .co-editar-nombre { grid-column: 1 / -1; padding: 0 0 2px !important; font-size: 15px; }
  .co-editar > * + * > .co-editar-nombre { margin-top: 14px; }
  .co-editar > * + * + * > .co-editar-nombre { padding-top: 14px !important; border-top: 1px solid var(--color-border); }
  .co-editar-cab > :first-child { display: none; }
  .co-editar-cab > span { margin-bottom: 0; }
  .co-editar-campo input { padding: 0 11px !important; }
  .sa-panel input.co-llave[type="checkbox"] { width: 51px; height: 31px; border-radius: 16px; }
  .sa-panel input.co-llave[type="checkbox"]::before { top: 4px; left: 4px; width: 19px; height: 19px; }
  .sa-panel input.co-llave[type="checkbox"]:checked::before { transform: translateX(20px); }

  /* Descuentos */
  .co-trato > button { width: 100%; }
  .co-queda { margin-left: 0; }
  .sa-cuadro input.co-campo-codigo { height: 54px !important; }
  .co-mails { gap: 4px 6px; padding-block: 1px; }
  .co-mails > span { margin: 4px 0; font-size: 14.5px; line-height: 36px; }
  .co-mails > span button { width: 36px; height: 36px; }
  .co-mails > input { height: 44px; font-size: 16px; }
  .co-ofrecer-pie { flex-direction: column; align-items: stretch; }

  /* Precios: la tabla entra entera, así que en el teléfono sigue siendo una tabla. */
  .co-listas { gap: 24px; }
  .co-listas > :first-child { max-width: none; }
  .co-precios thead th { padding-top: 13px; }
  .co-precios :is(thead, tbody) tr > :not(:first-child) { padding-left: 10px; }
  .co-precios :is(thead, tbody) tr > :first-child { padding-left: 16px; }
  .co-precios :is(thead, tbody) tr > :last-child { padding-right: 16px; }
  .co-precios td b { font-size: 19px; }
  .co-precios tbody th { font-size: 15px; }
  .co-precios[data-grupos], .co-precios[data-grupos] :is(thead, tbody) { display: block; }
  .co-precios[data-grupos] tr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 10px; padding: 13px 16px 14px; }
  .co-precios[data-grupos] thead tr { padding: 13px 16px 11px; }
  .co-precios[data-grupos] :is(tbody, tr + tr) { border-top: 1px solid var(--color-border); }
  .co-precios[data-grupos] tr > * { display: block; padding: 0 !important; border: 0 !important; text-align: left !important; }
  .co-precios[data-grupos] thead th:first-child { display: none; }
  .co-precios[data-grupos] tbody th { grid-column: 1 / -1; padding-bottom: 5px !important; }

  /* Costos */
  .co-controles { gap: 8px; }
  .co-controles .sa-segmentos { flex: 1; }
  .co-sync { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .co-total { grid-template-columns: minmax(0, 1fr); gap: 20px; padding: 18px 16px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .co-total strong { font-size: 46px; }
  .co-total p { margin-top: 8px; font-size: 15px; }
  .co-meses { height: 112px; gap: 8px; }
  .co-meses li { max-width: none; }
  .co-meses[data-muchos] { gap: 4px; }
  .co-meses[data-muchos] li:not(:last-child) b { visibility: hidden; }
  .co-meses[data-muchos] li > span { font-size: 12px; letter-spacing: -0.03em; }
  .co-gasto, .co-gasto > .sa-columna { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .co-gasto .sa-tabla td { padding: 0; }
  .co-panel { display: flex; align-items: center; min-height: 44px; margin: -4px 0 -14px; font-size: 14px; }
  .sa-medidor { font-size: 15px; }
  .sa-medidor > span { font-size: 14px; }
  .sa-medidor > b small { font-size: 14px; }
  /* Dos hojas: la que pide que la miren y la que se consulta. */
  .sa-bloque-cuerpo:has(> .co-usos) { display: grid; gap: 12px; padding: 0; border-radius: 0; background: transparent; overflow: visible; }
  :is(.co-apretados, .co-usos) { margin: 0 !important; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .co-apretados li:last-child { border-bottom: 0; }
  .co-apretados li { grid-template-columns: 62px minmax(0, 1fr); gap: 0 12px; padding: 13px 16px 15px; }
  .co-apretados strong { grid-row: 1 / span 2; align-self: start; }
  .co-apretados b { font-size: 16px; font-weight: 550; }
  .co-apretados li > span { grid-area: 2 / 2; font-size: 14px; text-align: left; }
  .co-apretados small { font-size: 14px; }
  .co-apretados u { grid-column: 1 / -1; margin-top: 9px; height: 6px; }
  .co-usos { columns: auto; }
  .co-uso { padding: 0; }
  .co-uso + .co-uso { border-top: 1px solid var(--color-border); }
  .co-uso-abrir { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 0 16px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; }
  .co-uso-abrir b { flex: 1; min-width: 0; font-size: 16px; font-weight: 500; color: var(--color-text); }
  .co-uso-abrir span { font-size: 14px; color: var(--color-muted); }
  .co-uso-abrir svg { flex: none; color: var(--color-subtle); transition: transform 160ms ease; }
  .co-uso-abrir[aria-expanded="true"] svg { transform: rotate(180deg); }
  .co-uso:not([data-abierto]) .co-uso-cuerpo { display: none; }
  .co-uso-cuerpo { padding: 0 16px 14px; }
  .co-uso-cuerpo > div { font-size: 15px; }
  .co-uso-cuerpo dt small { font-size: 14px; }

  /* Orbi */
  .co-vistas { order: -1; margin-top: 0; }
  .co-orbi:not([data-mal]) { padding: 14px 16px 16px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .co-orbi:not([data-mal]) .co-orbi-hacer { width: 100%; }
  .co-orbi h2 { font-size: 20px; }
  .co-orbi-hacer > button { flex: 1 1 100%; }
  .co-orbi-hacer .sa-nota { flex-basis: 100%; font-size: 14px; }
  .co-orbi[data-mal] { gap: 20px; padding: 22px 18px 20px; }
  .co-orbi[data-mal] h2 { font-size: 36px; }
  .co-orbi-datos { gap: 12px; }

  /* Wizard */
  .co-embudo { gap: 16px; }
  .co-embudo li { font-size: 15px; grid-template-columns: minmax(0, 1fr) auto 80px; gap: 6px 8px; }
  .co-paso { overflow-wrap: anywhere; }
  .co-caida, .co-embudo li[data-peor] .co-caida { font-size: 13.5px; }
  .co-cuantos { gap: 6px; }
  .co-modulos { max-width: none; margin: -14px 0 -14px; }
  .co-modulos b { font-size: 16px; }
  .co-modulos em { font-size: 15px; }
  .co-modulos small { font-size: 14px; }
  .co-cuatro { margin: 0 -16px; }
  .co-cuatro .sa-kpi-acento, .co-cuatro .sa-kpi:last-child { grid-column: auto; }
  .co-senales { margin-top: 2px; }
  .co-pie { padding: 13px 16px 15px; }
  .co-friccion .co-indice u, .co-cupo-de .co-indice u { display: none; }
  .co-friccion .sa-fila-pie { display: block; padding: 0; }
  .co-friccion .sa-flecha { transform: rotate(90deg); }
  .co-friccion .sa-fila:has(+ .sa-fila-pie) .sa-flecha { transform: rotate(-90deg); }
  .co-desglose { padding: 14px 16px 18px; border-top: 0; background: transparent; }
  .co-desglose .sa-reparto { font-size: 14px; }
  .co-pregunta { font-size: 15px; font-weight: 500; line-height: 1.4; }

  /* Orbi · Uso */
  .co-cupo { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .co-nada { padding: 15px 16px; font-size: 15px; }
  .co-mes { display: flex; }
  .co-mes span { padding-left: 4px; font-size: 15px; }
  .co-mes select { flex: 1; border-color: transparent !important; border-radius: 12px !important; }
  .co-grupos { grid-template-columns: minmax(0, 1fr); gap: 22px; }
  .co-grupos .sa-datos > div { font-size: 15px; }
  .co-cupo-de { flex-direction: column-reverse; align-items: flex-end; }
  .co-volver { min-height: 44px; font-size: 15px; color: var(--color-primary); }
  .co-nombre { margin-top: 0; padding: 0 4px; }
  .co-ficha { grid-template-columns: minmax(0, 1fr) auto 16px; gap: 2px 10px; padding: 13px 16px; }
  .co-ficha > svg { grid-area: 1 / 3 / span 3 / 4; }
  .co-f-tools { font-size: 16px; }
  .co-f-costo { grid-area: 1 / 2; font-size: 15px; }
  .co-f-quien { grid-area: 2 / 1 / 3 / 3; font-size: 14px; }
  .co-f-fecha { grid-area: 3 / 1; font-size: 14px; }
  .co-f-estado { grid-area: 3 / 2; }
  .co-f-nums { display: none; }
  /* Que respondió es lo normal: en la lista se marca solo lo que no. */
  .co-f-estado[data-tono="green"] { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .co-ficha-detalle { padding: 4px 16px 20px; border-bottom-color: var(--color-border); }
  .co-datos { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .co-mas { padding: 14px 16px; }
  .co-charla p { font-size: 16px; }
  .co-motivos label { min-height: 48px; }
}
@media (max-width: 380px) {
  .co-controles .sa-segmentos button { flex: 1 1 auto; min-width: 0; padding: 0 3px; font-size: 13px; letter-spacing: -0.01em; }
  .co-precios td b { font-size: 18px; }
  .co-precios td small { font-size: 12.5px; letter-spacing: -0.015em; white-space: nowrap; }
  /* La cantidad y el porcentaje alcanzan; «personas» lo sigue leyendo el lector de pantalla. */
  .co-caida em { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
`
