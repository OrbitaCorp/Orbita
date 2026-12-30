// La portada de un diseño en chico, para elegirlo en el alta y en Mi Página: se ve dónde van la foto, el título y el
// formulario, no solo los colores. Ocupa todo el elemento que la contiene (que tiene que ser `position: relative`).
import type { CSSProperties } from 'react'
import type { PlantillaTurismoDef } from './tipos'

export function MiniaturaDiseno({ p }: { p: PlantillaTurismoDef }) {
  const estilo = {
    '--mi-bg': p.bg, '--mi-surface': p.surface, '--mi-text': p.text, '--mi-primary': p.primary, '--mi-accent': p.accent, '--mi-velo': p.heroOverlay, '--mi-r': `${Math.min(p.radius, 8)}px`,
  } as CSSProperties
  return (
    <span className="tur-mini" data-forma={p.diseno.portada} style={estilo} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- fotos de /public */}
      <img src={p.heroDefaultImg} alt="" loading="lazy" decoding="async" />
      <s /><u />
    </span>
  )
}

export const CSS_MINIATURA = `
  .tur-mini { position: absolute; inset: 0; overflow: hidden; background: var(--mi-bg); }
  .tur-mini > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .tur-mini > u { position: absolute; display: grid; gap: 4px; text-decoration: none; left: 9%; bottom: 14%; width: 44%; }
  .tur-mini > u::before, .tur-mini > u::after { content: ''; height: 5px; border-radius: 2px; background: var(--mi-tinta, #fff); }
  .tur-mini > u::after { width: 62%; height: 3px; opacity: 0.75; }
  .tur-mini > s { position: absolute; display: none; background: var(--mi-surface); }
  .tur-mini[data-forma='izquierda']::after, .tur-mini[data-forma='centrada']::after, .tur-mini[data-forma='formulario']::after { content: ''; position: absolute; inset: 0; background: var(--mi-velo); }
  .tur-mini > u, .tur-mini > s { z-index: 1; }
  .tur-mini[data-forma='izquierda'] > u { bottom: 38%; }
  .tur-mini[data-forma='centrada'] > u { left: 25%; width: 50%; bottom: 42%; justify-items: center; }
  .tur-mini[data-forma='centrada'] > u::before { width: 100%; }
  .tur-mini[data-forma='formulario'] > u { bottom: 42%; width: 38%; }
  .tur-mini[data-forma='formulario'] > s { display: block; right: 8%; top: 18%; bottom: 18%; width: 36%; border-radius: var(--mi-r); }
  .tur-mini[data-forma='dosColumnas'] { --mi-tinta: var(--mi-text); }
  .tur-mini[data-forma='dosColumnas'] > img { inset: 12% 7% 12% auto; width: 42%; height: 76%; border-radius: 9px; }
  .tur-mini[data-forma='dosColumnas'] > u { width: 36%; bottom: 42%; }
  .tur-mini[data-forma='panel'] { --mi-tinta: var(--mi-accent); }
  .tur-mini[data-forma='panel'] > img { left: auto; right: 0; width: 54%; }
  .tur-mini[data-forma='panel'] > u { width: 30%; bottom: 42%; }
  .tur-mini[data-forma='afiche'] > u { left: 6%; width: 78%; bottom: 30%; }
  .tur-mini[data-forma='afiche'] > u::before { height: 12px; }
  .tur-mini[data-forma='afiche'] > u::after { display: none; }
  .tur-mini[data-forma='afiche'] > s { display: block; left: 0; right: 0; bottom: 0; height: 20%; background: var(--mi-accent); }
  .tur-mini[data-forma='lamina'] > img { height: 66%; }
  .tur-mini[data-forma='lamina'] > s { display: block; left: 18%; right: 18%; bottom: 8%; height: 48%; border-radius: 4px; }
  .tur-mini[data-forma='lamina'] > u { --mi-tinta: var(--mi-text); z-index: 2; left: 28%; width: 44%; bottom: 26%; justify-items: center; }
  .tur-mini[data-forma='lamina'] > u::before { width: 100%; }
  .tur-mini[data-forma='collage'] { background: var(--mi-primary); }
  .tur-mini[data-forma='collage'] > img { inset: 10% 9% auto auto; width: 34%; height: 80%; border-radius: 99px 99px 6px 6px; }
  .tur-mini[data-forma='collage'] > u { width: 32%; bottom: 42%; }
  .tur-mini[data-forma='collage'] > s { display: block; right: 36%; bottom: 14%; width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--mi-primary); background: var(--mi-surface); }
  .tur-mini[data-forma='boleto'] > s { display: block; left: 8%; top: 14%; bottom: 14%; width: 44%; border-radius: 6px; background: linear-gradient(var(--mi-surface) 0 0) 0 0 / 100% 62% no-repeat, linear-gradient(var(--mi-surface) 0 0) 0 100% / 100% 35% no-repeat; }
  .tur-mini[data-forma='boleto'] > u { --mi-tinta: var(--mi-text); z-index: 2; left: 14%; width: 30%; bottom: 52%; }
  .tur-mini[data-forma='marco'] { --mi-tinta: var(--mi-text); }
  .tur-mini[data-forma='marco'] > img { inset: auto auto 9% 8%; width: 52%; height: 50%; }
  .tur-mini[data-forma='marco'] > s { display: block; right: 8%; bottom: 9%; width: 28%; height: 50%; background: var(--mi-primary); }
  .tur-mini[data-forma='marco'] > u { left: 8%; width: 74%; bottom: auto; top: 14%; }
  .tur-mini[data-forma='marco'] > u::before { height: 11px; }
  .tur-mini[data-forma='marco'] > u::after { display: none; }
`
