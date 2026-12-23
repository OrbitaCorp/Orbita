import { useState } from 'react'
import { ArrowUpRight, Eye, Check, ShoppingCart, Timer } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { ProdImage } from './Thumb'
import { VariantesTexto, textoVariantes } from './VariantesTexto'
import { VariantPickerModal } from './VariantPickerModal'
import { fmt, textoPrecio, thumbGradient, thumbGradientAlt, imagenParaVariante, variantePrincipal } from '@/lib/storefront/utils'
import { useCart } from '@/lib/storefront/CartContext'
import { getStorefrontProduct, type StorefrontProductDetail } from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'
import type { Tema } from '@/modules/ventas/panel/avanzado/plantillas/tipos'
import { useAhora } from '@/hooks/useAhora'

type Props = {
  producto: Producto
  rank?:    number   // #1, #2… overlay (Más vendidos)
  // 'list' — fila horizontal angosta (toggle grilla/lista del catálogo, ver
  // Catalogo.tsx). Reutiliza toda la lógica de agregar/comprar de acá en vez
  // de duplicarla en un componente aparte.
  layout?:  'grid' | 'list'
  // Vidriera digital: no hay carrito — se sacan los botones de compra
  // rápida, la card solo lleva al detalle (ahí está "Consultar por
  // WhatsApp"). Default FULL para no romper ningún llamador existente.
  mode?: 'FULL' | 'SHOWCASE'

  // ── Plantilla de Home activa (paquete Avanzado) ──────────────────────────
  // Con `tema` la tarjeta se dibuja en el vocabulario visual de la plantilla
  // (colores, tipografía, radio y sombra propios) en vez del look por defecto
  // de Órbita. TODA la funcionalidad es la misma: mismo agregar al carrito,
  // mismo picker de variante, mismos badges, misma navegación.
  //
  // Es EL estándar para las plantillas que vengan: una plantilla define su
  // tema y sus altos de grilla, y la tarjeta real se adapta sola — no se
  // escribe una tarjeta por plantilla. Ver AccionesHome#renderProducto.
  //
  // Dos adaptaciones deliberadas respecto de la maqueta del panel:
  //  · No van estrellas ni cantidad de reseñas. La maqueta las dibuja, pero
  //    Órbita no tiene valoraciones — mostrar "★★★★★ (128)" inventado es
  //    prometer algo que la tienda no puede cumplir (misma regla que
  //    newsletter/testimonios, ver la skill plantillas-home).
  //  · Los swatches de color salen de las FOTOS reales de cada variante
  //    (VariantesCard, la misma lógica que ya usa el layout 'list'), no de
  //    una lista de colores escrita a mano como en la maqueta.
  tema?: Tema
  // La celda va pegada a sus vecinas (grilla a sangre): sin radio ni sombra,
  // solo una línea divisoria. Lo decide la plantilla, no la tarjeta.
  sangre?: boolean
  // Alto de la foto que pide la plantilla para esa fila. Sin esto cada fila
  // se vería de un alto distinto al de la maqueta.
  alto?: number

  // Descuento por transferencia (config.payment.transferDiscountPercent,
  // solo si acceptsTransfer) — mismo dato y mismo cálculo que ya muestra el
  // detalle de producto (ProductoDetalle.tsx, RBT-693), acá resumido a un
  // solo renglón porque la card no tiene lugar para los 3 medios de pago.
  // El llamador decide si lo manda (null/undefined = no se muestra nada,
  // ningún cambio para quien no lo pase).
  transferPct?: number | null
}

// "Termina en 2d 4h" — la urgencia de la card. Sale del descuento REAL que
// tiene puesto el producto (Producto.ofertaHasta, que el backend saca del
// `endDate` del Discount aplicado), no de un texto que alguien escribió: si
// dice que termina el viernes, el viernes deja de descontar de verdad.
//
// Sin segundos a propósito: un reloj por segundo en cada card de una grilla es
// ruido visual, y N intervalos corriendo a la vez. Se refresca cada 30s, que
// alcanza para "4h 12m".
function OfertaTermina({ hasta, color }: { hasta?: string | null; color?: string }) {
  const fin = hasta ? new Date(hasta).getTime() : null
  const ahora = useAhora(!!fin, 30000, fin ?? undefined)
  if (!fin || ahora === null) return null

  const ms = fin - ahora
  if (ms <= 0) return null

  const min = Math.floor(ms / 60000)
  const texto =
    min >= 1440 ? `${Math.floor(min / 1440)}d ${Math.floor((min % 1440) / 60)}h`
    : min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m`
    : `${Math.max(min, 1)} min`

  // Pastilla rellena y no texto suelto (Ale, 08/09: "así como está no se
  // nota"): es el dato que tiene que empujar la compra. El reloj late suave
  // para llamar la vista; quien pidió menos movimiento lo ve quieto.
  const fondo = color ?? 'var(--color-error, #DC2626)'
  return (
    <span className="sf-termina" style={{ background: fondo }}>
      <style>{`
        .sf-termina {
          display: inline-flex; align-items: center; flex-wrap: wrap; column-gap: 5px; row-gap: 0;
          max-width: 100%; padding: 3px 9px 3px 7px; border-radius: 12px;
          font-size: 11px; font-weight: 800; letter-spacing: 0.01em; line-height: 1.3;
          color: #fff; white-space: nowrap;
          box-shadow: 0 2px 8px rgba(0,0,0,0.18);
        }
        .sf-termina svg { animation: sf-termina-late 1.6s ease-in-out infinite; }
        @keyframes sf-termina-late { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.18); } }
        @media (prefers-reduced-motion: reduce) { .sf-termina svg { animation: none; } }
      `}</style>
      <Timer size={12} strokeWidth={2.6} aria-hidden />
      {/* En dos partes: en una tarjeta angosta (dos columnas en un teléfono
          chico) la pastilla corta entre las dos en vez de ensanchar la
          tarjeta y empujar la grilla fuera de la pantalla (reportado 17/11). */}
      <span>Termina en</span><span>{texto}</span>
    </span>
  )
}

function badgeColor(badge: string): { bg: string; color: string } {
  // Descuento con porcentaje ("-20%"): lo arma toProducto() en
  // lib/storefront/api.ts (badgeOferta) con el descuento real contra el precio
  // anterior; sale en rojo. Con un descuento menor a 1% queda el "Oferta"
  // genérico, que cae al color de acento de más abajo.
  if (badge.startsWith('−') || badge.startsWith('-') || badge.includes('%'))
    return { bg: '#DC2626', color: '#fff' }
  if (badge.toLowerCase() === 'nuevo')
    return { bg: '#059669', color: '#fff' }
  // "Oferta" (el badge de descuento real, ver arriba) y cualquier otro
  // genérico caen acá — "Nuevo" es el único con color fijo (verde) de
  // verdad. Responde a "Color de acento" de Apariencia (--color-accent, ver
  // _app.tsx), con un fallback fijo para negocios que nunca lo configuraron.
  return { bg: 'var(--color-accent, #2563EB)', color: '#fff' }
}

// Hash chico para el degradé de fallback de un swatch sin foto tagueada —
// mismo criterio que ya usa el detalle de producto (ProductoDetalle.tsx →
// hueFromId), pero sobre el VALOR ("Negro") en vez de un id, porque acá no
// se tiene el id real del OptionValue (el listado del catálogo no lo manda).
function hueDeValor(valor: string): number {
  let h = 0
  for (let i = 0; i < valor.length; i++) h = (h * 31 + valor.charCodeAt(i)) % 360
  return h
}

// Swatches de color de la card — pedido explícito de volver a esto: solo el
// tipo "visual" (con fotos, ej. Color), sin los talles como texto (se sacaron
// después de probarlo). TODOS los colores disponibles, sin tope — el backend
// igual manda hasta 2 tipos de opción por si se vuelve a pedir mostrar el
// segundo más adelante, acá se ignora todo lo que no sea `isVisual`. Hover Y
// click cambian la foto mostrada en la card (click además sirve para touch,
// que no tiene hover) — nunca agregan nada al carrito ni navegan, para eso
// ya está el picker de variante real al tocar "Agregar"/"Comprar ahora".
// `swatchSize` distinto entre grilla y lista porque la fila de lista es
// mucho más angosta.
// `borde`/`activo` existen para que la MISMA fila de swatches sirva pintada
// con las variables del storefront (por defecto) o con los colores de una
// plantilla de Home (ver la prop `tema` más abajo), sin duplicar el
// componente.
export function VariantesCard({ grupos, valorMostrado, onHover, onClick, swatchSize = 22, borde, activo }: {
  grupos: { name: string; isVisual: boolean; values: { value: string; imageUrl: string | null }[] }[]
  valorMostrado: string | null
  onHover: (v: string | null) => void
  onClick: (v: string, e: React.MouseEvent) => void
  swatchSize?: number
  borde?: string
  activo?: string
}) {
  const colores = grupos.find(g => g.isVisual)?.values ?? []
  if (colores.length === 0) return null
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
      onMouseLeave={() => onHover(null)}
      onClick={e => e.stopPropagation()}
    >
      {colores.map(v => (
        <button
          key={v.value}
          onMouseEnter={() => onHover(v.value)}
          onClick={e => onClick(v.value, e)}
          title={v.value}
          style={{
            width: swatchSize, height: swatchSize, borderRadius: '50%', padding: 0, overflow: 'hidden', flexShrink: 0,
            border: `2px solid ${valorMostrado === v.value ? (activo ?? 'var(--color-primary)') : (borde ?? 'var(--color-border)')}`,
            cursor: 'pointer', background: 'none', transition: 'border-color 120ms ease',
          }}
        >
          {v.imageUrl
            ? <img src={v.imageUrl} alt={v.value} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            : <div style={{
                width: '100%', height: '100%',
                background: `repeating-linear-gradient(135deg, oklch(0.84 0.06 ${hueDeValor(v.value)}) 0px 5px, oklch(0.80 0.06 ${hueDeValor(v.value)}) 5px 10px)`,
              }} />}
        </button>
      ))}
    </div>
  )
}

// Flecha "ir a la ficha" — SOLO celular/táctil (.orb-pcard-flecha, ver
// globals.css), en el lugar de los íconos flotantes de carrito/ojo, que ahí
// no tienen hover que los muestre. Mismo tamaño que esos (40px) para que la
// tarjeta se lea igual que en escritorio (pedido 29/09). Es decorativa:
// pointer-events none, el toque cae en el enlace que cubre la tarjeta.
function FlechaFicha({ fondo = '#fff', color = '#0F172A' }: { fondo?: string; color?: string }) {
  return (
    <span
      aria-hidden
      className="orb-pcard-flecha"
      style={{
        display: 'none', position: 'absolute', top: '4%', right: '4%', zIndex: 3,
        width: 40, height: 40, borderRadius: '50%', background: fondo, color,
        placeItems: 'center', pointerEvents: 'none', boxShadow: '0 2px 10px rgba(15,23,42,0.16)',
      }}
    >
      <ArrowUpRight size={18} strokeWidth={2} />
    </span>
  )
}

// <a> que cubre toda la tarjeta (ver globals.css → .orb-pcard-link/-raiz: queda
// por encima del contenido y por debajo de los botones y selectores de color,
// que siguen andando). `prefetch={false}`: una grilla tiene decenas de tarjetas
// y precargar la ficha de cada una no lo hacía el router.push de antes.
function EnlaceProducto({ href, nombre }: { href: string; nombre: string }) {
  return <Link href={href} prefetch={false} className="orb-pcard-link" aria-label={nombre} draggable={false} />
}

export function ProductCard({ producto, rank, layout = 'grid', mode: modoDeLaTienda = 'FULL', tema, sangre, alto, transferPct }: Props) {
  const router = useRouter()
  // Un producto "por pedido" se comporta como en la vidriera aunque la tienda sea completa: sin botones de compra rápida,
  // la card lleva a la ficha y ahí solo se consulta por WhatsApp.
  const mode: 'FULL' | 'SHOWCASE' = producto.byOrder ? 'SHOWCASE' : modoDeLaTienda
  // Precio pagando con transferencia, si el negocio tiene el descuento
  // cargado y activo — mismo cálculo que ProductoDetalle.tsx (sobre el
  // precio YA final, nunca se suma/resta nada más que esto).
  const precioTransfer = transferPct && transferPct > 0 && producto.precio > 0 ? producto.precio * (1 - transferPct / 100) : null
  const { slug } = router.query as { slug: string }
  const [hov, setHov] = useState(false)
  // Color en preview (hover o click sobre un swatch, ver Swatches más
  // arriba) — cambia la foto mostrada en la card sin tocar nada de lo que
  // se compraría (eso lo resuelve el picker real al agregar). Se limpia al
  // sacar el mouse de la fila de swatches, no de la card entera.
  const [valorMostrado, setValorMostrado] = useState<string | null>(null)
  const opcionVisual = producto.variantOptions?.find(g => g.isVisual)
  const varianteMostrada = opcionVisual?.values.find(v => v.value === valorMostrado)
  const imgMostrada = varianteMostrada?.imageUrl ?? producto.imgUrl
  // Hover de la CARD ENTERA (no un swatch puntual) pasa a la segunda foto
  // real del producto, si tiene una — pedido explícito del dueño ("si pasas
  // el mouse por encima se pone la imagen secundaria, o de variante, si es
  // que posee"). El swatch de color manda cuando está activo (es una
  // elección explícita del cliente, no solo pasar el mouse por la card) —
  // por eso el segundo `img` de abajo solo se muestra con `!valorMostrado`.
  const hoverMuestraSegunda = hov && !valorMostrado && !!producto.imgUrl2
  const { agregar } = useCart()
  // Cuál de las dos acciones está en vuelo (ambas piden el detalle al backend
  // antes de poder hacer nada) — bloquea las dos, para que un doble click no
  // agregue dos veces ni dispare las dos cosas a la vez.
  const [ocupado, setOcupado] = useState<'agregar' | 'comprar' | null>(null)
  const [agregado, setAgregado] = useState(false)
  // Se tocó "Agregar"/"Comprar ahora" pero ya no quedaba nada más para sumar
  // (el carrito ya tenía TODO el stock disponible de esta variante) — mismo
  // criterio de "avisar, no fallar en silencio" del resto del carrito.
  const [sinMas, setSinMas] = useState(false)
  // Producto con opciones (talle/color/etc.) recién pedido al backend — se
  // abre el selector rápido en vez de agregar cualquiera, porque desde la
  // grilla no hay forma honesta de adivinar cuál variante quiere el cliente.
  // `modo` decide el CTA final del modal: "agregar" se queda en la grilla,
  // "comprar" sigue al checkout apenas confirma.
  const [picker, setPicker] = useState<{ detalle: StorefrontProductDetail; modo: 'agregar' | 'comprar' } | null>(null)

  // Producto SIN opciones (una sola variante): agrega directo, sin pasar por
  // el selector. Pide el detalle real recién al tocar el botón (la grilla no
  // trae variantes, solo precio/stock a nivel producto).
  async function agregarVarianteUnica(detalle: StorefrontProductDetail, modo: 'agregar' | 'comprar') {
    // Normalmente hay una sola variante acá (producto sin opciones) — si por
    // algún dato corrupto hubiera más de una, se elige siempre la misma que
    // ya usó el backend para el precio/maxQty que se está mostrando en la
    // card (ver variantePrincipal() y precioRepresentativo() en
    // storefront.service.ts), nunca "la primera que venga".
    const variante = variantePrincipal(detalle.variants)
    if (!variante || !variante.inStock) return
    const agregadas = agregar({
      id: variante.id,
      productId: detalle.id,
      nombre: detalle.name,
      variante: '',
      precio: variante.price,
      precioAnt: variante.comparePrice,
      hue: producto.hue,
      imgUrl: imagenParaVariante(detalle.images, variante.optionValues.map(ov => ov.optionValueId)),
      maxQty: variante.maxQty,
    })
    aplicarResultado(agregadas, modo)
  }

  // Feedback compartido entre el agregado directo (sin opciones) y el que
  // vuelve del selector rápido (con opciones): si no se pudo sumar nada
  // avisa "ya tenés todo", si sí, checkmark o sigue al checkout según el CTA
  // que se tocó.
  function aplicarResultado(agregadas: number, modo: 'agregar' | 'comprar') {
    if (agregadas === 0) {
      setSinMas(true)
      setTimeout(() => setSinMas(false), 1800)
      return
    }
    if (modo === 'agregar') {
      setAgregado(true)
      setTimeout(() => setAgregado(false), 1400)
    } else {
      router.push(`/tienda/${slug}/checkout/datos`)
    }
  }

  async function accionar(modo: 'agregar' | 'comprar', e: React.MouseEvent) {
    e.stopPropagation()
    if (ocupado) return
    setOcupado(modo)
    try {
      const detalle = await getStorefrontProduct(slug, producto.id)
      if (detalle.options.length > 0) {
        setPicker({ detalle, modo })
      } else {
        await agregarVarianteUnica(detalle, modo)
      }
    } catch {
      // Sin conexión/producto ya no existe: no rompe la navegación normal de
      // la card, el cliente puede seguir mirando el catálogo igual.
    } finally {
      setOcupado(null)
    }
  }

  // La ficha es un ENLACE de verdad (un <a> que cubre la tarjeta, ver
  // EnlaceProducto): así el navegador ofrece "Abrir en pestaña nueva" para la
  // ficha, con clic derecho en escritorio y mantener apretado en el celular,
  // y no "Abrir imagen en pestaña nueva" como pasaba cuando la tarjeta era un
  // <div> con onClick. Si el clic cae sobre el enlace, lo resuelve él (Next lo
  // navega sin recargar y con ctrl/cmd/clic del medio abre otra pestaña); si
  // cae sobre algo decorativo por encima de él (una etiqueta, el contador), se
  // navega igual, como siempre.
  const hrefProducto = `/tienda/${slug}/producto/${producto.id}`
  const irAlProducto = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('a')) return
    router.push(hrefProducto)
  }
  // Clic con la ruedita: sobre el <a> que cubre la tarjeta el navegador ya abre
  // pestaña nueva solo; esto cubre lo que queda POR ENCIMA de él (etiquetas,
  // contador, zonas decorativas), donde no pasaba nada. Los botones y enlaces
  // propios de la tarjeta se dejan en paz. El mousedown del medio se frena
  // para que no arranque el autoscroll del navegador en lugar de abrir.
  const esZonaPropia = (e: React.MouseEvent) => !!(e.target as HTMLElement).closest('a, button')
  const abrirEnPestana = (e: React.MouseEvent) => {
    if (e.button !== 1 || esZonaPropia(e)) return
    e.preventDefault()
    window.open(hrefProducto, '_blank', 'noopener')
  }
  const frenarAutoscroll = (e: React.MouseEvent) => {
    if (e.button === 1 && !esZonaPropia(e)) e.preventDefault()
  }
  const enlace = slug ? <EnlaceProducto href={hrefProducto} nombre={producto.nombre} /> : null

  const handleAdd = (e: React.MouseEvent) => accionar('agregar', e)
  // Mismo destino que el "Comprar ahora" del detalle de producto
  // (ProductoDetalle.tsx): agrega y va derecho a cargar los datos de envío.
  // OJO: el checkout cobra TODO el carrito, no solo este producto — es el
  // mismo criterio que ya tenía el detalle, no una regla nueva de la card.
  const handleBuyNow = (e: React.MouseEvent) => accionar('comprar', e)

  if (layout === 'list') {
    return (
      <>
      <div
        className="orb-pcard-raiz orb-plist"
        onClick={irAlProducto} onAuxClick={abrirEnPestana} onMouseDown={frenarAutoscroll}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          position: 'relative',
          display: 'flex', alignItems: 'center', gap: 14, padding: 10,
          background: 'var(--color-bg)',
          border: `1px solid ${hov ? 'var(--color-border-strong)' : 'var(--color-border)'}`,
          borderRadius: 12, cursor: 'pointer',
          boxShadow: hov ? '0 6px 18px rgba(15,23,42,0.08)' : 'none',
          transition: 'box-shadow 200ms ease, border-color 200ms ease',
        }}
      >
        {enlace}
        <ProdImage hue={producto.hue} imgUrl={imgMostrada} radius={9} className="orb-plist-img" style={{ width: 76, height: 76, flexShrink: 0 }} />

        <div className="orb-plist-info" style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <div className="orb-plist-nombre" style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {producto.nombre}
            </div>
            {producto.badge && (() => {
              const { bg, color } = badgeColor(producto.badge)
              return <span style={{ flexShrink: 0, height: 18, padding: '0 7px', borderRadius: 999, background: bg, color, fontSize: 9.5, fontWeight: 700 }}>{producto.badge}</span>
            })()}
            {producto.lowStock && <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 600, color: '#D97706' }}>Últimas unidades</span>}
          </div>
          {textoVariantes(producto.variantOptions, true) && (
            <div style={{ marginTop: -2, marginBottom: 3 }}>
              <VariantesTexto de={producto} sinVisuales tamano={11.5} />
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
              {/* "Desde" — variantes con precio distinto (ver priceTo en
                  storefront.service.ts): un prefijo corto en vez de mostrar el
                  rango completo, para no arriesgar el wrap documentado más
                  abajo con "Comprar ahora"/"Agregar" en columnas angostas. */}
              {producto.precioHasta != null && (
                <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted)' }}>Desde</span>
              )}
              <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{textoPrecio(producto.precio)}</span>
              {producto.precioAnt && (
                <span style={{ fontSize: 11.5, color: 'var(--color-muted)', textDecoration: 'line-through', fontFamily: '"Geist Mono", monospace' }}>{fmt(producto.precioAnt)}</span>
              )}
              <OfertaTermina hasta={producto.ofertaHasta} />
            </div>
            {producto.variantOptions && (
              <VariantesCard grupos={producto.variantOptions} valorMostrado={valorMostrado} onHover={setValorMostrado} onClick={(v, e) => { e.stopPropagation(); setValorMostrado(v) }} swatchSize={18} />
            )}
          </div>
          {precioTransfer != null && (
            <div style={{ fontSize: 11, color: 'var(--color-success)', fontWeight: 600, marginTop: 2 }}>
              {fmt(precioTransfer)} con transferencia
            </div>
          )}
        </div>

        {mode !== 'SHOWCASE' && (
        <div className="orb-plist-acciones" style={{ position: 'relative', display: 'flex', gap: 8, flexShrink: 0 }}>
          {sinMas && (
            <span style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: 6, padding: '5px 8px', borderRadius: 6, background: 'var(--color-text)', color: 'var(--color-bg)', fontSize: 11, fontWeight: 600, textAlign: 'center', lineHeight: 1.3, whiteSpace: 'nowrap' }}>
              Ya tenés todo el stock en tu carrito
            </span>
          )}
          <button
            onClick={handleAdd}
            disabled={!!ocupado}
            title="Agregar al carrito"
            aria-label="Agregar al carrito"
            className="ds-hover"
            style={{ width: 38, height: 38, borderRadius: 8, background: agregado ? 'var(--color-success)' : 'var(--color-primary)', color: agregado ? '#fff' : 'var(--color-on-primary, #fff)', border: 'none', display: 'grid', placeItems: 'center', opacity: ocupado ? 0.7 : 1, flexShrink: 0 }}
          >
            {agregado ? <Check size={15} strokeWidth={2.4} /> : <ShoppingCart size={15} strokeWidth={2} />}
          </button>
          <button
            onClick={handleBuyNow}
            disabled={!!ocupado}
            className="ds-hover orb-plist-comprar"
            style={{ height: 38, padding: '0 14px', borderRadius: 8, background: 'transparent', color: 'var(--color-text)', border: '1px solid var(--color-border)', fontSize: 13, fontWeight: 600, opacity: ocupado ? 0.7 : 1, whiteSpace: 'nowrap' }}
          >
            Comprar ahora
          </button>
        </div>
        )}
      </div>

      {picker && (
        <VariantPickerModal
          producto={picker.detalle}
          hue={producto.hue}
          modo={picker.modo}
          onClose={() => setPicker(null)}
          onDone={agregadas => { const modo = picker.modo; setPicker(null); aplicarResultado(agregadas, modo) }}
        />
      )}
      </>
    )
  }

  // ── Tarjeta con el vocabulario de una plantilla de Home ───────────────────
  // Misma funcionalidad que la de abajo (agregar, picker de variante, badges,
  // navegación); lo único que cambia es con qué se pinta. Reusa las clases
  // .pl-card/.pl-media de la plantilla (levantada al hover, zoom lento de la
  // foto y crossfade a la segunda) para que el movimiento sea el mismo que en
  // el preview del panel, no una imitación.
  if (tema) {
    const altoFoto = alto ?? 290
    // Con un swatch elegido manda esa foto: la segunda foto al hover es un
    // "mirá el reverso", no debe pisar una elección explícita del cliente.
    const segundaFoto = !valorMostrado ? producto.imgUrl2 : null
    return (
      <>
      <div
        className="orb-pcard-grupo orb-pcard-raiz pl-card"
        onClick={irAlProducto} onAuxClick={abrirEnPestana} onMouseDown={frenarAutoscroll}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          position: 'relative',
          background: tema.surf, color: tema.text, fontFamily: tema.fb,
          // A sangre: sin radio ni sombra, apenas una línea que la separa de
          // la vecina — así la fila entera se lee como una sola pieza, que es
          // lo que pide la grilla de la plantilla.
          border: sangre ? 'none' : `1px solid ${tema.border}`,
          borderRight: sangre ? `1px solid ${tema.border}` : undefined,
          borderRadius: sangre ? 0 : tema.radio,
          boxShadow: sangre ? 'none' : tema.sombra,
          overflow: 'hidden', display: 'flex', flexDirection: 'column', height: '100%',
          cursor: 'pointer',
        }}
      >
        {enlace}
        {/* ── Foto ──
            `contain` con inset, no `cover` como la maqueta: las fotos reales
            de un catálogo no tienen un estándar de recorte entre productos
            (ver la decisión documentada en Thumb.tsx) y `cover` les come la
            mitad a las verticales. Lo que sí se respeta es el ALTO que pide
            la plantilla, que es lo que hace que la fila quede pareja.
            Inset del 2% (antes 6%, mismo cambio que ya se hizo en la card
            por defecto más abajo) — pedido explícito: "las imágenes de los
            productos de top ventas se vean más grande" en la plantilla
            (acá, Más vendidos usa un `alto` más chico que Destacados por
            diseño — 215px vs 290px — así que la foto se notaba mucho más
            apretada dentro de esa caja). */}
        <div
          className="pl-media"
          style={{
            position: 'relative', height: altoFoto, flexShrink: 0,
            background: imgMostrada ? tema.soft : thumbGradient(producto.hue),
          }}
        >
          {imgMostrada && (
            <img className="pl-a" src={imgMostrada} alt="" loading="lazy" decoding="async" style={{ position: 'absolute', inset: '2%', width: '96%', height: '96%', objectFit: 'contain' }} />
          )}
          {/* La opacidad la maneja .pl-b/.pl-card:hover del CSS de la
              plantilla, no un estilo inline: si se pisa acá, el crossfade
              deja de existir. */}
          {segundaFoto && (
            <img className="pl-b" src={segundaFoto} alt="" loading="lazy" decoding="async" style={{ inset: '2%', width: '96%', height: '96%', objectFit: 'contain' }} />
          )}

          {producto.badge && (() => {
            const { bg, color } = badgeColor(producto.badge)
            return (
              <span style={{
                position: 'absolute', top: 12, left: 12, zIndex: 3,
                background: bg, color, fontSize: 11, fontWeight: 700, padding: '5px 10px',
                borderRadius: tema.radio === 0 ? 0 : 7, boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
              }}>
                {producto.badge}
              </span>
            )
          })()}

          {rank !== undefined && (
            <span style={{
              position: 'absolute', top: 12, left: producto.badge ? 'auto' : 12, right: producto.badge ? 12 : 'auto', zIndex: 3,
              width: 24, height: 24, borderRadius: '50%', background: 'rgba(15,23,42,0.80)',
              color: '#fff', fontSize: 10, fontWeight: 700, display: 'grid', placeItems: 'center',
              fontFamily: '"Geist Mono", monospace',
            }}>
              {rank}
            </span>
          )}

          {/* El "quedan pocas" de la maqueta, con el dato real (nunca la
              cantidad exacta — no se expone stock al público). */}
          {producto.lowStock && (
            <span style={{
              position: 'absolute', bottom: 12, right: 12, zIndex: 3,
              background: 'rgba(185,28,28,0.94)', color: '#fff', fontSize: 10.5, fontWeight: 700,
              padding: '4px 9px', borderRadius: tema.radio === 0 ? 0 : 5,
            }}>
              Últimas unidades
            </span>
          )}

          <FlechaFicha fondo={tema.bg} color={tema.text} />

          {/* Lo que la maqueta NO tiene y Órbita sí: agregar al carrito sin
              entrar al producto. Mismos íconos flotantes que la tarjeta por
              defecto (misma clase, mismo deslizado al hover). */}
          {mode !== 'SHOWCASE' && (
            <div className="orb-pcard-floating" style={{ position: 'absolute', top: '4%', right: '4%', zIndex: 3, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button
                className="orb-pcard-accion"
                onClick={handleAdd}
                disabled={!!ocupado}
                title="Agregar al carrito"
                aria-label="Agregar al carrito"
                style={{
                  width: 40, height: 40, borderRadius: '50%', border: 'none', cursor: ocupado ? 'default' : 'pointer',
                  background: agregado ? 'var(--color-success)' : tema.bg,
                  color: agregado ? '#fff' : tema.text,
                  display: 'grid', placeItems: 'center', opacity: ocupado ? 0.7 : 1,
                  transition: 'transform 260ms ease, box-shadow 200ms ease, background 150ms, color 150ms',
                }}
                onMouseEnter={e => { if (!agregado) { e.currentTarget.style.background = tema.primary; e.currentTarget.style.color = tema.onPrimary } }}
                onMouseLeave={e => { if (!agregado) { e.currentTarget.style.background = tema.bg; e.currentTarget.style.color = tema.text } }}
              >
                {agregado ? <Check size={17} strokeWidth={2.4} /> : <ShoppingCart size={17} strokeWidth={2} />}
              </button>
              <div
                aria-hidden
                className="orb-pcard-accion"
                style={{
                  width: 40, height: 40, borderRadius: '50%', background: tema.bg, color: tema.text,
                  display: 'grid', placeItems: 'center', transitionDelay: '60ms',
                  transition: 'transform 260ms ease, box-shadow 200ms ease',
                }}
              >
                <Eye size={17} strokeWidth={2} />
              </div>
            </div>
          )}

          {sinMas && (
            <span style={{
              position: 'absolute', bottom: 12, left: 12, right: 12, zIndex: 3,
              padding: '6px 9px', borderRadius: tema.radio === 0 ? 0 : 8,
              background: 'rgba(15,23,42,0.92)', color: '#fff',
              fontSize: 11, fontWeight: 600, textAlign: 'center', lineHeight: 1.3,
            }}>
              Ya tenés todo el stock disponible en tu carrito
            </span>
          )}
        </div>

        {/* ── Info ── Mismo orden y pesos que la maqueta (nombre, después
            precio con el anterior tachado al lado), SIN estrellas: Órbita no
            tiene valoraciones y no se inventan. */}
        <div style={{ padding: sangre ? '14px 16px 20px' : 14, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
          {producto.cat && (
            <div style={{ fontSize: 10.5, fontWeight: 700, color: tema.muted, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
              {producto.cat}
            </div>
          )}

          <div style={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.3 }}>
            {producto.nombre}
            <VariantesTexto de={producto} t={tema} sinVisuales />
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            {producto.precioAnt && (
              <span style={{ fontSize: 12.5, color: tema.muted, textDecoration: 'line-through' }}>{fmt(producto.precioAnt)}</span>
            )}
            {producto.precioHasta != null && (
              <span style={{ fontSize: 11, fontWeight: 600, color: tema.muted }}>Desde</span>
            )}
            <span style={{ fontSize: 18, fontWeight: 800 }}>{textoPrecio(producto.precio)}</span>
            {/* Toma el color del tema de la plantilla, no el rojo de error del
                storefront: en una plantilla oscura ese rojo no se lee. */}
            <OfertaTermina hasta={producto.ofertaHasta} color={tema.primary} />
          </div>

          {precioTransfer != null && (
            <div style={{ fontSize: 11.5, color: 'var(--color-success)', fontWeight: 600 }}>
              {fmt(precioTransfer)} con transferencia
            </div>
          )}

          {/* Los colores de la maqueta, pero con las fotos reales de cada
              variante — la lógica ya existía (VariantesCard, la usa el layout
              'list'), acá solo se la pinta con el tema.
              swatchSize 22 (antes 16, pedido explícito: "más grande la
              selección de variaciones") — es el default del componente, más
              grande incluso que el del layout 'list' (18), que tiene mucho
              menos aire alrededor por ser una fila angosta. */}
          {producto.variantOptions && (
            <VariantesCard
              grupos={producto.variantOptions}
              valorMostrado={valorMostrado}
              onHover={setValorMostrado}
              onClick={(v, e) => { e.stopPropagation(); setValorMostrado(v) }}
              swatchSize={22}
              borde={tema.border}
              activo={tema.primary}
            />
          )}

          {mode !== 'SHOWCASE' && (
            <button
              onClick={handleBuyNow}
              disabled={!!ocupado}
              className="ds-hover"
              style={{
                marginTop: 'auto', alignSelf: 'flex-start',
                height: 30, padding: '0 14px',
                borderRadius: tema.radio === 0 ? 0 : 999,
                background: 'transparent', color: tema.text,
                border: `1px solid ${tema.border}`,
                fontSize: 11.5, fontWeight: 700, fontFamily: tema.fb,
                letterSpacing: '0.02em', cursor: ocupado ? 'default' : 'pointer',
                opacity: ocupado ? 0.7 : 1, whiteSpace: 'nowrap',
              }}
            >
              Comprar ahora
            </button>
          )}
        </div>
      </div>

      {picker && (
        <VariantPickerModal
          producto={picker.detalle}
          hue={producto.hue}
          modo={picker.modo}
          onClose={() => setPicker(null)}
          onDone={agregadas => { const modo = picker.modo; setPicker(null); aplicarResultado(agregadas, modo) }}
        />
      )}
      </>
    )
  }

  return (
    <>
    {/* Íconos flotantes (bolsa/ojo) que deslizan desde afuera de la foto al
        hover — reglas .orb-pcard-accion/.orb-pcard-grupo en globals.css (una
        sola vez ahí, no repetidas por cada card de la grilla). Solo en
        dispositivos con hover de verdad: en touch quedan visibles siempre,
        ver el comentario en globals.css. */}
    <div
      className="orb-pcard-grupo orb-pcard-raiz"
      onClick={irAlProducto} onAuxClick={abrirEnPestana} onMouseDown={frenarAutoscroll}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{ position: 'relative', cursor: 'pointer' }}
    >
      {enlace}
      {/* ── Imagen ──
          Pedido explícito del dueño: "quiero tener el diseño de esta
          referencia" — no solo la mecánica (aspectRatio/crossfade, ya
          hecho), la CARD entera: sin caja con borde, imagen más grande y
          protagonista, acciones como íconos flotantes sobre la foto en vez
          de un renglón de botones fijo abajo. aspectRatio 3:4 (no un alto
          fijo en px): escala sola con cualquier ancho de columna.
          object-fit:cover a propósito acá — distinto de ProdImage.tsx
          (ficha de producto, siempre contain, ver Thumb.tsx): ahí SÍ importa
          que la prenda nunca se recorte por más que el contenedor no sea
          cuadrado; en la grilla del catálogo el dueño prefiere la card
          "llena" — el estandarizador de encuadre (imageStandardizer.ts) le
          da a cada foto un margen parejo antes de subirla, así que el
          recorte de cover es leve y consistente entre productos, no la
          diferencia brusca que tenía sentido evitar antes de que existiera
          ese estándar.
          Inset del 2% (antes 6%): pedido explícito, "las imágenes no
          ocupan todo el espacio del product card que tienen, lo veo muy
          chiquito" — sigue habiendo un margen mínimo para que el fondo
          neutro respire alrededor, pero la foto ahora es la que manda. */}
      <div style={{
        position: 'relative', width: '100%', aspectRatio: '3 / 4', overflow: 'hidden', borderRadius: 16,
        background: imgMostrada ? 'var(--color-surface)' : thumbGradient(producto.hue),
      }}>
        {imgMostrada && (
          <img
            className="orb-pcard-img"
            src={imgMostrada} alt=""
            loading="lazy" decoding="async"
            style={{
              position: 'absolute', inset: '2%', width: '96%', height: '96%', objectFit: 'cover',
              opacity: hoverMuestraSegunda ? 0 : 1,
            }}
          />
        )}

        {/* Segunda foto real (hover de la card, ver hoverMuestraSegunda) —
            si el producto tiene más de una foto cargada. Sin foto real
            ninguna, cae al degradé de fallback de siempre (hue2) más abajo. */}
        {producto.imgUrl2 && (
          <img
            className="orb-pcard-img"
            src={producto.imgUrl2} alt=""
            loading="lazy" decoding="async"
            style={{
              position: 'absolute', inset: '2%', width: '96%', height: '96%', objectFit: 'cover',
              opacity: hoverMuestraSegunda ? 1 : 0,
            }}
          />
        )}

        {/* Segunda imagen (hover) — solo para el degradé de fallback, no tiene
            sentido con una foto real (no hay una "segunda foto" garantizada). */}
        {!producto.imgUrl && producto.hue2 !== undefined && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 1,
            background: thumbGradientAlt(producto.hue2),
            opacity: hov ? 1 : 0,
            transition: 'opacity 420ms ease',
          }} />
        )}

        {/* Rank overlay */}
        {rank !== undefined && (
          <span style={{
            position: 'absolute', top: 10, left: 10, zIndex: 3,
            width: 24, height: 24, borderRadius: '50%',
            background: 'rgba(15,23,42,0.80)', backdropFilter: 'blur(4px)',
            color: '#fff', fontSize: 10, fontWeight: 700,
            display: 'grid', placeItems: 'center',
            fontFamily: '"Geist Mono", monospace',
          }}>
            {rank}
          </span>
        )}

        {/* Badge top-left (solo si no hay rank, o usamos posición diferente) */}
        {producto.badge && rank === undefined && (() => {
          const { bg, color } = badgeColor(producto.badge)
          return (
            <span style={{
              position: 'absolute', top: 10, left: 10, zIndex: 3,
              height: 23, padding: '0 9px', borderRadius: 999,
              background: bg, color,
              fontSize: 10, fontWeight: 700, letterSpacing: '0.04em',
              display: 'inline-flex', alignItems: 'center',
              fontFamily: producto.badge.startsWith('−') ? '"Geist Mono", monospace' : 'inherit',
            }}>
              {producto.badge}
            </span>
          )
        })()}

        {/* Badge cuando hay rank (arriba a la derecha del rank) */}
        {producto.badge && rank !== undefined && (() => {
          const { bg, color } = badgeColor(producto.badge)
          return (
            <span style={{
              position: 'absolute', top: 10, left: 42, zIndex: 3,
              height: 23, padding: '0 9px', borderRadius: 999,
              background: bg, color,
              fontSize: 10, fontWeight: 700, letterSpacing: '0.04em',
              display: 'inline-flex', alignItems: 'center',
              fontFamily: producto.badge.startsWith('−') ? '"Geist Mono", monospace' : 'inherit',
            }}>
              {producto.badge}
            </span>
          )
        })()}

        {/* Stock bajo — badge abajo izquierda. Nunca la cantidad exacta (no
            se expone stock real al público, ver storefront.service.ts):
            solo avisa que queda poco, gateado por showLowStock. */}
        {producto.lowStock && (
          <span style={{
            position: 'absolute', bottom: 10, left: 10, zIndex: 3,
            height: 22, padding: '0 8px', borderRadius: 999,
            background: '#D97706',
            color: '#fff', fontSize: 10, fontWeight: 700,
            display: 'inline-flex', alignItems: 'center', gap: 4,
          }}>
            Últimas unidades
          </span>
        )}

        {/* Acciones flotantes — bolsa (agregar) + ojo (ver detalle), apiladas
            verticalmente sobre la esquina superior derecha de la foto, tal
            cual la referencia. El ojo es decorativo (aria-hidden): la card
            entera ya navega al detalle con el click, no hace falta un
            segundo control clickeable que haga lo mismo.

            top/right en % (no px fijos) — bug real, reportado con captura:
            con la imagen ahora mucho más alta (aspectRatio 3:4, antes un
            alto chico en px), un offset fijo de 10px quedaba pegado
            literalmente en la esquina, sin ninguna relación con lo grande
            que se veía la foto. En % escala junto con la caja, se ve bien
            tanto en una card angosta de grilla como en una columna única de
            celular (mucho más alta). De paso, un poco más grandes (34→40px)
            — el pedido del dueño, "capaz que sea la solución": ayuda solas,
            se sienten menos como puntitos perdidos en la esquina. */}
        <FlechaFicha />

        {mode !== 'SHOWCASE' && (
          <div className="orb-pcard-floating" style={{ position: 'absolute', top: '4%', right: '4%', zIndex: 3, display: 'flex', flexDirection: 'column', gap: 9 }}>
            <button
              className="orb-pcard-accion"
              onClick={handleAdd}
              disabled={!!ocupado}
              title="Agregar al carrito"
              aria-label="Agregar al carrito"
              style={{
                width: 40, height: 40, borderRadius: '50%', border: 'none', cursor: ocupado ? 'default' : 'pointer',
                background: agregado ? 'var(--color-success)' : '#fff',
                color: agregado ? '#fff' : '#0F172A',
                display: 'grid', placeItems: 'center',
                opacity: ocupado ? 0.7 : 1,
                // box-shadow NO va acá — vive en .orb-pcard-accion
                // (globals.css) a propósito: tiene que apagarse junto con
                // el translateX en el estado "escondido" del hover, si no
                // se filtra fuera de la foto y se nota contra la card de al
                // lado (bug real, ver el comentario en globals.css).
                transition: 'transform 260ms ease, box-shadow 200ms ease, background 150ms, color 150ms',
              }}
              onMouseEnter={e => { if (!agregado) { e.currentTarget.style.background = 'var(--color-primary)'; e.currentTarget.style.color = 'var(--color-on-primary, #fff)' } }}
              onMouseLeave={e => { if (!agregado) { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#0F172A' } }}
            >
              {agregado ? <Check size={17} strokeWidth={2.4} /> : <ShoppingCart size={17} strokeWidth={2} />}
            </button>
            <div
              aria-hidden
              className="orb-pcard-accion"
              style={{
                width: 40, height: 40, borderRadius: '50%',
                background: '#fff', color: '#0F172A', display: 'grid', placeItems: 'center',
                transitionDelay: '60ms',
                // box-shadow: mismo motivo que el botón de arriba, ver el
                // comentario ahí y en globals.css.
                transition: 'transform 260ms ease, box-shadow 200ms ease',
              }}
            >
              <Eye size={17} strokeWidth={2} />
            </div>
          </div>
        )}

        {/* Ya tenés todo el stock disponible en el carrito — mismo criterio
            de avisar en vez de fallar en silencio que el resto del carrito. */}
        {sinMas && (
          <span style={{
            position: 'absolute', bottom: 10, left: 10, right: 10, zIndex: 3,
            padding: '6px 9px', borderRadius: 8,
            background: 'rgba(15,23,42,0.92)', color: '#fff',
            fontSize: 11, fontWeight: 600, textAlign: 'center', lineHeight: 1.3,
          }}>
            Ya tenés todo el stock disponible en tu carrito
          </span>
        )}
      </div>

      {/* ── Info ── Categoría en versalitas chicas, arriba del nombre — la
          referencia lo hace así y acá no existía ningún dato de categoría en
          la card (Producto.cat ya se traía, no se mostraba en ningún lado). */}
      {/* Espaciado compactado — pedido explícito del dueño con captura:
          "que no haya tanto espaciado" entre la foto y la info. Antes:
          paddingTop 14, +4 bajo la categoría, +6 bajo el nombre, +30 de piso
          en el renglón del precio — cada uno chico por separado, pero
          sumados se sentían como un salto grande y vacío. Ahora más ajustado
          en los cuatro puntos a la vez. minHeight del nombre se mantiene
          (reserva 2 líneas para que la grilla no salte entre cards con
          nombres de largo distinto), solo se recortó su alrededor. */}
      <div style={{ paddingTop: 10 }}>
        {producto.cat && (
          <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 3 }}>
            {producto.cat}
          </div>
        )}

        <div style={{
          fontSize: 15, fontWeight: 600, color: 'var(--color-text)', fontFamily: 'var(--font-heading, inherit)',
          lineHeight: 1.3, minHeight: 39,
          display: '-webkit-box', WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical', overflow: 'hidden',
          marginBottom: 4,
        }}>
          {producto.nombre}
        </div>
        {/* Fuera del nombre: el nombre va recortado a 2 líneas (line-clamp) y
            adentro esta línea quedaría oculta justo en los nombres largos. */}
        {textoVariantes(producto.variantOptions, true) && (
          <div style={{ marginTop: -2, marginBottom: 6 }}>
            <VariantesTexto de={producto} sinVisuales tamano={12.5} />
          </div>
        )}

        {/* flexWrap: si en una columna muy angosta no entran precio +
            "Comprar ahora" en la misma línea (los dos ahora con flexShrink:0
            para que ninguno se corte a la mitad, ver más abajo), el botón
            cae a su propia línea entera en vez de superponerse o recortarse. */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24, flexWrap: 'wrap' }}>
          {/* flexShrink:0 + nowrap en los dos precios — sin esto, en una
              columna angosta con "Comprar ahora" al lado, el precio podía
              partirse a la mitad ("$" en una línea, "70.500" en la
              siguiente): encontrado renderizando la card a 240px de ancho,
              no leyendo el código. El precio es el dato más importante de
              la card, nunca tiene que ceder espacio. */}
          {/* flexWrap + rowGap: cada precio sigue siendo indivisible (nowrap), pero
              el tachado puede bajar de línea. Sin esto, "$ 292.499,25 $ 389.999" era
              un bloque de 226px que estiraba la columna de la grilla de 2 y ensanchaba
              toda la página en el celular (reportado 29/09). flexShrink 1: el bloque
              puede ceder al ancho de la tarjeta; lo que no cede son los precios. */}
          <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 7, rowGap: 0, minWidth: 0, flexShrink: 1 }}>
            {producto.precioHasta != null && (
              <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>Desde</span>
            )}
            <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace', whiteSpace: 'nowrap' }}>
              {textoPrecio(producto.precio)}
            </span>
            {producto.precioAnt && (
              <span style={{ fontSize: 12, color: 'var(--color-muted)', textDecoration: 'line-through', fontFamily: '"Geist Mono", monospace', whiteSpace: 'nowrap' }}>
                {fmt(producto.precioAnt)}
              </span>
            )}
          </div>

          {mode !== 'SHOWCASE' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              {/* Ícono de agregar al carrito — SOLO mobile (.orb-pcard-cart-inline,
                  ver globals.css), reemplazando ahí a los íconos flotantes de
                  arriba (bolsa/ojo), que en columna angosta se sacan del todo.
                  Mismo agregar() de siempre (handleAdd), no navega. */}
              <button
                className="orb-pcard-cart-inline ds-hover"
                onClick={handleAdd}
                disabled={!!ocupado}
                title="Agregar al carrito"
                aria-label="Agregar al carrito"
                style={{
                  display: 'none', flexShrink: 0, width: 28, height: 28, borderRadius: '50%',
                  background: agregado ? 'var(--color-success)' : 'var(--color-surface)',
                  color: agregado ? '#fff' : 'var(--color-text)',
                  border: `1px solid ${agregado ? 'transparent' : 'var(--color-border)'}`,
                  alignItems: 'center', justifyContent: 'center',
                  opacity: ocupado ? 0.7 : 1,
                }}
              >
                {agregado ? <Check size={13} strokeWidth={2.4} /> : <ShoppingCart size={13} strokeWidth={2} />}
              </button>

              {/* "Comprar ahora" — la acción rápida de compra que ya tenía la
                  card, reubicada como pill chico junto al precio (mismo lugar
                  que el "Agregar" chico de la referencia) en vez del botón
                  ancho de siempre. Sigue abriendo el picker de variante si
                  corresponde (accionar() ya lo maneja, sin cambios ahí). */}
              <button
                onClick={handleBuyNow}
                disabled={!!ocupado}
                className="ds-hover"
                style={{
                  flexShrink: 0, height: 28, padding: '0 11px', borderRadius: 999,
                  background: 'transparent', color: 'var(--color-text)',
                  border: '1px solid var(--color-border)', fontSize: 11.5, fontWeight: 600,
                  opacity: ocupado ? 0.7 : 1, whiteSpace: 'nowrap',
                }}
              >
                Comprar ahora
              </button>
            </div>
          )}
        </div>

        {/* En su propio renglón y no al lado del precio: en el catálogo a 390px
            la grilla es de DOS columnas (~145px por card) y ahí "Termina en 2d
            4h" se cortaba contra el borde. El precio y el botón de compra
            mandan en esa fila; la urgencia es un dato secundario y puede
            ocupar la línea de abajo entera. */}
        <OfertaTermina hasta={producto.ofertaHasta} />

        {precioTransfer != null && (
          <div style={{ fontSize: 11.5, color: 'var(--color-success)', fontWeight: 600, marginTop: 4 }}>
            {fmt(precioTransfer)} con transferencia
          </div>
        )}

        {/* Los swatches de color NO se muestran acá abajo a propósito —
            pedido explícito del dueño: "sacá los íconos de colores abajo,
            la card queda muy larga". El layout 'list' (fila angosta, no
            compite por alto) los sigue mostrando sin cambios, ver más
            arriba. El swatch de color sigue funcionando igual como forma de
            PREVISUALIZAR una variante — pasar el mouse por la card entera
            ya cicla a la 2da foto real si existe (hoverMuestraSegunda);
            elegir el color de verdad sigue viviendo en el picker real al
            tocar "Agregar"/"Comprar ahora". */}
      </div>
    </div>

    {picker && (
      <VariantPickerModal
        producto={picker.detalle}
        hue={producto.hue}
        modo={picker.modo}
        onClose={() => setPicker(null)}
        onDone={agregadas => { const modo = picker.modo; setPicker(null); aplicarResultado(agregadas, modo) }}
      />
    )}
    </>
  )
}
