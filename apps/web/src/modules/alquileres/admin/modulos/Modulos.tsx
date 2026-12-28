// "Módulos": qué pantallas extra usa este negocio, como las perillas de luz de
// la casa: la prendida se ilumina. Vienen prendidas las que su subrubro
// necesita. Apagar una la saca de la barra: lo que tenía anotado no se borra.
import { useState } from 'react'
import { BarraGuardar } from '@/design-system/reservas/piezas'
import { modulosOfrecidos, deFabrica, type ModuloId } from '../../datos/modulos'
import { igual, type Form } from '../configuracion/comun'
import type { Vista } from '../navegacion'
import { CSS_RESUMEN, Titular } from '../resumen'
import { cuenta } from '../../datos'
import { ICONOS_DE_MODULO } from './index'

const CSS = `
  .mod { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 10px; }
  .mod button { appearance: none; border: 0; border-radius: 20px; padding: 14px; min-height: 176px; background: var(--color-surface-alt); color: var(--color-body); font: inherit; font-size: 14px; line-height: 1.35; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 4px; transition: background 0.15s; }
  .dark .mod button[aria-checked='false'] { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .mod button > span { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
  /* La perilla: arriba y clara, prendida; abajo y gris, apagada. */
  .mod i { position: relative; width: 30px; height: 50px; border-radius: 10px; background: #B4BECF; } .mod i::after { content: ''; position: absolute; left: 4px; right: 4px; bottom: 4px; height: 21px; border-radius: 7px; background: #FFFFFF; transition: transform 0.15s; }
  .mod b { font-size: 16.5px; line-height: 1.2; letter-spacing: -0.015em; color: var(--color-text); }
  .mod button[aria-checked='true'] { background: #12275A; color: #DCE8FF; } .mod button[aria-checked='true'] b { color: #FFFFFF; } .mod button[aria-checked='true'] svg { color: #FFFFFF; } .mod button[aria-checked='true'] i { background: #3CC98A; } .mod button[aria-checked='true'] i::after { transform: translateY(-21px); }
  .mod button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { .mod button, .mod i::after { transition: none; } }
`

export default function Modulos({ negocio, onGuardar }: Form & { onIr: (v: Vista) => void }) {
  const todos = modulosOfrecidos(negocio.rubro)
  const origen = Object.fromEntries(todos.map(m => [m.id, negocio.modulos?.[m.id] ?? deFabrica(negocio.rubro, m.id)])) as Record<ModuloId, boolean>
  const [v, setV] = useState(origen)
  const prendidos = todos.filter(m => v[m.id]).length
  const grupo = (titulo: string, lista: typeof todos) => lista.length > 0 && (
    <section aria-label={titulo}><h2>{titulo}</h2><div className="mod">{lista.map(m => {
      const Icon = ICONOS_DE_MODULO[m.id]
      return <button key={m.id} type="button" role="switch" aria-checked={v[m.id]} onClick={() => setV({ ...v, [m.id]: !v[m.id] })}><span aria-hidden><Icon size={28} /><i /></span><b>{m.label}</b>{m.para}</button>
    })}</div></section>
  )
  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada="Prendé solo lo que usás. Lo que apagás deja de verse, pero no se borra."><span className="rv-sr">Módulos: </span>{prendidos ? `Tenés ${cuenta(prendidos, 'módulo prendido', 'módulos prendidos')}` : 'Tenés todo apagado'}</Titular>
      {grupo('Los de tu rubro', todos.filter(m => deFabrica(negocio.rubro, m.id)))}
      {grupo('También podés sumar', todos.filter(m => !deFabrica(negocio.rubro, m.id)))}
      <BarraGuardar cambiado={!igual(v, origen)} onDescartar={() => setV(origen)} onGuardar={() => onGuardar({ modulos: v }, 'Módulos guardados')} />
    </div>
  )
}
