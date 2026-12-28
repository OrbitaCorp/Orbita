// Entregar y recibir el lugar, contado con sobres: el depósito que deja quien
// alquila se guarda en un sobre con su nombre y se devuelve al irse, después de
// controlar lo que hay adentro. Es plata ajena: no se anota como pago de la
// reserva ni suma en los ingresos.
import { useState } from 'react'
import { Copy, Eye, MessageCircle, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { fechaCorta, fechaRelativa, hhmm, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, FilaSwitch, Vacio } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, cuenta, fechaDeReserva, pagadoDe, palabrasDe, salonDe, unidadPorId, unidadesDe, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { ElegirMetodo, Pregunta } from '../facil'
import { Llavero } from '../LlaveDibujo'
import { siglaDeUnidad } from '../llaves'
import { CSS_RESUMEN, Opciones, Titular } from '../resumen'
import { dondeYCuando, idCorto, quienDe, type PropsModulo } from './comunes'
import { CSS_HOJA, Ventana, enlaceWhatsApp } from './hojaComun'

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
/** Lo que hay que pedirle: lo ya anotado, lo que dice la reserva o lo que fijó el lugar. */
const depositoDe = (n: NegocioAlquiler, r?: Reserva, e?: Registro<'entrega'>) => e?.datos.deposito ?? r?.deposito ?? (r ? salonDe(n, r.unidadId)?.deposito : undefined) ?? 0

const CSS = `
  .ent-sobres { display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 14px 12px; list-style: none; margin: 0; padding: 0; }
  .ent-sobre { appearance: none; position: relative; width: 100%; height: 100%; min-height: 148px; border: 0; border-radius: 6px 6px 14px 14px; padding: 50px 14px 14px; background: #E6C99B; color: #3A2609; font: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; isolation: isolate; }
  /* La solapa. Cerrado: baja sobre el papel. Abierto: levantada, con los billetes asomando. */
  .ent-sobre::before { content: ''; position: absolute; z-index: -1; inset: 0 0 auto; height: 42px; background: #D3AE74; clip-path: polygon(0 0, 100% 0, 50% 100%); border-radius: 6px 6px 0 0; }
  .ent-sobre[data-abierto='true'] { margin-top: 26px; height: calc(100% - 26px); padding-top: 24px; border-radius: 0 0 14px 14px; }
  .ent-sobre[data-abierto='true']::before { top: -26px; height: 27px; background: #B98F52; clip-path: polygon(50% 0, 100% 100%, 0 100%); }
  .ent-sobre > i { position: absolute; z-index: -1; left: 22%; right: 22%; top: -15px; height: 20px; border-radius: 3px 3px 0 0; background: #2E9A67; box-shadow: inset 0 0 0 3px #BFE6CF; }
  .ent-sobre[data-vacio='true'] { background: transparent; color: var(--color-text); border: 2px dashed var(--color-muted); padding: 22px 13px 12px; min-height: 122px; }
  .ent-sobre[data-vacio='true']::before { display: none; }
  .ent-sobre b { font-size: 16.5px; line-height: 1.2; overflow-wrap: anywhere; }
  .ent-sobre small { font-size: 14px; line-height: 1.3; margin-top: 2px; }
  .ent-sobre strong { margin-top: auto; padding-top: 10px; font-size: 24px; line-height: 1; letter-spacing: -0.035em; font-variant-numeric: tabular-nums; }
  .ent-sobre em { font-style: normal; font-size: 14px; line-height: 1.25; font-weight: 700; margin-top: 5px; }
  .ent-sobre[data-pedir='true'] strong { align-self: flex-start; margin-top: auto; padding: 6px 9px; border-radius: 8px; background: #FFC83D; color: #2E1D00; }
  .ent-sobre:focus-visible, .ent-lugar:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 3px; }
  .ent-cosa { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 60px; border-bottom: 1px solid var(--color-border); }
  .ent-cosa > span:first-child { min-width: 0; font-size: 16px; font-weight: 600; color: var(--color-text); overflow-wrap: anywhere; } .ent-cosa small { display: block; font-size: 14px; font-weight: 500; color: var(--color-body); }
  .ent-cosa[data-falta='true'] small { color: var(--chip-error-fg); font-weight: 700; }
  .ent-debe { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border-radius: 14px; background: #FFC83D; color: #2E1D00; font-size: 16px; line-height: 1.3; } .ent-debe .rv-btn { min-height: 46px; background: #2E1D00; color: #FFFFFF; border-color: transparent; }
  .ent-sobre small[data-debe='true'] { align-self: flex-start; margin-top: 8px; padding: 4px 8px; border-radius: 7px; background: #FFC83D; color: #2E1D00; font-weight: 600; }
  .ent-cosa .rv-btn { min-height: 46px; } .ent-cosa output { min-width: 74px; text-align: center; font-size: 16px; color: var(--chip-error-fg); font-weight: 700; }
  .ent-lugar { appearance: none; border: 0; background: none; font: inherit; width: 100%; text-align: left; cursor: pointer; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 14px; align-items: center; padding: 14px 16px; color: var(--color-body); }
  .ent-lugar b { display: block; font-size: 16.5px; color: var(--color-text); }
  .ent-lugar span span { display: inline-block; margin: 5px 5px 0 0; padding: 4px 9px; border-radius: 8px; background: var(--color-surface-alt); color: var(--color-text); font-size: 14px; }
  .ent-sugeridas { display: flex; flex-wrap: wrap; gap: 8px; } .ent-sugeridas .rv-btn { min-height: 44px; }
`

function VentanaEntregar({ p, r, e, onCerrar }: { p: PropsModulo; r: Reserva; e?: Registro<'entrega'>; onCerrar: () => void }) {
  const [deposito, setDeposito] = useState(depositoDe(p.negocio, r, e))
  const [metodo, setMetodo] = useState<MetodoDePago>(e?.datos.metodo ?? 'EFECTIVO')
  const [entregado, setEntregado] = useState(fechaDeReserva(r) <= HOY)
  const yaLoTiene = !!e?.datos.recibidoEl && e.datos.deposito === deposito
  const guardar = () => {
    const { metodo: _m, recibidoEl: _r, ...antes } = e?.datos ?? VACIA
    void _m; void _r
    const datos: DatosEntrega = { ...antes, deposito, ...(deposito > 0 ? { metodo, recibidoEl: e?.datos.recibidoEl ?? HOY } : {}) }
    const estado = entregado ? 'entregado' as const : 'pendiente' as const
    const texto = entregado ? 'Entrega anotada' : 'Depósito anotado'
    return e ? p.cambiar(e, { estado, datos }, texto) : p.crear({ tipo: 'entrega', estado, reservaId: r.id, datos }, texto)
  }
  return (
    <Ventana titulo={`Entregarle a ${quienDe(r, p.clientes)}`} bajada={dondeYCuando(p.negocio, r)} plata={deposito > 0 && !yaLoTiene} boton={!entregado ? 'Guardar el depósito' : deposito > 0 && !yaLoTiene ? `Recibí ${pesos(deposito)} y entregué` : 'Ya le entregué'} onCerrar={onCerrar} onGuardar={guardar}
      bloqueado={!entregado && deposito <= 0 ? 'Escribí el depósito que recibiste.' : null}>
      <CampoNumero label="¿Cuánto dejó de depósito?" plata valor={deposito} onValor={setDeposito} ayuda="En 0 si no te dejó." />
      {deposito > 0 && <ElegirMetodo titulo="¿Cómo lo dejó?" valor={metodo} onChange={setMetodo} />}
      <FilaSwitch titulo="Ya le entregué el lugar" ayuda="Apagalo si solo te adelantó el depósito." on={entregado} onChange={setEntregado} />
      <div><button type="button" className="rv-btn" style={{ minHeight: 46 }} onClick={() => p.onVerReserva(r.id)}><Eye size={17} aria-hidden /> Ver la reserva</button></div>
    </Ventana>
  )
}

/** El motivo que se arma solo: si nadie lo tocó, al volver a abrir se arma de nuevo con lo que falte. */
const motivoSolo = (fs: DatosEntrega['faltantes']) => `Falta o se rompió: ${faltantesTxt(fs)}`.slice(0, 200)
const debeDe = (r?: Reserva) => (r && r.estado !== 'cancelada' ? Math.max(0, r.total - pagadoDe(r)) : 0)

function VentanaRecibir({ p, r, e, items, onCerrar, onListo }: { p: PropsModulo; r?: Reserva; e: Registro<'entrega'>; items: ItemInventario[]; onCerrar: () => void; onListo: () => void }) {
  const d = e.datos
  const [faltan, setFaltan] = useState<Record<string, number>>(() => Object.fromEntries(items.map(i => [i.id, Math.min(i.cantidad, d.faltantes.find(f => f.nombre === i.nombre)?.cantidad ?? 0)])))
  const [otras, setOtras] = useState(() => d.faltantes.filter(f => !items.some(i => i.nombre === f.nombre)).map(f => ({ id: idCorto(), ...f })))
  const [descuento, setDescuento] = useState(d.descuento)
  // Sin escribir nada, el motivo es lo que faltó.
  const [escrito, setEscrito] = useState<string | null>(d.motivo && d.motivo !== motivoSolo(d.faltantes) ? d.motivo : null)
  const faltantes = [...items.map(i => ({ nombre: i.nombre, cantidad: faltan[i.id] ?? 0 })), ...otras].filter(f => f.nombre.trim() && f.cantidad > 0)
  const motivo = escrito ?? (descuento > 0 && faltantes.length ? motivoSolo(faltantes) : '')
  const [tocado, setTocado] = useState('')
  const poner = (i: ItemInventario, n: number) => { setTocado(i.id); setFaltan(f => ({ ...f, [i.id]: Math.max(0, Math.min(i.cantidad, n)) })) }
  const devuelve = aDevolver(d.deposito, descuento)
  const control = { faltantes, descuento, motivo }
  const guardar = (cerrar: boolean) => p.cambiar(e, { estado: cerrar ? 'cerrado' : e.estado, datos: conControl(d, control, cerrar ? HOY : undefined) }, cerrar ? 'Devolución cerrada' : 'Control guardado')
  /** A la reserva, sin perder lo que ya se contó. */
  const irASinPerder = async () => { const cambio = faltantes.length > 0 || descuento > 0 || d.faltantes.length > 0; if (!r || (cambio && (await p.cambiar(e, { datos: conControl(d, motivoDelControl({ deposito: d.deposito, ...control }) ? { ...control, descuento: 0 } : control) }, 'Control guardado')) !== null)) return; p.onVerReserva(r.id) }
  return (
    <Ventana titulo="¿Está todo?" bajada={r ? `${quienDe(r, p.clientes)} · ${dondeYCuando(p.negocio, r)}` : undefined} onCerrar={onCerrar} onListo={onListo}
      boton={devuelve > 0 ? `Le devolví ${pesos(devuelve)}` : 'Listo, cerrar'} bloqueado={motivoDelControl({ deposito: d.deposito, ...control })} onGuardar={() => guardar(true)} otro={{ label: 'Guardar y devolver después', onGuardar: () => guardar(false) }}
      resumen={d.deposito > 0 ? <>Dejó {pesos(d.deposito)}{descuento > 0 && ` y le descontás ${pesos(descuento)}`}.</> : 'No dejó depósito: lo que falte se cobra aparte.'}>
      {debeDe(r) > 0 && r && <div className="ent-debe"><span>Todavía te debe <b>{pesos(debeDe(r))}</b> del alquiler</span><button type="button" className="rv-btn" onClick={() => void irASinPerder()}>Cobrarle</button></div>}
      <div>
        {items.length === 0 && <p className="aln-guia" style={{ margin: 0 }}>Este lugar no tiene cargado qué hay adentro. Si falta algo, anotalo a mano.</p>}
        {items.map(i => {
          const n = faltan[i.id] ?? 0
          return (
            <div key={i.id} className="ent-cosa" data-falta={n > 0}>
              <span>{i.nombre}<small>{i.cantidad === 1 ? 'Tiene que haber 1' : `Tienen que ser ${i.cantidad}`}</small></span>
              {n === 0 ? <button type="button" className="rv-btn" autoFocus={tocado === i.id} onClick={() => poner(i, 1)} aria-label={`Falta: ${i.nombre}`}>Falta</button> : (
                <span className="alm-contador" role="group" aria-label={`Cuántos faltan: ${i.nombre}`}>
                  <button type="button" className="rv-btn rv-btn--icono" onClick={() => poner(i, n - 1)} aria-label={`Falta uno menos: ${i.nombre}`}><Minus size={18} aria-hidden /></button>
                  <output>{n === 1 ? 'Falta 1' : `Faltan ${n}`}</output>
                  <button type="button" className="rv-btn rv-btn--icono" aria-disabled={n >= i.cantidad} autoFocus={tocado === i.id && n === 1} onClick={() => poner(i, n + 1)} aria-label={`Falta uno más: ${i.nombre}`}><Plus size={18} aria-hidden /></button>
                </span>
              )}
            </div>
          )
        })}
        {otras.map(o => (
          <div key={o.id} className="alm-renglon alm-renglon--cosa" style={{ marginTop: 10 }}>
            <Campo label="Otra cosa" value={o.nombre} maxLength={80} placeholder="Mancha en el mantel" onChange={v => setOtras(xs => xs.map(x => (x.id === o.id ? { ...x, nombre: v } : x)))} />
            <CampoNumero label="Cuántas" min={1} valor={o.cantidad} onValor={v => setOtras(xs => xs.map(x => (x.id === o.id ? { ...x, cantidad: v } : x)))} />
            <button type="button" className="rv-btn rv-btn--icono" onClick={() => setOtras(xs => xs.filter(x => x.id !== o.id))} aria-label={`Sacar ${o.nombre || 'este renglón'}`}><Trash2 size={17} aria-hidden /></button>
          </div>
        ))}
        <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 46 }} onClick={() => setOtras(xs => [...xs, { id: idCorto(), nombre: '', cantidad: 1 }])}><Plus size={17} aria-hidden /> Falta otra cosa</button>
      </div>
      {d.deposito > 0 && <>
        <CampoNumero label="¿Cuánto le descontás?" plata valor={descuento} onValor={setDescuento} ayuda="En 0 se lleva todo el depósito." />
        {descuento > 0 && <Campo label="¿Por qué?" value={motivo} maxLength={200} onChange={setEscrito} placeholder="Tres copas rotas" />}
      </>}
      {r && debeDe(r) === 0 && <div><button type="button" className="rv-btn" style={{ minHeight: 46 }} onClick={() => p.onVerReserva(r.id)}><Eye size={17} aria-hidden /> Ver la reserva</button></div>}
    </Ventana>
  )
}

const SUGERIDAS = ['Platos', 'Vasos', 'Copas', 'Cubiertos', 'Sillas', 'Mesas', 'Toallas', 'Sábanas', 'Almohadas', 'Controles remotos', 'Llaves']

function VentanaInventario({ p, unidadId, inv, onCerrar }: { p: PropsModulo; unidadId: string; inv?: Registro<'inventario'>; onCerrar: () => void }) {
  const [items, setItems] = useState<ItemInventario[]>(() => inv?.datos.items ?? [])
  const tocar = (id: string, c: Partial<ItemInventario>) => setItems(xs => xs.map(x => (x.id === id ? { ...x, ...c } : x)))
  const limpios = items.filter(i => i.nombre.trim()).map(i => ({ ...i, nombre: i.nombre.trim() }))
  const otros = deTipo(p.registros, 'inventario').filter(x => x.recursoId !== unidadId && x.datos.items.length && unidadPorId(p.negocio, x.recursoId ?? ''))
  const libres = SUGERIDAS.filter(s => !items.some(i => i.nombre.trim().toLowerCase() === s.toLowerCase()))
  const agregar = (nombre: string) => setItems(xs => [...xs, { id: idCorto(), nombre, cantidad: 1 }])
  return (
    <Ventana titulo={`Qué hay en ${unidadPorId(p.negocio, unidadId)?.nombre ?? ''}`} boton="Guardar" onCerrar={onCerrar}
      bloqueado={!inv && !limpios.length ? 'Anotá al menos una cosa.' : motivoDelInventario(limpios)}
      onGuardar={() => inv ? p.cambiar(inv, { datos: { items: limpios } }, 'Lista guardada') : p.crear({ tipo: 'inventario', recursoId: unidadId, datos: { items: limpios } }, 'Lista guardada')}>
      {!limpios.length && otros.length > 0 && <div className="ent-sugeridas">{otros.map(o => <button key={o.id} type="button" className="rv-btn rv-btn--primario" onClick={() => setItems(o.datos.items.map(i => ({ ...i, id: idCorto() })))}><Copy size={16} aria-hidden /> Copiar de {unidadPorId(p.negocio, o.recursoId ?? '')?.nombre}</button>)}</div>}
      {items.map((i, n) => (
        <div key={i.id} className="alm-renglon alm-renglon--cosa">
          <Campo label="Qué es" value={i.nombre} maxLength={80} placeholder="Sillas" onChange={v => tocar(i.id, { nombre: v })} />
          <CampoNumero label="Cuántos" min={1} valor={i.cantidad} onValor={v => tocar(i.id, { cantidad: v })} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => setItems(xs => xs.filter(x => x.id !== i.id))} aria-label={`Sacar ${i.nombre || `el renglón ${n + 1}`}`}><Trash2 size={17} aria-hidden /></button>
        </div>
      ))}
      <div role="group" aria-label="Agregar"><h4>Tocá para agregar</h4><div className="ent-sugeridas">{libres.map(s => <button key={s} type="button" className="rv-btn" onClick={() => agregar(s)}><Plus size={15} aria-hidden /> {s}</button>)}<button type="button" className="rv-btn" onClick={() => agregar('')}><Plus size={15} aria-hidden /> Otra cosa</button></div></div>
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

const PALABRA: Record<GrupoEntrega, string> = { recibir: 'Controlá y devolvele', entregar: 'Entregale la llave', uso: 'Guardado', proximas: 'Todavía no vino', cerradas: 'Devuelto' }

export default function Entrega(p: PropsModulo) {
  const { negocio, reservas, clientes, modulo, registros, reservaInicial } = p
  const [ver, setVer] = useState<'sobres' | 'inventario'>('sobres')
  const [ventana, setVentana] = useState<{ que: 'entregar' | 'recibir' | 'cerrada' | 'inventario'; id: string } | null>(null)
  const [todas, setTodas] = useState(false)
  const palabras = palabrasDe(negocio)
  const inventarios = deTipo(registros, 'inventario')
  const inventarioDe = (unidadId?: string) => inventarios.find(i => i.recursoId === unidadId)
  const filas = filasDeEntrega(reservas, deTipo(registros, 'entrega'), HOY)
  const inicial = filas.find(f => f.r?.id === reservaInicial)
  const deGrupo = (...gs: GrupoEntrega[]) => filas.filter(f => gs.includes(f.grupo) && f !== inicial)
  const abierta = ventana && ventana.que !== 'inventario' ? filas.find(f => f.clave === ventana.id) : undefined
  const guardados = filas.filter(f => f.grupo !== 'cerradas' && f.e?.datos.recibidoEl && f.e.datos.deposito > 0)
  const retenido = guardados.reduce((s, f) => s + (f.e?.datos.deposito ?? 0), 0)
  const hoy = deGrupo('recibir', 'entregar')
  const reciben = hoy.filter(f => f.grupo === 'recibir').length, entregan = hoy.length - reciben
  /** "se va hoy", "se fue el jue 12 nov"; por hora, el horario. */
  const cuando = (f: Fila) => {
    const r = f.r!, vuelve = f.grupo === 'recibir' || f.grupo === 'uso', dia = vuelve ? finDe(r) : fechaDeReserva(r)
    if (r.estado === 'cancelada') return 'canceló'
    if (r.inicio !== undefined) return `${fechaRelativa(dia, HOY).toLowerCase()}, ${hhmm(r.inicio)} a ${hhmm(r.fin ?? r.inicio)}`
    return dia < HOY ? `${vuelve ? 'se fue' : 'llegó'} el ${fechaCorta(dia)}` : `${vuelve ? 'se va' : 'llega'} ${fechaRelativa(dia, HOY).toLowerCase()}`
  }

  const sobre = (f: Fila) => {
    const { r, e, grupo } = f
    const quien = r ? quienDe(r, clientes) : 'Una reserva vieja o borrada'
    const deposito = depositoDe(negocio, r, e), loTiene = !!e?.datos.recibidoEl && deposito > 0
    const debe = grupo !== 'cerradas' ? debeDe(r) : 0
    const devuelto = grupo === 'cerradas' && e ? aDevolver(e.datos.deposito, e.datos.descuento) : 0
    return (
      <li key={f.clave}>
        <button type="button" className="ent-sobre" data-abierto={grupo === 'recibir' && loTiene} data-vacio={!loTiene || grupo === 'cerradas'} data-pedir={grupo === 'entregar' && !loTiene && deposito > 0}
          onClick={() => setVentana({ que: grupo === 'cerradas' ? 'cerrada' : grupo === 'recibir' || grupo === 'uso' ? 'recibir' : 'entregar', id: f.clave })}>
          {grupo === 'recibir' && loTiene && <i aria-hidden />}
          <b>{quien}</b>
          {r && <small>{unidadPorId(negocio, r.unidadId)?.nombre ?? ''}{grupo !== 'cerradas' && ` · ${cuando(f)}`}</small>}
          <strong>{grupo === 'cerradas' ? pesos(devuelto) : deposito > 0 ? pesos(deposito) : e ? 'Sin depósito' : '¿Depósito?'}</strong>
          <em>{grupo === 'cerradas' ? (e?.datos.descuento ? `Le descontaste ${pesos(e.datos.descuento)}` : e?.datos.devueltoEl ? `Devuelto el ${fechaCorta(e.datos.devueltoEl)}` : 'Sin nada que devolver') : grupo === 'entregar' && deposito > 0 && !loTiene ? 'Pedíselo y entregale' : grupo === 'proximas' && loTiene ? 'Ya te lo dejó' : grupo === 'uso' && !loTiene ? 'Ya tiene la llave' : grupo === 'recibir' && !loTiene ? 'Controlá y cerrá' : PALABRA[grupo]}</em>
          {debe > 0 && <small data-debe="true">Debe {pesos(debe)} del alquiler</small>}
        </button>
      </li>
    )
  }
  const grupo = (titulo: string, fs: Fila[], tope = 6) => fs.length > 0 && <section aria-label={titulo}><h2>{titulo}</h2><ul className="ent-sobres">{(todas ? fs : fs.slice(0, tope)).map(sobre)}</ul>{!todas && fs.length > tope && <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 46 }} onClick={() => setTodas(true)}>Ver los {fs.length}</button>}</section>
  const unidades = unidadesDe(negocio)
  const porVenir = deGrupo('proximas')
  const cerrada = ventana?.que === 'cerrada' && abierta?.e ? abierta : undefined
  const c = cerrada?.r ? clientePorId(cerrada.r.clienteId, clientes) : undefined

  return (
    <div className="rv-pagina res ent">
      <style>{CSS_RESUMEN + CSS_HOJA + CSS}</style>
      {ver === 'inventario' ? <Titular bajada="Con esta lista controlás cuando te devuelven la llave."><span className="rv-sr">{modulo.label}: </span>Lo que tiene que estar cuando se van</Titular> : <Titular bajada={<>{guardados.length > 0 ? `${cuenta(guardados.length, 'sobre', 'sobres')} para devolver. ` : ''}El depósito no es un ingreso: no suma en lo que cobraste.</>}>
        <span className="rv-sr">{modulo.label}: </span>{retenido > 0 ? `Tenés ${pesos(retenido)} que no son tuyos` : 'No tenés plata de nadie guardada'}
      </Titular>}
      <Opciones label="Qué ver" valor={ver} onChange={setVer} opciones={[{ id: 'sobres', label: 'Depósitos' }, { id: 'inventario', label: `Qué hay en cada ${palabras.unidad}` }]} />
      {ver === 'sobres' ? <>
        {inicial && <section aria-label="La reserva que estabas viendo"><h2>La que estabas viendo</h2><ul className="ent-sobres">{sobre(inicial)}</ul></section>}
        {(hoy.length > 0 || !inicial || !['recibir', 'entregar'].includes(inicial.grupo)) && <section aria-label="Para hoy">
          <h2>Para hoy{hoy.length > 0 && `: ${[reciben && `recibir ${reciben}`, entregan && `entregar ${entregan}`].filter(Boolean).join(' y ')}`}</h2>
          {hoy.length ? <ul className="ent-sobres">{hoy.map(sobre)}</ul> : <p className="res-sub">No hay nada para entregar ni recibir.</p>}
        </section>}
        {grupo('Están adentro', deGrupo('uso'))}
        {grupo('Ya te dejaron el depósito', porVenir.filter(f => f.e?.datos.recibidoEl))}
        {porVenir.some(f => !f.e?.datos.recibidoEl) && <section aria-label="Por venir"><h2>Por venir</h2><ul className="res-lista">{porVenir.filter(f => !f.e?.datos.recibidoEl).slice(0, todas ? undefined : 5).map(f => f.r && (
          <li key={f.clave} className="res-persona"><div><span><b>{quienDe(f.r, clientes)}</b><small>{unidadPorId(negocio, f.r.unidadId)?.nombre ?? ''} · {cuando(f)}</small></span></div><button type="button" className="rv-btn" onClick={() => setVentana({ que: 'entregar', id: f.clave })} aria-label={`Anotar el depósito de ${quienDe(f.r, clientes)}`}>Dejó el depósito</button></li>))}</ul>{!todas && porVenir.filter(f => !f.e?.datos.recibidoEl).length > 5 && <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 46 }} onClick={() => setTodas(true)}>Ver los {porVenir.filter(f => !f.e?.datos.recibidoEl).length}</button>}</section>}
        {grupo('Ya devueltos', deGrupo('cerradas'), 4)}
      </> : unidades.length === 0 ? <Vacio titulo={`Todavía no cargaste ${palabras.unidades}`} /> : (
        <ul className="res-lista">{unidades.map((u, i) => {
          const items = inventarioDe(u.id)?.datos.items ?? []
          return <li key={u.id}><button type="button" className="ent-lugar" onClick={() => setVentana({ que: 'inventario', id: u.id })} aria-label={`${items.length ? 'Cambiar' : 'Cargar'} qué hay en ${u.nombre}`}><Llavero i={i} sigla={siglaDeUnidad(u.nombre)} size={42} /><span><b>{u.nombre}</b>{items.length ? items.map(x => <span key={x.id}>{x.cantidad} {x.nombre}</span>) : 'Tocá para cargar qué hay'}</span></button></li>
        })}</ul>
      )}
      {ventana?.que === 'entregar' && abierta?.r && <VentanaEntregar p={p} r={abierta.r} e={abierta.e} onCerrar={() => setVentana(null)} />}
      {ventana?.que === 'recibir' && abierta?.e && <VentanaRecibir p={p} r={abierta.r} e={abierta.e} items={inventarioDe(abierta.r?.unidadId)?.datos.items ?? []} onCerrar={() => setVentana(null)} onListo={() => setVentana({ que: 'cerrada', id: abierta.clave })} />}
      {ventana?.que === 'inventario' && <VentanaInventario p={p} unidadId={ventana.id} inv={inventarioDe(ventana.id)} onCerrar={() => setVentana(null)} />}
      {cerrada?.e && <Pregunta titulo={aDevolver(cerrada.e.datos.deposito, cerrada.e.datos.descuento) > 0 ? `Le devolviste ${pesos(aDevolver(cerrada.e.datos.deposito, cerrada.e.datos.descuento))}` : 'Quedó cerrado'} volver="Listo" onVolver={() => setVentana(null)}
        texto={cerrada.e.datos.faltantes.length ? `Faltó o se rompió: ${faltantesTxt(cerrada.e.datos.faltantes)}.` : 'No faltó nada.'}
        respuestas={[
          ...(cerrada.e.datos.deposito > 0 ? [{ label: 'Mandarle el detalle', detalle: 'Se abre WhatsApp con el mensaje escrito.', Icon: MessageCircle, onElegir: () => { window.open(enlaceWhatsApp(c?.telefono ?? '', mensajeDevolucion(negocio, cerrada.e!.datos, c?.nombre ?? '')), '_blank', 'noopener') } }] : []),
          ...(cerrada.r ? [{ label: 'Ver la reserva', Icon: Eye, onElegir: () => p.onVerReserva(cerrada.r!.id) }] : []),
          { label: 'Me equivoqué, abrirlo otra vez', Icon: RotateCcw, onElegir: () => { const { devueltoEl: _x, ...datos } = cerrada.e!.datos; void _x; void p.cambiar(cerrada.e!, { estado: 'entregado', datos }, 'Devolución abierta otra vez').then(m => { if (m === null) setVentana(null) }) } },
        ]} />}
    </div>
  )
}
