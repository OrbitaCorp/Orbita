// Canchas (o salas, boxes, estudios: lo que se alquila por hora): cada una
// con su detalle, su precio por hora y, en un negocio real, su foto (la de su
// tarjeta en el sitio). Y cómo le fue este mes. Lo que no esté acá no se puede
// reservar.
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { MESES, duracionTxt, partes } from '@/lib/reservas/fechas'
import { conAjuste, pesos, redondearCien } from '@/lib/reservas/precio'
import { BarraGuardar, Campo } from '@/design-system/reservas/piezas'
import { HOY, cadaUna, capital, cuenta, palabrasDe, precioDelTurno, type Reserva, type Unidad } from '../../datos'
import { PaginaForm, idNuevo, igual, CampoNumero, type Form } from './comun'
import { BotonConfirmar } from '../piezas'
import { Llavero } from '../LlaveDibujo'
import { siglaDeUnidad } from '../llaves'
import { Plegable } from './frase'
import SubirFoto from './SubirFoto'
import { sinFoto } from './fotos'

export default function Canchas({ negocio, reservas, onGuardar, real = false }: Form & { reservas: Reserva[]; real?: boolean }) {
  const palabras = palabrasDe(negocio)
  const [lista, setLista] = useState<Unidad[]>(negocio.unidades)
  const cambiado = !igual(lista, negocio.unidades)
  const editar = (id: string, c: Partial<Unidad>) => setLista(l => l.map(u => (u.id === id ? { ...u, ...c } : u)))
  const mes = HOY.slice(0, 7)
  const nombreMes = MESES[partes(HOY).mes - 1]
  // Con las franjas de Precios por horario, lo que vale la hora en el horario más barato y en el más caro.
  const ajustes = negocio.reglasPrecio.map(r => r.ajuste)
  const bajo = Math.min(0, ...ajustes)
  const alto = Math.max(0, ...ajustes)
  const baratas = lista.map(u => u.tarifaHora).filter(x => x > 0)
  const [abierta, setAbierta] = useState<string | null>(lista.find(u => !u.tarifaHora)?.id ?? null)
  const agregar = () => { const id = idNuevo('u'); setLista([...lista, { id, nombre: `${capital(palabras.unidad)} ${lista.length + 1}`, detalle: '', tarifaHora: 40000, foto: real ? '' : negocio.fotoPortada }]); setAbierta(id) }
  return (
    <PaginaForm titulo={capital(palabras.unidades)} conclusion={lista.length ? `Tenés ${cuenta(lista.length, palabras.unidad, palabras.unidades)}${baratas.length ? `, desde ${pesos(redondearCien(conAjuste(Math.min(...baratas), bajo)))} la hora` : ''}` : undefined} bajada={`${capital(cadaUna(palabras))} con su precio. Lo que no esté acá no se puede reservar.`}>
      <ul className="fra-lista">
        {lista.map((u, i) => {
          const delMes = reservas.filter(r => r.unidadId === u.id && r.estado !== 'cancelada' && (r.fecha ?? '').startsWith(mes))
          const facturado = delMes.filter(r => r.estado !== 'pendiente').reduce((s, r) => s + r.total, 0)
          const porVenir = reservas.filter(r => r.unidadId === u.id && r.estado !== 'cancelada' && (r.fecha ?? '') >= HOY).length
          const guardada = negocio.unidades.some(x => x.id === u.id)
          return (
            <Plegable key={u.id} abierta={abierta === u.id} onAbrir={() => setAbierta(abierta === u.id ? null : u.id)} cab={<>
              <Llavero i={i} sigla={siglaDeUnidad(u.nombre)} size={46} />
              <span><b>{u.nombre || 'Sin nombre'}</b>{[u.detalle, guardada ? `${cuenta(delMes.length, 'reserva', 'reservas')} en ${nombreMes}` : 'todavía sin guardar'].filter(Boolean).join(' · ')}</span><strong>{u.tarifaHora > 0 ? pesos(u.tarifaHora) : 'Sin precio'}</strong></>}>
              <Campo label="Nombre" value={u.nombre} onChange={x => editar(u.id, { nombre: x })} />
              <Campo label="Detalle" value={u.detalle} onChange={x => editar(u.id, { detalle: x })} placeholder={negocio.rubro === 'canchas' ? 'Fútbol 5 · techada' : 'Qué tiene, para cuántos'} />
              <CampoNumero label="Precio por hora" valor={u.tarifaHora} plata onValor={n => editar(u.id, { tarifaHora: n })} />
              {(ajustes.length > 0 || (real && negocio.duracionMin !== 60)) && u.tarifaHora > 0 && <p className="ala-pie-nota" style={{ margin: 0 }}>
                {ajustes.length > 0 && `Con tus precios por horario, la hora va de ${pesos(redondearCien(conAjuste(u.tarifaHora, bajo)))} a ${pesos(redondearCien(conAjuste(u.tarifaHora, alto)))}. `}
                {/* En un negocio real lo que se cobra es el turno, redondeado a cien: se dice cuánto sale cuando no dura una hora. */}
                {real && negocio.duracionMin !== 60 && `Un turno de ${duracionTxt(negocio.duracionMin)} sale ${pesos(precioDelTurno(u.tarifaHora, negocio.duracionMin))}.`}
              </p>}
              {guardada && facturado > 0 && <p className="ala-pie-nota" style={{ margin: 0 }}>En {nombreMes} lleva {pesos(facturado)}.</p>}
              {/* La foto de su tarjeta en el sitio. En la demo son fotos de ejemplo: no se cargan nuevas. */}
              {real && (
                <div className="alc-foto-fila" style={{ marginTop: 0 }}>
                  {sinFoto(u.foto)
                    ? <span className="alc-foto-vacia">Sin foto</span>
                    : <img src={u.foto} alt={`Foto de ${u.nombre}`} loading="lazy" />}
                  <SubirFoto texto={sinFoto(u.foto) ? 'Subir foto' : 'Cambiar foto'} onSubida={url => editar(u.id, { foto: url })} />
                  {!sinFoto(u.foto) && <button type="button" className="rv-btn rv-btn--fantasma" onClick={() => editar(u.id, { foto: '' })}>Quitar foto</button>}
                </div>
              )}
              {lista.length > 1 && <BotonConfirmar className="rv-btn fra-sacar" pregunta={porVenir ? `Tiene ${cuenta(porVenir, 'reserva', 'reservas')} por venir. ¿Sacarla igual?` : `¿Sacar ${u.nombre}?`} si="Sí, sacar" onConfirmar={() => setLista(lista.filter(x => x.id !== u.id))}><Trash2 size={17} aria-hidden /> Sacar {u.nombre || `est${palabras.genero === 'm' ? 'e' : 'a'} ${palabras.unidad}`}</BotonConfirmar>}
            </Plegable>
          )
        })}
      </ul>
      <button type="button" className="rv-btn res-grande" style={{ marginTop: 14 }} onClick={agregar}><Plus size={19} aria-hidden /> Agregar {palabras.unidad}</button>
      <BarraGuardar cambiado={cambiado} onDescartar={() => setLista(negocio.unidades)} onGuardar={() => onGuardar({ unidades: lista.map(u => ({ ...u, nombre: u.nombre.trim() || capital(palabras.unidad) })) })} />
    </PaginaForm>
  )
}
