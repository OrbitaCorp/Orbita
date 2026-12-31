// Cómo se ve la caja por fuera (el menú, las pestañas) y cómo se simplifica acá el kit de los paneles (clases rv-): sin
// tarjetas alrededor de cada cosa, sin íconos en cuadraditos y con color solo donde es el dato o algo que se toca.
export const ESTILO_APP = `
  .pos-app { display: flex; height: 100vh; height: 100dvh; overflow: hidden; background: var(--color-bg); color: var(--color-text); font-size: 15px; line-height: 1.45; font-variant-numeric: tabular-nums; --azul: #2563eb; --rv-mono: inherit; }
  html:not(.dark) .pos-app { --color-primary: #2563eb; --color-primary-h: #1d4ed8; --color-muted: #5b6b80; --chip-primary-fg: #2563eb; --chip-warning-fg: #b45309; --chip-error-fg: #b91c1c; --chip-success-fg: #047857; }
  body:has(.pos-app[data-barra]) { --rv-pie: calc(58px + env(safe-area-inset-bottom, 0px)); }
  .pos-app :is(h1, h2, h3, p) { margin: 0; }
  .dark .pos-app :is(.rv-input, .rv-select, .rv-textarea) { color-scheme: dark; }
  .pos-app .rv-barras { height: 190px; }
  .pos-app .rv-barra > i { max-width: none; background: #93b4f5; }
  .pos-app .rv-barra[data-max] > i { background: var(--azul); }

  /* ── El menú ── */
  .pos-lat { width: 216px; flex: none; display: flex; flex-direction: column; gap: 1px; padding: 12px 10px; border-right: 1px solid var(--color-border); overflow-y: auto; scrollbar-width: thin; }
  .pos-marca { display: flex; align-items: center; gap: 9px; padding: 4px 10px 14px; }
  .pos-marca b { font-size: 19px; font-weight: 900; letter-spacing: -0.02em; color: var(--color-text); }
  .pos-nav { display: flex; align-items: center; gap: 11px; width: 100%; min-height: 36px; padding: 0 10px; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted); font: inherit; text-align: left; cursor: pointer; transition: background 150ms ease, color 150ms ease; }
  .pos-nav > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pos-nav > small { font-size: 13px; color: var(--chip-warning-fg); font-weight: 500; }
  .pos-nav[aria-current] { background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 500; }
  .pos-corte-nav { padding-bottom: 7px; margin-bottom: 6px; background: linear-gradient(var(--color-border), var(--color-border)) 50% 100% / calc(100% - 20px) 1px no-repeat; }
  @media (hover: hover) { .pos-nav:not([aria-current]):hover, .pos-quien:hover, .pos-estado:hover { background: var(--color-surface); color: var(--color-text); } }
  .pos-app :is(.pos-nav, .pos-quien, .pos-estado, .pos-tabs button, .pos-filtro button, .pos-ver-como button, .pos-tj, .pos-cuenta-menu button, .pos-mas button, .pos-barra-app button, .pos-enlace):focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .pos-lat-pie { position: relative; margin-top: auto; padding-top: 10px; display: grid; gap: 2px; }
  .pos-estado { display: flex; align-items: center; gap: 11px; width: 100%; min-height: 34px; padding: 0 11px; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted); font: inherit; font-size: 13.5px; text-align: left; cursor: pointer; }
  .pos-estado[data-tono='aviso'] { color: var(--chip-warning-fg); font-weight: 500; }
  .pos-estado[data-tono='error'] { color: var(--chip-error-fg); font-weight: 500; }
  .pos-estado--franja { justify-content: center; flex: none; min-height: 44px; border-radius: 0; border-bottom: 1px solid var(--color-border); }
  .pos-quien { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 50px; padding: 0 8px; border: 0; border-radius: 8px; background: transparent; color: var(--color-text); font: inherit; text-align: left; line-height: 1.25; cursor: pointer; }
  .pos-quien > span:last-child { min-width: 0; display: grid; }
  .pos-quien b, .pos-quien small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pos-quien b { font-weight: 500; }
  .pos-quien small { font-size: 13px; color: var(--color-muted); }
  .pos-avatar { width: 32px; height: 32px; flex: none; display: grid; place-items: center; border-radius: 50%; background: var(--color-surface-alt); color: var(--color-muted); font-size: 13px; font-weight: 500; }
  .pos-cuenta-menu { position: fixed; left: 10px; bottom: 72px; z-index: 60; width: 270px; max-height: calc(100dvh - 90px); overflow-y: auto; display: grid; padding: 6px; border: 1px solid var(--color-border); border-radius: 12px; background: var(--color-bg); box-shadow: 0 12px 32px rgba(15, 23, 42, 0.16); }
  :is(.pos-cuenta-menu, .pos-mas) :is(button, a) { display: flex; align-items: center; gap: 11px; width: 100%; min-height: 42px; padding: 0 10px; border: 0; border-radius: 8px; background: transparent; color: var(--color-text); font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
  :is(.pos-cuenta-menu, .pos-mas) :is(button, a) > span:not(.rvp-flota-ico) { flex: 1; min-width: 0; }
  :is(.pos-cuenta-menu, .pos-mas) svg { flex: none; color: var(--color-muted); }
  @media (hover: hover) { .pos-cuenta-menu :is(button, a):hover { background: var(--color-surface); } }
  .pos-app .rvp-flota-grupo { padding: 10px 10px 4px; font-size: 13px; color: var(--color-muted); }
  .pos-app .rvp-flota-ico { background: none !important; display: contents; }
  .pos-app .rvp-flota-t { display: block; }
  .pos-app .rvp-flota-d { display: block; font-size: 13px; color: var(--color-muted); }

  .pos-centro { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .pos-main { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; }
  .pos-main:has(.pos-vender) { overflow: hidden; scrollbar-gutter: auto; }
  .pos-app .rv-pagina { max-width: var(--rv-ancho, 1200px); padding: 28px 32px 48px; }
  .pos-app .rv-pagina--form { --rv-ancho: 1040px; }
  .pos-app .rv-pagina--cuenta { --rv-ancho: 680px; }

  /* ── Arriba de cada pantalla ── */
  .pos-app { font-family: inherit; }
  .pos-app .rv-h1 { font-size: 25px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.2; }
  .pos-app .rv-h2 { font-size: 17px; font-weight: 600; letter-spacing: 0; }
  .pos-app .rv-h3 { font-size: 15px; font-weight: 600; }
  .pos-cab { display: grid; gap: 14px; margin-bottom: 20px; }
  .pos-cab-fila { display: flex; align-items: center; justify-content: space-between; gap: 10px 20px; flex-wrap: wrap; min-height: 42px; }
  .pos-cab-acciones { display: flex; flex-wrap: wrap; gap: 10px; }
  .pos-tabs { display: flex; gap: 22px; overflow: auto hidden; scrollbar-width: none; box-shadow: inset 0 -1px 0 var(--color-border); }
  .pos-tabs::-webkit-scrollbar, .pos-filtro::-webkit-scrollbar { display: none; }
  .pos-tabs button { min-height: 42px; padding: 0; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--color-muted); font: inherit; white-space: nowrap; cursor: pointer; }
  .pos-tabs button[aria-current] { border-color: var(--color-primary); color: var(--color-text); font-weight: 500; }
  .pos-tabs small { margin-left: 6px; font-size: 13px; color: var(--chip-warning-fg); }
  .pos-dicho { color: var(--color-muted); max-width: 72ch; }
  .pos-dicho b { font-weight: 600; color: var(--color-text); }
  .pos-enlace { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--chip-primary-fg); font: inherit; font-weight: 500; text-align: left; text-decoration: none; cursor: pointer; }
  .pos-enlace:disabled { opacity: 0.45; cursor: default; }
  @media (hover: hover) { .pos-enlace:not(:disabled):hover { text-decoration: underline; } }

  /* ── El kit, más liviano ── */
  .pos-app .rv-btn { font-size: 15px; font-weight: 500; padding: 0 15px; }
  .pos-app .rv-btn--icono { padding: 0; }
  .pos-app .rv-btn--primario { background: var(--azul); border-color: var(--azul); color: #fff; }
  .pos-app .rv-btn--lg { min-height: 56px; font-size: 18px; font-weight: 600; }
  .pos-app .rv-btn--sm { min-height: 36px; font-size: 14px; }
  @media (hover: hover) { .pos-app .rv-btn--primario:not(:disabled):hover { background: #1d4ed8; border-color: #1d4ed8; } }
  .pos-app .rv-campo > label { font-size: 14px; font-weight: 500; }
  .pos-app :is(.rv-input, .rv-select, .rv-textarea) { font-size: 15px; }
  .pos-app .rv-ayuda, .pos-app .rv-error { font-size: 13.5px; }
  .pos-app .rv-bajada { font-size: 15px; line-height: 1.45; }
  .pos-app .rv-pila { gap: 28px; }
  .pos-app .rv-card { border: 0; border-radius: 0; background: transparent; }
  .pos-app .rv-card--pad { padding: 0; }
  .pos-app .pos-caja-lista { overflow: visible; }
  .pos-app .rv-kpis { display: flex; flex-wrap: wrap; gap: 14px 48px; }
  .pos-app .rv-kpis > .rv-kpi { container-type: normal; padding: 0; flex: none; max-width: 260px; }
  .pos-app .rv-kpi-cab { order: 2; margin: 0; }
  .pos-app .rv-kpi-ico { display: none; }
  .pos-app .rv-kpi-rotulo { font-size: 15px; font-weight: 400; letter-spacing: 0; text-transform: none; }
  .pos-app .rv-kpi-valor { order: 1; margin: 0; font-size: 27px; font-weight: 600; line-height: 1.3; overflow: visible; }
  .pos-app .rv-kpi-pie { order: 3; margin: 0; display: block; }
  .pos-app .rv-kpi-nota { font-size: 13.5px; }
  .pos-app .rv-vacio { place-items: start; gap: 6px; padding: 32px 0; border: 0; text-align: left; font-size: 15px; }
  .pos-app .rv-vacio .rv-h3 { font-size: 17px; }
  .pos-app .rv-vacio p { font-size: 15px !important; max-width: 60ch; }
  .pos-app .rv-fila-switch { padding: 13px 0; border-top: 0; border-bottom: 1px solid var(--color-border); gap: 20px; }
  .pos-app .rv-fila-switch:first-child { padding-top: 13px; }
  .pos-app .rv-fila-switch b { font-size: 15px; font-weight: 500; }
  .pos-app .rv-fila-switch small { font-size: 13.5px; }
  .pos-app .rv-switch { background: #94a3b8; }
  .pos-app .rv-switch[aria-checked='true'] { background: var(--azul); }
  .pos-app .rv-seg { padding: 2px; border-radius: 8px; background: transparent; }
  .pos-app .rv-seg > button { min-height: 36px; border-radius: 6px; font-size: 15px; color: var(--color-muted); }
  .pos-app .rv-seg > button[aria-pressed='true'] { background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 500; box-shadow: none; }
  .pos-app .rv-velo { background: rgba(15, 23, 42, 0.42); }
  .pos-app .rv-modal { border: 0; border-radius: 14px; }
  .pos-app .rv-modal-cab { padding: 20px 18px 0 24px; border: 0; }
  .pos-app .rv-modal-cab .rv-h2 { font-size: 20px !important; }
  .pos-app .rv-modal-cab .rv-bajada { font-size: 15px !important; }
  .pos-app .rv-modal-cuerpo { padding: 18px 24px 22px; }
  .pos-app .rv-modal-pie { padding: 14px 24px 20px; border: 0; background: transparent; }
  .pos-app .rv-modal-cab > .rv-btn--icono { border-color: transparent; }
  /* El detalle de una fila se abre al costado: la lista sigue a la vista. */
  .pos-app .rv-velo[data-lateral] { justify-content: flex-end; align-items: stretch; padding: 0; background: rgba(15, 23, 42, 0.18); }
  .pos-app .rv-velo[data-lateral] > .rv-modal { max-width: min(var(--rv-ancho, 460px), 100%); height: 100%; max-height: 100%; border-radius: 0; box-shadow: -12px 0 32px rgba(15, 23, 42, 0.1); animation-name: posLateral; }
  @keyframes posLateral { from { transform: translateX(24px); opacity: 0; } }

  /* Las marcas de estado son palabras: el color queda para lo que hay que mirar. */
  .pos-app .rv-chip { height: auto; padding: 0; border: 0; border-radius: 0; background: transparent; color: var(--color-muted); font-size: 14px; font-weight: 500; }
  .pos-app .rv-chip--aviso { color: var(--chip-warning-fg); }
  .pos-app .rv-chip--error { color: var(--chip-error-fg); }
  .pos-app button.rv-chip { min-height: 40px; padding: 0 12px; border: 1px solid var(--color-border); border-radius: 8px; color: var(--color-text); font-size: 15px; }
  .pos-app button.rv-chip[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); }

  /* ── Listas ── */
  .pos-app .pos-barra { padding: 0; margin-bottom: 14px; gap: 10px; }
  .pos-app .pos-tabla-caja ~ .pos-barra { margin: 16px 0 0; }
  .pos-busca { max-width: none; flex: 1 1 240px; }
  .pos-busca .rv-input { min-height: 42px; padding-left: 40px; }
  .pos-busqueda { flex: 1 1 300px; }
  .pos-filtro { display: flex; flex-wrap: nowrap; gap: 4px; overflow-x: auto; scrollbar-width: none; }
  .pos-filtro button { min-height: 36px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted); font: inherit; white-space: nowrap; cursor: pointer; }
  .pos-filtro button > span { margin-left: 6px; font-size: 13.5px; opacity: 0.85; }
  .pos-filtro button[aria-pressed='true'] { background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 500; }
  @media (hover: hover) { .pos-filtro button:not([aria-pressed='true']):hover, .pos-ver-como button:not([aria-pressed='true']):hover { background: var(--color-surface); } }
  .pos-ver-como { display: flex; flex: none; margin-left: auto; padding: 2px; border: 1px solid var(--color-border); border-radius: 8px; }
  .pos-ver-como button { width: 38px; height: 34px; display: grid; place-items: center; border: 0; border-radius: 6px; background: transparent; color: var(--color-muted); cursor: pointer; }
  .pos-ver-como button[aria-pressed='true'] { background: var(--color-primary-bg); color: var(--chip-primary-fg); }
  .pos-app .pos-tabla { font-size: 15px; }
  .pos-app .pos-tabla th { padding: 8px 12px; border-top: 0; background: transparent; font-size: 13px; font-weight: 400; }
  .pos-app .pos-tabla td { padding: 11px 12px; color: var(--color-muted); }
  .pos-app .pos-tabla td[data-der] b, .pos-app .pos-tabla td:first-child { color: var(--color-text); }
  .pos-app .pos-tabla :is(th, td):first-child { padding-left: 4px; }
  .pos-app .pos-tabla :is(th, td):last-child { padding-right: 4px; }
  .pos-app .pos-tabla tbody tr:last-child td { border-bottom: 1px solid var(--color-border); }
  .pos-app .pos-tabla .pos-abre > b { font-weight: 500; }
  .pos-app .pos-abre > small { font-size: 13.5px; }
  .pos-abre--foto { display: flex; align-items: center; gap: 12px; }
  .pos-abre--foto > .pos-abre { flex: 1; min-width: 0; }
  .pos-app .pos-nada { border: 0; padding: 32px 0; text-align: left; font-size: 15px; }
  .pos-mini { width: 44px; height: 44px; flex: none; display: grid; place-items: center; border-radius: 8px; object-fit: cover; background: var(--color-surface-alt); color: var(--color-muted); font-size: 14px; font-weight: 500; }
  .pos-mini[data-grande] { width: 64px; height: 64px; border-radius: 10px; font-size: 17px; }
  .pos-tarjetas { list-style: none; display: grid; gap: 10px; margin: 0; padding: 0; }
  .pos-tarjetas[data-grilla] { grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr)); gap: 14px; }
  .pos-tarjetas > li { display: grid; }
  .pos-tj { display: flex; flex-direction: column; justify-content: space-between; gap: 9px; width: 100%; padding: 15px; border: 1px solid var(--color-border); border-radius: 12px; background: transparent; color: var(--color-text); font: inherit; text-align: left; transition: border-color 150ms ease; }
  button.pos-tj { cursor: pointer; }
  @media (hover: hover) { button.pos-tj:hover { border-color: var(--color-muted); } }
  /* En la tabla lo dice el título de la columna; en las tarjetas y en el celular no hay títulos. */
  .pos-tabla .pos-fuera-de-tabla { display: none; }
  .pos-tj-cab, .pos-tj-pie { display: flex; align-items: flex-start; gap: 12px; }
  .pos-tj-cab > .pos-abre { flex: 1; min-width: 0; min-height: 0; }
  .pos-tj .pos-abre > b { font-weight: 500; }
  .pos-tj-cab > .pos-n, .pos-tj-cab > .pos-n b { font-weight: 600; }
  .pos-tj-pie { justify-content: space-between; font-size: 13.5px; color: var(--color-muted); }
  .pos-tj-pie > span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .pos-tablero { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(250px, 1fr); gap: 20px; overflow-x: auto; }
  .pos-tablero > section { display: grid; gap: 10px; align-content: start; }
  .pos-tablero h2 > span { font-weight: 400; color: var(--color-muted); }
  .pos-app .pos-dos-cols { gap: 32px 48px; }
  .pos-mitades { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(380px, 100%), 1fr)); gap: 32px 48px; align-items: start; }
  .pos-mitades > * { min-width: 0; }
  .pos-app .pos-cuenta { gap: 0; font-size: 15px; }
  .pos-app .pos-cuenta > div { padding: 10px 0; border: 0; border-bottom: 1px solid var(--color-border); color: var(--color-muted); }
  .pos-app .pos-cuenta > div:last-child { border-bottom: 0; }
  .pos-app .pos-cuenta dd { color: var(--color-text); }
  .pos-app .pos-cuenta > div[data-total] { color: var(--color-text); }
  .pos-billetes > div { display: grid; grid-template-columns: 90px auto minmax(0, 1fr); gap: 14px; align-items: center; min-height: 46px; border-bottom: 1px solid var(--color-border); }
  .pos-billetes > div > :last-child { text-align: right; color: var(--color-muted); }
  .pos-partes { gap: 0; font-size: 15px; }
  .pos-app .pos-partes li { padding: 10px 0; border-bottom: 1px solid var(--color-border); color: var(--color-text); }
  .pos-app .pos-partes li:last-child { border-bottom: 0; }
  .pos-app .pos-partes b { font-weight: 500; }
  .pos-cifras { display: flex; flex-wrap: wrap; gap: 14px 48px; }
  .pos-cifras > div { max-width: 260px; }
  .pos-cifras b { display: block; font-size: 27px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.3; color: var(--color-text); }
  .pos-cifras span { color: var(--color-muted); }
  .pos-cifras [data-tono='mal'] b { color: var(--chip-error-fg); }
  .pos-cifras [data-tono='alerta'] b { color: var(--chip-warning-fg); }
  .pos-app .pos-fila b { font-size: 15px; font-weight: 500; }
  .pos-app .pos-fila small { font-size: 13.5px; }
  .pos-app .pos-ajuste { padding: 0; background: transparent; }

  /* ── Inicio ── */
  .pos-horas { display: flex; align-items: flex-end; gap: 6px; height: 150px; }
  .pos-horas i { flex: 1; min-height: 2px; border-radius: 4px 4px 0 0; background: color-mix(in srgb, var(--azul) 45%, transparent); }
  .pos-horas i[data-mas] { background: var(--azul); }
  .pos-horas-pie { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; font-size: 13.5px; color: var(--color-muted); }
  .pos-horas-pie b { font-weight: 500; color: var(--color-text); text-align: center; }
  .pos-top { list-style: none; display: grid; gap: 10px; margin: 0; padding: 0; }
  .pos-top li { display: flex; align-items: center; gap: 12px; }
  .pos-top li > span:nth-child(2) { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .pos-top small { font-size: 14px; color: var(--color-muted); }

  /* ── Configuración ── */
  .pos-config { display: grid; grid-template-columns: 230px minmax(0, 720px); gap: 40px; align-items: start; }
  .pos-config > nav { display: grid; gap: 2px; }
  .pos-config > nav button { display: grid; gap: 1px; align-content: center; min-height: 54px; padding: 6px 12px; border: 0; border-radius: 8px; background: transparent; color: var(--color-text); font: inherit; line-height: 1.3; text-align: left; cursor: pointer; transition: background 150ms ease; }
  .pos-config > nav b { font-weight: 500; }
  .pos-config > nav small { font-size: 13.5px; color: var(--color-muted); }
  .pos-config > nav button[aria-current] { background: var(--color-primary-bg); }
  .pos-config > nav button[aria-current] b { color: var(--chip-primary-fg); }
  .pos-config > nav button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  @media (hover: hover) { .pos-config > nav button:not([aria-current]):hover { background: var(--color-surface); } }
  .pos-config a.pos-fila { text-decoration: none; }
  .pos-volver { justify-self: start; }
  .pos-corto { max-width: 340px; }
  .pos-app .pos-como-esta { font-size: 14px; font-weight: 500; color: var(--chip-primary-fg); }
  .pos-app .pos-como-esta[data-tono='listo'] { color: var(--chip-success-fg); }
  .pos-app .pos-como-esta[data-tono='falta'] { color: var(--chip-warning-fg); }
  .pos-ticket-prueba { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 36px; align-items: start; }
  .pos-equipos dt { display: grid; gap: 2px; }
  .pos-equipos dt b { font-weight: 500; color: var(--color-text); }
  .pos-equipos dt small { font-size: 13.5px; }
  .pos-app .pos-equipos dd { flex: none; color: var(--color-muted); font-weight: 400; }
  @media (max-width: 1100px) { .pos-config { grid-template-columns: 200px minmax(0, 1fr); gap: 28px; } }

  .pos-mas-filas { margin-top: 16px; }
  .pos-aparte { margin-top: 20px; }
  .pos-enlace-texto { display: inline-flex; align-items: center; min-height: 36px; }
  .pos-foto { display: flex; align-items: center; gap: 16px; }
  .pos-foto > .pos-mini { width: 96px; height: 96px; font-size: 24px; }
  .pos-foto > div { flex: 1; min-width: 0; }
  .pos-foto .pos-enlace + .pos-enlace { margin-left: 18px; }

  /* ── Muchos de una vez ── */
  .pos-planilla-caja, .pos-hoja { overflow-x: auto; }
  .pos-planilla { width: 100%; border-collapse: collapse; }
  .pos-planilla thead th { padding: 8px 10px; font-size: 13px; font-weight: 400; color: var(--color-muted); text-align: left; border-bottom: 1px solid var(--color-border); }
  .pos-planilla tbody th { padding: 7px 10px 7px 4px; font-weight: 500; text-align: left; overflow-wrap: anywhere; }
  .pos-planilla tbody th small { font-size: 13.5px; font-weight: 400; color: var(--color-muted); }
  .pos-planilla tbody :is(th, td) { border-bottom: 1px solid var(--color-border); }
  .pos-planilla td { width: 150px; padding: 7px 10px; }
  .pos-planilla td .rv-input { min-height: 40px; }
  .pos-planilla [data-der] { width: 90px; text-align: right; color: var(--color-muted); }
  .pos-con-camara { position: relative; display: block; min-width: 0; }
  .pos-con-camara .rv-input { width: 100%; padding-right: 50px; }
  .pos-boton-camara { position: absolute; right: 2px; top: 50%; transform: translateY(-50%); width: 44px; height: 44px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--color-primary); cursor: pointer; }
  .pos-boton-camara:active { background: var(--color-surface-alt); }
  .pos-camara { position: relative; aspect-ratio: 4 / 3; max-height: 46dvh; width: 100%; overflow: hidden; border-radius: 10px; background: #0b101d; color: #fff; display: grid; place-items: center; }
  .pos-camara video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .pos-camara > span { position: relative; font-size: 14px; }
  /* La franja donde busca. Lo de afuera se ve más oscuro. */
  .pos-camara[data-mirando]::after { content: ''; position: absolute; left: 7%; right: 7%; top: 27%; bottom: 27%; border: 2px solid rgba(255, 255, 255, 0.92); border-radius: 10px; box-shadow: 0 0 0 400px rgba(0, 0, 0, 0.34); }
  .pos-camara-van { display: grid; gap: 6px; }
  .pos-camara-van :is(b, strong) { color: var(--color-text); }
  .pos-rapida { display: grid; gap: 8px; }
  .pos-rapida > div { display: grid; grid-template-columns: minmax(0, 2.4fr) minmax(0, 1.6fr) repeat(2, minmax(0, 1fr)) minmax(0, 0.7fr); gap: 8px; }
  .pos-rapida > div > span { font-size: 13px; color: var(--color-muted); }
  .pos-rapida .rv-input::placeholder { color: transparent; }
  .pos-rapida small { grid-column: 1 / -1; }
  .pos-hoja { border: 1px solid var(--color-border); border-radius: 8px; }
  .pos-hoja table { width: 100%; border-collapse: collapse; font-size: 14px; white-space: nowrap; }
  .pos-hoja th { padding: 9px 12px; background: #1d4ed8; color: #fff; font-weight: 500; text-align: left; }
  .pos-hoja td { padding: 8px 12px; }
  .pos-hoja tbody tr:nth-child(even) { background: var(--color-surface); }
  .pos-hoja [data-der] { text-align: right; }
  .pos-soltar { display: grid; justify-items: center; gap: 6px; padding: 36px 24px; border: 1.5px dashed var(--color-border-strong); border-radius: 12px; background: transparent; color: var(--color-text); font: inherit; text-align: center; cursor: pointer; transition: border-color 150ms ease; }
  .pos-soltar > svg { color: var(--color-muted); }
  .pos-soltar > b { font-weight: 600; }
  .pos-soltar > span { color: var(--color-muted); max-width: 42ch; }
  .pos-soltar:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { .pos-soltar:hover { border-color: var(--color-primary); } }

  /* ── Celular ── */
  .pos-barra-app { flex: none; display: flex; border-top: 1px solid var(--color-border); background: var(--color-bg); padding-bottom: env(safe-area-inset-bottom, 0px); }
  .pos-barra-app button { flex: 1; min-width: 0; min-height: 58px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 0; border: 0; background: transparent; color: var(--color-muted); font: inherit; font-size: 12px; cursor: pointer; }
  .pos-barra-app button[aria-current] { color: var(--chip-primary-fg); font-weight: 500; }
  .pos-mas { display: grid; }
  .pos-mas :is(button, a) { min-height: 54px; padding: 0; border-radius: 0; border-bottom: 1px solid var(--color-border); }
  .pos-mas small { font-size: 13.5px; color: var(--chip-warning-fg); }
  @media (max-width: 768px) {
    .pos-app { flex-direction: column; }
    .pos-app .rv-pagina { padding: 20px 16px 28px; }
    .pos-app :is(.rv-input, .rv-select, .rv-textarea) { font-size: 16px; }
    .pos-app :is(.rv-btn, .pos-filtro button, .pos-tabs button, .pos-enlace) { min-height: 44px; }
    .pos-main { scrollbar-gutter: auto; }
    .pos-config { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .pos-config > nav { gap: 0; }
    .pos-config > nav button { min-height: 62px; padding: 8px 0; border-radius: 0; border-bottom: 1px solid var(--color-border); }
    .pos-ticket-prueba { grid-template-columns: minmax(0, 1fr); gap: 24px; }
    .pos-rapida > div[aria-hidden] { display: none; }
    .pos-rapida > div { grid-template-columns: repeat(6, minmax(0, 1fr)); padding-bottom: 14px; border-bottom: 1px solid var(--color-border); }
    .pos-rapida .pos-con-camara, .pos-rapida .rv-input:is([data-casilla='nombre'], [data-casilla='codigo']) { grid-column: 1 / -1; }
    .pos-rapida .rv-input { grid-column: span 2; }
    .pos-rapida .rv-input::placeholder { color: var(--color-muted); }
    .pos-cab-acciones > * { flex: 1 1 auto; }
    .pos-tabla .pos-fuera-de-tabla { display: inline; }
    .pos-app .pos-tabla tr { padding: 10px 0; }
    .pos-app .pos-tabla tbody tr > td:nth-child(n) { border: 0; padding: 0; }
    .pos-app .pos-tabla-caja:not(:first-child) { border-top: 0; }
    .pos-app .rv-velo[data-lateral] { align-items: flex-end; }
    .pos-app .rv-velo[data-lateral] > .rv-modal { max-width: none; height: auto; max-height: calc(100dvh - 40px); border-radius: 14px 14px 0 0; animation-name: rvHoja; }
    .pos-app .rv-modal-cab { padding: 18px 12px 0 16px; }
    .pos-app .rv-modal-cuerpo { padding: 16px; }
    .pos-app .rv-modal-pie { padding: 10px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
  }
  @media (prefers-reduced-motion: reduce) { .pos-app *, .pos-app *::before, .pos-app *::after { transition: none !important; animation: none !important; } }
`
