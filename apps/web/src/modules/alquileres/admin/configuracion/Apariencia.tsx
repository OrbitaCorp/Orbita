// Tu sitio: la plantilla con la que se ve la página de un alojamiento y lo que
// el dueño carga para su portada (foto, título y descripción). El resto sale de
// sus propiedades, sus reglas y su seña: no se carga dos veces.
//
// La vista previa es el sitio de verdad en un iframe, con ?plantilla= para mirar
// una sin guardarla. La foto y los textos se ven ahí después de guardar.
import { useState } from 'react'
import { ExternalLink, Monitor, Smartphone } from 'lucide-react'
import { Area, BarraGuardar, Campo, Seccion } from '@/design-system/reservas/piezas'
import { type Apariencia as DatosApariencia, type NegocioAlquiler } from '../../datos'
import { PLANTILLAS, PLANTILLA_DE_FABRICA, esPlantilla, type PlantillaAlojamiento } from '../../storefront/plantillas/catalogo'
import SubirFoto from './SubirFoto'
import { PaginaForm, igual, type Form } from './comun'

const de = (n: NegocioAlquiler): DatosApariencia => ({
  plantilla: esPlantilla(n.apariencia?.plantilla) ? n.apariencia.plantilla : PLANTILLA_DE_FABRICA,
  titulo: n.apariencia?.titulo ?? '', texto: n.apariencia?.texto ?? '', foto: n.apariencia?.foto ?? '',
})

const CSS = `
  .apa-riel { display: flex; gap: 12px; margin: 0 -16px; padding: 3px 16px 6px; overflow-x: auto; scrollbar-width: none; } .apa-riel::-webkit-scrollbar { display: none; } .apa-op { flex: 0 0 172px; }
  .apa-op { position: relative; display: flex; flex-direction: column; gap: 10px; padding: 10px; border: 1px solid var(--color-border); border-radius: 12px; cursor: pointer; }
  .apa-op input { position: absolute; opacity: 0; pointer-events: none; }
  .apa-op:has(input:checked) { border-color: var(--color-primary); box-shadow: 0 0 0 2px var(--color-primary); background: var(--color-primary-bg); }
  .apa-op:has(input:focus-visible) { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .apa-op b { display: block; font-size: 17px; color: var(--color-text); }
  .apa-op small { display: block; margin-top: 2px; font-size: 14px; line-height: 1.35; color: var(--color-body); }
  .apa-mini { position: relative; aspect-ratio: 4 / 3; border-radius: 8px; overflow: hidden; border: 1px solid var(--color-border); }
  .apa-mini i { position: absolute; display: block; }
  .apa-vista { border: 1px solid var(--color-border); border-radius: 12px; overflow: hidden; background: var(--color-surface); height: 620px; }
  .apa-vista[data-celular='true'] { max-width: 375px; margin-inline: auto; border: 9px solid #12275A; border-radius: 30px; } .dark .apa-vista[data-celular='true'] { border-color: #44598A; }
  .apa-vista iframe { display: block; border: 0; background: #fff; }
  .apa-vista:not([data-celular='true']) iframe { width: 200%; height: 1240px; transform: scale(0.5); transform-origin: 0 0; }
  .apa-vista[data-celular='true'] iframe { width: 100%; height: 100%; }
  .alc .apa-barra .rv-btn[aria-pressed='true'] { background: #12275A; border-color: #12275A; color: #FFFFFF; } .dark .alc .apa-barra .rv-btn[aria-pressed='true'] { background: #DCE8FF; color: #12275A; }
  .apa-barra { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
  .apa-foto { width: 100%; max-width: 340px; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 10px; margin-bottom: 10px; }
`

/** Dónde van la foto (acento) y el buscador (fondo claro) en cada una: [arriba, izquierda, ancho, alto] en %. */
const FORMA: Record<PlantillaAlojamiento['id'], { foto: number[]; texto: number[]; busca: number[] }> = {
  horizonte: { foto: [0, 0, 100, 100], texto: [30, 22, 56, 12], busca: [56, 14, 72, 14] },
  agencia: { foto: [8, 6, 88, 58], texto: [42, 13, 48, 10], busca: [58, 13, 74, 22] },
  casona: { foto: [12, 56, 34, 78], texto: [24, 8, 40, 20], busca: [64, 8, 40, 3] },
  agenda: { foto: [42, 6, 48, 46], texto: [16, 6, 44, 14], busca: [14, 60, 34, 74] },
  refugio: { foto: [0, 0, 100, 74], texto: [38, 6, 62, 20], busca: [70, 6, 88, 14] },
}

function Mini({ p }: { p: PlantillaAlojamiento }) {
  const f = FORMA[p.id]
  const [fondo, marca, texto] = p.muestra
  const caja = ([top, left, width, height]: number[]) => ({ top: `${top}%`, left: `${left}%`, width: `${width}%`, height: `${height}%` })
  const foto = p.id === 'horizonte' || p.id === 'refugio' ? '#33523F' : marca
  const sobre = p.id === 'horizonte' || p.id === 'agencia' || p.id === 'refugio'
  return (
    <span className="apa-mini" style={{ background: fondo }} aria-hidden>
      <i style={{ ...caja(f.foto), background: `linear-gradient(160deg, color-mix(in srgb, ${foto} 55%, #fff), ${foto})`, borderRadius: p.id === 'casona' ? '99px 99px 0 0' : p.id === 'agencia' || p.id === 'agenda' ? 6 : 0 }} />
      <i style={{ ...caja(f.texto), background: sobre ? '#fff' : texto, borderRadius: 2, opacity: 0.92 }} />
      <i style={{ ...caja(f.busca), background: p.id === 'casona' ? texto : p.id === 'refugio' ? '#2A3026' : '#fff', borderRadius: p.id === 'casona' ? 0 : 5, boxShadow: '0 1px 5px rgba(0,0,0,0.22)' }} />
    </span>
  )
}

export default function Apariencia({ negocio, onGuardar, sitio }: Form & { sitio: string }) {
  const guardado = de(negocio)
  const [v, setV] = useState(guardado)
  const [celular, setCelular] = useState(true)
  const elegida = PLANTILLAS.find(p => p.id === v.plantilla) ?? PLANTILLAS[0]
  const src = `${sitio}${sitio.includes('?') ? '&' : '?'}plantilla=${v.plantilla}`
  const set = (c: Partial<DatosApariencia>) => setV(x => ({ ...x, ...c }))
  return (
    <PaginaForm titulo="Tu sitio" conclusion={v.plantilla === guardado.plantilla ? `Tu sitio usa ${elegida.nombre}` : `Estás probando ${elegida.nombre}`} bajada={v.plantilla === guardado.plantilla ? 'Los precios, las fechas y las fotos se toman solos.' : 'Guardá para que lo vea la gente.'}>
      <style>{CSS}</style>
      <div className="rv-pila">
        <Seccion titulo="¿Cómo se ve?" bajada="La cambiás cuando quieras, sin perder nada.">
          <div className="apa-riel" role="radiogroup" aria-label="Plantilla">
            {PLANTILLAS.map(p => (
              <label key={p.id} className="apa-op">
                <input type="radio" name="plantilla" value={p.id} checked={v.plantilla === p.id} onChange={() => set({ plantilla: p.id })} />
                <Mini p={p} />
                <span><b>{p.nombre}</b><small>{p.para}</small></span>
              </label>
            ))}
          </div>
        </Seccion>
        <Seccion titulo={`Así queda ${elegida.nombre}`} bajada={elegida.queTrae}>
          <div className="apa-barra">
            <div className="rv-fila" style={{ gap: 8 }} role="group" aria-label="Tamaño de la vista previa">
              <button type="button" className="rv-btn rv-btn--sm" aria-pressed={!celular} onClick={() => setCelular(false)}><Monitor size={15} aria-hidden /> Computadora</button>
              <button type="button" className="rv-btn rv-btn--sm" aria-pressed={celular} onClick={() => setCelular(true)}><Smartphone size={15} aria-hidden /> Celular</button>
            </div>
            <a className="rv-btn rv-btn--sm" href={src} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden /> Abrir en otra pestaña</a>
          </div>
          <div className="apa-vista" data-celular={celular}><iframe key={`${src}${JSON.stringify(guardado)}`} src={src} title={`Vista previa de ${elegida.nombre}`} /></div>
        </Seccion>
        <Seccion titulo="Tu portada" bajada="Lo primero que se ve. Lo que dejes vacío se completa solo.">
          <div className="rv-pila">
            <div>
              {v.foto && <img className="apa-foto" src={v.foto} alt="Foto de portada" />}
              <div className="rv-fila" style={{ gap: 8 }}>
                <SubirFoto texto={v.foto ? 'Cambiar la foto' : 'Subir foto de portada'} onSubida={foto => set({ foto })} />
                {v.foto && <button type="button" className="rv-btn rv-btn--sm" onClick={() => set({ foto: '' })}>Quitar</button>}
              </div>
              <p className="rv-ayuda" style={{ margin: '8px 0 0' }}>Apaisada y grande queda mejor. Sin una, usamos la primera foto de tus propiedades.</p>
            </div>
            <Campo label="Título" value={v.titulo} onChange={titulo => set({ titulo })} maxLength={60} placeholder={negocio.nombre} ayuda="Corto: «Dormí en medio de la selva». Vacío, va el nombre de tu negocio." />
            <Area label="Descripción" value={v.texto} onChange={texto => set({ texto })} maxLength={220} ayuda={`${v.texto.length} de 220 caracteres. Qué lugar es y qué tiene cerca.`} />
          </div>
        </Seccion>
      </div>
      <BarraGuardar cambiado={!igual(v, guardado)} onDescartar={() => setV(guardado)} onGuardar={() => onGuardar({ apariencia: { ...v, titulo: v.titulo.trim(), texto: v.texto.trim() } }, 'Tu sitio quedó actualizado')} />
    </PaginaForm>
  )
}
