// La primera pantalla de un alojamiento: lo que pasa hoy. Quién llega y quién
// se va (con lo que falta cobrar y un toque para escribirle), lo que hay que
// resolver y los próximos días. El calendario queda a un toque.
import { useState, type ReactNode } from 'react'
import { ArrowRight, MessageCircle, Plus } from 'lucide-react'
import { fechaLarga, fechaRelativa, hhmm, rangoTxt } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Chip, Encabezado } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, cuenta, pagadoDe, palabrasDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'
import { linkWhatsApp } from '../datos/textos'
import { momentoTxt } from '../datos/origen/mapear'
import type { Cambiar } from './CambiosReserva'
import { diaDe, ocupadasEstaNoche } from './diaDeHoy'
import { SinUnidades } from './piezas'
import { Detalle, NuevaReserva } from './Reservas'

const CSS = `
  .alh { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
  .alh-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 4px; }
  .alh-cab span { font-size: 13px; color: var(--color-muted); }
  .alh-fila { display: flex; align-items: center; gap: 8px; }
  .alh-fila > button.rv-item { flex: 1; min-width: 0; border-top: none; }
  .alh-fila .rv-item-titulo, .alh-fila .rv-item-sub { white-space: normal; }
  .alh-falta { color: var(--chip-warning-fg); font-weight: 600; }
  @media (max-width: 900px) { .alh { grid-template-columns: minmax(0, 1fr); } }
`

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  /** La reserva abierta en la ficha (viaja en ?reserva=) y cómo abrir otra o cerrar (null). */
  reservaAbierta: string | null
  onAbrirReserva: (id: string | null) => void
  onCambiar: Cambiar
  onVerCalendario: () => void
  onReservar: (r: Reserva, c: Cliente) => Promise<string | null>
  onCargar: () => void
}

export default function Hoy({ negocio, reservas, clientes, reservaAbierta, onAbrirReserva, onCambiar, onVerCalendario, onReservar, onCargar }: P) {
  const [nueva, setNueva] = useState(false)
  const palabras = palabrasDe(negocio)
  const d = diaDe(reservas, HOY)
  const cliente = (r: Reserva) => clientePorId(r.clienteId, clientes)
  const propiedad = (r: Reserva) => negocio.propiedades.find(p => p.id === r.unidadId)
  const nombreDe = (r: Reserva) => unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre
  const falta = (r: Reserva) => Math.max(0, r.total - pagadoDe(r))
  const reserva = reservaAbierta ? reservas.find(r => r.id === reservaAbierta) ?? null : null

  const fila = (r: Reserva, sub: ReactNode, o: { chip?: ReactNode; mensaje?: string; clave?: string } = {}) => {
    const c = cliente(r)
    const wa = c?.telefono ? linkWhatsApp(c.telefono, o.mensaje ?? `Hola ${c.nombre.split(' ')[0]}, te escribimos de ${negocio.nombre}.`) : null
    return (
      <div key={o.clave ?? r.id} className="alh-fila">
        <button type="button" className="rv-item" onClick={() => onAbrirReserva(r.id)}>
          <span className="rv-item-cuerpo"><span className="rv-item-titulo">{c?.nombre ?? '—'}</span><span className="rv-item-sub">{sub}</span></span>
          {o.chip}
        </button>
        {wa && <a className="rv-btn rv-btn--icono" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${c?.nombre} por WhatsApp`}><MessageCircle size={17} aria-hidden /></a>}
      </div>
    )
  }
  const caja = (titulo: string, cuantas: number, vacio: string, filas: ReactNode) => (
    <section className="rv-card rv-card--pad" aria-label={titulo}>
      <div className="alh-cab"><h2 className="rv-h2">{titulo}</h2>{cuantas > 0 && <span>{cuantas}</span>}</div>
      {cuantas ? <div className="rv-lista">{filas}</div> : <p className="rv-ayuda" style={{ margin: 0 }}>{vacio}</p>}
    </section>
  )
  const conFalta = (r: Reserva) => falta(r) > 0 && <> · <span className="alh-falta">falta cobrar {pesos(falta(r))}</span></>
  const hola = (r: Reserva) => `Hola ${(cliente(r)?.nombre ?? '').split(' ')[0]}`

  if (!negocio.propiedades.length) {
    return <div className="rv-pagina"><Encabezado rotulo={fechaLarga(HOY)} titulo="Hoy" /><SinUnidades palabras={palabras} onCargar={onCargar} /></div>
  }
  const ocupadas = ocupadasEstaNoche(negocio, reservas, HOY)
  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado rotulo={fechaLarga(HOY)} titulo="Hoy" bajada={`Esta noche hay ${ocupadas} de ${cuenta(negocio.propiedades.length, `${palabras.unidad} ocupada`, `${palabras.unidades} ocupadas`)}.`}
        acciones={<>
          <button type="button" className="rv-btn" onClick={onVerCalendario}>Ver calendario <ArrowRight size={15} aria-hidden /></button>
          <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva(true)}><Plus size={16} aria-hidden /> Nueva reserva</button>
        </>} />
      <div className="alh">
        {caja('Llegan', d.llegan.length, 'Hoy no llega nadie.', d.llegan.map(r => fila(r,
          <>{nombreDe(r)} · desde las {hhmm(propiedad(r)?.checkIn ?? 15 * 60)} · {cuenta(r.huespedes ?? 1, 'huésped', 'huéspedes')}{conFalta(r)}</>,
          { chip: d.recambios.has(r.unidadId) ? <Chip tono="aviso">Recambio</Chip> : undefined, mensaje: `${hola(r)}, te esperamos hoy en ${nombreDe(r)} desde las ${hhmm(propiedad(r)?.checkIn ?? 15 * 60)}. ¿A qué hora calculás llegar?` })))}
        {caja('Se van', d.seVan.length, 'Hoy no se va nadie.', d.seVan.map(r => fila(r,
          <>{nombreDe(r)} · hasta las {hhmm(propiedad(r)?.checkOut ?? 10 * 60)}{conFalta(r)}</>,
          { chip: d.recambios.has(r.unidadId) ? <Chip tono="aviso">Recambio</Chip> : undefined, mensaje: `${hola(r)}, gracias por elegirnos. Te recordamos que hoy la salida es hasta las ${hhmm(propiedad(r)?.checkOut ?? 10 * 60)}.` })))}
        {caja('Para resolver', d.senas.length + d.deudas.length, 'Nada pendiente: ni señas ni saldos.', <>
          {d.senas.map(r => fila(r, <>{nombreDe(r)} · {rangoTxt(r.entrada!, r.salida!)} · seña de {pesos(Math.max(0, r.sena - pagadoDe(r)))}{r.seLibera && <> · se libera el {momentoTxt(r.seLibera)}</>}</>,
            { chip: <Chip tono="aviso">Seña</Chip>, clave: `sena-${r.id}`, mensaje: `${hola(r)}, para confirmar tu reserva en ${nombreDe(r)} (${rangoTxt(r.entrada!, r.salida!)}) falta la seña de ${pesos(Math.max(0, r.sena - pagadoDe(r)))}.` }))}
          {d.deudas.map(r => fila(r, <>{nombreDe(r)} · se fue el {rangoTxt(r.salida!, r.salida!)} · quedaron {pesos(falta(r))}</>, { chip: <Chip tono="aviso">Saldo</Chip>, clave: `saldo-${r.id}` }))}
        </>)}
        {caja('Están ahora', d.estan.length, 'Nadie a mitad de su estadía.', d.estan.map(r => fila(r, <>{nombreDe(r)} · se va {fechaRelativa(r.salida!, HOY).toLowerCase()}{conFalta(r)}</>)))}
        <div style={{ gridColumn: '1 / -1' }}>
          {caja('Los próximos días', d.proximos.length, 'Sin llegadas ni salidas en los próximos seis días.', d.proximos.map(({ r, llega, fecha }) => fila(r,
            <>{nombreDe(r)} · {llega ? cuenta(r.huespedes ?? 1, 'huésped', 'huéspedes') : `hasta las ${hhmm(propiedad(r)?.checkOut ?? 10 * 60)}`}</>,
            { chip: <Chip tono={llega ? 'ok' : 'gris'}>{llega ? 'Llega' : 'Se va'} {fechaRelativa(fecha, HOY).toLowerCase()}</Chip>, clave: `${llega ? 'in' : 'out'}-${r.id}` })))}
        </div>
      </div>
      {nueva && <NuevaReserva negocio={negocio} reservas={reservas} clientes={clientes} pre={{}} onCerrar={() => setNueva(false)} onReservar={onReservar} />}
      {reserva && <Detalle negocio={negocio} reservas={reservas} reserva={reserva} cliente={cliente(reserva)} onCerrar={() => onAbrirReserva(null)} onCambiar={onCambiar} />}
    </div>
  )
}
