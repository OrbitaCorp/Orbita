// El catálogo online en el sitio de reservas (Avanzado → Catálogo online): los
// productos que el negocio vende en el local. Es una vidriera, sin carrito: cada
// producto se pide por WhatsApp y se retira en el local o se lleva en el próximo
// turno (datos/catalogo.ts).
//
// Dos formas, una por forma de sitio, las dos con las piezas y los tokens de la
// plantilla del negocio (tu-card, tu-btn-sec, tu-h, Precio, Encabezado y las
// variables --color-*/--tu-*), así cambian solas con cada plantilla y diseño:
//
//   SeccionCatalogo  el sitio completo (HomeNegocio): una sección con tarjetas,
//                    agrupadas por categoría, con su ancla #productos.
//   CatalogoSimple   la página simple (PaginaSimple, sus cinco diseños): una
//                    lista compacta dentro de la tarjeta, debajo de los datos.
//
// De dónde salen los productos (useCatalogoSitio): en el sitio de un negocio
// real, de la config pública (SitioReal → CatalogoSitioProvider); en la demo,
// los de ejemplo del rubro si el visitante prendió la función en el panel demo.
// Apagado, sin productos disponibles o en un rubro de salud, no se dibuja nada.
import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { ChevronDown, MessageCircle, ShoppingBag, Store } from 'lucide-react'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { useNegocioDemo } from '@/modules/turnos/datos/negocio'
import {
  LINEA_RETIRO, ejemplosCatalogo, mensajePedido, ofreceCatalogo, porCategoria, productosVisibles, type Catalogo, type ProductoCatalogo,
} from '@/modules/turnos/datos/catalogo'
import { useContacto } from './ContactoDemo'
import { Encabezado, Foto, Precio, Reveal, useSitioReal } from './piezas'
import type { TemaNegocio } from './tema'

const CatalogoCtx = createContext<Catalogo | null>(null)

/** El sitio de un negocio real pone acá el catálogo de su config pública. */
export function CatalogoSitioProvider({ catalogo, children }: { catalogo: Catalogo | null; children: ReactNode }) {
  return <CatalogoCtx.Provider value={catalogo}>{children}</CatalogoCtx.Provider>
}

/** Los productos que se muestran en el sitio (vacío: la sección no aparece). */
export function useCatalogoSitio(rubro: RubroTurnos): ProductoCatalogo[] {
  const real = useSitioReal()
  const delSitio = useContext(CatalogoCtx)
  const { demo } = useNegocioDemo()
  if (!ofreceCatalogo(rubro)) return []
  if (real) return productosVisibles(delSitio)
  return demo.avanzado?.catalogo ? ejemplosCatalogo(rubro) : []
}

/** El botón de pedir: WhatsApp del negocio (en la demo, el chat simulado). Sin número cargado, no está. */
function usePedir(t: TemaNegocio) {
  const contactar = useContacto()
  if (!t.telefono.trim()) return null
  return (p: ProductoCatalogo) => contactar({ canal: 'whatsapp', texto: mensajePedido(p) })
}

function Retiro() {
  return <p className="tucat-retiro"><Store size={16} aria-hidden /> {LINEA_RETIRO}</p>
}

// ─── Sitio completo ───────────────────────────────────────────────────────────

export function SeccionCatalogo({ rubro, t }: { rubro: RubroTurnos; t: TemaNegocio }) {
  const productos = useCatalogoSitio(rubro)
  const pedir = usePedir(t)
  if (!productos.length) return null
  const grupos = porCategoria(productos)
  const conTitulos = grupos.length > 1
  // Con categorías, cada una es un h3 y el nombre de cada producto un h4; sin ellas, el nombre es el h3.
  const Titulo = conTitulos ? 'h4' : 'h3'
  return (
    <section id="productos" className="tu-cont tu-sec tu-ancla tucat" aria-label="Productos">
      <style>{CSS_CATALOGO}</style>
      <Reveal>
        <Encabezado eyebrow="Productos" titulo={<>Para llevarte <em>a casa</em></>} bajada={<>Lo que usamos en el local, para que sigas en casa. {LINEA_RETIRO}</>} />
      </Reveal>
      {grupos.map(g => (
        <div key={g.categoria ?? '-'} className="tucat-grupo">
          {conTitulos && <h3 className="tu-rotulo tucat-grupo-t">{g.categoria ?? 'Otros'}</h3>}
          <div className="tu-grilla tucat-grilla">
            {g.productos.map((p, i) => (
              <Reveal key={p.id} delay={i * 50}>
                <article className="tu-card tucat-card">
                  {p.foto
                    ? <Foto src={p.foto} alt={p.nombre} className="tucat-foto" />
                    : <span className="tucat-foto tucat-sinfoto" aria-hidden><ShoppingBag size={30} strokeWidth={1.5} /></span>}
                  <div className="tucat-cuerpo">
                    <Titulo className="tu-h tucat-nombre">{p.nombre}</Titulo>
                    {p.descripcion && <p className="tucat-desc">{p.descripcion}</p>}
                    <div className="tucat-pie">
                      <Precio valor={p.precio} size={20} />
                    </div>
                    {pedir && (
                      <button type="button" className="tu-btn-sec tucat-pedir" onClick={() => pedir(p)}>
                        <MessageCircle size={17} aria-hidden /> Pedirlo por WhatsApp<span className="tucat-sr">: {p.nombre}</span>
                      </button>
                    )}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}

// ─── Página simple ────────────────────────────────────────────────────────────

/** Cuántos se ven antes de "Ver todos": la página simple es para reservar, los productos acompañan. */
const PRIMEROS = 3

export function CatalogoSimple({ rubro, t }: { rubro: RubroTurnos; t: TemaNegocio }) {
  const productos = useCatalogoSitio(rubro)
  const pedir = usePedir(t)
  const [todos, setTodos] = useState(false)
  const id = useId()
  if (!productos.length) return null
  const lista = todos ? productos : productos.slice(0, PRIMEROS)
  return (
    <section className="tucat-simple" aria-labelledby={`${id}-t`}>
      <style>{CSS_CATALOGO}</style>
      <h2 id={`${id}-t`} className="tu-rotulo tucat-simple-t">También vendemos</h2>
      <ul id={`${id}-l`} className="tucat-lista" role="list">
        {lista.map(p => (
          <li key={p.id} className="tucat-fila">
            <span className="tucat-mini">
              {/* eslint-disable-next-line @next/next/no-img-element -- foto subida por el negocio, sin optimizador */}
              {p.foto ? <img src={p.foto} alt={p.nombre} loading="lazy" decoding="async" /> : <ShoppingBag size={20} strokeWidth={1.6} aria-hidden />}
            </span>
            <span className="tucat-fila-txt">
              <b>{p.nombre}</b>
              {p.descripcion && <span>{p.descripcion}</span>}
              <span className="tucat-fila-pie">
                <Precio valor={p.precio} size={16} />
                {pedir && (
                  <button type="button" className="tu-btn-sec tucat-pedir tucat-pedir--chico" onClick={() => pedir(p)}>
                    <MessageCircle size={15} aria-hidden /> Pedirlo por WhatsApp<span className="tucat-sr">: {p.nombre}</span>
                  </button>
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {productos.length > PRIMEROS && (
        <button type="button" className="tu-link tucat-mas" aria-expanded={todos} aria-controls={`${id}-l`} onClick={() => setTodos(v => !v)}>
          {todos ? 'Ver menos' : `Ver los ${productos.length} productos`} <ChevronDown size={16} aria-hidden style={{ transform: todos ? 'rotate(180deg)' : undefined }} />
        </button>
      )}
      <Retiro />
    </section>
  )
}

// ─── Estilos ──────────────────────────────────────────────────────────────────
// Solo lo que el kit del sitio (estilos.ts) no tiene: la grilla de productos y la
// fila compacta. Todo con las variables de la plantilla; nada de colores propios.
export const CSS_CATALOGO = `
  .tucat-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .tucat-retiro { display: flex; align-items: flex-start; gap: 8px; margin: 14px 0 0; font-size: 14px; line-height: 1.5; color: var(--color-muted); text-align: left; }
  .tucat-retiro svg { flex-shrink: 0; margin-top: 2px; color: var(--color-primary); }

  /* ── Sitio completo ── */
  .tucat-grupo + .tucat-grupo { margin-top: 36px; }
  .tucat-grupo-t { display: block; margin: 0 0 14px; }
  .tucat-grilla { grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
  .tucat-card { display: flex; flex-direction: column; overflow: hidden; }
  .tucat-foto { aspect-ratio: 1 / 1; margin: 10px 10px 0; border-radius: calc(var(--tu-r2) - 8px); }
  .tu-sitio[data-tarjeta="corte"] .tucat-foto { border-radius: 0; }
  .tucat-sinfoto { display: grid; place-items: center; background: var(--color-primary-bg); color: var(--color-primary); }
  .tucat-cuerpo { position: relative; z-index: 2; display: flex; flex-direction: column; flex: 1; padding: 18px 20px 20px; }
  .tucat-nombre { font-size: 21px; }
  .tu-sitio[data-mayus="true"] .tucat-nombre { font-size: 24px; }
  .tucat-desc { margin: 8px 0 0; font-size: 14.5px; line-height: 1.55; color: var(--color-body); }
  .tucat-pie { margin-top: auto; padding-top: 16px; }
  .tucat-pedir { width: 100%; height: 44px; margin-top: 12px; padding: 0 14px; font-size: 14.5px; }
  .tucat-pedir:focus-visible, .tucat-mas:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }

  /* ── Página simple ── */
  .tucat-simple { width: 100%; margin-top: 22px; text-align: left; }
  .tucat-simple-t { display: block; margin: 0 0 4px; }
  .tucat-lista { list-style: none; margin: 0; padding: 0; }
  .tucat-fila { display: flex; align-items: flex-start; gap: 14px; padding: 12px 0; border-bottom: 1px solid var(--color-border); }
  .tucat-mini { display: grid; place-items: center; width: 64px; height: 64px; flex-shrink: 0; overflow: hidden; border-radius: var(--tu-r); background: var(--color-primary-bg); color: var(--color-primary); }
  .tu-sitio[data-tarjeta="corte"] .tucat-mini { border-radius: 0; }
  .tucat-mini img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .tucat-fila-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .tucat-fila-txt > b { font-size: 15px; font-weight: 600; line-height: 1.35; color: var(--color-text); }
  .tucat-fila-txt > span:not(.tucat-fila-pie) { font-size: 13.5px; line-height: 1.45; color: var(--color-muted); }
  .tucat-fila-pie { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; margin-top: 6px; }
  .tucat-pedir--chico { width: auto; height: 44px; margin-top: 0; padding: 0 14px; font-size: 13.5px; }
  .tucat-mas { margin-top: 4px; padding: 0; border: none; background-color: transparent; font-family: inherit; cursor: pointer; }
  .tucat-mas > svg { transition: transform 200ms var(--tu-ease); }
  .tusp[data-diseno="enlaces"] .tucat-simple { order: 2; }
  .tusp[data-diseno="portada"] .tucat-simple { margin-top: 14px; }

  @media (max-width: 400px) {
    .tucat-pedir--chico { width: 100%; }
  }
  @media (prefers-reduced-motion: reduce) {
    .tucat-mas > svg { transition: none; }
  }
`
