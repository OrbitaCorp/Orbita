// El armazón de la caja: el menú al costado y, en el celular, la barra de abajo. Es propio y no el de Turnos y Traslados
// (design-system/reservas/LayoutPanel): acá no hay barra de arriba, para que Vender use toda la pantalla.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, CloudAlert, CloudCheck, CloudOff, LayoutGrid, LogOut, Moon, Sun, UserRound, type LucideIcon } from 'lucide-react'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import { EstiloReservas } from '@/design-system/reservas/estilo'
import { useSalir } from '@/design-system/reservas/useSalir'
import { useEscribiendo } from '@/design-system/app/barraApp'
import { conFundidoDeTema, useDarkMode } from '@/hooks/useDarkMode'
import { ESTILO_POS } from './estilo'
import { ESTILO_APP } from './estiloApp'
import { dosLetras } from './Cabeza'

export interface Seccion { id: string; label: string; Icon: LucideIcon; badge?: number; /** Línea debajo: termina un tema. */ corte?: boolean }
export interface EstadoCaja { tono: 'ok' | 'aviso' | 'error'; rotulo: string; onVer: () => void }

const EN_LA_BARRA = ['vender', 'ventas', 'caja', 'productos']

export function Armazon({ secciones, activa, onIr, nombre, negocio, estado, enMas, onMas, onMiCuenta, otrosEspacios, antesDeSalir, celular, children }: {
  secciones: Seccion[]; activa: string; onIr: (id: string) => void
  nombre: string; negocio: string; estado: EstadoCaja
  /** En el celular, la pantalla con el resto de las secciones. */
  enMas: boolean; onMas: () => void
  onMiCuenta: () => void; otrosEspacios?: ReactNode; antesDeSalir: () => Promise<boolean>
  celular: boolean; children: ReactNode
}) {
  const escribiendo = useEscribiendo()
  const conBarra = celular && !escribiendo
  const caja = useRef<HTMLDivElement>(null)
  const principal = useRef<HTMLElement>(null)
  const [verCuenta, setVerCuenta] = useState(false)
  useEffect(() => { principal.current?.scrollTo(0, 0) }, [activa, enMas])
  useEffect(() => {
    if (!verCuenta) return
    const afuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setVerCuenta(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setVerCuenta(false) }
    document.addEventListener('mousedown', afuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('mousedown', afuera); document.removeEventListener('keydown', tecla) }
  }, [verCuenta])
  const cuenta = <Cuenta onMiCuenta={() => { setVerCuenta(false); onMiCuenta() }} otrosEspacios={otrosEspacios} antesDeSalir={async () => { setVerCuenta(false); return antesDeSalir() }} />
  const Nube = estado.tono === 'ok' ? CloudCheck : estado.tono === 'aviso' ? CloudOff : CloudAlert
  const boton = (s: Seccion) => (
    <button key={s.id} type="button" className="pos-nav" aria-current={!enMas && s.id === activa ? 'page' : undefined} onClick={() => onIr(s.id)}>
      <s.Icon size={18} strokeWidth={1.7} aria-hidden /><span>{s.label}</span>{!!s.badge && <small className="pos-n">{s.badge}</small>}
    </button>
  )
  const barra = secciones.filter(s => EN_LA_BARRA.includes(s.id))
  const resto = secciones.filter(s => !EN_LA_BARRA.includes(s.id))
  return (
    <div className="rv pos-app" data-barra={conBarra || undefined}>
      <EstiloReservas />
      <style>{ESTILO_POS + ESTILO_APP}</style>
      {!celular && (
        <nav className="pos-lat" aria-label="Secciones">
          <div className="pos-marca"><OrbitaLogo size={28} animated={false} style={{ ['--color-primary' as string]: '#3b82f6' }} /><b>Órbita</b></div>
          {secciones.map(s => s.corte ? <div key={s.id} className="pos-corte-nav">{boton(s)}</div> : boton(s))}
          <div className="pos-lat-pie" ref={caja}>
            <button type="button" className="pos-estado" data-tono={estado.tono} onClick={estado.onVer}><Nube size={16} strokeWidth={1.7} aria-hidden /><span role="status">{estado.rotulo}</span></button>
            {verCuenta && <div className="pos-cuenta-menu" role="dialog" aria-label="Tu cuenta">{cuenta}</div>}
            <button type="button" className="pos-quien" aria-expanded={verCuenta} onClick={() => setVerCuenta(v => !v)}>
              <span className="pos-avatar" aria-hidden>{dosLetras(nombre)}</span><span><b>{nombre}</b><small>{negocio}</small></span>
            </button>
          </div>
        </nav>
      )}
      <div className="pos-centro">
        {celular && estado.tono !== 'ok' && <button type="button" className="pos-estado pos-estado--franja" data-tono={estado.tono} onClick={estado.onVer}><Nube size={16} strokeWidth={1.7} aria-hidden /><span role="status">{estado.rotulo}</span></button>}
        <main ref={principal} className="pos-main">
          {celular && enMas ? (
            <div className="rv-pagina">
              <div className="pos-cab"><h1 className="rv-h1">Todo lo demás</h1></div>
              <div className="pos-mas">{resto.map(s => <button key={s.id} type="button" onClick={() => onIr(s.id)}><s.Icon size={20} strokeWidth={1.7} aria-hidden /><span>{s.label}</span>{!!s.badge && <small className="pos-n">{s.badge}</small>}<ChevronRight size={18} aria-hidden /></button>)}{cuenta}</div>
            </div>
          ) : children}
        </main>
        {conBarra && (
          <nav className="pos-barra-app" aria-label="Secciones">
            {barra.map(s => <button key={s.id} type="button" aria-current={!enMas && s.id === activa ? 'page' : undefined} onClick={() => onIr(s.id)}><s.Icon size={21} strokeWidth={1.7} aria-hidden />{s.label}</button>)}
            <button type="button" aria-current={enMas || resto.some(s => s.id === activa) ? 'page' : undefined} onClick={onMas}><LayoutGrid size={21} strokeWidth={1.7} aria-hidden />Más</button>
          </nav>
        )}
      </div>
    </div>
  )
}

function Cuenta({ onMiCuenta, otrosEspacios, antesDeSalir }: { onMiCuenta: () => void; otrosEspacios?: ReactNode; antesDeSalir: () => Promise<boolean> }) {
  const { isDark, setTema } = useDarkMode()
  const { conSesion, saliendo, salir } = useSalir(antesDeSalir)
  return <>
    <button type="button" onClick={onMiCuenta}><UserRound size={18} strokeWidth={1.7} aria-hidden /><span>Mi cuenta</span></button>
    <button type="button" onClick={() => conFundidoDeTema(!isDark, () => setTema(isDark ? 'light' : 'dark'))}>{isDark ? <Sun size={18} strokeWidth={1.7} aria-hidden /> : <Moon size={18} strokeWidth={1.7} aria-hidden />}<span>{isDark ? 'Colores claros' : 'Colores oscuros'}</span></button>
    {otrosEspacios}
    {conSesion && <button type="button" disabled={saliendo} aria-busy={saliendo || undefined} onClick={() => void salir()}><LogOut size={18} strokeWidth={1.7} aria-hidden /><span>{saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'}</span></button>}
  </>
}
