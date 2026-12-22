// Calendarios (.ics). Sin sincronización en vivo con Google: eso necesita su
// API y un backend. Lo que sí: exportar la grilla de las próximas cuatro
// semanas como .ics (real) e importar la URL .ics de un calendario externo
// (simulado: no hace ningún fetch, usa un calendario de ejemplo que trae dos
// días sin clases).
import { useState } from 'react'
import { Download, Link2, Trash2, Upload } from 'lucide-react'
import { diaSemana, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { descargarICS, generarICS, leerICS } from '@/lib/reservas/ics'
import type { BloqueoGym, CalendarioExterno } from '../../datos'
import { useReloj } from '../../datos/reloj'
import { Campo, Encabezado, EtiquetaDemo, Nota, Seccion } from '@/design-system/reservas/piezas'
import type { PropsConfig } from '../piezas'

/** El calendario de ejemplo que "trae" la sincronización simulada: dos cierres en las próximas semanas, contados desde hoy. */
const icsDeEjemplo = (hoy: ISO) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ejemplo//Calendario externo//ES',
  `BEGIN:VEVENT\r\nUID:ext-1@ejemplo\r\nDTSTART;VALUE=DATE:${sumarDias(hoy, 10).replace(/-/g, '')}\r\nDTEND;VALUE=DATE:${sumarDias(hoy, 11).replace(/-/g, '')}\r\nSUMMARY:Competencia fuera del box\r\nEND:VEVENT`,
  `BEGIN:VEVENT\r\nUID:ext-2@ejemplo\r\nDTSTART;VALUE=DATE:${sumarDias(hoy, 24).replace(/-/g, '')}\r\nDTEND;VALUE=DATE:${sumarDias(hoy, 26).replace(/-/g, '')}\r\nSUMMARY:Mantenimiento\r\nEND:VEVENT`,
  'END:VCALENDAR',
].join('\r\n')

export default function Calendarios({ negocio, onGuardar }: PropsConfig) {
  // El día de hoy sale del reloj del origen: el fijo de la demo o el de verdad con la API.
  const { hoy } = useReloj()
  const [url, setUrl] = useState('')
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')
  // Mientras se guarda (importar o quitar) no se vuelve a tocar: un segundo clic no conecta dos veces.
  const [guardando, setGuardando] = useState<string | null>(null)
  const exportar = () => {
    const eventos: Parameters<typeof generarICS>[0] = []
    for (let d = 0; d < 28; d++) {
      const f = sumarDias(hoy, d)
      if (negocio.bloqueos.some(b => b.desde <= f && f < b.hasta)) continue
      for (const c of negocio.clases.filter(x => x.dia === diaSemana(f))) {
        const a = negocio.actividades.find(x => x.id === c.actividadId)
        // El lugar: la sala y la dirección del negocio, lo que haya (sin la dirección cargada, solo la sala).
        const lugar = [c.sala, negocio.direccion].filter(Boolean).join(' · ')
        eventos.push({ uid: `${c.id}-${f}@orbita`, titulo: `${a?.nombre ?? 'Clase'} · ${negocio.profes.find(p => p.id === c.profeId)?.nombre ?? 'sin profe'}`, inicio: { fecha: f, minuto: c.inicio }, fin: { fecha: f, minuto: c.inicio + (a?.duracion ?? 60) }, ...(lugar ? { lugar } : {}) })
      }
    }
    descargarICS(generarICS(eventos, { nombre: `Clases · ${negocio.nombre}` }), `clases-${negocio.slug || 'gimnasio'}.ics`)
  }
  const importar = async () => {
    if (guardando) return
    if (!/^https?:\/\/\S+\.ics(\?\S*)?$/i.test(url.trim())) { setError('Pegá una URL que termine en .ics, como la que da Google Calendar.'); return }
    setError('')
    const id = `ce${Date.now().toString(36)}`
    const bloqueos: BloqueoGym[] = leerICS(icsDeEjemplo(hoy)).map((e, i) => ({ id: `${id}-${i}`, desde: e.desde, hasta: e.hasta, motivo: `${nombre.trim() || 'Calendario externo'}: ${e.titulo}`, origen: 'ical' }))
    const cal: CalendarioExterno = { id, nombre: nombre.trim() || 'Calendario externo', url: url.trim(), ultimaSync: hoy }
    setGuardando('importar')
    const ok = await onGuardar({ calendariosExternos: [...negocio.calendariosExternos, cal], bloqueos: [...negocio.bloqueos, ...bloqueos] }, `Calendario conectado: ${bloqueos.length} días sin clases`, 'Demo: sincronización simulada.')
    setGuardando(null)
    // Si no se pudo, lo escrito sigue ahí para probar de nuevo.
    if (ok) { setUrl(''); setNombre('') }
  }
  const quitar = async (id: string) => {
    if (guardando) return
    setGuardando(id)
    await onGuardar({ calendariosExternos: negocio.calendariosExternos.filter(c => c.id !== id), bloqueos: negocio.bloqueos.filter(b => !b.id.startsWith(`${id}-`)) }, 'Calendario desconectado')
    setGuardando(null)
  }
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado rotulo="Negocio" titulo="Calendarios (.ics)" bajada="La grilla en Google Calendar o en el celular de cada profe, y los cierres de un calendario externo como días sin clases." />
      <div className="rv-pila">
        <Nota tono="info">Sin sincronización en vivo con Google Calendar: eso necesita su API y un servidor. Se resuelve con iCal (.ics), que entienden Google, Apple y Outlook.</Nota>
        <Seccion titulo="Exportar" bajada="Descargá la grilla de las próximas cuatro semanas y cargala en Google Calendar o en el celular de cada profe.">
          <button type="button" className="rv-btn" onClick={exportar}><Download size={15} aria-hidden /> Descargar calendario (.ics)</button>
        </Seccion>
        <Seccion titulo="Importar" bajada="Pegá la URL .ics de un calendario externo. Los días que trae quedan sin clases." acciones={<EtiquetaDemo />}>
          <div className="rv-pila">
            <Campo label="Nombre" value={nombre} onChange={setNombre} placeholder="Google · Cierres del box" />
            <Campo label="URL del calendario" value={url} onChange={setUrl} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" error={error || undefined} ayuda="En la demo no se descarga nada: se cargan dos días de ejemplo." />
            <button type="button" className="rv-btn rv-btn--primario" style={{ alignSelf: 'flex-start' }} onClick={() => void importar()} disabled={guardando !== null} aria-busy={guardando === 'importar' || undefined}><Upload size={15} aria-hidden /> {guardando === 'importar' ? 'Importando…' : 'Importar'}</button>
          </div>
          {negocio.calendariosExternos.length > 0 && (
            <div className="rv-lista" style={{ marginTop: 16, borderTop: '1px solid var(--color-border)' }}>
              {negocio.calendariosExternos.map(c => (
                <div key={c.id} className="rv-item">
                  <Link2 size={16} aria-hidden style={{ color: 'var(--color-subtle)', flexShrink: 0 }} />
                  <span className="rv-item-cuerpo"><span className="rv-item-titulo">{c.nombre}</span><span className="rv-item-sub">{negocio.bloqueos.filter(b => b.id.startsWith(`${c.id}-`)).map(b => rangoTxt(b.desde, sumarDias(b.hasta, -1))).join(' · ') || 'Sin días'} · última sincronización {rangoTxt(c.ultimaSync, c.ultimaSync)}</span></span>
                  <button type="button" className="rv-btn rv-btn--sm" onClick={() => void quitar(c.id)} disabled={guardando !== null} aria-label={`Quitar ${c.nombre}`}><Trash2 size={15} aria-hidden /> {guardando === c.id ? 'Quitando…' : 'Quitar'}</button>
                </div>
              ))}
            </div>
          )}
        </Seccion>
      </div>
    </div>
  )
}
