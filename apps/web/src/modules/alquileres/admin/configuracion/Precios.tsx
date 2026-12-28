// Precios por horario: un descuento en las horas que cuesta llenar y, si se
// quiere, un recargo en las de más demanda. Debajo, la vista previa: cuánto
// vale cada hora de una cancha un día de la semana, con las franjas puestas.
import { useState } from 'react'
import { ArrowUp, Plus, Trash2 } from 'lucide-react'
import { DIAS_CORTOS, DIAS_SEMANA, hhmm } from '@/lib/reservas/fechas'
import { pesos, precioPorHora, type ReglaFranja } from '@/lib/reservas/precio'
import { BarraGuardar } from '@/design-system/reservas/piezas'
import { palabrasDe } from '../../datos'
import { Frase, Hueco, HuecoDias } from './frase'
import { HORAS, PaginaForm, igual, type Form } from './comun'

const ajusteDe = (a: number) => ({ id: a, label: a === 0 ? 'Vale lo mismo' : `${Math.abs(a)}% más ${a < 0 ? 'barato' : 'caro'}`, dice: a === 0 ? 'vale lo mismo' : `${Math.abs(a)}% más ${a < 0 ? 'barato' : 'caro'}` })
const AJUSTES = [-30, -20, -15, -10, 0, 10, 15, 20, 30].map(ajusteDe)

const CSS = `
  /* El día en barras: el alto es el precio. Verde, más barato que siempre; naranja, más caro. */
  .prh { display: flex; align-items: flex-end; gap: 3px; height: 190px; padding: 2px 0; }
  .prh > div { flex: 1 1 0; min-width: 0; white-space: nowrap; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; font-size: 13px; color: var(--color-body); font-variant-numeric: tabular-nums; } .prh b { font-size: 13.5px; color: var(--color-text); }
  .prh > div:first-child { align-items: flex-start; }
  .prh i { width: 100%; border-radius: 7px 7px 3px 3px; background: #9DB6E6; } .prh [data-ajuste='menos'] i { background: #3CC98A; } .prh [data-ajuste='mas'] i { background: #F08A3C; }
  .prh-dias { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; margin: 0 0 14px; } .prh-dias button { appearance: none; border: 0; min-height: 46px; border-radius: 12px; background: var(--color-surface-alt); color: var(--color-text); font: inherit; font-size: 14.5px; font-weight: 600; cursor: pointer; } .prh-dias button[aria-pressed='true'] { background: #12275A; color: #FFFFFF; } .dark .prh-dias button[aria-pressed='true'] { background: #DCE8FF; color: #12275A; } .prh-dias button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
`

export default function Precios({ negocio, onGuardar }: Form) {
  const [reglas, setReglas] = useState<ReglaFranja[]>(negocio.reglasPrecio)
  const cambiado = !igual(reglas, negocio.reglasPrecio)
  const editar = (i: number, c: Partial<ReglaFranja>) => setReglas(reglas.map((r, k) => (k === i ? { ...r, ...c } : r)))
  // La vista previa: una cancha y un día de la semana.
  const [unidadId, setUnidadId] = useState(negocio.unidades[0]?.id ?? '')
  const [dia, setDia] = useState(4)
  const unidad = negocio.unidades.find(u => u.id === unidadId) ?? negocio.unidades[0]
  const abre = negocio.apertura.dias.includes(dia)
  const horas = abre ? Array.from({ length: Math.floor((negocio.apertura.hasta - negocio.apertura.desde) / 60) }, (_, i) => negocio.apertura.desde + i * 60) : []
  const precios = unidad ? horas.map(h => ({ h, p: precioPorHora(unidad.tarifaHora, 60, dia, h, reglas) })) : []
  const max = Math.max(1, ...precios.map(x => x.p.final))
  const diasDe = (r: ReglaFranja) => (r.dias.length ? r.dias : [0, 1, 2, 3, 4, 5, 6])
  const sePisan = reglas.some((a, i) => reglas.slice(i + 1).some(b => a.desde < b.hasta && b.desde < a.hasta && diasDe(a).some(d => diasDe(b).includes(d))))
  const subir = (i: number) => setReglas(reglas.map((r, k) => (k === i - 1 ? reglas[i] : k === i ? reglas[i - 1] : r)))
  const bajan = reglas.filter(r => r.ajuste < 0).length, suben = reglas.filter(r => r.ajuste > 0).length
  return (
    <PaginaForm titulo="Precios por horario" conclusion={!bajan && !suben ? 'Todas las horas valen lo mismo' : [bajan && 'Bajás el precio cuando cuesta llenar', suben && `${bajan ? 'lo subís' : 'Subís el precio'} cuando sobra gente`].filter(Boolean).join(' y ')} bajada="El cliente ve el precio final al elegir la hora.">
      <style>{CSS}</style>
      <div className="rv-pila">
        {unidad && (
          <section className="rv-card rv-card--pad" aria-label="Así queda el día">
            {negocio.unidades.length > 1 && <div style={{ marginBottom: 14 }}><Hueco label={`Qué ${palabrasDe(negocio).unidad} mirás`} valor={unidad.id} onChange={setUnidadId} opciones={negocio.unidades.map(u => ({ id: u.id, label: u.nombre, detalle: `${pesos(u.tarifaHora)} la hora` }))} /></div>}
            <div className="prh-dias" role="group" aria-label="Día">{DIAS_CORTOS.map((d, i) => <button key={d} type="button" aria-pressed={dia === i} aria-label={DIAS_SEMANA[i]} onClick={() => setDia(i)}>{d}</button>)}</div>
            {!abre ? <p className="res-sub" style={{ margin: 0 }}>Los {DIAS_SEMANA[dia].toLowerCase()} no abrís.</p> : (
              <div className="prh" role="list" aria-label={`Precio por hora de ${unidad.nombre} los ${DIAS_SEMANA[dia].toLowerCase()}`}>
                {precios.map(({ h, p }, i) => <div key={h} role="listitem" data-ajuste={p.ajuste < 0 ? 'menos' : p.ajuste > 0 ? 'mas' : undefined} aria-label={`${hhmm(h)}: ${pesos(p.final)}${p.ajuste ? ` (${p.ajuste > 0 ? '+' : ''}${p.ajuste}%)` : ''}`}><b aria-hidden>{i > 0 && precios[i - 1].p.final === p.final ? '' : precios[i + 2]?.p.final === p.final ? pesos(p.final) : p.final >= 1000 ? `${(p.final / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })}k` : p.final}</b><i aria-hidden style={{ height: `${Math.max(12, (p.final / max) * 70)}%` }} /><span aria-hidden>{i % 3 === 0 ? `${h / 60}h` : '\u00a0'}</span></div>)}
              </div>
            )}
          </section>
        )}
        {reglas.map((r, i) => (
          <section key={i} className="rv-card rv-card--pad" aria-label={`Regla ${i + 1}`}>
            <Frase><HuecoDias label="Qué días" dias={r.dias} vacioEsTodos onChange={dias => editar(i, { dias })} /> de <Hueco label="Desde qué hora" valor={r.desde} onChange={x => editar(i, { desde: x, hasta: Math.max(r.hasta, x + 60) })} opciones={HORAS.slice(0, 24)} formato={hhmm} /> a <Hueco label="Hasta qué hora" valor={r.hasta} onChange={x => editar(i, { hasta: x })} opciones={HORAS.filter(h => h.id > r.desde)} formato={hhmm} />, <Hueco label="Cuánto cambia el precio" valor={r.ajuste} onChange={x => editar(i, { ajuste: x })} opciones={AJUSTES.some(x => x.id === r.ajuste) ? AJUSTES : [...AJUSTES, ajusteDe(r.ajuste)]} /></Frase>
            <button type="button" className="rv-btn fra-sacar" style={{ marginTop: 10 }} onClick={() => setReglas(reglas.filter((_, k) => k !== i))}><Trash2 size={17} aria-hidden /> Sacar esta regla</button>{sePisan && i > 0 && <button type="button" className="rv-btn" style={{ margin: '10px 0 0 8px' }} onClick={() => subir(i)}><ArrowUp size={17} aria-hidden /> Subirla</button>}
          </section>
        ))}
        {sePisan && <p className="res-sub" style={{ margin: 0 }}>Hay reglas que se pisan: vale la de más arriba.</p>}
        <div className="aln-dos" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          <button type="button" className="rv-btn" onClick={() => setReglas([...reglas, { dias: [0, 1, 2, 3, 4], desde: 9 * 60, hasta: 12 * 60, ajuste: -10 }])}><Plus size={18} aria-hidden /> Bajar unas horas</button>
          <button type="button" className="rv-btn" onClick={() => setReglas([...reglas, { dias: [4, 5], desde: 20 * 60, hasta: 23 * 60, ajuste: 10 }])}><Plus size={18} aria-hidden /> Subir unas horas</button>
        </div>
      </div>
      <BarraGuardar cambiado={cambiado} onDescartar={() => setReglas(negocio.reglasPrecio)} onGuardar={() => onGuardar({ reglasPrecio: reglas })} />
    </PaginaForm>
  )
}
