// Lo propio de la caja; lo demás es el kit de los paneles (design-system/reservas/estilo.tsx, clases rv-). Las medidas
// salen del prototipo. La venta se acomoda al ancho que le queda (container), no al de la pantalla: con la barra lateral
// abierta, una tablet acostada tiene menos lugar que un celular ancho.
export const ESTILO_POS = `
  .pos-n { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .rvp-main:has(.pos-vender) { overflow: hidden; }
  .rvp-vista:has(.pos-vender) { height: 100%; animation: none; }

  /* ── Estado de la conexión, en el header ── */
  .pos-estado { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border: 0; border-radius: 9px; background: transparent; font: inherit; font-size: 13px; color: var(--color-muted); white-space: nowrap; cursor: pointer; }
  .pos-estado::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--color-success); flex-shrink: 0; }
  .pos-estado[data-tono='aviso'] { color: var(--chip-warning-fg); background: var(--color-warning-bg); font-weight: 600; }
  .pos-estado[data-tono='aviso']::before { background: var(--color-warning); }
  .pos-estado[data-tono='error'] { color: var(--chip-error-fg); background: var(--color-error-bg); font-weight: 600; }
  .pos-estado[data-tono='error']::before { background: var(--color-error); }
  .pos-estado:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 1px; }

  /* ── Vender ── */
  .pos-vender { container: pos / inline-size; height: 100%; position: relative; }
  .pos-cuerpo { display: grid; grid-template-columns: minmax(0, 1fr) 380px; height: 100%; }
  .pos-izq { display: grid; grid-template-rows: auto auto minmax(0, 1fr); gap: 12px; padding: 16px 18px 0; min-width: 0; min-height: 0; }
  .pos-buscar > div { position: relative; flex: 1; min-width: 0; }
  .pos-buscar svg { flex-shrink: 0; }
  .pos-buscar > div > svg { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--color-muted); pointer-events: none; }
  .pos-buscar .rv-input { min-height: 50px; padding-left: 44px; font-size: 16px; }
  .pos-buscar .rv-btn { min-height: 50px; }
  .pos-cats { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .pos-cats::-webkit-scrollbar { display: none; }
  .pos-cats button { flex: none; min-height: 40px; padding: 0 13px; border: 0; border-radius: 9px; background: transparent; color: var(--color-body); font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
  .pos-cats button[aria-pressed='true'] { background: var(--color-text); color: var(--color-bg); }
  .pos-cats button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 0; }
  .pos-lista { overflow-y: auto; padding: 0 0 20px; margin: 0; list-style: none; min-height: 0; }
  .pos-prod { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 14px; align-items: center; width: 100%; min-height: 58px; padding: 9px 12px; border: 0; border-bottom: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font: inherit; text-align: left; cursor: pointer; }
  .pos-lista[data-vista='lista'] > li:first-child .pos-prod { border-radius: 12px 12px 0 0; }
  .pos-lista[data-vista='lista'] > li:last-of-type .pos-prod { border-radius: 0 0 12px 12px; border-bottom: 0; }
  .pos-lista[data-vista='lista'] > li:first-child:last-of-type .pos-prod { border-radius: 12px; }
  .pos-prod b { font-size: 15px; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
  .pos-prod small { font-size: 13px; color: var(--color-muted); }
  .pos-prod > strong { grid-column: 2; grid-row: 1 / 3; font-size: 16px; font-weight: 600; }
  .pos-prod > b { grid-column: 1; }
  .pos-prod > small { grid-column: 1; }
  /* Lo que ya está en la venta: una marca al costado y cuántos van. */
  .pos-prod { position: relative; transition: background 150ms ease; }
  .pos-prod[data-lleva] { box-shadow: inset 3px 0 0 var(--color-primary); }
  .pos-lleva { display: grid; place-items: center; min-width: 28px; height: 28px; padding: 0 8px; border-radius: 999px; background: var(--color-primary); color: var(--color-on-primary); font-size: 13.5px; font-weight: 700; }
  .pos-lista[data-vista='lista'] .pos-prod[data-lleva] { grid-template-columns: minmax(0, 1fr) auto auto; }
  .pos-lista[data-vista='lista'] .pos-prod[data-lleva] > strong { grid-column: 3; }
  .pos-lista[data-vista='lista'] .pos-lleva { grid-column: 2; grid-row: 1 / 3; }
  .pos-lista[data-vista='botones'] .pos-prod[data-lleva] { box-shadow: none; border-color: var(--color-primary); }
  .pos-lista[data-vista='botones'] .pos-lleva { position: absolute; right: 8px; bottom: 8px; }
  .pos-prod[data-cursor='true'], .pos-prod:active { background: var(--color-primary-bg); }
  .pos-prod:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  /* En botones: para lo que no tiene código (verdura, pan, carne), se toca con el dedo. */
  .pos-lista[data-vista='botones'] { display: grid; grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); gap: 8px; align-content: start; padding-top: 2px; }
  .pos-lista[data-vista='botones'] > li { display: grid; }
  .pos-lista[data-vista='botones'] > :is(.pos-pie-lista, .pos-sin-nada) { grid-column: 1 / -1; }
  .pos-lista[data-vista='botones'] .pos-prod { grid-template-columns: minmax(0, 1fr); grid-template-rows: 1fr auto auto; gap: 4px; align-items: start; min-height: 104px; padding: 12px; border: 1px solid var(--color-border); border-radius: 12px; }
  .pos-lista[data-vista='botones'] .pos-prod > strong { grid-column: 1; grid-row: 3; font-size: 17px; }
  .pos-qr { display: grid; justify-items: center; gap: 14px; min-height: 380px; align-content: center; text-align: center; }
  .pos-qr[data-posnet] { min-height: 200px; }
  .pos-qr img { width: min(280px, 100%); height: auto; border: 1px solid var(--color-border); border-radius: 12px; background: #fff; }
  .pos-qr p { margin: 0; font-size: 14.5px; color: var(--color-body); }
  .pos-pie-lista { padding: 14px 12px; text-align: center; font-size: 13.5px; color: var(--color-muted); }

  .pos-ticket { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; background: var(--color-bg); border-left: 1px solid var(--color-border); min-width: 0; min-height: 0; }
  .pos-ticket > header { display: flex; align-items: center; gap: 8px; min-height: 60px; padding: 8px 10px 8px 16px; border-bottom: 1px solid var(--color-border); }
  .pos-cliente { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--color-text); font: inherit; font-size: 14px; font-weight: 600; text-align: left; cursor: pointer; }
  .pos-cliente > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pos-cliente svg { flex-shrink: 0; color: var(--color-muted); }
  .pos-cliente:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 6px; }
  .pos-renglones { list-style: none; margin: 0; padding: 0; overflow-y: auto; }
  .pos-renglones li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; align-items: center; padding: 10px 10px 10px 16px; border-bottom: 1px solid var(--color-border); }
  .pos-renglones li[data-nuevo='true'] { animation: posNuevo 700ms ease; }
  @keyframes posNuevo { from { background: var(--color-primary-bg); } }
  .pos-renglones b { font-size: 14.5px; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .pos-renglones small { display: block; font-size: 13px; color: var(--color-muted); }
  .pos-vender small > em { margin-right: 6px; font-style: normal; font-weight: 600; color: var(--chip-primary-fg); }
  .pos-renglones .pos-importe small { font-weight: 500; }
  .pos-renglones .pos-importe { font-size: 15px; font-weight: 600; text-align: right; padding-right: 6px; }
  .pos-cant { display: inline-flex; align-items: center; }
  .pos-cant button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 9px; background: transparent; color: var(--color-body); cursor: pointer; }
  .pos-cant .pos-medida { width: auto; min-width: 96px; padding: 0 12px; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 15px; font-weight: 600; }
  .pos-prod > strong i { font-style: normal; font-size: 13px; font-weight: 500; color: var(--color-muted); }
  .pos-cant input { width: 52px; height: 40px; border: 1px solid var(--color-border); border-radius: 8px; background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 16px; font-weight: 600; text-align: center; font-variant-numeric: tabular-nums; }
  .pos-cant :is(button, input):focus-visible { outline: 2px solid var(--color-primary); outline-offset: -1px; }
  @media (hover: hover) { .pos-cant button:hover, .pos-cats button:not([aria-pressed='true']):hover { background: var(--color-surface-alt); } .pos-prod:hover { background: var(--color-primary-bg); } }
  .pos-sin-nada { display: grid; place-content: center; gap: 6px; padding: 32px 24px; text-align: center; color: var(--color-muted); font-size: 14px; line-height: 1.5; }
  .pos-sin-nada b { font-size: 16px; color: var(--color-text); }
  .pos-sin-nada > svg { justify-self: center; margin-bottom: 4px; }
  .pos-ticket > footer { display: grid; gap: 12px; padding: 14px 16px calc(16px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--color-border); }
  .pos-total { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 15px; color: var(--color-body); }
  .pos-total small { font-size: 13px; color: var(--color-muted); }
  .pos-total strong { font-size: 34px; font-weight: 700; line-height: 1; letter-spacing: -0.03em; color: var(--color-text); }
  .pos-linea { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: var(--color-body); }
  .pos-linea > button { border: 0; background: transparent; padding: 0; font: inherit; color: var(--chip-primary-fg); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .pos-lineas { display: grid; gap: 4px; }
  .pos-linea > span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .pos-linea > .pos-n { white-space: nowrap; }
  .pos-buscar { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  .pos-extras { display: flex; flex-wrap: wrap; gap: 6px; }
  .pos-extras button { flex: 1 1 auto; padding: 0 9px; }
  .pos-extras:has(> :nth-child(5)) button { flex-basis: 30%; }
  .pos-extras button, .pos-envase { min-height: 40px; border: 1px solid var(--color-border); border-radius: 9px; background: transparent; color: var(--color-body); font: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer; }
  .pos-extras button:disabled { opacity: 0.5; cursor: default; }
  .pos-extras button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 600; }
  :is(.pos-extras button, .pos-envase):focus-visible { outline: 2px solid var(--color-primary); outline-offset: 1px; }
  .pos-envase { padding: 0 12px; grid-column: 2; justify-self: end; margin-right: 6px; }
  .pos-aviso { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--color-body); }
  .pos-talles { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; }
  .pos-talles .rv-btn { display: grid; gap: 2px; min-height: 64px; padding: 8px; white-space: normal; }
  .pos-talles small { font-size: 12.5px; font-weight: 500; color: var(--color-muted); }
  .pos-precio { display: grid; grid-template-columns: minmax(0, 1fr) 130px; gap: 12px; align-items: center; padding: 6px 0; }
  .pos-precio > span { display: grid; }
  .pos-precio b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
  .pos-precio small { font-size: 13px; color: var(--color-muted); }
  .pos-precio .rv-input { text-align: right; }
  .pos-corte { display: grid; grid-template-columns: minmax(0, 1fr) 100px 44px; gap: 8px; align-items: center; padding: 6px 0; }
  .pos-corte > span { display: grid; }
  .pos-corte b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
  .pos-corte small { font-size: 13px; color: var(--color-muted); }
  .pos-corte .rv-input { text-align: right; }
  .pos-carga { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) 44px; gap: 8px; align-items: end; padding: 10px 0 14px; border-bottom: 1px solid var(--color-border); }
  .pos-carga > b { grid-column: 1 / -1; font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
  .pos-carga > small { grid-column: 1 / -1; font-size: 13px; color: var(--color-muted); }
  .pos-carga label { display: grid; gap: 4px; font-size: 12.5px; color: var(--color-body); }
  .pos-acciones { display: flex; gap: 6px; }
  .pos-acciones .rv-btn { flex: 1; padding: 0 8px; min-height: 44px; }
  .pos-cobrar { min-height: 58px; font-size: 18px; border-radius: 12px; }
  .pos-vender kbd, .pos-tecla { font-family: var(--rv-mono); font-size: 12px; font-weight: 500; opacity: 0.75; }
  .pos-volver, .pos-ver { display: none; }

  @container pos (max-width: 900px) { .pos-cuerpo { grid-template-columns: minmax(0, 1fr) 330px; } }
  @container pos (max-width: 720px) {
    .pos-cuerpo { grid-template-columns: minmax(0, 1fr); }
    .pos-izq { padding: 12px 12px 0; }
    .pos-lista { padding-bottom: 88px; }
    .pos-ticket { position: absolute; inset: 0; z-index: 3; border-left: 0; visibility: hidden; }
    .pos-cuerpo[data-ver='true'] .pos-ticket { visibility: visible; }
    .pos-volver { display: grid; }
    .pos-ver { display: flex; position: absolute; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 2; min-height: 56px; align-items: center; justify-content: space-between; gap: 12px; padding: 0 18px; border: 0; border-radius: 13px; background: var(--color-primary); color: var(--color-on-primary); font: inherit; font-size: 16px; font-weight: 600; cursor: pointer; box-shadow: 0 8px 24px rgba(2, 6, 23, 0.22); }
    .pos-cuerpo[data-ver='true'] .pos-ver { display: none; }
    .pos-ticket > header { padding-left: 8px; }
    .pos-vender kbd, .pos-solo-ancho { display: none; }
  }

  /* ── Cobrar ── */
  .pos-pila { display: grid; gap: 16px; }
  .pos-grande { font-size: 40px; font-weight: 700; letter-spacing: -0.03em; line-height: 1.05; color: var(--color-text); }
  .pos-opciones { display: grid; grid-template-columns: repeat(auto-fit, minmax(104px, 1fr)); gap: 8px; }
  .pos-opciones .rv-btn { min-height: 48px; padding: 0 8px; }
  .pos-opciones .rv-btn[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); box-shadow: 0 0 0 1px var(--color-primary); }
  .pos-plata .rv-input { min-height: 60px; font-size: 28px; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
  .pos-plata .rv-con-prefijo > .rv-input { padding-left: 34px; }
  .pos-vuelto { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 14px 16px; border-radius: 12px; background: var(--color-success-bg); color: var(--chip-success-fg); font-size: 15px; }
  .pos-vuelto strong { font-size: 28px; letter-spacing: -0.02em; line-height: 1; }
  .pos-vuelto[data-tono='aviso'] { background: var(--color-warning-bg); color: var(--chip-warning-fg); }
  .pos-papel { width: 100%; max-width: 340px; margin: 0 auto; border: 1px dashed var(--color-border-strong); border-radius: 6px; background: #fff; display: block; }

  /* ── Listas y números ── */
  .pos-fila { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; align-items: center; width: 100%; min-height: 60px; padding: 10px 4px; border: 0; background: transparent; color: var(--color-text); font: inherit; text-align: left; }
  button.pos-fila { cursor: pointer; border-radius: 8px; }
  button.pos-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  @media (hover: hover) { button.pos-fila:hover { background: var(--color-surface); } }
  .pos-fila b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
  .pos-fila small { font-size: 13px; color: var(--color-muted); }
  .pos-fila > .pos-der { grid-column: 2; grid-row: 1 / 3; display: grid; justify-items: end; gap: 2px; font-size: 15px; font-weight: 600; }
  .pos-cifras { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 14px 24px; margin: 0; }
  .pos-cifras dt { font-size: 13px; color: var(--color-muted); }
  .pos-cifras dd { margin: 2px 0 0; font-size: 22px; font-weight: 600; letter-spacing: -0.02em; color: var(--color-text); }
  .pos-cifras .pos-cifra-grande { font-size: 30px; }

  /* Dos columnas: lo que se mira, y al costado lo que lo explica. */
  .pos-dos-cols { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(280px, 1fr); gap: 14px; align-items: start; }
  .pos-dos-cols > * { min-width: 0; }
  @media (max-width: 1080px) { .pos-dos-cols { grid-template-columns: minmax(0, 1fr); } }
  .pos-periodo { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; }

  /* Las listas (Tabla.tsx) */
  .rv-vacio > .rv-btn { margin-top: 8px; }
  .pos-caja-lista { overflow: hidden; }
  .pos-barra { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; padding: 14px 16px; }
  .pos-busca { position: relative; flex: 1 1 240px; max-width: 420px; }
  .pos-busca > svg { position: absolute; left: 13px; top: 50%; transform: translateY(-50%); color: var(--color-muted); pointer-events: none; }
  .pos-busca .rv-input { min-height: 44px; padding-left: 38px; }
  .pos-busqueda { display: flex; gap: 8px; }
  .pos-busqueda .rv-btn { min-height: 44px; }
  .pos-cual { width: auto; min-height: 44px; max-width: 240px; }
  .pos-filtro { display: flex; flex-wrap: wrap; gap: 8px; }
  .pos-filtro .rv-chip { min-height: 36px; padding: 0 12px; font-size: 13px; }
  .pos-filtro .rv-chip > span { opacity: 0.75; font-weight: 500; }
  .pos-nada { margin: 0; padding: 28px 16px; border-top: 1px solid var(--color-border); text-align: center; font-size: 14px; color: var(--color-muted); }
  .pos-tabla { width: 100%; border-collapse: collapse; font-size: 14px; }
  .pos-tabla th { padding: 9px 12px; border-top: 1px solid var(--color-border); border-bottom: 1px solid var(--color-border); background: var(--color-surface); font-size: 12.5px; font-weight: 500; text-align: left; white-space: nowrap; color: var(--color-muted); }
  .pos-tabla-caja:first-child th { border-top: 0; }
  .pos-tabla td { padding: 10px 12px; border-bottom: 1px solid var(--color-border); color: var(--color-body); vertical-align: middle; }
  .pos-tabla :is(th, td):first-child { padding-left: 16px; }
  .pos-tabla :is(th, td):last-child { padding-right: 16px; }
  .pos-tabla tbody tr:last-child td { border-bottom: 0; }
  .pos-tabla [data-der] { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .pos-tabla b { font-weight: 600; color: var(--color-text); }
  .pos-abre { display: grid; gap: 1px; width: 100%; min-height: 36px; align-content: center; padding: 0; border: 0; background: transparent; font: inherit; text-align: left; color: inherit; overflow-wrap: anywhere; }
  .pos-abre > b { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .pos-abre > small { font-size: 13px; color: var(--color-muted); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; overflow: hidden; }
  .pos-abre > .pos-solo-movil { display: none; }
  .pos-tabla tr[data-abre] { cursor: pointer; }
  button.pos-abre { cursor: pointer; outline: none; }
  .pos-tabla tr:has(.pos-abre:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  @media (hover: hover) { .pos-tabla tr[data-abre] { transition: background 150ms ease; } .pos-tabla tr[data-abre]:hover { background: var(--color-surface); } }
  @media (max-width: 768px) {
    .pos-tabla thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .pos-tabla, .pos-tabla tbody { display: block; }
    .pos-tabla-caja:not(:first-child) { border-top: 1px solid var(--color-border); }
    .pos-tabla tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; align-items: center; min-height: 60px; padding: 10px 14px; border-bottom: 1px solid var(--color-border); }
    .pos-tabla tbody tr:last-child { border-bottom: 0; }
    .pos-tabla tbody td { display: none; border: 0; }
    .pos-tabla tbody tr > td:nth-child(n) { padding: 0; }
    .pos-tabla tbody td:first-child { display: block; grid-column: 1; grid-row: 1 / 3; }
    .pos-tabla tbody td[data-movil] { display: block; grid-column: 2; text-align: right; }
    .pos-tabla tbody td[data-movil='lado'] { grid-row: 1; }
    .pos-tabla tbody td[data-movil='lado2']:empty { display: none; }
    .pos-tabla tbody tr:not(:has(td[data-movil='lado2']:not(:empty))) td[data-movil='lado'] { grid-row: 1 / 3; }
    .pos-tabla tbody td[data-movil='lado2'] { grid-row: 2; font-size: 13px; color: var(--color-muted); }
    .pos-abre > .pos-solo-ancha { display: none; }
    .pos-abre > .pos-solo-movil { display: -webkit-box; }
    .pos-busca, .pos-cual { max-width: none; flex: 1 1 100%; width: 100%; }
    .pos-busqueda .pos-busca { flex: 1; }
    .pos-filtro .rv-chip { min-height: 44px; }
    .pos-periodo > * { flex: 1 1 100%; }
  }
  .pos-partes { list-style: none; display: grid; gap: 12px; margin: 0; padding: 0; font-size: 14px; }
  .pos-partes li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 12px; color: var(--color-body); }
  .pos-partes li > span { overflow-wrap: anywhere; }
  .pos-partes small { font-size: 13px; color: var(--color-muted); }
  .pos-partes b { font-weight: 600; color: var(--color-text); }
  .pos-partes i { grid-column: 1 / -1; height: 6px; border-radius: 3px; background: var(--color-primary); opacity: 0.85; }
  .pos-ajuste { display: grid; gap: 10px; padding: 14px; border-radius: 12px; background: var(--color-surface); }
  .pos-ajuste-fila { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
  .pos-ajuste-fila > * { min-height: 44px; }

  .pos-cuenta { display: grid; gap: 8px; margin: 0; font-size: 14.5px; }
  .pos-cuenta > div { display: flex; justify-content: space-between; gap: 14px; color: var(--color-body); }
  .pos-cuenta > div[data-total] { padding-top: 10px; border-top: 1px solid var(--color-border); font-weight: 600; color: var(--color-text); }
  .pos-cuenta dt, .pos-cuenta dd { margin: 0; }
  .pos-pasos { list-style: none; margin: 0; padding: 0; }
  .pos-pasos li + li { border-top: 1px solid var(--color-border); }
  .pos-pasos .pos-fila { grid-template-columns: 30px minmax(0, 1fr) auto; }
  .pos-pasos .pos-fila > i { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; border: 1px solid var(--color-border-strong); font-size: 13px; font-weight: 600; font-style: normal; color: var(--color-body); }
  .pos-pasos .pos-fila[data-hecho='true'] > i { border-color: transparent; background: var(--color-success-bg); color: var(--chip-success-fg); }
  .pos-pasos .pos-fila > span { display: grid; gap: 2px; }
  .pos-pasos .pos-fila[data-hecho='true'] b { font-weight: 500; color: var(--color-muted); }
  .pos-fila > svg { color: var(--color-muted); }
  .pos-persona { display: grid; grid-template-columns: 36px minmax(0, 1fr); gap: 10px; align-items: center; }
  .pos-rubros { display: flex; flex-wrap: wrap; gap: 8px; }
  .pos-rubros .rv-chip { min-height: 44px; }
  .pos-rotulo { font-size: 13px; font-weight: 500; color: var(--color-body); }
  .pos-camino { list-style: none; display: grid; gap: 12px; margin: 10px 0 0; padding: 0; font-size: 14px; }
  .pos-camino li { display: grid; gap: 2px; }
  .pos-camino b { font-weight: 500; color: var(--color-text); }
  .pos-camino span { font-size: 13px; line-height: 1.45; color: var(--color-muted); }
  .pos-dos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .pos-devuelve { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: center; min-height: 60px; padding: 6px 0; }
  .pos-devuelve > span:first-child { display: grid; gap: 1px; }
  .pos-devuelve b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
  .pos-devuelve small { font-size: 13px; color: var(--color-muted); }
  .pos-devuelve > .rv-chip { min-height: 44px; }
  .pos-cant output { min-width: 40px; text-align: center; font-size: 16px; font-weight: 600; color: var(--color-text); }
  .pos-devuelve:not([data-si]) output { color: var(--color-muted); }
  .pos-cant button:disabled { opacity: 0.35; cursor: default; }
  .pos-de-a { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 12px; align-items: end; }
  .pos-de-a > svg { margin-bottom: 13px; color: var(--color-muted); }
  .pos-avance { width: 100%; height: 10px; accent-color: var(--color-primary); }
  .pos-problemas { list-style: none; display: grid; gap: 10px; max-height: 280px; overflow-y: auto; margin: 8px 0 0; padding: 0; font-size: 14px; }
  .pos-problemas li { display: grid; gap: 1px; }
  .pos-problemas b { font-weight: 600; color: var(--color-text); overflow-wrap: anywhere; }
  .pos-problemas span { color: var(--color-body); }
  .pos-guia { list-style: none; display: grid; gap: 22px; margin: 0; padding: 0; counter-reset: paso; }
  .pos-guia li { display: grid; grid-template-columns: 30px minmax(0, 1fr); gap: 4px 12px; counter-increment: paso; }
  .pos-guia li::before { content: counter(paso); grid-row: 1 / 4; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; border: 1px solid var(--color-border-strong); font-size: 13px; font-weight: 600; color: var(--color-body); }
  .pos-guia b { align-self: center; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .pos-guia span { font-size: 14px; line-height: 1.5; color: var(--color-body); }
  .pos-guia :is(span, button) { grid-column: 2; }
  .pos-guia button { justify-self: start; margin-top: 6px; }
  .pos-elegir { display: grid; gap: 8px; margin-top: 8px; }
  .pos-elegir ul { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; max-height: 180px; overflow-y: auto; }
  .pos-elegir li { display: inline-flex; align-items: center; min-height: 44px; padding-left: 12px; border: 1px solid var(--color-border); border-radius: 10px; font-size: 13.5px; color: var(--color-text); }
  .pos-elegir li button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 10px; background: transparent; color: var(--color-muted); cursor: pointer; }
  .pos-elegir li button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .pos-elegir .pos-fila { min-height: 48px; }
  .pos-elegir .pos-fila > .pos-der { grid-row: 1; }
  .pos-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .pos-form > .pos-entero { grid-column: 1 / -1; }
  @media (max-width: 520px) { .pos-form { grid-template-columns: minmax(0, 1fr); } .pos-estado { padding: 0 8px; } }
  @media (max-width: 768px) { .pos-estado[data-tono='ok'] > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); } }
  @media (prefers-reduced-motion: reduce) { .pos-renglones li[data-nuevo='true'] { animation: none; } .pos-prod, .pos-tabla tr[data-abre] { transition: none; } }
`
