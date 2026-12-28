// Salones: uno o varios (el Jardín, el Arcoíris), cada uno con su nombre, su
// detalle, su capacidad, cuánto dura cada bloque, la limpieza entre uno y
// otro y sus fotos. Se suman y se quitan desde acá; los paquetes de cada uno
// tienen su propia página, los extras son del negocio y el depósito de
// garantía va en Pagos y señas. Si el rubro habla de peloteros o de quinchos,
// la pantalla también.
import { useState } from 'react'
import { ArrowRight, Plus, Trash2 } from 'lucide-react'
import { hhmm, MESES, partes } from '@/lib/reservas/fechas'
import { armarBloques } from '@/lib/reservas/disponibilidad'
import { pesos } from '@/lib/reservas/precio'
import { BarraGuardar, Campo } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, laUnidad, palabrasDe, type Reserva, type Salon } from '../../datos'
import type { Vista } from '../navegacion'
import { BotonConfirmar } from '../piezas'
import { Frase, Hueco, HuecoNumero, Llaves } from './frase'
import { PaginaForm, idNuevo, igual, type Form } from './comun'

const CSS = `
  .sal-dia { position: relative; height: 84px; margin-bottom: 14px; border-radius: 14px; background: repeating-linear-gradient(-45deg, var(--color-surface-alt) 0 8px, transparent 8px 16px), var(--color-bg); overflow: hidden; }
  .sal-dia span { position: absolute; top: 0; bottom: 0; padding: 12px 10px; border-radius: 12px; background: #12275A; color: #DCE8FF; font-size: 13.5px; line-height: 1.3; overflow: hidden; } .sal-dia b { display: block; font-size: 16px; color: #FFFFFF; }
`

export default function Salones({ negocio, reservas, onGuardar, onIr }: Form & { reservas: Reserva[]; onIr: (vista: Vista) => void }) {
  const palabras = palabrasDe(negocio)
  const [lista, setLista] = useState<Salon[]>(negocio.salones)
  const [abierto, setAbierto] = useState(lista[0]?.id ?? '')
  const cambiado = !igual(lista, negocio.salones)
  const s = lista.find(x => x.id === abierto) ?? lista[0]
  const editar = (c: Partial<Salon>) => s && setLista(lista.map(x => (x.id === s.id ? { ...x, ...c } : x)))
  const agregar = () => {
    const id = idNuevo('s')
    const base = lista[0]
    setLista([...lista, { id, nombre: `${capital(palabras.unidad)} ${lista.length + 1}`, detalle: '', capacidad: base?.capacidad ?? 50, duracionBloque: base?.duracionBloque ?? 240, limpieza: base?.limpieza ?? 60, deposito: base?.deposito ?? 0, fotos: [negocio.fotoPortada], paquetes: (base?.paquetes ?? []).map(p => ({ ...p, id: idNuevo('p') + p.id })) }])
    setAbierto(id)
  }
  // Así quedan los bloques fijos de este salón con estos valores: lo que el cliente ve para elegir.
  const bloques = s ? armarBloques([negocio.apertura.desde, negocio.apertura.hasta], s.duracionBloque, s.limpieza) : []
  const mes = HOY.slice(0, 7)
  const delMes = s ? reservas.filter(r => r.unidadId === s.id && r.estado !== 'cancelada' && (r.fecha ?? '').startsWith(mes)) : []
  const facturado = delMes.filter(r => r.estado !== 'pendiente').reduce((a, r) => a + r.total, 0)
  const sinBloques = lista.some(x => armarBloques([negocio.apertura.desde, negocio.apertura.hasta], x.duracionBloque, x.limpieza).length === 0)
  const porVenir = s ? reservas.filter(r => r.unidadId === s.id && r.estado !== 'cancelada' && (r.fecha ?? '') >= HOY).length : 0
  const largo = Math.max(1, negocio.apertura.hasta - negocio.apertura.desde)
  return (
    <PaginaForm titulo={capital(palabras.unidades)} conclusion={s ? (bloques.length ? `${lista.length > 1 ? s.nombre : capital(laUnidad(palabras))} toma ${cuenta(bloques.length, 'evento', 'eventos')} por día` : `En ${s.nombre} no entra ningún evento`) : undefined} bajada="Lo que no esté acá no se puede reservar.">
      <style>{CSS}</style>
      <Llaves unidades={lista} valor={s?.id ?? ''} onChange={setAbierto} label={capital(palabras.unidad)} />
      {s && (
        <div className="rv-pila">
          <section className="rv-card rv-card--pad" aria-label="Cómo se reserva">
            {/* El día de apertura: cada evento con su lugar y, rayado, el rato de limpieza. */}
            <div className="sal-dia" role="img" aria-label={bloques.length ? bloques.map(b => `${b.nombre} de ${hhmm(b.inicio)} a ${hhmm(b.fin)}`).join(', ') : 'No entra ningún evento'}>{bloques.map(b => <span key={b.id} style={{ left: `${((b.inicio - negocio.apertura.desde) / largo) * 100}%`, width: `${((b.fin - b.inicio) / largo) * 100}%` }}><b>{b.nombre}</b>{hhmm(b.inicio)} a {hhmm(b.fin)}</span>)}</div>
            <Frase>Entran hasta <HuecoNumero label="Cuánta gente entra" valor={s.capacidad} onChange={n => editar({ capacidad: n })} dice={`${s.capacidad} personas`} ayuda="Contando a los adultos. Nadie puede reservar para más." />. Cada evento dura <Hueco label="Cuánto dura cada evento" valor={s.duracionBloque} onChange={x => editar({ duracionBloque: x })} opciones={[180, 240, 300, 360].map(m => ({ id: m, label: `${m / 60} horas` }))} /> y después se limpia <Hueco label="Cuánto se tarda en limpiar" valor={s.limpieza} onChange={x => editar({ limpieza: x })} opciones={[30, 60, 90, 120].map(m => ({ id: m, label: `${m} minutos` }))} /></Frase>
            {!bloques.length && <p className="rv-error" style={{ margin: '10px 0 0', fontSize: 15 }}>Con el horario de {hhmm(negocio.apertura.desde)} a {hhmm(negocio.apertura.hasta)} no entra ninguno: acortalos o abrí más horas en Horarios.</p>}
          </section>
          <section className="rv-card rv-card--pad" aria-label="Datos"><div className="rv-pila">
            <Campo label="Nombre" value={s.nombre} onChange={x => editar({ nombre: x })} maxLength={40} />
            <Campo label="Detalle" value={s.detalle} onChange={x => editar({ detalle: x })} placeholder="Pelotero y patio" maxLength={60} ayuda="Se ve debajo del nombre en el sitio." />
            <div className="alc-fotos">{s.fotos.map((f, i) => <img key={`${i}-${f}`} src={f} alt={`Foto ${i + 1} de ${s.nombre}`} loading="lazy" />)}</div>
            <p className="ala-pie-nota" style={{ margin: 0 }}>En la demo son fotos de ejemplo: no se cargan nuevas.{negocio.salones.some(x => x.id === s.id) && ` En ${MESES[partes(HOY).mes - 1]}: ${cuenta(delMes.length, 'evento', 'eventos')}, ${pesos(facturado)}.`}</p>
          </div></section>
          <button type="button" className="rv-btn res-grande" onClick={() => onIr('paquetes')}>{cuenta(s.paquetes.length, 'paquete', 'paquetes')} de {s.nombre} <ArrowRight size={18} aria-hidden /></button>
          <button type="button" className="rv-btn res-grande" onClick={agregar}><Plus size={19} aria-hidden /> Agregar {palabras.unidad}</button>
          {lista.length > 1 && <BotonConfirmar className="rv-btn fra-sacar" pregunta={porVenir ? `Tiene ${cuenta(porVenir, 'evento', 'eventos')} por venir. ¿Sacarlo igual?` : `¿Sacar ${s.nombre}?`} si="Sí, sacar" onConfirmar={() => { const resto = lista.filter(x => x.id !== s.id); setLista(resto); setAbierto(resto[0].id) }}><Trash2 size={17} aria-hidden /> Sacar {s.nombre}</BotonConfirmar>}
        </div>
      )}
      <BarraGuardar cambiado={cambiado} motivo={sinBloques ? 'Con esos valores a un salón no le queda ningún bloque.' : lista.length === 0 ? `Dejá al menos ${palabras.genero === 'm' ? 'un' : 'una'} ${palabras.unidad}.` : undefined}
        onDescartar={() => { setLista(negocio.salones); setAbierto(negocio.salones[0]?.id ?? '') }}
        onGuardar={() => onGuardar({ salones: lista.map(x => ({ ...x, nombre: x.nombre.trim() || capital(palabras.unidad), detalle: x.detalle.trim() })) })} />
    </PaginaForm>
  )
}
