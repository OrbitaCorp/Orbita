import { useEffect, useId, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'
import { Button } from '@/design-system/components/Button'
import { ApiError, disconnectInstagram, startInstagramConnect, type InstagramEstado } from '@/lib/api'

// Modal de Instagram: el único lugar desde donde se conecta y se desconecta (lo abre el botón de la
// bandeja de Mensajes y la pantalla de Difusión). El dueño inicia sesión directamente con su cuenta
// profesional de Instagram y autoriza a Órbita.

// Glifo de Instagram (Feather). lucide-react ya no trae íconos de marcas.
function GlifoInstagram({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  )
}

// El degradé de la marca solo va en el logo: es el dato (de qué red se trata), no decoración.
export function Marca({ size = 48 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{
        width: size, height: size, borderRadius: size * 0.3, flexShrink: 0, color: '#fff',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)',
        boxShadow: '0 6px 16px -6px rgba(220, 39, 67, 0.55)',
      }}
    >
      <GlifoInstagram size={size * 0.5} />
    </span>
  )
}

interface Props {
  estado: InstagramEstado | null
  /** ?ig=… de la vuelta del login (conectado | sin-suscripcion | error). */
  resultado?: string | null
  /** Pantalla desde la que se abrió: a ella se vuelve al terminar el login de Instagram. */
  desde?: 'mensajes' | 'difusion'
  onCerrar: () => void
  onCambio: () => void
}

export function InstagramModal({ estado, resultado = null, desde = 'mensajes', onCerrar, onCambio }: Props) {
  const tituloId = useId()
  const [montado, setMontado] = useState(false)
  useEffect(() => { setMontado(true) }, [])

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  const conectado = estado?.connected === true

  // Sin portal en el servidor: el modal siempre se abre desde un clic, pero Next renderiza primero.
  if (!montado) return null

  return createPortal(
    <div className="igm-fondo" onClick={onCerrar}>
      <style>{CSS}</style>
      <div className="igm-panel" role="dialog" aria-modal="true" aria-labelledby={tituloId} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="igm-cerrar" onClick={onCerrar} aria-label="Cerrar">
          <X size={18} strokeWidth={2} />
        </button>

        {conectado && estado?.connected ? (
          <Conectado username={estado.username} tituloId={tituloId} onCambio={onCambio} onCerrar={onCerrar} />
        ) : (
          <>
            <header className="igm-cabecera">
              <Marca />
              <h2 id={tituloId} className="igm-titulo">Conectá tu Instagram</h2>
              <p className="igm-bajada">Respondé tus mensajes y comentarios, publicá tus productos y mirá tus estadísticas sin salir de Órbita.</p>
            </header>
            {resultado === 'sin-suscripcion' && (
              <p className="igm-aviso" role="alert">
                Se conectó la cuenta, pero no se pudo activar el aviso de mensajes nuevos: no vas a recibir mensajes hasta que se resuelva. Probá desconectar y volver a conectar.
              </p>
            )}
            {resultado === 'error' && (
              <p className="igm-aviso" role="alert">
                No se pudo completar la conexión con Instagram. Asegurate de usar una cuenta profesional (de empresa o de creador) y probá de nuevo.
              </p>
            )}
            <div className="igm-cuerpo">
              {estado === null ? <p className="igm-suave">Cargando…</p> : <ConectarCuenta desde={desde} />}
            </div>
            <Incluye />
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}

// ─── Conectar cuenta ───────────────────────────────────────────────────────────

function ConectarCuenta({ desde }: { desde: 'mensajes' | 'difusion' }) {
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const conectar = async () => {
    setTrabajando(true); setError(null)
    try {
      const { url } = await startInstagramConnect(desde)
      window.location.href = url
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo iniciar la conexión. Probá de nuevo.')
      setTrabajando(false)
    }
  }

  return (
    <div className="igm-form igm-centro">
      <p className="igm-suave">
        Usá una cuenta profesional de Instagram (de empresa o de creador). Si ya la tenés abierta en este navegador, no te pide la contraseña: solo confirmás los permisos para{' '}
        {desde === 'mensajes'
          ? 'leer y responder tus mensajes directos.'
          : 'leer y responder tus mensajes directos y comentarios, publicar tus productos cuando vos lo confirmes y ver tus estadísticas. Los permisos se piden una sola vez.'}
      </p>
      {error && <p className="igm-error" role="alert">{error}</p>}
      <Button size="lg" loading={trabajando} onClick={conectar} style={{ width: '100%', justifyContent: 'center' }}>Conectar con Instagram</Button>
      <p className="igm-suave igm-pie">
        Órbita nunca publica ni responde nada sin tu confirmación.
      </p>
    </div>
  )
}

// ─── Ya conectado ──────────────────────────────────────────────────────────────

function Conectado({ username, tituloId, onCambio, onCerrar }: { username: string | null; tituloId: string; onCambio: () => void; onCerrar: () => void }) {
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const desconectar = async () => {
    setTrabajando(true); setError(null)
    try {
      await disconnectInstagram()
      onCambio()
      onCerrar()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo desconectar. Probá de nuevo.')
      setTrabajando(false)
    }
  }

  return (
    <>
      <header className="igm-cabecera">
        <Marca />
        <h2 id={tituloId} className="igm-titulo">Instagram conectado</h2>
        <p className="igm-bajada">Tus mensajes directos están en Difusión → Mensajes. Desde Difusión también publicás, respondés comentarios y mirás tus estadísticas.</p>
      </header>
      <div className="igm-cuerpo">
        <div className="igm-cuenta">
          <span className="igm-punto" aria-hidden />
          <div>
            <p className="igm-cuenta-nombre">{username ? `@${username}` : 'Cuenta de Instagram'}</p>
            <p className="igm-suave" style={{ margin: 0 }}>Conectada</p>
          </div>
        </div>
        <p className="igm-suave">Instagram solo permite responder dentro de las 24 horas del último mensaje del cliente.</p>
        {error && <p className="igm-error" role="alert">{error}</p>}
        <div className="igm-acciones">
          <Button variant="secondary" size="lg" onClick={onCerrar} style={{ flex: 1, justifyContent: 'center' }}>Listo</Button>
          <button type="button" className="igm-peligro" disabled={trabajando} onClick={desconectar}>
            {trabajando ? 'Desconectando…' : 'Desconectar'}
          </button>
        </div>
      </div>
    </>
  )
}

// ─── Lo que incluye ────────────────────────────────────────────────────────────

function Incluye() {
  return (
    <footer className="igm-incluye">
      <Fila>Mensajes directos en tu bandeja</Fila>
      <Fila>Publicar y programar publicaciones</Fila>
      <Fila>Responder y moderar comentarios</Fila>
      <Fila>Estadísticas de tu cuenta</Fila>
    </footer>
  )
}

function Fila({ children }: { children: ReactNode }) {
  return (
    <p className="igm-fila">
      <span aria-hidden><Check size={14} strokeWidth={2.5} /></span>
      {children}
    </p>
  )
}

// ─── Estilos ───────────────────────────────────────────────────────────────────

const CSS = `
.igm-fondo {
  position: fixed; inset: 0; z-index: 300; padding: 20px; overflow-y: auto;
  display: flex; align-items: safe center; justify-content: center;
  background: rgba(15, 23, 42, 0.42);
  -webkit-backdrop-filter: blur(12px) saturate(1.15); backdrop-filter: blur(12px) saturate(1.15);
  animation: igm-fade 180ms ease-out;
}
.igm-panel {
  position: relative; width: 100%; max-width: 460px; box-sizing: border-box;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 22px;
  box-shadow: 0 28px 70px -18px rgba(15, 23, 42, 0.45), 0 2px 10px rgba(15, 23, 42, 0.08);
  animation: igm-pop 240ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.igm-cerrar {
  position: absolute; top: 12px; right: 12px; width: 36px; height: 36px; border: none; border-radius: 10px;
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
  background: transparent; color: var(--color-muted); transition: background-color 150ms, color 150ms;
}
.igm-cerrar:hover { background: var(--color-surface-alt); color: var(--color-text); }
.igm-cabecera {
  padding: 28px 28px 20px; border-radius: 22px 22px 0 0;
  background: linear-gradient(180deg, var(--color-surface-alt), var(--color-surface));
}
.igm-titulo { margin: 16px 0 6px; font-size: 21px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.2; color: var(--color-text); }
.igm-bajada { margin: 0; font-size: 13.5px; line-height: 1.55; color: var(--color-muted); max-width: 38ch; }
.igm-cuerpo { padding: 4px 28px 24px; }
.igm-aviso { margin: 0 28px 4px; padding: 10px 12px; border-radius: 10px; font-size: 12.5px; line-height: 1.5; color: var(--color-text); background: var(--color-surface-alt); border: 1px solid var(--color-border); }
.igm-suave { margin: 0 0 12px; font-size: 13px; line-height: 1.55; color: var(--color-muted); }
.igm-suave strong { color: var(--color-text); font-weight: 600; }

.igm-form { display: flex; flex-direction: column; }
.igm-error { margin: -4px 0 12px; font-size: 12.5px; line-height: 1.4; color: var(--color-error); }

.igm-centro, .igm-centro .igm-suave, .igm-centro .igm-error { text-align: center; }
.igm-pie { margin: 10px 0 0; font-size: 12px; }

.igm-incluye { display: flex; flex-direction: column; gap: 8px; padding: 16px 28px 22px; border-top: 1px solid var(--color-border); border-radius: 0 0 22px 22px; }
.igm-fila { display: flex; align-items: flex-start; gap: 9px; margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--color-text); }
.igm-fila > span { display: inline-flex; margin-top: 1px; flex-shrink: 0; }

.igm-cuenta { display: flex; align-items: center; gap: 12px; padding: 14px 16px; margin-bottom: 14px; border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-surface-alt); }
.igm-cuenta-nombre { margin: 0 0 1px; font-size: 15px; font-weight: 600; color: var(--color-text); }
.igm-punto { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; background: var(--color-success); box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.16); }
.igm-acciones { display: flex; align-items: center; gap: 10px; }
.igm-peligro { height: 48px; padding: 0 16px; border: none; border-radius: 10px; background: transparent; cursor: pointer; font: inherit; font-size: 14px; font-weight: 600; color: var(--color-error); transition: background-color 150ms; }
.igm-peligro:hover:not(:disabled) { background: var(--color-error-bg); }
.igm-peligro:disabled { opacity: 0.6; cursor: not-allowed; }

.igm-cerrar:focus-visible, .igm-peligro:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }

@keyframes igm-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes igm-pop { from { opacity: 0; transform: translateY(10px) scale(0.98) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .igm-fondo, .igm-panel { animation: none; } .igm-cerrar, .igm-peligro { transition: none; } }
@media (max-width: 520px) {
  .igm-fondo { padding: 12px; }
  .igm-panel { border-radius: 18px; }
  .igm-cabecera { padding: 22px 20px 16px; border-radius: 18px 18px 0 0; }
  .igm-cuerpo { padding: 4px 20px 20px; }
  .igm-aviso { margin: 0 20px 4px; }
  .igm-incluye { padding: 14px 20px 18px; border-radius: 0 0 18px 18px; }
}
`
