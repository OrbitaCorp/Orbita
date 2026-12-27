// Equipos: cuántos hay de cada uno y cuáles salen con cada reserva, para no
// prometer dos veces lo mismo. El precio es un dato: acá no se cobra.
import { useState } from 'react'
import { Check, Pencil, Plus, Trash2, Wrench } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, Modal, Nota, Seccion, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, cuenta, fechaDeReserva, type Cliente, type NegocioAlquiler, type Reserva } from '../../datos'
import { modulosPrendidos } from '../../datos/modulos'
import { deTipo, equiposLibres, type DatosDe, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { ElegirReserva, dondeYCuando, quienDe, reservasVigentes, type PropsModulo } from './comunes'

type Equipo = Registro<'equipo'>
type Uso = Registro<'uso'>

/** Los que se le pueden sumar a esa reserva: los libres a esa hora, menos los que ella ya tiene (pedidos o rotos). */
export function quedanPara(registros: Registro[], reservas: Reserva[], equipoId: string, r: Reserva): number {
  const suyos = deTipo(registros, 'uso').filter(u => u.reservaId === r.id && u.datos.equipoId === equipoId && u.estado !== 'devuelto').reduce((s, u) => s + u.datos.cantidad, 0)
  return Math.max(0, equiposLibres(registros, reservas, equipoId, r) - suyos)
}

/** Lo pedido y sin devolver, por reserva: primero la que se vino a ver, después por fecha. Las canceladas no se llevan nada. */
export function pedidosPorReserva(registros: Registro[], reservas: Reserva[], primero?: string): { reserva: Reserva; usos: Uso[] }[] {
  const usos = deTipo(registros, 'uso').filter(u => u.estado === 'pedido')
  return reservas.filter(r => r.estado !== 'cancelada' && (r.id === primero || usos.some(u => u.reservaId === r.id)))
    .map(reserva => ({ reserva, usos: usos.filter(u => u.reservaId === reserva.id) }))
    .sort((a, b) => Number(b.reserva.id === primero) - Number(a.reserva.id === primero) || fechaDeReserva(a.reserva).localeCompare(fechaDeReserva(b.reserva)) || (a.reserva.inicio ?? 0) - (b.reserva.inicio ?? 0))
}

/** Las reservas de hoy en adelante que se quedarían sin lo prometido si hubiera esa cantidad. */
export function quedanCortas(registros: Registro[], reservas: Reserva[], equipoId: string, cantidad: number, hoy: string): Reserva[] {
  const con = registros.map(x => (x.id === equipoId ? { ...x, datos: { ...x.datos, cantidad } } as Registro : x))
  return pedidosPorReserva(registros, reservas).filter(p => (p.reserva.salida ?? p.reserva.fecha ?? '') >= hoy)
    .filter(p => { const pide = p.usos.filter(u => u.datos.equipoId === equipoId).reduce((s, u) => s + u.datos.cantidad, 0); return pide > 0 && pide > equiposLibres(con, reservas, equipoId, p.reserva) }).map(p => p.reserva)
}

const rotosDe = (registros: Registro[], equipoId: string) => deTipo(registros, 'uso').filter(u => u.estado === 'roto' && u.datos.equipoId === equipoId).reduce((s, u) => s + u.datos.cantidad, 0)
const cuandoTxt = (n: NegocioAlquiler) => (n.tipo === 'estadia' ? 'en esas fechas' : 'a esa hora')

/** Lo que tienen en común las ventanas de esta pantalla: se cierran cuando quedó y muestran el motivo adentro. */
function useGuardar(onCerrar: () => void) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async (falta: string | null, accion: () => Promise<string | null>) => {
    if (guardando) return
    if (falta) { setError(falta); return }
    setError(''); setGuardando(true)
    const motivo = await accion()
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  const pie = (boton: string) => <>
    {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
    <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>Volver</button>
    <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : boton}</button>
  </>
  return { guardar, pie }
}

function EditarEquipo({ equipo, registros, reservas, onGuardar, onCerrar }: { equipo?: Equipo; registros: Registro[]; reservas: Reserva[]; onGuardar: (d: DatosDe['equipo']) => Promise<string | null>; onCerrar: () => void }) {
  const [nombre, setNombre] = useState(equipo?.datos.nombre ?? '')
  const [cantidad, setCantidad] = useState(equipo?.datos.cantidad ?? 1)
  const [precio, setPrecio] = useState(equipo?.datos.precio ?? 0)
  const { guardar, pie } = useGuardar(onCerrar)
  const cortas = equipo && cantidad < equipo.datos.cantidad ? quedanCortas(registros, reservas, equipo.id, cantidad, HOY).length : 0
  return (
    <Modal titulo={equipo ? 'Editar equipo' : 'Agregar equipo'} ancho={460} onCerrar={onCerrar} pie={pie('Guardar')}
      onEnviar={() => void guardar(!nombre.trim() ? 'Escribí qué es.' : cantidad < 1 ? 'Tiene que haber al menos uno.' : null, () => onGuardar({ nombre: nombre.trim(), cantidad, precio }))}>
      <div className="rv-pila">
        <Campo label="Qué es" value={nombre} onChange={setNombre} maxLength={80} placeholder="Amplificador de bajo" />
        <div className="rv-dos">
          <CampoNumero label="Cuántos hay" valor={cantidad} onValor={setCantidad} ayuda="Contá también los que están en arreglo." />
          <CampoNumero label="Precio de cada uno" plata valor={precio} onValor={setPrecio} ayuda="En 0, no se cobra." />
        </div>
        {cortas > 0 && <Nota tono="aviso">Con esa cantidad no alcanza para {cuenta(cortas, 'reserva que ya lo pidió', 'reservas que ya lo pidieron')}. Mirá la pestaña Pedidos.</Nota>}
      </div>
    </Modal>
  )
}

function Pedir({ negocio, reservas, clientes, registros, equipos, inicial, onPedir, onCerrar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'clientes' | 'registros'> & { equipos: Equipo[]; inicial: string; onPedir: (r: Reserva, e: Equipo, cantidad: number) => Promise<string | null>; onCerrar: () => void }) {
  const [reservaId, setReservaId] = useState(inicial)
  const [equipoId, setEquipoId] = useState('')
  const [cantidad, setCantidad] = useState(1)
  const { guardar, pie } = useGuardar(onCerrar)
  const r = reservas.find(x => x.id === reservaId)
  const e = equipos.find(x => x.id === equipoId)
  const quedan = r && e ? quedanPara(registros, reservas, e.id, r) : null
  const falta = !r ? 'Elegí la reserva.' : !e ? 'Elegí el equipo.' : cantidad < 1 ? 'Poné cuántos.' : cantidad > (quedan ?? 0) ? (quedan ? `Solo ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`} ${cuandoTxt(negocio)}.` : `No queda ninguno ${cuandoTxt(negocio)}.`) : null
  return (
    <Modal titulo="Agregar a una reserva" ancho={500} onCerrar={onCerrar} pie={pie('Agregar')} onEnviar={() => void guardar(falta, () => (r && e ? onPedir(r, e, cantidad) : Promise.resolve(falta)))}>
      <div className="rv-pila">
        <ElegirReserva negocio={negocio} reservas={reservas} clientes={clientes} valor={reservaId} onChange={setReservaId} />
        <Selector label="Equipo" valor={equipoId} onChange={setEquipoId} opciones={[{ id: '', label: 'Elegí uno' }, ...equipos.map(x => {
          const libres = r ? quedanPara(registros, reservas, x.id, r) : null
          return { id: x.id, label: libres === null ? x.datos.nombre : `${x.datos.nombre} · ${libres === 0 ? 'no quedan' : libres === 1 ? 'queda 1' : `quedan ${libres}`}` }
        })]} />
        <CampoNumero label="Cuántos" valor={cantidad} onValor={setCantidad} ayuda={quedan !== null && quedan > 0 ? `${quedan === 1 ? 'Queda 1' : `Quedan ${quedan}`} ${cuandoTxt(negocio)}.` : undefined} error={quedan === 0 ? `No queda ninguno ${cuandoTxt(negocio)}.` : quedan !== null && cantidad > quedan ? falta ?? undefined : undefined} />
      </div>
    </Modal>
  )
}

function Roto({ uso, nombre, onGuardar, onCerrar }: { uso: Uso; nombre: string; onGuardar: (cuantos: number) => Promise<string | null>; onCerrar: () => void }) {
  const total = uso.datos.cantidad
  const [cuantos, setCuantos] = useState(1)
  const { guardar, pie } = useGuardar(onCerrar)
  return (
    <Modal titulo={`Se rompió: ${nombre}`} ancho={440} onCerrar={onCerrar} pie={pie('Marcar roto')} onEnviar={() => void guardar(cuantos < 1 || cuantos > total ? `Poné entre 1 y ${total}.` : null, () => onGuardar(cuantos))}>
      <div className="rv-pila">
        <p style={{ margin: 0 }}>Deja de ofrecerse hasta que lo marques reparado.</p>
        {total > 1 && <CampoNumero label={`¿Cuántos de los ${total}?`} valor={cuantos} onValor={setCuantos} ayuda={cuantos >= 1 && cuantos < total ? `${total - cuantos === 1 ? 'El otro queda como devuelto' : `Los otros ${total - cuantos} quedan como devueltos`}.` : undefined} />}
      </div>
    </Modal>
  )
}

function Pedidos({ negocio, reservas, clientes, registros, equipos, primero, onAgregar, onRoto, onCambiar, onQuitar, onVerReserva, ocupado }: {
  negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; registros: Registro[]; equipos: Map<string, Equipo>; primero?: string; ocupado: boolean
  onAgregar: (reservaId: string) => void; onRoto: (u: Uso) => void; onCambiar: (u: Uso, texto: string) => void; onQuitar: (u: Uso) => void; onVerReserva: (id: string) => void
}) {
  const grupos = pedidosPorReserva(registros, reservas, primero)
  const rotos = deTipo(registros, 'uso').filter(u => u.estado === 'roto')
  const nombreDe = (u: Uso) => equipos.get(u.datos.equipoId)?.datos.nombre ?? 'Equipo borrado'
  return (
    <div className="rv-pila">
      {rotos.length > 0 && (
        <Seccion titulo="En arreglo" bajada="No se ofrecen hasta que vuelvan.">
          <div className="rv-lista">
            {rotos.map(u => {
              const r = reservas.find(x => x.id === u.reservaId)
              return (
                <div key={u.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <span className="rv-item-titulo" style={{ whiteSpace: 'normal' }}>{u.datos.cantidad} × {nombreDe(u)}</span>
                    {r && <span className="rv-item-sub">Lo tenía {quienDe(r, clientes)} · {dondeYCuando(negocio, r)}</span>}
                  </div>
                  <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => onCambiar(u, 'Reparado. Ya se puede volver a pedir.')} aria-label={`Marcar reparado: ${nombreDe(u)}`}><Check size={15} aria-hidden /> Reparado</button>
                </div>
              )
            })}
          </div>
        </Seccion>
      )}
      {grupos.length === 0 && <Vacio titulo="Nadie pidió equipos todavía" texto="Agregalos a una reserva y vas a ver cuántos quedan para las demás." />}
      {grupos.map(({ reserva: r, usos }) => {
        const vencida = (r.salida ?? r.fecha ?? '') < HOY
        return (
          <Seccion key={r.id} titulo={quienDe(r, clientes)} bajada={dondeYCuando(negocio, r)} acciones={
            <div className="rv-fila" style={{ gap: 8 }}>
              {vencida && usos.length > 0 && <Chip tono="aviso">Sin devolver</Chip>}
              <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(r.id)} aria-label={`Ver la reserva de ${quienDe(r, clientes)}`}>Ver reserva</button>
              {!vencida && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onAgregar(r.id)} aria-label={`Agregar un equipo a la reserva de ${quienDe(r, clientes)}`}><Plus size={15} aria-hidden /> Agregar</button>}
            </div>}>
            {usos.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Esta reserva no pidió equipos.</p> : (
              <div className="rv-lista">
                {usos.map(u => {
                  const precio = equipos.get(u.datos.equipoId)?.datos.precio ?? 0
                  return (
                    <div key={u.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                        <span className="rv-item-titulo" style={{ whiteSpace: 'normal' }}>{u.datos.cantidad} × {nombreDe(u)}</span>
                        {precio > 0 && <span className="rv-item-sub"><span className="rv-num">{pesos(precio)}</span> cada uno{u.datos.cantidad > 1 && <> · <span className="rv-num">{pesos(precio * u.datos.cantidad)}</span> en total</>}</span>}
                      </div>
                      <div className="rv-fila" style={{ gap: 8 }}>
                        <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => onCambiar(u, 'Devuelto')} aria-label={`Marcar devuelto: ${nombreDe(u)}`}><Check size={15} aria-hidden /> Devuelto</button>
                        <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => onRoto(u)} aria-label={`Marcar roto: ${nombreDe(u)}`}><Wrench size={15} aria-hidden /> Roto</button>
                        <BotonConfirmar pregunta="¿Ya no lo lleva?" onConfirmar={() => onQuitar(u)}><Trash2 size={15} aria-hidden /><span className="rv-sr">Quitar {nombreDe(u)} de la reserva</span></BotonConfirmar>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Seccion>
        )
      })}
    </div>
  )
}

export default function Equipos({ negocio, reservas, clientes, modulo, registros, reservaInicial, crear, cambiar, borrar, onVerReserva }: PropsModulo) {
  const equipos = deTipo(registros, 'equipo').sort((a, b) => a.datos.nombre.localeCompare(b.datos.nombre, 'es'))
  const porId = new Map(equipos.map(e => [e.id, e]))
  const usos = deTipo(registros, 'uso')
  const [tab, setTab] = useState<'pedidos' | 'inventario'>(() => (equipos.length > 0 && (reservaInicial || usos.some(u => u.estado !== 'devuelto')) ? 'pedidos' : 'inventario'))
  const [ventana, setVentana] = useState<null | { que: 'nuevo' } | { que: 'editar' | 'pedir' | 'roto'; id: string }>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const consumos = modulosPrendidos(negocio).find(m => m.id === 'consumos')
  const cerrar = () => setVentana(null)
  const editando = ventana?.que === 'editar' ? porId.get(ventana.id) : undefined
  const roto = ventana?.que === 'roto' ? usos.find(u => u.id === ventana.id) : undefined

  const directo = async (accion: () => Promise<string | null>) => {
    if (ocupado) return
    setError(''); setOcupado(true)
    const motivo = await accion()
    setOcupado(false)
    if (motivo !== null) setError(motivo)
  }
  const pedir = (r: Reserva, e: Equipo, cantidad: number) => {
    // Si la reserva ya lo tenía, se suma al mismo renglón.
    const ya = usos.find(u => u.reservaId === r.id && u.datos.equipoId === e.id && u.estado === 'pedido')
    return ya ? cambiar(ya, { datos: { ...ya.datos, cantidad: ya.datos.cantidad + cantidad } }, 'Equipo agregado')
      : crear({ tipo: 'uso', reservaId: r.id, fecha: fechaDeReserva(r), datos: { equipoId: e.id, cantidad } }, 'Equipo agregado')
  }
  const nuevo = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ que: 'nuevo' })}><Plus size={16} aria-hidden /> Agregar equipo</button>
  return (
    <div className="rv-pagina">
      <Encabezado titulo={modulo.label} bajada={modulo.para} acciones={equipos.length === 0 ? undefined : tab === 'inventario' ? nuevo
        : reservasVigentes(reservas).length > 0 && <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ que: 'pedir', id: '' })}><Plus size={16} aria-hidden /> Agregar a una reserva</button>} />
      {equipos.length > 0 && <div style={{ marginBottom: 14 }}><Segmentado label="Qué ver" valor={tab} onChange={t => { setTab(t); setError('') }} opciones={[{ id: 'pedidos', label: 'Pedidos' }, { id: 'inventario', label: 'Lo que tengo' }]} /></div>}
      {error && <p className="rv-error" role="alert" style={{ margin: '0 0 12px' }}>{error}</p>}
      {equipos.length === 0 ? <Vacio titulo="Todavía no cargaste equipos" texto="Poné qué tenés y cuántos hay. Después los agregás a cada reserva." accion={nuevo} /> : (
        <div className="rv-pila">
          {tab === 'inventario' ? (
            <section className="rv-card" style={{ padding: '4px 18px' }} aria-label="Lo que tengo">
              <div className="rv-lista">
                {equipos.map(e => {
                  const rotos = rotosDe(registros, e.id)
                  const enUso = usos.some(u => u.datos.equipoId === e.id && (u.estado === 'roto' || (u.estado === 'pedido' && reservas.some(r => r.id === u.reservaId && r.estado !== 'cancelada'))))
                  return (
                    <div key={e.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                        <span className="rv-item-titulo" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{e.datos.nombre}</span>
                        <span className="rv-item-sub">{e.datos.cantidad === 1 ? 'Hay 1' : `Hay ${e.datos.cantidad}`} · {e.datos.precio > 0 ? <><span className="rv-num">{pesos(e.datos.precio)}</span> cada uno</> : 'sin cargo'}{enUso && ' · para borrarlo, primero cerrá sus pedidos'}</span>
                      </div>
                      {rotos > 0 && <Chip tono="aviso">{rotos} en arreglo</Chip>}
                      <div className="rv-fila" style={{ gap: 8 }}>
                        <button type="button" className="rv-btn rv-btn--sm" onClick={() => setVentana({ que: 'editar', id: e.id })} aria-label={`Editar ${e.datos.nombre}`}><Pencil size={15} aria-hidden /> Editar</button>
                        {!enUso && <BotonConfirmar pregunta="¿Borrarlo?" si="Sí, borrar" onConfirmar={() => void directo(() => borrar(e as unknown as Registro, 'Equipo borrado'))}><Trash2 size={15} aria-hidden /><span className="rv-sr">Borrar {e.datos.nombre}</span></BotonConfirmar>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ) : (
            <Pedidos negocio={negocio} reservas={reservas} clientes={clientes} registros={registros} equipos={porId} primero={reservaInicial} ocupado={ocupado} onVerReserva={onVerReserva}
              onAgregar={id => setVentana({ que: 'pedir', id })} onRoto={u => setVentana({ que: 'roto', id: u.id })}
              onCambiar={(u, texto) => void directo(() => cambiar(u, { estado: 'devuelto' }, texto))}
              onQuitar={u => void directo(() => borrar(u as unknown as Registro, 'Quitado de la reserva'))} />
          )}
          <p className="rv-ayuda" style={{ margin: 0 }}>{consumos ? `El precio es un dato: acá no se cobra. Para cobrarlo, cargalo en ${consumos.label}.` : 'El precio es un dato: no se suma solo a la reserva ni se cobra desde acá.'}</p>
        </div>
      )}
      {(ventana?.que === 'nuevo' || editando) && <EditarEquipo equipo={editando} registros={registros} reservas={reservas} onCerrar={cerrar} onGuardar={d => (editando ? cambiar(editando, { datos: d }, 'Equipo guardado') : crear({ tipo: 'equipo', datos: d }, 'Equipo agregado'))} />}
      {ventana?.que === 'pedir' && <Pedir negocio={negocio} reservas={reservas} clientes={clientes} registros={registros} equipos={equipos} inicial={ventana.id} onPedir={pedir} onCerrar={cerrar} />}
      {/* Los que no se rompieron quedan devueltos: el renglón pasa a valer solo por los rotos. */}
      {roto && <Roto uso={roto} nombre={porId.get(roto.datos.equipoId)?.datos.nombre ?? 'Equipo'} onCerrar={cerrar} onGuardar={cuantos => cambiar(roto, { estado: 'roto', datos: { ...roto.datos, cantidad: cuantos } }, 'Marcado como roto')} />}
    </div>
  )
}
