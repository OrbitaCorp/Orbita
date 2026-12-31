// "Tu turno" en la portada y en Mis turnos: los que se reservaron desde este navegador y todavía no pasaron (cuenta.ts).
// Es la forma de volver a encontrar un turno sin cuenta y sin haber dejado el email. Sin turnos, no se dibuja nada.
import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, X } from 'lucide-react'
import { fechaLarga, hhmm } from '@/lib/reservas/fechas'
import { ahoraArgentina } from '@/modules/turnos/datos/origen/mapear'
import { olvidarTurno, turnosDelEquipo } from './cuenta'
import { rutaMiTurno } from './piezas'

export function TurnosDelEquipo({ slug, conQuitar = false }: { slug: string; conQuitar?: boolean }) {
  // Se dibuja solo en el navegador (el sitio carga sus datos ahí), así que el almacenamiento ya está.
  const { hoy, minutos } = ahoraArgentina()
  const [turnos, setTurnos] = useState(() => turnosDelEquipo(slug, hoy).filter(x => x.fecha > hoy || x.inicio + 60 > minutos))
  if (!turnos.length) return null
  return (
    <section aria-label={turnos.length === 1 ? 'Tu turno' : 'Tus turnos'} style={{ width: '100%', marginTop: 20, textAlign: 'left' }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        {(conQuitar ? turnos : turnos.slice(0, 2)).map(x => (
          <li key={x.token} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Link href={rutaMiTurno(slug, x.token)} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '8px 14px', borderRadius: 12, border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)', textDecoration: 'none' }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13, color: 'var(--color-body)' }}>Tu turno</span>
                <b style={{ display: 'block', fontSize: 15, overflowWrap: 'anywhere' }}>{x.fecha === hoy ? 'Hoy' : fechaLarga(x.fecha)}, {hhmm(x.inicio)} · {x.servicio}</b>
              </span>
              <ChevronRight size={18} aria-hidden style={{ flexShrink: 0 }} />
            </Link>
            {conQuitar && (
              <button type="button" className="tur-redondo" style={{ border: 'none' }} aria-label={`Sacar de este equipo el turno de ${x.servicio}`}
                onClick={() => { olvidarTurno(slug, x.token, hoy); setTurnos(t => t.filter(y => y.token !== x.token)) }}><X size={18} aria-hidden /></button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
