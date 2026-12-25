// La hoja de estilos de las plantillas de alojamiento. Lo común primero (las
// piezas) y después cada portada con su prefijo: alp-hz Horizonte, alp-ag
// Agencia, alp-cs Casona, alp-gd Agenda, alp-rf Refugio. Los colores, las letras
// y los bordes son tokens de catalogo.ts: acá no hay ninguno fijo, salvo el
// blanco de los textos sobre una foto.
export const CSS_PLANTILLAS = `
  .als[data-plantilla] { font-family: var(--als-fb); font-size: 16px; }
  .als[data-plantilla] :is(h1, h2, h3, .als-marca b) { font-family: var(--als-ft); }
  .als[data-plantilla] :is(button, select, input, textarea) { font-family: inherit; }
  .als[data-plantilla] :is(.als-tarjeta, .rv-card) { border-radius: var(--rv-r); }
  .als[data-plantilla] :is(.rv-btn, .als-marca-sigla, .als-tema) { border-radius: var(--rv-r-sm); }
  .als[data-plantilla] :is(.als-precio, .rv-num) { font-family: inherit; font-variant-numeric: tabular-nums; }
  .als[data-plantilla] .als-cont { max-width: 1200px; }
  .als[data-plantilla] h1, .alp-sec h2 { text-wrap: balance; }
  .als[data-plantilla] .als-detalle h1 { font-size: clamp(34px, 4.4vw, 52px) !important; line-height: 1.05; }
  .als[data-plantilla] .als-detalle h2 { font-size: 24px; }
  .als[data-plantilla] .als-galeria { border-radius: var(--rv-r); }
  .als-galeria > button { position: relative; }
  .als-galeria-mas { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0,0,0,0.45); color: #fff; font-size: 22px; font-weight: 600; }

  .alp-sec { padding: clamp(56px, 8vw, 104px) 0 0; min-width: 0; scroll-margin-top: 80px; }
  .alp-sec-cab { margin-bottom: clamp(22px, 3vw, 36px); }
  .alp-sec-cab h2, .alp-rf-lugar h2 { margin: 0; font-size: clamp(28px, 3.6vw, 44px); line-height: 1.1; font-weight: 600; letter-spacing: -0.02em; color: var(--color-text); }
  .alp-sec-cab p { margin: 12px 0 0; max-width: 58ch; font-size: 17px; line-height: 1.6; color: var(--color-body); }
  .alp-dos { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: clamp(32px, 6vw, 88px); align-items: center; }
  .alp-dos--arriba { align-items: start; }
  .alp-banda { margin-top: clamp(56px, 8vw, 104px); padding: clamp(48px, 7vw, 88px) 0; background: var(--color-surface); }
  .alp-banda .alp-sec { padding-top: 0; }

  /* El buscador por fechas */
  .alp-busca { position: relative; width: 100%; text-align: left; }
  .alp-busca-campos { display: grid; grid-template-columns: 1fr 1fr 0.8fr auto; align-items: stretch; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: var(--rv-r); padding: 8px; }
  .alp-busca-campo { display: flex; flex-direction: column; justify-content: center; gap: 3px; min-height: 60px; padding: 6px 18px; border: none; border-radius: var(--rv-r-sm); background: transparent; color: var(--color-text); text-align: left; cursor: pointer; min-width: 0; }
  .alp-busca-campo + .alp-busca-campo { box-shadow: -1px 0 0 var(--color-border); }
  .alp-busca-campo small { font-size: 13px; color: var(--color-muted); }
  .alp-busca-campo > span { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 600; white-space: nowrap; }
  .alp-busca-campo > span[data-vacio] { font-weight: 500; color: var(--color-body); }
  .alp-busca-campo svg { flex-shrink: 0; color: var(--color-primary); }
  .alp-busca-campo select { appearance: none; border: none; background: transparent; color: inherit; font-size: 16px; font-weight: 600; width: 100%; cursor: pointer; }
  .alp-busca-campo select option { color: #111; background: #fff; }
  .alp-busca-campo select:focus-visible { outline: none; }
  .alp-busca-campo:focus-visible, .alp-busca-campo:focus-within { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .alp-busca-ir { min-height: 60px; padding: 0 24px; font-size: 16px; }
  .alp-busca-dice { display: inline-flex; align-items: center; gap: 7px; margin: 12px 0 0; padding: 8px 14px; border-radius: 999px; background: var(--color-bg); color: var(--color-text); font-size: 14.5px; }
  .alp-busca-cal { position: absolute; z-index: 80; top: calc(100% + 10px); left: 0; width: min(420px, 100%); padding: 18px; border-radius: var(--rv-r); background: var(--color-bg); border: 1px solid var(--color-border); box-shadow: 0 24px 60px -20px rgba(0,0,0,0.35); color: var(--color-body); }
  .alp-busca-cal-cab { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; color: var(--color-text); }
  .alp-busca-cal-cab button { width: 44px; height: 44px; margin: -8px -8px -8px 0; display: grid; place-items: center; border: none; background: transparent; color: inherit; cursor: pointer; }
  .alp-busca-cal-pie { display: flex; justify-content: space-between; gap: 10px; margin-top: 14px; }
  .alp-velo { display: none; }

  /* Tarjetas de propiedad */
  .alp-tj { position: relative; display: flex; flex-direction: column; color: inherit; text-decoration: none; min-width: 0; border-radius: var(--rv-r); }
  .alp-tj-foto { position: relative; overflow: hidden; border-radius: var(--rv-r); aspect-ratio: 4 / 3; background: var(--color-surface-alt); }
  .alp-tj-foto img, .alp-ficha-foto img, .alp-cs-fila-foto img, .alp-gd-fila-foto img, .alp-rf-foto img { width: 100%; height: 100%; object-fit: cover; transition: transform 700ms var(--rv-ease); }
  .alp-sinfoto { width: 100%; height: 100%; display: grid; place-items: center; background: var(--color-surface-alt); color: var(--color-muted); }
  .alp-tj-libre { position: absolute; top: 14px; left: 14px; display: inline-flex; align-items: center; gap: 5px; padding: 6px 12px; border-radius: 999px; background: var(--color-bg); color: var(--color-text); font-size: 13.5px; font-weight: 600; }
  .alp-tj-txt { padding: 16px 2px 0; }
  .alp-tj small { font-size: 14px; color: var(--color-muted); }
  .alp-tj h3 { margin: 3px 0 0; font-size: 21px; line-height: 1.25; font-weight: 600; color: var(--color-text); }
  .alp-tj p { margin: 5px 0 8px; font-size: 15px; color: var(--color-body); }
  .alp-precio { font-size: 15.5px; color: var(--color-body); }
  .alp-precio b { font-size: 1.18em; font-weight: 700; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .alp-precio[data-no] { color: var(--color-muted); }
  [data-no='true'] :is(.alp-tj-foto, .alp-cs-fila-foto, .alp-gd-fila-foto) { opacity: 0.45; }
  .alp-tj:focus-visible, .alp-gd-fila:focus-visible, .alp-ficha-foto:focus-visible, .alp-cs-fila-foto:focus-visible, .alp-cs-link:focus-visible, .alp-donde a:focus-visible, .alp-tira button:focus-visible, .alp-pest button:focus-visible, .alp-preg summary:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 3px; }
  .alp-tj[data-estilo='sobre'] { overflow: hidden; color: #fff; }
  .alp-tj[data-estilo='sobre'] .alp-tj-foto { aspect-ratio: 4 / 5; }
  .alp-tj[data-estilo='sobre'] .alp-tj-foto::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, rgba(8,16,11,0.86) 4%, rgba(8,16,11,0.38) 42%, transparent 66%); }
  .alp-tj[data-estilo='sobre'] .alp-tj-txt { position: absolute; left: 0; right: 0; bottom: 0; padding: 26px; }
  .alp-tj[data-estilo='sobre'] :is(small, h3, p, .alp-precio, .alp-precio b) { color: #fff; }
  .alp-tj[data-estilo='sobre'] h3 { font-size: 28px; font-weight: 400; }

  .alp-fichas { display: flex; flex-wrap: wrap; gap: 10px 22px; margin: 0; padding: 0; list-style: none; font-size: 15.5px; color: var(--color-body); }
  .alp-fichas li { display: inline-flex; align-items: center; gap: 8px; }
  .alp-fichas svg { color: var(--color-primary); }
  .alp-ficha { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: clamp(24px, 4vw, 56px); align-items: center; }
  .alp-ficha-foto { display: block; aspect-ratio: 3 / 2; border-radius: var(--rv-r); overflow: hidden; background: var(--color-surface-alt); }
  .alp-ficha-txt { display: flex; flex-direction: column; align-items: flex-start; gap: 24px; }
  .alp-ficha-txt .alp-fichas { flex-direction: column; font-size: 17px; }
  .alp-ficha-txt .alp-precio { font-size: 19px; }

  .alp-como { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 24px 28px; margin: 0; padding: 0; list-style: none; }
  .alp-como li { display: flex; align-items: center; gap: 14px; font-size: 16px; color: var(--color-text); }
  .alp-como svg { flex-shrink: 0; color: var(--color-primary); }
  .alp-como small { display: block; font-size: 13.5px; color: var(--color-muted); }

  .alp-tira { display: flex; gap: 14px; margin-top: clamp(48px, 7vw, 88px); padding-inline: max(24px, calc((100% - 1152px) / 2)); overflow-x: auto; scroll-snap-type: x proximity; scroll-padding-inline: max(24px, calc((100% - 1152px) / 2)); scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; padding-block: 4px 14px; }
  .alp-tira button { flex: 0 0 auto; height: clamp(230px, 32vw, 400px); aspect-ratio: 3 / 2; padding: 0; border: none; border-radius: var(--rv-r); overflow: hidden; background: var(--color-surface-alt); cursor: zoom-in; scroll-snap-align: start; }
  .alp-tira button:nth-child(3n + 2) { aspect-ratio: 4 / 5; }
  .alp-tira img { width: 100%; height: 100%; object-fit: cover; }

  .alp-pest { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 22px; }
  .alp-pest button { min-height: 44px; padding: 0 18px; border-radius: 999px; border: 1px solid var(--color-border-strong); background: transparent; color: var(--color-body); font-size: 15px; font-weight: 500; cursor: pointer; }
  .alp-pest button[aria-pressed='true'] { background: var(--color-text); border-color: var(--color-text); color: var(--color-bg); }
  .alp-dispo { width: 100%; max-width: 480px; justify-self: end; padding: clamp(18px, 2.4vw, 28px); border-radius: var(--rv-r); background: var(--color-bg); border: 1px solid var(--color-border); }
  .alp-dispo .rv-cal, .alp-busca-cal .rv-cal { max-width: none; }
  .als[data-plantilla] .rv-cal-dias > span { font-family: inherit; font-size: 12.5px; letter-spacing: 0; text-transform: none; }
  .als[data-plantilla] .rv-cal-mes { font-family: var(--als-ft); font-size: 19px; }
  .alp-dispo-pie { display: flex; align-items: center; justify-content: space-between; gap: 12px 18px; flex-wrap: wrap; margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--color-border); }

  .alp-preg details { border-bottom: 1px solid var(--color-border); }
  .alp-preg summary { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 60px; font-size: 17px; font-weight: 600; color: var(--color-text); cursor: pointer; list-style: none; }
  .alp-preg summary::-webkit-details-marker { display: none; }
  .alp-preg summary::after { content: ''; width: 9px; height: 9px; margin-right: 4px; border-right: 2px solid var(--color-primary); border-bottom: 2px solid var(--color-primary); transform: rotate(45deg); transition: transform 200ms ease; flex-shrink: 0; }
  .alp-preg details[open] summary::after { transform: rotate(-135deg); }
  .alp-preg p { margin: 0 0 20px; max-width: 60ch; line-height: 1.6; }
  .alp-donde .als-mapa { aspect-ratio: 4 / 3; border-radius: var(--rv-r); }
  .alp-donde-pie { display: flex; flex-wrap: wrap; gap: 6px 26px; margin-top: 14px; }
  .alp-donde-pie a { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; color: var(--color-text); font-weight: 600; font-size: 15.5px; text-decoration: none; }
  .alp-donde-pie svg { color: var(--color-primary); }

  /* ── Horizonte: la foto entera y la cabecera encima ── */
  .als[data-plantilla='horizonte'] :is(h1, h2, h3, .als-marca b) { font-weight: 400; letter-spacing: -0.01em; }
  .als[data-encima='true'] .als-header { position: absolute; left: 0; right: 0; background: linear-gradient(rgba(0,0,0,0.42), transparent); backdrop-filter: none; border-bottom: none; }
  .als[data-encima='true'] .als-header-in { height: 84px; }
  .als[data-encima='true'] .als-header :is(.als-marca b, .als-nav a, .als-tema) { color: #fff; }
  .als[data-encima='true'] .als-nav a[aria-current='page'] { background: rgba(255,255,255,0.16); }
  .als[data-encima='true'] .als-tema { border-color: rgba(255,255,255,0.45); }
  .als[data-encima='true'] .als-panel { color: #fff; border-color: rgba(255,255,255,0.55); }
  .als[data-encima='true'] .als-marca b { font-size: 20px; }
  .alp-hz-hero { position: relative; display: grid; align-items: center; min-height: min(100svh, 860px); padding: 130px 0 90px; color: #fff; text-align: center; background: #22402F; }
  .alp-hz-hero > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .alp-hz-hero:not([data-sin-foto])::after { content: ''; position: absolute; inset: 0; background: rgba(10,22,15,0.42); }
  .alp-hz-hero > .als-cont { position: relative; z-index: 1; width: 100%; }
  .alp-hz-hero h1 { margin: 0 auto; max-width: 16ch; font-size: clamp(44px, 7.4vw, 96px); line-height: 1.02; color: #fff; }
  .alp-hz-hero p:not(.alp-busca-dice) { margin: 22px auto 0; max-width: 52ch; font-size: clamp(17px, 1.6vw, 20px); line-height: 1.55; color: #fff; }
  .alp-hz-hero .alp-busca { max-width: 900px; margin: 44px auto 0; text-align: center; }
  .alp-hz-hero .alp-busca-campos { border-color: transparent; }
  .alp-hz-hero .alp-busca-cal { text-align: left; top: auto; bottom: calc(100% + 10px); }
  .alp-hz-grilla { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; }

  /* ── Agencia: foto redondeada con el buscador montado encima ── */
  .als[data-plantilla='agencia'] h1 { font-weight: 800; }
  .als[data-plantilla='agencia'] :is(.alp-sec-cab h2, .alp-ag-panel h2) { font-weight: 700; }
  .alp-ag-cab { padding-top: 20px; }
  .alp-ag-hero { position: relative; display: flex; align-items: flex-end; min-height: min(68svh, 580px); padding: 40px clamp(24px, 4vw, 56px) 130px; border-radius: 30px; overflow: hidden; background: #0B1F3A; color: #fff; }
  .alp-ag-hero > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .alp-ag-hero:not([data-sin-foto])::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, rgba(7,18,36,0.88), rgba(7,18,36,0.18) 72%); }
  .alp-ag-hero > div { position: relative; z-index: 1; }
  .alp-ag-hero h1 { margin: 0; max-width: 17ch; font-size: clamp(36px, 5.4vw, 68px); line-height: 1.04; letter-spacing: -0.035em; color: #fff; }
  .alp-ag-hero p { margin: 16px 0 0; max-width: 54ch; font-size: 18px; line-height: 1.5; color: #fff; }
  .alp-ag-panel { position: relative; z-index: 5; width: min(1040px, calc(100% - 48px)); margin: -96px auto 0; padding: 26px 28px 28px; border-radius: 24px; background: var(--color-bg); border: 1px solid var(--color-border); box-shadow: 0 30px 60px -36px rgba(11,31,58,0.55); }
  .alp-ag-panel h2 { margin: 0 0 16px; font-size: 22px; color: var(--color-text); }
  .alp-busca[data-estilo='panel'] .alp-busca-campos { gap: 10px; padding: 0; border: none; background: transparent; }
  .alp-busca[data-estilo='panel'] .alp-busca-campo { border: 1px solid var(--color-border-strong); box-shadow: none; }
  .alp-ag-panel .alp-busca-dice { padding-inline: 0; }
  .alp-ag-grilla { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 36px 24px; }
  .alp-ag-caja { margin-top: clamp(56px, 8vw, 104px); padding: clamp(28px, 4vw, 52px); border-radius: 30px; background: var(--color-surface); }

  /* ── Casona: revista, con la foto en arco ── */
  .als[data-plantilla='casona'] .alp-sec-cab h2 { font-size: clamp(38px, 5vw, 64px); font-weight: 500; }
  .als[data-plantilla='casona'] .als-marca b { font-size: 24px; font-weight: 600; }
  .alp-cs-hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 0.95fr); gap: clamp(32px, 6vw, 96px); align-items: center; padding: clamp(32px, 5vw, 64px) 0 0; }
  .alp-cs-hero[data-sin-foto] { grid-template-columns: minmax(0, 1fr); }
  .alp-cs-hero h1 { margin: 0; font-size: clamp(52px, 7.6vw, 108px); line-height: 0.94; font-weight: 500; letter-spacing: -0.03em; color: var(--color-text); }
  .alp-cs-hero p:not(.alp-busca-dice) { margin: 26px 0 0; max-width: 44ch; font-size: 19px; line-height: 1.6; }
  .alp-cs-fotos { position: relative; padding: 0 0 12% 14%; }
  .alp-cs-fotos img:first-child { width: 100%; aspect-ratio: 3 / 4; object-fit: cover; border-radius: 999px 999px 0 0; }
  .alp-cs-fotos img:nth-child(2) { position: absolute; left: 0; bottom: 0; width: 44%; aspect-ratio: 1; object-fit: cover; border: 10px solid var(--color-bg); }
  .alp-busca[data-estilo='linea'] { margin-top: 38px; }
  .alp-busca[data-estilo='linea'] .alp-busca-campos { grid-template-columns: 1fr 1fr 1fr; gap: 0 22px; padding: 0; border: none; background: transparent; }
  .alp-busca[data-estilo='linea'] .alp-busca-campo { padding: 6px 0; border-radius: 0; box-shadow: none; border-bottom: 1px solid var(--color-text); }
  .alp-busca[data-estilo='linea'] .alp-busca-ir { grid-column: 1 / -1; margin-top: 22px; justify-self: start; padding: 0 34px; }
  .alp-busca[data-estilo='linea'] .alp-busca-dice { padding-inline: 0; background: none; }
  .alp-cs-fila { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: clamp(28px, 6vw, 96px); align-items: center; }
  .alp-cs-fila + .alp-cs-fila { margin-top: clamp(48px, 7vw, 96px); }
  .alp-cs-fila:nth-of-type(even) .alp-cs-fila-foto { order: 2; }
  .alp-cs-fila-foto { display: block; aspect-ratio: 5 / 4; overflow: hidden; background: var(--color-surface-alt); }
  .alp-cs-fila > div { display: flex; flex-direction: column; align-items: flex-start; gap: 20px; }
  .alp-cs-fila h3 { margin: 0; font-size: clamp(32px, 3.6vw, 46px); line-height: 1.05; font-weight: 500; color: var(--color-text); }
  .alp-cs-fila p { margin: 0; max-width: 46ch; font-size: 17.5px; line-height: 1.65; }
  .alp-cs-link { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; color: var(--color-primary); font-weight: 600; font-size: 17px; text-decoration: none; border-bottom: 1px solid currentColor; }

  /* ── Agenda: el calendario abierto al lado de las fotos ── */
  .als[data-plantilla='agenda'] h1 { font-weight: 700; }
  .alp-gd-cab { background: var(--color-surface); padding: clamp(28px, 4vw, 56px) 0 clamp(36px, 5vw, 64px); }
  .alp-gd-hero { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr); gap: clamp(28px, 4vw, 56px); align-items: center; }
  .alp-gd-hero[data-solo] { grid-template-columns: minmax(0, 1fr); }
  .alp-gd-hero h1 { margin: 0; font-size: clamp(36px, 4.8vw, 62px); line-height: 1.04; letter-spacing: -0.035em; color: var(--color-text); }
  .alp-gd-hero p { margin: 14px 0 0; max-width: 54ch; font-size: 18px; line-height: 1.55; }
  .alp-gd-fotos { display: grid; grid-template-columns: 1.6fr 1fr; grid-template-rows: 1fr 1fr; gap: 12px; height: clamp(280px, 30vw, 400px); margin-top: 28px; }
  .alp-gd-fotos img { width: 100%; height: 100%; min-height: 0; object-fit: cover; border-radius: var(--rv-r); }
  .alp-gd-fotos img:first-child { grid-row: span 2; }
  .alp-gd-fotos[data-n='2'] img { grid-row: span 2; }
  .alp-gd-fotos[data-n='1'] img { grid-row: span 2; grid-column: span 2; }
  .alp-gd-cal h2 { margin: 0 0 14px; font-size: 24px; font-weight: 600; color: var(--color-text); }
  .alp-gd-cal .alp-dispo { max-width: none; box-shadow: 0 24px 50px -34px rgba(15,60,55,0.5); }
  .alp-gd-lista { display: grid; gap: 14px; }
  .alp-gd-fila { display: grid; grid-template-columns: 220px minmax(0, 1fr) auto; gap: 28px; align-items: center; padding: 14px; border: 1px solid var(--color-border); border-radius: calc(var(--rv-r) + 6px); color: inherit; text-decoration: none; transition: border-color 200ms ease; }
  .alp-gd-fila-foto { aspect-ratio: 4 / 3; border-radius: 18px; overflow: hidden; background: var(--color-surface-alt); }
  .alp-gd-fila h3 { margin: 0; font-size: 24px; font-weight: 600; color: var(--color-text); }
  .alp-gd-fila p { margin: 6px 0 14px; max-width: 56ch; line-height: 1.5; }
  .alp-gd-fila-precio { display: flex; align-items: center; gap: 18px; padding-right: 14px; color: var(--color-primary); }

  /* ── Refugio: de noche, a pantalla completa ── */
  .als[data-plantilla='refugio'] h1 { font-weight: 700; }
  .alp-rf-hero { position: relative; display: flex; align-items: flex-end; min-height: min(100svh, 900px); padding: 140px 0 150px; color: #fff; background: #1D241A; }
  .alp-rf-hero > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .alp-rf-hero::after { content: ''; position: absolute; inset: 0; background: linear-gradient(to top, var(--color-bg) 0%, rgba(12,15,11,0.55) 38%, rgba(12,15,11,0.12) 75%); }
  .als[data-plantilla='refugio']:not([data-oscuro='true']) .alp-rf-hero::after { background: linear-gradient(to top, rgba(12,15,11,0.82), rgba(12,15,11,0.1) 75%); }
  .alp-rf-hero > .als-cont { position: relative; z-index: 1; width: 100%; }
  .alp-rf-hero h1 { margin: 0; max-width: 14ch; font-size: clamp(46px, 9vw, 128px); line-height: 0.93; letter-spacing: -0.045em; color: #fff; }
  .alp-rf-hero p { margin: 24px 0 0; max-width: 48ch; font-size: 19px; line-height: 1.55; color: #fff; }
  .alp-rf-busca { position: relative; z-index: 5; margin-top: -92px !important; }
  .alp-rf-busca .alp-busca { padding: 16px; border-radius: 16px; background: var(--color-surface); border: 1px solid var(--color-border); }
  .alp-rf-busca .alp-busca-campo { background: var(--color-bg); }
  .alp-rf-lugar { padding-top: clamp(64px, 9vw, 120px); }
  .alp-rf-lugar h2 { font-size: clamp(38px, 5.4vw, 72px); letter-spacing: -0.035em; line-height: 0.98; }
  .alp-rf-lugar-txt { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr) 210px; gap: 24px clamp(24px, 3vw, 48px); align-items: end; }
  .alp-rf-lugar-txt p { margin: 0 0 18px; font-size: 17px; line-height: 1.6; }
  .alp-rf-lugar-ir { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
  .alp-rf-lugar .alp-tira { margin-top: 34px; }
  .alp-rf-foto { margin-top: 34px; aspect-ratio: 21 / 9; border-radius: var(--rv-r); overflow: hidden; }
  .alp-rf-fechas { margin-top: clamp(56px, 8vw, 104px); align-items: start; }
  .alp-rf-fechas .alp-sec { padding-top: 0; }
  .als[data-plantilla='refugio'] #donde .als-mapa { aspect-ratio: 21 / 9; }

  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    .alp-tj:hover .alp-tj-foto img, .alp-ficha-foto:hover img, .alp-cs-fila-foto:hover img, .alp-gd-fila:hover img { transform: scale(1.04); }
    .alp-gd-fila:hover { border-color: var(--color-primary); }
  }
  .als[data-busca-a-la-vista] .als-cta-movil, .als:has(.alp-busca-cal) .als-cta-movil { visibility: hidden; }
  @media (max-width: 1000px) {
    .alp-rf-lugar-txt, .alp-gd-hero { grid-template-columns: minmax(0, 1fr); }
    .alp-busca[data-estilo='barra'] .alp-busca-campos, .alp-busca[data-estilo='panel'] .alp-busca-campos { grid-template-columns: 1fr 1fr 0.8fr; }
    .alp-busca:not([data-estilo='linea']) .alp-busca-ir { grid-column: 1 / -1; margin-top: 8px; }
    .alp-gd-fila { grid-template-columns: 180px minmax(0, 1fr); }
    .alp-gd-fila-precio { grid-column: 2; }
  }
  @media (max-width: 768px) {
    .alp-dos, .alp-ficha, .alp-cs-hero, .alp-cs-fila { grid-template-columns: minmax(0, 1fr); }
    .alp-dos { gap: 28px; }
    .alp-dos > .alp-sec + .alp-sec { padding-top: 32px; }
    .alp-dispo { justify-self: stretch; max-width: none; padding: 16px 12px; }
    .alp-dispo-pie .rv-btn { width: 100%; }
    .alp-cs-fila:nth-of-type(even) .alp-cs-fila-foto { order: 0; }
    .alp-como { grid-template-columns: 1fr 1fr; gap: 20px 14px; }
    .alp-como li { font-size: 15px; gap: 11px; }
    .alp-busca .alp-busca-campos, .alp-busca[data-estilo] .alp-busca-campos { grid-template-columns: 1fr 1fr; }
    .alp-busca-campo { padding: 6px 12px; }
    .alp-busca:not([data-estilo='linea']) .alp-busca-campo:nth-child(3) { grid-column: 1 / -1; }
    .alp-busca[data-estilo='barra'] .alp-busca-campo:nth-child(3) { box-shadow: 0 -1px 0 var(--color-border); border-radius: 0; }
    .alp-busca[data-estilo='linea'] .alp-busca-ir, .alp-busca[data-estilo='linea'] .alp-busca-campo:nth-child(3) { grid-column: 1 / -1; justify-self: stretch; }
    /* El calendario sube desde abajo, como una hoja. */
    .alp-velo { display: block; position: fixed; inset: 0; z-index: 88; background: rgba(0,0,0,0.5); }
    .alp-busca .alp-busca-cal, .alp-hz-hero .alp-busca-cal { position: fixed; z-index: 90; inset: auto 0 0; width: auto; padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); border-radius: 22px 22px 0 0; max-height: 92svh; overflow-y: auto; }
    .alp-busca-cal-pie .rv-btn { flex: 1; min-height: 48px; }
    .als[data-encima='true'] .als-header-in { height: 68px; }
    .alp-hz-hero { min-height: 92svh; padding: 100px 0 48px; }
    .alp-hz-hero .alp-busca { margin-top: 32px; }
    .alp-ag-cab { padding-top: 12px; }
    .alp-ag-hero { min-height: 62svh; border-radius: 22px; padding-inline: 22px; }
    .alp-ag-panel { width: calc(100% - 20px); padding: 20px 16px; }
    .alp-gd-fotos { height: 250px; }
    .alp-gd-fila { grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .alp-gd-fila-foto { aspect-ratio: 16 / 10; }
    .alp-gd-fila-precio { grid-column: auto; justify-content: space-between; padding: 0 6px 6px; }
    .alp-rf-hero { min-height: 90svh; padding-bottom: 130px; }
    .alp-tira { padding-inline: 16px; scroll-padding-inline: 16px; gap: 10px; }
    .als[data-plantilla='refugio'] #donde .als-mapa { aspect-ratio: 4 / 3; }
  }
`
