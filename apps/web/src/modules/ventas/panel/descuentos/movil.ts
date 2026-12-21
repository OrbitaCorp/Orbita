// Panel "como app" en el celular (≤768 px): estilos de Descuentos y Cupones.
//
// Todo vive dentro del media query: en la compu no cambia nada. Se monta una
// sola vez por pantalla desde DescuentosShell / CuponesShell (clase `dsc-app`
// en el contenedor) y desde Avanzado (el modal de 2x1 reutiliza los campos de
// acá: clase `av-app`).
//
//  · El encabezado del celular ya trae la flecha de volver y el título, así
//    que el "← Descuentos" y el título grande de cada pantalla sobran.
//  · Campos de 48 px y letra de 16 px (con menos, iOS hace zoom al tocar).
//  · Tarjetas de sección con menos aire a los costados.
//  · Guardar pegado abajo en los formularios (AccionesGuardado).

export const CSS_DESCUENTOS_MOVIL = `
.dsc-seg { display: none; }
@media (max-width: 768px) {
  .dsc-app { padding: 12px 16px 24px !important; }
  .dsc-app .dcto-page-head { display: none !important; }
  .dsc-app:not(.dsc-volver-propio) .ds-volver { display: none !important; }
  .dsc-app input:not([type=checkbox]):not([type=radio]):not([type=range]),
  .dsc-app select, .dsc-app textarea,
  .av-app .ff-caja input { font-size: 16px !important; }
  .dsc-app .ff-caja, .av-app .ff-caja { height: 48px !important; border-radius: 12px !important; }
  .dsc-app .ff-seccion { padding: 16px !important; border-radius: 16px !important; }

  /* Pestañas Descuentos · Cupones · Rendimiento */
  .dsc-seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; padding: 3px; margin-bottom: 14px; border-radius: 12px; background: var(--color-surface); border: 1px solid var(--color-border); }
  .dsc-seg a { height: 40px; border-radius: 9px; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; color: var(--color-muted); text-decoration: none; }
  .dsc-seg a[aria-current="page"] { background: var(--color-surface-alt); color: var(--color-text); }
  .dsc-seg a:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }

  /* Lista: filas dentro de una sola tarjeta */
  .dsc-lista { display: flex; flex-direction: column; background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; }
  .dsc-fila { display: flex; align-items: center; gap: 10px; min-height: 84px; padding: 12px 4px 12px 14px; border-top: 1px solid var(--color-border); cursor: pointer; }
  .dsc-fila:first-child { border-top: 0; }
  .dsc-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .dsc-fila-textos { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .dsc-t1 { font-size: 15px; font-weight: 500; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dsc-t1-apagado { color: var(--color-body); }
  .dsc-codigo { font-family: "Geist Mono", "Fira Code", monospace; font-weight: 600; }
  .dsc-t2 { font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dsc-mono { font-family: "Geist Mono", "Fira Code", monospace; font-variant-numeric: tabular-nums; }
  .dsc-menu > button { width: 44px !important; height: 44px !important; }
  /* Botones chicos de escritorio: 44 px para el dedo */
  .dsc-app .dsc-toque { min-height: 44px !important; }
  .dsc-app .dsc-icono { width: 44px !important; height: 44px !important; }

  /* Interruptor activo / pausado */
  .dsc-switch { position: relative; flex: none; width: 48px; height: 28px; padding: 0; border: 0; border-radius: 14px; background: var(--color-border-strong, var(--color-border)); cursor: pointer; }
  .dsc-switch::before { content: ''; position: absolute; inset: -8px -2px; }
  .dsc-switch span { position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--color-surface); box-shadow: 0 1px 2px rgba(0,0,0,.25); transition: left 150ms ease; }
  .dsc-switch[aria-checked="true"] { background: var(--color-primary); }
  .dsc-switch[aria-checked="true"] span { left: 23px; background: var(--color-on-primary); box-shadow: none; }
  .dsc-switch:disabled { opacity: .5; cursor: progress; }
  .dsc-switch:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
}
@media (max-width: 768px) and (prefers-reduced-motion: reduce) { .dsc-switch span { transition: none; } }
`

/** Color de texto del estado (en el celular el estado va como texto de color, no como pastilla). */
export const COLOR_ESTADO: Record<string, string> = {
  activo: 'var(--color-success)',
  inactivo: 'var(--color-muted)',
  programado: 'var(--color-primary)',
  expirado: 'var(--color-error)',
  agotado: 'var(--color-warning)',
}
