// Panel "como app" en el celular (≤768 px): estilos de Avanzado.
//
// Todo dentro del media query: en la compu no cambia nada. Lo monta
// Avanzado.tsx una sola vez (contenedor `av-app`), tanto para la lista de
// herramientas como para cada configuración.
//
//  · La lista de herramientas es una lista de filas tocables (`av-lista`); la
//    grilla de tarjetas de la compu se esconde.
//  · En cada configuración: menos aire a los costados, sin el "← Avanzado"
//    (la flecha del encabezado del celular ya vuelve) y sin el cuadradito de
//    color detrás del ícono; el título queda chico porque el encabezado dice
//    "Avanzado".
//  · "Guardar" queda pegado abajo mientras se completa la tarjeta del
//    formulario (`av-guardar`).

export const CSS_AVANZADO_MOVIL = `
.av-lista, .av-lista-sk { display: none; }
@media (max-width: 768px) {
  .av-app .av-pagina { padding: 12px 16px 32px !important; }
  .av-app .av-sin-volver > .ds-volver { display: none !important; }
  .av-app .av-titulo { margin-top: 0 !important; }
  .av-app .av-titulo .av-titulo-icono { display: none !important; }
  .av-app .av-titulo h1 { font-size: 20px !important; }
  .av-app .av-cab-raiz { display: none !important; }
  .av-app .av-bajada { margin-bottom: 16px !important; font-size: 14px !important; }

  /* Lista de herramientas */
  .av-app .av-grilla { display: none !important; }
  .av-lista, .av-lista-sk { display: flex; flex-direction: column; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; }
  .av-fila { display: flex; align-items: flex-start; gap: 14px; width: 100%; min-height: 84px; padding: 14px 12px 14px 14px; border: 0; border-top: 1px solid var(--color-border); background: none; font: inherit; text-align: left; color: var(--color-text); cursor: pointer; box-sizing: border-box; }
  .av-lista > :first-child { border-top: 0; }
  .av-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .av-fila-icono { flex: none; margin-top: 1px; color: var(--color-body); }
  .av-fila-textos { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .av-fila-t1 { font-size: 15px; font-weight: 500; }
  .av-fila-t2 { font-size: 13px; line-height: 1.45; color: var(--color-muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .av-fila-fin { flex: none; align-self: center; color: var(--color-muted); }
  .av-fila-oferta { cursor: default; flex-wrap: wrap; }
  .av-fila-oferta .av-fila-t2 { -webkit-line-clamp: unset; display: block; }
  .av-fila-oferta-pie { flex-basis: 100%; padding-left: 34px; box-sizing: border-box; }
  .av-fila-oferta-pie > div { margin-top: 4px !important; }
  .av-fila-oferta-pie button { min-height: 44px; }
  .av-lista-sk > span { height: 84px; border-top: 1px solid var(--color-border); background: var(--color-surface-alt); opacity: .5; }
  .av-lista-sk > span:first-child { border-top: 0; }
  .av-upsell { flex-wrap: wrap; }
  .av-upsell > button { width: 100%; height: 44px; justify-content: center; }

  /* Guardar pegado abajo dentro de la tarjeta del formulario */
  .av-guardar { position: sticky; bottom: 0; z-index: 5; margin-left: calc(-1 * var(--ds-card-pad-md)) !important; margin-right: calc(-1 * var(--ds-card-pad-md)) !important; padding: 12px var(--ds-card-pad-md) calc(12px + env(safe-area-inset-bottom, 0px)) !important; background: var(--color-bg); border-top: 1px solid var(--color-border); }
  .av-guardar > button { min-height: 48px; }
  .av-guardar > button:first-child { flex: 1; justify-content: center; }
  .av-guardar > button:only-child { width: 100%; }

  /* Botones de solo ícono: 44 px para el dedo */
  .av-icono { width: 44px !important; height: 44px !important; }
  .av-tamano-toque { min-height: 44px !important; }
  .av-app .av-titulo > button { min-height: 44px; }
  .av-app .juegos-op { min-height: 44px; }

  /* La muestra "Computadora" de una plantilla no puede ensanchar la pantalla */
  .av-app .av-vista { overflow-x: hidden; }

}
/* Plantillas: el celular de muestra (390 px + marco = 412) no entra en una
   pantalla de 360–440 con 16 px a cada lado. */
@media (max-width: 445px) { .av-cel-muestra { zoom: .78; } }
`
