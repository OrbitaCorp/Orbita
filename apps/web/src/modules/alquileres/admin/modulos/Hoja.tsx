// La hoja de preparación: una por reserva, con lo que hay que saber y lo que
// hay que tener listo. Es un portapapeles: se tilda con el dedo y se imprime
// para el equipo. Las alergias van siempre arriba y marcadas: un error ahí es
// grave.
import { useState } from 'react'
import { Check, ChevronDown, ClipboardList, Eye, Pencil, Phone, Plus, Printer, Trash2, TriangleAlert } from 'lucide-react'
import { fechaLarga, fechaRelativa, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { Area, Campo } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, cuenta, fechaDeReserva, salonDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../../datos'
import { linkLlamar } from '../../datos/textos'
import { deReserva, deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { BotonConfirmar } from '../piezas'
import { CSS_RESUMEN, Opciones, Titular } from '../resumen'
import { dondeYCuando, idCorto, quienDe, type PropsModulo } from './comunes'
import { CSS_HOJA, Ventana, esc, imprimir } from './hojaComun'
import { alternarTarea, type CampoDeHoja, camposDeHoja, estadoDeHoja, moldeDeHoja, pendientesDe, pideAlergias, sinAlergias, telefonosDe } from './hojaCampos'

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
  const campo = (c: CampoDeHoja) => {
        const comun = { label: c.label, ayuda: c.ayuda, value: campos[c.id] ?? '', onChange: (v: string) => poner(c.id, v), maxLength: c.largo ? 600 : 200 }
        return (
          <div key={c.id}>
            {c.largo ? <Area {...comun} /> : <Campo {...comun} inputMode={c.id === 'personas' ? 'numeric' : undefined} />}
            {c.opciones && <div className="aln-medios" role="group" aria-label={`Opciones para ${c.label.toLowerCase()}`} style={{ marginTop: 8 }}>{c.opciones.map(o => <button key={o} type="button" className="aln-medio" aria-pressed={campos[c.id] === o} onClick={() => poner(c.id, o)}>{o}</button>)}</div>}
          </div>
        )
      }
  // Lo que ya estaba cuando se abrió: si se borra un dato de otra clave, su campo no desaparece mientras se escribe.
  const todos = camposDeHoja(p.negocio.rubro, inicial.campos), arriba = todos.filter(c => !c.largo), largos = todos.filter(c => c.largo)
  return (
    <Ventana titulo={hoja ? 'Cambiar la hoja' : 'Armar la hoja'} bajada={`${quienDe(r, p.clientes)} · ${dondeYCuando(p.negocio, r)}`} boton={hoja ? 'Guardar' : 'Armar hoja'} onCerrar={onCerrar} onGuardar={guardar}>
      {arriba.map(campo)}
      <h4>Qué hay que tener listo</h4>
      {tareas.map((t, i) => (
        <div key={t.id} className="alm-renglon" style={{ gridTemplateColumns: 'minmax(0, 1fr) 48px' }}>
          <Campo label={`Tarea ${i + 1}`} value={t.texto} maxLength={120} onChange={v => setTareas(ts => ts.map(x => (x.id === t.id ? { ...x, texto: v } : x)))} />
          <button type="button" className="rv-btn rv-btn--icono" onClick={() => setTareas(ts => ts.filter(x => x.id !== t.id))} aria-label={`Sacar la tarea ${i + 1}`}><Trash2 size={16} aria-hidden /></button>
        </div>
      ))}
      <div className="rv-fila" style={{ gap: 8 }}>
        <button type="button" className="rv-btn" style={{ minHeight: 46 }} onClick={() => agregar('')}><Plus size={16} aria-hidden /> Otra</button>
        {faltan.map(t => <button key={t} type="button" className="rv-btn" style={{ minHeight: 46 }} onClick={() => agregar(t)}><Plus size={16} aria-hidden /> {t}</button>)}
      </div>
      {largos.length > 0 && <details open={largos.some(c => campos[c.id]?.trim())}><summary style={{ minHeight: 48, display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 600, color: 'var(--color-text)', cursor: 'pointer' }}>{largos.map((c, i) => (i ? c.label.toLowerCase() : c.label)).join(', ')}</summary><div className="aln">{largos.map(campo)}</div></details>}
    </Ventana>
  )
}

const CSS = `
  .hoj { display: grid; gap: 22px 16px; margin-top: 26px; } @media (min-width: 900px) { .hoj { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  /* La tabla de madera, el broche y el papel. */
  .hoj-tabla { position: relative; padding: 20px 8px 8px; border-radius: 16px; background: #9A6A3C; min-width: 0; }
  .hoj-tabla::before { content: ''; position: absolute; left: 50%; top: -11px; width: 108px; height: 27px; margin-left: -54px; border-radius: 9px 9px 5px 5px; background: #C3CCDB; box-shadow: inset 0 -5px 0 #8E9AB0, inset 0 0 0 1px #8E9AB0; z-index: 1; }
  .hoj-papel { padding: 16px 14px 14px; border-radius: 6px; background: var(--color-bg); color: var(--color-body); font-size: 14.5px; line-height: 1.4; } .dark .hoj-papel { background: #131A29; }
  .hoj-cab { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; } .hoj-cab > div { min-width: 0; } .hoj-cab b { display: block; font-size: 20px; line-height: 1.15; letter-spacing: -0.02em; color: var(--color-text); overflow-wrap: anywhere; }
  .hoj-cab strong { flex-shrink: 0; font-size: 15px; color: var(--color-text); } .hoj-cab strong[data-listo='true'] { color: var(--chip-success-fg); }
  .hoj-ojo { display: flex; gap: 10px; align-items: flex-start; margin: 12px -14px 0; padding: 12px 14px; background: #C8372D; color: #FFFFFF; font-size: 16px; line-height: 1.35; font-weight: 600; overflow-wrap: anywhere; } .hoj-ojo svg { flex-shrink: 0; margin-top: 1px; } .hoj-ojo[data-vacia='true'] { background: #FFE3A3; color: #4A3300; }
  .hoj-tareas { list-style: none; margin: 10px 0 0; padding: 0; }
  .hoj-tareas label { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 6px 0; border-bottom: 1px solid var(--color-border); font-size: 16.5px; font-weight: 600; line-height: 1.3; color: var(--color-text); cursor: pointer; overflow-wrap: anywhere; }
  .hoj-tareas input { width: 28px; height: 28px; flex-shrink: 0; accent-color: #15935D; margin: 0; }
  .hoj-tareas input:checked + span { font-weight: 500; color: var(--color-body); text-decoration: line-through; }
  .hoj-datos { display: grid; gap: 10px; margin: 14px 0 0; } .hoj-datos dt { font-size: 14px; } .hoj-datos dd { margin: 1px 0 0; font-size: 16px; line-height: 1.35; color: var(--color-text); white-space: pre-line; overflow-wrap: anywhere; }
  .hoj-botones { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; } .hoj-botones .rv-btn { min-height: 46px; font-size: 15px; border-radius: 12px; }
`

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
  /** Un toque y queda con las tareas de siempre: lo demás se completa después. */
  const armar = async () => { setGuardando(true); setError(''); setError(await p.crear({ tipo: 'hoja', reservaId: r.id, estado: 'abierta', datos: hojaNueva(n.rubro, r, cliente) }, 'Hoja armada') ?? ''); setGuardando(false) }
  const listo = () => { const ts = tareas.map(t => ({ ...t, hecha: true })); void guardar({ estado: 'lista', ...(hoja && faltan ? { datos: { ...hoja.datos, tareas: ts } } : {}) }, 'Todo listo') }
  const datos = [...camposDeHoja(n.rubro, campos).filter(c => c.id !== 'alergias' && campos[c.id]?.trim()).map(c => ({ k: c.label, v: campos[c.id] })), ...deLaReserva(n, r, p.registros)]
  return (
    <section className="hoj-tabla" aria-label={quien}><div className="hoj-papel">
      <div className="hoj-cab">
        <div><b>{quien}</b>{[conDia && fechaRelativa(fechaDeReserva(r), HOY), horaDe(r), unidadPorId(n, r.unidadId)?.nombre, r.evento?.invitados && cuenta(r.evento.invitados, 'invitado', 'invitados')].filter(Boolean).join(' · ')}{cliente && cliente.nombre !== quien && <><br />{cliente.nombre}</>}</div>
        <strong data-listo={hoja?.estado === 'lista'}>{!hoja ? 'Sin hoja' : hoja.estado === 'lista' ? 'Todo listo' : faltan ? `${faltan === 1 ? 'Falta' : 'Faltan'} ${faltan} de ${tareas.length}` : 'Sin terminar'}</strong>
      </div>
      {hoja && (alergias || pideAlergias(n.rubro)) && (sinAlergias(alergias) ? null
        : <p className="hoj-ojo" data-vacia={!alergias || undefined}><TriangleAlert size={20} aria-hidden /><span>{alergias ? <>Alergias: {alergias}</> : 'Alergias sin anotar. Preguntá antes del evento.'}</span></p>)}
      {tareas.length > 0 && (
        <ul className="hoj-tareas" aria-label="Qué hay que tener listo" aria-busy={guardando}>
          {tareas.map(t => <li key={t.id}><label><input type="checkbox" checked={t.hecha} disabled={guardando} onChange={() => { const ts = alternarTarea(tareas, t.id); if (hoja) void guardar({ datos: { ...hoja.datos, tareas: ts }, estado: estadoDeHoja(ts) }) }} /><span>{t.texto}</span></label></li>)}
        </ul>
      )}
      {error && <p className="rv-error" role="alert" style={{ margin: '8px 0 0' }}>{error}</p>}
      {(datos.length > 0 || (hoja && sinAlergias(alergias))) && <dl className="hoj-datos">{hoja && sinAlergias(alergias) && <div><dt>Alergias</dt><dd>Ninguna</dd></div>}{datos.map(x => <div key={x.k}><dt>{x.k}</dt><dd>{x.v}</dd></div>)}</dl>}
      <div className="hoj-botones">
        {!hoja && <button type="button" className="rv-btn rv-btn--primario" style={{ flex: '1 1 100%' }} disabled={guardando} onClick={() => void armar()} aria-label={`Armar la hoja de ${quien}`}><ClipboardList size={18} aria-hidden /> Armar la hoja</button>}
        {cliente && linkLlamar(cliente.telefono) && <a className="rv-btn" href={linkLlamar(cliente.telefono)!}><Phone size={16} aria-hidden /> {cliente.nombre.split(' ')[0]}</a>}
        {campos.proveedores && telefonosDe(campos.proveedores).map(t => <a key={t.telefono} className="rv-btn" href={linkLlamar(t.telefono) ?? undefined}><Phone size={16} aria-hidden /> {t.nombre}</a>)}
        {hoja && hoja.estado !== 'lista' && (faltan
          ? <BotonConfirmar className="rv-btn" pregunta={`¿Marcar ${faltan === 1 ? 'la que falta' : `las ${faltan} que faltan`}?`} si="Sí, está todo" onConfirmar={listo}><Check size={16} aria-hidden /> Todo listo</BotonConfirmar>
          : <button type="button" className="rv-btn" disabled={guardando} onClick={listo}><Check size={16} aria-hidden /> Todo listo</button>)}
        {hoja && <button type="button" className="rv-btn" onClick={onEditar} aria-label={`Cambiar la hoja de ${quien}`}><Pencil size={16} aria-hidden /> Cambiar</button>}
        <button type="button" className="rv-btn" onClick={() => p.onVerReserva(r.id)} aria-label={`Ver la reserva de ${quien}`}><Eye size={16} aria-hidden /> Reserva</button>
      </div>
    </div></section>
  )
}

export default function Hoja(p: PropsModulo) {
  const { negocio, reservas, clientes, modulo, registros, reservaInicial } = p
  const inicial = reservas.find(r => r.id === reservaInicial)
  const [cuando, setCuando] = useState<CuandoHoja>(() => (['hoy', 'manana', 'proximos'] as const).find(c => inicial && reservasPara(c, [inicial], HOY).length) ?? 'hoy')
  const [editando, setEditando] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [abierta, setAbierta] = useState('')
  const [tope, setTope] = useState(20)
  const hojaDe = (r: Reserva) => deReserva(registros, 'hoja', r.id)[0]
  const lista = reservasPara(cuando, reservas, HOY)
  const visibles = lista.filter(r => r !== inicial).slice(0, tope)
  const sinHoja = lista.filter(r => !hojaDe(r)).length
  const conAlergias = lista.filter(r => { const x = hojaDe(r)?.datos.campos.alergias?.trim() ?? ''; return x && !sinAlergias(x) }).length
  const sinPreguntar = pideAlergias(negocio.rubro) ? lista.filter(r => { const h = hojaDe(r); return h && !h.datos.campos.alergias?.trim() }).length : 0
  const cosas = lista.reduce((s, r) => s + pendientesDe(hojaDe(r)?.datos.tareas ?? []), 0)
  const editada = editando ? reservas.find(r => r.id === editando) : undefined
  const titulo = cuando === 'proximos' ? 'Los próximos 30 días' : fechaLarga(cuando === 'hoy' ? HOY : sumarDias(HOY, 1))
  const mandarAImprimir = () => setError(imprimir(`${modulo.label} · ${titulo}`, hojasParaImprimir(negocio, `${modulo.label} · ${titulo}`, lista, clientes, registros)) ?? '')
  const para = cuando === 'hoy' ? 'para hoy' : cuando === 'manana' ? 'para mañana' : 'para los próximos 30 días'
  const vacio = cuando === 'hoy' ? 'Hoy no hay reservas' : cuando === 'manana' ? 'Mañana no hay reservas' : 'No hay reservas en los próximos 30 días'
  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS_HOJA + CSS}</style>
      <Titular bajada={[sinHoja > 0 && cosas > 0 && `Y ${cosas === 1 ? 'falta' : 'faltan'} ${cuenta(cosas, 'cosa', 'cosas')} en lo ya armado`, conAlergias > 0 && `${conAlergias} con alergias`, sinPreguntar > 0 && `${sinPreguntar} sin preguntar por alergias`].filter(Boolean).join('. ') || undefined}>
        <span className="rv-sr">{modulo.label}: </span>{!lista.length ? vacio : sinHoja ? `${sinHoja === 1 ? '1 reserva' : `${sinHoja} reservas`} sin preparar ${para}` : cosas ? `${cosas === 1 ? 'Falta' : 'Faltan'} ${cuenta(cosas, 'cosa', 'cosas')} ${para}` : sinPreguntar ? 'Falta preguntar por las alergias' : lista.some(r => hojaDe(r)?.estado !== 'lista') ? `Faltan terminar hojas ${para}` : `Está todo listo ${para}`}
      </Titular>
      <Opciones label="Qué día" valor={cuando} onChange={c => { setCuando(c); setTope(20) }} opciones={(['hoy', 'manana', 'proximos'] as const).map(id => ({ id, label: id === 'hoy' ? 'Hoy' : id === 'manana' ? 'Mañana' : 'Próximos', cuantos: reservasPara(id, reservas, HOY).length }))} />
      {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      {inicial && <section aria-label="La reserva que estabas viendo"><h2>La reserva que estabas viendo</h2><div className="hoj"><Ficha p={p} r={inicial} hoja={hojaDe(inicial)} conDia onEditar={() => setEditando(inicial.id)} /></div></section>}
      {cuando === 'proximos' ? visibles.length > 0 && <ul className="res-lista">{visibles.map(r => { const h = hojaDe(r), n = pendientesDe(h?.datos.tareas ?? []); return (
        <li key={r.id}><div className="res-persona" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}><button type="button" aria-expanded={abierta === r.id} onClick={() => setAbierta(abierta === r.id ? '' : r.id)}><span><b>{quienDe(r, clientes)}</b><small>{fechaRelativa(fechaDeReserva(r), HOY)}, {horaDe(r)} · {!h ? 'sin hoja' : h.estado === 'lista' ? 'todo listo' : n ? `${n === 1 ? 'falta' : 'faltan'} ${n}` : 'sin terminar'}</small></span><ChevronDown size={20} aria-hidden style={{ marginLeft: 'auto', flexShrink: 0, transform: abierta === r.id ? 'rotate(180deg)' : undefined }} /></button></div>
          {abierta === r.id && <div className="hoj" style={{ padding: '0 10px 12px', gridTemplateColumns: 'minmax(0, 1fr)' }}><Ficha p={p} r={r} hoja={h} conDia onEditar={() => setEditando(r.id)} /></div>}</li>) })}</ul>
        : visibles.length > 0 && <div className="hoj">{visibles.map(r => <Ficha key={r.id} p={p} r={r} hoja={hojaDe(r)} onEditar={() => setEditando(r.id)} />)}</div>}
      {lista.filter(r => r !== inicial).length > visibles.length && <button type="button" className="rv-btn" style={{ marginTop: 14, minHeight: 46 }} onClick={() => setTope(t => t + 20)}>Ver más</button>}
      {cuando !== 'proximos' && lista.length > 0 && <button type="button" className="rv-btn res-grande" style={{ marginTop: 20 }} onClick={mandarAImprimir}><Printer size={19} aria-hidden /> Imprimir {cuando === 'hoy' ? 'lo de hoy' : 'lo de mañana'}</button>}
      {editada && <VentanaHoja p={p} r={editada} hoja={hojaDe(editada)} onCerrar={() => setEditando(null)} />}
    </div>
  )
}
