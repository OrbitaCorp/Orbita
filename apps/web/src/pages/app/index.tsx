import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import Router from 'next/router'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { AuthError } from '@/lib/auth/authClient'
import { urlEnLaPlataforma } from '@/lib/tenant'
import { destinoDeEntrada, pedidoDeLaUrl } from '@/lib/app/destino'
import { cuentaDe } from '@/lib/app/cuenta'
import { avisarALaApp } from '@/lib/app/puente'
import { useDatosDeApp } from '@/lib/app/enApp'
import { CIELO, ESTILO_HORIZONTE } from '@/modules/superadmin/cielo'
import { Horizonte } from '@/modules/superadmin/Horizonte'

// ─── La puerta de la app de Órbita (iOS y Android) ──────────────────────────
//
// Es la entrada de la app (apps/mobile): orbita.site/app. La app es del equipo de
// Órbita (quienes administran la plataforma) y lleva a un solo lugar, el
// superadmin:
//
//   - Si ya hay una sesión del equipo viva en el teléfono, no muestra nada y va
//     derecho al superadmin (lib/app/destino.ts). Es lo que pasa en cada apertura
//     de la 1.0.0 y la 1.0.1; desde la 1.0.2, con la sesión hecha, la app abre
//     directamente el superadmin y acá llega solo si la sesión ya no estaba.
//   - Si no hay sesión, pide email y contraseña, y el código que llega por
//     mail: una vez por teléfono. Desde ahí la app pide la huella, la cara o el
//     patrón cada vez que se abre, en vez de todo eso (apps/mobile/src/bloqueo).
//     Por eso esta pantalla le avisa a la app que hay una sesión del equipo y si
//     la persona recién entró con su contraseña: a esa no se le pide además la
//     huella.
//   - La cuenta de un negocio no entra: se le dice que su panel está en el
//     navegador y, si la sesión llegó a abrirse con este formulario, se cierra.
//     La que ya estaba abierta (alguien que abre /app en su navegador con el
//     panel de su negocio en otra pestaña) no se toca.
//
// La sesión es la misma de la web (cookie httpOnly de refresh, ver
// lib/auth/bff.ts): la app no guarda contraseñas ni tokens por su cuenta.
//
// En qué se diferencia de /login, a propósito:
//   - No ofrece crear una cuenta ni lleva a los planes: no es para clientes.
//   - No tiene "Continuar con Google": Google rechaza el inicio de sesión
//     dentro de la vista web de una app.
//   - No tiene "Atrás" a la portada: en la app no hay portada.
//   - Los saltos son con `location.replace`: el botón atrás de Android no
//     vuelve a una pantalla que ya no corresponde.
//
// También abre en un navegador común (sirve para probarla), pero no se indexa.
// El contrato completo con la app está en apps/mobile/README.md.

const URLS = { urlDeOrbita: urlEnLaPlataforma }

const SOLO_EQUIPO = 'Esa cuenta es de un negocio y esta app es solo para el equipo de Órbita. Tu panel está en orbita.site, desde el navegador.'
const SESION_DE_NEGOCIO = 'Tenés abierta la sesión de un negocio. Esta app es solo para el equipo de Órbita: entrá con una cuenta del equipo.'

export default function EntradaDeLaApp() {
  const { status, user, login, logout, verifyPlatformAdminCode } = useAuth()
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

  // Al tocar una notificación, la app abre /app?ir=<pantalla del superadmin>:
  // con sesión va derecho a esa pantalla, y sin sesión, después de entrar.
  const [pedido] = useState(() => (typeof window === 'undefined' ? null : pedidoDeLaUrl(window.location.search)))

  // Con sesión del equipo (la que ya estaba, o la que se acaba de crear al entrar), al superadmin.
  const destino = status === 'authenticated' && user ? destinoDeEntrada(user, URLS, pedido) : null
  const urlDestino = destino?.tipo === 'ir' ? destino.url : null
  // Una sesión que no es del equipo: se muestra el formulario, con el aviso.
  const soloEquipo = destino?.tipo === 'solo-equipo'
  const cuenta = status === 'authenticated' ? cuentaDe(user) : null

  useEffect(() => {
    if (!urlDestino) return
    // Primero que la sesión es del equipo: la app decide si pide la huella antes de mostrar el superadmin.
    if (cuenta) avisarALaApp({ tipo: 'cuenta', de: cuenta, recien: entrandoConClave.current })
    avisarALaApp({ tipo: 'entrada', estado: 'redirigiendo' })
    window.location.replace(urlDestino)
  }, [urlDestino, cuenta])

  // Sin sesión del equipo: la app ya puede sacar su pantalla de carga y mostrar el formulario.
  // Mientras la persona escribe, el panel se va bajando: al entrar ya está.
  useEffect(() => {
    if (status !== 'anonymous' && !soloEquipo) return
    avisarALaApp({ tipo: 'entrada', estado: 'formulario' })
    Router.prefetch('/superadmin').catch(() => {})
  }, [status, soloEquipo])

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
      } else if (resultado.type !== 'platform_admin') {
        // La cuenta de un negocio (o la que tiene que elegir entre varios): acá
        // no entra. Si la sesión llegó a abrirse, se cierra: la app no puede
        // quedar con una sesión que no va a mostrar.
        entrandoConClave.current = false
        if (resultado.type !== 'elegir_espacio') await logout()
        setClave('')
        setError(SOLO_EQUIPO)
        setEnviando(false)
      }
      // Si entró, el efecto de arriba lo lleva al superadmin; el botón queda en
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
  // Mientras se cierra la sesión recién rechazada no se muestra el otro aviso: el botón sigue en "Entrando…".
  const mensajeDeError = error || (soloEquipo && !enviando ? SESION_DE_NEGOCIO : '')

  return (
    <div className="ap-pantalla" data-esperando={resolviendo ? '' : undefined}>
      <Head>
        <title>Órbita</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="theme-color" content={CIELO.fondo} />
      </Head>
      <style>{CSS}</style>
      <header className="ap-cielo">
        <Horizonte />
        <Logo />
        {resolviendo && <p className="ap-estado" role="status">{urlDestino ? 'Entrando…' : 'Un momento…'}</p>}
      </header>

      <main className="ap-contenido" ref={contenido}>
        {resolviendo ? null : emailDelCodigo ? (
          <form className="ap-formulario" onSubmit={verificarCodigo} noValidate>
            <h1 className="ap-titulo">Verificá tu acceso</h1>
            <p className="ap-bajada">Te mandamos un código a {emailDelCodigo}.</p>

            {mensajeDeError && <Aviso id={idError} texto={mensajeDeError} />}

            <div className="ap-campo">
              <label htmlFor={idCodigo}>Código de verificación</label>
              <div className="ap-caja">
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
        ) : (
          <form className="ap-formulario" onSubmit={entrar} noValidate>
            <h1 className="ap-titulo">Equipo de Órbita</h1>
            <p className="ap-bajada">Entrá con tu cuenta del equipo.</p>

            {mensajeDeError && <Aviso id={idError} texto={mensajeDeError} />}

            <div className="ap-campo">
              <label htmlFor={idEmail}>Email</label>
              <div className="ap-caja">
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

        {app && !resolviendo && <p className="ap-version">Órbita {app.version}</p>}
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

/** La marca de public/logo.svg y el nombre con la letra de la portada (Geist 800), en curvas: ya sale dibujado, sin esperar la letra. */
function Logo() {
  return (
    <svg className="ap-logo" viewBox="0 -930 3857 965" role="img" aria-label="Órbita">
      <g transform="translate(-10 -740) scale(25.68)">
        <circle cx="15" cy="15" r="13" fill="none" stroke="#3B82F6" strokeWidth="3.2" strokeDasharray="60 22" strokeLinecap="round" />
        <circle cx="25.5" cy="7.5" r="4" fill="#93C5FD" />
        <circle cx="15" cy="15" r="4.5" fill="#fff" />
      </g>
      <path transform="translate(898)" fill="#fff" d="M394 16Q284 16 204 -29Q125 -74 83 -157Q41 -240 41 -354Q41 -468 83 -552Q125 -635 204 -680Q284 -726 394 -726Q505 -726 584 -680Q662 -635 704 -552Q747 -468 747 -354Q747 -240 704 -157Q662 -74 584 -29Q505 16 394 16ZM394 -126Q449 -126 488 -153Q526 -180 547 -231Q568 -282 568 -354Q568 -426 547 -478Q526 -529 487 -556Q448 -584 393 -584Q339 -584 300 -556Q261 -529 240 -478Q220 -426 220 -354Q220 -282 240 -231Q261 -180 300 -153Q339 -126 394 -126ZM315 -761 372 -915H535L445 -761ZM787 0V-538H952L958 -375L945 -377Q959 -463 992 -500Q1025 -538 1084 -538H1131V-399H1083Q1040 -399 1013 -389Q986 -379 972 -356Q959 -334 959 -295V0ZM1497 12Q1440 12 1400 -12Q1359 -35 1336 -78L1333 0H1167V-710H1339V-461Q1361 -500 1402 -525Q1442 -550 1497 -550Q1565 -550 1614 -515Q1664 -480 1692 -417Q1719 -354 1719 -269Q1719 -184 1692 -121Q1664 -58 1614 -23Q1565 12 1497 12ZM1443 -115Q1487 -115 1514 -156Q1542 -196 1542 -269Q1542 -343 1516 -383Q1489 -423 1444 -423Q1411 -423 1387 -405Q1363 -387 1351 -352Q1339 -318 1339 -269Q1339 -221 1351 -186Q1363 -152 1386 -134Q1410 -115 1443 -115ZM1762 0V-538H1934V0ZM1759 -598V-726H1937V-598ZM2224 0Q2137 0 2096 -40Q2056 -81 2056 -170V-664H2228V-192Q2228 -153 2244 -138Q2261 -124 2295 -124H2369V0ZM1967 -414V-538H2369V-414ZM2587 12Q2503 12 2449 -27Q2395 -66 2395 -135Q2395 -206 2441 -245Q2487 -284 2575 -302L2742 -336Q2742 -383 2721 -408Q2701 -432 2663 -432Q2625 -432 2603 -414Q2582 -395 2576 -361L2404 -367Q2420 -460 2487 -505Q2554 -550 2663 -550Q2789 -550 2851 -493Q2914 -436 2914 -323V-153Q2914 -128 2923 -120Q2931 -112 2946 -112H2959V0Q2951 3 2933 5Q2915 7 2898 7Q2867 7 2838 -4Q2809 -14 2790 -42Q2771 -69 2771 -121L2784 -108Q2774 -72 2749 -44Q2723 -17 2683 -2Q2643 12 2587 12ZM2632 -100Q2664 -100 2689 -113Q2714 -126 2728 -151Q2742 -176 2742 -213V-235L2638 -211Q2607 -204 2589 -190Q2572 -175 2572 -151Q2572 -127 2587 -114Q2602 -100 2632 -100Z" />
    </svg>
  )
}

// La misma escena que Resumen (modules/superadmin/cielo.ts): arriba el espacio
// con el logo, los anillos de la atmósfera, y abajo el planeta, que es la hoja
// donde se escribe. Ocupa el ancho entero también en la computadora.
//
// Medidas pensadas para el dedo: campos y botón de 52px, objetivos táctiles de
// 44px como mínimo, y 16px de letra en los campos (con menos, iOS hace zoom al
// enfocarlos). `100dvh` y no `100vh`: con el teclado abierto la pantalla se
// achica y el formulario tiene que seguir entrando.
const CSS = `
  ${ESTILO_HORIZONTE}
  .ap-pantalla {
    /* Los colores del superadmin (modules/superadmin/estilo.ts), con la misma
       hoja debajo de los anillos: gris claro o azul noche en el teléfono. */
    --suelo-app: #F2F4F7; --color-bg: #FFFFFF; --color-surface-alt: #E3E7ED; --color-border-strong: #CDD3DB;
    --color-text: #0F131A; --color-body: #343C49; --color-muted: #586170; --color-subtle: #677080;
    --color-primary: #2563EB; --color-on-primary: #FFFFFF; --color-error: #A4262B; --color-error-bg: #FBE6E6;
    /* El cielo se achica con el alto de la pantalla, sin saltos: primero los
       anillos y después el logo. 470px es lo que pide el formulario. */
    --anillo: clamp(4px, (100vh - 470px) / 14, 18px); --flecha: clamp(10px, (100vh - 470px) / 10, 24px);
    --anillos: calc(var(--anillo) * 5.8 + var(--flecha));
    box-sizing: border-box; min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column;
    background: var(--suelo-app); color: var(--color-text); overflow: clip;
    -webkit-tap-highlight-color: transparent;
  }
  html.dark .ap-pantalla {
    --suelo-app: #060A14; --color-bg: #0F1626; --color-surface-alt: #161E30; --color-border-strong: #34405C;
    --color-text: #F3F6FC; --color-body: #C3CBDB; --color-muted: #97A2B8; --color-subtle: #8591A9;
    --color-primary: #62A0FF; --color-on-primary: #050A18; --color-error: #F79DA0; --color-error-bg: rgba(242,120,124,0.13);
  }

  /* El cielo ocupa lo que deja el formulario. El color va en este elemento y no
     solo en el dibujo: de acá lo toma la barra de estado del teléfono. */
  .ap-cielo { position: relative; isolation: isolate; z-index: 1; flex: 1 0 auto; min-height: calc(var(--anillos) + 40px); background-color: ${CIELO.fondo}; }
  .ap-cielo .sa-horizonte { --flecha: inherit; --anillo: inherit; --suelo: var(--suelo-app); }
  /* En el medio de lo que no tapan los anillos, y nunca más grande que ese lugar. */
  .ap-logo { position: absolute; left: 0; right: 0; top: 9px; width: min(400px, 100% - 48px); height: calc(100% - var(--anillos) - 18px); margin: 0 auto; }
  /* Mientras se resuelve la sesión la escena no se mueve: el texto va donde estaba el título. */
  .ap-estado {
    position: absolute; top: calc(100% + 20px); left: max(24px, 50% - 200px); margin: 0;
    font-size: 27px; line-height: 1.2; font-weight: 800; letter-spacing: -0.04em; color: var(--color-text);
  }

  .ap-contenido {
    position: relative; box-sizing: border-box; flex: none; display: flex; flex-direction: column; align-items: center; gap: 12px;
    /* Lo que mide el paso de la contraseña: en el del código, el horizonte queda en su lugar. */
    min-height: min(454px, 61vh);
    margin-top: -1px; padding: 20px max(24px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left));
    background-color: var(--suelo-app);
  }

  .ap-formulario { box-sizing: border-box; width: 100%; max-width: 400px; display: flex; flex-direction: column; gap: 16px; }
  .ap-titulo { margin: 0; font-size: 27px; line-height: 1.2; font-weight: 800; letter-spacing: -0.04em; color: var(--color-text); }
  .ap-bajada { margin: -12px 0 2px; font-size: 15.5px; line-height: 1.5; color: var(--color-muted); overflow-wrap: anywhere; }

  .ap-aviso {
    display: flex; gap: 9px; align-items: flex-start;
    padding: 12px 14px; border-radius: 10px; font-size: 14px; line-height: 1.45;
    color: var(--color-error); background: var(--color-error-bg);
  }

  .ap-campo { display: flex; flex-direction: column; gap: 7px; }
  .ap-campo label { font-size: 14px; font-weight: 600; color: var(--color-text); }
  .ap-caja { position: relative; }
  .ap-caja input {
    box-sizing: border-box; width: 100%; height: 52px; padding: 0 15px;
    border-radius: 10px; border: 1px solid var(--color-border-strong); outline: none;
    background-color: var(--color-bg) !important; color: var(--color-text) !important;
    font-size: 16px; font-family: inherit;
  }
  .ap-caja input.ap-con-boton { padding-right: 54px; }
  .ap-caja input::placeholder { color: var(--color-subtle); opacity: 1; }
  /* El autocompletado del navegador pinta el campo de celeste claro: se tapa
     con una sombra interior del color del campo (el fondo no se puede cambiar). */
  .ap-caja input:-webkit-autofill,
  .ap-caja input:-webkit-autofill:hover {
    -webkit-text-fill-color: var(--color-text); caret-color: var(--color-text);
    -webkit-box-shadow: 0 0 0 1000px var(--color-bg) inset !important; box-shadow: 0 0 0 1000px var(--color-bg) inset !important;
    transition: background-color 9999s ease-out 0s;
  }
  .ap-caja input:-webkit-autofill:focus {
    -webkit-text-fill-color: var(--color-text); caret-color: var(--color-text);
    -webkit-box-shadow: 0 0 0 1000px var(--color-bg) inset, 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent) !important;
    box-shadow: 0 0 0 1000px var(--color-bg) inset, 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent) !important;
  }
  .ap-ojo {
    position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
    width: 44px; height: 44px; border-radius: 10px; border: none; background: none;
    display: grid; place-items: center; color: var(--color-muted);
  }

  .ap-boton {
    width: 100%; height: 52px; margin-top: 4px; border-radius: 10px; border: none;
    background: var(--color-primary); color: var(--color-on-primary);
    font-size: 16.5px; font-weight: 600; font-family: inherit;
  }
  .ap-boton:disabled { background: var(--color-surface-alt); color: var(--color-muted); }
  .ap-secundario {
    width: 100%; min-height: 44px; margin-top: -4px; border-radius: 10px; border: none; background: none;
    color: var(--color-body); font-size: 15px; font-weight: 500; font-family: inherit;
  }
  .ap-olvide {
    align-self: center; display: inline-flex; align-items: center; min-height: 44px; margin-top: -4px; padding: 0 10px;
    font-size: 15px; font-weight: 500; color: var(--color-primary); text-decoration: none;
  }
  .ap-version { margin: 0; font-size: 13px; color: var(--color-subtle); }

  @media (min-width: 769px) {
    .ap-pantalla {
      --suelo-app: #FFFFFF; --color-surface-alt: #EDEFF3;
      --anillo: clamp(4px, (100vh - 500px) / 15, 20px); --flecha: clamp(12px, (100vh - 500px) / 6, 40px);
    }
    html.dark .ap-pantalla { --suelo-app: #0A0F1B; --color-bg: #0A0F1B; --color-surface-alt: #161E30; }
    .ap-contenido { padding-top: 24px; padding-bottom: 32px; min-height: min(434px, 61vh); }
    .ap-estado { top: calc(100% + 24px); }
  }
  @media (min-width: 901px) {
    .ap-pantalla { --anillo: clamp(4px, (100vh - 500px) / 15, 24px); --flecha: clamp(12px, (100vh - 500px) / 5, 68px); }
  }
  /* Pantalla baja (el teclado abierto, o el teléfono acostado): el cielo es una
     franja con el logo, y todo va más junto para que el campo y el botón entren
     a la vez arriba del teclado. */
  @media (max-height: 520px) {
    .ap-cielo .sa-horizonte svg, .ap-cielo .sa-horizonte i { display: none; }
    .ap-contenido { flex: 1 0 auto; min-height: 0; gap: 8px; padding-top: 10px; padding-bottom: 12px; }
    .ap-cielo { flex: none; }
    .ap-formulario { gap: 11px; }
    .ap-titulo, .ap-estado { font-size: 21px; }
    .ap-estado { top: calc(100% + 10px); }
  }
  /* Acostado, los dos campos van uno al lado del otro y entra todo. */
  @media (max-height: 520px) and (min-width: 560px) {
    .ap-formulario { max-width: 620px; display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; }
    .ap-formulario > :not(.ap-campo), .ap-campo:not(.ap-campo + .ap-campo):has(+ .ap-boton) { grid-column: 1 / -1; }
    .ap-olvide { justify-self: center; }
    .ap-estado { left: max(24px, 50% - 310px); }
  }
`
