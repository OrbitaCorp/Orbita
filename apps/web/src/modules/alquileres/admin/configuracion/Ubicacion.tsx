// Dónde queda una propiedad: la dirección que se lee en el sitio y el punto en
// el mapa. El punto se busca por la dirección (OpenStreetMap, el mismo
// buscador del alta) y se corrige arrastrando el marcador. Sin punto, el sitio
// no dibuja mapa y "cómo llegar" busca la dirección escrita.
import { useState } from 'react'
import { MapPinOff, Search } from 'lucide-react'
import { MapPicker } from '@/components/MapPicker'
import { Campo } from '@/design-system/reservas/piezas'
import type { Propiedad } from '../../datos'

type Estado = 'quieto' | 'buscando' | 'ok' | 'ciudad' | 'nada' | 'sin-conexion'
const MENSAJE: Record<Estado, string> = {
  quieto: '',
  buscando: 'Buscando…',
  ok: 'Lo encontramos. Si no quedó en la puerta, arrastrá el marcador.',
  ciudad: 'No encontramos esa calle: te dejamos en la ciudad. Arrastrá el marcador hasta el lugar.',
  nada: 'No encontramos esa dirección. Revisá la calle y la ciudad.',
  'sin-conexion': 'No pudimos buscar. Probá de nuevo en un rato.',
}

async function buscarPunto(q: string): Promise<[number, number] | null> {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=ar&limit=1`)
  if (!res.ok) throw new Error('sin respuesta')
  const [hit] = (await res.json()) as { lat: string; lon: string }[]
  return hit ? [Number(hit.lat), Number(hit.lon)] : null
}

export default function Ubicacion({ p, onCambio }: { p: Propiedad; onCambio: (c: Partial<Pick<Propiedad, 'direccion' | 'ciudad' | 'latLng'>>) => void }) {
  const [estado, setEstado] = useState<Estado>('quieto')
  const direccion = p.direccion.trim()
  const ciudad = p.ciudad.trim()
  const buscar = async () => {
    setEstado('buscando')
    try {
      const exacto = direccion ? await buscarPunto([direccion, ciudad].filter(Boolean).join(', ')) : null
      const punto = exacto ?? (ciudad ? await buscarPunto(ciudad) : null)
      if (punto) onCambio({ latLng: punto })
      setEstado(exacto ? 'ok' : punto ? 'ciudad' : 'nada')
    } catch { setEstado('sin-conexion') }
  }
  return (
    <>
      <div className="rv-dos">
        <Campo label="Dirección" value={p.direccion} onChange={x => { onCambio({ direccion: x }); setEstado('quieto') }} />
        <Campo label="Ciudad" value={p.ciudad} onChange={x => { onCambio({ ciudad: x }); setEstado('quieto') }} />
      </div>
      <div className="rv-fila" style={{ margin: '12px 0', gap: 8 }}>
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => { void buscar() }} disabled={estado === 'buscando' || (!direccion && !ciudad)}><Search size={14} aria-hidden /> Buscar en el mapa</button>
        {p.latLng && <button type="button" className="rv-btn rv-btn--sm" onClick={() => { onCambio({ latLng: null }); setEstado('quieto') }}><MapPinOff size={14} aria-hidden /> Quitar el punto</button>}
      </div>
      <p className="rv-ayuda" role="status" style={{ margin: '0 0 10px' }}>{MENSAJE[estado] || (p.latLng ? 'Arrastrá el marcador para dejarlo justo en la entrada. Si cambiás la dirección, volvé a buscarla.' : 'Todavía no está marcada: tu sitio muestra la dirección, sin mapa.')}</p>
      {p.latLng && <div className="alc-mapa"><MapPicker center={p.latLng} onDragEnd={latLng => { onCambio({ latLng }); setEstado('quieto') }} /></div>}
    </>
  )
}
