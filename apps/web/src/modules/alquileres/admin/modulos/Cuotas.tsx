// El plan de pagos de cada reserva: en cuántas cuotas, cuál vence y cobrarla.
// La plata va siempre a la reserva: la cuota solo queda marcada después.
import { useState } from 'react'
import { CalendarClock, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { fechaCorta, sumarDias, sumarMeses, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, Kpi, Nota, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, clientePorId, cuenta, pagadoDe, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deReserva, deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { cambioPorPago } from '../CambiosReserva'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { Cobrar, ElegirReserva, dondeYCuando, idCorto, quienDe, reservasVigentes, type PropsModulo } from './comunes'
import { BotonWhatsApp, CSS_HOJA, Ventana } from './hojaComun'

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

function VentanaPlan({ p, plan, reserva, rearmar, onGuardado, onCerrar }: { p: PropsModulo; plan?: Registro<'plan'>; reserva?: Reserva; rearmar?: boolean; onGuardado: (id: string) => void; onCerrar: () => void }) {
  const [reservaId, setReservaId] = useState(reserva?.id ?? '')
  const r = p.reservas.find(x => x.id === reservaId)
  const falta = r ? faltaDe(r) : 0
  const pagadas = plan?.datos.cuotas.filter(q => q.pagada) ?? []
  const [cuantas, setCuantas] = useState(plan ? plan.datos.cuotas.length - pagadas.length || 1 : 3)
  const [primera, setPrimera] = useState<ISO>(() => { const v = plan?.datos.cuotas.find(q => !q.pagada)?.vence; return v && v > HOY ? v : HOY })
  const [cada, setCada] = useState(0)
  const [filas, setFilas] = useState<CuotaPlan[]>(() => !plan ? armarCuotas(falta, 3, HOY, 0) : (rearmar ? rearmarCuotas(plan.datos.cuotas, falta, HOY) : plan.datos.cuotas).filter(q => !q.pagada))
  const repartir = (n: number, desde: ISO, c: number, total = falta) => { setCuantas(n); setPrimera(desde); setCada(c); if (desde) setFilas(armarCuotas(total, n, desde, c)) }
  const tocar = (id: string, c: Partial<CuotaPlan>) => setFilas(fs => fs.map(q => (q.id === id ? { ...q, ...c } : q)))
  const elegir = (id: string) => { setReservaId(id); const x = p.reservas.find(y => y.id === id); repartir(cuantas, primera, cada, x ? faltaDe(x) : 0) }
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
      {!reserva && <ElegirReserva negocio={p.negocio} reservas={sinPlan} clientes={p.clientes} valor={reservaId} onChange={elegir} />}
      {r && falta <= 0 && <Nota><span>La reserva ya está pagada entera: no quedan cuotas por cobrar.</span></Nota>}
      {r && falta > 0 && <>
        <div className="rv-dos">
          <CampoNumero label="En cuántas cuotas" min={1} valor={cuantas} onValor={n => repartir(Math.min(n, MAX_CUOTAS), primera, cada)} />
          <Campo label="La primera vence" type="date" value={primera} onChange={v => repartir(cuantas, v, cada)} />
        </div>
        <Selector label="Cada cuánto" valor={cada} onChange={c => repartir(cuantas, primera, c)} opciones={CADA} ayuda="Reparte lo que falta en partes iguales. Abajo podés cambiar cada una." />
      </>}
      {pagadas.map(q => <p key={q.id} className="rv-ayuda" style={{ margin: 0 }}>Ya pagó {pesos(q.monto)}{q.pagadaEl ? ` el ${fechaCorta(q.pagadaEl)}` : ''}. No se cambia.</p>)}
      {filas.map((q, i) => (
        <div key={q.id} className="alm-renglon alm-renglon--cuota" role="group" aria-label={`Cuota ${pagadas.length + i + 1}`}>
          <Campo label={`Cuota ${pagadas.length + i + 1}, vence`} type="date" value={q.vence} onChange={v => tocar(q.id, { vence: v })} />
          <CampoNumero label="Monto" plata valor={q.monto} onValor={v => tocar(q.id, { monto: v })} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => setFilas(fs => fs.filter(x => x.id !== q.id))} aria-label={`Sacar la cuota ${pagadas.length + i + 1}`}><Trash2 size={16} aria-hidden /></button>
        </div>
      ))}
      {r && falta > 0 && filas.length < MAX_CUOTAS && <div><button type="button" className="rv-btn rv-btn--sm" onClick={() => setFilas(fs => { const ultima = fs.at(-1)?.vence; return [...fs, { id: idCorto(), vence: ultima ? sumarMeses(ultima, 1) : HOY, monto: Math.max(0, centavos(falta - sumaDe(fs))), pagada: false }] })}><Plus size={15} aria-hidden /> Agregar cuota</button></div>}
      {r && motivoDelPlan(filas, falta) && <p className="rv-error" role="status" style={{ margin: 0 }}>{motivoDelPlan(filas, falta)}</p>}
      {tarde && <Nota tono="aviso"><span>Alguna cuota vence después de la fecha de la reserva.</span></Nota>}
    </Ventana>
  )
}

export default function Cuotas(p: PropsModulo) {
  const { negocio, reservas, clientes, modulo, registros, reservaInicial } = p
  const [ventana, setVentana] = useState<{ plan?: Registro<'plan'>; reserva?: Reserva; rearmar?: boolean } | null>(null)
  const [cobrando, setCobrando] = useState<{ planId: string; cuotaId: string } | null>(null)
  // Las que ya entraron en la reserva y no se pudieron marcar: el próximo intento solo las marca, no vuelve a cobrar.
  const [sinMarcar, setSinMarcar] = useState<Record<string, MetodoDePago>>({})
  const [marcando, setMarcando] = useState(false)
  const [error, setError] = useState('')
  const [verTerminados, setVerTerminados] = useState(false)
  const planes = deTipo(registros, 'plan')
  const pendientes = porCobrar(planes, reservas)
  const vencidas = pendientes.filter(x => x.q.vence < HOY)
  const limite = sumarDias(HOY, 30)
  const cercanas = pendientes.filter(x => x.q.vence <= limite)
  const semana = pendientes.filter(x => x.q.vence >= HOY && x.q.vence <= sumarDias(HOY, 7))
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
  const acciones = (x: PorCobrar) => {
    const c = clientePorId(x.r.clienteId, clientes)
    return (
      <div className="alm-botones">
        {sinMarcar[clave(x.plan.id, x.q.id)]
          ? <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" disabled={marcando} onClick={() => void marcar(x)}>Marcar como pagada</button>
          : <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => setCobrando({ planId: x.plan.id, cuotaId: x.q.id })} aria-label={`Cobrar la cuota ${x.numero} de ${quienDe(x.r, clientes)}`}>Cobrar</button>}
        <BotonWhatsApp telefono={c?.telefono ?? ''} quien={c?.nombre ?? 'quien reservó'} texto={mensajeCuota(negocio, x, c?.nombre ?? '', HOY)} />
      </div>
    )
  }

  const conReserva = planes.map(plan => ({ plan, r: reservas.find(r => r.id === plan.reservaId) })).filter((x): x is { plan: Registro<'plan'>; r: Reserva } => !!x.r)
  const terminado = ({ plan, r }: (typeof conReserva)[number]) => r.estado === 'cancelada' || (faltaDelPlan(plan.datos.cuotas) === 0 && faltaDe(r) === 0)
  const ordenados = [...conReserva].sort((a, b) => Number(b.r.id === reservaInicial) - Number(a.r.id === reservaInicial) || (a.r.entrada ?? a.r.fecha ?? '').localeCompare(b.r.entrada ?? b.r.fecha ?? ''))
  const visibles = ordenados.filter(x => verTerminados || !terminado(x) || x.r.id === reservaInicial)
  const cerrados = conReserva.filter(terminado).length
  const inicial = reservas.find(r => r.id === reservaInicial)
  const inicialSinPlan = inicial && inicial.estado !== 'cancelada' && !conReserva.some(x => x.r.id === inicial.id) ? inicial : undefined
  const aCobrar = cobrando ? pendientes.find(x => x.plan.id === cobrando.planId && x.q.id === cobrando.cuotaId) : undefined
  const hayParaArmar = reservasVigentes(reservas).some(r => faltaDe(r) > 0 && !conReserva.some(x => x.r.id === r.id))

  return (
    <div className="rv-pagina">
      <style>{CSS_HOJA}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} acciones={hayParaArmar && <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({})}><Plus size={16} aria-hidden /> Armar un plan</button>} />
      <div className="rv-pila" style={{ gap: 16 }}>
        {inicialSinPlan && (
          <Nota tono="info"><b>{quienDe(inicialSinPlan, clientes)}</b> · {dondeYCuando(negocio, inicialSinPlan)}. {faltaDe(inicialSinPlan) > 0
            ? <>Falta pagar {pesos(faltaDe(inicialSinPlan))} y no tiene plan. <button type="button" className="rv-link" onClick={() => setVentana({ reserva: inicialSinPlan })}>Armarlo</button></>
            : 'Ya está pagada: no hace falta un plan.'}</Nota>
        )}
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
        {planes.length > 0 && (
          <div className="rv-kpis rv-kpis--3">
            <Kpi i={0} label="Vencido" Icon={CalendarClock} tono={vencidas.length ? 'error' : 'ok'} valor={pesos(total(vencidas))} nota={cuenta(vencidas.length, 'cuota', 'cuotas')} />
            <Kpi i={1} label="Próximos 7 días" Icon={CalendarClock} valor={pesos(total(semana))} nota={cuenta(semana.length, 'cuota', 'cuotas')} />
            <Kpi i={2} label="Por cobrar" Icon={Wallet} valor={pesos(total(pendientes))} nota="en todos los planes" />
          </div>
        )}
        {planes.length === 0 && !inicialSinPlan && <Vacio titulo="Todavía no hay planes de pago" texto={hayParaArmar ? 'Repartí en cuotas lo que falta de una reserva y mirá acá cuál vence.' : 'Cuando haya una reserva con saldo, acá la repartís en cuotas.'} />}
        {cercanas.length > 0 && (
          <section className="rv-card rv-card--pad" aria-label="Para cobrar">
            <h2 className="rv-h2">Para cobrar</h2>
            <p className="rv-ayuda" style={{ margin: '3px 0 4px' }}>Las vencidas y las de los próximos 30 días. El mensaje se abre escrito en WhatsApp: no se manda solo.</p>
            <div className="rv-lista">
              {cercanas.map(x => (
                <div key={clave(x.plan.id, x.q.id)} className="alm-fila">
                  <div className="rv-item-cuerpo">
                    <span className="rv-item-titulo">{quienDe(x.r, clientes)} · <span className="rv-num">{pesos(x.q.monto)}</span></span>
                    <span className="rv-item-sub">Cuota {x.numero} de {x.de} · {x.q.vence === HOY ? 'vence hoy' : `${x.q.vence < HOY ? 'venció' : 'vence'} el ${fechaCorta(x.q.vence)}`}</span>
                    {sinMarcar[clave(x.plan.id, x.q.id)] && <span className="rv-item-sub alm-falta">El pago ya está en la reserva. Falta marcar la cuota.</span>}
                  </div>
                  {x.q.vence < HOY && <Chip tono="error">Vencida</Chip>}
                  {acciones(x)}
                </div>
              ))}
            </div>
          </section>
        )}
        {visibles.length > 0 && (
          <div className="alm-grilla">
            {visibles.map(({ plan, r }) => {
              const qs = plan.datos.cuotas
              const falta = faltaDe(r)
              const delPlan = faltaDelPlan(qs)
              const noCoincide = r.estado !== 'cancelada' && falta !== delPlan
              const aMedias = qs.some(q => sinMarcar[clave(plan.id, q.id)])
              const pagas = qs.filter(q => q.pagada).length
              return (
                <section key={plan.id} className="rv-card rv-card--pad" aria-label={`Plan de ${quienDe(r, clientes)}`}>
                  <div className="alm-cab">
                    <div><h2 className="rv-h3">{quienDe(r, clientes)}</h2><p className="rv-ayuda" style={{ margin: '2px 0 0' }}>{dondeYCuando(negocio, r)}</p></div>
                    <Chip tono={r.estado === 'cancelada' ? 'error' : falta === 0 && delPlan === 0 ? 'ok' : 'gris'}>{r.estado === 'cancelada' ? 'Cancelada' : falta === 0 && delPlan === 0 ? 'Todo pago' : `${pagas} de ${qs.length} pagas`}</Chip>
                  </div>
                  {noCoincide && !aMedias && (
                    <div style={{ marginTop: 12 }}><Nota tono="aviso">El plan ya no coincide: a la reserva le faltan {pesos(falta)} y las cuotas sin pagar suman {pesos(delPlan)}. <button type="button" className="rv-link" onClick={() => setVentana({ plan, reserva: r, rearmar: true })}>Rearmar las que faltan</button></Nota></div>
                  )}
                  <div className="rv-lista" style={{ marginTop: 8 }}>
                    {qs.map((q, i) => (
                      <div key={q.id} className="rv-entre" style={{ padding: '10px 0' }}>
                        <span className="alm-txt">{i + 1}. {q.pagada ? `Pagada${q.pagadaEl ? ` el ${fechaCorta(q.pagadaEl)}` : ''}${q.metodo ? ` · ${METODOS_DE_PAGO.find(m => m.id === q.metodo)?.label}` : ''}` : `Vence el ${fechaCorta(q.vence)}`}</span>
                        <span className="rv-fila" style={{ gap: 8 }}><span className="rv-num">{pesos(q.monto)}</span>{q.pagada ? <Chip tono="ok">Pagada</Chip> : q.vence < HOY && r.estado !== 'cancelada' ? <Chip tono="error">Vencida</Chip> : null}</span>
                      </div>
                    ))}
                  </div>
                  <div className="alm-botones">
                    {r.estado !== 'cancelada' && !aMedias && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setVentana({ plan, reserva: r })}><Pencil size={14} aria-hidden /> Cambiar plan</button>}
                    <button type="button" className="rv-btn rv-btn--sm" onClick={() => p.onVerReserva(r.id)}>Ver reserva</button>
                    <BotonConfirmar pregunta="¿Quitar el plan? Lo pagado sigue en la reserva." onConfirmar={() => void p.borrar(plan, 'Plan quitado').then(m => setError(m ?? ''))}><Trash2 size={14} aria-hidden /> Quitar</BotonConfirmar>
                  </div>
                </section>
              )
            })}
          </div>
        )}
        {cerrados > 0 && <div><button type="button" className="rv-btn rv-btn--sm" aria-pressed={verTerminados} onClick={() => setVerTerminados(!verTerminados)}>{verTerminados ? 'Ocultar los terminados' : `Ver los terminados (${cerrados})`}</button></div>}
      </div>
      {ventana && <VentanaPlan p={p} {...ventana} plan={ventana.plan && planes.find(x => x.id === ventana.plan?.id)} onCerrar={() => setVentana(null)} onGuardado={id => setSinMarcar(s => Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith(`${id}:`))))} />}
      {aCobrar && <Cobrar titulo={`Cobrar la cuota ${aCobrar.numero} de ${aCobrar.de}`} bajada={`${quienDe(aCobrar.r, clientes)} · ${dondeYCuando(negocio, aCobrar.r)}`} monto={aCobrar.q.monto} onCobrar={m => cobrar(aCobrar, m)} onCerrar={() => setCobrando(null)}>
        <p className="rv-ayuda" style={{ margin: '0 0 12px' }}>Se anota como pago de la reserva y la cuota queda marcada.</p>
      </Cobrar>}
    </div>
  )
}
