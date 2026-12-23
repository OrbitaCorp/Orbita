import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { platformApi, type FlujoDePlantillas, type NodoDelFlujo, type PlantillaDelFlujo, type UsoDePlantilla } from '@/lib/platform/api'
import { useFetch, Loader, ErrorBox, PageHeader, btnGhostSm } from './ui'
import { claveDeSalida, estaEnFoco, trazar, type Caja, type Foco } from './plantillasHilos'

// Superadmin → Plantillas: todas las plantillas de WhatsApp como un diagrama. De cada botón sale un hilo a lo que dispara;
// hacia abajo, lo que pasa si no tocan nada. Los datos y los hilos vienen de la API (apps/api/src/marketing/captacion/flujo.ts).

const USO: Record<UsoDePlantilla, { texto: string; color: string }> = {
  sale: { texto: 'Sale', color: 'var(--color-success)' },
  revision: { texto: 'En revisión de Meta', color: 'var(--color-warning)' },
  rechazada: { texto: 'No la deja mandar Meta', color: 'var(--color-error)' },
  'sin-pedir': { texto: 'Sin pedir a Meta', color: 'var(--color-subtle)' },
  retirada: { texto: 'Ya no sale', color: 'var(--color-subtle)' },
}
const TIPO: Record<NodoDelFlujo['tipo'], string> = { plantilla: 'Plantilla', mensaje: 'Mensaje gratis', fin: 'Termina acá' }

const CSS = `
  .pl-tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--color-border); overflow-x: auto; scrollbar-width: none; }
  .pl-tabs::-webkit-scrollbar { display: none; }
  .pl-tab { min-height: 44px; padding: 0 14px; margin-bottom: -1px; border: none; border-bottom: 2px solid transparent; background: none; color: var(--color-muted);
    font: inherit; font-size: 14px; font-weight: 600; white-space: nowrap; cursor: pointer; transition: color 150ms, border-color 150ms; }
  .pl-tab:hover { color: var(--color-text); }
  .pl-tab[aria-selected="true"] { color: var(--color-text); border-bottom-color: var(--color-primary); }
  .pl-tab:focus-visible, .pl-opcion:focus-visible, .pl-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 6px; }
  .pl-marco { overflow-x: auto; border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-surface); }
  .pl-lienzo { position: relative; display: flex; gap: 80px; width: max-content; min-width: 100%; padding: 24px; box-sizing: border-box; }
  .pl-hilos { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
  .pl-hilo { fill: none; stroke: var(--color-border-strong); stroke-width: 1.5; transition: stroke 150ms, opacity 150ms; }
  .pl-hilo.baja { stroke-dasharray: 4 4; }
  .pl-hilo.foco { stroke: var(--color-primary); stroke-width: 2; }
  .pl-hilo.lejos { opacity: 0.35; }
  .pl-columna { position: relative; display: flex; flex-direction: column; justify-content: space-around; gap: 28px; width: 226px; flex-shrink: 0; }
  .pl-tramo { display: flex; flex-direction: column; }
  .pl-espera { padding: 14px 0 14px 34px; font-size: 12px; line-height: 1.4; color: var(--color-muted); }
  .pl-nodo { background: var(--color-bg); border: 1px solid var(--color-border-strong); border-radius: 12px; overflow: hidden; transition: border-color 150ms; }
  .pl-nodo.foco { border-color: var(--color-primary); }
  .pl-cabeza { padding: 11px 13px; }
  .pl-fila { display: block; width: 100%; padding: 9px 13px; border: none; border-top: 1px solid var(--color-border); background: none; font: inherit; text-align: left; cursor: pointer; }
  .pl-fila:hover, .pl-opcion:hover, .pl-opcion[aria-pressed="true"] { background: var(--color-surface-alt); }
  .pl-texto { padding: 2px 13px 12px; font-size: 12.5px; line-height: 1.5; color: var(--color-body); white-space: pre-line; overflow-wrap: anywhere; }
  .pl-opcion, .pl-pasa { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 36px; padding: 6px 13px; border: none;
    border-top: 1px solid var(--color-border); background: none; font: inherit; font-size: 12.5px; text-align: left; }
  .pl-opcion { color: var(--color-text); font-weight: 600; cursor: pointer; }
  .pl-pasa { color: var(--color-muted); }
  .pl-punta { width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid var(--color-border-strong); flex-shrink: 0; }
  .pl-opcion[aria-pressed="true"] .pl-punta { border-color: var(--color-primary); background: var(--color-primary); }
  .pl-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 768px) { .pl-opcion, .pl-fila { min-height: 44px; } .pl-lienzo { padding: 16px; gap: 64px; } }
  @media (prefers-reduced-motion: reduce) { .pl-tab, .pl-hilo, .pl-nodo { transition: none; } }
`

const suave = { fontSize: 12, lineHeight: 1.45, color: 'var(--color-muted)' } as const

export function TabPlantillas() {
  const [vuelta, setVuelta] = useState(0)
  const { data, error, loading } = useFetch(() => platformApi.plantillasFlujo(), [vuelta])
  const [cual, setCual] = useState<string | null>(null)
  const flujos = data?.flujos ?? []
  const flujo = flujos.find((f) => f.id === cual) ?? flujos[0]

  const todas = flujos.flatMap((f) => f.nodos.flatMap((n) => n.plantillas ?? []))
  const con = (...usos: UsoDePlantilla[]) => todas.filter((p) => usos.includes(p.uso)).length
  const resumen = [
    `${con('sale')} salen`,
    con('revision') > 0 && `${con('revision')} en revisión de Meta`,
    con('sin-pedir') > 0 && `${con('sin-pedir')} sin pedir`,
    con('rechazada') > 0 && `${con('rechazada')} que Meta no deja mandar`,
    `${con('retirada')} ya no salen`,
  ].filter(Boolean).join(', ')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <style>{CSS}</style>
      <PageHeader title="Plantillas" subtitle={data ? `${todas.length} plantillas de WhatsApp: ${resumen}.` : 'Las plantillas de WhatsApp y a dónde lleva cada botón.'} />
      {error && <ErrorBox msg="No se pudieron cargar las plantillas." action={<button type="button" className="ds-hover" style={btnGhostSm} onClick={() => setVuelta((n) => n + 1)}>Reintentar</button>} />}
      {loading && !data && <Loader />}
      {flujo && (
        <>
          <div role="tablist" aria-label="Recorridos" className="pl-tabs">
            {flujos.map((f) => (
              <button key={f.id} type="button" role="tab" aria-selected={f.id === flujo.id} className="pl-tab" onClick={() => setCual(f.id)}>{f.titulo}</button>
            ))}
          </div>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--color-body)', maxWidth: 760 }}>
            {flujo.detalle}
            {(flujo.id === 'muestra' || flujo.id === 'captacion') && data && !data.captacion.activa && ' La captación está apagada: por ahora no sale ninguna.'}
            {(flujo.id === 'muestra' || flujo.id === 'captacion') && data?.captacion.activa && data.captacion.pausa && ` La captación está frenada: ${data.captacion.pausa}`}
          </p>
          <Diagrama key={flujo.id} flujo={flujo} />
          <p style={{ ...suave, margin: 0, fontSize: 12.5, maxWidth: 760 }}>
            Hacia la derecha, lo que pasa al tocar un botón. Hacia abajo, con línea cortada, lo que sale solo. Tocá una plantilla para leerla.
            {(flujo.id === 'muestra' || flujo.id === 'captacion') && ' Si en lugar de tocar un botón escriben, contesta Orbi. Con BAJA no se les escribe más.'}
          </p>
        </>
      )}
    </div>
  )
}

function Diagrama({ flujo }: { flujo: FlujoDePlantillas }) {
  const lienzo = useRef<HTMLDivElement>(null)
  const [medidas, setMedidas] = useState<{ cajas: Record<string, Caja>; salidas: Record<string, Caja> }>({ cajas: {}, salidas: {} })
  const [encima, setEncima] = useState<string | null>(null)
  const [fijo, setFijo] = useState<Foco | null>(null)
  const foco: Foco | null = fijo ?? (encima ? { nodo: encima } : null)

  const medir = useCallback(() => {
    const raiz = lienzo.current
    if (!raiz) return
    const base = raiz.getBoundingClientRect()
    const juntar = (atributo: string) => Object.fromEntries([...raiz.querySelectorAll<HTMLElement>(`[${atributo}]`)].map((el) => {
      const r = el.getBoundingClientRect()
      return [el.getAttribute(atributo)!, { x: r.left - base.left, y: r.top - base.top, ancho: r.width, alto: r.height }]
    }))
    setMedidas({ cajas: juntar('data-nodo'), salidas: juntar('data-salida') })
  }, [])
  // Al abrir un texto cambian los altos: se vuelve a medir con cada tarjeta que cambia de tamaño.
  useEffect(() => {
    const raiz = lienzo.current
    if (!raiz) return
    const mirar = new ResizeObserver(medir)
    mirar.observe(raiz)
    raiz.querySelectorAll('[data-nodo]').forEach((el) => mirar.observe(el))
    return () => mirar.disconnect()
  }, [medir])

  const trazos = useMemo(() => trazar(flujo, medidas.cajas, medidas.salidas), [flujo, medidas])
  const titulos = new Map(flujo.nodos.map((n) => [n.id, n.titulo]))
  const columnas = [...new Set(flujo.nodos.map((n) => n.columna))].sort((a, b) => a - b)
  const enFoco = new Set(foco ? flujo.hilos.filter((h) => estaEnFoco(h, foco)).flatMap((h) => [h.de, h.a]) : [])
  if (foco) enFoco.add(foco.nodo)

  // Una tarjeta y la que sale sola después van pegadas, con la espera en el medio.
  const tramos = (columna: number) => flujo.nodos.filter((n) => n.columna === columna).reduce<{ nodo: NodoDelFlujo; espera?: string }[][]>((r, nodo) => {
    const anterior = r.at(-1)?.at(-1)
    const hilo = anterior && flujo.hilos.find((h) => h.de === anterior.nodo.id && h.a === nodo.id)
    if (hilo) r.at(-1)!.push({ nodo, espera: hilo.cuando })
    else r.push([{ nodo }])
    return r
  }, [])

  return (
    <div className="pl-marco" tabIndex={0} role="group" aria-label={`Diagrama: ${flujo.titulo}`} onKeyDown={(e) => { if (e.key === 'Escape') setFijo(null) }}>
      <div ref={lienzo} className="pl-lienzo">
        <svg className="pl-hilos" aria-hidden="true">
          <defs>
            {(['normal', 'foco'] as const).map((k) => (
              <marker key={k} id={`pl-flecha-${k}`} viewBox="0 0 8 8" refX="4" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                <path d="M1 1L6 4L1 7" fill="none" stroke={k === 'foco' ? 'var(--color-primary)' : 'var(--color-subtle)'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            ))}
          </defs>
          {trazos.map(({ hilo, d, baja }) => {
            const marcado = !!foco && estaEnFoco(hilo, foco)
            return <path key={`${claveDeSalida(hilo.de, hilo.opcion)}→${hilo.a}`} d={d} className={`pl-hilo${baja ? ' baja' : ''}${marcado ? ' foco' : foco ? ' lejos' : ''}`} markerEnd={`url(#pl-flecha-${marcado ? 'foco' : 'normal'})`} />
          })}
        </svg>
        {columnas.map((columna) => (
          <div key={columna} className="pl-columna">
            {tramos(columna).map((tramo) => (
              <div key={tramo[0].nodo.id} className="pl-tramo">
                {tramo.map(({ nodo, espera }) => (
                  <Fragment key={nodo.id}>
                    {espera && <div className="pl-espera">{espera}</div>}
                    <Tarjeta
                      nodo={nodo}
                      pasa={flujo.hilos.find((h) => h.de === nodo.id && !h.opcion && flujo.nodos.find((n) => n.id === h.a)?.columna !== nodo.columna)}
                      destino={(opcion) => titulos.get(flujo.hilos.find((h) => h.de === nodo.id && h.opcion === opcion)?.a ?? '') ?? ''}
                      enFoco={enFoco.has(nodo.id)}
                      elegida={fijo?.nodo === nodo.id ? fijo.opcion : undefined}
                      onEncima={(si) => setEncima(si ? nodo.id : null)}
                      onElegir={(opcion) => setFijo((f) => (f?.nodo === nodo.id && f.opcion === opcion ? null : { nodo: nodo.id, opcion }))}
                    />
                  </Fragment>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function Tarjeta({ nodo, pasa, destino, enFoco, elegida, onEncima, onElegir }: {
  nodo: NodoDelFlujo
  /** Lo que sigue sin tocar un botón (mandó las fotos, contestó). */
  pasa?: { a: string; cuando?: string }
  destino: (opcion: string) => string
  enFoco: boolean
  elegida?: string
  onEncima: (si: boolean) => void
  onElegir: (opcion: string) => void
}) {
  return (
    <section data-nodo={nodo.id} aria-label={nodo.titulo} className={`pl-nodo${enFoco ? ' foco' : ''}`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onEncima(true) }} onPointerLeave={() => onEncima(false)}>
      <div className="pl-cabeza">
        <div style={{ ...suave, fontSize: 11.5 }}>{nodo.plantillas && nodo.plantillas.length > 1 ? `${nodo.plantillas.length} plantillas` : TIPO[nodo.tipo]}</div>
        <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, color: 'var(--color-text)' }}>{nodo.titulo}</div>
        {nodo.detalle && <div style={{ ...suave, marginTop: 3 }}>{nodo.detalle}</div>}
      </div>
      {nodo.plantillas?.map((p) => <FilaDePlantilla key={p.nombre} p={p} />)}
      {nodo.texto && <TextoQueSeAbre titulo={<span style={{ ...suave, fontWeight: 600 }}>Leer el mensaje</span>} texto={nodo.texto} />}
      {nodo.opciones.map((o) => (
        <button key={o} type="button" className="pl-opcion" data-salida={claveDeSalida(nodo.id, o)} aria-pressed={elegida === o} onClick={() => onElegir(o)}>
          <span>{o}<span className="pl-sr">: {destino(o)}</span></span>
          <span aria-hidden="true" className="pl-punta" />
        </button>
      ))}
      {pasa?.cuando && (
        <div className="pl-pasa" data-salida={claveDeSalida(nodo.id)}>
          <span>{pasa.cuando}</span>
          <span aria-hidden="true" className="pl-punta" />
        </div>
      )}
    </section>
  )
}

function FilaDePlantilla({ p }: { p: PlantillaDelFlujo }) {
  const uso = USO[p.uso]
  return (
    <TextoQueSeAbre
      texto={p.texto}
      titulo={(
        <>
          <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: p.uso === 'retirada' ? 'var(--color-muted)' : 'var(--color-text)' }}>{p.titulo}</span>
          <span style={{ ...suave, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', background: uso.color, flexShrink: 0 }} />
            {uso.texto}{p.enviadas > 0 && ` · ${p.enviadas.toLocaleString('es-AR')} ${p.enviadas === 1 ? 'enviada' : 'enviadas'}`}
          </span>
        </>
      )}
    />
  )
}

function TextoQueSeAbre({ titulo, texto }: { titulo: React.ReactNode; texto: string }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button type="button" className="pl-fila" aria-expanded={abierto} onClick={() => setAbierto((a) => !a)}>{titulo}</button>
      {abierto && <div className="pl-texto">{texto}</div>}
    </>
  )
}
