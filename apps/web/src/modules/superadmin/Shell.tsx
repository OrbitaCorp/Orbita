import { useEffect, useState } from 'react'
import { Menu, X, LogOut, type LucideIcon } from 'lucide-react'
import { OrbitLogo, Chip } from './ui'
import { BotonDeNotificaciones } from './EsteTelefono'

// Shell del panel de plataforma: sidebar fijo a la izquierda + área de
// contenido a la derecha.
//
// Las medidas, clases y estados salen del sidebar real del panel de negocios
// (layouts/components/Sidebar.tsx) a propósito: ancho w-60, encabezado h-16
// con la misma línea inferior que el contenido, ítems h-9 de 12px con
// primary-bg cuando están activos, y el mismo quiebre a drawer en 768px. Así
// el super admin se siente parte de Órbita y no una herramienta aparte.

export interface ItemNav<T extends string> {
  id: T
  label: string
  Icono: LucideIcon
  grupo: string
  // Contador pendiente (hoy: consultas de soporte abiertas). Solo se dibuja
  // si es mayor a cero: un "0" al lado del label sería ruido permanente.
  badge?: number
  // Cómo se lee la pastilla con lector de pantalla. Por defecto "N abiertas" (Soporte).
  badgeLabel?: string
}

interface Props<T extends string> {
  items: ItemNav<T>[]
  activo: T
  onNavegar: (id: T) => void
  usuario: { nombre: string; rol: string }
  onCerrarSesion: () => void
  // La sesión es la de la cuenta de demostración (la que revisan Apple y Google,
  // ver lib/platform/demo): arriba del contenido queda a la vista, en todas las
  // pantallas, que los negocios y las consultas son de ejemplo.
  demostracion?: boolean
  children: React.ReactNode
}

export function SuperAdminShell<T extends string>({
  items, activo, onNavegar, usuario, onCerrarSesion, demostracion = false, children,
}: Props<T>) {
  const [abierto, setAbierto] = useState(false)

  // El drawer se cierra al navegar y al pasar a desktop; si no, quedaba
  // abierto y tapando el contenido al rotar o agrandar la ventana.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 769px)')
    const cerrar = () => setAbierto(false)
    mq.addEventListener('change', cerrar)
    return () => mq.removeEventListener('change', cerrar)
  }, [])

  // El cajón abierto es un cuadro encima del panel: se cierra con Escape. Es
  // también lo que usa el botón atrás de Android dentro de la app de celular
  // (apps/mobile): sin esto, atrás sacaba de la pantalla con el menú abierto.
  useEffect(() => {
    if (!abierto) return
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abierto])

  // Agrupa preservando el orden de aparición de cada grupo.
  const grupos: { nombre: string; items: ItemNav<T>[] }[] = []
  for (const it of items) {
    const g = grupos.find((x) => x.nombre === it.grupo)
    if (g) g.items.push(it)
    else grupos.push({ nombre: it.grupo, items: [it] })
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--color-surface)' }}>
      <style>{`
        .sa-sidebar {
          position: sticky;
          top: 0;
          height: 100vh;
          transition: transform 280ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 280ms ease;
        }
        .sa-burger { display: none; }
        @media (max-width: 768px) {
          .sa-sidebar {
            position: fixed !important;
            left: 0; top: 0;
            width: 15rem !important;
            z-index: 50;
            transform: translateX(-100%);
            /* Cerrado queda fuera de la pantalla y también fuera del Tab y del
               lector de pantalla; recién se esconde cuando terminó de salir. */
            visibility: hidden;
            transition: transform 280ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 280ms ease, visibility 0s linear 280ms;
          }
          .sa-sidebar.sa-open {
            transform: translateX(0);
            box-shadow: 8px 0 32px rgba(0,0,0,0.25);
            visibility: visible;
            transition: transform 280ms cubic-bezier(0.4, 0, 0.2, 1), box-shadow 280ms ease, visibility 0s;
          }
          /* flex y no inline-flex: con inline la barra medía lo que el logo
             (168 px) y el fondo y la línea se cortaban ahí. */
          .sa-burger { display: flex; }
          .sa-contenido { padding: 20px 16px 48px !important; }
          /* En el cajón se toca con el dedo: 44 px por ítem. */
          .sa-sidebar nav button, .sa-sidebar > div:last-child button { height: 44px; }
          /* Lo mismo los filtros y las pestañas de cada sección: son botones con
             aria-pressed o role="tab", cada uno con su alto de escritorio (30 px)
             escrito a mano. Acá se agrandan todos de una vez. */
          .sa-contenido [role="tab"], .sa-contenido button[aria-pressed] { min-height: 40px; min-width: 40px; }
        }
        /* El aviso de la cuenta de demostración: una franja fina que no se va al
           bajar la página, con el mismo ámbar de las pastillas de aviso. En la
           compu queda arriba de todo; en el celular, pegada debajo de la barra
           (h-16, 4rem). El fondo va en dos capas porque en oscuro el tinte de
           aviso es transparente y dejaría ver el contenido que pasa por abajo.
           Sin alto fijo: en un teléfono angosto el texto baja a dos renglones. */
        .sa-demo {
          position: sticky;
          top: 0;
          z-index: 29;
          padding: 7px 16px;
          text-align: center;
          font-size: 12.5px;
          line-height: 1.4;
          font-weight: 500;
          color: var(--chip-warning-fg);
          background-color: var(--color-bg);
          background-image: linear-gradient(var(--color-warning-bg), var(--color-warning-bg));
          border-bottom: 1px solid var(--color-border);
        }
        .sa-demo strong { font-weight: 700; }
        /* Lo que recibe el foco con el teclado no queda escondido debajo de la franja. */
        html:has(.sa-demo) { scroll-padding-top: 48px; }
        @media (max-width: 768px) {
          .sa-demo { top: 4rem; font-size: 12px; }
          html:has(.sa-demo) { scroll-padding-top: calc(4rem + 56px); }
        }
      `}</style>

      <aside
        className={`sa-sidebar flex flex-col w-60 shrink-0${abierto ? ' sa-open' : ''}`}
        style={{ background: 'var(--color-bg)', borderRight: '1px solid var(--color-border)' }}
        // Solo abierto en el celular es un cuadro; en la compu es la barra de siempre.
        role={abierto ? 'dialog' : undefined}
        aria-modal={abierto ? true : undefined}
        aria-label={abierto ? 'Menú' : undefined}
      >
        {/* Encabezado: misma altura que la barra del contenido, para que las
            dos líneas inferiores se encuentren sin quiebre. */}
        <div
          className="flex items-center gap-2.5 h-16 px-4 shrink-0"
          style={{ borderBottom: '1px solid var(--color-border)' }}
        >
          <OrbitLogo />
          <span className="text-[15px] font-bold" style={{ color: 'var(--color-text)' }}>Órbita</span>
          <Chip text="Plataforma" tone="blue" />
        </div>

        <nav className="flex-1 overflow-y-auto" style={{ padding: '10px 8px' }}>
          {grupos.map((g) => (
            <div key={g.nombre} style={{ marginBottom: 6 }}>
              <div style={{
                fontSize: 10, fontWeight: 700, color: 'var(--color-subtle)',
                textTransform: 'uppercase', letterSpacing: '0.05em', padding: '8px 8px 4px',
              }}>
                {g.nombre}
              </div>
              <div className="flex flex-col" style={{ gap: 2 }}>
                {g.items.map((it) => {
                  const esActivo = it.id === activo
                  return (
                    <button
                      key={it.id}
                      onClick={() => { onNavegar(it.id); setAbierto(false) }}
                      aria-current={esActivo ? 'page' : undefined}
                      className="ds-hover flex items-center h-9 rounded-md gap-2.5 w-full px-2.5"
                      style={{
                        border: 'none',
                        fontFamily: 'inherit',
                        fontSize: 12,
                        background: esActivo ? 'var(--color-primary-bg)' : 'transparent',
                        color: esActivo ? 'var(--color-primary)' : 'var(--color-body)',
                        fontWeight: esActivo ? 600 : 500,
                      }}
                    >
                      <it.Icono size={16} strokeWidth={1.6} />
                      <span className="flex-1 text-left">{it.label}</span>
                      {/* Ámbar y no primary: el activo ya usa primary-bg, y
                          "hay algo esperando" es un aviso, no una selección.
                          El aria-label hace que el botón se lea "Soporte, 3
                          abiertas" en vez de "Soporte 3". */}
                      {it.badge !== undefined && it.badge > 0 && (
                        <span
                          aria-label={it.badgeLabel ?? `${it.badge} abiertas`}
                          style={{
                            display: 'inline-grid', placeItems: 'center',
                            minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999,
                            background: 'var(--color-warning-bg)', color: 'var(--color-warning)',
                            fontSize: 11, fontWeight: 700, lineHeight: 1,
                            fontFamily: '"Geist Mono", monospace', flexShrink: 0,
                          }}
                        >
                          {it.badge > 99 ? '99+' : it.badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Pie: quién sos y salir. En el panel de negocios esta zona también
            vive abajo, separada por una línea. */}
        <div className="shrink-0" style={{ borderTop: '1px solid var(--color-border)', padding: 10 }}>
          <div style={{ padding: '4px 6px 10px', minWidth: 0 }}>
            <div style={{
              fontSize: 13, fontWeight: 600, color: 'var(--color-text)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {usuario.nombre}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--color-muted)' }}>{usuario.rol}</div>
          </div>
          {/* Solo dentro de la app de celular: cómo están las notificaciones de este teléfono. */}
          <BotonDeNotificaciones />
          <button
            onClick={onCerrarSesion}
            className="ds-hover flex items-center h-9 rounded-md gap-2.5 w-full px-2.5"
            style={{
              border: 'none', fontFamily: 'inherit', fontSize: 12, fontWeight: 500,
              background: 'transparent', color: 'var(--color-muted)',
            }}
          >
            <LogOut size={16} strokeWidth={1.6} />
            <span className="flex-1 text-left">Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Backdrop del drawer en mobile */}
      {abierto && (
        <div
          onClick={() => setAbierto(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 40 }}
        />
      )}

      <main style={{ flex: 1, minWidth: 0 }}>
        {/* Barra superior: en desktop solo sostiene la línea que continúa la
            del sidebar; en mobile es donde vive la hamburguesa. */}
        <div
          className="flex items-center gap-3 h-16 px-4 sa-burger"
          style={{
            background: 'var(--color-bg)',
            borderBottom: '1px solid var(--color-border)',
            position: 'sticky', top: 0, zIndex: 30,
          }}
        >
          <button
            onClick={() => setAbierto((a) => !a)}
            aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={abierto}
            className="ds-hover"
            style={{
              width: 44, height: 44, borderRadius: 10, border: '1px solid var(--color-border)',
              background: 'var(--color-bg)', color: 'var(--color-body)',
              display: 'grid', placeItems: 'center', fontFamily: 'inherit',
            }}
          >
            {abierto ? <X size={18} /> : <Menu size={18} />}
          </button>
          <OrbitLogo />
          <span className="text-[15px] font-bold" style={{ color: 'var(--color-text)' }}>Órbita</span>
        </div>

        {demostracion && (
          <div className="sa-demo" role="note">
            <strong>Demostración:</strong> los negocios y las consultas son de ejemplo
          </div>
        )}

        <div className="sa-contenido" style={{ maxWidth: 1240, margin: '0 auto', padding: '28px 28px 56px' }}>
          {children}
        </div>
      </main>
    </div>
  )
}
