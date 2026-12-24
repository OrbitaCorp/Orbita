// Avanzado del panel de Turnos. Tarjeta de fidelidad, regla para quien falta,
// "te toca volver" y el catálogo funcionan de verdad con la API
// (avanzadoReal.tsx); paquetes, membresías y precios por horario son demo y en
// un negocio real no aparecen. El Avanzado se suma a cualquier plan (Centro y la
// prueba gratis ya lo traen): sin él queda usable la regla para quien falta, que
// va en todos, y las demás se ven con un botón a Suscripción. Lo configurado no
// se borra. Un
// encabezado con cuántas funciones están prendidas, un buscador con filtro y,
// abajo, las funciones agrupadas por el objetivo que resuelven (llenar la
// agenda, cobrar mejor), con las que le calzan al rubro primero. Tocar una abre
// su pantalla de configuración con vista previa.
//
// La función abierta viaja por ?funcion= (replace + shallow) para que un link
// abra directo la pantalla y el botón "atrás" del navegador no la duplique;
// se conservan rubro, vista y el resto de la query.
import { useEffect, useState, type ComponentType } from 'react'
import { useRouter } from 'next/router'
import { ArrowRight, Sparkles, SearchX } from 'lucide-react'
import { Encabezado } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { useNegocioDemo } from '@/modules/turnos/datos/negocio'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import { avisoDeAvanzado, type PlanDelPanel } from '@/modules/turnos/datos/planes'
import AvisoPlan from '../AvisoPlan'
import { pluralCliente } from '../Clientes'
import { Buscador } from '../piezasPanel'
import type { ServicioBase } from '@/modules/turnos/datos/agenda'
import { GRUPOS, ACTIVAS_INICIALES, funcionesDe, grupoPorId, type Funcion, type FuncionId } from './datosAvanzado'
import { AvanzadoRealProvider, useAvanzadoReal } from './avanzadoReal'
import { CSS_AVANZADO, BadgeEstado, Boton, Segmentado, Vacio } from './ui'
import type { PropsFuncion } from './tipos'
import Paquetes from './Paquetes'
import Membresias from './Membresias'
import PreciosHorario from './PreciosHorario'
import Fidelidad from './Fidelidad'
import Faltas from './Faltas'
import Volver from './Volver'
import Catalogo from './Catalogo'

const PANTALLAS: Record<FuncionId, ComponentType<PropsFuncion>> = {
  paquetes: Paquetes, membresias: Membresias, 'precios-horario': PreciosHorario, fidelidad: Fidelidad, faltas: Faltas, volver: Volver, catalogo: Catalogo,
}

type Filtro = 'todas' | 'recomendadas' | 'activas'

type Props = { rubro: RubroTurnos; avisar?: PropsFuncion['avisar']; servicios?: ServicioBase[]
  /** El plan de un negocio real. Sin él (la demo, o no se pudo leer) no se cierra nada: lo que no aplica lo decide la API. */
  plan?: PlanDelPanel | null
  onVerPlanes?: () => void }

export default function AvanzadoTurnos({ servicios = [], ...p }: Props) {
  return <AvanzadoRealProvider servicios={servicios}><Hub {...p} /></AvanzadoRealProvider>
}

function Hub({ rubro, avisar, plan, onVerPlanes }: Omit<Props, 'servicios'>) {
  const router = useRouter()
  const real = useAvanzadoReal()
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
  const [catalogoActivo, setCatalogoActivo] = useState<boolean | null>(null)
  useEffect(() => {
    if (!leerCatalogo) return
    let vivo = true
    leerCatalogo.leer().then(c => { if (vivo) setCatalogoActivo(c.activo) }, () => {})
    return () => { vivo = false }
  }, [leerCatalogo])
  if (leerCatalogo) activas.catalogo = catalogoActivo ?? false
  // Sin el Avanzado, lo que quedó prendido de la prueba no corre: no se muestra como activo.
  const cerrada = (f: Funcion) => !!plan && !plan.avanzado.vigente && !f.enTodos
  for (const f of FUNCIONES) if (cerrada(f)) activas[f.id] = false
  const aviso = avisoDeAvanzado(plan)
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [busca, setBusca] = useState('')

  const idQuery = typeof router.query.funcion === 'string' ? router.query.funcion : undefined
  const abierta = idQuery ? FUNCIONES.find(f => f.id === idQuery && !cerrada(f)) : undefined

  const irA = (id?: FuncionId) => {
    const { funcion: _f, ...resto } = router.query
    void _f
    void router.replace({ pathname: router.pathname, query: id ? { ...resto, funcion: id } : resto }, undefined, { shallow: true, scroll: true })
  }
  const setActiva = (id: FuncionId) => (v: boolean) => {
    if (id === 'catalogo' && leerCatalogo) return setCatalogoActivo(v) // ya lo guardó la pantalla
    const seccion = FUNCIONES.find(f => f.id === id)?.real
    if (!seccion) return guardar({ avanzado: { ...demo.avanzado, [id]: v } })
    if (!real.config) return
    real.guardar({ [seccion]: { ...real.config[seccion], activa: v } }).then(
      () => { if (real.deVerdad) avisar?.(v ? 'Prendido' : 'Apagado', v ? 'Ya corre en tu página de reservas.' : 'Tus clientes ya no lo ven.') },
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

  const recomendadas = FUNCIONES.filter(f => f.recomendada(rubro))
  const hayRecomendadas = recomendadas.length > 0
  const nActivas = FUNCIONES.filter(f => activas[f.id]).length // lo guardado de funciones que ya no existen no cuenta
  const q = busca.trim().toLowerCase()
  const visibles = (f: Funcion) =>
    (filtro === 'todas' || (filtro === 'recomendadas' ? f.recomendada(rubro) : activas[f.id]))
    && (!q || `${f.label} ${f.desc} ${grupoPorId(f.grupo).label}`.toLowerCase().includes(q))
  const hayAlguna = FUNCIONES.some(visibles)
  const clientes = pluralCliente(rubro).toLowerCase()
  const filtros: { id: Filtro; label: string }[] = [
    { id: 'todas', label: `Todas (${FUNCIONES.length})` },
    ...(hayRecomendadas ? [{ id: 'recomendadas' as const, label: `Recomendadas (${recomendadas.length})` }] : []),
    { id: 'activas', label: `Activas (${nActivas})` },
  ]

  return (
    <div className="rv-pagina">
      <style>{CSS_AVANZADO}</style>
      <Encabezado
        rotulo={aviso?.tipo === 'frena' ? 'Se suma a tu plan' : aviso ? 'En tu prueba gratis' : 'Incluido en tu plan'}
        titulo="Avanzado"
        bajada={<>
          {FUNCIONES.length} herramientas para llenar huecos, cobrar mejor y que tus {clientes} vuelvan.
          {hayRecomendadas
            ? <> Las recomendadas son las que mejor le calzan a {rubro.label.toLowerCase()}.</>
            : <> Para {rubro.label.toLowerCase()} sirven todas por igual: elegí por lo que más te importa hoy.</>}
        </>}
        acciones={<span className="rv-chip rv-chip--primario" role="status"><b className="rv-num">{nActivas}</b> de {FUNCIONES.length} activas</span>}
      />

      {aviso && onVerPlanes && <AvisoPlan aviso={aviso} onVerPlanes={onVerPlanes} />}

      <div className="tua-barra">
        <Buscador value={busca} onChange={setBusca} placeholder="Buscar una función" />
        <Segmentado label="Filtrar funciones" valor={filtro} onChange={setFiltro} opciones={filtros} />
      </div>

      <div aria-live="polite" className="rv-sr">{hayAlguna ? `${FUNCIONES.filter(visibles).length} funciones` : 'Ninguna función coincide'}</div>

      <div className="tua-grupos">
      {GRUPOS.map(g => {
        // Recomendadas primero dentro de cada grupo; el resto conserva el orden del catálogo.
        const lista = FUNCIONES.filter(f => f.grupo === g.id && visibles(f))
          .sort((a, b) => Number(b.recomendada(rubro)) - Number(a.recomendada(rubro)))
        if (lista.length === 0) return null
        return (
          <section key={g.id} aria-labelledby={`tua-g-${g.id}`} className="tua-grupo">
            <div className="tua-grupo-cab">
              <span className="tuc-card-ico" aria-hidden><g.Icon size={16} strokeWidth={1.7} /></span>
              <div>
                <h2 id={`tua-g-${g.id}`} className="rv-h2">{g.label}</h2>
                <p className="tuc-card-bajada">{g.desc}</p>
              </div>
            </div>
            <div className="tua-hub">
              {lista.map(f => <TarjetaFuncion key={f.id} f={f} rubro={rubro} activa={activas[f.id]} cerrada={cerrada(f)} onAbrir={() => (cerrada(f) ? onVerPlanes?.() : irA(f.id))} />)}
            </div>
          </section>
        )
      })}
      </div>

      {!hayAlguna && (
        <Vacio Icon={q ? SearchX : Sparkles}
          titulo={q ? `Nada coincide con “${busca.trim()}”` : filtro === 'activas' ? 'Todavía no prendiste ninguna función' : 'Sin recomendaciones especiales'}
          accion={<Boton variant="outline" size="sm" onClick={() => { setBusca(''); setFiltro('todas') }}>Ver todas las funciones</Boton>}>
          {q ? 'Probá con otra palabra, o mirá el catálogo completo.'
            : filtro === 'activas' ? 'Entrá a cualquiera, dejala configurada y prendela cuando quieras.'
              : `Para ${rubro.label.toLowerCase()} todas sirven por igual: elegí por el objetivo que más te importa hoy.`}
        </Vacio>
      )}
    </div>
  )
}

function TarjetaFuncion({ f, rubro, activa, cerrada, onAbrir }: { f: Funcion; rubro: RubroTurnos; activa: boolean; cerrada: boolean; onAbrir: () => void }) {
  const rec = f.recomendada(rubro)
  return (
    <button type="button" onClick={onAbrir} className="rv-card rv-card--accion tua-funcion" aria-label={`${f.label}. ${cerrada ? 'Es del Avanzado' : activa ? 'Activo' : 'Inactivo'}${rec ? `. Recomendado para ${rubro.label}` : ''}. ${cerrada ? 'Ver planes' : 'Configurar'}`}>
      <span className="tuc-card-ico" aria-hidden><f.Icon size={16} strokeWidth={1.7} /></span>
      <span className="tua-funcion-txt">
        <span className="tua-funcion-tit">
          <span className="rv-h3">{f.label}</span>
          {rec && <span className="rv-chip rv-chip--primario" style={{ height: 22, fontSize: 11 }}><Sparkles size={11} aria-hidden />Recomendado</span>}
        </span>
        <span className="tua-funcion-desc" style={{ display: 'block' }}>{f.desc}</span>
      </span>
      <span className="tua-funcion-lado">
        {cerrada ? <span className="rv-chip">Con Avanzado</span> : <BadgeEstado on={activa} />}
        <span className="tua-funcion-ir"><span>{cerrada ? 'Ver planes' : 'Configurar'}</span><ArrowRight size={15} aria-hidden /></span>
      </span>
    </button>
  )
}
