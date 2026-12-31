import { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import { Barras, Campo, Chip, Nota, Seccion, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type CierreDeCaja, type Reporte, type ReporteDeStock } from '../datos/api'
import { armarExcel, bajar, type Hoja } from '../datos/excel'
import { hojaDeCajas, hojasDeStock, hojasDeVentas } from '../datos/hojas'
import { stockEnTexto } from '../datos/medida'
import { nombreMedio, pesos, sumar } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import { diaDeHoy } from '../datos/promos'
import { nombreCaja } from './Caja'
import { cuando } from './Mercaderia'
import { Filtro, Partes, Tabla } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { Cifras, Encabezado } from './Cabeza'

type Periodo = 'hoy' | 'semana' | 'mes' | 'otro'
const PERIODOS: { id: Periodo; label: string }[] = [{ id: 'hoy', label: 'Hoy' }, { id: 'semana', label: '7 días' }, { id: 'mes', label: 'Este mes' }, { id: 'otro', label: 'Elegir fechas' }]
export function fechasDe(p: Exclude<Periodo, 'otro'>, ahora = new Date()): { desde: string; hasta: string } {
  const hasta = diaDeHoy(ahora).fecha
  if (p === 'hoy') return { desde: hasta, hasta }
  if (p === 'mes') return { desde: `${hasta.slice(0, 8)}01`, hasta }
  const d = new Date(ahora)
  d.setDate(d.getDate() - 6)
  return { desde: diaDeHoy(d).fecha, hasta }
}
/** Los días del período, también los que no vendieron. Si son más de un mes, se juntan por mes. */
export function barrasDe(r: Pick<Reporte, 'desde' | 'hasta' | 'dias'>): { rotulo: string; valor: number }[] {
  const total = new Map(r.dias.map(d => [d.dia, d.total]))
  const dias: string[] = []
  for (let d = new Date(`${r.desde}T00:00:00Z`); d.toISOString().slice(0, 10) <= r.hasta && dias.length < 400; d.setUTCDate(d.getUTCDate() + 1)) dias.push(d.toISOString().slice(0, 10))
  if (dias.length <= 31) return dias.map(d => ({ rotulo: String(Number(d.slice(8))), valor: total.get(d) ?? 0 }))
  const meses = new Map<string, number>()
  for (const d of dias) meses.set(d.slice(0, 7), (meses.get(d.slice(0, 7)) ?? 0) + (total.get(d) ?? 0))
  return [...meses].map(([m, valor]) => ({ rotulo: new Date(`${m}-15T12:00:00Z`).toLocaleDateString('es-AR', { month: 'short' }), valor }))
}

const TOPE = 12
type Ver = 'resumen' | 'productos' | 'clientes' | 'proveedores' | 'cajas' | 'stock'
const VER: { id: Ver; label: string }[] = [{ id: 'resumen', label: 'Resumen' }, { id: 'productos', label: 'Productos' }, { id: 'clientes', label: 'Clientes' }, { id: 'proveedores', label: 'Proveedores' }, { id: 'cajas', label: 'Cajas' }, { id: 'stock', label: 'Stock' }]

export default function Reportes() {
  const [periodo, setPeriodo] = useState<Periodo>('semana')
  const [rango, setRango] = useState(() => fechasDe('semana'))
  const { desde, hasta } = periodo === 'otro' ? rango : fechasDe(periodo)
  const { base } = usePos()
  const lugares = (base.sucursales?.length ?? 0) > 1 ? base.sucursales! : []
  const [ver, setVer] = useState<Ver>('resumen')
  const [elegida, setLugar] = useState('')
  const lugar = lugares.some(s => s.id === elegida) ? elegida : ''
  const [hueco, setHueco] = useState<HTMLElement | null>(null)
  const mal = !desde || !hasta ? 'Elegí las dos fechas.' : desde > hasta ? 'La primera fecha tiene que ser anterior a la segunda.' : null
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Reportes" bajada="Cuánto se vendió y cuánto te quedó." acciones={<span ref={setHueco} />} />
      <div className="rv-pila">
        <div className="pos-periodo">
        <Segmentado label="Período" valor={periodo} onChange={setPeriodo} opciones={PERIODOS} />
        {periodo === 'otro' && <>
          <Campo label="Desde" type="date" value={rango.desde} onChange={d => setRango(r => ({ ...r, desde: d }))} max={diaDeHoy().fecha} />
          <Campo label="Hasta" type="date" value={rango.hasta} onChange={h => setRango(r => ({ ...r, hasta: h }))} max={diaDeHoy().fecha} />
        </>}
        {lugares.length > 0 && <Selector label="Sucursal" valor={lugar} onChange={setLugar} opciones={[{ id: '', label: 'Todas' }, ...lugares.map(s => ({ id: s.id, label: s.nombre }))]} />}
        </div>
        <Filtro label="Qué ver" valor={ver} onCambio={setVer} opciones={VER} />
        {mal ? <Nota tono="aviso">{mal}</Nota> : <Arriba value={hueco}><Resultado key={`${desde}:${hasta}:${lugar}:${ver === 'cajas' || ver === 'stock' ? ver : ''}`} desde={desde} hasta={hasta} lugar={lugar} ver={ver} /></Arriba>}
      </div>
    </div>
  )
}

type Traido = { ver: 'cajas'; r: CierreDeCaja[] } | { ver: 'stock'; r: ReporteDeStock } | { ver: 'ventas'; r: Reporte }
async function traer(ver: Ver, desde: string, hasta: string, lugar: string): Promise<Traido> {
  if (ver === 'cajas') return { ver, r: await posApi.reporteDeCajas(desde, hasta, lugar) }
  if (ver === 'stock') return { ver, r: await posApi.reporteDeStock(desde, hasta, lugar) }
  return { ver: 'ventas', r: await posApi.reporte(desde, hasta, lugar) }
}

function Resultado({ desde, hasta, lugar, ver }: { desde: string; hasta: string; lugar: string; ver: Ver }) {
  const { datos: d, error, recargar } = useTraer(() => traer(ver, desde, hasta, lugar))
  if (error && !d) return <Vacio titulo="No pudimos armar el reporte" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} />
  if (!d) return <Cargando texto={ver === 'stock' ? 'Sumando el stock…' : ver === 'cajas' ? 'Buscando las cajas…' : 'Sumando las ventas…'} forma="pagina" />
  if (d.ver === 'cajas') return <VistaCajas cajas={d.r} />
  if (d.ver === 'stock') return <VistaStock r={d.r} />
  return ver === 'productos' ? <VistaProductos r={d.r} /> : ver === 'clientes' ? <VistaClientes r={d.r} /> : ver === 'proveedores' ? <VistaProveedores r={d.r} /> : <VistaReporte r={d.r} porSucursal={!!lugar} />
}

/** El lugar al lado del título: el botón va ahí, pero lo arma quien ya tiene los números. */
const Arriba = createContext<HTMLElement | null>(null)
function BajarExcel({ hojas, nombre }: { hojas: () => Hoja[]; nombre: string }) {
  const { avisar } = usePos()
  const [armando, setArmando] = useState(false)
  const ir = async () => {
    setArmando(true)
    try { bajar(await armarExcel(hojas()), `${nombre}.xlsx`) } catch { avisar('No se pudo armar la planilla', 'Probá de nuevo.', 'error') }
    setArmando(false)
  }
  const hueco = useContext(Arriba)
  const boton = <button type="button" className="rv-btn" disabled={armando} onClick={() => void ir()}>{armando ? 'Armando la planilla…' : 'Bajar en Excel'}</button>
  return hueco ? createPortal(boton, hueco) : <div>{boton}</div>
}
const deVentas = (r: Reporte) => <BajarExcel hojas={() => hojasDeVentas(r, loQueQueda(r))} nombre={`reporte-${r.desde}-a-${r.hasta}`} />

/** Lo que queda del período: la ganancia de lo vendido, menos lo que se perdió y lo que se gastó. */
export const loQueQueda = (r: Pick<Reporte, 'ganancia' | 'merma' | 'gastos'>): number | null => (r.ganancia === null ? null : sumar(r.ganancia, -r.merma, -r.gastos))

/** Con `tope`, solo los primeros: el resto está en la solapa Productos. */
function ListaDeProductos({ r, tope }: { r: Reporte; tope?: number }) {
  const [cuantos, setCuantos] = useState(tope ?? TOPE)
  const filas = r.productos.slice(0, cuantos).map((p, i) => ({ ...p, i }))
  return (
    <section className="pos-caja-lista">
      <h2 className="rv-h3 pos-barra">Lo que más se vendió</h2>
      <Tabla label="Lo que más se vendió" filas={filas} clave={p => `${p.i}`} bajo={p => (p.unidad ? stockEnTexto(p.cantidad, p.unidad) : `${p.cantidad} u.`)} columnas={[
        { titulo: 'Producto', de: p => <><b>{nombreCompleto(p)}</b>{(p.categoria || p.marca) && <small className="pos-solo-ancha">{[p.categoria, p.marca].filter(Boolean).join(' · ')}</small>}</> },
        { titulo: 'Cantidad', de: p => (p.unidad ? stockEnTexto(p.cantidad, p.unidad) : p.cantidad), der: true },
        { titulo: 'Ganaste', de: p => (p.ganancia === null ? '—' : pesos(p.ganancia)), der: true },
        { titulo: 'Vendido', de: p => <b>{pesos(p.total)}</b>, der: true, movil: 'lado' },
      ]} />
      {!tope && r.productos.length > cuantos && <div className="pos-barra"><button type="button" className="rv-btn rv-btn--ancho" onClick={() => setCuantos(c => c + 100)}>Ver más</button></div>}
    </section>
  )
}

const listaDe = (titulo: string, l: { nombre: string; total: number; nota?: string }[]) => l.length > 0 && <Seccion titulo={titulo}><Partes partes={l} formato={pesos} /></Seccion>
const ventas = (n: number) => `${n} ${n === 1 ? 'venta' : 'ventas'}`

export function VistaProductos({ r }: { r: Reporte }) {
  if (!r.productos.length) return <Vacio titulo="Sin ventas en esas fechas" texto="Probá con un período más largo." />
  return (
    <>
      {deVentas(r)}
      <div className="pos-dos-cols">
        <ListaDeProductos r={r} />
        <div className="rv-pila">
          {listaDe('Por categoría', r.categorias)}
          {r.marcas.length > 0 ? listaDe('Por marca', r.marcas) : <Seccion titulo="Por marca"><p className="rv-bajada" style={{ margin: 0 }}>Cargale la marca a tus productos y acá vas a ver cuál se vende más.</p></Seccion>}
        </div>
      </div>
    </>
  )
}

export function VistaClientes({ r }: { r: Reporte }) {
  if (!r.clientes.length) return <Vacio titulo="Ninguna venta tuvo cliente" texto="Al vender, elegí el cliente arriba de la venta. Acá vas a ver quiénes compran más." />
  return (
    <>
      {deVentas(r)}
      <section className="pos-caja-lista">
        <h2 className="rv-h3 pos-barra">Quiénes compraron más</h2>
        <Tabla label="Quiénes compraron más" filas={r.clientes} clave={c => c.id} bajo={c => [ventas(c.ventas), c.fiado > 0 && `${pesos(c.fiado)} fiado`].filter(Boolean).join(' · ')} columnas={[
          { titulo: 'Cliente', de: c => <b>{c.nombre}</b> },
          { titulo: 'Ventas', de: c => c.ventas, der: true },
          { titulo: 'Cada una', de: c => pesos(c.ventas ? c.total / c.ventas : 0), der: true },
          { titulo: 'De eso, fiado', de: c => (c.fiado > 0 ? pesos(c.fiado) : '—'), der: true },
          { titulo: 'Compró', de: c => <b>{pesos(c.total)}</b>, der: true, movil: 'lado' },
        ]} />
      </section>
    </>
  )
}

export function VistaProveedores({ r }: { r: Reporte }) {
  if (!r.proveedores.length) return <Vacio titulo="Sin compras en esas fechas" texto="Las que anotes en Compras aparecen acá, por proveedor." />
  return (
    <>
      {deVentas(r)}
      <section className="pos-caja-lista">
        <h2 className="rv-h3 pos-barra">A quién le compraste</h2>
        <Tabla label="A quién le compraste" filas={r.proveedores} clave={p => p.nombre} bajo={p => `${p.compras} ${p.compras === 1 ? 'compra' : 'compras'}`} columnas={[
          { titulo: 'Proveedor', de: p => <b>{p.nombre}</b> },
          { titulo: 'Compras', de: p => p.compras, der: true },
          { titulo: 'Falta pagar', de: p => (p.debe > 0 ? <Chip tono="aviso">{pesos(p.debe)}</Chip> : 'Pagado'), der: true, movil: 'lado2' },
          { titulo: 'Total', de: p => <b>{pesos(p.total)}</b>, der: true, movil: 'lado' },
        ]} />
      </section>
    </>
  )
}

export function VistaCajas({ cajas }: { cajas: CierreDeCaja[] }) {
  if (!cajas.length) return <Vacio titulo="No se cerró ninguna caja en esas fechas" texto="Probá con un período más largo." />
  const diferencias = cajas.map(c => c.diferencia ?? 0)
  const [faltan, sobran] = [sumar(...diferencias.map(d => Math.min(0, d))), sumar(...diferencias.map(d => Math.max(0, d)))]
  const lugares = new Set(cajas.map(c => c.sucursal)).size > 1
  return (
    <>
      <BajarExcel hojas={() => [hojaDeCajas(cajas)]} nombre="cajas" />
      <Cifras de={[
        { valor: cajas.length, que: cajas.length === 1 ? 'caja cerrada' : 'cajas cerradas' },
        { valor: pesos(-faltan), que: faltan < 0 ? 'faltaron, sumando los cierres' : 'no faltó nada', tono: faltan < 0 ? 'mal' : undefined },
        { valor: pesos(sobran), que: sobran > 0 ? 'sobraron, sumando los cierres' : 'no sobró nada', tono: sobran > 0 ? 'alerta' : undefined },
      ]} />
      <section className="pos-caja-lista">
        <Tabla label="Cajas" filas={cajas} clave={c => c.id} bajo={c => [cuando(c.abiertaEn), lugares && c.sucursal, c.quien].filter(Boolean).join(' · ')} columnas={[
          { titulo: 'Caja', de: c => <><b>{nombreCaja(c.puesto)}</b>{lugares && <small className="pos-solo-ancha">{c.sucursal}</small>}</> },
          { titulo: 'Abrió', de: c => cuando(c.abiertaEn) },
          { titulo: 'Cerró', de: c => (c.cerradaEn ? cuando(c.cerradaEn) : '—') },
          { titulo: 'Quién', de: c => c.quien ?? '—' },
          { titulo: 'Vendido', de: c => <b>{pesos(c.total)}</b>, der: true, movil: 'lado' },
          { titulo: 'Cómo cerró', de: c => (c.diferencia === null ? '—' : c.diferencia === 0 ? 'Justa' : <Chip tono={c.diferencia < 0 ? 'error' : 'aviso'}>{c.diferencia < 0 ? 'Faltan' : 'Sobran'} {pesos(Math.abs(c.diferencia))}</Chip>), der: true, movil: 'lado2' },
        ]} />
      </section>
    </>
  )
}

export function VistaStock({ r }: { r: ReporteDeStock }) {
  const [cuantos, setCuantos] = useState(TOPE)
  if (!r.productos) return <Vacio titulo="No hay stock cargado" texto="Prendé «Llevar el stock» en tus productos y acá vas a ver cuánto vale lo que tenés." />
  return (
    <>
      <BajarExcel hojas={() => hojasDeStock(r)} nombre="stock" />
      <Cifras de={[
        { valor: r.productos, que: r.productos === 1 ? 'producto con stock' : 'productos con stock' },
        { valor: pesos(r.costo), que: r.sinCosto ? `valen al costo, sin contar ${r.sinCosto} sin costo` : 'valen al costo' },
        { valor: pesos(r.venta), que: 'valen a los precios de hoy' },
      ]} />
      <div className="pos-dos-cols">
        {r.quietos.length ? (
          <section className="pos-caja-lista">
            <div className="pos-barra" style={{ display: 'grid', gap: 2 }}><h2 className="rv-h3" style={{ margin: 0 }}>Hay, y no se vendió en esas fechas</h2><span className="rv-muted" style={{ fontSize: 13.5 }}>Es plata quieta: podés ofrecerlo o dejar de comprarlo.</span></div>
            <Tabla label="Lo que no se vendió" filas={r.quietos.slice(0, cuantos)} clave={p => p.id} bajo={p => `Hay ${stockEnTexto(p.cantidad, p.unidad)}`} columnas={[
              { titulo: 'Producto', de: p => <><b>{nombreCompleto(p)}</b>{p.categoria && <small className="pos-solo-ancha">{p.categoria}</small>}</> },
              { titulo: 'Hay', de: p => stockEnTexto(p.cantidad, p.unidad), der: true },
              { titulo: 'Al costo', de: p => (p.costo === null ? '—' : pesos(p.costo)), der: true },
              { titulo: 'Vendido sería', de: p => <b>{pesos(p.venta)}</b>, der: true, movil: 'lado' },
            ]} />
            {r.quietos.length > cuantos && <div className="pos-barra"><button type="button" className="rv-btn rv-btn--ancho" onClick={() => setCuantos(c => c + 100)}>Ver más</button></div>}
          </section>
        ) : <Vacio titulo="Se vendió de todo" texto="No hay ningún producto quieto en esas fechas." />}
        {listaDe('Cuánto hay en cada categoría, al costo', r.categorias.map(c => ({ nombre: c.nombre, total: c.costo })))}
      </div>
    </>
  )
}

export function VistaReporte({ r, porSucursal }: { r: Reporte; porSucursal?: boolean }) {
  if (!r.ventas && !r.merma && !r.gastos) return <Vacio titulo="Sin ventas en esas fechas" texto="Probá con un período más largo." />
  const barras = barrasDe(r)
  const queda = loQueQueda(r)
  return (
    <>
      {deVentas(r)}
      <Cifras de={[
        { valor: pesos(r.total), que: `vendiste en ${ventas(r.ventas)}${r.devuelto > 0 ? `. ${pesos(r.devuelto)} volvieron en devoluciones y cambios` : ''}` },
        !!r.ventas && { valor: pesos(r.promedio), que: 'por venta, en promedio' },
        !porSucursal && { valor: pesos(r.gastos), que: r.gastos ? 'de gastos' : 'de gastos: nada anotado' },
        { valor: queda === null ? '—' : pesos(queda), que: queda === null ? 'Te queda: falta cargar costos' : porSucursal ? 'ganaste, antes de los gastos' : 'te queda, después de costos y gastos', tono: queda !== null && queda < 0 ? 'mal' : undefined },
      ]} />
      <div className="pos-dos-cols">
        <div className="rv-pila">
          {barras.length > 1 && r.total > 0 && <Seccion titulo="Cómo se fue vendiendo"><Barras datos={barras} formato={pesos} label="Vendido en cada día" /></Seccion>}
          {r.productos.length > 0 && <ListaDeProductos r={r} tope={8} />}
        </div>
        <div className="rv-pila">
          <Seccion titulo="La cuenta">
            {r.ganancia !== null && <dl className="pos-cuenta">
              <div><dt>Ganancia de lo vendido</dt><dd className="pos-n">{pesos(r.ganancia)}</dd></div>
              {r.merma > 0 && <div><dt>Merma, al costo</dt><dd className="pos-n">{pesos(-r.merma)}</dd></div>}
              {!porSucursal && <div><dt>Gastos</dt><dd className="pos-n">{pesos(-r.gastos)}</dd></div>}
              <div data-total><dt>{porSucursal ? 'Ganancia' : 'Te queda'}</dt><dd className="pos-n">{pesos(queda!)}</dd></div>
            </dl>}
            {r.sinCosto > 0 && <p className="rv-bajada" style={{ margin: r.ganancia === null ? 0 : '12px 0 0', fontSize: 13 }}>{r.ganancia === null ? 'Para ver la ganancia, cargá el costo de tus productos.' : `La ganancia no cuenta ${pesos(r.sinCosto)} de productos sin costo cargado.`}</p>}
            {porSucursal && <p className="rv-bajada" style={{ margin: '12px 0 0', fontSize: 13 }}>Los gastos son de todo el negocio: se ven con «Todas».</p>}
            {r.compras > 0 && <p className="rv-bajada" style={{ margin: '12px 0 0', fontSize: 13 }}>Además compraste mercadería por {pesos(r.compras)}. No se resta acá: cada producto descuenta su costo cuando se vende.</p>}
          </Seccion>
          {listaDe('En qué se gastó', r.porGasto)}
          {listaDe('Cómo pagaron', [...r.medios.map(m => ({ nombre: nombreMedio(m.metodo), total: m.monto })), ...(r.fiado > 0 ? [{ nombre: 'Fiado', total: r.fiado }] : [])])}
          {r.categorias.length > 1 && listaDe('Por categoría', r.categorias)}
          {r.vendedores.length > 1 && listaDe('Quién vendió', r.vendedores.map(v => ({ nombre: v.nombre, total: v.total, nota: ventas(v.ventas) })))}
          {r.sucursales.length > 1 && listaDe('Por sucursal', r.sucursales.map(s => ({ nombre: s.nombre, total: s.total, nota: ventas(s.ventas) })))}
        </div>
      </div>
    </>
  )
}
