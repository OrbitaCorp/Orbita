import { useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Campo, Chip, Encabezado, FilaSwitch, Modal, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { pesos } from '../datos/plata'
import { aplicarPromos, cuandoVale, estadoDe, terminosDe, type EstadoPromo, type Promo } from '../datos/promos'
import { buscar, buscarCodigo, indexar } from '../datos/ticket'
import type { Base, Producto } from '../datos/tipos'
import { usePos } from './usePos'

const ESTADOS: Record<EstadoPromo, { texto: string; tono: 'ok' | 'gris' | 'aviso' }> = {
  activa: { texto: 'Activa', tono: 'ok' }, pausada: { texto: 'Pausada', tono: 'gris' }, por_empezar: { texto: 'Por empezar', tono: 'aviso' },
  terminada: { texto: 'Terminó', tono: 'gris' }, otro_dia: { texto: 'Hoy no', tono: 'gris' },
}
const DIAS = [[1, 'Lun', 'Lunes'], [2, 'Mar', 'Martes'], [3, 'Mié', 'Miércoles'], [4, 'Jue', 'Jueves'], [5, 'Vie', 'Viernes'], [6, 'Sáb', 'Sábado'], [0, 'Dom', 'Domingo']] as const
const nombreDe = (p: Producto) => [p.nombre, p.detalle].filter(Boolean).join(' ')

/** En qué vale, en pocas palabras: "Gaseosa cola", "Bebidas y Snacks", "5 productos". */
export function enQue(base: Base, p: Pick<Promo, 'variantes' | 'categorias'>): string {
  const nombres = [...base.categorias.filter(c => p.categorias.includes(c.id)).map(c => c.nombre), ...base.productos.filter(x => p.variantes.includes(x.id)).map(nombreDe)]
  return !nombres.length ? 'Lo que tenía ya no está' : nombres.length === 1 ? nombres[0] : nombres.length === 2 ? nombres.join(' y ') : p.variantes.length ? `${nombres.length} productos` : `${nombres.length} categorías`
}

export default function Promociones() {
  const { base } = usePos()
  const [abierta, setAbierta] = useState<Promo | 'nueva' | null>(null)
  const promos = base.promos ?? []
  // Primero las que están andando.
  const orden: EstadoPromo[] = ['activa', 'otro_dia', 'por_empezar', 'pausada', 'terminada']
  const lista = promos.map(p => ({ p, estado: estadoDe(p) })).sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado))
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Promociones" bajada="La caja las aplica sola al sumar los productos." acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierta('nueva')}><Plus size={16} aria-hidden /> Promoción nueva</button>} />
      {!lista.length ? <Vacio titulo="Todavía no hay promociones" texto={base.productos.length ? 'Armá un 2x1, un 3x2 o la segunda unidad a mitad de precio.' : 'Primero cargá los productos que van a entrar.'} /> : (
        <section className="rv-card rv-card--pad">
          <div className="rv-lista">
            {lista.map(({ p, estado }) => (
              <button key={p.id} type="button" className="pos-fila" onClick={() => setAbierta(p)}>
                <b>{p.nombre}</b><small>{[terminosDe(p), enQue(base, p), cuandoVale(p)].filter(Boolean).join(' · ')}</small>
                <span className="pos-der"><Chip tono={ESTADOS[estado].tono}>{ESTADOS[estado].texto}</Chip></span>
              </button>
            ))}
          </div>
        </section>
      )}
      {abierta && <FormPromo key={abierta === 'nueva' ? 'nueva' : abierta.id} promo={abierta === 'nueva' ? undefined : abierta} onCerrar={() => setAbierta(null)} />}
    </div>
  )
}

export function FormPromo({ promo, onCerrar }: { promo?: Promo; onCerrar: () => void }) {
  const { base, motor, avisar } = usePos()
  const [tipo, setTipo] = useState<'cantidad' | 'segunda'>(promo && promo.descuento < 100 ? 'segunda' : 'cantidad')
  const [lleva, setLleva] = useState(String(promo?.lleva ?? 2))
  const [paga, setPaga] = useState(String(promo?.paga ?? 1))
  const [descuento, setDescuento] = useState(String(promo && promo.descuento < 100 ? promo.descuento : 50))
  const [por, setPor] = useState<'productos' | 'categorias'>(promo && !promo.variantes.length ? 'categorias' : 'productos')
  // Solo lo que sigue cargado: lo que se borró no se puede ver ni sacar.
  const [variantes, setVariantes] = useState(() => base.productos.filter(p => promo?.variantes.includes(p.id)).map(p => p.id))
  const [categorias, setCategorias] = useState(() => base.categorias.filter(c => promo?.categorias.includes(c.id)).map(c => c.id))
  const [combina, setCombina] = useState(promo?.combina ?? false)
  const [conFechas, setConFechas] = useState(!!promo && (!!promo.desde || !!promo.hasta || promo.dias.length > 0))
  const [desde, setDesde] = useState(promo?.desde ?? '')
  const [hasta, setHasta] = useState(promo?.hasta ?? '')
  const [dias, setDias] = useState<number[]>(promo?.dias ?? [])
  const [nombre, setNombre] = useState(promo?.nombre ?? '')
  const [activa, setActiva] = useState(promo?.activa ?? true)
  const [error, setError] = useState<{ cantidad?: string; descuento?: string; que?: string; fechas?: string; general?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const [borrar, setBorrar] = useState(false)

  const conProductos = base.categorias.filter(c => base.productos.some(p => p.categoriaId === c.id) || categorias.includes(c.id))
  const segunda = tipo === 'segunda'
  const armada: Omit<Promo, 'id'> = {
    nombre: '', lleva: segunda ? 2 : Number(lleva), paga: segunda ? 1 : Number(paga), descuento: segunda ? Number(descuento) : 100,
    variantes: por === 'productos' ? variantes : [], categorias: por === 'categorias' ? categorias : [],
    combina: combina && (por === 'categorias' || variantes.length > 1),
    desde: (conFechas && desde) || null, hasta: (conFechas && hasta) || null, dias: conFechas && dias.length < 7 ? dias : [], activa,
  }
  const elegidos = armada.variantes.length + armada.categorias.length
  const cantidadBien = armada.lleva >= 2 && armada.lleva <= 50 && armada.paga >= 1 && armada.paga < armada.lleva
  const descuentoBien = armada.descuento >= 1 && armada.descuento <= 100
  const solo = `${terminosDe(armada)}${elegidos ? ` en ${enQue(base, armada)}` : ''}`.slice(0, 60)

  // El ejemplo sale de la misma cuenta que hace la caja, con el primer producto elegido.
  const ejemplo = cantidadBien && descuentoBien ? base.productos.find(p => p.precio > 0 && (armada.variantes.includes(p.id) || (p.categoriaId !== null && armada.categorias.includes(p.categoriaId)))) : undefined
  const ahorra = ejemplo ? aplicarPromos([{ varianteId: ejemplo.id, cantidad: armada.lleva, precio: ejemplo.precio }], [{ ...armada, id: '' }], () => ejemplo.categoriaId).porRenglon[0] : 0

  const guardar = async () => {
    if (guardando) return
    const mal = {
      ...(!cantidadBien && { cantidad: 'Tiene que pagar menos de las que lleva. Por ejemplo, lleva 3 y paga 2.' }), ...(!descuentoBien && { descuento: 'Poné un número de 1 a 100.' }),
      ...(!elegidos && { que: por === 'productos' ? 'Elegí al menos un producto.' : 'Elegí al menos una categoría.' }),
      ...(armada.desde && armada.hasta && armada.hasta < armada.desde && { fechas: 'Termina antes de empezar.' }),
    }
    if (Object.keys(mal).length) { setError(mal); return }
    setGuardando(true)
    setError({})
    const datos = { ...armada, nombre: nombre.trim() || solo }
    try {
      if (promo) await posApi.cambiarPromo(promo.id, datos)
      else await posApi.crearPromo(datos)
      await motor.refrescar()
      avisar('Promoción guardada', datos.nombre)
      onCerrar()
    } catch (e) { setError({ general: (e as Error).message }); setGuardando(false) }
  }
  const eliminar = async () => {
    setGuardando(true)
    try { await posApi.borrarPromo(promo!.id); await motor.refrescar(); avisar('Promoción borrada', promo!.nombre); onCerrar() } catch (e) { setError({ general: (e as Error).message }); setGuardando(false); setBorrar(false) }
  }
  const numero = (f: (v: string) => void) => (v: string) => { f(v.replace(/\D/g, '')); setError({}) }
  const alternar = <T,>(lista: T[], x: T) => (lista.includes(x) ? lista.filter(y => y !== x) : [...lista, x])
  return (
    <>
      <Modal titulo={promo ? 'Editar promoción' : 'Promoción nueva'} onCerrar={onCerrar} onEnviar={() => void guardar()} ancho={560} pie={<>
        {promo && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>}
        <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </>}>
        <div className="pos-pila">
          <Segmentado label="Tipo de promoción" valor={tipo} onChange={t => { setTipo(t); setError({}) }} lleno opciones={[{ id: 'cantidad', label: '2x1, 3x2…' }, { id: 'segunda', label: 'Segunda unidad' }]} />
          {segunda
            ? <Campo label="Descuento en la segunda (%)" value={descuento} onChange={numero(setDescuento)} error={error.descuento} inputMode="numeric" maxLength={3} autoComplete="off" />
            : <div>
              <div className="pos-dos">
                <Campo label="Lleva" value={lleva} onChange={numero(setLleva)} inputMode="numeric" maxLength={2} autoComplete="off" />
                <Campo label="Paga" value={paga} onChange={numero(setPaga)} inputMode="numeric" maxLength={2} autoComplete="off" />
              </div>
              {error.cantidad && <span className="rv-error" role="alert">{error.cantidad}</span>}
            </div>}
          <div className="rv-campo">
            <span className="pos-rotulo">En qué vale</span>
            {conProductos.length > 0 && <Segmentado label="En qué vale" valor={por} onChange={p => { setPor(p); setError({}) }} lleno opciones={[{ id: 'productos', label: 'Productos' }, { id: 'categorias', label: 'Categorías enteras' }]} />}
            {por === 'productos'
              ? <ElegirProductos elegidos={variantes} onCambio={v => { setVariantes(v); setError({}) }} />
              : <div className="pos-rubros" role="group" aria-label="Categorías" style={{ marginTop: 8 }}>
                {conProductos.map(c => <button key={c.id} type="button" className="rv-chip" aria-pressed={categorias.includes(c.id)} onClick={() => { setCategorias(l => alternar(l, c.id)); setError({}) }}>{c.nombre}</button>)}
              </div>}
            {error.que && <span className="rv-error" role="alert">{error.que}</span>}
          </div>
          {(por === 'categorias' ? categorias.length > 0 : variantes.length > 1) &&
            <FilaSwitch titulo="Se pueden mezclar" ayuda={combina ? 'Uno de cada uno cuenta. El descuento va en el más barato.' : 'Tiene que llevar varios del mismo.'} on={combina} onChange={setCombina} />}
          <FilaSwitch titulo="Solo algunos días" ayuda={conFechas ? undefined : 'Ahora vale siempre.'} on={conFechas} onChange={setConFechas} />
          {conFechas && <>
            <div>
              <div className="pos-dos">
                <Campo label="Desde (opcional)" type="date" value={desde} onChange={v => { setDesde(v); setError({}) }} />
                <Campo label="Hasta (opcional)" type="date" value={hasta} onChange={v => { setHasta(v); setError({}) }} min={desde || undefined} />
              </div>
              {error.fechas && <span className="rv-error" role="alert">{error.fechas}</span>}
            </div>
            <div className="rv-campo"><span className="pos-rotulo">Qué días {dias.length ? '' : '(ninguno marcado es todos)'}</span>
              <div className="pos-rubros" role="group" aria-label="Días de la semana">
                {DIAS.map(([d, corto, largo]) => <button key={d} type="button" className="rv-chip" aria-label={largo} aria-pressed={dias.includes(d)} onClick={() => setDias(l => alternar(l, d))}>{corto}</button>)}
              </div>
            </div>
          </>}
          <Campo label="Nombre en el ticket (opcional)" value={nombre} onChange={setNombre} placeholder={solo} maxLength={60} autoComplete="off" />
          {promo && <FilaSwitch titulo="Activa" ayuda={activa ? undefined : 'Pausada: la caja no la aplica.'} on={activa} onChange={setActiva} />}
          {ejemplo && ahorra > 0 && (
            <p className="rv-bajada" role="status" style={{ margin: 0 }}>Con {armada.lleva} de {nombreDe(ejemplo)} se cobran <b className="pos-n">{pesos(ejemplo.precio * armada.lleva - ahorra)}</b> en lugar de {pesos(ejemplo.precio * armada.lleva)}.</p>
          )}
          {error.general && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error.general}</p>}
        </div>
      </Modal>
      {borrar && (
        <Modal titulo={`¿Borrar ${promo!.nombre}?`} encima onCerrar={() => setBorrar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setBorrar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void eliminar()}>Borrar promoción</button>
        </>}><p className="rv-bajada" style={{ margin: 0 }}>Deja de aplicarse. Las ventas que ya se hicieron quedan como están. Si es por un tiempo, podés pausarla.</p></Modal>
      )}
    </>
  )
}

/** Buscar (o leer con el lector) y tocar para sumar. Los elegidos quedan arriba, para sacarlos con un toque. */
function ElegirProductos({ elegidos, onCambio }: { elegidos: string[]; onCambio: (v: string[]) => void }) {
  const { base } = usePos()
  const [q, setQ] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const indice = indexar(base.productos, new Map(base.categorias.map(c => [c.id, c.nombre])))
  const hallados = q.trim() ? buscar(indice, q, 40).filter(p => !elegidos.includes(p.id)).slice(0, 8) : []
  const sumar = (p: Producto) => { if (!elegidos.includes(p.id)) onCambio([...elegidos, p.id]); setQ(''); campo.current?.focus() }
  return (
    <div className="pos-elegir">
      {elegidos.length > 0 && (
        <ul aria-label="Elegidos">
          {base.productos.filter(p => elegidos.includes(p.id)).map(p => <li key={p.id}><span>{nombreDe(p)}</span><button type="button" aria-label={`Sacar ${nombreDe(p)}`} onClick={() => onCambio(elegidos.filter(x => x !== p.id))}><X size={15} /></button></li>)}
        </ul>
      )}
      <input ref={campo} className="rv-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar o leer un código" aria-label="Buscar un producto para la promoción" autoComplete="off" maxLength={80}
        onKeyDown={e => {
          if (e.key !== 'Enter') return
          e.preventDefault() // el lector termina con Enter: no tiene que guardar el formulario
          const p = buscarCodigo(indice, q) ?? hallados[0]
          if (p) sumar(p)
        }} />
      {hallados.length > 0 && <div className="rv-lista">{hallados.map(p => <button key={p.id} type="button" className="pos-fila" onClick={() => sumar(p)}><b>{nombreDe(p)}</b><span className="pos-der pos-n">{pesos(p.precio)}</span></button>)}</div>}
      {q.trim() && !hallados.length && <p className="rv-bajada" style={{ margin: 0 }}>{buscar(indice, q, 1).length ? 'Ya está elegido.' : 'Nada coincide.'}</p>}
    </div>
  )
}
