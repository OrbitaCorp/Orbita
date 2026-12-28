// Módulos, Auditoría y Sitio web: lo que estas pantallas suman a la hoja común (./estilo.ts).
// Mismas reglas y mismos nombres de color; en el celular (max-width: 768px) listas y no tarjetas.
export const ESTILO_PRODUCTO = `
/* ─── Piezas de las tres ───────────────────────────────────────────────────── */
.sa-segmentos button[aria-checked="true"] { background: var(--color-bg); color: var(--color-text); font-weight: 600; box-shadow: 0 1px 2px rgba(15,19,26,0.12); }
html.dark .sa-segmentos button[aria-checked="true"] { background: var(--color-border-strong); }
.sa-bloque-cab h3 { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.35; letter-spacing: -0.01em; color: var(--color-text); }
.pr-panel .sa-bloque-cab h3 { font-size: 18px; font-weight: 750; line-height: 1.3; letter-spacing: -0.032em; text-wrap: balance; }
/* Una acción que se lee como texto: en una lista de cuarenta filas, cuarenta botones con borde tapan lo que dice cada una. */
.pr-accion { display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 0; border: 0; background: transparent; color: var(--color-primary); font-family: inherit; font-size: 13.5px; font-weight: 550; line-height: 1.2; white-space: nowrap; text-align: left; }
.pr-accion svg { flex: none; }
.pr-accion[data-quieta] { color: var(--color-muted); font-weight: 500; }
@media (hover: hover) { .pr-accion:hover { text-decoration: underline; text-underline-offset: 3px; } .pr-accion[data-quieta]:hover { color: var(--color-text); } }
/* Qué parte de la lista se ve. */
.pr-pildoras { display: flex; gap: 2px; flex-wrap: wrap; }
.pr-pildoras button { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border: 0; border-radius: 9px; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1; white-space: nowrap; flex: none; }
.pr-pildoras button em { font-style: normal; font-size: 12.5px; font-weight: 500; }
.pr-pildoras button[aria-pressed="true"] { background: var(--color-surface-alt); color: var(--color-text); font-weight: 600; }
@media (hover: hover) { .pr-pildoras button:not([aria-pressed="true"]):hover { color: var(--color-text); background: var(--color-surface); } }
.pr-lectura { max-width: 860px; }
.pr-lectura > :is(p, ul, ol, blockquote, .md-h) { max-width: 66ch; }
/* Una cifra manda y las otras la acompañan. */
.pr-cifras { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 20px 56px; align-items: center; }
.pr-cifra { display: flex; align-items: center; gap: 18px; margin: 0; }
.pr-cifra strong { font-size: 72px; font-weight: 800; line-height: 0.9; letter-spacing: -0.065em; font-variant-numeric: normal; color: var(--color-text); }
.pr-cifra > span { font-size: 15.5px; font-weight: 650; line-height: 1.35; letter-spacing: -0.012em; color: var(--color-text); }
.pr-cifra small { display: block; margin-top: 2px; font-size: 13.5px; font-weight: 400; letter-spacing: 0; color: var(--color-muted); }
.pr-cifras dl { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); margin: 0; }
.pr-cifras dl > div { min-width: 0; padding: 0 24px; border-left: 1px solid var(--color-border); }
.pr-cifras dt { font-size: 13.5px; line-height: 1.4; color: var(--color-muted); }
.pr-cifras dd { margin: 3px 0 0; font-size: 22px; font-weight: 800; line-height: 1.2; letter-spacing: -0.04em; font-variant-numeric: normal; color: var(--color-text); }
.pr-cifras dd small { display: block; margin-top: 3px; font-size: 13px; font-weight: 400; line-height: 1.4; letter-spacing: 0; color: var(--color-muted); }

/* ─── Módulos: cómo viene cada uno ─────────────────────────────────────────── */
.pr-cab { display: flex; flex-direction: column; gap: 8px; }
.pr-guardado { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }
.pr-modulos { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--color-border-strong); }
.pr-modulo {
  position: relative; display: grid; align-items: center; gap: 5px 40px; padding: 26px 0 27px; border-bottom: 1px solid var(--color-border);
  grid-template-columns: 200px minmax(150px, 1fr) 236px 150px 16px;
  grid-template-areas: "nombre avance ritmo falta flecha" "quien avance fin falta flecha";
}
.pr-modulo > * { min-width: 0; margin: 0; }
.pr-modulo h3 { grid-area: nombre; align-self: end; font-size: 25px; font-weight: 800; letter-spacing: -0.045em; line-height: 1.1; color: var(--color-text); }
.pr-abrir { padding: 0; border: 0; background: transparent; color: inherit; font: inherit; letter-spacing: inherit; text-align: left; }
.pr-abrir::after { content: ''; position: absolute; inset: 0; }
.pr-abrir:focus-visible { outline: none; }
.pr-modulo:has(.pr-abrir:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 8px; }
.pr-modulo-quien { grid-area: quien; align-self: start; font-size: 13.5px; color: var(--color-muted); }
.pr-modulo .sa-medidor { grid-area: avance; }
.pr-modulo > .sa-estado { grid-area: ritmo; align-self: end; font-size: 14.5px; font-weight: 600; }
.pr-modulo > .sa-estado:is([data-tono="green"], [data-tono="gray"]) { font-weight: 500; }
.pr-modulo-fin { grid-area: fin; align-self: start; font-size: 13.5px; color: var(--color-muted); }
.pr-modulo-falta { grid-area: falta; display: flex; flex-direction: column; gap: 5px; font-size: 13.5px; color: var(--color-muted); }
.pr-modulo-falta b, .pr-por-confirmar b { font-weight: 700; color: var(--color-text); }
.pr-modulo > svg { grid-area: flecha; color: var(--color-subtle); }
.pr-modulo[data-sin-plan] .pr-modulo-fin { grid-area: avance; align-self: center; }
@media (hover: hover) { .pr-modulo[data-toca]:hover :is(h3, svg) { color: var(--color-primary); } }

/* El avance, semana por semana: lo hecho lleno, lo que falta confirmar en claro y una marca en la semana de hoy. */
.pr-avance { gap: 10px 14px; }
.pr-avance > b { font-weight: 500; color: var(--color-body); }
.pr-avance > span { font-size: 17px; font-weight: 800; letter-spacing: -0.035em; line-height: 1; color: var(--color-text); }
.pr-avance > div:not([data-semanas]) { height: 8px; }
.pr-avance > [data-semanas] { display: flex; gap: 3px; height: 13px; padding-bottom: 5px; border-radius: 0; background: none; overflow: visible; }
.pr-avance > [data-semanas] > span { position: relative; display: flex; flex: 1 1 0; min-width: 0; border-radius: 2px; background: var(--color-surface-alt); }
.pr-avance > [data-semanas] > span:first-child { border-radius: 4px 2px 2px 4px; }
.pr-avance > [data-semanas] > span:last-child { border-radius: 2px 4px 4px 2px; }
.pr-avance > [data-semanas] i { display: block; height: 8px; background: var(--color-primary); }
.pr-avance > [data-semanas] i:first-child { border-radius: inherit; }
.pr-avance > [data-semanas] i[data-falta] { background: color-mix(in srgb, var(--color-primary) 38%, var(--color-surface-alt)); border-radius: inherit; }
.pr-avance > [data-semanas] > span[data-hoy]::after { content: ''; position: absolute; left: 0; right: 0; bottom: -5px; height: 2px; border-radius: 1px; background: var(--color-text); }
[data-por-confirmar] { white-space: nowrap; }
[data-por-confirmar]::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 6px; border-radius: 2px; background: color-mix(in srgb, var(--color-primary) 38%, var(--color-surface-alt)); }

/* Las reglas del ciclo y lo compartido: un renglón cada una y, abierta, para leer. */
.pr-pantalla-notas { display: flex; flex-direction: column; margin-top: 24px; }
.pr-nota { min-width: 0; display: grid; grid-template-columns: 284px minmax(0, 1fr) auto; gap: 0 44px; padding: 20px 0 26px; border-top: 1px solid var(--color-border-strong); }
.pr-nota-cab { display: contents; }
.pr-nota-cab > div { min-width: 0; }
.pr-nota h3 { margin: 0; font-size: 18px; font-weight: 750; letter-spacing: -0.032em; line-height: 1.3; color: var(--color-text); text-wrap: balance; }
.pr-nota-lema { margin: 3px 0 0; font-size: 13.5px; color: var(--color-muted); }
.pr-nota-cab .pr-accion { grid-column: 3; grid-row: 1; align-self: start; min-height: 24px; }
.pr-nota-cab .pr-accion svg { transition: transform 160ms ease; }
.pr-nota-cab .pr-accion[aria-expanded="true"] svg { transform: rotate(180deg); }
.pr-nota-resumen { grid-column: 2; grid-row: 1; margin: 0; max-width: 74ch; font-size: 14px; line-height: 1.6; color: var(--color-body); text-wrap: pretty; }
.pr-nota-resumen strong { font-weight: 650; color: var(--color-text); }
.pr-nota-cuerpo { grid-column: 2 / -1; margin-top: 26px; }
.pr-nota-cuerpo[hidden] { display: none; }
.pr-corrido { columns: 2 320px; column-gap: 48px; margin: 0; padding: 0; list-style: none; font-size: 14px; line-height: 1.6; color: var(--color-body); }
.pr-corrido > * { break-inside: avoid; margin: 0 0 18px; }
.pr-corrido b { font-weight: 650; color: var(--color-text); }
.pr-reglas > li > b { display: block; font-size: 14.5px; }
ol.pr-numeradas { padding-left: 22px; list-style: decimal; }
ol.pr-numeradas li { padding-left: 4px; }
ol.pr-numeradas li::marker { font-weight: 650; color: var(--color-muted); }
.pr-corrido + .sa-subtitulo { margin: 24px 0 12px; font-size: 15px; font-weight: 700; letter-spacing: -0.02em; }
.pr-carpetas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 48px; margin-top: 26px; }
.pr-carpeta { padding: 18px 0; border-top: 1px solid var(--color-border); font-size: 14px; line-height: 1.55; color: var(--color-body); }
.pr-carpeta > b { display: block; font-size: 14.5px; font-weight: 650; color: var(--color-text); }
.pr-carpeta > p { margin: 8px 0 10px; }
.pr-ruta { display: block; font-size: 13px; line-height: 1.45; color: var(--color-muted); overflow-wrap: anywhere; }
.pr-carpeta dl { display: grid; grid-template-columns: 58px minmax(0, 1fr); gap: 4px 12px; margin: 0; font-size: 13px; line-height: 1.5; }
.pr-carpeta dt { color: var(--color-muted); }
.pr-carpeta dd { margin: 0; overflow-wrap: anywhere; }

/* ─── Un módulo por dentro ─────────────────────────────────────────────────── */
.pr-volver { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; margin: -10px 0 -12px -5px; padding: 4px 8px 4px 0; border: 0; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1.4; }
@media (hover: hover) { .pr-volver:hover { color: var(--color-text); } }
.pr-vista-cab { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 18px 32px; align-items: end; }
.pr-vista-cab h2 { margin: 0; font-size: 40px; font-weight: 800; line-height: 1.05; letter-spacing: -0.052em; color: var(--color-text); }
/* El foco llega acá solo, para que el lector de pantalla diga dónde estás: no es un botón y no se recuadra. */
.sa-panel .pr-vista-cab h2:focus-visible { outline: none; }
.pr-vista-cab p { margin: 6px 0 0; font-size: 14px; line-height: 1.5; color: var(--color-muted); }
.pr-vista-cab p strong { font-weight: 600; color: var(--color-text); }
.pr-horizonte { display: flex; align-items: center; gap: 12px; font-size: 13.5px; color: var(--color-muted); }

/* Lo de hoy: cómo viene, la tarea que toca y las decisiones que esperan. */
.pr-viene { display: flex; align-items: center; gap: 10px 30px; padding: 17px 0 18px; border-block: 1px solid var(--color-border); border-top-color: var(--color-border-strong); font-size: 13.5px; color: var(--color-muted); }
.pr-viene .pr-avance { flex: 1; grid-template-columns: auto minmax(120px, 1fr) auto; align-items: center; gap: 0 18px; }
.pr-viene .pr-avance > div { grid-column: 2; grid-row: 1; margin-top: 5px; }
.pr-viene .pr-avance > span { grid-column: 3; }
.pr-viene > .sa-estado { font-size: 14px; font-weight: 600; }
.pr-viene > .sa-estado:is([data-tono="green"], [data-tono="gray"]) { font-weight: 500; }

.pr-vista { display: grid; grid-template-columns: minmax(0, 1fr) 236px; gap: 28px 56px; align-items: start; margin-top: 8px; }
.pr-centro { display: flex; flex-direction: column; gap: 24px; min-width: 0; }
.pr-lado { display: flex; flex-direction: column; gap: 26px; min-width: 0; padding-top: 11px; }
.pr-lado .pr-nota { display: flex; flex-direction: column; padding: 0; border: 0; }
.pr-lado .pr-nota h3 { font-size: 14px; font-weight: 650; letter-spacing: -0.015em; }
.pr-lado .pr-nota-lema { display: none; }
.pr-lado .pr-nota-cab > div { order: 1; }
.pr-lado .pr-nota-resumen { order: 2; margin-top: 5px; font-size: 13px; line-height: 1.55; color: var(--color-muted); }
.pr-lado .pr-nota-resumen strong { font-weight: 600; color: var(--color-body); }
.pr-lado .pr-nota-cab .pr-accion { order: 3; align-self: flex-start; margin-top: 6px; font-size: 13px; }
.pr-lado .pr-nota-cuerpo { order: 4; margin-top: 12px; }
.pr-lado .pr-corrido { columns: auto; font-size: 13px; }
.pr-lado .pr-reglas > li > b { font-size: 13.5px; }
.pr-lado .pr-carpetas { grid-template-columns: minmax(0, 1fr); }
.pr-lado .pr-carpeta { font-size: 13px; }
.pr-lado .pr-guardado { padding-top: 18px; border-top: 1px solid var(--color-border); font-size: 13px; }
.pr-panel { display: flex; flex-direction: column; gap: 22px; }
.pr-panel:focus-visible { outline-offset: 6px; border-radius: 8px; }
.pr-intro { margin: 0; font-size: 13.5px; line-height: 1.6; color: var(--color-muted); text-wrap: pretty; }
.pr-intro strong { font-weight: 600; color: var(--color-body); }

/* El plan: una semana, sus días y sus tareas. */
.pr-semanas { border-top: 1px solid var(--color-border); }
.pr-semana { border-bottom: 1px solid var(--color-border); }
.pr-semana-cab { display: grid; grid-template-columns: minmax(0, 1fr) auto 84px; gap: 2px 20px; align-items: center; padding: 17px 0; }
.pr-semana-cab > div { min-width: 0; }
.pr-semana h3 { margin: 0; font-size: 16.5px; font-weight: 700; line-height: 1.35; letter-spacing: -0.026em; color: var(--color-text); text-wrap: pretty; }
.pr-semana small { display: block; margin-top: 1px; font-size: 13px; line-height: 1.45; color: var(--color-muted); }
.pr-semana-n { font-size: 13.5px; color: var(--color-muted); white-space: nowrap; }
.pr-semana[data-estado="hecha"] h3 { font-weight: 550; letter-spacing: -0.015em; color: var(--color-body); }
.pr-dias { padding: 0 0 10px; }
.pr-dia { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 0 14px; border-top: 1px solid var(--color-border); }
.pr-dia-nombre { padding-top: 15px; font-size: 13.5px; font-weight: 550; line-height: 1.45; color: var(--color-body); }
.pr-dia-nombre span { color: var(--color-muted); font-weight: 400; }
.pr-dia[data-hoy] .pr-dia-nombre, .pr-dia[data-hoy] .pr-dia-nombre span { color: var(--color-primary); font-weight: 650; }
.pr-dia-nada { margin: 0; padding: 15px 0; font-size: 13.5px; line-height: 1.45; color: var(--color-subtle); }
.pr-tarea { display: grid; grid-template-columns: 30px minmax(0, 1fr) 206px; gap: 0 10px; align-items: start; padding: 11px 0 13px; }
.pr-tarea + .pr-tarea { border-top: 1px solid var(--color-border); }
.pr-check { display: grid; place-items: center start; width: 30px; height: 30px; cursor: pointer; }
:is(.pr-check, .pr-verif) input[type="checkbox"] { appearance: none; -webkit-appearance: none; width: 19px; height: 19px; margin: 0; border: 1.5px solid var(--color-muted); border-radius: 6px; background: var(--color-bg) center / 13px 13px no-repeat; cursor: pointer; }
:is(.pr-check, .pr-verif) input[type="checkbox"]:checked { border-color: var(--color-primary); background-color: var(--color-primary); background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2.5 6.3 5 8.7l4.5-5'/%3E%3C/svg%3E"); }
html.dark :is(.pr-check, .pr-verif) input[type="checkbox"]:checked { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%230B1220' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2.5 6.3 5 8.7l4.5-5'/%3E%3C/svg%3E"); }
.pr-check input[type="checkbox"]:disabled { cursor: not-allowed; }
.pr-check input[type="checkbox"]:disabled:not(:checked) { border-color: var(--color-border-strong); background-color: var(--color-surface); }
.pr-check input[type="checkbox"]:disabled:checked { opacity: 0.55; }
.pr-tarea-texto { min-width: 0; padding-top: 4px; }
.pr-tarea b { display: block; font-size: 14.5px; font-weight: 600; line-height: 1.45; letter-spacing: -0.008em; color: var(--color-text); text-wrap: pretty; }
.pr-tarea p { margin: 2px 0 0; font-size: 13.5px; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }
.pr-tarea-texto small { display: block; margin-top: 3px; font-size: 13px; color: var(--color-muted); }
.pr-tarea-lado { display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; padding-top: 4px; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
.pr-tarea-lado .sa-estado { flex: 1 0 100%; font-size: 13px; white-space: normal; }
.pr-tarea-lado .pr-accion { min-height: 26px; font-size: 13px; }
.pr-tarea[data-estado="hecha"] b { font-weight: 450; color: var(--color-body); }

/* Las entradas de auditoría de un módulo. */
.pr-barra { display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; }
.pr-entradas { border-top: 1px solid var(--color-border); }
.pr-entrada { border-bottom: 1px solid var(--color-border); scroll-margin-top: 24px; }
.pr-entrada-cab .md-code { font-family: inherit; font-size: inherit; color: var(--color-text); }
.pr-entrada-cab { display: grid; grid-template-columns: minmax(0, 1fr) 206px; gap: 8px 36px; padding: 20px 0; }
.pr-entrada-cab > div { min-width: 0; }
.pr-entrada h3 { margin: 0; font-size: 16px; font-weight: 700; line-height: 1.38; letter-spacing: -0.022em; color: var(--color-text); text-wrap: pretty; }
.pr-entrada-cab p { margin: 4px 0 0; max-width: 74ch; font-size: 14px; line-height: 1.55; color: var(--color-body); text-wrap: pretty; }
.pr-entrada-cab small { display: block; margin-top: 7px; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
.pr-entrada-cab small b { font-weight: 550; color: var(--color-body); }
.pr-entrada-lado { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; padding-top: 2px; }
.pr-entrada-lado .sa-estado { align-items: baseline; font-size: 13.5px; white-space: normal; }
.pr-entrada-acc { display: flex; flex-wrap: wrap; align-items: center; gap: 0 16px; }
.pr-entrada-cuerpo { padding: 6px 0 34px; }
/* Una decisión: a la izquierda se lee, a la derecha se contesta, sin perder de vista una cosa por la otra. */
.pr-entrada-cuerpo[data-decide] { display: grid; grid-template-columns: minmax(0, 1fr) 298px; gap: 40px; align-items: start; }
.pr-respuesta { position: sticky; top: 24px; display: grid; gap: 11px; padding-top: 14px; border-top: 1px solid var(--color-border-strong); }
.pr-respuesta b { display: block; font-size: 15.5px; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
.pr-respuesta small { display: block; margin-top: 2px; font-size: 13px; line-height: 1.45; color: var(--color-muted); }
.pr-respuesta textarea { width: 100%; min-height: 148px; padding: 10px 12px; border-radius: 9px; border: 1px solid var(--color-border-strong); background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 14px; line-height: 1.5; resize: vertical; }
.pr-respuesta textarea::placeholder { color: var(--color-subtle); opacity: 1; }
.pr-respuesta-acc { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; color: var(--color-muted); }

/* El resumen de un módulo. */
.pr-dos-lados { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 36px 44px; margin-top: 14px; }
.pr-dos-lados > div { display: flex; flex-direction: column; gap: 36px; min-width: 0; }
.pr-filas > * { padding: 12px 0; }
.pr-filas > * + * { border-top: 1px solid var(--color-border); }
.pr-fila { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 18px; font-size: 14px; line-height: 1.45; }
.pr-fila > div { min-width: 0; text-wrap: pretty; }
.pr-fila b { display: block; font-weight: 550; color: var(--color-text); }
.pr-fila small { display: block; margin-top: 1px; font-size: 13px; color: var(--color-muted); }
.pr-fila > :last-child:not(:first-child) { flex: none; min-height: 0; }
#mo-abiertas { scroll-margin-top: 40px; }

/* Cargar una entrada. */
.pr-campo { display: flex; flex-direction: column; gap: 6px; font-size: 14px; font-weight: 550; color: var(--color-text); }
.pr-campo > small, .pr-ayuda { margin: 0; font-size: 13px; font-weight: 400; line-height: 1.45; color: var(--color-muted); }
.pr-ayuda strong { font-weight: 600; color: var(--color-body); }
.pr-form { display: flex; flex-direction: column; gap: 18px; }
.pr-dos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 14px; align-items: start; }
.pr-pie-fijo { position: sticky; bottom: 0; z-index: 1; margin: 20px -24px -24px; padding: 14px 24px; background: var(--color-bg); border-top: 1px solid var(--color-border); }
html.dark .pr-form :is(input, select, textarea) { color-scheme: dark; }

/* ─── Auditoría ────────────────────────────────────────────────────────────── */
.pr-cab-acciones { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sa-encabezado:has(.pr-cab-acciones) > div:first-child { flex-basis: 200px; }
.pr-cab-acciones em { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--color-primary); color: var(--color-on-primary); font-style: normal; font-size: 12px; font-weight: 650; line-height: 20px; text-align: center; }
.pr-cifra[data-alarma] strong { color: var(--color-error); }
.pr-gravedad { display: flex !important; flex-wrap: wrap; gap: 3px 16px; margin-top: 6px !important; }
.pr-kpi-avance { display: block; height: 6px; margin-top: 9px; border-radius: 3px; background: var(--color-surface-alt); overflow: hidden; }
.pr-kpi-avance i { display: block; height: 100%; border-radius: 3px; background: var(--color-primary); }
/* La gravedad en barritas: se lee igual sin ver el color. La crítica, además, va en negativo. */
.pr-sev { display: inline-flex; align-items: center; gap: 7px; flex: none; font-size: 13px; font-weight: 600; line-height: 1.4; letter-spacing: 0; white-space: nowrap; color: var(--color-muted); }
.pr-sev > i { display: inline-flex; align-items: flex-end; gap: 2px; height: 11px; }
.pr-sev > i > b { width: 3px; border-radius: 1px; background: currentColor; opacity: 0.26; }
.pr-sev > i > b[data-llena] { opacity: 1; }
.pr-sev > i > b:nth-child(1) { height: 4px; }
.pr-sev > i > b:nth-child(2) { height: 6px; }
.pr-sev > i > b:nth-child(3) { height: 8.5px; }
.pr-sev > i > b:nth-child(4) { height: 11px; }
.pr-sev[data-sev="critica"] { padding: 1px 8px 1px 7px; border-radius: 6px; background: var(--color-error); color: var(--color-bg); }
.pr-sev[data-sev="alta"] { color: var(--chip-error-fg); }
.pr-sev[data-sev="media"] { color: var(--chip-warning-fg); }
.pr-sev[data-sev="baja"] { color: var(--color-body); font-weight: 500; }
.pr-sev[data-sev="info"] { font-weight: 500; }

.pr-grupos { display: flex; flex-direction: column; gap: 40px; }
.pr-grupo { border-top: 1px solid var(--color-border-strong); }
.pr-grupo-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 14px 0 6px; }
.pr-grupo-cab h2 { margin: 0; min-width: 0; font-size: 18px; font-weight: 750; line-height: 1.3; letter-spacing: -0.032em; color: var(--color-text); }
.pr-grupo-cab span { flex: none; font-size: 13.5px; color: var(--color-muted); }
.pr-grupo-cab > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; min-width: 0; }
/* Cada fila son tres columnas de dos renglones: qué es, quién y dónde, y cómo está. */
.pr-item + .pr-item { border-top: 1px solid var(--color-border); }
.pr-item-fila { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 208px 116px; gap: 0 36px; align-items: start; padding: 13px 0 14px; }
/* La flecha cuelga en el margen: los nombres quedan a plomo con el título del grupo. */
.pr-item-abrir { position: absolute; left: -29px; top: 9px; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--color-subtle); }
.pr-item-abrir svg { transition: transform 160ms ease; }
.pr-item-abrir[aria-expanded="true"] svg { transform: rotate(90deg); }
.pr-item-texto { min-width: 0; cursor: pointer; }
.pr-item-titulo { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; min-width: 0; }
.pr-item-titulo > b { font-size: 15px; font-weight: 650; line-height: 1.45; letter-spacing: -0.016em; color: var(--color-text); }
.pr-item-titulo > small { font-size: 13px; color: var(--color-muted); }
.pr-item-texto p { margin: 1px 0 0; font-size: 13.5px; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }
.pr-item[data-estado="HECHO"] .pr-item-titulo > b { font-weight: 500; color: var(--color-body); }
.pr-item-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 14px; margin-top: 7px; font-size: 14px; color: var(--color-muted); }
.pr-item-link { grid-column: 1; justify-self: start; display: inline-flex; align-items: center; gap: 5px; margin-top: 4px; font-size: 13px; }
:is(.pr-item-quien, .pr-item-como) { min-width: 0; }
:is(.pr-item-quien, .pr-item-como) > small { display: flex; align-items: center; gap: 9px; margin-top: 1px; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
.pr-item-quien > small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pr-item-como > small > i { flex: 1; max-width: 44px; height: 4px; border-radius: 2px; background: var(--color-surface-alt); overflow: hidden; }
.pr-item-como > small > i > i { display: block; height: 100%; border-radius: 2px; background: var(--color-primary); }
/* Quién y estado se leen como texto y se cambian ahí mismo. */
.pr-elige { position: relative; display: block; min-width: 0; margin: -3px 0 -2px -9px; }
.pr-elige select { width: 100%; height: 28px; padding: 0 30px 0 8px; border: 1px solid transparent; border-radius: 8px; background-color: transparent; color: var(--color-text); font-family: inherit; font-size: 14px; font-weight: 500; text-overflow: ellipsis; }
.pr-elige[data-nadie] select, .pr-elige[data-tono="gray"] select { color: var(--color-muted); font-weight: 400; }
.pr-elige[data-tono="green"] select { font-weight: 400; color: var(--color-body); }
.pr-elige[data-tono="blue"] select { padding-left: 24px; font-weight: 600; }
.pr-elige[data-tono="blue"]::before { content: ''; position: absolute; z-index: 1; left: 9px; top: 50%; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: var(--color-primary); pointer-events: none; }
@media (hover: hover) {
  .pr-item-fila:not(:hover) .pr-elige select:not(:focus-visible) { background-image: none !important; }
  .pr-item-fila:hover .pr-item-abrir { color: var(--color-primary); }
  .pr-item-texto:hover .pr-item-titulo > b { color: var(--color-primary); }
  .pr-elige select:hover { border-color: var(--color-border-strong); background-color: var(--color-bg); }
}
.pr-detalle { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 28px 56px; padding: 8px 0 40px; }
.pr-detalle h3 { margin: 0 0 6px; font-size: 15px; font-weight: 700; line-height: 1.4; letter-spacing: -0.02em; color: var(--color-text); }
.pr-detalle-lado { display: flex; flex-direction: column; gap: 16px; }
:is(.pr-detalle, .pr-form) .ds-field { font-weight: 400; }
.pr-verif { display: grid; grid-template-columns: 19px minmax(0, 1fr); gap: 11px; padding: 6px 0; font-size: 14px; line-height: 1.5; color: var(--color-text); cursor: pointer; }
.pr-verif input[type="checkbox"] { margin-top: 1px; }
.pr-verif:has(input:checked) { color: var(--color-muted); }
.pr-verif-nueva { display: flex; gap: 8px; margin-top: 10px; }
.pr-verif-nueva > :first-child { flex: 1; min-width: 0; }
.pr-meta { margin: 0; font-size: 13px; line-height: 1.6; color: var(--color-muted); }
.pr-meta strong { font-weight: 600; color: var(--color-body); }
.pr-meta > div { overflow-wrap: anywhere; }
.pr-informe { grid-column: 1 / -1; min-width: 0; padding-top: 24px; border-top: 1px solid var(--color-border); }
.pr-informe-cab { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; margin-bottom: 14px; }
.pr-informe-cab h3 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.046em; }
.pr-informe-editor { width: 100%; min-height: 380px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; line-height: 1.6; tab-size: 2; }
.pr-informe .sa-nota code { padding: 1px 5px; border-radius: 5px; background: var(--color-surface-alt); color: var(--color-body); font-family: inherit; font-size: inherit; }

/* ─── Decisiones: una hoja para recorrer de a una ──────────────────────────── */
.pr-capa { position: fixed; inset: 0; z-index: 95; overflow-y: auto; background: var(--color-bg); color: var(--color-body); font-size: 14px; font-variant-numeric: tabular-nums; }
.pr-capa :focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.pr-capa button { cursor: pointer; }
.pr-capa button:disabled { cursor: progress; }
.pr-capa-cab { position: sticky; top: 0; z-index: 2; padding: calc(16px + env(safe-area-inset-top, 0px)) 24px 16px; border-bottom: 1px solid var(--color-border); background: var(--color-bg); }
.pr-capa-cab > *, .pr-capa main { max-width: 720px; margin-left: auto; margin-right: auto; }
.pr-capa-titulo { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.pr-capa-titulo h2 { margin: 0; font-size: 28px; font-weight: 800; line-height: 1.15; letter-spacing: -0.048em; color: var(--color-text); }
.pr-capa-titulo > div { display: flex; align-items: center; gap: 6px; }
.pr-capa-cab .sa-medidor > b { font-weight: 600; }
.pr-capa main { padding: 26px 0 96px; }
.pr-capa main > .sa-nota { max-width: 64ch; margin-bottom: 36px; font-size: 15px; line-height: 1.6; color: var(--color-body); }
.pr-dec-grupo { margin-bottom: 56px; }
.pr-dec-grupo > div:first-child { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 16px; padding-bottom: 12px; }
.pr-dec-grupo h3 { margin: 0; font-size: 18px; font-weight: 750; line-height: 1.3; letter-spacing: -0.032em; color: var(--color-text); }
.pr-dec { padding: 26px 0 34px; border-top: 1px solid var(--color-border-strong); }
.pr-dec-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 24px; margin-bottom: 14px; }
.pr-dec-cab h4 { margin: 0; font-size: 24px; font-weight: 800; line-height: 1.22; letter-spacing: -0.042em; color: var(--color-text); text-wrap: pretty; }
.pr-dec fieldset { margin: 26px 0 0; padding: 0; border: 0; }
.pr-dec legend, .pr-dec-nota > span { display: block; margin-bottom: 10px; padding: 0; font-size: 15px; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
.pr-dec-opciones { display: flex; gap: 8px; }
.pr-dec-opciones button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 42px; padding: 0 18px; border: 1px solid var(--color-border-strong); border-radius: 10px; background: var(--color-bg); color: var(--color-text); font-family: inherit; font-size: 14px; font-weight: 550; line-height: 1; white-space: nowrap; }
.pr-dec-opciones button:disabled { opacity: 0.6; }
@media (hover: hover) { .pr-dec-opciones button:not([aria-checked="true"]):hover { border-color: var(--color-primary); } }
.pr-dec-opciones button[aria-checked="true"] { border-color: var(--color-primary); background: var(--color-primary); color: var(--color-on-primary); font-weight: 600; }
.pr-dec-nota { display: block; margin-top: 22px; max-width: 64ch; }
.pr-dec-nota > span em { font-style: normal; font-weight: 400; letter-spacing: 0; color: var(--color-muted); }
.pr-dec-nota textarea { display: block; width: 100%; padding: 10px 13px; border: 1px solid var(--color-border-strong); border-radius: 10px; background: var(--color-bg); color: var(--color-text); font-family: inherit; font-size: 14px; line-height: 1.5; resize: vertical; }
.pr-dec-nota textarea::placeholder { color: var(--color-subtle); opacity: 1; }
.pr-dec > .sa-nota { margin-top: 10px; }
.pr-dec-tira { display: grid; grid-template-columns: 104px minmax(0, 1fr) auto auto; gap: 2px 20px; align-items: baseline; width: 100%; min-height: 48px; padding: 13px 0; border: 0; border-top: 1px solid var(--color-border); background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13px; line-height: 1.4; text-align: left; }
.pr-dec-tira b { min-width: 0; font-size: 14.5px; font-weight: 550; color: var(--color-text); }
.pr-dec-tira > span:last-child { font-size: 13.5px; font-weight: 550; color: var(--color-primary); }
@media (hover: hover) { .pr-dec-tira:hover > span:last-child { text-decoration: underline; text-underline-offset: 3px; } }

/* ─── Sitio web: la vista previa manda y los controles acompañan ───────────── */
.sa-panel[data-seccion="sitio"] .sa-contenido { max-width: 1560px; }
.sa-panel[data-seccion="sitio"] .sa-bloque { max-width: 1160px; }
.sa-panel[data-seccion="sitio"] .sa-bloque-cab h2 { font-size: 22px; font-weight: 800; letter-spacing: -0.04em; }
.sa-panel[data-seccion="sitio"] .sa-bloque-cab p { font-size: 14px; }
/* La raya de las solapas ya separa: la primera sección no suma otra. */
.sa-panel[data-seccion="sitio"] :is(.sa-solapas + .sa-pantalla > .sa-bloque:first-child, .sa-solapas + .sa-bloque) { border-top: 0; margin-top: -14px; }
.sitio-hoy { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 18px; margin-top: -20px; }
.sitio-hoy b { font-size: 14.5px; font-weight: 600; line-height: 1.5; letter-spacing: -0.012em; color: var(--color-text); }
.sitio-hoy .sa-nota { font-size: 13.5px; }
/* La franja del fondo tiene el color de la página: lo que pasa por debajo de la barra no se asoma por las esquinas. */
.sitio-barra-fondo { position: sticky; top: 0; z-index: 20; margin: -10px 0; padding: 10px 0; background: var(--sa-suelo); }
.st-barra { gap: 10px 24px; min-height: 60px; padding: 0; border: 0; border-radius: 10px; background: transparent; }
.st-barra b { font-size: 15.5px; font-weight: 700; letter-spacing: -0.02em; }
.st-barra > div > span { font-size: 13.5px; color: var(--color-muted); }
.st-barra > span { gap: 4px; }
.st-barra button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 38px; padding: 0 14px; border: 0; border-radius: 9px; background: transparent; color: var(--color-text); font-family: inherit; font-size: 14px; font-weight: 550; line-height: 1; white-space: nowrap; }
.st-barra .st-publicar { margin-left: 6px; padding: 0 20px; background: var(--color-primary); color: var(--color-on-primary); font-weight: 650; }
.st-barra button:disabled { opacity: 0.45; cursor: default; }
/* Con algo sin publicar, la barra se llena: es lo único que hay que resolver en esta pantalla. */
.st-barra[data-pendiente] { padding: 11px 12px 11px 20px; background: var(--sa-campo-azul); }
.st-barra[data-pendiente] :is(b, div > span, button) { color: #FFFFFF; }
.st-barra[data-pendiente] .st-publicar { background: #FFFFFF; color: var(--sa-campo-azul); }
.st-barra[data-pendiente] :focus-visible { outline-color: #FFFFFF; }
@media (hover: hover) { .st-barra[data-pendiente] button:not(:disabled, .st-publicar):hover { background: rgba(255,255,255,0.14); } }

/* minmax(0, 1fr) y no 1fr: el iframe de la vista previa mide 1280 px y ensancharía la página entera. */
.sitio-diseno { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 36px; align-items: start; }
.sitio-controles { display: flex; flex-direction: column; gap: 44px; min-width: 0; }
.sitio-controles > section { min-width: 0; }
.sitio-previa { position: sticky; top: 90px; min-width: 0; }
.sitio-titulo { margin: 0; padding: 13px 0 12px; border-top: 1px solid var(--color-border-strong); font-size: 18px; font-weight: 750; line-height: 1.3; letter-spacing: -0.032em; color: var(--color-text); }
.st-muestra { border-radius: 10px; }
.st-tema { display: grid; grid-template-columns: 100px minmax(0, 1fr); gap: 6px 14px; align-items: center; padding: 2px 0 10px; }
.st-tema b { display: block; font-size: 15px; font-weight: 650; line-height: 1.4; letter-spacing: -0.016em; color: var(--color-text); }
.st-tema .st-acciones { grid-column: 1 / -1; }
.st-acciones { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 18px; }
.st-acciones .st-ico { margin-left: -8px; }

.st-plegables { border: 0; border-radius: 0; background: transparent; overflow: visible; }
.st-plegable { border-top: 1px solid var(--color-border); }
.st-plegable h3 button { gap: 12px; min-height: 60px; padding: 10px 0; }
.st-plegable h3 b { font-size: 14.5px; font-weight: 600; letter-spacing: -0.012em; }
.st-plegable h3 small { font-size: 13.5px; }
.st-plegable[data-abierta] h3 b { font-size: 15.5px; font-weight: 700; letter-spacing: -0.022em; }
.st-plegable > .sa-formulario { gap: 18px; padding: 4px 0 30px; }
@media (hover: hover) {
  .st-plegable h3 button:hover { background: transparent; }
  .st-plegable h3 button:hover :is(b, svg) { color: var(--color-primary); }
}
.st-flecha { flex: none; color: var(--color-subtle); transition: transform 180ms ease; }
.st-grupo { gap: 16px; padding-top: 20px; }
.st-grupo .sa-subtitulo { font-size: 15px; font-weight: 700; letter-spacing: -0.02em; }

.st-campo { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.st-campo-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.st-campo-cab > span { display: inline-flex; align-items: baseline; gap: 10px; flex: none; }
.st-campo-cab > span > span { font-size: 12.5px; color: var(--color-muted); }
.st-campo-cab > span > span[data-cerca] { color: var(--chip-warning-fg); }
:is(.st-campo-cab label, .st-etiqueta) { font-size: 14px; font-weight: 550; line-height: 1.4; color: var(--color-text); }
.st-ayuda { margin: 0; font-size: 13px; font-weight: 400; line-height: 1.45; color: var(--color-muted); text-wrap: pretty; }
.st-ayuda[data-ojo] { color: var(--chip-warning-fg); }
.st-ayuda[data-error] { color: var(--color-error); }
.st-enlace { position: relative; display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: transparent; color: var(--color-primary); font-family: inherit; font-size: 13px; font-weight: 550; line-height: 1.4; }
@media (hover: hover) { .st-enlace:hover { text-decoration: underline; text-underline-offset: 3px; } }
.st-interruptor { display: flex; align-items: center; gap: 16px; width: 100%; min-height: 44px; padding: 4px 0; border: 0; background: transparent; font-family: inherit; text-align: left; }
.st-interruptor:disabled { opacity: 0.5; cursor: default; }
.st-interruptor > span { flex: 1; min-width: 0; }
.st-interruptor b { display: block; font-size: 14px; font-weight: 550; line-height: 1.4; color: var(--color-text); }
.st-interruptor small { display: block; margin-top: 1px; font-size: 13px; line-height: 1.45; color: var(--color-muted); }
.st-interruptor > i { position: relative; flex: none; width: 42px; height: 25px; border-radius: 13px; background: var(--color-border-strong); transition: background-color 160ms ease; }
.st-interruptor > i::before { content: ''; position: absolute; top: 3px; left: 3px; width: 19px; height: 19px; border-radius: 50%; background: #FFFFFF; box-shadow: 0 1px 2px rgba(15,19,26,0.24); transition: transform 160ms ease; }
.st-interruptor[aria-checked="true"] > i { background: var(--color-primary); }
.st-interruptor[aria-checked="true"] > i::before { transform: translateX(17px); }
.st-opciones button { height: 34px; padding: 0 12px; border: 0; border-radius: 9px; background: var(--color-surface-alt); color: var(--color-body); font-size: 13.5px; }
.st-opciones button[aria-checked="true"] { background: var(--color-primary); color: var(--color-on-primary); font-weight: 600; }
.st-opciones button:disabled { opacity: 0.6; cursor: default; }
@media (hover: hover) { .st-opciones button:not([aria-checked="true"], :disabled):hover { color: var(--color-text); background: var(--color-border); } }
.st-color { display: flex; align-items: center; gap: 6px 12px; flex-wrap: wrap; font-size: 14px; color: var(--color-body); }
.st-color-muestra { position: relative; width: 40px; height: 40px; flex: none; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--color-border-strong); overflow: hidden; }
.st-color-muestra:has(:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.st-sugeridos { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 2px; padding: 4px 0 2px; }

/* Un botón de un solo ícono: sin caja hasta que se lo señala. */
.st-ico { display: grid; place-items: center; flex: none; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted); }
.st-ico:disabled { opacity: 0.35; cursor: default; }
@media (hover: hover) {
  .st-ico:not(:disabled):hover { background: var(--color-surface-alt); color: var(--color-text); }
  .st-ico[data-borra]:not(:disabled):hover { background: var(--color-error-bg); color: var(--color-error); }
}
.st-orden { margin: 0; }
.st-seccion { display: flex; align-items: center; gap: 6px; padding: 5px 0; }
.st-mover { display: flex; flex-direction: column; flex: none; margin-left: -6px; }
.st-mover .st-ico { width: 26px; height: 21px; border-radius: 6px; }
.st-seccion-abrir { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; min-height: 46px; padding: 0; border: 0; background: transparent; font-family: inherit; text-align: left; }
.st-seccion-abrir > span { flex: 1; min-width: 0; }
.st-seccion-abrir b { display: block; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
.st-seccion-abrir small { display: block; font-size: 13px; line-height: 1.4; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.st-plegable .st-seccion-abrir[aria-expanded="false"] .st-flecha { transform: none; }
.st-orden > li[data-oculta] .st-seccion-abrir b { font-weight: 500; color: var(--color-muted); text-decoration: line-through; }
.st-orden > li[data-oculta] .st-seccion > .st-ico { color: var(--color-text); }
.st-seccion-campos { display: flex; flex-direction: column; gap: 16px; padding: 4px 0 24px; }
.st-pregunta-cab { display: flex; align-items: center; }
.st-pregunta-cab b { flex: 1; font-size: 14.5px; font-weight: 650; letter-spacing: -0.014em; color: var(--color-text); }

.sv { display: flex; flex-direction: column; min-height: 420px; }
.sv[data-ampliada] { position: fixed; inset: 0; z-index: 95; background: var(--color-bg); }
.sv-barra { flex: none; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-bottom: 10px; }
.sv[data-ampliada] > .sv-barra { padding: calc(10px + env(safe-area-inset-top, 0px)) 16px 10px; }
.sv-aire { flex: 1; }
.sv-marco { position: relative; flex: 1; min-height: 0; border-radius: 12px; background: #000000; box-shadow: 0 0 0 1px var(--color-border); overflow: hidden; }
.sv-marco[data-celular] { display: grid; place-items: center; background: var(--color-surface-alt); }
.sv[data-ampliada] > .sv-marco { border-radius: 0; }
.st-alternar { display: inline-flex; gap: 2px; padding: 3px; border-radius: 10px; background: var(--color-surface-alt); }
.st-alternar button { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 34px; height: 30px; padding: 0 10px; border: 0; border-radius: 7px; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1; white-space: nowrap; }
.st-alternar button[aria-checked="true"] { background: var(--color-bg); color: var(--color-text); font-weight: 600; box-shadow: 0 1px 2px rgba(15,19,26,0.12); }
html.dark .st-alternar button[aria-checked="true"] { background: var(--color-border-strong); }
@media (hover: hover) { .st-alternar button:hover { color: var(--color-text); } }

.st-galeria { gap: 56px; }
.st-galeria > section { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
.st-cabeza { align-items: flex-end; }
.st-cabeza .sa-nota { max-width: 78ch; margin-top: 2px; font-size: 14px; }
.st-grilla { gap: 40px 24px; }
.st-tarjeta { gap: 14px; }
.st-tarjeta > :first-child { height: 148px !important; }
.st-tarjeta h4 { flex-wrap: wrap; gap: 2px 12px; margin: 0 0 3px; font-size: 16px; font-weight: 700; line-height: 1.35; letter-spacing: -0.026em; }
.st-tarjeta p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }
.st-tarjeta h4 + p { color: var(--color-body); }
.st-tarjeta p:empty { display: none; }
.st-tarjeta .st-acciones { margin-top: auto; }

.st-lista > li { gap: 8px 18px; padding: 14px 0; }
.sa-bloque-cuerpo > .st-lista:first-child > li:first-child { border-top: 0; }
.st-lista .st-muestra { width: 74px; flex: none; border-radius: 8px; }
.st-lista b { font-size: 15px; font-weight: 650; letter-spacing: -0.016em; }
.st-lista b > .sa-estado { letter-spacing: 0; }
.st-lista small { font-size: 13.5px; }
.st-lista > li[data-apagada] > :not(.st-muestra) { opacity: 1; }
.st-lista > li[data-apagada] b { font-weight: 500; color: var(--color-muted); }
.st-dia { width: 74px; justify-items: start; text-align: left; }
.st-dia span { font-size: 13px; line-height: 1.3; }
.st-dia strong { font-size: 27px; font-weight: 800; line-height: 1.05; letter-spacing: -0.055em; }
.st-dia em { font-size: 13px; line-height: 1.35; }
.st-versiones > li > span:first-child { width: 42px; flex: none; font-size: 14px; color: var(--color-muted); }
.st-terminadas summary { padding: 14px 0; }
.st-terminadas .st-lista > li:first-child { border-top: 1px solid var(--color-border); }
.st-aire { padding: 14px 0; }
@keyframes sitioAviso { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
@media (prefers-reduced-motion: reduce) { .sitio-aviso { animation: none !important; } }

/* Una temática sola, a pantalla completa: el formulario a un lado y el sitio al otro. */
.sitio-ed-capa { position: fixed; inset: 0; z-index: 90; display: flex; flex-direction: column; background: var(--color-bg); color: var(--color-body); }
.sitio-ed-cab { flex: none; display: flex; align-items: center; gap: 14px; padding: 14px 20px 14px 28px; border-bottom: 1px solid var(--color-border); }
.sitio-ed-cab h2 { flex: 1; min-width: 0; margin: 0; font-size: 24px; font-weight: 800; line-height: 1.2; letter-spacing: -0.046em; color: var(--color-text); }
.sitio-ed-acciones { display: flex; gap: 8px; }
.sitio-ed { flex: 1; min-height: 0; display: grid; grid-template-columns: 388px minmax(0, 1fr); }
.sitio-ed-form { display: flex; flex-direction: column; gap: 30px; padding: 24px 28px 48px; border-right: 1px solid var(--color-border); overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; }
.sitio-ed-form > * { flex: none; }
.sitio-ed > .sv { min-height: 0; padding: 14px 20px 20px; }
.sitio-ed > .sv[data-ampliada] { padding: 0; }

@media (max-width: 1180px) and (min-width: 769px) {
  .pr-cifras-aud { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .pr-cifras-aud dl > div:first-child { padding-left: 0; border-left: 0; }
  .pr-item-fila { grid-template-columns: minmax(0, 1fr) 160px 108px; gap: 0 24px; }
  .pr-detalle { gap: 28px 36px; }
}
/* En una ventana con menos margen, la flecha entra en él. */
@media (max-width: 900px) and (min-width: 769px) { .pr-item-abrir { left: -23px; width: 22px; } }
@media (max-width: 1280px) {
  .pr-vista { grid-template-columns: minmax(0, 1fr); gap: 36px; }
  .pr-lado { padding: 0; gap: 0; }
  .pr-lado .pr-nota { padding: 14px 0; border-top: 1px solid var(--color-border); }
  .pr-lado .pr-nota-cab { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .pr-lado .pr-nota-cab .pr-accion { margin: 0; align-self: center; }
  .pr-lado .pr-nota:not([data-abierta]) .pr-nota-resumen { display: none; }
  .pr-lado .pr-nota-resumen { max-width: 74ch; margin-top: 8px; font-size: 14px; }
  .pr-lado .pr-corrido { columns: 2 300px; font-size: 14px; }
  .pr-lado .pr-guardado { padding-top: 14px; }
  .pr-modulo { grid-template-columns: 200px minmax(110px, 1fr) 236px 16px; column-gap: 24px; grid-template-areas: "nombre avance ritmo flecha" "quien avance fin flecha" "falta falta falta falta"; }
  .pr-modulo-falta { flex-direction: row; gap: 18px; margin-top: 8px; }
  .pr-nota { grid-template-columns: minmax(0, 1fr) auto; gap: 0 24px; }
  .pr-nota-cab .pr-accion { grid-column: 2; }
  .pr-nota-resumen { grid-column: 1 / -1; grid-row: auto; margin-top: 10px; }
  .pr-nota-cuerpo { grid-column: 1 / -1; }
}
/* Con el menú puesto y la ventana angosta, el avance baja a su propio renglón. */
@media (min-width: 901px) and (max-width: 1010px) {
  .pr-modulo { grid-template-columns: minmax(0, 1fr) 236px 16px; grid-template-areas: "nombre ritmo flecha" "quien fin flecha" "avance avance avance" "falta falta falta"; }
  .pr-modulo .sa-medidor { margin-top: 12px; }
}

/* Sin lugar para las dos columnas, primero se ve el sitio y abajo están los controles. */
@media (max-width: 1180px) {
  .sitio-diseno { grid-template-columns: minmax(0, 1fr); gap: 32px; }
  .sitio-previa { position: static; order: -1; }
  .sitio-previa > .sv:not([data-ampliada]) { height: min(60vh, 600px) !important; }
  .sitio-controles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px; align-items: start; }
}
@media (max-width: 960px) {
  .sitio-ed { grid-template-columns: minmax(0, 1fr); align-content: start; overflow-y: auto; }
  .sitio-ed-form { border: 0; overflow: visible; }
  .sitio-ed > .sv { order: -1; }
  .sitio-ed > .sv:not([data-ampliada]) { height: min(56vh, 520px) !important; }
}
/* Con la barra de arriba puesta, lo que se busca tiene que quedar abajo de ella. */
@media (max-width: 900px) {
  .sitio-barra-fondo { top: 56px; }
  .pr-entrada, #mo-abiertas { scroll-margin-top: 72px; }
}
@media (max-width: 900px) and (min-width: 769px) {
  /* El título ya está en la barra: lo que se ve hoy sube al renglón de «Ver el sitio». */
  .sitio-hoy { min-height: 44px; margin: -64px 140px 0 0; }
  .st-barra button:not(.st-publicar) svg { display: none; }
}

@media (max-width: 768px) {
  .pr-accion { min-height: 44px; font-size: 15px; }
  .pr-pildoras { flex-wrap: nowrap; gap: 6px; margin: -3px -16px; padding: 3px 16px; overflow-x: auto; scrollbar-width: none; }
  .pr-pildoras::-webkit-scrollbar { display: none; }
  .pr-pildoras button { position: relative; height: 38px; padding: 0 13px; border-radius: 11px; background: var(--color-bg); color: var(--color-body); font-size: 14.5px; }
  .pr-pildoras button[aria-pressed="true"] { background: var(--color-text); color: var(--color-bg); }
  .pr-pildoras button::after { content: ''; position: absolute; inset: -4px 0; }
  .sa-bloque-cab h3 { font-size: 17px; font-weight: 650; letter-spacing: -0.018em; }
  .pr-panel .sa-bloque-cab h3 { font-size: 20px; font-weight: 800; letter-spacing: -0.04em; }
  .pr-cifras { grid-template-columns: minmax(0, 1fr); gap: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .pr-cifra { gap: 16px; padding: 18px 16px; }
  .pr-cifra strong { font-size: 60px; }
  .pr-cifra > span { font-size: 17px; }
  .pr-cifra small { font-size: 14px; }
  .pr-cifras dl { grid-auto-flow: row; }
  .pr-cifras dl > div { display: flex; align-items: baseline; justify-content: space-between; gap: 6px 16px; padding: 12px 16px; border: 0; box-shadow: inset 0 1px 0 var(--color-border); }
  .pr-cifras dt { flex: none; font-size: 15px; color: var(--color-body); }
  .pr-cifras dd { min-width: 0; margin: 0; font-size: 17px; letter-spacing: -0.03em; text-align: right; }
  .pr-cifras dd small { font-size: 14px; }

  .pr-guardado { font-size: 13.5px; padding: 0 4px; }
  .pr-modulos { border: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .pr-modulo { gap: 2px 10px; padding: 18px 16px; grid-template-columns: minmax(0, 1fr) auto 16px; grid-template-areas: "nombre ritmo flecha" "quien quien quien" "avance avance avance" "falta falta falta" "fin fin fin"; border: 0; }
  .pr-modulo + .pr-modulo { box-shadow: inset 0 1px 0 var(--color-border); }
  .pr-modulo h3 { align-self: center; font-size: 23px; }
  .pr-modulo > .sa-estado { align-self: center; }
  .pr-modulo > svg { width: 18px; height: 18px; color: var(--color-border-strong); }
  .pr-modulo-quien, .pr-modulo-fin, .pr-modulo-falta { font-size: 14px; }
  .pr-modulo-falta { margin: 0; }
  .pr-modulo .sa-medidor { margin: 12px 0 8px; }
  .pr-avance > b { font-size: 14.5px; }
  .pr-modulo[data-sin-plan] { grid-template-areas: "nombre ritmo flecha" "quien quien quien" "fin fin fin"; }
  .pr-modulo[data-sin-plan] .pr-modulo-fin { grid-area: fin; }
  .pr-modulo[data-toca]:active { background: var(--color-surface-alt); }

  .pr-pantalla-notas { gap: 0; margin-top: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .pr-nota { padding: 14px 16px; border: 0; }
  .pr-nota + .pr-nota { box-shadow: inset 0 1px 0 var(--color-border); }
  .pr-nota h3 { font-size: 17px; font-weight: 700; letter-spacing: -0.025em; }
  .pr-nota-lema { font-size: 14px; }
  .pr-nota-cab .pr-accion { align-self: center; min-height: 44px; }
  .pr-nota-resumen, .pr-corrido { font-size: 15px; }
  .pr-corrido { columns: auto; }
  .pr-carpetas { grid-template-columns: minmax(0, 1fr); }
  .pr-carpeta, .pr-carpeta > b { font-size: 15px; }
  .pr-ruta, .pr-carpeta dl { font-size: 14px; }

  .pr-volver { min-height: 44px; margin: -6px 0 -18px -4px; font-size: 15px; color: var(--color-primary); }
  .pr-vista-cab { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .pr-vista-cab > div:first-child { padding: 0 4px; }
  .pr-vista-cab h2 { font-size: 27px; }
  .pr-vista-cab p { margin-top: 4px; font-size: 14.5px; }
  .pr-vista-cab .sa-varios > * { flex: 1 1 auto; justify-content: center; border-color: transparent !important; }
  .pr-horizonte { justify-content: space-between; padding-left: 4px; font-size: 14.5px; }
  .pr-horizonte .sa-segmentos { flex: 0 1 220px; }

  .pr-viene { flex-wrap: wrap; gap: 8px 18px; padding: 15px 16px 14px; border: 0; border-radius: var(--sa-radio); background: var(--color-bg); font-size: 14px; }
  .pr-viene .pr-avance { flex: 1 0 100%; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 14px; }
  .pr-viene .pr-avance > div { grid-column: 1 / -1; grid-row: 2; margin: 0; }
  .pr-viene .pr-avance > span { grid-column: 2; }

  .pr-vista { gap: 26px; margin-top: 0; }
  .pr-centro { gap: 18px; }
  .pr-panel { gap: 18px; }
  .pr-lado { border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .pr-lado .pr-nota { padding: 6px 16px; border: 0; }
  .pr-lado .pr-nota + .pr-nota { box-shadow: inset 0 1px 0 var(--color-border); }
  .pr-lado .pr-nota[data-abierta] { padding-bottom: 14px; }
  .pr-lado .pr-nota h3 { font-size: 15.5px; font-weight: 600; }
  .pr-lado .pr-nota-resumen, .pr-lado .pr-corrido, .pr-lado .pr-reglas > li > b { font-size: 15px; }
  .pr-lado .pr-corrido { columns: auto; }
  .pr-lado .pr-guardado { padding: 13px 16px; font-size: 14px; }
  .pr-intro { padding: 0 4px; font-size: 14.5px; }

  /* Las tres vistas de un módulo: un control de tres partes, para que no se confunda con los filtros de abajo. */
  .sa-solapas.pr-vistas { gap: 2px; margin: 0; padding: 3px; border-radius: 12px; background: var(--color-surface-alt); }
  .sa-solapas.pr-vistas button { flex: 1; justify-content: center; height: 44px; padding: 0 6px; border-radius: 9px; background: transparent; }
  .sa-solapas.pr-vistas button[aria-selected="true"] { background: var(--color-bg); color: var(--color-text); box-shadow: 0 1px 2px rgba(15,19,26,0.12); }
  html.dark .sa-solapas.pr-vistas button[aria-selected="true"] { background: var(--color-border-strong); }

  .pr-semanas { display: flex; flex-direction: column; gap: 12px; border: 0; }
  .pr-semana { border: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .pr-semana-cab { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; padding: 15px 16px; }
  .pr-semana-cab > div { grid-column: 1 / -1; }
  .pr-semana-cab > .pr-semana-n { grid-column: 2; grid-row: 2; }
  .pr-semana-cab > .sa-estado { grid-column: 1; grid-row: 2; }
  .pr-semana h3 { font-size: 17px; }
  .pr-semana small { font-size: 14px; }
  .pr-dias { padding: 0 0 6px; }
  .pr-dia { display: block; padding: 0 16px; border: 0; box-shadow: inset 0 1px 0 var(--color-border); }
  .pr-dia[data-vacio] { display: none; }
  .pr-dia-nombre { padding: 13px 0 0; font-size: 14px; }
  .pr-tarea { grid-template-columns: 44px minmax(0, 1fr); padding: 0 0 8px; gap: 0; }
  .pr-check { place-items: center; width: 44px; height: 44px; margin-left: -10px; }
  .pr-check input[type="checkbox"] { width: 23px; height: 23px; border-radius: 7px; background-size: 15px 15px; }
  .pr-tarea-texto { padding-top: 10px; }
  .pr-tarea b { font-size: 16px; line-height: 1.4; }
  .pr-tarea p { font-size: 14.5px; }
  .pr-tarea-texto small { font-size: 14px; }
  .pr-tarea-lado { grid-column: 2; gap: 0 14px; padding-top: 3px; font-size: 14px; }
  .pr-tarea-lado .sa-estado { flex: none; font-size: 14px; }
  .pr-tarea-lado .pr-accion { flex: 1 0 100%; min-height: 44px; font-size: 15px; }
  .pr-tarea[data-estado="hecha"] .pr-accion { flex: none; margin-left: auto; }
  .pr-tarea[data-estado="hecha"] p { display: none; }
  .pr-tarea[data-estado="hecha"] { padding-bottom: 2px; }
  .pr-tarea[data-estado="hecha"] .pr-tarea-lado { padding-top: 0; }

  .pr-barra { gap: 12px; }
  .pr-barra .pr-pildoras { flex: 0 0 calc(100% + 32px); }
  .pr-barra > button { position: fixed; right: 16px; bottom: calc(70px + env(safe-area-inset-bottom, 0px)); z-index: 40; height: 52px !important; padding: 0 20px 0 18px !important; border-radius: 26px !important; font-size: 16px !important; box-shadow: 0 8px 24px rgba(15,19,26,0.24), 0 2px 6px rgba(15,19,26,0.16); }
  .pr-vista:has(.pr-barra) { padding-bottom: 68px; }
  .pr-entradas { border: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .pr-entrada { border: 0; }
  .pr-entrada + .pr-entrada { box-shadow: inset 0 1px 0 var(--color-border); }
  .pr-entrada-cab { grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 15px 16px 6px; }
  .pr-entrada h3 { font-size: 16.5px; }
  .pr-entrada-cab p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; font-size: 15px; line-height: 1.45; }
  .pr-entrada:has(> .pr-entrada-cuerpo) .pr-entrada-cab p { display: block; }
  .pr-entrada-cab small { font-size: 14px; }
  .pr-entrada-cab small[data-largo] { display: none; }
  .pr-entrada-lado { flex-flow: row wrap; align-items: center; justify-content: space-between; gap: 0 20px; }
  .pr-entrada-lado .sa-estado { font-size: 14px; }
  .pr-entrada-acc { gap: 0 24px; }
  .pr-entrada-cuerpo { padding: 6px 16px 20px; }
  .pr-entrada-cuerpo[data-decide] { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .pr-respuesta { position: static; padding-top: 16px; }
  .pr-respuesta b { font-size: 17px; }
  .pr-respuesta small { font-size: 14px; }
  .pr-respuesta textarea { border-radius: 12px; }
  .pr-respuesta-acc > button { flex: 1 1 100%; }

  .pr-dos-lados { grid-template-columns: minmax(0, 1fr); gap: 26px; margin: 0; }
  .pr-dos-lados > div { gap: 26px; }
  .pr-filas > * { padding: 13px 16px; }
  .pr-fila { align-items: center; font-size: 15px; }
  .pr-fila small { font-size: 14px; }
  .pr-fila > .pr-accion:last-child { min-width: 44px; min-height: 44px; margin: -6px 0; justify-content: flex-end; }
  .pr-dos { grid-template-columns: minmax(0, 1fr); }
  .pr-form .sa-segmentos { width: 100%; }
  .pr-campo > small, .pr-ayuda { font-size: 14px; }
  .pr-pie-fijo { margin: 20px -20px -24px; padding: 12px 20px; }

  .pr-cab-acciones { display: grid; grid-template-columns: 1fr 1fr 48px; gap: 10px; }
  .pr-cab-acciones > button { justify-content: center; padding: 0 8px !important; border-color: transparent !important; }
  .pr-cab-acciones > .pr-principal { position: fixed; right: 16px; bottom: calc(70px + env(safe-area-inset-bottom, 0px)); z-index: 40; height: 52px !important; padding: 0 20px 0 18px !important; border-radius: 26px !important; font-size: 16px !important; box-shadow: 0 8px 24px rgba(15,19,26,0.24), 0 2px 6px rgba(15,19,26,0.16); }
  .sa-pantalla:has(.pr-cab-acciones) { padding-bottom: 68px; }
  .pr-sev { font-size: 14px; }
  .pr-gravedad { gap: 5px 14px; }
  .pr-cifras-aud dd > .pr-kpi-avance { width: 128px; margin-left: auto; }
  .pr-filtros { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .pr-filtros .pr-pildoras { gap: 5px; }
  .pr-filtros .pr-pildoras button { padding: 0 11px; font-size: 14px; }
  .pr-grupos { gap: 28px; }
  .pr-grupo { border: 0; }
  .pr-grupo-cab { padding: 0 4px 10px; }
  .pr-grupo-cab h2 { font-size: 20px; font-weight: 800; letter-spacing: -0.04em; }
  .pr-grupo-cab span { font-size: 14px; }
  .pr-grupo-lista { border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .pr-item + .pr-item { border: 0; box-shadow: inset 0 1px 0 var(--color-border); }
  .pr-item-fila { grid-template-columns: minmax(0, 1fr) 20px; gap: 0 10px; padding: 14px 16px; }
  .pr-item-texto { grid-column: 1; grid-row: 1; }
  .pr-item-abrir { position: static; grid-column: 2; grid-row: 1; align-self: center; width: 44px; height: 44px; margin: 0 0 0 -12px; }
  .pr-item-link { grid-column: 1; min-height: 44px; margin: 0; font-size: 15px; }
  .pr-item-titulo { display: block; }
  .pr-item-titulo > b { font-size: 16px; line-height: 1.35; }
  .pr-item-titulo > :is(.pr-sev, small) { display: none; }
  .pr-item-texto p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; margin-top: 2px; font-size: 14.5px; line-height: 1.4; }
  .pr-item-abrir[aria-expanded="true"] + .pr-item-texto p { display: block; }
  .pr-item-meta .sa-estado { font-size: 14px; }
  .pr-detalle { grid-template-columns: minmax(0, 1fr); gap: 24px; padding: 4px 16px 22px; }
  .pr-detalle h3 { font-size: 17px; }
  .pr-detalle-elige { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; font-size: 14px; color: var(--color-muted); }
  .pr-detalle-elige .pr-elige { margin: 5px 0 0; }
  .pr-detalle-elige select { height: 46px; padding-left: 12px; border-color: var(--color-border-strong); border-radius: 10px; background-color: var(--color-bg); }
  .pr-elige[data-tono="blue"] select { padding-left: 30px; }
  .pr-elige[data-tono="blue"]::before { left: 14px; }
  .pr-verif { min-height: 44px; align-items: center; grid-template-columns: 23px minmax(0, 1fr); padding: 7px 0; font-size: 15.5px; line-height: 1.4; }
  .pr-verif input[type="checkbox"] { width: 23px; height: 23px; margin: 0; border-radius: 7px; background-size: 15px 15px; }
  .pr-meta { font-size: 14px; }
  .pr-informe-cab h3 { font-size: 22px; }
  .pr-informe-cab > div { --sa-boton-chico: 44px; display: flex; flex-wrap: wrap; gap: 8px; }

  .pr-capa-cab { padding: calc(6px + env(safe-area-inset-top, 0px)) 16px 14px; }
  .pr-capa-titulo { margin-bottom: 4px; }
  .pr-capa-titulo h2 { font-size: 24px; }
  .pr-capa-titulo .sa-cuadro-x { margin-right: -10px; }
  .pr-capa main { padding: 18px 16px calc(48px + env(safe-area-inset-bottom, 0px)); }
  .pr-capa main > .sa-nota { font-size: 15.5px; margin-bottom: 16px; }
  .pr-capa main > .pr-pildoras { margin-bottom: 30px; }
  .pr-capa .pr-pildoras button:not([aria-pressed="true"]) { background: var(--color-surface-alt); }
  .pr-capa textarea { font-size: 16px !important; }
  .pr-dec-grupo { margin-bottom: 40px; }
  .pr-dec-grupo h3 { font-size: 17px; }
  .pr-dec-cab { flex-direction: column; }
  .pr-dec-cab h4 { font-size: 21px; letter-spacing: -0.038em; }
  .pr-dec legend, .pr-dec-nota > span { font-size: 16px; }
  .pr-dec-opciones { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .pr-dec-opciones button { height: 48px; padding: 0 4px; font-size: 14.5px; }
  .pr-dec-tira { grid-template-columns: minmax(0, 1fr) auto; align-items: center; min-height: 64px; padding: 13px 0; font-size: 14px; }
  .pr-dec-tira > * { grid-column: 1; }
  .pr-dec-tira b { grid-row: 1; font-size: 16px; }
  .pr-dec-tira > span:last-child { grid-column: 2; grid-row: 1 / 4; font-size: 15px; }

  .sitio-hoy { margin: -4px 0 0; padding: 0 4px; }
  .sitio-hoy b { font-size: 15px; text-wrap: pretty; }
  .sitio-barra-fondo { position: static; margin: 0; padding: 0; }
  .st-barra { min-height: 0; padding: 0 4px; }
  .st-barra b { font-size: 16.5px; }
  .st-barra > div { flex: 1 1 100%; }
  .st-barra > div > span { font-size: 13.5px; }
  .st-barra:not([data-pendiente]) > span { display: none; }
  .st-barra[data-pendiente] { padding: 14px 16px 15px; border-radius: var(--sa-radio); }
  /* Publicar queda al alcance del pulgar, arriba de las pestañas, mientras haya algo sin publicar. */
  .st-barra[data-pendiente] > span { position: fixed; left: 0; right: 0; bottom: var(--sa-barra-abajo, 0px); z-index: 40; width: auto; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 6px; padding: 9px 16px; background: var(--color-bg); box-shadow: 0 -1px 0 var(--color-border); }
  .st-barra[data-pendiente] > span button { height: 46px; padding: 0 clamp(8px, 3vw, 14px) !important; border-radius: 12px; color: var(--color-text); }
  .st-barra[data-pendiente] > span .st-publicar { margin: 0; padding: 0 clamp(16px, 6vw, 26px) !important; background: var(--color-primary); color: var(--color-on-primary); font-size: 16px !important; }
  .st-barra[data-pendiente] :focus-visible { outline-color: var(--color-primary); }
  .sa-pantalla:has(.st-barra[data-pendiente]) { padding-bottom: 68px; }
  .sa-pantalla:has(.st-barra[data-pendiente]) > .st-aviso { bottom: calc(80px + var(--sa-barra-abajo, 0px)); }

  .sitio-diseno { gap: 28px; }
  .sitio-controles { grid-template-columns: minmax(0, 1fr); gap: 30px; }
  .sitio-titulo { padding: 0 4px 10px; border: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.04em; }
  .sitio-controles :is(.st-tema, .st-plegables) { border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .sitio-controles .st-tema { padding: 16px 16px 6px; border-radius: var(--sa-radio) var(--sa-radio) 0 0; }
  .sitio-controles .st-tema:not(:has(.st-acciones)) { padding-bottom: 16px; }
  .sitio-controles .st-tema + .st-plegables { border-radius: 0 0 var(--sa-radio) var(--sa-radio); }
  .sitio-controles > section > .sitio-titulo + .st-plegables > .st-plegable:first-child { border-top: 0; }
  .sitio-controles .st-plegable h3 button { padding: 10px 16px; }
  .sitio-controles .st-plegable > .sa-formulario { padding: 4px 16px 26px; }
  .st-tema b, .st-plegable h3 b { font-size: 16px; }
  .st-plegable[data-abierta] h3 b { font-size: 17px; }
  .st-plegable h3 button { min-height: 64px; }
  .st-plegable h3 small, .st-tema .sa-nota { font-size: 14px; }
  .st-tema b { font-weight: 650; }
  :is(.st-campo-cab label, .st-etiqueta), .st-interruptor b, .st-seccion-abrir b { font-size: 15px; }
  .st-ayuda, .st-interruptor small, .st-seccion-abrir small, .st-enlace { font-size: 14px; }
  .st-campo-cab > span > span { font-size: 13px; }
  .st-enlace::before { content: ''; position: absolute; inset: -13px -4px; }
  .st-interruptor > i { width: 51px; height: 31px; border-radius: 16px; }
  .st-interruptor > i::before { width: 25px; height: 25px; }
  .st-interruptor[aria-checked="true"] > i::before { transform: translateX(20px); }
  .st-opciones button { height: 44px; padding: 0 14px; border-radius: 11px; font-size: 14.5px; }
  .st-color-muestra { width: 46px; height: 46px; }
  .st-sugeridos { --st-color: 44px; display: grid; grid-template-columns: repeat(6, 44px); gap: 10px 0; }
  .st-ico { width: 44px; height: 44px; }
  .st-seccion-abrir { order: -1; }
  .st-mover { flex-direction: row; margin: 0; }
  .st-mover .st-ico { width: 36px; height: 44px; }
  .st-seccion { gap: 0; margin-right: -10px; }
  .st-pregunta-cab { margin-right: -10px; }
  .st-pregunta-cab b { font-size: 16px; }

  .sitio-previa > .sv:not([data-ampliada]), .sitio-ed > .sv:not([data-ampliada]) { height: 500px !important; }
  .sv-barra { gap: 8px 10px; }
  .sv[data-ampliada] > .sv-barra { padding: calc(8px + env(safe-area-inset-top, 0px)) 16px 8px; }
  .sv-aire:has(+ .st-alternar) { flex: 1 0 100%; height: 0; margin-top: -8px; }
  .sv-aire + .st-alternar { flex: 1; }
  .sv-aire + .st-alternar button { flex: 1; }
  .sv-marco { border-radius: var(--sa-radio); }
  .st-alternar { border-radius: 12px; }
  .st-alternar button { min-width: 46px !important; border-radius: 9px; }
  .st-alternar button::before { content: ''; position: absolute; inset: -4px 0; }

  .st-galeria { gap: 36px; }
  .st-galeria > section { gap: 14px; }
  .st-cabeza .sa-nota { padding: 0 4px; }
  .st-grilla { gap: 14px; }
  .st-tarjeta { gap: 12px; padding: 14px 14px 6px; overflow: hidden; }
  .st-tarjeta[data-en-uso] > :first-child { outline-offset: 2px; }
  .st-tarjeta h4 { font-size: 18px; }
  .st-tarjeta p { font-size: 14.5px; }
  .st-tarjeta .st-acciones { justify-content: space-between; gap: 2px 14px; padding-top: 2px; box-shadow: 0 -1px 0 var(--color-border); }
  .st-tarjeta .st-acciones .st-ico { margin-right: -12px; }

  .sa-panel[data-seccion="sitio"] .sa-bloque-cab h2 { font-size: 20px; }
  .sa-panel[data-seccion="sitio"] :is(.sa-solapas + .sa-pantalla > .sa-bloque:first-child, .sa-solapas + .sa-bloque) { margin-top: 0; }
  .sa-panel[data-seccion="sitio"] .sa-bloque-cab button { width: calc(100% + 8px); margin: 4px -4px 2px; justify-content: center; }
  .st-lista > li { padding: 14px 16px; }
  .st-lista b { font-size: 16px; }
  .st-lista small, .st-dia span, .st-dia em { font-size: 14px; }
  .st-lista .st-muestra { width: 58px; height: 42px !important; align-self: flex-start; margin-top: 3px; }
  .st-lista > li > .st-acciones { width: 100%; margin: -6px 0 -8px; padding-left: 76px; gap: 2px 24px; }
  .st-lista > li > .st-acciones .st-ico { margin: 0 -14px 0 auto; }
  .st-lista > li:has(> .st-dia) { display: grid; grid-template-columns: 58px minmax(0, 1fr); }
  .st-lista > li > .st-dia { width: auto; align-self: start; }
  .st-lista > li > .st-dia ~ :is(.sa-estado, .pr-accion) { grid-column: 2; justify-self: start; }
  .st-versiones > li > span:first-child { width: 36px; align-self: flex-start; margin-top: 2px; }
  .st-versiones > li > .pr-accion { margin: -8px 0 -8px 54px; }
  .st-terminadas summary { padding: 14px 16px; font-size: 15px; }
  .st-aire { padding: 14px 16px; }

  .sitio-ed-cab { padding: calc(8px + env(safe-area-inset-top, 0px)) 8px 8px 16px; }
  .sitio-ed-cab h2 { font-size: 22px; }
  .sitio-ed-acciones { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2; display: grid; grid-template-columns: auto minmax(0, 1fr); padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px)); background: var(--color-bg); box-shadow: 0 -1px 0 var(--color-border); }
  .sitio-ed-acciones button { justify-content: center; }
  .sitio-ed { padding-bottom: calc(64px + env(safe-area-inset-bottom, 0px)); }
  .sitio-ed-form { padding: 20px 16px 32px; }
  .sitio-ed > .sv:not([data-ampliada]) { padding: 12px 16px 0; }
}
`
