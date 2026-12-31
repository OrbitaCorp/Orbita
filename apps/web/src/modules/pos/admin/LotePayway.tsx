// El cierre de lote del posnet de Payway: sin él, Payway no acredita lo cobrado. Se pide solo al cerrar la caja, así que lo único que
// se ve es que el posnet tiene que seguir prendido o, si no salió, qué hacer. El contrato: apps/api/src/pos-cobros/payway.lotes.ts.
import { useEffect, useState } from 'react'
import { Nota } from '@/design-system/reservas/piezas'
import { posApi, type LoteDePayway } from '../datos/api'
import { claveDeCaja } from '../datos/motor'
import { usePos } from './usePos'

const CADA_MS = 5_000
/** Con el posnet apagado puede tardar horas: después de un rato se mira más espaciado. */
const DESPACIO_MS = 30_000
const UN_RATO = 12

export function LotePayway() {
  const { base, estado, avisar } = usePos()
  const puesto = claveDeCaja(estado)
  const activo = estado.conexion === 'conectada' && (base.posnets ?? []).includes('PAYWAY')
  const cerrada = !base.caja
  const [lote, setLote] = useState<LoteDePayway['estado'] | null>(null)
  const [termino, setTermino] = useState(false)
  const [yendo, setYendo] = useState(false)
  const [vuelta, setVuelta] = useState(0)

  useEffect(() => {
    if (!activo) return
    let vigente = true
    let reloj: ReturnType<typeof setTimeout> | undefined
    let veces = 0
    let espero = false
    const seguir = (l: LoteDePayway) => {
      if (!vigente) return
      setLote(l.estado)
      if (l.estado === 'CERRANDO') { espero = true; reloj = setTimeout(mirar, ++veces > UN_RATO ? DESPACIO_MS : CADA_MS) }
      else if (l.estado === 'AL_DIA' && espero) setTermino(true)
    }
    const falla = () => { if (vigente) reloj = setTimeout(mirar, DESPACIO_MS) }
    const mirar = () => { posApi.lotePayway(puesto).then(seguir, falla) }
    // Con otra caja abierta en el mismo posnet la API no lo pide: lo cierra la última.
    posApi.lotePayway(puesto).then(l => (l.estado === 'FALTA' && cerrada && vigente ? posApi.cerrarLotePayway(puesto) : l)).then(seguir, falla)
    return () => { vigente = false; clearTimeout(reloj) }
  }, [activo, puesto, cerrada, vuelta])

  const pedir = async (aMano: boolean) => {
    if (yendo) return
    setYendo(true)
    try {
      const l = await posApi.cerrarLotePayway(puesto, aMano)
      setTermino(false)
      setLote(l.estado)
      if (l.estado === 'CERRANDO') setVuelta(v => v + 1)
    } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setYendo(false)
  }
  return activo && lote ? <AvisoLote estado={lote} termino={termino && cerrada} yendo={yendo} onPedir={aMano => void pedir(aMano)} /> : null
}

export function AvisoLote({ estado, termino, yendo, onPedir }: { estado: LoteDePayway['estado']; termino: boolean; yendo: boolean; onPedir: (aMano: boolean) => void }) {
  if (estado === 'CERRANDO') return <div role="status"><Nota tono="info">Cerrando el posnet de Payway, para que te acredite lo de hoy. Dejalo prendido y con internet hasta que termine.</Nota></div>
  if (estado === 'AL_DIA' && termino) return <div role="status"><Nota tono="info">El posnet de Payway quedó cerrado. Ya lo podés apagar.</Nota></div>
  if (estado !== 'FALLO') return null
  return (
    <div role="alert"><Nota tono="aviso">
      No se pudo cerrar el posnet de Payway. Hasta que se cierre, Payway no te acredita esos pagos. Fijate que esté prendido y con internet.
      <span className="pos-opciones" style={{ marginTop: 8 }}>
        <button type="button" className="rv-btn" disabled={yendo} onClick={() => onPedir(false)}>{yendo ? 'Un momento…' : 'Cerrarlo de nuevo'}</button>
        <button type="button" className="rv-btn rv-btn--fantasma" disabled={yendo} onClick={() => onPedir(true)}>Ya lo cerré en el posnet</button>
      </span>
    </Nota></div>
  )
}
