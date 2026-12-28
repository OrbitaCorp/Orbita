// Faltas: quién reservó y no vino. Cada ausencia es una falta; al llegar al
// tope, esa persona ya no puede reservar sola por el sitio (lo frena el
// servidor). El dueño puede perdonar, bloquear a mano y siempre cargarle una
// reserva desde el panel. Las cuentas están en datos/fidelidad.ts.
import { useState } from 'react'
import { Ban, Check, MessageCircle, Pencil, Undo2, UserX } from 'lucide-react'
import { fechaCorta, sumarDias } from '@/lib/reservas/fechas'
import { Campo, Modal } from '@/design-system/reservas/piezas'
import { HOY, cuenta, fechaDeReserva } from '../../datos'
import { faltasDe, type Persona, type ReglaDeFaltas } from '../../datos/fidelidad'
import type { DatosDe } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { Facil, Pregunta } from '../facil'
import { nombreDePila } from '../llaves'
import { CSS_RESUMEN, Titular } from '../resumen'
import { yaEmpezo } from '../yaEmpezo'
import { Botones, VentanaRegla, dondeYCuando, quienDe, type PropsModulo } from './comunes'

/** Cuántos días para atrás se pregunta si vinieron. */
const DIAS_PARA_MARCAR = 3
export const NO_VINO = { estado: 'cancelada', noVino: true } as const

export default function Faltas({ negocio, reservas, clientes, modulo, personas = [], crear, cambiar, onConfigurar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const guardada = faltasDe(negocio)
  const [v, setV] = useState<ReglaDeFaltas | null>(null)
  const [viendo, setViendo] = useState<string | null>(null)
  const [marcando, setMarcando] = useState<string | null>(null)
  const [bloqueando, setBloqueando] = useState(false)
  const [busca, setBusca] = useState('')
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
  const frenados = conAlgo.filter(p => p.frenado).length, avisados = conAlgo.length - frenados
  const ver = conAlgo.find(p => p.id === viendo)
  const suMotivo = ver?.fichas.find(f => f.datos.bloqueado)?.datos.motivo
  const noVino = recientes.find(r => r.id === marcando)
  const candidatos = personas.filter(p => !p.frenado && (!busca.trim() || `${p.nombre} ${p.telefono}`.toLowerCase().includes(busca.trim().toLowerCase()))).sort((a, b) => a.nombre.localeCompare(b.nombre)).slice(0, 8)
  const frase = (r: ReglaDeFaltas) => (r.tope > 0 ? `Con ${cuenta(r.tope, 'falta', 'faltas')}, no reserva más por tu sitio.` : 'Se anotan, pero no frenan a nadie.')
  return (
    <div className="rv-pagina res fal"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={<><b>{frase(guardada)}</b> Vos siempre podés cargarle una reserva.</>}><span className="rv-sr">{modulo.label}: </span>{conAlgo.length === 0 ? 'Nadie te dejó plantado' : [frenados ? `${frenados} con roja` : '', avisados ? `${avisados} con amarilla` : ''].filter(Boolean).join(' y ')}</Titular>
      <div className="fal-botones"><button type="button" className="rv-btn" onClick={() => setV(guardada)}><Pencil size={17} aria-hidden /> Cambiar la regla</button><button type="button" className="rv-btn" onClick={() => setBloqueando(true)}><Ban size={17} aria-hidden /> Bloquear a alguien</button></div>

      {conAlgo.length > 0 && <ul className="res-lista">{conAlgo.map(p => {
        const wa = linkWhatsApp(p.telefono, `Hola ${nombreDePila(p.nombre)}, te escribimos de ${negocio.nombre}.`)
        return (
          <li key={p.id} className="res-persona">
            <button type="button" onClick={() => setViendo(p.id)} aria-label={`${p.nombre}: ${p.frenado ? 'no puede reservar' : cuenta(p.faltas.length, 'falta', 'faltas')}`}><Tarjeta roja={p.frenado} n={p.faltas.length} /><span><b>{p.nombre}</b><small>{p.bloqueado ? 'Lo bloqueaste vos' : p.frenado ? 'No puede reservar por tu sitio' : `Faltó el ${fechaCorta(p.faltas[0].fecha)}${guardada.tope > 0 ? `. Con ${guardada.tope - p.faltas.length} más, roja` : ''}`}</small></span></button>
            {wa && <a className="rv-btn" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${p.nombre} por WhatsApp`}><MessageCircle size={19} aria-hidden /></a>}
          </li>
        )
      })}</ul>}

      <h2>{recientes.length ? '¿Vinieron todos?' : 'Nada para marcar'}</h2>
      {recientes.length === 0 ? <p className="res-sub">Cuando empiece una reserva, aparece acá.</p> : <>
        <p className="res-sub" style={{ marginBottom: 12 }}>De hoy y los últimos {DIAS_PARA_MARCAR} días. Marcá solo a quien no apareció.</p>
        <ul className="res-lista">{recientes.map(r => <li key={r.id} className="res-persona"><button type="button" onClick={() => onVerReserva(r.id)} aria-label={`Ver la reserva de ${quienDe(r, clientes)}`}><span><b>{quienDe(r, clientes)}</b><small>{dondeYCuando(negocio, r)}</small></span></button><button type="button" className="rv-btn" onClick={() => setMarcando(r.id)}>No vino</button></li>)}</ul>
      </>}

      {noVino && <Pregunta titulo={`¿${quienDe(noVino, clientes)} no vino?`} texto={dondeYCuando(negocio, noVino)} onVolver={() => setMarcando(null)} respuestas={[{ label: 'No vino', detalle: 'Se anota una falta. Después se la podés perdonar.', peligro: true, Icon: UserX, onElegir: () => { setMarcando(null); void onCambiarReserva(noVino.id, NO_VINO, 'Falta anotada') } }]} />}
      {ver && <Pregunta titulo={ver.nombre} volver="Cerrar" onVolver={() => setViendo(null)} texto={<>{ver.telefono}{suMotivo ? <><br />Lo bloqueaste: {suMotivo}</> : null}</>} respuestas={[
        ...ver.faltas.map((f, i) => ({ label: `Perdonar ${i > 0 && ver.faltas[i - 1].fecha === f.fecha ? 'otra' : 'la'} del ${fechaCorta(f.fecha)}`, detalle: 'Esa falta deja de contar.', Icon: Undo2, onElegir: () => { setViendo(null); void perdonar(ver, [f.id]) } })),
        ver.frenado ? { label: 'Dejar que reserve', detalle: ver.faltas.length ? 'Se le perdonan todas las faltas.' : 'Vuelve a poder reservar por tu sitio.', Icon: Check, onElegir: () => { setViendo(null); void perdonar(ver, ver.faltas.map(f => f.id), { bloqueado: false, motivo: undefined }, 'Ya puede volver a reservar') } }
          : { label: 'Mostrarle la roja ahora', detalle: 'No va a poder reservar por tu sitio.', peligro: true, Icon: Ban, onElegir: () => { setViendo(null); void anotar(ver, { bloqueado: true }, `${ver.nombre} ya no puede reservar por tu sitio`) } },
      ]} />}
      {v && (
        <VentanaRegla titulo="La regla" resumen={frase(v)} onCerrar={() => setV(null)} onGuardar={async () => (await onConfigurar?.({ faltas: v }, 'Regla guardada')) ?? null}>
          <Botones titulo="¿Con cuántas faltas no reserva más?" valor={v.tope} onChange={tope => setV({ ...v, tope })} opciones={[...[1, 2, 3, 4, 5].map(n => ({ id: n, label: String(n) })), { id: 0, label: 'Nunca' }]} />
          <Botones titulo="¿Cuánto dura una falta?" valor={v.meses} onChange={meses => setV({ ...v, meses })} opciones={[{ id: 1, label: '1 mes' }, { id: 3, label: '3 meses' }, { id: 6, label: '6 meses' }, { id: 12, label: '1 año' }, { id: 24, label: '2 años' }]} />
          <p className="aln-guia">Se reconoce a cada uno por su teléfono, su email o su cuenta. Si reserva con otros datos, puede pasar.</p>
        </VentanaRegla>
      )}
      {bloqueando && (
        <Modal titulo="Bloquear a alguien" bajada="No va a poder reservar por tu sitio." ancho={480} onCerrar={() => setBloqueando(false)}>
          <Facil>
            <Campo label="Por qué (solo lo ves vos)" value={motivo} onChange={setMotivo} maxLength={300} />
            <Campo label="¿A quién?" value={busca} onChange={setBusca} placeholder="Nombre o teléfono" />
            <ul className="aln-lista">{candidatos.map(p => <li key={p.id}><button type="button" className="aln-op" data-peligro style={{ paddingLeft: 14 }} onClick={() => { void anotar(p, { bloqueado: true, motivo: motivo.trim() || undefined }, `${p.nombre} ya no puede reservar por tu sitio`); setBloqueando(false); setMotivo(''); setBusca('') }}><span>Bloquear a {p.nombre}<small>{p.telefono}</small></span><Ban size={18} aria-hidden /></button></li>)}</ul>
            {candidatos.length === 0 && <p className="aln-guia">Nadie coincide.</p>}
          </Facil>
        </Modal>
      )}
    </div>
  )
}

const CSS = `
  .fal { max-width: 760px; }
  .fal-botones { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; } .fal-botones .rv-btn { min-height: 48px; border-radius: 14px; }
  /* Como el árbitro: amarilla avisa, roja no reserva más. El número es cuántas faltas tiene. */
  .fal-tarjeta { flex-shrink: 0; width: 34px; height: 46px; border-radius: 5px; display: grid; place-items: center; transform: rotate(-7deg); background: #FFD400; color: #2E2600; font-size: 20px; font-weight: 800; font-variant-numeric: tabular-nums; box-shadow: inset 0 0 0 2px rgba(0,0,0,0.12); }
  .fal-tarjeta[data-roja='true'] { background: #D92D20; color: #FFFFFF; }
`
function Tarjeta({ roja, n }: { roja: boolean; n: number }) {
  return <i className="fal-tarjeta" data-roja={roja} style={{ fontStyle: 'normal' }} aria-hidden>{n || <Ban size={18} />}</i>
}
