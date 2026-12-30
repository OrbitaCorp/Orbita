// Entradas: quien entra sin reserva (el chico del pelotero, el visitante de día
// del camping). Cada uno es una pulsera, y se va vaciando con el tiempo que le
// queda. Cada ingreso queda guardado en su día.
import { useEffect, useState, type CSSProperties } from 'react'
import { Clock, LogOut, MessageCircle, Plus, Trash2, Undo2, Wallet } from 'lucide-react'
import { duracionTxt, fechaCorta, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, FilaSwitch } from '@/design-system/reservas/piezas'
import { AHORA, HOY, ahoraEnArgentina, cuenta, type MetodoDePago } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { ElegirMetodo, Pregunta, type Respuesta } from '../facil'
import { CSS_RESUMEN, Parte, Titular } from '../resumen'
import { Formulario } from './Consumos'
import { Botones, Cobrar, type PropsModulo } from './comunes'

type Entrada = Registro<'entrada'>
const ULTIMO_MINUTO = 24 * 60 - 1

// ─── Las cuentas ─────────────────────────────────────────────────────────────
const diaDe = (e: Entrada): ISO => e.fecha ?? e.creado.slice(0, 10)
/** Los minutos que le quedan (negativo si se pasó), o null si entró sin límite. */
export const restanteDe = (d: Pick<DatosDe['entrada'], 'ingreso' | 'duracionMin'>, ahora: number) => (d.duracionMin ? d.ingreso + d.duracionMin - ahora : null)
export const restanteTxt = (min: number, varios = false) => (min === 0 ? 'Se cumple ahora' : min > 0 ? `${varios ? 'Les' : 'Le'} ${min === 1 ? 'queda' : 'quedan'} ${duracionTxt(min)}` : `Se ${varios ? 'pasaron' : 'pasó'} ${duracionTxt(-min)}`)

/** Los que están adentro ese día: primero el que antes se pasa; al final los que no tienen límite, por orden de llegada. */
export function adentroAhora(entradas: Entrada[], hoy: ISO, ahora: number): Entrada[] {
  const clave = (e: Entrada) => restanteDe(e.datos, ahora) ?? Infinity
  return entradas.filter(e => e.estado === 'adentro' && diaDe(e) === hoy)
    .sort((a, b) => { const x = clave(a), y = clave(b); return x === y ? a.datos.ingreso - b.datos.ingreso : x < y ? -1 : 1 })
}
export function resumenDelDia(entradas: Entrada[], dia: ISO): { ingresos: number; personas: number; recaudado: number; sinCobrar: number } {
  const suyas = entradas.filter(e => diaDe(e) === dia)
  const plata = (pagado: boolean) => suyas.filter(e => e.datos.pagado === pagado).reduce((s, e) => s + e.datos.precio, 0)
  return { ingresos: suyas.length, personas: suyas.reduce((s, e) => s + e.datos.cantidad, 0), recaudado: plata(true), sinCobrar: plata(false) }
}
/** De otros días: alguien a quien no se le marcó la salida, o que se fue sin pagar. */
export const pendientesDeAntes = (entradas: Entrada[], hoy: ISO) =>
  entradas.filter(e => diaDe(e) < hoy && (e.estado === 'adentro' || !e.datos.pagado)).sort((a, b) => diaDe(b).localeCompare(diaDe(a)) || a.datos.ingreso - b.datos.ingreso)
/** A qué hora salió: ahora, o si es de otro día, cuando se le cumplía (sin límite, al final de ese día). */
export const salidaDe = (e: Entrada, hoy: ISO, ahora: number) =>
  diaDe(e) === hoy ? Math.max(e.datos.ingreso, ahora) : Math.min(ULTIMO_MINUTO, e.datos.duracionMin ? e.datos.ingreso + e.datos.duracionMin : ULTIMO_MINUTO)
/** Lo que costó cada persona la última vez, mejor si fue por el mismo tiempo: se propone en el ingreso siguiente. */
export const precioPorPersona = (entradas: Entrada[], duracion?: number) => {
  const conPrecio = [...entradas].sort((a, b) => diaDe(b).localeCompare(diaDe(a)) || b.datos.ingreso - a.datos.ingreso).filter(e => e.datos.precio > 0 && e.datos.cantidad > 0)
  const ultima = conPrecio.find(e => duracion !== undefined && (e.datos.duracionMin ?? 0) === duracion) ?? conPrecio[0]
  return ultima ? Math.round(ultima.datos.precio / ultima.datos.cantidad) : 0
}

/** El día y la hora de ahora. En la demo son fijos; en un negocio real se vuelven a mirar cada minuto (AHORA es de cuando se abrió el panel). */
function useReloj(real: boolean): [ISO, number] {
  const [reloj, setReloj] = useState<[ISO, number] | null>(() => (real ? ahoraEnArgentina() : null))
  useEffect(() => {
    if (!real) return
    const id = setInterval(() => setReloj(ahoraEnArgentina()), 60_000)
    return () => clearInterval(id)
  }, [real])
  return reloj ?? [HOY, AHORA]
}
const instante = (real: boolean): [ISO, number] => (real ? ahoraEnArgentina() : [HOY, AHORA])

// ─── La pantalla ─────────────────────────────────────────────────────────────
const CSS = `
  .pul { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; } @media (min-width: 900px) { .pul { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .pul > li { min-width: 0; }
  /* La pulsera: una tira con los agujeros del broche; el color llega hasta el tiempo que queda. */
  .pul-tira { appearance: none; position: relative; display: block; width: 100%; min-height: 92px; border: 0; border-radius: 46px 20px 20px 46px; padding: 14px 16px 14px 62px; font: inherit; text-align: left; cursor: pointer; overflow: hidden; isolation: isolate; --tinta: #0F6E46; --fondo: #B9E8CE; background: #FFFFFF; color: #12275A; box-shadow: inset 0 0 0 3px var(--tinta); }
  .pul-tira::before { content: ''; position: absolute; z-index: -1; inset: 0 auto 0 0; width: calc(var(--queda) * 100%); min-width: 48px; background: var(--fondo); }
  .pul-tira::after { content: ''; position: absolute; left: 17px; top: 50%; width: 26px; height: 26px; margin-top: -13px; border-radius: 50%; background: var(--color-bg); box-shadow: 0 0 0 4px var(--tinta); }
  .pul-tira[data-hora='poco'] { --tinta: #B4540A; --fondo: #FFD9B3; } .pul-tira[data-hora='paso'] { --tinta: #C8372D; --fondo: #FFC9C2; } .pul-tira[data-hora='sin'] { --tinta: #2B5FB8; --fondo: #CFE3F7; } .pul-tira[data-hora='salio'] { --tinta: #8A94A8; --fondo: #E9ECF2; }
  .pul-tira b { display: block; font-size: 18.5px; line-height: 1.2; letter-spacing: -0.015em; overflow-wrap: anywhere; } .pul-tira strong { display: block; font-size: 17px; line-height: 1.3; color: var(--tinta); } .pul-tira[data-hora='salio'] strong { color: #44557B; }
  .pul-tira small { display: block; font-size: 14px; line-height: 1.35; color: #34456E; overflow-wrap: anywhere; }
  .pul-tira:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 3px; }
  .pul-botones { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; margin-top: 8px; } .pul-botones .rv-btn { min-height: 48px; border-radius: 13px; font-size: 16px; }
`
export default function Entradas({ negocio, modulo, registros, real, crear, cambiar, borrar }: PropsModulo) {
  const [hoy, ahora] = useReloj(real)
  const [nueva, setNueva] = useState(false)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<{ que: 'ver' | 'borrar' | 'salir' | 'mas'; id: string } | null>(null)
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [error, setError] = useState('')
  // En un camping vienen a pasar el día: sin minutos, y la nota es para la patente.
  const porDia = negocio.tipo === 'estadia'
  const entradas = deTipo(registros, 'entrada')
  const adentro = adentroAhora(entradas, hoy, ahora)
  const salieron = entradas.filter(e => diaDe(e) === hoy && e.estado === 'salio').sort((a, b) => (b.datos.salida ?? 0) - (a.datos.salida ?? 0))
  const antes = pendientesDeAntes(entradas, hoy)
  const r = resumenDelDia(entradas, hoy)
  const personas = adentro.reduce((s, e) => s + e.datos.cantidad, 0)
  const pasados = adentro.filter(e => (restanteDe(e.datos, ahora) ?? 0) < 0)
  const proximo = adentro.find(e => e.datos.duracionMin)
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, -(i + 1))).map(dia => ({ dia, ...resumenDelDia(entradas, dia) })).filter(d => d.ingresos > 0)
  const mejor = Math.max(1, ...dias.map(d => d.recaudado))
  const enCobro = cobrando ? entradas.find(e => e.id === cobrando) : undefined
  const elegida = abierta ? entradas.find(e => e.id === abierta.id) : undefined
  const ver = (a: typeof abierta) => { setError(''); setAbierta(a) }
  const debe = (e: Entrada) => !e.datos.pagado && e.datos.precio > 0

  const hacer = async (e: Entrada, accion: () => Promise<string | null>) => {
    if (ocupada) return
    setError(''); setOcupada(e.id)
    const motivo = await accion()
    setOcupada(null)
    if (motivo === null) setAbierta(null); else setError(motivo)
  }
  const salir = (e: Entrada) => hacer(e, () => { const [d, m] = instante(real); return cambiar(e, { estado: 'salio', datos: { ...e.datos, salida: salidaDe(e, d, m) } }, `Salió ${e.datos.nombre}`) })
  const volver = (e: Entrada) => hacer(e, () => { const { salida: _s, ...datos } = e.datos; void _s; return cambiar(e, { estado: 'adentro', datos }, `${e.datos.nombre} sigue adentro`) })

  const pulsera = (e: Entrada, deAntes = false) => {
    const d = e.datos
    const resta = !deAntes && e.estado === 'adentro' ? restanteDe(d, ahora) : null
    const hora = e.estado === 'salio' || deAntes ? 'salio' : resta === null ? 'sin' : resta < 0 ? 'paso' : resta <= 10 ? 'poco' : 'bien'
    const queda = hora === 'salio' ? 0 : resta === null ? 1 : resta < 0 ? 1 : Math.min(1, resta / (d.duracionMin || 1))
    return (
      <li key={e.id}>
        <button type="button" className="pul-tira" data-hora={hora} style={{ '--queda': queda } as CSSProperties} onClick={() => ver({ que: 'ver', id: e.id })}>
          <b>{d.nombre}{d.cantidad > 1 && ` · ${d.cantidad}`}</b>
          <strong>{resta !== null ? restanteTxt(resta, d.cantidad > 1) : e.estado === 'salio' ? `Salió ${d.salida !== undefined ? hhmm(d.salida) : ''}` : deAntes ? 'No se le marcó la salida' : porDia ? `Desde las ${hhmm(d.ingreso)}` : 'Sin límite'}</strong>
          <small>{[deAntes ? `${fechaCorta(diaDe(e))}, entró ${hhmm(d.ingreso)}` : hora === 'sin' && porDia ? '' : `Entró ${hhmm(d.ingreso)}`, d.nota].filter(Boolean).join(' · ')}{!d.pagado && !debe(e) && ' · sin precio'}</small>
        </button>
        {(e.estado === 'adentro' || debe(e)) && <div className="pul-botones">
          {e.estado === 'adentro' && <button type="button" className={`rv-btn${hora === 'paso' ? ' rv-btn--primario' : ''}`} disabled={ocupada !== null} onClick={() => { if (debe(e)) ver({ que: 'salir', id: e.id }); else void salir(e) }} aria-label={`Marcar la salida de ${d.nombre}`}><LogOut size={18} aria-hidden /> Salió</button>}
          {debe(e) && <button type="button" className="rv-btn aln-plata" onClick={() => setCobrando(e.id)} aria-label={`Cobrarle ${pesos(d.precio)} a ${d.nombre}`}>Cobrar {pesos(d.precio)}</button>}
        </div>}
      </li>
    )
  }
  const respuestas = (e: Entrada): Respuesta[] => {
    const d = e.datos, resta = e.estado === 'adentro' && diaDe(e) === hoy ? restanteDe(d, ahora) : null
    const wa = d.telefono ? linkWhatsApp(d.telefono, `Hola, te escribimos de ${negocio.nombre}. ${resta === null ? `Es por ${d.nombre}.` : resta > 0 ? `A ${d.nombre} le ${resta === 1 ? 'queda' : 'quedan'} ${duracionTxt(resta)}.` : `Ya se cumplió el tiempo de ${d.nombre}.`}`) : null
    return [
      ...(wa ? [{ label: resta !== null ? 'Avisar cuánto falta' : 'Escribirle', detalle: `Al ${d.telefono}, por WhatsApp.`, Icon: MessageCircle, onElegir: () => { window.open(wa, '_blank', 'noopener') } }] : []),
      ...(debe(e) ? [{ label: `Cobrarle ${pesos(d.precio)}`, Icon: Wallet, onElegir: () => { setAbierta(null); setCobrando(e.id) } }] : []),
      ...(resta !== null ? [{ label: 'Se queda más', detalle: 'Sumale tiempo y, si querés, cobráselo.', Icon: Clock, onElegir: () => ver({ que: 'mas', id: e.id }) }] : []),
      ...(e.estado === 'salio' && diaDe(e) === hoy ? [{ label: 'Todavía no salió', detalle: 'Vuelve a la lista de los que están adentro.', Icon: Undo2, onElegir: () => void volver(e) }] : []),
      { label: 'Borrar este ingreso', detalle: d.pagado && d.precio > 0 ? `Se restan ${pesos(d.precio)} de lo que entró.` : undefined, peligro: true, Icon: Trash2, onElegir: () => ver({ que: 'borrar', id: e.id }) },
    ]
  }
  const alerta = error && <span role="alert" className="rv-error" style={{ display: 'block', marginTop: 8 }}>{error}</span>

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={<>Son las {hhmm(ahora)}{pasados.length ? ` y hay ${cuenta(personas, 'persona', 'personas')} adentro` : proximo ? `. ${proximo.datos.nombre}: ${restanteTxt(restanteDe(proximo.datos, ahora)!, proximo.datos.cantidad > 1).toLowerCase()}` : ''}. {r.personas > 0 ? <>Hoy {r.personas === 1 ? 'vino 1' : `vinieron ${r.personas}`} y entraron <b>{pesos(r.recaudado)}</b>{r.sinCobrar > 0 && <>, faltan {pesos(r.sinCobrar)}</>}.</> : porDia ? 'Anotá a quien venga a pasar el día.' : 'Anotá a quien entre sin reserva.'}</>}>
        <span className="rv-sr">{modulo.label}: </span>{pasados.length === 1 ? `A ${pasados[0].datos.nombre} se ${pasados[0].datos.cantidad > 1 ? 'les' : 'le'} pasó la hora` : pasados.length ? `A ${pasados.length} se les pasó la hora` : personas ? `Hay ${cuenta(personas, 'persona', 'personas')} adentro` : 'No hay nadie adentro'}
      </Titular>
      {error && !abierta && <p role="alert" className="rv-error" style={{ margin: '0 0 12px' }}>{error}</p>}
      {adentro.length > 0 && <ul className="pul">{adentro.map(e => pulsera(e))}</ul>}
      {antes.length > 0 && <section aria-label="Quedó pendiente de otros días"><h2>Quedó pendiente de otros días</h2><ul className="pul">{antes.map(e => pulsera(e, true))}</ul></section>}
      {salieron.length > 0 && <section aria-label="Ya salieron hoy"><h2>Ya salieron hoy</h2><ul className="pul">{salieron.map(e => pulsera(e))}</ul></section>}
      {dias.length > 0 && <section aria-label="Los últimos días"><h2>Los últimos días</h2><ul className="res-lista">{dias.map(d => <Parte key={d.dia} nombre={fechaCorta(d.dia)} valor={pesos(d.recaudado)} parte={d.recaudado / mejor} detalle={`${cuenta(d.personas, 'persona', 'personas')}${d.sinCobrar > 0 ? `, faltan ${pesos(d.sinCobrar)}` : ''}`} />)}</ul></section>}
      <div className="res-pie"><button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva(true)}><Plus size={20} aria-hidden /> Entra alguien</button></div>

      {abierta?.que === 'ver' && elegida && <Pregunta titulo={elegida.datos.nombre} volver="Cerrar" onVolver={() => setAbierta(null)} respuestas={respuestas(elegida)} texto={<>{cuenta(elegida.datos.cantidad, 'persona', 'personas')}, {pesos(elegida.datos.precio)}{elegida.datos.precio > 0 && (elegida.datos.pagado ? ', pagado' : ', sin pagar')}. Entró {hhmm(elegida.datos.ingreso)}{elegida.datos.salida !== undefined ? ` y salió ${hhmm(elegida.datos.salida)}` : elegida.datos.duracionMin ? `, hasta las ${hhmm(elegida.datos.ingreso + elegida.datos.duracionMin)}` : ''}.{alerta}</>} />}
      {abierta?.que === 'borrar' && elegida && <Pregunta titulo={`¿Borrar el ingreso de ${elegida.datos.nombre}?`} texto={<>No se puede deshacer.{alerta}</>} onVolver={() => ver({ que: 'ver', id: elegida.id })} respuestas={[{ label: 'Sí, borrarlo', peligro: true, Icon: Trash2, onElegir: () => void hacer(elegida, () => borrar(elegida, 'Ingreso borrado')) }]} />}
      {abierta?.que === 'salir' && elegida && <Pregunta titulo={`${elegida.datos.nombre} no pagó`} texto={<>Son {pesos(elegida.datos.precio)}.{alerta}</>} volver="Sigue adentro" onVolver={() => setAbierta(null)} respuestas={[{ label: `Cobrarle ${pesos(elegida.datos.precio)}`, detalle: 'Después le marcás la salida.', Icon: Wallet, onElegir: () => { setAbierta(null); setCobrando(elegida.id) } }, { label: 'Salió sin pagar', detalle: 'Queda anotado que falta cobrarle.', Icon: LogOut, onElegir: () => void salir(elegida) }]} />}
      {abierta?.que === 'mas' && elegida && <SeQueda key={elegida.id} e={elegida} ahora={ahora} cambiar={cambiar} onCerrar={() => setAbierta(null)} />}
      {nueva && <FormEntrada porDia={porDia} sugeridoPara={min => precioPorPersona(entradas, porDia ? undefined : min)} onCerrar={() => setNueva(false)}
        onGuardar={datos => { const [fecha, ingreso] = instante(real); return crear({ tipo: 'entrada', fecha, datos: { ...datos, ingreso } }, `Entró ${datos.nombre}`) }} />}
      {enCobro && <Cobrar titulo={`Cobrarle a ${enCobro.datos.nombre}`} bajada={cuenta(enCobro.datos.cantidad, 'persona', 'personas')} monto={enCobro.datos.precio} onCerrar={() => setCobrando(null)}
        onCobrar={async metodo => (enCobro.datos.pagado ? null : cambiar(enCobro, { datos: { ...enCobro.datos, pagado: true, metodo } }, `Cobraste ${pesos(enCobro.datos.precio)}`))} />}
    </div>
  )
}

/** Más tiempo para el que ya está adentro. Lo que se suma se cobra en el momento si ya había pagado; si no, queda en lo que debe. */
function SeQueda({ e, ahora, cambiar, onCerrar }: { e: Entrada; ahora: number; cambiar: PropsModulo['cambiar']; onCerrar: () => void }) {
  const [min, setMin] = useState(30)
  const d = e.datos
  const proporcional = (m: number) => (d.duracionMin ? Math.round((d.precio / d.duracionMin) * m) : 0)
  const [aMano, setAMano] = useState<number | null>(null)
  const extra = aMano ?? proporcional(min), hasta = d.ingreso + (d.duracionMin ?? 0) + min
  return (
    <Formulario titulo={`${d.nombre} se queda más`} bajada={`Hasta las ${hhmm(hasta)}${hasta < ahora ? ', que ya pasaron' : ''}`} boton={extra > 0 ? (d.pagado ? `Cobré ${pesos(extra)} más` : `Sumar ${pesos(extra)}`) : `Sumar ${duracionTxt(min)}`} onCerrar={onCerrar}
      onGuardar={() => cambiar(e, { datos: { ...d, duracionMin: (d.duracionMin ?? 0) + min, precio: d.precio + extra } }, `${d.nombre} se queda hasta las ${hhmm(hasta)}`)}>
      <Botones titulo="¿Cuánto más?" columnas={4} valor={min} onChange={setMin} opciones={[15, 30, 60, 120].map(id => ({ id, label: duracionTxt(id) }))} />
      <CampoNumero label="¿Cuánto se suma?" plata valor={extra} onValor={setAMano} ayuda={aMano === null && extra > 0 ? `En proporción a lo que ${d.pagado ? 'pagó' : 'debe'}. Podés cambiarlo.` : 'En 0 si se lo regalás.'} />
    </Formulario>
  )
}

function FormEntrada({ porDia, sugeridoPara, onGuardar, onCerrar }: { porDia: boolean; sugeridoPara: (min: number) => number; onGuardar: (d: Omit<DatosDe['entrada'], 'ingreso'>) => Promise<string | null>; onCerrar: () => void }) {
  const [nombre, setNombre] = useState('')
  const [cantidad, setCantidad] = useState(1)
  const [muchos, setMuchos] = useState(false)
  // Lo escrito a mano; null = lo de la última vez por cada persona.
  const [aMano, setAMano] = useState<number | null>(null)
  const [duracion, setDuracion] = useState(60)
  const [pagado, setPagado] = useState(true)
  const [metodo, setMetodo] = useState<MetodoDePago>('EFECTIVO')
  const [telefono, setTelefono] = useState('')
  const [nota, setNota] = useState('')
  const sugerido = sugeridoPara(duracion)
  const precio = aMano ?? sugerido * cantidad
  return (
    <Formulario titulo="¿Quién entra?" boton={pagado && precio > 0 ? `Entró y pagó ${pesos(precio)}` : 'Entró'} onCerrar={onCerrar}
      falta={nombre.trim() ? null : 'Escribí el nombre.'}
      onGuardar={() => onGuardar({
        nombre: nombre.trim(), cantidad, precio, pagado: pagado || precio === 0, ...(pagado && precio > 0 ? { metodo } : {}), ...(!porDia && duracion > 0 ? { duracionMin: duracion } : {}),
        ...(telefono.trim() ? { telefono: telefono.trim() } : {}), ...(nota.trim() ? { nota: nota.trim() } : {}),
      })}>
      <Campo label="Nombre" value={nombre} maxLength={80} onChange={setNombre} placeholder={porDia ? 'Familia Rojas' : 'Benja y Lola'} />
      <Botones titulo="¿Cuántos?" columnas={6} valor={muchos ? 6 : cantidad} onChange={n => { setMuchos(n === 6); setCantidad(n) }} opciones={[1, 2, 3, 4, 5].map(id => ({ id, label: String(id) })).concat({ id: 6, label: 'Más' })} />
      {muchos && <CampoNumero label="Cuántas personas" valor={cantidad} min={1} onValor={setCantidad} />}
      {!porDia && <Botones titulo="¿Cuánto tiempo?" valor={duracion} onChange={setDuracion} opciones={[30, 60, 90, 120, 180].map(m => ({ id: m, label: duracionTxt(m) })).concat({ id: 0, label: 'Sin límite' })} />}
      <CampoNumero label="Total a cobrar" plata valor={precio} onValor={setAMano} ayuda={aMano === null && sugerido > 0 ? `${pesos(sugerido)} por persona, como la última vez.` : 'Por todos.'} />
      {precio > 0 && <FilaSwitch titulo="Ya pagó" on={pagado} onChange={setPagado} />}
      {precio > 0 && pagado && <ElegirMetodo valor={metodo} onChange={setMetodo} />}
      <Campo label={porDia ? 'Patente o nota (opcional)' : 'Nota (opcional)'} value={nota} maxLength={120} onChange={setNota} placeholder={porDia ? 'Auto AC 456 EF' : 'Mamá: Carla'} />
      <Campo label="Teléfono (opcional)" type="tel" inputMode="tel" value={telefono} maxLength={40} onChange={setTelefono} ayuda={porDia ? undefined : 'Para avisarle cuando se cumpla el tiempo.'} />
    </Formulario>
  )
}
