import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, LogOut, X } from 'lucide-react'
import { useDatosDeApp } from '@/lib/app/enApp'
import { Avatar, OrbitLogo } from './ui'
import { IconoMas, type IconoOrbita } from './iconos'
import { BotonDeNotificaciones } from './EsteTelefono'
import { InvitacionANotificaciones } from './avisos/Invitacion'
import { Novedades } from './novedades/Novedades'
import { ESTILO, ANCHO_APP } from './estilo'

// El armazón del panel de plataforma.
//
//  · En la compu: el menú a la izquierda, siempre a la vista, y el contenido.
//  · En el teléfono (y en la tableta parada): una aplicación. Arriba, el nombre
//    de la sección; abajo, las cuatro que más se usan y «Más», que abre el menú
//    entero. Adentro de la app de Órbita, además, la barra toma la forma de cada
//    teléfono (iPhone o Android): lo dice `data-app`.
//
// Las medidas y los colores están en ./estilo.ts.

export interface ItemNav<T extends string> {
  id: T
  label: string
  Icono: IconoOrbita
  grupo: string
  // Contador pendiente (hoy: consultas de soporte abiertas). Solo se dibuja
  // si es mayor a cero: un "0" al lado del label sería ruido permanente.
  badge?: number
  // Cómo se lee la pastilla con lector de pantalla. Por defecto "N abiertas" (Soporte).
  badgeLabel?: string
  // Su lugar en la barra de abajo del celular (1 es el primero). Entran las cuatro primeras que esa persona ve.
  barra?: number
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
  // Una pantalla de adentro (la ficha de un negocio): en el celular la barra lleva la vuelta y este título.
  adentro?: { titulo: string; volverA: string; onVolver: () => void }
  children: React.ReactNode
}

function Cuenta({ n, etiqueta }: { n: number | undefined; etiqueta?: string }) {
  if (n === undefined || n <= 0) return null
  return <em className="sa-cuenta-n" aria-label={etiqueta ?? `${n} abiertas`}>{n > 99 ? '99+' : n}</em>
}

export function SuperAdminShell<T extends string>({
  items, activo, onNavegar, usuario, onCerrarSesion, demostracion = false, adentro, children,
}: Props<T>) {
  const [abierto, setAbierto] = useState(false)
  const [corrida, setCorrida] = useState(false)
  const app = useDatosDeApp()

  // El menú se cierra al navegar y al pasar a la compu; si no, quedaba
  // abierto y tapando el contenido al rotar o agrandar la ventana.
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${ANCHO_APP + 1}px)`)
    const cerrar = () => setAbierto(false)
    mq.addEventListener('change', cerrar)
    return () => mq.removeEventListener('change', cerrar)
  }, [])

  // El menú abierto es un cuadro encima del panel: se cierra con Escape. Es
  // también lo que usa el botón atrás de Android dentro de la app de celular
  // (apps/mobile): sin esto, atrás sacaba de la pantalla con el menú abierto.
  useEffect(() => {
    if (!abierto) return
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [abierto])

  // La línea de la barra de arriba aparece recién cuando hay algo pasando por debajo.
  useEffect(() => {
    const mirar = () => setCorrida(window.scrollY > 6)
    mirar()
    window.addEventListener('scroll', mirar, { passive: true })
    return () => window.removeEventListener('scroll', mirar)
  }, [])

  // Agrupa preservando el orden de aparición de cada grupo.
  const grupos: { nombre: string; items: ItemNav<T>[] }[] = []
  for (const it of items) {
    const g = grupos.find((x) => x.nombre === it.grupo)
    if (g) g.items.push(it)
    else grupos.push({ nombre: it.grupo, items: [it] })
  }
  const enBarra = items.filter((i) => i.barra !== undefined).sort((a, b) => a.barra! - b.barra!).slice(0, 4)
  const titulo = adentro?.titulo ?? items.find((i) => i.id === activo)?.label ?? 'Órbita'
  const estaEnMas = !abierto && !enBarra.some((i) => i.id === activo)
  const ir = (id: T) => { onNavegar(id); setAbierto(false) }

  return (
    <div className="sa-panel" data-seccion={adentro ? 'adentro' : activo} data-app={app?.plataforma ?? undefined}>
      <style dangerouslySetInnerHTML={{ __html: ESTILO }} />

      <aside
        className={abierto ? 'sa-lateral sa-abierto' : 'sa-lateral'}
        // Solo abierto en el celular es un cuadro; en la compu es la barra de siempre.
        role={abierto ? 'dialog' : undefined}
        aria-modal={abierto ? true : undefined}
        aria-label={abierto ? 'Menú' : undefined}
      >
        <div className="sa-marca">
          <OrbitLogo />
          <strong className="sa-marca-nombre">Órbita</strong>
          <strong className="sa-marca-mas">Más</strong>
          <button type="button" className="sa-cerrar-menu" onClick={() => setAbierto(false)} aria-label="Cerrar menú"><X size={22} /></button>
        </div>

        <nav className="sa-menu" aria-label="Secciones">
          {grupos.map((g) => (
            <div key={g.nombre} className="sa-grupo">
              {g.nombre && <h2>{g.nombre}</h2>}
              <div>
                {g.items.map((it) => (
                  <button key={it.id} aria-current={it.id === activo ? 'page' : undefined} type="button" className="sa-item" onClick={() => ir(it.id)}>
                    <it.Icono size={17} strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1 text-left">{it.label}</span>
                    <Cuenta n={it.badge} etiqueta={it.badgeLabel} />
                    <ChevronRight className="sa-chevron" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Quién sos y salir. En el celular va arriba de todo del menú, con las notificaciones de ese teléfono. */}
        <div className="sa-pie">
          <div className="sa-pie-caja">
            <div className="sa-persona">
              <Avatar persona nombre={usuario.nombre} size={34} />
              <div>
                <b>{usuario.nombre}</b>
                <div>{usuario.rol}</div>
              </div>
            </div>
            {/* Solo dentro de la app de celular: las notificaciones que llegaron, cuáles quiere y cómo está este teléfono. */}
            <BotonDeNotificaciones onAbrirAviso={() => setAbierto(false)} />
            <button type="button" className="sa-salir" onClick={onCerrarSesion} title="Cerrar sesión"><LogOut size={18} strokeWidth={1.75} aria-hidden="true" /><span className="flex-1 text-left">Cerrar sesión</span></button>
          </div>
        </div>
      </aside>

      <div className="sa-cuerpo">
        <header className="sa-barra" data-corrida={corrida ? '1' : undefined} data-adentro={adentro ? '1' : undefined}>
          {adentro && (
            <button type="button" className="sa-atras" onClick={adentro.onVolver} aria-label={`Volver a ${adentro.volverA}`}>
              {app?.plataforma === 'android' ? <ArrowLeft size={24} aria-hidden="true" /> : <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />}
              <span>{adentro.volverA}</span>
            </button>
          )}
          {/* El título de verdad es el h1 de la pantalla (PageHeader), que en el celular queda solo para el lector. */}
          <p aria-hidden="true">{titulo}</p>
          <button type="button" className="sa-yo" onClick={() => setAbierto(true)} aria-label="Abrir menú"><Avatar persona nombre={usuario.nombre} size={34} /></button>
        </header>

        {/* Solo dentro de la app: lo que cambió, una vez, y la invitación a las notificaciones mientras este teléfono no
            las reciba. La cuenta de demostración ve la invitación de la app, y ninguna novedad. */}
        {!demostracion && <Novedades />}
        {!demostracion && <InvitacionANotificaciones />}

        {demostracion && (
          <div className="sa-demo" role="note">
            <strong>Demostración:</strong> los negocios y las consultas son de ejemplo
          </div>
        )}

        <main className="sa-contenido">{children}</main>
      </div>

      <nav className="sa-pestanas" aria-label="Principal">
        {enBarra.map((it) => (
          <button key={it.id} type="button" onClick={() => ir(it.id)} aria-current={!abierto && it.id === activo ? 'page' : undefined}>
            <span className="sa-pestana-ico"><it.Icono size={23} strokeWidth={!abierto && it.id === activo ? 2.1 : 1.75} aria-hidden="true" /><Cuenta n={it.badge} etiqueta={it.badgeLabel} /></span>
            <span>{it.label}</span>
          </button>
        ))}
        <button type="button" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} aria-current={estaEnMas ? 'page' : undefined}>
          <span className="sa-pestana-ico"><IconoMas size={23} strokeWidth={abierto || estaEnMas ? 2.1 : 1.75} aria-hidden="true" /></span>
          <span>Más</span>
        </button>
      </nav>
    </div>
  )
}
