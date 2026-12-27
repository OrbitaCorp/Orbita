// Lo que sale cada mes y cuánto queda. Un gasto es de una unidad o general del
// negocio. "Queda" es lo cobrado del mes menos esos gastos, y la pantalla dice
// con qué se hace la cuenta: no es un balance.
import { useState } from 'react'
import { ChevronLeft, ChevronRight, HandCoins, Pencil, PiggyBank, Plus, TrendingDown } from 'lucide-react'
import { fechaCorta, mesTxt, moverMes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Encabezado, Kpi, Modal, Nota, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, fechaDeReserva, pagadoDe, palabrasDe, unidadesDe, type NegocioAlquiler, type Reserva } from '../../datos'
import { seEsconde } from '../../datos/modulos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import type { PropsModulo } from './comunes'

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
  if (cobraPorContrato(n)) {
    for (const c of deTipo(registros, 'contrato')) for (const p of c.datos.pagos) if (delMes(p.fecha)) cobrado.push({ unidadId: c.recursoId ?? '', monto: p.monto })
  } else {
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
  .alga-mes { display: inline-flex; align-items: center; gap: 6px; }
  .alga-mes b { min-width: 132px; text-align: center; font-size: 14px; font-weight: 600; color: var(--color-text); }
  .alga-fila { display: flex; align-items: center; gap: 8px 14px; padding: 12px 0; flex-wrap: wrap; }
  .alga-fila > .rv-item-cuerpo { flex: 1 1 180px; }
  .alga-fila .rv-item-titulo { white-space: normal; overflow-wrap: anywhere; }
  .alga-monto { font-size: 14px; font-weight: 600; color: var(--color-text); }
  .alga-monto[data-menos='true'] { color: var(--chip-error-fg); }
  .alga-cat { padding: 10px 0; }
  .alga-cat > div { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; color: var(--color-text); overflow-wrap: anywhere; }
  .alga-cat i { display: block; height: 6px; margin-top: 6px; border-radius: 3px; background: var(--color-surface-alt); overflow: hidden; }
  .alga-cat i > i { height: 100%; margin: 0; background: var(--color-primary); }
`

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
  const cuentaTxt = contratos
    ? 'Lo cobrado son los pagos de contratos con fecha de este mes. No incluye los depósitos.'
    : `Lo cobrado es lo que ya pagaron las reservas de este mes, según ${negocio.tipo === 'estadia' ? 'el día de entrada' : 'el día de la reserva'}, aunque hayan pagado antes${deAirbnb ? ', más lo importado de Airbnb en pesos, ya sin su comisión' : ''}. No cuenta las canceladas, los depósitos ni lo que se cobra aparte del alquiler.`

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para}
        acciones={<>
          <div className="alga-mes" role="group" aria-label="Mes">
            <button type="button" className="rv-btn rv-btn--icono" onClick={() => setPrimero(moverMes(primero, -1))} disabled={primero <= minimo} aria-label="Mes anterior"><ChevronLeft size={16} aria-hidden /></button>
            <b aria-live="polite">{capital(mesTxt(primero))}</b>
            <button type="button" className="rv-btn rv-btn--icono" onClick={() => setPrimero(moverMes(primero, 1))} disabled={primero >= maximo} aria-label="Mes siguiente"><ChevronRight size={16} aria-hidden /></button>
          </div>
          <button type="button" className="rv-btn rv-btn--primario" onClick={() => setEditando('nuevo')}><Plus size={16} aria-hidden /> Agregar gasto</button>
        </>} />
      <div className="rv-pila">
        <div className="rv-kpis rv-kpis--3">
          <Kpi i={0} label="Cobrado" Icon={HandCoins} tono="ok" valor={pesos(r.ingresos)} nota={mes === HOY.slice(0, 7) ? 'hasta ahora' : undefined} />
          <Kpi i={1} label="Gastos" Icon={TrendingDown} tono="aviso" valor={pesos(r.gastos)} nota={cuenta(r.lista.length, 'gasto anotado', 'gastos anotados')} />
          <Kpi i={2} label="Queda" Icon={PiggyBank} tono={r.queda < 0 ? 'error' : 'primario'} valor={plata(r.queda)} nota="cobrado menos gastos" />
        </div>
        <Nota tono="info"><b>Cómo se hace la cuenta.</b> {cuentaTxt} Un gasto cuenta en el mes de su fecha.{r.otrasMonedas.length > 0 && ` Aparte, sin sumar: ${r.otrasMonedas.map(o => `${o.moneda} ${o.monto.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`).join(' y ')} de Airbnb.`}{primero <= minimo && ' Acá se ven los últimos seis meses.'}</Nota>
        <div className="rv-grid rv-grid--2" style={{ alignItems: 'start' }}>
          <section className="rv-card rv-card--pad" aria-label={`Cuánto deja cada ${palabras.unidad}`}>
            <h2 className="rv-h2" style={{ marginBottom: 4 }}>Cuánto deja cada {palabras.unidad}</h2>
            <div className="rv-lista">{r.filas.map(f => (
              <div key={f.id} className="alga-fila">
                <div className="rv-item-cuerpo"><span className="rv-item-titulo">{f.nombre}</span><span className="rv-item-sub">{f.id === '' ? 'Gastos de todo el negocio' : `Cobrado ${pesos(f.ingresos)} · gastos ${pesos(f.gastos)}`}</span></div>
                <span className="rv-num alga-monto" data-menos={f.queda < 0}>{plata(f.queda)}</span>
              </div>
            ))}</div>
          </section>
          <section className="rv-card rv-card--pad" aria-label="En qué se fue">
            <h2 className="rv-h2" style={{ marginBottom: 4 }}>En qué se fue</h2>
            {r.categorias.length ? <div className="rv-lista">{r.categorias.map(c => (
              <div key={c.nombre} className="alga-cat"><div><span>{c.nombre}</span><span className="rv-num">{pesos(c.monto)}</span></div><i aria-hidden><i style={{ width: `${Math.max(2, Math.round((c.monto / Math.max(1, r.gastos)) * 100))}%` }} /></i></div>
            ))}</div> : <p className="rv-ayuda" style={{ margin: 0 }}>Sin gastos este mes.</p>}
          </section>
        </div>
        <section className="rv-card rv-card--pad" aria-label="Gastos del mes">
          <div className="ala-cab-lista"><h2 className="rv-h2">Gastos de {mesTxt(primero)}</h2>
            {r.lista.length > 0 && <Selector label="Ver" valor={ver} onChange={setVer} opciones={[{ id: 'todos', label: 'Todos' }, { id: 'generales', label: 'Generales' }, ...unidades.map(u => ({ id: u.id, label: u.nombre }))]} />}
          </div>
          {lista.length ? <div className="rv-lista">{lista.map(g => (
            <div key={g.id} className="alga-fila">
              <div className="rv-item-cuerpo"><span className="rv-item-titulo">{g.datos.concepto}</span><span className="rv-item-sub">{fechaCorta(g.fecha!)} · {g.datos.categoria || 'Sin categoría'} · {nombreDe(g)}</span></div>
              <span className="rv-num alga-monto">{pesos(g.datos.monto)}</span>
              <button type="button" className="rv-btn rv-btn--sm" onClick={() => setEditando(g)} aria-label={`Editar ${g.datos.concepto}`}><Pencil size={14} aria-hidden /> Editar</button>
              <BotonConfirmar pregunta="¿Borrarlo?" si="Sí, borrar" onConfirmar={() => void borrar(g, 'Gasto borrado')}>Borrar</BotonConfirmar>
            </div>
          ))}</div> : <Vacio titulo={r.lista.length ? 'Nada con ese filtro' : 'Todavía no anotaste gastos este mes'} texto={r.lista.length ? undefined : 'Anotá la luz, la limpieza o un arreglo para ver cuánto te queda.'} />}
        </section>
      </div>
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
    <Modal titulo={gasto ? 'Editar gasto' : 'Agregar gasto'} ancho={480} onCerrar={onCerrar} onEnviar={() => void guardar()}
      pie={<><button type="button" className="rv-btn" onClick={onCerrar}>Volver</button><button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button></>}>
      {/* Con el nuevo ya anotado, lo único que falta es borrar el viejo: cambiar algo acá no se guardaría. */}
      <fieldset disabled={copiado} className="rv-pila" style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <Campo label="En qué" value={concepto} onChange={setConcepto} maxLength={120} placeholder="Luz de octubre, arreglo de la bomba…" />
        <div className="rv-dos"><CampoNumero label="Cuánto" plata valor={monto} onValor={setMonto} /><Campo label="Fecha" type="date" value={fecha} onChange={setFecha} min={desde} max={hasta} /></div>
        <div className="rv-dos">
          <Selector label="Categoría" valor={categoria} onChange={setCategoria} opciones={[...opciones, { id: OTRA, label: 'Otra…' }]} />
          <Selector label="De qué es" valor={recursoId} onChange={setRecursoId} opciones={[{ id: '', label: 'General del negocio' }, ...unidades.map(u => ({ id: u.id, label: u.nombre })), ...perdida]} />
        </div>
        {categoria === OTRA && <Campo label="Nombre de la categoría" value={otra} onChange={setOtra} maxLength={40} />}
      </fieldset>
      {error && <p role="alert" className="rv-error" style={{ margin: '12px 0 0' }}>{error}</p>}
    </Modal>
  )
}
