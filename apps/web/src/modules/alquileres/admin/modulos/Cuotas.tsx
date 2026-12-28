// El plan de pagos de cada reserva, dibujado como un camino de piedras hasta el
// día: verde la que ya pagó, amarilla la que toca, roja la que venció. La plata
// va siempre a la reserva: la cuota solo queda marcada después.
import { useState } from 'react'
import { Check, Eye, Flag, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import { fechaCorta, sumarDias, sumarMeses, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Nota } from '@/design-system/reservas/piezas'
import { AHORA, HOY, METODOS_DE_PAGO, clientePorId, cuenta, pagadoDe, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deReserva, deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { cambioPorPago } from '../CambiosReserva'
import { CampoNumero } from '../configuracion/comun'
import { Pregunta } from '../facil'
import { CSS_RESUMEN, Titular } from '../resumen'
import { Botones, Cobrar, TiraDeReservas, dondeYCuando, idCorto, quienDe, reservasVigentes, type PropsModulo } from './comunes'
import { CSS_HOJA, Ventana, enlaceWhatsApp } from './hojaComun'

export type CuotaPlan = DatosDe['plan']['cuotas'][number]
const centavos = (n: number) => Math.round(n * 100) / 100
export const sumaDe = (qs: CuotaPlan[]) => centavos(qs.reduce((s, q) => s + q.monto, 0))
export const faltaDelPlan = (qs: CuotaPlan[]) => sumaDe(qs.filter(q => !q.pagada))
export const faltaDe = (r: Reserva) => Math.max(0, centavos(r.total - pagadoDe(r)))
const MAX_CUOTAS = 36

/** `n` cuotas iguales que suman exacto `falta`: lo que no se puede repartir va en la última. `cada` son días; 0 es una vez por mes. */
export function armarCuotas(falta: number, n: number, primera: ISO, cada: number): CuotaPlan[] {
  if (falta <= 0) return []
  const cuantas = Math.max(1, Math.min(Math.floor(n), MAX_CUOTAS, Math.max(1, Math.floor(falta))))
  const parte = Math.floor(falta / cuantas)
  return Array.from({ length: cuantas }, (_, i) => ({
    id: idCorto(), vence: cada > 0 ? sumarDias(primera, i * cada) : sumarMeses(primera, i),
    monto: i === cuantas - 1 ? centavos(falta - parte * (cuantas - 1)) : parte, pagada: false,
  }))
}
/** Las que faltan, con lo que hoy falta de verdad repartido en partes iguales y las mismas fechas. Las pagadas no se tocan. */
export function rearmarCuotas(qs: CuotaPlan[], falta: number, hoy: ISO): CuotaPlan[] {
  const faltan = qs.filter(q => !q.pagada)
  const nuevas = armarCuotas(falta, faltan.length || 1, hoy, 0).map((q, i) => ({ ...q, vence: faltan[i]?.vence ?? q.vence }))
  return [...qs.filter(q => q.pagada), ...nuevas]
}
/** Por qué esas cuotas (las que faltan pagar) no se pueden guardar, o null. */
export function motivoDelPlan(faltan: CuotaPlan[], falta: number): string | null {
  if (faltan.some(q => !q.vence)) return 'Poné la fecha de cada cuota.'
  if (faltan.some(q => q.monto <= 0)) return 'Cada cuota tiene que tener un monto.'
  const dif = centavos(sumaDe(faltan) - falta)
  return dif === 0 ? null : `Las cuotas suman ${pesos(sumaDe(faltan))} y faltan ${pesos(falta)}: ${dif > 0 ? 'sobran' : 'faltan'} ${pesos(Math.abs(dif))}.`
}
export const marcarPagada = (qs: CuotaPlan[], id: string, metodo: MetodoDePago, hoy: ISO): CuotaPlan[] =>
  qs.map(q => (q.id === id && !q.pagada ? { ...q, pagada: true, metodo, pagadaEl: hoy } : q))

export interface PorCobrar { plan: Registro<'plan'>; r: Reserva; q: CuotaPlan; numero: number; de: number }
/** Todas las que faltan, de la que venció hace más a la más lejana. Las de reservas canceladas no se cobran. */
export function porCobrar(planes: Registro<'plan'>[], reservas: Reserva[]): PorCobrar[] {
  const porId = new Map(reservas.map(r => [r.id, r]))
  return planes.flatMap(plan => {
    const r = porId.get(plan.reservaId ?? '')
    return !r || r.estado === 'cancelada' ? [] : plan.datos.cuotas.map((q, i) => ({ plan, r, q, numero: i + 1, de: plan.datos.cuotas.length })).filter(x => !x.q.pagada)
  }).sort((a, b) => a.q.vence.localeCompare(b.q.vence))
}
/**
 * Cobrar una cuota son dos pasos: el pago en la reserva y después la marca. `yaPago` es cómo pagó si el primero ya había
 * salido bien: ahí solo se marca, para que reintentar nunca cobre dos veces.
 */
export async function cobrarCuota(x: Pick<PorCobrar, 'r' | 'q'>, metodo: MetodoDePago, yaPago: MetodoDePago | undefined, pasos: {
  pagar: (m: MetodoDePago) => Promise<string | null>; pagada: (m: MetodoDePago) => void; marcar: (m: MetodoDePago) => Promise<string | null>; marcada: () => void
}): Promise<string | null> {
  if (!yaPago) {
    const falta = faltaDe(x.r)
    if (x.q.monto > falta) return `La cuota es de ${pesos(x.q.monto)}, pero a la reserva le faltan ${pesos(falta)}. Rearmá el plan antes de cobrarla.`
    const motivo = await pasos.pagar(metodo)
    if (motivo !== null) return motivo
    pasos.pagada(metodo)
  }
  const motivo = await pasos.marcar(yaPago ?? metodo)
  if (motivo !== null) return `El pago ya quedó en la reserva, pero la cuota no se marcó: ${motivo} Tocá de nuevo: solo se marca, no se cobra otra vez.`
  pasos.marcada()
  return null
}
export function mensajeCuota(n: NegocioAlquiler, x: Pick<PorCobrar, 'r' | 'q' | 'numero' | 'de'>, nombre: string, hoy: ISO): string {
  return `Hola ${nombre.split(' ')[0]}, te escribimos de ${n.nombre}. La cuota ${x.numero} de ${x.de} (${dondeYCuando(n, x.r)}) es de ${pesos(x.q.monto)} y ${x.q.vence < hoy ? 'venció' : 'vence'} el ${fechaCorta(x.q.vence)}.${n.pagos.alias ? ` Alias para transferir: ${n.pagos.alias}.` : ''} ¡Gracias!`
}

const CADA = [{ id: 0, label: 'Una vez por mes' }, { id: 7, label: 'Cada 7 días' }, { id: 15, label: 'Cada 15 días' }, { id: 30, label: 'Cada 30 días' }]

const diaDe = (r: Reserva): ISO => r.entrada ?? r.fecha ?? HOY
/** Cuántas cuotas por mes entran antes del día, hasta tres: la última nunca queda para después de la fiesta. */
export const mesesHasta = (dia: ISO, hoy: ISO = HOY) => [3, 2].find(n => sumarMeses(hoy, n - 1) <= dia) ?? 1

function VentanaPlan({ p, plan, reserva, rearmar, onGuardado, onCerrar }: { p: PropsModulo; plan?: Registro<'plan'>; reserva?: Reserva; rearmar?: boolean; onGuardado: (id: string) => void; onCerrar: () => void }) {
  const [reservaId, setReservaId] = useState(reserva?.id ?? '')
  const r = p.reservas.find(x => x.id === reservaId)
  const falta = r ? faltaDe(r) : 0
  const pagadas = plan?.datos.cuotas.filter(q => q.pagada) ?? []
  const [cuantas, setCuantas] = useState(plan ? plan.datos.cuotas.length - pagadas.length || 1 : r ? mesesHasta(diaDe(r)) : 3)
  const [primera, setPrimera] = useState<ISO>(() => { const v = plan?.datos.cuotas.find(q => !q.pagada)?.vence; return v && v > HOY ? v : HOY })
  const [cada, setCada] = useState(0)
  const [otras, setOtras] = useState(cuantas > 5)
  const [filas, setFilas] = useState<CuotaPlan[]>(() => !plan ? armarCuotas(falta, r ? mesesHasta(diaDe(r)) : 3, HOY, 0) : (rearmar ? rearmarCuotas(plan.datos.cuotas, falta, HOY) : plan.datos.cuotas).filter(q => !q.pagada))
  const repartir = (n: number, desde: ISO, c: number, total = falta) => { setCuantas(n); setPrimera(desde); setCada(c); if (desde) setFilas(armarCuotas(total, n, desde, c)) }
  const tocar = (id: string, c: Partial<CuotaPlan>) => setFilas(fs => fs.map(q => (q.id === id ? { ...q, ...c } : q)))
  const elegir = (id: string) => { setReservaId(id); setOtras(false); const x = p.reservas.find(y => y.id === id); if (x) repartir(mesesHasta(diaDe(x)), HOY, 0, faltaDe(x)) }
  const sinPlan = p.reservas.filter(x => faltaDe(x) > 0 && !deReserva(p.registros, 'plan', x.id).length)
  const evento = r ? r.entrada ?? r.fecha ?? '' : ''
  const tarde = !!evento && filas.some(q => q.vence > evento)
  const guardar = async () => {
    const cuotas = [...pagadas, ...[...filas].sort((a, b) => a.vence.localeCompare(b.vence))]
    const motivo = plan ? await p.cambiar(plan, { datos: { cuotas } }, 'Plan guardado') : await p.crear({ tipo: 'plan', reservaId, datos: { cuotas } }, 'Plan armado')
    if (motivo === null && plan) onGuardado(plan.id)
    return motivo
  }
  return (
    <Ventana titulo={plan ? 'Cambiar el plan' : 'Armar un plan'} bajada={r ? `${quienDe(r, p.clientes)} · ${dondeYCuando(p.negocio, r)}` : undefined} boton={plan ? 'Guardar' : 'Armar plan'} onCerrar={onCerrar} onGuardar={guardar}
      resumen={r ? `Falta pagar ${pesos(falta)}.` : undefined} bloqueado={!r ? 'Elegí la reserva.' : !plan && falta <= 0 ? 'Esa reserva ya está pagada.' : motivoDelPlan(filas, falta)}>
      {!reserva && <TiraDeReservas negocio={p.negocio} reservas={sinPlan} clientes={p.clientes} valor={reservaId} onChange={elegir} label="De quién es" />}
      {r && falta <= 0 && <Nota><span>La reserva ya está pagada entera: no quedan cuotas por cobrar.</span></Nota>}
      {tarde && <Nota tono="aviso"><span>Alguna cuota vence después del {fechaCorta(evento)}, el día de la reserva.</span></Nota>}
      {r && falta > 0 && <>
        <Botones titulo="¿En cuántas cuotas?" columnas={6} valor={otras ? 6 : cuantas} onChange={n => { setOtras(n === 6); repartir(n, primera, cada) }} opciones={[1, 2, 3, 4, 5].map(id => ({ id, label: String(id) })).concat({ id: 6, label: 'Más' })} />
        {otras && <CampoNumero label="Cuántas" min={1} valor={cuantas} onValor={n => repartir(Math.min(n, MAX_CUOTAS), primera, cada)} />}
        <Campo label="La primera vence" type="date" value={primera} onChange={v => repartir(cuantas, v, cada)} />
        <Botones titulo="¿Cada cuánto?" columnas={2} valor={cada} onChange={c => repartir(cuantas, primera, c)} opciones={CADA} />
        <h4>Así quedan. Podés cambiar cada una</h4>
      </>}
      {pagadas.map(q => <p key={q.id} className="rv-ayuda" style={{ margin: 0 }}>Ya pagó {pesos(q.monto)}{q.pagadaEl ? ` el ${fechaCorta(q.pagadaEl)}` : ''}. No se cambia.</p>)}
      {filas.map((q, i) => (
        <div key={q.id} className="alm-renglon alm-renglon--cuota" role="group" aria-label={`Cuota ${pagadas.length + i + 1}`}>
          <Campo label={`Cuota ${pagadas.length + i + 1}, vence`} type="date" value={q.vence} onChange={v => tocar(q.id, { vence: v })} />
          <CampoNumero label="Monto" plata valor={q.monto} onValor={v => tocar(q.id, { monto: v })} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => setFilas(fs => fs.filter(x => x.id !== q.id))} aria-label={`Sacar la cuota ${pagadas.length + i + 1}`}><Trash2 size={16} aria-hidden /></button>
        </div>
      ))}
      {r && falta > 0 && filas.length < MAX_CUOTAS && <div><button type="button" className="rv-btn" style={{ minHeight: 46 }} onClick={() => setFilas(fs => { const ultima = fs.at(-1)?.vence; return [...fs, { id: idCorto(), vence: ultima ? sumarMeses(ultima, 1) : HOY, monto: Math.max(0, centavos(falta - sumaDe(fs))), pagada: false }] })}><Plus size={15} aria-hidden /> Agregar cuota</button></div>}
      {r && motivoDelPlan(filas, falta) && <p className="rv-error" role="status" style={{ margin: 0 }}>{motivoDelPlan(filas, falta)}</p>}
    </Ventana>
  )
}

const CSS = `
  .cam { display: grid; gap: 14px; list-style: none; margin: 0; padding: 0; } @media (min-width: 900px) { .cam { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  .cam > li { padding: 16px; border-radius: 20px; background: var(--color-bg); min-width: 0; } .dark .cam > li { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .cam-quien { appearance: none; min-height: 46px; border: 0; background: none; padding: 0; width: 100%; font: inherit; font-size: 14.5px; line-height: 1.35; text-align: left; color: var(--color-body); cursor: pointer; border-radius: 10px; } .cam-quien b { display: block; font-size: 19px; line-height: 1.2; letter-spacing: -0.02em; color: var(--color-text); overflow-wrap: anywhere; }
  .cam :is(.cam-quien, .cam-piedra):focus-visible { outline: 3px solid var(--color-primary); outline-offset: 3px; }
  /* El camino: las piedras sobre una huella punteada que las une. */
  .cam-camino { display: flex; flex-wrap: wrap; gap: 12px 10px; list-style: none; margin: 16px 0 14px; padding: 0; }
  .cam-camino li { position: relative; } .cam-camino li:not(:last-child)::after { content: ''; position: absolute; left: 100%; top: 24px; width: 10px; border-top: 3px dotted var(--color-muted); }
  .cam-piedra { appearance: none; border: 0; width: 50px; height: 50px; border-radius: 48% 52% 46% 54% / 55% 48% 52% 45%; display: grid; place-items: center; font: inherit; font-size: 19px; font-weight: 700; background: var(--color-surface-alt); color: var(--color-text); } button.cam-piedra { cursor: pointer; }
  .cam-piedra[data-va='pagada'] { background: #15935D; color: #FFFFFF; } .cam-piedra[data-va='toca'] { background: #FFC83D; color: #2E1D00; } .cam-piedra[data-va='vencida'] { background: #C8372D; color: #FFFFFF; } .cam-piedra[data-va='fin'] { background: none; color: var(--color-text); }
  .cam-piedra[data-va='tarde'] { background: transparent; border: 3px dashed #C8372D; color: var(--chip-error-fg); }
  .cam-toca { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 15.5px; line-height: 1.35; color: var(--color-body); } .cam-toca > span { flex: 1 1 130px; } .cam-toca b { color: var(--color-text); } .cam-toca b[data-mal='true'] { color: var(--chip-error-fg); }
  .cam-toca div { display: flex; gap: 8px; } .cam-toca .rv-btn { min-height: 50px; min-width: 50px; border-radius: 13px; font-size: 16px; }
  .cam-lista { list-style: none; margin: 0 0 12px; padding: 0; } .cam-lista li { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--color-border); font-size: 15px; color: var(--color-body); } .cam-lista b { color: var(--color-text); font-variant-numeric: tabular-nums; }
`

export default function Cuotas(p: PropsModulo) {
  const { negocio, reservas, clientes, modulo, registros, reservaInicial } = p
  const [ventana, setVentana] = useState<{ plan?: Registro<'plan'>; reserva?: Reserva; rearmar?: boolean } | null>(null)
  const [cobrando, setCobrando] = useState<{ planId: string; cuotaId: string } | null>(null)
  // Las que ya entraron en la reserva y no se pudieron marcar: el próximo intento solo las marca, no vuelve a cobrar.
  const [sinMarcar, setSinMarcar] = useState<Record<string, MetodoDePago>>({})
  const [marcando, setMarcando] = useState(false)
  const [error, setError] = useState('')
  const [verTerminados, setVerTerminados] = useState(false)
  const [abierto, setAbierto] = useState<{ que: 'ver' | 'quitar'; id: string } | null>(null)
  const planes = deTipo(registros, 'plan')
  const pendientes = porCobrar(planes, reservas)
  const vencidas = pendientes.filter(x => x.q.vence < HOY)
  const total = (xs: PorCobrar[]) => sumaDe(xs.map(x => x.q))
  const clave = (plan: string, cuota: string) => `${plan}:${cuota}`

  const cobrar = async (x: PorCobrar, metodo: MetodoDePago): Promise<string | null> => {
    const c = clave(x.plan.id, x.q.id)
    return cobrarCuota(x, metodo, sinMarcar[c], {
      pagar: m => p.onCambiarReserva(x.r.id, cambioPorPago(x.r, x.q.monto, m)),
      pagada: m => setSinMarcar(s => ({ ...s, [c]: m })),
      marcar: m => p.cambiar(x.plan, { datos: { cuotas: marcarPagada(x.plan.datos.cuotas, x.q.id, m, HOY) } }, 'Cuota cobrada'),
      marcada: () => setSinMarcar(s => Object.fromEntries(Object.entries(s).filter(([k]) => k !== c))),
    })
  }
  const marcar = async (x: PorCobrar) => { setMarcando(true); setError(''); setError(await cobrar(x, 'OTRO') ?? ''); setMarcando(false) }
  /** La que vence antes manda el orden; los planes ya pagados, al final. */
  const proximaDe = (plan: Registro<'plan'>) => plan.datos.cuotas.filter(q => !q.pagada).map(q => q.vence).sort()[0] ?? '9999'
  const conReserva = planes.map(plan => ({ plan, r: reservas.find(r => r.id === plan.reservaId) })).filter((x): x is { plan: Registro<'plan'>; r: Reserva } => !!x.r)
  const terminado = ({ plan, r }: (typeof conReserva)[number]) => r.estado === 'cancelada' || (faltaDelPlan(plan.datos.cuotas) === 0 && faltaDe(r) === 0)
  const ordenados = [...conReserva].sort((a, b) => Number(b.r.id === reservaInicial) - Number(a.r.id === reservaInicial) || proximaDe(a.plan).localeCompare(proximaDe(b.plan)))
  const visibles = ordenados.filter(x => verTerminados || !terminado(x) || x.r.id === reservaInicial)
  const cerrados = conReserva.filter(terminado).length
  const inicial = reservas.find(r => r.id === reservaInicial)
  const inicialSinPlan = inicial && inicial.estado !== 'cancelada' && !conReserva.some(x => x.r.id === inicial.id) ? inicial : undefined
  const aCobrar = cobrando ? pendientes.find(x => x.plan.id === cobrando.planId && x.q.id === cobrando.cuotaId) : undefined
  const hayParaArmar = reservasVigentes(reservas).some(r => (r.salida || (r.fecha ?? '') > HOY || (r.fin ?? 0) > AHORA) && faltaDe(r) > 0 && !conReserva.some(x => x.r.id === r.id))

  const proxima = pendientes[0]
  // La fiesta es esta semana y todavía falta plata: eso va antes que la próxima cuota.
  const encima = conReserva.filter(x => x.r.estado !== 'cancelada' && faltaDe(x.r) > 0 && diaDe(x.r) >= HOY && diaDe(x.r) <= sumarDias(HOY, 7)).sort((a, b) => diaDe(a.r).localeCompare(diaDe(b.r)))[0]
  const elegido = abierto ? conReserva.find(x => x.plan.id === abierto.id) : undefined
  const tarjeta = ({ plan, r }: (typeof conReserva)[number]) => {
    const qs = plan.datos.cuotas, falta = faltaDe(r), delPlan = faltaDelPlan(qs), cancelada = r.estado === 'cancelada'
    const aMedias = qs.some(q => sinMarcar[clave(plan.id, q.id)])
    const suyas = pendientes.filter(x => x.plan.id === plan.id), toca = suyas.find(x => sinMarcar[clave(plan.id, x.q.id)]) ?? suyas[0]
    const dia = diaDe(r), bandera = qs.filter(q => q.pagada || q.vence <= dia).length
    const c = clientePorId(r.clienteId, clientes)
    // La bandera va donde cae el día: lo que queda detrás se cobra después de la fiesta.
    const fin = <li key="fin"><span className="cam-piedra" data-va="fin" title={`El día: ${fechaCorta(dia)}`}><Flag size={26} aria-hidden /></span></li>
    const pago = toca && sinMarcar[clave(plan.id, toca.q.id)]
    return (
      <li key={plan.id}>
        <button type="button" className="cam-quien" onClick={() => { setError(''); setAbierto({ que: 'ver', id: plan.id }) }}><b>{quienDe(r, clientes)}</b>{dondeYCuando(negocio, r)}{cancelada && ' · cancelada'}</button>
        <ul className="cam-camino" aria-label="Cuotas">
          {qs.flatMap((q, i) => {
            const vencida = !q.pagada && q.vence < HOY, va = q.pagada ? 'pagada' : vencida && !cancelada ? 'vencida' : i >= bandera ? 'tarde' : toca?.q.id === q.id ? 'toca' : 'falta'
            const dice = `Cuota ${i + 1}, ${pesos(q.monto)}, ${q.pagada ? 'pagada' : `${vencida ? 'venció' : 'vence'} el ${fechaCorta(q.vence)}`}`
            const piedra = <li key={q.id}>{q.pagada || cancelada || aMedias || falta !== delPlan ? <span className="cam-piedra" data-va={va} title={dice}><span className="rv-sr">{dice}</span><span aria-hidden>{q.pagada ? <Check size={24} strokeWidth={3} /> : i + 1}</span></span>
              : <button type="button" className="cam-piedra" data-va={va} title={dice} aria-label={`Cobrar. ${dice}`} onClick={() => setCobrando({ planId: plan.id, cuotaId: q.id })}>{i + 1}</button>}</li>
            return i === bandera ? [fin, piedra] : [piedra]
          })}
          {bandera >= qs.length && fin}
        </ul>
        {!cancelada && falta !== delPlan && !aMedias ? <div className="cam-toca"><span>Las cuotas suman <b>{pesos(delPlan)}</b> y a la reserva le faltan <b>{pesos(falta)}</b>.</span><button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ plan, reserva: r, rearmar: true })}>Rearmar las que faltan</button></div>
          : toca ? <div className="cam-toca"><span>{pago ? 'El pago ya está en la reserva. Falta marcar la cuota.' : <><b data-mal={toca.q.vence < HOY}>{toca.q.vence < HOY ? `Vencida el ${fechaCorta(toca.q.vence)}` : toca.q.vence === HOY ? 'Vence hoy' : `Vence el ${fechaCorta(toca.q.vence)}`}</b><br />Cuota {toca.numero} de {toca.de}{toca.q.vence > dia && ', después del día'}</>}</span>
            <div>{pago ? <button type="button" className="rv-btn rv-btn--primario" disabled={marcando} onClick={() => void marcar(toca)}>Marcarla</button> : <>
              <a className="rv-btn" href={enlaceWhatsApp(c?.telefono ?? '', mensajeCuota(negocio, toca, c?.nombre ?? '', HOY))} target="_blank" rel="noopener noreferrer" aria-label={`Recordarle la cuota a ${c?.nombre ?? 'quien reservó'} por WhatsApp`}><MessageCircle size={20} aria-hidden /></a>
              <button type="button" className="rv-btn aln-plata" onClick={() => setCobrando({ planId: plan.id, cuotaId: toca.q.id })} aria-label={`Cobrar la cuota ${toca.numero} de ${quienDe(r, clientes)}: ${pesos(toca.q.monto)}`}>Cobrar {pesos(toca.q.monto)}</button></>}</div></div>
            : <div className="cam-toca"><span><b>{cancelada ? 'La reserva se canceló' : 'Todo pago'}</b></span></div>}
      </li>
    )
  }

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS_HOJA + CSS}</style>
      <Titular bajada={!planes.length ? (hayParaArmar ? 'Repartí en cuotas lo que falta de una reserva y mirá acá cuál vence.' : 'Cuando haya una reserva con saldo, acá la repartís en cuotas.') : vencidas.length ? `${cuenta(vencidas.length, 'cuota', 'cuotas')}. En todos los planes falta cobrar ${pesos(total(pendientes))}.` : encima && pendientes.every(x => x.plan.id === encima.plan.id) ? undefined : proxima ? `${encima ? '' : `Es de ${quienDe(proxima.r, clientes)}. `}En todos los planes falta cobrar ${pesos(total(pendientes))}.` : undefined}>
        <span className="rv-sr">{modulo.label}: </span>{!planes.length ? 'Todavía no hay planes de pago' : vencidas.length ? `Se vencieron ${pesos(total(vencidas))}` : encima ? `${quienDe(encima.r, clientes)} es ${diaDe(encima.r) === HOY ? 'hoy' : `el ${fechaCorta(diaDe(encima.r))}`} y faltan ${pesos(faltaDe(encima.r))}` : proxima ? `La próxima vence ${proxima.q.vence === HOY ? 'hoy' : `el ${fechaCorta(proxima.q.vence)}`}` : 'No falta cobrar ninguna cuota'}
      </Titular>
      {inicialSinPlan && <div className="cam" style={{ marginBottom: 14 }}><div className="cam-toca" style={{ padding: 16, borderRadius: 20, background: 'var(--color-primary-bg)' }}><span><b>{quienDe(inicialSinPlan, clientes)}</b><br />{faltaDe(inicialSinPlan) > 0 ? `Falta pagar ${pesos(faltaDe(inicialSinPlan))} y no tiene plan.` : 'Ya está pagada: no hace falta un plan.'}</span>{faltaDe(inicialSinPlan) > 0 && <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ reserva: inicialSinPlan })}>Armarlo</button>}</div></div>}
      {error && !abierto && <p className="rv-error" role="alert" style={{ margin: '0 0 12px' }}>{error}</p>}
      {visibles.length > 0 && <ul className="cam">{visibles.map(tarjeta)}</ul>}
      {cerrados > 0 && <button type="button" className="rv-btn" style={{ marginTop: 14, minHeight: 46 }} aria-pressed={verTerminados} onClick={() => setVerTerminados(!verTerminados)}>{verTerminados ? 'Ocultar los terminados' : `Ver los terminados (${cerrados})`}</button>}
      {hayParaArmar && <div className="res-pie"><button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({})}><Plus size={20} aria-hidden /> Armar un plan</button></div>}

      {abierto?.que === 'ver' && elegido && <Pregunta titulo={quienDe(elegido.r, clientes)} texto={elegido.r.estado === 'cancelada' ? 'La reserva se canceló.' : faltaDe(elegido.r) > 0 ? `Le falta pagar ${pesos(faltaDe(elegido.r))}.` : 'Está todo pago.'} volver="Cerrar" onVolver={() => setAbierto(null)} respuestas={[
        ...(elegido.r.estado !== 'cancelada' && !elegido.plan.datos.cuotas.some(q => sinMarcar[clave(elegido.plan.id, q.id)]) ? [{ label: 'Cambiar las cuotas', Icon: Pencil, onElegir: () => { setAbierto(null); setVentana({ plan: elegido.plan, reserva: elegido.r }) } }] : []),
        { label: 'Ver la reserva', Icon: Eye, onElegir: () => p.onVerReserva(elegido.r.id) },
        { label: 'Quitar el plan', detalle: 'Lo pagado sigue en la reserva.', peligro: true, Icon: Trash2, onElegir: () => setAbierto({ que: 'quitar', id: elegido.plan.id }) },
      ]}><ul className="cam-lista">{elegido.plan.datos.cuotas.map((q, i) => <li key={q.id}><span>{i + 1}. {q.pagada ? `Pagada${q.pagadaEl ? ` el ${fechaCorta(q.pagadaEl)}` : ''}${q.metodo ? `, ${METODOS_DE_PAGO.find(m => m.id === q.metodo)?.label.toLowerCase()}` : ''}` : `${q.vence < HOY ? 'Venció' : 'Vence'} el ${fechaCorta(q.vence)}`}</span><b>{pesos(q.monto)}</b></li>)}</ul></Pregunta>}
      {abierto?.que === 'quitar' && elegido && <Pregunta titulo="¿Quitar el plan?" texto={<>Lo pagado sigue en la reserva.{error && <span role="alert" className="rv-error" style={{ display: 'block', marginTop: 8 }}>{error}</span>}</>} onVolver={() => setAbierto({ que: 'ver', id: elegido.plan.id })} respuestas={[{ label: 'Sí, quitarlo', peligro: true, Icon: Trash2, onElegir: () => void p.borrar(elegido.plan, 'Plan quitado').then(m => { setError(m ?? ''); if (m === null) setAbierto(null) }) }]} />}
      {ventana && <VentanaPlan p={p} {...ventana} plan={ventana.plan && planes.find(x => x.id === ventana.plan?.id)} onCerrar={() => setVentana(null)} onGuardado={id => setSinMarcar(s => Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith(`${id}:`))))} />}
      {aCobrar && <Cobrar titulo={`Cobrar la cuota ${aCobrar.numero} de ${aCobrar.de}`} bajada={`${quienDe(aCobrar.r, clientes)} · ${dondeYCuando(negocio, aCobrar.r)}`} monto={aCobrar.q.monto} onCobrar={m => cobrar(aCobrar, m)} onCerrar={() => setCobrando(null)} />}
    </div>
  )
}
