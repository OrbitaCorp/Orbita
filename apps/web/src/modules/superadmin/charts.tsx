import { useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import type { SeriesRange } from '@/lib/platform/api'
import { Empty, Segmentos } from './ui'
import { CIELO } from './cielo'

// Gráficos del panel de plataforma. Un solo lenguaje para todos:
//
//  · Lo que pasa un día y al otro no (un alta, un cobro, un pedido) va en
//    BARRAS, una por día. Una curva entre dos cobros dibuja plata que no entró.
//    Si son poquitos (un alta cada tantos días) va un PUNTO por cada uno, en un
//    renglón por serie: se cuentan de un vistazo.
//  · Lo que se mide todo el tiempo y se compara (una demora, un costo que nunca
//    es cero) va en LÍNEAS rectas de punto a punto, sin suavizar ni rellenar.
//  · Cuánto le toca a cada categoría va en barras horizontales, que dejan leer
//    el nombre entero; un total partido en dos o tres, en una sola barra.
//  · El eje va de 0 a un número redondo (escalaDe): «$0, $10 mil, $20 mil» se lee de
//    un vistazo y «$0, $10.823, $21.647» no.
//  · Grilla y ejes finos y apagados; sin degradés, sin puntos, sin animación.
//  · El período se elige una sola vez, arriba, y alcanza a toda la pantalla. Al
//    cambiarlo el dibujo anterior queda atenuado: así nada salta de lugar.
//  · Dos colores: --chart-1 (azul de Órbita) y --chart-2 (azul noche), que se
//    distinguen también sin ver los colores. El rojo es solo para lo que está mal.

const RANGES: { value: SeriesRange; label: string }[] = [
  { value: 7, label: '7 días' },
  { value: 30, label: '30 días' },
  { value: 90, label: '3 meses' },
  { value: 180, label: '6 meses' },
]

export function RangePicker({ value, onChange }: { value: SeriesRange; onChange: (v: SeriesRange) => void }) {
  return <Segmentos etiqueta="Período" valor={value} onCambiar={onChange} opciones={RANGES.map((r) => ({ id: r.value, texto: r.label }))} />
}

// «2026-12-27» es un día, no un instante: leído como UTC, en la Argentina se corría al día anterior.
const comoDia = (iso: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso)
function fmtShortDate(iso: string): string {
  return comoDia(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '')
}
function fmtLongDate(iso: string): string {
  return comoDia(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })
}
function fmtCount(n: number): string {
  return n.toLocaleString('es-AR')
}
function fmtMoney(n: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)
}
// Los montos del eje Y se acortan: "$1,2 M" en vez de "$1.200.000", que obliga
// a ensanchar el eje y se come el ancho del dibujo.
function fmtMoneyCorto(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })}\u00A0M`
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })}\u00A0mil`
  return `$${n}`
}

// Hasta dónde llega el eje y cada cuánto va una línea: el tope redondo más chico
// que cubre el máximo, con dos a cuatro saltos iguales.
export function escalaDe(max: number, entero: boolean): number[] {
  const piso = entero ? 3 : 0
  const m = Math.max(max, piso) || 1
  let mejor: number[] | null = null
  for (const n of [4, 3, 2]) {
    const base = 10 ** Math.floor(Math.log10(m / n))
    const salto = [1, 2, 2.5, 5, 10].map((k) => k * base).find((s) => s * n >= m * 0.9999 && (!entero || Number.isInteger(s)))
    if (!salto) continue
    if (!mejor || salto * n < mejor[mejor.length - 1]) mejor = Array.from({ length: n + 1 }, (_, i) => Number((salto * i).toPrecision(12)))
  }
  return mejor ?? [0, m]
}
// El eje ocupa lo que mide su texto más largo, y ni un píxel más.
const anchoDelEje = (marcas: number[], formato: (n: number) => string) => Math.max(...marcas.map((m) => formato(m).length)) * 6.4 + 12
const maximo = (data: Record<string, string | number>[], claves: string[]) => Math.max(0, ...data.flatMap((d) => claves.map((k) => Number(d[k] ?? 0))))

// Tooltip: el valor primero y fuerte (es lo que se busca al pasar el mouse),
// la serie después como aclaración. El trazo de color a la izquierda lleva la
// identidad, así el texto puede quedarse en tinta normal y seguir legible.
function ChartTooltip({ active, payload, label, formatValue, porSemana }: {
  active?: boolean
  payload?: { name: string; value: number; color: string }[]
  label?: string
  formatValue: (n: number) => string
  porSemana?: boolean
}) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--color-text)', color: 'var(--color-bg)', borderRadius: 10, padding: '9px 12px', minWidth: 130, fontSize: 13, lineHeight: 1.4 }}>
      <div style={{ opacity: 0.72, marginBottom: 3 }}>{label && (porSemana ? `Semana del ${fmtLongDate(label)}` : fmtLongDate(label))}</div>
      {payload.map((p) => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
          <span style={{ fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>{formatValue(p.value)}</span>
          <span style={{ opacity: 0.72 }}>{p.name}</span>
        </div>
      ))}
    </div>
  )
}

/** Qué color es cada serie. Va arriba y a la izquierda: se lee antes que el dibujo. */
function Leyenda({ series }: { series: { label: string; color: string }[] }) {
  return (
    <ul className="sa-leyenda" style={{ margin: '0 0 14px' }}>
      {series.map((s) => <li key={s.label}><i style={{ background: s.color }} />{s.label}</li>)}
    </ul>
  )
}

// Más de dos meses día por día son barras de dos píxeles: se juntan de a siete.
const MAXIMO_DE_BARRAS = 62
/** Para el título: qué junta cada barra. */
export const cadaBarra = (dias: number) => (dias > MAXIMO_DE_BARRAS ? 'por semana' : 'por día')
function porSemana(data: Record<string, string | number>[], claves: string[]): Record<string, string | number>[] {
  const semanas: Record<string, string | number>[] = []
  // Se cuenta desde el final: la última semana es la que termina hoy.
  for (let fin = data.length; fin > 0; fin -= 7) {
    const dias = data.slice(Math.max(0, fin - 7), fin)
    semanas.unshift({ date: dias[0].date, ...Object.fromEntries(claves.map((k) => [k, dias.reduce((t, d) => t + Number(d[k] ?? 0), 0)])) })
  }
  return semanas
}

// ─── Lo que pasó cada día, en barras ─────────────────────────────────────────
// Un alta o un cobro es un hecho suelto: pasa un día y al otro no. Una curva
// suave entre dos cobros dibujaba plata que nunca entró; una barra por día, no.
export function BarSeriesChart({ data, series, formatValue = fmtCount, formatTick, cargando, alto = 220, vacio, enCielo = false }: {
  data: Record<string, string | number>[]
  /** `uno`: cómo se dice cuando el total es 1 («1 negocio nuevo»). */
  series: { key: string; label: string; uno?: string }[]
  formatValue?: (n: number) => string
  formatTick?: (n: number) => string
  cargando?: boolean
  alto?: number
  /** Lo que se lee, en lugar de un gráfico vacío, si no hubo nada en el período. */
  vacio?: string
  /** Sobre el cielo oscuro de Resumen, que es igual en claro y en oscuro. */
  enCielo?: boolean
}) {
  const juntas = data.length > MAXIMO_DE_BARRAS
  const puntos = juntas ? porSemana(data, series.map((s) => s.key)) : data
  const colores = enCielo ? ['#5C94FF', '#FFFFFF'] : ['var(--chart-1)', 'var(--chart-2)']
  const mayor = maximo(puntos, series.map((s) => s.key))
  const marcas = escalaDe(mayor, !formatTick)
  const tick = enCielo ? { fill: CIELO.tintaSuave, fontSize: 12 } : ejeTick
  const cursor = { fill: enCielo ? 'rgba(183,201,240,0.12)' : 'var(--color-surface-alt)' }
  if (vacio && mayor === 0 && !cargando) return <p className="sa-sin-barras">{vacio}</p>
  if (!formatTick && mayor <= POCOS) return <Renglones puntos={puntos} series={series} colores={colores} mayor={mayor} juntas={juntas} formatValue={formatValue} cargando={cargando} tick={tick} cursor={cursor} />
  return (
    <>
      {series.length > 1 && <Leyenda series={series.map((s, i) => ({ label: s.label, color: colores[i % colores.length] }))} />}
      <Lienzo alto={alto} cargando={cargando}>
        <BarChart data={puntos} margin={{ top: 6, right: 0, left: 0, bottom: 0 }} barCategoryGap={juntas ? '24%' : '28%'} barGap={1}>
          <CartesianGrid stroke={enCielo ? 'rgba(183,201,240,0.14)' : 'var(--chart-grid)'} vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmtShortDate} tick={tick} axisLine={{ stroke: enCielo ? 'rgba(183,201,240,0.4)' : 'var(--color-border-strong)' }} tickLine={false} minTickGap={36} dy={4} />
          <YAxis tick={tick} axisLine={false} tickLine={false} width={anchoDelEje(marcas, formatTick ?? fmtCount)} ticks={marcas} domain={[0, marcas[marcas.length - 1]]} interval={0} tickFormatter={(v) => (formatTick ?? fmtCount)(v as number)} />
          <Tooltip content={<ChartTooltip formatValue={formatValue} porSemana={juntas} />} cursor={cursor} />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={colores[i % colores.length]} radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false} />
          ))}
        </BarChart>
      </Lienzo>
    </>
  )
}

// ─── Pocos hechos, un punto por cada uno ─────────────────────────────────────
const POCOS = 4
const ALTO_ROTULO = 40
const PASO = 14

function Renglones({ puntos, series, colores, mayor, juntas, formatValue, cargando, tick, cursor }: {
  puntos: Record<string, string | number>[]
  series: { key: string; label: string; uno?: string }[]
  colores: string[]
  mayor: number
  juntas: boolean
  formatValue: (n: number) => string
  cargando?: boolean
  tick: { fill: string; fontSize: number }
  cursor: { fill: string }
}) {
  const alto = ALTO_ROTULO + Math.max(1, mayor) * PASO + 16
  const suelo = (i: number) => alto * (i + 1) - 16 - PASO / 2
  return (
    <div className="sa-conteo">
      {series.map((s, i) => {
        const total = puntos.reduce((t, p) => t + Number(p[s.key] ?? 0), 0)
        return (
          <div key={s.key}>
            <p style={{ top: i * alto }}><b>{formatValue(total)}</b> {(total === 1 && s.uno ? s.uno : s.label).toLowerCase()}</p>
            <i style={{ top: suelo(i) }} />
          </div>
        )
      })}
      <Lienzo alto={alto * series.length + 30} cargando={cargando}>
        <BarChart data={puntos} margin={{ top: 0, right: 0, left: 0, bottom: 0 }} barCategoryGap={0}>
          <XAxis dataKey="date" tickFormatter={fmtShortDate} tick={tick} axisLine={false} tickLine={false} minTickGap={36} dy={4} />
          <YAxis hide domain={[0, 1]} />
          <Tooltip content={<ChartTooltip formatValue={formatValue} porSemana={juntas} />} cursor={cursor} />
          {series.map((s, i) => (
            <Bar
              key={s.key} stackId="dia" dataKey={s.key} name={s.label} fill={colores[i % colores.length]} isAnimationActive={false}
              shape={({ background, payload }: { background?: { x: number | null; y: number | null; width: number }; payload?: Record<string, string | number> }) => {
                const n = Number(payload?.[s.key] ?? 0)
                if (!background || background.x === null || background.y === null || !n) return <g />
                const x = background.x + background.width / 2
                const y = background.y + suelo(i)
                const radio = Math.min(6, background.width * 0.46)
                return <g>{Array.from({ length: n }, (_, k) => <circle key={k} cx={x} cy={y - k * PASO} r={radio} fill={colores[i % colores.length]} />)}</g>
              }}
            />
          ))}
        </BarChart>
      </Lienzo>
    </div>
  )
}

const ejeTick = { fill: 'var(--color-muted)', fontSize: 12 }
const CURSOR = { stroke: 'var(--color-border-strong)', strokeWidth: 1 }

// Envoltorio común: fija la altura contando la banda del eje X (si no, el
// gráfico entra pero las etiquetas de abajo quedan cortadas) y atenúa el
// dibujo mientras se recarga, en vez de reemplazarlo por un spinner.
function Lienzo({ alto = 260, cargando, children }: { alto?: number; cargando?: boolean; children: React.ReactElement }) {
  return (
    <div style={{
      width: '100%',
      height: alto,
      opacity: cargando ? 0.45 : 1,
      transition: 'opacity 200ms ease',
    }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  )
}

// ─── Serie(s) en el tiempo, en líneas ─────────────────────────────────────────
// Para conteos comparables (negocios/suscripciones, pedidos/clientes). Con 2
// series siempre hay leyenda: la identidad nunca queda solo en el color.
// `formatTick` (opcional) formatea el eje Y y habilita decimales: sin él el
// eje es de conteos enteros, y una serie en USD de centavos quedaba plana en 0.
export function LineSeriesChart({ data, series, formatValue = fmtCount, formatTick, cargando, alto }: {
  data: Record<string, string | number>[]
  series: { key: string; label: string }[]
  formatValue?: (n: number) => string
  formatTick?: (n: number) => string
  cargando?: boolean
  alto?: number
}) {
  const colores = ['var(--chart-1)', 'var(--chart-2)']
  const marcas = escalaDe(maximo(data, series.map((s) => s.key)), !formatTick)
  return (
    <>
      {series.length > 1 && <Leyenda series={series.map((s, i) => ({ label: s.label, color: colores[i % colores.length] }))} />}
      <Lienzo alto={alto} cargando={cargando}>
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmtShortDate} tick={ejeTick} axisLine={{ stroke: 'var(--color-border-strong)' }} tickLine={false} minTickGap={36} dy={4} />
          <YAxis
            tick={ejeTick} axisLine={false} tickLine={false} width={anchoDelEje(marcas, formatTick ?? fmtCount)}
            ticks={marcas} domain={[0, marcas[marcas.length - 1]]} interval={0}
            tickFormatter={(v) => (formatTick ?? fmtCount)(v as number)}
          />
          <Tooltip content={<ChartTooltip formatValue={formatValue} />} cursor={CURSOR} />
          {series.map((s, i) => (
            <Line
              key={s.key}
              type="linear"
              dataKey={s.key}
              name={s.label}
              stroke={colores[i % colores.length]}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              isAnimationActive={false}
              // r=4 → 8px de diámetro, el mínimo de marca que pide la guía.
              activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-bg)' }}
            />
          ))}
        </LineChart>
      </Lienzo>
    </>
  )
}

// ─── Reparto por categoría, en barras horizontales ───────────────────────────
// Magnitud por categoría: barra horizontal, que deja leer etiquetas largas sin
// rotarlas. Un color por serie (no un degradé según el valor: el largo de la
// barra ya codifica la magnitud). `tono` permite pasar un color de estado
// cuando la categoría ES un estado (al día / vencido / suspendida).
// `partes`: son las partes de un mismo total, así que la barra mide el porcentaje
// que tiene escrito al lado (un 71 % no llena el renglón). Sin eso se comparan
// entre sí y la más larga es la mayor.
export function BarDistribution({ items, formatValue = fmtCount, maxItems, partes = false }: {
  items: { label: string; value: number; tono?: string }[]
  formatValue?: (n: number) => string
  maxItems?: number
  partes?: boolean
}) {
  const visibles = maxItems ? items.slice(0, maxItems) : items
  const max = Math.max(...visibles.map((i) => i.value), 1)
  const total = items.reduce((a, i) => a + i.value, 0)

  if (visibles.length === 0) return <Empty text="Sin datos." />

  return (
    <>
      <div className="sa-reparto" data-partes={partes ? '' : undefined}>
        {visibles.map((it) => (
          <div key={it.label}>
            <span title={it.label}>{it.label}</span>
            <u><i style={{ width: `${Math.round((it.value / (partes ? Math.max(total, 1) : max)) * 100)}%`, background: it.tono ?? 'var(--chart-1)' }} /></u>
            <b>{formatValue(it.value)}<small>{total > 0 ? Math.round((it.value / total) * 100) : 0}%</small></b>
          </div>
        ))}
      </div>
      {maxItems && items.length > maxItems && (
        <p className="sa-nota" style={{ paddingTop: 6 }}>y {items.length - maxItems} más</p>
      )}
    </>
  )
}

/** Un total partido en dos o tres partes: una sola barra, y cada parte con su nombre y su número. */
export function BarraApilada({ partes }: { partes: { label: string; value: number; tono: string }[] }) {
  const conAlgo = partes.filter((p) => p.value > 0)
  return (
    <div>
      <div className="sa-apilada" aria-hidden="true">{conAlgo.map((p) => <i key={p.label} style={{ flex: p.value, background: p.tono }} />)}</div>
      <ul className="sa-leyenda">{partes.map((p) => <li key={p.label}><i style={{ background: p.tono }} /><b>{p.value}</b> {p.label}</li>)}</ul>
    </div>
  )
}

// Esqueleto con la MISMA altura que el gráfico, para la primera carga: así la
// tarjeta no cambia de alto cuando llegan los datos.
export function ChartSkeleton({ alto = 220 }: { alto?: number }) {
  return (
    <div className="sa-carga" aria-hidden="true" style={{ height: alto, padding: 0, gridAutoFlow: 'column', alignItems: 'end', gap: 6 }}>
      {[34, 58, 42, 76, 50, 88, 62, 40, 70, 54, 82, 46].map((h, i) => <i key={i} style={{ height: `${h}%`, borderRadius: 3 }} />)}
    </div>
  )
}

export { fmtMoney, fmtCount, fmtMoneyCorto }

// Hook chico para no repetir el patrón "estado de rango + refetch" en cada
// pantalla que muestra un gráfico con selector de días.
export function useRange(initial: SeriesRange = 30): [SeriesRange, (v: SeriesRange) => void] {
  const [range, setRange] = useState<SeriesRange>(initial)
  return [range, setRange]
}
