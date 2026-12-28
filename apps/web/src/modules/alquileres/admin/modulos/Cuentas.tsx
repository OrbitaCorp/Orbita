// Cuentas del mes: cuánto usó cada uno y cuánto debe, como la libreta del
// almacén: un renglón por persona, y tachado el que ya pagó. No guarda nada
// propio: sale de las reservas del mes y de los consumos de esas reservas.
// Cobrar todo paga reserva por reserva (la plata del alquiler vive ahí) y
// después los consumos, cada uno en su registro.
import { useState } from 'react'
import { ChevronLeft, ChevronRight, MessageCircle } from 'lucide-react'
import { MESES, fechaCorta, hhmm, mesTxt, moverMes, partes, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Modal, Nota } from '@/design-system/reservas/piezas'
import { AHORA, HOY, capital, clientePorId, fechaDeReserva, pagadoDe, unidadPorId, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { nombreDeModulo } from '../../datos/modulos'
import { deTipo, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { cambioPorPago } from '../CambiosReserva'
import { BotonFinal, Facil } from '../facil'
import { CSS_RESUMEN, Titular } from '../resumen'
import { cobroAMedias, faltaDeCargos, pasosDeCargos, totalDeCargo, unoPorUno } from './Consumos'
import { esDeLaPersona, horasDeReserva, reservasConPack } from './Packs'
import { Botones, Cobrar, type PropsModulo } from './comunes'

// ─── Las cuentas ─────────────────────────────────────────────────────────────
export interface LineaDeCuenta { reserva: Reserva; horas: number; conPack: boolean; total: number; pagado: number; debe: number }
export interface CuentaDelMes {
  clienteId: string; nombre: string; telefono: string
  lineas: LineaDeCuenta[]; cargos: Registro<'cargo'>[]
  /** Las reservadas en el mes, y cuántas de esas ya pasaron. */
  horas: number; horasUsadas: number
  total: number; pagado: number; debe: number
}

/**
 * Una cuenta por persona. El mes es el de la reserva, y sus consumos van con ella. Las canceladas no cuentan. La que
 * cubre un pack no suma deuda: si ya había entrado algo de plata, cuenta solo eso.
 */
export function cuentasDelMes(reservas: Reserva[], registros: Registro[], clientes: Cliente[], mes: ISO, hoy: ISO, ahora: number): CuentaDelMes[] {
  const conPack = reservasConPack(registros)
  const cargos = deTipo(registros, 'cargo')
  const grupos = new Map<string, Reserva[]>()
  for (const r of reservas) if (r.estado !== 'cancelada' && fechaDeReserva(r).slice(0, 7) === mes.slice(0, 7)) grupos.set(r.clienteId, [...(grupos.get(r.clienteId) ?? []), r])
  const redondo = (n: number) => Math.round(n * 100) / 100
  return [...grupos].map(([clienteId, rs]): CuentaDelMes => {
    const c = clientePorId(clienteId, clientes)
    const lineas = rs.sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)) || (a.inicio ?? 0) - (b.inicio ?? 0)).map((r): LineaDeCuenta => {
      const pack = conPack.has(r.id)
      const pagado = pagadoDe(r)
      return { reserva: r, horas: horasDeReserva(r), conPack: pack, total: pack ? pagado : r.total, pagado, debe: pack ? 0 : Math.max(0, r.total - pagado) }
    })
    const ids = new Set(rs.map(r => r.id))
    const suyos = cargos.filter(x => x.reservaId && ids.has(x.reservaId))
    const deConsumos = suyos.reduce((s, x) => s + totalDeCargo(x), 0)
    const debenConsumos = faltaDeCargos(suyos)
    const yaPaso = (r: Reserva) => fechaDeReserva(r) < hoy || (fechaDeReserva(r) === hoy && (r.fin ?? 0) <= ahora)
    return {
      clienteId, nombre: c?.nombre ?? 'Sin nombre', telefono: c?.telefono ?? '', lineas, cargos: suyos,
      horas: redondo(lineas.reduce((s, l) => s + l.horas, 0)), horasUsadas: redondo(lineas.filter(l => yaPaso(l.reserva)).reduce((s, l) => s + l.horas, 0)),
      total: lineas.reduce((s, l) => s + l.total, 0) + deConsumos,
      pagado: lineas.reduce((s, l) => s + l.pagado, 0) + deConsumos - debenConsumos,
      debe: lineas.reduce((s, l) => s + l.debe, 0) + debenConsumos,
    }
  }).sort((a, b) => b.debe - a.debe || a.nombre.localeCompare(b.nombre))
}

/** Cuántos pagos hay que anotar para dejarla en cero. */
export const cuantosPagos = (c: CuentaDelMes) => c.lineas.filter(l => l.debe > 0).length + c.cargos.filter(x => !x.datos.pagado).length

/** Cobra lo que debe, de a uno y en orden: primero las reservas (la más vieja antes) y después los consumos. */
export async function cobrarCuenta(c: CuentaDelMes, metodo: MetodoDePago, onCambiarReserva: PropsModulo['onCambiarReserva'], cambiar: PropsModulo['cambiar']): Promise<string | null> {
  const total = cuantosPagos(c)
  const pasos = [
    ...c.lineas.filter(l => l.debe > 0).map(l => () => onCambiarReserva(l.reserva.id, cambioPorPago(l.reserva, l.debe, metodo))),
    ...pasosDeCargos(c.cargos, metodo, cambiar),
  ]
  return cobroAMedias(await unoPorUno(pasos), total)
}

const horasTxt = (n: number) => `${n.toLocaleString('es-AR')} ${n === 1 ? 'hora' : 'horas'}`

/** El resumen para mandarle por WhatsApp. */
export function resumenDeCuenta(c: CuentaDelMes, mes: ISO, negocio: NegocioAlquiler): string {
  const lineas = c.lineas.map(l => `- ${fechaCorta(fechaDeReserva(l.reserva))}, ${hhmm(l.reserva.inicio ?? 0)} a ${hhmm(l.reserva.fin ?? 0)}, ${unidadPorId(negocio, l.reserva.unidadId)?.nombre ?? negocio.nombre}: ${l.conPack ? 'con pack' : pesos(l.total)}`)
  const consumos = c.cargos.map(x => `- ${x.datos.cantidad} × ${x.datos.concepto}: ${pesos(totalDeCargo(x))}`)
  const { alias, formas } = negocio.pagos
  return [
    `Hola ${c.nombre.split(' ')[0]}, este es tu resumen de ${mesTxt(mes)} en ${negocio.nombre}:`, '',
    ...lineas, ...(consumos.length ? ['', 'Consumos:', ...consumos] : []), '',
    `Horas: ${horasTxt(c.horas)}`, `Total: ${pesos(c.total)}`, `Pagado: ${pesos(c.pagado)}`,
    c.debe > 0 ? `Falta pagar: ${pesos(c.debe)}` : 'Está todo pago. ¡Gracias!',
    ...(c.debe > 0 && alias && formas.includes('transferencia') ? [`Alias para transferir: ${alias}`] : []),
  ].join('\n')
}

/** El panel trae medio año para atrás: un mes más viejo se vería incompleto. */
const MESES_ATRAS = 5
const MESES_ADELANTE = 11

const CSS = `
  /* La libreta: el espiral arriba, los renglones y el margen. El papel es claro siempre. */
  .lib { position: relative; margin-top: 14px; padding: 34px 0 0; border-radius: 14px 14px 18px 18px; color: #22304F; background: #FBFCFF; box-shadow: 0 1px 0 #C9D5EA, 0 14px 30px -22px rgba(18,39,90,0.6); overflow: hidden; }
  .lib::before { content: ''; position: absolute; inset: 0 0 auto; height: 24px; background: #12275A radial-gradient(circle at 50% 60%, #FBFCFF 5px, transparent 5.500px) 0 0 / 26px 24px repeat-x; }
  .lib::after { content: ''; position: absolute; top: 24px; bottom: 0; left: 18px; width: 2px; background: #F0A79F; pointer-events: none; }
  .lib-mes { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 10px 8px 30px; border-bottom: 1px solid #BFD0EC; } .lib-mes b { font-size: 20px; letter-spacing: -0.02em; color: #12275A; } .lib-mes div { display: flex; gap: 6px; }
  .lib-mes button { appearance: none; width: 46px; height: 46px; border: 0; border-radius: 12px; background: #E5EDFA; color: #12275A; display: grid; place-items: center; cursor: pointer; } .lib-mes button:disabled { opacity: 0.4; cursor: not-allowed; }
  .lib ul { list-style: none; margin: 0; padding: 0; }
  .lib li { display: flex; align-items: center; gap: 8px; min-height: 70px; padding-right: 10px; border-bottom: 1px solid #BFD0EC; }
  .lib-quien { appearance: none; flex: 1; min-width: 0; align-self: stretch; border: 0; background: none; padding: 10px 4px 10px 32px; font: inherit; font-size: 14.5px; line-height: 1.35; color: #44557B; text-align: left; cursor: pointer; }
  .lib-quien b { display: block; font-size: 17.5px; line-height: 1.2; color: #12275A; overflow-wrap: anywhere; } .lib-quien[data-pago='true'] b { font-weight: 500; text-decoration: line-through; text-decoration-thickness: 2px; text-decoration-color: #15935D; }
  .lib :is(.lib-quien, .lib-mes button):focus-visible { outline: 3px solid #3B82F6; outline-offset: -3px; border-radius: 12px; }
  .lib li > .rv-btn { flex-shrink: 0; min-height: 48px; border-radius: 12px; font-size: 17px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .lib li > .lib-luego.rv-btn, .lib li > .lib-luego.rv-btn:hover { background: transparent; color: #22304F; border: 2px solid #E0A400; }
  .lib li > span { flex-shrink: 0; font-size: 16px; font-weight: 600; color: #0F6E46; font-variant-numeric: tabular-nums; }
  .lib-total { display: flex; justify-content: space-between; gap: 12px; margin: 0; padding: 14px 14px 16px 32px; font-size: 15.5px; } .lib-total b { color: #12275A; font-variant-numeric: tabular-nums; }
  .lib-linea { appearance: none; width: 100%; border: 0; border-bottom: 1px solid var(--color-border); background: none; font: inherit; text-align: left; color: var(--color-body); font-size: 14.5px; line-height: 1.35; padding: 10px 0; min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 12px; } button.lib-linea { cursor: pointer; } button.lib-linea:focus-visible { outline: 2px solid var(--color-primary); }
  .lib-linea b { display: block; font-size: 16px; color: var(--color-text); overflow-wrap: anywhere; } .lib-linea strong { flex-shrink: 0; font-size: 16px; color: var(--color-text); font-variant-numeric: tabular-nums; } .lib-linea strong[data-ok='true'] { font-weight: 600; color: var(--chip-success-fg); }
`
const yaFue = (r: Reserva) => { const f = fechaDeReserva(r); return f < HOY || (f === HOY && (r.fin ?? 0) <= AHORA) }
/** La misma cuenta, solo con los turnos que ya fueron y sus consumos. */
export function soloLoUsado(c: CuentaDelMes): CuentaDelMes {
  const lineas = c.lineas.filter(l => yaFue(l.reserva)), ids = new Set(lineas.map(l => l.reserva.id)), cargos = c.cargos.filter(x => ids.has(x.reservaId ?? ''))
  return { ...c, lineas, cargos, debe: lineas.reduce((s, l) => s + l.debe, 0) + faltaDeCargos(cargos) }
}

// ─── La pantalla ─────────────────────────────────────────────────────────────
export default function Cuentas({ negocio, reservas, clientes, modulo, registros, cambiar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const [mes, setMes] = useState<ISO>(() => moverMes(HOY, 0))
  const [abierta, setAbierta] = useState<string | null>(null)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const cuentas = cuentasDelMes(reservas, registros, clientes, mes, HOY, AHORA)
  const suma = (k: 'total' | 'pagado' | 'debe' | 'horas') => Math.round(cuentas.reduce((s, c) => s + c[k], 0) * 100) / 100
  const deben = cuentas.filter(c => c.debe > 0)
  const usado = cuentas.reduce((s, c) => s + soloLoUsado(c).debe, 0), porVenir = suma('debe') - usado
  const [alcance, setAlcance] = useState<'usado' | 'todo'>('usado')
  const detalle = cuentas.find(c => c.clienteId === abierta)
  const enCobro = cuentas.find(c => c.clienteId === cobrando)
  const nombreMes = MESES[partes(mes).mes - 1]

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={!cuentas.length ? 'Cuando haya alguna, la cuenta de cada persona aparece acá.' : porVenir > 0 ? <>{usado > 0 ? 'Y ' : 'Falta cobrar '}<b>{pesos(porVenir)}</b>{usado > 0 && ' más'} de turnos que todavía no fueron.</> : undefined}>
        <span className="rv-sr">{modulo.label}: </span>{!cuentas.length ? `Sin reservas en ${nombreMes}` : usado > 0 ? `Te deben ${pesos(usado)}` : deben.length ? 'Nadie te debe turnos ya usados' : `Nadie te debe nada de ${nombreMes}`}
      </Titular>
      <section className="lib" aria-label="La libreta del mes">
        <div className="lib-mes" role="group" aria-label="Mes"><b aria-live="polite">{capital(mesTxt(mes))}</b><div>
          <button type="button" aria-label="Mes anterior" disabled={mes <= moverMes(HOY, -MESES_ATRAS)} onClick={() => setMes(moverMes(mes, -1))}><ChevronLeft size={22} aria-hidden /></button>
          <button type="button" aria-label="Mes siguiente" disabled={mes >= moverMes(HOY, MESES_ADELANTE)} onClick={() => setMes(moverMes(mes, 1))}><ChevronRight size={22} aria-hidden /></button>
        </div></div>
        <ul>{cuentas.map(c => (
          <li key={c.clienteId}>
            <button type="button" className="lib-quien" data-pago={c.debe === 0} onClick={() => setAbierta(c.clienteId)}><b>{c.nombre}</b>{horasTxt(c.horas)}{c.pagado > 0 && c.debe > 0 && ` · ya pagó ${pesos(c.pagado)}`}</button>
            {c.debe > 0 ? <button type="button" className={`rv-btn ${soloLoUsado(c).debe > 0 ? 'aln-plata' : 'lib-luego'}`} onClick={() => { setAlcance(soloLoUsado(c).debe > 0 ? 'usado' : 'todo'); setCobrando(c.clienteId) }} aria-label={`Cobrar todo o lo ya usado a ${c.nombre}: debe ${pesos(c.debe)}`}>{pesos(c.debe)}</button> : <span>{c.total > 0 ? `Pagó ${pesos(c.pagado)}` : c.lineas.some(l => l.conPack) ? 'Con pack' : 'Sin cargo'}</span>}
          </li>))}</ul>
        {cuentas.length > 0 && <p className="lib-total"><span>Ya entraron</span><span><b>{pesos(suma('pagado'))}</b> de {pesos(suma('total'))}</span></p>}
      </section>
      <p className="res-sub" style={{ margin: '14px 0 0', fontSize: 14.5 }}>Se arma sola con las reservas y los consumos. Tocá un nombre para ver el detalle, o el monto para cobrar.</p>

      {detalle && !enCobro && <DetalleCuenta c={detalle} mes={mes} negocio={negocio} registros={registros} onCobrar={() => { setAlcance(soloLoUsado(detalle).debe > 0 ? 'usado' : 'todo'); setCobrando(detalle.clienteId) }} onVerReserva={onVerReserva} onCerrar={() => setAbierta(null)} />}
      {enCobro && (() => {
        const deAhora = soloLoUsado(enCobro), elige = deAhora.debe > 0 && deAhora.debe < enCobro.debe, va = elige && alcance === 'usado' ? deAhora : enCobro
        return <Cobrar titulo={`Cobrarle a ${enCobro.nombre}`} bajada={capital(mesTxt(mes))} monto={va.debe} onCerrar={() => { setCobrando(null); setAbierta(null) }} onCobrar={metodo => cobrarCuenta(va, metodo, onCambiarReserva, cambiar)}>
          {elige && <Facil><Botones titulo="¿Qué paga?" columnas={2} valor={alcance} onChange={setAlcance} opciones={[{ id: 'usado', label: `Lo ya usado: ${pesos(deAhora.debe)}` }, { id: 'todo', label: `Todo el mes: ${pesos(enCobro.debe)}` }]} /></Facil>}
        </Cobrar>
      })()}
    </div>
  )
}

function DetalleCuenta({ c, mes, negocio, registros, onCobrar, onVerReserva, onCerrar }: Pick<PropsModulo, 'negocio' | 'registros' | 'onVerReserva'> & { c: CuentaDelMes; mes: ISO; onCobrar: () => void; onCerrar: () => void }) {
  const wa = linkWhatsApp(c.telefono, resumenDeCuenta(c, mes, negocio))
  // La plata de un pack no es de ninguna reserva: se avisa, pero no se suma acá.
  const linea = (l: LineaDeCuenta) => (
    <button key={l.reserva.id} type="button" className="lib-linea" onClick={() => onVerReserva(l.reserva.id)}>
      <span><b>{fechaCorta(fechaDeReserva(l.reserva))}, {hhmm(l.reserva.inicio ?? 0)} a {hhmm(l.reserva.fin ?? 0)}</b>{unidadPorId(negocio, l.reserva.unidadId)?.nombre ?? negocio.nombre}{l.conPack ? ` · con pack${l.pagado > 0 ? `, además pagó ${pesos(l.pagado)}` : ''}` : l.debe > 0 && l.pagado > 0 ? ` · pagó ${pesos(l.pagado)} de ${pesos(l.total)}` : ''}</span>
      <strong data-ok={l.debe === 0}>{l.debe > 0 ? pesos(l.debe) : l.conPack ? 'Con pack' : l.total > 0 ? 'Pagó' : 'Sin cargo'}</strong>
    </button>
  )
  const pagadas = c.lineas.filter(l => l.debe === 0)
  const packs = deTipo(registros, 'pack').filter(p => !p.datos.pagado && esDeLaPersona(p.datos, c))
  return (
    <Modal titulo={c.nombre} bajada={`${capital(mesTxt(mes))} · ${horasTxt(c.horas)}${c.horasUsadas < c.horas ? `, ya usó ${c.horasUsadas.toLocaleString('es-AR')}` : ''}`} ancho={520} onCerrar={onCerrar} pie={<>
      {c.debe > 0 && <BotonFinal plata={soloLoUsado(c).debe > 0} onClick={onCobrar}>Cobrar{soloLoUsado(c).debe === c.debe || soloLoUsado(c).debe === 0 ? ` todo: ${pesos(c.debe)}` : ''}</BotonFinal>}
      {wa && <a className="rv-btn" style={{ flex: '1 1 100%', minHeight: 52, borderRadius: 14, fontSize: 16 }} href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden /> Mandarle el resumen</a>}
    </>}>
      <Facil>
        {packs.map(p => <Nota key={p.id} tono="aviso">Aparte, falta pagar «{p.datos.nombre}»: {pesos(p.datos.precio)}. Se cobra en {nombreDeModulo(negocio.rubro, 'packs')}.</Nota>)}
        <div>
          {c.lineas.filter(l => l.debe > 0).map(linea)}
          {c.cargos.map(x => <div key={x.id} className="lib-linea"><span><b>{x.datos.concepto}</b>{x.datos.cantidad} × {pesos(x.datos.precio)}</span><strong data-ok={x.datos.pagado}>{x.datos.pagado ? 'Pagó' : pesos(totalDeCargo(x))}</strong></div>)}
          {pagadas.length > 0 && <details open={c.debe === 0}><summary style={{ minHeight: 50, display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 600, color: 'var(--color-text)', cursor: 'pointer' }}>{pagadas.length === 1 ? 'La que ya está paga' : `Las ${pagadas.length} que ya están pagas`}</summary>{pagadas.map(linea)}</details>}
        </div>
      </Facil>
    </Modal>
  )
}
