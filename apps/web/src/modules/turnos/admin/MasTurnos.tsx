// "Más": la última pestaña del panel de Turnos en el celular (?vista=mas). Junta lo que no entra en la barra de
// abajo: las otras secciones, la configuración, los otros espacios de la cuenta, el tema y cerrar sesión. Es la
// misma pantalla de Tienda (modules/ventas/panel/mas/Mas.tsx) con lo de Turnos.
import { useState, type ReactNode } from 'react'
import { ArrowLeftRight, CalendarClock, ChevronRight, Eye, Globe, LogOut, Moon, Palette, Plus, Receipt, Search, Store, Undo2, type LucideIcon } from 'lucide-react'
import { CSS_MAS } from '@/design-system/app/estiloMas'
import type { CuentaNav, ItemBusqueda, ItemNav } from '@/design-system/reservas/LayoutPanel'
import { siglas } from '@/design-system/reservas/siglas'
import { useSalir } from '@/design-system/reservas/useSalir'
import { conFundidoDeTema, esOscuro, useDarkMode } from '@/hooks/useDarkMode'
import { useEspacios } from '@/components/cuenta/useEspacios'
import { detalleDe, type Espacio } from '@/lib/auth/espacios'
import type { TabConfig } from './configuracion/datos'

const ICONO_CONFIG: Record<TabConfig, LucideIcon> = { negocio: Store, horarios: CalendarClock, apariencia: Palette, dominio: Globe, suscripcion: Receipt }
/** Cuántos resultados del buscador se muestran: con más conviene seguir escribiendo. */
const TOPE_BUSQUEDA = 20

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

interface FilaProps { Icon: LucideIcon; label: ReactNode; detalle?: ReactNode; badge?: number; onClick: () => void; flecha?: boolean; disabled?: boolean; ocupada?: boolean }
function Fila({ Icon, label, detalle, badge = 0, onClick, flecha = true, disabled, ocupada }: FilaProps) {
  return (
    <button type="button" className="mas-fila" onClick={onClick} disabled={disabled} aria-busy={ocupada || undefined}>
      <Icon size={20} strokeWidth={1.7} aria-hidden />
      <span className="mas-fila-label">{label}{detalle && <span className="mas-fila-detalle">{detalle}</span>}</span>
      {badge > 0 && <span className="mas-badge" aria-label={`${badge} pendientes`}>{badge > 99 ? '99+' : badge}</span>}
      {flecha && <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />}
    </button>
  )
}

const Grupo = ({ titulo, children }: { titulo?: string; children: ReactNode }) => (
  <section className="mas-grupo">
    {titulo && <h2 className="mas-grupo-titulo">{titulo}</h2>}
    <div className="mas-lista">{children}</div>
  </section>
)

interface Props {
  negocio: string
  usuario: CuentaNav
  /** Las secciones que ve y que no están en la barra de abajo. */
  items: ItemNav[]
  busqueda: ItemBusqueda[]
  onIr: (vista: string, tab?: string) => void
  /** La página donde reservan sus clientes. */
  sitio: string
  /** El panel de un negocio real: ahí están los otros espacios de la cuenta. */
  real: boolean
  rubroDe: (e: Espacio) => string | undefined
  /** El equipo, para ver el panel como cada uno. */
  cuentas: CuentaNav[]
  viendoComo: boolean
  onCuenta: (id: string | null) => void
}

export default function MasTurnos({ negocio, usuario, items, busqueda, onIr, sitio, real, rubroDe, cuentas, viendoComo, onCuenta }: Props) {
  const [q, setQ] = useState('')
  const [verEquipo, setVerEquipo] = useState(false)
  const { isDark, setTema } = useDarkMode()
  const { conSesion, saliendo, salir } = useSalir()
  const espacios = useEspacios(real)

  const texto = sinTildes(q.trim())
  const encontrados = texto ? busqueda.filter(b => sinTildes(`${b.titulo} ${b.detalle ?? ''} ${b.grupo}`).includes(texto)).slice(0, TOPE_BUSQUEDA) : []
  const grupos = [...new Set(items.filter(i => i.grupo).map(i => i.grupo as string))]
  const sueltas = items.filter(i => !i.grupo)
  const cambiarTema = () => { const nuevo = isDark ? 'light' : 'dark'; conFundidoDeTema(esOscuro(nuevo), () => setTema(nuevo)) }

  return (
    <div className="mas">
      <style>{CSS_MAS}</style>

      <div className="mas-perfil" style={{ cursor: 'default' }}>
        <span className="mas-avatar" aria-hidden>{siglas(usuario.nombre)}</span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="mas-perfil-nombre">{usuario.nombre}</span>
          <span className="mas-perfil-sub">{[usuario.rol, negocio].filter(Boolean).join(' · ')}</span>
        </span>
      </div>

      <label className="mas-buscar">
        <Search size={18} strokeWidth={1.8} aria-hidden />
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar en el panel" aria-label="Buscar en el panel" />
      </label>

      {texto ? (
        encontrados.length > 0
          ? <Grupo>{encontrados.map(b => <Fila key={b.id} Icon={b.Icon} label={b.titulo} detalle={b.detalle} onClick={b.onElegir} />)}</Grupo>
          : <p className="mas-vacio" role="status">No hay nada con «{q.trim()}».</p>
      ) : (
        <>
          {grupos.map(g => (
            <Grupo key={g} titulo={g}>
              {items.filter(i => i.grupo === g).map(i => <Fila key={i.id} Icon={i.Icon} label={i.label} badge={i.badge} onClick={() => onIr(i.id)} />)}
            </Grupo>
          ))}
          {sueltas.map(i => (i.subs?.length
            ? <Grupo key={i.id} titulo={i.label}>{i.subs.map(s => <Fila key={s.id} Icon={ICONO_CONFIG[s.id as TabConfig] ?? i.Icon} label={s.label} onClick={() => onIr(i.id, s.id)} />)}</Grupo>
            : <Grupo key={i.id}><Fila Icon={i.Icon} label={i.label} onClick={() => onIr(i.id)} /></Grupo>))}

          {(espacios.otros.length > 0 || espacios.crear) && (
            <Grupo titulo={espacios.otros.length > 0 ? 'Cambiar de espacio' : 'Tus espacios'}>
              {espacios.otros.map(e => (
                <Fila key={e.id} Icon={ArrowLeftRight} label={e.nombre} detalle={espacios.abriendo === e.id ? 'Abriendo…' : rubroDe(e) ?? detalleDe(e)}
                  disabled={espacios.abriendo !== null} ocupada={espacios.abriendo === e.id} onClick={() => espacios.abrir(e.id)} />
              ))}
              {espacios.crear && (
                <a className="mas-fila" href={espacios.crear}>
                  <Plus size={20} strokeWidth={1.7} aria-hidden />
                  <span className="mas-fila-label">Crear otro espacio</span>
                  <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
                </a>
              )}
            </Grupo>
          )}
          {espacios.error && <p className="mas-vacio" role="alert">{espacios.error}</p>}

          <Grupo>
            <button type="button" className="mas-fila" role="switch" aria-checked={isDark} onClick={cambiarTema}>
              <Moon size={20} strokeWidth={1.7} aria-hidden />
              <span className="mas-fila-label">Modo oscuro</span>
              <span className="mas-switch" data-on={isDark || undefined} aria-hidden><span /></span>
            </button>
            <a className="mas-fila" href={sitio} target="_blank" rel="noopener noreferrer">
              <Store size={20} strokeWidth={1.7} aria-hidden />
              <span className="mas-fila-label">Ver mi página</span>
              <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
            </a>
            {viendoComo && <Fila Icon={Undo2} label="Volver a mi panel" flecha={false} onClick={() => onCuenta(null)} />}
            {!viendoComo && cuentas.length > 0 && (
              <button type="button" className="mas-fila" aria-expanded={verEquipo} onClick={() => setVerEquipo(v => !v)}>
                <Eye size={20} strokeWidth={1.7} aria-hidden />
                <span className="mas-fila-label">Ver el panel como alguien del equipo</span>
                <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" style={{ transform: verEquipo ? 'rotate(90deg)' : undefined }} aria-hidden />
              </button>
            )}
            {!viendoComo && verEquipo && cuentas.map(c => (
              <button key={c.id} type="button" className="mas-fila" onClick={() => onCuenta(c.id)}>
                <span className="mas-inicial" aria-hidden>{siglas(c.nombre)}</span>
                <span className="mas-fila-label">{c.nombre}<span className="mas-fila-detalle">{c.rol}</span></span>
              </button>
            ))}
            {conSesion && <Fila Icon={LogOut} label={saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'} flecha={false} disabled={saliendo} ocupada={saliendo} onClick={() => void salir()} />}
          </Grupo>
        </>
      )}
    </div>
  )
}
