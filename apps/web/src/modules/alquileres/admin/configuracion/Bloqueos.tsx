// Días bloqueados (canchas y salones) o Bloqueos (alojamiento): todo lo que el
// dueño cerró y lo que trajo un calendario externo, en una lista: los que
// vienen y los que ya pasaron. Desde acá se agregan (el mismo modal que usa la
// agenda) y se quitan los propios; los de un calendario externo se quitan
// desconectando el calendario en Calendarios (.ics).
import { useState } from 'react'
import { ArrowRight, Ban, Link2 } from 'lucide-react'
import { MESES, partes } from '@/lib/reservas/fechas'
import { textoBloqueo } from '../../datos/textos'
import { BotonConfirmar } from '../piezas'
import { HOY, capital, palabrasDe, todasLasUnidades, unidadesDe, type Bloqueo, type NegocioAlquiler, type Reserva, type TipoAlquiler } from '../../datos'
import { BloquearDia, BloquearFechas } from '../Bloquear'
import type { Vista } from '../navegacion'
import { PaginaForm } from './comun'

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  onBloqueo: (b: Bloqueo) => void
  onQuitarBloqueo: (id: string) => void
  /** Varios de una (un día en todas las canchas). Si no vienen, de a uno. */
  onBloqueos?: (bs: Bloqueo[]) => void
  onQuitarBloqueos?: (ids: string[]) => void
  onIr: (vista: Vista) => void
}

/** Varios bloqueos iguales (el torneo que cierra las cuatro canchas, el feriado de los dos salones) se muestran como uno solo, con el nombre de lo que cierran ya armado. */
interface Grupo { clave: string; ids: string[]; que: string; desde: string; hasta: string; motivo: string; origen: Bloqueo['origen'] }

const CSS = `
  /* Cada fecha cerrada, como la hoja del calendario con la cinta cruzada. */
  .blo { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; } @media (min-width: 900px) { .blo { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .blo li { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 4px 14px; align-items: center; padding: 14px; border-radius: 18px; background: var(--color-bg); font-size: 14.5px; line-height: 1.35; color: var(--color-body); } .dark .blo li { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .blo b { display: block; font-size: 17.5px; line-height: 1.2; color: var(--color-text); overflow-wrap: anywhere; } .blo li > :last-child:not(div) { grid-column: 2; justify-self: start; }
  .blo-hoja { position: relative; grid-row: 1 / span 2; height: 82px; border-radius: 12px; background: #FFFFFF; color: #12275A; border-top: 17px solid #C8372D; box-shadow: inset 0 0 0 1px #D8DFEC; text-align: center; font-size: 13px; line-height: 1; overflow: hidden; } .blo-hoja { isolation: isolate; } .blo-hoja strong { display: block; margin: 9px 0 3px; font-size: 27px; letter-spacing: -0.04em; }
  .blo-hoja::after { content: ''; position: absolute; left: -12px; right: -12px; top: 27px; height: 11px; background: repeating-linear-gradient(-55deg, #FFC83D 0 9px, #12275A 9px 18px); opacity: 0.5; transform: rotate(-24deg); z-index: -1; } .blo[data-paso='true'] .blo-hoja { filter: grayscale(1); opacity: 0.7; }
`
// Afuera de Bloqueos: definida adentro sería un componente nuevo en cada render y React la remontaría.
function Fila({ g, tipo, onQuitar }: { g: Grupo; tipo: TipoAlquiler; onQuitar: (ids: string[]) => void }) {
  const p = partes(g.desde)
  // En canchas y salones el fin se guarda sin incluir: "25 al 27" mostraba un día que no estaba bloqueado (textoBloqueo).
  return (
    <li>
      <div className="blo-hoja" aria-hidden><strong>{p.dia}</strong>{MESES[p.mes - 1].slice(0, 3)}</div>
      <div><b>{g.que}</b>{textoBloqueo(g.desde, g.hasta, tipo)}<br />{g.motivo}</div>
      {g.origen === 'ical' ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Link2 size={15} aria-hidden /> Vino de otro calendario</span> : <BotonConfirmar pregunta="¿Abrir de nuevo esas fechas?" si="Sí, abrir" onConfirmar={() => onQuitar(g.ids)}>Abrir de nuevo</BotonConfirmar>}
    </li>
  )
}

export default function Bloqueos({ negocio, reservas, onBloqueo, onQuitarBloqueo, onBloqueos, onQuitarBloqueos, onIr }: P) {
  const [abrir, setAbrir] = useState(false)
  const tipo = negocio.tipo
  const palabras = palabrasDe(negocio)
  const unidades = unidadesDe(negocio)
  const nombre = (id: string) => unidades.find(u => u.id === id)?.nombre ?? id
  const crudos: (Omit<Grupo, 'que'> & { unidades: string[] })[] = []
  // Lo alquilado por mes no es un bloqueo para quitar: se termina en su módulo.
  for (const b of negocio.bloqueos.filter(x => !x.inquilino)) {
    const clave = `${b.desde}|${b.hasta}|${b.motivo}|${b.origen}|${b.calendarioId ?? ''}`
    const g = crudos.find(x => x.clave === clave)
    if (g) { g.ids.push(b.id); g.unidades.push(nombre(b.unidadId)) } else crudos.push({ clave, ids: [b.id], unidades: [nombre(b.unidadId)], desde: b.desde, hasta: b.hasta, motivo: b.motivo, origen: b.origen })
  }
  const grupos: Grupo[] = crudos.map(g => ({ ...g, que: g.unidades.length === unidades.length && unidades.length > 1 ? capital(todasLasUnidades(palabras)) : g.unidades.join(', ') }))
  const proximos = grupos.filter(g => g.hasta > HOY).sort((a, b) => a.desde.localeCompare(b.desde))
  const pasados = grupos.filter(g => g.hasta <= HOY).sort((a, b) => b.desde.localeCompare(a.desde))
  const deDias = tipo !== 'estadia'
  const quitar = (ids: string[]) => (onQuitarBloqueos ? onQuitarBloqueos(ids) : ids.forEach(id => onQuitarBloqueo(id)))
  const [viejos, setViejos] = useState(false)
  return (
    <PaginaForm titulo={deDias ? 'Días bloqueados' : 'Bloqueos'} conclusion={proximos.length ? `${proximos[0].desde <= HOY ? 'Cerrado ahora' : 'Lo próximo cerrado'}: ${textoBloqueo(proximos[0].desde, proximos[0].hasta, tipo)}` : 'No tenés nada cerrado'}
      bajada={proximos.length ? undefined : tipo === 'cancha' ? 'Un arreglo, un torneo, un feriado: cerrá el día y nadie lo reserva.' : tipo === 'bloque' ? 'Un feriado, un evento tuyo, un arreglo: cerrá el día y nadie lo reserva.' : 'Un arreglo, uso propio o lo que alquilaste por otro lado: cerrá las fechas y nadie las reserva.'}>
      <style>{CSS}</style>
      <button type="button" className="rv-btn rv-btn--primario res-grande" style={{ marginBottom: 16 }} onClick={() => setAbrir(true)}><Ban size={19} aria-hidden /> {deDias ? 'Cerrar un día' : 'Cerrar fechas'}</button>
      {proximos.length > 0 && <ul className="blo">{proximos.map(g => <Fila key={g.clave} g={g} tipo={tipo} onQuitar={quitar} />)}</ul>}
      {pasados.length > 0 && <section aria-label="Pasados">{viejos ? <><h2>Ya pasaron</h2><ul className="blo" data-paso="true">{pasados.map(g => <Fila key={g.clave} g={g} tipo={tipo} onQuitar={quitar} />)}</ul></> : <button type="button" className="rv-btn" style={{ marginTop: 16 }} onClick={() => setViejos(true)}>Ver {pasados.length === 1 ? 'el que pasó' : `los ${pasados.length} que pasaron`}</button>}</section>}
      {negocio.calendariosExternos.length > 0 && <button type="button" className="rv-btn" style={{ marginTop: 16 }} onClick={() => onIr('calendarios')}>Los de otro calendario se sacan desde ahí <ArrowRight size={17} aria-hidden /></button>}
      {abrir && (deDias
        ? <BloquearDia negocio={negocio} reservas={reservas} onCerrar={() => setAbrir(false)} onBloqueos={bs => { if (onBloqueos) onBloqueos(bs); else bs.forEach(b => onBloqueo(b)); setAbrir(false) }} />
        : <BloquearFechas negocio={negocio} reservas={reservas} onCerrar={() => setAbrir(false)} onBloqueos={bs => { if (onBloqueos) onBloqueos(bs); else bs.forEach(b => onBloqueo(b)); setAbrir(false) }} />)}
    </PaginaForm>
  )
}
