import { useMemo, useState } from 'react'
import { AtSign, Check, ChevronDown, Compass, Download, FileText, MessageCircle, Plus, Trash2 } from 'lucide-react'
import {
  platformApi,
  type ActualizarLeadInput,
  type BuscarLeadsResultado,
  type LeadClasificacion,
  type LeadEstado,
  type LeadRubro,
  type MarketingLead,
  type RubroLeadBusqueda,
} from '@/lib/platform/api'
import type { ToastVariant } from '@/design-system/components/Toast'
import {
  useFetch, Buscador, Card, Chip, ConfirmModal, Empty, ErrorBox, Field, Loader, Medidor, ModalShell, Renglon, Segmentos, Table,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
} from './ui'
import { Avance, Numero } from './contenidoUi'
import { numero } from '@/modules/ventas/panel/difusion/formato'

// Superadmin → Marketing → Leads: reemplaza a Prospección.
// Reúne en base de datos compartida (para Mateo, Alan y Ale) las dos plantillas:
// 1. Tiendas Online (Misiones, con Puerto Iguazú destacado como potencial cliente local).
// 2. Nuevos rubros (Turnos, Alquileres, Gimnasios y POS), con tope de hasta 5 pilotos en Puerto Iguazú
//    (cortesía máx. 3 meses) y el resto marcado como leads de venta cerrada.

type Aviso = { variant: ToastVariant; title: string; description?: string }
type Plantilla = 'TIENDA' | 'NUEVOS_RUBROS'
type RubroNuevo = Exclude<LeadRubro, 'TIENDA'>
type FiltroCanal = 'TODOS' | 'AMBOS' | 'WPP' | 'IG' | 'PRESENCIAL'
type FiltroAvance = 'TODOS' | 'PENDIENTE' | 'CONTACTADO' | 'ACTIVO' | 'CERRADO' | 'DESCARTADO'

const RUBROS_NUEVOS: { id: RubroNuevo; label: string; desc: string }[] = [
  { id: 'TURNOS', label: 'Turnos', desc: 'Barberías, peluquerías, estética, salud' },
  { id: 'ALQUILERES', label: 'Alquileres', desc: 'Canchas, salones de eventos, cabañas/aparts' },
  { id: 'GIMNASIO', label: 'Gimnasios', desc: 'Gimnasios, crossfit, pilates, yoga, artes marciales' },
  { id: 'POS', label: 'POS / Mostrador', desc: 'Minimarkets, ferreterías, dietéticas, vinotecas, pet shops' },
]

const ESTADOS: { id: LeadEstado; texto: string }[] = [
  { id: 'NUEVO', texto: 'Nuevo' },
  { id: 'CONTACTADO', texto: 'Contactado' },
  { id: 'RESPONDIO', texto: 'Respondió' },
  { id: 'DEMO', texto: 'Demo' },
  { id: 'PILOTO_ACTIVO', texto: 'Piloto activo' },
  { id: 'CLIENTE', texto: 'Cliente' },
  { id: 'DESCARTADO', texto: 'Descartado' },
  { id: 'NO_CONTACTAR', texto: 'No contactar' },
]

const EQUIPO = ['Mateo', 'Alan', 'Ale'] as const

const esIguazu = (loc: string) =>
  loc.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'puerto iguazu'

function canalDe(lead: MarketingLead): Exclude<FiltroCanal, 'TODOS'> {
  if (lead.whatsappUrl && lead.instagram) return 'AMBOS'
  if (lead.whatsappUrl) return 'WPP'
  if (lead.instagram) return 'IG'
  return 'PRESENCIAL'
}

function etiquetaClasificacion(c: LeadClasificacion, rubro: LeadRubro): { text: string; tone: 'green' | 'blue' | 'gray' } {
  if (c === 'PILOTO') return { text: 'Piloto · Cortesía 3m', tone: 'blue' }
  if (c === 'POTENCIAL_LOCAL') return { text: rubro === 'TIENDA' ? 'Potencial · Iguazú' : 'Posible piloto · Iguazú', tone: 'green' }
  return { text: 'Lead · Venta', tone: 'gray' }
}

function descargarCsv(leads: MarketingLead[], nombreArchivo: string) {
  const esc = (v: string | null | undefined) => {
    const s = (v ?? '').replace(/"/g, '""')
    return /[",;\n]/.test(s) ? `"${s}"` : s
  }
  const headers = [
    'Rubro', 'Subrubro', 'Clasificación', 'Zona', 'Departamento', 'Localidad',
    'Negocio', 'Teléfono', 'WhatsApp', 'Instagram', 'Web / Canal', 'Reseñas',
    'Dirección', 'Contactado', 'Contactado por', 'Estado', 'Responsable', 'Notas',
  ]
  const filas = leads.map((l) => [
    l.rubro, l.subrubro, l.clasificacion, l.zona, l.departamento, l.localidad,
    l.negocio, l.telefono ?? '', l.whatsappUrl ?? '', l.instagram ?? '', l.webActual ?? '',
    l.resenas ?? '', l.direccion ?? '', l.contactado ? 'Sí' : 'No', l.contactadoPor ?? '',
    l.estado, l.asignadoA ?? '', l.notas ?? '',
  ].map(esc).join(','))
  const blob = new Blob(['\uFEFF' + [headers.join(','), ...filas].join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivo
  a.click()
  URL.revokeObjectURL(url)
}

export function PanelLeads({ puedeEditar, setAviso }: { puedeEditar: boolean; setAviso: (a: Aviso) => void }) {
  const [tick, setTick] = useState(0)
  const { data, loading, error } = useFetch(() => platformApi.leadsListar(), [tick])
  const [cambiosLocales, setCambiosLocales] = useState<Record<string, MarketingLead>>({})

  const [plantilla, setPlantilla] = useState<Plantilla>('TIENDA')
  const [rubroNuevo, setRubroNuevo] = useState<RubroNuevo>('TURNOS')
  const [clasificacionFiltro, setClasificacionFiltro] = useState<'TODAS' | LeadClasificacion>('TODAS')
  const [canalFiltro, setCanalFiltro] = useState<FiltroCanal>('TODOS')
  const [avanceFiltro, setAvanceFiltro] = useState<FiltroAvance>('TODOS')
  const [localidadFiltro, setLocalidadFiltro] = useState('TODAS')
  const [responsableFiltro, setResponsableFiltro] = useState('TODOS')
  const [busqueda, setBusqueda] = useState('')

  const [creando, setCreando] = useState(false)
  const [buscandoMas, setBuscandoMas] = useState(false)
  const [editandoNota, setEditandoNota] = useState<MarketingLead | null>(null)
  const [eliminando, setEliminando] = useState<MarketingLead | null>(null)

  const rubroActivo: LeadRubro = plantilla === 'TIENDA' ? 'TIENDA' : rubroNuevo

  const todosLeads = useMemo(() => {
    const base = data?.leads ?? []
    return base.map((l) => cambiosLocales[l.id] ?? l)
  }, [data, cambiosLocales])

  const leadsDelRubro = useMemo(
    () => todosLeads.filter((l) => l.rubro === rubroActivo),
    [todosLeads, rubroActivo],
  )

  const localidadesDisponibles = useMemo(() => {
    const counts = new Map<string, number>()
    for (const l of leadsDelRubro) counts.set(l.localidad, (counts.get(l.localidad) ?? 0) + 1)
    return Array.from(counts.entries()).sort((a, b) => {
      if (esIguazu(a[0])) return -1
      if (esIguazu(b[0])) return 1
      return b[1] - a[1] || a[0].localeCompare(b[0])
    })
  }, [leadsDelRubro])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const list = leadsDelRubro.filter((l) => {
      if (clasificacionFiltro !== 'TODAS' && l.clasificacion !== clasificacionFiltro) return false
      if (canalFiltro !== 'TODOS' && canalDe(l) !== canalFiltro) return false
      if (localidadFiltro !== 'TODAS' && l.localidad !== localidadFiltro) return false
      if (responsableFiltro === 'SIN_ASIGNAR' && l.asignadoA) return false
      if (responsableFiltro !== 'TODOS' && responsableFiltro !== 'SIN_ASIGNAR' && l.asignadoA !== responsableFiltro) return false
      if (avanceFiltro === 'PENDIENTE' && (l.contactado || l.estado === 'DESCARTADO' || l.estado === 'NO_CONTACTAR')) return false
      if (avanceFiltro === 'CONTACTADO' && !l.contactado) return false
      if (avanceFiltro === 'ACTIVO' && !['RESPONDIO', 'DEMO'].includes(l.estado)) return false
      if (avanceFiltro === 'CERRADO' && !['PILOTO_ACTIVO', 'CLIENTE'].includes(l.estado)) return false
      if (avanceFiltro === 'DESCARTADO' && !['DESCARTADO', 'NO_CONTACTAR'].includes(l.estado)) return false
      if (q) {
        const match = [l.negocio, l.subrubro, l.localidad, l.departamento, l.telefono ?? '', l.instagram ?? '', l.notas ?? '']
          .some((t) => t.toLowerCase().includes(q))
        if (!match) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      const rankClasif = (c: LeadClasificacion) => (c === 'PILOTO' ? 0 : c === 'POTENCIAL_LOCAL' ? 1 : 2)
      const rc = rankClasif(a.clasificacion) - rankClasif(b.clasificacion)
      if (rc !== 0) return rc
      if (a.contactado !== b.contactado) return a.contactado ? 1 : -1
      if (esIguazu(a.localidad) !== esIguazu(b.localidad)) return esIguazu(a.localidad) ? -1 : 1
      return a.localidad.localeCompare(b.localidad) || a.negocio.localeCompare(b.negocio)
    })
  }, [leadsDelRubro, clasificacionFiltro, canalFiltro, avanceFiltro, localidadFiltro, responsableFiltro, busqueda])

  const statsRubro = useMemo(() => {
    const total = leadsDelRubro.length
    const contactados = leadsDelRubro.filter((l) => l.contactado).length
    const conWpp = leadsDelRubro.filter((l) => !!l.whatsappUrl).length
    const conIg = leadsDelRubro.filter((l) => !!l.instagram).length
    const pilotos = leadsDelRubro.filter((l) => l.clasificacion === 'PILOTO').length
    const potenciales = leadsDelRubro.filter((l) => l.clasificacion === 'POTENCIAL_LOCAL').length
    return { total, contactados, conWpp, conIg, pilotos, potenciales }
  }, [leadsDelRubro])

  const cambiarPlantilla = (p: Plantilla) => {
    setPlantilla(p)
    setClasificacionFiltro('TODAS')
    setCanalFiltro('TODOS')
    setLocalidadFiltro('TODAS')
  }

  const cambiarRubroNuevo = (r: RubroNuevo) => {
    setRubroNuevo(r)
    setClasificacionFiltro('TODAS')
    setCanalFiltro('TODOS')
    setLocalidadFiltro('TODAS')
  }

  const actualizarLead = async (lead: MarketingLead, cambios: ActualizarLeadInput, mensajeOk?: string) => {
    if (!puedeEditar) return
    const previo = cambiosLocales[lead.id] ?? lead
    const optimista: MarketingLead = {
      ...previo,
      ...cambios,
      estado: cambios.estado ?? (cambios.contactado === true && previo.estado === 'NUEVO' ? 'CONTACTADO' : cambios.contactado === false && previo.estado === 'CONTACTADO' ? 'NUEVO' : previo.estado),
      contactado: cambios.contactado ?? (cambios.estado && ['CONTACTADO', 'RESPONDIO', 'DEMO', 'PILOTO_ACTIVO', 'CLIENTE'].includes(cambios.estado) ? true : cambios.estado === 'NUEVO' ? false : previo.contactado),
    }
    setCambiosLocales((m) => ({ ...m, [lead.id]: optimista }))
    try {
      const guardado = await platformApi.leadsActualizar(lead.id, cambios)
      setCambiosLocales((m) => ({ ...m, [lead.id]: guardado }))
      if (mensajeOk) setAviso({ variant: 'success', title: mensajeOk })
    } catch (e) {
      setCambiosLocales((m) => ({ ...m, [lead.id]: previo }))
      setAviso({
        variant: 'error',
        title: 'No se pudo actualizar el lead',
        description: e instanceof Error ? e.message : undefined,
      })
    }
  }

  if (loading && !data) return <Card title="Leads"><Loader /></Card>
  if (error || !data) {
    return (
      <ErrorBox
        msg="No se pudieron cargar los leads."
        action={<button type="button" onClick={() => setTick((n) => n + 1)} style={btnGhostSm}>Reintentar</button>}
      />
    )
  }

  const totalTiendas = todosLeads.filter((l) => l.rubro === 'TIENDA').length
  const totalNuevosRubros = todosLeads.filter((l) => l.rubro !== 'TIENDA').length

  // Lo que se puede hacer con un lead es lo mismo en la tabla de la compu y en la lista del teléfono.
  const controles = (l: MarketingLead) => ({
    contactado: (
      <button
        type="button"
        className="mk-check"
        aria-pressed={l.contactado}
        aria-label={l.contactado ? `Desmarcar ${l.negocio} como contactado` : `Marcar ${l.negocio} como contactado`}
        disabled={!puedeEditar}
        onClick={() => void actualizarLead(l, { contactado: !l.contactado })}
      >
        <Check size={15} strokeWidth={3} />
      </button>
    ),
    piloto: plantilla === 'NUEVOS_RUBROS' && esIguazu(l.localidad) && puedeEditar && (
      <button
        type="button"
        className="mk-texto"
        onClick={() => void actualizarLead(
          l,
          { clasificacion: l.clasificacion === 'PILOTO' ? 'POTENCIAL_LOCAL' : 'PILOTO' },
          l.clasificacion === 'PILOTO' ? 'Quitado de Piloto' : 'Elegido como Piloto',
        )}
      >
        {l.clasificacion === 'PILOTO' ? 'Quitar de Piloto' : 'Elegir como Piloto'}
      </button>
    ),
    estado: (
      <select
        aria-label={`Estado de ${l.negocio}`}
        value={l.estado}
        disabled={!puedeEditar}
        onChange={(e) => void actualizarLead(l, { estado: e.target.value as LeadEstado })}
        className="mk-select"
      >
        {ESTADOS.map((es) => <option key={es.id} value={es.id}>{es.texto}</option>)}
      </select>
    ),
    equipo: (
      <select
        aria-label={`Responsable de ${l.negocio}`}
        value={l.asignadoA ?? ''}
        disabled={!puedeEditar}
        onChange={(e) => void actualizarLead(l, { asignadoA: e.target.value || null })}
        className="mk-select"
      >
        <option value="">—</option>
        {EQUIPO.map((p) => <option key={p} value={p}>{p}</option>)}
      </select>
    ),
    contacto: <Contacto lead={l} />,
  })

  return (
    <div className="sa-columna mk-leads">
      {/* Las dos listas que lleva el equipo: las tiendas online y los rubros nuevos. */}
      <div className="sa-junto">
        <div className="sa-herramientas mk-lista-cab">
          <Segmentos
            etiqueta="Plantillas de leads"
            valor={plantilla}
            onCambiar={cambiarPlantilla}
            opciones={[
              { id: 'TIENDA', texto: `Tiendas online · ${totalTiendas}` },
              { id: 'NUEVOS_RUBROS', texto: `Nuevos rubros · ${totalNuevosRubros}` },
            ]}
          />
          <div className="sa-varios sa-empuja mk-acciones-lista">
            <button
              type="button"
              onClick={() => descargarCsv(visibles, `orbita-leads-${rubroActivo.toLowerCase()}.csv`)}
              className="ds-hover"
              style={btnGhost}
            >
              <Download size={15} /> Exportar CSV ({visibles.length})
            </button>
            {puedeEditar && (
              <>
                <button type="button" onClick={() => setBuscandoMas(true)} className="ds-hover" style={btnGhost}>
                  <Compass size={15} /> Buscar más leads
                </button>
                <button type="button" onClick={() => setCreando(true)} className="mk-flota" style={btnPrimary}>
                  <Plus size={16} /> Agregar lead
                </button>
              </>
            )}
          </div>
        </div>
      {plantilla === 'NUEVOS_RUBROS' && (
        <>
        <div role="group" aria-label="Rubros nuevos" className="sa-solapas">
          {RUBROS_NUEVOS.map((r) => {
            const items = todosLeads.filter((l) => l.rubro === r.id)
            const pilotos = items.filter((l) => l.clasificacion === 'PILOTO').length
            return (
              <button key={r.id} type="button" aria-pressed={rubroNuevo === r.id} onClick={() => cambiarRubroNuevo(r.id)}>
                {r.label}<em>{items.length} · {pilotos}/5 pilotos</em>
              </button>
            )
          })}
        </div>
        <p className="sa-nota">
          {RUBROS_NUEVOS.find((r) => r.id === rubroNuevo)?.desc}. Hasta 5 pilotos de Puerto Iguazú por rubro (cortesía máx. 3 meses), que se eligen con «Elegir como Piloto»; el resto, leads de venta cerrada.
        </p>
        </>
      )}
      </div>

      <Avance pct={statsRubro.total > 0 ? (statsRubro.contactados / statsRubro.total) * 100 : 0}>
        <Numero principal etiqueta="Contactados" valor={numero(statsRubro.contactados)} de={statsRubro.total} />
        {plantilla === 'NUEVOS_RUBROS' && <Numero etiqueta="Pilotos en Puerto Iguazú" valor={numero(statsRubro.pilotos)} de={5} />}
        <Numero etiqueta={plantilla === 'TIENDA' ? 'Potenciales en Iguazú' : 'Posibles pilotos'} valor={numero(statsRubro.potenciales)} />
        <Numero etiqueta="Con WhatsApp" valor={numero(statsRubro.conWpp)} />
        <Numero etiqueta="Con Instagram" valor={numero(statsRubro.conIg)} />
      </Avance>

      <div className="sa-filtros">
        <div role="group" aria-label="Avance" className="sa-solapas">
          {([
            ['TODOS', 'Todos'],
            ['PENDIENTE', 'Sin contactar'],
            ['CONTACTADO', 'Contactados'],
            ['ACTIVO', 'Respondió / Demo'],
            ['CERRADO', 'Piloto / Cliente'],
            ['DESCARTADO', 'Descartados'],
          ] as [FiltroAvance, string][]).map(([id, txt]) => (
            <button key={id} type="button" aria-pressed={avanceFiltro === id} onClick={() => setAvanceFiltro(id)}>{txt}</button>
          ))}
        </div>
        <div className="sa-herramientas sa-con-aire">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Negocio, rubro, teléfono o @ig" etiqueta="Buscar leads" />
          <div className="mk-tira">
          <select aria-label="Filtrar por tipo" value={clasificacionFiltro} onChange={(e) => setClasificacionFiltro(e.target.value as 'TODAS' | LeadClasificacion)} className="ds-field" style={inputStyle}>
            <option value="TODAS">Todo tipo</option>
            {plantilla === 'TIENDA' ? (
              <>
                <option value="POTENCIAL_LOCAL">Potenciales Iguazú ({statsRubro.potenciales})</option>
                <option value="LEAD">Leads resto de Misiones</option>
              </>
            ) : (
              <>
                <option value="PILOTO">Pilotos elegidos ({statsRubro.pilotos}/5)</option>
                <option value="POTENCIAL_LOCAL">Posibles pilotos Iguazú ({statsRubro.potenciales})</option>
                <option value="LEAD">Leads resto ({statsRubro.total - statsRubro.pilotos - statsRubro.potenciales})</option>
              </>
            )}
          </select>
          <select aria-label="Filtrar por canal" value={canalFiltro} onChange={(e) => setCanalFiltro(e.target.value as FiltroCanal)} className="ds-field" style={inputStyle}>
            {([
              ['TODOS', 'Todo canal'],
              ['AMBOS', 'WPP + IG'],
              ['WPP', 'Solo WhatsApp'],
              ['IG', 'Solo IG'],
              ['PRESENCIAL', 'Presencial Iguazú'],
            ] as [FiltroCanal, string][]).map(([id, txt]) => <option key={id} value={id}>{txt}</option>)}
          </select>
          <select aria-label="Filtrar por localidad" value={localidadFiltro} onChange={(e) => setLocalidadFiltro(e.target.value)} className="ds-field" style={inputStyle}>
            <option value="TODAS">Toda localidad</option>
            {localidadesDisponibles.map(([loc, n]) => (
              <option key={loc} value={loc}>{loc} ({n})</option>
            ))}
          </select>
          <select aria-label="Filtrar por responsable" value={responsableFiltro} onChange={(e) => setResponsableFiltro(e.target.value)} className="ds-field" style={inputStyle}>
            <option value="TODOS">Todo el equipo</option>
            {EQUIPO.map((p) => <option key={p} value={p}>Responsable: {p}</option>)}
            <option value="SIN_ASIGNAR">Sin asignar</option>
          </select>
          </div>
        </div>
      </div>

      <Card noPad>
        {visibles.length === 0 ? (
          <Empty text="No hay leads con esos filtros. Probá limpiar la búsqueda o cambiar de localidad." />
        ) : (
          <>
            <div className="sa-solo-compu mk-tabla-leads">
              <Table
                head={['OK', 'Negocio y rubro', 'Tipo', 'Localidad', 'Contacto', 'Estado', 'Equipo', '']}
                alignRight={[7]}
                rows={visibles.map((l) => {
                  const badge = etiquetaClasificacion(l.clasificacion, l.rubro)
                  const c = controles(l)
                  return {
                    key: l.id,
                    cells: [
                      <span key="ok" className="mk-ok">
                        {c.contactado}
                        {l.contactado && l.contactadoPor && <small>{l.contactadoPor.split(' ')[0]}</small>}
                      </span>,
                      <div key="n" className="mk-negocio">
                        <b>{l.negocio}</b>
                        <small>{l.subrubro}{l.resenas ? ` · ${l.resenas}` : ''}</small>
                        {l.direccion && <small>{l.direccion}</small>}
                        <small className="mk-angosto">{l.localidad}{l.clasificacion !== 'LEAD' && ` · ${badge.text.split(' · ')[0]}`}</small>
                      </div>,
                      <span key="t" className="mk-tipo"><Chip text={badge.text} tone={badge.tone} dot />{c.piloto}</span>,
                      <div key="l" className="sa-dos"><b>{l.localidad}</b>{l.departamento !== l.localidad && <small>{l.departamento}</small>}</div>,
                      <span key="c" className="mk-contacto">{c.contacto}</span>,
                      c.estado,
                      c.equipo,
                      <span key="a" className="sa-varios sa-al-final mk-iconos">
                        <button
                          type="button"
                          onClick={() => setEditandoNota(l)}
                          className="mk-icono"
                          data-con={l.notas ? '' : undefined}
                          title={l.notas || 'Agregar nota'}
                          aria-label={`Notas de ${l.negocio}`}
                        >
                          <FileText size={16} />
                        </button>
                        {puedeEditar && (
                          <button type="button" onClick={() => setEliminando(l)} className="mk-icono" title="Eliminar" aria-label={`Eliminar ${l.negocio}`}>
                            <Trash2 size={16} />
                          </button>
                        )}
                      </span>,
                    ],
                  }
                })}
              />
            </div>

            {/* En el teléfono: tildar y escribir quedan a un toque; el resto se abre tocando el nombre. */}
            <ul className="sa-solo-celu mk-filas">
              {visibles.map((l) => {
                const c = controles(l)
                const avance = [
                  l.estado !== 'NUEVO' && ESTADOS.find((e) => e.id === l.estado)?.texto,
                  l.clasificacion !== 'LEAD' && l.estado !== 'PILOTO_ACTIVO' && etiquetaClasificacion(l.clasificacion, l.rubro).text.split(' · ')[0],
                  l.asignadoA,
                ].filter(Boolean).join(' · ')
                return (
                  <li key={l.id}>
                    {c.contactado}
                    <details>
                      <summary>
                        <span>
                          <b>{l.negocio}</b>
                          <small>{l.subrubro} · {l.localidad}</small>
                          {avance && <small className="mk-avance">{avance}</small>}
                        </span>
                        <ChevronDown size={17} aria-hidden="true" />
                      </summary>
                      <div className="mk-mas">
                        {(l.direccion || l.resenas) && <p className="sa-nota">{[l.direccion, l.resenas].filter(Boolean).join(' · ')}</p>}
                        <span className="mk-contacto">{c.contacto}</span>
                        <div className="mk-par">
                          <label><span>Estado</span>{c.estado}</label>
                          <label><span>Responsable</span>{c.equipo}</label>
                        </div>
                        {l.contactado && l.contactadoPor && <p className="sa-nota">Lo contactó {l.contactadoPor.split(' ')[0]}</p>}
                        {l.notas && <p className="sa-parrafo">{l.notas}</p>}
                        <div className="sa-varios">
                          {c.piloto}
                          <button type="button" onClick={() => setEditandoNota(l)} className="ds-hover" style={btnGhostSm}><FileText size={15} /> {l.notas ? 'Nota' : 'Agregar nota'}</button>
                          {puedeEditar && <button type="button" onClick={() => setEliminando(l)} className="ds-hover" aria-label={`Eliminar ${l.negocio}`} style={{ ...btnGhostSm, color: 'var(--chip-error-fg)' }}><Trash2 size={15} /> Eliminar</button>}
                        </div>
                      </div>
                    </details>
                    {l.whatsappUrl && (
                      <a href={l.whatsappUrl} target="_blank" rel="noreferrer" className="mk-wa" aria-label={`Escribirle a ${l.negocio} por WhatsApp`}>
                        <MessageCircle size={20} aria-hidden="true" />
                      </a>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="sa-total">{visibles.length === statsRubro.total ? `${visibles.length} leads` : `${visibles.length} de ${statsRubro.total} leads`}. {puedeEditar ? 'Tildá el check apenas contactes un comercio: se guarda para Mateo, Alan y Ale.' : 'El check marca a los que ya se contactó: lo van tildando Mateo, Alan y Ale.'}</div>
          </>
        )}
      </Card>

      {creando && (
        <ModalNuevoLead
          rubroInicial={rubroActivo}
          onClose={() => setCreando(false)}
          onCreado={(nuevo) => {
            setCreando(false)
            setCambiosLocales((m) => ({ ...m, [nuevo.id]: nuevo }))
            setTick((n) => n + 1)
            setAviso({ variant: 'success', title: `Lead agregado: ${nuevo.negocio}` })
          }}
        />
      )}

      {buscandoMas && (
        <ModalBuscarLeads
          rubroInicial={plantilla === 'NUEVOS_RUBROS' ? rubroNuevo : 'TODOS'}
          onClose={() => setBuscandoMas(false)}
          onBuscado={(res) => {
            setTick((n) => n + 1)
            setAviso({
              variant: res.nuevos > 0 ? 'success' : 'info',
              title: res.nuevos > 0 ? `${res.nuevos} leads nuevos guardados` : 'Sin leads nuevos en este lote',
              description: `${res.consultasEjecutadas} búsquedas en Misiones (${res.duplicados} duplicados omitidos).`,
            })
          }}
        />
      )}

      {editandoNota && (
        <ModalNotaLead
          lead={editandoNota}
          puedeEditar={puedeEditar}
          onClose={() => setEditandoNota(null)}
          onGuardar={async (notas) => {
            await actualizarLead(editandoNota, { notas }, 'Nota guardada')
            setEditandoNota(null)
          }}
        />
      )}

      {eliminando && (
        <ConfirmModal
          title={`Eliminar ${eliminando.negocio}`}
          body="Se borra este lead de la lista compartida del equipo. Si era un piloto, libera el lugar."
          confirmLabel="Eliminar"
          onCancel={() => setEliminando(null)}
          onConfirm={async () => {
            await platformApi.leadsEliminar(eliminando.id)
            setEliminando(null)
            setTick((n) => n + 1)
            setAviso({ variant: 'success', title: 'Lead eliminado' })
          }}
        />
      )}
    </div>
  )
}

/** Por dónde se le escribe a un lead: su WhatsApp, su Instagram o, si no tiene ninguno, yendo al local. */
function Contacto({ lead: l }: { lead: MarketingLead }) {
  const igClean = l.instagram?.replace(/^@/, '')
  return (
    <>
      {l.whatsappUrl && (
        <a href={l.whatsappUrl} target="_blank" rel="noreferrer" title={l.telefono ?? 'Abrir WhatsApp'}>
          <MessageCircle size={14} aria-hidden="true" />{l.telefono ?? 'WhatsApp'}
        </a>
      )}
      {igClean && (
        <a href={`https://www.instagram.com/${igClean}/`} target="_blank" rel="noreferrer">
          <AtSign size={14} aria-hidden="true" />{l.instagram}
        </a>
      )}
      {!l.whatsappUrl && !igClean && <span className="sa-nota">Acercarse al local</span>}
    </>
  )
}

function ModalNuevoLead({ rubroInicial, onClose, onCreado }: {
  rubroInicial: LeadRubro; onClose: () => void; onCreado: (l: MarketingLead) => void
}) {
  const [rubro, setRubro] = useState<LeadRubro>(rubroInicial)
  const [negocio, setNegocio] = useState('')
  const [subrubro, setSubrubro] = useState('')
  const [localidad, setLocalidad] = useState('Puerto Iguazú')
  const [clasificacion, setClasificacion] = useState<LeadClasificacion>('POTENCIAL_LOCAL')
  const [telefono, setTelefono] = useState('')
  const [instagram, setInstagram] = useState('')
  const [direccion, setDireccion] = useState('')
  const [asignadoA, setAsignadoA] = useState('')
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    setError('')
    try {
      const creado = await platformApi.leadsCrear({
        rubro,
        negocio: negocio.trim(),
        subrubro: subrubro.trim(),
        localidad: localidad.trim(),
        clasificacion,
        telefono: telefono.trim() || undefined,
        instagram: instagram.trim() || undefined,
        direccion: direccion.trim() || undefined,
        asignadoA: asignadoA || undefined,
        notas: notas.trim() || undefined,
      })
      onCreado(creado)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el lead.')
      setGuardando(false)
    }
  }

  return (
    <ModalShell title="Agregar lead o piloto" onClose={onClose} cerrarAlClickAfuera={false} ancho={520}>
      <form onSubmit={enviar} className="sa-formulario">
        {error && <ErrorBox msg={error} />}
        <div className="mk-dos">
          <Field label="Rubro">
            <select
              value={rubro}
              onChange={(e) => {
                const r = e.target.value as LeadRubro
                setRubro(r)
                setClasificacion(esIguazu(localidad) ? 'POTENCIAL_LOCAL' : 'LEAD')
              }}
              style={inputStyle}
            >
              <option value="TIENDA">Tienda Online</option>
              <option value="TURNOS">Turnos</option>
              <option value="ALQUILERES">Alquileres</option>
              <option value="GIMNASIO">Gimnasios</option>
              <option value="POS">POS / Mostrador</option>
            </select>
          </Field>
          <Field label="Tipo">
            <select value={clasificacion} onChange={(e) => setClasificacion(e.target.value as LeadClasificacion)} style={inputStyle}>
              {rubro === 'TIENDA' ? (
                <>
                  <option value="POTENCIAL_LOCAL">Potencial · Iguazú</option>
                  <option value="LEAD">Lead · Venta</option>
                </>
              ) : (
                <>
                  <option value="POTENCIAL_LOCAL">Posible piloto · Iguazú</option>
                  <option value="PILOTO">Piloto · Iguazú (máx. 5)</option>
                  <option value="LEAD">Lead · Venta cerrada</option>
                </>
              )}
            </select>
          </Field>
        </div>

        <Field label="Nombre del negocio">
          <input required value={negocio} onChange={(e) => setNegocio(e.target.value)} placeholder="Ej: Barbería Centro" style={inputStyle} />
        </Field>

        <div className="mk-dos">
          <Field label="Subrubro">
            <input required value={subrubro} onChange={(e) => setSubrubro(e.target.value)} placeholder="Ej: Barbería / Indumentaria" style={inputStyle} />
          </Field>
          <Field label="Localidad">
            <input required value={localidad} onChange={(e) => setLocalidad(e.target.value)} placeholder="Puerto Iguazú" style={inputStyle} />
          </Field>
        </div>

        <div className="mk-dos">
          <Field label="Teléfono / WhatsApp">
            <input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="03757 ..." style={inputStyle} />
          </Field>
          <Field label="Instagram">
            <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@usuario" style={inputStyle} />
          </Field>
        </div>

        <div className="mk-dos">
          <Field label="Dirección (opcional)">
            <input value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Av. Victoria Aguirre…" style={inputStyle} />
          </Field>
          <Field label="Responsable">
            <select value={asignadoA} onChange={(e) => setAsignadoA(e.target.value)} style={inputStyle}>
              <option value="">Sin asignar</option>
              {EQUIPO.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Notas">
          <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} style={{ ...inputStyle, height: 'auto', padding: '10px 12px', lineHeight: 1.5, resize: 'vertical' }} />
        </Field>

        <div className="sa-acciones" style={{ marginTop: 8 }}>
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={guardando} style={{ ...btnPrimary, opacity: guardando ? 0.6 : 1 }}>
            {guardando ? 'Guardando…' : 'Guardar lead'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

function ModalNotaLead({ lead, puedeEditar, onClose, onGuardar }: {
  lead: MarketingLead; puedeEditar: boolean; onClose: () => void; onGuardar: (notas: string) => Promise<void>
}) {
  const [notas, setNotas] = useState(lead.notas ?? '')
  const [guardando, setGuardando] = useState(false)
  return (
    <ModalShell title={`Notas · ${lead.negocio}`} onClose={onClose} ancho={460}>
      <div className="sa-formulario">
        <p className="sa-nota">
          {lead.rubro === 'TIENDA' ? 'Tienda online' : RUBROS_NUEVOS.find((r) => r.id === lead.rubro)?.label} · {lead.subrubro} · {lead.localidad}
        </p>
        <textarea
          value={notas}
          disabled={!puedeEditar}
          onChange={(e) => setNotas(e.target.value)}
          rows={5}
          aria-label={`Notas de ${lead.negocio}`}
          placeholder="Ej: Hablamos con el dueño, le gustó la demo, volver a escribir el viernes…"
          style={{ ...inputStyle, height: 'auto', padding: 12, lineHeight: 1.5, resize: 'vertical' }}
        />
        <div className="sa-acciones">
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cerrar</button>
          {puedeEditar && (
            <button
              type="button"
              disabled={guardando}
              onClick={async () => {
                setGuardando(true)
                await onGuardar(notas.trim())
                setGuardando(false)
              }}
              style={{ ...btnPrimary, opacity: guardando ? 0.6 : 1 }}
            >
              {guardando ? 'Guardando…' : 'Guardar nota'}
            </button>
          )}
        </div>
      </div>
    </ModalShell>
  )
}

function ModalBuscarLeads({
  rubroInicial,
  onClose,
  onBuscado,
}: {
  rubroInicial: 'TODOS' | RubroLeadBusqueda
  onClose: () => void
  onBuscado: (res: BuscarLeadsResultado) => void
}) {
  const [estadoTick, setEstadoTick] = useState(0)
  const { data: estado, loading, error } = useFetch(() => platformApi.leadsBusquedasEstado(), [estadoTick])
  const [rubro, setRubro] = useState<'TODOS' | RubroLeadBusqueda>(rubroInicial)
  const [localidad, setLocalidad] = useState('')
  const [maxConsultas, setMaxConsultas] = useState(8)
  const [buscando, setBuscando] = useState(false)
  const [errRun, setErrRun] = useState('')
  const [resultado, setResultado] = useState<BuscarLeadsResultado | null>(null)

  const ejecutar = async (e: React.FormEvent) => {
    e.preventDefault()
    setBuscando(true)
    setErrRun('')
    try {
      const res = await platformApi.leadsBuscarMas({
        rubro,
        localidad: localidad || undefined,
        maxConsultas,
      })
      setResultado(res)
      setEstadoTick((t) => t + 1)
      onBuscado(res)
    } catch (err) {
      setErrRun(err instanceof Error ? err.message : 'No se pudo completar la búsqueda automática.')
    } finally {
      setBuscando(false)
    }
  }

  return (
    <ModalShell title="Buscar más leads en Misiones (incremental)" onClose={onClose} cerrarAlClickAfuera={false} ancho={640}>
      <div className="sa-formulario">
        <p className="sa-nota">
          Cada búsqueda ya hecha se guarda con su checkpoint y los negocios existentes se filtran por clave, Google Place ID, WhatsApp e Instagram para no repetir ni pisar pilotos elegidos.
        </p>

        {loading && !estado && <Loader />}
        {error && <ErrorBox msg="No se pudo leer el estado de búsquedas." />}

        {estado && (
          <>
            {!estado.serperConfigurado && (
              <ErrorBox msg="Falta configurar SERPER_API_KEY en el servidor para consultar Google Maps automáticamente." />
            )}

            <div className="mk-dos mk-medidores">
              {RUBROS_NUEVOS.map((r) => {
                const st = estado.porRubro[r.id]
                const pct = st.totales > 0 ? Math.round((st.hechas / st.totales) * 100) : 0
                return <Medidor key={r.id} nombre={r.label} texto={`${st.hechas} de ${st.totales} · faltan ${st.pendientes}`} pct={pct} />
              })}
            </div>

            <form onSubmit={ejecutar} className="sa-formulario">
              {errRun && <ErrorBox msg={errRun} />}

              <div className="mk-dos">
                <Field label="Rubro">
                  <select value={rubro} onChange={(e) => setRubro(e.target.value as 'TODOS' | RubroLeadBusqueda)} style={inputStyle}>
                    <option value="TODOS">Todos los nuevos rubros</option>
                    <option value="TURNOS">Turnos</option>
                    <option value="ALQUILERES">Alquileres</option>
                    <option value="GIMNASIO">Gimnasios</option>
                    <option value="POS">POS / Mostrador</option>
                  </select>
                </Field>

                <Field label="Consultas">
                  <select value={maxConsultas} onChange={(e) => setMaxConsultas(Number(e.target.value))} style={inputStyle}>
                    <option value={4}>4 lotes</option>
                    <option value={8}>8 lotes</option>
                    <option value={12}>12 lotes</option>
                    <option value={20}>20 lotes</option>
                  </select>
                </Field>
              </div>
              <Field label="Localidad">
                <select value={localidad} onChange={(e) => setLocalidad(e.target.value)} style={inputStyle}>
                  <option value="">Automático (próximas pendientes en Misiones)</option>
                  {estado.localidades.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
              </Field>

              {resultado && (
                <div className="sa-aviso" data-tono="green">
                  <span>
                    <strong>Última corrida:</strong> {resultado.consultasEjecutadas} búsquedas ejecutadas ·{' '}
                    <strong>{resultado.nuevos}</strong> leads nuevos · {resultado.duplicados} duplicados filtrados ·{' '}
                    {resultado.pendientesRestantes} pendientes en Misiones
                    {resultado.errores > 0 ? ` · ${resultado.errores} con error` : ''}.
                  </span>
                </div>
              )}

              {estado.ultimasBusquedas.length > 0 && (
                <div>
                  <h4 className="sa-subtitulo">Últimas búsquedas</h4>
                  <p className="sa-nota">{estado.totalHechas} de {estado.totalPlanificadas} ya hechas</p>
                  <div className="mk-historial">
                    {estado.ultimasBusquedas.slice(0, 6).map((b) => (
                      <Renglon
                        key={b.id}
                        titulo={b.termino}
                        detalle={`${RUBROS_NUEVOS.find((r) => r.id === b.rubro)?.label ?? b.rubro} · ${b.localidad}`}
                        derecha={<span className="sa-hora">{b.nuevos} nuevos, {b.duplicados} repetidos</span>}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="sa-acciones">
                <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cerrar</button>
                <button
                  type="submit"
                  disabled={buscando || !estado.serperConfigurado || estado.totalPendientes === 0}
                  style={{ ...btnPrimary, opacity: buscando || !estado.serperConfigurado ? 0.6 : 1 }}
                >
                  <Compass size={14} /> {buscando ? 'Buscando en Google Maps…' : 'Ejecutar búsqueda incremental'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </ModalShell>
  )
}
