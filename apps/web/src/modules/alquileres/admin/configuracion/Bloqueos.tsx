// Días bloqueados (canchas y salones) o Bloqueos (alojamiento): todo lo que el
// dueño cerró y lo que trajo un calendario externo, en una lista: los que
// vienen y los que ya pasaron. Desde acá se agregan (el mismo modal que usa la
// agenda) y se quitan los propios; los de un calendario externo se quitan
// desconectando el calendario en Calendarios (.ics).
import { useState } from 'react'
import { ArrowRight, Ban, Link2, Trash2 } from 'lucide-react'
import { textoBloqueo } from '../../datos/textos'
import { BotonConfirmar } from '../piezas'
import { Chip, Nota, Seccion, Vacio } from '@/design-system/reservas/piezas'
import { HOY, TIPOS, capital, cuenta, palabrasDe, todasLasUnidades, unidadesDe, type Bloqueo, type NegocioAlquiler, type Reserva, type TipoAlquiler } from '../../datos'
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

// Afuera de Bloqueos: definida adentro sería un componente nuevo en cada render y React la remontaría.
function Fila({ g, tipo, onQuitar }: { g: Grupo; tipo: TipoAlquiler; onQuitar: (ids: string[]) => void }) {
  // En canchas y salones el fin se guarda sin incluir: "25 al 27" mostraba un día que no estaba bloqueado (textoBloqueo).
  return (
    <div className="rv-item" style={{ flexWrap: 'wrap' }}>
      <span className="rv-num" style={{ flex: '0 0 auto', minWidth: 150, fontSize: 13.5, color: 'var(--color-text)' }}>{textoBloqueo(g.desde, g.hasta, tipo)}</span>
      <span className="rv-item-cuerpo"><span className="rv-item-titulo" style={{ whiteSpace: 'normal' }}>{g.que}</span><span className="rv-item-sub">{g.motivo}</span></span>
      {g.origen === 'ical' ? <Chip tono="gris"><Link2 size={12} aria-hidden /> Calendario externo</Chip> : <BotonConfirmar pregunta="¿Quitar el bloqueo?" onConfirmar={() => onQuitar(g.ids)}><Trash2 size={15} aria-hidden /> Quitar</BotonConfirmar>}
    </div>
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
  return (
    <PaginaForm rotulo={TIPOS[tipo].label} titulo={deDias ? 'Días bloqueados' : 'Bloqueos'}
      bajada={tipo === 'cancha' ? `Mantenimiento, torneos, feriados: los días en que ${palabras.genero === 'm' ? 'un' : 'una'} ${palabras.unidad} (o ${todasLasUnidades(palabras)}) no se puede reservar.` : tipo === 'bloque' ? `Feriados, eventos propios, arreglos: los días en que nadie puede reservar ${negocio.salones.length > 1 ? `un ${palabras.unidad} o ${todasLasUnidades(palabras)}` : `el ${palabras.unidad}`}.` : 'Mantenimiento, uso propio o lo que se alquiló por otro lado: las fechas que no se pueden reservar.'}
      acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbrir(true)}><Ban size={15} aria-hidden /> {deDias ? 'Bloquear un día' : 'Bloquear fechas'}</button>}>
      <div className="rv-pila">
        <Seccion titulo="Próximos" bajada={proximos.length ? `${cuenta(proximos.length, 'bloqueo', 'bloqueos')} por delante.` : 'Nada bloqueado por delante.'}>
          {proximos.length ? <div className="rv-lista">{proximos.map(g => <Fila key={g.clave} g={g} tipo={tipo} onQuitar={quitar} />)}</div> : <Vacio titulo={deDias ? 'Ningún día bloqueado' : 'Ninguna fecha bloqueada'} texto="Todo lo que abre se puede reservar." />}
        </Seccion>
        {pasados.length > 0 && (
          <Seccion titulo="Pasados" bajada="Quedan como historial.">
            <div className="rv-lista">{pasados.map(g => <Fila key={g.clave} g={g} tipo={tipo} onQuitar={quitar} />)}</div>
          </Seccion>
        )}
        {negocio.calendariosExternos.length > 0 && (
          <Nota><span style={{ flex: 1, minWidth: 0 }}>Lo que trae un calendario externo se quita desconectando ese calendario.</span><button type="button" className="rv-btn rv-btn--sm" onClick={() => onIr('calendarios')}>Calendarios (.ics) <ArrowRight size={14} aria-hidden /></button></Nota>
        )}
      </div>
      {abrir && (deDias
        ? <BloquearDia negocio={negocio} reservas={reservas} onCerrar={() => setAbrir(false)} onBloqueos={bs => { if (onBloqueos) onBloqueos(bs); else bs.forEach(b => onBloqueo(b)); setAbrir(false) }} />
        : <BloquearFechas negocio={negocio} reservas={reservas} onCerrar={() => setAbrir(false)} onBloqueos={bs => { if (onBloqueos) onBloqueos(bs); else bs.forEach(b => onBloqueo(b)); setAbrir(false) }} />)}
    </PaginaForm>
  )
}
