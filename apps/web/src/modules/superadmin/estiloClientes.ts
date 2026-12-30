// Lo propio de Negocios, la cartera, la ficha, Dueños, Dominios, Admins, Actividad y Testeo. Lo compartido está en ./estilo.ts; esto va después y puede ajustarlo.
export const ESTILO_CLIENTES = `
/* ─── Lo que comparten estas secciones ─────────────────────────────────────── */
.cl { --cl-pasar: var(--color-surface); }
html.dark .cl { --cl-pasar: color-mix(in srgb, var(--color-surface-alt) 55%, var(--color-bg)); }
/* Cuántos hay es parte del título, no un dato en la otra punta. */
.cl .sa-bloque-cab:has(> .sa-cuantos) { justify-content: flex-start; gap: 8px; }
.cl .sa-bloque-cab:has(> .sa-cuantos) > div:first-child { flex: 0 1 auto; }
.cl .sa-quien b, .cl .sa-tabla .sa-fuerte { font-size: 15px; font-weight: 650; letter-spacing: -0.014em; }
.cl .sa-tabla .sa-dos b { font-weight: 400; color: var(--color-body); }
.cl .cl-suyo, .cl .sa-tabla .cl-suyo b { font-weight: 500; color: var(--color-text); }
.cl-juntos { display: flex; flex-wrap: wrap; gap: 0 9px; }
.cl .sa-tabla small.cl-juntos { display: flex; max-width: none; }
.cl-texto { padding: 0; border: 0; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1.4; }
@media (hover: hover) { .cl-texto:hover { color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; } }
/* Se ve como texto, pero en la pantalla táctil se toca con el dedo. */
@media (max-width: 900px) { .cl-texto { position: relative; } .cl-texto::before { content: ''; position: absolute; inset: -13px -10px; } }
/* Sin acción al lado, el encabezado no gasta un renglón: en la tablet el nombre ya está en la barra. */
@media (min-width: 769px) and (max-width: 900px) { .cl > .sa-encabezado:not(:has(> :nth-child(2))) { position: absolute; } }
/* Lo que solo escucha un lector de pantalla no puede estirar la página cuando la tabla no entra y queda escondida. */
.cl .sa-tabla-marco { position: relative; }
/* La fila que se señala se agranda un poco para los costados: el texto no queda pegado al borde del color. */
@media (min-width: 769px) { .cl .sa-tabla-marco { margin: 0 -14px; padding: 0 14px; } }
@media (hover: hover) {
  .cl .sa-tabla tr[data-toca]:hover td { background: var(--cl-pasar); }
  .cl .sa-tabla tr[data-toca]:hover td:first-child { box-shadow: -14px 0 0 var(--cl-pasar); }
  .cl .sa-tabla tr[data-toca]:hover td:last-child { box-shadow: 14px 0 0 var(--cl-pasar); }
}

/* ─── Negocios ─────────────────────────────────────────────────────────────── */
/* Donde el dato no corresponde queda una raya, sin peso. */
.cl-no-va::before { content: '–'; color: var(--color-border-strong); }
/* Buscar va en el renglón del título porque es a lo que se viene; los módulos son las solapas de la tabla y quedan
   apoyados en ella; reales o de prueba casi no se toca y va chico, en la otra punta. */
@media (min-width: 769px) {
  .cl-negocios { --fila: 2; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 0 14px; align-items: center; }
  .cl-negocios > *, .cl-negocios > .sa-encabezado p { grid-column: 1 / -1; min-width: 0; }
  .cl-negocios > :is(.sa-encabezado, .sa-filtros), .cl-negocios :is(.sa-herramientas, .sa-encabezado > div:first-child) { display: contents; }
  .cl-negocios h1 { grid-area: 1 / 1; }
  .cl-negocios .sa-buscador { grid-area: 1 / 2; justify-self: end; width: 100%; max-width: 320px; }
  .cl-negocios .sa-encabezado > button { grid-area: 1 / 3; }
  .cl-negocios .sa-solapas { grid-row: var(--fila); grid-column: 1 / 3; margin-top: 26px; border: 0; min-width: 0; }
  /* La tira de solapas recorta lo que sobresale: el anillo del foco va por adentro, con aire a los costados. */
  .cl-negocios .sa-solapas { margin-left: -10px; padding: 0 10px; }
  .cl-negocios .sa-solapas button:focus-visible { outline: 0; }
  .cl-negocios .sa-solapas button:focus-visible::before { content: ''; position: absolute; inset: 5px -8px 6px; border: 2px solid var(--color-primary); border-radius: 9px; }
  .cl-negocios .sa-segmentos { grid-row: var(--fila); grid-column: 3; place-self: end; margin-bottom: 7px; }
  .cl-negocios .sa-segmentos button { height: 26px; padding: 0 10px; font-size: 13px; }
  .cl-negocios::after { content: ''; grid-row: var(--fila); grid-column: 1 / -1; align-self: end; height: 1px; background: var(--color-border-strong); }
  .cl-negocios > .sa-encabezado p { grid-row: 4; max-width: none; margin: 16px 0 2px; }
  .cl-negocios[data-tipo="reales"] > .sa-encabezado p { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); }
  .cl-negocios > :is(.sa-bloque, .sa-carga, .sa-aviso) { grid-row: 5; }
  .cl-negocios > .sa-aviso { margin-top: 20px; }
  /* El dominio propio va entero, en su renglón. */
  .sa-panel[data-seccion] .cl-negocios .sa-tabla .sa-quien:not([data-entera]) small { max-width: 300px; white-space: normal; }
  .cl-negocios .sa-quien small i { display: none; }
  .cl-negocios .sa-quien small span { display: block; }
  /* Una cortesía es de dónde viene la suscripción, no una alarma: va escrita al lado del estado. */
  .cl-negocios .sa-estado + .sa-etiqueta { height: auto; margin-left: -3px; padding: 0; background: none; font-size: 13.5px; font-weight: 400; color: var(--color-muted); }
  .cl-negocios .sa-estado + .sa-etiqueta::before { content: '·'; margin-right: 5px; }
}
@media (min-width: 769px) and (max-width: 900px) { .cl-negocios .sa-buscador { grid-area: 1 / 1 / 2 / 3; justify-self: stretch; max-width: none; } }
/* Con el menú puesto y la ventana angosta, las solapas necesitan todo el renglón. */
@media (min-width: 901px) and (max-width: 1040px) {
  .cl-negocios { --fila: 3; }
  .cl-negocios .sa-buscador { grid-area: 2 / 1 / 3 / 3; justify-self: stretch; max-width: none; margin-top: 18px; }
  .cl-negocios .sa-segmentos { grid-row: 2; margin: 18px 0 0; place-self: center end; }
  .cl-negocios .sa-solapas { grid-column: 1 / -1; }
}

/* ─── Cartera ──────────────────────────────────────────────────────────────── */
/* Los negocios reales con su plan, su pago, su armado y su contacto (lo que ve marketing, y también el resto del
   equipo). Todo va en palabras: el color aparece solo donde hay algo para mirar. */
.ca-web { color: var(--color-primary); text-decoration: none; overflow-wrap: break-word; }
/* La flecha va pegada al final de la dirección, también cuando sigue en otro renglón. */
.ca-web > span:first-of-type { white-space: nowrap; }
.ca-web svg { display: inline; margin-left: 2px; vertical-align: -1.5px; opacity: 0.75; }
.ca-web:focus-visible { border-radius: 4px; }
@media (hover: hover) { .ca-web:hover { text-decoration: underline; text-underline-offset: 3px; } }
.ca-pago > i, .ca-armado > i { display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; vertical-align: 1px; }
.ca-pago[data-tono] > span { font-weight: 550; }
.ca-pago[data-tono="amber"] > span, .ca-armado[data-ojo] { color: var(--chip-warning-fg); }
.ca-pago[data-tono="amber"] > i, .ca-armado[data-ojo] > i { background: var(--color-warning); }
.ca-pago[data-tono="red"] > span { color: var(--chip-error-fg); }
.ca-pago[data-tono="red"] > i { background: var(--color-error); }
/* Por dónde escribirle, en un renglón: el azul queda para WhatsApp, que es por donde contestan. */
.ca-canales { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 0 7px; font-size: 13.5px; line-height: 1.5; }
.ca-canales > i { font-style: normal; color: var(--color-border-strong); }
.ca-canales > a { color: var(--color-body); text-decoration: underline; text-decoration-color: var(--color-border-strong); text-underline-offset: 3px; }
.ca-canales > a[data-principal] { font-weight: 500; color: var(--color-primary); text-decoration: none; }
.ca-canales > a:focus-visible { border-radius: 4px; }
@media (hover: hover) { .ca-canales > a:hover { color: var(--color-primary); text-decoration: underline; text-decoration-color: currentColor; } }
.cl-cartera .sa-total b { font-weight: 600; color: var(--color-text); }
.cl-cartera .ca-ir { font-size: inherit; color: var(--color-primary); }
@media (min-width: 769px) {
  .cl-cartera .sa-tabla td { padding-top: 14px; padding-bottom: 14px; vertical-align: top; }
  .cl-cartera .sa-tabla .sa-quien { align-items: flex-start; }
  .cl-cartera .sa-tabla .sa-quien small { max-width: 272px; }
  .cl-cartera .sa-tabla .sa-dos b { white-space: nowrap; }
  .cl-cartera .sa-tabla .sa-dos[data-entera] small { max-width: 204px; white-space: normal; overflow-wrap: break-word; }
  .cl-cartera .sa-tabla .ca-canales { white-space: nowrap; flex-wrap: nowrap; }
  /* La pausa se dice con la marca del logo, como en Negocios. */
  .cl-cartera .sa-tabla .sa-avatar[data-estado]::after { display: block; }
}
/* En la lista del teléfono nada se corta: el plan con su pago y lo que haya para mirar siguen abajo si no entran. */
.cl-cartera .sa-fila-detalle { white-space: normal; }
.cl-cartera .sa-fila-detalle > .ca-armado { font-weight: 500; }

/* El detalle de un negocio de la cartera. */
.ca-detalle { display: flex; flex-direction: column; gap: 14px; }
.ca-detalle > .sa-nota:first-child { margin-top: -6px; }
.ca-detalle .sa-datos { margin: 0; }
.ca-detalle .sa-datos > div { align-items: flex-start; }
.ca-detalle .sa-datos dt { flex: none; color: var(--color-muted); }
.ca-detalle .sa-datos dd { min-width: 0; font-weight: 550; }
.ca-detalle .sa-datos dd small { display: block; margin-top: 1px; font-size: 13px; font-weight: 400; line-height: 1.45; color: var(--color-muted); }
.ca-detalle .sa-datos dd small .ca-pago[data-tono] > i { margin-right: 5px; }
.ca-detalle h4 { margin: 8px 0 -8px; font-size: 14px; font-weight: 650; line-height: 1.4; color: var(--color-text); }
.ca-detalle .cl-canal { align-items: baseline; padding: 7px 0; border-top: 1px solid var(--color-border); }
.ca-detalle .cl-canal:first-child { border-top: 0; }
.ca-detalle .cl-canal > span { width: 78px; }
.ca-detalle .sa-acciones { margin-top: 4px; }

/* Un canal de contacto: el nombre y el enlace, alineados. Todo ahí es un enlace, así que el azul queda para WhatsApp. */
.cl-canal { display: flex; gap: 10px; padding: 3px 0; font-size: 14px; line-height: 1.4; color: var(--color-body); text-decoration: none; }
.cl-canal > span { flex: none; width: 68px; color: var(--color-muted); }
.cl-canal > b { min-width: 0; font-weight: 400; overflow-wrap: break-word; text-decoration: underline; text-decoration-color: var(--color-border-strong); text-underline-offset: 3px; }
.cl-canal[data-principal] > b { font-weight: 500; color: var(--color-primary); text-decoration: none; }
span.cl-canal > b { text-decoration: none; color: var(--color-subtle); }
.cl-canal em { display: inline-block; width: 100%; font-style: normal; font-weight: 500; color: var(--color-text); }
:is(.cl-canal, .cl-texto):focus-visible { border-radius: 5px; }
@media (hover: hover) { :is(a, button).cl-canal:hover > b { color: var(--color-primary); text-decoration: underline; text-decoration-color: currentColor; } }
/* El renglón que, en vez de salir del panel, abre el cuadro para escribirle. */
button.cl-canal { width: 100%; border: 0; background: transparent; font-family: inherit; text-align: left; }

/* ─── Cartera · escribirles ──────────────────────────────────────────────────
   El cuadro es el de Seguimiento (.me-escribir: a la izquierda el correo, a la derecha cómo le llega) y suma lo suyo:
   a quiénes, lo que se completa solo, el avance y lo que no salió. */
.ca-para > button { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; height: 44px; padding: 0 4px 0 0; border: 0; background: transparent; color: var(--color-text); font-family: inherit; font-size: 14px; text-align: left; }
.ca-para > button > b { font-weight: 500; }
.ca-para > button > span { display: inline-flex; align-items: center; gap: 3px; font-size: 13.5px; font-weight: 500; color: var(--color-primary); }
.ca-para > button svg { transition: transform 140ms ease; }
.ca-para > button[aria-expanded="true"] svg { transform: rotate(180deg); }
.ca-para > button:focus-visible { border-radius: 6px; }
.ca-para > button:disabled { opacity: 0.6; }
.ca-lista { margin: 12px 0 4px; border: 1px solid var(--color-border); border-radius: 10px; overflow: hidden; }
.ca-lista-cab { display: flex; gap: 18px; padding: 9px 14px; border-bottom: 1px solid var(--color-border); background: var(--color-surface); }
.ca-lista-cab .cl-texto { color: var(--color-primary); }
.ca-lista ul { margin: 0; padding: 2px 14px; list-style: none; max-height: 232px; overflow-y: auto; overscroll-behavior: contain; }
.ca-lista li + li { border-top: 1px solid var(--color-border); }
.ca-lista .sa-tilde { padding: 8px 0; }
.ca-lista .sa-tilde > span { flex: 1; min-width: 0; }
.ca-lista .sa-tilde b { display: block; font-weight: 550; }
.ca-lista .sa-tilde small { display: block; font-size: 13px; line-height: 1.45; color: var(--color-muted); overflow-wrap: anywhere; }
.ca-lista .sa-tilde small[data-antes] { color: var(--chip-warning-fg); }
/* Con la lista abierta el mensaje cede lugar: enviar sigue a la vista sin tener que bajar. */
.me-escribir > .sa-redactar:has(> .ca-lista) textarea { flex: 1 1 128px; min-height: 128px; }
.sa-redactar .ca-lista .sa-tilde input:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.ca-variables { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 12px; border-top: 1px solid var(--color-border); font-size: 13px; color: var(--color-muted); }
.ca-variables > button { height: 28px; padding: 0 11px; border: 1px solid var(--color-border-strong); border-radius: 14px; background: var(--color-bg); color: var(--color-text); font-family: inherit; font-size: 13px; font-weight: 500; }
.ca-variables > button:disabled { opacity: 0.5; }
@media (hover: hover) { .ca-variables > button:hover:not(:disabled) { border-color: var(--color-primary); color: var(--color-primary); } }
/* La raya de arriba ya la pone lo que se completa solo, y es la que se pone azul mientras se escribe el mensaje. */
.me-escribir > .sa-redactar > .ca-variables + .sa-nota { padding-top: 10px; border-top: 0; }
.sa-redactar:has(textarea:focus) > .ca-variables { border-color: var(--color-primary); box-shadow: 0 -1px 0 0 var(--color-primary); }
.sa-redactar:has(textarea:focus) > .ca-variables + .sa-nota:last-child { box-shadow: none; }
.ca-confirmar { margin: 0; padding: 12px 14px; border-radius: 10px; background: var(--color-primary-bg); font-size: 14px; line-height: 1.45; color: var(--color-body); text-wrap: pretty; }
.ca-confirmar b { font-weight: 600; color: var(--color-text); }
.ca-avance { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 16px; min-height: 36px; }
.ca-avance p { margin: 0; font-size: 14px; color: var(--color-body); font-variant-numeric: tabular-nums; }
.ca-avance p b { font-weight: 600; color: var(--color-text); }
.ca-avance progress { grid-column: 1 / -1; grid-row: 2; display: block; width: 100%; height: 6px; border: 0; border-radius: 3px; overflow: hidden; appearance: none; -webkit-appearance: none; background: var(--color-surface-alt); color: var(--color-primary); }
.ca-avance progress::-webkit-progress-bar { background: var(--color-surface-alt); }
.ca-avance progress::-webkit-progress-value { border-radius: 3px; background: var(--color-primary); transition: width 220ms ease; }
.ca-avance progress::-moz-progress-bar { border-radius: 3px; background: var(--color-primary); }
.ca-muestra { display: flex; align-items: center; gap: 6px; min-width: 0; height: 45px; margin: 0 0 -12px; font-size: 14px; color: var(--color-muted); }
.ca-muestra label { flex: none; }
.ca-muestra select { min-width: 0; height: 32px; padding-left: 0; border: 0; background-color: transparent; color: var(--color-text); font-family: inherit; font-size: 14px; font-weight: 550; text-overflow: ellipsis; background-position: right 8px center !important; padding-right: 28px !important; }
.ca-muestra select:focus-visible { border-radius: 6px; }
.ca-sin-nadie { padding: 24px 20px; }
.ca-salio { display: flex; flex-direction: column; gap: 12px; }
.ca-salio-titulo { margin: 0; font-size: 16px; font-weight: 650; line-height: 1.4; color: var(--color-text); }
.ca-salio h4 { margin: 8px 0 -6px; font-size: 14px; font-weight: 650; line-height: 1.4; color: var(--color-text); }
.ca-no-salieron { margin: 0; padding: 0; list-style: none; max-height: 264px; overflow-y: auto; overscroll-behavior: contain; }
.ca-no-salieron li { display: flex; flex-direction: column; gap: 1px; padding: 8px 0; border-top: 1px solid var(--color-border); font-size: 14px; line-height: 1.45; }
.ca-no-salieron li:first-child { border-top: 0; }
.ca-no-salieron b { font-weight: 550; color: var(--color-text); }
.ca-no-salieron span { font-size: 13px; color: var(--color-muted); }
.ca-salio .sa-acciones { margin-top: 4px; }
@media (prefers-reduced-motion: reduce) { .ca-para > button svg, .ca-avance progress::-webkit-progress-value { transition: none; } }

/* ─── Dominios ─────────────────────────────────────────────────────────────── */
.cl-cola { font-weight: 400; color: var(--color-muted); }
.cl-dominios { gap: 44px; }
@media (min-width: 769px) {
  .cl-dominios .sa-bloque:first-of-type .sa-tabla .sa-fuerte { font-size: 18px; font-weight: 750; letter-spacing: -0.032em; }
  .cl-dominios .sa-bloque:last-of-type .sa-tabla td { padding-top: 9px; padding-bottom: 9px; }
}

/* ─── Dueños y equipo en lista (celular, tablet) ──────────────────────────── */
.cl-duenos .sa-fila-titulo, .cl-admins .sa-fila-titulo { font-weight: 650; }
.cl-duenos .sa-fila-detalle, .cl-admins .sa-fila-detalle { font-size: 13.5px; white-space: normal; overflow-wrap: anywhere; }
.sa-panel .cl .sa-fila-detalle:has(> :is(.cl-suyo, .cl-rol)) { margin-bottom: 3px; font-size: 15px; }

/* ─── El equipo ───────────────────────────────────────────────────────────────── */
/* Texto corrido: si no entra en un renglón, el punto queda con el rol y no solo al empezar el de abajo. */
.cl-rol { display: inline; }
.cl .cl-rol b { display: inline; font-size: inherit; font-weight: 500; letter-spacing: 0; color: var(--color-body); }
.cl .sa-fila .cl-rol b { color: var(--color-text); }
.cl-rol > b + span::before { content: '\\00a0· '; }
.cl-rol > span:not(.sa-etiqueta, :last-child)::after { content: ' '; letter-spacing: 4px; }
.cl .cl-rol .sa-etiqueta { height: 20px; margin: 0 6px 0 0; padding: 0 7px; font-size: 12px; vertical-align: 1px; }
@media (min-width: 769px) {
  .cl-admins .sa-tabla .sa-quien small { max-width: none; margin-top: 1px; font-size: 13px; white-space: normal; }
  .cl-admins .sa-tabla td { padding-top: 14px; padding-bottom: 14px; }
  .sa-panel[data-seccion="admins"] .cl-admins :is(.sa-al-final[data-quietas], .sa-fila-pie[data-botones]) button:not(:first-child) { color: var(--color-muted) !important; }
}
/* Con el menú puesto, los botones siguen al lado mientras entren; si van abajo, arrancan donde arranca el nombre. */
@media (min-width: 1000px) and (max-width: 1100px) {
  .cl-admins .sa-tabla-marco[data-no-entra] + .sa-lista li { display: flex; align-items: center; }
  .cl-admins .sa-tabla-marco[data-no-entra] + .sa-lista li > .sa-fila { flex: 1; min-width: 0; width: auto; padding-bottom: 11px; }
  .cl-admins .sa-tabla-marco[data-no-entra] + .sa-lista .sa-fila[data-imagen] + .sa-fila-pie[data-botones] { flex: none; padding: 0 4px 0 16px; }
}
@media (min-width: 901px) and (max-width: 999px) { .cl-admins .sa-fila[data-imagen] + .sa-fila-pie[data-botones] { padding-left: 46px; } }
@media (min-width: 769px) and (hover: hover) {
  .sa-panel[data-seccion="admins"] .cl-admins :is(.sa-al-final[data-quietas], .sa-fila-pie[data-botones]) button:not(:first-child):hover { color: var(--color-text) !important; }
  .sa-panel[data-seccion="admins"] .cl-admins :is(.sa-al-final[data-quietas], .sa-fila-pie[data-botones]) button.cl-peligro:hover { color: var(--chip-error-fg) !important; }
}
/* Reactivar o volver a mostrar no rompe nada: el botón va en azul y el rojo queda para suspender y desactivar. */
.cl-sin-peligro { display: contents; }
.cl-sin-peligro .sa-acciones > button:last-child { background: var(--color-primary) !important; color: var(--color-on-primary) !important; }
.sa-cuadro .cl-grupo { gap: 14px; }
.sa-cuadro .cl-grupo > legend { margin-bottom: 2px; font-size: 16px; font-weight: 700; letter-spacing: -0.02em; }
.sa-cuadro .cl-grupo + .cl-grupo { padding-top: 20px; }
.sa-cuadro .cl-grupo > .sa-nota { margin-top: -6px; }
.cl-permisos h4 { margin: 0 0 5px; font-size: 14px; font-weight: 550; line-height: 1.5; color: var(--color-text); }
.cl-permisos .sa-tilde b { display: block; font-weight: 550; }
.cl-permisos .sa-tilde small { display: block; font-size: 13px; line-height: 1.45; color: var(--color-muted); }
.cl-permisos .sa-tilde + .sa-nota { margin-top: 6px; }
@media (max-width: 560px) { .sa-cuadro .cl-grupo .sa-campos { grid-template-columns: minmax(0, 1fr); } }

/* ─── Actividad ────────────────────────────────────────────────────────────── */
.cl-dias { display: grid; gap: 22px; }
.cl-dias h2 { margin: 0; font-size: 18px; font-weight: 750; line-height: 1.3; letter-spacing: -0.032em; color: var(--color-text); }
.cl-dias h2 small { font-size: 13px; font-weight: 400; letter-spacing: 0; color: var(--color-muted); }
.cl-dias ol { margin: 0; padding: 0; list-style: none; }
.cl-dias p { margin: 0; }
.cl-dias p b { display: block; font-size: 15px; font-weight: 600; line-height: 1.4; letter-spacing: -0.012em; color: var(--color-text); }
.cl-dias p b[data-ojo] { color: var(--chip-warning-fg); }
.cl-dias p span { display: block; font-size: 13.5px; line-height: 1.4; color: var(--color-body); }
.cl-dias time { font-size: 13.5px; line-height: 1.4; color: var(--color-muted); }
.cl-quien { font-size: 14px; line-height: 1.4; color: var(--color-body); }
@media (min-width: 769px) {
  .cl-dias > section { display: grid; grid-template-columns: 148px minmax(0, 1fr); align-items: start; border-top: 1px solid var(--color-border-strong); }
  .cl-dias h2 { position: sticky; top: 0; padding: 12px 0; }
  .cl-dias h2 small { display: block; margin-top: 1px; line-height: 1.4; }
  .cl-dias h2 small::first-letter { text-transform: uppercase; }
  .cl-dias li { display: grid; grid-template-columns: 44px minmax(0, 1.3fr) minmax(0, 0.8fr) minmax(0, 1.3fr); gap: 0 18px; align-items: baseline; padding: 12px 0; }
  .cl-dias li + li { border-top: 1px solid var(--color-border); }
}
@media (min-width: 769px) and (max-width: 1040px) {
  .cl-dias > section { grid-template-columns: 116px minmax(0, 1fr); }
  .cl-dias li { grid-template-columns: 44px minmax(0, 1.2fr) minmax(0, 1fr); }
  .cl-dias li .sa-detalle-log { grid-column: 2 / -1; margin-top: 3px; }
}

/* ─── Testeo de emails ─────────────────────────────────────────────────────── */
/* Como un correo de verdad: la bandeja a la izquierda y el mensaje abierto al lado. */
.cl-correo { display: grid; grid-template-columns: 324px minmax(0, 1fr); align-items: start; border-top: 1px solid var(--color-border-strong); }
.cl-bandeja { position: sticky; top: 0; max-height: 100vh; max-height: 100dvh; overflow-y: auto; overscroll-behavior: contain; margin-left: -12px; padding: 0 12px 24px; border-right: 1px solid var(--color-border); scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; }
.cl-bandeja h2 { position: sticky; top: 0; z-index: 1; margin: 0; padding: 14px 0 6px; background: var(--sa-suelo); font-size: 13px; font-weight: 500; line-height: 1.4; color: var(--color-muted); }
.cl-bandeja button { display: block; width: calc(100% + 12px); margin-left: -12px; padding: 9px 12px; border: 0; border-radius: 10px; background: transparent; color: inherit; font-family: inherit; text-align: left; }
.cl-bandeja :is(b, small) { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.4; }
.cl-bandeja b { font-size: 14px; font-weight: 600; letter-spacing: -0.008em; color: var(--color-text); }
.cl-bandeja small { font-size: 13px; color: var(--color-muted); }
.cl-bandeja button[aria-pressed="true"] { background: var(--color-primary-bg); }
.cl-bandeja button[aria-pressed="true"] b { color: var(--chip-primary-fg); }
.cl-bandeja button[aria-pressed="true"] small { color: var(--color-body); }
.cl-bandeja button:focus-visible { outline-offset: -2px; }
@media (hover: hover) { .cl-bandeja button:not([aria-pressed="true"]):hover { background: var(--cl-pasar); } }
.cl-mensaje { min-width: 0; padding: 22px 0 0 40px; }
.cl-mensaje h2 { margin: 0; font-size: 28px; font-weight: 800; line-height: 1.15; letter-spacing: -0.045em; color: var(--color-text); text-wrap: balance; overflow-wrap: anywhere; }
.cl-para { display: flex; align-items: center; gap: 12px; margin-top: 16px; padding: 8px 0; border-top: 1px solid var(--color-border); border-bottom: 1px solid var(--color-border); }
.cl-para:has(input:focus) { border-bottom-color: var(--color-primary); box-shadow: 0 1px 0 var(--color-primary); }
.cl-para > span { font-size: 14px; color: var(--color-muted); }
.cl-para input { flex: 1; min-width: 0; height: var(--sa-campo); padding: 0; border: 0; background: transparent; color: var(--color-text); font-family: inherit; font-size: 15px; outline: none; }
/* El foco se ve en la línea de abajo, que pasa a azul y al doble. */
.cl .cl-para input:focus-visible { outline: 0; }
.cl-para input::placeholder { color: var(--color-subtle); opacity: 1; }
.cl-enviado { margin: 12px 0 0; font-size: 14px; font-weight: 500; line-height: 1.45; color: var(--chip-success-fg); }
.cl-enviado[data-mal] { color: var(--chip-error-fg); }
.cl-mensaje > .sa-nota { margin-top: 10px; }
.cl-mensaje > iframe { display: block; width: 100%; height: 700px; margin-top: 22px; border: 1px solid var(--color-border); border-radius: 14px; background: #fff; }
@media (max-width: 900px) {
  .cl-correo { grid-template-columns: minmax(0, 1fr); gap: 16px; border: 0; }
  .cl-bandeja { display: none; }
  .cl-mensaje { padding: 0; }
}

/* ─── La ficha de un negocio ───────────────────────────────────────────────── */
.cl-ficha { gap: 32px; }
.cl-ficha .sa-ficha-cab { padding-left: 0; }
/* Una dirección larga sigue abajo, con la flecha pegada a la última palabra. */
.cl-ficha .sa-ficha-cab .sa-link { display: block; min-width: 0; white-space: normal; overflow-wrap: anywhere; }
.cl-ficha .sa-ficha-cab .sa-link svg { display: inline-block; vertical-align: -1.5px; }
/* Cuánto vende manda; pedidos, clientes y productos acompañan. */
.cl-cuanto { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 20px 56px; padding-top: 14px; border-top: 1px solid var(--color-border-strong); }
.cl-manda { flex: 1 1 auto; }
.cl-manda > span { display: block; font-size: 14px; font-weight: 500; line-height: 1.6; color: var(--color-body); }
.cl-manda > strong { display: block; margin-top: 8px; font-size: clamp(48px, 4.9vw, 70px); font-weight: 800; line-height: 0.96; letter-spacing: -0.06em; font-variant-numeric: normal; white-space: nowrap; color: var(--color-text); }
.cl-manda > small { display: block; margin-top: 12px; font-size: 14px; line-height: 1.4; color: var(--color-body); }
.cl-manda[data-chica] > strong { margin-top: 2px; font-size: 40px; letter-spacing: -0.055em; }
.cl-acompanan { flex: 1 1 250px; max-width: 340px; margin: 0; }
.cl-acompanan > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 16px; padding: 9px 0; border-top: 1px solid var(--color-border); }
.cl-acompanan > div:first-child { padding-top: 0; border-top: 0; }
.cl-acompanan > div:last-child { padding-bottom: 0; }
.cl-acompanan dt { font-size: 14px; line-height: 1.4; color: var(--color-body); }
.cl-acompanan dd { margin: 0; font-size: 13px; line-height: 1.35; color: var(--color-muted); }
.cl-acompanan > div:not(:has(> dd + dd)) dt { grid-row: 1 / span 2; }
.cl-acompanan dt + dd { grid-area: 1 / 2 / span 2 / 3; font-size: 20px; font-weight: 750; letter-spacing: -0.035em; font-variant-numeric: normal; text-align: right; color: var(--color-text); }

.cl-actividad { padding-top: 12px; border-top: 1px solid var(--color-border-strong); }
.cl-actividad h2 { margin: 0; font-size: 18px; font-weight: 750; line-height: 1.3; letter-spacing: -0.032em; color: var(--color-text); }
.cl-graficos { display: grid; gap: 30px; margin-top: 20px; }
.cl-graficos > div { min-width: 0; }
.cl-graficos h3, .cl-pagos h3 { margin: 0; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
.cl-graficos h3 { margin-bottom: 14px; }
.cl-catalogo .sa-falta { color: var(--chip-warning-fg); }

.cl-pagos { margin-top: 24px; }
.cl-pagos ul { margin: 3px 0 0; padding: 0; list-style: none; }
.cl-pagos li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: baseline; gap: 0 14px; padding: 6px 0; font-size: 13.5px; line-height: 1.4; color: var(--color-muted); }
.cl-pagos b { grid-area: 1 / 3; font-weight: 500; color: var(--color-text); }
.cl-pagos .sa-estado { grid-area: 1 / 2; font-size: inherit; }
/* Un cobro que falló o está pendiente se escribe abajo: la fecha queda entera y los importes, uno debajo del otro. */
.cl-pagos .sa-estado:is([data-tono="red"], [data-tono="amber"]) { grid-area: 2 / 1 / 3 / -1; justify-self: start; }
@media (max-width: 380px) { .cl-pagos li { gap: 0 8px; font-size: 13px; } }
.cl-ficha .cl-acciones { margin-top: 16px; border-top: 1px solid var(--color-border); }

/* Lo que se consulta de vez en cuando va más chico. */
.cl-menor:empty { display: none; }
.cl-menor .sa-bloque-cab h2 { font-size: 15px; font-weight: 650; letter-spacing: -0.016em; }
.cl-menor .sa-datos { margin-top: -9px; }
.cl-menor .sa-datos > div:first-child { border-top: 0; }
@media (min-width: 769px) {
  .cl-ficha .sa-administrar button { padding: 10px 0; }
  .cl-menor .sa-bloque { border-top-color: var(--color-border); }
  .cl-menor .sa-bloque-cab { padding-top: 12px; }
  .cl-menor .sa-bloque-cuerpo { padding-top: 10px; }
  .cl-menor .sa-renglones { margin: -8px 0; }
  .cl-menor .sa-renglon { padding: 8px 0; }
}
/* En una tablet o en una ventana angosta no hay lugar para la columna del costado (el catálogo quedaba en una tirita):
   la suscripción y lo que se puede hacer van a la par, y lo demás, a todo el ancho. */
@media (min-width: 769px) and (max-width: 1240px) {
  .cl-ficha :is(.sa-ficha-ancho, .sa-ficha-lado) { display: contents; }
  .cl-ficha .sa-ficha { display: grid; grid-template: auto auto 1fr / repeat(2, minmax(0, 1fr)); gap: 34px 44px; align-items: start; }
  .cl-ficha .sa-ficha-ancho > *, .cl-ficha .sa-ficha-entera { grid-column: 1 / -1; }
  .cl-ficha .sa-ficha-lado > :nth-child(1) { grid-area: 2 / 1 / 4 / 2; }
  .cl-ficha .sa-ficha-lado > :is(:nth-child(2), :nth-child(3)) { grid-column: 2; }
  .cl-ficha .sa-ficha-lado > :nth-child(4) { grid-column: 1 / -1; }
}
/* Con la columna al costado y la ventana justa, lo que acompaña va abajo del número, a la par. */
@media (min-width: 1241px) and (max-width: 1400px) {
  .cl-acompanan { flex: 1 0 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 32px; max-width: none; }
  .cl-acompanan > div, .cl-acompanan > div:first-child { display: block; padding: 10px 0 0; border-top: 1px solid var(--color-border); }
  .cl-acompanan dt + dd { margin: 1px 0 2px; font-size: 24px; line-height: 1.25; text-align: left; }
}
/* El estado ya está escrito al lado. Sobre el logo queda solo el que está pausado, y del tamaño de un punto que se ve. */
.cl .sa-avatar[data-estado]::after { right: -5px; bottom: -5px; width: 13px; height: 13px; }
.cl .sa-avatar[data-estado="draft"]::after, .cl-ficha .sa-avatar[data-estado]::after { display: none; }
.cl-ficha .sa-vacia { padding: 2px 0; text-align: left; }
@media (min-width: 769px) { .cl-ficha .sa-bloque-cuerpo:not(.sa-al-ras) > .sa-vacia:first-child { margin-top: -8px; } }
@media (max-width: 768px) { .cl-ficha .sa-al-ras > .sa-vacia { padding: 16px; } }
.cl-ficha .sa-resenas { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 24px 48px; }
.cl-ficha .sa-resenas article { margin: 0; padding: 0; border: 0; }
.cl-ficha .sa-resenas p { font-size: 15px; }

.cl-google { display: grid; grid-template-columns: 328px minmax(0, 1.25fr) minmax(0, 1fr); gap: 28px 56px; align-items: start; }
.cl-google > .sa-aviso { grid-column: 1 / -1; }
.cl-google-datos { display: flex; flex-direction: column; gap: 26px; min-width: 0; }
.cl-google-datos .sa-renglones { display: block; }
.cl-google-datos .sa-renglon + .sa-renglon { border-top: 1px solid var(--color-border); }
.cl-google-lista { min-width: 0; }
.cl-google-lista .sa-tabla :is(th, td) { padding-top: 9px; padding-bottom: 9px; }
.cl-google-lista .sa-tabla th { padding-top: 0; }
.cl-google-lista .sa-tabla .sa-fuerte { font-size: 14px; font-weight: 500; letter-spacing: 0; }
@media (min-width: 901px) and (max-width: 1240px) {
  .cl-google { grid-template-columns: 300px minmax(0, 1fr); gap: 28px 40px; }
  .cl-google-datos { grid-row: span 2; }
}
@media (max-width: 900px) { .cl-google { display: flex; flex-direction: column; align-items: stretch; gap: 26px; } }

/* ─── En el teléfono ───────────────────────────────────────────────────────── */
@media (max-width: 768px) {
  .cl-negocios .sa-encabezado p { display: none; }
  .cl-dominios { gap: 26px; }
  .cl-ficha { gap: 22px; }
  .cl-ficha .sa-ficha { gap: 24px; }
  /* El número va suelto sobre el fondo y lo que lo acompaña, en su hoja. */
  .cl-cuanto { display: block; padding-top: 0; border: 0; }
  .cl-cuanto > .cl-manda { padding: 0 4px; }
  .cl-cuanto > .cl-manda > strong { margin-top: 2px; font-size: clamp(38px, 12.6vw, 56px); }
  .cl-cuanto > .cl-manda > small { margin-top: 8px; }
  .cl-acompanan { max-width: none; margin-top: 16px; padding: 4px 16px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .cl-acompanan > div, .cl-acompanan > div:first-child, .cl-acompanan > div:last-child { min-height: 56px; padding: 8px 0; }
  .cl-acompanan dt { font-size: 15px; }
  .cl-actividad { padding-top: 0; border: 0; }
  .cl-actividad h2 { padding: 0 4px; font-size: 20px; font-weight: 800; letter-spacing: -0.04em; }
  .cl-graficos { margin-top: 10px; padding: 16px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .cl-ficha .cl-acciones { margin-bottom: -10px; }
  .cl-menor .sa-bloque-cab h2 { padding: 0; font-size: 16px; font-weight: 700; }
  .cl-ficha .sa-resenas { gap: 0; grid-template-columns: minmax(0, 1fr); }
  .cl-ficha .sa-resenas article + article { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--color-border); }
  .cl-google-lista h3 { margin: 0 0 2px; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
  .cl-google-lista .sa-fila { min-height: 56px; padding: 9px 0; }

  .cl-duenos .sa-fila { align-items: flex-start; }
  .cl-duenos .sa-fila:has(+ .sa-fila-pie) { padding-bottom: 3px; }
  .cl-escribirle { display: flex; flex-wrap: wrap; gap: 0 12px; width: 100%; font-size: 13.5px; line-height: 1.45; color: var(--color-muted); }
  .cl-escribirle > span:first-child { flex: 1 0 100%; overflow-wrap: anywhere; }
  /* Escribirles, con el dedo: la lista y lo que se completa solo se tocan cómodos. */
  .ca-para > button { height: 50px; font-size: 16px; }
  .ca-para > button > span { font-size: 14.5px; }
  .ca-lista .sa-tilde { padding: 11px 0; }
  .ca-lista ul { max-height: 46vh; }
  .ca-variables > span { flex: 1 0 100%; font-size: 14px; }
  .ca-variables > button { height: 36px; padding: 0 14px; border-radius: 18px; font-size: 14px; }
  .ca-muestra { height: auto; margin: 8px 0 -4px; flex-wrap: wrap; }
  .ca-muestra select { height: 40px; font-size: 16px; }
  /* En el detalle de la cartera cada canal se toca con el dedo. */
  .ca-detalle .cl-canal { align-items: center; min-height: 44px; padding: 5px 0; font-size: 15px; }
  .ca-detalle .cl-canal > span { width: 78px; font-size: 14px; }
  .ca-detalle .cl-canal > b { overflow-wrap: anywhere; text-decoration: none; }
  .ca-detalle .sa-datos > div { font-size: 15px; }
  .cl-cartera .sa-total { border: 0; padding: 14px 4px 0; }
  .cl-admins .sa-fila-pie[data-botones] > button:not(:first-child) { color: var(--color-muted) !important; }

  .cl-dias { gap: 24px; }
  .cl-dias h2 { display: flex; align-items: baseline; gap: 8px; padding: 0 4px 10px; font-size: 20px; font-weight: 800; letter-spacing: -0.04em; }
  .cl-dias h2 small { font-size: 14px; }
  .cl-dias ol { border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .cl-dias li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1px 12px; align-items: baseline; padding: 12px 16px; }
  .cl-dias li + li { box-shadow: inset 0 1px 0 var(--color-border); }
  .cl-dias li > * { grid-column: 1; }
  .cl-dias time { grid-area: 1 / 2; }
  .cl-dias p { grid-row: 1; }
  .cl-dias p b { font-size: 16px; font-weight: 550; line-height: 1.3; }
  .cl-dias p span { margin-top: 2px; font-size: 15px; color: var(--color-text); }
  .cl-quien { font-size: 14px; color: var(--color-muted); }
  .cl-dias .sa-detalle-log { grid-column: 1 / -1; font-size: 13.5px; }
  .cl-registro .sa-total { border: 0; padding: 14px 4px 0; }

  .cl-mensaje { padding: 18px 16px 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .cl-mensaje h2 { font-size: 23px; }
  .cl-para { flex-wrap: wrap; gap: 0 12px; padding: 4px 0 14px; border-bottom: 0; }
  .cl-para > span { font-size: 15px; }
  .cl-para input { flex: 1 1 60%; box-shadow: 0 1px 0 var(--color-border); }
  .cl-para:has(input:focus) { box-shadow: none; }
  .cl-para input:focus { box-shadow: 0 2px 0 var(--color-primary); }
  .cl-para button { width: 100%; margin-top: 12px; }
  .cl-enviado { margin: 0 0 10px; }
  .cl-mensaje > .sa-nota { margin-top: 0; }
  .cl-mensaje > iframe { width: calc(100% + 32px); margin: 16px -16px 0; border: 0; border-top: 1px solid var(--color-border); border-radius: 0; }
}
`
