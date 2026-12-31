import { useEffect, useRef, useState } from 'react'
import { MAX_IMAGEN_BYTES, MAX_IMAGEN_MB, esArchivoDeImagen, normalizarImagen, optimizarImagenParaScan } from '@/lib/heic'
import { Campo, Chip, FilaSwitch, Modal, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { posApi, type DatosProducto } from '../datos/api'
import { UNIDADES, alGramo, leerMilesimas, stockEnTexto, type Unidad } from '../datos/medida'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { categoriasDe, ejemploDe } from '../datos/subrubros'
import { nombreCompleto } from '../datos/producto'
import { buscar, indexar } from '../datos/ticket'
import type { Producto } from '../datos/tipos'
import { BajarProductos, CargaRapida, PlanillaDePrecios } from './DeUnaVez'
import { EtiquetasPrecio } from './EtiquetasPrecio'
import { ImportarProductos } from './ImportarProductos'
import { Importe } from './Importe'
import { CambiarPrecios } from './PrecioRapido'
import { AbrirBolsa, SumarTalles, combinar, listaDe } from './ProductoExtras'
import { EnCadaSucursal } from './Sucursales'
import { Barra, Buscador, Filtro, LISTA_Y_TARJETAS, Tabla, type Columna } from './Tabla'
import { CampoCodigo } from './Camara'
import { usePos } from './usePos'
import { Encabezado, Miniatura, useForma } from './Cabeza'

const POR_VEZ = 100
const CON_PLANILLA = [...LISTA_Y_TARJETAS, 'planilla'] as const
export const leFalta = (p: Producto) => p.stock !== null && p.stock <= p.stockMin

export default function Productos() {
  const { base, puede, tiene, estado, sucursal } = usePos()
  const edita = puede('productos')
  const [ventana, setVentana] = useState<'precios' | 'etiquetas' | 'bolsa' | 'importar' | 'bajar' | 'rapida' | null>(null)
  const [q, setQ] = useState('')
  // Todos, los que piden algo, o una categoría (`c:` y su id).
  const [ver, setVer] = useState('todos')
  const [marca, setMarca] = useState('')
  const [tope, setTope] = useState(POR_VEZ)
  const [abierto, setAbierto] = useState<Producto | 'nuevo' | null>(null)
  const [mirando, setMirando] = useState<Producto | null>(null)
  const categorias = new Map(base.categorias.map(c => [c.id, c.nombre]))
  const faltan = base.productos.filter(leFalta).length
  const todos = q.trim() ? buscar(indexar(base.productos, categorias), q, 500) : [...base.productos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const sinCosto = base.productos.filter(p => p.costo === null).length
  const lista = todos.filter(p => (!marca || p.marca === marca) && (ver === 'todos' || (ver === 'faltan' ? leFalta(p) : ver === 'sincosto' ? p.costo === null : p.categoriaId === ver.slice(2))))
  const conProductos = base.categorias.filter(c => base.productos.some(p => p.categoriaId === c.id))
  const marcas = marcasDe(base.productos)
  const conectada = estado.conexion === 'conectada'
  const formas = edita && conectada ? CON_PLANILLA : LISTA_Y_TARJETAS
  const forma = useForma(CON_PLANILLA)
  const columnas: [Columna<Producto>, ...Columna<Producto>[]] = [
    { titulo: 'Producto', de: p => <><b>{p.nombre}</b><small>{[p.detalle, p.marca, p.codigo].filter(Boolean).join(' · ') || 'Sin código'}</small></> },
    { titulo: 'Categoría', de: p => (p.categoriaId && categorias.get(p.categoriaId)) || '—' },
    ...(edita ? [{ titulo: 'Costo', de: (p: Producto) => (p.costo === null ? '—' : pesos(p.costo)), der: true }] : []),
    { titulo: 'Precio', de: p => <b>{pesos(p.precio)}{p.unidad && <span className="rv-muted">/{UNIDADES[p.unidad].corto}</span>}</b>, der: true, movil: 'lado' },
    { titulo: 'Stock', de: p => (p.stock === null ? '—' : p.stock <= 0 ? <Chip tono="error">{p.stock === 0 ? 'Sin stock' : stockEnTexto(p.stock, p.unidad)}</Chip> : leFalta(p) ? <Chip tono="aviso">Quedan {stockEnTexto(p.stock, p.unidad)}</Chip> : <><span className="pos-fuera-de-tabla">Quedan </span>{stockEnTexto(p.stock, p.unidad)}</>), der: true, movil: 'lado2' },
  ]
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Productos" acciones={edita && base.productos.length > 0 && <>
        <button type="button" className="rv-btn" disabled={!conectada} onClick={() => setVentana('importar')}>Importar Excel</button>
        <button type="button" className="rv-btn" onClick={() => setVentana('bajar')}>Bajar Excel</button>
        <button type="button" className="rv-btn" disabled={!conectada} onClick={() => setVentana('rapida')}>Carga rápida</button>
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierto('nuevo')}>Producto nuevo</button>
      </>} />
      {!base.productos.length ? <Vacio titulo="Todavía no hay productos" texto={edita ? 'Si tenés una lista en Excel, importala y listo. Si no, cargalos de a uno o varios seguidos: con el nombre y el precio alcanza.' : 'Los carga quien administra el negocio.'} accion={edita ? <span className="rv-fila">
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierto('nuevo')}>Producto nuevo</button>
        <button type="button" className="rv-btn" onClick={() => setVentana('rapida')}>Carga rápida</button>
        <button type="button" className="rv-btn" onClick={() => setVentana('importar')}>Importar Excel</button>
      </span> : undefined} /> : (
        <section className="pos-caja-lista">
          <Barra formas={formas}>
            <Buscador label="Buscar un producto" placeholder="Buscá por nombre o pasá el lector" valor={q} onCambio={v => { setQ(v); setTope(POR_VEZ) }} />
            {marcas.length > 1 && <select className="rv-select pos-cual" aria-label="Marca" value={marca} onChange={e => { setMarca(e.target.value); setTope(POR_VEZ) }}><option value="">Todas las marcas</option>{marcas.map(m => <option key={m} value={m}>{m}</option>)}</select>}
          </Barra>
          <div className="pos-barra">
            <Filtro label="Qué ver" valor={ver} onCambio={v => { setVer(v); setTope(POR_VEZ) }} opciones={[{ id: 'todos', label: 'Todos', cuantos: base.productos.length }, ...(faltan ? [{ id: 'faltan', label: 'Para reponer', cuantos: faltan }] : []), ...(edita && sinCosto ? [{ id: 'sincosto', label: 'Sin costo', cuantos: sinCosto }] : []), ...(conProductos.length > 1 ? conProductos.map(c => ({ id: `c:${c.id}`, label: c.nombre })) : [])]} />
          </div>
          {!lista.length ? <p className="pos-nada">{q.trim() ? `No está «${q.trim()}».` : 'No hay ninguno.'}</p>
            : forma === 'planilla' && formas === CON_PLANILLA ? <PlanillaDePrecios productos={lista.slice(0, tope)} />
              : <Tabla comoVer label="Productos" filas={lista.slice(0, tope)} clave={p => p.id} foto={p => ({ foto: p.foto, nombre: p.nombre })} onAbrir={edita ? setAbierto : sucursal ? setMirando : undefined} columnas={columnas} />}
          {lista.length > tope && <div className="pos-mas-filas"><button type="button" className="rv-btn" onClick={() => setTope(t => t + POR_VEZ)}>Ver más</button></div>}
          <div className="pos-enlaces pos-aparte">
            {edita && tiene('precios') && <button type="button" className="pos-enlace" onClick={() => setVentana('precios')}>Cambiar precios</button>}
            {edita && tiene('gondola') && <button type="button" className="pos-enlace" onClick={() => setVentana('etiquetas')}>Imprimir etiquetas</button>}
            {tiene('suelto') && base.productos.some(p => p.suelto) && <button type="button" className="pos-enlace" onClick={() => setVentana('bolsa')}>Abrir bolsa</button>}
          </div>
        </section>
      )}
      {abierto && <FormProducto key={abierto === 'nuevo' ? 'nuevo' : abierto.id} producto={abierto === 'nuevo' ? undefined : abierto} onCerrar={() => setAbierto(null)} onGuardado={() => setAbierto(null)} />}
      {mirando && <Modal lateral titulo={nombreCompleto(mirando)} bajada={pesos(mirando.precio)} onCerrar={() => setMirando(null)}><EnCadaSucursal producto={mirando} /></Modal>}
      {ventana === 'precios' && <CambiarPrecios onCerrar={() => setVentana(null)} />}
      {ventana === 'etiquetas' && <EtiquetasPrecio onCerrar={() => setVentana(null)} />}
      {ventana === 'importar' && <ImportarProductos onCerrar={() => setVentana(null)} />}
      {ventana === 'bajar' && <BajarProductos onCerrar={() => setVentana(null)} />}
      {ventana === 'rapida' && <CargaRapida onCerrar={() => setVentana(null)} />}
      {ventana === 'bolsa' && <AbrirBolsa onCerrar={() => setVentana(null)} />}
    </div>
  )
}

export const marcasDe = (productos: Producto[]): string[] => [...new Set(productos.flatMap(p => (p.marca ? [p.marca] : [])))].sort((a, b) => a.localeCompare(b, 'es'))

/** Una cantidad de stock escrita: entera, o con decimales si va por kilo o por metro. El menos sirve para sacar. */
export function leerStock(texto: string, unidad: Unidad | null): number | null {
  const t = texto.trim().replace(',', '.')
  if (!(unidad ? /^-?\d{1,6}(\.\d{0,3})?$/ : /^-?\d{1,6}$/).test(t)) return null
  return alGramo(Number(t))
}

/** La foto que se eligió o la que ya tenía. Se guarda con lo demás. */
function Foto({ foto, nombre, onElegir, onQuitar, ayuda }: { foto: string | null; nombre: string; onElegir: (f: File) => void; onQuitar: () => void; ayuda?: string }) {
  const elegir = useRef<HTMLInputElement>(null)
  return (
    <div className="pos-foto">
      <Miniatura foto={foto} nombre={nombre} grande />
      <div>
        <button type="button" className="pos-enlace" onClick={() => elegir.current?.click()}>{foto ? 'Cambiar la foto' : 'Sacar o elegir una foto'}</button>
        {foto && <button type="button" className="pos-enlace" onClick={onQuitar}>Quitarla</button>}
        {ayuda && <p className="rv-error" role="alert">{ayuda}</p>}
      </div>
      <input ref={elegir} type="file" hidden accept="image/*,.heic,.heif" aria-label="Foto del producto" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onElegir(f) }} />
    </div>
  )
}

/** Cargar o cambiar un producto. Lo usa también Vender cuando se lee un código que no está. */
export function FormProducto({ producto, codigo = '', onCerrar, onGuardado }: { producto?: Producto; codigo?: string; onCerrar: () => void; onGuardado: (p: Producto) => void }) {
  const { base, motor, avisar, tiene } = usePos()
  const rubros = base.negocio.subrubros
  // Las típicas de su rubro. Son sugerencias: una categoría existe recién cuando un producto la usa.
  const sugeridas = categoriasDe(rubros)
  const [nombre, setNombre] = useState(producto ? producto.nombre : '')
  const [precio, setPrecio] = useState(producto ? paraCampo(producto.precio) : '')
  const [costo, setCosto] = useState(producto?.costo != null ? paraCampo(producto.costo) : '')
  const [cod, setCod] = useState(producto?.codigo ?? codigo)
  const [categoria, setCategoria] = useState(base.categorias.find(c => c.id === producto?.categoriaId)?.nombre ?? '')
  const [marca, setMarca] = useState(producto?.marca ?? '')
  const [unidad, setUnidad] = useState<Unidad | null>(producto?.unidad ?? null)
  // Lo que ya usa sigue estando aunque después se apague la función.
  const unidades = ([['KG', 'peso'], ['M', 'medida']] as const).filter(([u, m]) => tiene(m) || producto?.unidad === u).map(([u]) => u)
  const [minimo, setMinimo] = useState(producto?.stockMin ? String(producto.stockMin).replace('.', ',') : '')
  const [cuenta, setCuenta] = useState(producto ? producto.stock !== null : false)
  const [modo, setModo] = useState<'sumar' | 'contar'>('sumar')
  const [cantidad, setCantidad] = useState('')
  // Lo de cada función. Si se apagó, lo que ya tenía cargado se sigue viendo para poder sacarlo.
  const [mayor, setMayor] = useState(producto?.mayor ? paraCampo(producto.mayor) : '')
  const [docena, setDocena] = useState(producto?.docena ? paraCampo(producto.docena) : '')
  const [bultoTrae, setBultoTrae] = useState(producto?.bulto ? String(producto.bulto.unidades) : '')
  const [bultoVale, setBultoVale] = useState(producto?.bulto ? paraCampo(producto.bulto.precio) : '')
  const [envase, setEnvase] = useState(producto?.envase ? paraCampo(producto.envase) : '')
  const [pideSerie, setPideSerie] = useState(producto?.pideSerie ?? false)
  const [sueltoId, setSueltoId] = useState(producto?.suelto?.id ?? '')
  const [sueltoTrae, setSueltoTrae] = useState(producto?.suelto ? String(producto.suelto.trae).replace('.', ',') : '')
  const [conTalles, setConTalles] = useState(false)
  const [talles, setTalles] = useState('')
  const [colores, setColores] = useState('')
  const [stocks, setStocks] = useState<Record<string, string>>({})
  const [todos, setTodos] = useState(true)
  const [sumando, setSumando] = useState(false)
  const hermanos = producto ? base.productos.filter(p => p.productoId === producto.productoId).length : 1
  const ve = {
    mayor: tiene('mayor') || !!producto?.mayor, docena: !unidad && (tiene('docena') || !!producto?.docena), bulto: !unidad && (tiene('bulto') || !!producto?.bulto),
    envase: !unidad && (tiene('envases') || !!producto?.envase), serie: !unidad && (tiene('serie') || !!producto?.pideSerie), suelto: !unidad && (tiene('suelto') || !!producto?.suelto),
  }
  const combinaciones = conTalles ? combinar(listaDe(talles), listaDe(colores)) : []
  const [error, setError] = useState<{ nombre?: string; precio?: string; costo?: string; stock?: string; extra?: string; general?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const [etiqueta, setEtiqueta] = useState(false)
  // Sin tocar, null: queda la que tiene.
  const [foto, setFoto] = useState<{ archivo: File; ver: string } | 'quitar' | null>(null)
  const [fotoMal, setFotoMal] = useState('')
  const aVer = foto === 'quitar' ? null : foto?.ver ?? producto?.foto ?? null
  useEffect(() => () => { if (foto && foto !== 'quitar') URL.revokeObjectURL(foto.ver) }, [foto])
  const elegirFoto = async (f: File) => {
    setFotoMal('')
    if (!esArchivoDeImagen(f)) { setFotoMal('Ese archivo no es una foto.'); return }
    try {
      // Las del celular pesan mucho y acá se ven chicas: se achican antes de subirlas.
      const lista = f.size > 2_000_000 ? await optimizarImagenParaScan(f) : await normalizarImagen(f)
      if (lista.size > MAX_IMAGEN_BYTES) { setFotoMal(`Pesa más de ${MAX_IMAGEN_MB} MB. Probá con otra.`); return }
      const archivo = lista instanceof File ? lista : new File([lista], 'foto.jpg', { type: lista.type })
      setFoto({ archivo, ver: URL.createObjectURL(archivo) })
    } catch { setFotoMal('No pudimos leer esa foto. Probá con otra.') }
  }

  const guardar = async () => {
    if (guardando) return
    const p = leerImporte(precio)
    const c = costo.trim() ? leerImporte(costo) : null
    const n = cantidad.trim() ? leerStock(cantidad, unidad) : null
    const min = minimo.trim() ? leerStock(minimo, unidad) : 0
    const stockMal = cuenta && !conTalles && ((cantidad.trim() !== '' && (n === null || (n < 0 && (modo === 'contar' || producto?.stock == null)))) || min === null || min < 0)
    const plata = (t: string) => (t.trim() ? leerImporte(t) : null)
    const extra = {
      mayor: plata(mayor), docena: unidad ? null : plata(docena), bultoUnidades: unidad ? null : Number(bultoTrae) || null, bultoPrecio: unidad ? null : plata(bultoVale), envase: unidad ? null : plata(envase),
      pideSerie: !unidad && pideSerie, sueltoId: (!unidad && sueltoId) || null, sueltoTrae: !unidad && sueltoId ? (leerMilesimas(sueltoTrae) ?? 0) / 1000 || null : null,
    }
    const extraMal = [mayor, ...(unidad ? [] : [docena, bultoVale, envase])].some(t => t.trim() && !leerImporte(t)) ? 'Uno de los importes no es válido.'
      : !extra.bultoUnidades !== !extra.bultoPrecio ? 'Para el bulto hacen falta las dos cosas: cuántas trae y cuánto vale.' : extra.bultoUnidades === 1 ? 'Un bulto trae al menos 2.'
        : extra.sueltoId && !extra.sueltoTrae ? 'Poné cuánto trae la bolsa.' : conTalles && !combinaciones.length ? 'Escribí los talles o los colores.' : null
    const mal = {
      ...(extraMal && { extra: extraMal }),
      ...(!nombre.trim() && { nombre: 'Poné el nombre.' }), ...(!p && { precio: 'Poné el precio.' }), ...(costo.trim() && c === null && { costo: 'No es un importe.' }),
      ...(stockMal && { stock: unidad ? 'Poné un número, como 2,5.' : 'Tiene que ser un número entero.' }),
    }
    if (Object.keys(mal).length) { setError(mal); return }
    setGuardando(true)
    setError({})
    const datos: DatosProducto = { nombre: nombre.trim(), precio: p!, costo: c, codigo: cod.trim() || null, categoria: categoria.trim() || null, marca: marca.trim() || null, unidad, stockMin: (cuenta && min) || 0, extra, ...(hermanos > 1 && { todos }) }
    try {
      let id = producto?.id
      if (!id) id = (await posApi.crearProducto({ ...datos, stock: cuenta ? n ?? 0 : null, ...(conTalles && { codigo: null, variantes: combinaciones.map(x => ({ ...x, stock: cuenta ? Number(stocks[`${x.talle}/${x.color}`]) || 0 : null })) }) })).id
      else {
        await posApi.cambiarProducto(id, datos)
        if (!cuenta && producto!.stock !== null) await posApi.ajustarStock(id, { accion: 'dejar' })
        else if (cuenta && producto!.stock === null) await posApi.ajustarStock(id, { accion: 'contar', cantidad: n ?? 0 })
        else if (cuenta && n !== null && !(modo === 'sumar' && n === 0)) await posApi.ajustarStock(id, { accion: modo, cantidad: n })
      }
      // El producto ya está guardado: si falla la foto se avisa, y se vuelve a elegir desde la ficha.
      if (foto) await (foto === 'quitar' ? posApi.quitarFoto(id) : posApi.ponerFoto(id, foto.archivo)).catch((e: Error) => avisar('La foto no se guardó', e.message, 'error'))
      await motor.refrescar()
      const quedo = motor.leer().base?.productos.find(x => x.id === id)
      avisar(producto ? 'Producto guardado' : 'Producto cargado', datos.nombre)
      if (quedo) onGuardado(quedo); else onCerrar()
    } catch (e) { setError({ general: (e as Error).message }); setGuardando(false) }
  }
  const eliminar = async () => {
    setGuardando(true)
    try { await posApi.borrarProducto(producto!.id); await motor.refrescar(); avisar('Producto borrado', producto!.nombre); onCerrar() } catch (e) { setError({ general: (e as Error).message }); setGuardando(false); setBorrar(false) }
  }
  const p = leerImporte(precio)
  const c = costo.trim() ? leerImporte(costo) : null
  return (
    <>
      <Modal lateral titulo={producto ? nombreCompleto(producto) : 'Producto nuevo'} onCerrar={onCerrar} onEnviar={() => void guardar()} ancho={500} pie={<>
        {producto && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>}
        <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </>}>
        <div className="pos-form">
          <div className="pos-entero"><Foto foto={aVer} nombre={nombre || 'Foto'} onElegir={f => void elegirFoto(f)} onQuitar={() => setFoto(producto?.foto ? 'quitar' : null)} ayuda={fotoMal} /></div>
          <div className="pos-entero"><Campo label="Nombre" value={nombre} onChange={setNombre} error={error.nombre} placeholder={ejemploDe(rubros)} maxLength={120} autoComplete="off" /></div>
          {unidades.length > 0 && <div className="rv-campo pos-entero"><span className="pos-rotulo">Se vende</span>
            <Segmentado label="Se vende" valor={unidad ?? 'U'} onChange={u => { setUnidad(u === 'U' ? null : u); setError({}) }} lleno opciones={[{ id: 'U', label: 'Por unidad' }, ...unidades.map(u => ({ id: u, label: u === 'KG' ? 'Por kilo' : 'Por metro' }))]} /></div>}
          <Importe grande={false} label={unidad ? `Precio del ${UNIDADES[unidad].nombre}` : 'Precio'} value={precio} onChange={setPrecio} error={error.precio} />
          <Importe grande={false} label="Costo (opcional)" value={costo} onChange={setCosto} error={error.costo} ayuda={p && c && p > 0 ? `Ganás ${pesos(p - c)} por ${unidad ? UNIDADES[unidad].nombre : 'unidad'}` : 'Solo lo ve quien administra'} />
          {!conTalles && (unidad === 'KG' && tiene('balanza')
            ? <Campo label="Número en la balanza" value={cod} onChange={setCod} ayuda="El que se marca para pesarlo. Si no se pesa ahí, su código." maxLength={64} autoComplete="off" />
            : <CampoCodigo value={cod} onChange={setCod} salvo={producto?.id} />)}
          <div className="rv-campo"><label htmlFor="pos-cat">Categoría</label><input id="pos-cat" className="rv-input" list="pos-categorias" value={categoria} onChange={e => setCategoria(e.target.value)} placeholder={sugeridas[0]} maxLength={60} autoComplete="off" /><datalist id="pos-categorias">{[...new Set([...base.categorias.map(x => x.nombre), ...sugeridas])].map(x => <option key={x} value={x} />)}</datalist></div>
          <div className="rv-campo"><label htmlFor="pos-marca">Marca (opcional)</label><input id="pos-marca" className="rv-input" list="pos-marcas" value={marca} onChange={e => setMarca(e.target.value)} maxLength={60} autoComplete="off" /><datalist id="pos-marcas">{marcasDe(base.productos).map(x => <option key={x} value={x} />)}</datalist></div>
          {hermanos > 1 && <div className="pos-entero"><FilaSwitch titulo="Cambiar el precio en todos los talles" ayuda={todos ? `Va a los ${hermanos}.` : 'Solo cambia este.'} on={todos} onChange={setTodos} /></div>}
          {producto?.detalle && tiene('variantes') && <button type="button" className="rv-btn pos-entero" onClick={() => setSumando(true)}>Sumar talles o colores</button>}
          {!producto && !unidad && tiene('variantes') && <div className="pos-entero"><FilaSwitch titulo="Tiene talles o colores" ayuda="Uno solo en la lista; al venderlo se elige cuál." on={conTalles} onChange={v => { setConTalles(v); setError({}) }} /></div>}
          {conTalles && <>
            <Campo label="Talles" value={talles} onChange={v => { setTalles(v); setError({}) }} placeholder="S, M, L, XL" ayuda="Separados con coma." maxLength={200} autoComplete="off" />
            <Campo label="Colores (opcional)" value={colores} onChange={v => { setColores(v); setError({}) }} placeholder="Negro, Blanco" maxLength={300} autoComplete="off" />
          </>}
          {ve.mayor && <Importe grande={false} label={unidad ? `Precio mayorista del ${UNIDADES[unidad].nombre}` : 'Precio mayorista'} value={mayor} onChange={setMayor} />}
          {ve.docena && <Importe grande={false} label="Las 12 juntas" value={docena} onChange={setDocena} ayuda={p ? `Sueltas serían ${pesos(p * 12)}` : undefined} />}
          {ve.bulto && <>
            <Campo label="Unidades por bulto" value={bultoTrae} onChange={v => setBultoTrae(v.replace(/\D/g, ''))} inputMode="numeric" placeholder="6" maxLength={4} autoComplete="off" />
            <Importe grande={false} label="El bulto entero" value={bultoVale} onChange={setBultoVale} ayuda={p && Number(bultoTrae) > 1 ? `Sueltas serían ${pesos(p * Number(bultoTrae))}` : undefined} />
          </>}
          {ve.envase && <Importe grande={false} label="Envase" value={envase} onChange={setEnvase} ayuda="Se cobra si no lo trae." />}
          {ve.serie && !conTalles && <div className="pos-entero"><FilaSwitch titulo="Pedir el número de serie" ayuda="Al venderlo se lee el IMEI o la serie." on={pideSerie} onChange={setPideSerie} /></div>}
          {ve.suelto && !conTalles && <>
            <Selector label="Al abrirla pasa a" valor={sueltoId} onChange={setSueltoId} opciones={[{ id: '', label: 'No se vende suelta' }, ...base.productos.filter(x => x.unidad && x.id !== producto?.id).map(x => ({ id: x.id, label: nombreCompleto(x) }))]} ayuda="El que se vende por kilo." />
            {sueltoId && <Campo label="Kilos que trae" value={sueltoTrae} onChange={setSueltoTrae} inputMode="decimal" placeholder="15" maxLength={8} autoComplete="off" />}
          </>}
          {error.extra && <p className="rv-error pos-entero" role="alert" style={{ margin: 0 }}>{error.extra}</p>}
          <div className="pos-entero"><FilaSwitch titulo="Llevar el stock" ayuda="Baja solo con cada venta. Si no lo contás, se vende igual." on={cuenta} onChange={setCuenta} /></div>
          {cuenta && conTalles && combinaciones.length > 0 && (
            <div className="pos-entero rv-lista" role="group" aria-label="Cuántos hay de cada uno">
              {combinaciones.map(x => { const k = `${x.talle}/${x.color}`; return (
                <label key={k} className="pos-precio"><span><b>{[x.talle, x.color].filter(Boolean).join(' / ')}</b></span>
                  <input className="rv-input" inputMode="numeric" placeholder="0" maxLength={5} autoComplete="off" value={stocks[k] ?? ''} onChange={e => { const v = e.target.value.replace(/\D/g, ''); setStocks(s => ({ ...s, [k]: v })) }} /></label>) })}
            </div>
          )}
          {cuenta && !conTalles && <>
            {producto && producto.stock !== null ? (
              <div className="rv-campo"><label htmlFor="pos-stock">{modo === 'sumar' ? `Entraron (hay ${stockEnTexto(producto.stock, producto.unidad)})` : 'Conté'}</label>
                <input id="pos-stock" className="rv-input" inputMode={unidad ? 'decimal' : 'numeric'} value={cantidad} onChange={e => setCantidad(e.target.value)} autoComplete="off" maxLength={7} />
                <Segmentado label="Qué hacer con el stock" valor={modo} onChange={setModo} lleno opciones={[{ id: 'sumar', label: 'Sumar' }, { id: 'contar', label: 'Contar de nuevo' }]} />
                {error.stock && <span className="rv-error" role="alert">{error.stock}</span>}
              </div>
            ) : <Campo label={unidad ? `Cuántos ${UNIDADES[unidad].nombre}s hay` : 'Cuántos hay'} value={cantidad} onChange={setCantidad} error={error.stock} inputMode={unidad ? 'decimal' : 'numeric'} placeholder="0" maxLength={7} autoComplete="off" />}
            <Campo label="Avisar cuando queden" value={minimo} onChange={v => setMinimo(unidad ? v.replace(/[^\d.,]/g, '') : v.replace(/\D/g, ''))} inputMode={unidad ? 'decimal' : 'numeric'} placeholder="0" maxLength={8} autoComplete="off" />
          </>}
          {producto && tiene('gondola') && <div className="pos-entero"><button type="button" className="pos-enlace" onClick={() => setEtiqueta(true)}>Imprimir etiqueta</button></div>}
          {error.general && <p className="rv-error pos-entero" role="alert" style={{ margin: 0 }}>{error.general}</p>}
        </div>
      </Modal>
      {etiqueta && producto && <EtiquetasPrecio de={producto.id} onCerrar={() => setEtiqueta(false)} />}
      {sumando && producto && <SumarTalles producto={producto} onCerrar={() => setSumando(false)} onListo={onCerrar} />}
      {borrar && (
        <Modal titulo={`¿Borrar ${producto!.nombre}?`} encima onCerrar={() => setBorrar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setBorrar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void eliminar()}>Borrar producto</button>
        </>}><p className="rv-bajada" style={{ margin: 0 }}>No se va a poder vender más. Las ventas que ya se hicieron quedan como están.</p></Modal>
      )}
    </>
  )
}
