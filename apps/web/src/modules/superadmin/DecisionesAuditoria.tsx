import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, CircleSlash, MessageCircleQuestion, X } from 'lucide-react'
import { platformApi, type AuditDecision, type AuditItemRow, type AuditListado } from '@/lib/platform/api'
import { Chip, ErrorBox } from './ui'
import { MarkdownInforme, MD_CSS } from './MarkdownInforme'

// "Qué hacemos con esto" — la pantalla para recorrer, de a uno, todo lo que
// quedó abierto en la auditoría y NO se destraba escribiendo código: las
// decisiones de producto y legales, lo que hay que ejecutar en una consola, y
// lo que está en la cancha de Mateo.
//
// El flujo real que tiene que soportar: Mateo la recorre y marca qué haría con
// cada uno; Ale la lee después y da la orden final. Por eso lo que se guarda
// es una PROPUESTA con autor y fecha (`decision`, `decisionPor`, `decisionAt`),
// separada del `estado` del ítem: `estado` dice en qué anda el trabajo,
// `decision` dice si el trabajo va a existir.
//
// Dos decisiones de diseño, las dos para poder recorrer 22 ítems sin perderse:
//   1. Un ítem ya decidido COLAPSA a una tira de una línea. La lista se achica
//      a medida que avanzás, así que lo que queda en pantalla es siempre lo que
//      falta. Se vuelve a abrir con "Cambiar".
//   2. La barra de progreso está fija arriba. Es la única forma de saber
//      cuánto falta sin scrollear hasta el final.
//
// Se abre desde el botón "Decisiones", al lado de "Documento" (Auditoria.tsx).

const PREFIJO = 'decision.'

const OPCIONES: { id: AuditDecision; label: string; Icono: typeof Check; tone: 'green' | 'gray' | 'amber'; ayuda: string }[] = [
  { id: 'HACER', label: 'Hacerlo', Icono: Check, tone: 'green', ayuda: 'Se hace. Queda para ejecutar.' },
  { id: 'NO_HACER', label: 'No hacerlo', Icono: CircleSlash, tone: 'gray', ayuda: 'No se hace. Queda asentado como decisión, no como pendiente.' },
  { id: 'HABLAR', label: 'Hablarlo', Icono: MessageCircleQuestion, tone: 'amber', ayuda: 'Hace falta charlarlo antes de poder decidir.' },
]

const POR_ID = new Map(OPCIONES.map((o) => [o.id, o]))

const fechaCorta = (d: string) =>
  new Date(d).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function DecisionesAuditoria({
  data,
  onClose,
  onCambio,
}: {
  data: AuditListado
  onClose: () => void
  onCambio: (item: AuditItemRow) => void
}) {
  const [soloSinDecidir, setSoloSinDecidir] = useState(false)
  // Ítems que el usuario volvió a abrir a mano para cambiarles la decisión.
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [guardando, setGuardando] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const decisiones = useMemo(
    () => data.items.filter((i) => i.key.startsWith(PREFIJO)).sort((a, b) => a.orden - b.orden),
    [data.items],
  )

  // grupo → ítems, en el orden en el que aparecen (el `orden` del script que
  // los cargó ya los deja agrupados).
  const grupos = useMemo(() => {
    const out: { nombre: string; items: AuditItemRow[] }[] = []
    for (const it of decisiones) {
      const visible = !soloSinDecidir || !it.decision
      if (!visible) continue
      const g = out.find((x) => x.nombre === it.grupo)
      if (g) g.items.push(it)
      else out.push({ nombre: it.grupo, items: [it] })
    }
    return out
  }, [decisiones, soloSinDecidir])

  const decididas = decisiones.filter((i) => i.decision).length
  const total = decisiones.length
  const pct = total === 0 ? 0 : Math.round((decididas / total) * 100)

  const elegir = useCallback(async (item: AuditItemRow, decision: AuditDecision | null) => {
    setGuardando(item.id)
    setError('')
    try {
      const actualizado = await platformApi.updateAuditItem(item.id, { decision })
      onCambio(actualizado)
      // Al elegir, el ítem se colapsa solo: es la señal de que quedó listo.
      setAbiertos((prev) => { const s = new Set(prev); s.delete(item.id); return s })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la decisión')
    } finally {
      setGuardando(null)
    }
  }, [onCambio])

  const guardarNota = useCallback(async (item: AuditItemRow, decisionNota: string) => {
    if ((item.decisionNota ?? '') === decisionNota.trim()) return
    setGuardando(item.id)
    setError('')
    try {
      onCambio(await platformApi.updateAuditItem(item.id, { decisionNota }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la nota')
    } finally {
      setGuardando(null)
    }
  }, [onCambio])

  const filtro = <button type="button" onClick={() => setSoloSinDecidir((v) => !v)} aria-pressed={soloSinDecidir}>Solo sin decidir</button>

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Decisión de la auditoría" className="pr-capa">
      <style>{MD_CSS}</style>

      {/* Barra fija: lo único que te dice cuánto falta sin scrollear. */}
      <header className="pr-capa-cab">
        <div className="pr-capa-titulo">
          <h2>Qué hacemos con esto</h2>
          <div>
            <span className="pr-pildoras sa-solo-compu">{filtro}</span>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="ds-hover sa-cuadro-x">
              <X size={18} aria-hidden />
            </button>
          </div>
        </div>
        <div className="sa-medidor">
          <b>{decididas} de {total} decididas</b>
          <span>{total - decididas === 0 ? 'No queda ninguna' : `Faltan ${total - decididas}`}</span>
          {/* role=progressbar y no solo color: un lector de pantalla también
              tiene que poder saber cuánto falta. */}
          <div role="progressbar" aria-valuenow={decididas} aria-valuemin={0} aria-valuemax={total} aria-label="Decisiones tomadas">
            <i style={{ width: `${pct}%`, transition: 'width 220ms ease' }} />
          </div>
        </div>
      </header>

      <main>
        {error && <div style={{ marginBottom: 18 }}><ErrorBox msg={error} /></div>}

        <p className="sa-nota">
          Todo lo que quedó abierto y no se destraba escribiendo código. Cada uno trae la propuesta;
          elegí qué harías y, si hace falta, por qué.
        </p>

        <div className="pr-pildoras sa-solo-celu">{filtro}</div>

        {total === 0 && (
          <p className="sa-nota">
            Todavía no hay ítems de decisión cargados. Se cargan con el script{' '}
            apps/api/scripts/auditoria/decisiones-16-09.cjs.
          </p>
        )}

        {total > 0 && grupos.length === 0 && (
          <p className="sa-nota">Están todas decididas. Sacá el filtro para volver a verlas.</p>
        )}

        {grupos.map((g) => {
          const sinDecidir = g.items.filter((i) => !i.decision).length
          return (
            <section key={g.nombre} className="pr-dec-grupo">
              <div>
                <h3>{g.nombre.replace(/^Decisiones — /, '')}</h3>
                <Chip text={sinDecidir === 0 ? 'Completo' : `${sinDecidir} sin decidir`} tone={sinDecidir === 0 ? 'green' : 'gray'} dot />
              </div>
              {g.items.map((it) => (
                <ItemDecision
                  key={it.id}
                  item={it}
                  abierto={abiertos.has(it.id) || !it.decision}
                  guardando={guardando === it.id}
                  onAbrir={() => setAbiertos((p) => new Set(p).add(it.id))}
                  onElegir={(d) => void elegir(it, d)}
                  onNota={(n) => void guardarNota(it, n)}
                />
              ))}
            </section>
          )
        })}
      </main>
    </div>,
    document.body,
  )
}

// Un ítem ya decidido se muestra como una tira de una línea; uno sin decidir,
// abierto con toda la propuesta. Así lo que ocupa pantalla es lo que falta.
function ItemDecision({
  item, abierto, guardando, onAbrir, onElegir, onNota,
}: {
  item: AuditItemRow
  abierto: boolean
  guardando: boolean
  onAbrir: () => void
  onElegir: (d: AuditDecision | null) => void
  onNota: (nota: string) => void
}) {
  const [nota, setNota] = useState(item.decisionNota ?? '')
  const elegida = item.decision ? POR_ID.get(item.decision) : null

  // Si otro la cambió desde su pantalla (la lista se refresca cada 20 s), la
  // nota local se pone al día — salvo que la estés editando en este momento.
  useEffect(() => { setNota(item.decisionNota ?? '') }, [item.decisionNota])

  if (!abierto && elegida) {
    return (
      <button type="button" onClick={onAbrir} className="pr-dec-tira">
        <Chip text={elegida.label} tone={elegida.tone} dot />
        <b>{item.titulo}</b>
        <span>{item.decisionPor && <>{item.decisionPor.name}{item.decisionAt ? ` · ${fechaCorta(item.decisionAt)}` : ''}</>}</span>
        <span>Cambiar</span>
      </button>
    )
  }

  return (
    <article className="pr-dec">
      <div className="pr-dec-cab">
        <h4>{item.titulo}</h4>
        {elegida
          ? <Chip text={elegida.label} tone={elegida.tone} dot />
          : <Chip text="Sin decidir" tone="gray" dot />}
      </div>

      {item.informe && <MarkdownInforme texto={item.informe} className="pr-lectura" />}

      <fieldset>
        <legend>Qué harías</legend>
        <div role="radiogroup" aria-label={`Qué hacer con: ${item.titulo}`} className="pr-dec-opciones">
          {OPCIONES.map((o) => {
            const activa = item.decision === o.id
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={activa}
                title={o.ayuda}
                disabled={guardando}
                // Volver a tocar la elegida la deshace: es la única forma de
                // volver a "sin decidir" sin un botón más.
                onClick={() => onElegir(activa ? null : o.id)}
              >
                <o.Icono size={16} strokeWidth={2} aria-hidden /> {o.label}
              </button>
            )
          })}
        </div>
      </fieldset>

      {/* La nota aparece recién cuando hay algo que justificar: 22 ítems con
          un textarea vacío cada uno es ruido. */}
      {elegida && (
        <label className="pr-dec-nota">
          <span>Por qué <em>(opcional)</em></span>
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            onBlur={() => onNota(nota)}
            rows={2}
            maxLength={2000}
            placeholder="Ej: lo hablamos con Ale, va después de multi-sucursal."
            className="ds-field"
          />
        </label>
      )}

      {elegida && item.decisionPor && (
        <p className="sa-nota">
          Lo eligió {item.decisionPor.name}{item.decisionAt ? ` el ${fechaCorta(item.decisionAt)}` : ''}
        </p>
      )}
    </article>
  )
}
