import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import {
  platformApi, type PriceCampaignRow, type PriceCampaignEstado, type PriceCampaignInput, type PriceCampaignList,
  type PlanPriceKey, type PlanPricesInput,
} from '@/lib/platform/api'
import { Toast, type ToastVariant } from '@/design-system/components/Toast'
import {
  useFetch, Card, Table, Chip, Loader, ErrorBox, Empty, PageHeader,
  ModalShell, Field, money, date,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
} from './ui'
import { RUBROS_TURNOS } from '@/modules/turnos/datos'
import {
  AGENDAS_POR_PLAN, GRUPOS_TURNOS, NOMBRE_GRUPO, NOMBRE_PLAN, PLANES_TURNOS, PRECIOS_TURNOS_POR_DEFECTO, grupoDeFamilia,
  type GrupoTurnos, type PlanTurnos, type PreciosTurnos,
} from '@/modules/turnos/datos/planes'

// Lo que cobra Órbita, en una sola pantalla y sin desplegar nada:
//
//   1. Precios de lista de los seis planes. Rigen para toda alta y toda
//      activación de plan de ahí en más; a quien ya tiene un débito autorizado
//      no se le cambia (ver updatePlanPrices en platform.service.ts).
//   2. Precios de Turnos: tres planes por tamaño (Independiente, Equipo,
//      Centro) y un precio por grupo de rubros. Nueve números en una grilla.
//   3. Campañas: un precio más bajo por unos meses para quienes se registren.
//      Con cupo es "los primeros N comercios"; sin cupo es un descuento global
//      de entrada ("tu primer mes a $X") que dura hasta que se apague o venza.
//
// Lo que se configura acá es lo que cobra el alta (subscriptions.service.ts) y
// lo que muestran la landing, el wizard y el panel.
//
// Hay dos tipos de campaña con el mismo formulario:
//   - Pública: se le aplica sola a todo el que se registra mientras esté
//     prendida y con lugares, y la landing tacha el precio de lista y muestra
//     el contador. Solo puede haber una prendida a la vez.
//   - Con código: cortesía. No se ve en ningún lado; entra quien escribe el
//     código en el último paso del alta.

const TONO_ESTADO: Record<PriceCampaignEstado, 'green' | 'gray' | 'amber' | 'blue'> = {
  ACTIVA: 'green',
  APAGADA: 'gray',
  VENCIDA: 'amber',
  AGOTADA: 'amber',
  PROGRAMADA: 'blue',
}
const LABEL_ESTADO: Record<PriceCampaignEstado, string> = {
  ACTIVA: 'Activa',
  APAGADA: 'Apagada',
  VENCIDA: 'Vencida',
  AGOTADA: 'Sin lugares',
  PROGRAMADA: 'Programada',
}

type Aviso = { variant: ToastVariant; title: string; description?: string }
type Lista = { base: number; avanzado: number; minAmount: number }

const mono: React.CSSProperties = { fontFamily: '"Geist Mono", monospace', color: 'var(--color-text)' }
const tenue: React.CSSProperties = { color: 'var(--color-subtle)' }

export function TabCampanias() {
  const [reloadKey, setReloadKey] = useState(0)
  // 'nueva' abre el formulario vacío; un id, el de esa campaña.
  const [abierta, setAbierta] = useState<string | null>(null)
  const [editandoPrecios, setEditandoPrecios] = useState(false)
  const [editandoTurnos, setEditandoTurnos] = useState(false)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const { data, error } = useFetch(() => platformApi.priceCampaigns(), [reloadKey])
  const recargar = useCallback(() => setReloadKey((k) => k + 1), [])

  // Los lugares no bajan desde esta pantalla: bajan cuando alguien se registra.
  // Mismo refresco que Descuentos: al volver a la pestaña y cada 30 s, solo
  // con la pestaña visible.
  useEffect(() => {
    const refrescarSiVisible = () => {
      if (document.visibilityState === 'visible') recargar()
    }
    const timer = setInterval(refrescarSiVisible, 30_000)
    window.addEventListener('focus', refrescarSiVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refrescarSiVisible)
    }
  }, [recargar])

  useEffect(() => {
    if (!aviso || aviso.variant === 'error') return
    const t = setTimeout(() => setAviso(null), 4500)
    return () => clearTimeout(t)
  }, [aviso])

  const campanias = data?.campaigns ?? []
  const editando = abierta && abierta !== 'nueva' ? campanias.find((c) => c.id === abierta) ?? null : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        title="Precios y campañas"
        subtitle="Los precios de lista de cada plan y las campañas que los rebajan por unos meses a quienes se registren. Una campaña pública se aplica sola y se muestra en la landing; una con código es una cortesía que no se ve en ningún lado."
        action={
          <button onClick={() => setAbierta('nueva')} className="ds-hover" style={btnPrimary}>
            <Plus size={16} strokeWidth={2} /> Nueva campaña
          </button>
        }
      />

      {data && <PreciosDeLista data={data} onEditar={() => setEditandoPrecios(true)} />}
      {data && <PreciosTurnosCard data={data} onEditar={() => setEditandoTurnos(true)} />}

      {error ? (
        <ErrorBox msg="No se pudieron cargar los precios y las campañas." />
      ) : !data ? (
        <Loader />
      ) : campanias.length === 0 ? (
        <Card>
          <Empty text={`Todavía no hay ninguna campaña: hoy todas las altas pagan el precio de lista (${money(data.list.base)} Base, ${money(data.list.avanzado)} con Avanzado).`} />
        </Card>
      ) : (
        <Card noPad>
          <Table
            head={['Campaña', 'Tipo', 'Base', 'Con Avanzado', 'Meses', 'Lugares', 'Estado', 'Hasta']}
            alignRight={[2, 3, 4, 5]}
            rows={campanias.map((c) => ({
              key: c.id,
              onClick: () => setAbierta(c.id),
              cells: [
                <span key="n" style={{ fontWeight: 600, color: 'var(--color-text)' }}>{c.name}</span>,
                c.isPublic
                  ? 'Pública'
                  : <span key="t">Código <span style={{ ...mono, fontWeight: 700, letterSpacing: '0.03em' }}>{c.code}</span></span>,
                <span key="b" style={mono}>{money(c.priceBase)}</span>,
                <span key="a" style={mono}>{money(c.priceAdvanced)}</span>,
                <span key="m" style={mono}>{c.months}</span>,
                <span key="l" style={mono}>
                  {c.usedSlots}
                  <span style={tenue}>{c.maxSlots === null ? ' / sin cupo' : ` / ${c.maxSlots}`}</span>
                </span>,
                <Chip key="e" text={LABEL_ESTADO[c.estado]} tone={TONO_ESTADO[c.estado]} dot />,
                c.endsAt ? date(c.endsAt) : <span key="h" style={tenue}>Sin fecha</span>,
              ],
            }))}
          />
        </Card>
      )}

      {abierta && data && (abierta === 'nueva' || editando) && (
        <ModalCampania
          campania={editando}
          lista={data.list}
          onClose={() => setAbierta(null)}
          onGuardada={(nombre) => {
            setAbierta(null)
            recargar()
            setAviso({ variant: 'success', title: editando ? `Campaña ${nombre} guardada` : `Campaña ${nombre} creada` })
          }}
        />
      )}

      {editandoPrecios && data && (
        <ModalPrecios
          data={data}
          onClose={() => setEditandoPrecios(false)}
          onGuardado={() => {
            setEditandoPrecios(false)
            recargar()
            setAviso({ variant: 'success', title: 'Precios de lista guardados', description: 'Ya rigen para las altas y activaciones nuevas.' })
          }}
        />
      )}

      {editandoTurnos && data && (
        <ModalPreciosTurnos
          data={data}
          onClose={() => setEditandoTurnos(false)}
          onGuardado={() => {
            setEditandoTurnos(false)
            recargar()
            setAviso({ variant: 'success', title: 'Precios de Turnos guardados', description: 'Ya los muestran el alta y la landing.' })
          }}
        />
      )}

      {aviso && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9000 }}>
          <Toast variant={aviso.variant} title={aviso.title} description={aviso.description} onClose={() => setAviso(null)} />
        </div>
      )}
    </div>
  )
}

// ─── Precios de lista ────────────────────────────────────────────────────────

const PERIODOS: { nombre: string; base: PlanPriceKey; avanzado: PlanPriceKey }[] = [
  { nombre: 'Mensual', base: 'mensual', avanzado: 'mensualAvanzado' },
  { nombre: 'Semestral', base: 'semestral', avanzado: 'semestralAvanzado' },
  { nombre: 'Anual', base: 'anual', avanzado: 'anualAvanzado' },
]

function PreciosDeLista({ data, onEditar }: { data: PriceCampaignList; onEditar: () => void }) {
  const porMes = (k: PlanPriceKey) => Math.round(data.plans[k].amount / data.plans[k].months)
  const celda = (k: PlanPriceKey) => (
    <span key={k} style={mono}>
      {money(data.plans[k].amount)}
      {data.plans[k].months > 1 && <span style={tenue}> · {money(porMes(k))}/mes</span>}
    </span>
  )
  return (
    <Card
      title="Precios de lista"
      subtitle={data.plansUpdatedAt ? `Última edición: ${date(data.plansUpdatedAt)}` : 'Son los precios originales: nunca se editaron.'}
      action={<button onClick={onEditar} className="ds-hover" style={btnGhostSm}>Editar precios</button>}
      noPad
    >
      <Table
        head={['Período', 'Base', 'Base + Avanzado']}
        alignRight={[1, 2]}
        rows={PERIODOS.map((p) => ({ key: p.nombre, cells: [p.nombre, celda(p.base), celda(p.avanzado)] }))}
      />
    </Card>
  )
}

function ModalPrecios({ data, onClose, onGuardado }: { data: PriceCampaignList; onClose: () => void; onGuardado: () => void }) {
  const claves = Object.keys(data.plans) as PlanPriceKey[]
  const [valores, setValores] = useState<Record<PlanPriceKey, string>>(
    () => Object.fromEntries(claves.map((k) => [k, String(data.plans[k].amount)])) as Record<PlanPriceKey, string>,
  )
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const num = (k: PlanPriceKey) => Number(valores[k])
  const cambiados = claves.filter((k) => valores[k].trim() !== '' && num(k) !== data.plans[k].amount)
  // Lo que Órbita recibe después de la comisión de Mercado Pago sobre
  // Suscripciones (7,61% efectivo, ver subscriptions.service.ts).
  const limpio = (n: number) => money(Math.round(n * 0.9239))
  // El prorrateo de un período largo, para ver de un vistazo si quedó más
  // barato que el mensual (si no, el backend lo rechaza).
  const pista = (k: PlanPriceKey) => {
    const n = num(k)
    if (!valores[k].trim() || !Number.isFinite(n) || n <= 0) return 'Escribí un monto.'
    const m = data.plans[k].months
    return m > 1 ? `${money(Math.round(n / m))} por mes · recibís ${limpio(n)}` : `Recibís ${limpio(n)}`
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (claves.some((k) => !valores[k].trim() || !Number.isFinite(num(k)) || num(k) <= 0)) { setError('Completá los seis precios.'); return }
    setGuardando(true)
    try {
      await platformApi.updatePlanPrices(Object.fromEntries(claves.map((k) => [k, num(k)])) as PlanPricesInput)
      onGuardado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los precios.')
    } finally {
      setGuardando(false)
    }
  }

  const campo = (k: PlanPriceKey, label: string) => (
    <Field key={k} label={label} hint={pista(k)}>
      <input type="number" min={1} value={valores[k]} onChange={(e) => setValores((v) => ({ ...v, [k]: e.target.value }))} className="ds-field" style={{ ...inputStyle, width: '100%' }} />
    </Field>
  )

  return (
    <ModalShell title="Precios de lista" onClose={onClose} cerrarAlClickAfuera={false}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.5 }}>
          Es lo que se cobra por período, con la comisión de Mercado Pago adentro. El cambio rige para las altas
          y las activaciones de plan desde ahora, y se ve en la landing, el alta y el panel.
          <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}> A quien ya tiene su débito autorizado no se le modifica.</strong>
        </p>

        {PERIODOS.map((p) => (
          <div key={p.nombre} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
            {campo(p.base, `${p.nombre} · Base`)}
            {campo(p.avanzado, `${p.nombre} · con Avanzado`)}
          </div>
        ))}

        {cambiados.length > 0 && (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--color-body)' }}>
            {cambiados.map((k) => {
              const p = PERIODOS.find((x) => x.base === k || x.avanzado === k)!
              return (
                <li key={k}>
                  {p.nombre}{p.avanzado === k ? ' con Avanzado' : ' Base'}: <span style={{ ...mono, color: 'var(--color-muted)', textDecoration: 'line-through' }}>{money(data.plans[k].amount)}</span>{' '}
                  <span style={{ ...mono, fontWeight: 700 }}>{money(num(k))}</span>
                </li>
              )
            })}
          </ul>
        )}

        {error && <p role="alert" style={{ margin: 0, fontSize: 12.5, color: 'var(--color-error)' }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={guardando || cambiados.length === 0} className="ds-hover" style={{ ...btnPrimary, ...(guardando || cambiados.length === 0 ? { opacity: 0.5, cursor: 'default' } : {}) }}>
            {guardando ? 'Guardando…' : 'Guardar precios'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

// ─── Precios de Turnos ───────────────────────────────────────────────────────
// Una fila por grupo de rubros y una columna por plan, igual que la tabla de
// arriba: se lee como la ve un dueño ("una barbería con equipo paga X"). Abajo
// de cada grupo, qué rubros entran, para no tener que adivinarlo.

const RUBROS_DEL_GRUPO = Object.fromEntries(
  GRUPOS_TURNOS.map((g) => [g, RUBROS_TURNOS.filter((r) => grupoDeFamilia(r.familia) === g).map((r) => r.label)]),
) as Record<GrupoTurnos, string[]>

/** Los planes donde el Avanzado se paga aparte: en Centro ya viene. */
const CON_AVANZADO_APARTE = ['independiente', 'equipo'] as const
type PlanConAvanzado = (typeof CON_AVANZADO_APARTE)[number]

/** Una API anterior manda un solo precio del Avanzado, o ninguno. */
const avanzadoDe = (data: PriceCampaignList): Record<PlanConAvanzado, number> => ({
  independiente: data.turnos.avanzadoIndependiente ?? data.turnos.avanzado ?? PRECIOS_TURNOS_POR_DEFECTO.avanzadoIndependiente,
  equipo: data.turnos.avanzado ?? PRECIOS_TURNOS_POR_DEFECTO.avanzado,
})

const cabezaPlan = (p: PlanTurnos) => `${NOMBRE_PLAN[p]} · ${AGENDAS_POR_PLAN[p] === 1 ? '1 agenda' : `hasta ${AGENDAS_POR_PLAN[p]}`}`

function NombreGrupo({ g }: { g: GrupoTurnos }) {
  const rubros = RUBROS_DEL_GRUPO[g]
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{NOMBRE_GRUPO[g]}</span>
      <span style={{ ...tenue, fontSize: 11.5 }}>{rubros.slice(0, 4).join(', ')}{rubros.length > 4 ? ` y ${rubros.length - 4} más` : ''}</span>
    </span>
  )
}

function PreciosTurnosCard({ data, onEditar }: { data: PriceCampaignList; onEditar: () => void }) {
  return (
    <Card
      title="Precios de Turnos"
      subtitle={data.turnosUpdatedAt ? `Por mes. Última edición: ${date(data.turnosUpdatedAt)}` : 'Por mes. Son los precios originales: nunca se editaron.'}
      action={<button onClick={onEditar} className="ds-hover" style={btnGhostSm}>Editar precios</button>}
      noPad
    >
      <Table
        head={['Tipo de negocio', ...PLANES_TURNOS.map(cabezaPlan)]}
        alignRight={[1, 2, 3]}
        rows={GRUPOS_TURNOS.map((g) => ({
          key: g,
          cells: [<NombreGrupo key="g" g={g} />, ...PLANES_TURNOS.map((p) => <span key={p} style={mono}>{money(data.turnos[g][p])}</span>)],
        }))}
      />
      <p style={{ margin: 0, padding: '12px 18px', borderTop: '1px solid var(--color-border)', fontSize: 13, color: 'var(--color-body)' }}>
        <b style={{ color: 'var(--color-text)' }}>Avanzado</b>, en cualquier rubro: <span style={mono}>+ {money(avanzadoDe(data).independiente)}</span> en Independiente y <span style={mono}>+ {money(avanzadoDe(data).equipo)}</span> en Equipo. Centro ya lo incluye.
      </p>
    </Card>
  )
}

function ModalPreciosTurnos({ data, onClose, onGuardado }: { data: PriceCampaignList; onClose: () => void; onGuardado: () => void }) {
  const [valores, setValores] = useState<Record<GrupoTurnos, Record<PlanTurnos, string>>>(() =>
    Object.fromEntries(GRUPOS_TURNOS.map((g) => [g, Object.fromEntries(PLANES_TURNOS.map((p) => [p, String(data.turnos[g][p])]))])) as Record<GrupoTurnos, Record<PlanTurnos, string>>,
  )
  const antesAvanzado = avanzadoDe(data)
  const [avanzado, setAvanzado] = useState<Record<PlanConAvanzado, string>>({ independiente: String(antesAvanzado.independiente), equipo: String(antesAvanzado.equipo) })
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const avanzadoValido = CON_AVANZADO_APARTE.every((p) => avanzado[p].trim() !== '' && Number(avanzado[p]) > 0)
  const cambiosAvanzado = CON_AVANZADO_APARTE.filter((p) => Number(avanzado[p]) > 0 && Number(avanzado[p]) !== antesAvanzado[p])
  const hayCambios = cambiosAvanzado.length > 0
  const num = (g: GrupoTurnos, p: PlanTurnos) => Number(valores[g][p])
  const valido = (g: GrupoTurnos, p: PlanTurnos) => valores[g][p].trim() !== '' && Number.isFinite(num(g, p)) && num(g, p) > 0
  const cambiados = GRUPOS_TURNOS.flatMap((g) => PLANES_TURNOS.filter((p) => valido(g, p) && num(g, p) !== data.turnos[g][p]).map((p) => ({ g, p })))

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (GRUPOS_TURNOS.some((g) => PLANES_TURNOS.some((p) => !valido(g, p)))) { setError('Completá los nueve precios.'); return }
    if (!avanzadoValido) { setError('Completá los dos precios del Avanzado.'); return }
    setGuardando(true)
    try {
      const nuevos = {
        ...Object.fromEntries(GRUPOS_TURNOS.map((g) => [g, Object.fromEntries(PLANES_TURNOS.map((p) => [p, num(g, p)]))])),
        avanzado: Number(avanzado.equipo),
        avanzadoIndependiente: Number(avanzado.independiente),
      } as PreciosTurnos
      await platformApi.updateTurnosPlanPrices(nuevos)
      onGuardado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los precios.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <ModalShell title="Precios de Turnos" onClose={onClose} cerrarAlClickAfuera={false}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.5 }}>
          Lo que paga por mes un negocio de Turnos, según su tipo y su tamaño. Cada plan tiene que costar más que el
          anterior, y Equipo con Avanzado, menos que Centro. El cambio vale para quien active o cambie su plan desde ahora.
        </p>

        {GRUPOS_TURNOS.map((g) => (
          <fieldset key={g} style={{ border: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <legend style={{ padding: 0, marginBottom: 8 }}><NombreGrupo g={g} /></legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              {PLANES_TURNOS.map((p) => (
                <Field key={p} label={cabezaPlan(p)}>
                  <input
                    type="number" min={1} value={valores[g][p]}
                    aria-label={`${NOMBRE_GRUPO[g]}, ${NOMBRE_PLAN[p]}`}
                    onChange={(e) => setValores((v) => ({ ...v, [g]: { ...v[g], [p]: e.target.value } }))}
                    className="ds-field" style={{ ...inputStyle, width: '100%' }}
                  />
                </Field>
              ))}
            </div>
          </fieldset>
        ))}

        <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ padding: 0, marginBottom: 8 }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>Avanzado</span>
              <span style={{ ...tenue, fontSize: 11.5 }}>Lo que se suma al plan, en cualquier rubro. En Centro ya viene.</span>
            </span>
          </legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
            {CON_AVANZADO_APARTE.map((p) => (
              <Field key={p} label={`En ${NOMBRE_PLAN[p]}`}>
                <input
                  type="number" min={1} value={avanzado[p]} aria-label={`Avanzado de Turnos en ${NOMBRE_PLAN[p]}`}
                  onChange={(e) => setAvanzado((v) => ({ ...v, [p]: e.target.value }))}
                  className="ds-field" style={{ ...inputStyle, width: '100%' }}
                />
              </Field>
            ))}
          </div>
        </fieldset>

        {(cambiados.length > 0 || hayCambios) && (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--color-body)' }}>
            {cambiados.map(({ g, p }) => (
              <li key={`${g}.${p}`}>
                {NOMBRE_GRUPO[g]} · {NOMBRE_PLAN[p]}: <span style={{ ...mono, color: 'var(--color-muted)', textDecoration: 'line-through' }}>{money(data.turnos[g][p])}</span>{' '}
                <span style={{ ...mono, fontWeight: 700 }}>{money(num(g, p))}</span>
              </li>
            ))}
            {cambiosAvanzado.map((p) => (
              <li key={`avanzado.${p}`}>
                Avanzado en {NOMBRE_PLAN[p]}: <span style={{ ...mono, color: 'var(--color-muted)', textDecoration: 'line-through' }}>{money(antesAvanzado[p])}</span>{' '}
                <span style={{ ...mono, fontWeight: 700 }}>{money(Number(avanzado[p]))}</span>
              </li>
            ))}
          </ul>
        )}

        {error && <p role="alert" style={{ margin: 0, fontSize: 12.5, color: 'var(--color-error)' }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={guardando || (cambiados.length === 0 && !hayCambios)} className="ds-hover" style={{ ...btnPrimary, ...(guardando || (cambiados.length === 0 && !hayCambios) ? { opacity: 0.5, cursor: 'default' } : {}) }}>
            {guardando ? 'Guardando…' : 'Guardar precios'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

// ─── Campañas ────────────────────────────────────────────────────────────────

// Las fechas se cargan como día (sin hora) y valen en hora de Argentina: la
// campaña arranca al empezar ese día y termina cuando ese día se acaba.
const aDia = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 10) : '')
const desdeDia = (dia: string, fin: boolean) => (dia ? `${dia}T${fin ? '23:59:59' : '00:00:00'}-03:00` : null)

function ModalCampania({ campania, lista, onClose, onGuardada }: {
  campania: PriceCampaignRow | null
  lista: Lista
  onClose: () => void
  onGuardada: (nombre: string) => void
}) {
  const [name, setName] = useState(campania?.name ?? '')
  const [publica, setPublica] = useState(campania ? campania.isPublic : true)
  const [code, setCode] = useState(campania?.code ?? '')
  const [priceBase, setPriceBase] = useState(String(campania?.priceBase ?? 10000))
  const [priceAdvanced, setPriceAdvanced] = useState(String(campania?.priceAdvanced ?? 10000))
  const [months, setMonths] = useState(String(campania?.months ?? 3))
  const [sinCupo, setSinCupo] = useState(campania ? campania.maxSlots === null : false)
  const [maxSlots, setMaxSlots] = useState(String(campania?.maxSlots ?? 30))
  const [showCounter, setShowCounter] = useState(campania?.showCounter ?? true)
  const [startsAt, setStartsAt] = useState(aDia(campania?.startsAt ?? null))
  const [endsAt, setEndsAt] = useState(aDia(campania?.endsAt ?? null))
  const [isActive, setIsActive] = useState(campania?.isActive ?? false)
  const [note, setNote] = useState(campania?.note ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Lo mismo que valida el backend, avisado mientras se escribe.
  // "39% menos", para ver el tamaño del descuento sin hacer la cuenta.
  const rebaja = (valor: string, deLista: number) => {
    const n = Number(valor)
    return Number.isFinite(n) && n > 0 && n < deLista ? ` · ${Math.round((1 - n / deLista) * 100)}% menos` : ''
  }
  const errorPrecio = (valor: string, deLista: number, plan: string): string => {
    const n = Number(valor)
    if (!valor.trim() || !Number.isFinite(n)) return 'Escribí un precio.'
    if (n < lista.minAmount) return `Mercado Pago no cobra menos de ${money(lista.minAmount)}.`
    if (n >= deLista) return `Tiene que ser menor al precio de lista de ${plan} (${money(deLista)}).`
    return ''
  }
  const errBase = errorPrecio(priceBase, lista.base, 'Base')
  const errAvanzado = errorPrecio(priceAdvanced, lista.avanzado, 'Base + Avanzado')

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const m = Number(months)
    const cupo = Number(maxSlots)
    if (name.trim().length < 3) { setError('Ponele un nombre a la campaña.'); return }
    if (!campania && !publica && code.trim().length < 3) { setError('El código tiene que tener al menos 3 caracteres.'); return }
    if (errBase || errAvanzado) { setError(errBase || errAvanzado); return }
    if (!Number.isInteger(m) || m < 1 || m > 12) { setError('Los meses tienen que ser un número entre 1 y 12.'); return }
    if (!sinCupo && (!Number.isInteger(cupo) || cupo < 1)) { setError('El cupo tiene que ser un número mayor a cero, o marcá "Sin cupo".'); return }
    if (startsAt && endsAt && endsAt < startsAt) { setError('La fecha de fin no puede ser anterior a la de inicio.'); return }

    const input: PriceCampaignInput = {
      name: name.trim(),
      priceBase: Number(priceBase),
      priceAdvanced: Number(priceAdvanced),
      months: m,
      maxSlots: sinCupo ? null : cupo,
      showCounter,
      startsAt: desdeDia(startsAt, false),
      endsAt: desdeDia(endsAt, true),
      isActive,
      note: note.trim() || null,
    }
    setGuardando(true)
    try {
      if (campania) await platformApi.updatePriceCampaign(campania.id, input)
      else await platformApi.createPriceCampaign({ ...input, code: publica ? null : code.trim() })
      onGuardada(input.name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la campaña.')
    } finally {
      setGuardando(false)
    }
  }

  const radio: React.CSSProperties = { display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, fontWeight: 400, color: 'var(--color-body)', cursor: 'pointer', lineHeight: 1.45 }
  const check: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 400, color: 'var(--color-body)', cursor: 'pointer' }

  return (
    <ModalShell title={campania ? campania.name : 'Nueva campaña'} onClose={onClose} cerrarAlClickAfuera={false}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Nombre" hint="Para el equipo. No se muestra en la landing.">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ej: Primeros 30 comercios" className="ds-field" style={inputStyle} />
        </Field>

        {campania ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--color-body)' }}>
            {campania.isPublic
              ? 'Campaña pública: se aplica sola a quien se registra.'
              : <>Campaña con código <strong style={{ ...mono, letterSpacing: '0.03em' }}>{campania.code}</strong>: entra quien lo escribe en el alta.</>}
          </p>
        ) : (
          <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
            <legend style={{ padding: 0, marginBottom: 8, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>A quién le llega</legend>
            <label style={radio}>
              <input type="radio" name="tipo" checked={publica} onChange={() => setPublica(true)} style={{ marginTop: 3 }} />
              <span><strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>A todos los que se registren.</strong> Sin código: la landing tacha el precio de lista y, si hay cupo, muestra los lugares que quedan.</span>
            </label>
            <label style={radio}>
              <input type="radio" name="tipo" checked={!publica} onChange={() => setPublica(false)} style={{ marginTop: 3 }} />
              <span><strong style={{ color: 'var(--color-text)', fontWeight: 600 }}>Solo a quien tenga un código.</strong> Una cortesía: no se anuncia en ningún lado.</span>
            </label>
            {!publica && (
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                maxLength={32}
                placeholder="Código, ej: AMIGOS"
                aria-label="Código de la campaña"
                className="ds-field"
                style={{ ...inputStyle, fontFamily: '"Geist Mono", monospace', letterSpacing: '0.05em' }}
              />
            )}
          </fieldset>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
          <Field label="Base, por mes" hint={errBase || `De lista: ${money(lista.base)}${rebaja(priceBase, lista.base)}`}>
            <input type="number" min={1} value={priceBase} onChange={(e) => setPriceBase(e.target.value)} className="ds-field" style={{ ...inputStyle, width: '100%', ...(errBase ? { borderColor: 'var(--color-error)' } : {}) }} />
          </Field>
          <Field label="Con Avanzado, por mes" hint={errAvanzado || `De lista: ${money(lista.avanzado)}${rebaja(priceAdvanced, lista.avanzado)}`}>
            <input type="number" min={1} value={priceAdvanced} onChange={(e) => setPriceAdvanced(e.target.value)} className="ds-field" style={{ ...inputStyle, width: '100%', ...(errAvanzado ? { borderColor: 'var(--color-error)' } : {}) }} />
          </Field>
        </div>

        <Field label="Cuántos meses dura" hint="Contando el mes que se paga al registrarse. Después pasan al precio de lista.">
          <input type="number" min={1} max={12} value={months} onChange={(e) => setMonths(e.target.value)} className="ds-field" style={{ ...inputStyle, width: 110 }} />
        </Field>

        <Field label="Cupo de comercios" hint="Sin cupo es un descuento global: vale para todos los que se registren mientras esté prendida, hasta que la apagues o llegue la fecha de fin.">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <input type="number" min={1} value={maxSlots} disabled={sinCupo} onChange={(e) => setMaxSlots(e.target.value)} className="ds-field" style={{ ...inputStyle, width: 110, opacity: sinCupo ? 0.5 : 1 }} />
            <label style={check}>
              <input type="checkbox" checked={sinCupo} onChange={(e) => setSinCupo(e.target.checked)} />
              Sin cupo
            </label>
            {campania && <span style={{ fontSize: 12.5, fontWeight: 400, color: 'var(--color-muted)' }}>Ya entraron {campania.usedSlots}</span>}
          </div>
        </Field>

        {/* El contador es de las campañas públicas con cupo: en una con código
            no hay dónde mostrarlo, y sin cupo no hay nada que contar. */}
        {(campania ? campania.isPublic : publica) && !sinCupo && (
          <div style={{ marginTop: -4 }}>
            <label style={check}>
              <input type="checkbox" role="switch" checked={showCounter} onChange={(e) => setShowCounter(e.target.checked)} />
              Mostrar el contador de lugares
            </label>
            <p style={{ margin: '6px 0 0', fontSize: 11.5, color: 'var(--color-muted)', lineHeight: 1.45 }}>
              {showCounter
                ? 'En la sección de precios de la landing y en el último paso del alta se ve "Quedan X de N lugares", con una barra que se va llenando.'
                : 'No se muestra cuántos quedan. El cupo sigue rigiendo igual: al llenarse, la campaña deja de aplicarse.'}
            </p>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }}>
          <Field label="Desde (opcional)">
            <input type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="ds-field" style={{ ...inputStyle, width: '100%' }} />
          </Field>
          <Field label="Hasta (opcional)">
            <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="ds-field" style={{ ...inputStyle, width: '100%' }} />
          </Field>
        </div>

        <Field label="Para qué es (opcional)" hint="Queda a la vista del equipo.">
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="ds-field" style={inputStyle} />
        </Field>

        <div>
          <label style={{ ...check, fontWeight: 600, color: 'var(--color-text)' }}>
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Prendida
          </label>
          <p style={{ margin: '6px 0 0', fontSize: 11.5, color: 'var(--color-muted)', lineHeight: 1.45 }}>
            {(campania ? campania.isPublic : publica)
              ? 'Al prenderla, la landing y el alta muestran y cobran este precio a todo el que entra. Apagarla no le cambia nada a los que ya se registraron.'
              : 'Al prenderla, el código empieza a funcionar. Apagarla no le cambia nada a los que ya lo usaron.'}
          </p>
        </div>

        {campania && campania.businesses.length > 0 && (
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', marginBottom: 8 }}>Quiénes entraron</div>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {campania.businesses.map((b) => (
                <li key={b.businessId} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12.5, color: 'var(--color-body)' }}>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span>
                  <span style={{ flexShrink: 0, color: 'var(--color-muted)' }}>
                    {date(b.createdAt)} · {b.frozenChargesLeft > 0 ? `le quedan ${b.frozenChargesLeft} cobro${b.frozenChargesLeft === 1 ? '' : 's'} congelado${b.frozenChargesLeft === 1 ? '' : 's'}` : 'ya paga lista'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {error && <p role="alert" style={{ margin: 0, fontSize: 12.5, color: 'var(--color-error)' }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={guardando} className="ds-hover" style={{ ...btnPrimary, ...(guardando ? { opacity: 0.6, cursor: 'default' } : {}) }}>
            {guardando ? 'Guardando…' : campania ? 'Guardar cambios' : 'Crear campaña'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}
