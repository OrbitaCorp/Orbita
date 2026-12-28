import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Minimize2, Minus, Plus, X } from 'lucide-react'
import { platformApi, type FlujoDePlantillas, type NodoDelFlujo, type PlantillaDelFlujo, type UsoDePlantilla } from '@/lib/platform/api'
import { useFetch, Loader, ErrorBox, PageHeader, btnGhostSm } from './ui'
import { claveDeSalida, escalaQueEntra, estaEnFoco, trazar, type Caja, type Foco } from '@/modules/superadmin/plantillasHilos'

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
  .pl-visor { position: relative; display: flex; flex-direction: column; height: max(460px, calc(100dvh - 290px)); border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-surface); overflow: hidden; }
  .pl-visor:fullscreen { height: 100dvh; border: none; border-radius: 0; }
  .pl-barra { display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding: 8px; border-bottom: 1px solid var(--color-border); }
  .pl-control { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 32px; height: 32px; padding: 0 8px; border: 1px solid var(--color-border); border-radius: 8px;
    background: var(--color-bg); color: var(--color-body); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; transition: background 150ms; }
  .pl-control:hover:not(:disabled), .pl-control[aria-pressed="true"] { background: var(--color-surface-alt); color: var(--color-text); }
  .pl-control:disabled { opacity: 0.45; cursor: default; }
  .pl-control:focus-visible, .pl-marco:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .pl-marco { flex: 1; min-height: 0; display: flex; overflow: auto; }
  .pl-marco.agarra { cursor: grab; }
  .pl-marco.agarra:active { cursor: grabbing; }
  .pl-hoja { margin: auto; flex-shrink: 0; overflow: hidden; }
  .pl-lienzo { position: relative; display: flex; gap: 80px; width: max-content; padding: 24px; box-sizing: border-box; transform-origin: 0 0; }
  .pl-lectura { position: absolute; top: 60px; bottom: 12px; width: min(340px, calc(100% - 24px)); height: fit-content; max-height: calc(100% - 72px); overflow-y: auto; box-sizing: border-box; padding: 14px 16px 16px;
    border: 1px solid var(--color-border-strong); border-radius: 12px; background: var(--color-bg); box-shadow: 0 12px 32px rgb(0 0 0 / 0.16); }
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
  .pl-cabeza { position: relative; padding: 11px 13px; }
  .pl-fila { display: block; width: 100%; padding: 9px 13px; border: none; border-top: 1px solid var(--color-border); background: none; font: inherit; text-align: left; cursor: pointer; }
  .pl-fila:hover, .pl-opcion:hover, .pl-opcion[aria-pressed="true"] { background: var(--color-surface-alt); }
  .pl-leer { padding: 0; border: none; background: none; color: var(--color-body); font: inherit; font-size: 11.5px; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
  .pl-leer::after { content: ''; position: absolute; inset: 0; }
  .pl-fila[aria-pressed="true"], .pl-cabeza:has(.pl-leer[aria-pressed="true"]), .pl-cabeza:has(.pl-leer):hover { background: var(--color-surface-alt); }
  .pl-leer:focus-visible::after { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 12px; }
  .pl-texto { margin-top: 10px; font-size: 14px; line-height: 1.55; color: var(--color-body); white-space: pre-line; overflow-wrap: anywhere; }
  .pl-opcion, .pl-pasa { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 36px; padding: 6px 13px; border: none;
    border-top: 1px solid var(--color-border); background: none; font: inherit; font-size: 12.5px; text-align: left; }
  .pl-opcion { color: var(--color-text); font-weight: 600; cursor: pointer; }
  .pl-pasa { color: var(--color-muted); }
  .pl-punta { width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid var(--color-border-strong); flex-shrink: 0; }
  .pl-opcion[aria-pressed="true"] .pl-punta { border-color: var(--color-primary); background: var(--color-primary); }
  .pl-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 768px) { .pl-opcion, .pl-fila, .pl-control { min-height: 44px; min-width: 44px; } .pl-lienzo { padding: 16px; gap: 64px; } }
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
            Hacia la derecha, lo que pasa al tocar un botón. Hacia abajo, con línea cortada, lo que sale solo. Tocá una plantilla para leerla, o un botón para seguir su hilo.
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
  const [leyendo, setLeyendo] = useState<Lectura | null>(null)
  const visor = useRef<HTMLDivElement>(null)
  const marco = useRef<HTMLDivElement>(null)
  const [lugar, setLugar] = useState({ ancho: 0, alto: 0, marcoAncho: 0, marcoAlto: 0 })
  // 'solo': entero en la compu; en el celular, a tamaño normal (entero no se leería nada).
  const [zoom, setZoom] = useState<'solo' | 'entero' | number>('solo')
  const [enGrande, setEnGrande] = useState(false)
  // Se dibuja recién con los datos, ya en el navegador. En iPhone no existe.
  const puedeEnGrande = typeof document !== 'undefined' && document.fullscreenEnabled === true
  const entera = escalaQueEntra(lugar)
  const escala = typeof zoom === 'number' ? zoom : zoom === 'solo' && lugar.marcoAncho > 0 && lugar.marcoAncho < 700 ? 1 : entera
  const acercar = (cuanto: number) => setZoom(Math.min(1.6, Math.max(Math.min(entera, 0.4), Math.round((escala + cuanto) * 20) / 20)))
  const foco: Foco | null = fijo ?? (encima ? { nodo: encima } : null)

  const medir = useCallback(() => {
    const raiz = lienzo.current
    if (!raiz) return
    // offsetWidth no cambia con la escala: las cuentas de los hilos van siempre en el tamaño real.
    const base = raiz.getBoundingClientRect()
    const e = base.width / raiz.offsetWidth || 1
    const juntar = (atributo: string) => Object.fromEntries([...raiz.querySelectorAll<HTMLElement>(`[${atributo}]`)].map((el) => {
      const r = el.getBoundingClientRect()
      return [el.getAttribute(atributo)!, { x: (r.left - base.left) / e, y: (r.top - base.top) / e, ancho: r.width / e, alto: r.height / e }]
    }))
    setMedidas({ cajas: juntar('data-nodo'), salidas: juntar('data-salida') })
    setLugar({ ancho: raiz.offsetWidth, alto: raiz.offsetHeight, marcoAncho: marco.current?.clientWidth ?? 0, marcoAlto: marco.current?.clientHeight ?? 0 })
  }, [])
  // Cambia la ventana, la pantalla completa o el alto de una tarjeta: se vuelve a medir.
  useEffect(() => {
    const raiz = lienzo.current
    if (!raiz) return
    const mirar = new ResizeObserver(medir)
    mirar.observe(raiz)
    if (visor.current) mirar.observe(visor.current)
    raiz.querySelectorAll('[data-nodo]').forEach((el) => mirar.observe(el))
    return () => mirar.disconnect()
  }, [medir])
  useEffect(() => {
    const cambio = () => setEnGrande(!!visor.current && document.fullscreenElement === visor.current)
    document.addEventListener('fullscreenchange', cambio)
    return () => document.removeEventListener('fullscreenchange', cambio)
  }, [])

  // Con el diagrama acercado, se mueve arrastrando el fondo.
  const arrastre = useRef<{ x: number; y: number; izq: number; arriba: number } | null>(null)
  const seSale = lugar.ancho * escala > lugar.marcoAncho + 1 || lugar.alto * escala > lugar.marcoAlto + 1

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
    <div ref={visor} className="pl-visor" onKeyDown={(e) => { if (e.key === 'Escape') { setFijo(null); setLeyendo(null) } }}>
      <div className="pl-barra">
        <button type="button" className="pl-control" aria-label="Alejar" disabled={escala <= Math.min(entera, 0.4)} onClick={() => acercar(-0.15)}><Minus size={15} aria-hidden="true" /></button>
        <span aria-live="polite" style={{ ...suave, minWidth: 40, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{Math.round(escala * 100)}%</span>
        <button type="button" className="pl-control" aria-label="Acercar" disabled={escala >= 1.6} onClick={() => acercar(0.15)}><Plus size={15} aria-hidden="true" /></button>
        <button type="button" className="pl-control" aria-pressed={escala === entera} onClick={() => setZoom('entero')}>Ver todo</button>
        {puedeEnGrande && (
          <button type="button" className="pl-control" onClick={() => { setZoom('solo'); void (enGrande ? document.exitFullscreen() : visor.current?.requestFullscreen())?.catch(() => undefined) }}>
            {enGrande ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}{enGrande ? 'Salir' : 'Pantalla completa'}
          </button>
        )}
      </div>
      <div
        ref={marco} className={`pl-marco${seSale ? ' agarra' : ''}`} tabIndex={0} role="group" aria-label={`Diagrama: ${flujo.titulo}`}
        onPointerDown={(e) => {
          if (!seSale || e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('[data-nodo]')) return
          arrastre.current = { x: e.clientX, y: e.clientY, izq: e.currentTarget.scrollLeft, arriba: e.currentTarget.scrollTop }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => { const a = arrastre.current; if (a) { e.currentTarget.scrollLeft = a.izq - (e.clientX - a.x); e.currentTarget.scrollTop = a.arriba - (e.clientY - a.y) } }}
        onPointerUp={() => { arrastre.current = null }} onPointerCancel={() => { arrastre.current = null }}
      >
      <div className="pl-hoja" style={{ width: lugar.ancho ? lugar.ancho * escala : undefined, height: lugar.alto ? lugar.alto * escala : undefined }}>
      <div ref={lienzo} className="pl-lienzo" style={{ transform: `scale(${escala})`, visibility: lugar.ancho ? undefined : 'hidden' }}>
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
                      leyendo={leyendo?.clave}
                      onLeer={(l) => setLeyendo((x) => (x?.clave === l.clave ? null : { ...l, izquierda: nodo.columna * 2 >= columnas.length }))}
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
      </div>
      {leyendo && (
        <aside className="pl-lectura" aria-label={leyendo.titulo} style={leyendo.izquierda ? { left: 12 } : { right: 12 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, color: 'var(--color-text)' }}>{leyendo.titulo}</div>
              {leyendo.uso && <Estado {...leyendo.uso} />}
            </div>
            <button type="button" className="pl-control" aria-label="Cerrar" onClick={() => setLeyendo(null)}><X size={15} aria-hidden="true" /></button>
          </div>
          <div className="pl-texto">{leyendo.texto}</div>
        </aside>
      )}
    </div>
  )
}

interface Lectura { clave: string; titulo: string; texto: string; uso?: Pick<PlantillaDelFlujo, 'uso' | 'enviadas'>; izquierda?: boolean }

function Tarjeta({ nodo, pasa, destino, enFoco, elegida, leyendo, onLeer, onEncima, onElegir }: {
  nodo: NodoDelFlujo
  /** Lo que sigue sin tocar un botón (mandó las fotos, contestó). */
  pasa?: { a: string; cuando?: string }
  destino: (opcion: string) => string
  enFoco: boolean
  elegida?: string
  leyendo?: string
  onLeer: (l: Lectura) => void
  onEncima: (si: boolean) => void
  onElegir: (opcion: string) => void
}) {
  return (
    <section data-nodo={nodo.id} aria-label={nodo.titulo} className={`pl-nodo${enFoco ? ' foco' : ''}`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onEncima(true) }} onPointerLeave={() => onEncima(false)}>
      <div className="pl-cabeza">
        <div style={{ ...suave, fontSize: 11.5, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span>{nodo.plantillas && nodo.plantillas.length > 1 ? `${nodo.plantillas.length} plantillas` : TIPO[nodo.tipo]}</span>
          {nodo.texto && (
            <button type="button" className="pl-leer" aria-label={`Leer el mensaje: ${nodo.titulo}`} aria-pressed={leyendo === nodo.id} onClick={() => onLeer({ clave: nodo.id, titulo: nodo.titulo, texto: nodo.texto! })}>Leer</button>
          )}
        </div>
        <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, color: 'var(--color-text)' }}>{nodo.titulo}</div>
        {nodo.detalle && <div style={{ ...suave, marginTop: 3 }}>{nodo.detalle}</div>}
      </div>
      {nodo.plantillas?.map((p) => (
        <button key={p.nombre} type="button" className="pl-fila" aria-pressed={leyendo === p.nombre} onClick={() => onLeer({ clave: p.nombre, titulo: p.titulo, texto: p.texto, uso: p })}>
          <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: p.uso === 'retirada' ? 'var(--color-muted)' : 'var(--color-text)' }}>{p.titulo}</span>
          <Estado uso={p.uso} enviadas={p.enviadas} />
        </button>
      ))}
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

function Estado({ uso, enviadas }: Pick<PlantillaDelFlujo, 'uso' | 'enviadas'>) {
  return (
    <span style={{ ...suave, display: 'flex', alignItems: 'center', gap: 6 }}>
      <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', background: USO[uso].color, flexShrink: 0 }} />
      {USO[uso].texto}{enviadas > 0 && ` · ${enviadas.toLocaleString('es-AR')} ${enviadas === 1 ? 'enviada' : 'enviadas'}`}
    </span>
  )
}
