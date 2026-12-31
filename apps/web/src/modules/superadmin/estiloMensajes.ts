// Lo propio de Soporte, Seguimiento y Correo. Lo compartido está en ./estilo.ts; esto va después y puede ajustarlo.
const AQUI = '.sa-panel:is([data-seccion="soporte"], [data-seccion="seguimiento"], [data-seccion="correo"])'
const SOPORTE = '.sa-panel[data-seccion="soporte"]'
const SEGUIMIENTO = '.sa-panel[data-seccion="seguimiento"]'
const CORREO = '.sa-panel[data-seccion="correo"]'

export const ESTILO_MENSAJES = `
/* ─── Mientras carga: renglones con la forma de la lista que viene ─────────── */
${AQUI} :is(.me-bandeja, .sa-al-ras) > .sa-carga { gap: 0; padding: 0; border-top: 1px solid var(--color-border); }
${AQUI} :is(.me-bandeja, .sa-al-ras) > .sa-carga i {
  --barra: linear-gradient(var(--color-surface-alt), var(--color-surface-alt));
  width: 100% !important; height: 63px; border-radius: 0; box-shadow: inset 0 -1px 0 var(--color-border);
  background: var(--barra) 0 16px / var(--largo) 12px no-repeat, var(--barra) 0 36px / calc(var(--largo) * 1.6) 9px no-repeat;
}
${CORREO} .sa-correo > .sa-bloque > .sa-bloque-cuerpo > .sa-carga { padding: 10px 0; }
${AQUI} .sa-carga i { --largo: 24%; }
${AQUI} .sa-carga i:nth-child(even) { --largo: 31%; }
${AQUI} .sa-carga i:nth-child(3) { --largo: 19%; }
@media (max-width: 768px) {
  ${AQUI} :is(.me-bandeja, .sa-al-ras) > .sa-carga { border: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  ${AQUI} :is(.me-bandeja, .sa-al-ras) > .sa-carga i { height: 72px; background-position: 16px 19px, 16px 42px; }
}

/* ─── Soporte ──────────────────────────────────────────────────────────────── */
${SOPORTE} .sa-encabezado { align-items: flex-end; }
/* El adelanto del mensaje ocupa lo que sobra: así la tabla entra también con «Todas». */
@media (min-width: 769px) {
  .me-bandeja .sa-tabla th:first-child { width: 48%; }
  .me-bandeja .sa-consulta { max-width: none; }
  .me-bandeja .sa-consulta small { width: 0; min-width: 100%; }
}
@media (min-width: 769px) and (max-width: 1240px) {
  :is(.me-bandeja, .me-callada) .sa-tabla :is(th, td) { padding-left: 8px; padding-right: 8px; }
  :is(.me-bandeja, .me-callada) .sa-tabla :is(th, td):first-child { padding-left: 0; }
  :is(.me-bandeja, .me-callada) .sa-tabla :is(th, td):last-child { padding-right: 0; }
  .me-bandeja .sa-tabla td:nth-child(2) .sa-dos small { width: 190px; white-space: normal; }
  .me-bandeja .sa-tabla td:nth-child(3) .sa-dos small { min-width: 88px; white-space: normal; }
}
.sa-salud { gap: 5px; font-size: 13px; }
.sa-salud .sa-estado:is([data-tono="green"], [data-tono="gray"]) { font-size: inherit; font-weight: 400; color: inherit; }

/* Qué dice el manual: a la izquierda cuánto sirve cada capítulo; a la derecha, lo que escribieron. */
.me-manual { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 0 72px; align-items: start; }
.me-manual .sa-tabla td { vertical-align: baseline; }
.me-manual .sa-tabla td:not(:first-child) { color: var(--color-muted); }
.me-util { white-space: nowrap; font-size: 13px; color: var(--color-muted); }
.me-util b { font-size: 15px; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
.me-manual .sa-comentarios { padding: 0; border: 0; }
.me-manual .sa-comentarios h3 { margin: 0; padding: 10px 0; border-bottom: 1px solid var(--color-border); font-size: 12.5px; font-weight: 500; line-height: 1.5; color: var(--color-muted); }
.me-manual .sa-comentarios article { padding: 13px 0; }
.me-manual .sa-comentarios small { margin-top: 3px; }
@media (max-width: 1100px) { .me-manual { grid-template-columns: minmax(0, 1fr); gap: 24px; } }
@media (max-width: 768px) {
  .sa-salud { justify-content: center; }
  .me-manual { gap: 0; }
  .me-util b { font-size: 17px; }
  .me-manual .sa-comentarios { padding: 0 16px 4px; border-top: 1px solid var(--color-border); }
  .me-manual .sa-comentarios h3 { padding: 14px 0 0; border: 0; font-size: 14px; }
  .me-manual .sa-comentarios p { font-size: 15px; }
}

/* ─── La consulta abierta ──────────────────────────────────────────────────── */
.me-velo { position: fixed; inset: 0; z-index: 80; background: rgba(12,15,20,0.44); animation: sa-aparece 160ms ease-out; }
.me-consulta {
  position: fixed; top: 0; right: 0; bottom: 0; z-index: 81; width: min(960px, 100vw - 96px);
  display: grid; grid-template-columns: minmax(0, 1fr) 300px; grid-template-rows: minmax(0, 1fr);
  background: var(--color-bg); color: var(--color-body); box-shadow: var(--shadow-card-hover);
  animation: me-entra 240ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
@keyframes me-entra { from { transform: translateX(100%); } }
.me-charla { grid-column: 1; grid-row: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.me-lado { grid-column: 2; grid-row: 1; position: relative; min-width: 0; padding: 30px 24px 24px; overflow-y: auto; background: var(--color-surface); border-left: 1px solid var(--color-border); }
.me-consulta[data-sola] { grid-template-columns: minmax(0, 1fr) 76px; }
.me-consulta[data-sola] .me-lado { background: transparent; border: 0; }
.me-cerrar { position: absolute; top: 20px; right: 16px; display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: transparent; color: var(--color-muted); }
.me-cerrar svg + svg { display: none; }

/* Quién pregunta: acompaña, no compite con lo que escribió. */
.me-quien-cab { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.me-quien-cab > div { min-width: 0; max-width: 100%; }
.me-quien-cab b { display: block; font-size: 17px; font-weight: 700; letter-spacing: -0.025em; line-height: 1.3; color: var(--color-text); overflow-wrap: anywhere; }
.me-quien-cab .sa-link { font-size: 14px; font-weight: 500; white-space: normal; overflow-wrap: anywhere; }
.me-quien-cab small { display: block; margin-top: 2px; font-size: 13px; line-height: 1.45; color: var(--color-muted); }
.me-ver-datos { display: none; }
.me-datos { margin: 22px 0 0; padding: 18px 0 0; border-top: 1px solid var(--color-border); display: grid; gap: 14px; }
.me-datos dt { font-size: 13px; line-height: 1.4; color: var(--color-muted); }
.me-datos dd { margin: 1px 0 0; font-size: 14px; line-height: 1.45; color: var(--color-text); overflow-wrap: anywhere; }
.me-datos .sa-link { white-space: normal; }

/* El hilo. El cuadro para responder va pegado al último mensaje y, si el hilo es largo, queda fijo abajo. */
.me-hilo { flex: 0 1 auto; min-height: 0; overflow-y: auto; padding: 0 32px; }
.me-asunto { position: sticky; top: 0; z-index: 1; padding: 28px 0 16px; background: var(--color-bg); border-bottom: 1px solid var(--color-border); }
.me-asunto h2 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.042em; line-height: 1.18; color: var(--color-text); outline: none; overflow-wrap: anywhere; text-wrap: balance; }
.me-asunto p { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 14px; margin: 8px 0 0; font-size: 13.5px; color: var(--color-muted); }
.me-apunte { margin: 16px 0 0; padding-left: 12px; border-left: 2px solid var(--color-border-strong); font-size: 13.5px; line-height: 1.5; color: var(--color-body); text-wrap: pretty; }
.me-mensajes { display: flex; flex-direction: column; gap: 18px; margin: 0; padding: 18px 0 14px; list-style: none; }
.me-dia { align-self: center; font-size: 13px; line-height: 1.4; color: var(--color-muted); }
.me-mensaje { display: flex; flex-direction: column; align-items: flex-start; align-self: flex-start; max-width: min(88%, 540px); }
.me-mensaje > span { margin: 0 0 6px; font-size: 13px; line-height: 1.4; color: var(--color-muted); }
.me-mensaje > span b { font-weight: 600; color: var(--color-text); }
.me-mensaje > div { max-width: 100%; padding: 12px 16px 13px; border-radius: 4px 16px 16px 16px; background: var(--color-surface-alt); color: var(--color-text); font-size: 15px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.me-mensaje[data-de="orbita"] { align-self: flex-end; align-items: flex-end; }
.me-mensaje[data-de="orbita"] > span { text-align: right; }
.me-mensaje[data-de="orbita"] > div { border-radius: 16px 4px 16px 16px; background: var(--sa-campo-azul); color: #FFFFFF; }
.me-adjuntos { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.me-adjuntos a { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-bg); color: var(--color-body); font-size: 13px; font-weight: 500; text-decoration: none; }
.me-adjuntos a[data-foto] { display: block; width: 88px; height: 88px; padding: 0; overflow: hidden; }
.me-adjuntos img { display: block; width: 100%; height: 100%; object-fit: cover; }
.me-hilo > .sa-aviso { margin-top: 20px; }
/* Cargando la conversación: tres mensajes, no una lista. */
.me-hilo > .sa-carga { gap: 18px; padding: 24px 0; }
.me-hilo > .sa-carga i { height: 72px; border-radius: 4px 16px 16px 16px; max-width: 68%; }
.me-hilo > .sa-carga i:nth-child(2) { justify-self: end; height: 52px; border-radius: 16px 4px 16px 16px; }
.me-hilo > .sa-carga i:nth-child(n+4) { display: none; }

.me-responder { flex: none; display: flex; flex-direction: column; gap: 10px; padding: 14px 32px 28px; }
.me-caja { border: 1px solid var(--color-border-strong); border-radius: 12px; background: var(--color-bg); transition: border-color 120ms ease, box-shadow 120ms ease; }
.me-caja:has(textarea:focus) { border-color: var(--color-primary); box-shadow: 0 0 0 3px var(--color-primary-bg); }
.me-caja textarea { display: block; width: 100%; min-height: 92px; max-height: 36vh; padding: 13px 16px 4px; border: 0; background: transparent; color: var(--color-text); font-family: inherit; font-size: 15px; line-height: 1.55; outline: none; resize: vertical; }
@supports (field-sizing: content) { .me-caja textarea { field-sizing: content; resize: none; } }
/* El borde del cuadro (y la línea del renglón, en un correo) ya marca dónde se escribe. */
.sa-panel :is(.me-caja, .sa-redactar) :is(textarea, input, select):focus-visible { outline: none; }
.me-caja textarea::placeholder { color: var(--color-subtle); opacity: 1; }
.me-caja-pie { display: flex; align-items: center; gap: 12px; padding: 8px; }
.me-caja-pie .sa-nota { order: 1; margin-left: auto; }
.me-callado { display: inline-flex; align-items: center; gap: 7px; height: var(--sa-boton); padding: 0 10px; border: 0; border-radius: 9px; background: transparent; color: var(--color-body); font-family: inherit; font-size: 14px; font-weight: 500; line-height: 1; white-space: nowrap; }
.me-enviar { order: 2; }
@media (min-width: 901px) and (max-height: 820px) { .me-caja textarea { min-height: 62px; } }
/* Si el hilo sigue más abajo, se funde contra el cuadro de respuesta: avisa que falta leer. */
@supports (animation-timeline: scroll()) {
  @media (min-width: 901px) {
    .me-charla { timeline-scope: --me-hilo; }
    .me-hilo { scroll-timeline: --me-hilo block; }
    .me-responder { position: relative; }
    .me-responder::before { content: ''; position: absolute; left: 0; right: 0; bottom: 100%; height: 56px; background: linear-gradient(transparent, var(--color-bg)); opacity: 0; pointer-events: none; animation: me-sigue linear both; animation-timeline: --me-hilo; }
  }
}
@keyframes me-sigue { 0%, 90% { opacity: 1; } 100% { opacity: 0; } }

@media (max-width: 900px) {
  /* En el teléfono es una pantalla de mensajes: arriba con quién se habla, abajo donde se escribe. */
  .me-consulta { left: 0; width: auto; display: flex; flex-direction: column; box-shadow: none; }
  .me-lado, .me-consulta[data-sola] .me-lado { flex: none; display: flex; align-items: flex-start; min-height: 57px; padding: 6px 4px; overflow: visible; background: var(--color-bg); border: 0; border-bottom: 1px solid var(--color-border); }
  .me-cerrar { position: static; flex: none; color: var(--color-primary); }
  .me-cerrar svg:first-child { display: none; }
  .me-cerrar svg:nth-child(2) { display: block; }
  .sa-panel[data-app="android"] .me-cerrar { color: var(--color-text); }
  .sa-panel[data-app="android"] .me-cerrar svg:nth-child(2) { display: none; }
  .sa-panel[data-app="android"] .me-cerrar svg:nth-child(3) { display: block; }
  .me-quien { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) 44px; align-items: center; }
  .me-quien-cab { flex-direction: row; align-items: center; gap: 11px; min-height: 44px; }
  .me-quien-cab .sa-avatar { width: 36px !important; height: 36px !important; font-size: 14px !important; }
  .me-quien-cab b { font-size: 16px; font-weight: 650; letter-spacing: -0.015em; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .me-quien-cab .sa-link { position: relative; display: block; max-width: max-content; font-size: 14px; line-height: 1.35; }
  .me-quien-cab .sa-link::before { content: ''; position: absolute; inset: -22px -12px -6px 0; }
  .me-quien-cab small { margin: 0; line-height: 1.3; }
  .me-ver-datos { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: transparent; color: var(--color-muted); }
  .me-ver-datos svg { transition: transform 160ms ease; }
  .me-ver-datos[aria-expanded="true"] svg { transform: rotate(180deg); }
  .me-datos { display: none; }
  .me-quien[data-datos] .me-datos { display: block; grid-column: 1 / -1; margin: 8px 12px 0 -32px; padding: 0; }
  .me-datos > div { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 11px 0; font-size: 15px; }
  .me-datos > div + div { border-top: 1px solid var(--color-border); }
  .me-datos dt { flex: none; font-size: inherit; }
  .me-datos dd { margin: 0; font-size: inherit; text-align: right; }
  .me-datos dd .sa-link { position: relative; }
  .me-datos dd .sa-link::before { content: ''; position: absolute; inset: -11px 0; }

  .me-charla { flex: 1; }
  .me-hilo { flex: 1; padding: 0 max(16px, calc(50% - 360px)) 8px; }
  .me-asunto { position: static; padding: 18px 0 14px; background: transparent; }
  .me-asunto h2 { font-size: 21px; }
  .me-mensaje { max-width: 88%; }
  .me-mensaje > div { font-size: 16px; line-height: 1.5; }
  .me-responder { gap: 8px; padding: 8px max(10px, calc(50% - 366px)) calc(8px + env(safe-area-inset-bottom, 0px)); background: var(--color-bg); border-top: 1px solid var(--color-border); }
  .me-responder > .sa-nota { padding: 0 6px; }
  .me-caja { border-radius: 14px; }
  .me-caja textarea { min-height: 60px; max-height: 32vh; padding: 10px 14px 2px; line-height: 1.4; }
  .me-caja-pie { gap: 8px; padding: 0 6px 6px; }
  .me-caja-pie .sa-nota { flex: 1; min-width: 0; text-align: right; line-height: 1.25; }
  .me-callado { height: 40px; padding: 0 8px; font-size: 14.5px; }
  .me-enviar { flex: none; width: 40px; height: 40px !important; padding: 0 !important; border-radius: 50% !important; }
  .me-enviar svg { margin-left: -2px; }
  .me-enviar span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .me-solo-teclado { display: none; }
}
@media (max-width: 768px) { html.dark .me-consulta { background: var(--sa-suelo); } }

/* ─── Seguimiento ──────────────────────────────────────────────────────────── */
/* Lo que falta escribir se ve primero; lo que ya va bien, en voz baja. */
.me-etapa { font-size: 13.5px; font-weight: 500; color: var(--color-text); white-space: nowrap; }
.me-etapa[data-bien] { font-weight: 400; color: var(--color-muted); }
.me-ultimo { font-size: 13.5px; color: var(--color-muted); }
.me-ultimo small { display: block; font-size: 12.5px; line-height: 1.4; color: var(--color-muted); }
.me-ultimo .sa-estado ~ small { padding-left: 15px; }
.me-ultimo .me-respondio { color: var(--color-text); }
.me-ayuda { border-top: 1px solid var(--color-border); }
.me-ayuda summary { display: flex; align-items: center; gap: 6px; padding: 14px 0; font-size: 13.5px; font-weight: 500; color: var(--color-muted); list-style: none; cursor: pointer; }
.me-ayuda summary::-webkit-details-marker { display: none; }
.me-ayuda summary svg { flex: none; transition: transform 160ms ease; }
.me-ayuda[open] summary svg { transform: rotate(180deg); }
@media (hover: hover) { .me-ayuda summary:hover { color: var(--color-text); } }
.me-ayuda ol { margin: 14px 0 0; display: block; columns: 2; column-gap: 56px; font-size: 13.5px; }
.me-ayuda li { break-inside: avoid; margin-bottom: 10px; }
@media (max-width: 900px) { .me-ayuda ol { columns: auto; } }
${SEGUIMIENTO} .me-escribirle { border-color: var(--color-border) !important; color: var(--color-body) !important; }
${SEGUIMIENTO} .me-escribirle[data-falta] { border-color: transparent !important; background: var(--color-primary-bg) !important; color: var(--chip-primary-fg) !important; font-weight: 600 !important; }
/* Varios datos en un renglón: el punto del medio no queda suelto cuando el renglón se corta. */
.me-tira { display: flex; flex-wrap: wrap; margin-left: -12px; }
.me-tira > * { position: relative; padding-left: 12px; white-space: nowrap; }
.me-tira > *::before { content: '·'; position: absolute; left: 4px; font-weight: 400; color: var(--color-muted); }
/* En una ventana angosta la tabla deja su lugar a la lista: lo que falta y el botón siguen en columna, para recorrerlos de arriba abajo. */
@media (min-width: 769px) {
  ${SEGUIMIENTO} .sa-tabla-marco[data-no-entra] + .sa-lista li { display: flex; align-items: center; }
  ${SEGUIMIENTO} .sa-tabla-marco[data-no-entra] + .sa-lista .sa-fila[data-imagen] { flex: 1; min-width: 0; width: auto; padding-bottom: 11px; }
  ${SEGUIMIENTO} .sa-tabla-marco[data-no-entra] + .sa-lista .sa-fila[data-imagen] + .sa-fila-pie[data-botones] { flex: none; display: grid; grid-template-columns: 178px auto; align-items: center; gap: 12px; padding: 0 0 0 16px; }
}
${SEGUIMIENTO} .sa-solapas button em[data-aviso] { opacity: 1; color: var(--color-on-primary); }
@media (max-width: 768px) {
  ${SEGUIMIENTO} .sa-fila:has(+ .sa-fila-pie[data-botones]) { padding-bottom: 5px; }
  ${SEGUIMIENTO} .sa-fila-pie[data-botones] { flex-wrap: nowrap; align-items: center; padding-bottom: 11px; }
  ${SEGUIMIENTO} .sa-fila-pie[data-botones] > .me-ultimo { flex: 1; min-width: 0; font-size: 14px; line-height: 1.35; }
  ${SEGUIMIENTO} .sa-fila-pie[data-botones] > .me-ultimo small { font-size: 13.5px; }
  ${SEGUIMIENTO} .sa-fila-pie[data-botones] > .me-escribirle { flex: none; min-height: 38px; padding: 0 16px !important; border-radius: 10px !important; background: transparent !important; color: var(--color-body) !important; font-size: 14.5px !important; }
  ${SEGUIMIENTO} .sa-fila-pie[data-botones] > .me-escribirle:not([data-falta]) { margin-right: -16px; padding-left: 8px !important; font-weight: 500 !important; }
  ${SEGUIMIENTO} .sa-fila-pie[data-botones] > .me-escribirle[data-falta] { background: var(--color-primary-bg) !important; color: var(--chip-primary-fg) !important; font-weight: 600 !important; }
}

/* El cuadro para escribirle a un negocio: a la izquierda qué se manda y a quién, a la derecha cómo le llega. */
.me-escribir { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: 1fr auto; grid-template-areas: "campos vista" "pie vista"; gap: 16px 36px; }
.me-escribir > .sa-redactar { grid-area: campos; }
.me-escribir > .sa-redactar textarea { flex: 1; min-height: 260px; resize: none; }
@media (min-width: 901px) { .me-escribir .me-mail .sa-hoja { min-height: clamp(300px, 100vh - 440px, 560px); } }
.me-escribir > .sa-redactar > .sa-nota { padding-top: 12px; border-top: 1px solid var(--color-border); }
.me-escribir-pie { grid-area: pie; display: flex; flex-direction: column; gap: 12px; }
.me-escribir-vista { grid-area: vista; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.me-escribir-vista h4 { display: flex; align-items: center; height: 45px; margin: 0 0 -12px; font-size: 14px; font-weight: 400; color: var(--color-muted); }
/* El WhatsApp como le llega al dueño: la burbuja y, abajo, sus botones. */
.me-wa { flex: 1; min-height: 300px; padding: 20px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-surface); }
.me-wa-globo { max-width: 380px; border: 1px solid var(--color-border); border-radius: 4px 14px 14px 14px; background: var(--color-bg); overflow: hidden; }
.me-wa-globo > p { margin: 0; padding: 13px 15px 15px; font-size: 14.5px; line-height: 1.5; color: var(--color-text); white-space: pre-line; overflow-wrap: anywhere; }
.me-wa-globo > ul { margin: 0; padding: 0; list-style: none; }
.me-wa-globo > ul > li { padding: 11px 15px; border-top: 1px solid var(--color-border); font-size: 14.5px; font-weight: 500; line-height: 1.3; text-align: center; color: var(--chip-primary-fg); }
.me-al-tocar { margin: 0; padding-top: 16px; }
.me-al-tocar > div + div { margin-top: 12px; }
.me-al-tocar dt { font-size: 14px; font-weight: 500; line-height: 1.4; color: var(--color-text); }
.me-al-tocar dd { margin: 1px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--color-muted); }
@media (max-width: 900px) {
  .me-wa { min-height: 0; padding: 14px; }
  .me-escribir { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; grid-template-areas: "campos" "vista" "pie"; }
  /* Enviar queda siempre a mano, aunque se esté mirando la vista previa. */
  .me-escribir-pie { position: sticky; bottom: 0; z-index: 1; margin: 0 -24px -24px; padding: 12px 24px; background: var(--color-bg); border-top: 1px solid var(--color-border); }
  .me-mail .sa-hoja, .me-mail .sa-carga { min-height: 360px; }
}
@media (max-width: 768px) {
  .me-escribir-pie { margin: 0 -20px -24px; padding: 10px 16px; }
  .sa-cuadro .me-escribir-pie .sa-acciones { flex-direction: row; flex-wrap: nowrap; }
  .sa-cuadro .me-escribir-pie .sa-acciones > button { flex: 1; width: auto; }
  .sa-redactar textarea { font-size: 16px; resize: none; }
  /* El mensaje crece con lo que se escribe: en el dedo no hay de dónde estirarlo. */
  @supports (field-sizing: content) { .sa-redactar textarea { field-sizing: content; max-height: 60vh; } }
}

/* ─── Escribir (Correo, la cartera y Seguimiento) ────────────────────────────── */
.sa-redactar-fila { grid-template-columns: 74px minmax(0, 1fr); }
.sa-redactar-fila :is(input, select) { padding-left: 0; }
.sa-redactar-fila input[readonly] { color: var(--color-body); }
.sa-redactar textarea { padding: 16px 0; font-size: 15px; }
.sa-redactar :is(input, textarea)::placeholder { color: var(--color-subtle); opacity: 1; }
.sa-redactar-fila small { padding-left: 0; }
.sa-redactar:has(textarea:focus) :is(.sa-redactar-pie, .sa-nota:last-child) { border-color: var(--color-primary) !important; box-shadow: 0 -1px 0 0 var(--color-primary); }

/* El correo como se ve en la casilla de quien lo recibe: una sola ventana, con su asunto y quién escribe. */
.me-mail { flex: 1; display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--color-border-strong); border-radius: 12px; overflow: hidden; background: var(--color-bg); }
.me-mail-cab { padding: 18px 20px 16px; border-bottom: 1px solid var(--color-border); }
.me-mail-cab > strong { display: block; margin-bottom: 13px; font-size: 19px; font-weight: 700; letter-spacing: -0.03em; line-height: 1.25; color: var(--color-text); overflow-wrap: anywhere; }
.me-mail-cab > strong[data-vacio] { font-weight: 500; color: var(--color-subtle); }
.me-mail .sa-hoja { flex: 1; min-height: 380px; height: auto; border: 0; border-radius: 0; }
.me-mail .sa-carga { flex: 1; align-content: start; min-height: 380px; padding: 24px 20px; }
.me-de { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.me-de > div { flex: 1; align-self: center; min-width: 0; font-size: 13.5px; line-height: 1.45; color: var(--color-muted); overflow-wrap: anywhere; }
.me-de b { font-size: 14px; font-weight: 600; color: var(--color-text); }
.me-nombre { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 6px; }
/* Un correo recibido: el cuadro es la ventana y el mensaje va de borde a borde. */
.me-cuerpo { margin-top: 16px; }
.me-cuerpo > .sa-hoja { width: calc(100% + 48px); height: min(460px, 52vh); margin: 0 -24px; border-width: 1px 0; border-radius: 0; }
@media (max-width: 768px) { .me-cuerpo > .sa-hoja { width: calc(100% + 40px); margin: 0 -20px; } }

.me-antes { margin: 0 0 12px !important; }
.me-ambar { color: var(--chip-warning-fg); }
.me-casillas { margin-top: 6px; }
@media (max-width: 768px) { .me-casillas .sa-avatar { display: none; } }
@media (max-width: 480px) { ${CORREO} .sa-formulario .sa-campos { grid-template-columns: minmax(0, 1fr); gap: 16px; } }

/* ─── Correo ───────────────────────────────────────────────────────────────── */
${CORREO} .sa-pantalla > .sa-correo { gap: 28px 56px; }
${CORREO} .sa-redactar { margin-top: -8px; }
/* El atajo a la cartera, que es desde donde se les escribe a los negocios. */
.me-a-cartera { padding: 10px 0 11px; border-bottom: 1px solid var(--color-border); }
.me-a-cartera .cl-texto { font-size: inherit; color: var(--color-primary); }
@media (max-width: 768px) {
  /* La hoja blanca ya es la ventana del correo: sin otro marco adentro. */
  ${CORREO} .sa-bloque-cuerpo:has(> .me-mail) { padding: 0; }
  ${CORREO} .sa-bloque-cuerpo > .me-mail { border: 0; border-radius: 0; }
  ${CORREO} .me-mail-cab { padding: 16px; }
  /* Con un botón al lado del título, la bajada va abajo a todo el ancho y no en una tirita. */
  ${CORREO} .sa-bloque-cab:has(> button) { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 2px 12px; }
  ${CORREO} .sa-bloque-cab:has(> button) > div { display: contents; }
  ${CORREO} .sa-bloque-cab:has(> button) p { grid-column: 1 / -1; grid-row: 2; }
}
/* Lo que ya salió es para consultar: un renglón por correo y todo apagado, menos el asunto y lo que falló. */
.me-callada .sa-tabla td { padding-top: 10px; padding-bottom: 10px; font-size: 13.5px; color: var(--color-muted); }
.me-callada .sa-tabla td b { font-weight: 500; color: var(--color-text); }
.me-callada .sa-estado:is([data-tono="green"], [data-tono="gray"]) { font-weight: 400; color: var(--color-muted); }
.me-renglon { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (min-width: 769px) {
  /* Columnas fijas: una dirección larga no le saca lugar al asunto. */
  .me-callada .sa-tabla { table-layout: fixed; }
  .me-callada .sa-tabla th:is(:nth-child(2), :nth-child(3)) { width: 25%; }
  .me-callada .sa-tabla th:nth-child(4) { width: 96px; }
  .me-callada .sa-tabla th:nth-child(5) { width: 124px; }
  .me-callada .sa-tabla .sa-dos small { max-width: none; }
}
@media (min-width: 769px) and (max-width: 1240px) {
  .me-callada .sa-tabla td :is(span, b).me-renglon { font-size: 13px; }
  .me-callada .sa-tabla th:nth-child(2) { width: 26%; }
  .me-callada .sa-tabla th:nth-child(3) { width: 24%; }
  .me-callada .sa-tabla th:nth-child(4) { width: 84px; }
  .me-callada .sa-tabla th:nth-child(5) { width: 96px; }
  .me-callada .sa-tabla td:first-child .me-renglon { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; }
}
.me-callada .sa-fila-titulo { font-weight: 500; }
`
