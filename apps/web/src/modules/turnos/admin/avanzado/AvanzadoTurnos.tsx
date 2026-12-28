// Avanzado del panel de Turnos. La entrada es una vidriera: cada función dibuja lo que le llega al cliente
// (dibujos.tsx), con lo que está configurado, y dice si está encendida. Al tocarla se abre su pantalla.
//
// Tarjeta de fidelidad, membresías, QR del mostrador, regla para quien falta, "te toca volver" y el catálogo
// funcionan de verdad con la API (avanzadoReal.tsx); paquetes y precios por horario son demo y en un negocio real no aparecen. El
// Avanzado se suma a cualquier plan (Centro y la prueba gratis ya lo traen): sin él queda usable la regla para
// quien falta, que va en todos, y las demás llevan a Suscripción. Lo configurado no se borra.
//
// La función abierta viaja por ?funcion= (replace + shallow) para que un link abra directo la pantalla y el botón
// "atrás" del navegador no la duplique; se conservan rubro, vista y el resto de la query.
import { useEffect, useState, type ComponentType } from 'react'
import { useRouter } from 'next/router'
import { Encabezado } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import type { Recurso, RubroTurnos } from '@/modules/turnos/datos'
import { useNegocioDemo } from '@/modules/turnos/datos/negocio'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import { avisoDeAvanzado, type PlanDelPanel } from '@/modules/turnos/datos/planes'
import AvisoPlan from '../AvisoPlan'
import type { ServicioBase } from '@/modules/turnos/datos/agenda'
import { CATALOGO_VACIO, type Catalogo as CatalogoGuardado } from '@/modules/turnos/datos/catalogo'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { puntosTxt } from '@/modules/turnos/datos/puntos'
import { ACTIVAS_INICIALES, funcionesDe, type Funcion, type FuncionId } from './datosAvanzado'
import { AVANZADO_DE_FABRICA } from '@/modules/turnos/datos/avanzado'
import { AvanzadoRealProvider, useAvanzadoReal, useLinkDelMostrador } from './avanzadoReal'
import { CSS_AVANZADO, Estado } from './ui'
import { Dibujo, type DatosDibujo } from './dibujos'
import type { PropsFuncion } from './tipos'
import Paquetes from './Paquetes'
import Membresias from './Membresias'
import PreciosHorario from './PreciosHorario'
import Fidelidad from './Fidelidad'
import Faltas from './Faltas'
import Volver from './Volver'
import Catalogo from './Catalogo'
import Mostrador, { loQueOfrece } from './Mostrador'

const PANTALLAS: Record<FuncionId, ComponentType<PropsFuncion>> = {
  paquetes: Paquetes, membresias: Membresias, 'precios-horario': PreciosHorario, fidelidad: Fidelidad, faltas: Faltas, volver: Volver, catalogo: Catalogo, mostrador: Mostrador,
}

type Props = { rubro: RubroTurnos; avisar?: PropsFuncion['avisar']; servicios?: ServicioBase[]; recursos?: Recurso[]
  /** El plan de un negocio real. Sin él (la demo, o no se pudo leer) no se cierra nada: lo que no aplica lo decide la API. */
  plan?: PlanDelPanel | null
  onVerPlanes?: () => void }

export default function AvanzadoTurnos({ servicios = [], recursos = [], ...p }: Props) {
  return <AvanzadoRealProvider servicios={servicios} recursos={recursos}><Hub {...p} /></AvanzadoRealProvider>
}

function Hub({ rubro, avisar, plan, onVerPlanes }: Omit<Props, 'servicios' | 'recursos'>) {
  const router = useRouter()
  const real = useAvanzadoReal()
  const link = useLinkDelMostrador(temaDe(rubro).nombre)
  const FUNCIONES = funcionesDe(rubro, real.deVerdad)
  // El estado on/off vive en el negocio de la demo y no en cada pantalla: así
  // el hub refleja lo que se prendió adentro, y sigue prendido al ir a la agenda
  // y volver o al recargar.
  const { demo, guardar } = useNegocioDemo()
  const activas: Record<FuncionId, boolean> = { ...ACTIVAS_INICIALES, ...demo.avanzado }
  // Las reales, de su configuración (con la API, la guardada; en la demo, la de esta visita).
  for (const f of FUNCIONES) if (f.real) activas[f.id] = real.config?.[f.real].activa ?? false
  // El catálogo vive en otra parte de la config (datos.publico.catalogo) y su pantalla lo guarda sola: acá solo se lee.
  const origen = useOrigenTurnos()
  const leerCatalogo = origen.tipo === 'api' ? origen.catalogo : undefined
  const [catalogo, setCatalogo] = useState<CatalogoGuardado>(CATALOGO_VACIO)
  // Se vuelve a leer al cerrar una función: los productos se cargan en su pantalla.
  const enLaEntrada = typeof router.query.funcion !== 'string'
  useEffect(() => {
    if (!leerCatalogo || !enLaEntrada) return
    let vivo = true
    leerCatalogo.leer().then(c => { if (vivo) setCatalogo(c) }, () => {})
    return () => { vivo = false }
  }, [leerCatalogo, enLaEntrada])
  const escritura = origen.tipo === 'api' ? origen.avanzado : undefined
  const avisaVolver = !!real.config?.mantenimiento.activa && (!plan || plan.avanzado.vigente)
  const [hoy, setHoy] = useState(0)
  useEffect(() => {
    if (!escritura || !avisaVolver || !enLaEntrada) return
    let vivo = true
    escritura.paraVolver().then(l => { if (vivo) setHoy(l.length) }, () => {})
    return () => { vivo = false }
  }, [escritura, avisaVolver, enLaEntrada])
  if (leerCatalogo) activas.catalogo = catalogo.activo
  // Sin el Avanzado, lo que quedó prendido de la prueba no corre: no se muestra como activo.
  const cerrada = (f: Funcion) => !!plan && !plan.avanzado.vigente && !f.enTodos
  for (const f of FUNCIONES) if (cerrada(f)) activas[f.id] = false
  const aviso = avisoDeAvanzado(plan)

  const idQuery = typeof router.query.funcion === 'string' ? router.query.funcion : undefined
  const abierta = idQuery ? FUNCIONES.find(f => f.id === idQuery && !cerrada(f)) : undefined

  const irA = (id?: FuncionId) => {
    const { funcion: _f, ...resto } = router.query
    void _f
    void router.replace({ pathname: router.pathname, query: id ? { ...resto, funcion: id } : resto }, undefined, { shallow: true, scroll: true })
  }
  const setActiva = (id: FuncionId) => (v: boolean) => {
    if (id === 'catalogo' && leerCatalogo) return setCatalogo(c => ({ ...c, activo: v })) // ya lo guardó la pantalla
    const seccion = FUNCIONES.find(f => f.id === id)?.real
    if (!seccion) return guardar({ avanzado: { ...demo.avanzado, [id]: v } })
    if (!real.config) return
    real.guardar({ [seccion]: { ...real.config[seccion], activa: v } }).then(
      () => { if (real.deVerdad) avisar?.(v ? 'Encendida' : 'Apagada', v ? 'Ya corre en tu página de reservas.' : 'Lo que configuraste queda guardado.') },
      e => avisar?.('No se pudo guardar', e instanceof Error ? e.message : 'Probá de nuevo en un rato.'),
    )
  }

  if (abierta) {
    // Las reales arrancan de lo guardado: hasta que llega, no se abren (si no, "Guardar" pisaría con lo de fábrica).
    if (abierta.real && !real.config) return <div className="rv-pagina"><Cargando forma="pagina" texto={`Abriendo ${abierta.label}…`} /></div>
    const Pantalla = PANTALLAS[abierta.id]
    // key por rubro: al cambiar de rubro la pantalla arranca con sus datos de ejemplo.
    return <Pantalla key={`${abierta.id}-${rubro.key}`} rubro={rubro} funcion={abierta} activo={activas[abierta.id]} onActivo={setActiva(abierta.id)} onVolver={() => irA()} avisar={avisar} />
  }

  // Las que mejor le calzan al rubro, primero; el resto conserva su orden.
  const lista = [...FUNCIONES].sort((a, b) => Number(b.recomendada(rubro)) - Number(a.recomendada(rubro)))
  const datos: DatosDibujo = { rubro, negocio: temaDe(rubro).nombre, config: real.config ?? AVANZADO_DE_FABRICA, productos: catalogo.productos, servicios: real.servicios.filter(s => !s.pausado), link }

  return (
    <div className="rv-pagina">
      <style>{CSS_AVANZADO}</style>
      <Encabezado titulo="Avanzado" />
      {aviso && onVerPlanes && <AvisoPlan aviso={aviso} onVerPlanes={onVerPlanes} />}
      <div className="tua-vidrieras">
        {lista.map((f, i) => <Vidriera key={f.id} f={f} primera={i === 0} datos={datos} hoy={hoy} on={activas[f.id]} cerrada={cerrada(f)} onAbrir={() => (cerrada(f) ? onVerPlanes?.() : irA(f.id))} />)}
      </div>
    </div>
  )
}

/** Lo que vale hoy cada función encendida. */
function loQueHace(id: FuncionId, { rubro, config, productos, servicios }: DatosDibujo, hoy: number): string | null {
  const { fidelidad: f, ausencias: a, mantenimiento } = config
  switch (id) {
    case 'fidelidad': return f.modo === 'puntos' ? `Cada turno da ${puntosTxt(f.puntos.porTurno)}` : `El ${f.cada}.º turno, ${f.premio === 100 ? 'gratis' : `con ${f.premio}% menos`}`
    case 'volver': { const n = servicios.filter(s => mantenimiento.dias[s.id]).length; return hoy > 0 ? `Hoy les toca a ${hoy}` : n ? `${n} ${n === 1 ? 'servicio' : 'servicios'} con aviso` : 'Falta elegir cada cuánto' }
    case 'faltas': return a.senaPct === 100 ? 'Con una falta, paga antes' : `Con una falta, deja ${a.senaPct}% de seña`
    case 'catalogo': { const n = productos.filter(p => p.disponible).length; return n ? `${n} ${n === 1 ? 'producto' : 'productos'} en tu página` : null }
    case 'membresias': { const n = config.membresias.planes.filter(p => p.activo).length; return n ? `${n} ${n === 1 ? 'plan' : 'planes'} para elegir` : null }
    case 'mostrador': return loQueOfrece(rubro, config, config.mostrador).slice(0, 3).join(', ')
    default: return null
  }
}

function Vidriera({ f, primera, datos, hoy, on, cerrada, onAbrir }: { f: Funcion; primera: boolean; datos: DatosDibujo; hoy: number; on: boolean; cerrada: boolean; onAbrir: () => void }) {
  const dato = (on && loQueHace(f.id, datos, hoy)) || f.desc
  return (
    <button type="button" className="tua-vidriera" onClick={onAbrir} {...(primera && { 'data-ayuda': 'avanzado-primera' })} aria-label={`${f.label}. ${cerrada ? 'Es del Avanzado' : on ? 'Encendida' : 'Apagada'}. ${dato}. ${cerrada ? 'Ver planes' : 'Abrir'}`}>
      <span className="tua-escena"><Dibujo id={f.id} {...datos} /></span>
      <span className="tua-pie">
        <span><b>{f.label}</b>{cerrada ? <span className="tua-dato" data-on>Ver planes</span> : <Estado on={on} />}</span>
        <span className="tua-dato" data-on={on}>{dato}</span>
      </span>
    </button>
  )
}
