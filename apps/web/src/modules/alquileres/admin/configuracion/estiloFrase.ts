// El CSS de las frases con huecos (frase.tsx). Aparte: lo usa comun.tsx, y las piezas de frase.tsx usan comun.
export const CSS_FRASE = `
  .fra { font-size: 21px; line-height: 2.35; font-weight: 500; letter-spacing: -0.015em; color: var(--color-text); text-wrap: pretty; } .fra + .fra { margin-top: 14px; }
  /* La ventana de un hueco se dibuja adentro de la frase: no hereda su letra. */
  .fra .rv-modal { font-size: 16px; line-height: 1.45; font-weight: 400; letter-spacing: normal; }
  .fra-hueco { appearance: none; border: 0; border-bottom: 3px solid var(--color-primary); border-radius: 10px 10px 4px 4px; min-height: 44px; max-width: 100%; margin: 0 3px; padding: 3px 8px 2px 12px; background: var(--color-primary-bg); color: var(--chip-primary-fg); font: inherit; font-weight: 700; line-height: 1.25; text-align: left; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; vertical-align: middle; } .fra-hueco svg { flex-shrink: 0; opacity: 0.7; }
  .fra-hueco:focus-visible, .fra-llaves button:focus-visible, .fra-ple-cab:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  .fra-llaves { display: flex; gap: 8px; margin: 0 0 16px; padding: 2px; overflow-x: auto; scrollbar-width: none; } .fra-llaves::-webkit-scrollbar { display: none; }
  .fra-llaves button { appearance: none; flex: 0 0 104px; border: 2px solid transparent; border-radius: 16px; min-height: 96px; padding: 9px 6px; background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 13.5px; line-height: 1.2; font-weight: 600; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 7px; text-align: center; overflow-wrap: anywhere; } .fra-llaves button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .fra-lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .fra-ple { border-radius: 18px; background: var(--color-bg); min-width: 0; } .dark .alc :is(.fra-ple, .fra-llaves button[aria-pressed='false'], .rv-card) { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .fra-ple-cab { appearance: none; width: 100%; border: 0; border-radius: 18px; background: none; padding: 15px 16px; font: inherit; font-size: 14.5px; line-height: 1.35; color: var(--color-body); text-align: left; cursor: pointer; display: flex; align-items: center; gap: 12px; } .fra-ple-cab > span { flex: 1; min-width: 0; } .fra-ple-cab b { display: block; font-size: 18px; line-height: 1.2; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; } .fra-ple-cab strong { flex-shrink: 0; font-size: 18px; letter-spacing: -0.03em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .fra-ple-cab > svg:last-child { flex-shrink: 0; color: var(--color-muted); } .fra-ple[data-abierta='true'] > .fra-ple-cab > svg:last-child { transform: rotate(180deg); }
  .fra-ple-cuerpo { display: grid; gap: 14px; padding: 2px 16px 18px; }
  .fra-sacar.rv-btn { justify-self: start; min-height: 46px; color: var(--chip-error-fg); }
`
