// La hoja de preparación: una por reserva, con lo que hay que saber y lo que
// hay que tener listo. Se mira por día y se imprime para el equipo. Las
// alergias van siempre arriba y marcadas: un error ahí es grave.
import { useState } from 'react'
import { Check, ClipboardList, Pencil, Phone, Plus, Printer, Trash2, TriangleAlert } from 'lucide-react'
import { fechaLarga, fechaRelativa, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { Area, Campo, Chip, Encabezado, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, cuenta, fechaDeReserva, salonDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../../datos'
import { linkLlamar } from '../../datos/textos'
import { deReserva, deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { BotonConfirmar } from '../piezas'
import { dondeYCuando, idCorto, quienDe, type PropsModulo } from './comunes'
import { CSS_HOJA, Ventana, esc, imprimir } from './hojaComun'
import { alternarTarea, camposDeHoja, estadoDeHoja, moldeDeHoja, pendientesDe, pideAlergias, sinAlergias, telefonosDe } from './hojaCampos'

type DatosHoja = DatosDe['hoja']
export type CuandoHoja = 'hoy' | 'manana' | 'proximos'
const DIAS_PROXIMOS = 30

/** Las reservas de hoy, de mañana o de los 30 días que siguen, por día y hora. */
export function reservasPara(cuando: CuandoHoja, reservas: Reserva[], hoy: ISO): Reserva[] {
  const manana = sumarDias(hoy, 1)
  const va = (f: ISO) => (cuando === 'hoy' ? f === hoy : cuando === 'manana' ? f === manana : f > manana && f <= sumarDias(hoy, DIAS_PROXIMOS))
  return reservas.filter(r => r.estado !== 'cancelada' && va(fechaDeReserva(r)))
    .sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)) || (a.inicio ?? 0) - (b.inicio ?? 0))
}
/** Una hoja nueva: con lo que la reserva ya dice y las tareas que se sugieren. */
export function hojaNueva(rubro: string, r: Reserva, cliente?: Cliente): DatosHoja {
  const m = moldeDeHoja(rubro)
  const tiene = (id: string) => m.campos.some(c => c.id === id)
  const personas = r.evento?.invitados ?? r.huespedes
  return {
    campos: { ...(tiene('personas') && personas ? { personas: String(personas) } : {}), ...(tiene('contacto') && cliente ? { contacto: [cliente.nombre, cliente.telefono].filter(Boolean).join(' · ') } : {}) },
    tareas: m.tareas.map(texto => ({ id: idCorto(), texto, hecha: false })),
  }
}
/** Lo que se contrató y se anotó en la reserva, para no buscarlo en otra pantalla. */
export function deLaReserva(n: NegocioAlquiler, r: Reserva, registros: Registro[]): { k: string; v: string }[] {
  const equipos = new Map(deTipo(registros, 'equipo').map(e => [e.id, e.datos.nombre]))
  const usos = deReserva(registros, 'uso', r.id).filter(u => u.estado === 'pedido').map(u => `${u.datos.cantidad} ${equipos.get(u.datos.equipoId) ?? 'equipo'}`)
  const extras = r.extras.map(id => n.extras.find(x => x.id === id)?.nombre).filter(Boolean)
  const nota = [r.evento?.notas, r.nota].filter(Boolean).join('\n')
  return [
    { k: 'Paquete', v: salonDe(n, r.unidadId)?.paquetes.find(x => x.id === r.paqueteId)?.nombre ?? '' }, { k: 'Extras', v: extras.join(', ') },
    { k: 'Equipos pedidos', v: usos.join(', ') }, { k: 'Nota de la reserva', v: nota },
  ].filter(x => x.v)
}

const horaDe = (r: Reserva) => (r.inicio !== undefined ? `${hhmm(r.inicio)} a ${hhmm(r.fin ?? r.inicio)}` : '')
/** La hoja de cada reserva, para imprimir. Sin plata: la lee el equipo. */
export function hojasParaImprimir(n: NegocioAlquiler, titulo: string, reservas: Reserva[], clientes: Cliente[], registros: Registro[]): string {
  const secciones = reservas.map(r => {
    const h = deReserva(registros, 'hoja', r.id)[0]
    const campos = h ? camposDeHoja(n.rubro, h.datos.campos).filter(c => h.datos.campos[c.id]?.trim() && c.id !== 'alergias') : []
    const alergias = h?.datos.campos.alergias?.trim()
    const cliente = clientePorId(r.clienteId, clientes)
    const personas = r.evento?.invitados ? ` · ${cuenta(r.evento.invitados, 'invitado', 'invitados')}` : ''
    return `<section><h2>${esc(quienDe(r, clientes))}</h2><p>${esc(dondeYCuando(n, r))}${esc(personas)}</p>`
      + (cliente ? `<p class="gris">${esc(cliente.nombre)} · ${esc(cliente.telefono)}</p>` : '')
      + (alergias ? `<p class="alergia">ALERGIAS: ${esc(alergias)}</p>` : pideAlergias(n.rubro) ? '<p class="alergia">ALERGIAS: sin anotar. Preguntar.</p>' : '')
      + campos.map(c => `<p class="pre"><b>${esc(c.label)}:</b> ${esc(h.datos.campos[c.id])}</p>`).join('')
      + deLaReserva(n, r, registros).map(x => `<p class="pre"><b>${esc(x.k)}:</b> ${esc(x.v)}</p>`).join('')
      + (h ? `<ul>${h.datos.tareas.map(t => `<li>${t.hecha ? '☑' : '☐'} ${esc(t.texto)}</li>`).join('')}</ul>` : '<p class="gris">Todavía sin hoja.</p>') + '</section>'
  }).join('')
  return `<h1>${esc(titulo)}</h1><p class="gris">${esc(n.nombre)}</p>${secciones}`
}

function VentanaHoja({ p, r, hoja, onCerrar }: { p: PropsModulo; r: Reserva; hoja?: Registro<'hoja'>; onCerrar: () => void }) {
  const [inicial] = useState(() => hoja?.datos ?? hojaNueva(p.negocio.rubro, r, clientePorId(r.clienteId, p.clientes)))
  const [campos, setCampos] = useState(inicial.campos)
  const [tareas, setTareas] = useState(inicial.tareas)
  const poner = (id: string, v: string) => setCampos(c => ({ ...c, [id]: v }))
  const faltan = moldeDeHoja(p.negocio.rubro).tareas.filter(t => !tareas.some(x => x.texto === t))
  const agregar = (texto: string) => setTareas(ts => [...ts, { id: idCorto(), texto, hecha: false }])
  const guardar = () => {
    const limpias = tareas.filter(t => t.texto.trim()).map(t => ({ ...t, texto: t.texto.trim() }))
    const datos: DatosHoja = { campos: Object.fromEntries(Object.entries(campos).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])), tareas: limpias }
    return hoja ? p.cambiar(hoja, { datos, estado: estadoDeHoja(limpias, hoja.estado) }, 'Hoja guardada') : p.crear({ tipo: 'hoja', reservaId: r.id, estado: estadoDeHoja(limpias), datos }, 'Hoja armada')
  }
  return (
    <Ventana titulo={hoja ? 'Cambiar la hoja' : 'Armar la hoja'} bajada={`${quienDe(r, p.clientes)} · ${dondeYCuando(p.negocio, r)}`} boton={hoja ? 'Guardar' : 'Armar hoja'} onCerrar={onCerrar} onGuardar={guardar}>
      {/* Lo que ya estaba cuando se abrió: si se borra un dato de otra clave, su campo no desaparece mientras se escribe. */}
      {camposDeHoja(p.negocio.rubro, inicial.campos).map(c => {
        const comun = { label: c.label, ayuda: c.ayuda, value: campos[c.id] ?? '', onChange: (v: string) => poner(c.id, v), maxLength: c.largo ? 600 : 200 }
        return (
          <div key={c.id}>
            {c.largo ? <Area {...comun} /> : <Campo {...comun} inputMode={c.id === 'personas' ? 'numeric' : undefined} />}
            {c.opciones && <div className="rv-fila" role="group" aria-label={`Opciones para ${c.label.toLowerCase()}`} style={{ gap: 6, marginTop: 8 }}>{c.opciones.map(o => <button key={o} type="button" className="rv-chip rv-chip--borde" aria-pressed={campos[c.id] === o} onClick={() => poner(c.id, o)}>{o}</button>)}</div>}
          </div>
        )
      })}
      <h3 className="rv-h3">Qué hay que tener listo</h3>
      {tareas.map((t, i) => (
        <div key={t.id} className="alm-renglon" style={{ gridTemplateColumns: 'minmax(0, 1fr) 40px' }}>
          <Campo label={`Tarea ${i + 1}`} value={t.texto} maxLength={120} onChange={v => setTareas(ts => ts.map(x => (x.id === t.id ? { ...x, texto: v } : x)))} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => setTareas(ts => ts.filter(x => x.id !== t.id))} aria-label={`Sacar la tarea ${i + 1}`}><Trash2 size={16} aria-hidden /></button>
        </div>
      ))}
      <div className="rv-fila" style={{ gap: 8 }}>
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => agregar('')}><Plus size={15} aria-hidden /> Agregar tarea</button>
        {faltan.map(t => <button key={t} type="button" className="rv-chip rv-chip--borde" onClick={() => agregar(t)}>+ {t}</button>)}
      </div>
    </Ventana>
  )
}

function Ficha({ p, r, hoja, conDia, onEditar }: { p: PropsModulo; r: Reserva; hoja?: Registro<'hoja'>; conDia?: boolean; onEditar: () => void }) {
  const { negocio: n, clientes } = p
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const quien = quienDe(r, clientes)
  const cliente = clientePorId(r.clienteId, clientes)
  const campos = hoja?.datos.campos ?? {}
  const tareas = hoja?.datos.tareas ?? []
  const faltan = pendientesDe(tareas)
  const alergias = campos.alergias?.trim() ?? ''
  // De a una: dos toques seguidos sobre la misma hoja pisarían el primero.
  const guardar = async (c: Parameters<typeof p.cambiar<'hoja'>>[1], texto?: string) => {
    if (!hoja) return
    setGuardando(true); setError('')
    setError(await p.cambiar(hoja, c, texto) ?? '')
    setGuardando(false)
  }
  const listo = () => { const ts = tareas.map(t => ({ ...t, hecha: true })); void guardar({ estado: 'lista', ...(hoja && faltan ? { datos: { ...hoja.datos, tareas: ts } } : {}) }, 'Todo listo') }
  const datos = [...camposDeHoja(n.rubro, campos).filter(c => c.id !== 'alergias' && campos[c.id]?.trim()).map(c => ({ k: c.label, v: campos[c.id] })), ...deLaReserva(n, r, p.registros)]
  return (
    <section className="rv-card rv-card--pad" aria-label={quien}>
      <div className="alm-cab">
        <div>
          <h2 className="rv-h2">{quien}</h2>
          <p className="rv-ayuda" style={{ margin: '3px 0 0' }}>{[conDia && fechaRelativa(fechaDeReserva(r), HOY), horaDe(r), unidadPorId(n, r.unidadId)?.nombre, r.evento?.invitados && cuenta(r.evento.invitados, 'invitado', 'invitados')].filter(Boolean).join(' · ')}</p>
          {cliente && cliente.nombre !== quien && <p className="rv-ayuda" style={{ margin: '2px 0 0' }}>{cliente.nombre} · {cliente.telefono}</p>}
        </div>
        <Chip tono={!hoja ? 'gris' : hoja.estado === 'lista' ? 'ok' : 'aviso'}>{!hoja ? 'Sin hoja' : hoja.estado === 'lista' ? 'Todo listo' : faltan ? `${faltan === 1 ? 'Falta' : 'Faltan'} ${faltan} de ${tareas.length}` : 'Sin terminar'}</Chip>
      </div>
      {hoja && (alergias || pideAlergias(n.rubro)) && (sinAlergias(alergias)
        ? <p className="alm-txt" style={{ marginTop: 12 }}><b>Alergias:</b> ninguna</p>
        : <p className="alm-alergia" data-vacia={!alergias || undefined}><TriangleAlert size={16} aria-hidden style={{ verticalAlign: '-3px' }} /> <b>Alergias:</b> {alergias || 'sin anotar. Preguntá antes del evento.'}</p>)}
      {datos.length > 0 && <dl className="alm-datos">{datos.map(x => <div key={x.k}><dt>{x.k}</dt><dd>{x.v}</dd></div>)}</dl>}
      {campos.proveedores && telefonosDe(campos.proveedores).length > 0 && (
        <div className="alm-botones">{telefonosDe(campos.proveedores).map(t => <a key={t.telefono} className="rv-btn rv-btn--sm" href={linkLlamar(t.telefono) ?? undefined}><Phone size={14} aria-hidden /> Llamar a {t.nombre}</a>)}</div>
      )}
      {tareas.length > 0 && (
        <ul className="alm-tareas" aria-label="Qué hay que tener listo" aria-busy={guardando}>
          {tareas.map(t => <li key={t.id}><label><input type="checkbox" checked={t.hecha} disabled={guardando} onChange={() => { const ts = alternarTarea(tareas, t.id); if (hoja) void guardar({ datos: { ...hoja.datos, tareas: ts }, estado: estadoDeHoja(ts) }) }} /><span>{t.texto}</span></label></li>)}
        </ul>
      )}
      {error && <p className="rv-error" role="alert" style={{ margin: '8px 0 0' }}>{error}</p>}
      <div className="alm-botones">
        {!hoja && <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={onEditar} aria-label={`Armar la hoja de ${quien}`}><ClipboardList size={14} aria-hidden /> Armar hoja</button>}
        {hoja && hoja.estado !== 'lista' && (faltan
          ? <BotonConfirmar pregunta={`¿Marcar ${faltan === 1 ? 'la que falta' : `las ${faltan} que faltan`}?`} si="Sí, está todo" onConfirmar={listo}><Check size={14} aria-hidden /> Todo listo</BotonConfirmar>
          : <button type="button" className="rv-btn rv-btn--sm" disabled={guardando} onClick={listo}><Check size={14} aria-hidden /> Todo listo</button>)}
        {hoja && <button type="button" className="rv-btn rv-btn--sm" onClick={onEditar} aria-label={`Cambiar la hoja de ${quien}`}><Pencil size={14} aria-hidden /> Cambiar</button>}
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => p.onVerReserva(r.id)} aria-label={`Ver la reserva de ${quien}`}>Ver reserva</button>
      </div>
    </section>
  )
}

export default function Hoja(p: PropsModulo) {
  const { negocio, reservas, clientes, modulo, registros, reservaInicial } = p
  const inicial = reservas.find(r => r.id === reservaInicial)
  const [cuando, setCuando] = useState<CuandoHoja>(() => (['hoy', 'manana', 'proximos'] as const).find(c => inicial && reservasPara(c, [inicial], HOY).length) ?? 'hoy')
  const [editando, setEditando] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [tope, setTope] = useState(20)
  const hojaDe = (r: Reserva) => deReserva(registros, 'hoja', r.id)[0]
  const lista = reservasPara(cuando, reservas, HOY)
  const visibles = lista.filter(r => r !== inicial).slice(0, tope)
  const sinHoja = lista.filter(r => !hojaDe(r)).length
  const listas = lista.filter(r => hojaDe(r)?.estado === 'lista').length
  const cosas = lista.reduce((s, r) => s + pendientesDe(hojaDe(r)?.datos.tareas ?? []), 0)
  const editada = editando ? reservas.find(r => r.id === editando) : undefined
  const titulo = cuando === 'proximos' ? 'Los próximos 30 días' : fechaLarga(cuando === 'hoy' ? HOY : sumarDias(HOY, 1))
  const mandarAImprimir = () => setError(imprimir(`${modulo.label} · ${titulo}`, hojasParaImprimir(negocio, `${modulo.label} · ${titulo}`, lista, clientes, registros)) ?? '')
  const vacio = cuando === 'hoy' ? 'Hoy no hay reservas' : cuando === 'manana' ? 'Mañana no hay reservas' : 'No hay reservas en los próximos 30 días'
  return (
    <div className="rv-pagina">
      <style>{CSS_HOJA}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} acciones={cuando !== 'proximos' && lista.length > 0 && <button type="button" className="rv-btn" onClick={mandarAImprimir}><Printer size={16} aria-hidden /> Imprimir {cuando === 'hoy' ? 'lo de hoy' : 'lo de mañana'}</button>} />
      <div className="rv-pila" style={{ gap: 16 }}>
        <div className="rv-entre">
          <Segmentado label="Qué día" valor={cuando} onChange={c => { setCuando(c); setTope(20) }} opciones={[{ id: 'hoy', label: 'Hoy' }, { id: 'manana', label: 'Mañana' }, { id: 'proximos', label: 'Próximos' }]} />
          {lista.length > 0 && <span className="rv-ayuda" role="status">{[cuenta(lista.length, 'reserva', 'reservas'), listas > 0 && cuenta(listas, 'lista', 'listas'), cosas > 0 && cuenta(cosas, 'cosa por hacer', 'cosas por hacer'), sinHoja > 0 && `${sinHoja} sin hoja`].filter(Boolean).join(' · ')}</span>}
        </div>
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
        {inicial && <div><p className="rv-rotulo" style={{ margin: '0 0 8px' }}>La reserva que estabas viendo</p><Ficha p={p} r={inicial} hoja={hojaDe(inicial)} conDia onEditar={() => setEditando(inicial.id)} /></div>}
        {lista.length === 0 && <Vacio titulo={vacio} />}
        {visibles.length > 0 && <div className="alm-grilla">{visibles.map(r => <Ficha key={r.id} p={p} r={r} hoja={hojaDe(r)} conDia={cuando === 'proximos'} onEditar={() => setEditando(r.id)} />)}</div>}
        {lista.filter(r => r !== inicial).length > visibles.length && <div><button type="button" className="rv-btn rv-btn--sm" onClick={() => setTope(t => t + 20)}>Ver más</button></div>}
      </div>
      {editada && <VentanaHoja p={p} r={editada} hoja={hojaDe(editada)} onCerrar={() => setEditando(null)} />}
    </div>
  )
}
