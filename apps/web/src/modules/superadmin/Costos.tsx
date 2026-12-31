import { useState } from 'react'
import { ChevronDown, Plus, RefreshCw } from 'lucide-react'
import {
  platformApi,
  type CostOverviewResponse,
  type CostProviderSummary,
  type CostLimitRow,
  type CostAlertRow,
  type CostUsageItem,
  type CostUsageResponse,
  type CreateCostLimitInput,
} from '@/lib/platform/api'
import {
  useFetch, Card, Table, PageHeader, Loader, ErrorBox, Empty, Medidor, Renglon, Segmentos,
  ModalShell, Field, btnGhost, btnGhostSm, btnPrimary, inputStyle, contar,
} from './ui'

// Lo que paga Órbita por los servicios que usa. Se lee de arriba abajo: cuánto
// va en el mes, en qué se va, qué está cerca de su límite y quién lo consume.
// Cada servicio es un renglón, sin su logo ni su color de marca: acá se comparan
// montos, y nueve colores compitiendo no dejaban ver cuál es el más caro.

// ─── Constantes ──────────────────────────────────────────────────────────────

const MONTHS_RANGES = [
  { id: 1, texto: '1 mes' },
  { id: 3, texto: '3 meses' },
  { id: 6, texto: '6 meses' },
  { id: 12, texto: '12 meses' },
]

const PROVIDER_DASHBOARD_URLS: Record<string, string> = {
  gcloud:     'https://console.cloud.google.com/billing',
  cloudflare: 'https://dash.cloudflare.com/?to=/:account/billing',
  supabase:   'https://supabase.com/dashboard/account/billing',
  gemini:     'https://aistudio.google.com/app/apikey',
  vercel:     'https://vercel.com/account/billing',
  resend:     'https://resend.com/overview',
  groq:       'https://console.groq.com/usage',
  serper:     'https://serper.dev/dashboard',
  tavily:     'https://app.tavily.com/home',
}

function getSavedAccount(slug: string): string {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('orbita_cost_accounts') : null
    const map = raw ? JSON.parse(raw) : {}
    return typeof map[slug] === 'string' ? map[slug] : ''
  } catch {
    return ''
  }
}

function saveAccount(slug: string, cuenta: string) {
  try {
    if (typeof window === 'undefined') return
    const raw = localStorage.getItem('orbita_cost_accounts')
    const map = raw ? JSON.parse(raw) : {}
    map[slug] = cuenta
    localStorage.setItem('orbita_cost_accounts', JSON.stringify(map))
  } catch {}
}

// ─── Cómo se escribe cada número ─────────────────────────────────────────────

// «USD» y no «$»: en el resto del panel el signo pesos son pesos.
function fmtMonto(n: number): string {
  const abs = Math.abs(n)
  const digits = abs === 0 || abs >= 0.01 ? 2 : abs >= 0.0001 ? 4 : 6
  return n.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
const fmtUsd = (n: number): string => `USD ${fmtMonto(n)}`

function fmtActividad(b: {
  aiRequests?: number; emails?: number; productos?: number; clientes?: number; pedidos?: number
}): string {
  const partes = [
    b.aiRequests ? contar(b.aiRequests, 'llamada IA', 'llamadas IA') : null,
    b.emails ? contar(b.emails, 'email', 'emails') : null,
    contar(b.productos ?? 0, 'producto', 'productos'),
    contar(b.clientes ?? 0, 'cliente', 'clientes'),
    contar(b.pedidos ?? 0, 'pedido', 'pedidos'),
  ]
  return partes.filter(Boolean).join(', ')
}

function fmtPercent(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : ''
  return `${sign}${Math.abs(n).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function fmtValue(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  return n.toLocaleString('es-AR', { maximumFractionDigits: n % 1 === 0 ? 0 : 2 })
}

/** Lo que va contra el límite, en su unidad: un tope de emails no se cuenta en dólares. */
function fmtContraLimite(va: number, tope: number, limite: { type: string; unit: string }): string {
  return limite.type === 'SPEND' && limite.unit === 'USD'
    ? `${fmtUsd(va)} de ${fmtMonto(tope)}`
    : `${fmtValue(va)} de ${fmtValue(tope)} ${enCastellano(UNIDADES, limite.unit)}`
}

// Los servicios mandan el nombre de cada medida en inglés. Acá se leen en castellano, y el original queda en el
// `title` para encontrarla en el panel del servicio. Lo que no esté en la lista se muestra tal cual llega.
const MEDIDAS: Record<string, string> = {
  'Database Size': 'Tamaño de la base',
  'File Storage': 'Archivos guardados',
  'Monthly Active Users': 'Usuarios activos del mes',
  'Edge Requests': 'Llamadas a la red',
  'Function Invocations': 'Llamadas a funciones',
  'Fast Data Transfer': 'Transferencia de datos',
  'Fast Origin Transfer': 'Transferencia al origen',
  'Fluid Provisioned Memory': 'Memoria de las funciones',
  'Build Minutes': 'Minutos de compilación',
  'Deployments (hoy)': 'Publicaciones (hoy)',
  'R2 Storage': 'Archivos en R2',
  'R2 Buckets': 'Buckets de R2',
  'Workers Requests (hoy)': 'Llamadas a Workers (hoy)',
  'Workers AI · Requests (mes)': 'Workers AI · Llamadas (mes)',
  'Cloud Run · Requests': 'Cloud Run · Llamadas',
  'Requests (mes)': 'Llamadas (mes)',
  'Fallos / Quota': 'Fallos o cuota agotada',
  // Los topes que crea la API guardan el nombre interno de la medida.
  search_query: 'Búsquedas',
}
const UNIDADES: Record<string, string> = {
  requests: 'llamadas', queries: 'búsquedas', users: 'usuarios', 'GB-Hrs': 'GB-hora', 'deploys/día': 'por día',
}
const enCastellano = (lista: Record<string, string>, texto: string): string => lista[texto] ?? texto

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7)
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
/** El nombre del mes que está `atras` meses antes de «2026-12». */
function nombreDelMes(mes: string, atras = 0): string {
  const m = Number(mes.slice(5, 7)) - 1 - atras
  return MESES[((m % 12) + 12) % 12] ?? ''
}

// ─── El total del mes ────────────────────────────────────────────────────────
// Lo primero y lo más grande de la pantalla. Al lado, el total de cada mes del
// período: es la suma de los servicios que ya vienen en la misma respuesta.
function Total({ datos }: { datos: CostOverviewResponse }) {
  const largo = Math.max(0, ...datos.providers.map((p) => p.sparkline.length))
  const porMes = Array.from({ length: largo }, (_, i) => datos.providers.reduce((t, p) => t + (p.sparkline[i] ?? 0), 0))
  const max = Math.max(...porMes, 0)
  return (
    <section className="co-total" aria-label="Gasto del mes">
      <div>
        <span>Gasto de {nombreDelMes(datos.month)}</span>
        <strong><small>USD</small> {fmtMonto(datos.totalUsd)}</strong>
        {datos.deltaPercent !== 0 && <p><b>{fmtPercent(datos.deltaPercent)}</b> contra {nombreDelMes(datos.month, 1)}</p>}
      </div>
      {porMes.length > 1 && max > 0 && (
        <ol className="co-meses" data-muchos={porMes.length > 6 ? '' : undefined} aria-label="Total de cada mes">
          {porMes.map((v, i) => (
            <li key={i} title={fmtUsd(v)}>
              <b><span>{fmtMonto(v)}</span><em>{Math.round(v).toLocaleString('es-AR')}</em></b>
              {/* 46px es lo que ocupan el monto y el nombre del mes: la barra mide el resto, desde cero. */}
              <i aria-hidden="true" style={{ height: `calc((100% - 46px) * ${(v / max).toFixed(4)})` }} />
              <span>{nombreDelMes(datos.month, porMes.length - 1 - i).slice(0, 3)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// ─── Servicios ───────────────────────────────────────────────────────────────

/** Con menos meses el dibujo es el mismo para una baja del 3% que para una del 100%. */
const MESES_PARA_UN_TRAZO = 6

/** Cómo viene un servicio en el período. Es una pista: el número exacto está al lado. */
function Trazo({ data }: { data: number[] }) {
  if (data.length < 2) return null
  const min = Math.min(...data)
  const range = Math.max(...data) - min
  const puntos = data.map((v, i) => `${((i / (data.length - 1)) * 92 + 2).toFixed(1)},${(range ? 21 - ((v - min) / range) * 18 : 12).toFixed(1)}`)
  const [x, y] = puntos[puntos.length - 1].split(',')
  return (
    <svg className="co-trazo" width={96} height={24} viewBox="0 0 96 24" aria-hidden="true">
      <polyline points={puntos.join(' ')} fill="none" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x} cy={y} r={2.5} />
    </svg>
  )
}

/** Contra el mes anterior. Solo se marca lo que subió: es lo que hay que mirar. */
function Variacion({ pct }: { pct: number }) {
  if (pct === 0) return <span className="sa-apagado">Igual</span>
  return <span className={pct > 0 ? 'co-sube' : 'co-baja'}>{fmtPercent(pct)}</span>
}

function Servicios({ providers, onElegir }: { providers: CostProviderSummary[]; onElegir: (slug: string) => void }) {
  // El más caro primero.
  const enOrden = [...providers].sort((a, b) => b.amountUsd - a.amountUsd)
  const conTrazo = providers.some((p) => p.sparkline.length >= MESES_PARA_UN_TRAZO)
  return (
    <Table
      head={['Servicio', 'Este mes', 'Contra el anterior', ...(conTrazo ? ['Período'] : [])]}
      alignRight={[1, 2, 3]}
      rows={enOrden.map((p) => {
        const cuenta = getSavedAccount(p.slug)
        return {
          key: p.slug,
          onClick: () => onElegir(p.slug),
          movil: { titulo: p.name, detalle: cuenta || undefined, derecha: <span className="sa-apilado"><strong className="sa-monto">{fmtUsd(p.amountUsd)}</strong><Variacion pct={p.deltaPercent} /></span> },
          cells: [
            <span key="n" className="sa-dos"><b>{p.name}</b>{cuenta && <small title={cuenta}>{cuenta}</small>}</span>,
            <span key="m" className="sa-monto">{fmtUsd(p.amountUsd)}</span>,
            <Variacion key="v" pct={p.deltaPercent} />,
            ...(conTrazo ? [<Trazo key="t" data={p.sparkline} />] : []),
          ],
        }
      })}
    />
  )
}

// ─── Límites ─────────────────────────────────────────────────────────────────

function LimitBar({ limit }: { limit: CostLimitRow }) {
  const pct = Math.min(limit.percent, 100)
  const label = limit.provider ? limit.provider.name : 'Global'
  const category = limit.category ? ` · ${enCastellano(MEDIDAS, limit.category)}` : ''
  return (
    <Medidor
      tono={pct >= 95 ? 'red' : pct >= 80 ? 'amber' : undefined}
      pct={pct}
      nombre={<>{label}{category}<small>{limit.type === 'SPEND' ? 'Gasto' : 'Uso'}: {fmtContraLimite(limit.currentValue, limit.threshold, limit)}</small></>}
      texto={`${pct.toFixed(0)}%`}
    />
  )
}

// ─── Uso del plan ────────────────────────────────────────────────────────────

const PROVIDER_NAMES: Record<string, string> = {
  vercel: 'Vercel', cloudflare: 'Cloudflare', supabase: 'Supabase',
  gcloud: 'Google Cloud', gemini: 'Gemini', resend: 'Resend', groq: 'Groq',
  serper: 'Serper (Google Images)', tavily: 'Tavily Search',
}

const pctDeUso = (item: CostUsageItem): number | null => (item.limit != null && item.limit > 0 ? Math.min((item.value / item.limit) * 100, 100) : null)
const tonoDeUso = (pct: number): 'red' | 'amber' | undefined => (pct >= 90 ? 'red' : pct >= 70 ? 'amber' : undefined)

/** «987 de 1.024 MB», o solo «6 emails» cuando la medida no tiene tope. */
const cantidadDeUso = (i: CostUsageItem): string => `${fmtValue(i.value)}${i.limit != null && i.limit > 0 ? ` de ${fmtValue(i.limit)}` : ''} ${enCastellano(UNIDADES, i.unit)}`

// Son más de veinte medidas y lo que importa es la que está por pasarse: esas van
// arriba, de la más llena a la menos, con su barra. Abajo queda todo, por servicio.
function PorPasarse({ usage }: { usage: CostUsageResponse }) {
  const apretados = Object.entries(usage.providers)
    .flatMap(([slug, { items }]) => items.map((item) => ({ slug, item, pct: pctDeUso(item) ?? 0 })))
    .filter((x) => tonoDeUso(x.pct))
    .sort((a, b) => b.pct - a.pct)
  if (apretados.length === 0) return null
  return (
    <ul className="co-apretados" aria-label="Lo que está cerca del límite">
      {apretados.map(({ slug, item, pct }) => (
        <li key={`${slug}|${item.category}`} data-tono={tonoDeUso(pct)}>
          <strong>{pct.toFixed(0)}%</strong>
          <div><b title={item.category}>{enCastellano(MEDIDAS, item.category)}</b><small>{PROVIDER_NAMES[slug] ?? slug}</small></div>
          <u aria-hidden="true"><i style={{ width: `${pct}%` }} /></u>
          <span>{cantidadDeUso(item)}</span>
        </li>
      ))}
    </ul>
  )
}

// En la compu cada servicio muestra todo lo suyo. En el teléfono es un renglón con
// lo más lleno que tiene, y se abre al tocarlo.
function UsoDeServicio({ slug, items }: { slug: string; items: CostUsageItem[] }) {
  const [abierto, setAbierto] = useState(false)
  const mayor = Math.max(-1, ...items.map((i) => pctDeUso(i) ?? -1))
  return (
    <section className="co-uso" data-abierto={abierto ? '' : undefined}>
      <h3 className="sa-solo-compu">{PROVIDER_NAMES[slug] ?? slug}</h3>
      <button type="button" className="co-uso-abrir sa-solo-celu" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <b>{PROVIDER_NAMES[slug] ?? slug}</b>
        <span>{mayor >= 0 ? `${mayor.toFixed(0)}%` : 'Sin tope'}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <dl className="co-uso-cuerpo">
        {items.map((item, i) => {
          const pct = pctDeUso(item)
          return (
            <div key={i}>
              <dt title={item.category}>{enCastellano(MEDIDAS, item.category)}{pct !== null && <small>{cantidadDeUso(item)}</small>}</dt>
              <dd data-tono={pct === null ? undefined : tonoDeUso(pct)}>{pct === null ? cantidadDeUso(item) : `${pct.toFixed(0)}%`}</dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

function UsageSection({ usage }: { usage: CostUsageResponse }) {
  return (
    <>
      <PorPasarse usage={usage} />
      <div className="co-usos">
        {Object.keys(usage.providers).map((slug) => <UsoDeServicio key={slug} slug={slug} items={usage.providers[slug].items} />)}
      </div>
    </>
  )
}

/** «28/12/2026, 10:20» */
const fechaDeLectura = (iso: string): string => new Date(iso).toLocaleString('es-AR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
})

// ─── Manual Snapshot Modal ───────────────────────────────────────────────────

function ManualModal({ providers, initialSlug, onClose, onSaved }: {
  providers: CostProviderSummary[]
  initialSlug?: string
  onClose: () => void
  onSaved: () => void
}) {
  const defaultSlug = initialSlug || (providers[0]?.slug ?? '')
  const [slug, setSlug] = useState(defaultSlug)
  const [month, setMonth] = useState(currentMonth())
  const [amount, setAmount] = useState('0.00')
  const [cuenta, setCuenta] = useState(() => getSavedAccount(defaultSlug))
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const dashboardUrl = PROVIDER_DASHBOARD_URLS[slug]

  return (
    <ModalShell title="Cargar costo manual" onClose={onClose}>
      <div className="sa-formulario">
        <Field label="Servicio">
          <select
            value={slug}
            onChange={(e) => {
              const next = e.target.value
              setSlug(next)
              setCuenta(getSavedAccount(next))
            }}
            className="ds-field" style={{ ...inputStyle, width: '100%' }}
          >
            {providers.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
          {dashboardUrl && (
            <a
              href={dashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sa-link co-panel"
            >
              Ver panel de {providers.find(p => p.slug === slug)?.name ?? slug}
            </a>
          )}
        </Field>
        <Field label="Cuenta Gmail asociada" hint="Para saber con qué cuenta se paga">
          <input
            type="text"
            placeholder="cuenta@gmail.com"
            value={cuenta}
            onChange={(e) => setCuenta(e.target.value)}
            className="ds-field" style={{ ...inputStyle, width: '100%' }}
          />
        </Field>
        <div className="co-al-lado">
          <Field label="Mes">
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="ds-field" style={{ ...inputStyle, width: '100%' }} />
          </Field>
          <Field label="Monto (USD)">
            <input
              type="number" step="0.01" min="0" placeholder="0.00"
              value={amount} onChange={(e) => setAmount(e.target.value)}
              className="ds-field" style={{ ...inputStyle, width: '100%' }}
            />
          </Field>
        </div>
        <div className="co-firme">
          {error && <ErrorBox msg={error} />}
          <div className="sa-acciones">
            <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button
              type="button"
              className="ds-hover"
              disabled={enviando}
              onClick={async () => {
                const parsed = amount.trim() === '' ? 0 : Number(amount)
                if (isNaN(parsed) || parsed < 0) {
                  setError('Ingresá un monto válido (0 o mayor).')
                  return
                }
                setEnviando(true)
                setError('')
                try {
                  if (cuenta.trim()) {
                    saveAccount(slug, cuenta.trim())
                  }
                  await platformApi.costsManualSnapshot({ providerSlug: slug, month, amountUsd: parsed })
                  onSaved()
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'No se pudo guardar.')
                  setEnviando(false)
                }
              }}
              style={btnPrimary}
            >
              {enviando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}

// ─── New Limit Modal ─────────────────────────────────────────────────────────

function LimitModal({ providers, onClose, onSaved }: {
  providers: CostProviderSummary[]
  onClose: () => void
  onSaved: () => void
}) {
  const [slug, setSlug] = useState<string>('')
  const [type, setType] = useState<'SPEND' | 'USAGE'>('SPEND')
  const [threshold, setThreshold] = useState('')
  const [unit, setUnit] = useState('USD')
  const [alertPcts, setAlertPcts] = useState('80,95')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  return (
    <ModalShell title="Nuevo límite" onClose={onClose}>
      <div className="sa-formulario">
        <Field label="Servicio" hint="Dejá vacío para un límite global">
          <select value={slug} onChange={(e) => setSlug(e.target.value)} className="ds-field" style={{ ...inputStyle, width: '100%' }}>
            <option value="">Global (todos)</option>
            {providers.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Tipo">
          <select value={type} onChange={(e) => setType(e.target.value as 'SPEND' | 'USAGE')} className="ds-field" style={{ ...inputStyle, width: '100%' }}>
            <option value="SPEND">Gasto (USD)</option>
            <option value="USAGE">Uso (cantidad)</option>
          </select>
        </Field>
        <div className="co-al-lado">
          <Field label="Umbral">
            <input
              type="number" step="0.01" min="0" placeholder="100.00"
              value={threshold} onChange={(e) => setThreshold(e.target.value)}
              className="ds-field" style={{ ...inputStyle, width: '100%' }}
            />
          </Field>
          <Field label="Unidad">
            <input
              type="text" value={unit} onChange={(e) => setUnit(e.target.value)}
              placeholder="USD, tokens, emails…"
              className="ds-field" style={{ ...inputStyle, width: '100%' }}
            />
          </Field>
        </div>
        <Field label="Alertar al %" hint="Separados por coma, ej: 80,95">
          <input
            type="text" value={alertPcts} onChange={(e) => setAlertPcts(e.target.value)}
            className="ds-field" style={{ ...inputStyle, width: '100%' }}
          />
        </Field>
        <div className="co-firme">
          {error && <ErrorBox msg={error} />}
          <div className="sa-acciones">
            <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button
              type="button"
              className="ds-hover"
              disabled={enviando || !threshold}
              onClick={async () => {
                setEnviando(true)
                setError('')
                try {
                  const input: CreateCostLimitInput = {
                    providerSlug: slug || null,
                    type,
                    threshold: Number(threshold),
                    unit,
                    alertAtPercent: alertPcts.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n)),
                  }
                  await platformApi.costsCreateLimit(input)
                  onSaved()
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'No se pudo crear.')
                  setEnviando(false)
                }
              }}
              style={btnPrimary}
            >
              {enviando ? 'Creando…' : 'Crear límite'}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}

// ─── Tab principal ───────────────────────────────────────────────────────────

export function TabCostos() {
  const [months, setMonths] = useState(3)
  const [tick, setTick] = useState(0)
  const reload = () => setTick((k) => k + 1)

  const { data: overview, error: errOverview, loading: loadingOverview } = useFetch(
    () => platformApi.costsOverview(months), [months, tick],
  )
  const { data: usage, loading: loadingUsage } = useFetch(() => platformApi.costsUsage(), [tick])
  const { data: limits, loading: loadingLimits } = useFetch(() => platformApi.costsLimits(), [tick])
  const { data: alerts, loading: loadingAlerts } = useFetch(() => platformApi.costsAlerts(), [tick])
  const { data: byBiz, loading: loadingByBiz } = useFetch(() => platformApi.costsByBusiness(), [tick])
  const { data: aiUsage, loading: loadingAiUsage } = useFetch(() => platformApi.costsAiUsage(), [tick])

  const [syncing, setSyncing] = useState(false)
  const [showManual, setShowManual] = useState(false)
  const [manualSlug, setManualSlug] = useState('')
  const [showLimit, setShowLimit] = useState(false)

  const handleSync = async () => {
    setSyncing(true)
    try {
      await platformApi.costsSync()
      reload()
    } finally {
      setSyncing(false)
    }
  }

  if (errOverview) return <ErrorBox msg="No se pudo cargar el control de costos." />

  const providers = overview?.providers ?? []

  return (
    <div className="sa-pantalla co-aire">
      <PageHeader
        title="Control de costos"
        action={
          <div className="co-controles">
            <Segmentos etiqueta="Período" valor={months} onCambiar={setMonths} opciones={MONTHS_RANGES} />
            <button
              type="button"
              className="ds-hover"
              onClick={handleSync}
              disabled={syncing}
              style={btnGhost}
              title="Sincronizar con APIs externas"
            >
              <RefreshCw size={15} aria-hidden="true" style={{ animation: syncing ? 'orbita-spin 0.7s linear infinite' : undefined }} />
              <span className="co-sync">{syncing ? 'Sincronizando…' : 'Sincronizar'}</span>
            </button>
          </div>
        }
      />

      {overview ? <Total datos={overview} /> : <div className="co-total co-total-carga" aria-hidden="true"><Loader /></div>}

      <div className="co-gasto">
        <Card
          title="Servicios"
          subtitle="Tocá uno para cargar lo que gastó"
          noPad
          action={
            <button
              type="button"
              className="ds-hover"
              onClick={() => { setManualSlug(''); setShowManual(true) }}
              style={btnGhostSm}
            >
              <Plus size={14} aria-hidden="true" /> Cargar manual
            </button>
          }
        >
          {loadingOverview && providers.length === 0 ? <Loader />
            : providers.length === 0 ? <Empty text="No hay proveedores configurados. Cargá datos manuales para empezar." />
              : <Servicios providers={providers} onElegir={(slug) => { setManualSlug(slug); setShowManual(true) }} />}
        </Card>

        <div className="sa-columna">
          <Card
            title="Límites activos"
            action={
              <button type="button" className="ds-hover" onClick={() => setShowLimit(true)} style={btnGhostSm}>
                <Plus size={14} aria-hidden="true" /> Nuevo límite
              </button>
            }
          >
            {loadingLimits && !limits ? <Loader /> : limits && limits.length > 0 ? (
              <div className="co-medidas">
                {/* El que está más cerca de pasarse, primero. */}
                {limits.filter((l) => l.active).sort((a, b) => b.percent - a.percent).map((l) => <LimitBar key={l.id} limit={l} />)}
              </div>
            ) : (
              <Empty text="Sin límites configurados." />
            )}
          </Card>

          <Card title="Alertas recientes">
            {loadingAlerts && !alerts ? <Loader /> : alerts && alerts.length > 0 ? (
              <div className="sa-renglones">
                {alerts.map((a) => (
                  <AlertRow key={a.id} alert={a} onAck={async () => { await platformApi.costsAckAlert(a.id); reload() }} />
                ))}
              </div>
            ) : (
              <Empty text="Sin alertas: todo dentro de los límites." />
            )}
          </Card>
        </div>
      </div>

      <Card
        title="Uso del plan"
        subtitle={`Cuánto usás de lo que incluye cada servicio.${usage?.updatedAt ? ` Última actualización: ${fechaDeLectura(usage.updatedAt)}` : ''}`}
      >
        {loadingUsage && !usage ? <Loader /> : usage && Object.keys(usage.providers).length > 0 ? (
          <UsageSection usage={usage} />
        ) : (
          <Empty text="Sin métricas de uso disponibles." />
        )}
      </Card>

      <div className="sa-ancho-y-lado">
        {/* Consumo de IA por función: qué ayuda gasta cuánto y con qué modelo. */}
        <Card
          title="IA por función (mes actual)"
          subtitle={aiUsage && aiUsage.rows.length > 0 ? `Total estimado: ${fmtUsd(aiUsage.totalUsd)}. Los tokens de razonamiento cuentan como salida.` : undefined}
          noPad
        >
          {loadingAiUsage && !aiUsage ? <Loader /> : aiUsage && aiUsage.rows.length > 0 ? (
            <Table
              head={['Función', 'Llamadas', 'Tokens entrada', 'Tokens salida', 'Costo est.']}
              alignRight={[1, 2, 3, 4]}
              rows={aiUsage.rows.map((r) => {
                const funcion = AI_FEATURE_LABELS[r.feature] ?? r.feature
                const modelo = `${r.provider}${r.model ? ` · ${r.model}` : ''}`
                return {
                  key: `${r.feature}|${r.provider}|${r.model ?? ''}`,
                  movil: {
                    titulo: funcion,
                    detalle: [modelo, <span key="t" className="co-entero">{r.requests.toLocaleString('es-AR')} llamadas, {fmtValue(r.promptTokens)} tokens de entrada y {fmtValue(r.completionTokens)} de salida</span>],
                    hora: <strong className="sa-monto">{fmtUsd(r.costUsd)}</strong>,
                  },
                  cells: [
                    <span key="f" className="sa-dos"><b>{funcion}</b><small>{modelo}</small></span>,
                    r.requests.toLocaleString('es-AR'),
                    r.promptTokens.toLocaleString('es-AR'),
                    r.completionTokens.toLocaleString('es-AR'),
                    <span key="u" className="sa-monto">{fmtUsd(r.costUsd)}</span>,
                  ],
                }
              })}
            />
          ) : (
            <Empty text="Todavía no hay consumo de IA registrado este mes." />
          )}
        </Card>

        <Card title="Top negocios por consumo">
          {loadingByBiz && !byBiz ? <Loader /> : byBiz && byBiz.businesses.length > 0 ? (
            <div className="sa-renglones">
              {byBiz.businesses.slice(0, 10).map((b) => (
                <Renglon
                  key={b.businessId}
                  titulo={b.businessName}
                  detalle={fmtActividad(b)}
                  derecha={<span className="sa-apilado"><strong className="sa-monto">{fmtUsd(b.totalEstimatedUsd)}</strong><span className="sa-hora">{b.pctOfTotal.toLocaleString('es-AR', { maximumFractionDigits: 1 })}% del total</span></span>}
                />
              ))}
            </div>
          ) : (
            <Empty text="Sin datos de consumo por negocio." />
          )}
        </Card>
      </div>

      {/* Modales */}
      {showManual && (
        <ManualModal
          providers={providers}
          initialSlug={manualSlug}
          onClose={() => setShowManual(false)}
          onSaved={() => { setShowManual(false); reload() }}
        />
      )}
      {showLimit && <LimitModal providers={providers} onClose={() => setShowLimit(false)} onSaved={() => { setShowLimit(false); reload() }} />}
    </div>
  )
}

// Nombre legible de cada función que registra consumo de IA (metadata.feature).
const AI_FEATURE_LABELS: Record<string, string> = {
  'ai-assist': 'Redactar y especificaciones (Orbi)',
  'ai-variants': 'Sugerir variantes (Orbi)',
  'ai-scan': 'Escaneo de producto por foto',
  'blog-borrador': 'Borrador de nota del blog (Traslados)',
  // Eventos anteriores a la fase 1 de Orbi, que no traían feature.
  'orbi-chat': 'Chat de Orbi',
  'orbi-panel': 'Orbi (panel)',
  'orbi-wizard': 'Orbi (wizard)',
  'orbi-wizard-tools': 'Orbi (herramientas del alta)',
  'wizard-classifier': 'Clasificador nocturno del alta',
  'ig-texto': 'Textos de Instagram (Orbi)',
  'ig-respuesta': 'Respuestas de Instagram (Orbi)',
  'ig-sugeridas': 'Ideas de publicaciones (Orbi)',
  'ig-lectura': 'Resultados de Instagram explicados (Orbi)',
}

// ─── Alertas ─────────────────────────────────────────────────────────────────

function AlertRow({ alert, onAck }: { alert: CostAlertRow; onAck: () => Promise<void> }) {
  const [acking, setAcking] = useState(false)
  const pending = !alert.acknowledgedAt
  return (
    <div className="sa-renglon co-alerta" data-pendiente={pending ? '' : undefined}>
      <div>
        <b>{alert.limit.provider?.name ?? 'Global'} alcanzó {alert.percentReached}% del límite</b>
        <small>
          {new Date(alert.notifiedAt).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })} · {fmtContraLimite(alert.currentValue, alert.limit.threshold, alert.limit)}
        </small>
      </div>
      {pending ? (
        <button
          type="button"
          className="ds-hover co-liso"
          disabled={acking}
          onClick={async () => { setAcking(true); await onAck() }}
          style={{ ...btnGhostSm, padding: 0, border: 0, background: 'transparent', color: 'var(--color-primary)' }}
        >
          Marcar como vista
        </button>
      ) : <span className="sa-hora">Vista</span>}
    </div>
  )
}
