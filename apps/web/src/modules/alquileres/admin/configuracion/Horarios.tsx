// Horarios: los días que abre el negocio y el horario de cada día. En las
// canchas es dentro de qué horas se reserva; en el salón, el tramo en el que
// se arman los bloques fijos. La estadía no pasa por acá (entra y sale a la
// hora de cada propiedad).
//
// En un negocio real por hora es una sección del menú, y además pide la
// dirección (`conDireccion`): un complejo queda en un solo lugar, y es lo que
// el sitio muestra con el mapa. En la demo la dirección está en Datos del negocio.
import { useState } from 'react'
import { DIAS_CORTOS, DIAS_SEMANA, hhmm } from '@/lib/reservas/fechas'
import { armarBloques } from '@/lib/reservas/disponibilidad'
import { BarraGuardar, Campo, Nota, Seccion } from '@/design-system/reservas/piezas'
import { HORAS, PaginaForm, igual, type Form } from './comun'
import { Frase, Hueco, diasTxt } from './frase'

const CSS = `
  /* Las persianas del local: arriba, abierto y con luz; abajo, cerrado. Se tocan para subirlas o bajarlas. */
  .per { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .per button { appearance: none; border: 0; background: none; padding: 0; font: inherit; color: var(--color-text); cursor: pointer; border-radius: 10px; } .per b { display: block; margin-top: 7px; font-size: 14.5px; }
  .per i { display: block; position: relative; height: 128px; border-radius: 9px 9px 4px 4px; background: linear-gradient(#FFE9B0, #FFC83D); border: 3px solid #12275A; border-top-width: 11px; overflow: hidden; } .dark .per i { border-color: #6E8FD0; }
  .per i::before { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(#A9B6CC 0 9px, #8593AE 9px 11px); transform: translateY(-84%); transition: transform 0.25s ease; } .per button[aria-pressed='false'] i::before { transform: none; }
  .per button[aria-pressed='false'] b { color: var(--color-body); font-weight: 500; text-decoration: line-through; }
  .per button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { .per i::before { transition: none; } }
`

export default function Horarios({ negocio, onGuardar, conDireccion = false }: Form & { conDireccion?: boolean }) {
  const [v, setV] = useState(negocio.apertura)
  const [direccion, setDireccion] = useState(negocio.direccion)
  const cambioLaDireccion = conDireccion && direccion.trim() !== negocio.direccion
  const cambiado = !igual(v, negocio.apertura) || cambioLaDireccion
  const toggle = (d: number) => setV({ ...v, dias: v.dias.includes(d) ? v.dias.filter(x => x !== d) : [...v.dias, d].sort() })
  // Con varios salones la nota mira el primero: los bloques de cada uno se ven en Salones.
  const s0 = negocio.salones[0]
  const bloques = negocio.tipo === 'bloque' && s0 ? armarBloques([v.desde, v.hasta], s0.duracionBloque, s0.limpieza) : []
  const horasPorDia = (v.hasta - v.desde) / 60
  return (
    <PaginaForm titulo="Horarios" conclusion={v.dias.length === 0 ? 'No abrís ningún día' : `Abrís ${diasTxt(v.dias)}`} bajada={`${horasPorDia} horas por día. Tocá una persiana para abrir o cerrar ese día.`}>
      <style>{CSS}</style>
      <div className="rv-pila">
        <div className="per" role="group" aria-label="Días que abre">{DIAS_CORTOS.map((d, i) => <button key={d} type="button" aria-pressed={v.dias.includes(i)} aria-label={`${DIAS_SEMANA[i]}: ${v.dias.includes(i) ? 'abierto' : 'cerrado'}`} onClick={() => toggle(i)}><i aria-hidden /><b>{d}</b></button>)}</div>
        <div className="rv-card rv-card--pad"><Frase>Abrís a las <Hueco label="A qué hora abrís" valor={v.desde} onChange={x => setV({ ...v, desde: x, hasta: Math.max(v.hasta, x + 60) })} opciones={HORAS.slice(0, 24)} formato={hhmm} /> y cerrás a las <Hueco label="A qué hora cerrás" valor={v.hasta} onChange={x => setV({ ...v, hasta: x })} opciones={HORAS.filter(h => h.id > v.desde)} formato={hhmm} /></Frase></div>
        {conDireccion && (
          <Seccion titulo="Dónde queda" bajada="La dirección que ve quien reserva en tu sitio.">
            <Campo label="Dirección" value={direccion} onChange={setDireccion} placeholder="Av. Brasil 120, Puerto Iguazú" />
          </Seccion>
        )}
        {negocio.tipo === 'bloque' && (bloques.length
          ? <Nota tono="info"><span>Con este horario quedan {bloques.length === 1 ? 'un bloque fijo' : `${bloques.length} bloques fijos`}: {bloques.map(b => `${b.nombre.toLowerCase()} de ${hhmm(b.inicio)} a ${hhmm(b.fin)}`).join(', ')}. Cuánto dura cada uno y la limpieza del medio se cambian en Salones.</span></Nota>
          : <Nota tono="aviso"><span>Con este horario no entra ningún bloque: abrí más horas o acortá los bloques en Salones.</span></Nota>)}
      </div>
      <BarraGuardar cambiado={cambiado} motivo={v.dias.length === 0 ? 'Marcá al menos un día.' : undefined} onDescartar={() => { setV(negocio.apertura); setDireccion(negocio.direccion) }} onGuardar={() => onGuardar(conDireccion ? { apertura: v, direccion: direccion.trim() } : { apertura: v })} />
    </PaginaForm>
  )
}
