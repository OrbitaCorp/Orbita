// El índice de una pantalla larga de configuración: cada apartado con lo que está
// elegido hoy, así se entiende cómo quedó todo sin bajar hasta el final. Sigue el
// scroll y, al tocar uno, lleva ahí. Solo en pantallas anchas: en el resto, los
// apartados van uno abajo del otro y el índice sobra.
import { useEffect, useRef, useState } from 'react'

export interface Apartado { id: string; titulo: string; valor: string }

export const CSS_INDICE = `
  .tuc-indice { display: none; }
  @media (min-width: 1360px) {
    .tuc-libro { display: grid; grid-template-columns: 236px minmax(0, 1fr); border: 1px solid var(--color-border); border-radius: var(--rv-r); background: var(--color-bg); }
    .tuc-libro > .tuc-hoja { border: 0 solid var(--color-border); border-left-width: 1px; border-radius: 0; background: none; }
    .tuc-indice { display: flex; flex-direction: column; position: sticky; top: 16px; align-self: start; padding: 14px 10px; }
  }
  .tuc-indice > button { display: block; width: 100%; padding: 9px 12px; border: none; border-radius: 8px; background: none; font: inherit; text-align: left; cursor: pointer; }
  .tuc-indice b { display: block; font-size: 13.5px; font-weight: 500; line-height: 1.35; color: var(--color-text); }
  .tuc-indice span { display: block; margin-top: 2px; font-size: 12.5px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tuc-indice > button[aria-current] b { font-weight: 600; color: var(--chip-primary-fg); }
  .tuc-indice > button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  @media (hover: hover) { .tuc-indice > button:hover { background: var(--color-surface-alt); } }
`

export function Indice({ apartados, etiqueta }: { apartados: Apartado[]; etiqueta: string }) {
  const nav = useRef<HTMLElement>(null)
  const [activo, setActivo] = useState(apartados[0]?.id)
  // El que se tocó manda hasta que la persona vuelva a mover la página: los últimos no llegan a quedar arriba.
  const tocado = useRef(false)
  const ids = apartados.map(a => a.id).join(' ')

  useEffect(() => {
    const caja = nav.current?.closest('main')
    if (!caja) return
    const mirar = () => {
      if (tocado.current) return
      const lista = ids.split(' ')
      const tope = caja.getBoundingClientRect().top + 140
      const alFinal = caja.scrollTop > 0 && caja.scrollTop + caja.clientHeight >= caja.scrollHeight - 4
      const pasados = lista.filter(id => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= tope)
      setActivo(alFinal ? lista[lista.length - 1] : pasados[pasados.length - 1] ?? lista[0])
    }
    const soltar = () => { tocado.current = false }
    caja.addEventListener('scroll', mirar, { passive: true })
    for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const) caja.addEventListener(e, soltar, { passive: true })
    return () => {
      caja.removeEventListener('scroll', mirar)
      for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const) caja.removeEventListener(e, soltar)
    }
  }, [ids])

  const ir = (id: string) => {
    tocado.current = true
    setActivo(id)
    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    // data-ayuda-no: repite los títulos de los apartados, y el tutorial tiene que señalar el apartado.
    <nav ref={nav} className="tuc-indice" aria-label={etiqueta} data-ayuda-no>
      {apartados.map(a => (
        <button key={a.id} type="button" onClick={() => ir(a.id)} aria-current={a.id === activo ? 'true' : undefined}>
          <b>{a.titulo}</b><span className="rv-num">{a.valor}</span>
        </button>
      ))}
    </nav>
  )
}
