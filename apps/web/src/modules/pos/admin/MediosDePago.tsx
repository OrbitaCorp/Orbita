// Con qué se cobra: la lista de lo que se puede conectar, cómo está cada uno y, al tocarlo, cómo se deja andando.
import { nombreMedio } from '../datos/plata'
import type { Proveedor } from '../datos/tipos'
import { Nota, Seccion } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { WHATSAPP_ORBITA } from '@/modules/landing/components/v2/whatsappOrbita'
import { posApi, type EstadoClover, type EstadoNave, type EstadoPayway, type EstadoQr } from '../datos/api'
import { ConfigurarClover } from './ConfigurarClover'
import { ConfigurarMp } from './ConfigurarMp'
import { ConfigurarNave } from './ConfigurarNave'
import { ConfigurarPayway } from './ConfigurarPayway'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

export type Medio = 'qr' | 'point' | 'payway' | 'nave' | 'clover'
export interface Estados { qr: EstadoQr | null; payway: EstadoPayway | null; nave: EstadoNave | null; clover: EstadoClover | null }

/** Se pregunta por todos a la vez. Si uno no contesta, los demás se ven igual. */
const traer = async (): Promise<Estados> => {
  const [qr, payway, nave, clover] = await Promise.all([posApi.estadoQr().catch(() => null), posApi.estadoPayway().catch(() => null), posApi.estadoNave().catch(() => null), posApi.estadoClover().catch(() => null)])
  if (!qr && !payway && !nave && !clover) throw new Error('Se ve con internet.')
  return { qr, payway, nave, clover }
}

const PEDIR = `https://wa.me/${WHATSAPP_ORBITA}?text=${encodeURIComponent('Hola! Quiero conectar mi posnet al punto de venta. Uso: ')}`
type Tono = 'listo' | 'falta' | 'conectar'

/** Los que se pueden usar en este negocio, con lo que le falta a cada uno. */
export function mediosDe(e: Estados, posnets: Proveedor[]): { id: Medio; nombre: string; texto: string; estado: string; tono: Tono }[] {
  const posnet = (p: Proveedor, conectada: boolean): { estado: string; tono: Tono } =>
    posnets.includes(p) ? { estado: 'Listo', tono: 'listo' } : conectada ? { estado: 'Falta elegir el posnet', tono: 'falta' } : { estado: 'Conectar', tono: 'conectar' }
  const solo = 'El importe aparece solo en el aparato.'
  return [
    { id: 'qr', nombre: 'QR de Mercado Pago', texto: 'La caja muestra el QR con el importe puesto.', ...(!e.qr?.conectada ? { estado: 'Conectar', tono: 'conectar' as const } : e.qr.sucursal ? { estado: 'Listo', tono: 'listo' as const } : { estado: 'Falta un paso', tono: 'falta' as const }) },
    { id: 'point', nombre: 'Posnet de Mercado Pago', texto: solo, ...posnet('MERCADOPAGO', !!e.qr?.conectada) },
    ...(e.payway?.disponible ? [{ id: 'payway' as const, nombre: 'Posnet de Payway', texto: solo, ...posnet('PAYWAY', e.payway.conectada) }] : []),
    ...(e.nave?.disponible ? [{ id: 'nave' as const, nombre: 'Nave Point', texto: solo, ...posnet('NAVE', false) }] : []),
    ...(e.clover?.disponible ? [{ id: 'clover' as const, nombre: 'Clover', texto: solo, ...posnet('CLOVER', e.clover.conectada) }] : []),
  ]
}

export function MediosDePago({ medio, onMedio }: { medio: Medio | null; onMedio: (m: Medio | null) => void }) {
  if (!medio) return <Lista onMedio={onMedio} />
  return (
    <>
      <button type="button" className="pos-enlace pos-volver" onClick={() => onMedio(null)}>Todos los medios de pago</button>
      {medio === 'qr' || medio === 'point' ? <ConfigurarMp key={medio} que={medio === 'qr' ? 'qr' : 'posnet'} /> : medio === 'payway' ? <ConfigurarPayway /> : medio === 'nave' ? <ConfigurarNave /> : <ConfigurarClover />}
    </>
  )
}

function Lista({ onMedio }: { onMedio: (m: Medio) => void }) {
  const { datos, error, recargar } = useTraer(traer)
  return !datos ? error
    ? <Seccion titulo="Medios de pago"><div className="pos-pila"><Nota tono="aviso">{error}</Nota><div><button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button></div></div></Seccion>
    : <Cargando texto="Viendo qué tenés conectado…" /> : <ListaDeMedios estados={datos} onMedio={onMedio} />
}

export function ListaDeMedios({ estados, onMedio }: { estados: Estados; onMedio: (m: Medio) => void }) {
  const { base, tiene } = usePos()
  const yaAndan = [nombreMedio('CASH'), nombreMedio('TRANSFER'), ...(tiene('fiado') ? ['fiado'] : [])].map((x, i) => (i ? x.toLowerCase() : x))
  return (
    <Seccion titulo="Medios de pago" bajada={`${yaAndan.slice(0, -1).join(', ')} y ${yaAndan.at(-1)} ya andan. Conectá los tuyos para que el importe llegue solo al QR o al posnet.`}>
      <div className="rv-lista">
        {mediosDe(estados, base.posnets ?? []).map(m => (
          <button key={m.id} type="button" className="pos-fila" onClick={() => onMedio(m.id)}><b>{m.nombre}</b><small>{m.texto}</small><span className="pos-der pos-como-esta" data-tono={m.tono}>{m.estado}</span></button>
        ))}
        <a className="pos-fila" href={PEDIR} target="_blank" rel="noopener noreferrer"><b>¿Usás otro posnet?</b><small>Cobrá en el aparato y anotalo en la caja. Si querés que lo sumemos, pedilo.</small><span className="pos-der pos-como-esta" data-tono="conectar">Pedir otro</span></a>
      </div>
    </Seccion>
  )
}
