// Barra fija de abajo con el pedido en curso: "Tu pedido · 2 productos ·
// $ 48.000" y los botones para seguir (Ver pedido / Comprar ahora).
//
// Por qué existe: mucha gente agregaba un producto y no sabía cómo seguir. El
// único camino al carrito era el ícono del header —chico, arriba, fuera de
// la vista después de bajar por el catálogo— y el tilde verde del botón
// "Agregar" dura un segundo y no dice qué hacer después.
//
// La dibuja StorefrontChrome, así que sale en todas las páginas de la tienda
// sin tocar ninguna. No sale:
//  - con el carrito vacío (los números son los del carrito real, CartContext);
//  - en el carrito ni en el checkout (ya estás ahí);
//  - en modo vitrina (SHOWCASE): no hay carrito.
//
// Colores: los de la tienda o de la plantilla activa, nunca fijos. La barra
// usa el color de TEXTO del tema como fondo y el de FONDO como letra —una
// superficie invertida, oscura en un tema claro y clara en uno oscuro— y el
// botón principal es el primario. Si el primario casi no se distingue del
// fondo de la barra (una plantilla con primario negro, por ejemplo), el botón
// pasa a usar el color de fondo de la tienda para no desaparecer.
//
// Convive con lo que ya flota: mientras está a la vista, el botón de WhatsApp
// y el aviso de "Fulano compró…" suben para no quedar tapados (clase en
// <html>, ver CSS más abajo). El carrito lateral y los modales van por encima.

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { ShoppingCart, ChevronRight } from 'lucide-react'
import { useCart } from '@/lib/storefront/CartContext'
import { fmt } from '@/lib/storefront/utils'

type Props = {
  // Base de las rutas de la tienda (`/tienda/<slug>`).
  base: string
  // Falso en vitrina, en el carrito y en el checkout — lo decide Chrome.
  habilitada: boolean
}

// Rutas en las que la barra no tiene sentido: ya estás comprando.
export function esRutaDeCompra(pathname: string): boolean {
  return /\/(carrito|checkout)(\/|$)/.test(pathname)
}

export function textoResumen(cantidad: number, total: number): string {
  return `${cantidad} ${cantidad === 1 ? 'producto' : 'productos'} · ${fmt(total)}`
}

// ── Contraste del botón principal contra la barra ──────────────────────────
// Lee los colores resueltos del tema. Solo entiende hex y rgb(); si el tema
// trae otra cosa (un color-mix, por ejemplo) se deja el primario como está.
function rgbDe(c: string): [number, number, number] | null {
  const v = c.trim()
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map(x => x + x).join('') : hex[1]
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
  }
  const rgb = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  return null
}

function luminancia([r, g, b]: [number, number, number]): number {
  const canal = (x: number) => {
    const s = x / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
}

export function contraste(a: string, b: string): number | null {
  const ca = rgbDe(a)
  const cb = rgbDe(b)
  if (!ca || !cb) return null
  const la = luminancia(ca)
  const lb = luminancia(cb)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

// Por debajo de esto el botón se pierde contra la barra.
const CONTRASTE_MINIMO = 1.8

const CSS = `
.sf-bp{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:58;
  width:min(560px,calc(100vw - 24px));min-height:64px;box-sizing:border-box;
  display:flex;align-items:center;gap:12px;padding:10px 10px 10px 16px;border-radius:16px;
  background:var(--color-text);color:var(--color-bg);font-family:inherit;
  box-shadow:0 14px 36px rgba(0,0,0,.24);
  transform:translate(-50%,0);opacity:1;visibility:visible;
  transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s ease,visibility 0s linear 0s}
.sf-bp[data-oculta="true"]{transform:translate(-50%,calc(100% + 40px));opacity:0;visibility:hidden;
  transition:transform .24s ease,opacity .2s ease,visibility 0s linear .24s}
.sf-bp-ico{flex-shrink:0;display:grid;place-items:center;width:36px;height:36px}
.sf-bp-ico.salta{animation:sfBpSalta .32s ease}
@keyframes sfBpSalta{0%{transform:scale(1)}40%{transform:scale(1.18)}100%{transform:scale(1)}}
.sf-bp-txt{min-width:0;flex:1;line-height:1.25}
.sf-bp-tit{font-size:15px;font-weight:700;white-space:nowrap}
.sf-bp-res{font-size:13px;opacity:.78;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.sf-bp-acc{display:flex;align-items:center;gap:8px;flex-shrink:0;padding-left:12px;
  border-left:1px solid color-mix(in srgb,var(--color-bg) 20%,transparent)}
.sf-bp-btn{height:44px;border-radius:12px;font:inherit;font-size:14px;font-weight:700;cursor:pointer;
  display:inline-flex;align-items:center;gap:4px;white-space:nowrap;transition:background-color .15s ease,border-color .15s ease}
.sf-bp-btn:focus-visible{outline:2px solid var(--color-bg);outline-offset:2px}
.sf-bp-ver{padding:0 12px 0 18px;border:none;background:var(--color-primary);color:var(--color-on-primary,#fff)}
.sf-bp-ver:hover{background:var(--color-primary-h,var(--color-primary))}
.sf-bp-ver.inv{background:var(--color-bg);color:var(--color-text)}
.sf-bp-ver.inv:hover{background:color-mix(in srgb,var(--color-bg) 88%,var(--color-text))}
.sf-bp-comprar{padding:0 16px;background:transparent;color:var(--color-bg);
  border:1px solid color-mix(in srgb,var(--color-bg) 35%,transparent)}
.sf-bp-comprar:hover{border-color:var(--color-bg)}
@media (max-width:560px){.sf-bp-comprar{display:none}}
@media (max-width:640px){
  .sf-bp{bottom:calc(12px + env(safe-area-inset-bottom,0px));padding:10px 8px 10px 12px;gap:10px}
  .sf-bp-ico{width:26px}
  .sf-bp-acc{padding-left:10px}
  .sf-bp-ver{padding:0 8px 0 14px}
}
@media (max-width:380px){.sf-bp-ico{display:none}}
/* Lo que ya flota sube mientras la barra está a la vista. */
html.sf-bp-on .orb-wpp-flotante{bottom:calc(96px + env(safe-area-inset-bottom,0px)) !important}
html.sf-bp-on .orb-social-proof{bottom:calc(96px + env(safe-area-inset-bottom,0px)) !important}
html.sf-bp-on .orb-social-proof.der{bottom:calc(168px + env(safe-area-inset-bottom,0px)) !important}
@media (max-width:640px){
  html.sf-bp-on .orb-wpp-flotante{bottom:calc(88px + env(safe-area-inset-bottom,0px)) !important}
}
@media (prefers-reduced-motion:reduce){.sf-bp,.sf-bp[data-oculta="true"]{transition:none}.sf-bp-ico.salta{animation:none}}
`

export function BarraPedido({ base, habilitada }: Props) {
  const router = useRouter()
  const { items, cartCount, subtotal, descuentoTicket } = useCart()
  const visible = habilitada && cartCount > 0
  // El total que el cliente va a ver en el carrito: con el descuento sobre
  // toda la compra, si hay (los de cada producto ya vienen en el precio).
  const total = Math.max(0, subtotal - (descuentoTicket && descuentoTicket.monto > 0 ? descuentoTicket.monto : 0))

  const barraRef = useRef<HTMLDivElement>(null)
  const [invertido, setInvertido] = useState(false)
  // Un saltito del ícono cada vez que se suma algo: confirma que entró.
  const [salta, setSalta] = useState(false)
  const anterior = useRef(cartCount)

  useEffect(() => {
    if (cartCount > anterior.current && visible) {
      setSalta(true)
      const t = setTimeout(() => setSalta(false), 340)
      anterior.current = cartCount
      return () => clearTimeout(t)
    }
    anterior.current = cartCount
  }, [cartCount, visible])

  // Avisa a lo que flota (WhatsApp, aviso de compras) que tiene que subir.
  useEffect(() => {
    const raiz = document.documentElement
    if (visible) raiz.classList.add('sf-bp-on')
    else raiz.classList.remove('sf-bp-on')
    return () => raiz.classList.remove('sf-bp-on')
  }, [visible])

  // ¿Se distingue el primario de la barra? Se mira cada vez que aparece: la
  // paleta puede cambiar entre páginas (portada con plantilla, etc.).
  useEffect(() => {
    if (!visible || !barraRef.current) return
    const estilo = getComputedStyle(barraRef.current)
    const c = contraste(estilo.getPropertyValue('--color-primary'), estilo.getPropertyValue('--color-text'))
    setInvertido(c !== null && c < CONTRASTE_MINIMO)
  }, [visible])

  const hayNoDisponibles = items.some(i => i.noDisponible)
  const resumen = textoResumen(cartCount, total)

  return (
    <>
      <style>{CSS}</style>
      <div
        ref={barraRef}
        className="sf-bp"
        data-oculta={!visible}
        role="region"
        aria-label="Tu pedido"
        aria-hidden={!visible}
      >
        <span className={`sf-bp-ico${salta ? ' salta' : ''}`} aria-hidden>
          <ShoppingCart size={22} strokeWidth={1.9} />
        </span>
        <div className="sf-bp-txt">
          <div className="sf-bp-tit">Tu pedido</div>
          <div className="sf-bp-res" aria-live="polite">{resumen}</div>
        </div>
        <div className="sf-bp-acc">
          <button
            type="button"
            className="sf-bp-btn sf-bp-comprar"
            tabIndex={visible ? 0 : -1}
            // Mismo criterio que el carrito lateral: si algo ya no está
            // disponible, primero el carrito para que el cliente lo vea.
            onClick={() => router.push(hayNoDisponibles ? `${base}/carrito` : `${base}/checkout/datos`)}
          >
            Comprar ahora
          </button>
          <button
            type="button"
            className={`sf-bp-btn sf-bp-ver${invertido ? ' inv' : ''}`}
            tabIndex={visible ? 0 : -1}
            onClick={() => router.push(`${base}/carrito`)}
          >
            Ver pedido <ChevronRight size={17} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
      </div>
    </>
  )
}

// Lugar que la barra ocupa abajo, para que el final de la página (el pie) no
// quede tapado cuando está a la vista.
export function EspacioBarraPedido({ habilitada }: { habilitada: boolean }) {
  const { cartCount } = useCart()
  if (!habilitada || cartCount === 0) return null
  return <div aria-hidden style={{ height: 'calc(96px + env(safe-area-inset-bottom, 0px))' }} />
}
