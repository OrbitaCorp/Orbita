// Entregar y recibir el lugar: el depósito que deja quien alquila, el control
// de lo que hay adentro al volver y cuánto se le devuelve. El depósito es plata
// ajena: no se anota como pago de la reserva ni suma en los ingresos.
import { useState, type ReactNode } from 'react'
import { Boxes, Copy, KeyRound, Minus, Pencil, Plus, Trash2 } from 'lucide-react'
import { fechaCorta, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, FilaSwitch, Nota, Segmentado, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, clientePorId, cuenta, fechaDeReserva, pagadoDe, palabrasDe, salonDe, unidadPorId, unidadesDe, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { dondeYCuando, idCorto, quienDe, type PropsModulo } from './comunes'
import { BotonWhatsApp, CSS_HOJA, Ventana } from './hojaComun'

type DatosEntrega = DatosDe['entrega']
type ItemInventario = DatosDe['inventario']['items'][number]
export type GrupoEntrega = 'entregar' | 'recibir' | 'uso' | 'proximas' | 'cerradas'

const finDe = (r: Reserva): ISO => r.salida ?? r.fecha ?? ''
/** En qué está cada reserva, o null si no hay nada que hacer con ella. Un depósito recibido siempre se tiene que devolver, aunque se cancele. */
export function grupoDe(r: Reserva | undefined, e: Registro<'entrega'> | undefined, hoy: ISO): GrupoEntrega | null {
  if (e?.estado === 'cerrado') return 'cerradas'
  const tienePlata = !!e?.datos.recibidoEl
  if (!r || r.estado === 'cancelada') return e?.estado === 'entregado' || tienePlata ? 'recibir' : null
  if (e?.estado === 'entregado') return finDe(r) <= hoy ? 'recibir' : 'uso'
  if (finDe(r) < hoy) return tienePlata ? 'recibir' : null
  return fechaDeReserva(r) <= hoy ? 'entregar' : 'proximas'
}
/** Cuánto se devuelve: nunca más de lo que dejó, nunca menos de cero. */
export const aDevolver = (deposito: number, descuento: number) => Math.min(Math.max(0, deposito), Math.max(0, deposito - Math.max(0, descuento)))
export function motivoDelControl(d: { deposito: number; descuento: number; motivo?: string }): string | null {
  if (d.descuento > d.deposito) return `No podés descontar más que el depósito (${pesos(d.deposito)}). El resto se cobra aparte.`
  if (d.descuento > 0 && !d.motivo?.trim()) return 'Escribí por qué se descuenta.'
  return null
}
/** El control anotado; con `hoy`, además devuelto y cerrado ese día. */
export function conControl(d: DatosEntrega, c: { faltantes: DatosEntrega['faltantes']; descuento: number; motivo: string }, hoy?: ISO): DatosEntrega {
  const { motivo: _m, devueltoEl: _d, ...resto } = d
  void _m; void _d
  const motivo = c.motivo.trim()
  return { ...resto, faltantes: c.faltantes.filter(f => f.nombre.trim() && f.cantidad > 0).map(f => ({ nombre: f.nombre.trim(), cantidad: f.cantidad })), descuento: c.descuento, ...(motivo ? { motivo } : {}), ...(hoy && aDevolver(d.deposito, c.descuento) > 0 ? { devueltoEl: hoy } : {}) }
}
/** "3 Copas, 1 Silla". */
export const faltantesTxt = (fs: DatosEntrega['faltantes']) => fs.map(f => `${f.cantidad} ${f.nombre}`).join(', ')
/** Lo escrito en el inventario, limpio; o por qué no se puede guardar. */
export function motivoDelInventario(items: ItemInventario[]): string | null {
  const nombres = items.map(i => i.nombre.trim().toLowerCase()).filter(Boolean)
  const repetido = nombres.find((x, i) => nombres.indexOf(x) !== i)
  return repetido ? `«${repetido}» está dos veces: dejalo en un solo renglón.` : null
}
export function mensajeDevolucion(n: NegocioAlquiler, d: DatosEntrega, nombre: string): string {
  const devuelve = aDevolver(d.deposito, d.descuento)
  return [`Hola ${nombre.split(' ')[0]}, te escribimos de ${n.nombre} por el depósito de ${pesos(d.deposito)}.`,
    d.faltantes.length ? `Faltó o se rompió: ${faltantesTxt(d.faltantes)}.` : '',
    d.descuento > 0 ? `Se descuentan ${pesos(d.descuento)}: ${(d.motivo ?? '').replace(/\.$/, '')}.` : '',
    devuelve > 0 ? `Te devolvemos ${pesos(devuelve)}.` : 'No queda nada para devolver.', '¡Gracias!'].filter(Boolean).join(' ')
}

const VACIA: DatosEntrega = { deposito: 0, faltantes: [], descuento: 0 }

function VentanaEntregar({ p, r, e, onCerrar }: { p: PropsModulo; r: Reserva; e?: Registro<'entrega'>; onCerrar: () => void }) {
  const [deposito, setDeposito] = useState(e?.datos.deposito ?? r.deposito ?? salonDe(p.negocio, r.unidadId)?.deposito ?? 0)
  const [metodo, setMetodo] = useState<MetodoDePago>(e?.datos.metodo ?? 'EFECTIVO')
  const [entregado, setEntregado] = useState(fechaDeReserva(r) <= HOY)
  const guardar = () => {
    const { metodo: _m, recibidoEl: _r, ...antes } = e?.datos ?? VACIA
    void _m; void _r
    const datos: DatosEntrega = { ...antes, deposito, ...(deposito > 0 ? { metodo, recibidoEl: e?.datos.recibidoEl ?? HOY } : {}) }
    const estado = entregado ? 'entregado' as const : 'pendiente' as const
    const texto = entregado ? 'Entrega anotada' : 'Depósito anotado'
    return e ? p.cambiar(e, { estado, datos }, texto) : p.crear({ tipo: 'entrega', estado, reservaId: r.id, datos }, texto)
  }
  return (
    <Ventana titulo="Entregar" bajada={`${quienDe(r, p.clientes)} · ${dondeYCuando(p.negocio, r)}`} boton={!entregado ? 'Guardar depósito' : deposito > 0 ? `Recibí ${pesos(deposito)} y entregué` : 'Entregué sin depósito'} onCerrar={onCerrar} onGuardar={guardar}
      bloqueado={!entregado && deposito <= 0 ? 'Escribí el depósito que recibiste.' : null}>
      <div className="rv-dos">
        <CampoNumero label="Depósito" plata valor={deposito} onValor={setDeposito} ayuda="En 0 si no te dejó." />
        <Selector label="¿Cómo lo dejó?" valor={metodo} onChange={setMetodo} opciones={METODOS_DE_PAGO} />
      </div>
      <FilaSwitch titulo="Ya le entregué el lugar" ayuda="Apagalo si solo te adelantó el depósito." on={entregado} onChange={setEntregado} />
      <Nota><span>El depósito no es un ingreso: no suma en lo cobrado ni baja lo que falta pagar de la reserva.</span></Nota>
    </Ventana>
  )
}

function VentanaRecibir({ p, r, e, items, onCerrar }: { p: PropsModulo; r?: Reserva; e: Registro<'entrega'>; items: ItemInventario[]; onCerrar: () => void }) {
  const d = e.datos
  const [faltan, setFaltan] = useState<Record<string, number>>(() => Object.fromEntries(items.map(i => [i.id, Math.min(i.cantidad, d.faltantes.find(f => f.nombre === i.nombre)?.cantidad ?? 0)])))
  const [otras, setOtras] = useState(() => d.faltantes.filter(f => !items.some(i => i.nombre === f.nombre)).map(f => ({ id: idCorto(), ...f })))
  const [descuento, setDescuento] = useState(d.descuento)
  const [motivo, setMotivo] = useState(d.motivo ?? '')
  const faltantes = [...items.map(i => ({ nombre: i.nombre, cantidad: faltan[i.id] ?? 0 })), ...otras].filter(f => f.nombre.trim() && f.cantidad > 0)
  const poner = (i: ItemInventario, n: number) => setFaltan(f => ({ ...f, [i.id]: Math.max(0, Math.min(i.cantidad, n)) }))
  const devuelve = aDevolver(d.deposito, descuento)
  const control = { faltantes, descuento, motivo }
  const guardar = (cerrar: boolean) => p.cambiar(e, { estado: cerrar ? 'cerrado' : e.estado, datos: conControl(d, control, cerrar ? HOY : undefined) }, cerrar ? 'Devolución cerrada' : 'Control guardado')
  return (
    <Ventana titulo="Recibir y controlar" bajada={r ? `${quienDe(r, p.clientes)} · ${dondeYCuando(p.negocio, r)}` : undefined} onCerrar={onCerrar}
      boton={devuelve > 0 ? `Devolví ${pesos(devuelve)} y cerrar` : 'Cerrar'} bloqueado={motivoDelControl({ deposito: d.deposito, ...control })} onGuardar={() => guardar(true)} otro={{ label: 'Guardar sin cerrar', onGuardar: () => guardar(false) }}
      resumen={d.deposito > 0 ? <>Dejó {pesos(d.deposito)}. <b>Le devolvés {pesos(devuelve)}.</b></> : 'No dejó depósito.'}>
      <div>
        <h3 className="rv-h3">¿Falta o se rompió algo?</h3>
        {items.length === 0 && <p className="rv-ayuda" style={{ margin: '4px 0 0' }}>No cargaste el inventario de este lugar. Podés anotar lo que falta a mano.</p>}
        <div className="rv-lista">
          {items.map(i => {
            const n = faltan[i.id] ?? 0
            return (
              <div key={i.id} className="rv-entre" style={{ padding: '8px 0', flexWrap: 'nowrap' }}>
                <span className="rv-item-cuerpo"><span className="rv-item-titulo" style={{ whiteSpace: 'normal' }}>{i.nombre}</span><span className="rv-item-sub">{n > 0 ? <span className="alm-falta">Hay {i.cantidad - n} de {i.cantidad}</span> : `Están los ${i.cantidad}`}</span></span>
                <span className="alm-contador" role="group" aria-label={`Cuántos faltan: ${i.nombre}`}>
                  <button type="button" className="rv-btn rv-btn--icono" disabled={n === 0} onClick={() => poner(i, n - 1)} aria-label={`Falta uno menos: ${i.nombre}`}><Minus size={16} aria-hidden /></button>
                  <output className="rv-num">{n}</output>
                  <button type="button" className="rv-btn rv-btn--icono" disabled={n >= i.cantidad} onClick={() => poner(i, n + 1)} aria-label={`Falta uno más: ${i.nombre}`}><Plus size={16} aria-hidden /></button>
                </span>
              </div>
            )
          })}
        </div>
        {otras.map(o => (
          <div key={o.id} className="alm-renglon alm-renglon--cosa" style={{ marginTop: 8 }}>
            <Campo label="Otra cosa" value={o.nombre} maxLength={80} placeholder="Mancha en el mantel" onChange={v => setOtras(xs => xs.map(x => (x.id === o.id ? { ...x, nombre: v } : x)))} />
            <CampoNumero label="Cuántas" min={1} valor={o.cantidad} onValor={v => setOtras(xs => xs.map(x => (x.id === o.id ? { ...x, cantidad: v } : x)))} />
            <button type="button" className="rv-btn rv-btn--icono" onClick={() => setOtras(xs => xs.filter(x => x.id !== o.id))} aria-label={`Sacar ${o.nombre || 'este renglón'}`}><Trash2 size={16} aria-hidden /></button>
          </div>
        ))}
        <button type="button" className="rv-btn rv-btn--sm" style={{ marginTop: 10 }} onClick={() => setOtras(xs => [...xs, { id: idCorto(), nombre: '', cantidad: 1 }])}><Plus size={15} aria-hidden /> Anotar otra cosa</button>
      </div>
      {d.deposito > 0 ? <>
        <CampoNumero label="Cuánto le descontás" plata valor={descuento} onValor={setDescuento} ayuda={`Hasta ${pesos(d.deposito)}. En 0 se devuelve entero.`} />
        {descuento > 0 && <>
          <Campo label="Por qué" value={motivo} maxLength={200} onChange={setMotivo} placeholder="Tres copas rotas" />
          {!motivo.trim() && faltantes.length > 0 && <div><button type="button" className="rv-link" onClick={() => setMotivo(`Falta o se rompió: ${faltantesTxt(faltantes)}`)}>Usar lo que falta como motivo</button></div>}
        </>}
      </> : <Nota><span>Como no dejó depósito, lo que falte se cobra aparte.</span></Nota>}
    </Ventana>
  )
}

function VentanaInventario({ p, unidadId, inv, onCerrar }: { p: PropsModulo; unidadId: string; inv?: Registro<'inventario'>; onCerrar: () => void }) {
  const [items, setItems] = useState<ItemInventario[]>(() => inv?.datos.items.length ? inv.datos.items : [{ id: idCorto(), nombre: '', cantidad: 1 }])
  const tocar = (id: string, c: Partial<ItemInventario>) => setItems(xs => xs.map(x => (x.id === id ? { ...x, ...c } : x)))
  const limpios = items.filter(i => i.nombre.trim()).map(i => ({ ...i, nombre: i.nombre.trim() }))
  const otros = deTipo(p.registros, 'inventario').filter(x => x.recursoId !== unidadId && x.datos.items.length && unidadPorId(p.negocio, x.recursoId ?? ''))
  return (
    <Ventana titulo={`Inventario de ${unidadPorId(p.negocio, unidadId)?.nombre ?? ''}`} bajada="Lo que tiene que estar cuando te lo devuelven." boton="Guardar" onCerrar={onCerrar}
      bloqueado={!inv && !limpios.length ? 'Anotá al menos una cosa.' : motivoDelInventario(limpios)}
      onGuardar={() => inv ? p.cambiar(inv, { datos: { items: limpios } }, 'Inventario guardado') : p.crear({ tipo: 'inventario', recursoId: unidadId, datos: { items: limpios } }, 'Inventario guardado')}>
      {!limpios.length && otros.length > 0 && <div className="rv-fila">{otros.map(o => <button key={o.id} type="button" className="rv-btn rv-btn--sm" onClick={() => setItems(o.datos.items.map(i => ({ ...i, id: idCorto() })))}><Copy size={14} aria-hidden /> Copiar de {unidadPorId(p.negocio, o.recursoId ?? '')?.nombre}</button>)}</div>}
      {items.map(i => (
        <div key={i.id} className="alm-renglon alm-renglon--cosa">
          <Campo label="Qué es" value={i.nombre} maxLength={80} placeholder="Sillas" onChange={v => tocar(i.id, { nombre: v })} />
          <CampoNumero label="Cuántos" min={1} valor={i.cantidad} onValor={v => tocar(i.id, { cantidad: v })} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => setItems(xs => xs.filter(x => x.id !== i.id))} aria-label={`Sacar ${i.nombre || 'este renglón'}`}><Trash2 size={16} aria-hidden /></button>
        </div>
      ))}
      <div><button type="button" className="rv-btn rv-btn--sm" onClick={() => setItems(xs => [...xs, { id: idCorto(), nombre: '', cantidad: 1 }])}><Plus size={15} aria-hidden /> Agregar</button></div>
    </Ventana>
  )
}

interface Fila { clave: string; r?: Reserva; e?: Registro<'entrega'>; grupo: GrupoEntrega }
/** Cada reserva con su entrega, en el orden en que hay que atenderlas. */
export function filasDeEntrega(reservas: Reserva[], entregas: Registro<'entrega'>[], hoy: ISO): Fila[] {
  const porReserva = new Map(entregas.map(e => [e.reservaId, e]))
  const ids = new Set(reservas.map(r => r.id))
  const orden: GrupoEntrega[] = ['recibir', 'entregar', 'uso', 'proximas', 'cerradas']
  const dia = (f: Fila) => (!f.r ? '' : f.grupo === 'recibir' || f.grupo === 'uso' ? finDe(f.r) : fechaDeReserva(f.r))
  const todas: { r?: Reserva; e?: Registro<'entrega'> }[] = [...reservas.map(r => ({ r, e: porReserva.get(r.id) })), ...entregas.filter(e => !ids.has(e.reservaId ?? '')).map(e => ({ e }))]
  return todas.flatMap((x): Fila[] => { const grupo = grupoDe(x.r, x.e, hoy); return grupo ? [{ ...x, clave: x.r?.id ?? x.e?.id ?? '', grupo }] : [] })
    .sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo) || dia(a).localeCompare(dia(b)) * (a.grupo === 'cerradas' ? -1 : 1) || (a.r?.inicio ?? 0) - (b.r?.inicio ?? 0))
}

const CHIPS: Record<GrupoEntrega, { tono: 'aviso' | 'ok' | 'gris' | 'primario'; label: string }> = {
  recibir: { tono: 'aviso', label: 'Para recibir' }, entregar: { tono: 'primario', label: 'Para entregar' }, uso: { tono: 'ok', label: 'Entregado' }, proximas: { tono: 'gris', label: 'Pendiente' }, cerradas: { tono: 'gris', label: 'Cerrado' },
}

export default function Entrega(p: PropsModulo) {
  const { negocio, reservas, clientes, modulo, registros, reservaInicial } = p
  const [pestana, setPestana] = useState<'entregas' | 'inventario'>('entregas')
  const [ventana, setVentana] = useState<{ que: 'entregar' | 'recibir' | 'inventario'; id: string } | null>(null)
  const [todas, setTodas] = useState(false)
  const palabras = palabrasDe(negocio)
  const inventarios = deTipo(registros, 'inventario')
  const inventarioDe = (unidadId?: string) => inventarios.find(i => i.recursoId === unidadId)
  const filas = filasDeEntrega(reservas, deTipo(registros, 'entrega'), HOY)
  const deGrupo = (...gs: GrupoEntrega[]) => filas.filter(f => gs.includes(f.grupo))
  const inicial = filas.find(f => f.r?.id === reservaInicial)
  const abierta = ventana && ventana.que !== 'inventario' ? filas.find(f => f.clave === ventana.id) : undefined
  const retenido = filas.filter(f => f.grupo !== 'cerradas' && f.e?.datos.recibidoEl).reduce((s, f) => s + (f.e?.datos.deposito ?? 0), 0)

  const fila = (f: Fila) => {
    const { r, e, grupo } = f
    const quien = r ? quienDe(r, clientes) : 'Reserva que ya no está en la lista'
    const c = r ? clientePorId(r.clienteId, clientes) : undefined
    const falta = r && r.estado !== 'cancelada' ? Math.max(0, r.total - pagadoDe(r)) : 0
    const d = e?.datos
    return (
      <div key={f.clave} className="alm-fila">
        <div className="rv-item-cuerpo">
          <span className="rv-item-titulo">{quien}</span>
          {r && <span className="rv-item-sub">{dondeYCuando(negocio, r)}</span>}
          <span className="rv-item-sub">{!d ? 'Depósito sin recibir' : d.deposito <= 0 ? 'Sin depósito' : grupo === 'cerradas'
            ? `Dejó ${pesos(d.deposito)} · ${d.devueltoEl ? `se devolvieron ${pesos(aDevolver(d.deposito, d.descuento))} el ${fechaCorta(d.devueltoEl)}` : 'no se devolvió nada'}`
            : `Dejó ${pesos(d.deposito)}${d.metodo ? ` · ${METODOS_DE_PAGO.find(m => m.id === d.metodo)?.label}` : ''}`}</span>
          {d && d.faltantes.length > 0 && <span className="rv-item-sub">Faltó o se rompió: {faltantesTxt(d.faltantes)}</span>}
          {d && d.descuento > 0 && <span className="rv-item-sub">{grupo === 'cerradas' ? 'Se descontó' : 'A descontar'} {pesos(d.descuento)}: {d.motivo}</span>}
          {falta > 0 && grupo !== 'cerradas' && <span className="rv-item-sub alm-falta">Falta cobrar {pesos(falta)} del alquiler</span>}
        </div>
        <Chip tono={r?.estado === 'cancelada' && grupo === 'recibir' ? 'error' : CHIPS[grupo].tono}>{r?.estado === 'cancelada' && grupo === 'recibir' ? 'Cancelada: devolver' : CHIPS[grupo].label}</Chip>
        <div className="alm-botones">
          {(grupo === 'entregar' || grupo === 'proximas') && <button type="button" className={`rv-btn rv-btn--sm${grupo === 'entregar' ? ' rv-btn--primario' : ''}`} onClick={() => setVentana({ que: 'entregar', id: f.clave })} aria-label={`Entregar a ${quien}`}><KeyRound size={14} aria-hidden /> {grupo === 'entregar' ? 'Entregar' : d ? 'Cambiar depósito' : 'Recibir depósito'}</button>}
          {(grupo === 'recibir' || grupo === 'uso') && <button type="button" className={`rv-btn rv-btn--sm${grupo === 'recibir' ? ' rv-btn--primario' : ''}`} onClick={() => setVentana({ que: 'recibir', id: f.clave })} aria-label={`Recibir y controlar lo de ${quien}`}><Boxes size={14} aria-hidden /> Recibir</button>}
          {d && d.deposito > 0 && (grupo === 'cerradas' || grupo === 'recibir') && <BotonWhatsApp telefono={c?.telefono ?? ''} quien={c?.nombre ?? 'quien alquiló'} texto={mensajeDevolucion(negocio, d, c?.nombre ?? '')} />}
          {r && <button type="button" className="rv-btn rv-btn--sm" onClick={() => p.onVerReserva(r.id)} aria-label={`Ver la reserva de ${quien}`}>Ver reserva</button>}
          {grupo === 'cerradas' && e && d && <BotonConfirmar pregunta="¿Volver a abrir la devolución?" si="Sí, abrir" onConfirmar={() => { const { devueltoEl: _x, ...datos } = d; void _x; void p.cambiar(e, { estado: 'entregado', datos }, 'Devolución abierta otra vez') }}>Corregir</BotonConfirmar>}
        </div>
      </div>
    )
  }
  const caja = (titulo: string, fs: Fila[], vacio?: string, tope = 8) => {
    const resto = fs.filter(f => f !== inicial)
    if (!resto.length && (!vacio || fs.length)) return null
    const ver = todas ? resto : resto.slice(0, tope)
    return (
      <section className="rv-card rv-card--pad" aria-label={titulo}>
        <div className="rv-entre"><h2 className="rv-h2">{titulo}</h2>{resto.length > 0 && <span className="rv-ayuda">{resto.length}</span>}</div>
        {ver.length ? <div className="rv-lista">{ver.map(fila)}</div> : <p className="rv-ayuda" style={{ margin: '6px 0 0' }}>{vacio}</p>}
        {resto.length > ver.length && <button type="button" className="rv-link" style={{ marginTop: 8 }} onClick={() => setTodas(true)}>Ver los {resto.length}</button>}
      </section>
    )
  }
  let contenido: ReactNode
  if (pestana === 'entregas') {
    contenido = <>
      <Nota><span>{retenido > 0 ? <>Tenés <b>{pesos(retenido)}</b> en depósitos para devolver. </> : null}El depósito no es un ingreso: no suma en lo cobrado.</span></Nota>
      {inicial && <section className="rv-card rv-card--pad rv-card--sel" aria-label="La reserva que estabas viendo">{fila(inicial)}</section>}
      {caja('Para hoy', deGrupo('recibir', 'entregar'), 'Hoy no hay nada para entregar ni recibir.', 30)}
      {caja('Entregados', deGrupo('uso'))}
      {caja('Próximas', deGrupo('proximas'))}
      {caja('Cerradas', deGrupo('cerradas'))}
    </>
  } else {
    const unidades = unidadesDe(negocio)
    contenido = unidades.length === 0 ? <Vacio titulo={`Todavía no cargaste ${palabras.unidades}`} /> : (
      <div className="alm-grilla">
        {unidades.map(u => {
          const items = inventarioDe(u.id)?.datos.items ?? []
          return (
            <section key={u.id} className="rv-card rv-card--pad" aria-label={u.nombre}>
              <div className="alm-cab"><div><h2 className="rv-h3">{u.nombre}</h2><p className="rv-ayuda" style={{ margin: '2px 0 0' }}>{items.length ? cuenta(items.length, 'cosa anotada', 'cosas anotadas') : 'Sin inventario'}</p></div>
                <button type="button" className="rv-btn rv-btn--sm" onClick={() => setVentana({ que: 'inventario', id: u.id })} aria-label={`${items.length ? 'Cambiar' : 'Cargar'} el inventario de ${u.nombre}`}><Pencil size={14} aria-hidden /> {items.length ? 'Cambiar' : 'Cargar'}</button></div>
              {items.length > 0 && <div className="rv-lista" style={{ marginTop: 8 }}>{items.map(i => <div key={i.id} className="rv-entre" style={{ padding: '8px 0', flexWrap: 'nowrap' }}><span className="alm-txt">{i.nombre}</span><span className="rv-num">{i.cantidad}</span></div>)}</div>}
            </section>
          )
        })}
      </div>
    )
  }
  return (
    <div className="rv-pagina">
      <style>{CSS_HOJA}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} />
      <div className="rv-pila" style={{ gap: 16 }}>
        <div><Segmentado label="Qué ver" valor={pestana} onChange={setPestana} opciones={[{ id: 'entregas', label: 'Entregas' }, { id: 'inventario', label: `Inventario por ${palabras.unidad}` }]} /></div>
        {contenido}
      </div>
      {ventana?.que === 'entregar' && abierta?.r && <VentanaEntregar p={p} r={abierta.r} e={abierta.e} onCerrar={() => setVentana(null)} />}
      {ventana?.que === 'recibir' && abierta?.e && <VentanaRecibir p={p} r={abierta.r} e={abierta.e} items={inventarioDe(abierta.r?.unidadId)?.datos.items ?? []} onCerrar={() => setVentana(null)} />}
      {ventana?.que === 'inventario' && <VentanaInventario p={p} unidadId={ventana.id} inv={inventarioDe(ventana.id)} onCerrar={() => setVentana(null)} />}
    </div>
  )
}
