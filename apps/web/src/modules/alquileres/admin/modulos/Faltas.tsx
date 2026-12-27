// Faltas: quién reservó y no vino. Cada ausencia es una falta; al llegar al
// tope, esa persona ya no puede reservar sola por el sitio (lo frena el
// servidor). El dueño puede perdonar, bloquear a mano y siempre cargarle una
// reserva desde el panel. Las cuentas están en datos/fidelidad.ts.
import { useState } from 'react'
import { Ban, MessageCircle, UserX, Users } from 'lucide-react'
import { fechaCorta, sumarDias } from '@/lib/reservas/fechas'
import { BarraGuardar, Campo, Chip, Encabezado, Kpi, Nota, Seccion, Selector, Sigla, Vacio } from '@/design-system/reservas/piezas'
import { HOY, cuenta, fechaDeReserva, rubroPorKey } from '../../datos'
import { faltasDe, type Persona } from '../../datos/fidelidad'
import type { DatosDe } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { igual } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { yaEmpezo } from '../yaEmpezo'
import { dondeYCuando, quienDe, type PropsModulo } from './comunes'

/** Cuántos días para atrás se pregunta si vinieron. */
const DIAS_PARA_MARCAR = 3
export const NO_VINO = { estado: 'cancelada', noVino: true } as const

export default function Faltas({ negocio, reservas, clientes, modulo, personas = [], crear, cambiar, onConfigurar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const guardada = faltasDe(negocio)
  const [v, setV] = useState(guardada)
  const [aQuien, setAQuien] = useState('')
  const [motivo, setMotivo] = useState('')
  const conAlgo = personas.filter(p => p.faltas.length > 0 || p.bloqueado).sort((a, b) => Number(b.frenado) - Number(a.frenado) || b.faltas.length - a.faltas.length || a.nombre.localeCompare(b.nombre))
  const recientes = reservas.filter(r => r.estado === 'confirmada' && yaEmpezo(negocio, r) && fechaDeReserva(r) >= sumarDias(HOY, -DIAS_PARA_MARCAR))
    .sort((a, b) => fechaDeReserva(b).localeCompare(fechaDeReserva(a)) || (b.inicio ?? 0) - (a.inicio ?? 0))

  /** Lo decidido de una persona. Si tuviera más de una ficha (cambió de cliente), van todas iguales. */
  const anotar = async (p: Persona, c: Partial<DatosDe['ficha']>, texto: string) => {
    if (p.fichas.length === 0) return crear({ tipo: 'ficha', datos: { clienteId: p.id, clienteNombre: p.nombre, telefono: p.telefono, bloqueado: false, perdonadas: [], ...c } }, texto)
    for (const f of p.fichas) { const mal = await cambiar(f, { datos: { ...f.datos, ...c } }, f === p.fichas.at(-1) ? texto : undefined); if (mal) return mal }
    return null
  }
  const perdonar = (p: Persona, ids: string[], c: Partial<DatosDe['ficha']> = {}, texto = 'Falta perdonada') => anotar(p, { ...c, perdonadas: [...new Set([...p.fichas.flatMap(f => f.datos.perdonadas), ...ids])] }, texto)
  const bloquear = async () => {
    const p = personas.find(x => x.id === aQuien)
    if (p && (await anotar(p, { bloqueado: true, motivo: motivo.trim() || undefined }, `${p.nombre} ya no puede reservar por tu sitio`)) === null) { setAQuien(''); setMotivo('') }
  }
  return (
    <div className="rv-pagina">
      <Encabezado rotulo={rubroPorKey(negocio.rubro).label} titulo={modulo.label} bajada={guardada.tope > 0 ? `Quién reservó y no vino. Con ${cuenta(guardada.tope, 'falta', 'faltas')}, ya no puede reservar por tu sitio.` : 'Quién reservó y no vino. Las faltas se anotan, pero no frenan a nadie.'} />
      <div className="rv-kpis rv-kpis--3" style={{ marginBottom: 16 }}>
        <Kpi i={0} label="Con faltas" Icon={Users} valor={personas.filter(p => p.faltas.length > 0).length} nota={guardada.meses === 1 ? 'en el último mes' : `en los últimos ${guardada.meses} meses`} />
        <Kpi i={1} label="No pueden reservar" Icon={Ban} valor={personas.filter(p => p.frenado).length} nota="por tu sitio" />
        <Kpi i={2} label="Faltas" Icon={UserX} valor={personas.reduce((s, p) => s + p.faltas.length, 0)} nota="sin perdonar" />
      </div>
      <div className="rv-pila">
        <Seccion titulo="¿Vinieron?" bajada={`Lo de hoy y los últimos ${DIAS_PARA_MARCAR} días. Marcá solo a quien no apareció.`}>
          {recientes.length === 0 ? <Vacio titulo="Nada para marcar" texto="Cuando empiece una reserva, aparece acá." /> : (
            <div className="rv-lista">
              {recientes.map(r => (
                <div key={r.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                  <span className="rv-item-cuerpo" style={{ flex: '1 1 180px' }}><span className="rv-item-titulo">{quienDe(r, clientes)}</span><span className="rv-item-sub">{dondeYCuando(negocio, r)}</span></span>
                  <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(r.id)}>Ver</button>
                  <BotonConfirmar pregunta="¿No vino? No se puede deshacer, pero después podés perdonar la falta." si="Sí, no vino" onConfirmar={() => void onCambiarReserva(r.id, NO_VINO, 'Falta anotada')}>No vino</BotonConfirmar>
                </div>
              ))}
            </div>
          )}
        </Seccion>
        <Seccion titulo="Con faltas o bloqueados">
          {conAlgo.length === 0 ? <Vacio titulo="Nadie por ahora" texto="Acá aparece quien reservó y no vino." /> : (
            <div className="rv-lista">
              {conAlgo.map(p => {
                const wa = linkWhatsApp(p.telefono, `Hola ${p.nombre.split(' ')[0]}, te escribimos de ${negocio.nombre}.`)
                const suMotivo = p.fichas.find(f => f.datos.bloqueado)?.datos.motivo
                return (
                  <div key={p.id} className="rv-item" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    <Sigla nombre={p.nombre} size={32} />
                    <span className="rv-item-cuerpo" style={{ flex: '1 1 200px' }}>
                      <span className="rv-item-titulo">{p.nombre}</span>
                      <span className="rv-item-sub">{p.telefono}{suMotivo ? ` · ${suMotivo}` : ''}</span>
                      {p.faltas.map(f => (
                        <span key={f.id} className="rv-fila" style={{ gap: 8, marginTop: 6 }}><span className="rv-ayuda">Faltó el {fechaCorta(f.fecha)}</span><button type="button" className="rv-btn rv-btn--sm" onClick={() => void perdonar(p, [f.id])} aria-label={`Perdonar la falta de ${p.nombre} del ${fechaCorta(f.fecha)}`}>Perdonar</button></span>
                      ))}
                    </span>
                    <Chip tono={p.frenado ? 'error' : 'aviso'}>{p.bloqueado ? 'Bloqueado por vos' : p.frenado ? `${cuenta(p.faltas.length, 'falta', 'faltas')} · no puede reservar` : guardada.tope > 0 ? `${p.faltas.length} de ${guardada.tope}` : cuenta(p.faltas.length, 'falta', 'faltas')}</Chip>
                    {wa && <a className="rv-btn rv-btn--sm" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${p.nombre} por WhatsApp`}><MessageCircle size={15} aria-hidden /> WhatsApp</a>}
                    {p.frenado
                      ? <BotonConfirmar pregunta={p.faltas.length ? '¿Dejar que reserve? Se perdonan sus faltas.' : '¿Dejar que reserve?'} si="Sí, dejarlo" onConfirmar={() => void perdonar(p, p.faltas.map(f => f.id), { bloqueado: false, motivo: undefined }, 'Ya puede volver a reservar')}>Dejar que reserve</BotonConfirmar>
                      : <BotonConfirmar pregunta="¿Bloquear? No va a poder reservar por tu sitio." si="Sí, bloquear" onConfirmar={() => void anotar(p, { bloqueado: true }, `${p.nombre} ya no puede reservar por tu sitio`)}>Bloquear</BotonConfirmar>}
                  </div>
                )
              })}
            </div>
          )}
        </Seccion>
        <Seccion titulo="Tu regla">
          <div className="rv-pila">
            <div className="rv-dos">
              <Selector label="Con cuántas faltas no reserva más" valor={v.tope} onChange={tope => setV({ ...v, tope })} opciones={[{ id: 0, label: 'Nunca: solo anotarlas' }, ...[1, 2, 3, 4, 5].map(n => ({ id: n, label: cuenta(n, 'falta', 'faltas') }))]} />
              <Selector label="Cuánto dura una falta" valor={v.meses} onChange={meses => setV({ ...v, meses })} opciones={[{ id: 1, label: '1 mes' }, { id: 3, label: '3 meses' }, { id: 6, label: '6 meses' }, { id: 12, label: '1 año' }, { id: 24, label: '2 años' }]} />
            </div>
            <Nota tono="info"><span>Lo reconocemos por su teléfono, su email o su cuenta. Si reserva con otros datos, puede pasar. Vos siempre podés cargarle una reserva desde el panel.</span></Nota>
          </div>
        </Seccion>
        <Seccion titulo="Bloquear a alguien" bajada="Sin esperar a que junte faltas.">
          <div className="rv-pila">
            <div className="rv-dos">
              <Selector label="A quién" valor={aQuien} onChange={setAQuien} opciones={[{ id: '', label: 'Elegí a alguien' }, ...personas.filter(p => !p.bloqueado).sort((a, b) => a.nombre.localeCompare(b.nombre)).map(p => ({ id: p.id, label: `${p.nombre} · ${p.telefono}` }))]} />
              <Campo label="Por qué (solo lo ves vos)" value={motivo} onChange={setMotivo} maxLength={300} />
            </div>
            <div><button type="button" className="rv-btn" disabled={!aQuien} onClick={() => void bloquear()}><Ban size={15} aria-hidden /> Bloquear</button></div>
          </div>
        </Seccion>
      </div>
      <BarraGuardar cambiado={!igual(v, guardada)} onDescartar={() => setV(guardada)} onGuardar={() => { void onConfigurar?.({ faltas: v }, 'Regla guardada') }} />
    </div>
  )
}
