// Marketing: canales, leads, videos, plantillas y tandas: lo que estas pantallas suman a la hoja común (./estilo.ts).
// Mismas reglas y mismos nombres de color; en el celular (max-width: 768px) listas y no tarjetas.
export const ESTILO_MARKETING = `
/* ─── Cómo empieza cada canal ──────────────────────────────────────────────── */
/* El título, y al lado cómo está el Claude de cada uno: conectado, un renglón callado; sin conectar, un panel que se ve. */
.mk-portada { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 14px 32px; }
.mk-portada:has(> .mk-claude[data-falta]) { row-gap: 26px; }
.mk-claude { display: contents; }
.mk-claude[data-falta] { display: block; grid-column: 1 / -1; }
.mk-claude-fila { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 4px 22px; }
.mk-claude-fila h2 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.mk-claude-fila .sa-estado { font-weight: 400; color: var(--color-muted); }
.mk-claude-fila .sa-varios { gap: 4px 18px; }
.mk-claude:not([data-falta]) > .sa-pasos { grid-column: 1 / -1; margin-top: 2px; }
.mk-quieto { padding: 4px 0; border: 0; background: none; color: var(--color-body); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1.4; }
@media (hover: hover) { .mk-quieto:hover { color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; } }
/* Conectado es lo normal: en las solapas se marca solo lo que falta conectar. */
.sa-panel[data-seccion="marketing"] .sa-solapas .sa-punto[data-tono="green"] { display: none; }
@media (min-width: 769px) {
  .sa-panel[data-seccion="marketing"] :is(.sa-solapas, .sa-segmentos[data-muchas], .mk-portada) + .sa-bloque { border-top: 0; }
  .sa-panel[data-seccion="marketing"] :is(.sa-solapas, .sa-segmentos[data-muchas], .mk-portada) + .sa-bloque > .sa-bloque-cab { padding-top: 0; }
}
/* Con qué cuenta se trabaja: la foto, el nombre y lo que hay que saber. */
.mk-cuenta { display: flex; align-items: center; gap: 12px 18px; min-width: 0; }
.mk-cuenta > div:not(.mk-cuenta-acciones) { flex: 1; min-width: 0; }
.mk-cuenta h2 { margin: 0; font-size: 13px; font-weight: 500; line-height: 1.4; color: var(--color-muted); }
.mk-cuenta strong { display: block; font-size: 24px; font-weight: 800; line-height: 1.25; letter-spacing: -0.045em; color: var(--color-text); overflow-wrap: anywhere; }
.mk-cuenta strong a { color: inherit; text-decoration: none; }
@media (hover: hover) { .mk-cuenta strong a:hover { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; } }
.mk-cuenta p { margin: 3px 0 0; font-size: 13px; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }
.mk-cuenta p + p { margin-top: 0; }
.mk-cuenta p [data-tono="red"] { color: var(--chip-error-fg); font-weight: 600; }
.mk-cuenta-acciones { flex: none; }
.mk-sin-cuenta { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
/* Los números de una cuenta: uno manda, los demás lo acompañan apoyados en la misma línea. */
.mk-numeros { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 22px 36px; padding: 18px 0 2px; }
.mk-num { display: grid; grid-template-columns: auto 1fr; align-items: baseline; gap: 3px 7px; min-width: 0; }
.mk-num > span { grid-column: 1 / -1; font-size: 13px; font-weight: 500; line-height: 1.35; color: var(--color-muted); }
.mk-num > strong { font-size: 20px; font-weight: 750; line-height: 1.2; letter-spacing: -0.035em; color: var(--color-text); }
.mk-num > small { font-size: 13px; line-height: 1.35; color: var(--color-muted); }
.mk-num[data-principal] { gap: 9px 12px; padding-right: 36px; border-right: 1px solid var(--color-border); }
.mk-num[data-principal] > strong { font-size: 52px; font-weight: 800; line-height: 0.92; letter-spacing: -0.06em; }
/* Cuánto cambió va arriba, al lado del nombre: así la cifra grande no empuja a las demás. */
.mk-num[data-principal]:has(.mk-cambio) > span { grid-column: 1; }
.mk-num[data-principal]:has(.mk-cambio) > small { grid-area: 1 / 2; }
.mk-num[data-principal]:has(.mk-cambio) > strong { grid-area: 2 / 1 / auto / span 2; }
.mk-cambio { font-weight: 600; color: var(--color-body); }
.mk-cambio[data-baja] { color: var(--chip-error-fg); }
.mk-bajo-numeros { margin-top: 14px; }
/* La línea que cierra los números se pinta hasta donde se llegó. */
.mk-avanza > .mk-numeros { padding: 0 0 16px; }
.mk-avanza > div:last-child { height: 3px; border-radius: 2px; background: var(--color-border); overflow: hidden; }
.mk-avanza > div:last-child > i { display: block; height: 100%; border-radius: 2px; background: var(--color-primary); }

/* ─── Preparar una publicación ─────────────────────────────────────────────── */
/* El video a un lado y su texto al otro; abajo, las reglas agrupadas y el botón. */
.mk-armar { display: grid; grid-template-columns: 248px minmax(0, 1fr); gap: 28px 44px; align-items: start; padding-top: 6px; }
.mk-toma { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.mk-toma .sa-subtitulo { margin: 0; }
.mk-ranura { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; aspect-ratio: 9 / 14; padding: 20px; border: 1.5px dashed var(--color-border-strong); border-radius: 14px; background: var(--color-surface); color: var(--color-subtle); text-align: center; overflow: hidden; }
.mk-ranura .sa-medidor { width: 100%; text-align: left; }
.mk-archivo { max-width: 100%; font-size: 13.5px; font-weight: 550; line-height: 1.45; text-align: center; color: var(--color-text); overflow-wrap: anywhere; }
.mk-mal { font-size: 13.5px; line-height: 1.45; color: var(--chip-error-fg); }
.mk-armar-texto { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.mk-arroba { font-weight: 400; color: var(--color-muted); }
.mk-reglas > div { display: grid; grid-template-columns: 196px minmax(0, 1fr); gap: 6px 28px; padding: 16px 0; border-top: 1px solid var(--color-border); }
.mk-reglas > div > :is(h3, label) { margin: 0; padding-top: 5px; font-size: 14px; font-weight: 600; line-height: 1.45; color: var(--color-text); }
.mk-reglas > div > label { padding-top: 9px; }
.mk-reglas select { width: 100%; max-width: 340px; }
.mk-reglas .sa-nota { margin-top: 7px; }
.mk-en-linea { flex-flow: row wrap; gap: 0 28px; }
.mk-armar-pie { display: flex; align-items: center; justify-content: space-between; gap: 16px 32px; padding-top: 18px; border-top: 1px solid var(--color-border-strong); }
.mk-armar-pie .sa-nota { flex: 1; max-width: 60ch; }
.mk-armar-pie .sa-link { white-space: normal; }
.sa-panel .mk-publicar { flex: none; height: 44px !important; padding: 0 24px !important; font-size: 14.5px !important; }
.sa-panel .mk-publicar:disabled { background: var(--color-surface-alt) !important; color: var(--color-muted) !important; opacity: 1; }
@media (min-width: 769px) and (max-width: 1100px) { .mk-armar { grid-template-columns: 244px minmax(0, 1fr); gap: 28px; } .mk-reglas > div { grid-template-columns: 150px minmax(0, 1fr); gap: 6px 20px; } }
/* Qué deja hacer la cuenta hoy. */
.mk-alcances { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px 36px; }
.mk-alcances b { display: block; margin-bottom: 3px; font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--color-text); }
.mk-alcances small { display: block; margin-top: 6px; font-size: 13px; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }

/* ─── Piezas de las listas de Marketing ────────────────────────────────────── */
.mk-check { position: relative; display: inline-grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 1.5px solid var(--color-border-strong); border-radius: 50%; background: transparent; color: transparent; flex: none; transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease; }
.mk-check[aria-pressed="true"] { border-color: transparent; background: var(--color-primary-bg); color: var(--chip-primary-fg); }
@media (hover: hover) { .mk-check:not(:disabled):not([aria-pressed="true"]):hover { border-color: var(--color-primary); color: var(--color-primary); } }
.mk-ok { display: inline-flex; flex-direction: column; align-items: center; gap: 3px; min-width: 34px; }
.mk-ok small { font-size: 12px; line-height: 1.2; color: var(--color-muted); }
.mk-negocio { min-width: 220px; max-width: 320px; }
.mk-negocio b { display: block; font-weight: 600; line-height: 1.35; color: var(--color-text); text-wrap: pretty; }
.mk-negocio small { display: block; font-size: 13px; line-height: 1.4; color: var(--color-muted); }
.mk-angosto { display: none !important; }
.mk-tipo { display: inline-flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.mk-texto { padding: 0; border: 0; background: none; color: var(--color-primary); font-family: inherit; font-size: 13px; font-weight: 500; line-height: 1.4; text-align: left; }
@media (hover: hover) { .mk-texto:hover { text-decoration: underline; text-underline-offset: 3px; } }
.mk-contacto { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.mk-contacto a { display: inline-flex; align-items: center; gap: 7px; color: var(--color-body); font-size: 13.5px; line-height: 1.4; text-decoration: none; white-space: nowrap; }
.mk-contacto a svg { flex: none; color: var(--color-subtle); }
@media (hover: hover) { .mk-contacto a:hover { color: var(--color-primary); text-decoration: underline; text-underline-offset: 3px; } .mk-contacto a:hover svg { color: inherit; } }
/* Un selector adentro de una fila no necesita caja: aparece al acercarse. */
.sa-panel .mk-select { height: 34px; margin-left: -9px; padding: 0 26px 0 9px !important; border: 1px solid transparent; border-radius: 8px; background-color: transparent; background-position: right 8px center !important; color: var(--color-text); font-family: inherit; font-size: 13.5px; font-weight: 500; }
.sa-panel .mk-select:disabled { opacity: 0.7; }
@media (hover: hover) { .sa-panel .mk-select:not(:disabled):hover { border-color: var(--color-border-strong); } }
.mk-iconos { gap: 2px !important; }
.mk-icono { display: inline-grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--color-subtle); flex: none; }
.mk-icono[data-con] { color: var(--color-primary); }
@media (hover: hover) { .mk-icono:hover { background: var(--color-surface-alt); color: var(--color-text); } }
.mk-dos { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }
.mk-medidores { gap: 14px 28px; padding: 4px 0; }
.mk-historial { max-height: 220px; margin-top: 4px; overflow-y: auto; }
.mk-filas { margin: 0; padding: 0; list-style: none; }

/* Los filtros: en la compu van sueltos; en el teléfono, de a dos por renglón. */
.mk-tira { display: contents; }

/* Videos: la tapa a un lado y lo que hay que saber para decidir, al otro. */
.mk-videos { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 480px), 1fr)); gap: 0 44px; margin-top: -20px; }
.mk-video { display: grid; grid-template-columns: 176px minmax(0, 1fr); grid-template-rows: auto 1fr; gap: 12px 20px; align-items: start; padding: 24px 0; border-bottom: 1px solid var(--color-border); }
.mk-video > video { grid-row: 1 / 3; display: block; width: 100%; aspect-ratio: 9 / 16; border-radius: 12px; background: #14181E; object-fit: cover; }
.mk-video[data-formato="CUADRADO"] > video { aspect-ratio: 1 / 1; }
.mk-video[data-formato="HORIZONTAL_16_9"] { grid-template-columns: minmax(0, 1fr); }
.mk-video[data-formato="HORIZONTAL_16_9"] > video { grid-row: auto; aspect-ratio: 16 / 9; }
.mk-video h3 { margin: 0 0 6px; font-size: 16px; font-weight: 600; line-height: 1.3; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; text-wrap: pretty; }
.mk-video header .sa-nota { margin-top: 6px; }
.mk-video-mas { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.mk-video-mas .sa-aviso { padding: 10px 14px; font-size: 13.5px; }
.mk-controles { display: flex; flex-wrap: wrap; gap: 2px 14px; margin: 0; font-size: 13px; line-height: 1.5; color: var(--color-body); }
.mk-controles span { display: inline-flex; align-items: center; gap: 5px; }
.mk-controles svg { flex: none; color: var(--color-subtle); }
.mk-controles [data-mal] { color: var(--chip-error-fg); font-weight: 600; }
.mk-controles [data-mal] svg { color: inherit; }
.mk-plegables { border-top: 1px solid var(--color-border); }
.mk-plegables details { border-bottom: 1px solid var(--color-border); }
.mk-plegables summary { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 38px; list-style: none; cursor: pointer; font-size: 13.5px; font-weight: 500; color: var(--color-text); }
.mk-plegables summary::-webkit-details-marker { display: none; }
.mk-plegables summary svg { flex: none; color: var(--color-subtle); transition: transform 160ms ease; }
.mk-plegables details[open] summary svg { transform: rotate(180deg); }
.mk-plegables p { margin: 0; padding: 2px 0 14px; font-size: 14px; line-height: 1.55; color: var(--color-body); white-space: pre-wrap; overflow-wrap: anywhere; }
.mk-video-pie { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 18px; }
.mk-texto:disabled { opacity: 0.55; }
.mk-video-pie .mk-texto { display: inline-flex; align-items: center; gap: 6px; }
.mk-opiniones { flex: 1 1 100%; display: flex; flex-direction: column; gap: 12px; margin-top: 4px; padding-top: 14px; border-top: 1px solid var(--color-border); }
.mk-opinion > div { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 8px; font-size: 13.5px; }
.mk-opinion b { font-weight: 600; color: var(--color-text); }
.mk-opinion p { margin: 1px 0 0; font-size: 14px; line-height: 1.5; color: var(--color-body); white-space: pre-wrap; overflow-wrap: anywhere; }
.mk-direccion { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
.mk-direccion code { flex: 1 1 220px; min-width: 0; padding: 9px 12px; border-radius: 9px; background: var(--color-surface-alt); color: var(--color-text); font-family: inherit; font-size: 13.5px; font-weight: 500; overflow-wrap: anywhere; }

/* Tutoriales: una fila por tutorial, con su responsable y su estado alineados. */
.mk-casilla { width: 17px; height: 17px; margin: 0; flex: none; cursor: pointer; accent-color: var(--color-primary); }
.mk-casilla:disabled { opacity: 0.35; cursor: default; }
.mk-de-quien { display: flex; align-items: flex-end; border-bottom: 1px solid var(--color-border); }
.mk-de-quien .sa-solapas { flex: 1; min-width: 0; margin-bottom: -1px; border-bottom: 0; }
.mk-todos { display: inline-flex; align-items: center; gap: 9px; flex: none; height: 42px; padding: 0 0 0 20px; font-size: 13.5px; font-weight: 500; color: var(--color-text); cursor: pointer; white-space: nowrap; }
.mk-grupos { display: flex; flex-direction: column; gap: 28px; }
.mk-grupos h3 { display: flex; align-items: center; gap: 12px; margin: 0; padding: 0 0 9px; font-size: 16px; font-weight: 700; letter-spacing: -0.025em; color: var(--color-text); }
.mk-grupos h3 small { margin-left: 10px; font-size: 13px; font-weight: 400; letter-spacing: 0; color: var(--color-muted); }
.mk-tut { display: grid; grid-template-columns: minmax(0, 1fr) 104px 132px 134px; align-items: center; gap: 4px 16px; min-height: 52px; padding: 8px 0; border-top: 1px solid var(--color-border); }
.mk-tut:has(> .mk-casilla) { grid-template-columns: 17px minmax(0, 1fr) 104px 132px 134px; gap: 4px 12px; }
.mk-grupo { border-bottom: 1px solid var(--color-border); }
.mk-tut[data-selected="true"] { background: var(--color-primary-bg); }
@media (min-width: 769px) {
  .mk-tut[data-selected="true"] { box-shadow: -12px 0 0 var(--color-primary-bg), 12px 0 0 var(--color-primary-bg); }
  .mk-tut.ds-hover::after { left: -12px; right: -12px; border-radius: 0; }
}
.mk-tut-texto { min-width: 0; }
.mk-tut-texto b { display: block; font-size: 14px; font-weight: 500; line-height: 1.4; color: var(--color-text); }
.mk-tut-texto small { display: block; font-size: 13px; line-height: 1.4; color: var(--color-muted); overflow-wrap: anywhere; }
.mk-tut-texto > .sa-varios { margin-top: 4px; }
.mk-tut-control { display: flex; align-items: center; gap: 10px; min-width: 0; font-size: 13.5px; color: var(--color-body); }
.mk-tut-control .sa-punto { display: block; }
.mk-tut-control .sa-punto[data-tono="blue"] { background: var(--color-primary); }
.mk-tut-control .sa-punto[data-tono="green"] { visibility: hidden; }
.sa-panel .mk-tut-control .mk-select { flex: 1; margin-left: 0; }
.mk-tut-control > .sa-estado { gap: 11px; }
.mk-tut-control > .sa-estado i { width: 7px; height: 7px; }
.sa-panel .mk-tut-control .sa-punto + .mk-select { margin-left: -9px; }
/* La barra que aparece al tildar. */
.mk-barra { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 40; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: center; width: max-content; max-width: calc(100vw - 32px); padding: 12px 14px 12px 18px; border: 1px solid var(--color-border-strong); border-radius: 14px; background: var(--color-bg); box-shadow: var(--shadow-card-hover); }
.mk-barra > b { font-size: 14px; font-weight: 600; color: var(--color-text); }
.mk-barra label { display: inline-flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--color-body); }

/* Bandejas (Instagram y WhatsApp): las charlas a la izquierda y la elegida a la derecha; en el teléfono, una por vez. */
.mk-bandeja { display: grid; grid-template-columns: minmax(230px, 328px) minmax(0, 1fr); gap: 20px; height: min(700px, 78vh); min-height: 460px; margin-top: 10px; }
.mk-charlas { min-height: 0; margin-left: -12px; padding: 2px; overflow-y: auto; }
.mk-charla { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 64px; padding: 10px 12px 10px 10px; border: 0; border-radius: 10px; background: transparent; color: inherit; font-family: inherit; text-align: left; }
.mk-charla + .mk-charla { margin-top: 1px; }
.mk-charla[aria-current="true"] { background: var(--color-primary-bg); }
.mk-charla:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
@media (hover: hover) { .mk-charla:not([aria-current="true"]):hover { background: var(--color-surface-alt); } }
.mk-charla > span:last-child { flex: 1; min-width: 0; }
.mk-charla > span:last-child > span { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.mk-charla b, .mk-charla em { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.45; }
.mk-charla b { font-size: 14px; font-weight: 500; color: var(--color-text); }
.mk-charla em { font-size: 13.5px; font-style: normal; color: var(--color-muted); }
.mk-charla small { flex: none; font-size: 12.5px; color: var(--color-muted); }
.mk-charla .mk-ultimo { color: var(--color-body); }
.mk-charla small.mk-pausa { color: var(--chip-warning-fg); }
.mk-charla i { flex: none; align-self: center; width: 9px; height: 9px; border-radius: 50%; background: var(--color-primary); }
.mk-charla[data-sin-leer] b { font-weight: 650; }
.mk-charla[data-sin-leer] em { color: var(--color-text); }
.mk-foto { border-radius: 50%; object-fit: cover; flex: none; }
.mk-hilo { display: flex; flex-direction: column; min-width: 0; min-height: 0; border-radius: 14px; background: var(--color-surface); overflow: hidden; }
.mk-hilo-vacio { margin: auto; padding: 24px; font-size: 14px; color: var(--color-muted); text-align: center; }
.mk-hilo-cab { display: flex; align-items: center; gap: 12px; min-height: 62px; padding: 10px 20px; border-bottom: 1px solid var(--color-border); }
.mk-hilo-cab > div { flex: 1; min-width: 0; }
.mk-hilo-cab b, .mk-hilo-cab small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.4; }
.mk-hilo-cab b { font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); }
.mk-hilo-cab small { font-size: 13px; color: var(--color-muted); }
.mk-volver { display: none; place-items: center; width: 44px; height: 44px; margin: 0 -8px 0 -12px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--color-text); flex: none; }
.mk-hilo-aviso { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; flex-wrap: wrap; padding: 10px 20px; border-bottom: 1px solid var(--color-border); color: var(--color-body); font-size: 13.5px; line-height: 1.45; }
.mk-hilo-aviso > span { flex: 1 1 240px; min-width: 0; }
.mk-hilo-aviso[data-tono="amber"] { border-bottom-color: transparent; background: var(--color-warning-bg); color: var(--chip-warning-fg); }
.mk-hilo-aviso .mk-texto { min-height: 32px; font-weight: 600; }
.mk-mensajes { display: flex; flex-direction: column; flex: 1; gap: 14px; min-height: 0; padding: 20px; overflow-y: auto; }
.mk-globo { display: flex; flex-direction: column; align-self: flex-start; align-items: flex-start; gap: 4px; max-width: min(80%, 560px); }
.mk-globo[data-mio] { align-self: flex-end; align-items: flex-end; }
.mk-globo > p { margin: 0; padding: 10px 15px 11px; border-radius: 18px 18px 18px 5px; background: var(--color-bg); color: var(--color-text); font-size: 14.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.mk-globo[data-mio] > p { border-radius: 18px 18px 5px 18px; background: var(--sa-campo-azul); color: #FFFFFF; }
.mk-globo > small { padding: 0 3px; font-size: 12.5px; line-height: 1.4; color: var(--color-muted); }
.mk-globo > small[data-error] { color: var(--color-error); }
html.dark .mk-hilo .mk-globo:not([data-mio]) > p, .mk-mensajes-tipo .mk-globo > p { background: var(--color-surface-alt); }
.mk-fin { scroll-margin-bottom: 170px; }
.mk-hilo-pie { padding: 11px 20px 13px; border-top: 1px solid var(--color-border); }
.mk-responder { display: flex; flex-direction: column; gap: 10px; padding: 14px 20px 16px; border-top: 1px solid var(--color-border); }
.mk-responder > div:not([role]) { display: flex; align-items: flex-end; gap: 10px; }
.mk-responder .sa-solo-compu { display: inline; }

/* Ajustes que se prenden y se apagan. */
.mk-ajustes { display: flex; flex-direction: column; gap: 30px; }
.mk-ajustes .sa-subtitulo { margin: 0 0 4px; font-size: 15px; letter-spacing: -0.015em; }
/* De qué se trata a la izquierda, y lo que se prende o se escribe a la derecha. */
@media (min-width: 901px) {
  .mk-ajustes { gap: 0; }
  .mk-ajustes > * { padding: 22px 0; }
  .mk-ajustes > * + * { border-top: 1px solid var(--color-border); }
  .mk-ajustes > :first-child { padding-top: 4px; }
  .mk-ajustes > :last-child { padding-bottom: 0; }
  .mk-ajustes > div:has(> h3) { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 0 40px; }
  .mk-ajustes > div:has(> h3) > h3 { grid-row: 1 / span 12; margin-top: 1px; }
  .mk-ajustes > div:has(> h3) > :not(h3) { grid-column: 2; }
  .mk-ajustes > div:has(> h3) > h3 + .mk-ajuste { padding-top: 0; }
  .mk-ajustes > .mk-guardar { margin-left: 260px; }
  /* Las llaves cierran en el borde, como los demás botones; lo que se lee o se escribe no pasa de un ancho cómodo. */
  .mk-ajuste small { max-width: 660px; }
  .mk-ajustes :is(.mk-campo, .mk-numero, .mk-dentro > label:not(.mk-ajuste), .sa-nota) { max-width: 732px; }
}
.mk-ajustes .sa-aviso { margin-top: 12px; }
.mk-ajustes .sa-nota b { font-weight: 600; color: var(--color-text); }
.mk-ajuste { display: flex; align-items: flex-start; justify-content: space-between; gap: 28px; padding: 12px 0; cursor: pointer; }
.mk-ajuste[data-apagado] { cursor: not-allowed; }
.mk-ajuste + .mk-ajuste, .mk-dentro > .mk-ajuste:first-child, .mk-dentro + .mk-ajuste { border-top: 1px solid var(--color-border); }
.mk-ajustes > div:first-child > .mk-ajuste:first-child { padding-top: 0; }
.mk-ajustes > div:first-child:not(:has(> h3)) > .mk-ajuste:first-child b { font-size: 16px; font-weight: 650; letter-spacing: -0.02em; }
.mk-ajuste b { display: block; font-size: 14px; font-weight: 550; line-height: 1.45; color: var(--color-text); }
.mk-ajuste small { display: block; margin-top: 2px; font-size: 13px; line-height: 1.5; color: var(--color-muted); text-wrap: pretty; }
.mk-dentro { display: flex; flex-direction: column; gap: 16px; padding-left: 24px; }
.mk-dentro > .mk-ajuste + .mk-ajuste { margin-top: -16px; }
.sa-panel input.mk-llave[type] { appearance: none; position: relative; flex: none; width: 40px; height: 24px; margin: 1px 0 0; padding: 0; border: 0; border-radius: 12px; background: var(--color-border-strong); cursor: pointer; transition: background-color 160ms ease; }
.sa-panel input.mk-llave[type]::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #FFFFFF; box-shadow: 0 1px 2px rgba(15,19,26,0.25); transition: transform 160ms ease; }
.sa-panel input.mk-llave[type]:checked { background: var(--color-primary); }
.sa-panel input.mk-llave[type]:checked::after { transform: translateX(16px); }
.sa-panel input.mk-llave[type]:disabled { opacity: 0.55; cursor: not-allowed; }
.sa-panel input.mk-llave[type]:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.mk-campo { display: block; font-size: 14px; line-height: 1.45; color: var(--color-body); }
.mk-campo > span { display: block; margin-bottom: 7px; }
.mk-guardar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; font-size: 13.5px; }
.mk-guardar [data-tono="amber"] { color: var(--chip-warning-fg); }
.mk-guardar [data-tono="green"] { color: var(--chip-success-fg); }
.mk-guardar [data-tono="red"] { color: var(--chip-error-fg); }
.mk-numero { display: flex; align-items: center; gap: 8px; }
.mk-numero + .mk-numero { margin-top: 8px; }
.mk-numero input { flex: 1 1 0; min-width: 0; }
.mk-numero input[inputmode] { flex-grow: 1.3; }

.mk-numeros-lista { margin-top: 12px; }
.mk-numeros-lista > button { margin-top: 10px; }
.mk-numero .mk-texto { flex: none; height: 38px; padding: 0 6px; }
.mk-angosta { max-width: 640px; }
.mk-por-tanda { font-size: 14px; font-weight: 500; color: var(--color-text); }
.mk-proximas { margin: 0; padding: 0; list-style: none; }
.mk-mensajes-tipo { margin-top: 8px; }
.mk-mensajes-tipo summary { padding: 10px 0; }
.mk-mensajes-tipo details > .mk-globo { margin-bottom: 16px; max-width: 560px; }
.mk-mensajes-tipo .mk-globo > p { padding: 11px 15px 12px; font-size: 14px; color: var(--color-text); }
.mk-mensajes-tipo .mk-globo > p small { display: block; margin-top: 6px; font-size: 13px; color: var(--color-muted); }
.mk-del-equipo b > span { font-weight: 400; color: var(--color-muted); }

/* Un renglón con algo más que un título: texto, estado y hora. */
.mk-renglon > .sa-hora { flex: none; align-self: flex-start; margin-top: 2px; }
.mk-renglon p { margin: 1px 0 2px; font-size: 14px; line-height: 1.45; color: var(--color-body); overflow-wrap: anywhere; }
.mk-renglon small[data-error] { color: var(--color-error); }
.mk-renglon small .sa-estado { font-size: inherit; }
.mk-ir { display: inline-flex; align-items: center; gap: 4px; flex: none; }

/* Publicaciones y videos ya subidos. */
.mk-con-aire { padding: 16px 0 0; margin: 0; }
.mk-posts { display: grid; grid-template-columns: repeat(auto-fill, minmax(186px, 1fr)); gap: 28px 20px; }
.mk-numeros + .mk-posts { margin-top: 12px; }
.mk-post { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.mk-post > p { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--color-text); overflow-wrap: anywhere; }
.mk-post-pie { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; font-size: 13px; color: var(--color-muted); }
.mk-miniatura { position: relative; aspect-ratio: 4 / 5; border-radius: 12px; background: var(--color-surface-alt); overflow: hidden; }
.mk-miniatura[data-alta] { aspect-ratio: 9 / 14; }
.mk-miniatura img { display: block; width: 100%; height: 100%; object-fit: cover; }
.mk-miniatura > span { position: absolute; top: 8px; left: 8px; display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 6px; background: rgba(15,19,26,0.74); color: #FFFFFF; font-size: 12.5px; font-weight: 500; }
.mk-miniatura > span[data-abajo] { top: auto; left: auto; right: 8px; bottom: 8px; }
.sa-renglon > .mk-chica { flex: none; width: 46px; height: 46px; aspect-ratio: auto; border-radius: 9px; }
.mk-cifras { display: flex; flex-wrap: wrap; gap: 1px 12px; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
.mk-cifras b { font-weight: 500; color: var(--color-body); }
.mk-cifras span:nth-child(-n+2) b { font-weight: 650; color: var(--color-text); }
.mk-momento { display: flex; flex-direction: column; gap: 5px; margin: 0; padding-top: 16px; font-size: 13px; font-weight: 500; color: var(--color-muted); }
.mk-que-y-cuando { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px 36px; padding-top: 16px; }
.mk-que-y-cuando > .mk-momento { padding: 0 36px 0 0; border-right: 1px solid var(--color-border); }
.mk-que-y-cuando > .mk-numeros { padding: 0; }
.mk-momento b { font-size: 26px; font-weight: 800; line-height: 1.15; letter-spacing: -0.045em; color: var(--color-text); }

/* Comentarios: debajo de cada publicación, los suyos. */
.mk-comentadas { display: flex; flex-direction: column; gap: 28px; }
.mk-comentadas .sa-renglon { padding: 0 0 12px; border-bottom: 1px solid var(--color-border); }
.mk-comentarios { padding-left: 58px; }
.mk-comentarios > div { padding: 12px 0; }
.mk-comentarios > div + div { border-top: 1px solid var(--color-border); }
.mk-comentarios > div:last-child { padding-bottom: 0; }
.mk-comentarios > div[data-oculto] > p { opacity: 0.6; }
.mk-comentarios p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--color-body); overflow-wrap: anywhere; }
.mk-comentarios p b { font-weight: 600; color: var(--color-text); }
.mk-comentario-pie { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 16px; margin-top: 3px; font-size: 13px; color: var(--color-muted); }
.mk-comentarios .mk-respuesta { margin-top: 8px; padding-left: 16px; border-left: 2px solid var(--color-border); font-size: 13.5px; }
.mk-contestar { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }

/* Una publicación nueva: lo que se ve a un lado (la primera, grande, como va a salir) y lo que se escribe al otro. */
.mk-nueva-fotos, .mk-nueva-texto { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
@media (min-width: 769px) {
  .mk-nueva-pub { display: grid; grid-template-columns: 268px minmax(0, 1fr); gap: 18px 30px; align-items: start; }
  .mk-nueva-pub > :not(.mk-nueva-fotos, .mk-nueva-texto) { grid-column: 1 / -1; }
}
.mk-adjuntos { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.mk-adjuntos > div { position: relative; aspect-ratio: 1; border-radius: 10px; background: var(--color-surface-alt); overflow: hidden; }
@media (min-width: 769px) {
  .mk-adjuntos > div:first-child { grid-column: 1 / -1; aspect-ratio: 4 / 5; border-radius: 14px; }
  .mk-adjuntos[data-formato="cuadrado"] > div:first-child:not([data-video]) { aspect-ratio: 1; }
}
.mk-adjuntos :is(img, video) { display: block; width: 100%; height: 100%; object-fit: cover; }
.mk-adjuntos > div > button { position: absolute; top: 5px; right: 5px; display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 50%; background: rgba(15,19,26,0.74); color: #FFFFFF; }
.mk-adjuntos > div > button::after { content: ''; position: absolute; inset: -9px; }
.mk-sumar { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; aspect-ratio: 1; min-width: 0; padding: 0; border: 1.5px dashed var(--color-border-strong); border-radius: 10px; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13px; font-weight: 500; }
.mk-adjuntos:not(:has(> div)) > .mk-sumar { grid-column: 1 / -1; gap: 10px; aspect-ratio: 4 / 5; border-radius: 14px; background: var(--color-surface); font-size: 14px; }
@media (hover: hover) { .mk-sumar:not(:disabled):hover { border-color: var(--color-primary); color: var(--color-primary); } }
.mk-cuando { align-self: flex-start; }

/* Tandas: la página de mensajes por bloques, fuera del menú del panel. */
.mk-cab { display: flex; align-items: center; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap; }
.mk-cab > div { flex: 1 1 320px; min-width: 0; }
.mk-cab h1 { margin: 0; font-size: 40px; font-weight: 800; line-height: 1.05; letter-spacing: -0.052em; color: var(--color-text); }
.mk-tandas .sa-nota b { font-weight: 600; color: var(--color-text); }
.mk-al-panel { display: inline-flex; align-items: center; gap: 4px; margin: -10px 0 14px -5px; padding: 4px 8px 4px 0; color: var(--color-muted); font-size: 13.5px; font-weight: 500; line-height: 1.4; text-decoration: none; }
@media (hover: hover) { .mk-al-panel:hover { color: var(--color-text); } }
.mk-corta { min-width: 0; white-space: nowrap; }
.mk-corta span { color: var(--color-text); }
.mk-nota-fila { display: block; max-width: 260px; font-size: 13.5px; line-height: 1.45; white-space: pre-line; overflow-wrap: anywhere; color: var(--color-body); }
.mk-canales { display: inline-flex; gap: 6px; }
.mk-canales a { position: relative; display: grid; place-items: center; width: 40px; height: var(--sa-boton-chico); border: 1px solid var(--color-border-strong); border-radius: 9px; color: var(--color-body); }
.mk-canales a::after { content: ''; position: absolute; inset: -3px; }
.mk-canales a svg { width: 17px; height: 17px; }
.mk-canales a span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.mk-canales + .sa-estado { margin-left: 8px; font-size: 13.5px; }
@media (min-width: 769px) { .mk-tandas .sa-fila + .sa-fila-pie { padding-left: 4px; } }
.mk-contacto-pie { flex-direction: row; flex-wrap: wrap; gap: 4px 16px; }
.mk-tanda-quien { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-bottom: 16px; border-bottom: 1px solid var(--color-border); }
.mk-tanda-quien > div:first-child { flex: 1 1 260px; min-width: 0; }
.mk-tanda-quien strong { font-size: 16px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); }
.mk-tanda-quien .mk-contacto { margin-top: 8px; }
.mk-pasos { display: flex; align-items: center; gap: 2px; margin-right: -8px; font-size: 14px; font-weight: 600; color: var(--color-text); }
.mk-pasos span { min-width: 56px; text-align: center; }
.mk-icono:disabled { opacity: 0.4; }
.mk-guiones { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
.mk-variantes { display: flex; flex-wrap: wrap; gap: 8px; }
.mk-variantes button { min-height: 34px; padding: 6px 13px; border: 1px solid var(--color-border-strong); border-radius: 9px; background: var(--color-bg); color: var(--color-body); font-family: inherit; font-size: 13.5px; font-weight: 500; line-height: 1.3; text-align: left; cursor: pointer; }
.mk-variantes button[aria-pressed="true"] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); }
.mk-ejemplo { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 10px; }
.mk-ejemplo > label { flex: 1 1 260px; min-width: 0; }
.mk-bloque > div { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 18px; min-height: 30px; margin-bottom: 4px; font-size: 13.5px; }
.mk-bloque b { flex: 1; font-size: 14px; font-weight: 550; color: var(--color-text); }
.mk-bloque .mk-texto { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; }
.mk-bloque .mk-texto[data-copiado] { color: var(--color-success); }
.mk-bloque textarea { field-sizing: content; min-height: 62px; }
.mk-tanda > .sa-acciones { padding-top: 4px; }
.mk-restringido { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 100dvh; padding: 24px; text-align: center; }
.mk-restringido h1 { margin: 14px 0 0; font-size: 26px; font-weight: 800; letter-spacing: -0.045em; color: var(--color-text); }
.mk-restringido p { margin: 0 0 14px; font-size: 14px; color: var(--color-muted); }

/* Autorizar a Claude: una hoja sola, con lo que pide y los dos botones. */
.mk-permiso { display: grid; place-items: center; width: 100%; min-height: 100dvh; padding: 32px 20px; box-sizing: border-box; }
.mk-permiso > div { display: flex; flex-direction: column; gap: 22px; width: 100%; max-width: 420px; }
.mk-permiso h1 { margin: 10px 0 -4px; font-size: 34px; font-weight: 800; line-height: 1.08; letter-spacing: -0.052em; color: var(--color-text); text-wrap: balance; }
.mk-permiso h2 { margin: 0 0 10px; font-size: 16px; font-weight: 700; line-height: 1.35; letter-spacing: -0.02em; color: var(--color-text); }
.mk-permiso p:not(.sa-nota) { margin: 0; font-size: 15px; line-height: 1.55; color: var(--color-body); text-wrap: pretty; }
.mk-permiso [role="status"] .sa-nota { margin-top: 12px; }
.mk-permiso b { font-weight: 600; color: var(--color-text); }
.mk-permiso ul { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; border-bottom: 1px solid var(--color-border); }
.mk-permiso li { display: flex; gap: 11px; padding: 11px 0; border-top: 1px solid var(--color-border); font-size: 15px; line-height: 1.5; color: var(--color-body); }
.mk-permiso li svg { flex: none; margin-top: 3px; color: var(--color-primary); }
.sa-opciones[data-adentro] { margin-bottom: 6px; }
.mk-permiso-botones { display: flex; flex-direction: column; gap: 8px; }

/* Con menos ancho, el tipo y la localidad van abajo del nombre. */
@media (min-width: 769px) and (max-width: 1120px) {
  .mk-acciones-lista { gap: 6px; }
  .mk-acciones-lista button { padding: 0 9px !important; }
  /* El buscador en su renglón y los filtros parejos abajo. */
  .mk-leads .sa-filtros .sa-buscador { flex: 1 1 100%; max-width: none; }
  .mk-leads .mk-tira select { flex: 1 1 0 !important; min-width: 0; }
  .mk-posts:has(> :nth-child(4):last-child) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (max-width: 1240px) {
  .mk-tabla-leads .sa-tabla tr > :is(:nth-child(3), :nth-child(4)) { display: none; }
  .mk-angosto { display: block !important; }
  .mk-tabla-leads .sa-tabla :is(th, td) { padding-left: 6px; padding-right: 6px; }
  .mk-tabla-leads .mk-negocio { min-width: 150px; }
  .mk-tabla-leads .mk-contacto a { max-width: 168px; }
}

@media (max-width: 900px) {
  .mk-portada { display: contents; }
  .mk-portada > .sa-encabezado { position: absolute; }
  /* Conectado, el Claude de cada uno va al final de la pantalla. */
  .mk-claude:not([data-falta]) { display: block; order: 30; padding: 6px 16px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .mk-claude-fila { justify-content: space-between; }
  .mk-claude:not([data-falta]) > .sa-pasos { margin: 6px 0 12px; }
  .mk-quieto { min-height: 44px; color: var(--color-primary); font-size: 14.5px; }
}

@media (max-width: 768px) {
  .mk-cuenta { align-items: flex-start; flex-wrap: wrap; padding: 16px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .mk-cuenta .mk-foto { width: 48px; height: 48px; }
  .mk-cuenta strong { font-size: 22px; }
  .mk-cuenta p { font-size: 14px; }
  .mk-cuenta { padding-bottom: 4px; }
  .mk-cuenta:not(:has(.mk-cuenta-acciones button)) { padding-bottom: 16px; }
  .mk-cuenta-acciones { flex: 1 1 100%; border-top: 1px solid var(--color-border); }
  .mk-cuenta-acciones:not(:has(button)) { display: none; }
  .mk-cuenta-acciones .sa-varios { gap: 0 24px; }
  .mk-cuenta-acciones button { height: 48px !important; padding: 0 !important; border: 0 !important; background: none !important; color: var(--color-primary) !important; font-size: 15px !important; font-weight: 500 !important; }
  .mk-numeros { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 16px; padding: 0; }
  .sa-al-ras > .mk-numeros { padding: 16px; }
  .mk-num > span { font-size: 14px; }
  .mk-num[data-principal] { grid-column: 1 / -1; padding: 0 0 16px; border-right: 0; border-bottom: 1px solid var(--color-border); }
  .mk-bajo-numeros { font-size: 14px; }

  .mk-armar { grid-template-columns: minmax(0, 1fr); gap: 24px; padding: 0; }
  .sa-bloque:has(.mk-armar) > .sa-bloque-cab > .sa-segmentos { flex: 1 1 100%; margin: 0 -4px; }
  .sa-bloque:has(.mk-armar) > .sa-bloque-cab > .sa-segmentos button { flex: 1; }
  .mk-ranura { aspect-ratio: auto; min-height: 156px; }
  .mk-reglas > div { grid-template-columns: minmax(0, 1fr); padding: 16px 0 12px; }
  .mk-reglas > div > :is(h3, label) { padding: 0; font-size: 16px; }
  .mk-reglas select { max-width: none; }
  .mk-en-linea { gap: 0 24px; }
  .mk-armar-pie { flex-direction: column; align-items: stretch; }
  .mk-armar-pie .sa-nota { font-size: 14px; }
  .sa-panel .mk-publicar { height: 50px !important; border-radius: 12px !important; font-size: 16px !important; }
  .mk-alcances { grid-template-columns: minmax(0, 1fr); gap: 0; margin: -14px 0; }
  .mk-alcances > div { padding: 14px 0; }
  .mk-alcances > div + div { border-top: 1px solid var(--color-border); }
  .mk-alcances b { font-size: 16px; }
  .mk-alcances small { font-size: 14px; }
  .mk-adjuntos:not(:has(> div)) > .mk-sumar { aspect-ratio: auto; height: 132px; }

  .mk-avanza { padding: 16px; border-radius: var(--sa-radio); background: var(--color-bg); }
  .mk-leads { padding-bottom: 60px; }
  .sa-herramientas.mk-linea { flex-wrap: nowrap; }
  .sa-herramientas.mk-linea > .sa-segmentos { flex: 1 1 auto; min-width: 0; }
  .sa-herramientas.mk-linea > .sa-segmentos button { padding: 0 6px; }
  .sa-herramientas.mk-linea > .sa-empuja { flex: none; }
  /* Primero la lista; exportar y buscar más, al final. */
  .mk-leads > .sa-junto, .mk-lista-cab { display: contents; }
  .mk-leads > .sa-junto > .sa-nota { font-size: 14px; }
  .mk-leads .mk-acciones-lista { order: 5; }
  .mk-tira { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; flex: 1 1 100%; min-width: 0; }
  .mk-tira select { width: 100% !important; height: 44px !important; }
  .mk-tira > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .mk-desliza { overflow-x: auto; scrollbar-width: none; }
  .mk-desliza::-webkit-scrollbar { display: none; }
  .mk-desliza button { flex: 1 0 auto; padding: 0 13px; }
  .mk-acciones-lista { flex: 1 1 100%; flex-wrap: nowrap; }
  .mk-acciones-lista > button:not(.mk-flota) { flex: 1; padding: 0 8px !important; background: var(--color-bg) !important; border-color: transparent !important; border-radius: 12px !important; }
  /* La acción principal flota sobre la barra de abajo, como en las demás secciones. */
  .sa-pantalla:has(.mk-nueva) { padding-bottom: 68px; }
  .sa-pantalla:has(.mk-flota, .mk-nueva) > .sa-flotante { bottom: calc(136px + env(safe-area-inset-bottom, 0px)); }
  .mk-flota, .mk-nueva { position: fixed; right: 16px; bottom: calc(70px + env(safe-area-inset-bottom, 0px)); z-index: 40; height: 52px !important; padding: 0 20px 0 18px !important; border-radius: 26px !important; font-size: 16px !important; box-shadow: 0 8px 24px rgba(15,19,26,0.24), 0 2px 6px rgba(15,19,26,0.16); }
  .mk-filas > li { display: flex; align-items: flex-start; padding: 0 6px 0 16px; }
  .mk-filas > li + li { box-shadow: inset 0 1px 0 var(--color-border); }
  .mk-filas .mk-check { margin-top: 16px; width: 30px; height: 30px; }
  .mk-check::after { content: ''; position: absolute; inset: -9px; }
  .mk-filas details { flex: 1; min-width: 0; }
  .mk-filas summary { display: flex; align-items: center; gap: 8px; min-height: 62px; padding: 11px 6px 11px 14px; list-style: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .mk-filas summary::-webkit-details-marker { display: none; }
  .mk-filas summary > span { flex: 1; min-width: 0; }
  .mk-filas summary b { display: block; font-size: 16px; font-weight: 550; line-height: 1.3; letter-spacing: -0.01em; color: var(--color-text); overflow-wrap: anywhere; }
  .mk-filas summary small { display: block; margin-top: 1px; font-size: 14px; line-height: 1.35; color: var(--color-muted); }
  .mk-filas summary .mk-avance { color: var(--color-body); }
  .mk-filas summary > svg { flex: none; color: var(--color-subtle); transition: transform 160ms ease; }
  .mk-filas details[open] > summary > svg { transform: rotate(180deg); }
  .mk-mas { display: flex; flex-direction: column; gap: 14px; padding: 2px 8px 18px 14px; }
  .mk-mas .mk-contacto { gap: 0; }
  .mk-mas .mk-contacto a { min-height: 44px; font-size: 16px; color: var(--color-primary); }
  .mk-mas .mk-contacto a svg { width: 17px; height: 17px; color: inherit; }
  .mk-mas .mk-texto { min-height: 44px; font-size: 15px; margin-right: 8px; }
  .mk-par { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .mk-par label { min-width: 0; }
  .mk-par label > span { display: block; margin-bottom: 5px; font-size: 14px; color: var(--color-muted); }
  .sa-panel .mk-mas .mk-select { width: 100%; height: 46px; margin: 0; padding-left: 12px !important; border-color: var(--color-border-strong); border-radius: 10px; }
  .mk-wa { display: grid; place-items: center; width: 44px; height: 44px; margin-top: 9px; border-radius: 50%; color: var(--color-primary); flex: none; }
  .mk-wa:active { background: var(--color-surface-alt); }
  .mk-filas > li:not(:has(> .mk-wa)) details { margin-right: 44px; }

  .mk-videos { gap: 12px; margin: 0; }
  .mk-video { grid-template-columns: 132px minmax(0, 1fr); grid-template-rows: auto auto; gap: 16px 14px; padding: 16px; border: 0; border-radius: var(--sa-radio); background: var(--color-bg); }
  .mk-video > video { grid-row: 1; }
  .mk-video-mas { grid-column: 1 / -1; gap: 14px; }
  .mk-video header .sa-nota { font-size: 14px; }
  .mk-controles { font-size: 14px; gap: 4px 14px; }
  .mk-plegables summary { min-height: 46px; font-size: 15px; }
  .mk-plegables p { font-size: 15px; }
  .mk-decidir { display: flex; gap: 10px; }
  .mk-decidir > button { flex: 1 1 40%; height: 44px !important; font-size: 15px !important; }
  .mk-video-pie { justify-content: space-between; gap: 0 10px; margin-bottom: -8px; }
  .mk-video-pie .mk-texto { min-height: 44px; font-size: 14.5px; }
  .mk-video-pie .mk-texto svg { display: none; }
  .mk-opiniones { gap: 14px; margin: 0 0 8px; }
  .mk-opinion p { font-size: 15px; }

  .mk-bandeja { grid-template-columns: minmax(0, 1fr); gap: 0; height: auto; min-height: 0; margin: 0; }
  .mk-charlas { margin: 0; padding: 0; overflow: visible; }
  .mk-bandeja[data-abierta="true"] .mk-charlas, .mk-bandeja[data-abierta="false"] .mk-hilo { display: none; }
  /* Con una charla abierta queda solo la charla, de la barra de arriba a la de abajo. */
  .mk-hilo { height: calc(100dvh - 158px - env(safe-area-inset-bottom, 0px)); min-height: 380px; border-radius: 0; background: var(--color-bg); }
  .sa-pantalla:has(.mk-bandeja[data-abierta="true"]) > :is(.sa-solapas, .sa-segmentos, .sa-aviso, .mk-cuenta, .sa-bloque:not(:has(.mk-bandeja))), .sa-pantalla:has(.mk-bandeja[data-abierta="true"]) > .mk-portada > .mk-claude, .sa-bloque:has(.mk-bandeja[data-abierta="true"]) > .sa-bloque-cab { display: none; }
  .sa-franja:has(~ .sa-contenido .mk-bandeja[data-abierta="true"]) { display: none; }
  .mk-globo:not([data-mio]) > p { background: var(--color-surface-alt); }
  .mk-hilo-pie { padding: 10px 16px 12px; font-size: 14px; }
  .mk-volver { display: grid; }
  .mk-charla { min-height: 72px; padding: 11px 16px; border-radius: 0; -webkit-tap-highlight-color: transparent; }
  .mk-charla + .mk-charla { margin: 0; box-shadow: inset 0 1px 0 var(--color-border); }
  .mk-charla[aria-current="true"] { background: transparent; }
  .mk-charla:active { background: var(--color-surface-alt); }
  .mk-charla b { font-size: 16px; }
  .mk-charla em { font-size: 14.5px; }
  .mk-charla small { font-size: 13px; }
  .mk-hilo-cab { padding: 8px 16px; }
  .mk-hilo-cab b { font-size: 16px; }
  .mk-hilo-aviso { padding: 10px 16px; font-size: 14px; }
  .mk-hilo-aviso .mk-texto { min-height: 44px; font-size: 15px; }
  .mk-mensajes { padding: 16px; }
  .mk-globo { max-width: 86%; }
  .mk-globo > p { font-size: 16px; line-height: 1.45; }
  .mk-globo > small { font-size: 13px; }
  .mk-responder { gap: 8px; padding: 10px 12px 12px; }
  .mk-responder .sa-nota { padding: 0 4px; }
  .mk-responder .sa-solo-compu { display: none; }
  .mk-fin { scroll-margin-bottom: 220px; }

  .mk-ajustes { gap: 26px; }
  .mk-ajustes .sa-subtitulo { font-size: 16px; }
  .mk-ajuste { gap: 16px; padding: 14px 0; }
  .mk-ajuste b { font-size: 16px; }
  .mk-ajuste small, .mk-campo { font-size: 14px; }
  .sa-panel input.mk-llave[type] { width: 50px; height: 30px; border-radius: 15px; }
  .sa-panel input.mk-llave[type]::after { width: 24px; height: 24px; }
  .sa-panel input.mk-llave[type]:checked::after { transform: translateX(20px); }
  .mk-dentro { padding-left: 0; }
  .mk-guardar { flex-direction: column; align-items: stretch; font-size: 14px; }
  .mk-guardar > span { text-align: center; }
  .mk-numero .mk-texto { min-height: 44px; font-size: 15px; }
  .mk-mensajes-tipo summary { font-size: 15px; }
  .mk-del-equipo { flex-wrap: wrap; }
  .mk-del-equipo > div { flex: 1 1 100%; }
  .mk-tienda-wa { flex-wrap: wrap; gap: 2px 12px; }
  .mk-tienda-wa > div { flex: 1 1 100%; }
  .mk-numero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 2px 8px; }
  .mk-numero .mk-texto { grid-column: 1 / -1; justify-self: end; }
  .mk-numero + .mk-numero { margin-top: 0; }

  .sa-contenido.mk-tandas { padding-bottom: 96px; }
  .mk-cab h1 { font-size: 28px; }
  .mk-canales + .sa-estado { margin-left: auto; }
  .mk-al-panel { min-height: 44px; margin: -6px 0 2px; font-size: 15.5px; color: var(--color-primary); }
  .mk-tandas .mk-flota { bottom: calc(18px + env(safe-area-inset-bottom, 0px)); }
  .mk-contacto-pie { gap: 0 16px; }
  .mk-contacto-pie a { min-height: 38px; font-size: 14.5px; }
  .mk-tanda-quien { padding-bottom: 6px; }
  .mk-pasos { flex: 1 1 100%; justify-content: space-between; margin: -4px -12px 0; font-size: 15px; }
  .mk-pasos .mk-icono { width: 44px; height: 44px; }
  .mk-guiones { align-items: stretch; }
  .mk-guiones .sa-segmentos { overflow-x: auto; scrollbar-width: none; }
  .mk-guiones .sa-segmentos button { flex: 1 0 auto; padding: 0 5px; font-size: 13px; }
  /* Una opción por renglón, con la elegida tildada. */
  .mk-variantes { flex-direction: column; flex-wrap: nowrap; gap: 0; border: 1px solid var(--color-border-strong); border-radius: 12px; overflow: hidden; }
  .mk-variantes button { display: flex; align-items: center; justify-content: space-between; min-height: 44px; padding: 8px 16px 8px 14px; border: 0; border-radius: 0; font-size: 15px; }
  .mk-variantes button + button { border-top: 1px solid var(--color-border); }
  .mk-variantes button[aria-pressed="true"] { font-weight: 600; }
  .mk-variantes button[aria-pressed="true"]::after { content: ''; width: 6px; height: 11px; margin-top: -3px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(45deg); }
  .mk-bloque > div { min-height: 44px; }
  .mk-bloque .mk-texto { order: 1; }
  .mk-bloque > div > .sa-link { order: 2; flex: 1 1 100%; margin-top: -6px; }
  .mk-bloque .mk-texto, .mk-bloque .sa-link { min-height: 44px; font-size: 15px; }
  .mk-ejemplo > a { flex: 1 1 100%; justify-content: center; }

  .mk-numeros + .mk-con-aire:not(.sa-nota) { border-top: 1px solid var(--color-border); }
  .mk-con-aire { padding: 0 16px 16px; }
  .sa-al-ras > .mk-con-aire:first-child { padding-top: 16px; }
  /* Una lista: la imagen a un lado y sus números al otro. */
  .mk-posts { grid-template-columns: minmax(0, 1fr); gap: 0; margin: -14px 0; }
  .mk-posts.mk-con-aire { padding: 0 16px; margin: 0; }
  .mk-post { display: grid; grid-template-columns: 96px minmax(0, 1fr); grid-template-rows: auto auto 1fr; gap: 5px 14px; padding: 14px 0; }
  .mk-post + .mk-post { border-top: 1px solid var(--color-border); }
  .mk-post > .mk-miniatura { grid-row: 1 / 4; align-self: start; border-radius: 10px; }
  .mk-post > .mk-miniatura > span { top: 6px; left: 6px; height: 21px; padding: 0 7px; }
  .mk-post > .mk-miniatura > span[data-abajo] { top: auto; left: auto; right: 6px; bottom: 6px; }
  .mk-post > p { font-size: 15px; line-height: 1.4; }
  .mk-cifras { font-size: 14px; }
  .mk-post-pie { align-self: end; min-height: 28px; font-size: 14px; }
  .mk-post-pie .sa-link { position: relative; }
  .mk-post-pie .sa-link::after { content: ''; position: absolute; inset: -11px -14px; }
  .mk-que-y-cuando { display: block; padding: 16px 16px 0; }
  .mk-que-y-cuando > .mk-momento { margin-bottom: 16px; padding: 0 0 16px; border-right: 0; border-bottom: 1px solid var(--color-border); }
  .mk-que-y-cuando > .mk-numeros { grid-template-columns: repeat(3, auto); justify-content: space-between; padding: 0 0 16px; }
  .mk-momento { font-size: 14px; }
  .mk-momento b { font-size: 24px; }
  .mk-renglon p { font-size: 15px; }
  .mk-comentarios { padding-left: 0; }
  .mk-comentarios p { font-size: 15px; }
  .mk-comentario-pie { font-size: 14px; }
  .mk-comentario-pie .mk-texto { min-height: 44px; font-size: 15px; }
  .mk-comentadas .mk-icono { width: 44px; height: 44px; }
  .mk-cuando { align-self: stretch; }

  .mk-tutoriales > .sa-nota { padding: 0 4px; }
  .mk-de-quien { flex-direction: column; align-items: stretch; gap: 2px; border: 0; }
  .mk-de-quien .sa-solapas { margin: 0 -16px; }
  .mk-todos { height: 44px; padding: 0 14px; font-size: 15px; }
  .mk-todos .mk-casilla, .mk-grupos h3 .mk-casilla, .mk-tut .mk-casilla { width: 20px; height: 20px; }
  .mk-grupos { gap: 24px; }
  .mk-grupos h3 { padding: 0 14px 10px; font-size: 18px; }
  .mk-grupos h3 small { display: block; margin: 0; font-size: 14px; }
  .mk-grupo { border: 0; border-radius: var(--sa-radio); background: var(--color-bg); overflow: hidden; }
  .mk-tut, .mk-tut:has(> .mk-casilla) { grid-template-columns: 20px minmax(0, 1fr) auto; gap: 10px 14px; min-height: 60px; padding: 11px 14px; }
  .mk-tut:not(:has(> .mk-casilla)) { grid-template-columns: minmax(0, 1fr) auto; }
  .mk-tut:first-child { border-top: 0; }
  .mk-tut-texto b { font-size: 16px; line-height: 1.3; }
  .mk-tut-texto small { font-size: 14px; }
  .mk-tut-linea { margin-top: 3px; }
  .mk-tut-linea .sa-estado { margin-right: 8px; }
  .mk-tut-control { display: none; }
  .mk-tut[data-selected="true"] .mk-tut-control { display: flex; grid-column: 2 / -1; }
  .sa-panel .mk-tut-control .mk-select { flex: 1; height: 44px; margin: 0 !important; padding-left: 12px !important; border-color: var(--color-border-strong); background-color: var(--color-bg); }
  .mk-ver { width: 44px; height: 44px !important; padding: 0 !important; justify-content: center; border-radius: 50% !important; }
  .mk-ver span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .mk-tutoriales:has(.mk-barra) { padding-bottom: 190px; }
  .mk-barra { left: 8px; right: 8px; bottom: calc(62px + env(safe-area-inset-bottom, 0px)); transform: none; width: auto; max-width: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 14px; border-radius: 18px; }
  .mk-barra > b { grid-column: 1 / -1; font-size: 15px; }
  .mk-barra label { display: block; min-width: 0; font-size: 14px; }
  .mk-barra label > span { display: block; margin-bottom: 4px; }
  .mk-barra select { width: 100%; }
}
`
