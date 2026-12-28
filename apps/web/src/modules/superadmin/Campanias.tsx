import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import {
  platformApi, type PriceCampaignRow, type PriceCampaignEstado, type PriceCampaignInput, type PriceCampaignList,
  type PlanPriceKey, type PlanPricesInput,
} from '@/lib/platform/api'
import { Toast, type ToastVariant } from '@/design-system/components/Toast'
import {
  useFetch, Card, Table, Chip, Loader, ErrorBox, Empty, PageHeader, Renglon,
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
  VENCIDA: 'gray',
  AGOTADA: 'gray',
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

/** Las que ya no reciben a nadie quedan quietas en la lista. */
const quieta = (c: PriceCampaignRow) => (c.estado === 'ACTIVA' || c.estado === 'PROGRAMADA' ? undefined : '')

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
    <div className="sa-pantalla co-aire">
      <PageHeader
        title="Precios y campañas"
        accion="flota"
        action={
          <button onClick={() => setAbierta('nueva')} className="ds-hover" style={btnPrimary}>
            <Plus size={16} strokeWidth={2} /> Nueva campaña
          </button>
        }
      />

      {data && (
        <div className="co-listas">
          <PreciosDeLista data={data} onEditar={() => setEditandoPrecios(true)} />
          <PreciosTurnosCard data={data} onEditar={() => setEditandoTurnos(true)} />
        </div>
      )}

      {error ? (
        <ErrorBox msg="No se pudieron cargar los precios y las campañas." />
      ) : !data ? (
        <Loader />
      ) : campanias.length === 0 ? (
        <Card>
          <Empty text={`Todavía no hay ninguna campaña: hoy todas las altas pagan el precio de lista (${money(data.list.base)} Base, ${money(data.list.avanzado)} con Avanzado).`} />
        </Card>
      ) : (
        <div className="co-lista co-campanias">
          <Card
            title="Campañas"
            subtitle="Rebajan el precio por unos meses. Una pública se aplica sola y se muestra en la landing; una con código es una cortesía que no se ve en ningún lado."
            noPad
          >
            <Table
              head={['Campaña', 'Tipo', 'Base', 'Con Avanzado', 'Meses', 'Lugares', 'Estado', 'Hasta']}
              alignRight={[2, 3, 4, 5]}
              rows={campanias.map((c) => ({
                key: c.id,
                onClick: () => setAbierta(c.id),
                movil: {
                  titulo: c.estado === 'ACTIVA' ? c.name : <span className="sa-varios" data-quieto={quieta(c)}>{c.name}<Chip text={LABEL_ESTADO[c.estado]} tone={TONO_ESTADO[c.estado]} dot /></span>,
                  detalle: [
                    `${money(c.priceBase)}, o ${money(c.priceAdvanced)} con Avanzado`,
                    `Por ${c.months} ${c.months === 1 ? 'mes' : 'meses'} · ${c.maxSlots === null ? `${c.usedSlots} entraron, sin cupo` : `${c.usedSlots} de ${c.maxSlots} lugares`}`,
                    `${c.isPublic ? 'Pública' : `Código ${c.code}`} · ${c.endsAt ? `hasta el ${date(c.endsAt)}` : 'sin fecha de fin'}`,
                  ],
                },
                cells: [
                  <b key="n" className="sa-fuerte" style={{ fontWeight: 600 }} data-quieto={quieta(c)}>{c.name}</b>,
                  c.isPublic
                    ? 'Pública'
                    : <span key="t">Código <b className="sa-fuerte" style={{ fontWeight: 600 }}>{c.code}</b></span>,
                  <span key="b" className="sa-monto">{money(c.priceBase)}</span>,
                  <span key="a" className="sa-monto">{money(c.priceAdvanced)}</span>,
                  <span key="m" className="sa-numero">{c.months}</span>,
                  <span key="l" className="sa-numero" style={{ whiteSpace: 'nowrap' }}>
                    {c.usedSlots}
                    <span className="sa-apagado">{c.maxSlots === null ? ' / sin cupo' : ` / ${c.maxSlots}`}</span>
                  </span>,
                  <Chip key="e" text={LABEL_ESTADO[c.estado]} tone={TONO_ESTADO[c.estado]} dot />,
                  c.endsAt ? date(c.endsAt) : <span key="h" className="sa-apagado">Sin fecha</span>,
                ],
              }))}
            />
          </Card>
        </div>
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
        <div className="sa-flotante">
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
    <td>
      <b>{money(data.plans[k].amount)}</b>
      {data.plans[k].months > 1 && <small>{money(porMes(k))} por mes</small>}
    </td>
  )
  return (
    <Card
      title="Precios de lista"
      subtitle={data.plansUpdatedAt ? `Última edición: ${date(data.plansUpdatedAt)}` : 'Son los precios originales: nunca se editaron.'}
      action={<button onClick={onEditar} className="ds-hover" style={btnGhostSm}>Editar precios</button>}
      noPad
    >
      <table className="co-precios">
        <thead>
          <tr><th scope="col"><span className="sa-oculto">Período</span></th><th scope="col"><b>Base</b></th><th scope="col"><b>Base + Avanzado</b></th></tr>
        </thead>
        <tbody>
          {PERIODOS.map((p) => <tr key={p.nombre}><th scope="row">{p.nombre}</th>{celda(p.base)}{celda(p.avanzado)}</tr>)}
        </tbody>
      </table>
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
    return m > 1 ? `${money(Math.round(n / m))} por mes, recibís ${limpio(n)}` : `Recibís ${limpio(n)}`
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

  const campo = (k: PlanPriceKey, nombre: string) => (
    <div className="co-editar-campo">
      <input type="number" min={1} value={valores[k]} aria-label={nombre} aria-describedby={`pista-${k}`} onChange={(e) => setValores((v) => ({ ...v, [k]: e.target.value }))} className="ds-field" style={inputStyle} />
      <small id={`pista-${k}`}>{pista(k)}</small>
    </div>
  )

  return (
    <ModalShell title="Precios de lista" onClose={onClose} cerrarAlClickAfuera={false} ancho={600}>
      <form onSubmit={guardar} className="sa-formulario">
        <p className="sa-nota">
          Es lo que se cobra por período, con la comisión de Mercado Pago adentro. El cambio rige para las altas
          y las activaciones de plan desde ahora, y se ve en la landing, el alta y el panel.
          <strong style={{ color: 'var(--color-text)', fontWeight: 600 }}> A quien ya tiene su débito autorizado no se le modifica.</strong>
        </p>

        <div className="co-editar" style={{ '--cols': 2 } as React.CSSProperties}>
          <div className="co-editar-cab" aria-hidden="true"><span /><span><b>Base</b></span><span><b>Base + Avanzado</b></span></div>
          {PERIODOS.map((p) => (
            <fieldset key={p.nombre}>
              <legend className="co-editar-nombre">{p.nombre}</legend>
              {campo(p.base, `${p.nombre}, Base`)}
              {campo(p.avanzado, `${p.nombre}, Base + Avanzado`)}
            </fieldset>
          ))}
        </div>

        {cambiados.length > 0 && (
          <ul className="sa-cambios">
            {cambiados.map((k) => {
              const p = PERIODOS.find((x) => x.base === k || x.avanzado === k)!
              return (
                <li key={k}>
                  {p.nombre}{p.avanzado === k ? ' con Avanzado' : ' Base'}: <s>{money(data.plans[k].amount)}</s>{' '}
                  <b>{money(num(k))}</b>
                </li>
              )
            })}
          </ul>
        )}

        <div className="co-firme">
          {error && <p role="alert" className="sa-error">{error}</p>}
          <div className="sa-acciones">
            <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button type="submit" disabled={guardando || cambiados.length === 0} className="ds-hover" style={{ ...btnPrimary, ...(guardando || cambiados.length === 0 ? { opacity: 0.5, cursor: 'default' } : {}) }}>
              {guardando ? 'Guardando…' : 'Guardar precios'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  )
}

// ─── Precios de Turnos ───────────────────────────────────────────────────────
// Una fila por grupo de rubros y una columna por plan, igual que la tabla de
// lista: se lee como la ve un dueño ("una barbería con equipo paga X"). Abajo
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

const agendasDe = (p: PlanTurnos) => (AGENDAS_POR_PLAN[p] === 1 ? '1 agenda' : `hasta ${AGENDAS_POR_PLAN[p]}`)
const rubrosDe = (g: GrupoTurnos) => {
  const rubros = RUBROS_DEL_GRUPO[g]
  return rubros.slice(0, 4).join(', ') + (rubros.length > 4 ? ` y ${rubros.length - 4} más` : '')
}

function PreciosTurnosCard({ data, onEditar }: { data: PriceCampaignList; onEditar: () => void }) {
  return (
    <Card
      title="Precios de Turnos"
      subtitle={data.turnosUpdatedAt ? `Por mes. Última edición: ${date(data.turnosUpdatedAt)}` : 'Por mes. Son los precios originales: nunca se editaron.'}
      action={<button onClick={onEditar} className="ds-hover" style={btnGhostSm}>Editar precios</button>}
      noPad
    >
      <table className="co-precios" data-grupos="">
        <thead>
          <tr>
            <th scope="col"><span className="sa-oculto">Tipo de negocio</span></th>
            {PLANES_TURNOS.map((p) => <th key={p} scope="col"><b>{NOMBRE_PLAN[p]}</b>{agendasDe(p)}</th>)}
          </tr>
        </thead>
        <tbody>
          {GRUPOS_TURNOS.map((g) => (
            <tr key={g}>
              <th scope="row">{NOMBRE_GRUPO[g]}<small>{rubrosDe(g)}</small></th>
              {PLANES_TURNOS.map((p) => <td key={p}><b>{money(data.turnos[g][p])}</b></td>)}
            </tr>
          ))}
          <tr data-suma="">
            <th scope="row">Avanzado<small>Se suma al plan, en cualquier rubro</small></th>
            <td><b>+ {money(avanzadoDe(data).independiente)}</b></td>
            <td><b>+ {money(avanzadoDe(data).equipo)}</b></td>
            <td><small>Ya incluido</small></td>
          </tr>
        </tbody>
      </table>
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
    <ModalShell title="Precios de Turnos" onClose={onClose} cerrarAlClickAfuera={false} ancho={680}>
      <form onSubmit={guardar} className="sa-formulario">
        <p className="sa-nota">
          Lo que paga por mes un negocio de Turnos, según su tipo y su tamaño. Cada plan tiene que costar más que el
          anterior, y Equipo con Avanzado, menos que Centro. El cambio vale para quien active o cambie su plan desde ahora.
        </p>

        <div className="co-editar" data-grupos="" style={{ '--cols': PLANES_TURNOS.length } as React.CSSProperties}>
          <div className="co-editar-cab" aria-hidden="true"><span />{PLANES_TURNOS.map((p) => <span key={p}><b>{NOMBRE_PLAN[p]}</b>{agendasDe(p)}</span>)}</div>
          {GRUPOS_TURNOS.map((g) => (
            <fieldset key={g}>
              <legend className="co-editar-nombre">{NOMBRE_GRUPO[g]}<small>{rubrosDe(g)}</small></legend>
              {PLANES_TURNOS.map((p) => (
                <div key={p} className="co-editar-campo">
                  <input
                    type="number" min={1} value={valores[g][p]}
                    aria-label={`${NOMBRE_GRUPO[g]}, ${NOMBRE_PLAN[p]}`}
                    onChange={(e) => setValores((v) => ({ ...v, [g]: { ...v[g], [p]: e.target.value } }))}
                    className="ds-field" style={inputStyle}
                  />
                </div>
              ))}
            </fieldset>
          ))}
          <fieldset>
            <legend className="co-editar-nombre">Avanzado<small>Lo que se suma al plan, en cualquier rubro</small></legend>
            {CON_AVANZADO_APARTE.map((p) => (
              <div key={p} className="co-editar-campo">
                <input
                  type="number" min={1} value={avanzado[p]} aria-label={`Avanzado de Turnos en ${NOMBRE_PLAN[p]}`}
                  onChange={(e) => setAvanzado((v) => ({ ...v, [p]: e.target.value }))}
                  className="ds-field" style={inputStyle}
                />
              </div>
            ))}
            <span className="co-editar-fijo">Ya incluido</span>
          </fieldset>
        </div>

        {(cambiados.length > 0 || hayCambios) && (
          <ul className="sa-cambios">
            {cambiados.map(({ g, p }) => (
              <li key={`${g}.${p}`}>
                {NOMBRE_GRUPO[g]} · {NOMBRE_PLAN[p]}: <s>{money(data.turnos[g][p])}</s>{' '}
                <b>{money(num(g, p))}</b>
              </li>
            ))}
            {cambiosAvanzado.map((p) => (
              <li key={`avanzado.${p}`}>
                Avanzado en {NOMBRE_PLAN[p]}: <s>{money(antesAvanzado[p])}</s>{' '}
                <b>{money(Number(avanzado[p]))}</b>
              </li>
            ))}
          </ul>
        )}

        <div className="co-firme">
          {error && <p role="alert" className="sa-error">{error}</p>}
          <div className="sa-acciones">
            <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button type="submit" disabled={guardando || (cambiados.length === 0 && !hayCambios)} className="ds-hover" style={{ ...btnPrimary, ...(guardando || (cambiados.length === 0 && !hayCambios) ? { opacity: 0.5, cursor: 'default' } : {}) }}>
              {guardando ? 'Guardando…' : 'Guardar precios'}
            </button>
          </div>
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
    return Number.isFinite(n) && n > 0 && n < deLista ? ` (${Math.round((1 - n / deLista) * 100)}%\u00a0menos)` : ''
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

  return (
    <ModalShell title={campania ? campania.name : 'Nueva campaña'} onClose={onClose} cerrarAlClickAfuera={false} ancho={520}>
      <form onSubmit={guardar} className="sa-formulario">
        <Field label="Nombre" hint="Para el equipo. No se muestra en la landing.">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ej: Primeros 30 comercios" className="ds-field" style={inputStyle} />
        </Field>

        {campania ? (
          <p className="sa-parrafo">
            {campania.isPublic
              ? 'Campaña pública: se aplica sola a quien se registra.'
              : <>Campaña con código <strong className="sa-fuerte" style={{ fontWeight: 600 }}>{campania.code}</strong>: entra quien lo escribe en el alta.</>}
          </p>
        ) : (
          <fieldset className="sa-grupo-campos" style={{ gap: 4 }}>
            <legend><b className="sa-subtitulo">A quién le llega</b></legend>
            <label className="sa-tilde">
              <input type="radio" name="tipo" checked={publica} onChange={() => setPublica(true)} />
              <span><strong className="sa-fuerte" style={{ fontWeight: 600 }}>A todos los que se registren.</strong> Sin código: la landing tacha el precio de lista y, si hay cupo, muestra los lugares que quedan.</span>
            </label>
            <label className="sa-tilde">
              <input type="radio" name="tipo" checked={!publica} onChange={() => setPublica(false)} />
              <span><strong className="sa-fuerte" style={{ fontWeight: 600 }}>Solo a quien tenga un código.</strong> Una cortesía: no se anuncia en ningún lado.</span>
            </label>
            {!publica && (
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                maxLength={32}
                placeholder="Código, ej: AMIGOS"
                aria-label="Código de la campaña"
                className="ds-field"
                style={{ ...inputStyle, letterSpacing: '0.05em' }}
              />
            )}
          </fieldset>
        )}

        <div className="sa-campos">
          <div className={errBase ? 'co-mal' : undefined}>
            <Field label="Base, por mes" hint={errBase || `De lista: ${money(lista.base)}${rebaja(priceBase, lista.base)}`}>
              <input type="number" min={1} value={priceBase} onChange={(e) => setPriceBase(e.target.value)} aria-invalid={!!errBase} className="ds-field" style={{ ...inputStyle, width: '100%', ...(errBase ? { borderColor: 'var(--color-error)' } : {}) }} />
            </Field>
          </div>
          <div className={errAvanzado ? 'co-mal' : undefined}>
            <Field label="Con Avanzado, por mes" hint={errAvanzado || `De lista: ${money(lista.avanzado)}${rebaja(priceAdvanced, lista.avanzado)}`}>
              <input type="number" min={1} value={priceAdvanced} onChange={(e) => setPriceAdvanced(e.target.value)} aria-invalid={!!errAvanzado} className="ds-field" style={{ ...inputStyle, width: '100%', ...(errAvanzado ? { borderColor: 'var(--color-error)' } : {}) }} />
            </Field>
          </div>
        </div>

        <Field label="Cuántos meses dura" hint="Contando el mes que se paga al registrarse. Después pasan al precio de lista.">
          <input type="number" min={1} max={12} value={months} onChange={(e) => setMonths(e.target.value)} className="ds-field" style={{ ...inputStyle, width: 120 }} />
        </Field>

        <Field label="Cupo de comercios" hint="Sin cupo es un descuento global: vale para todos los que se registren mientras esté prendida, hasta que la apagues o llegue la fecha de fin.">
          <div className="co-linea">
            <input type="number" min={1} value={maxSlots} disabled={sinCupo} onChange={(e) => setMaxSlots(e.target.value)} className="ds-field" style={{ ...inputStyle, width: 120, opacity: sinCupo ? 0.5 : 1 }} />
            <label className="sa-tilde">
              <input type="checkbox" checked={sinCupo} onChange={(e) => setSinCupo(e.target.checked)} />
              Sin cupo
            </label>
            {campania && <span className="sa-nota">Ya entraron {campania.usedSlots}</span>}
          </div>
        </Field>

        {/* El contador es de las campañas públicas con cupo: en una con código
            no hay dónde mostrarlo, y sin cupo no hay nada que contar. */}
        {(campania ? campania.isPublic : publica) && !sinCupo && (
          <label className="co-interruptor">
            <input type="checkbox" role="switch" className="co-llave" checked={showCounter} aria-label="Mostrar el contador de lugares" aria-describedby="nota-contador" onChange={(e) => setShowCounter(e.target.checked)} />
            Mostrar el contador de lugares
            <span id="nota-contador" className="sa-nota">
              {showCounter
                ? 'En la sección de precios de la landing y en el último paso del alta se ve "Quedan X de N lugares", con una barra que se va llenando.'
                : 'No se muestra cuántos quedan. El cupo sigue rigiendo igual: al llenarse, la campaña deja de aplicarse.'}
            </span>
          </label>
        )}

        <div className="sa-campos">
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

        <label className="co-interruptor">
          <input type="checkbox" className="co-llave" checked={isActive} aria-label="Prendida" aria-describedby="nota-prendida" onChange={(e) => setIsActive(e.target.checked)} />
          Prendida
          <span id="nota-prendida" className="sa-nota">
            {(campania ? campania.isPublic : publica)
              ? 'Al prenderla, la landing y el alta muestran y cobran este precio a todo el que entra. Apagarla no le cambia nada a los que ya se registraron.'
              : 'Al prenderla, el código empieza a funcionar. Apagarla no le cambia nada a los que ya lo usaron.'}
          </span>
        </label>

        {campania && campania.businesses.length > 0 && (
          <div>
            <h4 className="sa-subtitulo">Quiénes entraron</h4>
            {campania.businesses.map((b) => (
              <Renglon
                key={b.businessId}
                titulo={b.name}
                detalle={`${date(b.createdAt)} · ${b.frozenChargesLeft > 0 ? `le quedan ${b.frozenChargesLeft} cobro${b.frozenChargesLeft === 1 ? '' : 's'} congelado${b.frozenChargesLeft === 1 ? '' : 's'}` : 'ya paga lista'}`}
              />
            ))}
          </div>
        )}

        <div className="co-firme">
          {error && <p role="alert" className="sa-error">{error}</p>}
          <div className="sa-acciones">
            <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button type="submit" disabled={guardando} className="ds-hover" style={{ ...btnPrimary, ...(guardando ? { opacity: 0.6, cursor: 'default' } : {}) }}>
              {guardando ? 'Guardando…' : campania ? 'Guardar cambios' : 'Crear campaña'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  )
}
