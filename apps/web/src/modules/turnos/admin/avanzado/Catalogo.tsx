// Catálogo online: los productos que el negocio vende en el local (una
// barbería: pomadas, aceite de barba, shampoo) a la vista en su sitio de
// reservas. Es una vidriera: sin carrito ni pago online. El cliente toca
// "Pedirlo por WhatsApp" y lo retira en el local o se lo llevan en su próximo
// turno (datos/catalogo.ts; en el sitio, storefront/CatalogoSitio.tsx).
//
// Con la API se lee y se guarda en la config de Turnos (origen.catalogo →
// datos.publico.catalogo): "Guardar cambios" guarda la lista y el interruptor
// maestro guarda al toque si se ve o no (con la lista ya guardada, no con la que
// se está editando). En la demo todo queda en la pantalla: arranca con los
// productos de ejemplo del rubro.
import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, MessageCircle, PackageOpen, Plus, ShoppingBag, Store, Trash2, X, Eye, Image as ImageIcon } from 'lucide-react'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import {
  LIMITES_CATALOGO, LINEA_RETIRO, ejemplosCatalogo, mensajePedido, precioCatalogo, type Catalogo as CatalogoGuardado, type ProductoCatalogo,
} from '@/modules/turnos/datos/catalogo'
import { achicarFoto } from '@/lib/achicarImagen'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { esSalud } from '@/modules/turnos/datos'
import { Volver } from '../piezasPanel'
import { Boton, BotonIcono, CampoLibre, Dato, FilaSwitch, SecCard, ShellFuncion, Vacio, VistaCliente, BotonVista } from './ui'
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

  const editado = lista.find(x => x.id === sel)
  const b: Borrador = editado ? aBorrador(editado) : nuevo
  const poner = (c: Partial<Borrador>) => {
    if (editado) setLista(l => l.map(x => (x.id === editado.id ? crudo(x.id, { ...aBorrador(x), ...c }) : x)))
    else setNuevo(n => ({ ...n, ...c }))
  }
  const lleno = lista.length >= LIMITES_CATALOGO.productos
  const categorias = [...new Set(lista.map(x => x.categoria).filter((c): c is string => !!c))]
  const visibles = lista.filter(x => x.disponible)
  const sinWhatsapp = p.whatsapp !== null && !p.whatsapp.trim()
  const cambios = JSON.stringify(lista.map(x => aProducto(x.id, aBorrador(x)))) !== JSON.stringify(inicial.productos)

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

  const guardar = async () => {
    const mal = lista.find(x => problemaDe({ nombre: x.nombre, precio: x.precio }))
    if (mal) {
      setSel(mal.id)
      return avisar?.('Revisá un producto', `${mal.nombre.trim() || 'Uno de tus productos'}: ${problemaDe(mal)}`)
    }
    const limpia = lista.map(x => aProducto(x.id, aBorrador(x)))
    setGuardando(true)
    try {
      await persistir({ activo, productos: limpia })
      setLista(limpia)
      avisar?.('Catálogo guardado', escritura
        ? (activo ? 'Tus productos ya se ven en tu página de reservas.' : 'Quedó guardado. Prendelo arriba para que se vea en tu página.')
        : 'Es una demo: queda solo en esta pantalla.')
    } catch (e) {
      avisar?.('No se pudo guardar', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally {
      setGuardando(false)
    }
  }

  // El interruptor: con la API se guarda al toque, con la lista ya guardada (lo que se está editando sigue sin guardar).
  const cambiarActivo = (v: boolean) => {
    if (!escritura) { setActivo(v); p.onActivo(v); return }
    setActivo(v)
    persistir({ ...inicial, activo: v }).then(
      () => {
        p.onActivo(v)
        avisar?.(v ? 'Catálogo prendido' : 'Catálogo apagado', v
          ? (inicial.productos.some(x => x.disponible) ? 'Tus productos ya se ven en tu página.' : 'Cuando guardes productos, van a aparecer en tu página.')
          : 'Tus clientes ya no ven tus productos.')
      },
      (e: unknown) => { setActivo(!v); avisar?.('No se pudo guardar', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.') },
    )
  }

  const enPreview = editado ? lista : [...lista, ...(sel === 'nuevo' && nuevo.nombre.trim() ? [aProducto('borrador', nuevo)] : [])]

  return (
    <ShellFuncion
      {...p}
      activo={activo}
      onActivo={cambiarActivo}
      bajada="Mostrá en tu página los productos que vendés en el local. Tus clientes los ven al reservar y te los piden por WhatsApp: sin carrito ni cobro online."
      textoOn="Tus productos aparecen en tu página de reservas, con el botón para pedirlos por WhatsApp."
      onGuardar={guardar}
      guardando={guardando}
      kpis={<>
        <Dato label="Productos" valor={`${lista.length} de ${LIMITES_CATALOGO.productos}`} nota={cambios ? 'Con cambios sin guardar' : 'En tu catálogo'} Icon={ShoppingBag} />
        <Dato label="A la vista" valor={String(visibles.length)} nota="Los disponibles" Icon={Eye} />
        <Dato label="Con foto" valor={String(lista.filter(x => x.foto).length)} nota="Con foto se venden mejor" Icon={ImageIcon} />
      </>}
      preview={<Preview {...p} productos={enPreview} activo={activo} conWhatsapp={!sinWhatsapp} />}
    >
      <SecCard titulo="¿Querés tener tu catálogo?" Icon={Store}
        bajada={`Sirve si vendés productos en el local (por ejemplo, ${ejemplosCatalogo(rubro).slice(0, 2).map(x => x.nombre.toLowerCase()).join(' o ')}). Tus clientes los piden por WhatsApp y los retiran en el local, o se los llevás en su próximo turno.`}>
        {lista.length === 0
          ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Boton variant="outline" icon={<Plus size={15} aria-hidden />} onClick={cargarEjemplos}>Empezar con ejemplos</Boton>
              <Boton variant="ghost" onClick={() => document.getElementById(`${ids}-nombre`)?.focus()}>Empezar de cero</Boton>
            </div>
          )
          : <p className="rv-ayuda" style={{ margin: 0 }}>Tenés {lista.length === 1 ? '1 producto' : `${lista.length} productos`} y {visibles.length === 1 ? '1 se ve' : `${visibles.length} se ven`} en tu página{activo ? '' : ' cuando prendas el catálogo'}.</p>}
        {esSalud(rubro) && (
          <p className="rv-ayuda" role="note" style={{ margin: '10px 0 0' }}>
            Cargá solo productos de venta libre, como cremas o accesorios. Los medicamentos no van en el catálogo.
          </p>
        )}
        {sinWhatsapp && (
          <p className="rv-ayuda" role="note" style={{ margin: '10px 0 0', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
            <MessageCircle size={14} aria-hidden style={{ flexShrink: 0, marginTop: 2, color: 'var(--color-primary)' }} />
            Tu negocio no tiene WhatsApp cargado: tus clientes ven los productos pero no el botón para pedirlos. Cargalo en Configuración → Negocio.
          </p>
        )}
      </SecCard>

      <SecCard titulo="Tus productos" Icon={ShoppingBag} bajada="Tocá uno para editarlo. El orden de la lista es el de tu página.">
        {lista.length === 0 && <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no cargaste ningún producto.</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {lista.map((x, i) => {
            const s = sel === x.id
            return (
              <div key={x.id} className="tua-item" data-sel={s}>
                <span aria-hidden style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 'var(--rv-r-sm)', overflow: 'hidden', display: 'grid', placeItems: 'center', background: 'var(--color-primary-bg)', color: 'var(--color-primary)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto subida por el negocio */}
                  {x.foto ? <img src={x.foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ShoppingBag size={17} strokeWidth={1.7} />}
                </span>
                <button type="button" className="tua-item-txt" aria-pressed={s} onClick={() => setSel(s ? 'nuevo' : x.id)}>
                  <b>{x.nombre || 'Sin nombre'}</b>
                  <small>{[x.categoria, x.disponible ? 'A la vista' : 'Sin stock: no se muestra'].filter(Boolean).join(' · ')}</small>
                </button>
                <span className="tua-item-num"><b className="rv-num">{precioCatalogo(x.precio)}</b></span>
                <span style={{ display: 'flex', gap: 4 }}>
                  <BotonIcono Icon={ArrowUp} label={`Subir ${x.nombre}`} disabled={i === 0} onClick={() => mover(i, -1)} />
                  <BotonIcono Icon={ArrowDown} label={`Bajar ${x.nombre}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)} />
                  <BotonIcono Icon={Trash2} peligro label={`Borrar ${x.nombre}`} onClick={() => borrar(x)} />
                </span>
              </div>
            )
          })}
        </div>
      </SecCard>

      <SecCard titulo={editado ? `Editar ${editado.nombre || 'producto'}` : 'Nuevo producto'} Icon={editado ? ShoppingBag : Plus}
        bajada={editado ? 'Los cambios se ven al toque en la vista previa. Para que lleguen a tu página, guardalos.' : 'Mientras lo cargás, la vista previa te muestra cómo va a quedar.'}>
        <div className="tua-2">
          <CampoLibre label="Nombre" htmlFor={`${ids}-nombre`}>
            <input id={`${ids}-nombre`} className="rv-input" value={b.nombre} maxLength={LIMITES_CATALOGO.nombre} placeholder={ejemplosCatalogo(rubro)[0].nombre} onChange={e => poner({ nombre: e.target.value })} />
          </CampoLibre>
          <CampoLibre label="Precio" htmlFor={`${ids}-precio`}>
            <span className="rv-con-prefijo"><i>$</i><input id={`${ids}-precio`} className="rv-input rv-num" type="number" inputMode="numeric" min={1} step={100} placeholder={String(ejemplosCatalogo(rubro)[0].precio)}
              value={b.precio} onChange={e => poner({ precio: e.target.value === '' ? '' : Math.round(Number(e.target.value)) })} /></span>
          </CampoLibre>
        </div>
        <CampoLibre label="Descripción corta (opcional)" htmlFor={`${ids}-desc`} ayuda={`${b.descripcion.length}/${LIMITES_CATALOGO.descripcion}. Qué es o para qué sirve, en una línea.`}>
          <input id={`${ids}-desc`} className="rv-input" value={b.descripcion} maxLength={LIMITES_CATALOGO.descripcion} onChange={e => poner({ descripcion: e.target.value })} />
        </CampoLibre>
        <CampoLibre label="Categoría (opcional)" htmlFor={`${ids}-cat`} ayuda="Si usás más de una, tu página los agrupa.">
          <input id={`${ids}-cat`} className="rv-input" list={`${ids}-cats`} value={b.categoria} maxLength={LIMITES_CATALOGO.categoria} placeholder={ejemplosCatalogo(rubro).find(x => x.categoria)?.categoria ?? 'Cuidado'} onChange={e => poner({ categoria: e.target.value })} />
          <datalist id={`${ids}-cats`}>{categorias.map(c => <option key={c} value={c} />)}</datalist>
        </CampoLibre>
        <CampoLibre label="Foto (opcional)" ayuda="Cuadrada y con fondo liso se ve mejor.">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {b.foto && (
              // eslint-disable-next-line @next/next/no-img-element -- foto subida por el negocio
              <img src={b.foto} alt={`Foto de ${b.nombre || 'el producto'}`} style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 'var(--rv-r-sm)', border: '1px solid var(--color-border)' }} />
            )}
            <Boton variant="outline" icon={<ImagePlus size={15} aria-hidden />} disabled={subiendo} onClick={() => archivo.current?.click()}>
              {subiendo ? 'Subiendo…' : b.foto ? 'Cambiar foto' : 'Subir foto'}
            </Boton>
            <input ref={archivo} type="file" accept="image/png,image/jpeg,image/webp" className="rv-sr" tabIndex={-1} aria-label="Archivo de la foto"
              onChange={e => { subirFoto(e.target.files?.[0]); e.target.value = '' }} />
            {b.foto && <Boton variant="ghost" icon={<X size={15} aria-hidden />} onClick={() => poner({ foto: '' })}>Quitar foto</Boton>}
          </div>
        </CampoLibre>
        <FilaSwitch titulo="Disponible" ayuda="Apagalo si se te terminó: no se muestra en tu página hasta que lo prendas." on={b.disponible} onChange={v => poner({ disponible: v })} />
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          {editado
            ? <Boton variant="outline" icon={<Plus size={15} aria-hidden />} onClick={() => setSel('nuevo')}>Cargar otro producto</Boton>
            : <Boton variant="outline" icon={<Plus size={15} aria-hidden />} disabled={lleno} onClick={agregar}>Agregar producto</Boton>}
          {!editado && lista.length > 0 && !lleno && <Boton variant="ghost" icon={<Plus size={15} aria-hidden />} onClick={cargarEjemplos}>Sumar ejemplos</Boton>}
        </div>
        <div role="status" className="tua-estado">{lleno && !editado ? `Llegaste al máximo de ${LIMITES_CATALOGO.productos} productos.` : estado}</div>
      </SecCard>
    </ShellFuncion>
  )
}

function Preview({ rubro, productos, activo, conWhatsapp }: PropsFuncion & { productos: ProductoCatalogo[]; activo: boolean; conWhatsapp: boolean }) {
  const visibles = productos.filter(x => x.disponible)
  return (
    <VistaCliente rubro={rubro} nota={activo ? 'Así aparece en tu página, debajo de los datos del negocio.' : 'Apagado: tus clientes todavía no lo ven.'}>
      <div className="tua-eyebrow">También vendemos</div>
      {visibles.length === 0 && <div className="tua-tarjeta" style={{ fontSize: 13, color: 'var(--color-muted)' }}>Sin productos a la vista, la sección no aparece en tu página.</div>}
      {visibles.map(x => (
        <div key={x.id} className="tua-tarjeta" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span aria-hidden={!x.foto} style={{ width: 56, height: 56, flexShrink: 0, borderRadius: 'var(--tu-r)', overflow: 'hidden', display: 'grid', placeItems: 'center', background: 'var(--color-primary-bg)', color: 'var(--color-primary)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- foto subida por el negocio */}
            {x.foto ? <img src={x.foto} alt={x.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ShoppingBag size={20} strokeWidth={1.6} />}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text)', lineHeight: 1.3 }}>{x.nombre}</div>
            {x.descripcion && <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.4 }}>{x.descripcion}</div>}
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text)', marginTop: 6 }}>{precioCatalogo(x.precio)}</div>
            {conWhatsapp && (
              <BotonVista variante="borde" style={{ marginTop: 8 }} aviso={`Demo: se abre WhatsApp con «${mensajePedido(x)}».`}>
                <MessageCircle size={15} aria-hidden /> Pedirlo por WhatsApp
              </BotonVista>
            )}
          </div>
        </div>
      ))}
      {visibles.length > 0 && (
        <div style={{ display: 'flex', gap: 6, fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.45 }}>
          <Store size={14} aria-hidden style={{ flexShrink: 0, marginTop: 1, color: 'var(--color-primary)' }} />{LINEA_RETIRO}
        </div>
      )}
    </VistaCliente>
  )
}
