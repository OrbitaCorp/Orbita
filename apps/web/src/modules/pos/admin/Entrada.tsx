// Cómo se entra a la caja. Con internet, como a cualquier panel: con la sesión del equipo. Sin internet no hay forma de
// renovar la sesión (vive en el servidor), pero si en este dispositivo ya se vendió están los productos y se sabe quién
// era: se entra igual y lo que se haga queda en la cola. La API vuelve a pedir la sesión antes de guardar nada.
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { esDePos } from '@/lib/reservas/destinoPanel'
import { currentSlug } from '@/lib/tenant'
import { PageLoader } from '@/components/PageLoader'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import { EstiloReservas } from '@/design-system/reservas/estilo'
import { abrirLocal, type Guardado, type Local, type Mostrador } from '../datos/local'
import { puedeEntrarSinSesion, quienDe } from '../datos/quien'
import type { Quien } from '../datos/tipos'
import { prepararSinInternet } from '../datos/sinInternet'
import { PosProvider } from './usePos'
import Panel from './Panel'

/** Cuánto se espera a la sesión antes de abrir con lo guardado. */
const PACIENCIA_MS = 4_000

/** ¿Contesta la API? Si contesta y no hay sesión, es que hay que entrar de nuevo; si no contesta, no se sabe. */
async function contestaLaApi(): Promise<boolean> {
  try { return (await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'}/health`, { signal: AbortSignal.timeout(6_000) })).ok } catch { return false }
}

export default function Entrada() {
  const { status, user } = useAuth()
  const [abierto, setAbierto] = useState<{ local: Local; clave: string; g: Guardado } | null>(null)
  const [tardo, setTardo] = useState(false)
  // Con "anónimo" no alcanza para mandar al login: también queda así si la API no contestó.
  // Quién tiene la caja abierta. Una vez abierta no se mueve hasta que cierre sesión: si la sesión llega tarde o se vence
  // en medio de una venta, lo que está en pantalla sigue ahí (el motor avisa y junta lo que falta mandar).
  const [adentro, setAdentro] = useState<Quien | null>(null)
  const [api, setApi] = useState<boolean | 'preguntando'>('preguntando')

  useEffect(() => {
    const clave = currentSlug() ?? 'panel'
    void abrirLocal(clave).then(async local => setAbierto({ local, clave, g: await local.leer() }))
    void prepararSinInternet()
    const reloj = setTimeout(() => setTardo(true), navigator.onLine ? PACIENCIA_MS : 300)
    return () => clearTimeout(reloj)
  }, [])
  useEffect(() => {
    if (status !== 'anonymous') return
    let vigente = true
    void contestaLaApi().then(c => { if (vigente) setApi(c) })
    return () => { vigente = false }
  }, [status])

  const negocio = user?.type === 'member' ? user.business : null
  const deOtroRubro = !!negocio && !esDePos(negocio.industry, negocio.subrubros)
  // Un negocio que no es de mostrador no tiene nada que hacer acá: a su panel.
  useEffect(() => { if (deOtroRubro) window.location.replace('/panel') }, [deOtroRubro])

  const conSesion = deOtroRubro || (user?.type === 'member' && user.member.hasTempPassword) ? null : quienDe(user)
  const guardada = abierto && puedeEntrarSinSesion(abierto.g) ? abierto.g.quien : null
  const sinSesion = status === 'anonymous' ? api === false : status === 'loading' && tardo
  const entra = conSesion ?? adentro ?? (sinSesion ? guardada : null)
  if (entra && entra.miembroId !== adentro?.miembroId) setAdentro(entra)

  if (!abierto || deOtroRubro) return <PageLoader visible message="Abriendo la caja…" />
  if (entra) return <Caja key={entra.miembroId} local={abierto.local} clave={abierto.clave} quien={entra} alSalir={() => abierto.local.olvidar().catch(() => {})} />
  // Con sesión pero sin poder entrar todavía (contraseña temporal), o sin sesión: lo resuelve el mismo guardia de los otros paneles.
  if (status === 'authenticated' || (status === 'anonymous' && api === true)) return <RequireAuth type="member">{null}</RequireAuth>
  if (status === 'anonymous' ? api === false : tardo && !navigator.onLine) {
    return <Aviso titulo="No pudimos abrir la caja" texto="Hace falta internet la primera vez que se abre en este dispositivo. Después vas a poder vender aunque se corte." />
  }
  return <PageLoader visible message="Abriendo la caja…" />
}

function Caja({ local, clave, quien, alSalir }: { local: Local; clave: string; quien: Quien; alSalir: () => Promise<void> }) {
  const [listo, setListo] = useState<{ mostrador: Mostrador | null } | null>(null)
  useEffect(() => {
    let vigente = true
    void (async () => {
      let mostrador: Mostrador | null = null
      try {
        const g = await local.leer()
        // Lo guardado puede ser de otro negocio (misma computadora, otra cuenta): se olvida, salvo sus ventas sin mandar.
        if (g.quien && g.quien.negocioId !== quien.negocioId) await local.olvidar()
        else mostrador = g.mostrador
        await local.guardarQuien(quien)
      } catch { /* sin lugar para guardar: se vende con internet */ }
      if (vigente) setListo({ mostrador })
    })()
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `quien` se arma en cada dibujo; quién es lo dice su id (la key).
  }, [local, quien.miembroId])
  if (!listo) return <PageLoader visible message="Abriendo la caja…" />
  return (
    <PosProvider local={local} clave={clave} quien={quien} mostradorGuardado={listo.mostrador}
      mientras={(falla, probar) => (falla
        ? <Aviso titulo="No pudimos abrir la caja" texto={falla} accion={<button type="button" className="rv-btn rv-btn--primario" onClick={probar}>Probar de nuevo</button>} />
        : <PageLoader visible message="Abriendo la caja…" />)}>
      <Panel alSalir={alSalir} />
    </PosProvider>
  )
}

function Aviso({ titulo, texto, accion }: { titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <div className="rv" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--color-surface)' }}>
      <EstiloReservas />
      <div role="alert" style={{ display: 'grid', gap: 14, justifyItems: 'center', textAlign: 'center', maxWidth: 420 }}>
        <OrbitaLogo size={48} />
        <h1 className="rv-h2">{titulo}</h1>
        <p className="rv-bajada" style={{ margin: 0 }}>{texto}</p>
        {accion ?? <button type="button" className="rv-btn rv-btn--primario" onClick={() => window.location.reload()}>Probar de nuevo</button>}
      </div>
    </div>
  )
}
