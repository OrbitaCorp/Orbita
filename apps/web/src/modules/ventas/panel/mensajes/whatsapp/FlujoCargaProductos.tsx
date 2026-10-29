import { Smartphone, Store, MessageCircle, ChevronRight, ChevronDown } from 'lucide-react'

// La explicación animada de "cargar productos desde tu WhatsApp": tu OTRO número le manda fotos y un mensaje al WhatsApp del negocio,
// Orbi pregunta lo que falte y el producto queda en la tienda como borrador. Son tres pasos que se iluminan de a uno, en bucle.
// Es solo de ilustración (aria-hidden): cada paso se explica también con texto, y con "reducir movimiento" se ven los tres quietos.
// Usa los colores de WhatsApp Web (variables --wa-*), así que va dentro del panel de Orbi.

const PASOS = [
  { n: 1, titulo: 'Desde tu otro número', texto: 'Le mandás al WhatsApp del negocio las fotos y un mensaje corto.' },
  { n: 2, titulo: 'Orbi te pregunta lo que falte', texto: 'Talles, colores, stock y si querés una foto para cada variante.' },
  { n: 3, titulo: 'Queda en tu tienda', texto: 'Lo ves como borrador, con el resumen, y lo publicás con un toque.' },
]

export function FlujoCargaProductos() {
  return (
    <div className="flu">
      <style>{CSS}</style>
      <div className="flu-grilla" aria-hidden>
        <div className="flu-paso flu-p1">
          <p className="flu-cab"><Smartphone size={15} /> Tu otro número</p>
          <div className="flu-chat">
            <div className="flu-burbuja flu-saliente flu-b1">
              <span className="flu-fotos"><i /><i /><i /></span>
              Zapatillas Nike, $45.000, talles 40 al 42, 3 de cada uno
            </div>
          </div>
        </div>

        <span className="flu-flecha"><ChevronRight size={18} className="flu-der" /><ChevronDown size={18} className="flu-abajo" /></span>

        <div className="flu-paso flu-p2">
          <p className="flu-cab"><MessageCircle size={15} /> WhatsApp del negocio</p>
          <div className="flu-chat">
            <div className="flu-burbuja flu-entrante flu-b2">¿Querés sumar una foto para cada color?</div>
            <div className="flu-opciones flu-b2"><span>Sí</span><span>No</span></div>
          </div>
        </div>

        <span className="flu-flecha"><ChevronRight size={18} className="flu-der" /><ChevronDown size={18} className="flu-abajo" /></span>

        <div className="flu-paso flu-p3">
          <p className="flu-cab"><Store size={15} /> Tu tienda</p>
          <div className="flu-producto flu-b3">
            <span className="flu-img" />
            <span className="flu-datos">
              <strong>Zapatillas Nike</strong>
              <small>$45.000 · 3 talles</small>
            </span>
            <span className="flu-estado">Borrador</span>
            <span className="flu-publicar">Publicar</span>
          </div>
        </div>
      </div>

      <ol className="flu-leyenda">
        {PASOS.map((p) => (
          <li key={p.n}><span>{p.n}</span><div><strong>{p.titulo}</strong><small>{p.texto}</small></div></li>
        ))}
      </ol>
    </div>
  )
}

const CSS = `
.flu { display: flex; flex-direction: column; gap: 14px; }
.flu-grilla { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr); align-items: stretch; gap: 8px; }
.flu-paso { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid var(--wa-borde); border-radius: 10px; background: var(--wa-entrada); min-height: 132px; animation: flu-resaltar 12s ease-in-out infinite both; }
.flu-p2 { animation-delay: 4s; }
.flu-p3 { animation-delay: 8s; }
.flu-cab { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 500; color: var(--wa-texto-2); }
.flu-chat { display: flex; flex-direction: column; gap: 6px; }
.flu-burbuja { max-width: 92%; padding: 7px 10px; border-radius: 8px; font-size: 12.5px; line-height: 1.4; color: var(--wa-texto); box-shadow: 0 1px 0.5px rgba(11, 20, 26, 0.13); }
.flu-saliente { align-self: flex-end; background: var(--wa-saliente); border-top-right-radius: 2px; }
.flu-entrante { align-self: flex-start; background: var(--wa-entrante); border: 1px solid var(--wa-borde); border-top-left-radius: 2px; }
.flu-fotos { display: flex; gap: 4px; margin-bottom: 6px; }
.flu-fotos i { width: 30px; height: 30px; border-radius: 4px; background: color-mix(in srgb, var(--wa-texto-2) 28%, transparent); }
.flu-opciones { display: flex; gap: 6px; }
.flu-opciones span { padding: 4px 14px; border: 1px solid var(--wa-borde); border-radius: 14px; font-size: 12px; color: var(--wa-verde); background: var(--wa-entrante); }
.flu-producto { display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 4px 10px; align-items: center; padding: 8px; border: 1px solid var(--wa-borde); border-radius: 8px; background: var(--wa-entrante); }
.flu-img { grid-row: span 2; width: 38px; height: 38px; border-radius: 6px; background: color-mix(in srgb, var(--wa-texto-2) 28%, transparent); }
.flu-datos { display: flex; flex-direction: column; min-width: 0; }
.flu-datos strong { font-size: 12.5px; font-weight: 600; color: var(--wa-texto); }
.flu-datos small { font-size: 11.5px; color: var(--wa-texto-2); }
.flu-estado { grid-column: 1 / -1; justify-self: start; font-size: 11.5px; color: var(--wa-texto-2); }
.flu-publicar { grid-column: 1 / -1; justify-self: start; padding: 3px 12px; border-radius: 12px; font-size: 12px; font-weight: 500; color: #fff; background: var(--wa-verde); }
.flu-flecha { display: flex; align-items: center; color: var(--wa-texto-2); }
.flu-abajo { display: none; }
.flu-b1, .flu-b2, .flu-b3 { animation: flu-aparece 12s ease-out infinite both; }
.flu-b2 { animation-delay: 4s; }
.flu-b3 { animation-delay: 8s; }
.flu-leyenda { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.flu-leyenda li { display: flex; gap: 10px; align-items: flex-start; }
.flu-leyenda li > span { flex-shrink: 0; width: 22px; height: 22px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; color: var(--wa-texto); border: 1px solid var(--wa-borde); }
.flu-leyenda strong { display: block; font-size: 13px; font-weight: 600; color: var(--wa-texto); }
.flu-leyenda small { display: block; margin-top: 2px; font-size: 12.5px; line-height: 1.45; color: var(--wa-texto-2); }
@keyframes flu-resaltar {
  0% { opacity: 0.5; border-color: var(--wa-borde); }
  4%, 30% { opacity: 1; border-color: var(--wa-verde); }
  37%, 100% { opacity: 0.5; border-color: var(--wa-borde); }
}
@keyframes flu-aparece {
  0% { opacity: 0; transform: translateY(6px); }
  6%, 88% { opacity: 1; transform: none; }
  96%, 100% { opacity: 0; transform: none; }
}
@media (max-width: 720px) {
  .flu-grilla { grid-template-columns: minmax(0, 1fr); }
  .flu-flecha { justify-content: center; }
  .flu-der { display: none; }
  .flu-abajo { display: block; }
  .flu-leyenda { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) {
  .flu-paso, .flu-b1, .flu-b2, .flu-b3 { animation: none; opacity: 1; transform: none; }
}
`
