// Dejar listo el Nave Point: el punto de venta de cada caja. Solo aparece donde Nave está prendido en el servidor.
// El contrato: apps/api/src/pos-cobros/nave.procesador.ts.
import { useState } from 'react'
import { Campo, Seccion } from '@/design-system/reservas/piezas'
import { posApi, type EstadoNave } from '../datos/api'
import { claveDeCaja } from '../datos/motor'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

export function ConfigurarNave() {
  const { motor, avisar } = usePos()
  const { datos, recargar } = useTraer(posApi.estadoNave)
  const [yendo, setYendo] = useState(false)
  const hacer = async (f: () => Promise<unknown>, listo: string) => {
    if (yendo) return false
    setYendo(true)
    let salio = false
    try { await f(); salio = true; recargar(); await motor.refrescar(); avisar(listo) } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setYendo(false)
    return salio
  }
  return datos?.disponible ? <DatosNave datos={datos} yendo={yendo} hacer={hacer} /> : null
}

export function DatosNave({ datos, yendo, hacer }: { datos: EstadoNave; yendo: boolean; hacer: (f: () => Promise<unknown>, listo: string) => Promise<boolean> }) {
  const { estado } = usePos()
  const { puesto } = estado
  const clave = claveDeCaja(estado)
  const actual = datos.puntos[clave] ?? ''
  const [escrito, setEscrito] = useState<string | null>(null)
  const punto = (escrito ?? actual).trim()
  const elegir = async (p: string | null) => {
    if (await hacer(() => posApi.elegirPunto(clave, p), p ? 'Ya podés cobrar con el Nave Point' : 'Esta caja ya no usa el Nave Point')) setEscrito(null)
  }
  return (
    <Seccion titulo="Cobrar con Nave Point" bajada="El importe aparece solo en el Nave Point, sin escribirlo de nuevo, y la caja se entera cuando se paga.">
      <div className="pos-pila">
        <Campo label={puesto ? `ID del punto de venta de ${puesto}` : 'ID del punto de venta de esta caja'} value={escrito ?? actual} onChange={setEscrito} maxLength={40} autoComplete="off"
          ayuda="Está en tu cuenta de Nave, en Integraciones. Copialo entero." />
        <div className="pos-opciones">
          {(!actual || punto !== actual) && <button type="button" className="rv-btn rv-btn--primario" disabled={yendo || punto.length < 36} onClick={() => void elegir(punto)}>{yendo ? 'Guardando…' : 'Usar en esta caja'}</button>}
          {actual && punto === actual && <button type="button" className="rv-btn" disabled={yendo} onClick={() => void elegir(null)}>Dejar de usarlo</button>}
        </div>
      </div>
    </Seccion>
  )
}
