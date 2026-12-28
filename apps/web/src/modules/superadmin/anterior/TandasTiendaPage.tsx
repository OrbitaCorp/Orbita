import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft, AtSign, Check, ChevronLeft, ChevronRight, Copy, ExternalLink,
  MessageCircle, Search, Send,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { Toast, type ToastVariant } from '@/design-system/components/Toast'
import {
  platformApi,
  type ActualizarLeadInput,
  type LeadClasificacion,
  type MarketingLead,
} from '@/lib/platform/api'
import { getDirectorioTiendas } from '@/lib/storefront/api'
import { urlDeTienda } from '@/lib/storefront/directorio'
import {
  CATALOGO_GUIONES_TIENDA,
  TIENDAS_ORBITA,
  armarNotaSeguimiento,
  esIguazuLead,
  generarBloquesTienda,
  guionRecomendadoParaLead,
  seleccionarTandaDelDia,
  tiendaRecomendadaParaLead,
  whatsappConTexto,
  type CategoriaGuion,
  type TiendaEjemplo,
  type TipoGuionTienda,
} from '@/modules/superadmin/leadsMensajes'
import {
  useFetch, Card, Chip, Empty, ErrorBox, Field, Grid, Loader, ModalShell, OrbitLogo,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
} from './ui'

type Aviso = { variant: ToastVariant; title: string; description?: string }
type FiltroCanal = 'TODOS' | 'AMBOS' | 'WPP' | 'IG'
type FiltroAvance = 'PENDIENTE' | 'CONTACTADO' | 'ACTIVO' | 'TODOS'

function canalDe(lead: MarketingLead): Exclude<FiltroCanal, 'TODOS'> | 'PRESENCIAL' {
  if (lead.whatsappUrl && lead.instagram) return 'AMBOS'
  if (lead.whatsappUrl) return 'WPP'
  if (lead.instagram) return 'IG'
  return 'PRESENCIAL'
}

const CATEGORIAS_GUION: { id: CategoriaGuion; label: string }[] = [
  { id: 'PRIMER_TOQUE', label: 'Primer toque' },
  { id: 'SEGUIMIENTO', label: 'Seguimiento' },
  { id: 'RESPUESTA', label: 'Respuestas rápidas' },
]

/** Alto del cuadro de un bloque según sus renglones, para leerlo entero sin desplazarse. */
function filasDeTexto(texto: string): number {
  const filas = texto.split('\n').reduce((total, linea) => total + Math.max(1, Math.ceil(linea.length / 85)), 0)
  return Math.max(2, filas)
}

export function TandasTiendaPage() {
  const { user } = useAuth()
  const esSuperadmin = user?.type === 'platform_admin' && user.admin.role === 'SUPERADMIN'

  if (!esSuperadmin) {
    return (
      <main style={{ minHeight: '100vh', background: 'var(--color-bg)', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div style={{ width: 'min(460px, 100%)', border: '1px solid var(--color-border)', borderRadius: 16, padding: 24, background: 'var(--color-bg)', boxShadow: 'var(--shadow-card)', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <OrbitLogo />
          <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--color-text)' }}>Acceso restringido</h1>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.5 }}>
            Esta vista es exclusiva para superadministradores.
          </p>
          <div>
            <Link href="/superadmin" style={{ ...btnGhost, textDecoration: 'none' }}>
              Volver al panel
            </Link>
          </div>
        </div>
      </main>
    )
  }

  return <ContenidoTandasTienda />
}

function ContenidoTandasTienda() {
  const [tick, setTick] = useState(0)
  const { data, loading, error } = useFetch(() => platformApi.leadsListar({ rubro: 'TIENDA' }), [tick])
  // Las tiendas de clientes para mostrar: las mismas de orbita.site/tiendas (la primera página trae 48). Si no cargan,
  // el guion manda el enlace al directorio.
  const { data: directorio } = useFetch(() => getDirectorioTiendas(), [])
  const tiendasEjemplo = useMemo<TiendaEjemplo[]>(
    () => (directorio?.stores ?? []).map((t) => ({ nombre: t.name, descripcion: t.description, url: urlDeTienda(t) })),
    [directorio],
  )
  const [cambiosLocales, setCambiosLocales] = useState<Record<string, MarketingLead>>({})
  const [aviso, setAviso] = useState<Aviso | null>(null)

  const [busqueda, setBusqueda] = useState('')
  const [localidadFiltro, setLocalidadFiltro] = useState('TODAS')
  const [tipoFiltro, setTipoFiltro] = useState<'TODOS' | 'POTENCIAL_LOCAL' | 'LEAD'>('TODOS')
  const [canalFiltro, setCanalFiltro] = useState<FiltroCanal>('TODOS')
  const [avanceFiltro, setAvanceFiltro] = useState<FiltroAvance>('PENDIENTE')

  const [colaMensajesIds, setColaMensajesIds] = useState<string[] | null>(null)
  const [indiceCola, setIndiceCola] = useState(0)

  const leads = useMemo(() => {
    const base = data?.leads ?? []
    return base.map((l) => cambiosLocales[l.id] ?? l).filter((l) => l.rubro === 'TIENDA')
  }, [data, cambiosLocales])

  const leadsConCanal = useMemo(
    () => leads.filter((l) => Boolean(l.whatsappUrl || l.instagram)),
    [leads],
  )

  const localidadesDisponibles = useMemo(() => {
    const counts = new Map<string, number>()
    for (const l of leadsConCanal) counts.set(l.localidad, (counts.get(l.localidad) ?? 0) + 1)
    return Array.from(counts.entries()).sort((a, b) => {
      if (esIguazuLead(a[0])) return -1
      if (esIguazuLead(b[0])) return 1
      return b[1] - a[1] || a[0].localeCompare(b[0])
    })
  }, [leadsConCanal])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const list = leadsConCanal.filter((l) => {
      if (tipoFiltro !== 'TODOS' && l.clasificacion !== tipoFiltro) return false
      if (canalFiltro !== 'TODOS' && canalDe(l) !== canalFiltro) return false
      if (localidadFiltro !== 'TODAS' && l.localidad !== localidadFiltro) return false
      if (avanceFiltro === 'PENDIENTE' && (l.contactado || l.estado === 'DESCARTADO' || l.estado === 'NO_CONTACTAR')) return false
      if (avanceFiltro === 'CONTACTADO' && !l.contactado) return false
      if (avanceFiltro === 'ACTIVO' && !['RESPONDIO', 'DEMO'].includes(l.estado)) return false
      if (q) {
        const match = [l.negocio, l.subrubro, l.localidad, l.telefono ?? '', l.instagram ?? '', l.notas ?? '']
          .some((t) => t.toLowerCase().includes(q))
        if (!match) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      const rankClasif = (c: LeadClasificacion) => (c === 'POTENCIAL_LOCAL' ? 0 : 1)
      const rc = rankClasif(a.clasificacion) - rankClasif(b.clasificacion)
      if (rc !== 0) return rc
      if (a.contactado !== b.contactado) return a.contactado ? 1 : -1
      if (esIguazuLead(a.localidad) !== esIguazuLead(b.localidad)) return esIguazuLead(a.localidad) ? -1 : 1
      return a.localidad.localeCompare(b.localidad) || a.negocio.localeCompare(b.negocio)
    })
  }, [leadsConCanal, tipoFiltro, canalFiltro, avanceFiltro, localidadFiltro, busqueda])

  const stats = useMemo(() => {
    const pendientes = leadsConCanal.filter((l) => !l.contactado && l.estado !== 'DESCARTADO' && l.estado !== 'NO_CONTACTAR').length
    const contactados = leadsConCanal.filter((l) => l.contactado).length
    const ambos = leadsConCanal.filter((l) => Boolean(l.whatsappUrl && l.instagram)).length
    const iguazu = leadsConCanal.filter((l) => esIguazuLead(l.localidad)).length
    return { pendientes, contactados, ambos, iguazu }
  }, [leadsConCanal])

  const tandaDelDia = useMemo(() => seleccionarTandaDelDia(visibles, 10), [visibles])

  const colaLeads = useMemo(() => {
    if (!colaMensajesIds) return []
    const porId = new Map(leads.map((l) => [l.id, l]))
    return colaMensajesIds.map((id) => porId.get(id)).filter((l): l is MarketingLead => Boolean(l))
  }, [colaMensajesIds, leads])

  const abrirMensajes = (ids: string[]) => {
    if (ids.length === 0) return
    setColaMensajesIds(ids)
    setIndiceCola(0)
  }

  const actualizarLead = async (lead: MarketingLead, cambios: ActualizarLeadInput, mensajeOk?: string) => {
    const previo = cambiosLocales[lead.id] ?? lead
    const optimista: MarketingLead = {
      ...previo,
      ...cambios,
      estado: cambios.estado ?? (cambios.contactado === true && previo.estado === 'NUEVO' ? 'CONTACTADO' : previo.estado),
      contactado: cambios.contactado ?? previo.contactado,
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
      throw e
    }
  }

  return (
    <main style={{ minHeight: '100vh', background: 'var(--color-bg)', padding: '24px 20px 56px' }}>
      <style>{`
        .tt-wrap { max-width: 1120px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }
        .tt-chips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
        .tt-chip-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-body); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; }
        .tt-chip-btn[aria-pressed="true"] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--color-primary); }
        .tt-subtabs { display: flex; gap: 8px; flex-wrap: wrap; }
        .tt-subtab { display: inline-flex; align-items: center; gap: 8px; min-height: 34px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-body); font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; }
        .tt-subtab[aria-pressed="true"] { border-color: var(--color-primary); background: var(--color-primary-bg); color: var(--color-primary); }
        .tt-wa { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; background: var(--color-success-bg); color: var(--chip-success-fg); font-size: 12px; font-weight: 600; text-decoration: none; white-space: nowrap; }
        .tt-wa:hover { filter: brightness(0.95); }
        .tt-ig { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; background: var(--color-primary-bg); color: var(--chip-primary-fg); font-size: 12px; font-weight: 600; text-decoration: none; white-space: nowrap; }
        .tt-ig:hover { filter: brightness(0.95); }
        .tt-select { height: 36px; padding: 0 10px; border-radius: 9px; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 13px; }
      `}</style>

      <div className="tt-wrap">
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <OrbitLogo />
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--color-text)', letterSpacing: '-0.02em' }}>
                Tandas · Tiendas Online
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--color-muted)' }}>
                Mensajes por bloques listos para enviar de a 10 por día y registrar el seguimiento.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Link href="/superadmin?seccion=marketing" className="ds-hover" style={{ ...btnGhost, textDecoration: 'none' }}>
              <ArrowLeft size={14} /> Volver al panel
            </Link>
            <button
              type="button"
              disabled={tandaDelDia.length === 0}
              onClick={() => abrirMensajes(tandaDelDia.map((l) => l.id))}
              style={{
                ...btnPrimary,
                opacity: tandaDelDia.length === 0 ? 0.5 : 1,
                cursor: tandaDelDia.length === 0 ? 'not-allowed' : 'pointer',
              }}
            >
              <Send size={14} /> Arrancar tanda del día ({tandaDelDia.length})
            </button>
          </div>
        </div>

        {/* KPIs */}
        <Grid small>
          <KpiMini label="Sin contactar (con canal)" value={`${stats.pendientes}`} accent />
          <KpiMini label="Contactados" value={`${stats.contactados}`} />
          <KpiMini label="WPP + IG" value={`${stats.ambos}`} />
          <KpiMini label="Potenciales Iguazú" value={`${stats.iguazu}`} />
        </Grid>

        {/* Listado y filtros */}
        {loading && !data ? (
          <Card title="Tiendas listas para contactar"><Loader /></Card>
        ) : error || !data ? (
          <ErrorBox
            msg="No se pudieron cargar los leads de tiendas."
            action={<button type="button" onClick={() => setTick((n) => n + 1)} style={btnGhostSm}>Reintentar</button>}
          />
        ) : (
          <Card
            title={`Tiendas filtradas (${visibles.length})`}
            subtitle="Usá el buscador por fecha DD/MM (ej. 01/12) para encontrar los seguimientos que tocan hoy."
            noPad
          >
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
                  <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted)', pointerEvents: 'none' }} />
                  <input
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar negocio, localidad, @ig o fecha (ej. 01/12)…"
                    aria-label="Buscar tiendas"
                    style={{ ...inputStyle, width: '100%', height: 36, paddingLeft: 36, fontSize: 13 }}
                  />
                </div>

                <select aria-label="Filtrar por localidad" value={localidadFiltro} onChange={(e) => setLocalidadFiltro(e.target.value)} className="tt-select">
                  <option value="TODAS">Todas las localidades ({leadsConCanal.length})</option>
                  {localidadesDisponibles.map(([loc, n]) => (
                    <option key={loc} value={loc}>{loc} ({n})</option>
                  ))}
                </select>
              </div>

              <div className="tt-chips">
                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted)', marginRight: 4 }}>Tipo:</span>
                {([
                  ['TODOS', 'Todos'],
                  ['POTENCIAL_LOCAL', 'Potenciales Iguazú'],
                  ['LEAD', 'Resto de Misiones'],
                ] as const).map(([id, txt]) => (
                  <button key={id} type="button" className="tt-chip-btn" aria-pressed={tipoFiltro === id} onClick={() => setTipoFiltro(id)}>{txt}</button>
                ))}

                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted)', marginLeft: 8, marginRight: 4 }}>Canal:</span>
                {([
                  ['TODOS', 'Todos'],
                  ['AMBOS', 'WPP + IG'],
                  ['WPP', 'Solo WhatsApp'],
                  ['IG', 'Solo IG'],
                ] as const).map(([id, txt]) => (
                  <button key={id} type="button" className="tt-chip-btn" aria-pressed={canalFiltro === id} onClick={() => setCanalFiltro(id)}>{txt}</button>
                ))}

                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted)', marginLeft: 8, marginRight: 4 }}>Avance:</span>
                {([
                  ['PENDIENTE', 'Sin contactar'],
                  ['CONTACTADO', 'Contactados'],
                  ['ACTIVO', 'Respondió / Demo'],
                  ['TODOS', 'Todos'],
                ] as const).map(([id, txt]) => (
                  <button key={id} type="button" className="tt-chip-btn" aria-pressed={avanceFiltro === id} onClick={() => setAvanceFiltro(id)}>{txt}</button>
                ))}
              </div>
            </div>

            {visibles.length === 0 ? (
              <Empty text="No hay tiendas con esos filtros. Probá cambiar el filtro de avance o limpiar la búsqueda." />
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr>
                      {['Negocio', 'Localidad', 'Canales', 'Nota / seguimiento', 'Estado', ''].map((h, i) => (
                        <th key={i} style={{
                          textAlign: 'left',
                          padding: '11px 14px',
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: 'var(--color-muted)',
                          background: 'var(--color-surface)',
                          whiteSpace: 'nowrap',
                          borderBottom: '1px solid var(--color-border)',
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((l) => {
                      const igClean = l.instagram?.replace(/^@/, '')
                      return (
                        <tr key={l.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td style={{ padding: '11px 14px', minWidth: 200 }}>
                            <div style={{ fontWeight: 700, color: 'var(--color-text)' }}>{l.negocio}</div>
                            <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2 }}>{l.subrubro}</div>
                          </td>
                          <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>
                            <div style={{ fontWeight: esIguazuLead(l.localidad) ? 600 : 400, color: 'var(--color-text)' }}>{l.localidad}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--color-muted)' }}>{l.departamento}</div>
                          </td>
                          <td style={{ padding: '11px 14px', minWidth: 200 }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {l.whatsappUrl && (
                                <a href={l.whatsappUrl} target="_blank" rel="noreferrer" className="tt-wa">
                                  <MessageCircle size={13} />
                                  <span>{l.telefono ?? 'WhatsApp'}</span>
                                </a>
                              )}
                              {igClean && (
                                <a href={`https://www.instagram.com/${igClean}/`} target="_blank" rel="noreferrer" className="tt-ig">
                                  <AtSign size={13} />
                                  <span>{l.instagram}</span>
                                </a>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '11px 14px', maxWidth: 240 }}>
                            <span style={{ fontSize: 12, color: l.notas ? 'var(--color-body)' : 'var(--color-muted)', whiteSpace: 'pre-line' }}>
                              {l.notas || '—'}
                            </span>
                          </td>
                          <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>
                            <Chip
                              text={l.contactado ? 'Contactado' : 'Sin contactar'}
                              tone={l.contactado ? 'green' : 'gray'}
                              dot
                            />
                          </td>
                          <td style={{ padding: '11px 14px', whiteSpace: 'nowrap', textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => abrirMensajes([l.id])}
                              className="ds-hover"
                              style={{ ...btnGhostSm, color: 'var(--color-primary)', borderColor: 'var(--color-primary)' }}
                            >
                              <Send size={13} /> Mensajes
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </div>

      {colaLeads.length > 0 && (
        <ModalMensajesLead
          leads={colaLeads}
          tiendas={tiendasEjemplo}
          indice={indiceCola}
          onCambiarIndice={setIndiceCola}
          onClose={() => {
            setColaMensajesIds(null)
            setIndiceCola(0)
          }}
          onGuardar={actualizarLead}
        />
      )}

      {aviso && (
        <Toast
          variant={aviso.variant}
          title={aviso.title}
          description={aviso.description}
          onClose={() => setAviso(null)}
        />
      )}
    </main>
  )
}

function KpiMini({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div style={{
      background: 'var(--color-bg)',
      border: `1px solid ${accent ? 'var(--color-primary)' : 'var(--color-border)'}`,
      borderRadius: 12,
      padding: '12px 15px',
      boxShadow: 'var(--shadow-card)',
    }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted)', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: accent ? 'var(--color-primary)' : 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>
        {value}
      </div>
    </div>
  )
}

function ModalMensajesLead({
  leads,
  tiendas,
  indice,
  onCambiarIndice,
  onClose,
  onGuardar,
}: {
  leads: MarketingLead[]
  tiendas: TiendaEjemplo[]
  indice: number
  onCambiarIndice: (n: number) => void
  onClose: () => void
  onGuardar: (lead: MarketingLead, cambios: ActualizarLeadInput, mensajeOk?: string) => Promise<void>
}) {
  const indiceSeguro = Math.max(0, Math.min(indice, leads.length - 1))
  const leadActual = leads[indiceSeguro]

  return (
    <ModalShell
      title={leads.length > 1 ? 'Tanda del día · Mensajes en bloques' : 'Mensajes en bloques'}
      onClose={onClose}
      cerrarAlClickAfuera={false}
      ancho={680}
    >
      <CuerpoMensajeLead
        key={leadActual.id}
        lead={leadActual}
        tiendas={tiendas}
        indice={indiceSeguro}
        total={leads.length}
        onCambiarIndice={onCambiarIndice}
        onClose={onClose}
        onGuardar={onGuardar}
      />
    </ModalShell>
  )
}

function CuerpoMensajeLead({
  lead,
  tiendas,
  indice,
  total,
  onCambiarIndice,
  onClose,
  onGuardar,
}: {
  lead: MarketingLead
  tiendas: TiendaEjemplo[]
  indice: number
  total: number
  onCambiarIndice: (n: number) => void
  onClose: () => void
  onGuardar: (lead: MarketingLead, cambios: ActualizarLeadInput, mensajeOk?: string) => Promise<void>
}) {
  const tipoInicial = guionRecomendadoParaLead(lead)
  const [tipoGuion, setTipoGuion] = useState<TipoGuionTienda>(tipoInicial)
  const [bloques, setBloques] = useState<string[]>(() => generarBloquesTienda(lead, tipoInicial).bloques)
  // La tienda que muestra RESP_EJEMPLO; null = el directorio completo.
  const [ejemplo, setEjemplo] = useState<TiendaEjemplo | null>(null)
  const [nota, setNota] = useState<string>(() => armarNotaSeguimiento(lead, tipoInicial))
  const [notaEditada, setNotaEditada] = useState(false)
  const [copiadoIdx, setCopiadoIdx] = useState<number | null>(null)
  const [guardando, setGuardando] = useState(false)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const guion = generarBloquesTienda(lead, tipoGuion)
  const opcionesCategoria = CATALOGO_GUIONES_TIENDA.filter((g) => g.categoria === guion.categoria)
  const igClean = lead.instagram?.replace(/^@/, '')
  const wppBloque1 = whatsappConTexto(lead.whatsappUrl, bloques[0] ?? '')

  const cambiarGuion = (nuevoTipo: TipoGuionTienda) => {
    const recomendada = nuevoTipo === 'RESP_EJEMPLO' ? tiendaRecomendadaParaLead(lead, tiendas) : null
    setTipoGuion(nuevoTipo)
    setEjemplo(recomendada)
    setBloques(generarBloquesTienda(lead, nuevoTipo, recomendada).bloques)
    setCopiadoIdx(null)
    if (!notaEditada) setNota(armarNotaSeguimiento(lead, nuevoTipo))
  }

  const cambiarEjemplo = (url: string) => {
    const elegida = tiendas.find((t) => t.url === url) ?? null
    setEjemplo(elegida)
    setBloques(generarBloquesTienda(lead, tipoGuion, elegida).bloques)
    setCopiadoIdx(null)
  }

  const cambiarCategoria = (cat: CategoriaGuion) => {
    if (cat === guion.categoria) return
    if (cat === 'PRIMER_TOQUE') {
      const def: TipoGuionTienda =
        !lead.whatsappUrl && lead.instagram
          ? 'SOLO_IG'
          : esIguazuLead(lead.localidad)
            ? 'VAR_C_IGUAZU'
            : 'VAR_A'
      cambiarGuion(def)
      return
    }
    if (cat === 'SEGUIMIENTO') {
      cambiarGuion(lead.instagram ? 'SEG_D3_IG' : 'SEG_D3_WPP')
      return
    }
    cambiarGuion('RESP_MENSAJE')
  }

  const copiarBloque = async (idx: number, texto: string) => {
    let copiado = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto)
        copiado = true
      }
    } catch {
      copiado = false
    }
    if (!copiado && typeof document !== 'undefined') {
      try {
        const el = document.createElement('textarea')
        el.value = texto
        el.setAttribute('readonly', '')
        el.style.position = 'fixed'
        el.style.opacity = '0'
        document.body.appendChild(el)
        el.select()
        copiado = document.execCommand('copy')
        document.body.removeChild(el)
      } catch {
        copiado = false
      }
    }
    if (copiado) {
      setCopiadoIdx(idx)
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopiadoIdx(null), 1800)
    }
  }

  const avanzarOSalir = () => {
    if (indice + 1 < total) {
      onCambiarIndice(indice + 1)
    } else {
      onClose()
    }
  }

  const confirmarYGuardar = async () => {
    setGuardando(true)
    try {
      const esUltimo = indice + 1 >= total
      const notaFinal = nota.trim() || null
      const mensajeOk =
        guion.categoria === 'RESPUESTA'
          ? `Nota guardada · ${lead.negocio}`
          : total > 1 && esUltimo
            ? `Tanda completada (${total} leads)`
            : `${lead.negocio} marcado como contactado`
      await onGuardar(
        lead,
        {
          contactado: true,
          asignadoA: lead.asignadoA || 'Mateo',
          notas: notaFinal,
        },
        mensajeOk,
      )
      avanzarOSalir()
    } catch {
      // El error ya lo muestra actualizarLead vía Toast
    } finally {
      setGuardando(false)
    }
  }

  const etiquetaAccion =
    guion.categoria === 'RESPUESTA'
      ? 'Guardar nota'
      : indice + 1 < total
        ? 'Marcar contactado y siguiente →'
        : 'Guardar y marcar contactado'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
        flexWrap: 'wrap',
        padding: '12px 14px',
        borderRadius: 12,
        border: '1px solid var(--color-border)',
        background: 'var(--color-surface)',
      }}>
        <div style={{ minWidth: 0, flex: '1 1 260px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 15, color: 'var(--color-text)' }}>{lead.negocio}</strong>
            {esIguazuLead(lead.localidad) && <Chip text="Potencial · Iguazú" tone="green" dot />}
            {lead.contactado && <Chip text="Contactado" tone="green" />}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 4 }}>
            {lead.subrubro} · {lead.localidad}{lead.resenas ? ` · ${lead.resenas}` : ''}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {lead.whatsappUrl && (
              <a href={lead.whatsappUrl} target="_blank" rel="noreferrer" className="tt-wa">
                <MessageCircle size={13} />
                <span>{lead.telefono ?? 'WhatsApp'}</span>
              </a>
            )}
            {igClean && (
              <a href={`https://www.instagram.com/${igClean}/`} target="_blank" rel="noreferrer" className="tt-ig">
                <AtSign size={13} />
                <span>{lead.instagram}</span>
              </a>
            )}
          </div>
        </div>

        {total > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              disabled={indice === 0 || guardando}
              onClick={() => onCambiarIndice(indice - 1)}
              aria-label="Lead anterior"
              style={{ ...btnGhostSm, padding: '0 8px', opacity: indice === 0 ? 0.45 : 1 }}
            >
              <ChevronLeft size={14} />
            </button>
            <span style={{ fontFamily: '"Geist Mono", monospace', fontSize: 12.5, fontWeight: 700, color: 'var(--color-text)', minWidth: 52, textAlign: 'center' }}>
              {indice + 1} / {total}
            </span>
            <button
              type="button"
              disabled={indice + 1 >= total || guardando}
              onClick={() => onCambiarIndice(indice + 1)}
              aria-label="Lead siguiente"
              style={{ ...btnGhostSm, padding: '0 8px', opacity: indice + 1 >= total ? 0.45 : 1 }}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="tt-subtabs" role="group" aria-label="Etapa del mensaje">
          {CATEGORIAS_GUION.map((c) => (
            <button
              key={c.id}
              type="button"
              className="tt-subtab"
              aria-pressed={guion.categoria === c.id}
              onClick={() => cambiarCategoria(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="tt-chips" role="group" aria-label="Variante de guion">
          {opcionesCategoria.map((opt) => (
            <button
              key={opt.tipo}
              type="button"
              className="tt-chip-btn"
              aria-pressed={tipoGuion === opt.tipo}
              onClick={() => cambiarGuion(opt.tipo)}
            >
              {opt.etiqueta}
            </button>
          ))}
        </div>

        <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
          {guion.descripcion}
        </div>
      </div>

      {tipoGuion === 'RESP_EJEMPLO' && (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <Field label="Tienda para mostrar">
              <select
                value={ejemplo?.url ?? ''}
                onChange={(e) => cambiarEjemplo(e.target.value)}
                className="tt-select"
                style={{ width: '100%' }}
              >
                <option value="">Todas (orbita.site/tiendas)</option>
                {tiendas.map((t) => (
                  <option key={t.url} value={t.url}>{t.nombre}</option>
                ))}
              </select>
            </Field>
          </div>
          <a
            href={ejemplo?.url ?? TIENDAS_ORBITA}
            target="_blank"
            rel="noreferrer"
            className="ds-hover"
            style={{ ...btnGhostSm, height: 36, textDecoration: 'none' }}
          >
            <ExternalLink size={13} /> {ejemplo ? 'Ver tienda' : 'Ver tiendas'}
          </a>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {bloques.map((texto, idx) => (
          <div
            key={`${tipoGuion}-${idx}`}
            style={{
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              padding: 12,
              background: 'var(--color-bg)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Bloque {idx + 1}
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {idx === 0 && guion.canalSugerido === 'WPP' && wppBloque1 && (
                  <a href={wppBloque1} target="_blank" rel="noreferrer" className="tt-wa">
                    <ExternalLink size={12} />
                    <span>Abrir WhatsApp con Bloque 1</span>
                  </a>
                )}
                {idx === 0 && guion.canalSugerido === 'IG' && igClean && (
                  <a href={`https://www.instagram.com/${igClean}/`} target="_blank" rel="noreferrer" className="tt-ig">
                    <ExternalLink size={12} />
                    <span>Abrir Instagram ({lead.instagram})</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void copiarBloque(idx, texto)}
                  className="ds-hover"
                  style={{
                    ...btnGhostSm,
                    height: 30,
                    padding: '0 10px',
                    borderColor: copiadoIdx === idx ? '#10b981' : 'var(--color-border)',
                    color: copiadoIdx === idx ? '#10b981' : 'var(--color-body)',
                  }}
                >
                  {copiadoIdx === idx ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiadoIdx === idx ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
            </div>
            <textarea
              value={texto}
              onChange={(e) => {
                const val = e.target.value
                setBloques((prev) => prev.map((item, i) => (i === idx ? val : item)))
              }}
              rows={filasDeTexto(texto)}
              aria-label={`Texto del bloque ${idx + 1}`}
              style={{ ...inputStyle, height: 'auto', padding: '9px 11px', lineHeight: 1.45, fontSize: 13 }}
            />
          </div>
        ))}
      </div>

      <Field label="Nota a guardar (buscable por fecha DD/MM)" hint="Por defecto guarda la fecha del próximo seguimiento para filtrarla desde el buscador.">
        <textarea
          value={nota}
          onChange={(e) => {
            setNota(e.target.value)
            setNotaEditada(true)
          }}
          rows={2}
          style={{ ...inputStyle, height: 'auto', padding: '9px 11px', lineHeight: 1.45, fontSize: 12.5 }}
        />
      </Field>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onClose} disabled={guardando} className="ds-hover" style={btnGhost}>
            Cerrar
          </button>
          {total > 1 && (
            <button type="button" onClick={avanzarOSalir} disabled={guardando} className="ds-hover" style={btnGhost}>
              Saltar
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={guardando}
          onClick={() => void confirmarYGuardar()}
          style={{ ...btnPrimary, opacity: guardando ? 0.6 : 1 }}
        >
          {guardando ? 'Guardando…' : etiquetaAccion}
        </button>
      </div>
    </div>
  )
}
