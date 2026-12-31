// Catálogo online: los productos que el negocio vende en el local (una
// barbería: pomadas, aceite de barba, shampoo) a la vista en su sitio de
// reservas. Es una vidriera: sin carrito ni pago online. El cliente toca
// "Pedirlo por WhatsApp" y lo retira en el local o se lo llevan en su próximo
// turno (datos/catalogo.ts; en el sitio, storefront/CatalogoSitio.tsx).
//
// Con la API se lee y se guarda en la config de Turnos (origen.catalogo →
// datos.publico.catalogo). "Guardar cambios" guarda la lista; "Encender" también,
// así lo que se ve en pantalla es lo que sale en la página. "Apagar" solo apaga,
// con la lista ya guardada. En la demo todo queda en la pantalla: arranca con los
// productos de ejemplo del rubro.
import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus, PackageOpen, Plus } from 'lucide-react'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import {
  LIMITES_CATALOGO, LINEA_RETIRO, ejemplosCatalogo, precioCatalogo, type Catalogo as CatalogoGuardado, type ProductoCatalogo,
} from '@/modules/turnos/datos/catalogo'
import { achicarFoto } from '@/lib/achicarImagen'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { esSalud } from '@/modules/turnos/datos'
import { Volver } from '../piezasPanel'
import { pluralCliente } from '../Clientes'
import { SiNo } from '../configuracion/opciones'
import { Mas } from '../configuracion/ui'
import { BotonDibujado, Estante, FotoProducto } from './dibujos'
import { Bloque, Boton, CampoLibre, ShellFuncion, Vacio, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

type Borrador = { nombre: string; precio: number | ''; descripcion: string; categoria: string; foto: string; disponible: boolean }
const VACIO: Borrador = { nombre: '', precio: '', descripcion: '', categoria: '', foto: '', disponible: true }

// Un precio 0 es "todavía sin precio": el campo se ve vacío y no deja guardar.
const aBorrador = (p: ProductoCatalogo): Borrador => ({
  nombre: p.nombre, precio: p.precio || '', descripcion: p.descripcion ?? '', categoria: p.categoria ?? '', foto: p.foto ?? '', disponible: p.disponible,
})

/** Lo que falta para que un producto se pueda guardar, o null si está bien. */
function problemaDe(b: Pick<Borrador, 'nombre' | 'precio'>): string | null {
  if (!b.nombre.trim()) return 'Falta el nombre.'
  if (b.precio === '' || !Number.isFinite(b.precio) || b.precio <= 0) return 'Falta el precio.'
  if (b.precio > LIMITES_CATALOGO.precio) return 'El precio es demasiado alto.'
  return null
}

/** Lo que se está escribiendo, tal cual (sin recortar: si no, no se podría tipear un espacio). */
const crudo = (id: string, b: Borrador): ProductoCatalogo => ({
  id, nombre: b.nombre, precio: b.precio === '' ? 0 : b.precio, descripcion: b.descripcion, foto: b.foto, categoria: b.categoria, disponible: b.disponible,
})

/** El producto listo para guardar: textos recortados y sin los opcionales vacíos. */
function aProducto(id: string, b: Borrador): ProductoCatalogo {
  const descripcion = b.descripcion.trim()
  const categoria = b.categoria.trim()
  return {
    id, nombre: b.nombre.trim(), precio: Math.round(Number(b.precio) || 0),
    ...(descripcion ? { descripcion } : {}), ...(b.foto ? { foto: b.foto } : {}), ...(categoria ? { categoria } : {}),
    disponible: b.disponible,
  }
}

const idNuevo = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

export default function Catalogo(p: PropsFuncion) {
  const origen = useOrigenTurnos()
  const escritura = origen.tipo === 'api' ? origen.catalogo : undefined
  // Lo último guardado (con la API) o lo de esta visita (demo). null mientras carga.
  const [guardado, setGuardado] = useState<CatalogoGuardado | null>(() => (escritura ? null : { activo: p.activo, productos: ejemplosCatalogo(p.rubro) }))
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)
  // El WhatsApp del negocio: sin número, el sitio no muestra el botón de pedir. En la demo, el del ejemplo.
  const [whatsapp, setWhatsapp] = useState<string | null>(() => (escritura ? null : temaDe(p.rubro).telefono))

  useEffect(() => {
    if (!escritura) return
    let vivo = true
    escritura.leer().then(
      c => { if (vivo) { setGuardado(c); setError(null) } },
      (e: unknown) => { if (vivo) setError(e instanceof Error && e.message ? e.message : 'No pudimos traer tu catálogo.') },
    )
    origen.negocio?.leer().then(n => { if (vivo) setWhatsapp(n.whatsapp) }, () => { if (vivo) setWhatsapp('') })
    return () => { vivo = false }
  }, [escritura, origen.negocio, intento])

  if (!guardado) {
    return (
      <div className="rv-pagina">
        <Volver a="Avanzado" onClick={p.onVolver} />
        {error
          ? <Vacio Icon={PackageOpen} titulo="No pudimos abrir tu catálogo" accion={<Boton variant="outline" onClick={() => { setError(null); setIntento(n => n + 1) }}>Probar de nuevo</Boton>}>{error}</Vacio>
          : <Cargando forma="pagina" texto="Abriendo tu catálogo…" />}
      </div>
    )
  }
  return <Editor {...p} inicial={guardado} whatsapp={whatsapp} alGuardar={setGuardado} />
}

function Editor(p: PropsFuncion & { inicial: CatalogoGuardado; whatsapp: string | null; alGuardar: (c: CatalogoGuardado) => void }) {
  const { rubro, avisar, inicial } = p
  const origen = useOrigenTurnos()
  const escritura = origen.tipo === 'api' ? origen.catalogo : undefined
  const ids = useId()

  const [lista, setLista] = useState<ProductoCatalogo[]>(inicial.productos)
  const [activo, setActivo] = useState(escritura ? inicial.activo : p.activo)
  const [guardando, setGuardando] = useState(false)
  // Qué se edita abajo: un producto de la lista (los cambios van directo a la lista) o uno nuevo.
  const [sel, setSel] = useState<string>('nuevo')
  const [nuevo, setNuevo] = useState<Borrador>(VACIO)
  const [subiendo, setSubiendo] = useState(false)
  const [estado, setEstado] = useState('')
  const archivo = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLElement>(null)

  const editado = lista.find(x => x.id === sel)
  const b: Borrador = editado ? aBorrador(editado) : nuevo
  const poner = (c: Partial<Borrador>) => {
    if (editado) setLista(l => l.map(x => (x.id === editado.id ? crudo(x.id, { ...aBorrador(x), ...c }) : x)))
    else setNuevo(n => ({ ...n, ...c }))
  }
  const lleno = lista.length >= LIMITES_CATALOGO.productos
  const categorias = [...new Set(lista.map(x => x.categoria).filter((c): c is string => !!c))]
  const sinWhatsapp = p.whatsapp !== null && !p.whatsapp.trim()
  const clientes = pluralCliente(rubro).toLowerCase()
  const orden = editado ? lista.indexOf(editado) : -1
  /** Tocar un producto lo abre en el formulario de abajo; tocarlo otra vez lo cierra. */
  const elegir = (id: string) => {
    setSel(id); setEstado('')
    if (id !== 'nuevo') requestAnimationFrame(() => form.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
  }

  const agregar = () => {
    const falta = problemaDe(nuevo)
    if (falta) { setEstado(falta); return }
    if (lleno) { setEstado(`Llegaste al máximo de ${LIMITES_CATALOGO.productos} productos.`); return }
    const prod = aProducto(idNuevo(), nuevo)
    setLista(l => [...l, prod])
    setNuevo(VACIO)
    setEstado(`Listo: ${prod.nombre} ya está en la lista. Tocá “Guardar cambios” para que aparezca en tu página.`)
  }
  const borrar = (x: ProductoCatalogo) => {
    setLista(l => l.filter(y => y.id !== x.id))
    if (sel === x.id) setSel('nuevo')
    setEstado(`Se sacó ${x.nombre} de la lista.`)
  }
  const mover = (i: number, d: -1 | 1) => setLista(l => {
    const j = i + d
    if (j < 0 || j >= l.length) return l
    const c = [...l];
    [c[i], c[j]] = [c[j], c[i]]
    return c
  })
  const cargarEjemplos = () => {
    const ej = ejemplosCatalogo(rubro).map(x => ({ ...x, id: idNuevo() + x.id }))
    setLista(l => [...l, ...ej].slice(0, LIMITES_CATALOGO.productos))
    setEstado('Cargamos productos de ejemplo: cambiales el nombre y el precio, o borralos.')
  }

  const subirFoto = (archivo: File | undefined) => {
    if (!archivo) return
    // A quién va la foto: el que se editaba al elegirla, aunque mientras sube se toque otro.
    const destino = editado?.id
    const ponerFoto = (foto: string) => (destino
      ? setLista(l => l.map(x => (x.id === destino ? crudo(x.id, { ...aBorrador(x), foto }) : x)))
      : setNuevo(n => ({ ...n, foto })))
    setSubiendo(true)
    // Achicada a 800 px: alcanza para una tarjeta y pesa poco. Con la API se sube y queda su URL pública.
    const subida = achicarFoto(archivo, 800).then(async dato => (escritura ? escritura.subirFoto(await (await fetch(dato)).blob(), archivo.name || 'producto.jpg') : dato))
    subida.then(ponerFoto, () => avisar?.('No pudimos subir esa foto', 'Probá con un JPG o un PNG.')).finally(() => setSubiendo(false))
  }

  /** Guarda la lista. Con la API tira si falla; el aviso lo da quien llama. */
  const persistir = async (c: CatalogoGuardado) => {
    if (escritura) await escritura.guardar(c)
    p.alGuardar(c)
  }

  const guardar = async (encender = false) => {
    const mal = lista.find(x => problemaDe({ nombre: x.nombre, precio: x.precio }))
    if (mal) {
      setSel(mal.id)
      return avisar?.('Revisá un producto', `${mal.nombre.trim() || 'Uno de tus productos'}: ${problemaDe(mal)}`)
    }
    const limpia = lista.map(x => aProducto(x.id, aBorrador(x)))
    const queda = encender || activo
    setGuardando(true)
    try {
      await persistir({ activo: queda, productos: limpia })
      setLista(limpia)
      if (encender) { setActivo(true); p.onActivo(true) }
      avisar?.(encender ? 'Catálogo encendido' : 'Catálogo guardado', escritura
        ? (!queda ? 'Encendelo arriba para que se vea en tu página.' : limpia.some(x => x.disponible) ? 'Tus productos ya se ven en tu página de reservas.' : 'Cuando cargues productos, van a aparecer en tu página.')
        : 'Es una demo: queda solo en esta pantalla.')
    } catch (e) {
      avisar?.('No se pudo guardar', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally {
      setGuardando(false)
    }
  }

  const apagar = () => {
    setActivo(false)
    if (!escritura) return p.onActivo(false)
    persistir({ ...inicial, activo: false }).then(
      () => { p.onActivo(false); avisar?.('Catálogo apagado', `Tus ${clientes} ya no ven tus productos.`) },
      (e: unknown) => { setActivo(true); avisar?.('No se pudo guardar', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.') },
    )
  }

  const enPreview = editado ? lista : [...lista, ...(sel === 'nuevo' && nuevo.nombre.trim() ? [aProducto('borrador', nuevo)] : [])]

  return (
    <ShellFuncion {...p} activo={activo} onActivo={v => (v ? void guardar(true) : apagar())} onGuardar={() => guardar()} guardando={guardando}
      preview={<Preview rubro={rubro} productos={enPreview} activo={activo} conWhatsapp={!sinWhatsapp} />}>
      <Bloque titulo="Tus productos">
        {esSalud(rubro) && <p>Solo productos de venta libre, como cremas o accesorios. Los medicamentos no van.</p>}
        {sinWhatsapp && <p role="note">Falta tu WhatsApp: sin él no aparece el botón para pedir. Cargalo en Configuración → Negocio.</p>}
        {lista.length === 0 ? (
          <div className="tua-acciones">
            <Boton variant="outline" onClick={cargarEjemplos}>Empezar con ejemplos</Boton>
            <Boton variant="ghost" onClick={() => document.getElementById(`${ids}-nombre`)?.focus()}>Empezar de cero</Boton>
          </div>
        ) : (
          <div className="tua-lista">
            {lista.map(x => (
              <button key={x.id} type="button" className="tua-item" aria-pressed={sel === x.id} onClick={() => elegir(sel === x.id ? 'nuevo' : x.id)}>
                <FotoProducto p={x} />
                <span className="tua-crece"><b>{x.nombre || 'Sin nombre'}</b>{!x.disponible && 'Se terminó: no se muestra'}</span>
                <span className="rv-num">{x.precio > 0 ? precioCatalogo(x.precio) : 'Sin precio'}</span>
              </button>
            ))}
          </div>
        )}
      </Bloque>

      <Bloque ref={form} titulo={editado ? 'Cambiar producto' : 'Nuevo producto'} accion={editado && <Boton variant="ghost" size="sm" onClick={() => elegir('nuevo')}>Cargar otro</Boton>}>
        <div className="tua-2">
          <CampoLibre label="Nombre" htmlFor={`${ids}-nombre`}>
            <input id={`${ids}-nombre`} className="rv-input" value={b.nombre} maxLength={LIMITES_CATALOGO.nombre} placeholder={ejemplosCatalogo(rubro)[0].nombre} onChange={e => poner({ nombre: e.target.value })} />
          </CampoLibre>
          <CampoLibre label="Precio" htmlFor={`${ids}-precio`}>
            <span className="rv-con-prefijo"><i>$</i><input id={`${ids}-precio`} className="rv-input rv-num" type="number" inputMode="numeric" min={1} step={100} placeholder={String(ejemplosCatalogo(rubro)[0].precio)}
              value={b.precio} onChange={e => poner({ precio: e.target.value === '' ? '' : Math.round(Number(e.target.value)) })} /></span>
          </CampoLibre>
        </div>
        <div className="tua-acciones">
          {b.foto && (
            // eslint-disable-next-line @next/next/no-img-element -- foto subida por el negocio
            <img src={b.foto} alt={`Foto de ${b.nombre || 'el producto'}`} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 12 }} />
          )}
          <Boton variant="outline" icon={<ImagePlus size={15} aria-hidden />} disabled={subiendo} onClick={() => archivo.current?.click()}>
            {subiendo ? 'Subiendo…' : b.foto ? 'Cambiar foto' : 'Subir foto'}
          </Boton>
          <input ref={archivo} type="file" accept="image/png,image/jpeg,image/webp" className="rv-sr" tabIndex={-1} aria-label="Archivo de la foto"
            onChange={e => { subirFoto(e.target.files?.[0]); e.target.value = '' }} />
          {b.foto && <Boton variant="ghost" onClick={() => poner({ foto: '' })}>Quitar foto</Boton>}
        </div>
        <Mas titulo="Descripción y categoría">
          <div style={{ display: 'grid', gap: 14, paddingTop: 8 }}>
            <CampoLibre label="Descripción corta" htmlFor={`${ids}-desc`}>
              <input id={`${ids}-desc`} placeholder="Qué es, en una línea" className="rv-input" value={b.descripcion} maxLength={LIMITES_CATALOGO.descripcion} onChange={e => poner({ descripcion: e.target.value })} />
            </CampoLibre>
            <CampoLibre label="Categoría" htmlFor={`${ids}-cat`}>
              <input id={`${ids}-cat`} className="rv-input" list={`${ids}-cats`} value={b.categoria} maxLength={LIMITES_CATALOGO.categoria} placeholder={ejemplosCatalogo(rubro).find(x => x.categoria)?.categoria ?? 'Cuidado'} onChange={e => poner({ categoria: e.target.value })} />
              <datalist id={`${ids}-cats`}>{categorias.map(c => <option key={c} value={c} />)}</datalist>
            </CampoLibre>
          </div>
        </Mas>
        {editado ? <>
          <SiNo nombre="¿Te queda para vender?" si="Sí" no="Se terminó" on={b.disponible} onChange={v => poner({ disponible: v })} />
          <div className="tua-acciones">
            {lista.length > 1 && <>
              <Boton variant="ghost" disabled={orden === 0} onClick={() => mover(orden, -1)}>Subirlo</Boton>
              <Boton variant="ghost" disabled={orden === lista.length - 1} onClick={() => mover(orden, 1)}>Bajarlo</Boton>
            </>}
            <Boton variant="danger" onClick={() => borrar(editado)}>Borrarlo</Boton>
          </div>
        </> : (
          <div className="tua-acciones"><Boton variant="outline" icon={<Plus size={15} aria-hidden />} disabled={lleno} onClick={agregar}>Agregar producto</Boton></div>
        )}
        <p role="status">{lleno && !editado ? `Llegaste al máximo de ${LIMITES_CATALOGO.productos} productos.` : estado}</p>
      </Bloque>
    </ShellFuncion>
  )
}

function Preview({ rubro, productos, activo, conWhatsapp }: Pick<PropsFuncion, 'rubro'> & { productos: ProductoCatalogo[]; activo: boolean; conWhatsapp: boolean }) {
  const visibles = productos.filter(x => x.disponible)
  const clientes = pluralCliente(rubro).toLowerCase()
  return (
    <VistaCliente rubro={rubro} titulo="También vendemos" bajada={conWhatsapp ? LINEA_RETIRO : undefined} nota={activo ? undefined : `Tus ${clientes} todavía no lo ven.`}>
      {visibles.length > 0 ? <Estante productos={visibles} grande /> : <span className="tua-caja">Sin productos, esta parte no aparece en tu página.</span>}
      {visibles.length > 0 && conWhatsapp && <span style={{ display: 'block', marginTop: 20 }}><BotonDibujado>Pedirlo por WhatsApp</BotonDibujado></span>}
    </VistaCliente>
  )
}
