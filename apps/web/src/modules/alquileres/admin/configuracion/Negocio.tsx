// Datos del negocio: nombre, descripción, contacto y dirección. Aparecen en el
// sitio, en cada confirmación y en el pie de cada reserva.
import { useState } from 'react'
import { Area, BarraGuardar, Campo } from '@/design-system/reservas/piezas'
import type { NegocioAlquiler } from '../../datos'
import { PaginaForm, igual, unir, type Form } from './comun'

const de = (n: NegocioAlquiler) => ({ nombre: n.nombre, descripcion: n.descripcion, telefono: n.telefono, direccion: n.direccion, ciudad: n.ciudad })

const CSS = `
  .neg-tarjeta { margin-bottom: 18px; padding: 24px 22px 20px; border-radius: 16px; background: #12275A; color: #DCE8FF; aspect-ratio: 1.7; max-width: 440px; display: flex; flex-direction: column; transform: rotate(-1.2deg); box-shadow: 0 22px 34px -26px rgba(18,39,90,0.9); }
  .neg-tarjeta b { font-size: clamp(24px, 7vw, 32px); line-height: 1.05; letter-spacing: -0.035em; color: #FFFFFF; overflow-wrap: anywhere; } .neg-tarjeta p { margin: 8px 0 0; font-size: 15px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .neg-tarjeta div { margin-top: auto; padding-top: 12px; display: grid; gap: 2px; font-size: 14.5px; line-height: 1.35; } .neg-tarjeta span { overflow-wrap: anywhere; }
`

export default function Negocio({ negocio, onGuardar }: Form) {
  const [v, setV] = useState(de(negocio))
  const cambiado = !igual(v, de(negocio))
  const falta = [!v.telefono.trim() && 'el teléfono', !v.direccion.trim() && 'la dirección', !v.descripcion.trim() && 'la descripción'].filter((q): q is string => !!q)
  return (
    <PaginaForm titulo="Datos del negocio" conclusion={falta.length ? `Te falta ${unir(falta)}` : 'Así te conocen'} bajada="Es lo que se lee en tu sitio y en cada confirmación.">
      <style>{CSS}</style>
      {/* La tarjeta personal del negocio: cambia mientras se escribe. */}
      <div className="neg-tarjeta" aria-hidden><b>{v.nombre || 'Tu negocio'}</b><p>{v.descripcion || 'Acá va tu descripción.'}</p><div><span>{v.telefono || 'Sin teléfono'}</span><span>{[v.direccion, v.ciudad].filter(Boolean).join(', ') || 'Sin dirección'}</span><span>orbita.site/{negocio.slug}</span></div></div>
      <div className="rv-card rv-card--pad"><div className="rv-pila">
        <Campo label="Nombre" value={v.nombre} onChange={x => setV({ ...v, nombre: x })} maxLength={60} />
        <Area label="Descripción corta" value={v.descripcion} onChange={x => setV({ ...v, descripcion: x })} maxLength={240} ayuda={`${v.descripcion.length} de 240 caracteres.`} />
        <div className="rv-dos">
          <Campo label="Teléfono" value={v.telefono} onChange={x => setV({ ...v, telefono: x })} inputMode="tel" ayuda="Al que te escriben." />
          <Campo label="Ciudad" value={v.ciudad} onChange={x => setV({ ...v, ciudad: x })} />
        </div>
        <Campo label="Dirección" value={v.direccion} onChange={x => setV({ ...v, direccion: x })} ayuda="La que va en el mapa." />
      </div></div>
      <BarraGuardar cambiado={cambiado} onDescartar={() => setV(de(negocio))} onGuardar={() => onGuardar({ ...v, nombre: v.nombre.trim() || negocio.nombre })} />
    </PaginaForm>
  )
}
