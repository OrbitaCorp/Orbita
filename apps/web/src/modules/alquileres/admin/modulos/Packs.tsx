// Packs: horas (o usos, en un pelotero) pagadas por adelantado, y cuántas
// quedan. Lo que queda no se guarda: sale de restar los usos. La plata del pack
// va en su registro; no es un pago de ninguna reserva.
import { useState } from 'react'
import { CalendarClock, HandCoins, Hourglass, MessageCircle, Pencil, Plus } from 'lucide-react'
import { diasEntre, fechaCorta, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, FilaSwitch, Kpi, Modal, Nota, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, clientePorId, cuenta, fechaDeReserva, pagadoDe, unidadPorId, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { CSS_FILAS, Formulario } from './Consumos'
import { Cobrar, idCorto, type PropsModulo } from './comunes'

type Pack = Registro<'pack'>
type Uso = DatosDe['pack']['usos'][number]

// ─── Las cuentas ─────────────────────────────────────────────────────────────
const redondo = (n: number) => Math.round(n * 100) / 100
export const usadasDe = (p: Pick<DatosDe['pack'], 'usos'>) => redondo(p.usos.reduce((s, u) => s + u.horas, 0))
export const quedanDe = (p: Pick<DatosDe['pack'], 'horas' | 'usos'>) => Math.max(0, redondo(p.horas - usadasDe(p)))
/** El día que vence todavía se puede usar. */
export const vencidoEl = (p: Pick<DatosDe['pack'], 'vence'>, fecha: ISO) => !!p.vence && p.vence < fecha
export const horasDeReserva = (r: Pick<Reserva, 'inicio' | 'fin'>) => redondo(Math.max(0, (r.fin ?? 0) - (r.inicio ?? 0)) / 60)
/** Las reservas que ya se pagaron con un pack (de cualquiera). */
export const reservasConPack = (registros: Registro[]) => new Set(deTipo(registros, 'pack').flatMap(p => p.datos.usos.map(u => u.reservaId)).filter((x): x is string => !!x))

/** "1,5" o "1.5". Lo que no es un número vale 0. */
export const leerHoras = (s: string) => { const n = Number(s.trim().replace(',', '.')); return Number.isFinite(n) && n > 0 ? redondo(n) : 0 }

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
const numero = (s: string) => s.replace(/\D/g, '').slice(-8)
/** Si el pack es de esa persona: el mismo teléfono (los últimos ocho números) o el mismo nombre. */
export function esDeLaPersona(p: Pick<DatosDe['pack'], 'clienteNombre' | 'telefono'>, c: Pick<Cliente, 'nombre' | 'telefono'> | undefined): boolean {
  if (!c) return false
  const tel = numero(p.telefono)
  return (tel.length === 8 && tel === numero(c.telefono)) || (!!plano(p.clienteNombre) && plano(p.clienteNombre) === plano(c.nombre))
}

/** Las reservas de esa persona que se pueden pagar con el pack: sin cancelar, con algo por pagar y sin otro pack encima. */
export function reservasParaUsar(pack: Pack, registros: Registro[], reservas: Reserva[], clientes: Cliente[], hoy: ISO): Reserva[] {
  const tomadas = reservasConPack(registros)
  return reservas
    .filter(r => r.estado !== 'cancelada' && horasDeReserva(r) > 0 && fechaDeReserva(r) >= sumarDias(hoy, -45) && !tomadas.has(r.id)
      && (r.total === 0 || pagadoDe(r) < r.total) && esDeLaPersona(pack.datos, clientePorId(r.clienteId, clientes)))
    .sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)) || (a.inicio ?? 0) - (b.inicio ?? 0))
}

/** Por qué no se pueden descontar esas horas, o null. Un pack vencido avisa, pero no lo impide. */
export function motivoDeNoUsar(pack: Pick<Pack, 'datos'>, registros: Registro[], horas: number, u: Unidades, reservaId?: string): string | null {
  if (horas <= 0) return `Escribí ${u.cuantos} ${u.varios} usa.`
  if (reservaId && reservasConPack(registros).has(reservaId)) return 'Esa reserva ya se descontó de un pack.'
  const quedan = quedanDe(pack.datos)
  return horas > quedan ? `Le ${quedan === 1 ? 'queda' : 'quedan'} ${cuantas(quedan, u)}: no alcanza para ${cuantas(horas, u)}.` : null
}

export interface Unidades { uno: string; varios: string; pack: string; cuantos: 'cuántas' | 'cuántos'; las: 'las' | 'los' }
/** Un pelotero vende entradas, no horas. */
export const unidadesDePack = (rubro: string): Unidades => (rubro === 'pelotero' ? { uno: 'uso', varios: 'usos', pack: 'pase', cuantos: 'cuántos', las: 'los' } : { uno: 'hora', varios: 'horas', pack: 'pack', cuantos: 'cuántas', las: 'las' })
export const cuantas = (n: number, u: Unidades) => `${n.toLocaleString('es-AR')} ${n === 1 ? u.uno : u.varios}`

const SUGERIDOS: Record<string, [string, number][]> = {
  pelotero: [['5 entradas', 5], ['10 entradas', 10], ['20 entradas', 20]],
  cowork: [['Pack 10 horas', 10], ['Plan 20 horas', 20], ['Plan 40 horas', 40]],
}
export const packsSugeridos = (rubro: string): [string, number][] => SUGERIDOS[rubro] ?? [['5 horas', 5], ['10 horas', 10], ['20 horas', 20]]

export function estadoDePack(p: DatosDe['pack'], hoy: ISO): { tono: 'ok' | 'aviso' | 'error' | 'gris'; label: string; sirve: boolean } {
  if (quedanDe(p) === 0) return { tono: 'gris', label: 'Usado entero', sirve: false }
  if (vencidoEl(p, hoy)) return { tono: 'error', label: 'Vencido', sirve: false }
  const dias = p.vence ? diasEntre(hoy, p.vence) : null
  if (dias !== null && dias <= 7) return { tono: 'aviso', label: dias === 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `Vence en ${dias} días`, sirve: true }
  return { tono: 'ok', label: 'Al día', sirve: true }
}

// ─── La pantalla ─────────────────────────────────────────────────────────────
export default function Packs({ negocio, reservas, clientes, modulo, registros, crear, cambiar, borrar, onVerReserva }: PropsModulo) {
  const [form, setForm] = useState<Pack | 'nuevo' | null>(null)
  const [usando, setUsando] = useState<string | null>(null)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const u = unidadesDePack(negocio.rubro)
  const packs = deTipo(registros, 'pack').sort((a, b) => (a.datos.vence ?? '9999').localeCompare(b.datos.vence ?? '9999') || a.datos.clienteNombre.localeCompare(b.datos.clienteNombre))
  const porId = (id: string | null) => (id ? packs.find(p => p.id === id) : undefined)
  // Uno que ya no sirve pero no se cobró sigue arriba: falta la plata.
  const vigentes = packs.filter(p => estadoDePack(p.datos, HOY).sirve || !p.datos.pagado)
  const terminados = packs.filter(p => !vigentes.includes(p))
  const sirven = packs.filter(p => estadoDePack(p.datos, HOY).sirve)
  const sinCobrar = packs.filter(p => !p.datos.pagado)
  const pronto = sirven.filter(p => p.datos.vence && diasEntre(HOY, p.datos.vence) <= 7)
  const enUso = porId(usando), enCobro = porId(cobrando), detalle = porId(abierto)

  const fila = (p: Pack) => {
    const d = p.datos
    const e = estadoDePack(d, HOY)
    return (
      <div key={p.id} className="alm-fila">
        <span className="rv-item-cuerpo">
          <span className="rv-item-titulo">{d.clienteNombre}</span>
          <span className="rv-item-sub">{d.nombre} · {pesos(d.precio)}{d.vence ? ` · vence ${fechaCorta(d.vence)}` : ' · sin vencimiento'}</span>
          <span className="rv-item-sub"><b style={{ color: 'var(--color-text)' }}>{quedanDe(d) === 1 ? 'Queda' : 'Quedan'} {cuantas(quedanDe(d), u)}</b> de {d.horas.toLocaleString('es-AR')} · {d.usos.length ? `usó ${usadasDe(d).toLocaleString('es-AR')}` : 'sin usar'}</span>
        </span>
        <span className="alm-acciones">
          <Chip tono={e.tono}>{e.label}</Chip>
          {!d.pagado && <Chip tono="aviso">Sin pagar</Chip>}
          <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierto(p.id)} aria-label={`Ver el ${u.pack} de ${d.clienteNombre}`}>Ver</button>
          {!d.pagado && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setCobrando(p.id)} aria-label={`Cobrar el ${u.pack} de ${d.clienteNombre}`}>Cobrar</button>}
          {quedanDe(d) > 0 && <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => setUsando(p.id)} aria-label={`Usar ${u.varios} de ${d.clienteNombre}`}>Usar</button>}
        </span>
      </div>
    )
  }

  return (
    <div className="rv-pagina">
      <style>{CSS_FILAS}</style>
      <Encabezado titulo={modulo.label} bajada={u.pack === 'pase' ? 'Entradas pagadas por adelantado y cuántas quedan.' : modulo.para}
        acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setForm('nuevo')}><Plus size={16} aria-hidden /> {negocio.rubro === 'cowork' ? 'Nuevo plan o pack' : `Nuevo ${u.pack}`}</button>} />
      <div className="rv-kpis rv-kpis--3" style={{ marginBottom: 16 }}>
        <Kpi i={0} label={`${u.varios} por usar`} Icon={Hourglass} valor={redondo(sirven.reduce((s, p) => s + quedanDe(p.datos), 0)).toLocaleString('es-AR')} nota={`en ${cuenta(sirven.length, `${u.pack} vigente`, `${u.pack}s vigentes`)}`} />
        <Kpi i={1} label="Falta cobrar" Icon={HandCoins} tono={sinCobrar.length ? 'aviso' : 'ok'} valor={pesos(sinCobrar.reduce((s, p) => s + p.datos.precio, 0))} nota={sinCobrar.length ? cuenta(sinCobrar.length, `${u.pack} sin pagar`, `${u.pack}s sin pagar`) : 'todos pagados'} />
        <Kpi i={2} label="Vencen esta semana" Icon={CalendarClock} tono={pronto.length ? 'aviso' : undefined} valor={pronto.length} nota={`con ${u.varios} sin usar`} />
      </div>
      {packs.length === 0 ? <Vacio titulo={`Todavía no vendiste ningún ${u.pack}`} texto={`Anotá quién compró y ${u.cuantos} ${u.varios}, y desconta${u.las} a medida que ${u.las} usa.`} /> : (
        <div className="rv-pila">
          <Seccion titulo="Vigentes o sin cobrar">{vigentes.length ? <div className="rv-lista">{vigentes.map(fila)}</div> : <p className="rv-ayuda" style={{ margin: 0 }}>No hay ninguno.</p>}</Seccion>
          {terminados.length > 0 && <Seccion titulo="Vencidos o usados enteros"><div className="rv-lista">{terminados.map(fila)}</div></Seccion>}
        </div>
      )}

      {detalle && <Detalle pack={detalle} negocio={negocio} reservas={reservas} u={u} cambiar={cambiar} borrar={borrar} onVerReserva={onVerReserva} onEditar={() => { setAbierto(null); setForm(detalle) }} onCerrar={() => setAbierto(null)} />}
      {form && <FormPack pack={form === 'nuevo' ? null : form} negocio={negocio} clientes={clientes} u={u} crear={crear} cambiar={cambiar} onCerrar={() => setForm(null)} />}
      {enUso && <Usar pack={enUso} negocio={negocio} registros={registros} reservas={reservas} clientes={clientes} u={u} cambiar={cambiar} onCerrar={() => setUsando(null)} />}
      {enCobro && <Cobrar titulo={`Cobrarle a ${enCobro.datos.clienteNombre}`} bajada={enCobro.datos.nombre} monto={enCobro.datos.precio} onCerrar={() => setCobrando(null)}
        onCobrar={async metodo => (enCobro.datos.pagado ? null : cambiar(enCobro, { datos: { ...enCobro.datos, pagado: true, metodo } }, `Cobraste ${pesos(enCobro.datos.precio)}`))} />}
    </div>
  )
}

function Usar({ pack, negocio, registros, reservas, clientes, u, cambiar, onCerrar }: Pick<PropsModulo, 'negocio' | 'registros' | 'reservas' | 'clientes' | 'cambiar'> & { pack: Pack; u: Unidades; onCerrar: () => void }) {
  // Solo donde se reserva por hora: el pase de un pelotero es para la entrada, no para un cumpleaños.
  const suyas = negocio.tipo === 'cancha' ? reservasParaUsar(pack, registros, reservas, clientes, HOY) : []
  const [reservaId, setReservaId] = useState('')
  const [texto, setTexto] = useState('1')
  const [fecha, setFecha] = useState<ISO>(HOY)
  const r = suyas.find(x => x.id === reservaId)
  const horas = r ? horasDeReserva(r) : u.uno === 'uso' ? Math.floor(leerHoras(texto)) : leerHoras(texto)
  const dia = r ? fechaDeReserva(r) : fecha
  const motivo = motivoDeNoUsar(pack, registros, horas, u, r?.id)
  const quedan = quedanDe(pack.datos)
  const uso: Omit<Uso, 'id'> = { fecha: dia, horas, ...(r ? { reservaId: r.id } : {}) }
  return (
    <Formulario titulo={`Usar ${u.varios} de ${pack.datos.clienteNombre}`} bajada={`${pack.datos.nombre} · ${quedan === 1 ? 'queda' : 'quedan'} ${cuantas(quedan, u)}`} boton={motivo ? 'Descontar' : `Descontar ${cuantas(horas, u)}`} falta={motivo} onCerrar={onCerrar}
      onGuardar={() => cambiar(pack, { datos: { ...pack.datos, usos: [...pack.datos.usos, { id: idCorto(), ...uso }] } }, `Descontado. ${quedan - horas === 1 ? 'Queda' : 'Quedan'} ${cuantas(redondo(quedan - horas), u)}`)}>
      {negocio.tipo === 'cancha' && (suyas.length > 0
        ? <Selector label="¿Para qué reserva?" valor={reservaId} onChange={setReservaId} opciones={[{ id: '', label: 'Sin reserva' }, ...suyas.map(x => ({ id: x.id, label: `${fechaCorta(fechaDeReserva(x))}, ${hhmm(x.inicio ?? 0)} a ${hhmm(x.fin ?? 0)} · ${unidadPorId(negocio, x.unidadId)?.nombre ?? ''} · ${cuantas(horasDeReserva(x), u)}` }))]} />
        : <p className="rv-ayuda" style={{ margin: 0 }}>No tiene reservas sin pagar. Podés descontar horas igual.</p>)}
      {!r && (
        <div className="rv-dos">
          <Campo label={u.uno === 'uso' ? 'Cuántos usos' : 'Cuántas horas'} value={texto} onChange={setTexto} inputMode={u.uno === 'uso' ? 'numeric' : 'decimal'} ayuda={u.uno === 'uso' ? undefined : 'Una hora y media es 1,5.'} />
          <Campo label="Qué día" type="date" value={fecha} max={HOY} onChange={v => { if (v) setFecha(v) }} />
        </div>
      )}
      {r && pagadoDe(r) > 0 && <Nota tono="aviso">De esa reserva ya pagó {pesos(pagadoDe(r))}. Si la cubrís con el {u.pack}, esa plata queda a su favor: arreglala con esa persona.</Nota>}
      {vencidoEl(pack.datos, dia) && <Nota tono="aviso">{vencidoEl(pack.datos, HOY) ? `Este ${u.pack} venció el ${fechaCorta(pack.datos.vence!)}.` : `Este ${u.pack} vence el ${fechaCorta(pack.datos.vence!)}, antes de esa reserva.`} Podés descontar igual.</Nota>}
    </Formulario>
  )
}

function Detalle({ pack, negocio, reservas, u, cambiar, borrar, onVerReserva, onEditar, onCerrar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'cambiar' | 'borrar' | 'onVerReserva'> & { pack: Pack; u: Unidades; onEditar: () => void; onCerrar: () => void }) {
  const [error, setError] = useState('')
  const d = pack.datos
  const quedan = quedanDe(d)
  const wa = linkWhatsApp(d.telefono, `Hola ${d.clienteNombre.split(' ')[0]}, te escribimos de ${negocio.nombre}. De tu ${u.pack} «${d.nombre}» ${quedan === 1 ? 'te queda' : 'te quedan'} ${cuantas(quedan, u)}${d.vence ? `. ${vencidoEl(d, HOY) ? 'Venció' : 'Vence'} el ${fechaCorta(d.vence)}` : ''}.${d.pagado ? '' : ` Falta pagar ${pesos(d.precio)}.`}`)
  const deshacer = async (id: string) => setError((await cambiar(pack, { datos: { ...d, usos: d.usos.filter(x => x.id !== id) } }, `Devuelto al ${u.pack}`)) ?? '')
  const quitar = async () => { const m = await borrar(pack, `${u.pack === 'pase' ? 'Pase' : 'Pack'} borrado`); if (m === null) onCerrar(); else setError(m) }
  return (
    <Modal titulo={d.clienteNombre} bajada={`${d.nombre} · ${pesos(d.precio)} · ${d.pagado ? `pagado${d.metodo ? ` (${METODOS_DE_PAGO.find(m => m.id === d.metodo)?.label.toLowerCase()})` : ''}` : 'sin pagar'}`} ancho={560} onCerrar={onCerrar} pie={<>
      {wa && <a className="rv-btn rv-modal-izq" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden /> Contarle cuánto queda</a>}
      <button type="button" className="rv-btn" onClick={onEditar}><Pencil size={15} aria-hidden /> Editar</button>
      <button type="button" className="rv-btn" onClick={onCerrar}>Cerrar</button>
    </>}>
      <p style={{ margin: '0 0 6px', fontSize: 14 }}>Compró {cuantas(d.horas, u)}, usó {usadasDe(d).toLocaleString('es-AR')} y {quedan === 1 ? 'queda' : 'quedan'} <b>{quedan.toLocaleString('es-AR')}</b>. {d.vence ? `${vencidoEl(d, HOY) ? 'Venció' : 'Vence'} el ${fechaCorta(d.vence)}.` : 'No vence.'}</p>
      {wa && <p className="rv-ayuda" style={{ margin: '0 0 12px' }}>El mensaje no se manda solo: se abre WhatsApp con el texto escrito.</p>}
      <div className="rv-rotulo">Lo que usó</div>
      {d.usos.length === 0 ? <p className="rv-ayuda" style={{ margin: '8px 0' }}>Todavía nada.</p> : (
        <div className="rv-lista">
          {[...d.usos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(x => {
            const r = x.reservaId ? reservas.find(y => y.id === x.reservaId) : undefined
            return (
              <div key={x.id} className="alm-fila">
                <span className="rv-item-cuerpo">
                  <span className="rv-item-titulo">{fechaCorta(x.fecha)} · {cuantas(x.horas, u)}</span>
                  <span className="rv-item-sub">{r ? `${unidadPorId(negocio, r.unidadId)?.nombre ?? ''}, ${hhmm(r.inicio ?? 0)} a ${hhmm(r.fin ?? 0)}` : x.reservaId ? 'Una reserva anterior' : 'Sin reserva'}{r?.estado === 'cancelada' && <> · <span className="alm-falta">se canceló: podés deshacer el uso</span></>}</span>
                </span>
                <span className="alm-acciones">
                  {r && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(r.id)}>Ver reserva</button>}
                  <BotonConfirmar pregunta={`¿Devolver ${cuantas(x.horas, u)}?`} si="Sí, deshacer" onConfirmar={() => { void deshacer(x.id) }}>Deshacer</BotonConfirmar>
                </span>
              </div>
            )
          })}
        </div>
      )}
      {error && <p role="alert" className="rv-error">{error}</p>}
      {/* Solo uno cargado por error: con usos o cobrado, es historia. */}
      {d.usos.length === 0 && !d.pagado && <div style={{ marginTop: 12 }}><BotonConfirmar pregunta={`¿Borrar este ${u.pack}?`} si="Sí, borrar" className="rv-btn rv-btn--sm rv-btn--peligro" onConfirmar={() => { void quitar() }}>Borrar {u.pack}</BotonConfirmar></div>}
    </Modal>
  )
}

/** Lo que costarían sueltas, con la tarifa más barata. Solo donde se cobra por hora. */
export const sueltasDesde = (n: Pick<NegocioAlquiler, 'tipo' | 'unidades'>, horas: number) =>
  n.tipo === 'cancha' && n.unidades.length && horas > 0 ? Math.min(...n.unidades.map(x => x.tarifaHora)) * horas : 0

function FormPack({ pack, negocio, clientes, u, crear, cambiar, onCerrar }: Pick<PropsModulo, 'negocio' | 'clientes' | 'crear' | 'cambiar'> & { pack: Pack | null; u: Unidades; onCerrar: () => void }) {
  const sugeridos = packsSugeridos(negocio.rubro)
  const [v, setV] = useState(() => ({
    clienteNombre: pack?.datos.clienteNombre ?? '', telefono: pack?.datos.telefono ?? '', nombre: pack?.datos.nombre ?? sugeridos[1][0], horas: pack?.datos.horas ?? sugeridos[1][1],
    precio: pack?.datos.precio ?? 0, vence: pack ? pack.datos.vence ?? '' : sumarDias(HOY, 60),
  }))
  const [clienteId, setClienteId] = useState('')
  const [pago, setPago] = useState(false)
  const [metodo, setMetodo] = useState<MetodoDePago>('TRANSFERENCIA')
  const poner = (c: Partial<typeof v>) => setV(a => ({ ...a, ...c }))
  const usadas = pack ? usadasDe(pack.datos) : 0
  const sueltas = sueltasDesde(negocio, v.horas)
  const falta = !v.clienteNombre.trim() ? 'Escribí a nombre de quién es.' : !v.nombre.trim() ? `Ponele un nombre al ${u.pack}.` : v.horas <= 0 ? `Escribí ${u.cuantos} ${u.varios} tiene.`
    : v.horas < usadas ? `Ya usó ${cuantas(usadas, u)}: no puede tener menos.` : null
  const guardar = () => {
    const base = { clienteNombre: v.clienteNombre.trim(), telefono: v.telefono.trim(), nombre: v.nombre.trim(), horas: v.horas, precio: v.precio, ...(v.vence ? { vence: v.vence } : {}) }
    if (pack) return cambiar(pack, { datos: { ...base, pagado: pack.datos.pagado, ...(pack.datos.metodo ? { metodo: pack.datos.metodo } : {}), usos: pack.datos.usos } }, 'Cambios guardados')
    return crear({ tipo: 'pack', datos: { ...base, pagado: pago || v.precio === 0, ...(pago && v.precio > 0 ? { metodo } : {}), usos: [] } }, `${u.pack === 'pase' ? 'Pase' : 'Pack'} anotado`)
  }
  return (
    <Formulario titulo={pack ? `Editar ${u.pack}` : `Nuevo ${u.pack}`} boton="Guardar" falta={falta} onGuardar={guardar} onCerrar={onCerrar} ancho={540}>
      {!pack && clientes.length > 0 && <Selector label="¿De quién es?" valor={clienteId} opciones={[{ id: '', label: 'Alguien nuevo' }, ...[...clientes].sort((a, b) => a.nombre.localeCompare(b.nombre)).map(c => ({ id: c.id, label: c.nombre }))]}
        onChange={id => { setClienteId(id); const c = clientePorId(id, clientes); poner({ clienteNombre: c?.nombre ?? '', telefono: c?.telefono ?? '' }) }} />}
      <div className="rv-dos">
        <Campo label="Nombre" value={v.clienteNombre} maxLength={80} onChange={x => poner({ clienteNombre: x })} />
        <Campo label="Teléfono" type="tel" inputMode="tel" value={v.telefono} maxLength={40} onChange={x => poner({ telefono: x })} ayuda={negocio.tipo === 'cancha' ? 'Con el de sus reservas, las encontramos.' : undefined} />
      </div>
      {!pack && <div className="rv-fila" role="group" aria-label="Sugeridos">{sugeridos.map(([nombre, horas]) => <button key={nombre} type="button" className="rv-chip" aria-pressed={v.nombre === nombre && v.horas === horas} onClick={() => poner({ nombre, horas })}>{nombre}</button>)}</div>}
      <div className="rv-dos">
        <Campo label={`Nombre del ${u.pack}`} value={v.nombre} maxLength={60} onChange={x => poner({ nombre: x })} />
        <CampoNumero label={u.uno === 'uso' ? 'Usos' : 'Horas'} valor={v.horas} onValor={x => poner({ horas: x })} />
        <CampoNumero label="Precio" plata valor={v.precio} onValor={x => poner({ precio: x })} ayuda={pack?.datos.pagado ? 'Ya está pagado: cambiarlo no registra otro cobro.' : sueltas ? `Sueltas saldrían desde ${pesos(sueltas)}.` : undefined} />
        <Campo label="Vence" type="date" value={v.vence} onChange={x => poner({ vence: x })} ayuda="Vacío: no vence." />
      </div>
      {!pack && v.precio > 0 && <FilaSwitch titulo="Ya lo pagó" on={pago} onChange={setPago} />}
      {!pack && v.precio > 0 && pago && <Selector label="¿Cómo pagó?" valor={metodo} onChange={setMetodo} opciones={METODOS_DE_PAGO} />}
    </Formulario>
  )
}
