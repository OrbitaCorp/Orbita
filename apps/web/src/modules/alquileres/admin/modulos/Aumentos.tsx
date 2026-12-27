// Aumentos: a quién le toca, cuánto pasa a pagar y desde qué mes. El número lo
// escribe el dueño; acá se hace la cuenta y se ve antes de aplicar. Un aumento
// es un precio más en el contrato (`precios`): lo que ya se cobró no se toca.
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, Nota, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta } from '../../datos'
import { deTipo, precioDelMes } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import type { PropsModulo } from './comunes'
import { BotonWhatsApp, CSS_CONTRATOS } from './contratoPiezas'
import {
  conAumento, conPorcentaje, historialDePrecios, leToca, leerPorcentaje, mensajeAumento, mesDe, motivoDeNoAumentar, moverPeriodo, periodoTxt, porcentajeTxt, sePuedeQuitar, sinUltimoPrecio, variacion, type Contrato,
} from './contratoCuentas'

interface Aplicado { id: string; desde: string; antes: number; despues: number }

export default function Aumentos({ negocio, modulo, registros, cambiar }: PropsModulo) {
  const actual = mesDe(HOY)
  const contratos = deTipo(registros, 'contrato')
  const vigentes = contratos.filter(c => c.estado === 'vigente')
  const [desde, setDesde] = useState(actual)
  const [modo, setModo] = useState<'pct' | 'precio'>('pct')
  const [pct, setPct] = useState('')
  const [precio, setPrecio] = useState(0)
  // Lo que se marcó o desmarcó a mano; el resto, a quien le toca para ese mes.
  const [marcas, setMarcas] = useState<Record<string, boolean>>({})
  const [aplicados, setAplicados] = useState<Aplicado[]>([])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const lugarDe = (c: Contrato) => negocio.propiedades.find(p => p.id === c.recursoId)?.nombre ?? 'un lugar que ya no está'
  const numero = leerPorcentaje(pct)
  const filas = vigentes.map(c => {
    const toca = leToca(c)
    const motivo = motivoDeNoAumentar(c.datos, desde)
    const antes = precioDelMes(c.datos, desde)
    const despues = modo === 'precio' ? precio : numero === null ? 0 : conPorcentaje(antes, numero)
    return { c, toca, motivo, antes, despues, marcado: !motivo && (marcas[c.id] ?? (!!toca && toca <= desde)) }
  }).sort((a, b) => (a.toca ?? '9999').localeCompare(b.toca ?? '9999') || lugarDe(a.c).localeCompare(lugarDe(b.c), 'es', { numeric: true }))
  const limite = moverPeriodo(actual, 2)
  const grupos = [
    { titulo: 'Les toca este mes', lista: filas.filter(f => f.toca && f.toca <= actual) },
    ...[1, 2].map(n => moverPeriodo(actual, n)).map(m => ({ titulo: `Les toca en ${periodoTxt(m)}`, lista: filas.filter(f => f.toca === m) })),
    { titulo: 'Más adelante o sin aumento pactado', lista: filas.filter(f => !f.toca || f.toca > limite) },
  ].filter(g => g.lista.length)
  const elegidos = filas.filter(f => f.marcado)
  const posibles = filas.filter(f => !f.motivo)
  const listo = modo === 'precio' ? precio > 0 : numero !== null && numero !== 0
  const historial = contratos.flatMap(c => historialDePrecios(c.datos).map(x => ({ c, x }))).sort((a, b) => b.x.desde.localeCompare(a.x.desde))

  const aplicar = async () => {
    if (guardando) return
    const problema = !elegidos.length ? 'Marcá al menos un contrato.' : !listo ? (modo === 'precio' ? 'Escribí el precio nuevo.' : 'Escribí el porcentaje. Por ejemplo: 8,14.')
      : elegidos.some(f => f.despues <= 0) ? 'Con ese número el precio queda en cero.' : elegidos.every(f => f.despues === f.antes) ? 'Con ese número el precio no cambia.' : null
    if (problema) { setError(problema); return }
    setError(''); setGuardando(true)
    const hechos: Aplicado[] = []
    const fallas: string[] = []
    // De a uno y esperando. El que quedó ya no se puede repetir: tiene un precio desde ese mes.
    for (const f of elegidos.filter(x => x.despues !== x.antes)) {
      const motivo = await cambiar(f.c, { datos: conAumento(f.c.datos, desde, f.despues) })
      if (motivo === null) hechos.push({ id: f.c.id, desde, antes: f.antes, despues: f.despues })
      else fallas.push(`${f.c.datos.inquilino}: ${motivo}`)
    }
    setAplicados(a => [...hechos, ...a.filter(x => !hechos.some(h => h.id === x.id))])
    setGuardando(false)
    if (fallas.length) setError(`${hechos.length ? `Quedaron ${hechos.length} y faltan ${fallas.length}.` : 'No se aplicó.'} ${fallas.join(' ')}`)
    else { setPct(''); setPrecio(0); setMarcas({}) }
  }
  const quitar = async (c: Contrato) => {
    if (guardando) return
    setError(''); setGuardando(true)
    const motivo = await cambiar(c, { datos: sinUltimoPrecio(c.datos) }, 'Aumento quitado')
    setGuardando(false)
    if (motivo === null) setAplicados(a => a.filter(x => x.id !== c.id))
    else setError(motivo)
  }

  return (
    <div className="rv-pagina">
      <style>{CSS_CONTRATOS}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} />
      {vigentes.length === 0 ? <Vacio titulo="Todavía no hay contratos vigentes" texto="Cuando cargues uno, acá vas a ver a quién le toca aumento y cuándo." /> : (
        <div className="rv-pila">
          <section className="rv-card rv-card--pad">
            <div className="rv-pila">
              <div><Segmentado label="Cómo lo escribís" valor={modo} onChange={setModo} opciones={[{ id: 'pct', label: 'Porcentaje' }, { id: 'precio', label: 'Precio nuevo' }]} /></div>
              <div className="rv-dos">
                {modo === 'pct' ? <Campo label="Cuánto aumenta (%)" value={pct} onChange={setPct} inputMode="decimal" placeholder="8,14" maxLength={12} error={pct.trim() && numero === null ? 'Escribí solo el número. Por ejemplo: 8,14.' : undefined} />
                  : <CampoNumero label="Precio nuevo por mes" plata valor={precio} onValor={setPrecio} ayuda="El mismo para todos los que marques." />}
                <Selector label="Desde" valor={desde} onChange={v => { setDesde(v); setMarcas({}) }} opciones={Array.from({ length: 7 }, (_, i) => moverPeriodo(actual, i)).map(p => ({ id: p, label: capital(periodoTxt(p)) }))} />
              </div>
              <Nota>Órbita no trae el índice sola. Miralo en la fuente oficial (el IPC, en el INDEC; el ICL, en el Banco Central) y escribí acá el número que corresponda.</Nota>
            </div>
          </section>

          <section className="rv-card" style={{ padding: '4px 16px 16px' }}>
            {grupos.map(g => (
              <div key={g.titulo}>
                <h2 className="rv-h3" style={{ padding: '14px 0 2px' }}>{g.titulo}</h2>
                <div className="rv-lista">
                  {g.lista.map(f => (
                    <div key={f.c.id} className="alct-fila">
                      <label className="alct-check alct-cuerpo" style={f.motivo ? { cursor: 'not-allowed' } : undefined}>
                        <input type="checkbox" checked={f.marcado} disabled={!!f.motivo || guardando} onChange={e => setMarcas(m => ({ ...m, [f.c.id]: e.target.checked }))} />
                        <span style={{ minWidth: 0 }}>
                          <span className="alct-titulo">{f.c.datos.inquilino} {f.toca && f.toca < actual && <Chip tono="aviso">Le tocaba en {periodoTxt(f.toca)}</Chip>}</span>
                          <span className="alct-sub" style={{ display: 'block' }}>{capital(lugarDe(f.c))} · {f.c.datos.cadaMeses > 0 ? `cada ${f.c.datos.cadaMeses === 1 ? 'mes' : `${f.c.datos.cadaMeses} meses`}, ${f.c.datos.indice || 'a convenir'}` : 'no quedó pactado'}{f.toca && f.toca > limite ? ` · le toca en ${periodoTxt(f.toca)}` : ''}{f.motivo ? `. ${f.motivo}` : ''}</span>
                        </span>
                      </label>
                      <span className="alct-monto">{pesos(f.antes)}{f.marcado && listo && f.despues > 0 && <> <span aria-hidden>→</span><span className="rv-sr"> pasa a </span> {pesos(f.despues)}</>}</span>
                      {f.marcado && listo && f.despues > 0 && <Chip tono={f.despues >= f.antes ? 'primario' : 'gris'}>{porcentajeTxt(variacion(f.antes, f.despues))}</Chip>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="rv-entre" style={{ borderTop: '1px solid var(--color-border)', paddingTop: 14, marginTop: 6 }}>
              {posibles.length > 1 ? <button type="button" className="rv-btn rv-btn--sm" disabled={guardando} onClick={() => setMarcas(Object.fromEntries(posibles.map(f => [f.c.id, elegidos.length < posibles.length])))}>{elegidos.length < posibles.length ? 'Marcar todos' : 'Desmarcar todos'}</button> : <span />}
              <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} aria-busy={guardando} onClick={() => void aplicar()}>{guardando ? 'Guardando…' : elegidos.length ? `Aplicar a ${cuenta(elegidos.length, 'contrato', 'contratos')} desde ${periodoTxt(desde)}` : 'Aplicar'}</button>
            </div>
            {error && <p className="rv-error" role="alert" style={{ margin: '10px 0 0' }}>{error}</p>}
            <p className="ala-pie-nota">Cambia el alquiler. Las expensas se cambian en la ficha del contrato. Los meses que ya cobraste quedan como están.</p>
          </section>

          {aplicados.length > 0 && (
            <section className="rv-card rv-card--pad" aria-live="polite">
              <h2 className="rv-h2">Listo. Ahora avisales</h2>
              <p className="rv-ayuda" style={{ margin: '3px 0 0' }}>WhatsApp abre el mensaje escrito. No se manda solo.</p>
              <div className="rv-lista">
                {aplicados.map(x => {
                  const c = contratos.find(y => y.id === x.id)
                  return c && (
                    <div key={x.id} className="alct-fila">
                      <div className="alct-cuerpo"><span className="alct-titulo">{c.datos.inquilino}</span><p className="alct-sub">{pesos(x.antes)} → {pesos(x.despues)} desde {periodoTxt(x.desde)}</p></div>
                      <div className="alct-acciones"><BotonWhatsApp telefono={c.datos.telefono} quien={c.datos.inquilino} texto={mensajeAumento(negocio, c.datos, lugarDe(c), x)}>Avisar por WhatsApp</BotonWhatsApp></div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2">Historial</h2>
            {historial.length === 0 ? <p className="rv-ayuda" style={{ margin: '6px 0 0' }}>Todavía no cambiaste ningún precio.</p> : (
              <div className="rv-lista">
                {historial.map(({ c, x }) => (
                  <div key={`${c.id}:${x.desde}`} className="alct-fila">
                    <div className="alct-cuerpo"><span className="alct-titulo">{c.datos.inquilino} <Chip tono="gris">{porcentajeTxt(variacion(x.antes, x.despues))}</Chip></span><p className="alct-sub">{capital(lugarDe(c))} · desde {periodoTxt(x.desde)}: {pesos(x.antes)} → {pesos(x.despues)}</p></div>
                    {c.estado === 'vigente' && sePuedeQuitar(c.datos, x) && <div className="alct-acciones">
                      <BotonWhatsApp telefono={c.datos.telefono} quien={c.datos.inquilino} texto={mensajeAumento(negocio, c.datos, lugarDe(c), x)} />
                      <BotonConfirmar pregunta={`¿Volver a ${pesos(x.antes)}?`} onConfirmar={() => void quitar(c)}><Trash2 size={14} aria-hidden /> Quitar</BotonConfirmar>
                    </div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
