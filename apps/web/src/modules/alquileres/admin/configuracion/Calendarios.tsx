// Calendarios externos (.ics). No hay sincronización con Airbnb, Booking ni
// Google: eso necesita las APIs de cada uno y un backend. Lo que sí: exportar
// el calendario de cada unidad como .ics (real, se genera acá) e importar la
// URL .ics de un calendario externo (simulado: no hace ningún fetch, usa un
// calendario de ejemplo). Lo importado bloquea de verdad: en los tres modos,
// ese día no se puede reservar.
import { useState } from 'react'
import { Download, Trash2, Upload } from 'lucide-react'
import { fechaCorta, rangoTxt, sumarDias } from '@/lib/reservas/fechas'
import { descargarICS, generarICS, leerICS, type EventoICS } from '@/lib/reservas/ics'
import { EtiquetaDemo, Campo, Seccion } from '@/design-system/reservas/piezas'
import { HOY, cuenta, unidadesDe, type Bloqueo, type CalendarioExterno, type NegocioAlquiler, type Reserva } from '../../datos'
import { deCalendario } from '../../datos/negocio'
import { Llaves } from './frase'
import { PaginaForm, idNuevo } from './comun'
import { BotonConfirmar } from '../piezas'

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  onCalendario: (c: CalendarioExterno, bloqueos: Bloqueo[]) => void
  onQuitarCalendario: (id: string) => void
}

const ICS_EJEMPLO = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ejemplo//Calendario externo//ES',
  `BEGIN:VEVENT\r\nUID:ext-1@ejemplo\r\nDTSTART;VALUE=DATE:${sumarDias(HOY, 9).replace(/-/g, '')}\r\nDTEND;VALUE=DATE:${sumarDias(HOY, 12).replace(/-/g, '')}\r\nSUMMARY:Reservado\r\nEND:VEVENT`,
  `BEGIN:VEVENT\r\nUID:ext-2@ejemplo\r\nDTSTART;VALUE=DATE:${sumarDias(HOY, 20).replace(/-/g, '')}\r\nDTEND;VALUE=DATE:${sumarDias(HOY, 22).replace(/-/g, '')}\r\nSUMMARY:No disponible\r\nEND:VEVENT`,
  'END:VCALENDAR',
].join('\r\n')

/** "Cabaña Arrayán" → "cabana-arrayan.ics": sin tildes ni espacios, que algunos sistemas no aceptan. */
const nombreArchivo = (s: string) => `${s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'calendario'}.ics`

export default function Calendarios({ negocio, reservas, onCalendario, onQuitarCalendario }: P) {
  const unidades = unidadesDe(negocio)
  const [unidadId, setUnidadId] = useState(unidades[0]?.id ?? '')
  const [url, setUrl] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  const exportar = (id: string) => {
    const u = unidades.find(x => x.id === id)
    const suyas = reservas.filter(r => r.unidadId === id && r.estado !== 'cancelada')
    const eventos: EventoICS[] = suyas.map(r => r.entrada && r.salida
      ? { uid: `${r.id}@orbita`, titulo: 'Reservado', fecha: r.entrada, hasta: r.salida }
      : { uid: `${r.id}@orbita`, titulo: r.evento ? `Evento: ${r.evento.agasajado}` : 'Reservado', inicio: { fecha: r.fecha ?? HOY, minuto: r.inicio ?? 0 }, fin: { fecha: r.fecha ?? HOY, minuto: r.fin ?? 0 } })
    // Lo que bloqueó el dueño sale como "No disponible", así el otro sistema tampoco lo vende. Lo que vino de un calendario externo no se reexporta.
    const propios: EventoICS[] = negocio.bloqueos.filter(b => b.unidadId === id && b.origen === 'dueno').map(b => ({ uid: `${b.id}@orbita`, titulo: 'No disponible', fecha: b.desde, hasta: b.hasta }))
    descargarICS(generarICS([...eventos, ...propios], { nombre: `${u?.nombre ?? negocio.nombre} · ${negocio.nombre}` }), nombreArchivo(u?.nombre ?? negocio.nombre))
  }
  const importar = () => {
    // Airbnb y Google dan una URL que termina en .ics; la de Booking termina en ical.html?t=…: valen las dos.
    const u = url.trim()
    if (!/^https?:\/\/\S+$/i.test(u) || !/\.ics\b|ical/i.test(u)) { setError('Pegá la URL del calendario (.ics o iCal) que te dan Airbnb, Booking o Google.'); return }
    setError('')
    const id = idNuevo('ce')
    // Un evento con hora ocupa su día entero: el bloqueo es de días.
    const bloqueos: Bloqueo[] = leerICS(ICS_EJEMPLO).map((e, i) => ({ id: `${id}-${i}`, unidadId, desde: e.desde, hasta: e.hasta > e.desde ? e.hasta : sumarDias(e.desde, 1), motivo: `${nombre.trim() || 'Calendario externo'}: ${e.titulo}`, origen: 'ical', calendarioId: id }))
    onCalendario({ id, unidadId, nombre: nombre.trim() || 'Calendario externo', url: url.trim(), ultimaSync: HOY }, bloqueos)
    setUrl(''); setNombre('')
  }
  const conectados = negocio.calendariosExternos.length
  const sueltas = unidades.filter(u => !negocio.calendariosExternos.some(c => c.unidadId === u.id))
  return (
    <PaginaForm titulo="Calendarios (.ics)" conclusion={!conectados ? 'Todavía no conectaste otro calendario' : sueltas.length ? `Falta conectar ${sueltas.length < 3 ? sueltas.map(u => u.nombre).join(' y ') : `${sueltas.length} de ${unidades.length}`}` : 'Todo conectado con otro calendario'} bajada="Lo que te reservan en Airbnb, Booking o Google se cierra acá.">
      <div className="rv-pila">
        {conectados > 0 && <ul className="res-lista">{negocio.calendariosExternos.map(c => {
          const suyos = negocio.bloqueos.filter(b => b.origen === 'ical' && deCalendario(b, c.id)), vienen = suyos.filter(b => b.hasta > HOY)
          return (
            <li key={c.id} style={{ padding: '15px 16px' }}>
              <b style={{ display: 'block', fontSize: 17.5, lineHeight: 1.25, color: 'var(--color-text)' }}>{c.nombre.includes(unidades.find(u => u.id === c.unidadId)?.nombre ?? '—') ? c.nombre : `${c.nombre} → ${unidades.find(u => u.id === c.unidadId)?.nombre ?? ''}`}</b>
              <span style={{ fontSize: 14.5, color: 'var(--color-body)' }}>Al día desde el {fechaCorta(c.ultimaSync)}</span>
              {vienen.length > 0
                ? <ul className="alc-bloqueos" style={{ margin: '8px 0 10px', fontSize: 15 }} aria-label={`Fechas que trae ${c.nombre}`}>{vienen.map(b => <li key={b.id}><span>{rangoTxt(b.desde, b.hasta)}</span><span>{b.motivo}</span></li>)}</ul>
                : <p className="rv-ayuda" style={{ margin: '8px 0 10px' }}>No trae fechas cerradas por delante.</p>}
              <BotonConfirmar pregunta={suyos.length ? `¿Sacarlo? ${suyos.length === 1 ? 'Se abre 1 fecha' : `Se abren ${suyos.length} fechas`}.` : '¿Sacarlo?'} onConfirmar={() => onQuitarCalendario(c.id)}><Trash2 size={16} aria-hidden /> Sacar</BotonConfirmar>
            </li>
          )
        })}</ul>}
        <Seccion titulo="Traer uno de afuera" acciones={<EtiquetaDemo />}>
          <div className="rv-pila">
            {unidades.length > 1 && <Llaves unidades={unidades} valor={unidadId} onChange={setUnidadId} label="Para cuál" />}
            <Campo label="El enlace del calendario" value={url} onChange={setUrl} placeholder="https://www.airbnb.com/calendar/ical/…ics" error={error || undefined} ayuda="Te lo dan Airbnb, Booking o Google. En la demo se cargan dos fechas de ejemplo." inputMode="text" />
            <Campo label="Cómo le decimos" value={nombre} onChange={setNombre} placeholder="Airbnb" />
            <button type="button" className="rv-btn rv-btn--primario res-grande" onClick={importar}><Upload size={18} aria-hidden /> Conectar</button>
          </div>
        </Seccion>
        <Seccion titulo="Bajar una copia" bajada="Es la agenda de hoy, para tenerla en Google Calendar. No se actualiza sola: no alcanza para evitar que te reserven dos veces.">
          <div className="rv-lista">
            {unidades.map(u => (
              <div key={u.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                <span className="rv-item-cuerpo" style={{ minWidth: 140 }}><span className="rv-item-titulo" style={{ whiteSpace: 'normal' }}>{u.nombre}</span><span className="rv-item-sub">{cuenta(reservas.filter(r => r.unidadId === u.id && r.estado !== 'cancelada').length, 'reserva', 'reservas')}</span></span>
                <button type="button" className="rv-btn" onClick={() => exportar(u.id)} aria-label={`Bajar el calendario de ${u.nombre}`}><Download size={17} aria-hidden /> Bajar</button>
              </div>
            ))}
          </div>
        </Seccion>
      </div>
    </PaginaForm>
  )
}
