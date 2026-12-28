// Las membresías por mes en el sitio de un negocio (Avanzado → Membresías): qué planes hay, qué incluye cada uno y
// "Quiero esta", que sigue en /mostrador (mostrador/Membresia.tsx). Los planes llegan con la config pública; si el
// negocio no las ofrece en su sitio, no se dibuja nada. Usa los colores de la plantilla, así cambia con ella.
import { createContext, useContext, type ReactNode } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { pesos, type RubroTurnos } from '@/modules/turnos/datos'
import { deQueEs, letraChica, vecesTxt } from '@/modules/turnos/datos/membresias'
import type { MiMembresia, PlanPublico } from '@/lib/reservasApi/turnos'
import type { MembresiasDelSitio } from './origenSitio'
import { useRuta } from './piezas'

const Ctx = createContext<MembresiasDelSitio | null>(null)
export const MembresiasSitioProvider = Ctx.Provider

type ConNombre = { id: string; nombre: string }

/** Un plan: nombre, precio, lo que incluye y la letra chica. `children`: el botón. */
export function PlanTarjeta({ plan, servicios, recursos, children, nivel = 'h3' }: { plan: PlanPublico; servicios: ConNombre[]; recursos: ConNombre[]; children?: ReactNode; nivel?: 'h2' | 'h3' }) {
  const Titulo = nivel
  const chica = letraChica(plan, recursos)
  return (
    <div className="tumb-plan">
      <div className="tumb-cab">
        <Titulo className="tu-h tumb-nombre">{plan.nombre}</Titulo>
        <p className="tumb-precio"><b>{plan.precio > 0 ? pesos(plan.precio) : 'Sin cargo'}</b> por mes</p>
      </div>
      {plan.incluye.length > 0 && (
        <ul className="tumb-incluye">
          {plan.incluye.map(r => <li key={r.id}><Check size={16} strokeWidth={2.5} aria-hidden /><span>{deQueEs(r.servicios, servicios)}, {vecesTxt(r.cantidad)}</span></li>)}
        </ul>
      )}
      {chica.length > 0 && <p className="tumb-chica">{chica.join('. ')}.</p>}
      {children}
    </div>
  )
}

/** Los planes en la página simple, debajo de los datos del negocio. */
export function MembresiasSimple({ rubro }: { rubro: RubroTurnos }) {
  const m = useContext(Ctx)
  const ruta = useRuta()
  if (!m?.planes.length) return null
  return (
    <section className="tumb" aria-labelledby="tumb-t">
      <style>{CSS_MEMBRESIAS}</style>
      <h2 id="tumb-t" className="tu-h tumb-t">Membresías</h2>
      <p className="tumb-bajada">Pagás una vez por mes y tus turnos ya están incluidos.</p>
      <div className="tumb-lista">
        {m.planes.map(p => (
          <PlanTarjeta key={p.id} plan={p} servicios={m.servicios} recursos={m.recursos}>
            <Link href={ruta('mostrador', rubro.key, { ver: 'membresia', plan: p.id })} className="tu-btn-sec tumb-quiero" aria-label={`Quiero la membresía ${p.nombre}`}>Quiero esta</Link>
          </PlanTarjeta>
        ))}
      </div>
    </section>
  )
}

/** Lo que hizo la membresía en un turno: "Incluido en tu membresía. Te quedan 2." Vacío si no hizo nada. */
export function conMembresiaTxt(c: { incluido: boolean; descuento: number } | null | undefined, m: MiMembresia | null | undefined): string {
  if (!c) return ''
  if (!c.incluido) return c.descuento ? `${c.descuento}% menos por tu membresía` : ''
  // Con un solo renglón se sabe cuántos quedan de qué; con varios, el detalle está en su membresía.
  const uno = m?.uso?.renglones.length === 1 ? m.uso.renglones[0] : null
  const quedan = uno && uno.quedan !== null ? (uno.quedan === 0 ? ' Era el último de este mes.' : ` Te ${uno.quedan === 1 ? 'queda 1 más' : `quedan ${uno.quedan} más`} este mes.`) : ''
  return `Incluido en tu membresía.${quedan}`
}

export const CSS_MEMBRESIAS = `
  .tumb { width: 100%; margin-top: 26px; text-align: left; }
  .tumb-t { font-size: 20px; font-weight: 700; margin: 0; }
  .tumb-bajada { margin: 4px 0 0; font-size: 14.5px; line-height: 1.5; color: var(--color-muted); }
  .tumb-lista { display: grid; gap: 10px; margin-top: 14px; }
  .tumb-plan { padding: 18px; border-radius: calc(var(--tu-r, 10px) + 6px); background: color-mix(in srgb, var(--color-text) 5%, var(--color-surface)); color: var(--color-text); text-align: left; }
  .tumb-cab { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 14px; }
  .tumb-nombre { font-size: 18px; font-weight: 700; line-height: 1.25; margin: 0; overflow-wrap: anywhere; }
  .tumb-precio { margin: 0; font-size: 14px; color: var(--color-body); }
  .tumb-precio b { font-size: 18px; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .tumb-incluye { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 6px; font-size: 15px; line-height: 1.45; }
  .tumb-incluye > li { display: flex; gap: 9px; }
  .tumb-incluye svg { flex-shrink: 0; margin-top: 3px; }
  .tumb-chica { margin: 10px 0 0; font-size: 13.5px; line-height: 1.5; color: var(--color-body); overflow-wrap: anywhere; }
  .tumb-quiero { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 46px; margin-top: 14px; box-sizing: border-box; text-decoration: none; }
  .tusp[data-diseno="enlaces"] .tumb { order: 2; }
`
