// Alquilarle a alguien por mes, todos los meses: cuál, desde cuándo, hasta
// cuándo (o sin fin), para quién y cuánto. Crea el contrato del módulo
// Alquileres por mes, que lleva los cobros de cada mes; lo demás (garante,
// aumentos, expensas) se completa ahí. Mientras dure, esas fechas no se venden.
import { useContext, useState } from 'react'
import { Check } from 'lucide-react'
import { fechaCorta, sumarMeses, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { chocaRango } from '@/lib/reservas/estadia'
import { CalendarioDia } from '@/design-system/reservas/Calendario'
import { Modal } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, rangosOcupados, type Cliente, type NegocioAlquiler, type Propiedad, type Reserva } from '../datos'
import { ocupaElContrato } from '../datos/contratos'
import { CampoNumero } from './configuracion/comun'
import { BotonFinal, ElegirLlaves, ElegirPersona, Facil, Hecho } from './facil'
import { Llavero } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'
import { AccesosDeReserva } from './modulos/accesos'

const PLAZOS = [{ id: 0, label: 'Sin fin' }, { id: 1, label: '1 mes' }, { id: 3, label: '3 meses' }, { id: 6, label: '6 meses' }, { id: 12, label: '1 año' }, { id: 24, label: '2 años' }]
const DIAS_DE_PAGO = [1, 5, 10, 15]

/** Qué se cruza con un alquiler que empieza ese día y dura esos meses (0 = sin fin), o null. */
export function choqueDelMes(n: NegocioAlquiler, reservas: Reserva[], unidadId: string, inicio: ISO, meses: number) {
  const r = ocupaElContrato({ inicio, ...(meses ? { fin: sumarMeses(inicio, meses) } : {}) }, HOY)!
  return chocaRango(r.desde, r.hasta, rangosOcupados(n, reservas, unidadId))
}

export function NuevoPorMes({ negocio, reservas, clientes, pre, onCerrar }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; pre: Partial<Reserva>; onCerrar: () => void }) {
  const { crearContrato } = useContext(AccesosDeReserva)
  const [unidadId, setUnidadId] = useState(pre.unidadId ?? (negocio.propiedades.length === 1 ? negocio.propiedades[0].id : ''))
  const [inicio, setInicio] = useState<ISO>(pre.entrada && pre.entrada >= HOY ? pre.entrada : HOY)
  const [mes, setMes] = useState<ISO>(inicio)
  const [verDia, setVerDia] = useState(false)
  const [meses, setMeses] = useState(pre.meses ?? 0)
  const [persona, setPersona] = useState<Cliente | null>(null)
  const p = negocio.propiedades.find(x => x.id === unidadId)
  const [precio, setPrecio] = useState(p?.mensual?.precioMes ?? 0)
  const [deposito, setDeposito] = useState(p?.mensual?.deposito ?? 0)
  const [diaPago, setDiaPago] = useState(10)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const fin = meses ? sumarMeses(inicio, meses) : undefined
  const choque = p ? choqueDelMes(negocio, reservas, p.id, inicio, meses) : null
  const deQuien = choque?.tipo === 'reserva' ? clientePorId(reservas.find(r => r.id === choque.id)?.clienteId ?? '', clientes)?.nombre : undefined
  const falta = !p ? 'Elegí cuál' : choque ? 'Cambiá las fechas' : !persona ? 'Falta para quién' : precio <= 0 ? 'Escribí el precio' : null
  const elegir = (x: Propiedad) => { setUnidadId(x.id); if (x.mensual) { setPrecio(x.mensual.precioMes); setDeposito(x.mensual.deposito) } }
  const guardar = async () => {
    if (falta || !p || !persona || !crearContrato) return
    setError(''); setGuardando(true)
    const motivo = await crearContrato(p.id, {
      inquilino: persona.nombre, telefono: persona.telefono, ...(persona.email ? { email: persona.email } : {}), inicio, ...(fin ? { fin } : {}), diaPago,
      precios: [{ desde: inicio.slice(0, 7), monto: precio }], cadaMeses: 0, indice: 'A convenir', deposito, pagos: [],
    })
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo="Alquilar por mes" bajada="Todos los meses, a la misma persona." onCerrar={onCerrar} ancho={520} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span>}
      <BotonFinal disabled={guardando || !!falta} aria-busy={guardando} onClick={() => void guardar()}><Check size={19} aria-hidden /> {guardando ? 'Guardando…' : falta ?? `Alquilar por ${pesos(precio)} al mes`}</BotonFinal>
    </>}>
      <Facil>
        {p ? (negocio.propiedades.length > 1 ? <Hecho dibujo={<Llavero i={negocio.propiedades.indexOf(p)} sigla={siglaDeUnidad(p.nombre)} size={38} />} onCambiar={() => setUnidadId('')}>{p.nombre}</Hecho> : null)
          : <ElegirLlaves titulo="¿Cuál?" propiedades={negocio.propiedades.map((x, i) => ({ p: x, i }))} elegidas={[]} onTocar={id => elegir(negocio.propiedades.find(x => x.id === id)!)} />}
        {verDia ? <div><h3>¿Desde cuándo?</h3><CalendarioDia mes={mes} onMes={setMes} hoy={HOY} elegido={inicio} minMes={HOY} onElegir={f => { setInicio(f); setVerDia(false) }} estadoDe={f => ({ deshabilitado: f < HOY })} /></div>
          : <Hecho onCambiar={() => { setMes(inicio); setVerDia(true) }}>Desde el {fechaCorta(inicio)}<small>{fin ? `hasta el ${fechaCorta(fin)}` : 'sin fecha de fin'}</small></Hecho>}
        <div role="group" aria-label="Cuánto tiempo">
          <h4>¿Por cuánto tiempo?</h4>
          <div className="aln-medios" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>{PLAZOS.map(x => <button key={x.id} type="button" className="aln-medio" aria-pressed={meses === x.id} onClick={() => setMeses(x.id)}>{x.label}</button>)}</div>
        </div>
        {choque && <p className="rv-error" role="alert" style={{ margin: 0, fontSize: 14.5 }}>{choque.tipo === 'reserva' ? `Ya está reservada${deQuien ? ` por ${deQuien}` : ''}` : 'Ya está ocupada'} desde el {fechaCorta(choque.entrada)}. {choque.entrada > inicio ? 'Elegí menos tiempo, o movela primero.' : 'Elegí otra fecha.'}</p>}
        {persona ? <Hecho onCambiar={() => setPersona(null)}>{persona.nombre}{persona.telefono && <small>{persona.telefono}</small>}</Hecho> : <div><h3>¿Para quién?</h3><ElegirPersona clientes={clientes} reservas={reservas} onElegir={setPersona} /></div>}
        {persona && <>
          <h3 style={{ marginBottom: 0 }}>¿Cuánto por mes?</h3>
          <CampoNumero label="Precio por mes" plata valor={precio} onValor={setPrecio} />
          <div role="group" aria-label="Qué día paga"><h4>¿Hasta qué día paga?</h4><div className="aln-medios" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>{DIAS_DE_PAGO.map(d => <button key={d} type="button" className="aln-medio" aria-pressed={diaPago === d} onClick={() => setDiaPago(d)}>El {d}</button>)}</div></div>
          <CampoNumero label="Depósito (si deja)" plata valor={deposito} onValor={setDeposito} ayuda="Se devuelve: no cuenta como ingreso." />
        </>}
      </Facil>
    </Modal>
  )
}
