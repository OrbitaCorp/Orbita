// Dejar listo Clover: vincular la cuenta y elegir el aparato de cada caja. Solo aparece donde Clover está prendido en el servidor.
// El contrato: apps/api/src/pos-cobros/clover.cuenta.ts.
import { useEffect, useState } from 'react'
import { Nota, Seccion, Selector } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type AparatoClover, type EstadoClover } from '../datos/api'
import { claveDeCaja } from '../datos/motor'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

/** Lo que trae la dirección al volver de Clover, después del #. */
export function vueltaDeClover(hash: string) {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const [vinculo, comercio, code] = ['clover', 'comercio', 'code'].map(k => q.get(k))
  return vinculo && comercio && code ? { vinculo, comercio, code } : null
}

export function ConfigurarClover() {
  const { motor, avisar } = usePos()
  const { datos, recargar } = useTraer(posApi.estadoClover)
  const [yendo, setYendo] = useState(false)
  const hacer = async (f: () => Promise<unknown>, listo?: string) => {
    if (yendo) return
    setYendo(true)
    try {
      await f()
      if (listo) { recargar(); await motor.refrescar(); avisar(listo) }
    } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setYendo(false)
  }
  useEffect(() => {
    const vuelta = vueltaDeClover(window.location.hash)
    if (!vuelta) return
    // Se saca antes de usarlo: sirve una sola vez, y recargar la página no lo repite.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    posApi.terminarClover(vuelta).then(async () => { recargar(); await motor.refrescar(); avisar('Clover conectado') })
      .catch((e: Error) => avisar('No se pudo', e.message, 'error'))
  }, [recargar, motor, avisar])
  if (!datos?.disponible) return null
  return <DatosClover datos={datos} yendo={yendo} onConectar={() => void hacer(async () => { window.location.assign((await posApi.empezarClover()).ir) })} onDesconectar={() => void hacer(posApi.desconectarClover, 'Clover desconectado')}>
    <ElegirAparato />
  </DatosClover>
}

export function DatosClover({ datos, yendo, onConectar, onDesconectar, children }: { datos: EstadoClover; yendo: boolean; onConectar: () => void; onDesconectar: () => void; children?: React.ReactNode }) {
  return (
    <Seccion titulo="Cobrar con Clover" bajada="El importe aparece solo en el Clover, sin escribirlo de nuevo, y la caja se entera cuando se paga.">
      {datos.conectada ? (
        <div className="pos-pila">
          {children}
          <p className="rv-bajada" style={{ margin: 0 }}>Se cobra en la cuenta{datos.cuenta ? <> de <b>{datos.cuenta}</b></> : ' conectada'}.</p>
          <div><button type="button" className="rv-btn" disabled={yendo} onClick={onDesconectar}>Desconectar</button></div>
        </div>
      ) : (
        <div className="pos-pila">
          {datos.cuenta && <Nota tono="aviso">La cuenta de {datos.cuenta} se desconectó. Conectala de nuevo para seguir cobrando.</Nota>}
          <div><button type="button" className="rv-btn rv-btn--primario" disabled={yendo} onClick={onConectar}>{yendo ? 'Conectando…' : 'Conectar Clover'}</button></div>
        </div>
      )}
    </Seccion>
  )
}

function ElegirAparato() {
  const { estado, motor, avisar } = usePos()
  const { puesto } = estado
  const clave = claveDeCaja(estado)
  const { datos, error, recargar } = useTraer(posApi.aparatosClover)
  const [elegido, setElegido] = useState<string | null>(null)
  const [yendo, setYendo] = useState(false)
  const guardar = async (serie: string | null) => {
    if (yendo) return
    setYendo(true)
    try {
      await posApi.elegirAparato(clave, serie)
      setElegido(null)
      recargar()
      await motor.refrescar()
      avisar(serie ? 'Ya podés cobrar con el Clover' : 'Esta caja ya no usa el Clover')
    } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setYendo(false)
  }
  if (!datos) return error
    ? <><Nota tono="aviso">{error}</Nota><div><button type="button" className="rv-btn" onClick={recargar}>Buscar de nuevo</button></div></>
    : <Cargando texto="Buscando tus aparatos…" />
  return <CloverDeLaCaja aparatos={datos} puesto={puesto} clave={clave} elegido={elegido} yendo={yendo} onElegir={setElegido} onGuardar={s => void guardar(s)} onBuscar={recargar} />
}

export function CloverDeLaCaja({ aparatos, puesto, clave = puesto, elegido, yendo, onElegir, onGuardar, onBuscar }: {
  aparatos: AparatoClover[]; puesto: string; clave?: string; elegido: string | null; yendo: boolean
  onElegir: (serie: string) => void; onGuardar: (serie: string | null) => void; onBuscar: () => void
}) {
  const actual = aparatos.find(a => a.puestos.includes(clave))?.serie ?? null
  const serie = elegido ?? actual ?? aparatos[0]?.serie ?? ''
  if (!aparatos.length) return <>
    <p style={{ margin: 0 }}>No encontramos ningún aparato en tu cuenta de Clover.</p>
    <div><button type="button" className="rv-btn" onClick={onBuscar}>Buscar de nuevo</button></div>
  </>
  return <>
    <Selector label={puesto ? `Clover de ${puesto}` : 'Clover de esta caja'} valor={serie} onChange={onElegir} opciones={aparatos.map(a => ({ id: a.serie, label: a.nombre }))} />
    <p className="rv-bajada" style={{ margin: 0 }}>En el aparato tiene que estar abierta la app <b>Cloud Pay Display</b>: instalala desde More Tools y tocá Start.</p>
    <div>{actual === serie
      ? <button type="button" className="rv-btn" disabled={yendo} onClick={() => onGuardar(null)}>Dejar de usarlo</button>
      : <button type="button" className="rv-btn rv-btn--primario" disabled={yendo} onClick={() => onGuardar(serie)}>{yendo ? 'Guardando…' : 'Usar en esta caja'}</button>}</div>
  </>
}
