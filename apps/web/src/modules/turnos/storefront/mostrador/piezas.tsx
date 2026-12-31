// Las piezas que comparten las vistas del mostrador (MostradorReal.tsx): quién sos, el pedido que espera al negocio y
// el seguimiento de cómo va.
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Loader } from '@/design-system/components/Loader'
import { ReservasApiError } from '@/lib/reservasApi/cliente'
import { mostrador, type MiMostrador, type MiPedido, type PaginaMostrador } from '@/lib/reservasApi/turnos'
import type { RubroTurnos } from '@/modules/turnos/datos'
import type { TemaNegocio } from '../tema'
import { DATOS_VACIOS, validar } from '../reserva/PasoDatos'
import { BotonCarga, Campo } from '../reserva/piezas'
import type { Memoria } from './memoria'

export type Vista = 'puntos' | 'llegada' | 'membresia'

export interface Ctx {
  slug: string
  rubro: RubroTurnos
  t: TemaNegocio
  pagina: PaginaMostrador
  memoria: Memoria
  recordar: (x: Partial<Memoria>) => void
  /** Lo suyo. null: todavía no llegó, o no se sabe quién es (sin `memoria.sesion`). */
  mio: MiMostrador | null
  releer: () => void
  volver: () => void
}

export const mensajeDe = (e: unknown, otro: string) => (e instanceof Error && e.message ? e.message : otro)

const CADA_MS = 4_000

/**
 * Un pedido y cómo va: mientras espera la respuesta del negocio se vuelve a preguntar, con la página a la vista.
 * `token` es el que quedó en la memoria: al volver a abrir la página se retoma. Contestado, sale de la memoria pero la
 * respuesta queda a la vista hasta que se vaya. Para sacarlo antes, `setPedido(null)` además de olvidarlo.
 */
export function usePedido(slug: string, token: string | undefined, olvidar: () => void) {
  const [pedido, setPedido] = useState<MiPedido | null>(null)
  const actual = pedido && (!token || pedido.token === token) ? pedido : null
  const espera = !!token && (!actual || actual.estado === 'PENDIENTE')
  useEffect(() => {
    if (!token || !espera) return
    let vivo = true
    const ver = () => {
      if (document.visibilityState !== 'visible') return
      mostrador(slug).pedido(token).then(
        p => { if (vivo) setPedido(p) },
        // Ya no existe: se olvida. Un corte de internet no: se vuelve a preguntar.
        (e: unknown) => { if (vivo && e instanceof ReservasApiError && e.status === 404) olvidar() },
      )
    }
    if (!actual) ver()
    const x = window.setInterval(ver, CADA_MS)
    document.addEventListener('visibilitychange', ver)
    return () => { vivo = false; window.clearInterval(x); document.removeEventListener('visibilitychange', ver) }
    // `actual` no va: con cada respuesta se reiniciaría el reloj.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, token, espera, olvidar])
  const contestado = !!actual && actual.estado !== 'PENDIENTE' && actual.estado !== 'CODIGO'
  useEffect(() => { if (contestado) olvidar() }, [contestado, olvidar])
  return [actual, setPedido] as const
}

/** El pedido que espera al negocio: el número que ven los dos y, si se arrepiente, cómo sacarlo. */
export function EnEspera({ slug, pedido, titulo, children, cancelar = 'Cancelar', onCancelado }: {
  slug: string; pedido: MiPedido; titulo: string; children: ReactNode; cancelar?: string; onCancelado: () => void
}) {
  const [sacando, setSacando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sacar = async () => {
    setSacando(true); setError(null)
    try {
      await mostrador(slug).cancelar(pedido.token)
      onCancelado()
    } catch (e) {
      setError(mensajeDe(e, 'No pudimos cancelarlo. Probá de nuevo.'))
      setSacando(false)
    }
  }
  return (
    <div className="tumo-bloque tumo-espera tur-entra">
      <h2 className="tur-h tumo-sub">{titulo}</h2>
      <p className="tumo-numero tur-num" aria-label={`Tu número es ${pedido.numero.split('').join(' ')}`}>{pedido.numero}</p>
      <div className="tumo-txt">{children}</div>
      <p className="tumo-latido" role="status"><span aria-hidden /> Esperando al negocio</p>
      <button type="button" className="tur-enlace" disabled={sacando} onClick={() => void sacar()}>{cancelar}</button>
      {error && <p role="alert" className="tumo-error">{error}</p>}
    </div>
  )
}

/** Un aviso corto, bueno o malo, arriba de lo que sigue. */
export function Aviso({ children, malo }: { children: ReactNode; malo?: boolean }) {
  return <p role={malo ? 'alert' : 'status'} className="tumo-bloque tumo-aviso tur-entra" data-malo={!!malo}>{children}</p>
}

/** Nombre, teléfono y, si hace falta, correo. Entrega los datos ya revisados. */
export function QuienEs({ boton, conEmail, children, enviar }: { boton: string; conEmail?: boolean; children?: ReactNode; enviar: (q: { nombre: string; telefono: string; email?: string }) => Promise<void> }) {
  const [d, setD] = useState({ nombre: '', tel: '', email: '' })
  const [probo, setProbo] = useState(false)
  const [tocados, setTocados] = useState<Record<string, boolean>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const errores = validar({ ...DATOS_VACIOS, ...d })
  const ver = (k: 'nombre' | 'tel' | 'email') => (probo || tocados[k] ? errores[k] : undefined)
  const tocar = (k: string) => () => setTocados(x => ({ ...x, [k]: true }))
  const seguir = async () => {
    setProbo(true)
    const falta = (['nombre', 'tel', 'email'] as const).find(k => errores[k])
    if (falta) { document.getElementById(`tumo-${falta}`)?.focus(); return }
    setEnviando(true); setError(null)
    try {
      await enviar({ nombre: d.nombre.trim(), telefono: d.tel.trim(), ...(d.email.trim() ? { email: d.email.trim() } : {}) })
    } catch (e) {
      setError(mensajeDe(e, 'No salió. Probá de nuevo.'))
      setEnviando(false)
    }
  }
  return (
    <form noValidate className="tumo-form" onSubmit={e => { e.preventDefault(); if (!enviando) void seguir() }}>
      <Campo id="tumo-nombre" label="Nombre y apellido" valor={d.nombre} onChange={v => setD({ ...d, nombre: v })} onBlur={tocar('nombre')} error={ver('nombre')} autoComplete="name" autoCapitalize="words" maxLength={120} />
      <Campo id="tumo-tel" label="Celular" valor={d.tel} onChange={v => setD({ ...d, tel: v })} onBlur={tocar('tel')} error={ver('tel')} tipo="tel" inputMode="tel" autoComplete="tel-national" prefijo="+54" placeholder="11 5555 5555" maxLength={20} ayuda="El mismo con el que reservás." />
      {conEmail && <Campo id="tumo-email" label="Email" opcional valor={d.email} onChange={v => setD({ ...d, email: v })} onBlur={tocar('email')} error={ver('email')} tipo="email" inputMode="email" autoComplete="email" autoCapitalize="none" maxLength={200} ayuda="Para avisarte cuando quede activa y antes de que venza." />}
      {children}
      {error && <p role="alert" className="tumo-error">{error}</p>}
      <BotonCarga type="submit" cargando={enviando} textoCargando="Un momento…" className="tur-btn--ancho">{boton}</BotonCarga>
    </form>
  )
}

/** Confirmar quién es: con el código que le llega al correo o con el negocio enfrente. Así nadie ve los puntos de otro. */
export function Identificarse({ slug, pagina, memoria, recordar }: Pick<Ctx, 'slug' | 'pagina' | 'memoria' | 'recordar'>) {
  const olvidar = useCallback(() => recordar({ entrar: undefined }), [recordar])
  const [pedido, setPedido] = usePedido(slug, memoria.entrar, olvidar)
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState<'codigo' | 'local' | null>(null)
  const [error, setError] = useState<string | null>(null)

  // El negocio dijo que sí (o el código estaba bien): desde acá el celular se acuerda.
  const sesion = pedido?.estado === 'ACEPTADO' ? pedido.sesion : null
  useEffect(() => { if (sesion) recordar({ sesion, entrar: undefined }) }, [sesion, recordar])

  const probar = async (que: 'codigo' | 'local', f: () => Promise<MiPedido>) => {
    setEnviando(que); setError(null)
    try { setPedido(await f()) } catch (e) { setError(mensajeDe(e, 'No salió. Probá de nuevo.')) } finally { setEnviando(null) }
  }

  if (memoria.entrar && !pedido) return <div role="status" aria-label="Abriendo"><Loader /></div>

  if (pedido?.estado === 'PENDIENTE') {
    return (
      <EnEspera slug={slug} pedido={pedido} titulo="Mostrá este número en el mostrador" onCancelado={() => { setPedido(null); olvidar() }}>
        <p>Cuando te confirmen, esta página sigue sola. Es por única vez en este celular.</p>
      </EnEspera>
    )
  }

  if (pedido?.estado === 'CODIGO') {
    return (
      <div className="tumo-bloque tur-entra">
        <h2 className="tur-h tumo-sub">Falta confirmar que sos vos</h2>
        <p className="tumo-txt">Si el negocio tiene tu correo, te mandamos un código de 6 números.</p>
        <form noValidate className="tumo-form" onSubmit={e => { e.preventDefault(); if (/^\d{6}$/.test(codigo) && !enviando) void probar('codigo', () => mostrador(slug).codigo(pedido.token, codigo)) }}>
          <Campo id="tumo-codigo" label="Código" valor={codigo} onChange={v => setCodigo(v.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={12} error={error ?? undefined} />
          <BotonCarga type="submit" cargando={enviando === 'codigo'} textoCargando="Mirando…" disabled={codigo.length !== 6 || !!enviando} className="tur-btn--ancho">Entrar</BotonCarga>
          {pagina.mostrador && (
            <BotonCarga cargando={enviando === 'local'} textoCargando="Un momento…" disabled={!!enviando} className="tur-btn--sec tur-btn--ancho" onClick={() => void probar('local', () => mostrador(slug).enElLocal(pedido.token))}>
              No me llegó: que me confirmen acá
            </BotonCarga>
          )}
        </form>
        <button type="button" className="tur-enlace" onClick={() => { setCodigo(''); setError(null); setPedido(null); olvidar() }}>Cambiar mis datos</button>
      </div>
    )
  }

  return (
    <>
      {pedido?.estado === 'RECHAZADO' && <Aviso malo>El negocio no pudo confirmar que eras vos. Revisá el nombre y el celular.</Aviso>}
      {pedido?.estado === 'VENCIDO' && <Aviso malo>Pasó mucho tiempo y el pedido venció. Empezá de nuevo.</Aviso>}
      <div className="tumo-bloque">
        <h2 className="tur-h tumo-sub">Decinos quién sos</h2>
        <p className="tumo-txt">Con los datos que ya le diste al negocio. No hace falta crear una cuenta.</p>
        <QuienEs boton="Seguir" enviar={async q => { const p = await mostrador(slug).entrar(q); setPedido(p); recordar({ entrar: p.token }) }} />
      </div>
    </>
  )
}
