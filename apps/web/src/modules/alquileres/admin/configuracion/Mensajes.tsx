// Recordatorios y mensajes: lo que el negocio escribe solo por WhatsApp en
// cuatro momentos (confirmación, recordatorio 24 h antes, seña pendiente,
// agradecimiento). Cada uno se prende o se apaga y su texto se edita con
// llaves ({nombre}, {fecha}…) que se reemplazan con los datos de la reserva;
// la vista previa los muestra con una reserva real de la agenda. El envío es
// simulado: "Mandar una prueba" avisa que en la demo no sale nada.
import { useRef, useState, type KeyboardEvent } from 'react'
import { Pencil, Plus, RotateCcw, Send } from 'lucide-react'
import { fechaCorta, hhmm } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { BarraGuardar, EtiquetaDemo, Modal, Sigla } from '@/design-system/reservas/piezas'
import { HOY, MENSAJES, VARIABLES_MENSAJE, clientePorId, fechaDeReserva, mensajesDeFabrica, palabrasDe, rellenarMensaje, unidadPorId, type Cliente, type InfoMensaje, type MensajeAuto, type Reserva, type VariableMensaje } from '../../datos'
import { BotonFinal, Facil } from '../facil'
import { PaginaForm, igual, type Form } from './comun'

const CSS = `
  /* El celular del cliente, con lo que le va llegando. Se toca un mensaje para cambiarlo. */
  .msj { max-width: 460px; border-radius: 30px; border: 9px solid #12275A; background: #E8EEF8; overflow: hidden; } .dark .msj { border-color: #44598A; background: #0E1524; }
  .msj-cab { display: flex; align-items: center; gap: 11px; padding: 13px 16px; background: #12275A; color: #DCE8FF; font-size: 14px; line-height: 1.3; } .dark .msj-cab { background: #1C2C54; } .msj-cab b { display: block; font-size: 16.5px; color: #FFFFFF; }
  .msj-hilo { padding: 14px 12px 18px; display: grid; gap: 18px; }
  .msj-cuando { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 7px; font-size: 14.5px; font-weight: 700; color: #22304F; } .dark .msj-cuando { color: #DCE8FF; } .msj-cuando small { display: block; font-size: 14px; font-weight: 500; }
  .msj-globo { appearance: none; border: 0; width: 92%; padding: 11px 13px 10px; border-radius: 4px 18px 18px 18px; background: #FFFFFF; color: #22304F; font: inherit; font-size: 15.5px; line-height: 1.45; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; cursor: pointer; display: block; } .dark .msj-globo { background: #22304F; color: #EAF0FC; } .msj-globo b { font-weight: 700; } .msj-globo > span:last-child { display: flex; justify-content: flex-end; align-items: center; gap: 5px; margin-top: 5px; font-size: 14px; font-weight: 600; color: #2B5FB8; } .dark .msj-globo > span:last-child { color: #9DC0FF; }
  .msj-globo:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  .msj [data-on='false'] .msj-globo { background: transparent; border: 2px dashed #7D8BA8; color: #44557B; } .dark .msj [data-on='false'] .msj-globo { color: #B9C6E2; }
  .msj-datos { display: flex; flex-wrap: wrap; gap: 8px; } .msj-datos button { min-height: 46px; }
`
/** Cómo se nombra cada dato de la reserva: la llave es para guardar, no para leer. */
const DATO: Record<VariableMensaje, string> = { nombre: 'Su nombre', negocio: 'Tu negocio', unidad: 'Qué reservó', fecha: 'La fecha', hora: 'La hora', total: 'El total', sena: 'La seña', saldo: 'Lo que falta', link: 'El enlace' }

export default function Mensajes({ negocio, reservas, clientes, onGuardar, onAviso }: Form & { reservas: Reserva[]; clientes: Cliente[]; onAviso: (titulo: string, detalle?: string) => void }) {
  const [lista, setLista] = useState<MensajeAuto[]>(negocio.mensajes)
  const [abierto, setAbierto] = useState<string | null>(null)
  const cambiado = !igual(lista, negocio.mensajes)
  const editar = (id: string, c: Partial<MensajeAuto>) => setLista(lista.map(m => (m.id === id ? { ...m, ...c } : m)))
  const fabrica = mensajesDeFabrica(negocio.tipo)
  const palabras = palabrasDe(negocio)
  const prendidos = lista.filter(m => m.on).length

  // La reserva de ejemplo: la próxima confirmada de la agenda (o la primera que haya).
  const ejemplo = reservas.filter(r => r.estado === 'confirmada' && fechaDeReserva(r) >= HOY).sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)))[0] ?? reservas[0]
  const cliente = ejemplo ? clientePorId(ejemplo.clienteId, clientes) : undefined
  const unidad = ejemplo ? unidadPorId(negocio, ejemplo.unidadId) : undefined
  const prop = ejemplo ? negocio.propiedades.find(p => p.id === ejemplo.unidadId) : undefined
  const datos: Record<VariableMensaje, string> = {
    nombre: cliente?.nombre.split(' ')[0] ?? 'Sofía',
    negocio: negocio.nombre,
    unidad: unidad?.nombre ?? palabras.unidad,
    fecha: ejemplo ? fechaCorta(fechaDeReserva(ejemplo)) : fechaCorta(HOY),
    hora: hhmm(ejemplo?.inicio ?? prop?.checkIn ?? 15 * 60),
    total: pesos(ejemplo?.total ?? 45000),
    sena: pesos(ejemplo?.sena ?? 22500),
    saldo: pesos((ejemplo?.total ?? 45000) - (ejemplo?.sena ?? 22500)),
    link: `orbita.site/${negocio.slug}/r/${(ejemplo?.id ?? 'demo').slice(-4).toUpperCase()}`,
  }

  const elegido = MENSAJES.find(m => m.id === abierto), suyo = lista.find(m => m.id === abierto)
  return (
    <PaginaForm titulo="Recordatorios y mensajes" conclusion={prendidos === 0 ? 'No sale ningún mensaje solo' : prendidos === 1 ? 'Sale un mensaje solo' : `Salen ${prendidos} mensajes solos`} bajada="Así le llegan a quien reserva. Tocá uno para cambiarlo.">
      <style>{CSS}</style>
      <div className="msj">
        <div className="msj-cab"><Sigla nombre={negocio.nombre} size={42} /><span><b>{negocio.nombre}</b>para {cliente?.nombre ?? 'Sofía Ramírez'}</span></div>
        <div className="msj-hilo">{MENSAJES.map(meta => {
          const m = lista.find(x => x.id === meta.id)
          return m && (
            <div key={meta.id} role="group" aria-label={meta.titulo} data-on={m.on}>
              <div className="msj-cuando"><span>{meta.titulo}<small>{meta.cuando}</small></span><button type="button" role="switch" aria-checked={m.on} aria-label={`Mandar ${meta.titulo.toLowerCase()}`} className="rv-switch" onClick={() => editar(meta.id, { on: !m.on })} /></div>
              <button type="button" className="msj-globo" onClick={() => setAbierto(meta.id)} aria-label={`Cambiar ${meta.titulo.toLowerCase()}: ${rellenarMensaje(m.texto, datos)}`}><Relleno texto={m.texto} datos={datos} /><span aria-hidden><Pencil size={14} /> Cambiar</span></button>
            </div>
          )
        })}</div>
      </div>
      <p style={{ margin: '14px 0 0' }}><EtiquetaDemo>Demo: no se manda nada</EtiquetaDemo></p>
      {elegido && suyo && <Editor meta={elegido} m={suyo} datos={datos} original={fabrica.find(f => f.id === elegido.id)?.texto ?? suyo.texto} onCerrar={() => setAbierto(null)} onCambio={c => editar(elegido.id, c)} onPrueba={() => onAviso('Prueba enviada', `Demo: no se mandó ningún WhatsApp a ${datos.nombre}.`)} />}
      <BarraGuardar cambiado={cambiado} onDescartar={() => setLista(negocio.mensajes)} onGuardar={() => onGuardar({ mensajes: lista }, 'Mensajes guardados')} />
    </PaginaForm>
  )
}

/** Para escribir se ve [La seña]; se guarda {sena}. */
const CLAVES = Object.entries(DATO) as [VariableMensaje, string][]
export const aLeer = (t: string) => t.replace(/\{([a-z]+)\}/g, (x, k: string) => (Object.hasOwn(DATO, k) ? `[${DATO[k as VariableMensaje]}]` : x))
export const aGuardar = (t: string) => CLAVES.reduce((s, [k, d]) => s.replaceAll(`[${d}]`, `{${k}}`), t)

/** El mensaje con los datos de la reserva puestos; lo que no es un dato conocido queda en rojo. */
function Relleno({ texto, datos }: { texto: string; datos: Record<VariableMensaje, string> }) {
  return <>{texto.split(/(\{[a-z]+\})/g).map((p, i) => {
    const k = /^\{([a-z]+)\}$/.exec(p)
    if (!k) return <span key={i}>{p}</span>
    const v = (datos as Record<string, string>)[k[1]]
    return v ? <b key={i}>{v}</b> : <b key={i} style={{ color: 'var(--color-error)' }}>{p}</b>
  })}</>
}

function Editor({ meta, m, datos, original, onCambio, onPrueba, onCerrar }: { meta: InfoMensaje; m: MensajeAuto; datos: Record<VariableMensaje, string>; original: string; onCambio: (c: Partial<MensajeAuto>) => void; onPrueba: () => void; onCerrar: () => void }) {
  const area = useRef<HTMLTextAreaElement>(null)
  const id = `alc-msj-${meta.id}`
  const texto = aLeer(m.texto)
  const poner = (t: string, cursor: number) => { onCambio({ texto: aGuardar(t) }); requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(cursor, cursor) }) }
  // Inserta el dato donde está el cursor (o al final) y deja el cursor después.
  const insertar = (k: VariableMensaje) => {
    const el = area.current, ficha = `[${DATO[k]}]`, ini = el?.selectionStart ?? texto.length, fin = el?.selectionEnd ?? texto.length
    poner(texto.slice(0, ini) + ficha + texto.slice(fin), ini + ficha.length)
  }
  // Un dato se borra entero: a medias quedaría escrito tal cual en el mensaje.
  const borrar = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const { selectionStart: ini, selectionEnd: fin } = e.currentTarget
    if (e.key !== 'Backspace' || ini !== fin) return
    const ficha = CLAVES.map(([, d]) => `[${d}]`).find(f => texto.slice(0, ini).endsWith(f))
    if (ficha) { e.preventDefault(); poner(texto.slice(0, ini - ficha.length) + texto.slice(ini), ini - ficha.length) }
  }
  return (
    <Modal titulo={meta.titulo} bajada={`${meta.cuando}. ${meta.ayuda}`} ancho={540} onCerrar={onCerrar} pie={<BotonFinal onClick={onCerrar}>Listo</BotonFinal>}>
      <Facil>
        <div className="rv-campo"><label htmlFor={id}>Qué dice</label><textarea id={id} ref={area} className="rv-textarea" style={{ fontSize: 17, lineHeight: 1.45 }} value={texto} onKeyDown={borrar} onChange={e => onCambio({ texto: aGuardar(e.target.value).slice(0, 600) })} rows={6} /></div>
        <div role="group" aria-label="Sumar un dato"><h4>Sumar un dato de la reserva</h4><div className="msj-datos">{VARIABLES_MENSAJE.map(k => <button key={k} type="button" className="rv-btn" onClick={() => insertar(k)}><Plus size={15} aria-hidden /> {DATO[k]}</button>)}</div></div>
        <div><h4>Así le llega</h4><p style={{ margin: 0, padding: '12px 14px', borderRadius: '4px 18px 18px 18px', background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 16, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><Relleno texto={m.texto} datos={datos} /></p></div>
        <div className="msj-datos"><button type="button" className="rv-btn" onClick={onPrueba}><Send size={16} aria-hidden /> Mandar una prueba</button>{m.texto !== original && <button type="button" className="rv-btn" onClick={() => onCambio({ texto: original })}><RotateCcw size={16} aria-hidden /> Volver al de siempre</button>}</div>
      </Facil>
    </Modal>
  )
}
