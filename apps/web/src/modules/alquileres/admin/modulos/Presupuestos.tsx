// De la consulta al sí: qué se ofreció, a cuánto y hasta cuándo vale. Aceptar
// un presupuesto no crea la reserva: la fecha se toma recién en el calendario.
import { useState } from 'react'
import { useRouter } from 'next/router'
import { ArrowRight, Calculator, CalendarPlus, Clock, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { fechaCorta, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Area, Campo, Chip, Encabezado, Kpi, Modal, Nota, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, palabrasDe, unidadPorId, unidadesDe } from '../../datos'
import { deTipo, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { idCorto, type PropsModulo } from './comunes'
import { BotonCopiar, BotonWhatsApp, CSS_HOJA, Ventana, imprimir } from './hojaComun'
import { esDeEmpresas, estaVencido, mensajePresupuesto, motivoDePasar, motivoDelPresupuesto, preciosDelNegocio, presupuestoParaImprimir, totalPresupuesto, type DatosPresupuesto, type EstadoPresupuesto, type ItemPresupuesto } from './presupuestoCuentas'

const ESTADOS: { id: EstadoPresupuesto; label: string; plural: string; tono: 'gris' | 'primario' | 'ok' | 'error'; vacio: string }[] = [
  { id: 'consulta', label: 'Consulta', plural: 'Consultas', tono: 'gris', vacio: 'Sin consultas por responder' },
  { id: 'enviado', label: 'Enviado', plural: 'Enviados', tono: 'primario', vacio: 'Ninguno esperando respuesta' },
  { id: 'aceptado', label: 'Aceptado', plural: 'Aceptados', tono: 'ok', vacio: 'Todavía ninguno aceptado' },
  { id: 'perdido', label: 'Perdido', plural: 'Perdidos', tono: 'error', vacio: 'Ninguno perdido' },
]
/** A qué se puede pasar desde cada estado, y cómo se dice. El primero es el paso de siempre. */
const PASOS: Record<EstadoPresupuesto, { a: EstadoPresupuesto; label: string }[]> = {
  consulta: [{ a: 'enviado', label: 'Ya lo mandé' }, { a: 'aceptado', label: 'Lo aceptó' }, { a: 'perdido', label: 'No sale' }],
  enviado: [{ a: 'aceptado', label: 'Lo aceptó' }, { a: 'perdido', label: 'No sale' }, { a: 'consulta', label: 'Volver a consulta' }],
  aceptado: [{ a: 'enviado', label: 'Volver a enviado' }, { a: 'perdido', label: 'Se cayó' }],
  perdido: [{ a: 'enviado', label: 'Volver a enviado' }, { a: 'consulta', label: 'Volver a consulta' }],
}

function Editor({ p, pres, onCerrar }: { p: PropsModulo; pres?: Registro<'presupuesto'>; onCerrar: () => void }) {
  const n = p.negocio
  const palabras = palabrasDe(n)
  const unidades = unidadesDe(n)
  const [d, setD] = useState<DatosPresupuesto>(() => pres?.datos ?? { clienteNombre: '', telefono: '', evento: '', items: [], vence: sumarDias(HOY, 7) })
  const [fecha, setFecha] = useState<ISO>(pres?.fecha ?? '')
  const [unidadId, setUnidadId] = useState(pres?.recursoId ?? '')
  const set = (c: Partial<DatosPresupuesto>) => setD(x => ({ ...x, ...c }))
  const tocar = (id: string, c: Partial<ItemPresupuesto>) => setD(x => ({ ...x, items: x.items.map(i => (i.id === id ? { ...i, ...c } : i)) }))
  const agregar = (concepto: string, precio: number) => setD(x => ({ ...x, items: [...x.items, { id: idCorto(), concepto, cantidad: 1, precio }] }))
  const precios = preciosDelNegocio(n, unidadId || undefined)
  const empresas = esDeEmpresas(n.rubro)
  const ese = fecha ? p.reservas.filter(r => r.estado !== 'cancelada' && (r.entrada && r.salida ? r.entrada <= fecha && fecha < r.salida : r.fecha === fecha) && (!unidadId || r.unidadId === unidadId)).length : 0
  const guardar = () => {
    const { empresa, cuit, invitados, vence, notas, ...resto } = d
    const datos: DatosPresupuesto = {
      ...resto, clienteNombre: d.clienteNombre.trim(), telefono: d.telefono.trim(), evento: d.evento.trim(), items: d.items.map(i => ({ ...i, concepto: i.concepto.trim() })),
      ...(empresa?.trim() ? { empresa: empresa.trim() } : {}), ...(cuit?.trim() ? { cuit: cuit.trim() } : {}), ...(invitados ? { invitados } : {}), ...(vence ? { vence } : {}), ...(notas?.trim() ? { notas: notas.trim() } : {}),
    }
    return pres
      ? p.cambiar(pres, { datos, ...(fecha && fecha !== pres.fecha ? { fecha } : {}) }, 'Presupuesto guardado')
      : p.crear({ tipo: 'presupuesto', estado: 'consulta', datos, ...(fecha ? { fecha } : {}), ...(unidadId ? { recursoId: unidadId } : {}) }, 'Presupuesto cargado')
  }
  return (
    <Ventana titulo={pres ? 'Cambiar el presupuesto' : 'Nuevo presupuesto'} ancho={680} boton="Guardar" onCerrar={onCerrar} onGuardar={guardar} resumen={<>Total <b className="rv-num">{pesos(totalPresupuesto(d.items))}</b></>}
      bloqueado={motivoDelPresupuesto(d, n.rubro) ?? (pres?.fecha && !fecha ? 'Poné el día. Si cambió, escribí el nuevo.' : null)}>
      <div className="rv-dos">
        <Campo label={empresas ? 'Contacto' : 'Quién lo pide'} value={d.clienteNombre} maxLength={80} onChange={v => set({ clienteNombre: v })} />
        <Campo label="WhatsApp" type="tel" inputMode="tel" value={d.telefono} maxLength={40} onChange={v => set({ telefono: v })} />
      </div>
      {(empresas || d.empresa || d.cuit) && <div className="rv-dos">
        <Campo label="Empresa" value={d.empresa ?? ''} maxLength={100} onChange={v => set({ empresa: v })} />
        <Campo label="CUIT" inputMode="numeric" value={d.cuit ?? ''} maxLength={13} placeholder="30-12345678-9" onChange={v => set({ cuit: v })} />
      </div>}
      <div className="rv-dos">
        <Campo label="Para qué es" value={d.evento} maxLength={100} placeholder={empresas ? 'Capacitación' : n.rubro === 'estudio' ? 'Fotos de producto' : 'Cumpleaños de 15'} onChange={v => set({ evento: v })} />
        <CampoNumero label="Cuántas personas" valor={d.invitados ?? 0} onValor={v => set({ invitados: v || undefined })} />
      </div>
      <div className="rv-dos">
        <Campo label="Qué día" type="date" value={fecha} onChange={setFecha} ayuda={pres?.fecha ? undefined : 'Si ya lo saben.'} />
        <Campo label="Vale hasta" type="date" value={d.vence ?? ''} onChange={v => set({ vence: v })} />
      </div>
      {unidades.length > 1 && (pres
        ? pres.recursoId && <p className="rv-ayuda" style={{ margin: 0 }}>{capital(palabras.unidad)}: {unidadPorId(n, pres.recursoId)?.nombre}.</p>
        : <Selector label={capital(palabras.unidad)} valor={unidadId} onChange={setUnidadId} opciones={[{ id: '', label: 'Todavía no se sabe' }, ...unidades.map(u => ({ id: u.id, label: u.nombre }))]} />)}
      {ese > 0 && <Nota tono="aviso"><span>Ese día ya hay {cuenta(ese, 'reserva', 'reservas')}{unidadId ? ` en ${unidadPorId(n, unidadId)?.nombre}` : ''}. Mirá el calendario antes de prometerlo.</span></Nota>}
      <h3 className="rv-h3">Qué incluye</h3>
      {d.items.map((i, k) => (
        <div key={i.id} className="alm-renglon alm-renglon--item" role="group" aria-label={`Renglón ${k + 1}`}>
          <Campo label="Detalle" value={i.concepto} maxLength={120} onChange={v => tocar(i.id, { concepto: v })} />
          <CampoNumero label="Cantidad" min={1} valor={i.cantidad} onValor={v => tocar(i.id, { cantidad: v })} />
          <CampoNumero label="Precio" plata valor={i.precio} onValor={v => tocar(i.id, { precio: v })} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => set({ items: d.items.filter(x => x.id !== i.id) })} aria-label={`Sacar ${i.concepto || `el renglón ${k + 1}`}`}><Trash2 size={16} aria-hidden /></button>
        </div>
      ))}
      {precios.length > 0 && <Selector label="Agregar de tus precios" valor="" onChange={v => { const x = precios[Number(v)]; if (v !== '' && x) agregar(x.concepto, x.precio) }} opciones={[{ id: '', label: 'Elegí un paquete o un extra' }, ...precios.map((x, i) => ({ id: String(i), label: `${x.concepto} · ${pesos(x.precio)}` }))]} />}
      <div className="rv-entre"><button type="button" className="rv-btn rv-btn--sm" onClick={() => agregar('', 0)}><Plus size={15} aria-hidden /> Agregar otro renglón</button><span className="rv-h3">Total <span className="rv-num">{pesos(totalPresupuesto(d.items))}</span></span></div>
      <Area label="Notas para el cliente" value={d.notas ?? ''} maxLength={600} onChange={v => set({ notas: v })} placeholder="Qué no incluye, cómo se paga, la seña." ayuda="Van en el mensaje y en la versión para imprimir." />
    </Ventana>
  )
}

function Ficha({ p, pres, onEditar, onCerrar, onPasado, onReservar }: { p: PropsModulo; pres: Registro<'presupuesto'>; onEditar: () => void; onCerrar: () => void; onPasado: (a: EstadoPresupuesto) => void; onReservar: () => void }) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const d = pres.datos
  const total = totalPresupuesto(d.items)
  const vencido = estaVencido(pres, HOY)
  const mensaje = mensajePresupuesto(p.negocio, pres)
  const info = ESTADOS.find(e => e.id === pres.estado)!
  const escribir = async (accion: () => Promise<string | null>, listo: () => void) => {
    setError(''); setGuardando(true)
    const motivo = await accion()
    setGuardando(false)
    if (motivo === null) listo(); else setError(motivo)
  }
  const pasar = (a: EstadoPresupuesto) => {
    const no = motivoDePasar(pres, a)
    if (no) { setError(no); return }
    void escribir(() => p.cambiar(pres, { estado: a }, `Quedó en ${ESTADOS.find(e => e.id === a)!.plural.toLowerCase()}`), () => onPasado(a))
  }
  return (
    <Modal titulo={d.evento} bajada={[d.empresa, d.clienteNombre, d.telefono].filter(Boolean).join(' · ')} ancho={600} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <BotonConfirmar className="rv-btn rv-btn--peligro ala-ultimo" pregunta="¿Borrar el presupuesto?" si="Sí, borrar" onConfirmar={() => void escribir(() => p.borrar(pres, 'Presupuesto borrado'), onCerrar)}><Trash2 size={15} aria-hidden /> Borrar</BotonConfirmar>
      <button type="button" className="rv-btn" onClick={onEditar}><Pencil size={15} aria-hidden /> Cambiar</button>
      <button type="button" className="rv-btn" onClick={onCerrar}>Cerrar</button>
    </>}>
      <div className="rv-pila">
        <div className="rv-fila"><Chip tono={info.tono}>{info.label}</Chip>{vencido && <Chip tono="error">Vencido</Chip>}
          <span className="rv-ayuda">{[pres.fecha && `Para el ${fechaCorta(pres.fecha)}`, pres.recursoId && unidadPorId(p.negocio, pres.recursoId)?.nombre, d.invitados && cuenta(d.invitados, 'persona', 'personas'), d.cuit && `CUIT ${d.cuit}`, d.vence && `${d.vence < HOY ? 'venció' : 'vale hasta'} el ${fechaCorta(d.vence)}`].filter(Boolean).join(' · ')}</span></div>
        {pres.estado === 'aceptado' && <Nota tono="aviso">Aceptarlo no reserva la fecha. Cargá la reserva para que nadie más la tome. <button type="button" className="rv-link" onClick={onReservar}><CalendarPlus size={14} aria-hidden /> Ir a cargarla</button></Nota>}
        <div className="rv-lista">
          {d.items.map(i => <div key={i.id} className="rv-entre" style={{ padding: '10px 0', flexWrap: 'nowrap' }}><span className="alm-txt">{i.cantidad > 1 ? `${i.cantidad} × ` : ''}{i.concepto}</span><span className="rv-num">{pesos(i.cantidad * i.precio)}</span></div>)}
          {d.items.length === 0 && <p className="rv-ayuda" style={{ margin: 0, padding: '10px 0' }}>Todavía sin renglones. Tocá «Cambiar» para ponerle precio.</p>}
          <div className="rv-entre" style={{ padding: '10px 0' }}><b className="rv-h3">Total</b><b className="rv-num">{pesos(total)}</b></div>
        </div>
        {d.notas && <p className="alm-txt">{d.notas}</p>}
        {total > 0 && <div>
          <div className="rv-fila" style={{ gap: 8 }}>
            <BotonWhatsApp telefono={d.telefono} quien={d.clienteNombre} texto={mensaje} />
            <BotonCopiar texto={mensaje} />
            <button type="button" className="rv-btn rv-btn--sm" onClick={() => setError(imprimir(`Presupuesto · ${d.evento}`, presupuestoParaImprimir(p.negocio, pres, HOY)) ?? '')}><Printer size={15} aria-hidden /> Imprimir o PDF</button>
          </div>
          <p className="ala-pie-nota" style={{ marginTop: 8 }}>WhatsApp se abre con el detalle escrito: no se manda solo. Cuando lo mandes, marcalo acá abajo.</p>
        </div>}
        <div className="rv-fila" style={{ gap: 8 }} role="group" aria-label="Cambiar de estado">
          {PASOS[pres.estado].map((x, i) => <button key={x.a} type="button" className={`rv-btn rv-btn--sm${i === 0 && (pres.estado === 'consulta' || pres.estado === 'enviado') ? ' rv-btn--primario' : ''}`} disabled={guardando} onClick={() => pasar(x.a)}>{x.label}</button>)}
        </div>
      </div>
    </Modal>
  )
}

export default function Presupuestos(p: PropsModulo) {
  const { modulo, registros } = p
  const router = useRouter()
  const todos = deTipo(registros, 'presupuesto')
  const de = (e: EstadoPresupuesto) => todos.filter(x => x.estado === e)
  const [estado, setEstado] = useState<EstadoPresupuesto>(() => (['enviado', 'consulta', 'aceptado', 'perdido'] as const).find(e => todos.some(x => x.estado === e)) ?? 'consulta')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ id?: string } | null>(null)
  const suma = (xs: Registro<'presupuesto'>[]) => xs.reduce((s, x) => s + totalPresupuesto(x.datos.items), 0)
  const vencidos = todos.filter(x => estaVencido(x, HOY))
  const info = ESTADOS.find(e => e.id === estado)!
  // Los vencidos primero, después los que vencen antes. Los cerrados, del más nuevo al más viejo.
  const cerrado = estado === 'aceptado' || estado === 'perdido'
  const lista = de(estado).sort((a, b) => (cerrado ? b.creado.localeCompare(a.creado) : (a.datos.vence ?? '9').localeCompare(b.datos.vence ?? '9')))
  const ficha = todos.find(x => x.id === abierto)
  /** Al calendario, donde se carga la reserva. Los datos de la dirección que son de otra ficha no viajan. */
  const irACargar = () => {
    const { de: _d, reserva: _r, cliente: _c, tab: _t, ...resto } = router.query
    void _d; void _r; void _c; void _t
    void router.push({ pathname: router.pathname, query: { ...resto, vista: 'reservas' } }, undefined, { shallow: true })
  }
  const nuevo = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setEditor({})}><Plus size={16} aria-hidden /> Nuevo presupuesto</button>
  return (
    <div className="rv-pagina">
      <style>{CSS_HOJA}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} acciones={nuevo} />
      {todos.length === 0 ? <Vacio titulo="Todavía no hay presupuestos" texto="Cargá el primero apenas te consulten: lo mandás por WhatsApp o lo imprimís, y acá ves cuál falta contestar." accion={nuevo} /> : (
        <div className="rv-pila" style={{ gap: 16 }}>
          <div className="rv-kpis rv-kpis--3">
            <Kpi i={0} label="Esperan respuesta" Icon={Calculator} valor={pesos(suma(de('enviado')))} nota={cuenta(de('enviado').length, 'enviado', 'enviados')} />
            <Kpi i={1} label="Vencidos" Icon={Clock} tono={vencidos.length ? 'error' : 'ok'} valor={vencidos.length} nota="sin respuesta y pasados de fecha" />
            <Kpi i={2} label="Aceptados" Icon={CalendarPlus} tono="ok" valor={pesos(suma(de('aceptado')))} nota={cuenta(de('aceptado').length, 'presupuesto', 'presupuestos')} />
          </div>
          <div><Segmentado label="En qué estado" valor={estado} onChange={setEstado} opciones={ESTADOS.map(e => ({ id: e.id, label: `${e.plural} (${de(e.id).length})` }))} /></div>
          {estado === 'aceptado' && lista.length > 0 && <Nota tono="info">Un presupuesto aceptado no reserva la fecha. <button type="button" className="rv-link" onClick={irACargar}>Ir a cargar la reserva</button></Nota>}
          {lista.length === 0 ? <Vacio titulo={info.vacio} /> : (
            <section className="rv-card" style={{ padding: '4px 18px' }} aria-label={info.plural}>
              <div className="rv-lista">
                {lista.map(x => {
                  const total = totalPresupuesto(x.datos.items)
                  return (
                    <div key={x.id} className="alm-fila">
                      <div className="rv-item-cuerpo">
                        <span className="rv-item-titulo">{x.datos.evento} · {x.datos.empresa || x.datos.clienteNombre}</span>
                        <span className="rv-item-sub">{[x.fecha && `Para el ${fechaCorta(x.fecha)}`, x.datos.invitados && cuenta(x.datos.invitados, 'persona', 'personas'), !cerrado && x.datos.vence && `${x.datos.vence < HOY ? 'venció' : 'vale hasta'} el ${fechaCorta(x.datos.vence)}`].filter(Boolean).join(' · ')}</span>
                      </div>
                      {estaVencido(x, HOY) && <Chip tono="error">Vencido</Chip>}
                      <b className="rv-num">{total > 0 ? pesos(total) : 'Sin precio'}</b>
                      <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierto(x.id)} aria-label={`Ver el presupuesto de ${x.datos.clienteNombre}`}>Ver <ArrowRight size={14} aria-hidden /></button>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      )}
      {ficha && !editor && <Ficha key={ficha.id} p={p} pres={ficha} onCerrar={() => setAbierto(null)} onEditar={() => setEditor({ id: ficha.id })} onPasado={setEstado} onReservar={irACargar} />}
      {editor && <Editor p={p} pres={editor.id ? todos.find(x => x.id === editor.id) : undefined} onCerrar={() => setEditor(null)} />}
    </div>
  )
}
