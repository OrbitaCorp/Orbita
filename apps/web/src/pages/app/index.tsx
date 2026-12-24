import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { AlertCircle, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { AuthError } from '@/lib/auth/authClient'
import { apexUrl, sesionViajaASubdominios, tenantUrl } from '@/lib/tenant'
import { destinoDeEntrada, pedidoDeLaUrl } from '@/lib/app/destino'
import { cuentaDe } from '@/lib/app/cuenta'
import type { ElegirEspacio as OpcionesDeEspacio } from '@/lib/auth/espacios'
import { ElegirEspacio } from '@/components/cuenta/ElegirEspacio'
import { anchoDeLaTarjeta } from '@/components/cuenta/rubrosDeEspacios'
import { avisarALaApp } from '@/lib/app/puente'
import { useDatosDeApp } from '@/lib/app/enApp'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import { EscenaEspacial } from '@/design-system/EscenaEspacial'
import { EstiloTurnos } from '@/modules/turnos/_shared/orbita/estilo'

// ─── La puerta de la app de Órbita (iOS y Android) ──────────────────────────
//
// Es lo primero que abre la app (apps/mobile): orbita.site/app. Una sola
// pantalla para todos los rubros y para todos los que tienen un panel:
//
//   - Si ya hay una sesión viva en el teléfono, no muestra nada y va derecho al
//     panel que le toca (lib/app/destino.ts): cada vez que se abre la app.
//   - Si no hay sesión, pide usuario y contraseña, y después va al mismo lugar.
//
// Al equipo de Órbita, además, el código que llega por mail: una vez por
// teléfono. Desde ahí la app le pide la huella, la cara o el patrón cada vez
// que se abre, en vez de todo eso (apps/mobile/src/bloqueo). Por eso esta
// pantalla le avisa a la app de quién es la sesión y si la persona recién entró
// con su contraseña: a esa no se le pide además la huella.
//
// La sesión es la misma de la web (cookie httpOnly de refresh, ver
// lib/auth/bff.ts): la app no guarda contraseñas ni tokens por su cuenta.
//
// En qué se diferencia de /login, a propósito:
//   - No ofrece crear una cuenta ni lleva a los planes: las tiendas de apps no
//     permiten vender un servicio digital adentro de una app por fuera de su
//     sistema de pagos. La cuenta se crea en la web.
//   - No tiene "Continuar con Google": Google rechaza el inicio de sesión
//     dentro de la vista web de una app.
//   - No tiene "Atrás" a la portada: en la app no hay portada.
//   - Los saltos son con `location.replace`: el botón atrás de Android no
//     vuelve a una pantalla que ya no corresponde.
//
// También abre en un navegador común (sirve para probarla), pero no se indexa.
// El contrato completo con la app está en apps/mobile/README.md.

const URLS = { urlDelNegocio: tenantUrl, urlDeOrbita: apexUrl }

export default function EntradaDeLaApp() {
  const { status, user, login, verifyPlatformAdminCode } = useAuth()
  const app = useDatosDeApp()

  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [verClave, setVerClave] = useState(false)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  // Cuenta bloqueada (403) o demasiados intentos (429): reintentar enseguida no
  // sirve. Se habilita de nuevo cuando la persona cambia el email o la contraseña.
  const [bloqueado, setBloqueado] = useState(false)
  // Segundo paso del equipo de Órbita: la contraseña ya está bien y falta el
  // código que llegó por mail (RBT-647).
  const [emailDelCodigo, setEmailDelCodigo] = useState<string | null>(null)
  const [codigo, setCodigo] = useState('')
  // La misma cuenta tiene más de un negocio (lib/auth/espacios.ts): la contraseña
  // ya está bien y falta elegir a cuál entrar.
  const [opciones, setOpciones] = useState<OpcionesDeEspacio | null>(null)

  const idEmail = useId()
  const idClave = useId()
  const idCodigo = useId()
  const idError = useId()

  const contenido = useRef<HTMLElement>(null)
  useBotonALaVista(contenido)
  // Hay un intento de entrar en curso o recién aceptado. Va en una referencia y
  // se prende ANTES de mandar la contraseña: la sesión aparece mientras todavía
  // se espera la respuesta, y el aviso a la app sale en ese mismo instante.
  const entrandoConClave = useRef(false)

  // Al tocar una notificación, la app abre /app?ir=<pantalla>&negocio=<subdominio>:
  // con sesión va derecho a esa pantalla, y sin sesión, después de entrar.
  const [pedido] = useState(() => (typeof window === 'undefined' ? null : pedidoDeLaUrl(window.location.search)))

  // Con sesión (la que ya estaba, o la que se acaba de crear al entrar), a su panel.
  const destino = status === 'authenticated' && user ? destinoDeEntrada(user, { ...URLS, viajaASubdominios: sesionViajaASubdominios() }, pedido) : null
  const urlDestino = destino?.tipo === 'ir' ? destino.url : null
  const sinPanel = destino?.tipo === 'sin-panel'
  const cuenta = status === 'authenticated' ? cuentaDe(user) : null

  useEffect(() => {
    if (!urlDestino) return
    // Primero de quién es la sesión: la app decide si pide la huella antes de mostrar el panel.
    if (cuenta) avisarALaApp({ tipo: 'cuenta', de: cuenta, recien: entrandoConClave.current })
    avisarALaApp({ tipo: 'entrada', estado: 'redirigiendo' })
    window.location.replace(urlDestino)
  }, [urlDestino, cuenta])

  // Sin sesión: la app ya puede sacar su pantalla de carga y mostrar el formulario.
  useEffect(() => {
    if (status === 'anonymous' || sinPanel) avisarALaApp({ tipo: 'entrada', estado: 'formulario' })
  }, [status, sinPanel])

  function alEditar(guardar: (v: string) => void) {
    return (v: string) => {
      guardar(v)
      if (bloqueado) setBloqueado(false)
    }
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!email.trim() || !clave) {
      setError('Ingresá tu email y tu contraseña.')
      return
    }
    setEnviando(true)
    entrandoConClave.current = true
    try {
      const resultado = await login(email.trim(), clave)
      if (resultado.type === 'platform_admin_mfa_required') {
        // Todavía no entró: falta el código.
        entrandoConClave.current = false
        setEmailDelCodigo(resultado.email)
        setEnviando(false)
      } else if (resultado.type === 'elegir_espacio') {
        // Tampoco entró todavía: le falta elegir el negocio. De ahí va derecho a su panel.
        entrandoConClave.current = false
        setOpciones(resultado)
        setClave('')
        setEnviando(false)
      }
      // Si entró, el efecto de arriba lo lleva a su panel; el botón queda en
      // "Entrando…" hasta que cambia la página.
    } catch (err) {
      // El backend contesta lo mismo para una contraseña mal y para un email
      // que no existe, a propósito: no se puede (ni se debe) distinguir.
      if (err instanceof AuthError && err.status === 429) {
        setError('Demasiados intentos. Esperá unos minutos y probá de nuevo.')
        setBloqueado(true)
      } else if (err instanceof AuthError && err.status === 403) {
        setError(err.message || 'La cuenta está bloqueada por intentos fallidos. Probá de nuevo más tarde.')
        setBloqueado(true)
      } else if (err instanceof AuthError && err.status === 401) {
        setError('El email o la contraseña no son correctos.')
      } else {
        setError('No pudimos conectar. Revisá tu conexión y probá de nuevo.')
      }
      entrandoConClave.current = false
      setEnviando(false)
    }
  }

  async function verificarCodigo(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!emailDelCodigo || codigo.length !== 6) {
      setError('Ingresá el código de 6 dígitos que te mandamos por mail.')
      return
    }
    setEnviando(true)
    entrandoConClave.current = true
    try {
      await verifyPlatformAdminCode(emailDelCodigo, codigo)
    } catch (err) {
      setError(err instanceof AuthError ? err.message || 'El código no es válido o ya venció.' : 'No pudimos verificar el código. Probá de nuevo.')
      entrandoConClave.current = false
      setEnviando(false)
    }
  }

  const resolviendo = status === 'loading' || !!urlDestino
  const mensajeDeError = error || (sinPanel ? 'Esta cuenta no tiene un panel para administrar.' : '')

  return (
    <div className="tuo-espacio ap-pantalla">
      <Head>
        <title>Órbita</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="theme-color" content="#000000" />
      </Head>
      <EstiloTurnos />
      <style>{CSS}</style>
      <div className="ap-cielo" aria-hidden="true">
        <EscenaEspacial planeta={false} oscuro />
      </div>

      <main className="ap-contenido" ref={contenido}>
        <div className="ap-marca">
          <OrbitaLogo size={60} />
          <span className="ap-nombre">Órbita</span>
        </div>

        {resolviendo ? (
          <p className="ap-estado" role="status">{urlDestino ? 'Entrando a tu panel…' : 'Un momento…'}</p>
        ) : emailDelCodigo ? (
          <form className="ap-tarjeta" onSubmit={verificarCodigo} noValidate>
            <h1 className="ap-titulo">Verificá tu acceso</h1>
            <p className="ap-bajada">Te mandamos un código a {emailDelCodigo}.</p>

            {mensajeDeError && <Aviso id={idError} texto={mensajeDeError} />}

            <div className="ap-campo">
              <label htmlFor={idCodigo}>Código de verificación</label>
              <div className="ap-caja">
                <ShieldCheck className="ap-icono" size={18} strokeWidth={1.6} aria-hidden="true" />
                <input
                  id={idCodigo}
                  className="ds-field"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  enterKeyHint="go"
                  maxLength={6}
                  placeholder="000000"
                  value={codigo}
                  onChange={e => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  aria-invalid={!!mensajeDeError}
                  aria-describedby={mensajeDeError ? idError : undefined}
                />
              </div>
            </div>

            <button type="submit" className="ds-hover ap-boton" disabled={enviando}>
              {enviando ? 'Verificando…' : 'Verificar y entrar'}
            </button>
            <button
              type="button"
              className="ds-hover ap-secundario"
              onClick={() => { setEmailDelCodigo(null); setCodigo(''); setError('') }}
            >
              Volver
            </button>
          </form>
        ) : opciones ? (
          <div className="ap-tarjeta" style={{ maxWidth: anchoDeLaTarjeta(opciones.espacios.length) }}>
            <h1 className="ap-titulo">¿A cuál querés entrar?</h1>
            <p className="ap-bajada">Tu cuenta tiene más de un negocio.</p>
            <ElegirEspacio opciones={opciones} onVolver={() => { setOpciones(null); setError('') }} />
          </div>
        ) : (
          <form className="ap-tarjeta" onSubmit={entrar} noValidate>
            <h1 className="ap-titulo">Ingresá a tu negocio</h1>
            <p className="ap-bajada">Con el mismo email y contraseña que usás en la web.</p>

            {mensajeDeError && <Aviso id={idError} texto={mensajeDeError} />}

            <div className="ap-campo">
              <label htmlFor={idEmail}>Email</label>
              <div className="ap-caja">
                <Mail className="ap-icono" size={18} strokeWidth={1.6} aria-hidden="true" />
                <input
                  id={idEmail}
                  className="ds-field"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="tu@email.com"
                  value={email}
                  onChange={e => alEditar(setEmail)(e.target.value)}
                  aria-invalid={!!mensajeDeError}
                  aria-describedby={mensajeDeError ? idError : undefined}
                />
              </div>
            </div>

            <div className="ap-campo">
              <label htmlFor={idClave}>Contraseña</label>
              <div className="ap-caja">
                <Lock className="ap-icono" size={18} strokeWidth={1.6} aria-hidden="true" />
                <input
                  id={idClave}
                  className="ds-field ap-con-boton"
                  type={verClave ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  placeholder="Tu contraseña"
                  value={clave}
                  onChange={e => alEditar(setClave)(e.target.value)}
                  aria-invalid={!!mensajeDeError}
                  aria-describedby={mensajeDeError ? idError : undefined}
                />
                <button
                  type="button"
                  className="ds-hover ap-ojo"
                  onClick={() => setVerClave(v => !v)}
                  aria-label={verClave ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
                  aria-pressed={verClave}
                >
                  {verClave ? <EyeOff size={19} strokeWidth={1.6} aria-hidden="true" /> : <Eye size={19} strokeWidth={1.6} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button type="submit" className="ds-hover ap-boton" disabled={enviando || bloqueado}>
              {enviando ? 'Entrando…' : bloqueado ? 'Bloqueado por un rato' : 'Ingresar'}
            </button>

            <Link href="/forgot-password" className="ds-link ap-olvide">¿Olvidaste tu contraseña?</Link>
          </form>
        )}

        {app && <p className="ap-version">Órbita {app.version}</p>}
      </main>
    </div>
  )
}

/**
 * Con el teclado abierto en una pantalla baja (la tablet acostada), el
 * navegador corre la página lo justo para mostrar el campo y el botón para
 * entrar quedaba abajo del teclado. Al enfocar un campo, y cada vez que el
 * teclado cambia el alto de la pantalla, se corre lo que falta para que el
 * botón también se vea, sin que el campo se vaya por arriba.
 */
function useBotonALaVista(contenedor: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const raiz = contenedor.current
    if (!raiz) return
    let espera: ReturnType<typeof setTimeout> | undefined
    const acomodar = () => {
      const campo = document.activeElement
      if (!(campo instanceof HTMLInputElement) || !raiz.contains(campo)) return
      const boton = campo.form?.querySelector<HTMLElement>('button[type="submit"]')
      if (!boton) return
      const visible = window.visualViewport
      const techo = (visible?.offsetTop ?? 0) + 12
      const piso = (visible ? visible.offsetTop + visible.height : window.innerHeight) - 12
      const falta = boton.getBoundingClientRect().bottom - piso
      const margen = campo.getBoundingClientRect().top - techo
      const correr = Math.min(falta, margen)
      if (correr <= 0) return
      const sinMovimiento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      window.scrollBy({ top: correr, behavior: sinMovimiento ? 'auto' : 'smooth' })
    }
    // El teclado tarda en terminar de subir: se mide cuando la pantalla ya se achicó.
    const programar = () => {
      clearTimeout(espera)
      espera = setTimeout(acomodar, 180)
    }
    raiz.addEventListener('focusin', programar)
    window.visualViewport?.addEventListener('resize', programar)
    window.addEventListener('resize', programar)
    return () => {
      clearTimeout(espera)
      raiz.removeEventListener('focusin', programar)
      window.visualViewport?.removeEventListener('resize', programar)
      window.removeEventListener('resize', programar)
    }
  }, [contenedor])
}

function Aviso({ id, texto }: { id: string; texto: string }) {
  return (
    <div id={id} className="ap-aviso" role="alert">
      <AlertCircle size={16} strokeWidth={1.8} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
      <span>{texto}</span>
    </div>
  )
}

// El mismo lienzo del login y del alta: fondo negro con el cielo de estrellas.
// `.tuo-espacio` (EstiloTurnos) redefine los tokens de color a la paleta
// oscura, así que el formulario se pinta solo.
//
// Medidas pensadas para el dedo: campos y botón de 52px, objetivos táctiles de
// 44px como mínimo, y 16px de letra en los campos (con menos, iOS hace zoom al
// enfocarlos). `100dvh` y no `100vh`: con el teclado abierto la pantalla se
// achica y el formulario tiene que seguir entrando.
const CSS = `
  .ap-pantalla.tuo-espacio { overflow: clip; min-height: 100vh; min-height: 100dvh; background: #000; }
  .ap-cielo { position: absolute; inset: 0; z-index: -1; pointer-events: none; }

  .ap-contenido {
    box-sizing: border-box; min-height: 100vh; min-height: 100dvh;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px;
    padding: max(28px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(28px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
    -webkit-tap-highlight-color: transparent;
  }

  .ap-marca { display: flex; flex-direction: column; align-items: center; gap: 14px; }
  .ap-nombre { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
  .ap-estado { margin: 0; font-size: 15px; color: var(--color-muted); }

  .ap-tarjeta {
    box-sizing: border-box; width: 100%; max-width: 400px;
    display: flex; flex-direction: column; gap: 16px;
    padding: 28px 22px 22px; border-radius: 20px;
    border: 1px solid var(--color-border); background: rgba(8,11,19,0.72);
    -webkit-backdrop-filter: blur(14px) saturate(130%); backdrop-filter: blur(14px) saturate(130%);
    box-shadow: 0 24px 60px rgba(0,0,0,0.45);
  }
  .ap-titulo { margin: 0; font-size: 22px; line-height: 1.25; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); text-align: center; }
  .ap-bajada { margin: -8px 0 4px; font-size: 14px; line-height: 1.5; color: var(--color-muted); text-align: center; overflow-wrap: anywhere; }

  .ap-aviso {
    display: flex; gap: 8px; align-items: flex-start;
    padding: 11px 12px; border-radius: 10px; font-size: 13.5px; line-height: 1.45;
    color: var(--color-error); background: var(--color-error-bg); border: 1px solid rgba(248,113,113,0.3);
  }

  .ap-campo { display: flex; flex-direction: column; gap: 7px; }
  .ap-campo label { font-size: 13px; font-weight: 600; color: var(--color-text); }
  .ap-caja { position: relative; }
  .ap-icono { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--color-subtle); pointer-events: none; }
  .ap-caja input {
    box-sizing: border-box; width: 100%; height: 52px; padding: 0 14px 0 44px;
    border-radius: 12px; border: 1px solid var(--color-border); outline: none;
    background-color: #0B101D !important; color: var(--color-text) !important; color-scheme: dark;
    font-size: 16px; font-family: inherit;
  }
  .ap-caja input.ap-con-boton { padding-right: 54px; }
  .ap-caja input::placeholder { color: var(--color-subtle); }
  /* El autocompletado del navegador pinta el campo de celeste claro: se tapa
     con una sombra interior del color del campo (el fondo no se puede cambiar). */
  .ap-caja input:-webkit-autofill,
  .ap-caja input:-webkit-autofill:hover {
    -webkit-text-fill-color: var(--color-text); caret-color: var(--color-text);
    -webkit-box-shadow: 0 0 0 1000px #0B101D inset !important; box-shadow: 0 0 0 1000px #0B101D inset !important;
    transition: background-color 9999s ease-out 0s;
  }
  .ap-caja input:-webkit-autofill:focus {
    -webkit-text-fill-color: var(--color-text); caret-color: var(--color-text);
    -webkit-box-shadow: 0 0 0 1000px #0B101D inset, 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent) !important;
    box-shadow: 0 0 0 1000px #0B101D inset, 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent) !important;
  }
  .ap-ojo {
    position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
    width: 44px; height: 44px; border-radius: 10px; border: none; background: none;
    display: grid; place-items: center; color: var(--color-muted);
  }

  .ap-boton {
    width: 100%; height: 52px; margin-top: 6px; border-radius: 12px; border: none;
    background: var(--color-primary); color: var(--color-on-primary);
    font-size: 16px; font-weight: 700; font-family: inherit;
  }
  .ap-boton:disabled { background: var(--color-surface-alt); color: var(--color-muted); }
  .ap-secundario {
    width: 100%; min-height: 44px; border-radius: 12px; border: none; background: none;
    color: var(--color-muted); font-size: 14px; font-weight: 500; font-family: inherit;
  }
  .ap-olvide {
    align-self: center; display: inline-flex; align-items: center; min-height: 44px; padding: 0 10px;
    font-size: 14px; font-weight: 500; color: var(--color-primary-h); text-decoration: none;
  }
  .ap-version { margin: 0; font-size: 12px; color: var(--color-subtle); }

  /* Pantalla baja (teclado abierto, o el teléfono acostado): se arranca desde
     arriba para que el formulario no quede cortado por los dos lados. */
  @media (max-height: 560px) {
    .ap-contenido { justify-content: flex-start; gap: 16px; }
    .ap-marca { flex-direction: row; gap: 12px; }
  }
  /* Más baja todavía (la tablet acostada con el teclado): todo más junto, para
     que el campo y el botón entren a la vez arriba del teclado. */
  @media (max-height: 440px) {
    .ap-contenido { gap: 12px; padding-top: max(12px, env(safe-area-inset-top)); padding-bottom: 12px; }
    .ap-tarjeta { gap: 12px; padding: 20px 18px 16px; }
  }
`
