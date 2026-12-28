// Extras: lo que se suma al total si el cliente lo marca al reservar. Son del
// negocio, no de cada cancha ni de cada salón: la iluminación o las pelotas en
// las canchas; el DJ, los inflables, el animador en los salones. Cada uno dice
// cuántas veces lo pidieron, así se ve cuál conviene mantener.
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { MESES, partes } from '@/lib/reservas/fechas'
import { pesos, type Extra } from '@/lib/reservas/precio'
import { BarraGuardar, Campo } from '@/design-system/reservas/piezas'
import { HOY, cuenta, type Reserva } from '../../datos'
import { Plegable } from './frase'
import { PaginaForm, idNuevo, igual, CampoNumero, type Form } from './comun'

const CSS = `
  /* La etiqueta de precio, con su agujero. */
  .alc .ext-etiqueta { position: relative; padding: 9px 14px 9px 30px; border-radius: 6px 10px 10px 6px; background: #12275A; color: #FFFFFF; clip-path: polygon(14px 0, 100% 0, 100% 100%, 14px 100%, 0 50%); } .alc .ext-etiqueta::before { content: ''; position: absolute; left: 14px; top: 50%; width: 8px; height: 8px; margin-top: -4px; border-radius: 50%; background: var(--color-bg); }
  .dark .alc .ext-etiqueta { background: #DCE8FF; color: #12275A; }
`

export default function Extras({ negocio, reservas, onGuardar }: Form & { reservas: Reserva[] }) {
  const enSalon = negocio.tipo === 'bloque'
  const origen = negocio.extras
  const [lista, setLista] = useState<Extra[]>(origen)
  const cambiado = !igual(lista, origen)
  const editar = (id: string, c: Partial<Extra>) => setLista(lista.map(e => (e.id === id ? { ...e, ...c } : e)))
  const activas = reservas.filter(r => r.estado !== 'cancelada')
  const veces = (id: string) => activas.filter(r => r.extras.includes(id)).length
  const mes = HOY.slice(0, 7)
  const delMes = activas.filter(r => (r.fecha ?? '').startsWith(mes) && r.extras.length)
  const sumaMes = delMes.reduce((s, r) => s + origen.filter(e => r.extras.includes(e.id)).reduce((a, e) => a + e.precio, 0), 0)
  const guardar = () => onGuardar({ extras: lista.map(e => ({ ...e, nombre: e.nombre.trim() || 'Extra' })) })
  const [abierto, setAbierto] = useState<string | null>(null)
  const estrella = origen.map(e => ({ e, n: veces(e.id) })).sort((x, y) => y.n - x.n)[0]
  const agregar = () => { const id = idNuevo('e'); setLista([...lista, { id, nombre: '', precio: enSalon ? 20000 : 2000 }]); setAbierto(id) }
  return (
    <PaginaForm titulo="Extras" conclusion={!lista.length ? 'Todavía no vendés extras' : estrella?.n ? `Lo que más piden: ${estrella.e.nombre}` : 'Nadie pidió un extra todavía'}
      bajada={!lista.length ? (enSalon ? 'DJ, inflables, animador, mozo: lo que se suma al paquete.' : 'Lo que se suma al total si el cliente lo marca al reservar.') : sumaMes > 0 ? <>En {MESES[partes(HOY).mes - 1]} sumaron <b>{pesos(sumaMes)}</b> en {cuenta(delMes.length, enSalon ? 'evento' : 'reserva', enSalon ? 'eventos' : 'reservas')}.</> : 'Se suman al total si el cliente los marca al reservar.'}>
      <style>{CSS}</style>
      <ul className="fra-lista">
        {lista.map(e => (
          <Plegable key={e.id} abierta={abierto === e.id} onAbrir={() => setAbierto(abierto === e.id ? null : e.id)} cab={<><span><b>{e.nombre || 'Nuevo extra'}</b>{!origen.some(x => x.id === e.id) ? 'Todavía sin guardar' : veces(e.id) ? `Lo pidieron ${cuenta(veces(e.id), 'vez', 'veces')}: ${pesos(veces(e.id) * e.precio)} en total` : 'Nadie lo pidió todavía'}</span><strong className="ext-etiqueta">{pesos(e.precio)}</strong></>}>
            <Campo label="Nombre" value={e.nombre} onChange={x => editar(e.id, { nombre: x })} placeholder={enSalon ? 'DJ y luces' : 'Pelotas y pecheras'} />
            <CampoNumero label="Precio" valor={e.precio} plata onValor={n => editar(e.id, { precio: n })} />
            <button type="button" className="rv-btn fra-sacar" onClick={() => setLista(lista.filter(x => x.id !== e.id))}><Trash2 size={17} aria-hidden /> Sacar {e.nombre || 'este extra'}</button>
          </Plegable>
        ))}
      </ul>
      <button type="button" className="rv-btn res-grande" style={{ marginTop: 14 }} onClick={agregar}><Plus size={19} aria-hidden /> Agregar un extra</button>
      <BarraGuardar cambiado={cambiado} onDescartar={() => setLista(origen)} onGuardar={guardar} />
    </PaginaForm>
  )
}
