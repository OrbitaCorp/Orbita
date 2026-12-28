import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, Maximize2, Minimize2, Minus, Plus, X } from 'lucide-react'
import { platformApi, type FlujoDePlantillas, type NodoDelFlujo, type PlantillaDelFlujo, type UsoDePlantilla } from '@/lib/platform/api'
import { useFetch, Chip, Loader, ErrorBox, PageHeader, Solapas, btnGhostSm } from './ui'
import { claveDeSalida, escalaQueEntra, estaEnFoco, trazar, type Caja, type Foco } from './plantillasHilos'

// Superadmin → Plantillas: todas las plantillas de WhatsApp como un diagrama. De cada botón sale un hilo a lo que dispara;
// hacia abajo, lo que pasa si no tocan nada. Los datos y los hilos vienen de la API (apps/api/src/marketing/captacion/flujo.ts).

// Que salga es lo normal y no lleva color; ámbar espera a Meta, rojo es que Meta la frenó.
const USO: Record<UsoDePlantilla, { texto: string; tono: 'green' | 'amber' | 'red' | 'gray' }> = {
  sale: { texto: 'Sale', tono: 'green' },
  revision: { texto: 'En revisión de Meta', tono: 'amber' },
  rechazada: { texto: 'No la deja mandar Meta', tono: 'red' },
  'sin-pedir': { texto: 'Sin pedir a Meta', tono: 'gray' },
  retirada: { texto: 'Ya no sale', tono: 'gray' },
}
const TIPO: Record<NodoDelFlujo['tipo'], string> = { plantilla: 'Plantilla', mensaje: 'Mensaje gratis', fin: 'Termina acá' }

const CSS = `
  .pl-total { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0 18px; margin: 0; font-size: 13.5px; line-height: 1.6; color: var(--color-muted); }
  .pl-total b { font-weight: 600; color: var(--color-text); }
  .pl-total [data-tono="amber"] { color: var(--chip-warning-fg); }
  .pl-total [data-tono="red"] { color: var(--chip-error-fg); }
  .pl-total [data-tono] b { color: inherit; }
  .pl-visor { --hilo: color-mix(in srgb, var(--color-subtle) 72%, var(--color-surface)); position: relative; display: flex; flex-direction: column; height: max(480px, calc(100dvh - 264px)); border: 1px solid var(--color-border); border-radius: var(--sa-radio); background: var(--color-surface); overflow: hidden; }
  .pl-visor:fullscreen { height: 100dvh; border: none; border-radius: 0; }
  .pl-barra { display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding: 8px 8px 8px 18px; border-bottom: 1px solid var(--color-border); background: var(--color-bg); }
  .pl-referencia { display: flex; flex-wrap: wrap; gap: 2px 20px; margin: 0 auto 0 0; font-size: 13px; color: var(--color-muted); }
  .pl-referencia span { display: inline-flex; align-items: center; gap: 8px; }
  .pl-referencia i { width: 24px; height: 0; border-top: 2px solid var(--hilo); }
  .pl-referencia span + span i { border-top-style: dashed; }
  .pl-control { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 32px; height: 32px; padding: 0 11px; border: 0; border-radius: 8px;
    background: transparent; color: var(--color-body); font: inherit; font-size: 13px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer; transition: background 150ms; }
  .pl-control[aria-label] { padding: 0; }
  .pl-control:hover:not(:disabled), .pl-control[aria-pressed="true"] { background: var(--color-surface-alt); color: var(--color-text); }
  .pl-control:disabled { opacity: 0.45; cursor: default; }
  .pl-control:focus-visible, .pl-marco:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .pl-marco { flex: 1; min-height: 0; display: flex; overflow: auto; }
  .pl-marco.agarra { cursor: grab; }
  .pl-marco.agarra:active { cursor: grabbing; }
  .pl-hoja { margin: auto; flex-shrink: 0; overflow: hidden; }
  .pl-lienzo { position: relative; display: flex; gap: 84px; width: max-content; padding: 24px; box-sizing: border-box; transform-origin: 0 0; }
  .pl-lectura { position: absolute; top: 61px; bottom: 12px; width: min(350px, calc(100% - 24px)); height: fit-content; max-height: calc(100% - 73px); overflow-y: auto; box-sizing: border-box; padding: 16px 18px 18px;
    border: 1px solid var(--color-border-strong); border-radius: 14px; background: var(--color-bg); box-shadow: var(--shadow-card-hover); }
  /* Los hilos: grises y firmes; el que se sigue, azul, y los demás se apagan. */
  .pl-hilos { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
  .pl-hilo { fill: none; stroke: var(--hilo); stroke-width: 1.75; stroke-linecap: round; transition: stroke 150ms, opacity 150ms; }
  .pl-hilo.baja { stroke-dasharray: 2 6; stroke-width: 2; }
  .pl-hilo.foco { stroke: var(--color-primary); stroke-width: 2.5; }
  .pl-hilo.lejos { opacity: 0.3; }
  .pl-columna { position: relative; display: flex; flex-direction: column; justify-content: space-around; gap: 28px; width: 232px; flex-shrink: 0; }
  .pl-tramo { display: flex; flex-direction: column; }
  .pl-tramo > .pl-nodo + .pl-nodo { margin-top: 32px; }
  .pl-espera { padding: 15px 0 15px 36px; font-size: 13px; font-weight: 500; line-height: 1.4; color: var(--color-body); }
  .pl-nodo { border: 1px solid var(--color-border-strong); border-radius: 12px; background: var(--color-bg); transition: border-color 150ms, opacity 150ms; }
  .pl-nodo[data-tipo="fin"] { border-color: var(--color-border); background: transparent; }
  .pl-nodo.foco { border-color: var(--color-primary); }
  .pl-lienzo[data-siguiendo] .pl-nodo:not(.foco) { opacity: 0.45; }
  .pl-nodo > :first-child { border-radius: 11px 11px 0 0; }
  .pl-nodo > :last-child { border-radius: 0 0 11px 11px; }
  .pl-nodo > :only-child { border-radius: 11px; }
  .pl-cabeza { position: relative; padding: 11px 14px 12px; }
  .pl-que { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12.5px; line-height: 1.45; color: var(--color-muted); }
  .pl-titulo { font-size: 14.5px; font-weight: 650; line-height: 1.32; letter-spacing: -0.015em; color: var(--color-text); }
  .pl-fila { display: block; width: 100%; padding: 9px 14px; border: none; border-top: 1px solid var(--color-border); background: none; font: inherit; text-align: left; cursor: pointer; }
  .pl-fila b { display: block; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--color-text); }
  .pl-fila[data-retirada] b { color: var(--color-muted); }
  .pl-visor .sa-estado { gap: 6px; font-size: 13px; font-weight: 400; line-height: 1.45; white-space: normal; }
  .pl-visor .sa-estado[data-tono="green"], .pl-visor .sa-estado:not([data-tono]) { color: var(--color-muted); }
  .pl-visor .sa-estado i { width: 7px; height: 7px; }
  .pl-fila:hover, .pl-opcion:hover { background: var(--color-surface-alt); }
  .pl-leer { padding: 0; border: none; background: none; color: var(--color-primary); font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; }
  .pl-leer::after { content: ''; position: absolute; inset: 0; }
  .pl-fila[aria-pressed="true"], .pl-cabeza:has(.pl-leer[aria-pressed="true"]), .pl-cabeza:has(.pl-leer):hover { background: var(--color-surface-alt); }
  .pl-fila:focus-visible, .pl-opcion:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .pl-leer:focus-visible { outline: none; }
  .pl-leer:focus-visible::after { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 12px; }
  .pl-texto { margin-top: 12px; font-size: 14.5px; line-height: 1.55; color: var(--color-body); white-space: pre-line; overflow-wrap: anywhere; }
  /* Cada botón y, en el borde, el punto del que sale su hilo. */
  .pl-opcion, .pl-pasa { position: relative; display: block; width: 100%; min-height: 36px; padding: 8px 18px 8px 14px; border: none; border-top: 1px solid var(--color-border); background: none; font: inherit; font-size: 13.5px; line-height: 1.4; text-align: left; }
  .pl-opcion { color: var(--color-text); font-weight: 600; cursor: pointer; }
  .pl-pasa { color: var(--color-body); }
  .pl-opcion[aria-pressed="true"] { background: var(--color-primary-bg); color: var(--chip-primary-fg); }
  .pl-punta { position: absolute; top: 50%; right: -6px; width: 11px; height: 11px; margin-top: -5.5px; box-sizing: border-box; border: 2px solid var(--hilo); border-radius: 50%; background: var(--color-bg); transition: border-color 150ms, background 150ms; }
  .pl-opcion[aria-pressed="true"] .pl-punta { border-color: var(--color-primary); background: var(--color-primary); }
  .pl-abajo { position: absolute; top: 50%; right: 12px; margin-top: -7px; color: var(--color-subtle); }
  .pl-opcion[aria-pressed="true"] .pl-abajo { color: inherit; }
  .pl-destino { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (max-width: 900px) { .pl-total { order: -1; justify-content: flex-start; } }
  @media (max-width: 768px) {
    .pl-total { font-size: 14px; }
    .pl-fila, .pl-control { min-height: 44px; min-width: 44px; }
    .pl-control { font-size: 14.5px; }
    .pl-lienzo { padding: 16px; gap: 64px; }
    .pl-columna { width: 248px; }
    .pl-visor { height: max(460px, calc(100dvh - 300px)); }
    .pl-barra { flex-wrap: wrap; justify-content: center; gap: 0 6px; padding: 8px 4px 4px; }
    .pl-referencia { flex: 1 1 100%; justify-content: center; margin: 0; font-size: 13.5px; }
    .pl-barra .pl-solo-compu { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    /* En el teléfono la tarjeta a la que lleva queda afuera de la pantalla: se dice cuál es. */
    .pl-opcion { min-height: 56px; padding: 9px 20px 10px 14px; font-size: 15px; }
    .pl-destino { position: static; display: block; width: auto; height: auto; overflow: visible; clip-path: none; margin-top: 1px; font-size: 13px; font-weight: 400; line-height: 1.35; white-space: normal; color: var(--color-muted); }
    .pl-destino .sa-oculto { display: none; }
    .pl-destino::before { content: '→ '; }
    .pl-opcion[data-abajo] .pl-destino::before { content: '↓ '; }
    .pl-abajo { display: none; }
    .pl-lectura { top: 89px; max-height: calc(100% - 101px); }
    .pl-opcion[aria-pressed="true"] .pl-destino { color: inherit; }
  }
  @media (prefers-reduced-motion: reduce) { .pl-hilo, .pl-nodo, .pl-punta { transition: none; } }
`

const suave = { fontSize: 13, lineHeight: 1.45, color: 'var(--color-muted)' } as const

export function TabPlantillas() {
  const [vuelta, setVuelta] = useState(0)
  const { data, error, loading } = useFetch(() => platformApi.plantillasFlujo(), [vuelta])
  const [cual, setCual] = useState<string | null>(null)
  const flujos = data?.flujos ?? []
  const flujo = flujos.find((f) => f.id === cual) ?? flujos[0]

  const todas = flujos.flatMap((f) => f.nodos.flatMap((n) => n.plantillas ?? []))
  const con = (...usos: UsoDePlantilla[]) => todas.filter((p) => usos.includes(p.uso)).length
  const resumen: { n: number; texto: string; tono?: 'amber' | 'red' }[] = [
    { n: con('sale'), texto: 'salen' },
    ...(con('revision') > 0 ? [{ n: con('revision'), texto: 'en revisión de Meta', tono: 'amber' as const }] : []),
    ...(con('sin-pedir') > 0 ? [{ n: con('sin-pedir'), texto: 'sin pedir' }] : []),
    ...(con('rechazada') > 0 ? [{ n: con('rechazada'), texto: 'que Meta no deja mandar', tono: 'red' as const }] : []),
    { n: con('retirada'), texto: 'ya no salen' },
  ]

  return (
    <div className="sa-pantalla">
      <style>{CSS}</style>
      <div className="mk-portada">
        <PageHeader title="Plantillas" />
        {data && (
          <p className="pl-total">
            <span><b>{todas.length}</b> plantillas de WhatsApp</span>
            {resumen.map((x) => <span key={x.texto} data-tono={x.tono}><b>{x.n}</b> {x.texto}</span>)}
          </p>
        )}
      </div>
      {error && <ErrorBox msg="No se pudieron cargar las plantillas." action={<button type="button" className="ds-hover" style={btnGhostSm} onClick={() => setVuelta((n) => n + 1)}>Reintentar</button>} />}
      {loading && !data && <Loader />}
      {flujo && (
        <>
          <Solapas etiqueta="Recorridos" valor={flujo.id} onCambiar={setCual} opciones={flujos.map((f) => ({ id: f.id, texto: f.titulo }))} />
          <div className="sa-junto">
          <p className="sa-parrafo">
            {flujo.detalle}
            {(flujo.id === 'muestra' || flujo.id === 'captacion') && data && !data.captacion.activa && ' La captación está apagada: por ahora no sale ninguna.'}
            {(flujo.id === 'muestra' || flujo.id === 'captacion') && data?.captacion.activa && data.captacion.pausa && ` La captación está frenada: ${data.captacion.pausa}`}
          </p>
          <p className="sa-nota">
            Tocá una plantilla para leerla, o un botón para seguir su hilo.
            {(flujo.id === 'muestra' || flujo.id === 'captacion') && ' Si en lugar de tocar un botón escriben, contesta Orbi. Con BAJA no se les escribe más.'}
          </p>
          <Diagrama key={flujo.id} flujo={flujo} />
          </div>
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
  // 'solo': entero si así se lee; si queda muy chico, a un tamaño que se lea y se recorre. En el celular, a tamaño normal.
  const [zoom, setZoom] = useState<'solo' | 'entero' | number>('solo')
  const [enGrande, setEnGrande] = useState(false)
  // Se dibuja recién con los datos, ya en el navegador. En iPhone no existe.
  const puedeEnGrande = typeof document !== 'undefined' && document.fullscreenEnabled === true
  const entera = escalaQueEntra(lugar)
  const seLee = lugar.marcoAncho > 0 && lugar.marcoAncho < 700 ? 1 : entera >= 0.75 ? entera : escalaQueEntra({ ...lugar, marcoAlto: lugar.alto * 0.85 })
  const escala = typeof zoom === 'number' ? zoom : zoom === 'solo' ? seLee : entera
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
        <p className="pl-referencia"><span><i aria-hidden="true" />Al tocar un botón</span><span><i aria-hidden="true" />Sale solo</span></p>
        <button type="button" className="pl-control" aria-label="Alejar" disabled={escala <= Math.min(entera, 0.4)} onClick={() => acercar(-0.15)}><Minus size={15} aria-hidden="true" /></button>
        <span aria-live="polite" style={{ ...suave, minWidth: 40, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{Math.round(escala * 100)}%</span>
        <button type="button" className="pl-control" aria-label="Acercar" disabled={escala >= 1.6} onClick={() => acercar(0.15)}><Plus size={15} aria-hidden="true" /></button>
        <button type="button" className="pl-control" aria-pressed={escala === entera} onClick={() => setZoom('entero')}>Ver todo</button>
        {puedeEnGrande && (
          <button type="button" className="pl-control" onClick={() => { setZoom('solo'); void (enGrande ? document.exitFullscreen() : visor.current?.requestFullscreen())?.catch(() => undefined) }}>
            {enGrande ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}<span className="pl-solo-compu">{enGrande ? 'Salir' : 'Pantalla completa'}</span>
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
      <div ref={lienzo} className="pl-lienzo" data-siguiendo={fijo?.opcion ? '' : undefined} style={{ transform: `scale(${escala})`, visibility: lugar.ancho ? undefined : 'hidden' }}>
        <svg className="pl-hilos" aria-hidden="true">
          <defs>
            {(['normal', 'foco'] as const).map((k) => (
              <marker key={k} id={`pl-flecha-${k}`} viewBox="0 0 8 8" refX="4" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                <path d="M1 1L6 4L1 7" fill="none" stroke={k === 'foco' ? 'var(--color-primary)' : 'var(--hilo)'} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            ))}
          </defs>
          {trazos.map(({ hilo, d, baja }) => {
            const marcado = !!foco && estaEnFoco(hilo, foco)
            return <path key={`${claveDeSalida(hilo.de, hilo.opcion)}→${hilo.a}`} d={d} className={`pl-hilo${baja && !hilo.opcion ? ' baja' : ''}${marcado ? ' foco' : foco ? ' lejos' : ''}`} markerEnd={`url(#pl-flecha-${marcado ? 'foco' : 'normal'})`} />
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
                      sigueAbajo={(opcion) => flujo.hilos.some((h) => h.de === nodo.id && h.opcion === opcion && flujo.nodos.find((n) => n.id === h.a)?.columna === nodo.columna)}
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
              <div className="pl-titulo">{leyendo.titulo}</div>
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

function Tarjeta({ nodo, pasa, destino, sigueAbajo, enFoco, elegida, leyendo, onLeer, onEncima, onElegir }: {
  nodo: NodoDelFlujo
  /** Lo que sigue sin tocar un botón (mandó las fotos, contestó). */
  pasa?: { a: string; cuando?: string }
  destino: (opcion: string) => string
  /** Ese botón lleva a la tarjeta de abajo, no a la columna de al lado. */
  sigueAbajo: (opcion: string) => boolean
  enFoco: boolean
  elegida?: string
  leyendo?: string
  onLeer: (l: Lectura) => void
  onEncima: (si: boolean) => void
  onElegir: (opcion: string) => void
}) {
  return (
    <section data-nodo={nodo.id} data-tipo={nodo.tipo} aria-label={nodo.titulo} className={`pl-nodo${enFoco ? ' foco' : ''}`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onEncima(true) }} onPointerLeave={() => onEncima(false)}>
      <div className="pl-cabeza">
        <div className="pl-que">
          <span>{nodo.plantillas && nodo.plantillas.length > 1 ? `${nodo.plantillas.length} plantillas` : TIPO[nodo.tipo]}</span>
          {nodo.texto && (
            <button type="button" className="pl-leer" aria-label={`Leer el mensaje: ${nodo.titulo}`} aria-pressed={leyendo === nodo.id} onClick={() => onLeer({ clave: nodo.id, titulo: nodo.titulo, texto: nodo.texto! })}>Leer</button>
          )}
        </div>
        <div className="pl-titulo">{nodo.titulo}</div>
        {nodo.detalle && <div style={{ ...suave, marginTop: 3 }}>{nodo.detalle}</div>}
      </div>
      {nodo.plantillas?.map((p) => (
        <button key={p.nombre} type="button" className="pl-fila" data-retirada={p.uso === 'retirada' ? '' : undefined} aria-pressed={leyendo === p.nombre} onClick={() => onLeer({ clave: p.nombre, titulo: p.titulo, texto: p.texto, uso: p })}>
          <b>{p.titulo}</b>
          <Estado uso={p.uso} enviadas={p.enviadas} />
        </button>
      ))}
      {nodo.opciones.map((o) => (
        <button key={o} type="button" className="pl-opcion" data-abajo={sigueAbajo(o) ? '' : undefined} data-salida={claveDeSalida(nodo.id, o)} aria-pressed={elegida === o} onClick={() => onElegir(o)}>
          {o}<span className="pl-destino"><span className="sa-oculto">: </span>{destino(o)}</span>
          {sigueAbajo(o) ? <ArrowDown size={14} strokeWidth={2} aria-hidden="true" className="pl-abajo" /> : <span aria-hidden="true" className="pl-punta" />}
        </button>
      ))}
      {pasa?.cuando && (
        <div className="pl-pasa" data-salida={claveDeSalida(nodo.id)}>
          {pasa.cuando}
          <span aria-hidden="true" className="pl-punta" />
        </div>
      )}
    </section>
  )
}

function Estado({ uso, enviadas }: Pick<PlantillaDelFlujo, 'uso' | 'enviadas'>) {
  return <Chip dot tone={USO[uso].tono} text={`${USO[uso].texto}${enviadas > 0 ? ` · ${enviadas.toLocaleString('es-AR')} ${enviadas === 1 ? 'enviada' : 'enviadas'}` : ''}`} />
}
