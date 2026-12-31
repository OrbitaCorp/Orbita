// Lo que alguien pidió con el QR del mostrador (o desde el sitio) y espera al negocio: confirmar que es quien dice,
// darle un premio, atender a quien vino sin turno o anotar el pago de una membresía. Escanear no hace nada por sí solo:
// pasa cuando se acepta acá. El número es el mismo que la persona ve en su celular.
//
// Vive arriba del Resumen y de la Agenda, y solo aparece si hay alguien esperando. Se pregunta cada 20 segundos con el
// panel a la vista, y solo si el negocio tiene prendido el QR o las membresías.
import { useCallback, useEffect, useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import type { PedidoMostrador } from '@/lib/reservasApi/turnos'
import { horaTxt, pesos, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import { diaCorto, type PlanMembresia } from '../datos/membresias'
import { puntosTxt } from '../datos/puntos'
import type { ServicioPanel } from '../datos/agenda'
import type { EscrituraAvanzado } from '../datos/origen'
import { Selector } from './configuracion/ui'
import { PagoMembresia } from './PagoMembresia'

const CADA_MS = 20_000

/**
 * Los pedidos que esperan. `mirar` en falso (la demo, sin Avanzado, quien no puede dar turnos): no pregunta nada.
 * `enAvanzado`: al salir de esas pantallas se vuelve a leer si el QR y las membresías están prendidos.
 */
export function usePedidosMostrador(avanzado: EscrituraAvanzado | undefined, mirar: boolean, enAvanzado: boolean) {
  const [pedidos, setPedidos] = useState<PedidoMostrador[]>([])
  const [planes, setPlanes] = useState<PlanMembresia[]>([])
  const [prendido, setPrendido] = useState(false)
  const [vuelta, setVuelta] = useState(0)
  const releer = useCallback(() => setVuelta(n => n + 1), [])

  useEffect(() => {
    if (!avanzado || !mirar || enAvanzado) return
    let vivo = true
    avanzado.leer().then(c => {
      if (!vivo) return
      setPrendido(c.mostrador.activa || c.membresias.activa)
      setPlanes(c.membresias.activa ? c.membresias.planes : [])
    }, () => { /* sin configuración: el panel se usa igual, sin esta tarjeta */ })
    return () => { vivo = false }
  }, [avanzado, mirar, enAvanzado])

  const activo = !!avanzado && mirar && prendido
  useEffect(() => {
    if (!avanzado || !activo) return
    let vivo = true
    const ver = () => {
      if (document.visibilityState !== 'visible') return
      avanzado.pedidos().then(l => { if (vivo) setPedidos(l) }, () => { /* sin conexión: se vuelve a preguntar */ })
    }
    ver()
    const x = window.setInterval(ver, CADA_MS)
    document.addEventListener('visibilitychange', ver)
    return () => { vivo = false; window.clearInterval(x); document.removeEventListener('visibilitychange', ver) }
  }, [avanzado, activo, vuelta])

  const sacar = useCallback((id: string) => setPedidos(l => l.filter(p => p.id !== id)), [])
  return { pedidos: activo ? pedidos : [], planes, releer, sacar }
}

/** Qué quiere, en una frase corta. También para la campanita. */
export function quePide(p: Pick<PedidoMostrador, 'tipo' | 'datos' | 'turnoDeHoy'>): string {
  if (p.tipo === 'CANJE') return `Quiere canjear ${p.datos.premio ?? 'un premio'}${p.datos.puntos ? `, ${puntosTxt(p.datos.puntos)}` : ''}`
  if (p.tipo === 'MEMBRESIA') return p.datos.pagoMp ? `Pagó ${p.datos.plan ?? 'su membresía'} con Mercado Pago: falta activarla` : `Quiere la membresía ${p.datos.plan ?? ''}`.trim()
  if (p.tipo === 'LLEGADA') return p.turnoDeHoy ? `Llegó. Tiene turno a las ${horaTxt(p.turnoDeHoy.hora)}` : `Vino sin turno${p.datos.servicio ? `: ${p.datos.servicio}` : ''}`
  return 'Quiere entrar a ver lo suyo'
}

/** A qué hora lo pidió, con el día si no fue hoy. */
export function cuandoPidio(iso: string, hoy = new Date()): string {
  const f = new Date(iso)
  const hora = horaTxt(f.getHours() * 60 + f.getMinutes())
  if (f.toDateString() === hoy.toDateString()) return hora
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${diaCorto(`${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`, hoy)}, ${hora}`
}

const CSS = `
  .tu-ped { margin-bottom: 18px; }
  .tu-ped h2 { margin: 0 0 10px; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tu-ped-lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .tu-ped-fila { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 18px; padding: 14px 16px; border-radius: var(--rv-r); background: var(--color-surface); animation: tuPed 220ms ease both; }
  @keyframes tuPed { from { opacity: 0; transform: translateY(6px); } }
  .tu-ped-num { flex-shrink: 0; min-width: 62px; font-size: 22px; font-weight: 600; letter-spacing: 0.02em; color: var(--color-text); }
  .tu-ped-quien { flex: 1 1 220px; min-width: 0; }
  .tu-ped-quien b { display: block; font-size: 15px; font-weight: 600; color: var(--color-text); overflow-wrap: anywhere; }
  .tu-ped-quien span { display: block; margin-top: 2px; font-size: 13.5px; line-height: 1.45; color: var(--color-body); overflow-wrap: anywhere; }
  .tu-ped-acc { display: flex; flex-wrap: wrap; gap: 8px; }
  .tu-ped-acc .rv-btn { min-height: 44px; }
  /* Al costado de la agenda no hay lugar para tres columnas: el número y el nombre, y abajo los botones. */
  .tu-ag-lado .tu-ped { margin: 0; padding: 14px 16px; }
  .tu-ag-lado .tu-ped-fila { background: color-mix(in srgb, var(--color-text) 5%, transparent); }
  @media (max-width: 768px) { .tu-ped-quien { flex-basis: 180px; } .tu-ped-acc { flex: 1 1 100%; } .tu-ped-acc .rv-btn { flex: 1; } }
  @media (prefers-reduced-motion: reduce) { .tu-ped-fila { animation: none; } }
`

interface Props {
  rubro: RubroTurnos
  pedidos: PedidoMostrador[]
  planes: PlanMembresia[]
  avanzado: EscrituraAvanzado
  /** Las agendas y los servicios con los que quien mira puede dar un turno. */
  recursos: Recurso[]
  servicios: ServicioPanel[]
  verContacto: boolean
  /** Ya se respondió: sale de la lista. */
  onListo: (id: string) => void
  /** No se pudo, o alguien respondió antes: se vuelve a traer la lista. */
  onReleer: () => void
  onAtendido: () => void
  onDarTurno: (p: PedidoMostrador) => void
  onVerTurno: (turnoId: string) => void
  avisar: (titulo: string, detalle?: string) => void
}

export default function PedidosMostrador({ rubro, pedidos, planes, avanzado, recursos, servicios, verContacto, onListo, onReleer, onAtendido, onDarTurno, onVerTurno, avisar }: Props) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [cobrando, setCobrando] = useState<PedidoMostrador | null>(null)
  const [atendiendo, setAtendiendo] = useState<PedidoMostrador | null>(null)

  const responder = async (p: PedidoMostrador, que: 'aceptar' | 'rechazar', dicho: [string, string?]) => {
    setOcupado(p.id)
    try {
      await avanzado.responderPedido(p.id, que)
      onListo(p.id)
      avisar(...dicho)
    } catch (e) {
      avisar('No se pudo', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
      onReleer()
    } finally {
      setOcupado(null)
    }
  }
  const verTurno = async (p: PedidoMostrador, turnoId: string) => { await responder(p, 'aceptar', [`${p.nombre} ya llegó`]); onVerTurno(turnoId) }

  const boton = (p: PedidoMostrador, texto: string, hacer: () => void, principal = false) => (
    <button type="button" className={`rv-btn rv-btn--sm${principal ? ' rv-btn--primario' : ''}`} disabled={ocupado === p.id} onClick={hacer} aria-label={`${texto}: ${p.nombre}`}>{texto}</button>
  )
  const acciones = (p: PedidoMostrador) => {
    if (p.tipo === 'ENTRAR') return <>{boton(p, 'No es', () => void responder(p, 'rechazar', ['Listo', 'No puede entrar con esos datos.']))}{boton(p, 'Sí, es', () => void responder(p, 'aceptar', [`${p.nombre} ya puede ver lo suyo`]), true)}</>
    if (p.tipo === 'CANJE') return <>{boton(p, 'Rechazar', () => void responder(p, 'rechazar', ['Premio rechazado', 'Sus puntos quedan como estaban.']))}{boton(p, 'Entregar', () => void responder(p, 'aceptar', ['Premio entregado', `Le descontamos los puntos a ${p.nombre}.`]), true)}</>
    if (p.tipo === 'MEMBRESIA') return <>{!p.datos.pagoMp && boton(p, 'Descartar', () => void responder(p, 'rechazar', ['Pedido descartado']))}{boton(p, p.datos.pagoMp ? 'Activarla' : 'Anotar el pago', () => setCobrando(p), true)}</>
    const suyo = p.turnoDeHoy
    if (suyo) return boton(p, 'Ver su turno', () => void verTurno(p, suyo.id), true)
    return <>
      {boton(p, 'Ahora no', () => void responder(p, 'rechazar', ['Listo', `Le avisamos a ${p.nombre} que ahora no se puede.`]))}
      {boton(p, 'Darle un turno', () => onDarTurno(p))}
      {boton(p, 'Ya lo atendí', () => setAtendiendo(p), true)}
    </>
  }

  return (
    <section className="tu-ped" aria-labelledby="tu-ped-t">
      <style>{CSS}</style>
      <h2 id="tu-ped-t">Esperan tu respuesta</h2>
      <ul className="tu-ped-lista">
        {pedidos.map(p => (
          <li key={p.id} className="tu-ped-fila">
            <span className="tu-ped-num rv-num" aria-label={`Número ${p.numero.split('').join(' ')}`}>{p.numero}</span>
            <div className="tu-ped-quien">
              <b>{p.nombre}</b>
              <span>{quePide(p)}. {cuandoPidio(p.en)}</span>
              {(p.tipo === 'ENTRAR' || p.tipo === 'CANJE') && <span>Fijate que sea el número de su celular{p.tipo === 'ENTRAR' ? (p.cliente ? `. Entra como ${p.cliente.nombre}` : '. Todavía no está en tu lista: se agrega') : ''}.</span>}
              {p.tipo === 'MEMBRESIA' && verContacto && p.telefono && <span className="rv-num">{p.telefono}</span>}
            </div>
            <div className="tu-ped-acc">{acciones(p)}</div>
          </li>
        ))}
      </ul>

      {cobrando && (
        <PagoMembresia nombre={cobrando.nombre} planes={planes} planId={cobrando.datos.planId}
          medio={cobrando.datos.pagoMp ? 'mercadopago' : undefined} monto={cobrando.datos.pagoMp}
          bajada={cobrando.datos.pagoMp ? `Mercado Pago cobró ${pesos(cobrando.datos.pagoMp)}. Al guardarlo queda activa.` : 'Al anotar el pago queda activa y le avisamos.'}
          pagar={d => avanzado.pagarMembresia({ pedidoId: cobrando.id, ...d })}
          onCerrar={() => { setCobrando(null); onReleer() }} onListo={(_, texto) => { onListo(cobrando.id); setCobrando(null); avisar('Membresía activa', texto) }} />
      )}
      {atendiendo && (
        <YaAtendido rubro={rubro} pedido={atendiendo} recursos={recursos} servicios={servicios}
          guardar={d => avanzado.atendido(atendiendo.id, d)} onCerrar={() => setAtendiendo(null)}
          onListo={() => { onListo(atendiendo.id); setAtendiendo(null); onAtendido(); avisar('Quedó anotado', `La visita de ${atendiendo.nombre} ya está en la agenda.`) }} />
      )}
    </section>
  )
}

/** Vino sin turno y ya se lo atendió: qué se hizo y con quién, para que quede en la agenda y en las ganancias. */
function YaAtendido({ rubro, pedido, recursos, servicios, guardar, onCerrar, onListo }: {
  rubro: RubroTurnos; pedido: PedidoMostrador; recursos: Recurso[]; servicios: ServicioPanel[]
  guardar: (d: { recursoId: string; servicioId: string }) => Promise<unknown>; onCerrar: () => void; onListo: () => void
}) {
  const [servicioId, setServicioId] = useState(() => (servicios.find(s => s.id === pedido.datos.servicioId) ?? servicios[0])?.id ?? '')
  const [recursoId, setRecursoId] = useState(recursos[0]?.id ?? '')
  const [haciendo, setHaciendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const enviar = async () => {
    if (haciendo || !servicioId || !recursoId) return
    setHaciendo(true); setError(null)
    try { await guardar({ recursoId, servicioId }); onListo() } catch (e) { setError(e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.'); setHaciendo(false) }
  }
  return (
    <Modal encima ancho={460} titulo={`¿Qué se hizo ${pedido.nombre}?`} bajada="Queda en la agenda como un turno atendido." onCerrar={onCerrar} onEnviar={() => void enviar()}
      pie={<>
        <button type="button" className="rv-btn" onClick={onCerrar}>Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario" disabled={haciendo || !servicioId || !recursoId}>{haciendo ? 'Guardando…' : 'Guardar'}</button>
      </>}>
      <Selector label="Servicio" valor={servicioId} opciones={servicios.map(s => ({ id: s.id, label: s.precio ? `${s.nombre} · ${pesos(s.precio)}` : s.nombre }))} onChange={setServicioId} />
      {recursos.length > 1 && <Selector label={rubro.modo === 'profesional' ? 'Quién lo atendió' : 'Dónde'} valor={recursoId} opciones={recursos.map(r => ({ id: r.id, label: r.nombre }))} onChange={setRecursoId} />}
      {error && <p role="alert" style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--color-error)' }}>{error}</p>}
    </Modal>
  )
}
