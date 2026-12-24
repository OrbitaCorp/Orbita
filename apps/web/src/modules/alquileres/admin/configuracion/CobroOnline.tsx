// El cobro online de la seña en un negocio real: la cuenta de Mercado Pago del
// negocio (conectar, desconectar) y el interruptor que lo prende en el sitio.
// Se guarda al tocarlo, aparte del formulario de Pagos: es una sola decisión.
// Al pagarse la seña entera, la reserva queda confirmada sola (la API).
import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { useRouter } from 'next/router'
import { CircleCheck, PlugZap, Unplug, Wallet } from 'lucide-react'
import { panelDisconnectMercadopago, panelGetMercadopagoConnectUrl, panelGetMercadopagoStatus } from '@/lib/api'
import { panel } from '@/lib/reservasApi/cliente'
import { Chip, FilaSwitch, Seccion } from '@/design-system/reservas/piezas'
import { BotonConfirmar } from '../piezas'

const mensaje = (e: unknown, otro: string) => (e instanceof Error && e.message && !(e instanceof TypeError) ? e.message : otro)

/** `pideSena`: si el negocio tiene guardada una seña. Sin seña no hay nada que cobrar online. */
export default function CobroOnline({ pideSena }: { pideSena: boolean }) {
  const router = useRouter()
  const volvioDeMp = router.query.mp === 'connected'
  const [mp, setMp] = useState<{ conectado: boolean; cuenta: string | null } | null>(null)
  const [online, setOnline] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(volvioDeMp ? { texto: 'Mercado Pago conectado. Falta un paso: prendé «Cobrar la seña online».' } : null)
  const [ocupado, setOcupado] = useState<'conectar' | 'desconectar' | 'online' | null>(null)

  const cargar = useCallback(() => {
    Promise.all([panelGetMercadopagoStatus(), panel.config('ALQUILERES')]).then(
      ([st, cfg]) => { setMp({ conectado: st.connected, cuenta: st.mpUserName }); setOnline(!!cfg?.senaOnline); setFallo(null) },
      (e: unknown) => setFallo(mensaje(e, 'No pudimos ver tu cuenta de Mercado Pago.')),
    )
  }, [])
  useEffect(() => { cargar() }, [cargar])

  // De vuelta de Mercado Pago (?mp=connected): se avisa una vez y se limpia la URL (por el router: el panel arma sus links con esa query).
  const limpiarUrl = useEffectEvent(() => {
    const { mp: _mp, ...resto } = router.query
    void _mp
    void router.replace({ pathname: router.pathname, query: resto }, undefined, { shallow: true })
  })
  useEffect(() => { if (volvioDeMp) limpiarUrl() }, [volvioDeMp])

  const correr = async (que: NonNullable<typeof ocupado>, tarea: () => Promise<string | null>, otro: string) => {
    if (ocupado) return
    setOcupado(que); setAviso(null)
    try {
      const texto = await tarea()
      if (texto) setAviso({ texto })
    } catch (e) {
      setAviso({ texto: mensaje(e, otro), error: true })
    } finally {
      setOcupado(null)
    }
  }
  const conectar = () => correr('conectar', async () => { window.location.href = (await panelGetMercadopagoConnectUrl()).authUrl; return null }, 'No pudimos abrir Mercado Pago. Probá de nuevo en un rato.')
  const desconectar = () => correr('desconectar', async () => {
    await panelDisconnectMercadopago()
    setMp({ conectado: false, cuenta: null })
    return 'Mercado Pago desconectado. La seña se coordina a mano.'
  }, 'No se pudo desconectar. Probá de nuevo en un rato.')
  const cambiarOnline = (x: boolean) => correr('online', async () => {
    const cfg = await panel.guardarConfig({ modulo: 'ALQUILERES', senaOnline: x })
    setOnline(!!cfg?.senaOnline)
    return x ? 'Listo: tu sitio ofrece pagar la seña con Mercado Pago.' : 'Tu sitio ya no cobra la seña online.'
  }, 'No se guardó. Probá de nuevo en un rato.')

  return (
    <Seccion titulo="Cobrar la seña con Mercado Pago" bajada="La plata va directo a tu cuenta. Cuando pagan la seña, la reserva queda confirmada sola y te avisamos.">
      {fallo ? (
        <div>
          <p role="alert" className="rv-error" style={{ margin: '0 0 10px' }}>{fallo}</p>
          <button type="button" className="rv-btn" onClick={cargar}>Reintentar</button>
        </div>
      ) : !mp ? (
        <p role="status" className="rv-ayuda" style={{ margin: 0 }}>Viendo tu cuenta de Mercado Pago…</p>
      ) : (
        <>
          <div className="alc-mp">
            <span className="rv-kpi-ico" aria-hidden><Wallet size={16} strokeWidth={1.6} /></span>
            <span className="rv-item-cuerpo">
              <span className="rv-item-titulo" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', whiteSpace: 'normal' }}>
                {mp.conectado ? mp.cuenta ?? 'Tu cuenta' : 'Conectá tu cuenta'} {mp.conectado ? <Chip tono="ok"><CircleCheck size={12} aria-hidden /> Conectada</Chip> : <Chip tono="aviso">Sin conectar</Chip>}
              </span>
              <span className="rv-item-sub" style={{ whiteSpace: 'normal' }}>{mp.conectado ? 'Es la misma cuenta para todo Órbita.' : 'Te lleva a Mercado Pago, aceptás y volvés. Hasta entonces, la seña se registra a mano.'}</span>
            </span>
            {mp.conectado
              ? <BotonConfirmar pregunta="¿Desconectar? Las señas se van a registrar a mano." si="Sí, desconectar" onConfirmar={() => void desconectar()}><Unplug size={14} aria-hidden /> {ocupado === 'desconectar' ? 'Desconectando…' : 'Desconectar'}</BotonConfirmar>
              : <button type="button" className="rv-btn rv-btn--primario" disabled={ocupado !== null} onClick={() => void conectar()}><PlugZap size={15} aria-hidden /> {ocupado === 'conectar' ? 'Abriendo…' : 'Conectar Mercado Pago'}</button>}
          </div>
          {mp.conectado && (pideSena
            ? <FilaSwitch titulo="Cobrar la seña online" ayuda="Tu sitio ofrece pagarla apenas reservan. Quien prefiera, puede seguir transfiriéndote." on={online} onChange={x => void cambiarOnline(x)} />
            : <p className="rv-ayuda" style={{ margin: '12px 0 0' }}>Para cobrar online, primero elegí arriba cuánto es la seña y guardá.</p>)}
          {aviso && <p role={aviso.error ? 'alert' : 'status'} className={aviso.error ? 'rv-error' : 'rv-ayuda'} style={{ margin: '12px 0 0' }}>{aviso.texto}</p>}
        </>
      )}
    </Seccion>
  )
}
