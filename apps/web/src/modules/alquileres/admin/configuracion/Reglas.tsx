// Reglas de reserva: hasta cuándo se cancela sin cargo y, según el modo, cómo
// se arma un turno (duración, saltos, turnos seguidos) o cómo se entra y se
// sale de cada propiedad (noches mínimas, o meses mínimos y máximos si se
// alquila por mes, y check-in y check-out). La seña y las formas de pago viven
// en Pagos y señas.
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { duracionTxt, hhmm } from '@/lib/reservas/fechas'
import { BarraGuardar } from '@/design-system/reservas/piezas'
import { nochesMaximasDe } from '@/lib/reservas/estadia'
import { esMensual, mesesTxt, palabrasDe, type NegocioAlquiler, type Propiedad } from '../../datos'
import type { Vista } from '../navegacion'
import { Llavero } from '../LlaveDibujo'
import { siglaDeUnidad } from '../llaves'
import { HORAS, PaginaForm, igual, type Form } from './comun'
import { Frase, Hueco } from './frase'

/** "24 horas antes", "3 días antes": las opciones del plazo de cancelación. */
export const PLAZOS = [2, 6, 12, 24, 48, 72, 168].map(h => ({ id: h, label: h < 24 ? `${h} horas antes` : `${h / 24} ${h / 24 === 1 ? 'día' : 'días'} antes` }))
export const plazoTxt = (h: number) => (h < 24 || h % 24 ? `${h} horas` : `${h / 24} ${h / 24 === 1 ? 'día' : 'días'}`)

const MESES_OPCIONES = [1, 2, 3, 6, 12, 24]

const de = (n: NegocioAlquiler) => ({ cancelaHastaHoras: n.cancelaHastaHoras, pasoMin: n.pasoMin, duracionMin: n.duracionMin, maxFranjas: n.maxFranjas, propiedades: n.propiedades })

export default function Reglas({ negocio, onGuardar, onIr }: Form & { onIr: (vista: Vista) => void }) {
  const [v, setV] = useState(de(negocio))
  const cambiado = !igual(v, de(negocio))
  const tipo = negocio.tipo
  const palabras = palabrasDe(negocio)
  const editarProp = (id: string, c: Partial<Propiedad>) => setV({ ...v, propiedades: v.propiedades.map(p => (p.id === id ? { ...p, ...c } : p)) })
  const guardar = () => {
    const { propiedades, ...resto } = v
    onGuardar(tipo === 'estadia' ? { ...resto, propiedades } : resto)
  }
  const porNoche = v.propiedades.filter(p => !esMensual(p)), modelo = v.propiedades[0]
  const regla = (p: Propiedad) => ({ checkIn: p.checkIn, checkOut: p.checkOut, min: p.tarifa.minNoches, max: nochesMaximasDe(p.tarifa) })
  const distintas = !!modelo && !esMensual(modelo) && porNoche.some(p => !igual(regla(p), regla(modelo)))
  const copiarATodas = () => setV({ ...v, propiedades: v.propiedades.map(p => (esMensual(p) ? p : { ...p, checkIn: modelo.checkIn, checkOut: modelo.checkOut, tarifa: { ...p.tarifa, minNoches: modelo.tarifa.minNoches, maxNoches: nochesMaximasDe(modelo.tarifa) } })) })
  const seguidos = [1, 2, 3, 4].map(n => ({ id: n, label: n === 1 ? 'Solo uno' : `Hasta ${n}`, detalle: duracionTxt(v.duracionMin * n), dice: n === 1 ? 'un solo turno' : `hasta ${n} turnos seguidos` }))
  return (
    <PaginaForm titulo="Reglas de reserva" conclusion={`Cancelan gratis hasta ${plazoTxt(v.cancelaHastaHoras)} antes`} bajada="Tocá lo resaltado para cambiarlo.">
      <div className="rv-pila">
        <div className="rv-card rv-card--pad">
          <Frase>Se cancela sin cargo hasta <Hueco label="Hasta cuándo se cancela sin cargo" valor={v.cancelaHastaHoras} onChange={x => setV({ ...v, cancelaHastaHoras: x })} opciones={PLAZOS} formato={h => `${plazoTxt(h)} antes`} /></Frase>
          {tipo === 'cancha' && <>
            <Frase>Cada turno dura <Hueco label="Cuánto dura un turno" valor={v.duracionMin} onChange={x => setV({ ...v, duracionMin: x, pasoMin: Math.min(v.pasoMin, x) })} opciones={[30, 60, 90, 120].map(m => ({ id: m, label: duracionTxt(m) }))} formato={duracionTxt} /> y puede empezar <Hueco label="Cada cuánto empieza un turno" valor={v.pasoMin} onChange={x => setV({ ...v, pasoMin: x })} opciones={[15, 30, 60, 90, 120].filter(m => m <= v.duracionMin).map(m => ({ id: m, label: `Cada ${duracionTxt(m)}`, dice: `cada ${duracionTxt(m)}`, detalle: `${hhmm(540)}, ${hhmm(540 + m)}, ${hhmm(540 + m * 2)}…` }))} formato={m => `cada ${duracionTxt(m)}`} /></Frase>
            <Frase>La misma persona puede tomar <Hueco label="Cuántos turnos seguidos" valor={v.maxFranjas} onChange={x => setV({ ...v, maxFranjas: x })} opciones={seguidos} formato={n => `hasta ${n} turnos seguidos`} /></Frase>
          </>}
          <Frase>Para reservar se paga <button type="button" className="fra-hueco" data-lejos="true" onClick={() => onIr('pagos')}>{negocio.senaPct === 0 ? 'nada por adelantado' : negocio.senaPct === 100 ? 'todo' : `el ${negocio.senaPct}% de seña`}<ArrowRight size={18} aria-hidden /></button></Frase>
        </div>
        {tipo === 'estadia' && v.propiedades.map((p, i) => (
          <section key={p.id} className="rv-card rv-card--pad" aria-label={p.nombre}>
            <h2 className="rv-h2" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}><Llavero i={i} sigla={siglaDeUnidad(p.nombre)} size={38} />{p.nombre}</h2>
            <Frase>Entran desde las <Hueco label="Desde qué hora entran" valor={p.checkIn} onChange={x => editarProp(p.id, { checkIn: x })} opciones={HORAS.slice(8, 22)} formato={hhmm} /> y se van hasta las <Hueco label="Hasta qué hora se van" valor={p.checkOut} onChange={x => editarProp(p.id, { checkOut: x })} opciones={HORAS.slice(7, 20)} formato={hhmm} /></Frase>
            {esMensual(p) && p.mensual
              ? <Frase>Se alquila por <Hueco label="Mínimo de meses" valor={p.mensual.minMeses} onChange={x => editarProp(p.id, { mensual: { ...p.mensual!, minMeses: x, maxMeses: Math.max(x, p.mensual!.maxMeses) } })} opciones={MESES_OPCIONES.map(n => ({ id: n, label: mesesTxt(n) }))} formato={mesesTxt} /> como mínimo y <Hueco label="Máximo de meses" valor={p.mensual.maxMeses} onChange={x => editarProp(p.id, { mensual: { ...p.mensual!, maxMeses: x } })} opciones={MESES_OPCIONES.filter(n => n >= p.mensual!.minMeses).map(n => ({ id: n, label: mesesTxt(n) }))} formato={mesesTxt} /> como máximo.</Frase>
              : <Frase>Se quedan <Hueco label="Mínimo de noches" valor={p.tarifa.minNoches} onChange={x => editarProp(p.id, { tarifa: { ...p.tarifa, minNoches: x } })} opciones={[...new Set([1, 2, 3, 5, 7, p.tarifa.minNoches])].sort((a, b) => a - b).map(n => ({ id: n, label: n === 1 ? '1 noche' : `${n} noches` }))} /> como mínimo y, desde tu sitio, <Hueco label="Máximo desde el sitio" valor={nochesMaximasDe(p.tarifa)} onChange={x => editarProp(p.id, { tarifa: { ...p.tarifa, maxNoches: x } })} opciones={[...new Set([7, 14, 30, 60, 90, nochesMaximasDe(p.tarifa)])].filter(n => n >= p.tarifa.minNoches).sort((a, b) => a - b).map(n => ({ id: n, label: `${n} noches` }))} /> como máximo.</Frase>}
          {i === 0 && distintas && <button type="button" className="rv-btn" style={{ marginTop: 14 }} onClick={copiarATodas}>Usar lo mismo en todas las que son por noche</button>}
          </section>
        ))}
        {tipo === 'bloque' && <><button type="button" className="rv-btn res-grande" onClick={() => onIr('salones')}>Cuánto dura cada evento <ArrowRight size={18} aria-hidden /></button></>}
      </div>
      <BarraGuardar cambiado={cambiado} onDescartar={() => setV(de(negocio))} onGuardar={guardar} />
    </PaginaForm>
  )
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
