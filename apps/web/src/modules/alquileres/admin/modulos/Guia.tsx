// La guía de cada unidad: lo que el huésped lee en su reserva. Es privada (no
// está en el sitio): se ve solo con el enlace de una reserva confirmada, y el
// wifi y cómo entrar, recién cerca de la llegada y con todo pago.
import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { Area, BarraGuardar, Campo, Chip, Encabezado, Nota, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { anotarSinGuardar } from '@/design-system/reservas/sinGuardar'
import { capital, palabrasDe } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import GuiaDelHuesped, { HORAS_ANTES, guiaVisible } from '../../storefront/GuiaDelHuesped'
import { igual } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import type { PropsModulo } from './comunes'

type Datos = DatosDe['guia']
export const GUIA_VACIA: Datos = { llegada: '', wifi: '', claveWifi: '', acceso: '', normas: '', contacto: '', recomendaciones: '' }

export const guiaDe = (registros: Registro[], unidadId: string) => deTipo(registros, 'guia').find(g => g.recursoId === unidadId)
export const tieneAlgo = (g: Datos) => Object.values(g).some(x => x.trim() !== '')
const recortada = (g: Datos) => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.trim()])) as unknown as Datos

const CSS = `
  .alv { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  .alv-copiar { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; }
  .alv-copiar > .rv-campo { flex: 1 1 200px; }
  @media (max-width: 900px) { .alv { grid-template-columns: minmax(0, 1fr); } }
`

export default function Guia({ negocio, registros, modulo, crear, cambiar }: PropsModulo) {
  const unidades = negocio.propiedades
  const palabras = palabrasDe(negocio)
  const [unidadId, setUnidadId] = useState(unidades[0]?.id ?? '')
  // Un borrador por unidad: pasar de una a otra no pierde lo escrito.
  const [borradores, setBorradores] = useState<Record<string, Datos>>({})
  const [copiarDe, setCopiarDe] = useState('')
  const [copiada, setCopiada] = useState(false)
  const [etapa, setEtapa] = useState<'antes' | 'cerca'>('antes')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const guardada = (id: string): Datos => ({ ...GUIA_VACIA, ...guiaDe(registros, id)?.datos })
  const cambio = (id: string) => !!borradores[id] && !igual(borradores[id], guardada(id))
  const v = borradores[unidadId] ?? guardada(unidadId)
  const otrasSinGuardar = unidades.filter(u => u.id !== unidadId && cambio(u.id))
  const hayOtras = otrasSinGuardar.length > 0
  // La barra avisa por la unidad que se ve; esto, por las otras: el panel pregunta antes de irse.
  useEffect(() => (hayOtras ? anotarSinGuardar() : undefined), [hayOtras])

  if (!unidades.length) return <div className="rv-pagina"><Encabezado titulo={modulo.label} bajada={modulo.para} /><Vacio titulo={`Todavía no cargaste ${palabras.genero === 'm' ? 'ningún' : 'ninguna'} ${palabras.unidad}`} texto={`Cargá ${palabras.genero === 'm' ? 'el primero' : 'la primera'} en «${capital(palabras.unidades)}» y volvé.`} /></div>

  const escribir = (d: Datos) => { setBorradores(b => ({ ...b, [unidadId]: d })); setError('') }
  const set = (k: keyof Datos) => (x: string) => { setCopiada(false); escribir({ ...v, [k]: x }) }
  const olvidar = (id: string) => setBorradores(b => Object.fromEntries(Object.entries(b).filter(([k]) => k !== id)))
  const conGuia = unidades.filter(u => u.id !== unidadId && tieneAlgo(guardada(u.id)))
  const origen = conGuia.some(u => u.id === copiarDe) ? copiarDe : conGuia[0]?.id ?? ''
  const copiar = () => { escribir(guardada(origen)); setCopiada(true) }
  const elegir = (id: string) => { setUnidadId(id); setCopiada(false); setError('') }
  const guardar = async () => {
    if (guardando) return
    const id = unidadId, registro = guiaDe(registros, id), datos = recortada(v)
    setError(''); setGuardando(true)
    const motivo = registro ? await cambiar(registro, { datos }, 'Guía guardada') : await crear({ tipo: 'guia', recursoId: id, datos }, 'Guía guardada')
    setGuardando(false)
    if (motivo === null) { olvidar(id); setCopiada(false) } else setError(motivo)
  }
  const vista = guiaVisible(v, etapa === 'antes' ? { confirmada: true, falta: 1, horasParaLlegar: 24 * 10 } : { confirmada: true, falta: 0, horasParaLlegar: 24 })

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado titulo={modulo.label} bajada="Lo que siempre te preguntan, en el enlace de su reserva. No aparece en tu sitio: lo lee solo quien reservó." />
      <div className="rv-pila">
        <Nota tono="info"><b>Qué ve y cuándo.</b> Con la reserva confirmada: cómo llegar, normas, contacto y recomendaciones. El wifi y cómo entrar, desde {HORAS_ANTES} horas antes de la llegada y solo si está todo pago.</Nota>
        <div className="alv">
          <div className="rv-pila">
            {(unidades.length > 1 || conGuia.length > 0) && (
              <section className="rv-card rv-card--pad rv-pila">
                <Selector label={`¿De qué ${palabras.unidad}?`} valor={unidadId} onChange={elegir} opciones={unidades.map(u => ({ id: u.id, label: `${u.nombre}${cambio(u.id) ? ' (sin guardar)' : tieneAlgo(guardada(u.id)) ? '' : ' (sin guía)'}` }))} />
                {conGuia.length > 0 && (
                  <div className="alv-copiar">
                    <Selector label="Copiar la guía de" valor={origen} onChange={setCopiarDe} opciones={conGuia.map(u => ({ id: u.id, label: u.nombre }))} />
                    {tieneAlgo(v) ? <BotonConfirmar className="rv-btn" pregunta="¿Reemplazar lo que está escrito?" si="Sí, copiar" onConfirmar={copiar}><Copy size={15} aria-hidden /> Copiar</BotonConfirmar>
                      : <button type="button" className="rv-btn" onClick={copiar}><Copy size={15} aria-hidden /> Copiar</button>}
                  </div>
                )}
                {copiada && <p className="rv-ayuda" role="status" style={{ margin: 0 }}>Copiada, sin guardar todavía. Revisá cómo entrar y el wifi: suelen cambiar en cada {palabras.unidad}.</p>}
              </section>
            )}
            <section className="rv-card rv-card--pad rv-pila" aria-label="Con la reserva confirmada">
              <div className="rv-entre"><h2 className="rv-h2">Lo general</h2><Chip>Con la reserva confirmada</Chip></div>
              <Area label="Cómo llegar" value={v.llegada} onChange={set('llegada')} maxLength={2000} placeholder="Pasando el puente, segundo portón verde." ayuda="Podés pegar el enlace del mapa." />
              <Area label="Normas" value={v.normas} onChange={set('normas')} maxLength={2000} placeholder="Silencio de 23 a 8. La basura va en…" />
              <Area label="Con quién hablar" value={v.contacto} onChange={set('contacto')} maxLength={500} placeholder="Nombre y teléfono, y a quién llamar en una urgencia." />
              <Area label="Recomendaciones" value={v.recomendaciones} onChange={set('recomendaciones')} maxLength={2000} placeholder="Dónde comer, qué visitar, dónde comprar." />
            </section>
            <section className="rv-card rv-card--pad rv-pila" aria-label="Cerca de la llegada y con todo pago">
              <div className="rv-entre"><h2 className="rv-h2">Wifi y cómo entrar</h2><Chip tono="aviso">{HORAS_ANTES} h antes y todo pago</Chip></div>
              <Area label="Cómo entrar" value={v.acceso} onChange={set('acceso')} maxLength={2000} placeholder="La llave está en la caja de la entrada. Código…" ayuda="No lo repitas en lo general: ahí se ve antes." />
              <div className="rv-dos"><Campo label="Red de wifi" value={v.wifi} onChange={set('wifi')} maxLength={100} autoComplete="off" /><Campo label="Clave del wifi" value={v.claveWifi} onChange={set('claveWifi')} maxLength={100} autoComplete="off" /></div>
            </section>
          </div>
          <section className="rv-pila" aria-label="Vista previa">
            <div className="rv-entre"><h2 className="rv-h2">Así lo ve</h2></div>
            <Segmentado label="Momento de la reserva" valor={etapa} onChange={setEtapa} lleno opciones={[{ id: 'antes', label: 'Al confirmar' }, { id: 'cerca', label: `${HORAS_ANTES} h antes` }]} />
            {tieneAlgo(v) ? <GuiaDelHuesped guia={vista} /> : <p className="rv-ayuda" style={{ margin: 0 }}>Mientras no escribas nada, {palabras.cliente === 'huésped' ? 'el huésped' : `el ${palabras.cliente}`} no ve esta parte.</p>}
          </section>
        </div>
        {error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}
      </div>
      <BarraGuardar cambiado={cambio(unidadId)} onDescartar={() => { olvidar(unidadId); setCopiada(false); setError('') }} onGuardar={() => void guardar()} motivo={guardando ? 'Guardando…' : undefined}
        nota={hayOtras ? `También hay cambios en ${otrasSinGuardar.map(u => u.nombre).join(', ')}.` : unidades.length > 1 ? `${capital(palabras.unidad)}: ${unidades.find(u => u.id === unidadId)?.nombre}` : undefined} />
    </div>
  )
}
