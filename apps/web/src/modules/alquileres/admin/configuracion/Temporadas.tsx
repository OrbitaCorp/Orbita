// Temporadas y precios: por propiedad, el precio base por noche, el recargo del
// fin de semana, la limpieza y las temporadas con su precio. Abajo, el
// calendario dice qué temporada rige cada día y cuánto vale esa noche, así se
// ve de un vistazo que Carnaval queda adentro de la alta y que diciembre ya
// está en temporada.
import { useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { DIAS_CORTOS, diasEntre, fechaCorta, fechaLarga, grillaMes, mesTxt, moverMes, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { precioNoche, temporadaDe, type TarifaEstadia, type TarifaMensual, type Temporada } from '@/lib/reservas/estadia'
import { BarraGuardar, Campo, Seccion } from '@/design-system/reservas/piezas'
import { HOY, capital, esMensual, palabrasDe, type Propiedad } from '../../datos'
import { alReves, problemaDePrecios } from './tarifas'
import { Frase, Hueco, HuecoNumero, Llaves, Plegable } from './frase'
import { PaginaForm, idNuevo, igual, CampoNumero, type Form } from './comun'

/**
 * El tinte de una temporada en el calendario: un solo color (el acento), más
 * fuerte cuanto más cara que la base; las más baratas que la base van en gris.
 * Es una escala de magnitud, no de identidad: por eso no hay un color por temporada.
 */
function tinteDe(t: Temporada, base: number): string {
  if (t.precioNoche < base) return 'var(--color-surface-alt)'
  const pct = Math.max(16, Math.min(48, 16 + Math.round((t.precioNoche / Math.max(1, base) - 1) * 50)))
  return `color-mix(in srgb, var(--color-primary) ${pct}%, transparent)`
}

/** "$98.000" no entra en una celda de 46 px: "98k", y el precio entero queda en el aria-label. */
const corto = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))

const CSS = `
  .tem-anio { display: flex; align-items: flex-end; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 4px 3px; } .tem-anio::-webkit-scrollbar { display: none; }
  .tem-anio button { appearance: none; flex: 1 0 50px; border: 0; background: none; padding: 4px 2px 6px; border-radius: 12px; font: inherit; font-size: 14px; color: var(--color-body); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; min-height: 160px; text-transform: capitalize; } .tem-anio b { font-size: 14px; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .tem-tramos { display: flex; align-items: flex-end; gap: 1px; width: 100%; } .tem-anio i { flex: 1; border-radius: 4px 4px 2px 2px; background: #9DB6E6; } .tem-anio i[data-t='alta'] { background: #F08A3C; } .tem-anio i[data-t='baja'] { background: #3CC98A; }
  .tem-anio button[aria-pressed='true'] { background: var(--color-bg); color: var(--color-text); font-weight: 700; } .tem-anio button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: -2px; }
  .alc .alc-temp-dia { min-height: 54px; font-family: inherit; font-size: 16px; font-weight: 600; } .alc .alc-temp-dia small { font-size: 12px; font-weight: 500; color: var(--color-body); }
`

export default function Temporadas({ negocio, onGuardar }: Form) {
  const [lista, setLista] = useState<Propiedad[]>(negocio.propiedades)
  const [abierta, setAbierta] = useState(lista[0]?.id ?? '')
  const [mes, setMes] = useState<ISO>(HOY)
  const cambiado = !igual(lista, negocio.propiedades)
  const p = lista.find(x => x.id === abierta)
  const palabras = palabrasDe(negocio)
  const tarifa = (c: Partial<TarifaEstadia>) => p && setLista(lista.map(x => (x.id === abierta ? { ...x, tarifa: { ...x.tarifa, ...c } } : x)))
  const mensual = (c: Partial<TarifaMensual>) => p && p.mensual && setLista(lista.map(x => (x.id === abierta ? { ...x, mensual: { ...x.mensual!, ...c } } : x)))
  const temporada = (id: string, c: Partial<Temporada>) => p && tarifa({ temporadas: p.tarifa.temporadas.map(t => (t.id === id ? { ...t, ...c } : t)) })
  const celdas = grillaMes(partes(mes).anio, partes(mes).mes)
  const [temp, setTemp] = useState<string | null>(null)
  const sumar = (nombre: string, factor: number) => { if (!p) return; const id = idNuevo('t'); tarifa({ temporadas: [...p.tarifa.temporadas, { id, nombre, desde: sumarDias(HOY, 30), hasta: sumarDias(HOY, 90), precioNoche: Math.round((p.tarifa.precioNoche * factor) / 1000) * 1000 }] }); setTemp(id) }
  const hoy = p && !esMensual(p) ? precioNoche(HOY, p.tarifa) : null
  // Los doce meses que vienen, cada uno en cuatro tramos: Carnaval son cuatro noches, no todo febrero. Arriba, el precio que rige más noches. Sin el fin de semana.
  const sinFinde = (dia: ISO) => (p ? temporadaDe(dia, p.tarifa.temporadas)?.precioNoche ?? p.tarifa.precioNoche : 0)
  const anio = p && !esMensual(p) ? Array.from({ length: 12 }, (_, i) => {
    const m = moverMes(HOY, i), largo = diasEntre(m, moverMes(m, 1)), noches = Array.from({ length: largo }, (_, k) => sinFinde(sumarDias(m, k)))
    const masSeguido = (l: number[]) => [...l].sort((x, y) => l.filter(z => z === y).length - l.filter(z => z === x).length)[0]
    return { m, precio: masSeguido(noches), tramos: [0, 1, 2, 3].map(k => masSeguido(noches.slice(Math.round((k * largo) / 4), Math.round(((k + 1) * largo) / 4)))), distintos: [...new Set(noches)] }
  }) : []
  const tope = Math.max(1, ...anio.flatMap(x => x.tramos))
  return (
    <PaginaForm titulo="Temporadas y precios" conclusion={p && esMensual(p) && p.mensual ? `${p.nombre} vale ${pesos(p.mensual.precioMes)} por mes` : p && hoy ? `Esta noche, ${p.nombre} vale ${pesos(hoy.precio)}` : undefined}>
      <style>{CSS}</style>
      <Llaves unidades={lista} valor={abierta} onChange={id => { setAbierta(id); setTemp(null) }} label={capital(palabras.unidad)} />
      {p && esMensual(p) && p.mensual && (
        <div className="rv-card rv-card--pad"><Frase>Cada mes vale <HuecoNumero label="Precio por mes" plata valor={p.mensual.precioMes} onChange={n => mensual({ precioMes: n })} /> y al entrar dejan <HuecoNumero label="Depósito de garantía" plata valor={p.mensual.deposito} onChange={n => mensual({ deposito: n })} dice={p.mensual.deposito ? `${pesos(p.mensual.deposito)} de depósito` : 'nada de depósito'} ayuda="Se registra, no se cobra desde Órbita. 0 si no se pide." /></Frase></div>
      )}
      {p && !esMensual(p) && (
        <div className="rv-pila">
          <div className="rv-card rv-card--pad">
            <Frase>Una noche vale <HuecoNumero label="Precio por noche" plata valor={p.tarifa.precioNoche} onChange={n => tarifa({ precioNoche: n })} />. Los viernes y sábados, <Hueco label="Fin de semana" valor={p.tarifa.finDeSemanaPct} onChange={x => tarifa({ finDeSemanaPct: x })} opciones={[...new Set([0, 10, 15, 20, 30, p.tarifa.finDeSemanaPct])].sort((a, b) => a - b).map(n => ({ id: n, label: n ? `${n}% más` : 'Lo mismo', dice: n ? `${n}% más` : 'lo mismo' }))} />. La limpieza, <HuecoNumero label="Limpieza" plata valor={p.tarifa.limpieza} onChange={n => tarifa({ limpieza: n })} dice={p.tarifa.limpieza ? `${pesos(p.tarifa.limpieza)} por estadía` : 'va sin cargo'} ayuda="Fija, una vez por estadía. 0 si no la cobrás." /></Frase>
          </div>
          <section aria-label="El año"><h2 style={{ marginTop: 6 }}>Los próximos doce meses</h2>
            <div className="tem-anio">{anio.map(x => <button key={x.m} type="button" aria-pressed={mes.slice(0, 7) === x.m.slice(0, 7)} aria-label={`${mesTxt(x.m)}: ${x.distintos.map(pesos).join(', ')}`} onClick={() => setMes(x.m)}><b aria-hidden>{corto(x.precio)}</b><span className="tem-tramos" aria-hidden>{x.tramos.map((t, k) => <i key={k} data-t={t > p.tarifa.precioNoche ? 'alta' : t < p.tarifa.precioNoche ? 'baja' : undefined} style={{ height: `${Math.max(10, (t / tope) * 100)}px` }} />)}</span><span aria-hidden>{mesTxt(x.m).slice(0, 3)}</span></button>)}</div>
          </section>
          <ul className="fra-lista">{p.tarifa.temporadas.map(t => (
            <Plegable key={t.id} abierta={temp === t.id} onAbrir={() => setTemp(temp === t.id ? null : t.id)} cab={<><span><b>{t.nombre || 'Sin nombre'}</b>Del {fechaCorta(t.desde)} al {fechaCorta(t.hasta)}{alReves(t) && <strong style={{ display: 'block', fontSize: 14.5, letterSpacing: 0, color: 'var(--chip-error-fg)' }}>Termina antes de empezar</strong>}</span><strong>{pesos(t.precioNoche)}</strong></>}>
              <Campo label="Nombre" value={t.nombre} onChange={x => temporada(t.id, { nombre: x })} />
              <div className="rv-dos">
                <Campo label="Desde" type="date" value={t.desde} onChange={x => x && temporada(t.id, { desde: x })} />
                <Campo label="Hasta" type="date" value={t.hasta} min={t.desde} error={alReves(t) ? 'Termina antes de empezar.' : undefined} onChange={x => x && temporada(t.id, { hasta: x })} />
              </div>
              <CampoNumero label="Cuánto vale la noche" valor={t.precioNoche} plata onValor={n => temporada(t.id, { precioNoche: n })} />
              <button type="button" className="rv-btn fra-sacar" onClick={() => tarifa({ temporadas: p.tarifa.temporadas.filter(y => y.id !== t.id) })}><Trash2 size={17} aria-hidden /> Sacar {t.nombre || 'esta temporada'}</button>
            </Plegable>))}</ul>
          {p.tarifa.temporadas.length > 1 && <p className="res-sub" style={{ margin: 0 }}>Si dos se pisan, vale la más corta.</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            <button type="button" className="rv-btn" onClick={() => sumar('Temporada alta', 1.4)}><Plus size={18} aria-hidden /> Época cara</button>
            <button type="button" className="rv-btn" onClick={() => sumar('Temporada baja', 0.8)}><Plus size={18} aria-hidden /> Época barata</button>
          </div>
          <Seccion titulo="Noche por noche">
            <div className="rv-cal-cab">
              <button type="button" className="rv-btn rv-btn--icono rv-btn--sm" onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior"><ChevronLeft size={16} /></button>
              <span className="rv-cal-mes" aria-live="polite">{mesTxt(mes)}</span>
              <button type="button" className="rv-btn rv-btn--icono rv-btn--sm" onClick={() => setMes(moverMes(mes, 1))} aria-label="Mes siguiente"><ChevronRight size={16} /></button>
            </div>
            <div className="rv-cal-dias" aria-hidden>{DIAS_CORTOS.map(d => <span key={d}>{d}</span>)}</div>
            <div className="alc-temp-dias" role="list" aria-label={`Precio por noche en ${mesTxt(mes)}`}>
              {celdas.map(c => {
                const n = precioNoche(c.fecha, p.tarifa)
                const t = temporadaDe(c.fecha, p.tarifa.temporadas)
                return (
                  <div key={c.fecha} role="listitem" className="alc-temp-dia" data-fuera={!c.delMes} data-hoy={c.fecha === HOY}
                    style={{ ['--alc-tinte' as string]: t ? tinteDe(t, p.tarifa.precioNoche) : 'transparent' } as CSSProperties}
                    aria-label={`${fechaLarga(c.fecha)}: ${pesos(n.precio)}${t ? `, ${t.nombre}` : ''}${n.finDeSemana ? ', fin de semana' : ''}`}>
                    <span>{partes(c.fecha).dia}</span><small aria-hidden>{corto(n.precio)}</small>
                  </div>
                )
              })}
            </div>
            <div className="alc-leyenda" aria-hidden>
              <span><i style={{ background: 'transparent' }} />Base {pesos(p.tarifa.precioNoche)}</span>
              {p.tarifa.temporadas.map(t => <span key={t.id}><i style={{ background: tinteDe(t, p.tarifa.precioNoche) }} />{t.nombre} {pesos(t.precioNoche)}</span>)}
              {p.tarifa.finDeSemanaPct > 0 && <span>Viernes y sábados +{p.tarifa.finDeSemanaPct}%</span>}
            </div>
          </Seccion>
        </div>
      )}
      <BarraGuardar cambiado={cambiado} motivo={problemaDePrecios(lista)} onDescartar={() => { setLista(negocio.propiedades); setAbierta(negocio.propiedades[0]?.id ?? '') }} onGuardar={() => onGuardar({ propiedades: lista })} />
    </PaginaForm>
  )
}
