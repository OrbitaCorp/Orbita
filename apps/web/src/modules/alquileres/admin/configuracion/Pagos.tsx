// Pagos y señas: cuánto se paga al reservar y sobre qué se calcula, las
// formas de pago que se aceptan (efectivo, transferencia, Mercado Pago, con
// "Conectar" simulado), el depósito de garantía del salón y qué pasa con la
// seña cuando cancelan. El plazo de cancelación está en Reglas de reserva.
import { useState } from 'react'
import { ArrowRight, PlugZap, Unplug } from 'lucide-react'
import { pesos, senaDe } from '@/lib/reservas/precio'
import { BarraGuardar, Campo, FilaSwitch, Seccion } from '@/design-system/reservas/piezas'
import { FORMAS_PAGO, palabrasDe, type FormaPago, type NegocioAlquiler } from '../../datos'
import type { Vista } from '../navegacion'
import { Frase, Hueco, HuecoNumero } from './frase'
import { PaginaForm, igual, type Form } from './comun'
import { BotonConfirmar } from '../piezas'
import { SENA_A_TIEMPO as A_TIEMPO, SENA_TARDE as TARDE } from '../../datos/textos'
import { plazoTxt } from './Reglas'
import CobroOnline from './CobroOnline'

const CSS = `
  .pag-billete { display: flex; gap: 0; margin-bottom: 10px; } .pag-billete span { flex: 1 1 0; min-width: 0; padding: 16px 14px; font-size: 14.5px; line-height: 1.3; background: #12275A; color: #DCE8FF; } .pag-billete b { display: block; font-size: clamp(19px, 5.6vw, 25px); letter-spacing: -0.035em; font-variant-numeric: tabular-nums; }
  .pag-billete span[data-ya='true'] { background: #FFC83D; color: #2E1D00; } .pag-billete span:first-child { border-radius: 14px 0 0 14px; } .pag-billete span:last-child { border-radius: 0 14px 14px 0; } .pag-billete span:only-child { border-radius: 14px; } .pag-billete span + span { border-left: 4px dashed var(--color-bg); }
`

const de = (n: NegocioAlquiler) => ({ senaPct: n.senaPct, pagos: n.pagos, telefono: n.telefono, depositos: Object.fromEntries(n.salones.map(s => [s.id, s.deposito])) as Record<string, number> })


/**
 * `real`: el panel de un negocio de verdad. Queda lo que la API guarda hoy: el
 * porcentaje de seña, si se devuelve al cancelar a tiempo y lo que el sitio le
 * muestra a quien pidió una reserva para coordinar la seña (WhatsApp, alias y
 * titular). El cobro con Mercado Pago va aparte (CobroOnline.tsx) y se guarda
 * al tocarlo; "si cancelan tarde" no se guarda.
 */
export default function Pagos({ negocio, onGuardar, onIr, real = false }: Form & { onIr: (vista: Vista) => void; real?: boolean }) {
  const [v, setV] = useState(de(negocio))
  const cambiado = !igual(v, de(negocio))
  const tipo = negocio.tipo
  const palabras = palabrasDe(negocio)
  const setPagos = (c: Partial<NegocioAlquiler['pagos']>) => setV({ ...v, pagos: { ...v.pagos, ...c } })
  const forma = (f: FormaPago, on: boolean) => setPagos({ formas: on ? [...v.pagos.formas.filter(x => x !== f), f] : v.pagos.formas.filter(x => x !== f) })
  const tiene = (f: FormaPago) => v.pagos.formas.includes(f)

  // Conectar o desconectar Mercado Pago se guarda al instante (es un paso aparte del formulario), y el borrador lo sigue.
  const conectar = (on: boolean) => {
    const formas = (f: FormaPago[]) => (on && !f.includes('mercadopago') ? [...f, 'mercadopago' as const] : f)
    setPagos({ mpConectado: on, formas: formas(v.pagos.formas) })
    onGuardar({ pagos: { ...negocio.pagos, mpConectado: on, formas: formas(negocio.pagos.formas) } }, on ? 'Mercado Pago conectado' : 'Mercado Pago desconectado', on ? 'Demo: no se conectó ninguna cuenta real.' : 'Mientras tanto la seña se registra a mano.')
  }

  // Un ejemplo con los precios del negocio, para ver cuánto es la seña.
  const ejemplo = tipo === 'cancha'
    ? { que: `una hora de ${negocio.unidades[0]?.nombre ?? 'cancha'} con ${negocio.extras[0]?.nombre.toLowerCase() ?? 'un extra'}`, base: negocio.unidades[0]?.tarifaHora ?? 0, total: (negocio.unidades[0]?.tarifaHora ?? 0) + (negocio.extras[0]?.precio ?? 0) }
    : tipo === 'bloque'
      ? { que: `${negocio.salones[0]?.paquetes[0]?.nombre.toLowerCase() ?? 'un paquete'} con ${negocio.extras[0]?.nombre ?? 'un extra'}`, base: negocio.salones[0]?.paquetes[0]?.precio ?? 0, total: (negocio.salones[0]?.paquetes[0]?.precio ?? 0) + (negocio.extras[0]?.precio ?? 0) }
      : { que: `dos noches en ${negocio.propiedades[0]?.nombre ?? 'una propiedad'}${(negocio.propiedades[0]?.tarifa.limpieza ?? 0) > 0 ? ' más la limpieza' : ''}`, base: (negocio.propiedades[0]?.tarifa.precioNoche ?? 0) * 2, total: (negocio.propiedades[0]?.tarifa.precioNoche ?? 0) * 2 + (negocio.propiedades[0]?.tarifa.limpieza ?? 0) }
  const senaEjemplo = senaDe(v.pagos.senaSobre === 'base' ? ejemplo.base : ejemplo.total, v.senaPct)
  const baseTxt = tipo === 'cancha' ? `Solo ${palabras.genero === 'm' ? 'el' : 'la'} ${palabras.unidad} (sin extras)` : tipo === 'bloque' ? 'Solo el paquete (sin extras)' : negocio.propiedades.some(x => x.modalidad === 'mes') ? 'Solo las noches o el primer mes' : 'Solo las noches (sin limpieza)'

  const guardar = () => onGuardar({ senaPct: v.senaPct, pagos: v.pagos, ...(real ? { telefono: v.telefono } : {}), ...(tipo === 'bloque' ? { salones: negocio.salones.map(s => ({ ...s, deposito: v.depositos[s.id] ?? s.deposito })) } : {}) }, 'Pagos guardados')

  // Sin efectivo, el resto no se cobra en el mostrador.
  const enLugar = real || tiene('efectivo') ? 'en el lugar' : 'el resto, después'
  const lugar = Math.max(0, ejemplo.total - senaEjemplo)
  return (
    <PaginaForm titulo="Pagos y señas" conclusion={v.senaPct === 0 ? 'No pedís seña' : v.senaPct === 100 ? 'Te pagan todo al reservar' : `Te adelantan el ${v.senaPct}%`} bajada={v.senaPct === 0 ? 'La reserva queda confirmada en el momento y se paga en el lugar.' : undefined}>
      <style>{CSS}</style>
      <div className="rv-pila">
        <section className="rv-card rv-card--pad" aria-label="Seña">
          {/* El billete partido: lo que entra al reservar y lo que se paga en el lugar. */}
          {ejemplo.total > 0 && <>
          <p className="res-sub" style={{ margin: '0 0 10px', fontSize: 15 }}>Por ejemplo, {ejemplo.que}: <b>{pesos(ejemplo.total)}</b></p>
          <div className="pag-billete" role="img" aria-label={`Seña ${pesos(senaEjemplo)}, ${enLugar} ${pesos(lugar)}`}>{senaEjemplo > 0 && <span data-ya="true" style={{ flexGrow: Math.max(0.34, senaEjemplo / Math.max(1, ejemplo.total)) }}><b>{pesos(senaEjemplo)}</b>al reservar</span>}{lugar > 0 && <span style={{ flexGrow: Math.max(0.34, lugar / Math.max(1, ejemplo.total)) }}><b>{pesos(lugar)}</b>{enLugar}</span>}</div>
          </>}
          <Frase>Al reservar se paga <Hueco label="Cuánto se paga al reservar" valor={v.senaPct} onChange={x => setV({ ...v, senaPct: x })} opciones={[...new Set([0, 20, 30, 50, 100, v.senaPct])].sort((x, y) => x - y).map(p => ({ id: p, label: p === 0 ? 'Sin seña' : p === 100 ? 'Todo' : `${p}% de seña`, dice: p === 0 ? 'nada' : p === 100 ? 'todo' : `el ${p}%` }))} />{!real && v.senaPct > 0 && v.senaPct < 100 && <> de <Hueco label="Sobre qué se calcula" valor={v.pagos.senaSobre} onChange={x => setPagos({ senaSobre: x })} opciones={[{ id: 'total' as const, label: 'El total, con todo', dice: 'el total' }, { id: 'base' as const, label: baseTxt, dice: baseTxt.toLowerCase().replace(/ \(.*/, '') }]} /></>}</Frase>
        </section>

        {real && <CobroOnline pideSena={negocio.senaPct > 0} />}

        {real && (
          <Seccion titulo="Seña por transferencia" bajada="Quien reserva ve estos datos. Vos confirmás cuando llega la plata.">
            <Campo label="WhatsApp para reservas" value={v.telefono} onChange={x => setV({ ...v, telefono: x })} inputMode="tel" autoComplete="tel" placeholder="Con código de área" ayuda="Tu sitio ofrece escribirte acá, con el código de la reserva ya armado." />
            <div className="rv-dos" style={{ marginTop: 14 }}>
              <Campo label="Alias para transferir" value={v.pagos.alias} onChange={x => setPagos({ alias: x })} autoComplete="off" ayuda="Opcional. Sin alias, el sitio pide que te escriban." />
              <Campo label="Titular de la cuenta" value={v.pagos.titular} onChange={x => setPagos({ titular: x })} ayuda="Para que sepan que le transfieren a quien corresponde." />
            </div>
          </Seccion>
        )}

        {!real && <Seccion titulo="Formas de pago">
          <FilaSwitch titulo={FORMAS_PAGO.efectivo.label} ayuda={FORMAS_PAGO.efectivo.ayuda} on={tiene('efectivo')} onChange={x => forma('efectivo', x)} />
          <FilaSwitch titulo={FORMAS_PAGO.transferencia.label} ayuda={FORMAS_PAGO.transferencia.ayuda} on={tiene('transferencia')} onChange={x => forma('transferencia', x)} />
          {tiene('transferencia') && (
            <div className="rv-dos" style={{ padding: '2px 0 14px' }}>
              <Campo label="Alias" value={v.pagos.alias} onChange={x => setPagos({ alias: x })} autoComplete="off" />
              <Campo label="Titular" value={v.pagos.titular} onChange={x => setPagos({ titular: x })} />
            </div>
          )}
          {v.pagos.mpConectado && <FilaSwitch titulo={FORMAS_PAGO.mercadopago.label} ayuda={FORMAS_PAGO.mercadopago.ayuda} on={tiene('mercadopago')} onChange={x => forma('mercadopago', x)} />}
          {/* Sin una cuenta conectada no cobra nada: no se muestra prendido. */}
          <div className="alc-mp" style={{ marginTop: 10 }}>
            <span className="rv-item-cuerpo"><span className="rv-item-titulo" style={{ whiteSpace: 'normal' }}>{v.pagos.mpConectado ? `Cuenta: ${negocio.nombre}` : 'Mercado Pago, sin conectar'}</span>{!v.pagos.mpConectado && <span className="rv-item-sub" style={{ whiteSpace: 'normal' }}>Conectalo y la seña se cobra sola al reservar.</span>}</span>
            {v.pagos.mpConectado
              ? <BotonConfirmar pregunta="¿Desconectar? Las señas se van a registrar a mano." si="Sí, desconectar" onConfirmar={() => conectar(false)}><Unplug size={16} aria-hidden /> Desconectar</BotonConfirmar>
              : <button type="button" className="rv-btn rv-btn--primario" onClick={() => conectar(true)}><PlugZap size={17} aria-hidden /> Conectar</button>}
          </div>
          {v.pagos.formas.length === 0 && <p className="rv-error" style={{ margin: '10px 0 0' }}>Dejá al menos una forma de pago.</p>}
        </Seccion>}

        {tipo === 'bloque' && (
          <section className="rv-card rv-card--pad" aria-label="Depósito de garantía">
            {negocio.salones.map(s => { const d = v.depositos[s.id] ?? 0; return <Frase key={s.id}>{negocio.salones.length > 1 ? `En ${s.nombre}, el` : 'El'} día del evento dejan <HuecoNumero label={`Depósito de garantía${negocio.salones.length > 1 ? ` de ${s.nombre}` : ''}`} plata valor={d} dice={d ? `${pesos(d)} de depósito` : 'nada de depósito'} onChange={n => setV({ ...v, depositos: { ...v.depositos, [s.id]: n } })} ayuda="Se devuelve al terminar. Solo se registra. 0 si no se pide." /></Frase> })}
          </section>
        )}

        <section className="rv-card rv-card--pad" aria-label="Si cancelan">
          <Frase>Si cancelan hasta <button type="button" className="fra-hueco" onClick={() => onIr('reglas')}>{plazoTxt(negocio.cancelaHastaHoras)} antes<ArrowRight size={18} aria-hidden /></button>, <Hueco label="Si cancelan a tiempo" valor={v.pagos.cancelaATiempo} onChange={x => setPagos({ cancelaATiempo: x })} opciones={real ? [{ id: 'devolver' as const, label: 'Se devuelve la seña', dice: 'la seña se devuelve' }, { id: 'pierde' as const, label: 'No se devuelve', dice: 'la seña no se devuelve' }] : [{ id: 'devolver' as const, label: 'Se devuelve la seña', dice: 'la seña se devuelve' }, { id: 'credito' as const, label: 'Queda como crédito', dice: 'la seña queda como crédito' }]} /></Frase>
          {!real && <Frase>Si cancelan más tarde, <Hueco label="Si cancelan tarde" valor={v.pagos.cancelaTarde} onChange={x => setPagos({ cancelaTarde: x })} opciones={[{ id: 'pierde' as const, label: 'Se pierde la seña', dice: 'la pierden' }, { id: 'mitad' as const, label: 'Se devuelve la mitad', dice: 'se devuelve la mitad' }, { id: 'credito' as const, label: 'Queda como crédito', dice: 'queda como crédito' }]} /></Frase>}
          <p className="ala-pie-nota">Así lo lee el cliente: «Si cancelás hasta {plazoTxt(negocio.cancelaHastaHoras)} antes, {A_TIEMPO[v.pagos.cancelaATiempo]}. Después, {TARDE[v.pagos.cancelaTarde]}.»</p>
        </section>
      </div>
      <BarraGuardar cambiado={cambiado} motivo={v.pagos.formas.length === 0 ? 'Dejá al menos una forma de pago.' : undefined} onDescartar={() => setV(de(negocio))} onGuardar={guardar} />
    </PaginaForm>
  )
}
