// Lo propio de la caja; lo demás es el kit de los paneles (design-system/reservas/estilo.tsx, clases rv-). Las medidas
// salen del prototipo. La venta se acomoda al ancho que le queda (container), no al de la pantalla: con la barra lateral
// abierta, una tablet acostada tiene menos lugar que un celular ancho.
export const ESTILO_POS = `
  .pos-n { font-variant-numeric: tabular-nums; white-space: nowrap; }

  /* ── Vender ── */
  .pos-vender { container: pos / inline-size; height: 100%; position: relative; }
  .pos-cuerpo { display: grid; grid-template-columns: minmax(0, 1fr) 384px; grid-template-rows: minmax(0, 1fr); height: 100%; }
  .pos-izq { display: grid; grid-template-rows: auto auto minmax(0, 1fr); gap: 14px; padding: 20px 24px 0; min-width: 0; min-height: 0; }
  .pos-buscar { display: flex; gap: 12px; align-items: center; }
  .pos-buscar > div:first-child { position: relative; flex: 1; min-width: 0; }
  .pos-buscar > div > svg { position: absolute; left: 15px; top: 50%; transform: translateY(-50%); color: var(--color-muted); pointer-events: none; }
  .pos-buscar .rv-input { min-height: 50px; padding-left: 45px; font-size: 17px; border-radius: 10px; }
  .pos-cats { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
  .pos-cats::-webkit-scrollbar { display: none; }
  .pos-cats button { flex: none; min-height: 36px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted); font: inherit; cursor: pointer; }
  .pos-cats button[aria-pressed='true'] { background: var(--color-primary-bg); color: var(--chip-primary-fg); font-weight: 500; }
  .pos-cats button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .pos-lista { overflow-y: auto; padding: 2px 2px 24px; margin: 0; list-style: none; min-height: 0; scrollbar-width: thin; }
  .pos-prod { position: relative; width: 100%; border: 0; background: transparent; color: var(--color-text); font: inherit; text-align: left; cursor: pointer; transition: background 150ms ease, border-color 150ms ease; }
  .pos-prod b { font-weight: 500; line-height: 1.3; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .pos-prod small { font-size: 13.5px; color: var(--color-muted); }
  .pos-prod > strong { font-weight: 600; }
  .pos-prod > strong i { font-style: normal; font-size: 13px; font-weight: 400; color: var(--color-muted); }
  .pos-prod:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 0; }
  .pos-lleva { display: grid; place-items: center; min-width: 28px; height: 28px; padding: 0 8px; border-radius: 14px; background: var(--azul); color: #fff; font-size: 14px; font-weight: 600; }
  .pos-lista[data-vista='lista'] .pos-prod { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 0 14px; align-items: center; min-height: 56px; padding: 8px 6px; border-bottom: 1px solid var(--color-border); }
  .pos-lista[data-vista='lista'] .pos-prod > :is(b, small) { grid-column: 1; }
  .pos-lista[data-vista='lista'] .pos-prod > .pos-lleva { grid-column: 2; grid-row: 1 / 3; }
  .pos-lista[data-vista='lista'] .pos-prod > strong { grid-column: 3; grid-row: 1 / 3; }
  .pos-lista[data-vista='lista'] .pos-prod[data-cursor='true'], .pos-prod:active { background: var(--color-primary-bg); }
  /* Con foto o en botones se toca con el dedo: para lo que no tiene código. */
  .pos-lista:is([data-vista='fotos'], [data-vista='botones']) { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 14px; align-content: start; }
  .pos-lista:not([data-vista='lista']) > li { display: grid; min-width: 0; }
  .pos-lista > :is(.pos-pie-lista, .pos-no-esta) { grid-column: 1 / -1; }
  .pos-lista:not([data-vista='lista']) .pos-prod { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; border-radius: 10px; }
  .pos-lista:not([data-vista='lista']) .pos-prod > strong { order: 3; }
  .pos-lista:not([data-vista='lista']) .pos-prod > small { order: 4; }
  .pos-lista:not([data-vista='lista']) .pos-prod > small:not(:has(em)):is(:empty) { display: none; }
  .pos-lista:not([data-vista='lista']) .pos-lleva { position: absolute; right: 8px; top: 8px; }
  .pos-lista[data-vista='fotos'] .pos-mini { width: 100%; height: auto; aspect-ratio: 4 / 3; border-radius: 10px; margin-bottom: 6px; font-size: 24px; }
  .pos-lista[data-vista='fotos'] .pos-prod[data-cursor='true'] .pos-mini { box-shadow: 0 0 0 2px var(--color-primary); }
  .pos-lista[data-vista='botones'] { gap: 10px; }
  .pos-lista[data-vista='botones'] .pos-prod { min-height: 76px; justify-content: space-between; padding: 11px 13px; border: 1px solid var(--color-border); }
  .pos-lista[data-vista='botones'] .pos-prod[data-lleva] { padding-right: 44px; }
  .pos-lista[data-vista='botones'] .pos-prod:is([data-cursor='true'], [data-lleva]) { border-color: var(--color-primary); }
  .pos-pie-lista { padding: 14px 6px; color: var(--color-muted); }
  .pos-no-esta { display: grid; gap: 4px; padding: 24px 6px; max-width: 620px; }
  .pos-no-esta > b { font-size: 17px; font-weight: 600; }
  .pos-no-esta > span { color: var(--color-muted); }
  .pos-al-paso { display: grid; grid-template-columns: minmax(0, 1fr) 140px auto; gap: 10px; align-items: end; margin-top: 12px; }
  .pos-al-paso > .rv-btn { min-height: 42px; }
  .pos-al-paso > .rv-error { grid-column: 1 / -1; }
  .pos-qr { display: grid; justify-items: center; gap: 14px; min-height: 380px; align-content: center; text-align: center; }
  .pos-qr[data-posnet] { min-height: 200px; }
  .pos-qr img { width: min(280px, 100%); height: auto; border: 1px solid var(--color-border); border-radius: 12px; background: #fff; }
  .pos-qr p { margin: 0; color: var(--color-muted); }

  .pos-ticket { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; background: var(--color-bg); border-left: 1px solid var(--color-border); min-width: 0; min-height: 0; }
  .pos-ticket > header { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 8px 20px; border-bottom: 1px solid var(--color-border); }
  .pos-cliente { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--color-text); font: inherit; font-weight: 500; text-align: left; cursor: pointer; }
  .pos-cliente > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pos-cliente svg { flex-shrink: 0; color: var(--color-muted); }
  .pos-cliente:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 6px; }
  .pos-renglones { list-style: none; margin: 0; padding: 0 20px; overflow-y: auto; scrollbar-width: thin; }
  .pos-renglones li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px 12px; align-items: start; padding: 12px 0; border-bottom: 1px solid var(--color-border); }
  .pos-renglones li[data-nuevo='true'] { animation: posNuevo 700ms ease; }
  @keyframes posNuevo { from { background: var(--color-primary-bg); } }
  .pos-renglones b { font-weight: 500; line-height: 1.3; overflow-wrap: anywhere; }
  .pos-renglones small { display: block; font-size: 13.5px; color: var(--color-muted); }
  .pos-vender small > em { margin-right: 6px; font-style: normal; font-weight: 500; color: var(--chip-success-fg); }
  .pos-renglones .pos-importe { font-weight: 500; text-align: right; }
  .pos-renglones .pos-importe small { font-weight: 400; }
  .pos-cant { display: inline-flex; align-items: center; }
  .pos-cant button { width: 36px; height: 34px; display: grid; place-items: center; border: 1px solid var(--color-border); border-radius: 8px; background: transparent; color: var(--color-text); cursor: pointer; }
  .pos-cant button + .pos-medida { margin-left: 8px; }
  .pos-cant .pos-medida { width: auto; min-width: 84px; padding: 0 12px; font: inherit; font-weight: 500; }
  .pos-cant input { width: 46px; height: 34px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--color-text); font: inherit; font-weight: 500; text-align: center; font-variant-numeric: tabular-nums; }
  .pos-cant :is(button, input):focus-visible { outline: 2px solid var(--color-primary); outline-offset: -1px; }
  @media (hover: hover) { .pos-cant button:hover, .pos-cats button:not([aria-pressed='true']):hover, .pos-lista[data-vista='lista'] .pos-prod:hover { background: var(--color-surface); } .pos-lista[data-vista='botones'] .pos-prod:hover { border-color: var(--color-muted); } }
  .pos-sin-nada { display: grid; place-content: center; gap: 6px; padding: 32px 24px; text-align: center; color: var(--color-muted); }
  .pos-sin-nada b { font-size: 17px; font-weight: 600; color: var(--color-text); }
  .pos-ticket > footer { display: grid; gap: 12px; padding: 14px 20px calc(16px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--color-border); }
  .pos-total { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; color: var(--color-muted); }
  .pos-total small { font-size: 13.5px; }
  .pos-total strong { font-size: 30px; font-weight: 700; line-height: 1.1; letter-spacing: -0.02em; color: var(--color-text); }
  .pos-linea { display: flex; justify-content: space-between; gap: 12px; color: var(--color-muted); }
  .pos-lineas { display: grid; gap: 4px; }
  .pos-linea > span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .pos-linea > .pos-n { white-space: nowrap; }
  .pos-enlaces { display: flex; flex-wrap: wrap; gap: 0 18px; }
  .pos-enlaces .pos-enlace[aria-pressed='true'] { text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 2px; }
  .pos-envase { min-height: 34px; padding: 0 10px; grid-column: 2; justify-self: end; border: 1px solid var(--color-border); border-radius: 8px; background: transparent; color: var(--color-muted); font: inherit; font-size: 13.5px; cursor: pointer; }
  .pos-envase:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 1px; }
  .pos-renglones li > .pos-cant { grid-column: 1; }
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
  .pos-cobrar > kbd { margin-left: 10px; }
  .pos-vender kbd { font-family: var(--rv-mono); font-size: 12px; font-weight: 500; opacity: 0.75; }
  .pos-volver, .pos-ver { display: none; }

  @container pos (max-width: 900px) { .pos-cuerpo { grid-template-columns: minmax(0, 1fr) 330px; } .pos-izq { padding: 16px 16px 0; } }
  @container pos (max-width: 720px) {
    .pos-cuerpo { grid-template-columns: minmax(0, 1fr); }
    .pos-izq { padding: 12px 12px 0; }
    .pos-lista { padding-bottom: 88px; }
    .pos-ticket { position: absolute; inset: 0; z-index: 3; border-left: 0; visibility: hidden; }
    .pos-cuerpo[data-ver='true'] .pos-ticket { visibility: visible; }
    .pos-volver { display: grid; }
    .pos-ver { display: flex; position: absolute; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 2; min-height: 56px; align-items: center; justify-content: space-between; gap: 12px; padding: 0 18px; border: 0; border-radius: 10px; background: var(--azul); color: #fff; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer; }
    .pos-cuerpo[data-ver='true'] .pos-ver { display: none; }
    .pos-ticket > header { padding-left: 8px; }
    .pos-lista:is([data-vista='fotos'], [data-vista='botones']) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .pos-cant button, .pos-envase { min-width: 44px; min-height: 44px; }
    .pos-cant input { width: 52px; height: 44px; font-size: 16px; }
    .pos-cats button { min-height: 44px; }
    .pos-al-paso { grid-template-columns: minmax(0, 1fr); }
    .pos-vender kbd { display: none; }
  }

  /* ── Cobrar ── */
  .pos-pila { display: grid; gap: 16px; }
  .pos-grande { font-size: 38px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; color: var(--color-text); }
  .pos-opciones { display: grid; grid-template-columns: repeat(auto-fit, minmax(104px, 1fr)); gap: 10px; }
  .pos-opciones .rv-btn { min-height: 44px; padding: 0 10px; text-align: center; }
  .pos-atajos { grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); }
  .pos-medios { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .pos-medios .rv-btn { min-height: 58px; }
  @media (max-width: 768px) { .pos-medios { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .pos-opciones .rv-btn[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--chip-primary-fg); }
  .pos-plata .rv-input { min-height: 50px; font-size: 20px; font-variant-numeric: tabular-nums; }
  .pos-plata .rv-con-prefijo > .rv-input { padding-left: 34px; }
  .pos-vuelto { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; color: var(--color-muted); }
  .pos-vuelto strong { font-size: 26px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.2; color: var(--color-text); }
  .pos-vuelto[data-tono='aviso'], .pos-vuelto[data-tono='aviso'] strong { color: var(--chip-warning-fg); }
  .pos-dale > span { color: var(--color-muted); }
  .pos-dale strong { display: block; font-size: 46px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
  .pos-fuera { position: absolute; left: -9999px; top: 0; width: 340px; height: 1px; overflow: hidden; }
  .pos-papel { width: 100%; max-width: 340px; margin: 0 auto; border: 1px dashed var(--color-border-strong); border-radius: 6px; background: #fff; display: block; }

  /* ── Listas y números ── */
  .pos-fila { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 14px; align-items: center; width: 100%; min-height: 60px; padding: 10px 4px; border: 0; background: transparent; color: var(--color-text); font: inherit; text-align: left; }
  button.pos-fila { cursor: pointer; border-radius: 8px; }
  button.pos-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  @media (hover: hover) { button.pos-fila:hover { background: var(--color-surface); } }
  .pos-fila b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
  .pos-fila small { font-size: 13px; color: var(--color-muted); }
  .pos-fila > .pos-der { grid-column: 2; grid-row: 1 / 3; display: grid; justify-items: end; gap: 2px; font-size: 15px; font-weight: 600; }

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
  .pos-pasos .pos-fila[data-hecho='true'] > svg { color: var(--chip-success-fg); }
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
  .pos-elegir { display: grid; gap: 8px; margin-top: 8px; }
  .pos-elegir ul { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; max-height: 180px; overflow-y: auto; }
  .pos-elegir li { display: inline-flex; align-items: center; min-height: 44px; padding-left: 12px; border: 1px solid var(--color-border); border-radius: 10px; font-size: 13.5px; color: var(--color-text); }
  .pos-elegir li button { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 10px; background: transparent; color: var(--color-muted); cursor: pointer; }
  .pos-elegir li button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .pos-elegir .pos-fila { min-height: 48px; }
  .pos-elegir .pos-fila > .pos-der { grid-row: 1; }
  .pos-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
  .pos-form > .pos-entero { grid-column: 1 / -1; }
  @media (max-width: 520px) { .pos-form { grid-template-columns: minmax(0, 1fr); } }
  @media (prefers-reduced-motion: reduce) { .pos-renglones li[data-nuevo='true'] { animation: none; } .pos-prod, .pos-tabla tr[data-abre] { transition: none; } }
`
