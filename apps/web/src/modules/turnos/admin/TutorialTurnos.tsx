// "¿Querés ver cómo funciona…?" en cada módulo y en cada formulario del panel de Turnos, igual que en Tienda: el aviso
// se ofrece una vez por módulo en cada dispositivo, y con "Ver tutorial" se vuelve a ver cuando se quiera. Las piezas
// (aviso, penumbra, explicación) son las de ventas/panel/ayuda; qué dice cada uno sale de ./recorridos.ts.
//
// PanelTurnos monta <TutorialTurnosProvider> por fuera y usa useTutorialTurnos adentro. Un formulario suma su guía con
// <VerTutorial clave="…" /> en la cabecera de su modal: al montarse avisa que está abierto, y de ahí sale el ofrecimiento.
// Sin proveedor (la demo pública) no se ofrece ni se muestra nada.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { HelpCircle } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { guardarAyuda, leerAyuda } from '@/modules/ventas/panel/ayuda/almacen'
import { BotonTutorial } from '@/modules/ventas/panel/ayuda/AyudaBoton'
import { FilaTutorial } from '@/modules/ventas/panel/ayuda/AyudaEnPagina'
import { AvisoChico, EstilosAyuda } from '@/modules/ventas/panel/ayuda/piezas'
import Recorrido from '@/modules/ventas/panel/ayuda/Recorrido'
import type { Recorrido as RecorridoDef } from '@/modules/ventas/panel/ayuda/recorridos'
import { ubicar } from '@/modules/ventas/panel/ayuda/ubicar'
import type { RubroTurnos } from '../datos'
import { DibujoAgenda } from './DibujosAgenda'
import { recorridoTurnosDe, type ClaveFormulario, type QuienMira } from './recorridos'

interface Tutorial {
  /** Los formularios abiertos, el de más arriba al final. */
  formularios: ClaveFormulario[]
  registrar: (clave: ClaveFormulario) => () => void
  /** Sube con cada toque a "Ver tutorial" adentro de un formulario. */
  pedidos: number
  pedir: () => void
}

const Contexto = createContext<Tutorial | null>(null)

export function TutorialTurnosProvider({ activo, children }: { activo: boolean; children: ReactNode }) {
  const [formularios, setFormularios] = useState<ClaveFormulario[]>([])
  const [pedidos, setPedidos] = useState(0)
  const registrar = useCallback((clave: ClaveFormulario) => {
    setFormularios(l => [...l, clave])
    return () => setFormularios(l => { const i = l.lastIndexOf(clave); return l.filter((_, k) => k !== i) })
  }, [])
  const pedir = useCallback(() => setPedidos(n => n + 1), [])
  const valor = useMemo(() => ({ formularios, registrar, pedidos, pedir }), [formularios, registrar, pedidos, pedir])
  return <Contexto.Provider value={activo ? valor : null}>{children}</Contexto.Provider>
}

/** El botón de la cabecera de un formulario. Va en `accion` del Modal. */
export function VerTutorial({ clave }: { clave: ClaveFormulario }) {
  const tutorial = useContext(Contexto)
  const registrar = tutorial?.registrar
  useEffect(() => registrar?.(clave), [registrar, clave])
  if (!tutorial) return null
  return (
    <button type="button" className="rv-btn rv-btn--sm rv-btn--fantasma tu-tut-form" onClick={tutorial.pedir} title="Ver tutorial" aria-label="Ver tutorial">
      <HelpCircle size={16} strokeWidth={1.7} aria-hidden /> <span>Ver tutorial</span>
    </button>
  )
}

const CSS = `
  .tu-tut-form { color: var(--color-muted); }
  @media (max-width: 480px) { .tu-tut-form > span { display: none; } .tu-tut-form { min-width: 36px; padding: 0; } }
`

const MIRAR_CADA_MS = 300
const mirarCada = (avisar: () => void) => { const t = setInterval(avisar, MIRAR_CADA_MS); return () => clearInterval(t) }
const sinMirar = () => () => {}
const modalALaVista = () => !!document.querySelector('[aria-modal="true"]')
/** Hay un modal, una ficha o las novedades tapando la pantalla. Se mira solo mientras hace falta. */
const useModalALaVista = (mirar: boolean) => useSyncExternalStore(mirar ? mirarCada : sinMirar, () => mirar && modalALaVista(), () => false)

/** Lo que se espera antes de ofrecer: que la pantalla termine de aparecer. */
const ESPERA_MS = 700
const guardada = (clave: string) => `turnos/${clave}`

interface Entrada {
  rubro: RubroTurnos
  quien: QuienMira
  /** Dónde está: la vista, `configuracion/<pestaña>` o `avanzado/<función>`. */
  pantalla: string
  /** Ya cargó, y no hay otra guía ni se está mirando el panel de otra persona. */
  libre: boolean
}

export function useTutorialTurnos({ rubro, quien, pantalla, libre }: Entrada): { boton: ReactNode; fila: ReactNode; encima: ReactNode } {
  const tutorial = useContext(Contexto)
  const { user } = useAuth()
  const negocioId = user?.type === 'member' ? user.business.id : null
  const formulario = tutorial?.formularios.at(-1)
  const clave = formulario ?? pantalla

  // `abierto`: el tutorial en pantalla. `sigue`: el del formulario que se abre al tocar lo señalado.
  const [abierto, setAbierto] = useState<{ clave: string; recorrido: RecorridoDef } | null>(null)
  const [sigue, setSigue] = useState<string | null>(null)
  const [ofrecida, setOfrecida] = useState<string | null>(null)

  const armar = useCallback((c: string) => recorridoTurnosDe(c, rubro, quien), [rubro, quien])

  // Un tutorial es de UNA pantalla: al cambiar se cierra. Si el cambio vino de tocar lo señalado, sigue el del formulario.
  const [previa, setPrevia] = useState(clave)
  if (previa !== clave) {
    const recorrido = sigue === clave ? armar(clave) : undefined
    setPrevia(clave)
    setAbierto(recorrido ? { clave, recorrido } : null)
    setSigue(null)
    setOfrecida(null)
  }

  // Un modal sin guía propia (editar, las novedades) tapa la pantalla: ni se ofrece ni se señala lo de atrás.
  const tapada = useModalALaVista(!!tutorial && !formulario) && !formulario
  if (tapada && abierto) setAbierto(null)

  const abrir = useCallback(() => {
    const r = armar(clave)
    if (!r) return
    // Lo que en esta pantalla no está (un botón que depende de los datos) no cuenta en "1 de 4".
    const pasos = r.pasos.filter(p => !p.opcional || !p.donde || ubicar(p.donde))
    if (pasos.length === 0) return
    setAbierto({ clave, recorrido: { ...r, pasos } })
    setOfrecida(null)
  }, [armar, clave])

  // "Ver tutorial" desde la cabecera de un formulario.
  const pedidos = tutorial?.pedidos ?? 0
  const [atendidos, setAtendidos] = useState(pedidos)
  useEffect(() => {
    if (pedidos === atendidos) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAtendidos(pedidos)
    abrir()
  }, [pedidos, atendidos, abrir])

  // El ofrecimiento: una vez por módulo en este dispositivo. Abrirlo a mano, o que se encadene, también cuenta.
  const enMarcha = abierto !== null
  const seOfrece = !!tutorial && !!negocioId && !tapada && !!armar(clave) && (libre || !!formulario)
  useEffect(() => {
    if (!seOfrece || !negocioId) return
    const anotar = () => {
      const a = leerAyuda(negocioId)
      if (a.vistos.includes(guardada(clave))) return false
      guardarAyuda(negocioId, { ...a, vistos: [...a.vistos, guardada(clave)] })
      return true
    }
    if (enMarcha) { anotar(); return }
    const t = setTimeout(() => { if (anotar()) setOfrecida(clave) }, ESPERA_MS)
    return () => clearTimeout(t)
  }, [seOfrece, negocioId, clave, enMarcha])

  if (!tutorial) return { boton: null, fila: null, encima: null }

  const modulo = armar(clave)
  const cerrarAviso = () => setOfrecida(null)
  return {
    boton: armar(pantalla) && <BotonTutorial onClick={abrir} />,
    fila: armar(pantalla) && <FilaTutorial onClick={abrir} />,
    encima: <>
      <style>{CSS}</style>
      <EstilosAyuda />
      {ofrecida === clave && !abierto && !tapada && modulo && (
        <AvisoChico
          region="Tutorial del módulo" texto={modulo.pregunta ?? `¿Querés ver cómo funciona ${modulo.titulo}?`}
          principal="Ver tutorial" onPrincipal={abrir}
          secundaria="Ahora no" onSecundaria={cerrarAviso} onCerrar={cerrarAviso}
        />
      )}
      {abierto && <Recorrido key={abierto.clave} recorrido={abierto.recorrido} onCerrar={() => setAbierto(null)} onAbrir={setSigue} dibujar={d => <DibujoAgenda escena={d} rubro={rubro} />} />}
    </>,
  }
}
