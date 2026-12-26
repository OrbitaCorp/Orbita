// Todas las reservas en una lista, para encontrar una por nombre, teléfono o
// código, y para ver las que el calendario no muestra: las que ya pasaron y
// las canceladas (que pueden tener una devolución pendiente).
import { useState } from 'react'
import { Search } from 'lucide-react'
import { rangoTxt } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Chip, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { ESTADO_RESERVA, HOY, clientePorId, codigoDe, pagadoDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'

export type Cuales = 'proximas' | 'pasadas' | 'canceladas'
const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const DE_A = 30

/** Las reservas de cada lista: las próximas, de la más cercana a la más lejana; las demás, de la más nueva a la más vieja. */
export function reservasDe(cuales: Cuales, reservas: Reserva[], hoy: string = HOY): Reserva[] {
  const conFechas = reservas.filter(r => r.entrada && r.salida)
  const va = (r: Reserva): Cuales => (r.estado === 'cancelada' ? 'canceladas' : r.estado === 'completada' || r.salida! < hoy ? 'pasadas' : 'proximas')
  const signo = cuales === 'proximas' ? 1 : -1
  return conFechas.filter(r => va(r) === cuales).sort((a, b) => signo * a.entrada!.localeCompare(b.entrada!))
}

/** Lo que falta o lo que quedó pagado, en pocas palabras. */
function plataDe(r: Reserva): string {
  const pagado = pagadoDe(r)
  if (r.estado === 'cancelada') return pagado > 0 ? `había pagado ${pesos(pagado)}` : 'sin pagos'
  return pagado >= r.total ? `${pesos(r.total)}, pagada` : `${pesos(r.total)}, faltan ${pesos(r.total - pagado)}`
}

export default function ListaReservas({ negocio, reservas, clientes, onAbrir }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; onAbrir: (id: string) => void }) {
  const [cuales, setCuales] = useState<Cuales>('proximas')
  const [q, setQ] = useState('')
  const [hasta, setHasta] = useState(DE_A)
  const cliente = (r: Reserva) => clientePorId(r.clienteId, clientes)
  const digitos = q.replace(/\D/g, '')
  // Buscando, se mira en las tres listas: quien busca un código no sabe si esa reserva se canceló.
  const todas = q.trim() ? [...reservasDe('proximas', reservas), ...reservasDe('pasadas', reservas), ...reservasDe('canceladas', reservas)] : reservasDe(cuales, reservas)
  const visibles = todas.filter(r => {
    if (!q.trim()) return true
    const c = cliente(r)
    return plano(`${c?.nombre ?? ''} ${c?.email ?? ''} ${codigoDe(r)}`).includes(plano(q.trim())) || (digitos.length >= 3 && (c?.telefono ?? '').replace(/\D/g, '').includes(digitos))
  })
  return (
    <>
      <div className="rv-fila" style={{ marginBottom: 12, gap: 12 }}>
        <label className="rv-campo" style={{ flex: '1 1 240px', maxWidth: 380 }}>
          <span className="rv-sr">Buscar una reserva</span>
          <span className="rv-con-prefijo"><i><Search size={15} /></i><input className="rv-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre, teléfono o código" style={{ paddingLeft: 36 }} /></span>
        </label>
        {!q.trim() && <Segmentado label="Cuáles" valor={cuales} onChange={v => { setCuales(v); setHasta(DE_A) }} opciones={[{ id: 'proximas', label: 'Próximas' }, { id: 'pasadas', label: 'Pasadas' }, { id: 'canceladas', label: 'Canceladas' }]} />}
      </div>
      {visibles.length === 0 ? <Vacio titulo={q.trim() ? `Nada coincide con “${q.trim()}”` : cuales === 'proximas' ? 'Sin reservas por venir' : cuales === 'pasadas' ? 'Todavía no pasó ninguna' : 'Ninguna cancelada'} /> : (
        <div className="rv-card" style={{ padding: '0 16px' }}>
          <div className="rv-lista">
            {visibles.slice(0, hasta).map(r => (
              <button key={r.id} type="button" className="rv-item" onClick={() => onAbrir(r.id)}>
                <span className="rv-item-cuerpo">
                  <span className="rv-item-titulo">{cliente(r)?.nombre ?? '—'}</span>
                  <span className="rv-item-sub">{unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre} · {rangoTxt(r.entrada!, r.salida!)} · {codigoDe(r)}</span>
                  <span className="rv-item-sub rv-num">{plataDe(r)}</span>
                </span>
                <Chip tono={ESTADO_RESERVA[r.estado].tono}>{ESTADO_RESERVA[r.estado].label}</Chip>
              </button>
            ))}
          </div>
        </div>
      )}
      {visibles.length > hasta && <button type="button" className="rv-btn" style={{ marginTop: 12 }} onClick={() => setHasta(hasta + DE_A)}>Ver más ({visibles.length - hasta})</button>}
    </>
  )
}
