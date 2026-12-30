// De la consulta al sí. Cada presupuesto mandado es un avioncito que vuela
// hasta el día que vence: se ve cuál está por caer sin leer una fecha. Aceptar
// un presupuesto no crea la reserva: la fecha se toma recién en el calendario.
import { useState, type CSSProperties } from 'react'
import { useRouter } from 'next/router'
import { CalendarPlus, Check, Eye, MessageCircle, Pencil, Plus, Printer, Send, Trash2, Undo2, X } from 'lucide-react'
import { diasEntre, fechaCorta, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Area, Campo, Nota } from '@/design-system/reservas/piezas'
import { HOY, capital, clientePorId, cuenta, palabrasDe, unidadPorId, unidadesDe, type Cliente, type Reserva } from '../../datos'
import { deTipo, type Registro } from '../../datos/registros'
import { CampoNumero, idNuevo } from '../configuracion/comun'
import { Pregunta, type Respuesta } from '../facil'
import { NuevaReserva } from '../Reservas'
import { CSS_RESUMEN, Titular } from '../resumen'
import { Botones, idCorto, type PropsModulo } from './comunes'
import { BotonCopiar, CSS_HOJA, Ventana, enlaceWhatsApp, imprimir } from './hojaComun'
import { esDeLaPersona } from './Packs'
import { esDeEmpresas, estaVencido, mensajePresupuesto, motivoDePasar, motivoDelPresupuesto, preciosDelNegocio, presupuestoParaImprimir, totalPresupuesto, type DatosPresupuesto, type EstadoPresupuesto, type ItemPresupuesto } from './presupuestoCuentas'

type Presupuesto = Registro<'presupuesto'>
const numeros = (t: string) => t.replace(/\D/g, '').slice(-8)
/** Con teléfono en los dos, manda el teléfono: dos personas pueden llamarse igual. */
const esElMismo = (d: DatosPresupuesto, c?: Cliente) => !!c && (numeros(d.telefono).length === 8 && numeros(c.telefono).length === 8 ? numeros(d.telefono) === numeros(c.telefono) : esDeLaPersona(d, c))
/** La reserva que salió de ese presupuesto: de la misma persona y el mismo día. Al cargarla desde acá, el presupuesto toma su día. */
export const reservaDe = (x: Presupuesto, reservas: Reserva[], clientes: Cliente[]) => (x.fecha ? reservas.find(r => r.estado !== 'cancelada' && (r.entrada ?? r.fecha) === x.fecha && esElMismo(x.datos, clientePorId(r.clienteId, clientes))) : undefined)
const QUEDO: Record<EstadoPresupuesto, string> = { consulta: 'Volvió a las consultas', enviado: 'Quedó como mandado', aceptado: '¡Dijo que sí!', perdido: 'Quedó como que no sale' }

const CSS = `
  .pre { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; } @media (min-width: 900px) { .pre { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  .pre-carta { appearance: none; width: 100%; border: 0; border-radius: 18px; padding: 15px 16px; background: var(--color-bg); color: var(--color-body); font: inherit; font-size: 14.5px; line-height: 1.35; text-align: left; cursor: pointer; display: block; } .dark .pre-carta { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .pre-carta:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  .pre-cab { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; } .pre-cab b { min-width: 0; font-size: 18px; line-height: 1.2; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; } .pre-cab strong { flex-shrink: 0; font-size: 18px; letter-spacing: -0.03em; color: var(--color-text); font-variant-numeric: tabular-nums; }
  /* El cielo: el avión avanza hacia el día que vence; vencido, está en el piso. */
  .pre-cielo { position: relative; padding-bottom: 14px; background: #12275A; color: #DCE8FF; } .dark .pre-cielo { background: #12275A; } .pre-cielo :is(b, strong) { color: #FFFFFF; }
  .pre-vuelo { position: relative; display: block; height: 54px; margin: 6px 6px 2px; } .pre-vuelo::before { content: ''; position: absolute; left: 0; right: 0; top: 34px; border-top: 3px dotted #5F7FBF; } .pre-vuelo::after { content: ''; position: absolute; right: -2px; top: 20px; width: 4px; height: 30px; border-radius: 2px; background: #FFFFFF; }
  .pre-vuelo svg { position: absolute; left: calc((100% - 46px) * var(--va)); top: 6px; width: 42px; height: 42px; }
  .pre-cielo[data-cayo='true'] .pre-vuelo svg { top: 16px; transform: rotate(38deg); }
  .pre-cielo em { font-style: normal; font-weight: 700; color: #FFFFFF; } .pre-cielo em > span { padding: 2px 8px; border-radius: 6px; background: #C8372D; }
  .pre-choca { display: block; width: fit-content; margin-top: 7px; padding: 4px 9px; border-radius: 7px; background: #C8372D; color: #FFFFFF; font-weight: 600; }
  .pre-si { border-radius: 18px; background: #D9F2E4; color: #1E4B36; padding: 15px 16px; font-size: 14.5px; line-height: 1.35; } .pre-si .pre-carta, .dark .pre-si .pre-carta { padding: 0; background: none; color: inherit; border-radius: 8px; } .pre-si :is(b, strong) { color: #0B3D27; } .pre-si .rv-btn { width: 100%; min-height: 50px; margin-top: 12px; border-radius: 13px; font-size: 16px; }
  .pre-items { list-style: none; margin: 0 0 14px; padding: 0; } .pre-items li { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--color-border); font-size: 15.5px; line-height: 1.35; color: var(--color-body); overflow-wrap: anywhere; } .pre-items b { flex-shrink: 0; color: var(--color-text); font-variant-numeric: tabular-nums; } .pre-items li:last-child { border: 0; font-size: 18px; font-weight: 700; color: var(--color-text); }
  .pre-precios { display: flex; flex-wrap: wrap; gap: 8px; } .pre-precios .rv-btn { min-height: 46px; height: auto; padding: 7px 12px; white-space: normal; text-align: left; font-size: 14.5px; line-height: 1.3; max-width: 100%; }
`
const Avion = () => <svg viewBox="0 0 42 42" aria-hidden><path d="M2 20 40 4 29 37 19 26z" fill="#FFFFFF" /><path d="M40 4 19 26l-1 11 5-7z" fill="#9DB6E6" /></svg>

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
  const [masPrecios, setMasPrecios] = useState(false)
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
    <Ventana titulo={pres ? 'Cambiar el presupuesto' : 'Nuevo presupuesto'} ancho={600} boton="Guardar" onCerrar={onCerrar} onGuardar={guardar} resumen={<>Total <b style={{ fontSize: 24, letterSpacing: '-0.03em' }}>{pesos(totalPresupuesto(d.items))}</b></>}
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
        : <Botones titulo={`¿Qué ${palabras.unidad}?`} columnas={2} valor={unidadId} onChange={setUnidadId} opciones={[...unidades.map(u => ({ id: u.id, label: u.nombre })), { id: '', label: 'No se sabe' }]} />)}
      {ese > 0 && <Nota tono="aviso"><span>Ese día ya hay {cuenta(ese, 'reserva', 'reservas')}{unidadId ? ` en ${unidadPorId(n, unidadId)?.nombre}` : ''}. Mirá el calendario antes de prometerlo.</span></Nota>}
      <h4>¿Qué incluye?</h4>
      {d.items.map((i, k) => (
        <div key={i.id} className="alm-renglon alm-renglon--item" role="group" aria-label={`Renglón ${k + 1}`}>
          <Campo label="Detalle" value={i.concepto} maxLength={120} onChange={v => tocar(i.id, { concepto: v })} />
          <CampoNumero label="Cantidad" min={1} valor={i.cantidad} onValor={v => tocar(i.id, { cantidad: v })} />
          <CampoNumero label="Precio" plata valor={i.precio} onValor={v => tocar(i.id, { precio: v })} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => set({ items: d.items.filter(x => x.id !== i.id) })} aria-label={`Sacar ${i.concepto || `el renglón ${k + 1}`}`}><Trash2 size={16} aria-hidden /></button>
        </div>
      ))}
      <div className="pre-precios" role="group" aria-label="Agregar de tus precios">
        {(masPrecios ? precios : precios.slice(0, 6)).map(x => <button key={x.concepto} type="button" className="rv-btn" onClick={() => agregar(x.concepto, x.precio)}><Plus size={16} aria-hidden /><span>{x.concepto} <b>{pesos(x.precio)}</b></span></button>)}
        {!masPrecios && precios.length > 6 && <button type="button" className="rv-btn" onClick={() => setMasPrecios(true)}>Ver todos tus precios</button>}
        <button type="button" className="rv-btn" onClick={() => agregar('', 0)}><Plus size={16} aria-hidden /> Otra cosa</button>
      </div>
      <Area label="Notas para el cliente" value={d.notas ?? ''} maxLength={600} onChange={v => set({ notas: v })} placeholder="Qué no incluye, cómo se paga, la seña." ayuda="Van en el mensaje y en la versión para imprimir." />
    </Ventana>
  )
}

function Ficha({ p, pres, onEditar, onCerrar, onReservar }: { p: PropsModulo; pres: Presupuesto; onEditar: () => void; onCerrar: () => void; onReservar: () => void }) {
  const cargada = reservaDe(pres, p.reservas, p.clientes)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [pide, setPide] = useState<'mandaste' | 'borrar' | null>(null)
  const d = pres.datos, total = totalPresupuesto(d.items), estado = pres.estado
  const mensaje = mensajePresupuesto(p.negocio, pres)
  const escribir = async (accion: () => Promise<string | null>, listo: () => void) => {
    if (guardando) return
    setError(''); setGuardando(true)
    const motivo = await accion()
    setGuardando(false)
    if (motivo === null) listo(); else setError(motivo)
  }
  const pasar = (a: EstadoPresupuesto) => {
    const no = motivoDePasar(pres, a)
    if (no) { setError(no); return }
    void escribir(() => p.cambiar(pres, { estado: a }, QUEDO[a]), () => (a === 'aceptado' ? setPide(null) : onCerrar()))
  }
  const alerta = error && <span role="alert" className="rv-error" style={{ display: 'block', marginTop: 8 }}>{error}</span>
  if (pide === 'borrar') return <Pregunta titulo="¿Borrar el presupuesto?" texto={<>No se puede deshacer.{alerta}</>} onVolver={() => { setError(''); setPide(null) }} respuestas={[{ label: 'Sí, borrarlo', peligro: true, Icon: Trash2, onElegir: () => void escribir(() => p.borrar(pres, 'Presupuesto borrado'), onCerrar) }]} />
  if (pide === 'mandaste') return <Pregunta titulo={`¿Se lo mandaste a ${d.clienteNombre}?`} texto={alerta || undefined} volver="Todavía no" onVolver={() => { setError(''); setPide(null) }} respuestas={[{ label: 'Sí, ya se lo mandé', detalle: 'Queda esperando respuesta.', Icon: Send, onElegir: () => pasar('enviado') }]} />
  const mandar: Respuesta = { label: estado === 'consulta' ? 'Mandárselo por WhatsApp' : 'Escribirle por WhatsApp', detalle: 'Se abre con el detalle escrito.', Icon: MessageCircle, onElegir: () => { window.open(enlaceWhatsApp(d.telefono, mensaje), '_blank', 'noopener'); if (estado === 'consulta') setPide('mandaste') } }
  const respuestas: Respuesta[] = [
    ...(cargada && estado === 'aceptado' ? [{ label: 'Ver la reserva', Icon: Eye, onElegir: () => p.onVerReserva(cargada.id) }] : []),
    ...(estado === 'aceptado' && !cargada ? [{ label: 'Cargar la reserva', detalle: 'Hasta que no la cargues, la fecha sigue libre.', Icon: CalendarPlus, onElegir: onReservar }] : []),
    ...(total > 0 && estado !== 'perdido' ? [mandar] : []),
    ...(total > 0 && estado === 'consulta' ? [{ label: 'Ya se lo mandé', Icon: Send, onElegir: () => pasar('enviado') }] : []),
    ...(total <= 0 ? [{ label: 'Ponerle precio', Icon: Pencil, onElegir: onEditar }] : []),
    ...(total > 0 && (estado === 'consulta' || estado === 'enviado') ? [{ label: 'Dijo que sí', Icon: Check, onElegir: () => pasar('aceptado') }] : []),
    ...(estado !== 'perdido' ? [{ label: estado === 'aceptado' ? 'Se cayó' : 'No sale', Icon: X, onElegir: () => pasar('perdido') }] : []),
    ...(estado === 'aceptado' || estado === 'perdido' ? [total > 0 ? { label: 'Volver a esperar respuesta', Icon: Undo2, onElegir: () => pasar('enviado') } : { label: 'Volver a las consultas', Icon: Undo2, onElegir: () => pasar('consulta') }] : []),
    ...(estado === 'enviado' ? [{ label: 'Todavía no se lo mandé', Icon: Undo2, onElegir: () => pasar('consulta') }] : []),
    ...(total > 0 ? [{ label: 'Imprimir o guardar en PDF', Icon: Printer, onElegir: () => setError(imprimir(`Presupuesto · ${d.evento}`, presupuestoParaImprimir(p.negocio, pres, HOY)) ?? '') }, { label: 'Cambiar los datos o el precio', Icon: Pencil, onElegir: onEditar }] : []),
    { label: 'Borrarlo', peligro: true, Icon: Trash2, onElegir: () => { setError(''); setPide('borrar') } },
  ]
  return (
    <Pregunta titulo={d.evento} volver="Cerrar" onVolver={onCerrar} respuestas={respuestas} texto={<>{[[d.empresa, d.clienteNombre].filter(Boolean).join(', '), d.telefono, pres.fecha && `para el ${fechaCorta(pres.fecha)}`, pres.recursoId && unidadPorId(p.negocio, pres.recursoId)?.nombre, d.invitados && cuenta(d.invitados, 'persona', 'personas'), d.cuit && `CUIT ${d.cuit}`, d.vence && `${d.vence < HOY ? 'venció' : 'vale hasta'} el ${fechaCorta(d.vence)}`].filter(Boolean).join(' · ')}{alerta}</>}>
      {d.items.length > 0 && <ul className="pre-items">{d.items.map(i => <li key={i.id}><span>{i.cantidad > 1 ? `${i.cantidad} × ` : ''}{i.concepto}</span><b>{pesos(i.cantidad * i.precio)}</b></li>)}<li><span>Total</span><b>{pesos(total)}</b></li></ul>}
      {d.notas && <p className="aln-guia" style={{ margin: '0 0 12px', whiteSpace: 'pre-line' }}>{d.notas}</p>}
      {total > 0 && <div style={{ marginBottom: 12 }}><BotonCopiar texto={mensaje} label="Copiar el mensaje" /></div>}
    </Pregunta>
  )
}

/** Lo que ya dice el presupuesto, para no copiarlo a mano en la reserva. */
function preDe(x: Presupuesto, p: PropsModulo) {
  const d = x.datos, total = totalPresupuesto(d.items), nota = [d.empresa, `Presupuesto: ${d.items.map(i => `${i.cantidad > 1 ? `${i.cantidad} × ` : ''}${i.concepto}`).join(', ')}`].filter(Boolean).join('. ').slice(0, 500)
  const persona = p.clientes.find(c => esElMismo(d, c)) ?? { id: idNuevo('ka'), nombre: d.clienteNombre, telefono: d.telefono }
  return { persona, nota, ...(total > 0 ? { acordado: total } : {}), ...(x.recursoId ? { unidadId: x.recursoId } : {}), ...(x.fecha ? { fecha: x.fecha, entrada: x.fecha } : {}), ...(d.invitados ? { huespedes: d.invitados } : {}), evento: { agasajado: d.evento, invitados: d.invitados ?? 0, notas: nota } }
}

export default function Presupuestos(p: PropsModulo) {
  const { modulo, registros } = p
  const router = useRouter()
  const todos = deTipo(registros, 'presupuesto')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ id?: string } | null>(null)
  const [mas, setMas] = useState(false)
  const suma = (xs: Presupuesto[]) => xs.reduce((s, x) => s + totalPresupuesto(x.datos.items), 0)
  // Los vencidos primero, después los que vencen antes. Los cerrados, del más nuevo al más viejo.
  const de = (e: EstadoPresupuesto) => todos.filter(x => x.estado === e).sort((a, b) => (e === 'aceptado' || e === 'perdido' ? b.creado.localeCompare(a.creado) : (a.datos.vence ?? '9').localeCompare(b.datos.vence ?? '9')))
  const consultas = de('consulta'), enviados = de('enviado'), aceptados = de('aceptado'), perdidos = de('perdido')
  // La fecha ya pasó: el sí ya fue fiesta.
  const cargadaDe = (x: Presupuesto) => reservaDe(x, p.reservas, p.clientes)
  const porCargar = aceptados.filter(x => !x.fecha || x.fecha >= HOY), sinCargar = porCargar.filter(x => !cargadaDe(x)), viejos = aceptados.filter(x => !porCargar.includes(x))
  const caidos = enviados.filter(x => estaVencido(x, HOY))
  const ficha = todos.find(x => x.id === abierto)
  /** Al calendario, donde se carga la reserva. Los datos de la dirección que son de otra ficha no viajan. */
  const irACargar = () => {
    const { de: _d, reserva: _r, cliente: _c, tab: _t, ...resto } = router.query
    void _d; void _r; void _c; void _t
    void router.push({ pathname: router.pathname, query: { ...resto, vista: 'reservas' } }, undefined, { shallow: true })
  }
  const [cargando, setCargando] = useState<Presupuesto | null>(null)
  const cargar = (x: Presupuesto) => { if (p.onReservar) { setAbierto(null); setCargando(x) } else irACargar() }
  const cargarla = async (x: Presupuesto, r: Reserva, c: Cliente) => {
    const motivo = await p.onReservar!(r, c)
    const dia = r.entrada ?? r.fecha
    if (motivo === null && dia && dia !== x.fecha) void p.cambiar(x, { fecha: dia })
    return motivo
  }
  /** Otro al que ya se le dijo que sí para ese día, en el mismo lugar o sin saber cuál. */
  const chocaCon = (x: Presupuesto) => (p.negocio.tipo !== 'cancha' && x.fecha && x.estado !== 'perdido' ? aceptados.find(y => y.id !== x.id && y.fecha === x.fecha && (!x.recursoId || !y.recursoId || x.recursoId === y.recursoId)) : undefined)
  const datosDe = (x: Presupuesto) => [x.datos.empresa || x.datos.clienteNombre, x.fecha && fechaCorta(x.fecha), x.datos.invitados && cuenta(x.datos.invitados, 'persona', 'personas')].filter(Boolean).join(' · ')
  const cab = (x: Presupuesto) => { const total = totalPresupuesto(x.datos.items), choca = chocaCon(x); return <><span className="pre-cab"><b>{x.datos.evento}</b><strong>{total > 0 ? pesos(total) : 'Sin precio'}</strong></span>{datosDe(x)}{choca && <span className="pre-choca">Ese día ya le dijiste que sí a {choca.datos.empresa || choca.datos.clienteNombre}</span>}</> }
  const vuelo = (x: Presupuesto) => {
    const cayo = estaVencido(x, HOY), vence = x.datos.vence, salio = x.creado.slice(0, 10)
    const total = vence && salio < vence ? diasEntre(salio, vence) : 0, quedan = vence ? diasEntre(HOY, vence) : null
    const va = cayo ? 1 : quedan === null ? 0.3 : total > 0 ? Math.max(0.04, Math.min(0.94, 1 - quedan / total)) : Math.max(0.04, 1 - quedan / 14)
    return (
      <li key={x.id}><button type="button" className="pre-carta pre-cielo" data-cayo={cayo} onClick={() => setAbierto(x.id)}>
        {cab(x)}
        <span className="pre-vuelo" style={{ '--va': va } as CSSProperties}><Avion /></span>
        {cayo ? <em><span>Vencido</span> el {fechaCorta(vence!)}</em> : <em>{quedan === null ? 'Sin vencimiento' : quedan === 0 ? 'Vence hoy' : quedan === 1 ? 'Vence mañana' : `Vence en ${quedan} días`}</em>}
      </button></li>
    )
  }
  const si = (x: Presupuesto, cargar_: boolean, hecha = cargadaDe(x)) => <li key={x.id} className="pre-si"><button type="button" className="pre-carta" onClick={() => setAbierto(x.id)}>{cab(x)}</button>{cargar_ && (hecha ? <button type="button" className="rv-btn" onClick={() => p.onVerReserva(hecha.id)}><Check size={19} aria-hidden /> Reserva cargada: verla</button> : <button type="button" className="rv-btn" onClick={() => cargar(x)} aria-label={`Cargar la reserva de ${x.datos.evento}`}><CalendarPlus size={19} aria-hidden /> Cargar la reserva</button>)}</li>
  const simple = (x: Presupuesto) => <li key={x.id}><button type="button" className="pre-carta" onClick={() => setAbierto(x.id)}>{cab(x)}{estaVencido(x, HOY) && <strong style={{ display: 'block', color: 'var(--chip-error-fg)' }}><span>Vencido</span></strong>}</button></li>

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS_HOJA + CSS}</style>
      <Titular bajada={!todos.length ? 'Cargá el primero apenas te consulten: lo mandás por WhatsApp y acá ves quién falta que conteste.' : consultas.length && enviados.length ? <>Y {enviados.length === 1 ? 'uno mandado espera' : `${enviados.length} mandados esperan`} respuesta, por <b>{pesos(suma(enviados))}</b>.</> : caidos.length ? `${cuenta(caidos.length, 'ya se venció', 'ya se vencieron')}: escribiles de nuevo.` : enviados.length ? <>Por <b>{pesos(suma(enviados))}</b>.</> : undefined}>
        <span className="rv-sr">{modulo.label}: </span>{!todos.length ? 'Todavía no hay presupuestos' : consultas.length ? `Te falta contestar ${cuenta(consultas.length, 'consulta', 'consultas')}` : enviados.length ? `${enviados.length === 1 ? 'Uno espera' : `${enviados.length} esperan`} respuesta` : sinCargar.length ? `Te falta cargar ${cuenta(sinCargar.length, 'reserva', 'reservas')}` : 'No hay nada esperando respuesta'}
      </Titular>
      {consultas.length > 0 && <section aria-label="Para contestar"><h2 style={{ marginTop: 0 }}>Para contestar</h2><ul className="pre">{consultas.map(simple)}</ul></section>}
      {enviados.length > 0 && <section aria-label="Esperan respuesta"><h2>Esperan respuesta</h2><ul className="pre">{enviados.map(vuelo)}</ul></section>}
      {porCargar.length > 0 && <section aria-label="Dijeron que sí"><h2>Dijeron que sí</h2>{sinCargar.length > 0 && <p className="res-sub" style={{ margin: '-4px 0 10px' }}>Aceptar no reserva la fecha: cargala para que nadie más la tome.</p>}<ul className="pre">{porCargar.map(x => si(x, true))}</ul></section>}
      {viejos.length + perdidos.length > 0 && <section aria-label="Terminados"><h2>Terminados</h2>{mas ? <ul className="pre">{viejos.map(x => si(x, false))}{perdidos.map(simple)}</ul> : <button type="button" className="rv-btn" style={{ minHeight: 46 }} onClick={() => setMas(true)}>Ver {[viejos.length && cuenta(viejos.length, 'que ya fue', 'que ya fueron'), perdidos.length && cuenta(perdidos.length, 'que no salió', 'que no salieron')].filter(Boolean).join(' y ')}</button>}</section>}
      <div className="res-pie"><button type="button" className="rv-btn rv-btn--primario" onClick={() => setEditor({})}><Plus size={20} aria-hidden /> Nuevo presupuesto</button></div>
      {ficha && !editor && <Ficha key={ficha.id} p={p} pres={ficha} onCerrar={() => setAbierto(null)} onEditar={() => setEditor({ id: ficha.id })} onReservar={() => cargar(ficha)} />}
      {cargando && p.onReservar && <NuevaReserva negocio={p.negocio} reservas={p.reservas} clientes={p.clientes} onReservar={(r, c) => cargarla(cargando, r, c)} onCerrar={() => setCargando(null)} pre={preDe(cargando, p)} />}
      {editor && <Editor p={p} pres={editor.id ? todos.find(x => x.id === editor.id) : undefined} onCerrar={() => setEditor(null)} />}
    </div>
  )
}
