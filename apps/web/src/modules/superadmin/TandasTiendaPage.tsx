import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AtSign, Check, ChevronLeft, ChevronRight, Copy, ExternalLink, MessageCircle, Send } from 'lucide-react'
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
} from './leadsMensajes'
import {
  useFetch, Buscador, Card, Chip, Empty, ErrorBox, Field, Loader, ModalShell, OrbitLogo, Table,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
} from './ui'
import { Avance, Numero } from './contenidoUi'
import { numero } from '@/modules/ventas/panel/difusion/formato'
import { ESTILO } from './estilo'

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
      <div className="sa-panel">
        <style dangerouslySetInnerHTML={{ __html: ESTILO }} />
        <main className="mk-restringido">
          <OrbitLogo />
          <h1>Acceso restringido</h1>
          <p>Esta vista es exclusiva para superadministradores.</p>
          <Link href="/superadmin" className="ds-hover" style={{ ...btnGhost, textDecoration: 'none' }}>
            Volver al panel
          </Link>
        </main>
      </div>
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
    <div className="sa-panel">
      <style dangerouslySetInnerHTML={{ __html: ESTILO }} />
      <main className="sa-contenido mk-tandas">
        <Link href="/superadmin?seccion=marketing" className="mk-al-panel"><ChevronLeft size={17} strokeWidth={2} aria-hidden="true" />Volver al panel</Link>

        <div className="sa-pantalla">
          <div className="mk-cab">
            <div>
              <h1>Tandas · Tiendas Online</h1>
            </div>
            <button type="button" className="mk-flota" disabled={tandaDelDia.length === 0} onClick={() => abrirMensajes(tandaDelDia.map((l) => l.id))} style={btnPrimary}>
              <Send size={15} aria-hidden="true" /> Arrancar tanda del día ({tandaDelDia.length})
            </button>
          </div>

          <Avance pct={leadsConCanal.length > 0 ? (stats.contactados / leadsConCanal.length) * 100 : 0}>
            <Numero principal etiqueta="Sin contactar (con canal)" valor={numero(stats.pendientes)} />
            <Numero etiqueta="Contactados" valor={numero(stats.contactados)} />
            <Numero etiqueta="WPP + IG" valor={numero(stats.ambos)} />
            <Numero etiqueta="Potenciales Iguazú" valor={numero(stats.iguazu)} />
          </Avance>

          {loading && !data ? (
            <Loader />
          ) : error || !data ? (
            <ErrorBox
              msg="No se pudieron cargar los leads de tiendas."
              action={<button type="button" onClick={() => setTick((n) => n + 1)} className="ds-hover" style={btnGhostSm}>Reintentar</button>}
            />
          ) : (
            <>
              <div className="sa-filtros">
                <div role="group" aria-label="Avance" className="sa-solapas">
                  {([
                    ['PENDIENTE', 'Sin contactar'],
                    ['CONTACTADO', 'Contactados'],
                    ['ACTIVO', 'Respondió / Demo'],
                    ['TODOS', 'Todos'],
                  ] as const).map(([id, txt]) => (
                    <button key={id} type="button" aria-pressed={avanceFiltro === id} onClick={() => setAvanceFiltro(id)}>{txt}</button>
                  ))}
                </div>
                <div className="sa-herramientas sa-con-aire">
                  <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Negocio, localidad, @ig o fecha" etiqueta="Buscar tiendas" />
                  <div className="mk-tira">
                    <select aria-label="Filtrar por tipo" value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value as typeof tipoFiltro)} className="ds-field" style={inputStyle}>
                      <option value="TODOS">Todo tipo</option>
                      <option value="POTENCIAL_LOCAL">Potenciales Iguazú</option>
                      <option value="LEAD">Resto de Misiones</option>
                    </select>
                    <select aria-label="Filtrar por canal" value={canalFiltro} onChange={(e) => setCanalFiltro(e.target.value as FiltroCanal)} className="ds-field" style={inputStyle}>
                      <option value="TODOS">Todo canal</option>
                      <option value="AMBOS">WPP + IG</option>
                      <option value="WPP">Solo WhatsApp</option>
                      <option value="IG">Solo IG</option>
                    </select>
                    <select aria-label="Filtrar por localidad" value={localidadFiltro} onChange={(e) => setLocalidadFiltro(e.target.value)} className="ds-field" style={inputStyle}>
                      <option value="TODAS">Todas las localidades ({leadsConCanal.length})</option>
                      {localidadesDisponibles.map(([loc, n]) => (
                        <option key={loc} value={loc}>{loc} ({n})</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <p className="sa-nota"><b>Tiendas filtradas ({visibles.length}).</b> Usá el buscador por fecha DD/MM (ej. 01/12) para encontrar los seguimientos que tocan hoy.</p>

              <Card noPad>
                {visibles.length === 0 ? (
                  <Empty text="No hay tiendas con esos filtros. Probá cambiar el filtro de avance o limpiar la búsqueda." />
                ) : (
                  <Table
                    head={['Negocio', 'Localidad', 'Canales', 'Nota / seguimiento', 'Estado', '']}
                    alignRight={[5]}
                    rows={visibles.map((l) => {
                      const estado = <Chip text={l.contactado ? 'Contactado' : 'Sin contactar'} tone={l.contactado ? 'green' : 'gray'} dot />
                      const mensajes = <button type="button" onClick={() => abrirMensajes([l.id])} className="ds-hover" style={btnGhostSm}>Mensajes</button>
                      return {
                        key: l.id,
                        cells: [
                          <div key="n" className="mk-negocio"><b>{l.negocio}</b><small>{l.subrubro}</small></div>,
                          <div key="l" className="mk-negocio mk-corta"><span>{l.localidad}</span><small>{l.departamento}</small></div>,
                          <div key="c" className="mk-contacto"><Canales lead={l} /></div>,
                          <span key="s" className="mk-nota-fila">{l.notas || '—'}</span>,
                          estado,
                          mensajes,
                        ],
                        movil: {
                          titulo: l.negocio,
                          detalle: [`${l.subrubro} · ${l.localidad}`, ...(l.notas ? [l.notas] : [])],
                          pie: <>{mensajes}<span className="mk-canales"><Canales lead={l} /></span>{estado}</>,
                        },
                      }
                    })}
                  />
                )}
              </Card>
            </>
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
    </div>
  )
}

/** Por dónde se le puede escribir: WhatsApp e Instagram, cada uno abre su chat. */
function Canales({ lead: l }: { lead: MarketingLead }) {
  const igClean = l.instagram?.replace(/^@/, '')
  return (
    <>
      {l.whatsappUrl && (
        <a href={l.whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={14} aria-hidden="true" /><span>{l.telefono ?? 'WhatsApp'}</span></a>
      )}
      {igClean && (
        <a href={`https://www.instagram.com/${igClean}/`} target="_blank" rel="noreferrer"><AtSign size={14} aria-hidden="true" /><span>{l.instagram}</span></a>
      )}
    </>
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
    <div className="sa-formulario mk-tanda">
      <div className="mk-tanda-quien">
        <div>
          <span className="sa-varios">
            <strong>{lead.negocio}</strong>
            {esIguazuLead(lead.localidad) && <Chip text="Potencial · Iguazú" tone="green" dot />}
            {lead.contactado && <Chip text="Contactado" tone="green" />}
          </span>
          <p className="sa-nota">{lead.subrubro} · {lead.localidad}{lead.resenas ? ` · ${lead.resenas}` : ''}</p>
          <div className="mk-contacto mk-contacto-pie"><Canales lead={lead} /></div>
        </div>

        {total > 1 && (
          <div className="mk-pasos">
            <button type="button" className="mk-icono" disabled={indice === 0 || guardando} onClick={() => onCambiarIndice(indice - 1)} aria-label="Lead anterior"><ChevronLeft size={18} /></button>
            <span>{indice + 1} / {total}</span>
            <button type="button" className="mk-icono" disabled={indice + 1 >= total || guardando} onClick={() => onCambiarIndice(indice + 1)} aria-label="Lead siguiente"><ChevronRight size={18} /></button>
          </div>
        )}
      </div>

      <div className="mk-guiones">
        <div className="sa-segmentos" role="group" aria-label="Etapa del mensaje">
          {CATEGORIAS_GUION.map((c) => (
            <button key={c.id} type="button" aria-pressed={guion.categoria === c.id} onClick={() => cambiarCategoria(c.id)}>{c.label}</button>
          ))}
        </div>

        <div className="mk-variantes" role="group" aria-label="Variante de guion">
          {opcionesCategoria.map((opt) => (
            <button key={opt.tipo} type="button" aria-pressed={tipoGuion === opt.tipo} onClick={() => cambiarGuion(opt.tipo)}>{opt.etiqueta}</button>
          ))}
        </div>

        <p className="sa-nota">{guion.descripcion}</p>
      </div>

      {tipoGuion === 'RESP_EJEMPLO' && (
        <div className="mk-ejemplo">
          <Field label="Tienda para mostrar">
            <select value={ejemplo?.url ?? ''} onChange={(e) => cambiarEjemplo(e.target.value)} className="ds-field" style={{ ...inputStyle, width: '100%' }}>
              <option value="">Todas (orbita.site/tiendas)</option>
              {tiendas.map((t) => (
                <option key={t.url} value={t.url}>{t.nombre}</option>
              ))}
            </select>
          </Field>
          <a href={ejemplo?.url ?? TIENDAS_ORBITA} target="_blank" rel="noreferrer" className="ds-hover" style={{ ...btnGhost, textDecoration: 'none' }}>
            {ejemplo ? 'Ver tienda' : 'Ver tiendas'}<ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      )}

      {bloques.map((texto, idx) => (
        <div key={`${tipoGuion}-${idx}`} className="mk-bloque">
          <div>
            <b>Bloque {idx + 1}</b>
            {idx === 0 && guion.canalSugerido === 'WPP' && wppBloque1 && (
              <a href={wppBloque1} target="_blank" rel="noreferrer" className="sa-link mk-ir">Abrir WhatsApp con Bloque 1<ExternalLink size={13} aria-hidden="true" /></a>
            )}
            {idx === 0 && guion.canalSugerido === 'IG' && igClean && (
              <a href={`https://www.instagram.com/${igClean}/`} target="_blank" rel="noreferrer" className="sa-link mk-ir">Abrir Instagram ({lead.instagram})<ExternalLink size={13} aria-hidden="true" /></a>
            )}
            <button type="button" onClick={() => void copiarBloque(idx, texto)} className="mk-texto" data-copiado={copiadoIdx === idx ? '' : undefined}>
              {copiadoIdx === idx ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copiadoIdx === idx ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
          <textarea
            value={texto}
            onChange={(e) => {
              const val = e.target.value
              setBloques((prev) => prev.map((item, i) => (i === idx ? val : item)))
            }}
            rows={filasDeTexto(texto)}
            aria-label={`Texto del bloque ${idx + 1}`}
            className="ds-field"
            style={{ ...inputStyle, height: 'auto', width: '100%', padding: '10px 13px', lineHeight: 1.5 }}
          />
        </div>
      ))}

      <Field label="Nota a guardar (buscable por fecha DD/MM)" hint="Por defecto guarda la fecha del próximo seguimiento para filtrarla desde el buscador.">
        <textarea
          value={nota}
          onChange={(e) => {
            setNota(e.target.value)
            setNotaEditada(true)
          }}
          rows={2}
          className="ds-field"
          style={{ ...inputStyle, height: 'auto', padding: '10px 13px', lineHeight: 1.5 }}
        />
      </Field>

      <div className="sa-acciones">
        <button type="button" onClick={onClose} disabled={guardando} className="ds-hover" style={btnGhost}>Cerrar</button>
        {total > 1 && <button type="button" onClick={avanzarOSalir} disabled={guardando} className="ds-hover" style={btnGhost}>Saltar</button>}
        <button type="button" disabled={guardando} onClick={() => void confirmarYGuardar()} style={btnPrimary}>
          {guardando ? 'Guardando…' : etiquetaAccion}
        </button>
      </div>
    </div>
  )
}
