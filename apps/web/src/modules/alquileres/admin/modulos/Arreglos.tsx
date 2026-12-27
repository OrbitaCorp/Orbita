// Arreglos: lo que se rompió, dónde, quién lo arregla y cuánto salió. Al
// resolver uno con costo se puede anotar también en Gastos: primero el gasto y
// después la marca de resuelto, y nunca dos veces el mismo.
import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { diasEntre, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Area, Campo, Chip, Encabezado, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, palabrasDe, unidadesDe, type NegocioAlquiler } from '../../datos'
import { modulosPrendidos } from '../../datos/modulos'
import { deTipo, type NuevoRegistro, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import type { PropsModulo } from './comunes'
import { conceptoDeArreglo, fechaTxt, gastoDeArreglo } from './contratoCuentas'
import { CSS_CONTRATOS, Ventana } from './contratoPiezas'

type Arreglo = Registro<'arreglo'>
type Estado = Arreglo['estado']
const ESTADO: Record<Estado, { label: string; plural: string; vacio: string; tono: 'aviso' | 'primario' | 'ok' }> = {
  pendiente: { label: 'Pendiente', plural: 'Pendientes', vacio: 'No hay nada pendiente', tono: 'aviso' },
  encurso: { label: 'En curso', plural: 'En curso', vacio: 'No hay nada en curso', tono: 'primario' },
  resuelto: { label: 'Resuelto', plural: 'Resueltos', vacio: 'Todavía no resolviste ninguno', tono: 'ok' },
}
/** El gasto de un arreglo, con la fecha en que se resolvió. */
export const gastoNuevo = (a: Arreglo, costo: number, fecha: ISO): NuevoRegistro => ({ tipo: 'gasto', recursoId: a.recursoId, fecha, datos: { concepto: conceptoDeArreglo(a.datos.titulo), categoria: 'Mantenimiento', monto: costo, arregloId: a.id } })

export default function Arreglos({ negocio, modulo, registros, crear, cambiar, borrar }: PropsModulo) {
  const arreglos = deTipo(registros, 'arreglo')
  const gastos = deTipo(registros, 'gasto')
  const conGastos = modulosPrendidos(negocio).some(m => m.id === 'gastos')
  const de = (e: Estado) => arreglos.filter(a => a.estado === e)
  const [estado, setEstado] = useState<Estado>(() => (['pendiente', 'encurso'] as const).find(e => deTipo(registros, 'arreglo').some(a => a.estado === e)) ?? 'pendiente')
  const [abierta, setAbierta] = useState<{ que: 'editar'; id?: string } | { que: 'resolver'; id: string } | null>(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Pendientes y en curso: el más viejo primero. Resueltos: el último primero.
  const lista = de(estado).sort((a, b) => (estado === 'resuelto' ? (b.datos.resueltoEl ?? '').localeCompare(a.datos.resueltoEl ?? '') : (a.fecha ?? '').localeCompare(b.fecha ?? '')))
  const elegido = abierta?.id ? arreglos.find(a => a.id === abierta.id) : undefined
  const lugarDe = (a: Arreglo) => unidadesDe(negocio).find(u => u.id === a.recursoId)?.nombre ?? 'General'

  const hacer = async (accion: () => Promise<string | null>) => {
    if (guardando) return
    setError(''); setGuardando(true)
    const motivo = await accion()
    setGuardando(false)
    if (motivo !== null) setError(motivo)
  }
  const pasar = (a: Arreglo, a_: Exclude<Estado, 'resuelto'>) => void hacer(() => {
    const datos = { ...a.datos }
    delete datos.resueltoEl
    return cambiar(a, { estado: a_, datos }, a_ === 'encurso' ? 'Quedó en curso' : 'Volvió a pendiente')
  })

  return (
    <div className="rv-pagina">
      <style>{CSS_CONTRATOS}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierta({ que: 'editar' })}><Plus size={15} aria-hidden /> Anotar arreglo</button>} />
      <div style={{ marginBottom: 14 }}><Segmentado label="Estado" valor={estado} onChange={setEstado} opciones={(Object.keys(ESTADO) as Estado[]).map(e => ({ id: e, label: `${ESTADO[e].plural} (${de(e).length})` }))} /></div>
      {error && <p className="rv-error" role="alert" style={{ margin: '0 0 12px' }}>{error}</p>}
      {lista.length === 0 ? <Vacio titulo={ESTADO[estado].vacio} texto={arreglos.length === 0 ? 'Cuando te avisen que algo se rompió, anotalo acá para que no se pierda en WhatsApp.' : undefined} /> : (
        <section className="rv-card" style={{ padding: '4px 16px' }}>
          <div className="rv-lista">
            {lista.map(a => {
              const dias = a.fecha ? diasEntre(a.fecha, HOY) : 0
              const gasto = gastoDeArreglo(gastos, a)
              const costo = a.datos.costo ?? 0
              return (
                <div key={a.id} className="alct-fila">
                  <div className="alct-cuerpo">
                    <span className="alct-titulo">{a.datos.titulo} <Chip tono={ESTADO[a.estado].tono}>{ESTADO[a.estado].label}</Chip></span>
                    <p className="alct-sub">{[lugarDe(a), a.estado === 'resuelto' ? a.datos.resueltoEl && `resuelto el ${fechaTxt(a.datos.resueltoEl)}` : a.fecha && (dias > 0 ? `hace ${cuenta(dias, 'día', 'días')}` : 'hoy'), a.datos.quien && `lo arregla ${a.datos.quien}`, costo > 0 && pesos(costo), conGastos && gasto && 'anotado en Gastos'].filter(Boolean).join(' · ')}</p>
                    {a.datos.detalle && <p className="alct-sub" style={{ whiteSpace: 'pre-wrap' }}>{a.datos.detalle}</p>}
                  </div>
                  <div className="alct-acciones">
                    {a.estado === 'pendiente' && <button type="button" className="rv-btn rv-btn--sm" disabled={guardando} onClick={() => pasar(a, 'encurso')}>Empezar</button>}
                    {a.estado === 'encurso' && <button type="button" className="rv-btn rv-btn--sm" disabled={guardando} onClick={() => pasar(a, 'pendiente')}>Volver a pendiente</button>}
                    {a.estado !== 'resuelto' ? <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" disabled={guardando} onClick={() => setAbierta({ que: 'resolver', id: a.id })}>Resolver</button>
                      : <>
                        {conGastos && costo > 0 && !gasto && <button type="button" className="rv-btn rv-btn--sm" disabled={guardando} onClick={() => void hacer(() => crear(gastoNuevo(a, costo, a.datos.resueltoEl ?? HOY), 'Anotado en Gastos'))}>Anotar en Gastos</button>}
                        <button type="button" className="rv-btn rv-btn--sm" disabled={guardando} onClick={() => pasar(a, 'encurso')}>Reabrir</button>
                      </>}
                    <button type="button" className="rv-btn rv-btn--sm rv-btn--icono" onClick={() => setAbierta({ que: 'editar', id: a.id })} aria-label={`Editar ${a.datos.titulo}`}><Pencil size={15} /></button>
                    <BotonConfirmar pregunta={gasto ? '¿Borrar? El gasto queda en Gastos.' : '¿Borrar este arreglo?'} si="Sí, borrar" onConfirmar={() => void hacer(() => borrar(a, 'Arreglo borrado'))}><Trash2 size={14} aria-hidden /> Borrar</BotonConfirmar>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
      {abierta?.que === 'editar' && <Editar negocio={negocio} arreglo={elegido} enGastos={elegido && gastoDeArreglo(gastos, elegido)} onCerrar={() => setAbierta(null)} onGuardar={(n, a) => (a ? cambiar(a, { fecha: n.fecha, datos: n.datos }, 'Arreglo guardado') : crear(n, 'Arreglo anotado'))} />}
      {abierta?.que === 'resolver' && elegido && <Resolver arreglo={elegido} lugar={lugarDe(elegido)} conGastos={conGastos} gasto={gastoDeArreglo(gastos, elegido)} crear={crear} cambiar={cambiar} onCerrar={() => setAbierta(null)} />}
    </div>
  )
}

function Editar({ negocio, arreglo: a, enGastos, onCerrar, onGuardar }: { negocio: NegocioAlquiler; arreglo?: Arreglo; enGastos?: Registro<'gasto'>; onCerrar: () => void; onGuardar: (n: Extract<NuevoRegistro, { tipo: 'arreglo' }>, a?: Arreglo) => Promise<string | null> }) {
  const unidades = unidadesDe(negocio)
  const [titulo, setTitulo] = useState(a?.datos.titulo ?? '')
  const [detalle, setDetalle] = useState(a?.datos.detalle ?? '')
  const [recursoId, setRecursoId] = useState(a?.recursoId ?? (unidades.length === 1 ? unidades[0].id : ''))
  const [quien, setQuien] = useState(a?.datos.quien ?? '')
  const [costo, setCosto] = useState(a?.datos.costo ?? 0)
  const [fecha, setFecha] = useState<string>(a?.fecha ?? HOY)
  const resuelto = a?.datos.resueltoEl
  return (
    <Ventana titulo={a ? 'Editar arreglo' : 'Anotar arreglo'} boton="Guardar" onCerrar={onCerrar}
      bloqueado={!titulo.trim() ? 'Escribí qué pasa.' : !fecha || fecha > HOY ? 'Revisá qué día te avisaron.' : resuelto && fecha > resuelto ? `Lo resolviste el ${fechaTxt(resuelto)}: te tuvieron que avisar antes.` : null}
      onGuardar={() => onGuardar({ tipo: 'arreglo', estado: 'pendiente', recursoId: recursoId || undefined, fecha, datos: { ...a?.datos, titulo: titulo.trim(), detalle: detalle.trim() || undefined, quien: quien.trim() || undefined, costo: costo || undefined } }, a)}>
      {/* Si el gasto no dice de qué arreglo es, el título es lo que los une: no se cambia. */}
      <Campo label="Qué pasa" value={titulo} onChange={setTitulo} maxLength={120} placeholder="Pierde el calefón" readOnly={!!enGastos && !enGastos.datos.arregloId} ayuda={enGastos ? `Ya está anotado en Gastos por ${pesos(enGastos.datos.monto)}. Si cambió el costo, corregilo también ahí.` : undefined} />
      <Area label="Detalle (si querés)" value={detalle} onChange={setDetalle} maxLength={1000} />
      <div className="rv-dos">
        {/* Dónde es no se cambia después: la API no mueve un registro de lugar. */}
        {a ? <Campo label={capital(palabrasDe(negocio).unidad)} value={unidades.find(u => u.id === a.recursoId)?.nombre ?? 'General'} onChange={() => {}} readOnly />
          : <Selector label={capital(palabrasDe(negocio).unidad)} valor={recursoId} onChange={setRecursoId} opciones={[{ id: '', label: 'General, de todo el lugar' }, ...unidades.map(u => ({ id: u.id, label: u.nombre }))]} />}
        <Campo label="Qué día te avisaron" type="date" value={fecha} max={HOY} onChange={setFecha} />
        <Campo label="Quién lo arregla (si querés)" value={quien} onChange={setQuien} maxLength={120} placeholder="Gasista Sosa" />
        <CampoNumero label="Costo" plata valor={costo} onValor={setCosto} ayuda="Si todavía no lo sabés, dejalo en 0." />
      </div>
    </Ventana>
  )
}

function Resolver({ arreglo: a, lugar, conGastos, gasto, crear, cambiar, onCerrar }: { arreglo: Arreglo; lugar: string; conGastos: boolean; gasto?: Registro<'gasto'>; onCerrar: () => void } & Pick<PropsModulo, 'crear' | 'cambiar'>) {
  const [costo, setCosto] = useState(a.datos.costo ?? 0)
  const [fecha, setFecha] = useState<string>(HOY)
  const [anotar, setAnotar] = useState(true)
  // Si el gasto quedó y falló la marca, reintentar no lo anota otra vez.
  const [gastoHecho, setGastoHecho] = useState(false)
  const yaEsta = gastoHecho || !!gasto
  const guardar = async () => {
    const conGasto = conGastos && anotar && costo > 0 && !yaEsta
    if (conGasto) {
      const motivo = await crear(gastoNuevo(a, costo, fecha))
      if (motivo !== null) return `No se anotó el gasto: ${motivo}`
      setGastoHecho(true)
    }
    const motivo = await cambiar(a, { estado: 'resuelto', datos: { ...a.datos, costo: costo || undefined, resueltoEl: fecha } }, conGasto ? 'Resuelto y anotado en Gastos' : 'Arreglo resuelto')
    return motivo !== null && (conGasto || gastoHecho) ? `El gasto ya quedó anotado. Falta marcarlo como resuelto: ${motivo}` : motivo
  }
  return (
    <Ventana titulo="Resolver" bajada={`${a.datos.titulo} · ${lugar}`} boton="Quedó resuelto" ancho={480} onCerrar={onCerrar} onGuardar={guardar}
      bloqueado={!fecha || fecha > HOY || (a.fecha && fecha < a.fecha) ? 'Revisá qué día se resolvió: no puede ser antes de que te avisaran ni después de hoy.' : null}>
      <div className="rv-dos">
        <CampoNumero label="Cuánto salió" plata valor={costo} onValor={setCosto} ayuda="Si no te costó nada, dejalo en 0." />
        <Campo label="Qué día se resolvió" type="date" value={fecha} min={a.fecha} max={HOY} onChange={setFecha} />
      </div>
      {conGastos && costo > 0 && (yaEsta ? <p className="rv-ayuda" style={{ margin: 0 }}>Ya está anotado en Gastos{gasto ? ` por ${pesos(gasto.datos.monto)}. Si el costo cambió, corregilo ahí` : ''}. No se anota otra vez.</p>
        : <label className="alct-check"><input type="checkbox" checked={anotar} onChange={e => setAnotar(e.target.checked)} /> Anotar {pesos(costo)} también en Gastos</label>)}
    </Ventana>
  )
}
