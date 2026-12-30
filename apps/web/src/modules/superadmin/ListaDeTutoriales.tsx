import { useState } from 'react'
import { platformApi, type ModuloTutorial, type TutorialDeLaLista, type TutorialEstado, type ResponsableTutorial } from '@/lib/platform/api'
import type { ToastVariant } from '@/design-system/components/Toast'
import { Play } from 'lucide-react'
import { numero } from '@/modules/ventas/panel/difusion/formato'
import { useFetch, Chip, Loader, ErrorBox, Empty, ModalShell, btnGhost, btnGhostSm, btnPrimary, inputStyle } from './ui'
import { Avance, Numero } from './contenidoUi'

// La lista de tutoriales: qué hay y qué falta. La actualiza el Claude de cada persona por el conector (marca «en proceso» al
// empezar uno y carga el link de YouTube cuando el video está subido, que lo deja «hecho»: sin cola, aprobación ni correo).
// Acá se sigue el progreso y se mira cada video; los links NO se cargan desde esta pantalla, solo por el conector.
// Los estados y responsables, si hace falta, se corrigen.
// Se corrige de a uno (los selectores de cada fila) o de a varios: se tildan filas y una barra flotante pide confirmar el cambio.
// Cada tutorial es de un módulo (Tienda, Turnos, Alquileres o Gimnasio): la lista se pide por módulo y los que no son de Tienda
// llevan un chip con el suyo. La lista de un módulo nuevo la carga su responsable con su Claude (tutoriales_crear), no esta pantalla.
// Apps/api/src/marketing/videos/tutoriales.service.ts.

type Aviso = { variant: ToastVariant; title: string; description?: string }
// «En revisión» no se elige a mano: sale solo al registrar el video de ese tutorial.
type EstadoManual = Exclude<TutorialEstado, 'EN_REVISION'>

// Azul: alguien lo está haciendo. Ámbar: espera a que lo miren. Lo hecho no lleva color.
const ESTADO: Record<TutorialEstado, { texto: string; tono: 'gray' | 'amber' | 'blue' | 'green' }> = {
  FALTA: { texto: 'Falta', tono: 'gray' },
  EN_PROCESO: { texto: 'En proceso', tono: 'blue' },
  EN_REVISION: { texto: 'En revisión', tono: 'amber' },
  HECHO: { texto: 'Hecho', tono: 'green' },
}
const OPCIONES: { id: EstadoManual; texto: string }[] = [
  { id: 'FALTA', texto: 'Falta' },
  { id: 'EN_PROCESO', texto: 'En proceso' },
  { id: 'HECHO', texto: 'Hecho' },
]

export const RESPONSABLES: Record<ResponsableTutorial, { nombre: string; rol: string; etiqueta: string; tono: 'blue' | 'amber' | 'green' }> = {
  ALAN: { nombre: 'Alan', rol: 'CTO', etiqueta: 'Alan (CTO)', tono: 'blue' },
  MATEO: { nombre: 'Mateo', rol: 'CEO', etiqueta: 'Mateo (CEO)', tono: 'amber' },
  ALE: { nombre: 'Ale', rol: 'CPO', etiqueta: 'Ale (CPO)', tono: 'green' },
}

export const OPCIONES_RESPONSABLE: { id: ResponsableTutorial; texto: string }[] = [
  { id: 'ALAN', texto: 'Alan · CTO' },
  { id: 'MATEO', texto: 'Mateo · CEO' },
  { id: 'ALE', texto: 'Ale · CPO' },
]

const NOMBRE_MODULO: Record<ModuloTutorial, string> = { tienda: 'Tienda', turnos: 'Turnos', alquileres: 'Alquileres', gimnasio: 'Gimnasio' }
const MODULOS: ModuloTutorial[] = ['tienda', 'turnos', 'alquileres', 'gimnasio']
type FiltroModulo = ModuloTutorial | 'TODOS'
// La API de antes de los módulos no manda el módulo: todo lo que había era de Tienda.
const moduloDe = (t: TutorialDeLaLista): ModuloTutorial => t.modulo ?? 'tienda'

// Un clic en un control de la fila (el selector, la casilla) no debe contar como clic en la fila.
const esControl = (el: EventTarget) => !!(el as HTMLElement).closest('select, input, button, a, label')

export function ListaDeTutoriales({ puedeEditar, setAviso }: { puedeEditar: boolean; setAviso: (a: Aviso) => void }) {
  const [tick, setTick] = useState(0)
  const [modulo, setModulo] = useState<FiltroModulo>('TODOS')
  // La lista (y su resumen) se pide por módulo. Al cambiar de módulo no queda a la vista la del anterior mientras llega la
  // nueva: se ve el Loader, como en la primera carga. Al recargar el mismo módulo, la lista se queda en pantalla.
  const { data: cargada, loading, error } = useFetch(
    async () => ({ modulo, lista: await platformApi.tutorialesLista(modulo === 'TODOS' ? undefined : modulo) }),
    [tick, modulo],
  )
  const data = cargada?.modulo === modulo ? cargada.lista : null
  const [soloFaltan, setSoloFaltan] = useState(false)
  const [filtroResponsable, setFiltroResponsable] = useState<ResponsableTutorial | 'TODOS'>('TODOS')
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set())
  const [destino, setDestino] = useState<EstadoManual>('HECHO')
  const [destinoResponsable, setDestinoResponsable] = useState<ResponsableTutorial | 'SIN_CAMBIOS'>('SIN_CAMBIOS')
  const [guardando, setGuardando] = useState<Set<string>>(new Set())
  const [aplicando, setAplicando] = useState(false)
  const [viendo, setViendo] = useState<TutorialDeLaLista | null>(null)

  const recargar = () => setTick((n) => n + 1)
  const marcar = (id: string, on: boolean) => setGuardando((prev) => {
    const sig = new Set(prev)
    if (on) sig.add(id)
    else sig.delete(id)
    return sig
  })

  // Un cambio de a uno. La lista NO se vuelve a dibujar de cero: se pide de nuevo por detrás y la fila cambia en su lugar.
  const cambiar = async (t: TutorialDeLaLista, estado: EstadoManual) => {
    marcar(t.id, true)
    try {
      await platformApi.tutorialActualizar(t.id, { estado })
      recargar()
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo actualizar', description: e instanceof Error ? e.message : undefined })
    } finally {
      marcar(t.id, false)
    }
  }

  const cambiarAsignado = async (t: TutorialDeLaLista, asignadoA: ResponsableTutorial | null) => {
    marcar(t.id, true)
    try {
      await platformApi.tutorialActualizar(t.id, { asignadoA })
      recargar()
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo reasignar', description: e instanceof Error ? e.message : undefined })
    } finally {
      marcar(t.id, false)
    }
  }

  // El servidor ya filtra por módulo; se mira también acá por si la API todavía es la de antes y devuelve todo.
  const todosTutoriales = (data?.tutoriales ?? []).filter((t) => modulo === 'TODOS' || moduloDe(t) === modulo)
  const alanTutoriales = todosTutoriales.filter((t) => t.asignadoA === 'ALAN')
  const mateoTutoriales = todosTutoriales.filter((t) => t.asignadoA === 'MATEO')
  const aleTutoriales = todosTutoriales.filter((t) => t.asignadoA === 'ALE')

  const alanHechos = alanTutoriales.filter((t) => t.estado === 'HECHO').length
  const mateoHechos = mateoTutoriales.filter((t) => t.estado === 'HECHO').length
  const aleHechos = aleTutoriales.filter((t) => t.estado === 'HECHO').length

  const visibles = todosTutoriales.filter((t) => {
    if (soloFaltan && t.estado === 'HECHO') return false
    if (filtroResponsable !== 'TODOS' && t.asignadoA !== filtroResponsable) return false
    return true
  })

  // Los grupos son de cada módulo: el «Arrancar» de Gimnasio no se junta con el de Tienda.
  const agrupar = (lista: TutorialDeLaLista[]) => {
    const mapa = new Map<string, TutorialDeLaLista[]>()
    for (const t of lista) {
      const clave = `${moduloDe(t)}/${t.grupo}`
      mapa.set(clave, [...(mapa.get(clave) ?? []), t])
    }
    return mapa
  }
  const grupos = agrupar(visibles)
  // Cada grupo entero, también con los tutoriales que el filtro tapa: de ahí sale lo que dice su encabezado.
  const gruposEnteros = agrupar(todosTutoriales)

  // El resumen llega del servidor, ya del módulo pedido. La API de antes de los módulos no manda el módulo de cada tutorial
  // ni filtra por él: su resumen es el de toda la lista, así que con un módulo elegido se cuenta acá, sobre los que quedaron.
  const apiSinModulos = (data?.tutoriales ?? []).some((t) => !t.modulo)
  const cuantos = (estado: TutorialEstado) => todosTutoriales.filter((t) => t.estado === estado).length
  const r = !data
    ? undefined
    : modulo !== 'TODOS' && apiSinModulos
      ? { total: todosTutoriales.length, hechos: cuantos('HECHO'), enRevision: cuantos('EN_REVISION'), enProceso: cuantos('EN_PROCESO'), faltan: cuantos('FALTA') }
      : data.resumen
  const conVideo = todosTutoriales.filter((t) => t.youtubeId).length

  // Solo se tildan los que se pueden cambiar a mano y se ven ahora: si uno pasa a «en revisión» o lo tapa el filtro, se suelta solo.
  const seleccionables = visibles.filter((t) => t.estado !== 'EN_REVISION')
  const elegidos = seleccionables.filter((t) => seleccion.has(t.id))
  const todosElegidos = seleccionables.length > 0 && elegidos.length === seleccionables.length

  const alternar = (id: string) => setSeleccion((prev) => {
    const sig = new Set(prev)
    if (sig.has(id)) sig.delete(id)
    else sig.add(id)
    return sig
  })
  // Tilda o destilda varios juntos (todos, o un grupo): si ya están todos tildados los suelta, si no, completa los que faltan.
  const alternarVarios = (items: TutorialDeLaLista[]) => {
    const ids = items.filter((t) => t.estado !== 'EN_REVISION').map((t) => t.id)
    setSeleccion((prev) => {
      const sig = new Set(prev)
      if (ids.every((id) => sig.has(id))) ids.forEach((id) => sig.delete(id))
      else ids.forEach((id) => sig.add(id))
      return sig
    })
  }

  // Aplicar a todos los tildados, de a uno y en orden. Los que fallan quedan tildados para reintentar.
  const confirmar = async () => {
    setAplicando(true)
    const fallidos = new Set<string>()
    let motivo: string | undefined
    for (const t of elegidos) {
      try {
        const cambios: { estado?: EstadoManual; asignadoA?: ResponsableTutorial } = { estado: destino }
        if (destinoResponsable !== 'SIN_CAMBIOS') cambios.asignadoA = destinoResponsable
        await platformApi.tutorialActualizar(t.id, cambios)
      } catch (e) {
        fallidos.add(t.id)
        motivo ??= e instanceof Error ? e.message : undefined
      }
    }
    const hechos = elegidos.length - fallidos.size
    setSeleccion(fallidos)
    setAplicando(false)
    recargar()
    if (fallidos.size === 0) setAviso({ variant: 'success', title: `${hechos} ${hechos === 1 ? 'tutorial actualizado' : 'tutoriales actualizados'}` })
    else setAviso({ variant: 'error', title: `No se pudieron actualizar ${fallidos.size} de ${elegidos.length}`, description: motivo })
  }

  return (
    <div className="sa-columna mk-tutoriales">
      {/* Filtro por módulo: la lista y el resumen de abajo pasan a ser de ese módulo (se piden de nuevo al servidor). Queda
          afuera de la carga para que se pueda cambiar de módulo mientras llega la lista, o si la de un módulo no se pudo leer. */}
      <div className="sa-herramientas">
        <div role="group" aria-label="Filtrar por módulo" className="sa-segmentos mk-desliza">
          {(['TODOS', ...MODULOS] as const).map((id) => (
            <button key={id} type="button" onClick={() => setModulo(id)} aria-pressed={modulo === id}>{id === 'TODOS' ? 'Todos' : NOMBRE_MODULO[id]}</button>
          ))}
        </div>
        <div className="sa-varios sa-empuja mk-acciones-lista">
          <button type="button" onClick={() => { setSoloFaltan((v) => !v) }} aria-pressed={soloFaltan} className="ds-hover" style={btnGhost}>{soloFaltan ? 'Ver todos' : 'Ver solo lo que falta'}</button>
          <button type="button" onClick={recargar} className="ds-hover" style={btnGhost}>{loading && data ? 'Actualizando…' : 'Actualizar'}</button>
        </div>
      </div>

      {/* Mientras no hay lista de este módulo se ve el Loader: en la primera carga y al cambiar de módulo (ahí hay un render con
          la lista del módulo anterior y sin `loading` todavía, que antes caía en el error). El error, que se anuncia como
          alerta, sale solo si el pedido falló. Al recargar, la lista se queda en pantalla, con su scroll y su selección. */}
      {!data && !error ? <Loader /> : !data ? (
        <ErrorBox msg="No se pudo leer la lista de tutoriales." action={<button type="button" onClick={recargar} style={btnGhostSm}>Reintentar</button>} />
      ) : (
        <>
          {r && (
            <Avance pct={r.total > 0 ? (r.hechos / r.total) * 100 : 0}>
              <Numero principal etiqueta="Hechos" valor={numero(r.hechos)} de={r.total} />
              <Numero etiqueta="Faltan" valor={numero(r.faltan)} />
              <Numero etiqueta="En proceso" valor={numero(r.enProceso)} />
              {r.enRevision > 0 && <Numero etiqueta="En revisión" valor={numero(r.enRevision)} />}
              <Numero etiqueta="Con video" valor={numero(conVideo)} />
            </Avance>
          )}

          {/* Filtro por responsable (División equitativa 13 / 13 / 13) */}
          <div className="mk-de-quien">
            <div role="group" aria-label="Filtrar por responsable" className="sa-solapas">
              <button type="button" onClick={() => setFiltroResponsable('TODOS')} aria-pressed={filtroResponsable === 'TODOS'}>Todos<em>{todosTutoriales.length}</em></button>
              {([['ALAN', alanHechos, alanTutoriales.length], ['MATEO', mateoHechos, mateoTutoriales.length], ['ALE', aleHechos, aleTutoriales.length]] as const).map(([id, hechos, total]) => (
                <button key={id} type="button" onClick={() => setFiltroResponsable(id)} aria-pressed={filtroResponsable === id}>
                  {RESPONSABLES[id].nombre} · {RESPONSABLES[id].rol}<em>{hechos}/{total} hechos</em>
                </button>
              ))}
            </div>
            {puedeEditar && seleccionables.length > 1 && (
              <label className="mk-todos">
                <input type="checkbox" checked={todosElegidos} onChange={() => alternarVarios(seleccionables)} className="mk-casilla" />
                {todosElegidos ? 'Quitar la selección' : `Seleccionar todos (${seleccionables.length})`}
              </label>
            )}
          </div>

          {grupos.size === 0 ? (
            <Empty
              text={modulo !== 'TODOS' && todosTutoriales.length === 0
                ? `Todavía no hay tutoriales de ${NOMBRE_MODULO[modulo]}. Los carga su responsable con su Claude, por el conector (tutoriales_crear), al terminar el ciclo del módulo.`
                : 'No hay tutoriales para mostrar con los filtros aplicados.'}
            />
          ) : (
            <div className="mk-grupos">
              {[...grupos.entries()].map(([clave, items]) => {
                const grupo = items[0].grupo
                const delModulo = moduloDe(items[0])
                // Para el lector de pantalla: con todos los módulos puede haber dos «Arrancar».
                const nombre = delModulo === 'tienda' ? grupo : `${grupo} (${NOMBRE_MODULO[delModulo]})`
                const delGrupo = items.filter((t) => t.estado !== 'EN_REVISION')
                const grupoCompleto = delGrupo.length > 0 && delGrupo.every((t) => seleccion.has(t.id))
                // «Prioridad alta» y «opcional» son de cada tutorial: el encabezado lo dice solo si lo son todos los del
                // grupo; si lo son algunos, cada fila que lo es lleva su chip.
                const entero = gruposEnteros.get(clave) ?? items
                const todosPrioridad = entero.every((t) => t.prioridadAlta)
                const todosOpcionales = entero.every((t) => t.opcional)
                return (
                  <section key={clave} aria-label={nombre}>
                    <h3>
                      {puedeEditar && delGrupo.length > 0 && (
                        <input type="checkbox" checked={grupoCompleto} onChange={() => alternarVarios(items)} aria-label={`Seleccionar todo «${nombre}»`} className="mk-casilla" />
                      )}
                      <span>
                        {grupo}
                        {todosPrioridad && <small>prioridad alta</small>}
                        {todosOpcionales && <small>opcionales (sirven también como promo)</small>}
                      </span>
                    </h3>
                    <div className="mk-grupo">
                      {items.map((t) => {
                        const elegible = puedeEditar && t.estado !== 'EN_REVISION'
                        const marcado = seleccion.has(t.id) && elegible
                        const respInfo = t.asignadoA ? RESPONSABLES[t.asignadoA] : null
                        const etiquetas = [
                          // Solo cuando en el grupo no lo son todos: si lo son, ya lo dice el encabezado.
                          t.prioridadAlta && !todosPrioridad && <Chip key="p" text="prioridad alta" tone="amber" dot />,
                          t.opcional && !todosOpcionales && <Chip key="o" text="opcional" tone="gray" dot />,
                          // De qué módulo es: solo en los que no son de Tienda, que es lo que había siempre.
                          moduloDe(t) !== 'tienda' && <Chip key="m" text={NOMBRE_MODULO[moduloDe(t)]} tone="gray" dot />,
                        ].filter(Boolean)
                        return (
                          <div
                            key={t.id}
                            // El velo de «ds-hover» marca la fila bajo el mouse; la fila tildada lleva el color de selección.
                            className="ds-hover mk-tut"
                            data-selected={marcado ? 'true' : undefined}
                            onClick={elegible ? (e) => { if (!esControl(e.target)) alternar(t.id) } : undefined}
                            style={{ cursor: elegible ? 'pointer' : 'default' }}
                          >
                            {puedeEditar && (
                              <input
                                type="checkbox" checked={marcado} disabled={!elegible} onChange={() => alternar(t.id)}
                                aria-label={`Seleccionar «${t.titulo}»`} className="mk-casilla"
                              />
                            )}
                            <div className="mk-tut-texto">
                              <b>{t.titulo}</b>
                              {t.notas && <small>{t.notas}</small>}
                              {etiquetas.length > 0 && <span className="sa-varios">{etiquetas}</span>}
                              {/* En el teléfono, de quién es y cómo va; los selectores aparecen al tocar la fila. */}
                              <small className="sa-solo-celu mk-tut-linea"><Chip text={ESTADO[t.estado].texto} tone={ESTADO[t.estado].tono} dot /> {respInfo ? respInfo.nombre : 'Sin asignar'}</small>
                            </div>
                            {t.youtubeId ? (
                              <button type="button" onClick={() => setViendo(t)} className="ds-hover mk-ver" style={btnGhostSm}>
                                <Play size={13} aria-hidden="true" /><span>Ver video</span>
                              </button>
                            ) : <span />}
                            <span className="mk-tut-control">
                              {puedeEditar ? (
                                <select
                                  aria-label={`Responsable de ${t.titulo}`}
                                  value={t.asignadoA ?? ''}
                                  disabled={guardando.has(t.id) || aplicando}
                                  onChange={(e) => cambiarAsignado(t, (e.target.value || null) as ResponsableTutorial | null)}
                                  className="mk-select"
                                >
                                  <option value="">Sin asignar</option>
                                  {OPCIONES_RESPONSABLE.map((o) => <option key={o.id} value={o.id}>{o.texto}</option>)}
                                </select>
                              ) : respInfo ? respInfo.etiqueta : 'Sin asignar'}
                            </span>
                            <span className="mk-tut-control">
                              {elegible ? (
                                <>
                                  <i aria-hidden="true" className="sa-punto" data-tono={ESTADO[t.estado].tono} />
                                  <select
                                    aria-label={`Estado de ${t.titulo}`} value={t.estado} disabled={guardando.has(t.id) || aplicando}
                                    onChange={(e) => cambiar(t, e.target.value as EstadoManual)}
                                    className="mk-select"
                                  >
                                    {OPCIONES.map((o) => <option key={o.id} value={o.id}>{o.texto}</option>)}
                                  </select>
                                </>
                              ) : <Chip text={ESTADO[t.estado].texto} tone={ESTADO[t.estado].tono} dot />}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
            </div>
          )}
          <p className="sa-nota">Los videos están en YouTube: el link lo carga el Claude de cada uno por el conector.</p>
        </>
      )}

      {viendo?.youtubeId && (
        <ModalShell title={viendo.titulo} onClose={() => setViendo(null)} ancho={880}>
          <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', borderRadius: 12, overflow: 'hidden', background: '#000' }}>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${viendo.youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
              title={viendo.titulo}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
            />
          </div>
          <p className="sa-nota" style={{ marginTop: 12 }}>
            {viendo.pantallas.length > 0 ? `En el panel se ofrece en: ${viendo.pantallas.join(', ')}.` : 'Todavía no tiene pantalla del panel: no se ofrece en «Ver tutorial».'}{' '}
            <a href={`https://youtu.be/${viendo.youtubeId}`} target="_blank" rel="noreferrer" className="sa-link">Abrir en YouTube</a>
          </p>
        </ModalShell>
      )}

      {/* Barra flotante: aparece al tildar y queda a la vista aunque la lista sea larga. No cambia nada hasta tocar «Confirmar». */}
      {puedeEditar && elegidos.length > 0 && (
        <div
          role="region" aria-label="Cambiar el estado de los tutoriales seleccionados"
          className="mk-barra"
        >
          <b>{elegidos.length} {elegidos.length === 1 ? 'seleccionado' : 'seleccionados'}</b>
          <label>
            <span>Asignar a</span>
            <select
              value={destinoResponsable} onChange={(e) => setDestinoResponsable(e.target.value as ResponsableTutorial | 'SIN_CAMBIOS')} disabled={aplicando}
              className="ds-field" style={inputStyle}
            >
              <option value="SIN_CAMBIOS">(Sin cambiar)</option>
              {OPCIONES_RESPONSABLE.map((o) => <option key={o.id} value={o.id}>{o.texto}</option>)}
            </select>
          </label>
          <label>
            <span>Pasar a</span>
            <select
              value={destino} onChange={(e) => setDestino(e.target.value as EstadoManual)} disabled={aplicando}
              className="ds-field" style={inputStyle}
            >
              {OPCIONES.map((o) => <option key={o.id} value={o.id}>{o.texto}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => setSeleccion(new Set())} disabled={aplicando} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="button" onClick={confirmar} disabled={aplicando} style={btnPrimary}>
            {aplicando ? 'Guardando…' : 'Confirmar'}
          </button>
        </div>
      )}
    </div>
  )
}
