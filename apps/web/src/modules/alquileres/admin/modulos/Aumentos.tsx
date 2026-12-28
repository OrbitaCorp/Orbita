// Aumentos: a quién le toca, cuánto pasa a pagar y desde qué mes. Cada contrato
// es una escalera: un escalón por precio, y el que falta, punteado. Se toca uno
// y se le pone su número: cada uno tiene su índice y sus meses. Si a otro le
// corresponde el mismo, se suma con un toque. Un aumento es un precio más en el
// contrato (`precios`): lo que ya se cobró no se toca.
import { useState } from 'react'
import { TrendingUp, Undo2 } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import { HOY, capital, cuenta, type NegocioAlquiler } from '../../datos'
import { deTipo, precioDelMes } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { Pregunta } from '../facil'
import { CSS_RESUMEN, Opciones, Titular } from '../resumen'
import type { PropsModulo } from './comunes'
import { BotonWhatsApp, Ventana } from './contratoPiezas'
import {
  conAumento, conPorcentaje, historialDePrecios, leToca, leerPorcentaje, mensajeAumento, mesDe, motivoDeNoAumentar, moverPeriodo, periodoTxt, porcentajeTxt, precioActual, sePuedeQuitar, sinUltimoPrecio, variacion, type Contrato,
} from './contratoCuentas'

const ACTUAL = mesDe(HOY)
const MESES = Array.from({ length: 7 }, (_, i) => moverPeriodo(ACTUAL, i))
/** El primer mes desde el que se le puede aumentar: el que sigue al último cobrado o al último precio. */
export const primerMes = (c: Contrato): string | undefined => MESES.find(m => !motivoDeNoAumentar(c.datos, m))
const mesCorto = (p: string) => periodoTxt(p).replace(` ${ACTUAL.slice(0, 4)}`, '')
const lugarDe = (n: NegocioAlquiler, c: Contrato) => n.propiedades.find(p => p.id === c.recursoId)?.nombre ?? 'un lugar que ya no está'

const CSS = `
  .aum-cuanto { margin: 0; padding: 14px 16px 16px; border-radius: 18px; background: #12275A; color: #DCE8FF; }
  .aum-cuanto > div:first-child { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .aln .aum-cuanto h4 { margin: 0; color: #FFFFFF; font-size: 17px; }
  .aum-modo { display: inline-flex; border-radius: 12px; background: #0B1A40; padding: 3px; }
  .aum-modo button { appearance: none; border: 0; min-width: 52px; min-height: 44px; border-radius: 10px; background: none; color: #DCE8FF; font: inherit; font-size: 18px; font-weight: 700; cursor: pointer; } .aum-modo button[aria-pressed='true'] { background: #FFFFFF; color: #12275A; }
  .aum-pct { display: flex; align-items: baseline; gap: 6px; margin-top: 8px; border-bottom: 3px solid #6E8FD0; }
  .aum-pct:focus-within { border-color: #FFC83D; }
  .aum-pct input { width: 100%; min-width: 0; border: 0; background: none; outline: none; color: #FFFFFF; font: inherit; font-size: 60px !important; line-height: 1.1; font-weight: 700; letter-spacing: -0.05em; font-variant-numeric: tabular-nums; } .aum-pct input::placeholder { color: #6E8FD0; } .aum-pct b { font-size: 38px; color: #FFFFFF; }
  .aum-cuanto p { margin: 12px 0 0; font-size: 14.5px; line-height: 1.4; } .aum-cuanto p[role='alert'] { color: #FFC9C2; font-weight: 600; }
  .aum-cuanto .res-opciones { margin: 14px 0 0; } .aum-cuanto .res-opciones button { background: #0B1A40; color: #DCE8FF; } .aum-cuanto .res-opciones button[aria-pressed='true'] { background: #FFFFFF; color: #12275A; }
  .aum-cuanto a { color: #FFFFFF; font-weight: 600; text-underline-offset: 3px; }
  .aum-pasa { list-style: none; margin: 0; padding: 0; font-size: 16px; color: var(--color-body); } .aum-pasa li { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; padding: 6px 0; } .aum-pasa strong { font-size: 20px; letter-spacing: -0.02em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .aum-listo { display: grid; gap: 10px; margin: 0 0 18px; padding: 16px; border-radius: 18px; background: #D9F2E4; color: #0B3D27; font-size: 17px; } .aum-listo .rv-btn { min-height: 50px; border-radius: 13px; font-size: 15.5px; }
  .aum { display: grid; gap: 10px; list-style: none; margin: 0; padding: 0; } @media (min-width: 900px) { .aum { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .aum-quien { appearance: none; width: 100%; height: 100%; border: 0; border-radius: 18px; background: var(--color-bg); font: inherit; text-align: left; color: var(--color-body); cursor: pointer; display: grid; grid-template-columns: minmax(0, 1fr) 108px; gap: 12px; align-items: end; padding: 16px; }
  .dark .aum-quien { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .aum-quien:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  .aum-quien b { display: block; font-size: 18px; line-height: 1.2; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; }
  .aum-quien small { display: block; margin-top: 4px; font-size: 14.5px; line-height: 1.35; } .aum-quien small[data-tarde='true'] { color: var(--chip-error-fg); font-weight: 700; }
  .aum-quien strong { display: block; margin-top: 9px; font-size: 21px; line-height: 1.1; letter-spacing: -0.03em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .aum-quien em { font-style: normal; display: inline-flex; align-items: center; min-height: 40px; margin-top: 11px; padding: 0 14px; border-radius: 11px; background: var(--color-primary); color: var(--color-on-primary, #FFFFFF); font-size: 15px; font-weight: 700; } .dark .aum-quien em { color: #0B1220; }
  .aum-escalera { width: 108px; height: 84px; display: block; }
  .aum-escalera rect { fill: var(--color-primary); opacity: 0.35; } .aum-escalera rect[data-que='hoy'] { opacity: 1; }
  .aum-escalera rect[data-que='sigue'] { opacity: 1; fill: #15935D; }
  .aum-escalera rect[data-que='falta'] { opacity: 1; fill: none; stroke: var(--color-muted); stroke-width: 2; stroke-dasharray: 4 5; }
`

/** Los últimos precios como escalones y, si le toca, el que falta. Cada escalón sube lo que subió el precio: un 20 % es el doble de alto que un 10 %. */
function Escalera({ c, falta }: { c: Contrato; falta: boolean }) {
  const precios = [...c.datos.precios].sort((a, b) => a.desde.localeCompare(b.desde))
  const hoy = precios.filter(p => p.desde <= ACTUAL).length - 1
  const vistos = precios.slice(-3)
  const alturas = vistos.reduce<number[]>((l, p, i) => [...l, i === 0 ? 24 : l[i - 1] + Math.max(5, Math.min(30, variacion(vistos[i - 1].monto, p.monto)))], [])
  const escalones = [...vistos.map((_, i) => ({ alto: alturas[i], que: (k => (k === hoy ? 'hoy' : k > hoy ? 'sigue' : 'antes'))(precios.length - vistos.length + i) })), ...(falta ? [{ alto: alturas[alturas.length - 1] + 14, que: 'falta' }] : [])]
  const escala = Math.min(1, 80 / Math.max(...escalones.map(e => e.alto))), lugares = Math.max(3, escalones.length), ancho = 108 / lugares
  return <svg className="aum-escalera" viewBox="0 0 108 84" aria-hidden>{escalones.map((e, i) => <rect key={i} data-que={e.que} x={(lugares - escalones.length + i) * ancho + 2} y={82 - e.alto * escala} width={ancho - 4} height={e.alto * escala} rx="5" />)}</svg>
}

function Aumentar({ negocio, c, vigentes, cambiar, onHechos, onCerrar }: Pick<PropsModulo, 'negocio' | 'cambiar'> & { c: Contrato; vigentes: Contrato[]; /** Los que quedaron guardados, aunque otro haya fallado. */ onHechos: (ids: string[]) => void; onCerrar: () => void }) {
  const [desde, setDesde] = useState(() => { const primero = primerMes(c) ?? ACTUAL, toca = leToca(c); return toca && toca > primero && !motivoDeNoAumentar(c.datos, toca) ? toca : primero })
  const [modo, setModo] = useState<'pct' | 'precio'>('pct')
  const [pct, setPct] = useState('')
  const [precio, setPrecio] = useState(0)
  const [sumados, setSumados] = useState<string[]>([])
  const numero = leerPorcentaje(pct)
  const { indice, cadaMeses } = c.datos
  // A quién le corresponde el mismo número: mismo índice, cada los mismos meses y le toca el mismo mes. Se mira una vez: al guardar uno, ya le toca otro mes.
  const [mismos] = useState(() => vigentes.filter(x => x.id !== c.id && cadaMeses > 0 && x.datos.cadaMeses === cadaMeses && x.datos.indice === indice && leToca(x) === leToca(c)).map(x => x.id))
  const [hechos, setHechos] = useState<string[]>([])
  const iguales = vigentes.filter(x => mismos.includes(x.id) && !hechos.includes(x.id) && !motivoDeNoAumentar(x.datos, desde))
  const elegidos = [...(hechos.includes(c.id) ? [] : [c]), ...(modo === 'pct' ? iguales.filter(x => sumados.includes(x.id)) : [])].filter(x => !motivoDeNoAumentar(x.datos, desde))
    .map(x => { const antes = precioDelMes(x.datos, desde); return { x, antes, despues: modo === 'precio' ? precio : numero === null ? 0 : conPorcentaje(antes, numero) } })
  const [yendo, setYendo] = useState(false)
  const imposible = hechos.length || yendo ? null : motivoDeNoAumentar(c.datos, desde)
  const falta = imposible ?? (modo === 'precio' ? (precio <= 0 ? 'Escribí el precio nuevo.' : null) : numero === null || numero === 0 ? 'Escribí el porcentaje. Por ejemplo: 8,14.' : elegidos.some(e => e.despues <= 0) ? 'Con ese número el precio queda en cero.' : null)
  const baja = elegidos.some(e => e.despues > 0 && e.despues < e.antes)
  const guardar = async () => {
    setYendo(true)
    const van: string[] = [], fallas: string[] = []
    // De a uno y esperando. El que quedó no se repite al reintentar.
    for (const e of elegidos.filter(x => x.despues !== x.antes)) {
      const motivo = await cambiar(e.x, { datos: conAumento(e.x.datos, desde, e.despues) })
      if (motivo === null) van.push(e.x.id); else fallas.push(`${e.x.datos.inquilino}: ${motivo}`)
    }
    const quedaron = [...hechos, ...van]
    setHechos(quedaron); setYendo(false)
    if (van.length) onHechos(van)
    if (fallas.length) return `${van.length ? 'Los otros quedaron. ' : ''}${fallas.join(' ')}`
    return quedaron.length ? null : 'Con ese número el precio no cambia.'
  }
  const ultimo = c.datos.precios.map(p => p.desde).sort().at(-1)
  const fuente = /icl/i.test(indice) ? { nombre: 'Banco Central', url: 'https://www.bcra.gob.ar' } : /ipc/i.test(indice) ? { nombre: 'INDEC', url: 'https://www.indec.gob.ar/indec/web/Nivel4-Tema-3-5-31' } : null
  return (
    <Ventana titulo={`Aumentarle a ${c.datos.inquilino}`} bajada={`${capital(lugarDe(negocio, c))} · hoy paga ${pesos(precioActual(c.datos, HOY))}`} ancho={500} boton={imposible ? 'No se puede aumentar' : falta ? 'Escribí cuánto aumenta' : `${baja ? 'Bajar' : 'Aumentar'} desde ${mesCorto(desde)}`} bloqueado={falta} onCerrar={onCerrar} onGuardar={guardar}>
      {imposible && <p className="rv-error" style={{ margin: 0, fontSize: 16 }}>{imposible}</p>}
      <div className="aum-cuanto">
        <div><h4>¿Cuánto aumenta?</h4><span className="aum-modo" role="group" aria-label="Cómo lo escribís"><button type="button" aria-pressed={modo === 'pct'} aria-label="En porcentaje" onClick={() => setModo('pct')}>%</button><button type="button" aria-pressed={modo === 'precio'} aria-label="El precio nuevo" onClick={() => setModo('precio')}>$</button></span></div>
        {modo === 'pct' ? <label className="aum-pct"><span className="rv-sr">Cuánto aumenta, en porcentaje</span><input value={pct} onChange={e => setPct(e.target.value)} inputMode="decimal" placeholder="0" maxLength={12} autoComplete="off" /><b aria-hidden>%</b></label>
          : <div style={{ marginTop: 14, padding: 14, borderRadius: 14, background: 'var(--color-bg)' }}><CampoNumero label="Precio nuevo por mes" plata valor={precio} onValor={setPrecio} /></div>}
        {modo === 'pct' && (pct.trim() && numero === null ? <p role="alert">Escribí solo el número. Por ejemplo: 8,14.</p>
          : cadaMeses > 0 && ultimo && <p>{leToca(c) && leToca(c)! < ACTUAL && `Le tocaba en ${periodoTxt(leToca(c)!)}. `}Su último precio es de {periodoTxt(ultimo)}. Buscá el {indice || 'índice que acordaron'} acumulado desde entonces, como diga el contrato{fuente && <>, en la página del <a href={fuente.url} target="_blank" rel="noopener noreferrer">{fuente.nombre}</a></>}.</p>)}
      </div>
      <div><h4>¿Desde cuándo?</h4><Opciones label="Desde qué mes" valor={desde} onChange={setDesde} opciones={[...new Set([...MESES, desde])].filter(m => !motivoDeNoAumentar(c.datos, m)).map(m => ({ id: m, label: capital(mesCorto(m)) }))} /></div>
      {modo === 'pct' && iguales.length > 0 && <div role="group" aria-label="Sumar a otros"><h4>A estos les toca lo mismo. ¿También?</h4><div className="aln-medios" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>{iguales.map(x => <button key={x.id} type="button" className="aln-medio" aria-pressed={sumados.includes(x.id)} onClick={() => setSumados(l => (l.includes(x.id) ? l.filter(y => y !== x.id) : [...l, x.id]))}>{x.datos.inquilino}</button>)}</div></div>}
      {!falta && <ul className="aum-pasa" aria-live="polite">{elegidos.map(e => <li key={e.x.id}><span>{elegidos.length > 1 ? `${e.x.datos.inquilino}: de ` : 'De '}{pesos(e.antes)} a</span><strong>{pesos(e.despues)}</strong></li>)}</ul>}
    </Ventana>
  )
}

export default function Aumentos({ negocio, modulo, registros, cambiar }: PropsModulo) {
  const contratos = deTipo(registros, 'contrato')
  const vigentes = contratos.filter(c => c.estado === 'vigente')
  const [abierto, setAbierto] = useState<{ que: 'aumentar' | 'quitar'; id: string } | null>(null)
  const [listos, setListos] = useState<string[]>([])
  const [todos, setTodos] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const elegido = abierto ? contratos.find(c => c.id === abierto.id) : undefined
  const filas = vigentes.map(c => ({ c, toca: leToca(c) })).sort((a, b) => (a.toca ?? '9999').localeCompare(b.toca ?? '9999') || lugarDe(negocio, a.c).localeCompare(lugarDe(negocio, b.c), 'es', { numeric: true }))
  const ya = filas.filter(f => f.toca && f.toca <= ACTUAL), proximo = filas.find(f => f.toca && f.toca > ACTUAL)
  const limite = moverPeriodo(ACTUAL, 2)
  const grupos = [
    { titulo: 'Les toca ahora', lista: ya },
    ...[1, 2].map(n => moverPeriodo(ACTUAL, n)).map(m => ({ titulo: `En ${mesCorto(m)}`, lista: filas.filter(f => f.toca === m) })),
    { titulo: 'Más adelante', lista: filas.filter(f => f.toca && f.toca > limite) },
    { titulo: 'Sin aumento pactado', lista: filas.filter(f => !f.toca) },
  ].filter(g => g.lista.length)
  const historial = contratos.flatMap(c => historialDePrecios(c.datos).map(x => ({ c, x }))).sort((a, b) => b.x.desde.localeCompare(a.x.desde))

  const quitar = async (c: Contrato) => {
    if (guardando) return
    setError(''); setGuardando(true)
    const motivo = await cambiar(c, { datos: sinUltimoPrecio(c.datos) }, 'Aumento quitado')
    setGuardando(false)
    if (motivo === null) { setAbierto(null); setListos(l => l.filter(x => x !== c.id)) } else setError(motivo)
  }
  const quien = ({ c, toca }: (typeof filas)[number]) => {
    const cada = c.datos.cadaMeses, leTocaYa = !!toca && toca <= ACTUAL
    const sigue = c.datos.precios.filter(x => x.desde > ACTUAL).sort((a, b) => a.desde.localeCompare(b.desde))[0]
    return (
      <li key={c.id}><button type="button" className="aum-quien" onClick={() => setAbierto({ que: 'aumentar', id: c.id })}>
        <span>
          <b>{c.datos.inquilino}</b>
          <small>{capital(lugarDe(negocio, c))}{cada > 0 ? ` · cada ${cada === 1 ? 'mes' : `${cada} meses`}, ${c.datos.indice || 'a convenir'}` : ''}</small>
          {toca && toca < ACTUAL ? <small data-tarde="true">Le tocaba en {periodoTxt(toca)}</small> : toca && toca > limite ? <small>Le toca en {periodoTxt(toca)}</small> : null}
          <strong>{pesos(precioActual(c.datos, HOY))}</strong>
          {sigue && <small>Pasa a {pesos(sigue.monto)} en {mesCorto(sigue.desde)}</small>}
          {leTocaYa && <em>Aumentarle</em>}
        </span>
        <Escalera c={c} falta={leTocaYa} />
      </button></li>
    )
  }

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={!vigentes.length ? 'Cuando cargues un contrato, acá vas a ver a quién le toca y cuándo.' : !ya.length && proximo?.toca ? `El próximo es ${proximo.c.datos.inquilino}, en ${mesCorto(proximo.toca)}.` : undefined}>
        <span className="rv-sr">{modulo.label}: </span>{!vigentes.length ? 'No hay a quién aumentarle' : ya.length === 1 ? `Ya le toca aumento a ${ya[0].c.datos.inquilino}` : ya.length ? `Ya les toca aumento a ${cuenta(ya.length, 'inquilino', 'inquilinos')}` : 'Este mes no le toca a nadie'}
      </Titular>
      <div aria-live="polite">{listos.length > 0 && <section className="aum-listo"><b>Quedó guardado. Falta avisarle{listos.length > 1 && 's'}</b>{listos.map(id => {
        const c = vigentes.find(x => x.id === id), x = c && historialDePrecios(c.datos)[0]
        return c && x && <BotonWhatsApp key={id} className="rv-btn" telefono={c.datos.telefono} quien={c.datos.inquilino} texto={mensajeAumento(negocio, c.datos, lugarDe(negocio, c), x)}>{c.datos.inquilino}: pasa a {pesos(x.despues)}</BotonWhatsApp>
      })}</section>}</div>
      {grupos.map((g, i) => <section key={g.titulo} aria-label={g.titulo}>{(i > 0 || g.lista !== ya) && <h2>{g.titulo}</h2>}<ul className="aum">{g.lista.map(quien)}</ul></section>)}

      {historial.length > 0 && <section aria-label="Aumentos anteriores"><h2>Aumentos anteriores</h2><ul className="res-lista">{(todos ? historial : historial.slice(0, 6)).map(({ c, x }) => {
        const nuevo = c.estado === 'vigente' && sePuedeQuitar(c.datos, x)
        return (
          <li key={`${c.id}:${x.desde}`} style={{ paddingBottom: nuevo ? 12 : undefined }}>
            <div className="res-persona"><div><span><b>{c.datos.inquilino} · {porcentajeTxt(variacion(x.antes, x.despues))}</b><small>{capital(lugarDe(negocio, c))}. Desde {periodoTxt(x.desde)}: {pesos(x.antes)} → {pesos(x.despues)}</small></span></div>
              {nuevo && <button type="button" className="rv-btn" onClick={() => { setError(''); setAbierto({ que: 'quitar', id: c.id }) }} aria-label={`Deshacer el aumento de ${c.datos.inquilino}`}><Undo2 size={18} aria-hidden /></button>}</div>
            {nuevo && <div style={{ padding: '0 16px' }}><BotonWhatsApp className="rv-btn res-grande" telefono={c.datos.telefono} quien={c.datos.inquilino} texto={mensajeAumento(negocio, c.datos, lugarDe(negocio, c), x)}>Avisarle el aumento</BotonWhatsApp></div>}
          </li>)
      })}</ul>{!todos && historial.length > 6 && <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 46 }} onClick={() => setTodos(true)}>Ver los {historial.length}</button>}</section>}
      {vigentes.length > 0 && <p className="res-sub" style={{ margin: '18px 0 0', fontSize: 14.5 }}><TrendingUp size={16} aria-hidden style={{ verticalAlign: '-3px' }} /> Órbita no trae el índice sola: lo escribís vos. Cambia el alquiler, no las expensas, y los meses cobrados quedan como están.</p>}

      {abierto?.que === 'aumentar' && elegido && <Aumentar key={elegido.id} negocio={negocio} c={elegido} vigentes={vigentes} cambiar={cambiar} onCerrar={() => setAbierto(null)} onHechos={ids => setListos(l => [...l.filter(x => !ids.includes(x)), ...ids])} />}
      {abierto?.que === 'quitar' && elegido && (() => { const x = historialDePrecios(elegido.datos)[0]; return x && <Pregunta titulo={`¿Deshacer el aumento de ${elegido.datos.inquilino}?`} texto={error ? <span role="alert" className="rv-error">{error}</span> : undefined} onVolver={() => setAbierto(null)} respuestas={[{ label: `Sí, vuelve a ${pesos(x.antes)}`, detalle: 'Todavía no cobraste ningún mes con el precio nuevo.', Icon: Undo2, onElegir: () => void quitar(elegido) }]} /> })()}
    </div>
  )
}
