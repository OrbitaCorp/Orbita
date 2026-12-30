// Arreglos: lo que se rompió, dónde, quién lo arregla y cuánto salió. Cada uno
// es un pedazo de pared: con la grieta si nadie lo tocó, con una curita si lo
// están arreglando y liso cuando quedó. Al resolver uno con costo se puede
// anotar también en Gastos: primero el gasto y después la marca de resuelto, y
// nunca dos veces el mismo.
import { useState } from 'react'
import { Check, Hammer, Pencil, Phone, Plus, Receipt, RotateCcw, Trash2 } from 'lucide-react'
import { diasEntre, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Area, Campo } from '@/design-system/reservas/piezas'
import { HOY, cuenta, unidadesDe, type NegocioAlquiler } from '../../datos'
import { modulosPrendidos } from '../../datos/modulos'
import { deTipo, type NuevoRegistro, type Registro } from '../../datos/registros'
import { linkLlamar } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { Pregunta, type Respuesta } from '../facil'
import { CSS_RESUMEN, Titular } from '../resumen'
import { Botones, type PropsModulo } from './comunes'
import { conceptoDeArreglo, fechaTxt, gastoDeArreglo } from './contratoCuentas'
import { CSS_CONTRATOS, Ventana } from './contratoPiezas'
import { telefonosDe } from './hojaCampos'

type Arreglo = Registro<'arreglo'>
type Estado = Arreglo['estado']
/** El gasto de un arreglo, con la fecha en que se resolvió. */
export const gastoNuevo = (a: Arreglo, costo: number, fecha: ISO): NuevoRegistro => ({ tipo: 'gasto', recursoId: a.recursoId, fecha, datos: { concepto: conceptoDeArreglo(a.datos.titulo), categoria: 'Mantenimiento', monto: costo, arregloId: a.id } })


const CSS = `
  .arr { display: grid; gap: 10px; list-style: none; margin: 0; padding: 0; }
  .arr-cosa { appearance: none; width: 100%; border: 0; border-radius: 18px; background: var(--color-bg); font: inherit; text-align: left; color: var(--color-body); cursor: pointer; display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 14px; align-items: center; padding: 10px 14px 10px 10px; }
  .dark .arr-cosa { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .arr-cosa svg { display: block; width: 84px; border-radius: 12px; }
  .arr-cosa b { display: block; font-size: 18px; line-height: 1.2; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; }
  .arr-cosa small { display: block; font-size: 14.5px; line-height: 1.35; margin-top: 3px; }
  .arr-cosa strong { color: var(--chip-error-fg); } .arr-cosa[data-estado='encurso'] strong { color: var(--color-text); }
  .arr-cosa:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  .arr[data-chicos='true'] .arr-cosa { grid-template-columns: 52px minmax(0, 1fr); } .arr[data-chicos='true'] svg { width: 52px; } .arr[data-chicos='true'] b { font-size: 16px; }
  @media (min-width: 900px) { .arr { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`
/** Un pedazo de pared con azulejos: rota, con la curita o sana. */
function Pared({ estado }: { estado: Estado }) {
  return (
    <svg viewBox="0 0 84 84" aria-hidden>
      <rect width="84" height="84" fill={estado === 'pendiente' ? '#F3C6BF' : estado === 'encurso' ? '#D8E4F6' : '#C9EBD8'} />
      <path d="M0 42H84M42 0V84" stroke="#FFFFFF" strokeWidth="3" />
      {estado !== 'resuelto' && <path d="M50 0 41 17 53 29 35 44 47 57 34 68 40 84M53 29 68 35M35 44 17 40M47 57 62 66" fill="none" stroke={estado === 'pendiente' ? '#A3261C' : '#5E7396'} strokeWidth="3.500" strokeLinejoin="round" strokeLinecap="round" />}
      {estado === 'encurso' && <g transform="rotate(-32 42 42)"><rect x="8" y="29" width="68" height="26" rx="13" fill="#E9B98C" /><rect x="29" y="29" width="26" height="26" fill="#F6DCC0" />{[36, 42, 48].map(x => [36, 42, 48].map(y => <circle key={`${x}${y}`} cx={x} cy={y} r="1.500" fill="#B98556" />))}</g>}
      {estado === 'resuelto' && <path d="M24 43 37 56 61 30" fill="none" stroke="#0F6E46" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

export default function Arreglos({ negocio, modulo, registros, crear, cambiar, borrar }: PropsModulo) {
  const arreglos = deTipo(registros, 'arreglo')
  const gastos = deTipo(registros, 'gasto')
  const conGastos = modulosPrendidos(negocio).some(m => m.id === 'gastos')
  const [abierta, abrir] = useState<{ que: 'editar'; id?: string } | { que: 'otravez'; id: string } | { que: 'ver' | 'resolver' | 'borrar'; id: string } | null>(null)
  const [error, setError] = useState('')
  const setAbierta = (a: typeof abierta) => { setError(''); abrir(a) }
  const [guardando, setGuardando] = useState(false)
  const [todos, setTodos] = useState(false)
  // Lo que falta: primero lo que nadie tocó, y de eso lo más viejo. Lo resuelto: lo último primero.
  const viejoPrimero = (a: Arreglo, b: Arreglo) => (a.fecha ?? '').localeCompare(b.fecha ?? '')
  const rotos = arreglos.filter(a => a.estado === 'pendiente').sort(viejoPrimero), enCurso = arreglos.filter(a => a.estado === 'encurso').sort(viejoPrimero)
  const resueltos = arreglos.filter(a => a.estado === 'resuelto').sort((a, b) => (b.datos.resueltoEl ?? '').localeCompare(a.datos.resueltoEl ?? ''))
  const elegido = abierta?.id ? arreglos.find(a => a.id === abierta.id) : undefined
  const lugarDe = (a: Arreglo) => unidadesDe(negocio).find(u => u.id === a.recursoId)?.nombre ?? 'Todo el lugar'
  const hace = (a: Arreglo) => { const d = a.fecha ? diasEntre(a.fecha, HOY) : 0; return d > 0 ? `hace ${cuenta(d, 'día', 'días')}` : 'hoy' }

  const hacer = async (accion: () => Promise<string | null>) => {
    if (guardando) return
    setError(''); setGuardando(true)
    const motivo = await accion()
    setGuardando(false)
    if (motivo !== null) setError(motivo)
    else setAbierta(null)
  }
  const pasar = (a: Arreglo, a_: Exclude<Estado, 'resuelto'>) => void hacer(() => {
    const datos = { ...a.datos }
    delete datos.resueltoEl
    return cambiar(a, { estado: a_, datos }, a_ === 'encurso' ? 'Lo están arreglando' : 'Volvió a pendiente')
  })
  const cosa = (a: Arreglo) => {
    const costo = a.datos.costo ?? 0
    return (
      <li key={a.id}><button type="button" className="arr-cosa" data-estado={a.estado} onClick={() => setAbierta({ que: 'ver', id: a.id })}>
        <Pared estado={a.estado} />
        <span>
          <b>{a.datos.titulo}</b>
          <small>{lugarDe(a)} · {a.estado === 'resuelto' ? a.datos.resueltoEl ? fechaTxt(a.datos.resueltoEl) : 'resuelto' : <strong>{hace(a)}</strong>}{a.estado === 'resuelto' && costo > 0 && ` · ${pesos(costo)}`}</small>
          {(a.datos.quien || (costo > 0 && a.estado !== 'resuelto')) && <small>{[a.datos.quien && `${a.estado === 'resuelto' ? 'Lo arregló' : 'Lo arregla'} ${a.datos.quien}`, costo > 0 && a.estado !== 'resuelto' && pesos(costo)].filter(Boolean).join(' · ')}</small>}
          {conGastos && gastoDeArreglo(gastos, a) && <small>Ya anotado en Gastos</small>}
        </span>
      </button></li>
    )
  }
  const respuestas = (a: Arreglo): Respuesta[] => {
    const costo = a.datos.costo ?? 0
    const tel = a.estado === 'resuelto' ? undefined : telefonosDe(a.datos.quien ?? '')[0]
    return [
      ...(tel ? [{ label: `Llamar a ${tel.nombre}`, Icon: Phone, onElegir: () => { window.location.href = linkLlamar(tel.telefono) ?? '' } }] : []),
      ...(a.estado !== 'resuelto' ? [{ label: 'Ya quedó arreglado', Icon: Check, onElegir: () => setAbierta({ que: 'resolver', id: a.id }) }] : []),
      ...(a.estado === 'pendiente' ? [{ label: 'Lo están arreglando', Icon: Hammer, onElegir: () => pasar(a, 'encurso') }] : []),
      ...(a.estado === 'encurso' ? [{ label: 'Todavía nadie lo tocó', Icon: RotateCcw, onElegir: () => pasar(a, 'pendiente') }] : []),
      ...(a.estado === 'resuelto' && conGastos && costo > 0 && !gastoDeArreglo(gastos, a) ? [{ label: `Anotar ${pesos(costo)} en Gastos`, Icon: Receipt, onElegir: () => void hacer(() => crear(gastoNuevo(a, costo, a.datos.resueltoEl ?? HOY), 'Anotado en Gastos')) }] : []),
      ...(a.estado === 'resuelto' ? [{ label: 'Se rompió de nuevo', detalle: 'Se anota como uno nuevo, con su fecha y su costo.', Icon: Plus, onElegir: () => setAbierta({ que: 'otravez', id: a.id }) }, { label: 'No quedó arreglado', detalle: 'Vuelve a la lista, en reparación.', Icon: RotateCcw, onElegir: () => pasar(a, 'encurso') }] : []),
      { label: 'Cambiar los datos', Icon: Pencil, onElegir: () => setAbierta({ que: 'editar', id: a.id }) },
      { label: 'Borrarlo', Icon: Trash2, peligro: true, onElegir: () => setAbierta({ que: 'borrar', id: a.id }) },
    ]
  }
  const masViejo = rotos[0]

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS_CONTRATOS + CSS}</style>
      <Titular bajada={masViejo ? (rotos.length > 1 ? `Lo que más espera: ${masViejo.datos.titulo.toLowerCase()}, ${hace(masViejo)}.` : undefined) : enCurso.length ? undefined : 'Cuando te avisen que algo se rompió, anotalo acá para que no se pierda en WhatsApp.'}>
        <span className="rv-sr">{modulo.label}: </span>{rotos.length ? `Hay ${cuenta(rotos.length, 'cosa rota', 'cosas rotas')}` : enCurso.length ? (enCurso.length === 1 ? 'Ya están arreglando lo que falta' : `Ya están arreglando ${enCurso.length} cosas`) : 'No hay nada pendiente'}
      </Titular>
      {rotos.length + enCurso.length > 0 && <ul className="arr">{[...rotos, ...enCurso].map(cosa)}</ul>}
      {resueltos.length > 0 && <section aria-label="Ya arreglados"><h2>Ya arreglados</h2><ul className="arr" data-chicos="true">{(todos ? resueltos : resueltos.slice(0, 4)).map(cosa)}</ul>{!todos && resueltos.length > 4 && <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 46 }} onClick={() => setTodos(true)}>Ver los {resueltos.length}</button>}</section>}
      <div className="res-pie"><button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierta({ que: 'editar' })}><Plus size={20} aria-hidden /> Se rompió algo</button></div>
      {abierta?.que === 'ver' && elegido && <Pregunta titulo={elegido.datos.titulo} texto={<>{[lugarDe(elegido), elegido.datos.detalle].filter(Boolean).join('. ')}{error && <span role="alert" className="rv-error" style={{ display: 'block', marginTop: 8 }}>{error}</span>}</>} respuestas={respuestas(elegido)} volver="Cerrar" onVolver={() => setAbierta(null)} />}
      {abierta?.que === 'borrar' && elegido && <Pregunta titulo={`¿Borrar «${elegido.datos.titulo}»?`} texto={<>{gastoDeArreglo(gastos, elegido) ? 'El gasto queda en Gastos.' : 'No se puede deshacer.'}{error && <span role="alert" className="rv-error" style={{ display: 'block', marginTop: 8 }}>{error}</span>}</>} respuestas={[{ label: 'Sí, borrar', peligro: true, Icon: Trash2, onElegir: () => void hacer(() => borrar(elegido, 'Arreglo borrado')) }]} onVolver={() => setAbierta({ que: 'ver', id: elegido.id })} />}
      {abierta?.que === 'otravez' && elegido && <Editar negocio={negocio} copia={elegido} onCerrar={() => setAbierta(null)} onGuardar={n => crear(n, 'Arreglo anotado')} />}
      {abierta?.que === 'editar' && <Editar negocio={negocio} arreglo={elegido} enGastos={elegido && gastoDeArreglo(gastos, elegido)} onCerrar={() => setAbierta(null)} onGuardar={(n, a) => (a ? cambiar(a, { fecha: n.fecha, datos: n.datos }, 'Arreglo guardado') : crear(n, 'Arreglo anotado'))} />}
      {abierta?.que === 'resolver' && elegido && <Resolver arreglo={elegido} lugar={lugarDe(elegido)} conGastos={conGastos} gasto={gastoDeArreglo(gastos, elegido)} crear={crear} cambiar={cambiar} onCerrar={() => setAbierta(null)} />}
    </div>
  )
}

/** No es de una unidad en particular. Se elige: dónde fue no se corrige después. */
const TODO = 'todo'

function Editar({ negocio, arreglo: a, copia, enGastos, onCerrar, onGuardar }: { negocio: NegocioAlquiler; arreglo?: Arreglo; /** Uno que se rompió de nuevo: de ahí salen el qué, el dónde y quién. */ copia?: Arreglo; enGastos?: Registro<'gasto'>; onCerrar: () => void; onGuardar: (n: Extract<NuevoRegistro, { tipo: 'arreglo' }>, a?: Arreglo) => Promise<string | null> }) {
  const unidades = unidadesDe(negocio)
  const [titulo, setTitulo] = useState((a ?? copia)?.datos.titulo ?? '')
  const [detalle, setDetalle] = useState(a?.datos.detalle ?? '')
  const [recursoId, setRecursoId] = useState(a || copia ? (a ?? copia)?.recursoId ?? TODO : unidades.length === 1 ? unidades[0].id : unidades.length ? '' : TODO)
  const [quien, setQuien] = useState((a ?? copia)?.datos.quien ?? '')
  const [costo, setCosto] = useState(a?.datos.costo ?? 0)
  const [fecha, setFecha] = useState<string>(a?.fecha ?? HOY)
  const resuelto = a?.datos.resueltoEl
  return (
    <Ventana titulo={a ? 'Cambiar los datos' : '¿Qué se rompió?'} boton="Guardar" onCerrar={onCerrar}
      bloqueado={!titulo.trim() ? 'Escribí qué pasa.' : !recursoId ? 'Elegí dónde es.' : !fecha || fecha > HOY ? 'Revisá qué día te avisaron.' : resuelto && fecha > resuelto ? `Lo resolviste el ${fechaTxt(resuelto)}: te tuvieron que avisar antes.` : null}
      onGuardar={() => onGuardar({ tipo: 'arreglo', estado: 'pendiente', recursoId: recursoId === TODO ? undefined : recursoId || undefined, fecha, datos: { ...a?.datos, titulo: titulo.trim(), detalle: detalle.trim() || undefined, quien: quien.trim() || undefined, costo: costo || undefined } }, a)}>
      {/* Si el gasto no dice de qué arreglo es, el título es lo que los une: no se cambia. */}
      <Campo label="Qué pasa" value={titulo} onChange={setTitulo} maxLength={120} placeholder="Pierde el calefón" readOnly={!!enGastos && !enGastos.datos.arregloId} ayuda={enGastos ? `Ya está anotado en Gastos por ${pesos(enGastos.datos.monto)}. Si cambió el costo, corregilo también ahí.` : undefined} />
      {/* Dónde es no se cambia después: la API no mueve un registro de lugar. */}
      {!a && unidades.length > 1 && <Botones titulo="¿Dónde?" valor={recursoId} onChange={setRecursoId} opciones={[...unidades.map(u => ({ id: u.id, label: u.nombre })), { id: TODO, label: 'En todo el lugar' }]} />}
      <details open={!!a}><summary style={{ minHeight: 48, display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 600, color: 'var(--color-text)', cursor: 'pointer' }}>Quién lo arregla, costo y detalle</summary><div className="aln">
      <Area label="Detalle (si querés)" value={detalle} onChange={setDetalle} maxLength={1000} />
      <div className="rv-dos">
        <Campo label="Qué día te avisaron" type="date" value={fecha} max={HOY} onChange={setFecha} />
        <Campo label="Quién lo arregla" value={quien} onChange={setQuien} maxLength={120} placeholder="Gasista Sosa 3757 55-0100" ayuda="Con el teléfono, lo llamás desde acá." />
        <CampoNumero label="Costo" plata valor={costo} onValor={setCosto} ayuda="En 0 si no lo sabés." />
      </div>
      </div></details>
    </Ventana>
  )
}

function Resolver({ arreglo: a, lugar, conGastos, gasto, crear, cambiar, onCerrar }: { arreglo: Arreglo; lugar: string; conGastos: boolean; gasto?: Registro<'gasto'>; onCerrar: () => void } & Pick<PropsModulo, 'crear' | 'cambiar'>) {
  const [costo, setCosto] = useState(a.datos.costo ?? 0)
  const [fecha, setFecha] = useState<string>(HOY)
  const [anotar, setAnotar] = useState(true)
  // Si el gasto quedó y falló la marca, reintentar no lo anota otra vez.
  const [gastoHecho, setGastoHecho] = useState(false)
  const yaEsta = gastoHecho || !!gasto
  const guardar = async () => {
    const conGasto = conGastos && anotar && costo > 0 && !yaEsta
    if (conGasto) {
      const motivo = await crear(gastoNuevo(a, costo, fecha))
      if (motivo !== null) return `No se anotó el gasto: ${motivo}`
      setGastoHecho(true)
    }
    const motivo = await cambiar(a, { estado: 'resuelto', datos: { ...a.datos, costo: costo || undefined, resueltoEl: fecha } }, conGasto ? 'Resuelto y anotado en Gastos' : 'Arreglo resuelto')
    return motivo !== null && (conGasto || gastoHecho) ? `El gasto ya quedó anotado. Falta marcarlo como resuelto: ${motivo}` : motivo
  }
  return (
    <Ventana titulo="Quedó arreglado" bajada={`${a.datos.titulo} · ${lugar}`} boton={conGastos && anotar && costo > 0 && !yaEsta ? 'Guardar y anotar el gasto' : 'Guardar'} ancho={480} onCerrar={onCerrar} onGuardar={guardar}
      bloqueado={!fecha || fecha > HOY || (a.fecha && fecha < a.fecha) ? 'Revisá qué día se resolvió: no puede ser antes de que te avisaran ni después de hoy.' : null}>
      <div className="rv-dos">
        <CampoNumero label="¿Cuánto salió?" plata valor={costo} onValor={setCosto} ayuda="Si no te costó nada, dejalo en 0." />
        <Campo label="¿Qué día?" type="date" value={fecha} min={a.fecha} max={HOY} onChange={setFecha} />
      </div>
      {conGastos && costo > 0 && (yaEsta ? <p className="rv-ayuda" style={{ margin: 0 }}>Ya está anotado en Gastos{gasto ? ` por ${pesos(gasto.datos.monto)}. Si el costo cambió, corregilo ahí` : ''}. No se anota otra vez.</p>
        : <label className="alct-check"><input type="checkbox" checked={anotar} onChange={e => setAnotar(e.target.checked)} /> Anotar {pesos(costo)} también en Gastos</label>)}
    </Ventana>
  )
}
