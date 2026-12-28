import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, ChevronRight, ExternalLink, PencilLine, Plus, RefreshCw, Scale, Trash2 } from 'lucide-react'
import {
  platformApi,
  type AuditArea, type AuditEstado, type AuditItemRow, type AuditListado, type AuditSeveridad,
  type CreateAuditItemInput, type UpdateAuditItemInput,
} from '@/lib/platform/api'
import {
  Buscador, Chip, ConfirmModal, Empty, ErrorBox, Field, Loader, ModalShell, PageHeader,
  btnGhost, btnGhostSm, btnPrimary, inputStyle, dateTime,
} from './ui'
import { MarkdownInforme, MD_CSS } from './MarkdownInforme'
import { DocumentoAuditoria, Severidad, SEV_LABEL } from './DocumentoAuditoria'
import { DecisionesAuditoria } from './DecisionesAuditoria'

// Auditoría interna del equipo (super admin → Auditoría).
//
// Un solo tablero para TODO lo que hay que revisar de Órbita: los módulos de
// la API, del panel y de la tienda, las revisiones transversales y los
// hallazgos que dejaron las auditorías anteriores. Cada ítem tiene estado,
// responsable, informe completo en Markdown (cómo está hecho el módulo y qué
// se verificó), notas y una lista de verificaciones para tildar. Todos los
// informes juntos se exportan como PDF desde "Documento" (DocumentoAuditoria). Lo edita todo el equipo a la vez: la lista se vuelve a pedir cada
// 20 s y al volver a la pestaña, así lo que tildó otro aparece solo.
//
// La lista base sale del seed del backend (platform/audit/audit-seed.ts); lo
// que se carga acá nunca se pisa desde el seed.

const AREAS: { id: AuditArea | 'TODO'; label: string }[] = [
  { id: 'TODO', label: 'Todo' },
  { id: 'BACKEND', label: 'Backend' },
  { id: 'FRONTEND', label: 'Frontend' },
  { id: 'TRANSVERSAL', label: 'Transversal' },
  { id: 'HALLAZGO', label: 'Hallazgos' },
]

const ESTADOS: { id: AuditEstado; label: string; tone: 'gray' | 'blue' | 'green' }[] = [
  { id: 'PENDIENTE', label: 'Pendiente', tone: 'gray' },
  { id: 'EN_CURSO', label: 'En curso', tone: 'blue' },
  { id: 'HECHO', label: 'Hecho', tone: 'green' },
]

const SEVERIDADES = Object.keys(SEV_LABEL) as AuditSeveridad[]

const AREA_LABEL: Record<AuditArea, string> = { BACKEND: 'Backend', FRONTEND: 'Frontend', TRANSVERSAL: 'Transversal', HALLAZGO: 'Hallazgo' }

const REFRESCO_MS = 20_000

export function TabAuditoria({ currentAdminId }: { currentAdminId: string }) {
  const [data, setData] = useState<AuditListado | null>(null)
  const [error, setError] = useState('')
  // Aparte de `error`: la recarga que sigue a un guardado fallido limpia
  // `error` al salir bien, y el aviso de que no se guardó tiene que quedar.
  const [errorGuardar, setErrorGuardar] = useState('')
  const [refrescando, setRefrescando] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [area, setArea] = useState<AuditArea | 'TODO'>('TODO')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [soloSinResponsable, setSoloSinResponsable] = useState(false)
  const [soloMios, setSoloMios] = useState(false)
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set())
  const [creando, setCreando] = useState(false)
  const [documento, setDocumento] = useState(false)
  const [decisiones, setDecisiones] = useState(false)
  const cargandoRef = useRef(false)
  const tieneDatosRef = useRef(false)

  // `silencioso` = refresco de fondo: no muestra el spinner del botón y no
  // pisa la pantalla con un error si ya hay datos válidos cargados.
  const cargar = useCallback(async (silencioso: boolean) => {
    if (cargandoRef.current) return
    cargandoRef.current = true
    if (!silencioso) setRefrescando(true)
    try {
      const r = await platformApi.audit()
      tieneDatosRef.current = true
      setData(r)
      setError('')
    } catch (e) {
      if (!silencioso || !tieneDatosRef.current) setError(e instanceof Error ? e.message : 'No se pudo cargar la auditoría.')
    } finally {
      cargandoRef.current = false
      if (!silencioso) setRefrescando(false)
    }
  }, [])

  useEffect(() => {
    // setTimeout 0 y no llamada directa: el linter de React Compiler no acepta
    // que el efecto llame a algo que hace setState (mismo gotcha que el
    // tutorial del panel).
    const primera = window.setTimeout(() => void cargar(true), 0)
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') void cargar(true) }, REFRESCO_MS)
    const alVolver = () => { if (document.visibilityState === 'visible') void cargar(true) }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      window.clearTimeout(primera)
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [cargar])

  // Actualización optimista: se aplica local, se manda, y si falla se vuelve a
  // pedir la lista entera (más simple y más seguro que deshacer a mano).
  const actualizar = useCallback(async (id: string, input: UpdateAuditItemInput) => {
    try {
      const fila = await platformApi.updateAuditItem(id, input)
      setData((d) => d ? { ...d, items: d.items.map((i) => (i.id === id ? fila : i)), resumen: resumirLocal(d.items.map((i) => (i.id === id ? fila : i))) } : d)
      setErrorGuardar('')
    } catch (e) {
      setErrorGuardar(e instanceof Error ? e.message : 'No se pudo guardar.')
      void cargar(true)
    }
  }, [cargar])

  const toggleAbierto = (id: string) => setAbiertos((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })

  const visibles = useMemo(() => {
    if (!data) return []
    const q = busqueda.trim().toLowerCase()
    return data.items.filter((i) => {
      if (area !== 'TODO' && i.area !== area) return false
      if (soloPendientes && i.estado === 'HECHO') return false
      if (soloSinResponsable && (i.responsable || i.estado === 'HECHO')) return false
      if (soloMios && i.responsable?.id !== currentAdminId) return false
      if (!q) return true
      const texto = [i.titulo, i.ruta, i.foco, i.grupo, i.notas, i.informe, i.responsable?.name, ...i.checks.map((c) => c.texto)].filter(Boolean).join(' ').toLowerCase()
      return texto.includes(q)
    })
  }, [data, busqueda, area, soloPendientes, soloSinResponsable, soloMios, currentAdminId])

  // Agrupa preservando el orden del seed.
  const grupos = useMemo(() => {
    const out: { nombre: string; area: AuditArea; items: AuditItemRow[] }[] = []
    for (const it of visibles) {
      const g = out.find((x) => x.nombre === it.grupo && x.area === it.area)
      if (g) g.items.push(it)
      else out.push({ nombre: it.grupo, area: it.area, items: [it] })
    }
    return out
  }, [visibles])

  // Cuántas decisiones esperan que alguien elija qué hacer. Va en el badge del
  // botón: sin el número, la pantalla no se abre nunca. Cuenta sobre TODOS los
  // ítems, no sobre los visibles — los filtros de arriba no la tienen que tapar.
  const pendientesDeDecidir = useMemo(
    () => (data?.items ?? []).filter((i) => i.key.startsWith('decision.') && !i.decision).length,
    [data],
  )

  if (error && !data) return <ErrorBox msg={error} />
  if (!data) return <Loader />

  const { resumen } = data
  const pct = resumen.total ? Math.round((resumen.hechos / resumen.total) * 100) : 0
  // De qué gravedad son los hallazgos abiertos: la misma cuenta que resumirLocal.
  const abiertosDe = (s: AuditSeveridad) => data.items.filter((i) => i.area === 'HALLAZGO' && i.estado !== 'HECHO' && i.severidad === s).length
  const gravedad = SEVERIDADES.filter((s) => s !== 'INFO').map((s) => ({ s, n: abiertosDe(s) })).filter((x) => x.n > 0)

  return (
    <div className="sa-pantalla">
      <style>{MD_CSS}</style>

      <PageHeader
        title="Auditoría"
        subtitle="Lo que tilda cada uno lo ven todos."
        action={
          <div className="pr-cab-acciones">
            <button onClick={() => setDecisiones(true)} className="ds-hover" style={btnGhost} title="Recorrer lo que no se destraba con código y elegir qué hacer con cada uno">
              <Scale size={16} strokeWidth={1.9} aria-hidden /> Decisiones
              {pendientesDeDecidir > 0 && <em>{pendientesDeDecidir}</em>}
            </button>
            <button onClick={() => setDocumento(true)} className="ds-hover" style={btnGhost} title="Ver todos los informes juntos y guardarlos como PDF">
              <BookOpen size={16} strokeWidth={1.9} aria-hidden /> Documento
            </button>
            <button onClick={() => void cargar(false)} className="ds-hover" style={btnGhost} aria-label="Actualizar" title="Actualizar ahora (también se actualiza solo cada 20 s)">
              <RefreshCw size={16} strokeWidth={1.9} aria-hidden style={{ animation: refrescando ? 'orbita-spin 0.7s linear infinite' : undefined }} />
            </button>
            <button onClick={() => setCreando(true)} className="ds-hover pr-principal" style={btnPrimary}>
              <Plus size={16} strokeWidth={2} aria-hidden /> Agregar ítem
            </button>
          </div>
        }
      />

      {(errorGuardar || error) && <ErrorBox msg={errorGuardar || error} />}

      {/* Lo que hay que resolver manda, y es el único número en rojo; lo demás acompaña. */}
      <div className="pr-cifras pr-cifras-aud">
        <div className="pr-cifra" data-alarma={resumen.hallazgosAbiertos ? '' : undefined}>
          <strong>{resumen.hallazgosAbiertos}</strong>
          <span>
            Hallazgos abiertos
            {gravedad.length > 0
              ? <small className="pr-gravedad">{gravedad.map(({ s, n }) => <Severidad key={s} valor={s} cuantas={n} />)}</small>
              : <small>Críticos, altos, medios y bajos sin resolver</small>}
          </span>
        </div>
        <dl>
          <div>
            <dt>Auditado</dt>
            <dd>
              {resumen.hechos} / {resumen.total}
              <small>{pct}% del inventario</small>
              <span className="pr-kpi-avance" role="progressbar" aria-label="Auditado" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></span>
            </dd>
          </div>
          <div><dt>En curso</dt><dd>{resumen.enCurso}<small>Alguien lo está mirando</small></dd></div>
          <div><dt>Sin responsable</dt><dd>{resumen.sinResponsable}<small>Pendientes que nadie tomó</small></dd></div>
        </dl>
      </div>

      <div className="sa-solapas" role="tablist" aria-label="Área">
        {AREAS.map((a) => {
          const n = a.id === 'TODO' ? resumen.total : (resumen.porArea[a.id]?.total ?? 0)
          const h = a.id === 'TODO' ? resumen.hechos : (resumen.porArea[a.id]?.hechos ?? 0)
          return (
            <button key={a.id} type="button" role="tab" aria-selected={area === a.id} onClick={() => setArea(a.id)}>
              {a.label} <em>{h}/{n}</em>
            </button>
          )
        })}
      </div>

      <div className="sa-herramientas pr-filtros">
        <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar módulo, ruta, foco, verificación…" etiqueta="Buscar en la auditoría" />
        <div className="pr-pildoras">
          <FiltroToggle activo={soloPendientes} onClick={() => setSoloPendientes((v) => !v)}>Solo pendientes</FiltroToggle>
          <FiltroToggle activo={soloSinResponsable} onClick={() => setSoloSinResponsable((v) => !v)}>Sin responsable</FiltroToggle>
          <FiltroToggle activo={soloMios} onClick={() => setSoloMios((v) => !v)}>Los míos</FiltroToggle>
        </div>
      </div>

      {grupos.length === 0 && <Empty text="Nada coincide con ese filtro." />}

      <div className="pr-grupos">
        {grupos.map((g) => (
          <section key={`${g.area}:${g.nombre}`} className="pr-grupo">
            <div className="pr-grupo-cab">
              <div>
                <h2>{g.nombre}</h2>
                <span>{AREA_LABEL[g.area]}</span>
              </div>
              <span>{g.items.filter((i) => i.estado === 'HECHO').length} de {g.items.length}</span>
            </div>
            <div className="pr-grupo-lista">
              {g.items.map((it) => (
                <FilaItem
                  key={it.id}
                  item={it}
                  admins={data.admins}
                  abierto={abiertos.has(it.id)}
                  onToggle={() => toggleAbierto(it.id)}
                  onActualizar={(input) => actualizar(it.id, input)}
                  onBorrado={() => void cargar(true)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {documento && <DocumentoAuditoria data={data} onClose={() => setDocumento(false)} />}
      {decisiones && (
        <DecisionesAuditoria
          data={data}
          onClose={() => setDecisiones(false)}
          onCambio={(fila) => setData((d) => (d ? { ...d, items: d.items.map((i) => (i.id === fila.id ? fila : i)) } : d))}
        />
      )}

      {creando && (
        <CrearItemModal
          grupos={Array.from(new Set(data.items.map((i) => i.grupo)))}
          onClose={() => setCreando(false)}
          onCreado={() => { setCreando(false); void cargar(true) }}
        />
      )}
    </div>
  )
}

// ─── Fila + detalle ───────────────────────────────────────────────────────────

function FilaItem({ item, admins, abierto, onToggle, onActualizar, onBorrado }: {
  item: AuditItemRow
  admins: { id: string; name: string }[]
  abierto: boolean
  onToggle: () => void
  onActualizar: (input: UpdateAuditItemInput) => Promise<void>
  onBorrado: () => void
}) {
  const estado = ESTADOS.find((e) => e.id === item.estado) ?? ESTADOS[0]
  const total = item.checks.length
  const pct = total ? Math.round((item.checksHechos / total) * 100) : 0
  const todosTildados = total > 0 && item.checksHechos === total && item.estado !== 'HECHO'
  const extra = [item.informe && 'Con informe', item.esPersonalizado && 'Agregado a mano'].filter(Boolean).join(' · ')

  return (
    <div className="pr-item" data-estado={item.estado}>
      <div className="pr-item-fila">
        <button
          onClick={onToggle}
          aria-expanded={abierto}
          aria-label={abierto ? 'Cerrar detalle' : 'Ver verificaciones'}
          className="pr-item-abrir"
        >
          <ChevronRight size={17} aria-hidden />
        </button>

        <div className="pr-item-texto" onClick={onToggle}>
          <div className="pr-item-titulo">
            <b>{item.titulo}</b>
            {item.severidad && <Severidad valor={item.severidad} />}
            {extra && <small>{extra}</small>}
          </div>
          <p>{item.foco}</p>
          {/* En el celular el estado y el responsable se leen acá y se cambian adentro, en el detalle. */}
          <div className="pr-item-meta sa-solo-celu">
            {item.severidad && <Severidad valor={item.severidad} />}
            <Chip text={estado.label} tone={estado.tone} dot />
            <span>{item.responsable?.name ?? 'Sin responsable'}</span>
            <span>{item.checksHechos} de {total}</span>
            {item.informe && <span>Con informe</span>}
            {item.esPersonalizado && <span>Agregado a mano</span>}
          </div>
        </div>

        {/* Quién y dónde; cómo está y cuánto falta. */}
        <div className="pr-item-quien sa-solo-compu">
          <SelectorResponsable item={item} admins={admins} onActualizar={onActualizar} />
          {item.ruta && <small title={item.ruta}>{item.ruta}</small>}
        </div>
        <div className="pr-item-como sa-solo-compu">
          <SelectorEstado valor={item.estado} onChange={(e) => void onActualizar({ estado: e })} />
          <small title={`${item.checksHechos} de ${total} verificaciones`}>
            {item.checksHechos} de {total}
            {pct > 0 && pct < 100 && <i aria-hidden><i style={{ width: `${pct}%` }} /></i>}
          </small>
        </div>

        {item.informeUrl && (
          <a href={item.informeUrl} target="_blank" rel="noopener noreferrer" className="sa-link pr-item-link" title={item.informeUrl}>
            <ExternalLink size={14} aria-hidden /> Link
          </a>
        )}
      </div>

      {abierto && (
        <DetalleItem item={item} admins={admins} estadoLabel={estado.label} todosTildados={todosTildados} onActualizar={onActualizar} onBorrado={onBorrado} />
      )}
    </div>
  )
}

function DetalleItem({ item, admins, estadoLabel, todosTildados, onActualizar, onBorrado }: {
  item: AuditItemRow
  admins: { id: string; name: string }[]
  estadoLabel: string
  todosTildados: boolean
  onActualizar: (input: UpdateAuditItemInput) => Promise<void>
  onBorrado: () => void
}) {
  const [informe, setInforme] = useState(item.informeUrl ?? '')
  const [notas, setNotas] = useState(item.notas ?? '')
  const [nuevoCheck, setNuevoCheck] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [errorLocal, setErrorLocal] = useState('')

  // Si otro del equipo cambió el informe o las notas, se refleja acá salvo
  // que uno esté a mitad de escribir (el campo local tiene la última palabra
  // hasta que se guarda).
  const ultimoInforme = useRef(item.informeUrl ?? '')
  const ultimasNotas = useRef(item.notas ?? '')
  useEffect(() => {
    if (ultimoInforme.current !== (item.informeUrl ?? '')) { ultimoInforme.current = item.informeUrl ?? ''; setInforme(item.informeUrl ?? '') }
    if (ultimasNotas.current !== (item.notas ?? '')) { ultimasNotas.current = item.notas ?? ''; setNotas(item.notas ?? '') }
  }, [item.informeUrl, item.notas])

  const guardarTexto = async () => {
    const cambios: UpdateAuditItemInput = {}
    if ((item.informeUrl ?? '') !== informe.trim()) cambios.informeUrl = informe.trim() || null
    if ((item.notas ?? '') !== notas.trim()) cambios.notas = notas.trim() || null
    if (Object.keys(cambios).length === 0) return
    if (cambios.informeUrl && !/^https?:\/\/\S+$/i.test(cambios.informeUrl)) {
      setErrorLocal('El informe tiene que ser un link que empiece con http:// o https://')
      return
    }
    setErrorLocal('')
    setGuardando(true)
    await onActualizar(cambios)
    setGuardando(false)
  }

  const agregarCheck = async () => {
    const texto = nuevoCheck.trim()
    if (texto.length < 3) return
    setNuevoCheck('')
    await onActualizar({ nuevosChecks: [texto] })
  }

  return (
    <div className="pr-detalle">
      <div className="pr-detalle-elige sa-solo-celu">
        <div>Responsable <SelectorResponsable item={item} admins={admins} onActualizar={onActualizar} /></div>
        <div>Estado <SelectorEstado valor={item.estado} onChange={(estado) => void onActualizar({ estado })} /></div>
      </div>

      <div>
        <h3>Verificaciones</h3>
        {item.checks.length === 0 && <Empty text="Este ítem no tiene verificaciones todavía." />}
        {item.checks.map((c) => (
          <label key={c.id} className="pr-verif">
            <input type="checkbox" checked={c.hecho} onChange={(e) => void onActualizar({ checks: [{ id: c.id, hecho: e.target.checked }] })} />
            <span>{c.texto}</span>
          </label>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); void agregarCheck() }} className="pr-verif-nueva">
          <input
            value={nuevoCheck}
            onChange={(e) => setNuevoCheck(e.target.value)}
            placeholder="Sumar una verificación…"
            aria-label="Nueva verificación"
            className="ds-field"
            style={inputStyle}
          />
          <button type="submit" disabled={nuevoCheck.trim().length < 3} className="ds-hover" style={btnGhost}>Agregar</button>
        </form>
        {todosTildados && (
          <div className="sa-aviso" data-tono="green" style={{ marginTop: 14 }}>
            <span>Todas las verificaciones están tildadas.</span>
            <button onClick={() => void onActualizar({ estado: 'HECHO' })} className="ds-hover" style={btnGhostSm}>Marcar como hecho</button>
          </div>
        )}
      </div>

      <div className="pr-detalle-lado">
        {errorLocal && <ErrorBox msg={errorLocal} />}
        <Field label="Link externo (opcional)" hint="PR, Notion, Docs… si el informe de acá abajo se apoya en algo de afuera.">
          <input
            value={informe}
            onChange={(e) => setInforme(e.target.value)}
            onBlur={() => void guardarTexto()}
            placeholder="https://…"
            className="ds-field"
            style={inputStyle}
          />
        </Field>
        <Field label="Notas">
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            onBlur={() => void guardarTexto()}
            rows={4}
            placeholder="Qué se encontró, qué falta, decisiones…"
            className="ds-field"
            style={{ ...inputStyle, height: 'auto', padding: '9px 13px', lineHeight: 1.5, resize: 'vertical' }}
          />
        </Field>
        <div className="pr-meta">
          {guardando && <div>Guardando…</div>}
          {item.ruta && <div>{item.ruta}</div>}
          <div>Estado: <strong>{estadoLabel}</strong>{item.hechoPor && item.hechoAt && <> · hecho por {item.hechoPor.name} el {dateTime(item.hechoAt)}</>}</div>
          {item.actualizadoPor && <div>Última edición: {item.actualizadoPor.name} · {dateTime(item.updatedAt)}</div>}
        </div>
        {item.esPersonalizado && (
          <div>
            <button onClick={() => setBorrando(true)} className="ds-hover" style={{ ...btnGhostSm, color: 'var(--color-error)' }}>
              <Trash2 size={14} aria-hidden /> Borrar este ítem
            </button>
          </div>
        )}
      </div>

      <SeccionInforme item={item} onActualizar={onActualizar} />

      {borrando && (
        <ConfirmModal
          title={`¿Borrar "${item.titulo}"?`}
          body="Se pierde con sus verificaciones y notas. Solo se pueden borrar los ítems agregados a mano."
          confirmLabel="Borrar"
          onCancel={() => setBorrando(false)}
          onConfirm={async () => { await platformApi.removeAuditItem(item.id); setBorrando(false); onBorrado() }}
        />
      )}
    </div>
  )
}

// ─── Informe del ítem ─────────────────────────────────────────────────────────

// El informe completo del módulo, en Markdown. Se ve renderizado; "Editar"
// abre el editor de texto plano con vista previa. Es la pieza que después se
// junta en el documento PDF, así que la guía apunta a una estructura común.
const GUIA_INFORME = `## Qué hace
(una o dos frases: para qué existe este módulo y quién lo usa)

## Cómo está hecho
- Archivos principales y responsabilidades
- Flujo principal paso a paso
- Tablas / modelos que toca

## Verificaciones
| # | Verificación | Resultado | Evidencia |
|---|---|---|---|
| 1 | … | Cumple / Parcial / No cumple | archivo:línea |

## Hallazgos
- (qué se encontró, severidad, qué habría que hacer)

## Pendiente / decisiones
- …`

function SeccionInforme({ item, onActualizar }: { item: AuditItemRow; onActualizar: (input: UpdateAuditItemInput) => Promise<void> }) {
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState('')
  const [previa, setPrevia] = useState(false)
  const [guardando, setGuardando] = useState(false)

  const empezar = () => { setBorrador(item.informe ?? GUIA_INFORME); setPrevia(false); setEditando(true) }
  const cancelar = () => { setEditando(false); setBorrador('') }
  const guardar = async () => {
    const texto = borrador.trim()
    setGuardando(true)
    await onActualizar({ informe: texto || null })
    setGuardando(false)
    setEditando(false)
  }
  const cambiado = editando && borrador.trim() !== (item.informe ?? '').trim()

  if (editando) {
    return (
      <div className="pr-informe">
        <div className="pr-informe-cab">
          <h3>Informe · Markdown</h3>
          <div className="sa-varios">
            <button type="button" onClick={() => setPrevia((v) => !v)} aria-pressed={previa} className="ds-hover" style={btnGhostSm}>
              {previa ? 'Volver a editar' : 'Vista previa'}
            </button>
            <button type="button" onClick={cancelar} disabled={guardando} className="ds-hover" style={btnGhostSm}>Cancelar</button>
            <button type="button" onClick={() => void guardar()} disabled={guardando || !cambiado} className="ds-hover" style={{ ...btnPrimary, height: 'var(--sa-boton-chico)', padding: '0 14px', fontSize: 13.5, opacity: guardando || !cambiado ? 0.6 : 1 }}>
              {guardando ? 'Guardando…' : 'Guardar informe'}
            </button>
          </div>
        </div>
        {previa ? (
          <div aria-live="polite">
            {borrador.trim() ? <MarkdownInforme texto={borrador} className="pr-lectura" /> : <Empty text="El informe está vacío." />}
          </div>
        ) : (
          <textarea
            value={borrador}
            onChange={(e) => setBorrador(e.target.value)}
            aria-label="Informe en Markdown"
            spellCheck={false}
            className="ds-field pr-informe-editor"
            style={{ ...inputStyle, height: 'auto', padding: '12px 14px', fontFamily: undefined, fontSize: undefined, resize: 'vertical' }}
          />
        )}
        <p className="sa-nota" style={{ marginTop: 10 }}>
          Formato: <code>## Título</code>, <code>- lista</code>, <code>| tabla |</code>, <code>**negrita**</code>, <code>`código`</code>, bloque entre <code>```</code>. Se guarda al apretar &ldquo;Guardar informe&rdquo;; si otro lo editó mientras tanto, gana el último que guarda.
        </p>
      </div>
    )
  }

  return (
    <div className="pr-informe">
      <div className="pr-informe-cab">
        <h3>Informe</h3>
        <button type="button" onClick={empezar} className="pr-accion">
          <PencilLine size={15} aria-hidden /> {item.informe ? 'Editar informe' : 'Escribir informe'}
        </button>
      </div>
      {item.informe
        ? <MarkdownInforme texto={item.informe} className="pr-lectura" />
        : <p className="sa-nota">Este ítem todavía no tiene informe. Es lo que va al documento PDF: cómo está hecho el módulo, qué se verificó y qué se encontró.</p>}
    </div>
  )
}

// ─── Piezas chicas ────────────────────────────────────────────────────────────

// Sin borde hasta que se lo toca: en una lista de ciento setenta filas, dos
// cajas por fila tapan lo que dice cada una.
function SelectorEstado({ valor, onChange }: { valor: AuditEstado; onChange: (e: AuditEstado) => void }) {
  const actual = ESTADOS.find((e) => e.id === valor) ?? ESTADOS[0]
  return (
    <span className="pr-elige" data-tono={actual.tone}>
      <select value={valor} onChange={(e) => onChange(e.target.value as AuditEstado)} aria-label="Estado" className="ds-field">
        {ESTADOS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
      </select>
    </span>
  )
}

function SelectorResponsable({ item, admins, onActualizar }: { item: AuditItemRow; admins: { id: string; name: string }[]; onActualizar: (input: UpdateAuditItemInput) => Promise<void> }) {
  return (
    <span className="pr-elige" data-nadie={item.responsable ? undefined : ''}>
      <select value={item.responsable?.id ?? ''} onChange={(e) => void onActualizar({ responsableId: e.target.value || null })} aria-label="Responsable" className="ds-field">
        <option value="">Sin responsable</option>
        {admins.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </span>
  )
}

function FiltroToggle({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={activo}>{children}</button>
}

// El resumen lo calcula el backend al listar; después de editar una fila se
// recalcula acá para no esperar al próximo refresco. Misma cuenta que
// PlatformAuditService.resumir.
function resumirLocal(items: AuditItemRow[]): AuditListado['resumen'] {
  const porArea: AuditListado['resumen']['porArea'] = {}
  let hechos = 0, enCurso = 0, sinResponsable = 0, hallazgosAbiertos = 0
  for (const it of items) {
    const a = (porArea[it.area] ??= { total: 0, hechos: 0, enCurso: 0 })
    a.total += 1
    if (it.estado === 'HECHO') { hechos += 1; a.hechos += 1 }
    if (it.estado === 'EN_CURSO') { enCurso += 1; a.enCurso += 1 }
    if (!it.responsable && it.estado !== 'HECHO') sinResponsable += 1
    if (it.area === 'HALLAZGO' && it.estado !== 'HECHO' && it.severidad !== 'INFO') hallazgosAbiertos += 1
  }
  return { total: items.length, hechos, enCurso, pendientes: items.length - hechos - enCurso, sinResponsable, hallazgosAbiertos, porArea }
}

// ─── Alta de un ítem a mano ───────────────────────────────────────────────────

function CrearItemModal({ grupos, onClose, onCreado }: { grupos: string[]; onClose: () => void; onCreado: () => void }) {
  const [area, setArea] = useState<AuditArea>('BACKEND')
  const [grupo, setGrupo] = useState(grupos[0] ?? '')
  const [titulo, setTitulo] = useState('')
  const [ruta, setRuta] = useState('')
  const [foco, setFoco] = useState('')
  const [severidad, setSeveridad] = useState<AuditSeveridad | ''>('')
  const [checks, setChecks] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const lista = checks.split('\n').map((s) => s.trim()).filter((s) => s.length >= 3)
    if (!titulo.trim() || !grupo.trim() || !foco.trim()) { setError('Completá grupo, título y qué hay que mirar.'); return }
    if (lista.length === 0) { setError('Sumá al menos una verificación (una por línea).'); return }
    setError('')
    setGuardando(true)
    try {
      const input: CreateAuditItemInput = {
        area, grupo: grupo.trim(), titulo: titulo.trim(), ruta: ruta.trim() || null, foco: foco.trim(),
        severidad: area === 'HALLAZGO' && severidad ? severidad : null, checks: lista,
      }
      await platformApi.createAuditItem(input)
      onCreado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear.')
      setGuardando(false)
    }
  }

  return (
    <ModalShell onClose={onClose} title="Agregar ítem a la auditoría" ancho={560}>
      <form onSubmit={handleSubmit} className="pr-form">
        {error && <ErrorBox msg={error} />}
        <div className="pr-dos">
        <Field label="Área">
          <select value={area} onChange={(e) => setArea(e.target.value as AuditArea)} className="ds-field" style={inputStyle}>
            {AREAS.filter((a) => a.id !== 'TODO').map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </Field>
        <Field label="Grupo" hint="Elegí uno existente o escribí uno nuevo.">
          <input list="au-grupos" value={grupo} onChange={(e) => setGrupo(e.target.value)} className="ds-field" style={inputStyle} />
          <datalist id="au-grupos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
        </Field>
        </div>
        <Field label="Título">
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} className="ds-field" style={inputStyle} />
        </Field>
        <Field label="Ruta (opcional)">
          <input value={ruta} onChange={(e) => setRuta(e.target.value)} placeholder="apps/api/src/…" className="ds-field" style={inputStyle} />
        </Field>
        {area === 'HALLAZGO' && (
          <Field label="Severidad">
            <select value={severidad} onChange={(e) => setSeveridad(e.target.value as AuditSeveridad | '')} className="ds-field" style={inputStyle}>
              <option value="">Sin severidad</option>
              {SEVERIDADES.map((s) => <option key={s} value={s}>{SEV_LABEL[s]}</option>)}
            </select>
          </Field>
        )}
        <Field label="Qué hay que mirar">
          <textarea value={foco} onChange={(e) => setFoco(e.target.value)} rows={3} className="ds-field" style={{ ...inputStyle, height: 'auto', padding: '9px 13px', lineHeight: 1.5, resize: 'vertical' }} />
        </Field>
        <Field label="Verificaciones" hint="Una por línea.">
          <textarea value={checks} onChange={(e) => setChecks(e.target.value)} rows={4} className="ds-field" style={{ ...inputStyle, height: 'auto', padding: '9px 13px', lineHeight: 1.5, resize: 'vertical' }} />
        </Field>
        <div className="sa-acciones pr-pie-fijo" style={{ marginTop: 4 }}>
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={guardando} className="ds-hover" style={btnPrimary}>{guardando ? 'Creando…' : 'Crear'}</button>
        </div>
      </form>
    </ModalShell>
  )
}
