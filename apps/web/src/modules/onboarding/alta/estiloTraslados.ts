// El celular de la vista previa de Traslados (la miniatura de cada diseño, en turismo/MiniaturaDiseno.tsx). Cada `data-*`
// lleva el nombre de la forma que usa la página de verdad (DisenoTurismo, en modules/turismo/tipos.ts).
export const CSS_TRASLADOS = `

  .tuob-tr .tuob-ms-rollo { min-height: 476px; }
  .tuob-tr[data-cabecera='centrada'] .tuob-ms-cab { justify-content: center; }
  .tuob-tr[data-cabecera='centrada'] .tuob-ms-cab b { flex: 0 1 auto; }
  .tuob-tr[data-cabecera='fuerte'] .tuob-ms-cab { background: var(--tr-fuerte); color: #fff; }
  .tuob-tr[data-cabecera='fuerte'] .tuob-ms-h, .tuob-tr[data-cabecera='fuerte'] .tuob-tr-tit { text-transform: uppercase; }
  .tuob-tr-tit { display: block; font-family: var(--ms-fh); font-size: 14px; font-weight: 700; line-height: 1.15; color: var(--ms-text); }
  .tuob-tr[data-cabecera='centrada'] .tuob-tr-tit { text-align: center; }

  .tuob-tr-por { position: relative; display: flex; flex-direction: column; flex-shrink: 0; }
  .tuob-tr-por > img { display: block; width: 100%; height: 150px; object-fit: cover; }
  .tuob-tr-por-txt { display: grid; gap: 6px; padding: 14px; }
  .tuob-tr-por .tuob-ms-h { font-size: 21px; overflow-wrap: anywhere; }
  .tuob-tr-por-bot { justify-self: start; height: 24px; padding: 0 11px; border-radius: var(--ms-rbtn); display: inline-flex; align-items: center; font-size: 9px; font-weight: 700; background: var(--ms-primary); color: var(--ms-on); }
  .tuob-tr-por:is([data-forma='izquierda'], [data-forma='centrada'], [data-forma='formulario'], [data-forma='afiche'], [data-forma='boleto']) > img { position: absolute; inset: 0; height: 100%; }
  .tuob-tr-por:is([data-forma='izquierda'], [data-forma='centrada'], [data-forma='formulario'])::before { content: ''; position: absolute; inset: 0; z-index: 1; background: var(--tr-velo); }
  .tuob-tr-por:is([data-forma='izquierda'], [data-forma='centrada'], [data-forma='formulario'], [data-forma='afiche']) .tuob-ms-h { color: #fff; }
  .tuob-tr-por:is([data-forma='izquierda'], [data-forma='centrada'], [data-forma='formulario']) .tuob-tr-por-bot { background: #fff; color: #18181B; }
  .tuob-tr-por:is([data-forma='izquierda'], [data-forma='centrada'], [data-forma='formulario']) > .tuob-tr-por-txt { position: relative; z-index: 2; min-height: 176px; box-sizing: border-box; align-content: end; }
  .tuob-tr-por[data-forma='centrada'] > .tuob-tr-por-txt { align-content: center; justify-items: center; text-align: center; }
  .tuob-tr-por[data-forma='centrada'] .tuob-tr-por-bot, .tuob-tr-por[data-forma='lamina'] .tuob-tr-por-bot { justify-self: center; }
  .tuob-tr-por[data-forma='formulario'] > .tuob-tr-por-txt { min-height: 96px; }
  .tuob-tr-por[data-forma='formulario'] > .tuob-tr-form { position: relative; z-index: 2; margin: 0 12px 14px; }
  .tuob-tr-por[data-forma='dosColumnas'] > img { order: 2; width: calc(100% - 28px); height: 118px; margin: 0 14px 4px; border-radius: 14px; }
  .tuob-tr-por[data-forma='panel'] > img { height: 130px; }
  .tuob-tr-por[data-forma='panel'] > .tuob-tr-por-txt { padding: 16px 14px 18px; }
  .tuob-tr-por[data-forma='afiche'] > .tuob-tr-por-txt { position: relative; min-height: 210px; box-sizing: border-box; align-content: end; background: linear-gradient(transparent 30%, rgba(8,10,6,0.85)); }
  .tuob-tr-por[data-forma='afiche'] .tuob-ms-h { font-size: 29px; line-height: 0.96; }
  .tuob-tr-por[data-forma='afiche'] > .tuob-tr-franja { position: relative; padding: 9px 14px; background: var(--tr-accent); }
  .tuob-tr-por[data-forma='afiche'] .tuob-tr-por-bot { background: #fff; color: #18181B; }
  .tuob-tr-por[data-forma='lamina'] > img { height: 138px; }
  .tuob-tr-por[data-forma='lamina'] > .tuob-tr-por-txt { position: relative; margin: -30px 14px 0; justify-items: center; text-align: center; border: 1px solid var(--ms-border); border-radius: var(--ms-r); background: var(--ms-surface); }
  .tuob-tr-por[data-forma='collage'] { padding: 0 0 14px; background: var(--ms-primary); }
  .tuob-tr-por[data-forma='collage'] .tuob-ms-h { color: var(--ms-on); }
  .tuob-tr-por[data-forma='collage'] .tuob-tr-por-bot { background: #fff; color: #18181B; }
  .tuob-tr-por[data-forma='collage'] > img { order: 2; align-self: flex-end; width: 68%; height: 128px; margin-right: 14px; border-radius: 99px 99px 12px 12px; }
  .tuob-tr-por[data-forma='collage'] > img.tuob-tr-redonda { position: absolute; left: 14px; bottom: 22px; width: 78px; height: 78px; margin: 0; border: 4px solid var(--ms-primary); border-radius: 50%; }
  .tuob-tr-por[data-forma='boleto'] { padding: 64px 14px 14px; }
  .tuob-tr-por[data-forma='boleto'] > .tuob-tr-por-txt { position: relative; border-radius: 9px; background: var(--ms-surface);
    -webkit-mask: radial-gradient(circle 7px at 0 calc(100% - 46px), #0000 96%, #000) 0 0 / 51% 100% no-repeat, radial-gradient(circle 7px at 100% calc(100% - 46px), #0000 96%, #000) 100% 0 / 51% 100% no-repeat;
    mask: radial-gradient(circle 7px at 0 calc(100% - 46px), #0000 96%, #000) 0 0 / 51% 100% no-repeat, radial-gradient(circle 7px at 100% calc(100% - 46px), #0000 96%, #000) 100% 0 / 51% 100% no-repeat; }
  .tuob-tr-por[data-forma='boleto'] .tuob-tr-corte { display: block; margin: 2px 0; border-top: 1.5px dashed var(--ms-border); }
  .tuob-tr-por[data-forma='marco'] .tuob-ms-h { font-size: 27px; line-height: 1; }
  .tuob-tr-por[data-forma='marco'] > img { width: calc(100% - 28px); height: 96px; margin: 0 14px 7px; order: 2; }
  .tuob-tr-por[data-forma='marco'] > .tuob-tr-form { order: 3; margin: 0 14px; }
  .tuob-tr-form { display: grid; gap: 5px; padding: 9px; border: 1px solid var(--ms-border); border-radius: var(--ms-r); background: var(--ms-surface); }
  .tuob-tr-form > i { height: 15px; border-radius: 4px; background: var(--ms-alt); }
  .tuob-tr-form > .tuob-tr-por-bot { justify-self: stretch; justify-content: center; background: var(--ms-primary) !important; color: var(--ms-on) !important; }

  .tuob-tr-des { display: grid; gap: 7px; }
  .tuob-tr-x { position: relative; min-width: 0; overflow: hidden; }
  .tuob-tr-x > img, .tuob-tr-x > .tuob-tr-sinfoto { display: block; width: 100%; height: 100%; object-fit: cover; background: var(--ms-alt); }
  .tuob-tr-x > span { display: grid; gap: 1px; min-width: 0; }
  .tuob-tr-x b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10.5px; color: var(--ms-text); }
  .tuob-tr-x small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; color: var(--ms-muted); }
  .tuob-tr-des[data-forma='tarjetas'] > * { border: 1px solid var(--ms-border); border-radius: var(--ms-r); background: var(--ms-surface); }
  .tuob-tr-des[data-forma='tarjetas'] > * > :first-child { height: 74px; }
  .tuob-tr-des[data-forma='tarjetas'] > * > span { padding: 7px 9px; }
  .tuob-tr-des:is([data-forma='foto'], [data-forma='mosaico']) > * { height: 96px; border-radius: var(--ms-r); }
  .tuob-tr-des:is([data-forma='foto'], [data-forma='mosaico']) > * > span { position: absolute; inset: auto 0 0; padding: 22px 9px 7px; background: linear-gradient(transparent, rgba(8,10,12,0.85)); }
  .tuob-tr-des:is([data-forma='foto'], [data-forma='mosaico']) :is(b, small) { color: #fff; }
  .tuob-tr-des[data-forma='mosaico'] { grid-template-columns: 1fr 1fr; gap: 3px; }
  .tuob-tr-des[data-forma='mosaico'] > * { height: 74px; border-radius: 0; }
  .tuob-tr-des[data-forma='mosaico'] > :first-child, .tuob-tr-des[data-forma='mosaico'] > :last-child:nth-child(even) { grid-column: 1 / -1; }
  .tuob-tr-des[data-forma='apaisadas'] > * { display: grid; grid-template-columns: 40% 1fr; height: 62px; border: 1px solid var(--ms-border); border-radius: var(--ms-r); background: var(--ms-surface); }
  .tuob-tr-des[data-forma='apaisadas'] > * > span { align-content: center; padding: 0 9px; }
  .tuob-tr-des[data-forma='lista'] { gap: 0; }
  .tuob-tr-des[data-forma='lista'] > * { display: grid; grid-template-columns: 38px 1fr; gap: 9px; box-sizing: border-box; height: 46px; padding: 7px 0; border-bottom: 1px solid var(--ms-border); }
  .tuob-tr-des[data-forma='lista'] small { color: var(--tr-accent); }
  .tuob-tr-des[data-forma='compactas'] > * { display: grid; grid-template-columns: 34px 1fr; align-items: center; gap: 8px; box-sizing: border-box; height: 48px; padding: 6px; border: 1px solid var(--ms-border); border-radius: var(--ms-r); background: var(--ms-surface); }
  .tuob-tr-des[data-forma='compactas'] > * > :first-child { border-radius: 4px; }
  .tuob-tr-des[data-forma='altas'] { display: flex; margin-right: -14px; }
  .tuob-tr-des[data-forma='altas'] > * { flex: 0 0 112px; }
  .tuob-tr-des[data-forma='altas'] > * > :first-child { height: 148px; border-bottom: 2px solid var(--tr-accent); }
  .tuob-tr-des[data-forma='altas'] > * > span { padding-top: 6px; }
  .tuob-tr-des[data-forma='alternados'] { gap: 12px; }
  .tuob-tr-des[data-forma='alternados'] > * > :first-child { height: 88px; border-radius: var(--ms-r); }
  .tuob-tr-des[data-forma='alternados'] > * > span { padding-top: 6px; }
  .tuob-tr-des[data-forma='redondos'] { grid-template-columns: 1fr 1fr; gap: 12px 10px; }
  .tuob-tr-des[data-forma='redondos'] > * { display: grid; justify-items: center; gap: 5px; text-align: center; }
  .tuob-tr-des[data-forma='redondos'] > * > :first-child { width: 78px; height: 78px; border-radius: 50%; }
  .tuob-tr-des[data-forma='redondos'] > * > span { width: 100%; }
  .tuob-tr-des[data-forma='recorrido'] { gap: 0; }
  .tuob-tr-des[data-forma='recorrido'] > * { display: grid; grid-template-columns: 48px 1fr; align-items: center; gap: 9px; height: 40px; padding: 5px 0 5px 20px; }
  .tuob-tr-des[data-forma='recorrido'] > * > :first-child { border-radius: 5px; }
  .tuob-tr-des[data-forma='recorrido'] > *::before { content: ''; position: absolute; left: 5px; top: 0; bottom: 0; border-left: 1.5px dashed var(--ms-primary); opacity: 0.6; }
  .tuob-tr-des[data-forma='recorrido'] > *::after { content: ''; position: absolute; left: 0; top: 50%; width: 5px; height: 5px; margin-top: -5.5px; border: 3px solid var(--ms-primary); border-radius: 50%; background: var(--ms-bg); }

  .tuob-tr-veh[data-forma='banda'] { margin-top: 15px; padding-bottom: 15px; background: var(--tr-fuerte); }
  .tuob-tr-veh[data-forma='banda'] :is(.tuob-tr-tit, b, small) { color: #fff; }
  .tuob-tr-veh > .tuob-tr-des > .tuob-tr-x > :first-child { height: 82px; }
  .tuob-tr-veh[data-forma='tarjetas'] .tuob-tr-x { border: 1px solid var(--ms-border); border-radius: var(--ms-r); background: var(--ms-surface); }
  .tuob-tr-veh[data-forma='tarjetas'] .tuob-tr-x > span { padding: 7px 9px; }
  .tuob-tr-veh[data-forma='foto'] .tuob-tr-x { height: 110px; border-radius: var(--ms-r); }
  .tuob-tr-veh[data-forma='foto'] .tuob-tr-x > :first-child { height: 100%; }
  .tuob-tr-veh[data-forma='foto'] .tuob-tr-x > span { position: absolute; inset: auto 0 0; padding: 24px 9px 8px; background: linear-gradient(transparent, rgba(8,10,14,0.9)); }
  .tuob-tr-veh[data-forma='foto'] :is(b, small) { color: #fff; }
  .tuob-tr-veh[data-forma='filas'] .tuob-tr-x { display: grid; grid-template-columns: 78px 1fr; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid var(--ms-border); }
  .tuob-tr-veh[data-forma='filas'] .tuob-tr-x > :first-child { height: 54px; border-radius: var(--ms-r); }
  .tuob-tr-veh[data-forma='banda'] .tuob-tr-x > :first-child { border-radius: var(--ms-r); }
  .tuob-tr-veh[data-forma='banda'] .tuob-tr-x > span { padding-top: 6px; }

  .tuob-tr-nos[data-forma='fondo'] { position: relative; margin-top: 15px; padding: 26px 14px; }
  .tuob-tr-nos[data-forma='fondo'] > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .tuob-tr-nos[data-forma='fondo']::before { content: ''; position: absolute; inset: 0; z-index: 1; background: rgba(10,11,12,0.72); }
  .tuob-tr-nos[data-forma='fondo'] > :not(img) { position: relative; z-index: 2; color: #fff; }
  .tuob-tr-nos:not([data-forma='fondo']) > img { width: 100%; height: 92px; border-radius: var(--ms-r); object-fit: cover; }
  .tuob-tr-nos[data-forma='columnas'] > img { order: 3; height: 70px; }
`
