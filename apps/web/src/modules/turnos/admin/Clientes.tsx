// Clientes (o pacientes) con su historial de turnos: una lista con buscador y
// filtros rápidos, como la de Tienda, y la ficha de cada uno: en un monitor ancho
// se abre al lado de la lista (se pasa de una persona a otra sin cerrar nada) y en
// el resto, en un modal.
//
// La lista se ve en renglones (agrupados: quiénes vienen hoy y quiénes hace rato que no),
// en tarjetas o como una libreta por orden alfabético: lo elige cada persona (VerComo.tsx).
//
// La lista vive en PanelTurnos: quien se agrega acá aparece al dar un turno.
// El historial de la ficha sale de la misma agenda (los turnos pasados de esa
// persona), no de una lista aparte: lo que se ve acá es lo que se ve en Agenda.
// En un negocio real, la lista y la ficha traen todo lo que la persona tuvo
// (/reservas/clientes), no solo los dos meses de la agenda: un turno de antes
// se ve en la ficha, pero no se abre (la agenda no lo tiene).
// Desde la ficha se le agenda un turno (el mismo "Nuevo turno" de la agenda) o
// se le escribe por WhatsApp (simulado: la demo no le manda nada a nadie).
// Con la API, dos fichas de la misma persona (reservó con dos teléfonos) se
// unen desde la ficha: la otra pasa a ser parte de la abierta, con sus turnos
// y sus números, y se puede separar después.
//
// Lo que se ve depende del rol de quien mira: sin permiso para ver contactos el
// teléfono va tapado y no hay WhatsApp; sin permiso para ver los números del
// negocio, tampoco cuánto gastó cada uno.
import { Fragment, useEffect, useId, useState, type ComponentProps } from 'react'
import { useRouter } from 'next/router'
import { ChevronRight, UserPlus, X } from 'lucide-react'
import { Avatar } from '@/design-system/components/Avatar'
import { Encabezado, Modal, Vacio } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import { useAnchoDesde } from './useAncho'
import { horaTxt, pesos, esSalud, type Cliente, type RubroTurnos } from '@/modules/turnos/datos'
import { ChipEstado } from '@/modules/turnos/_shared/components/ChipEstado'
import { Campo, Segmentado } from './configuracion/ui'
import { ErrorCampo, Buscador } from './piezasPanel'
import { PuntosCliente } from './PuntosCliente'
import { MembresiaCliente } from './MembresiaCliente'
import { ListaMembresias } from './ListaMembresias'
import { useOrigenTurnos } from '../datos/origen'
import type { Membresia } from '@/lib/reservasApi/turnos'
import { cuandoTxt, fechaCorta, fechaDe, sinAcentos, tieneTelefono, type TurnoAgenda } from '../datos/agenda'
import { agruparClientes, grupoDe, porLetra } from '../datos/clientes'
import { taparTelefono } from '../datos/equipo'
import { useForma } from './VerComo'

export const pluralCliente = (r: RubroTurnos) => esSalud(r) ? 'Pacientes' : 'Clientes'

/** Cuántos turnos pasados se ven en la ficha antes de "Ver todos". */
const A_LA_VISTA = 5

type Filtro = 'todos' | 'frecuentes' | 'nuevos' | 'membresias'

const CSS = `
  .tu-cli-filtros { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
  .tu-cli-filtros > .tu-buscar { flex: 1 1 240px; }
  .tu-cli-head, .tu-cli-fila { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1.3fr) 100px 100px 130px; gap: 14px; }
  .tu-cli-grupo { margin: 0; padding: 11px 16px; font-size: 13.5px; font-weight: 600; color: var(--color-text); background: var(--color-surface-alt); border-top: 1px solid var(--color-border); }
  .tu-cli-grupo > span { margin-left: 6px; font-weight: 500; color: var(--color-body); }
  @media (min-width: 901px) { .tu-cli-fila :is(.tu-cli-foto, .tu-cli-flecha) { display: none; } }
  /* Tablero: una tarjeta por persona, con lo que importa hoy abajo. */
  .tu-cli-tarjeta { display: flex; flex-direction: column; justify-content: space-between; gap: 16px; min-height: 126px; }
  .tu-cli-tarjeta > b { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); overflow-wrap: anywhere; }
  .tu-cli-tarjeta > span { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; width: 100%; font-size: 13px; color: var(--color-muted); }
  .tu-cli-tarjeta strong { display: block; margin-top: 1px; font-size: 15.5px; font-weight: 600; color: var(--color-text); }
  .tu-cli-tarjeta strong[data-lejos='true'] { color: var(--chip-warning-fg); }
  .tu-cli-tarjeta strong[data-sin='true'] { font-weight: 500; color: var(--color-body); }
  .tu-cli-letra { flex: 0 0 28px; font-size: 24px; font-weight: 650; color: var(--color-muted); }
  .tuf-linea.tu-cli-abc { min-height: 68px; }
  .tu-cli-abc small { display: block; margin-top: 1px; font-size: 13px; font-weight: 400; color: var(--color-muted); }
  .tu-cli-fila[aria-pressed='true'] { background: var(--color-primary-bg); }
  .tu-cli-sin { color: var(--color-muted); }
  /* La ficha al lado de la lista: queda a la vista mientras se recorre. */
  .tu-cli-dos { display: grid; grid-template-columns: minmax(0, 1fr) minmax(400px, 480px); gap: 20px; align-items: start; }
  /* Lo pegajoso arma su propia capa: con una ventana abierta desde la ficha (canjear puntos), sube con ella. */
  .tu-cli-lado:has(.rv-velo) { z-index: 150; }
  .tu-cli-dos .tu-cli-head, .tu-cli-dos .tu-cli-fila { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1.2fr) 80px 100px; }
  .tu-cli-dos .tu-cli-ult { display: none; }
  .tu-cli-lado { position: sticky; top: 24px; display: flex; flex-direction: column; max-height: calc(100dvh - var(--rv-tope) - 64px - 48px); overflow: hidden; }
  .tu-cli-head { display: grid; }
  .tu-cli-fila { display: grid; align-items: center; }
  .tu-cli-quien { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .tu-cli-quien > span { min-width: 0; }
  .tu-cli-quien b { font-size: 14px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-cli-dato { font-size: 13px; color: var(--color-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-cli-flecha { color: var(--color-subtle); }
  .tu-cli-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 16px; }
  .tu-cli-tile { min-width: 0; }
  .tu-cli-tile > small { display: block; font-size: 12.5px; color: var(--color-muted); margin-bottom: 3px; }
  .tu-cli-tile > b { display: block; font-size: 14.5px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-cli-nota { margin: 0 0 18px; padding-left: 12px; border-left: 2px solid var(--color-border-strong); font-size: 13px; line-height: 1.5; color: var(--color-body); }
  .tu-cli-hist { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 0; border: none; border-top: 1px solid var(--color-border); border-radius: 0; background: none; font: inherit; font-size: 13px; color: inherit; text-align: left; cursor: pointer; }
  .tu-cli-hists > .tu-cli-hist:first-child { border-top: none; }
  div.tu-cli-hist { cursor: default; }
  .tu-cli-hist:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 6px; }
  .tu-cli-hist-cuando { min-width: 44px; flex-shrink: 0; color: var(--color-muted); }
  .tu-cli-hist-que { flex: 1; min-width: 0; color: var(--color-text); font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-cli-hist-que > small { display: block; font-size: 12px; font-weight: 400; color: var(--color-muted); }
  .tu-cli-hist-precio { flex-shrink: 0; color: var(--color-muted); }
  @media (max-width: 480px) { .tu-cli-hist-precio { display: none; } }
  @media (max-width: 900px) {
    .tu-cli-head { display: none; }
    .tu-cli-fila { grid-template-columns: minmax(0, 1fr) auto 18px; row-gap: 4px; }
    .tu-cli-ult, .tu-cli-prox { display: none; }
    .tu-cli-vis { grid-column: 1; grid-row: 2; padding-left: 46px; }
    .tu-cli-extra { grid-column: 2; grid-row: 1; justify-self: end; }
    .tu-cli-flecha { grid-column: 3; grid-row: 1; }
  }
  @media (max-width: 768px) {
    .tu-cli-filtros > .rv-seg { width: 100%; display: flex; }
    .tu-cli-filtros > .rv-seg > button { flex: 1; }
  }
  .tu-cli-datos { display: flex; align-items: center; flex-wrap: wrap; gap: 0 10px; overflow-wrap: anywhere; }
  .tu-cli-datos > .tuc-link { margin-left: -4px; }
  .tu-cli-unida { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 44px; padding: 8px 0; border: none; border-top: 1px solid var(--color-border); background: none; font: inherit; color: inherit; text-align: left; }
  .tu-cli-unida:first-of-type, .rv-rotulo + .tu-cli-unida { border-top: none; }
  .tu-cli-unida > span:first-child { min-width: 0; }
  .tu-cli-unida b { display: block; font-size: 13.5px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-cli-unida small { display: block; font-size: 12px; color: var(--color-muted); }
  .tu-cli-unida--elegir { cursor: pointer; border-radius: 0; }
  .tu-cli-unida--elegir:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 6px; }
  .tu-cli-tiles--4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  @media (max-width: 480px) { .tu-cli-tiles--4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`

interface Props {
  rubro: RubroTurnos
  clientes: Cliente[]
  /** Ficha abierta. Vive en PanelTurnos para que el buscador del header también la abra. */
  selId: string | null
  onSel: (id: string | null) => void
  /** Próximo turno de alguien (de acá en adelante), si tiene. */
  proximo: (clienteId: string) => TurnoAgenda | null
  /** El próximo turno de cada uno, para la lista. */
  proximos: ReadonlyMap<string, TurnoAgenda>
  /** Los turnos pasados de alguien (atendidos o ausentes), del más reciente al más viejo. */
  historial: (clienteId: string) => TurnoAgenda[]
  /** Si el historial de alguien es el de siempre (con la API) o el de los dos meses de la agenda. */
  deSiempre?: (clienteId: string) => boolean
  /** Si un turno del historial se puede abrir: uno de antes de la agenda no. */
  abrible?: (t: TurnoAgenda) => boolean
  /** Las fichas unidas a la de alguien. */
  unidas?: (clienteId: string) => FichaUnida[]
  /** Une la ficha `otraId` a la de `aId`. Sin él, no se ofrece. */
  onUnir?: (otraId: string, aId: string) => void
  onSeparar?: (clave: string) => void
  onAbrirTurno: (t: TurnoAgenda) => void
  /** Vuelve la ficha como quedó guardada, o null si no se pudo (y el formulario sigue abierto). */
  onAgregar: (c: Cliente) => Promise<Cliente | null>
  /** Corrige sus datos. Sin él, no se ofrece. */
  onEditar?: (c: Cliente) => Promise<Cliente | null>
  /** Un negocio real: la nota y la cobertura no se guardan, así que no se piden. */
  real?: boolean
  onAgendar: (c: Cliente) => void
  onWhatsApp: (c: Cliente) => void
  /** Quien mira puede ver los teléfonos y escribirles. */
  verContacto: boolean
  /** Puede ver cuánto gastó cada uno. */
  verNumeros: boolean
  /** Puede dar turnos y sumar gente a la lista. */
  puedeAgendar: boolean
  /** Ve solo a quienes atendió (y no a todo el negocio). */
  soloLosSuyos: boolean
  /** Se llegó desde el "+" del celular: entra con el formulario abierto. */
  alta?: boolean
  /** Los servicios, para decir qué incluye la membresía de cada uno. */
  servicios?: { id: string; nombre: string }[]
  /** De qué ficha es otra que se le unió. */
  principal?: (clienteId: string) => string
}

/** Una ficha unida a otra, como se llamaba. */
export interface FichaUnida { clave: string; nombre: string; telefono: string | null }

export default function Clientes({ rubro, clientes, selId, onSel, proximo, proximos, historial, deSiempre, abrible, unidas, onUnir, onSeparar, onAbrirTurno, onAgregar, onEditar, real = false, onAgendar, onWhatsApp, verContacto, verNumeros, puedeAgendar, soloLosSuyos, alta = false, servicios = [], principal = id => id }: Props) {
  const router = useRouter()
  const [q, setQ] = useState('')
  // Desde Avanzado → Membresías se llega con ?ver=membresias.
  const [filtro, setFiltro] = useState<Filtro>(router.query.ver === 'membresias' ? 'membresias' : 'todos')
  // Quiénes tienen membresía: con un negocio que las usa. Sin permiso o sin ninguna, no hay filtro.
  const { avanzado } = useOrigenTurnos()
  const [membresias, setMembresias] = useState<Membresia[]>([])
  const [vueltaMem, setVueltaMem] = useState(0)
  useEffect(() => {
    if (!avanzado) return
    let vivo = true
    avanzado.membresias().then(l => { if (vivo) setMembresias(l.filter(m => m.situacion !== 'CANCELADA')) }, () => { /* la lista de siempre se usa igual */ })
    return () => { vivo = false }
  }, [avanzado, vueltaMem])
  const verMembresias = filtro === 'membresias'
  // null: formulario cerrado; si no, el nombre con el que arranca.
  const [agregando, setAgregando] = useState<string | null>(alta ? '' : null)
  const [editando, setEditando] = useState<Cliente | null>(null)
  const { forma, verComo } = useForma('clientes', { alCambiar: () => onSel(null) })
  // Al lado de la lista entra solo con los renglones.
  const alLado = useAnchoDesde(1440) && forma === 'renglones'
  const salud = esSalud(rubro)
  const titulo = pluralCliente(rubro)
  // Quien la pidió recién desde el mostrador todavía puede no estar entre los clientes que trajo el panel.
  const recien = membresias.find(m => m.clienteId === selId)
  const sel: Cliente | null = clientes.find(c => c.id === selId)
    ?? (recien ? { id: recien.clienteId, nombre: recien.cliente.nombre, telefono: recien.cliente.telefono ?? 'Sin teléfono', visitas: 0, ultima: '—', gastado: 0 } : null)
  // Se busca por nombre (sin importar acentos) o por un pedazo del teléfono.
  const texto = sinAcentos(q.trim())
  const digitos = q.replace(/\D/g, '')
  const lista = clientes
    .filter(c => !texto || sinAcentos(c.nombre).includes(texto) || (verContacto && digitos.length >= 3 && c.telefono.replace(/\D/g, '').includes(digitos)))
    .filter(c => filtro === 'todos' || verMembresias || (filtro === 'frecuentes' ? c.visitas >= 10 : c.visitas <= 2))
  const conMembresia = membresias.filter(m => !texto || sinAcentos(m.cliente.nombre).includes(texto) || (verContacto && digitos.length >= 3 && (m.cliente.telefono ?? '').replace(/\D/g, '').includes(digitos)))
  const telefonoDe = (c: Cliente) => (verContacto ? c.telefono : taparTelefono(c.telefono))
  const extraCab = salud ? 'Cobertura' : verNumeros ? 'Gastado' : ''

  const cuandoVa = (t: TurnoAgenda) => `${cuandoTxt(t.dia ?? 0)} ${horaTxt(t.inicio)}`
  const visitasTxt = (c: Cliente) => `${c.visitas} visita${c.visitas === 1 ? '' : 's'}`
  // Buscando a alguien no hace falta separar: se quiere encontrarlo.
  const grupos = texto ? [{ id: 'todos', titulo: '', lista }] : agruparClientes(lista, proximos)
  const abc = forma === 'libreta' ? porLetra(lista) : []
  const mitad = Math.ceil(abc.length / 2)
  const hojas = [abc.slice(0, mitad), abc.slice(mitad)].filter(h => h.length > 0)

  const renglon = (c: Cliente) => {
    const prox = proximos.get(c.id)
    return (
      <button key={c.id} type="button" onClick={() => onSel(alLado && c.id === selId ? null : c.id)} aria-pressed={alLado ? c.id === selId : undefined} className="ds-hover tu-fila tu-cli-fila" aria-label={`${c.nombre}, ${visitasTxt(c)}`}>
        <span className="tu-cli-quien">
          <span className="tu-cli-foto"><Avatar name={c.nombre} size={34} /></span>
          <b>{c.nombre}</b>
        </span>
        <span className={`tu-cli-prox tu-cli-dato${prox ? '' : ' tu-cli-sin'}`}>{prox ? <>{cuandoTxt(prox.dia ?? 0)} · <span className="rv-num">{horaTxt(prox.inicio)}</span></> : 'Sin turno'}</span>
        <span className="tu-cli-vis tu-cli-dato"><span className="rv-num">{c.visitas}</span> visita{c.visitas === 1 ? '' : 's'}</span>
        <span className="tu-cli-ult tu-cli-dato rv-num">{c.ultima}</span>
        <span className={`tu-cli-extra tu-cli-dato${salud ? '' : ' rv-num'}`} style={{ fontWeight: 500, color: 'var(--color-text)' }}>{salud ? c.obraSocial : !verNumeros ? '' : c.gastado ? pesos(c.gastado) : '—'}</span>
        <ChevronRight size={16} className="tu-cli-flecha" aria-hidden />
      </button>
    )
  }

  const agregar = async (c: Cliente) => {
    const nuevo = await onAgregar(c)
    if (!nuevo) return
    setAgregando(null)
    // Se abre su ficha: desde ahí se le da el primer turno.
    onSel(nuevo.id)
  }

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>

      <Encabezado
        titulo={soloLosSuyos ? `Mis ${titulo.toLowerCase()}` : titulo}
        acciones={puedeAgendar ? <button type="button" onClick={() => setAgregando('')} className="rv-btn rv-btn--primario"><UserPlus size={16} /> Agregar</button> : undefined}
      />

      {verComo}

      <div className="tu-cli-filtros" data-ayuda="turnos-buscar-cliente">
        <Buscador value={q} onChange={setQ} placeholder={verContacto ? 'Buscar por nombre o teléfono' : 'Buscar por nombre'} label={`Buscar ${titulo.toLowerCase()}`} />
        <Segmentado label="Filtrar" valor={filtro} onChange={setFiltro} opciones={[{ id: 'todos', label: 'Todos' }, { id: 'frecuentes', label: 'Frecuentes' }, { id: 'nuevos', label: 'Nuevos' }, ...(membresias.length || verMembresias ? [{ id: 'membresias' as const, label: 'Con membresía' }] : [])]} />
      </div>

      <div className={sel && alLado ? 'tu-cli-dos' : undefined}>
      {verMembresias ? (conMembresia.length > 0
        ? <ListaMembresias membresias={conMembresia} forma={forma} onAbrir={m => onSel(clientes.some(c => c.id === principal(m.clienteId)) ? principal(m.clienteId) : m.clienteId)} />
        : <Vacio titulo={texto ? `Nadie coincide con “${q.trim()}”` : 'Todavía nadie tiene membresía'} texto={texto ? 'Probá con otro nombre.' : `Abrí la ficha de alguien y tocá «Darle una».`} accion={<button type="button" className="rv-btn" onClick={() => { setQ(''); setFiltro('todos') }}>Ver todos</button>} />
      ) : lista.length === 0 ? (
        <Vacio
          titulo={q.trim() ? `Nadie coincide con “${q.trim()}”` : 'No hay nadie con ese filtro'}
          texto="Probá con otro nombre o sacá el filtro."
          accion={<div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => { setQ(''); setFiltro('todos') }} className="rv-btn">Ver todos</button>
            {puedeAgendar && q.trim() && !digitos && <button type="button" onClick={() => setAgregando(q.trim())} className="rv-btn rv-btn--primario"><UserPlus size={16} /> Agregar “{q.trim()}”</button>}
          </div>}
        />
      ) : forma === 'tablero' ? (
        <div className="tuf-grilla">
          {grupos.flatMap(g => g.lista).map(c => {
            const prox = proximos.get(c.id)
            const lejos = grupoDe(c, prox) === 'lejos'
            return (
              <button key={c.id} type="button" onClick={() => onSel(c.id)} className="tuf-pieza tu-cli-tarjeta">
                <b>{c.nombre}</b>
                <span>
                  <span>{lejos ? 'No viene desde el' : 'Próximo turno'}<strong className="rv-num" data-lejos={lejos} data-sin={!lejos && !prox}>{lejos ? c.ultima : prox ? cuandoVa(prox) : 'Sin turno'}</strong></span>
                  <span className="rv-num">{visitasTxt(c)}</span>
                </span>
              </button>
            )
          })}
        </div>
      ) : forma === 'libreta' ? (
        <div className="tuf-libreta">
          {hojas.map((h, i) => (
            <section key={i} className="tuf-hoja" aria-label={`${titulo}, hoja ${i + 1}`}>
              {h.map(({ c, letra }) => {
                const prox = proximos.get(c.id)
                return (
                  <button key={c.id} type="button" onClick={() => onSel(c.id)} className="tuf-linea tu-cli-abc">
                    <span aria-hidden className="tu-cli-letra">{letra}</span>
                    <span className="tuf-crece">{c.nombre}<small className="rv-num">{telefonoDe(c)}</small></span>
                    <span className={`rv-num${prox ? '' : ' tuf-apagado'}`}>{prox ? cuandoVa(prox) : 'Sin turno'}</span>
                  </button>
                )
              })}
            </section>
          ))}
        </div>
      ) : (
        <div className="rv-card" style={{ overflow: 'hidden' }}>
          <div className="tu-fila-cab tu-cli-head" aria-hidden>
            <span>Nombre</span><span className="tu-cli-prox">Próximo turno</span><span>Visitas</span><span className="tu-cli-ult">Última</span><span>{extraCab}</span>
          </div>
          {grupos.map(g => (
            <Fragment key={g.id}>
              {/* Un grupo solo no separa nada: la lista va sin título. */}
              {grupos.length > 1 && <h2 className="tu-cli-grupo">{g.titulo}<span className="rv-num">{g.lista.length}</span></h2>}
              <div className="tu-filas">{g.lista.map(renglon)}</div>
            </Fragment>
          ))}
        </div>
      )}

      {sel && (
        <FichaCliente
          key={sel.id}
          alLado={alLado}
          cliente={sel}
          rubro={rubro}
          servicios={servicios}
          onMembresia={() => setVueltaMem(v => v + 1)}
          proximo={proximo(sel.id)}
          historial={historial(sel.id)}
          deSiempre={deSiempre?.(sel.id) ?? false}
          abrible={abrible ?? (() => true)}
          unidas={unidas?.(sel.id) ?? []}
          otras={clientes.filter(c => c.id !== sel.id)}
          onUnir={onUnir ? otraId => onUnir(otraId, sel.id) : undefined}
          onSeparar={onSeparar}
          onEditar={onEditar ? () => setEditando(sel) : undefined}
          verContacto={verContacto} verNumeros={verNumeros} puedeAgendar={puedeAgendar}
          onCerrar={() => onSel(null)}
          onAbrirTurno={onAbrirTurno}
          onAgendar={() => onAgendar(sel)}
          onWhatsApp={() => onWhatsApp(sel)}
        />
      )}
      </div>

      {agregando !== null && (
        <FormCliente inicial={agregando} rubro={rubro} clientes={clientes} real={real} onCerrar={() => setAgregando(null)} onGuardar={agregar} />
      )}
      {editando && onEditar && (
        <FormCliente inicial={editando.nombre} cliente={editando} rubro={rubro} clientes={clientes} real={real} onCerrar={() => setEditando(null)} onGuardar={async c => { if (await onEditar(c)) setEditando(null) }} />
      )}
    </div>
  )
}

/** "12/10", o "12/10/25" si fue otro año: con la API el historial llega a años anteriores. */
export function fechaDelHistorial(dia: number): string {
  const f = fechaDe(dia)
  return f.getFullYear() === fechaDe(0).getFullYear() ? fechaCorta(dia) : `${fechaCorta(dia)}/${String(f.getFullYear()).slice(-2)}`
}

/** La ficha como columna, con la misma cabecera y el mismo pie que en el modal. Se cierra con la cruz o con Escape. */
function AlLado({ titulo, bajada, icono, accion, onCerrar, children, pie }: ComponentProps<typeof Modal>) {
  const id = useId()
  return (
    <aside className="rv-card tu-cli-lado" aria-labelledby={id} onKeyDown={e => { if (e.key === 'Escape' && !(e.target instanceof Element && e.target.closest('.rv-modal'))) onCerrar() }}>
      <div className="rv-modal-cab">
        {icono}
        <div className="rv-modal-cab-txt">
          <h2 id={id} className="rv-h2" style={{ fontSize: 18, overflowWrap: 'anywhere' }}>{titulo}</h2>
          {bajada && <div className="rv-bajada" style={{ marginTop: 3, fontSize: 13 }}>{bajada}</div>}
        </div>
        {accion}
        <button type="button" className="rv-btn rv-btn--icono rv-btn--sm" onClick={onCerrar} aria-label="Cerrar la ficha"><X size={16} /></button>
      </div>
      <div className="rv-modal-cuerpo">{children}</div>
      {pie && <div className="rv-modal-pie">{pie}</div>}
    </aside>
  )
}

/** Ficha de una persona: números, próximo turno, historial y acciones. */
function FichaCliente({ alLado, cliente: c, rubro, proximo, historial, deSiempre, abrible, unidas, otras, onUnir, onSeparar, onEditar, servicios, onMembresia, verContacto, verNumeros, puedeAgendar, onCerrar, onAbrirTurno, onAgendar, onWhatsApp }: {
  /** Va al lado de la lista y no en un modal. */
  alLado: boolean
  cliente: Cliente; rubro: RubroTurnos; proximo: TurnoAgenda | null; historial: TurnoAgenda[]; deSiempre: boolean; abrible: (t: TurnoAgenda) => boolean
  unidas: FichaUnida[]; otras: Cliente[]; onUnir?: (otraId: string) => void; onSeparar?: (clave: string) => void; onEditar?: () => void
  servicios: { id: string; nombre: string }[]; onMembresia: () => void
  verContacto: boolean; verNumeros: boolean; puedeAgendar: boolean
  onCerrar: () => void; onAbrirTurno: (t: TurnoAgenda) => void; onAgendar: () => void; onWhatsApp: () => void
}) {
  const Marco = alLado ? AlLado : Modal
  const salud = esSalud(rubro)
  const pila = c.nombre.split(' ')[0]
  const [todos, setTodos] = useState(false)
  const [uniendo, setUniendo] = useState(false)
  const visibles = todos ? historial : historial.slice(0, A_LA_VISTA)
  // Las ausencias que la agenda recuerda, más la que figura en la nota de la ficha.
  const ausencias = historial.filter(t => t.estado === 'ausente').length + (c.nota?.includes('Faltó') ? 1 : 0)
  const tiles: [string, string][] = [
    ['Visitas', String(c.visitas)],
    ['Última visita', c.ultima],
    ['Ausencias', String(ausencias)],
    ...(salud ? [['Cobertura', c.obraSocial ?? '—'] as [string, string]] : verNumeros ? [['Gastado', c.gastado ? pesos(c.gastado) : '—'] as [string, string]] : []),
  ]

  return (
    <>
    <Marco
      ancho={560}
      titulo={c.nombre}
      bajada={<span className="tu-cli-datos">
        <span className="rv-num">{verContacto ? c.telefono : taparTelefono(c.telefono)}</span>{verContacto && c.email && <span>{c.email}</span>}
        {onEditar && <button type="button" className="tuc-link" onClick={onEditar}>Editar sus datos</button>}
      </span>}
      icono={<Avatar name={c.nombre} size={44} />}
      accion={<VerTutorial clave="clientes/ficha" />}
      onCerrar={onCerrar}
      pie={<>
        {onUnir && <button type="button" onClick={() => setUniendo(true)} className="rv-btn rv-btn--fantasma rv-modal-izq">Unir con otra ficha</button>}
        {verContacto && <button type="button" onClick={onWhatsApp} className="rv-btn" aria-label={`Escribirle a ${pila} por WhatsApp`}>WhatsApp</button>}
        {puedeAgendar
          ? <button type="button" onClick={onAgendar} className="rv-btn rv-btn--primario">Agendar turno</button>
          : !alLado && <button type="button" onClick={onCerrar} className="rv-btn rv-btn--primario">Listo</button>}
      </>}
    >
      <div data-ayuda="turnos-ficha-numeros" className={`tu-cli-tiles${tiles.length === 4 ? ' tu-cli-tiles--4' : ''}`}>
        {tiles.map(([k, v]) => (
          <div key={k} className="tu-cli-tile"><small>{k}</small><b className="rv-num">{v}</b></div>
        ))}
      </div>
      {c.nota && <p className="tu-cli-nota">{c.nota}</p>}

      {unidas.length > 0 && (
        <section aria-label="Fichas unidas" style={{ marginBottom: 18 }}>
          <div className="rv-rotulo" style={{ marginBottom: 4 }}>{unidas.length === 1 ? 'Ficha unida' : 'Fichas unidas'}</div>
          {unidas.map(u => (
            <div key={u.clave} className="tu-cli-unida">
              <span><b>{u.nombre}</b><small className="rv-num">{u.telefono ? (verContacto ? u.telefono : taparTelefono(u.telefono)) : 'Sin teléfono'}</small></span>
              {onSeparar && <button type="button" className="rv-link" onClick={() => onSeparar(u.clave)} aria-label={`Separar la ficha de ${u.nombre}`}>Separar</button>}
            </div>
          ))}
        </section>
      )}

      <MembresiaCliente key={`m-${c.id}`} clave={c.id} nombre={pila} servicios={servicios} onCambio={onMembresia} />
      <PuntosCliente key={c.id} clave={c.id} nombre={pila} />

      <div className="rv-rotulo" style={{ marginBottom: 8 }}>Próximo turno</div>
      {proximo ? (
        <button type="button" onClick={() => onAbrirTurno(proximo)} className="ds-hover tu-cli-hist" style={{ marginBottom: 20 }} aria-label={`Ver el turno de ${cuandoTxt(proximo.dia ?? 0).toLowerCase()} a las ${horaTxt(proximo.inicio)}`}>
          <span className="tu-cli-hist-que">{cuandoTxt(proximo.dia ?? 0)} · <span className="rv-num">{horaTxt(proximo.inicio)}</span><small>{proximo.servicio}</small></span>
          <ChevronRight size={16} color="var(--color-subtle)" aria-hidden />
        </button>
      ) : (
        <p className="rv-ayuda" style={{ margin: '0 0 20px', fontSize: 13 }}>No tiene turnos agendados.</p>
      )}

      <div className="rv-entre" style={{ marginBottom: 6 }}>
        <span className="rv-rotulo">Historial</span>
        {historial.length > 0 && <span className="rv-ayuda rv-num">{historial.length} turno{historial.length === 1 ? '' : 's'}{deSiempre ? '' : ' en dos meses'}</span>}
      </div>
      {historial.length === 0 && <p className="rv-ayuda" style={{ margin: '4px 0 0', fontSize: 13 }}>{c.visitas > 0 && !deSiempre ? 'En los últimos dos meses no tuvo turnos.' : 'Todavía no vino: el historial arranca con su primer turno.'}</p>}
      {/* Cada turno pasado se abre como cualquier otro de la agenda. */}
      <div className="tu-cli-hists">
      {visibles.map(t => {
        const cuerpo = <>
          <span className="tu-cli-hist-cuando rv-num">{fechaDelHistorial(t.dia ?? 0)}</span>
          <span className="tu-cli-hist-que">{t.servicio}<small className="rv-num">{horaTxt(t.inicio)}</small></span>
          {verNumeros && <span className="tu-cli-hist-precio rv-num">{t.membresia === 'incluido' ? 'Membresía' : pesos(t.precio)}</span>}
          {t.estado !== 'completado' && <ChipEstado estado={t.estado} size="sm" />}
        </>
        return abrible(t)
          ? <button key={t.id} type="button" className="ds-hover tu-cli-hist" onClick={() => onAbrirTurno(t)} aria-label={`Ver el turno del ${fechaDelHistorial(t.dia ?? 0)}, ${t.servicio}`}>{cuerpo}</button>
          : <div key={t.id} className="tu-cli-hist">{cuerpo}</div>
      })}
      </div>
      {historial.length > A_LA_VISTA && (
        <button type="button" onClick={() => setTodos(v => !v)} aria-expanded={todos} className="rv-btn rv-btn--sm rv-btn--fantasma" style={{ marginTop: 6, color: 'var(--chip-primary-fg)' }}>
          {todos ? 'Ver menos' : `Ver los ${historial.length} turnos`}
        </button>
      )}
      {salud && <p className="rv-ayuda" style={{ margin: '16px 0 0' }}>Datos de salud: solo los ve el equipo del consultorio.</p>}
    </Marco>
    {uniendo && onUnir && <UnirFicha cliente={c} otras={otras} verContacto={verContacto} onCerrar={() => setUniendo(false)} onUnir={id => { setUniendo(false); onUnir(id) }} />}
    </>
  )
}

/**
 * Elegir la otra ficha de la misma persona (se busca por nombre o teléfono) y confirmar. La elegida
 * pasa a ser parte de la abierta: sus turnos, visitas y lo gastado se ven acá.
 */
function UnirFicha({ cliente: c, otras, verContacto, onCerrar, onUnir }: {
  cliente: Cliente; otras: Cliente[]; verContacto: boolean; onCerrar: () => void; onUnir: (otraId: string) => void
}) {
  const [q, setQ] = useState('')
  const [elegida, setElegida] = useState<Cliente | null>(null)
  const texto = sinAcentos(q.trim())
  const digitos = q.replace(/\D/g, '')
  const lista = otras
    .filter(o => !texto || sinAcentos(o.nombre).includes(texto) || (verContacto && digitos.length >= 3 && o.telefono.replace(/\D/g, '').includes(digitos)))
    .slice(0, 8)
  const pila = c.nombre.split(' ')[0]
  return (
    <Modal
      encima
      ancho={520}
      titulo={elegida ? `¿Unir a ${elegida.nombre} con ${c.nombre}?` : `La otra ficha de ${pila}`}
      bajada={elegida
        ? `Sus turnos, visitas y lo gastado pasan a la ficha de ${c.nombre}. Si te equivocaste, la separás desde ahí.`
        : 'Por si reservó con otro teléfono u otro email.'}
      onCerrar={onCerrar}
      pie={elegida ? <>
        <button type="button" onClick={() => setElegida(null)} className="rv-btn">Volver</button>
        <button type="button" onClick={() => onUnir(elegida.id)} className="rv-btn rv-btn--primario">Unir</button>
      </> : <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>}
    >
      {!elegida && (
        <>
          <Buscador value={q} onChange={setQ} placeholder="Nombre o teléfono" label="Buscar la otra ficha" />
          <div style={{ marginTop: 10 }}>
            {lista.length === 0 && <p className="rv-ayuda" style={{ margin: '8px 0 0', fontSize: 13 }}>No hay otra ficha con ese nombre o teléfono.</p>}
            {lista.map(o => (
              <button key={o.id} type="button" className="ds-hover tu-cli-unida tu-cli-unida--elegir" onClick={() => setElegida(o)} aria-label={`Elegir a ${o.nombre}`}>
                <span><b>{o.nombre}</b><small className="rv-num">{verContacto ? o.telefono : taparTelefono(o.telefono)}</small></span>
                <span className="rv-num" style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>{o.visitas} visita{o.visitas === 1 ? '' : 's'}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}

/** Alta de un cliente, o la corrección de los datos de uno (`cliente`). `inicial` es el nombre con el que arranca (lo que se buscó). */
function FormCliente({ inicial, cliente, rubro, clientes, real, onCerrar, onGuardar }: {
  inicial: string; cliente?: Cliente; rubro: RubroTurnos; clientes: Cliente[]; real: boolean; onCerrar: () => void; onGuardar: (c: Cliente) => Promise<void>
}) {
  const [nombre, setNombre] = useState(inicial)
  const [telefono, setTelefono] = useState(cliente && tieneTelefono(cliente.telefono) ? cliente.telefono : '')
  const [email, setEmail] = useState(cliente?.email ?? '')
  const [cobertura, setCobertura] = useState(cliente?.obraSocial ?? 'Particular')
  const [nota, setNota] = useState(cliente?.nota ?? '')
  const [error, setError] = useState<{ campo: 'nombre' | 'telefono' | 'email'; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const salud = esSalud(rubro)

  const guardar = async () => {
    if (guardando) return
    const limpio = nombre.trim().replace(/\s+/g, ' ')
    const correo = email.trim().toLowerCase()
    if (!limpio) { setError({ campo: 'nombre', texto: 'Escribí el nombre y el apellido.' }); return }
    // Dos personas con el mismo nombre se distinguen por su teléfono o su email.
    const repetido = clientes.find(c => c.id !== cliente?.id && sinAcentos(c.nombre) === sinAcentos(limpio))
    if (repetido && !telefono.trim() && !correo) { setError({ campo: 'nombre', texto: `Ya tenés a ${repetido.nombre} en tu lista. Si es otra persona, ponele su teléfono.` }); return }
    if (telefono.trim() && !tieneTelefono(telefono)) { setError({ campo: 'telefono', texto: 'Revisá el teléfono: tiene que tener al menos 8 números.' }); return }
    if (correo && !/^\S+@\S+\.\S+$/.test(correo)) { setError({ campo: 'email', texto: 'Revisá el email: le falta algo.' }); return }
    setGuardando(true)
    await onGuardar({
      id: `c${Date.now()}`, visitas: 0, ultima: '—', gastado: 0, ...cliente,
      nombre: limpio, telefono: telefono.trim() || 'Sin teléfono', email: correo || undefined,
      ...(real ? {} : { nota: nota.trim() || undefined }),
      ...(salud && !real ? { obraSocial: cobertura.trim() || 'Particular' } : {}),
    })
    setGuardando(false)
  }

  return (
    <Modal
      titulo={cliente ? `Los datos de ${cliente.nombre.split(' ')[0]}` : `Agregar ${rubro.cliente.toLowerCase()}`}
      accion={cliente ? undefined : <VerTutorial clave="clientes/nuevo" />}
      encima={!!cliente}
      onCerrar={onCerrar}
      onEnviar={() => void guardar()}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" disabled={guardando} className="rv-btn rv-btn--primario">{guardando ? 'Guardando…' : cliente ? 'Guardar cambios' : 'Agregar'}</button>
      </>}
    >
      <Campo label="Nombre y apellido" value={nombre} onChange={v => { setNombre(v); setError(null) }} placeholder="Ej.: Paula Herrera" maxLength={60} />
      {error?.campo === 'nombre' && <ErrorCampo>{error.texto}</ErrorCampo>}
      <Campo label="Teléfono" value={telefono} onChange={v => { setTelefono(v); setError(null) }} placeholder="Opcional" type="tel" mono />
      {error?.campo === 'telefono' && <ErrorCampo>{error.texto}</ErrorCampo>}
      <Campo label="Email" value={email} onChange={v => { setEmail(v); setError(null) }} placeholder="Opcional, para que le lleguen los avisos" type="email" maxLength={120} />
      {error?.campo === 'email' && <ErrorCampo>{error.texto}</ErrorCampo>}
      {salud && !real && <Campo label="Cobertura" value={cobertura} onChange={setCobertura} maxLength={40} placeholder="Obra social o prepaga" />}
      {!real && <Campo label="Nota" value={nota} onChange={setNota} area maxLength={140} placeholder="Opcional. Solo la ve tu equipo." />}
    </Modal>
  )
}
