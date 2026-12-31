// Dejar lista la terminal de Payway: las claves del negocio y el número de terminal de cada caja. Solo aparece donde Payway está
// prendido en el servidor. El contrato: apps/api/src/pos-cobros/payway.procesador.ts.
import { useState } from 'react'
import { Campo, Seccion } from '@/design-system/reservas/piezas'
import { posApi, type EstadoPayway } from '../datos/api'
import { claveDeCaja } from '../datos/motor'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

export function ConfigurarPayway() {
  const { motor, avisar } = usePos()
  const { datos, recargar } = useTraer(posApi.estadoPayway)
  const [yendo, setYendo] = useState(false)
  const hacer = async (f: () => Promise<unknown>, listo: string) => {
    if (yendo) return false
    setYendo(true)
    let salio = false
    try { await f(); salio = true; recargar(); await motor.refrescar(); avisar(listo) } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setYendo(false)
    return salio
  }
  return datos?.disponible ? <DatosPayway datos={datos} yendo={yendo} hacer={hacer} /> : null
}

export function DatosPayway({ datos, yendo, hacer }: { datos: EstadoPayway; yendo: boolean; hacer: (f: () => Promise<unknown>, listo: string) => Promise<boolean> }) {
  const { base: { negocio }, estado } = usePos()
  const { puesto } = estado
  const clave = claveDeCaja(estado)
  const [cambiando, setCambiando] = useState(false)
  const [claves, setClaves] = useState({ cuit: datos.cuit ?? negocio.cuit ?? '', clavePublica: '', claveSecreta: '' })
  const actual = datos.terminales[clave] ?? ''
  const [escrita, setEscrita] = useState<string | null>(null)
  const terminal = escrita ?? actual
  const poner = (k: keyof typeof claves) => (v: string) => setClaves(a => ({ ...a, [k]: v }))
  const conectar = async () => {
    if (await hacer(() => posApi.conectarPayway(claves), 'Claves guardadas')) { setClaves(a => ({ ...a, clavePublica: '', claveSecreta: '' })); setCambiando(false) }
  }
  const elegir = async (t: string | null) => {
    if (await hacer(() => posApi.elegirTerminal(clave, t), t ? 'Ya podés cobrar con el posnet de Payway' : 'Esta caja ya no usa el posnet de Payway')) setEscrita(null)
  }
  return (
    <Seccion titulo="Cobrar con el posnet de Payway" bajada="El importe aparece solo en el posnet, sin escribirlo de nuevo, y la caja se entera cuando se paga.">
      {!datos.conectada || cambiando ? (
        <div className="pos-pila">
          <p className="rv-bajada" style={{ margin: 0 }}>Las claves te las da Payway. Pediles la integración <b>POS Integrado ECR</b> para tu comercio.</p>
          <div className="pos-form">
            <Campo label="CUIT del comercio" value={claves.cuit} onChange={poner('cuit')} maxLength={20} inputMode="numeric" autoComplete="off" ayuda="El que tenés registrado en Payway." />
            <Campo label="Clave pública" value={claves.clavePublica} onChange={poner('clavePublica')} maxLength={200} autoComplete="off" />
            <Campo label="Clave secreta" type="password" value={claves.claveSecreta} onChange={poner('claveSecreta')} maxLength={200} autoComplete="new-password" />
          </div>
          <div className="pos-opciones">
            <button type="button" className="rv-btn rv-btn--primario" disabled={yendo || Object.values(claves).some(x => !x.trim())} onClick={() => void conectar()}>{yendo ? 'Probando las claves…' : 'Conectar Payway'}</button>
            {cambiando && <button type="button" className="rv-btn" onClick={() => setCambiando(false)}>Volver</button>}
          </div>
        </div>
      ) : (
        <div className="pos-pila">
          <Campo label={puesto ? `Número de terminal de ${puesto}` : 'Número de terminal de esta caja'} value={terminal} onChange={v => setEscrita(v.replace(/\D/g, ''))} maxLength={8} inputMode="numeric" autoComplete="off"
            ayuda="Son 8 números. Están en cualquier ticket del posnet, al lado de TERM." />
          <div className="pos-opciones">
            {(!actual || terminal !== actual) && <button type="button" className="rv-btn rv-btn--primario" disabled={yendo || terminal.length < 4} onClick={() => void elegir(terminal)}>{yendo ? 'Guardando…' : 'Usar en esta caja'}</button>}
            {actual && terminal === actual && <button type="button" className="rv-btn" disabled={yendo} onClick={() => void elegir(null)}>Dejar de usarlo</button>}
            <button type="button" className="rv-btn" onClick={() => setCambiando(true)}>Cambiar claves</button>
            <button type="button" className="rv-btn" disabled={yendo} onClick={() => void hacer(posApi.desconectarPayway, 'Payway desconectado')}>Desconectar</button>
          </div>
          <p className="rv-bajada" style={{ margin: 0 }}>Conectado con el CUIT {datos.cuit}.</p>
        </div>
      )}
    </Seccion>
  )
}
