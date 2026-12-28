// La guía de cada unidad: lo que el huésped lee en su reserva. Es privada (no
// está en el sitio): se ve solo con el enlace de una reserva confirmada, y el
// wifi y cómo entrar, recién cerca de la llegada y con todo pago.
import { Fragment, useState } from 'react'
import { Copy, Eye, Lock, Pencil } from 'lucide-react'
import { Area, Campo, Modal, Vacio } from '@/design-system/reservas/piezas'
import { capital, palabrasDe } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import GuiaDelHuesped, { HORAS_ANTES, guiaVisible } from '../../storefront/GuiaDelHuesped'
import { BotonFinal, Facil, Pregunta } from '../facil'
import { Llavero } from '../LlaveDibujo'
import { siglaDeUnidad } from '../llaves'
import { CSS_RESUMEN, Opciones, Titular } from '../resumen'
import type { PropsModulo } from './comunes'

type Datos = DatosDe['guia']
export const GUIA_VACIA: Datos = { llegada: '', wifi: '', claveWifi: '', acceso: '', normas: '', contacto: '', recomendaciones: '' }

export const guiaDe = (registros: Registro[], unidadId: string) => deTipo(registros, 'guia').find(g => g.recursoId === unidadId)
export const tieneAlgo = (g: Datos) => Object.values(g).some(x => x.trim() !== '')

/** Lo que pregunta siempre quien reservó, en el orden en que lo pregunta. `cerca`: se ve recién cerca de la llegada y con todo pago. */
const PREGUNTAS: { id: string; pregunta: string; campos: (keyof Datos)[]; cerca?: boolean; ejemplo: string; ayuda?: string }[] = [
  { id: 'llegada', pregunta: '¿Cómo llego?', campos: ['llegada'], ejemplo: 'Pasando el puente, segundo portón verde.', ayuda: 'Podés pegar el enlace del mapa.' },
  { id: 'acceso', pregunta: '¿Cómo entro?', campos: ['acceso'], cerca: true, ejemplo: 'La llave está en la caja de la entrada. Código…' },
  { id: 'wifi', pregunta: '¿Cuál es el wifi?', campos: ['wifi', 'claveWifi'], cerca: true, ejemplo: '' },
  { id: 'normas', pregunta: '¿Qué tengo que saber de la casa?', campos: ['normas'], ejemplo: 'Silencio de 23 a 8. La basura va en…' },
  { id: 'contacto', pregunta: 'Si pasa algo, ¿a quién llamo?', campos: ['contacto'], ejemplo: 'Nombre y teléfono, y a quién llamar en una urgencia.' },
  { id: 'recomendaciones', pregunta: '¿Dónde se come bien por ahí?', campos: ['recomendaciones'], ejemplo: 'Dónde comer, qué visitar, dónde comprar.' },
]
const MAXIMO: Partial<Record<keyof Datos, number>> = { contacto: 500, wifi: 100, claveWifi: 100 }

const CSS = `
  /* Una charla: quien reservó pregunta, vos contestás una sola vez. Lo que falta contestar está en línea de puntos. */
  .gui { max-width: 620px; }
  .gui-unidades { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 0 0 14px; padding: 2px; } .gui-unidades::-webkit-scrollbar { display: none; }
  .gui-unidades button { appearance: none; flex-shrink: 0; display: flex; align-items: center; gap: 9px; min-height: 54px; padding: 6px 16px 6px 8px; border: 2px solid transparent; border-radius: 16px; background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 15px; font-weight: 600; text-align: left; cursor: pointer; }
  .gui-unidades small { display: block; font-size: 13.5px; font-weight: 500; color: var(--color-body); } .gui-unidades button[aria-pressed='true'] { border-color: var(--color-primary); }
  .gui-charla { border-radius: 22px; padding: 18px 14px; background: color-mix(in srgb, #25D366 9%, var(--color-bg)); display: grid; gap: 7px; }
  .gui-pide { justify-self: start; max-width: 86%; margin: 8px 0 0; padding: 10px 14px; border-radius: 4px 16px 16px 16px; background: var(--color-bg); color: var(--color-text); font-size: 16px; font-weight: 600; box-shadow: 0 1px 2px rgba(18,39,90,0.12); }
  .gui-pide:first-child { margin-top: 0; }
  .gui-contesta { appearance: none; justify-self: end; max-width: 90%; border: 0; padding: 11px 14px; border-radius: 16px 4px 16px 16px; background: #D3F8D9; color: #0F2A18; font: inherit; font-size: 15.5px; line-height: 1.4; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; cursor: pointer; }
  .gui-contesta small { display: flex; align-items: center; gap: 5px; margin-top: 6px; font-size: 13.5px; color: #2F5A3D; white-space: normal; }
  .gui-contesta[data-falta='true'] { background: transparent; border: 2px dashed #2F8F56; color: var(--color-text); font-weight: 600; display: inline-flex; align-items: center; gap: 8px; min-height: 48px; }
  .gui-contesta:focus-visible, .gui-unidades button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .gui-pie { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; } .gui-pie .rv-btn { min-height: 48px; border-radius: 14px; flex: 1 1 200px; }
`

export default function Guia({ negocio, registros, modulo, crear, cambiar }: PropsModulo) {
  const unidades = negocio.propiedades
  const palabras = palabrasDe(negocio)
  const [unidadId, setUnidadId] = useState(unidades[0]?.id ?? '')
  const [contestando, setContestando] = useState<string | null>(null)
  const [copiando, setCopiando] = useState(false)
  const [viendo, setViendo] = useState(false)
  const [error, setError] = useState('')
  const guardada = (id: string): Datos => ({ ...GUIA_VACIA, ...guiaDe(registros, id)?.datos })
  if (!unidades.length) return <div className="rv-pagina res"><style>{CSS_RESUMEN}</style><h1 className="res-titular">{modulo.label}</h1><Vacio titulo={`Todavía no cargaste ${palabras.genero === 'm' ? 'ningún' : 'ninguna'} ${palabras.unidad}`} texto={`Cargá ${palabras.genero === 'm' ? 'el primero' : 'la primera'} en «${capital(palabras.unidades)}» y volvé.`} /></div>

  const v = guardada(unidadId)
  const contestada = (p: (typeof PREGUNTAS)[number], g = v) => p.campos.some(c => g[c].trim() !== '')
  const faltan = PREGUNTAS.filter(p => !contestada(p)).length
  const conGuia = unidades.filter(u => u.id !== unidadId && tieneAlgo(guardada(u.id)))
  const guardar = (d: Partial<Datos>, aviso: string) => {
    const registro = guiaDe(registros, unidadId)
    const datos = Object.fromEntries(Object.entries({ ...v, ...d }).map(([k, x]) => [k, x.trim()])) as unknown as Datos
    return registro ? cambiar(registro, { datos }, aviso) : crear({ tipo: 'guia', recursoId: unidadId, datos }, aviso)
  }
  // Cómo entrar y el wifi son de cada una: copiarlos mandaría a la gente a la puerta equivocada.
  const copiar = async (id: string) => {
    setCopiando(false); setError('')
    const { acceso: _a, wifi: _w, claveWifi: _c, ...general } = guardada(id)
    void _a; void _w; void _c
    const motivo = await guardar(general, 'Copiado. Falta cómo entrar y el wifi, que son de cada una')
    if (motivo) setError(motivo)
  }
  const pregunta = PREGUNTAS.find(p => p.id === contestando)
  const texto = (p: (typeof PREGUNTAS)[number]) => p.id === 'wifi' ? `Red: ${v.wifi || '—'}\nClave: ${v.claveWifi || '—'}` : v[p.campos[0]]
  return (
    <div className="rv-pagina res gui"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada="Contestá una sola vez: quien reserva lo lee en el enlace de su reserva. En tu sitio no aparece."><span className="rv-sr">{modulo.label}: </span>{faltan === 0 ? 'Ya contestaste todo' : faltan === PREGUNTAS.length ? 'Lo que siempre te preguntan' : `${faltan === 1 ? 'Falta 1 respuesta' : `Faltan ${faltan} respuestas`}`}</Titular>
      {unidades.length > 1 && <div className="gui-unidades" role="group" aria-label={`De qué ${palabras.unidad}`}>{unidades.map((u, i) => { const n = PREGUNTAS.filter(p => contestada(p, guardada(u.id))).length; return <button key={u.id} type="button" aria-pressed={u.id === unidadId} onClick={() => { setUnidadId(u.id); setError('') }}><Llavero i={i} sigla={siglaDeUnidad(u.nombre)} size={36} /><span>{u.nombre}<small>{n ? `${n} de ${PREGUNTAS.length}` : '(sin guía)'}</small></span></button> })}</div>}
      <section className="gui-charla" aria-label="Preguntas y respuestas">
        {PREGUNTAS.map(p => <Fragment key={p.id}>
          <p className="gui-pide">{p.pregunta}</p>
          {contestada(p) ? <button type="button" className="gui-contesta" onClick={() => setContestando(p.id)} aria-label={`Cambiar la respuesta a ${p.pregunta}`}>{texto(p)}{p.cerca && <small><Lock size={13} aria-hidden /> Se ve {HORAS_ANTES} horas antes, con todo pago</small>}</button>
            : <button type="button" className="gui-contesta" data-falta onClick={() => setContestando(p.id)} aria-label={`Contestar ${p.pregunta}`}><Pencil size={17} aria-hidden /> Contestar</button>}
        </Fragment>)}
      </section>
      {error && <p role="alert" className="rv-error" style={{ margin: '10px 0 0' }}>{error}</p>}
      <div className="gui-pie">
        <button type="button" className="rv-btn" onClick={() => setViendo(true)}><Eye size={18} aria-hidden /> Así lo ve</button>
        {conGuia.length > 0 && <button type="button" className="rv-btn" onClick={() => setCopiando(true)}><Copy size={18} aria-hidden /> Copiar de otra</button>}
      </div>
      {pregunta && <Contestar key={`${unidadId}${pregunta.id}`} pregunta={pregunta} valores={v} onGuardar={d => guardar(d, 'Respuesta guardada')} onCerrar={() => setContestando(null)} />}
      {copiando && <Pregunta titulo="¿De cuál copiás?" texto="Se copia todo menos cómo entrar y el wifi. Lo que ya habías escrito se reemplaza." volver="Volver" onVolver={() => setCopiando(false)} respuestas={conGuia.map(u => ({ label: u.nombre, Icon: Copy, onElegir: () => void copiar(u.id) }))} />}
      {viendo && <Vista datos={v} onCerrar={() => setViendo(false)} />}
    </div>
  )
}

function Contestar({ pregunta: p, valores, onGuardar, onCerrar }: { pregunta: (typeof PREGUNTAS)[number]; valores: Datos; onGuardar: (d: Partial<Datos>) => Promise<string | null>; onCerrar: () => void }) {
  const [d, setD] = useState<Partial<Datos>>(() => Object.fromEntries(p.campos.map(c => [c, valores[c]])))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    setError(''); setGuardando(true)
    const motivo = await onGuardar(d)
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo={p.pregunta} ancho={500} onCerrar={onCerrar} pie={<BotonFinal disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</BotonFinal>}>
      <Facil>
        {p.id === 'wifi' ? <><Campo label="La red" value={d.wifi ?? ''} onChange={wifi => setD({ ...d, wifi })} maxLength={100} autoComplete="off" /><Campo label="La clave" value={d.claveWifi ?? ''} onChange={claveWifi => setD({ ...d, claveWifi })} maxLength={100} autoComplete="off" /></>
          : <Area label="Tu respuesta" value={d[p.campos[0]] ?? ''} onChange={x => setD({ [p.campos[0]]: x })} maxLength={MAXIMO[p.campos[0]] ?? 2000} placeholder={p.ejemplo} ayuda={p.ayuda} />}
        {p.cerca && <p className="aln-guia"><Lock size={15} aria-hidden style={{ display: 'inline', verticalAlign: -2 }} /> La ve recién {HORAS_ANTES} horas antes de llegar y con todo pago. No la escribas en otra respuesta.</p>}
        {error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}
      </Facil>
    </Modal>
  )
}

function Vista({ datos, onCerrar }: { datos: Datos; onCerrar: () => void }) {
  const [etapa, setEtapa] = useState<'antes' | 'cerca'>('antes')
  return (
    <Modal titulo="Así lo ve" ancho={500} onCerrar={onCerrar} pie={<button type="button" className="rv-btn" style={{ flex: '1 1 100%', minHeight: 52, borderRadius: 14, fontSize: 16 }} onClick={onCerrar}>Cerrar</button>}>
      <style>{CSS_RESUMEN}</style>
      <Opciones label="En qué momento" valor={etapa} onChange={setEtapa} opciones={[{ id: 'antes', label: 'Al reservar' }, { id: 'cerca', label: `${HORAS_ANTES} h antes` }]} />
      {tieneAlgo(datos) ? <GuiaDelHuesped guia={guiaVisible(datos, etapa === 'antes' ? { confirmada: true, falta: 1, horasParaLlegar: 24 * 10 } : { confirmada: true, falta: 0, horasParaLlegar: 24 })} /> : <p style={{ margin: 0, fontSize: 16 }}>Mientras no contestes nada, no ve esta parte.</p>}
    </Modal>
  )
}
