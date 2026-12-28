// Paquetes de cada salón: por cantidad de invitados, con lo que incluye cada
// uno. Son del salón (el Jardín y el Arcoíris no cuestan lo mismo), así que
// con varios salones se editan uno por vez. Cada paquete dice cuántos eventos
// lo eligieron.
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import { Area, BarraGuardar, Campo, Vacio } from '@/design-system/reservas/piezas'
import { capital, cuenta, palabrasDe, type Paquete, type Reserva, type Salon } from '../../datos'
import { Llaves, Plegable } from './frase'
import { PaginaForm, idNuevo, igual, CampoNumero, type Form } from './comun'

export default function Paquetes({ negocio, reservas, onGuardar }: Form & { reservas: Reserva[] }) {
  const palabras = palabrasDe(negocio)
  const [salones, setSalones] = useState<Salon[]>(negocio.salones)
  const [abierto, setAbierto] = useState(salones[0]?.id ?? '')
  const s = salones.find(x => x.id === abierto) ?? salones[0]
  const cambiado = !igual(salones, negocio.salones)
  const lista = s?.paquetes ?? []
  const capacidad = s?.capacidad ?? 0
  const setLista = (paquetes: Paquete[]) => s && setSalones(salones.map(x => (x.id === s.id ? { ...x, paquetes } : x)))
  const editar = (id: string, c: Partial<Paquete>) => setLista(lista.map(p => (p.id === id ? { ...p, ...c } : p)))
  const eventos = (id: string) => reservas.filter(r => r.paqueteId === id && r.estado !== 'cancelada')
  const origen = negocio.salones.find(x => x.id === s?.id)?.paquetes ?? []
  const guardar = () => onGuardar({ salones: salones.map(x => ({ ...x, paquetes: x.paquetes.map(p => ({ ...p, nombre: p.nombre.trim() || 'Paquete', incluye: p.incluye.map(i => i.trim()).filter(Boolean) })) })) })
  const sinPaquetes = salones.find(x => x.paquetes.length === 0)
  const [paq, setPaq] = useState<string | null>(null)
  const agregar = () => { const id = idNuevo('p'); setLista([...lista, { id, nombre: 'Nuevo paquete', hastaInvitados: Math.min(40, capacidad || 40), precio: 300000, incluye: ['Mesas, sillas y vajilla'] }]); setPaq(id) }
  const favorito = origen.map(p => ({ p, n: eventos(p.id).length })).sort((x, y) => y.n - x.n)[0]
  return (
    <PaginaForm titulo="Paquetes" conclusion={s && lista.length === 0 ? `Sin paquetes no se reserva ${s.nombre}` : favorito?.n ? `El que más eligen: ${favorito.p.nombre}` : undefined} bajada="Por cantidad de invitados. Los extras se suman aparte.">
      <Llaves unidades={salones} valor={s?.id ?? ''} onChange={id => { setAbierto(id); setPaq(null) }} label={capital(palabras.unidad)} />
      {!s && <Vacio titulo={`Sin ${palabras.unidades}`} texto={`Cargá ${palabras.genero === 'm' ? 'el primero' : 'la primera'} en ${capital(palabras.unidades)}.`} />}
      <ul className="fra-lista">
        {lista.map(p => {
          const suyos = eventos(p.id), sobra = p.hastaInvitados > capacidad
          return (
            <Plegable key={p.id} abierta={paq === p.id} onAbrir={() => setPaq(paq === p.id ? null : p.id)} cab={<><span><b>{p.nombre || 'Sin nombre'}</b>{!p.nombre.includes(String(p.hastaInvitados)) && `Hasta ${p.hastaInvitados} invitados · `}{origen.some(x => x.id === p.id) ? (suyos.length ? cuenta(suyos.length, 'evento', 'eventos') : 'nadie lo eligió todavía') : 'todavía sin guardar'}</span><strong>{pesos(p.precio)}</strong></>}>
              <Campo label="Nombre" value={p.nombre} onChange={x => editar(p.id, { nombre: x })} />
              <div className="rv-dos">
                <CampoNumero label="Hasta cuántos invitados" valor={p.hastaInvitados} onValor={n => editar(p.id, { hastaInvitados: n })} error={sobra ? `${s?.nombre ?? 'El salón'} es para ${capacidad}` : undefined} />
                <CampoNumero label="Precio" valor={p.precio} plata onValor={n => editar(p.id, { precio: n })} />
              </div>
              {/* Uno por renglón. Se guarda el texto tal cual mientras se escribe (si no, el renglón vacío del Enter desaparecía) y se limpia al guardar. */}
              <Area label="Qué incluye (uno por renglón)" value={p.incluye.join('\n')} onChange={x => editar(p.id, { incluye: x.split('\n') })} maxLength={400} />
              {lista.length > 1 && <button type="button" className="rv-btn fra-sacar" onClick={() => setLista(lista.filter(x => x.id !== p.id))}><Trash2 size={17} aria-hidden /> Sacar {p.nombre}</button>}
            </Plegable>
          )
        })}
      </ul>
      {s && <button type="button" className="rv-btn res-grande" style={{ marginTop: 14 }} onClick={agregar}><Plus size={19} aria-hidden /> Agregar un paquete</button>}
      <BarraGuardar cambiado={cambiado} motivo={sinPaquetes ? `${sinPaquetes.nombre} se queda sin paquetes: agregá al menos uno.` : undefined} onDescartar={() => setSalones(negocio.salones)} onGuardar={guardar} />
    </PaginaForm>
  )
}
