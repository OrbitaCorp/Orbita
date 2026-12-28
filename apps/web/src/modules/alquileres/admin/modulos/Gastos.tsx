// Lo que sale cada mes y cuánto queda. Un gasto es de una unidad o general del
// negocio. "Queda" es lo cobrado del mes menos esos gastos, y la pantalla dice
// con qué se hace la cuenta: no es un balance.
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { fechaCorta, mesTxt, moverMes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Modal } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, fechaDeReserva, pagadoDe, palabrasDe, unidadesDe, type NegocioAlquiler, type Reserva } from '../../datos'
import { seEsconde } from '../../datos/modulos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonFinal, Facil } from '../facil'
import { Llavero } from '../LlaveDibujo'
import { siglaDeUnidad } from '../llaves'
import { BotonConfirmar } from '../piezas'
import { CSS_RESUMEN, Opciones, Parte, Titular } from '../resumen'
import { Botones, type PropsModulo } from './comunes'

type Gasto = Registro<'gasto'>
export const CATEGORIAS = ['Limpieza', 'Mantenimiento', 'Servicios', 'Expensas', 'Impuestos', 'Insumos', 'Sueldos', 'Comisiones']
const OTRA = '__otra'
/** El panel trae unos seis meses para atrás: más allá, la cuenta saldría incompleta. */
export const MESES_ATRAS = 5
const MESES_ADELANTE = 3

export interface FilaDeUnidad { id: string; nombre: string; ingresos: number; gastos: number; queda: number }
export interface ResumenDelMes {
  ingresos: number
  gastos: number
  queda: number
  lista: Gasto[]
  categorias: { nombre: string; monto: number }[]
  /** Cada unidad, aunque no tenga movimiento; los generales al final, y lo de unidades que ya no están, si hay. */
  filas: FilaDeUnidad[]
  /** Cobrado de Airbnb en otra moneda: no se suma. */
  otrasMonedas: { moneda: string; monto: number }[]
}

/** Los rubros por mes cobran por contrato; los demás, por reserva. */
export const cobraPorContrato = (n: Pick<NegocioAlquiler, 'rubro'>) => seEsconde(n.rubro, 'reservas')

/** La cuenta de un mes (AAAA-MM). */
export function resumenDelMes(n: NegocioAlquiler, reservas: Reserva[], registros: Registro[], mes: string): ResumenDelMes {
  const delMes = (f: ISO | undefined) => !!f && f.slice(0, 7) === mes
  const cobrado: { unidadId: string; monto: number }[] = []
  const monedas = new Map<string, number>()
  // También en lo que se alquila por noche: una cabaña puede estar alquilada por mes.
  for (const c of deTipo(registros, 'contrato')) for (const p of c.datos.pagos) if (delMes(p.fecha)) cobrado.push({ unidadId: c.recursoId ?? '', monto: p.monto })
  if (!cobraPorContrato(n)) {
    for (const r of reservas) if (r.estado !== 'cancelada' && delMes(fechaDeReserva(r))) cobrado.push({ unidadId: r.unidadId, monto: pagadoDe(r) })
    for (const x of n.ingresosExternos ?? []) {
      // Cero o menos es una devolución: no se cuenta, igual que en Estadísticas.
      if (!delMes(x.entrada) || x.neto <= 0) continue
      if (x.moneda === 'ARS') cobrado.push({ unidadId: x.unidadId, monto: x.neto })
      else monedas.set(x.moneda, (monedas.get(x.moneda) ?? 0) + x.neto)
    }
  }
  const lista = deTipo(registros, 'gasto').filter(g => delMes(g.fecha)).sort((a, b) => b.fecha!.localeCompare(a.fecha!) || b.creado.localeCompare(a.creado))
  const suma = (xs: { monto: number }[]) => xs.reduce((s, x) => s + x.monto, 0)
  const fila = (id: string, nombre: string, ing: { monto: number }[], gas: Gasto[]): FilaDeUnidad => { const ingresos = suma(ing), gastos = suma(gas.map(g => g.datos)); return { id, nombre, ingresos, gastos, queda: ingresos - gastos } }
  const unidades = unidadesDe(n)
  const hay = new Set(unidades.map(u => u.id))
  const filas = unidades.map(u => fila(u.id, u.nombre, cobrado.filter(c => c.unidadId === u.id), lista.filter(g => g.recursoId === u.id)))
  const generales = fila('', 'Generales', [], lista.filter(g => !g.recursoId))
  if (generales.gastos) filas.push(generales)
  const deOtras = fila('otras', 'De lo que ya no alquilás', cobrado.filter(c => !hay.has(c.unidadId)), lista.filter(g => g.recursoId && !hay.has(g.recursoId)))
  if (deOtras.ingresos || deOtras.gastos) filas.push(deOtras)
  const porCategoria = new Map<string, number>()
  for (const g of lista) porCategoria.set(g.datos.categoria || 'Sin categoría', (porCategoria.get(g.datos.categoria || 'Sin categoría') ?? 0) + g.datos.monto)
  const ingresos = suma(cobrado), gastos = suma(lista.map(g => g.datos))
  return {
    ingresos, gastos, queda: ingresos - gastos, lista, filas,
    categorias: [...porCategoria].map(([nombre, monto]) => ({ nombre, monto })).sort((a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre)),
    otrasMonedas: [...monedas].map(([moneda, monto]) => ({ moneda, monto })),
  }
}

/** Las sugeridas y las que el dueño ya escribió, sin repetir. */
export const categoriasDe = (registros: Registro[]) =>
  [...new Set([...CATEGORIAS, ...deTipo(registros, 'gasto').map(g => g.datos.categoria.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b))])]

const plata = (n: number) => (n < 0 ? `−${pesos(-n)}` : pesos(n))

const CSS = `
  /* El frasco: lo que entró es el frasco lleno; lo que gastaste ya no está. */
  .gas { max-width: 900px; }
  .gas-frasco { display: grid; grid-template-columns: 128px minmax(0, 1fr); align-items: center; gap: 20px; margin-bottom: 18px; }
  .gas-frasco svg { width: 100%; display: block; }
  .gas-vidrio { fill: color-mix(in srgb, #9FD0FF 26%, var(--color-bg)); stroke: #12275A; stroke-width: 4; } .dark .gas-vidrio, .dark .gas-tapa { stroke: #9FD0FF; }
  .gas-tapa { fill: #12275A; } .dark .gas-tapa { fill: #1D3570; }
  .gas-plata { fill: #35B07D; transition: y 500ms cubic-bezier(0.22, 1, 0.36, 1); } @media (prefers-reduced-motion: reduce) { .gas-plata { transition: none; } }
  .gas-frasco dl { margin: 0; display: grid; gap: 12px; } .gas-frasco dt { font-size: 15px; color: var(--color-body); } .gas-frasco dd { margin: 0; font-size: 25px; line-height: 1.1; font-weight: 700; letter-spacing: -0.03em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .gas-mes { display: flex; align-items: center; justify-content: space-between; gap: 8px; max-width: 420px; margin: 12px 0 16px; } .gas-mes b { font-size: 17px; color: var(--color-text); } .gas-mes .rv-btn { width: 48px; min-height: 48px; padding: 0; border-radius: 14px; }
  .gas-cuenta { margin-top: 24px; font-size: 14.5px; line-height: 1.45; } .gas-cuenta summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 600; color: var(--color-text); font-size: 15px; }
`
/** Cuánto queda del frasco, de 0 a 1. Con más gastos que cobros, vacío. */
export const nivel = (ingresos: number, queda: number) => (ingresos <= 0 ? 0 : Math.max(0, Math.min(1, queda / ingresos)))
function Frasco({ lleno }: { lleno: number }) {
  const alto = 116, y = 40 + alto * (1 - lleno)
  return <svg viewBox="0 0 128 170" aria-hidden><defs><clipPath id="gas-forma"><path d="M30 36H98C108 44 116 52 116 66V144C116 154 110 160 100 160H28C18 160 12 154 12 144V66C12 52 20 44 30 36Z" /></clipPath></defs><path d="M30 36H98C108 44 116 52 116 66V144C116 154 110 160 100 160H28C18 160 12 154 12 144V66C12 52 20 44 30 36Z" className="gas-vidrio" /><rect x="10" y={y} width="108" height="130" className="gas-plata" clipPath="url(#gas-forma)" /><rect x="24" y="10" width="80" height="24" rx="7" className="gas-tapa" /></svg>
}

export default function Gastos({ negocio, reservas, registros, modulo, crear, cambiar, borrar }: PropsModulo) {
  const palabras = palabrasDe(negocio)
  const unidades = unidadesDe(negocio)
  const esteMes = `${HOY.slice(0, 7)}-01`
  const [primero, setPrimero] = useState<ISO>(esteMes)
  const [ver, setVer] = useState('todos')
  const [editando, setEditando] = useState<Gasto | 'nuevo' | null>(null)
  const mes = primero.slice(0, 7)
  const r = resumenDelMes(negocio, reservas, registros, mes)
  const minimo = moverMes(esteMes, -MESES_ATRAS), maximo = moverMes(esteMes, MESES_ADELANTE)
  const contratos = cobraPorContrato(negocio)
  const nombreDe = (g: Gasto) => (!g.recursoId ? 'General' : unidades.find(u => u.id === g.recursoId)?.nombre ?? `${capital(palabras.unidad)} que ya no está`)
  const lista = r.lista.filter(g => ver === 'todos' || (ver === 'generales' ? !g.recursoId : g.recursoId === ver))
  const deAirbnb = (negocio.ingresosExternos ?? []).length > 0
  const conPorMes = !contratos && deTipo(registros, 'contrato').length > 0
  const cuentaTxt = contratos
    ? 'Lo cobrado son los pagos de contratos con fecha de este mes. No incluye los depósitos.'
    : `Lo cobrado es lo que ya pagaron las reservas de este mes, según ${negocio.tipo === 'estadia' ? 'el día de entrada' : 'el día de la reserva'}, aunque hayan pagado antes${conPorMes ? ', más los pagos de lo alquilado por mes con fecha de este mes' : ''}${deAirbnb ? ', más lo importado de Airbnb en pesos, ya sin su comisión' : ''}. No cuenta las canceladas, los depósitos ni lo que se cobra aparte del alquiler.`
  const filtros = [{ id: 'todos', label: 'Todos' }, { id: 'generales', label: 'Generales' }, ...unidades.map(u => ({ id: u.id, label: u.nombre }))].filter(f => f.id === 'todos' || f.id === ver || r.lista.some(g => (f.id === 'generales' ? !g.recursoId : g.recursoId === f.id)))
  const mayorFila = Math.max(1, ...r.filas.map(f => Math.abs(f.queda)))

  return (
    <div className="rv-pagina res gas"><style>{CSS_RESUMEN + CSS}</style>
      <Titular><span className="rv-sr">{modulo.label}: </span>{r.ingresos === 0 && r.gastos === 0 ? 'Todavía no hay movimiento' : r.queda < 0 ? `Gastaste ${pesos(-r.queda)} más de lo que entró` : `Te ${mes === HOY.slice(0, 7) ? 'quedan' : 'quedaron'} ${pesos(r.queda)}`}</Titular>
      <div className="gas-mes" role="group" aria-label="Mes">
        <button type="button" className="rv-btn" onClick={() => setPrimero(moverMes(primero, -1))} disabled={primero <= minimo} aria-label="Mes anterior"><ChevronLeft size={20} aria-hidden /></button>
        <b aria-live="polite">{capital(mesTxt(primero))}</b>
        <button type="button" className="rv-btn" onClick={() => setPrimero(moverMes(primero, 1))} disabled={primero >= maximo} aria-label="Mes siguiente"><ChevronRight size={20} aria-hidden /></button>
      </div>
      <div className="gas-frasco"><Frasco lleno={nivel(r.ingresos, r.queda)} /><dl><div><dt>Entraron</dt><dd>{pesos(r.ingresos)}</dd></div><div><dt>Gastaste</dt><dd>{pesos(r.gastos)}</dd></div></dl></div>
      <button type="button" className="rv-btn rv-btn--primario res-grande" onClick={() => setEditando('nuevo')}><Plus size={20} aria-hidden /> Anotar un gasto</button>

      <div className="res-dos">
        <section>
          <h2>Cuánto deja cada {palabras.unidad}</h2>
          <ul className="res-lista">{r.filas.map(f => { const i = unidades.findIndex(u => u.id === f.id); return <Parte key={f.id} dibujo={i >= 0 ? <Llavero i={i} sigla={siglaDeUnidad(f.nombre)} size={38} /> : <span style={{ width: 38 }} />} nombre={f.nombre} valor={plata(f.queda)} parte={Math.abs(f.queda) / mayorFila} tinta={f.queda < 0 ? '#D92D20' : '#35B07D'} detalle={f.id === '' ? 'De todo el negocio' : f.gastos > 0 ? `Entraron ${pesos(f.ingresos)}, gastaste ${pesos(f.gastos)}` : undefined} /> })}</ul>
        </section>
        {r.categorias.length > 0 && <section>
          <h2>En qué se fue</h2>
          <ul className="res-lista">{r.categorias.map(c => <Parte key={c.nombre} nombre={c.nombre} valor={pesos(c.monto)} parte={c.monto / Math.max(1, r.categorias[0].monto)} />)}</ul>
        </section>}
      </div>

      {r.lista.length > 0 && <>
        <h2>{cuenta(r.lista.length, 'gasto', 'gastos')} en {mesTxt(primero)}</h2>
        {filtros.length > 2 && <Opciones label="Ver" valor={ver} onChange={setVer} opciones={filtros} />}
        <ul className="res-lista">{lista.map(g => <li key={g.id}><button type="button" className="ing-debe" onClick={() => setEditando(g)} aria-label={`Editar ${g.datos.concepto}, ${pesos(g.datos.monto)}`}><span><b>{g.datos.concepto}</b><small>{fechaCorta(g.fecha!)}, {nombreDe(g).toLowerCase() === 'general' ? 'general' : nombreDe(g)}. {g.datos.categoria || 'Sin categoría'}</small></span><strong>{pesos(g.datos.monto)}</strong></button></li>)}</ul>
      </>}
      <details className="gas-cuenta"><summary>Cómo se hace la cuenta</summary>{cuentaTxt} Un gasto cuenta en el mes de su fecha.{r.otrasMonedas.length > 0 && ` Aparte, sin sumar: ${r.otrasMonedas.map(o => `${o.moneda} ${o.monto.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`).join(' y ')} de Airbnb.`} Se pueden ver los últimos seis meses.</details>
      {editando && <FormGasto gasto={editando === 'nuevo' ? null : editando} negocio={negocio} categorias={categoriasDe(registros)} fechaInicial={mes === HOY.slice(0, 7) ? HOY : primero} desde={minimo} hasta={sumarDias(moverMes(maximo, 1), -1)}
        crear={crear} cambiar={cambiar} borrar={borrar} onCerrar={() => setEditando(null)} onGuardado={f => { setPrimero(`${f.slice(0, 7)}-01`); setVer('todos'); setEditando(null) }} />}
    </div>
  )
}

function FormGasto({ gasto, negocio, categorias, fechaInicial, desde, hasta, crear, cambiar, borrar, onCerrar, onGuardado }: Pick<PropsModulo, 'negocio' | 'crear' | 'cambiar' | 'borrar'> & {
  gasto: Gasto | null; categorias: string[]; fechaInicial: ISO; desde: ISO; hasta: ISO; onCerrar: () => void; onGuardado: (fecha: ISO) => void
}) {
  const palabras = palabrasDe(negocio)
  const unidades = unidadesDe(negocio)
  const [concepto, setConcepto] = useState(gasto?.datos.concepto ?? '')
  const [monto, setMonto] = useState(gasto?.datos.monto ?? 0)
  const [categoria, setCategoria] = useState(gasto?.datos.categoria ?? categorias[0])
  const [otra, setOtra] = useState('')
  const [fecha, setFecha] = useState(gasto?.fecha ?? fechaInicial)
  const [recursoId, setRecursoId] = useState(gasto?.recursoId ?? '')
  // Si al pasar un gasto a otra unidad se creó el nuevo y no se pudo borrar el viejo: no se vuelve a crear.
  const [copiado, setCopiado] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (guardando) return
    const cat = (categoria === OTRA ? otra : categoria).trim()
    if (!concepto.trim()) { setError('Escribí en qué se gastó.'); return }
    if (monto <= 0) { setError('Escribí cuánto fue.'); return }
    if (!cat) { setError('Escribí el nombre de la categoría.'); return }
    if (!(fecha >= desde && fecha <= hasta)) { setError(`Elegí una fecha entre el ${fechaCorta(desde)} y el ${fechaCorta(hasta)}.`); return }
    const datos: DatosDe['gasto'] = { ...gasto?.datos, concepto: concepto.trim(), categoria: cat, monto }
    const nuevo = { tipo: 'gasto' as const, fecha, datos, ...(recursoId ? { recursoId } : {}) }
    setError(''); setGuardando(true)
    let motivo: string | null
    if (!gasto) motivo = await crear(nuevo, 'Gasto anotado')
    else if (recursoId === (gasto.recursoId ?? '')) motivo = await cambiar(gasto, { fecha, datos }, 'Gasto guardado')
    else {
      // De qué unidad es no se cambia en un registro: se anota de nuevo y se borra el anterior.
      motivo = copiado ? null : await crear(nuevo)
      if (motivo === null) {
        setCopiado(true)
        const alBorrar = await borrar(gasto, 'Gasto guardado')
        if (alBorrar !== null) motivo = `El gasto ya quedó anotado con el cambio, pero no se pudo borrar el anterior: ${alBorrar} Tocá Guardar para borrarlo.`
      }
    }
    if (motivo === null) { onGuardado(fecha); return }
    setGuardando(false); setError(motivo)
  }
  const opciones = [...(gasto && gasto.datos.categoria && !categorias.includes(gasto.datos.categoria) ? [gasto.datos.categoria] : []), ...categorias].map(c => ({ id: c, label: c }))
  const perdida = recursoId && !unidades.some(u => u.id === recursoId) ? [{ id: recursoId, label: `${capital(palabras.unidad)} que ya no está` }] : []
  return (
    <Modal titulo={gasto ? 'Cambiar el gasto' : 'Anotar un gasto'} ancho={500} onCerrar={onCerrar} onEnviar={() => void guardar()} pie={<BotonFinal disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : monto > 0 && !gasto ? `Anotar ${pesos(monto)}` : 'Guardar'}</BotonFinal>}>
      {/* Con el nuevo ya anotado, lo único que falta es borrar el viejo: cambiar algo acá no se guardaría. */}
      <fieldset disabled={copiado} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <Facil>
          <CampoNumero label="¿Cuánto fue?" plata valor={monto} onValor={setMonto} />
          <Campo label="¿En qué?" value={concepto} onChange={setConcepto} maxLength={120} placeholder="Luz de octubre, arreglo de la bomba…" />
          <Botones titulo="¿De qué tipo?" valor={categoria} onChange={setCategoria} opciones={[...opciones, { id: OTRA, label: 'Otro' }]} />
          {categoria === OTRA && <Campo label="¿Cómo se llama?" value={otra} onChange={setOtra} maxLength={40} />}
          <Botones titulo={`¿Es de una ${palabras.unidad} o de todo?`.replace('una', palabras.genero === 'm' ? 'un' : 'una')} valor={recursoId} onChange={setRecursoId} opciones={[{ id: '', label: 'De todo' }, ...unidades.map(u => ({ id: u.id, label: u.nombre })), ...perdida]} />
          <Campo label="¿Qué día?" type="date" value={fecha} onChange={setFecha} min={desde} max={hasta} />
          {gasto && <div><BotonConfirmar pregunta="¿Borrarlo?" si="Sí, borrar" onConfirmar={() => { void borrar(gasto, 'Gasto borrado'); onCerrar() }}><Trash2 size={16} aria-hidden /> Borrar este gasto</BotonConfirmar></div>}
        </Facil>
      </fieldset>
      {error && <p role="alert" className="rv-error" style={{ margin: '12px 0 0' }}>{error}</p>}
    </Modal>
  )
}
