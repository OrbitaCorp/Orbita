// Configuración en el celular (≤768 px), con el panel "como app".
//
// Cada pantalla de Configuración se abre desde "Más" y el encabezado del panel
// ya pone la flecha de volver y el título (layouts/components/appMovil.ts):
// acá adentro sobran el título grande y la columna del índice. Las secciones
// del negocio (Negocio, Contacto, Pagos, Envíos, Redes, Cancelaciones y
// devoluciones, Zona peligrosa) pasan a ser formularios de una columna sin
// tarjeta, con "Guardar cambios" en una barra fija abajo.
//
// Todo vive dentro de la media query: en la compu no cambia nada. Lo carga el
// hub (ConfigGeneral.tsx), que envuelve a todas las pantallas de Configuración.

export const ESTILOS_CFG_MOVIL = `
@media (max-width: 768px) {
    /* Sin aire extra del hub: cada pantalla es un .panel-page y trae el suyo,
       16 px por lado como el resto de la app. */
    .cfg-hub-layout {
        flex-direction: column !important; padding: 0 !important; gap: 0 !important;
        --panel-pad-x: 16px; --panel-pad-top: 16px;
    }
    .cfg-hub-layout .ap-page { padding-left: 16px !important; padding-right: 16px !important; }
    .cfg-pagewrap { padding: 16px !important; }
    /* Apariencia con una plantilla de Home puesta: el editor de la plantilla
       va abajo del aviso, sin otro marco ni otro margen alrededor. */
    .ap-bloqueada > div:first-child > div { flex-direction: column; align-items: stretch !important; }
    .ap-bloqueada > div:first-child button { width: 100%; justify-content: center; min-height: 44px; }
    .ap-bloqueada-hijos { border: 0 !important; border-radius: 0 !important; }
    .cfg-hub-layout .ap-bloqueada-hijos .ap-page { padding: 0 0 168px !important; }

    /* El título ya está en el encabezado del panel. */
    .cfg-contenido h1 { display: none !important; }

    /* El aviso (toast) sube por encima de la barra de guardar. */
    .cfg-toast { bottom: calc(96px + env(safe-area-inset-bottom, 0px)) !important; }

    /* ── Secciones del negocio ─────────────────────────────────────────── */
    .cfg-vista--barra { padding-bottom: calc(140px + env(safe-area-inset-bottom, 0px)) !important; }

    /* Sin tarjeta: el formulario va directo sobre el fondo, y las tarjetas
       que siguen (Pagos, Cancelaciones) se separan con una línea. */
    .cfg-tarjeta {
        background: transparent !important; border: 0 !important; border-radius: 0 !important;
        box-shadow: none !important; padding: 0 !important; transform: none !important;
    }
    .cfg-tarjeta + .cfg-tarjeta { border-top: 1px solid var(--color-border) !important; padding-top: 20px !important; }

    /* Títulos de grupo: chicos y apagados, como en la pantalla Más. */
    .cfg-sec-titulo { font-size: 13px !important; color: var(--color-muted) !important; margin-bottom: 12px !important; }
    .cfg-subtitulo { text-transform: none !important; letter-spacing: 0 !important; font-size: 13px !important; font-weight: 600 !important; color: var(--color-muted) !important; }

    /* Campos de 48 px y etiquetas legibles. */
    .cfg-vista label { font-size: 14px !important; }
    .cfg-vista input.ds-field { height: 48px !important; border-radius: 12px !important; padding: 0 14px !important; }
    .cfg-vista textarea.ds-field { min-height: 96px !important; border-radius: 12px !important; padding: 12px 14px !important; line-height: 1.45; }
    .cfg-vista button { min-height: 44px; }
    .cfg-vista .cfg-chip { min-height: 44px !important; height: auto !important; padding: 0 16px !important; font-size: 14px !important; }

    /* Interruptores: un poco más grandes y con un área de toque de 44 px
       (el pseudo-elemento es parte del propio interruptor, así que tocarlo
       lo prende o lo apaga). */
    .cfg-sw { display: inline-flex; flex-shrink: 0; }
    .cfg-sw > span { transform: scale(1.15); transform-origin: right center; }
    .cfg-sw > span::before { content: ''; position: absolute; inset: -12px -8px; }

    /* Guardar: barra fija abajo, a lo ancho. */
    .cfg-guardar {
        position: fixed !important; left: 0; right: 0; bottom: 0; z-index: 25;
        margin: 0 !important; padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px)) !important;
        display: flex; flex-direction: column; gap: 6px;
        background: var(--color-bg); border-top: 1px solid var(--color-border);
    }
    .cfg-guardar > div { margin: 0 !important; }
    .cfg-guardar > button { width: 100% !important; height: 52px !important; justify-content: center !important; font-size: 16px !important; font-weight: 600 !important; }
    /* La barra flotante de Pagos (escritorio) sobra: la de abajo ya está. */
    .cfg-barra-pagos { display: none !important; }

    /* Negocio: "Usar mi ubicación actual" + "o arrastrá el pin" no entran en
       una fila de 390 px y se pisaban. Apilados. */
    .cfg-ubic-row { flex-wrap: wrap !important; gap: 6px 10px !important; }
    .cfg-ubic-row > span { margin-left: 0 !important; width: 100%; }
    .cfg-dir-input { min-height: 44px; }

    /* Envíos: label de 190 px + input se salían. El label toma el ancho que
       sobra y el input queda fijo. */
    .cfg-costo-row > div { width: auto !important; flex: 1 1 auto !important; }
    .cfg-costo-row > input { flex: 0 0 128px !important; }

    /* Zona peligrosa: cada acción es una tarjeta con su explicación, el
       "¿Qué pasa si…?" y el botón a lo ancho al final. */
    .cfg-peligro-caja { display: flex !important; flex-direction: column; padding: 16px !important; border-radius: 14px !important; }
    .cfg-peligro-row { display: contents !important; }
    .cfg-peligro-row > div { order: 1; }
    .cfg-peligro-row > div > div:first-child { font-size: 15px !important; }
    .cfg-peligro-row > div > div:last-child { font-size: 13.5px !important; line-height: 1.5; margin-top: 4px !important; }
    .cfg-peligro-det { order: 2; }
    .cfg-peligro-det > button { font-size: 14px !important; }
    .cfg-peligro-det > ul { font-size: 13.5px !important; }
    .cfg-peligro-row > button { order: 3; width: 100% !important; height: 48px !important; margin-top: 12px; justify-content: center !important; }
    .cfg-peligro-caja > :not(.cfg-peligro-row):not(.cfg-peligro-det) { order: 4; }
}
`
