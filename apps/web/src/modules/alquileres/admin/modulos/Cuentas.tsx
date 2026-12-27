// Cuentas del mes: cuánto usó cada uno y cuánto debe. No guarda nada propio:
// sale de las reservas del mes y de los consumos de esas reservas. Cobrar todo
// paga reserva por reserva (la plata del alquiler vive ahí) y después los
// consumos, cada uno en su registro.
import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Clock, HandCoins, MessageCircle, Wallet } from 'lucide-react'
import { MESES, fechaCorta, hhmm, mesTxt, moverMes, partes, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Chip, Encabezado, Kpi, Modal, Nota, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, capital, clientePorId, cuenta, fechaDeReserva, pagadoDe, palabrasDe, unidadPorId, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { nombreDeModulo } from '../../datos/modulos'
import { deTipo, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { cambioPorPago } from '../CambiosReserva'
import { CSS_FILAS, cobroAMedias, faltaDeCargos, pasosDeCargos, totalDeCargo, unoPorUno } from './Consumos'
import { esDeLaPersona, horasDeReserva, reservasConPack } from './Packs'
import { Cobrar, type PropsModulo } from './comunes'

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

// ─── La pantalla ─────────────────────────────────────────────────────────────
export default function Cuentas({ negocio, reservas, clientes, modulo, registros, cambiar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const [mes, setMes] = useState<ISO>(() => moverMes(HOY, 0))
  const [abierta, setAbierta] = useState<string | null>(null)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const palabras = palabrasDe(negocio)
  const cuentas = cuentasDelMes(reservas, registros, clientes, mes, HOY, AHORA)
  const suma = (k: 'total' | 'pagado' | 'debe' | 'horas' | 'horasUsadas') => Math.round(cuentas.reduce((s, c) => s + c[k], 0) * 100) / 100
  const deben = cuentas.filter(c => c.debe > 0)
  const detalle = cuentas.find(c => c.clienteId === abierta)
  const enCobro = cuentas.find(c => c.clienteId === cobrando)
  const nombreMes = MESES[partes(mes).mes - 1]

  return (
    <div className="rv-pagina">
      <style>{CSS_FILAS}</style>
      <Encabezado titulo={modulo.label} bajada={`${modulo.para} Se arma solo con las reservas y los consumos.`}
        acciones={<div className="rv-fila" role="group" aria-label="Mes" style={{ gap: 8 }}>
          <button type="button" className="rv-btn rv-btn--icono" aria-label="Mes anterior" disabled={mes <= moverMes(HOY, -MESES_ATRAS)} onClick={() => setMes(moverMes(mes, -1))}><ChevronLeft size={17} aria-hidden /></button>
          <b aria-live="polite" style={{ minWidth: 124, textAlign: 'center', fontSize: 14, color: 'var(--color-text)' }}>{capital(mesTxt(mes))}</b>
          <button type="button" className="rv-btn rv-btn--icono" aria-label="Mes siguiente" disabled={mes >= moverMes(HOY, MESES_ADELANTE)} onClick={() => setMes(moverMes(mes, 1))}><ChevronRight size={17} aria-hidden /></button>
        </div>} />
      <div className="rv-kpis rv-kpis--3" style={{ marginBottom: 16 }}>
        <Kpi i={0} label="Falta cobrar" Icon={HandCoins} tono={deben.length ? 'aviso' : 'ok'} valor={pesos(suma('debe'))} nota={deben.length ? `${cuenta(deben.length, palabras.cliente, palabras.clientes)}` : 'nadie debe'} />
        <Kpi i={1} label="Cobrado" Icon={Wallet} tono="ok" valor={pesos(suma('pagado'))} nota={`de ${pesos(suma('total'))}`} />
        <Kpi i={2} label="Horas reservadas" Icon={Clock} valor={suma('horas').toLocaleString('es-AR')} nota={`${suma('horasUsadas').toLocaleString('es-AR')} ya usadas`} />
      </div>
      {cuentas.length === 0 ? <Vacio titulo={`Sin reservas en ${nombreMes}`} texto="Cuando haya alguna, la cuenta de cada persona aparece acá." /> : (
        <div className="rv-card" style={{ padding: '0 16px', overflowX: 'auto' }}>
          <table className="rv-tabla">
            <thead><tr><th>{capital(palabras.cliente)}</th><th>Horas</th><th>Total</th><th>Pagado</th><th>Debe</th><th><span className="rv-sr">Acciones</span></th></tr></thead>
            <tbody>
              {cuentas.map(c => (
                <tr key={c.clienteId}>
                  <td data-label="Nombre">{c.nombre}</td>
                  <td data-label="Horas"><span><span className="rv-num">{c.horas.toLocaleString('es-AR')}</span>{c.horasUsadas < c.horas && <span className="rv-ayuda"> · usó {c.horasUsadas.toLocaleString('es-AR')}</span>}</span></td>
                  <td data-label="Total" className="rv-num">{pesos(c.total)}</td>
                  <td data-label="Pagado" className="rv-num">{pesos(c.pagado)}</td>
                  <td data-label="Debe" className="rv-num">{c.debe > 0 ? <span className="alm-falta">{pesos(c.debe)}</span> : <Chip tono="ok">Al día</Chip>}</td>
                  <td><span className="alm-acciones">
                    <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierta(c.clienteId)} aria-label={`Ver la cuenta de ${c.nombre}`}>Ver</button>
                    {c.debe > 0 && <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => setCobrando(c.clienteId)} aria-label={`Cobrarle todo a ${c.nombre}`}>Cobrar todo</button>}
                  </span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="ala-pie-nota">Las reservas canceladas no cuentan. Incluye las que todavía no pasaron.</p>

      {detalle && <DetalleCuenta c={detalle} mes={mes} negocio={negocio} registros={registros} onCobrar={() => setCobrando(detalle.clienteId)} onVerReserva={onVerReserva} onCerrar={() => setAbierta(null)} />}
      {enCobro && (
        <Cobrar titulo={`Cobrarle a ${enCobro.nombre}`} bajada={`${capital(mesTxt(mes))} · ${cuenta(cuantosPagos(enCobro), 'pago', 'pagos')} para anotar`} monto={enCobro.debe} onCerrar={() => setCobrando(null)}
          onCobrar={metodo => cobrarCuenta(enCobro, metodo, onCambiarReserva, cambiar)}>
          <p className="rv-ayuda" style={{ margin: '0 0 12px' }}>Se anota el pago en cada reserva y en cada consumo, uno por uno. Esperá a que termine.</p>
        </Cobrar>
      )}
    </div>
  )
}

function DetalleCuenta({ c, mes, negocio, registros, onCobrar, onVerReserva, onCerrar }: Pick<PropsModulo, 'negocio' | 'registros' | 'onVerReserva'> & { c: CuentaDelMes; mes: ISO; onCobrar: () => void; onCerrar: () => void }) {
  const wa = linkWhatsApp(c.telefono, resumenDeCuenta(c, mes, negocio))
  // La plata de un pack no es de ninguna reserva: se avisa, pero no se suma acá.
  const packs = deTipo(registros, 'pack').filter(p => !p.datos.pagado && esDeLaPersona(p.datos, c))
  return (
    <Modal titulo={c.nombre} bajada={`${capital(mesTxt(mes))} · ${horasTxt(c.horas)}${c.horasUsadas < c.horas ? ` (${c.horasUsadas.toLocaleString('es-AR')} ya usadas)` : ''}`} ancho={620} onCerrar={onCerrar} pie={<>
      {wa && <a className="rv-btn rv-modal-izq" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden /> Resumen por WhatsApp</a>}
      <button type="button" className="rv-btn" onClick={onCerrar}>Cerrar</button>
      {c.debe > 0 && <button type="button" className="rv-btn rv-btn--primario" onClick={onCobrar}>Cobrar todo · {pesos(c.debe)}</button>}
    </>}>
      <p style={{ margin: '0 0 8px', fontSize: 14 }}>Total {pesos(c.total)} · pagó {pesos(c.pagado)} · {c.debe > 0 ? <span className="alm-falta">debe {pesos(c.debe)}</span> : 'no debe nada'}</p>
      {packs.map(p => <div key={p.id} style={{ marginBottom: 10 }}><Nota tono="aviso">Aparte, falta pagar «{p.datos.nombre}»: {pesos(p.datos.precio)}. Se cobra en {nombreDeModulo(negocio.rubro, 'packs')}.</Nota></div>)}
      <div className="rv-rotulo">Reservas</div>
      <div className="rv-lista">
        {c.lineas.map(l => (
          <div key={l.reserva.id} className="alm-fila">
            <span className="rv-item-cuerpo">
              <span className="rv-item-titulo">{fechaCorta(fechaDeReserva(l.reserva))}, {hhmm(l.reserva.inicio ?? 0)} a {hhmm(l.reserva.fin ?? 0)}</span>
              <span className="rv-item-sub">{unidadPorId(negocio, l.reserva.unidadId)?.nombre ?? negocio.nombre} · {horasTxt(l.horas)}{l.conPack ? (l.pagado > 0 ? ` · además pagó ${pesos(l.pagado)}` : '') : ` · ${pesos(l.total)}`}</span>
            </span>
            <span className="alm-acciones">
              {l.conPack ? <Chip tono="primario">Con pack</Chip> : l.debe > 0 ? <Chip tono="aviso">Debe {pesos(l.debe)}</Chip> : <Chip tono="ok">Pagada</Chip>}
              <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(l.reserva.id)} aria-label={`Ver la reserva del ${fechaCorta(fechaDeReserva(l.reserva))}`}>Ver <ArrowRight size={14} aria-hidden /></button>
            </span>
          </div>
        ))}
      </div>
      {c.cargos.length > 0 && (
        <div className="alm-bloque">
          <div className="rv-rotulo">Consumos</div>
          <div className="rv-lista">
            {c.cargos.map(x => (
              <div key={x.id} className="alm-fila">
                <span className="rv-item-cuerpo"><span className="rv-item-titulo">{x.datos.concepto}</span><span className="rv-item-sub">{x.datos.cantidad} × {pesos(x.datos.precio)}</span></span>
                <span className="alm-acciones">{x.datos.pagado ? <Chip tono="ok">Pagado</Chip> : <Chip tono="aviso">Debe {pesos(totalDeCargo(x))}</Chip>}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {wa ? <p className="ala-pie-nota">El resumen no se manda solo: se abre WhatsApp con el texto escrito.</p> : <p className="ala-pie-nota">Sin un teléfono no se le puede escribir por WhatsApp.</p>}
    </Modal>
  )
}
