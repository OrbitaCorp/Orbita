// Dejar listo Mercado Pago en la caja: la cuenta, el local (para el QR) y el posnet. El contrato: apps/api/src/pos-cobros/mercadopago.procesador.ts.
import { useState } from 'react'
import { panelDisconnectMercadopago, panelGetMercadopagoConnectUrl } from '@/lib/api'
import { Campo, Nota, Seccion, Selector } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { claveDeCaja } from '../datos/motor'
import { posApi, type EstadoQr, type Posnet } from '../datos/api'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

const PROVINCIAS = ['Buenos Aires', 'Ciudad Autónoma de Buenos Aires', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán']

/** El QR y el posnet son la misma cuenta, pero cada uno tiene su pantalla. */
export function ConfigurarMp({ que }: { que: 'qr' | 'posnet' }) {
  const { quien, motor, avisar } = usePos()
  const { datos, error, recargar } = useTraer(posApi.estadoQr)
  const [cambiando, setCambiando] = useState(false)
  const [yendo, setYendo] = useState(false)
  const conecta = quien.rol === 'owner' || quien.rol === 'admin'
  const hacer = async (f: () => Promise<unknown>, listo?: string) => {
    if (yendo) return
    setYendo(true)
    try {
      await f()
      if (listo) { setCambiando(false); recargar(); await motor.refrescar(); avisar(listo) }
    } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setYendo(false)
  }
  const conectar = () => hacer(async () => { window.location.assign((await panelGetMercadopagoConnectUrl()).authUrl) })
  if (que === 'posnet' && datos?.conectada) return <ElegirPosnet />
  return (
    <Seccion titulo={que === 'qr' ? 'QR de Mercado Pago' : 'Posnet de Mercado Pago'} bajada={que === 'qr' ? 'La caja muestra el QR con el importe puesto y se entera sola cuando se paga. La plata va directo a tu cuenta.' : AYUDA_POSNET}>
      {!datos ? error ? <div className="pos-pila"><Nota tono="aviso">{error}</Nota><div><button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button></div></div> : <Cargando texto="Viendo tu cuenta…" />
        : !datos.conectada ? conecta
          ? <button type="button" className="rv-btn rv-btn--primario" disabled={yendo} onClick={() => void conectar()}>Conectar Mercado Pago</button>
          : <p className="rv-bajada" style={{ margin: 0 }}>La cuenta la conecta el propietario del negocio.</p>
          : datos.sucursal && !cambiando
            ? <div className="pos-pila">
              <p style={{ margin: 0 }}>Listo. Se cobra en la cuenta de <b>{datos.cuenta}</b>{nombreDe(datos) && <>, sucursal <b>{nombreDe(datos)}</b></>}.</p>
              <div className="pos-opciones">
                <button type="button" className="rv-btn" onClick={() => setCambiando(true)}>Cambiar sucursal</button>
                {conecta && <button type="button" className="rv-btn" disabled={yendo} onClick={() => void hacer(panelDisconnectMercadopago, 'Cuenta desconectada')}>Desconectar</button>}
              </div>
            </div>
            : <ElegirSucursal datos={datos} yendo={yendo} onVolver={cambiando ? () => setCambiando(false) : undefined} hacer={f => void hacer(f, 'Ya podés cobrar con QR')} />}
    </Seccion>
  )
}
const AYUDA_POSNET = 'El importe aparece solo en el posnet, sin escribirlo de nuevo, y la caja se entera cuando se paga.'
const nombreDe = (d: EstadoQr) => d.sucursales.find(s => s.id === d.sucursal)?.nombre

/** Dónde está el local: Mercado Pago lo pide para los impuestos. Si ya tiene sucursales ahí, se elige una. */
export function ElegirSucursal({ datos, yendo, hacer, onVolver }: { datos: EstadoQr; yendo: boolean; hacer: (f: () => Promise<unknown>) => void; onVolver?: () => void }) {
  const { base: { negocio } } = usePos()
  const [elegida, setElegida] = useState(datos.sucursal ?? datos.sucursales[0]?.id ?? '')
  const partes = /^(.*?)[\s,]+(\d{1,6})\b/.exec(negocio.direccion ?? '')
  const [d, setD] = useState({ calle: partes?.[1] ?? '', numero: partes?.[2] ?? '', ciudad: '', provincia: '' })
  const poner = (k: keyof typeof d) => (v: string) => setD(a => ({ ...a, [k]: v }))
  const nueva = !elegida
  const falta = nueva && Object.values(d).some(x => !x.trim())
  return (
    <div className="pos-pila">
      <p className="rv-bajada" style={{ margin: 0 }}>Falta decir en qué local cobrás. Mercado Pago lo usa para calcular los impuestos.</p>
      {datos.sucursales.length > 0 && <Selector label="Sucursal" valor={elegida} onChange={setElegida} opciones={[...datos.sucursales.map(s => ({ id: s.id, label: s.direccion ? `${s.nombre}, ${s.direccion}` : s.nombre })), { id: '', label: 'Otra dirección' }]} />}
      {nueva && <div className="pos-form">
        <Campo label="Calle" value={d.calle} onChange={poner('calle')} maxLength={100} autoComplete="off" />
        <Campo label="Número" value={d.numero} onChange={poner('numero')} maxLength={10} inputMode="numeric" autoComplete="off" />
        <Campo label="Ciudad" value={d.ciudad} onChange={poner('ciudad')} maxLength={80} autoComplete="off" />
        <Selector label="Provincia" valor={d.provincia} onChange={poner('provincia')} opciones={[{ id: '', label: 'Elegí una' }, ...PROVINCIAS.map(p => ({ id: p, label: p }))]} />
      </div>}
      <div className="pos-opciones">
        <button type="button" className="rv-btn rv-btn--primario" disabled={yendo || falta} onClick={() => hacer(() => (nueva ? posApi.crearSucursalQr(d) : posApi.elegirSucursalQr(elegida)))}>{yendo ? 'Guardando…' : 'Cobrar en este local'}</button>
        {onVolver && <button type="button" className="rv-btn" onClick={onVolver}>Volver</button>}
      </div>
    </div>
  )
}

/** A qué posnet le manda el importe esta caja. */
function ElegirPosnet() {
  const { estado, motor, avisar } = usePos()
  const { puesto } = estado
  const clave = claveDeCaja(estado)
  const { datos, error, recargar } = useTraer(posApi.posnets)
  const [elegido, setElegido] = useState<string | null>(null)
  const [yendo, setYendo] = useState(false)
  const [reiniciar, setReiniciar] = useState(false)
  const actual = datos?.find(p => p.puestos.includes(clave)) ?? null
  const id = elegido ?? actual?.id ?? datos?.find(p => p.vinculado)?.id ?? ''
  const guardar = async (posnet: string | null) => {
    if (yendo) return
    setYendo(true)
    try {
      const r = await posApi.elegirPosnet(clave, posnet)
      setReiniciar(!!posnet && r.reiniciar)
      setElegido(null)
      recargar()
      await motor.refrescar()
      avisar(posnet ? 'Ya podés cobrar con el posnet' : 'Esta caja ya no usa el posnet')
    } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setYendo(false)
  }
  return (
    <Seccion titulo="Posnet de Mercado Pago" bajada={AYUDA_POSNET}>
      {!datos ? error ? <div className="pos-pila"><Nota tono="aviso">{error}</Nota><div><button type="button" className="rv-btn" onClick={recargar}>Buscar de nuevo</button></div></div> : <Cargando texto="Buscando tus posnet…" />
        : <PosnetDeLaCaja posnets={datos} puesto={puesto} actual={actual?.id ?? null} elegido={id} yendo={yendo} reiniciar={reiniciar} onElegir={setElegido} onGuardar={p => void guardar(p)} onBuscar={recargar} />}
    </Seccion>
  )
}

export function PosnetDeLaCaja({ posnets, puesto, actual, elegido, yendo, reiniciar, onElegir, onGuardar, onBuscar }: {
  posnets: Posnet[]; puesto: string; actual: string | null; elegido: string; yendo: boolean; reiniciar: boolean
  onElegir: (id: string) => void; onGuardar: (id: string | null) => void; onBuscar: () => void
}) {
  const p = posnets.find(x => x.id === elegido)
  if (!posnets.length) return (
    <div className="pos-pila">
      <p style={{ margin: 0 }}>No encontramos ningún posnet en tu cuenta. Prendelo, escaneá con la app de Mercado Pago el QR que muestra, y elegí la sucursal y la caja.</p>
      <div><button type="button" className="rv-btn" onClick={onBuscar}>Buscar de nuevo</button></div>
    </div>
  )
  return (
    <div className="pos-pila">
      <Selector label={puesto ? `Posnet de ${puesto}` : 'Posnet de esta caja'} valor={elegido} onChange={onElegir} opciones={[...(elegido ? [] : [{ id: '', label: 'Elegí uno' }]), ...posnets.map(x => ({ id: x.id, label: x.nombre }))]} />
      {p && !p.vinculado && <Nota tono="aviso">Ese posnet todavía no está en una sucursal. Prendelo, escaneá con la app de Mercado Pago el QR que muestra, y elegí la sucursal y la caja.</Nota>}
      {reiniciar && actual === elegido && <Nota tono="aviso">Falta un paso: apagá el posnet y volvé a prenderlo.</Nota>}
      {actual === elegido && <p className="rv-bajada" style={{ margin: 0 }}>Mientras lo use la caja, el importe se manda desde acá. Para volver a escribirlo en el aparato, tocá Dejar de usarlo.</p>}
      <div className="pos-opciones">
        {actual !== elegido && <button type="button" className="rv-btn rv-btn--primario" disabled={yendo || !p?.vinculado} onClick={() => onGuardar(elegido)}>{yendo ? 'Guardando…' : 'Usar en esta caja'}</button>}
        {actual === elegido && <button type="button" className="rv-btn" disabled={yendo} onClick={() => onGuardar(null)}>Dejar de usarlo</button>}
        {!p?.vinculado && <button type="button" className="rv-btn" onClick={onBuscar}>Buscar de nuevo</button>}
      </div>
    </div>
  )
}
