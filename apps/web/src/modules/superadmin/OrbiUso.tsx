import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import {
  platformApi, type OrbiConversacionAbierta, type OrbiFichaTurno, type OrbiMotivoDeLectura, type OrbiUsoNegocio, type OrbiUsoResumen,
} from '@/lib/platform/api'
import {
  useFetch, Card, Kpi, Grid, Row2, Table, PageHeader, Loader, ErrorBox, Empty, ModalShell, Field, Chip, Medidor,
  btnGhost, btnGhostSm, btnPrimary, inputStyle, dateTime,
} from './ui'
import { BarSeriesChart, LineSeriesChart } from './charts'
import {
  usd, usdEje, tokens, creditosTxt, avisoSinCosto, ms, pct, etiquetaDeTools, mesesRecientes, mesActualArgentina, etiquetaDeMes, porcentajeDe,
  excedido, leerCreditos, pasosDe, contextoDe, estadoDelTurno, puntosDeSerie, lecturaEmpezada,
} from './orbiUsoFormato'

// Orbi → Uso (apex orbita.site/superadmin?seccion=orbi, pestaña Uso). Cuánto
// se usó Orbi en el mes y cuánto costó: por acción, por negocio, por miembro y
// por mensaje. Solo superadmin (el backend lo exige): acá se ven USD, tokens y
// créditos, que el panel del negocio nunca ve (solo porcentajes).

const areaDeTexto: React.CSSProperties = { ...inputStyle, width: '100%', height: 92, padding: '10px 12px', resize: 'vertical', lineHeight: 1.45 }

export function OrbiUso({ solapas }: { solapas?: React.ReactNode }) {
  // Los meses se cuentan en hora argentina, igual que el backend.
  const [meses] = useState(() => mesesRecientes(mesActualArgentina(new Date())))
  const [mes, setMes] = useState(meses[0])
  const [negocio, setNegocio] = useState<{ id: string; nombre: string } | null>(null)
  const [tick, setTick] = useState(0)
  const { data, error, status, loading } = useFetch(() => platformApi.orbiUso(mes), [mes, tick])

  const selectorDeMes = (
    <label className="co-mes">
      <span>Mes</span>
      <select value={mes} onChange={(e) => setMes(e.target.value)} className="ds-field" style={inputStyle}>
        {meses.map((m) => <option key={m} value={m}>{etiquetaDeMes(m)}</option>)}
      </select>
    </label>
  )

  return (
    <div className="sa-pantalla">
      <PageHeader
        title="Uso de Orbi"
        subtitle="Los días y los meses van en hora argentina."
        action={selectorDeMes}
      />
      {solapas}

      {negocio ? (
        <DetalleDeNegocio
          businessId={negocio.id}
          nombre={negocio.nombre}
          mes={mes}
          lecturaHabilitada={data?.lecturaHabilitada ?? false}
          onVolver={() => setNegocio(null)}
        />
      ) : loading && !data ? (
        <Loader />
      ) : error || !data ? (
        <ErrorBox
          // Los operadores ven la pestaña Orbi (Estado), pero el uso es solo del
          // superadmin (@SoloSuperadmin en la API): un 403 no es una caída.
          msg={status === 403
            ? 'Solo un super administrador puede ver el uso de Orbi.'
            : status === 404
              ? 'La API desplegada todavía no tiene el uso de Orbi: falta desplegar el backend.'
              : 'No se pudo cargar el uso de Orbi.'}
          action={<button type="button" className="ds-hover" style={btnGhost} onClick={() => setTick((k) => k + 1)}>Reintentar</button>}
        />
      ) : (
        <div className="sa-pantalla" style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 200ms ease' }} aria-busy={loading}>
          <Resumen data={data} onNegocio={(id, nombre) => setNegocio({ id, nombre })} cargando={loading} />
        </div>
      )}
    </div>
  )
}

// ─── Resumen del mes ──────────────────────────────────────────────────────────

function Resumen({ data, onNegocio, cargando }: {
  data: OrbiUsoResumen
  onNegocio: (id: string, nombre: string) => void
  cargando: boolean
}) {
  const k = data.kpis
  const puntos = puntosDeSerie(data.serie)
  return (
    <>
      <div className="co-manda co-par"><Grid small>
        <Kpi label="Costo" value={usd(k.costoUsd)} hint={avisoSinCosto(k.mensajesSinCosto)} accent />
        <Kpi label="Mensajes" value={tokens(k.mensajes)} />
        <Kpi label="Créditos" value={creditosTxt(k.creditos)} />
        <Kpi label="Errores" value={tokens(k.errores)} hint={`${pct(porcentajeDe(k.errores, k.mensajes))} de los mensajes`} />
      </Grid></div>

      <Row2>
        <Card title="Mensajes por día">
          {puntos.length === 0 ? <Empty text="Sin mensajes este mes." /> : (
            <BarSeriesChart data={puntos} series={[{ key: 'mensajes', label: 'Mensajes' }]} cargando={cargando} />
          )}
        </Card>
        <Card title="Costo por día (USD)">
          {puntos.length === 0 ? <Empty text="Sin mensajes este mes." /> : (
            <LineSeriesChart data={puntos} series={[{ key: 'costo', label: 'Costo' }]} formatValue={(n) => usd(n)} formatTick={usdEje} cargando={cargando} alto={220} />
          )}
        </Card>
      </Row2>

      {/* Lo que explica a los cuatro números de arriba: se consulta, no se mira todos los días. */}
      <Card title="Detalle del mes">
        <div className="co-grupos">
          <Grupo titulo="Tokens" filas={[
            { label: 'Tokens de entrada', value: tokens(k.promptTokens), hint: `${pct(porcentajeDe(k.cachedTokens, k.promptTokens))} desde la caché` },
            { label: 'Tokens de salida', value: tokens(k.completionTokens), hint: `${pct(porcentajeDe(k.thinkingTokens, k.completionTokens))} de pensamiento` },
          ]} />
          <Grupo titulo="Velocidad" filas={[
            { label: 'Latencia (mediana)', value: ms(k.latenciaP50), hint: `p95: ${ms(k.latenciaP95)} · sin los frenados por cupo` },
            { label: 'Primer token (mediana)', value: ms(k.ttftP50), hint: 'Hasta que se empieza a ver la respuesta' },
          ]} />
          <Grupo titulo="Frenados y respaldo" filas={[
            { label: 'Frenados por cupo mensual', value: tokens(k.frenadosPorCupoMensual), hint: 'Sin créditos del mes (negocio o miembro). No llegaron al modelo' },
            { label: 'Frenados por tope diario', value: tokens(k.frenadosPorTopeDiario), hint: 'Pasaron los mensajes por día del negocio. No llegaron al modelo' },
            { label: 'Con Groq', value: tokens(k.conGroq), hint: 'Gemini falló y respondió el respaldo en alguna vuelta' },
          ]} />
          <Grupo titulo="Acciones" filas={[
            { label: 'Acciones propuestas', value: tokens(k.accionesPropuestas), hint: `${tokens(k.accionesConfirmadas)} confirmadas · ${tokens(k.accionesRechazadas)} rechazadas` },
            { label: 'Escrituras rechazadas', value: tokens(k.escriturasRechazadas), hint: 'El modelo las pidió y no se pudieron proponer (permiso, demo, datos)' },
            { label: 'Preguntas fuera de alcance', value: tokens(k.fueraDeAlcance ?? 0), hint: `${pct(porcentajeDe(k.fueraDeAlcance ?? 0, k.mensajes))} de los mensajes · nada que ver con el negocio ni con Órbita` },
          ]} />
        </div>
      </Card>

      <Card
        title="Qué cuesta cada acción"
        subtitle="Por la combinación de tools que usó cada mensaje. Las 20 más caras del mes, sin los frenados por cupo."
        noPad
      >
        <Table
          head={['Tools', 'Mensajes', 'Costo promedio', 'Costo total', 'Entrada promedio', 'Latencia promedio']}
          alignRight={[1, 2, 3, 4, 5]}
          rows={data.acciones.map((a) => ({
            key: a.tools,
            movil: {
              titulo: etiquetaDeTools(a.tools),
              detalle: [`${tokens(a.mensajes)} mensajes · ${usd(a.costoPromedioUsd)} cada uno`, `${tokens(Math.round(a.entradaPromedio))} de entrada · ${ms(a.latenciaPromedio)}`],
              derecha: <strong className="sa-monto">{usd(a.costoTotalUsd)}</strong>,
            },
            cells: [
              <span key="t" className="sa-fuerte">{etiquetaDeTools(a.tools)}</span>,
              tokens(a.mensajes),
              usd(a.costoPromedioUsd),
              <span key="ct" className="sa-monto">{usd(a.costoTotalUsd)}</span>,
              tokens(Math.round(a.entradaPromedio)),
              ms(a.latenciaPromedio),
            ],
          }))}
        />
      </Card>

      <Card title="Negocios" subtitle="Los 50 que más gastaron en el mes. Elegí uno para ver su cupo, sus miembros y sus mensajes." noPad>
        <Table
          head={['Negocio', 'Mensajes', 'Costo', 'Créditos', '% del cupo']}
          alignRight={[1, 2, 3, 4]}
          rows={data.negocios.map((n) => ({
            key: n.businessId,
            onClick: () => onNegocio(n.businessId, n.nombre),
            movil: {
              titulo: n.nombre,
              detalle: [`${tokens(n.mensajes)} mensajes · ${usd(n.costoUsd)}`, `${creditosTxt(n.creditos)} de ${tokens(n.cupo)} créditos`],
              derecha: <PorcentajeDelCupo porcentaje={n.porcentaje} />,
            },
            cells: [
              <b key="n" className="sa-fuerte">{n.nombre}</b>,
              tokens(n.mensajes),
              usd(n.costoUsd),
              <span key="cr">{creditosTxt(n.creditos)} <span className="sa-apagado">/ {tokens(n.cupo)}</span></span>,
              <PorcentajeDelCupo key="p" porcentaje={n.porcentaje} />,
            ],
          }))}
        />
      </Card>
    </>
  )
}

type FilaDeGrupo = { label: string; value: string; hint?: string }
function Grupo({ titulo, filas }: { titulo: string; filas: FilaDeGrupo[] }) {
  return (
    <section>
      <h3 className="sa-subtitulo">{titulo}</h3>
      <dl className="sa-datos">
        {filas.map((f) => <div key={f.label}><dt>{f.label}{f.hint && <small>{f.hint}</small>}</dt><dd>{f.value}</dd></div>)}
      </dl>
    </section>
  )
}

// Rojo desde el 100 %, y además con la palabra: el color nunca va solo.
function PorcentajeDelCupo({ porcentaje }: { porcentaje: number }) {
  const pasado = excedido(porcentaje)
  return (
    <span className="co-cupo-de">
      {pasado && <Chip text="Cupo agotado" tone="red" dot />}
      <span className="co-indice" data-tono={pasado ? 'red' : undefined}><u aria-hidden="true"><i style={{ width: `${Math.min(porcentaje, 100)}%` }} /></u><b>{pct(porcentaje)}</b></span>
    </span>
  )
}

// ─── Detalle de un negocio ────────────────────────────────────────────────────

function DetalleDeNegocio({ businessId, nombre, mes, lecturaHabilitada, onVolver }: {
  businessId: string
  nombre: string
  mes: string
  lecturaHabilitada: boolean
  onVolver: () => void
}) {
  const [tick, setTick] = useState(0)
  const { data, error, loading } = useFetch(() => platformApi.orbiUsoNegocio(businessId, mes), [businessId, mes, tick])
  const [ajustando, setAjustando] = useState(false)
  const [miembro, setMiembro] = useState<{ id: string; nombre: string } | null>(null)
  const fichasRef = useRef<HTMLDivElement>(null)

  const sinCosto = avisoSinCosto(data?.miembros.reduce((t, m) => t + m.mensajesSinCosto, 0))

  function filtrarPorMiembro(id: string, nombreMiembro: string) {
    setMiembro({ id, nombre: nombreMiembro })
    fichasRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="sa-pantalla">
      <div>
        <button type="button" onClick={onVolver} className="co-volver">
          <ArrowLeft size={16} strokeWidth={1.9} aria-hidden /> Todos los negocios
        </button>
        <h2 className="co-nombre">{data?.nombre ?? nombre}<span>{etiquetaDeMes(mes)}</span></h2>
      </div>

      {loading && !data ? <Loader /> : error || !data ? (
        <ErrorBox
          msg="No se pudo cargar el detalle del negocio."
          action={<button type="button" className="ds-hover" style={btnGhost} onClick={() => setTick((k) => k + 1)}>Reintentar</button>}
        />
      ) : (
        <div className="sa-pantalla" style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 200ms ease' }} aria-busy={loading}>
          <Cupo data={data} onAjustar={() => setAjustando(true)} />

          <Card title="Ajustes de cupo del mes" subtitle="Créditos sumados o restados a mano por un superadmin" noPad>
            {data.ajustes.length === 0 ? <p className="co-nada">Sin ajustes este mes.</p> : (
              <Table
                head={['Fecha', 'Créditos', 'Motivo', 'Quién']}
                alignRight={[1]}
                rows={data.ajustes.map((a) => ({
                  key: a.id,
                  movil: { titulo: <span className="co-entero">{a.motivo}</span>, detalle: `${a.admin} · ${dateTime(a.fecha)}`, derecha: <strong className="sa-monto">{a.creditos > 0 ? `+${tokens(a.creditos)}` : tokens(a.creditos)}</strong> },
                  cells: [
                    dateTime(a.fecha),
                    <span key="c" className="sa-monto">{a.creditos > 0 ? `+${tokens(a.creditos)}` : tokens(a.creditos)}</span>,
                    <span key="m" style={{ overflowWrap: 'anywhere' }}>{a.motivo}</span>,
                    a.admin,
                  ],
                }))}
              />
            )}
          </Card>

          {sinCosto && <div className="sa-aviso" data-tono="amber">{sinCosto[0].toUpperCase() + sinCosto.slice(1)}: el costo y los créditos de esos mensajes figuran como &quot;Sin dato&quot;.</div>}

          <Card title="Miembros" subtitle="Elegí uno para ver solo sus mensajes" noPad>
            {data.miembros.length === 0 ? <Empty text="Nadie usó Orbi en este negocio este mes." /> : (
              <Table
                head={['Miembro', 'Mensajes', 'Créditos', 'Costo', 'Entrada', 'Salida', 'Latencia (mediana)', 'Tope propio']}
                alignRight={[1, 2, 3, 4, 5, 6, 7]}
                rows={data.miembros.map((m) => ({
                  key: m.memberId,
                  onClick: () => filtrarPorMiembro(m.memberId, m.nombre),
                  movil: {
                    titulo: `${m.nombre}${miembro?.id === m.memberId ? ' (filtrando)' : ''}`,
                    detalle: [`${tokens(m.mensajes)} mensajes · ${creditosTxt(m.creditos)} créditos`, `${m.topePorcentaje == null ? 'Sin tope' : `Tope del ${m.topePorcentaje} %`} · ${ms(m.latenciaP50)}`],
                    derecha: <strong className="sa-monto">{usd(m.costoUsd)}</strong>,
                  },
                  cells: [
                    <b key="n" className={miembro?.id === m.memberId ? 'sa-fuerte co-elegido' : 'sa-fuerte'}>{m.nombre}{miembro?.id === m.memberId ? ' (filtrando)' : ''}</b>,
                    tokens(m.mensajes),
                    creditosTxt(m.creditos),
                    <span key="c" className="sa-monto">{usd(m.costoUsd)}</span>,
                    tokens(m.promptTokens),
                    tokens(m.completionTokens),
                    ms(m.latenciaP50),
                    m.topePorcentaje == null ? <span key="t" className="sa-apagado">Sin tope</span> : `${m.topePorcentaje} %`,
                  ],
                }))}
              />
            )}
          </Card>

          <div ref={fichasRef} style={{ scrollMarginTop: 16 }}>
            <Fichas
              businessId={businessId}
              mes={mes}
              miembro={miembro}
              onTodos={() => setMiembro(null)}
              lecturaHabilitada={lecturaHabilitada}
            />
          </div>
        </div>
      )}

      {ajustando && data && (
        <AjustarCupo
          negocio={data}
          onCerrar={() => setAjustando(false)}
          onHecho={() => { setAjustando(false); setTick((k) => k + 1) }}
        />
      )}
    </div>
  )
}

function Cupo({ data, onAjustar }: { data: OrbiUsoNegocio; onAjustar: () => void }) {
  const { cupo } = data
  return (
    <Card
      title="Cupo del mes"
      subtitle={cupo.avanzado ? 'Con el paquete Avanzado' : 'Plan base, sin el paquete Avanzado'}
      action={
        <button type="button" className="ds-hover" style={btnPrimary} onClick={onAjustar}>
          Ajustar cupo
        </button>
      }
    >
      <div className="co-cupo">
        <div>
          <div className="sa-cifra">
            <strong>{pct(data.porcentaje)}</strong>
            <span>del cupo</span>
            {excedido(data.porcentaje) && <Chip text="Cupo agotado" tone="red" dot />}
          </div>
          <Medidor
            nombre={`${tokens(data.usados)} créditos usados`}
            texto={`de ${tokens(cupo.total)}`}
            pct={data.porcentaje}
            tono={excedido(data.porcentaje) ? 'red' : undefined}
          />
        </div>
        <dl className="sa-datos">
          <div><dt>Base</dt><dd>{tokens(cupo.base)}</dd></div>
          <div><dt>Ajustes</dt><dd>{cupo.ajustes > 0 ? `+${tokens(cupo.ajustes)}` : tokens(cupo.ajustes)}</dd></div>
          <div><dt>Total</dt><dd>{tokens(cupo.total)}</dd></div>
        </dl>
      </div>
    </Card>
  )
}

// ─── Fichas de mensajes ───────────────────────────────────────────────────────

// Primera página por efecto y las siguientes con "Ver más". Cada página guarda
// la clave del filtro con el que se pidió: `cargando` sale de comparar esa clave
// con la actual (sin setState dentro del efecto), y una respuesta que llega
// tarde de otro filtro se descarta.
interface PaginaDeFichas { clave: string; turnos: OrbiFichaTurno[]; siguiente: string | null; error: string }

function useFichas(businessId: string, mes: string, memberId: string | null) {
  const [intento, setIntento] = useState(0)
  const [pagina, setPagina] = useState<PaginaDeFichas | null>(null)
  const [cargandoMas, setCargandoMas] = useState(false)
  const clave = `${businessId}|${mes}|${memberId ?? ''}|${intento}`

  useEffect(() => {
    let cancelado = false
    platformApi.orbiUsoTurnos({ businessId, mes, memberId: memberId ?? undefined })
      .then((r) => { if (!cancelado) setPagina({ clave, turnos: r.turnos, siguiente: r.siguiente, error: '' }) })
      .catch(() => { if (!cancelado) setPagina({ clave, turnos: [], siguiente: null, error: 'No se pudieron cargar los mensajes.' }) })
    return () => { cancelado = true }
  }, [businessId, mes, memberId, clave])

  const vigente = pagina?.clave === clave ? pagina : null

  async function verMas() {
    if (!vigente?.siguiente) return
    const pedida = vigente.clave
    setCargandoMas(true)
    try {
      const r = await platformApi.orbiUsoTurnos({ businessId, mes, memberId: memberId ?? undefined, antesDe: vigente.siguiente })
      setPagina((p) => {
        if (!p || p.clave !== pedida) return p
        const vistos = new Set(p.turnos.map((t) => t.id))
        return { ...p, turnos: [...p.turnos, ...r.turnos.filter((t) => !vistos.has(t.id))], siguiente: r.siguiente, error: '' }
      })
    } catch {
      setPagina((p) => (p && p.clave === pedida ? { ...p, error: 'No se pudieron cargar más mensajes.' } : p))
    } finally {
      setCargandoMas(false)
    }
  }

  return {
    turnos: vigente?.turnos ?? [],
    siguiente: vigente?.siguiente ?? null,
    cargando: vigente === null,
    cargandoMas,
    error: vigente?.error ?? '',
    verMas,
    reintentar: () => setIntento((n) => n + 1),
  }
}

function Fichas({ businessId, mes, miembro, onTodos, lecturaHabilitada }: {
  businessId: string
  mes: string
  miembro: { id: string; nombre: string } | null
  onTodos: () => void
  lecturaHabilitada: boolean
}) {
  const f = useFichas(businessId, mes, miembro?.id ?? null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [leyendo, setLeyendo] = useState<string | null>(null)

  return (
    <Card
      title="Mensajes"
      subtitle={`${miembro ? `Solo de ${miembro.nombre}` : 'De todos los miembros'}, del más nuevo al más viejo. Abrí uno para ver sus vueltas al modelo.`}
      action={miembro ? <button type="button" className="ds-hover" style={btnGhostSm} onClick={onTodos}>Ver de todos</button> : undefined}
      noPad
    >
      {f.cargando ? <Loader /> : f.error && f.turnos.length === 0 ? (
        <ErrorBox msg={f.error} action={<button type="button" className="ds-hover" style={btnGhost} onClick={f.reintentar}>Reintentar</button>} />
      ) : f.turnos.length === 0 ? <Empty text="Sin mensajes en este mes." /> : (
        <>
          <div className="co-ficha co-ficha-cab" aria-hidden="true">
            <span>Fecha</span><span>Miembro y pantalla</span><span>Tools</span>
            <span className="co-f-nums"><span>Vueltas</span><span>Entrada<small>de caché</small></span><span>Salida<small>pensando</small></span><span>Tiempo<small>primer token</small></span></span>
            <span className="co-f-costo">Costo</span><span>Estado</span><i />
          </div>
          <ul className="co-fichas">
            {f.turnos.map((t) => {
              const expandida = abierta === t.id
              const estado = estadoDelTurno(t.status)
              const idDetalle = `ficha-${t.id}`
              return (
                <li key={t.id} data-abierta={expandida ? '' : undefined}>
                  <button type="button" className="co-ficha" aria-expanded={expandida} aria-controls={idDetalle} onClick={() => setAbierta(expandida ? null : t.id)}>
                    <span className="co-f-fecha">{dateTime(t.fecha)}</span>
                    <span className="co-f-quien">{t.miembro}<small>{t.section ?? t.module ?? '—'}</small></span>
                    <span className="co-f-tools">{etiquetaDeTools(t.toolsUsed.join(' + '))}</span>
                    <span className="co-f-nums">
                      <span>{t.rounds}<em> {t.rounds === 1 ? 'vuelta' : 'vueltas'}</em></span>
                      <span>{tokens(t.promptTokens)}<em> de entrada</em><small>{tokens(t.cachedTokens)}<em> de caché</em></small></span>
                      <span>{tokens(t.completionTokens)}<em> de salida</em><small>{tokens(t.thinkingTokens)}<em> pensando</em></small></span>
                      <span>{ms(t.latencyMs)}<small>{ms(t.ttftMs)}<em> al primer token</em></small></span>
                    </span>
                    <span className="co-f-costo sa-monto">{usd(t.costUsd)}</span>
                    <span className="co-f-estado" data-tono={estado.tone}><Chip text={estado.label} tone={estado.tone} dot /></span>
                    <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  {expandida && (
                    <div id={idDetalle} className="co-ficha-detalle">
                      <DetalleDeFicha t={t} lecturaHabilitada={lecturaHabilitada} onAbrirConversacion={setLeyendo} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="sa-paginas co-mas">
            <span>{tokens(f.turnos.length)} mensajes cargados{f.siguiente ? '' : ' · no hay más en este mes'}</span>
            {f.siguiente && (
              <button type="button" className="ds-hover" style={btnGhost} disabled={f.cargandoMas} onClick={() => void f.verMas()}>
                {f.cargandoMas ? 'Cargando…' : 'Ver más'}
              </button>
            )}
          </div>
          {f.error && <ErrorBox msg={f.error} />}
        </>
      )}

      {leyendo && <AbrirConversacion conversationId={leyendo} onCerrar={() => setLeyendo(null)} />}
    </Card>
  )
}

const TIPO_DE_TOOL: Record<string, string> = { lectura: 'Lectura', propuesta: 'Propuesta', rechazada: 'Rechazada' }

function DetalleDeFicha({ t, lecturaHabilitada, onAbrirConversacion }: {
  t: OrbiFichaTurno
  lecturaHabilitada: boolean
  onAbrirConversacion: (conversationId: string) => void
}) {
  const pasos = pasosDe(t.steps)
  const contexto = contextoDe(t.contextChars)
  const motivoDeshabilitado = 'conv-deshabilitada-' + t.id
  const dato = (label: string, valor: React.ReactNode, clase?: string) => <div className={clase}><dt>{label}</dt><dd>{valor}</dd></div>

  return (
    <>
      <dl className="co-datos">
        {/* En pantallas angostas el renglón cerrado no muestra estas cifras. */}
        {dato('Vueltas', t.rounds, 'co-solo-angosto')}
        {dato('Tiempo', `${ms(t.latencyMs)} · ${ms(t.ttftMs)} al primer token`, 'co-solo-angosto')}
        {dato('Entrada', `${tokens(t.promptTokens)} · ${tokens(t.cachedTokens)} de caché`, 'co-solo-angosto')}
        {dato('Salida', `${tokens(t.completionTokens)} · ${tokens(t.thinkingTokens)} pensando`, 'co-solo-angosto')}
        {dato('Modelo', t.model ?? '—')}
        {dato('Proveedor', t.provider ?? '—')}
        {dato('Módulo', t.module ?? '—')}
        {dato('Créditos', creditosTxt(t.credits))}
        {dato('Costo de tools', usd(t.toolsCostUsd))}
        {dato('Acciones', `${t.actionsProposed} propuestas · ${t.actionsConfirmed} confirmadas · ${t.actionsRejected} rechazadas`, 'co-ancho')}
        {dato('Escrituras rechazadas', t.writesRejected)}
        {t.errorCategory && dato('Tipo de error', t.errorCategory)}
      </dl>

      <section>
        <h4 className="sa-subtitulo">Contexto de la primera vuelta (caracteres)</h4>
        {contexto ? (
          <dl className="co-datos">
            {dato('Instrucciones', tokens(contexto.system))}
            {dato('Tools', tokens(contexto.tools))}
            {dato('Historial', tokens(contexto.history))}
            {dato('Mensaje', tokens(contexto.message))}
            {dato('Total', tokens(contexto.system + contexto.tools + contexto.history + contexto.message))}
          </dl>
        ) : <p className="sa-nota">Este mensaje no tiene el tamaño del contexto guardado.</p>}
      </section>

      <section>
        <h4 className="sa-subtitulo">Vueltas al modelo</h4>
        {pasos.length === 0 ? <p className="sa-nota">Este mensaje no tiene las vueltas guardadas.</p> : (
          <ol className="co-vueltas">
            {pasos.map((p) => (
              <li key={p.n}>
                <b>{p.n}. {[p.provider, p.model].filter(Boolean).join(' · ') || '—'}</b>
                <span className="co-vuelta-ms">{ms(p.ms)}</span>
                <span className="sa-nota">
                  Entrada {tokens(p.promptTokens)} · Caché {tokens(p.cachedTokens)} · Salida {tokens(p.completionTokens)} · Pensamiento {tokens(p.thinkingTokens)}
                </span>
                {p.tools.length === 0 ? <span className="sa-nota">Sin tools</span> : (
                  <ul>
                    {p.tools.map((tool, i) => (
                      <li key={`${tool.name}-${i}`}>
                        <span className="sa-fuerte">{tool.name}</span>
                        <Chip text={TIPO_DE_TOOL[tool.tipo] ?? tool.tipo} tone={tool.tipo === 'rechazada' ? 'amber' : 'gray'} />
                        <span className="sa-hora">{ms(tool.ms)}</span>
                        {!tool.ok && <Chip text="Falló" tone="red" />}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      {t.conversationId && (
        <div className="sa-varios">
          <button
            type="button"
            className={lecturaHabilitada ? 'ds-hover' : undefined}
            style={btnGhost}
            disabled={!lecturaHabilitada}
            aria-describedby={lecturaHabilitada ? undefined : motivoDeshabilitado}
            onClick={() => t.conversationId && onAbrirConversacion(t.conversationId)}
          >
            Abrir conversación
          </button>
          {!lecturaHabilitada && (
            <span id={motivoDeshabilitado} className="sa-nota">Deshabilitado hasta actualizar la política de privacidad</span>
          )}
        </div>
      )}
    </>
  )
}

// ─── Modales ──────────────────────────────────────────────────────────────────

function AjustarCupo({ negocio, onCerrar, onHecho }: { negocio: OrbiUsoNegocio; onCerrar: () => void; onHecho: () => void }) {
  const [creditosTexto, setCreditosTexto] = useState('')
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  const creditos = leerCreditos(creditosTexto)
  const motivoLimpio = motivo.trim()
  // Mismas reglas que AjusteCupoDto (entero, motivo de 5 a 300 caracteres).
  const falta = creditos === null
    ? 'Escribí cuántos créditos sumar (ej. 500) o restar (ej. -200). Tiene que ser un número entero distinto de cero.'
    : motivoLimpio.length < 5
      ? 'Escribí el motivo (al menos 5 caracteres).'
      : null
  const totalNuevo = creditos === null ? null : Math.max(0, negocio.cupo.total + creditos)

  async function confirmar() {
    if (creditos === null || falta) return
    setEnviando(true)
    setError('')
    try {
      await platformApi.orbiAjustarCupo({ businessId: negocio.businessId, mes: negocio.mes, creditos, motivo: motivoLimpio })
      onHecho()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo ajustar el cupo.')
      setEnviando(false)
    }
  }

  return (
    <ModalShell title={`Ajustar cupo de ${negocio.nombre}`} onClose={onCerrar}>
      <div className="sa-formulario">
        <p className="sa-parrafo">
          Suma o resta créditos al cupo de <strong>{etiquetaDeMes(negocio.mes)}</strong>. Hoy el cupo es de {tokens(negocio.cupo.total)} créditos y van usados {tokens(negocio.usados)}.
        </p>
        <Field label="Créditos" hint="Positivo suma, negativo resta. Solo vale para este mes.">
          <input
            className="ds-field"
            style={{ ...inputStyle, width: '100%' }}
            inputMode="numeric"
            value={creditosTexto}
            onChange={(e) => setCreditosTexto(e.target.value)}
            placeholder="Ej.: 500 o -200"
            aria-invalid={creditosTexto !== '' && creditos === null}
          />
        </Field>
        {totalNuevo !== null && (
          <p role="status" className="sa-parrafo">
            El cupo del mes pasa de <strong>{tokens(negocio.cupo.total)}</strong> a <strong>{tokens(totalNuevo)}</strong> créditos.
          </p>
        )}
        <Field label="Motivo" hint={`Queda registrado con tu nombre, la fecha, los créditos y el motivo. ${motivoLimpio.length}/300`}>
          <textarea
            className="ds-field"
            style={areaDeTexto}
            value={motivo}
            maxLength={300}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej.: compensación por la caída del 2/10"
          />
        </Field>
        {falta && <p className="sa-nota">{falta}</p>}
        <div className="co-firme">
          {error && <ErrorBox msg={error} />}
          <div className="sa-acciones">
            <button type="button" className="ds-hover" style={btnGhost} onClick={onCerrar}>Cancelar</button>
            <button
              type="button"
              className="ds-hover"
              disabled={!!falta || enviando}
              title={falta ?? undefined}
              style={btnPrimary}
              onClick={() => void confirmar()}
            >
              {enviando ? 'Ajustando…' : 'Ajustar cupo'}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}

const MOTIVOS_DE_LECTURA: { value: OrbiMotivoDeLectura; label: string; ayuda: string }[] = [
  { value: 'soporte', label: 'Soporte', ayuda: 'El negocio pidió ayuda con algo que pasó en esta conversación.' },
  { value: 'abuso', label: 'Abuso', ayuda: 'Hay indicios de uso indebido de Orbi.' },
  { value: 'calidad', label: 'Calidad', ayuda: 'Revisar una respuesta de Orbi que salió mal.' },
]

function AbrirConversacion({ conversationId, onCerrar }: { conversationId: string; onCerrar: () => void }) {
  const [motivo, setMotivo] = useState<OrbiMotivoDeLectura | null>(null)
  const [detalle, setDetalle] = useState('')
  const [ticket, setTicket] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [conversacion, setConversacion] = useState<OrbiConversacionAbierta | null>(null)

  const detalleLimpio = detalle.trim()
  // Mismas reglas que AbrirConversacionDto: motivo, detalle de 10 a 500 (recortado), ticket hasta 100.
  const falta = !motivo
    ? 'Elegí el motivo.'
    : detalleLimpio.length < 10
      ? `Contá por qué la abrís (al menos 10 caracteres, van ${detalleLimpio.length}).`
      : null

  async function confirmar() {
    if (!motivo || falta) return
    setEnviando(true)
    setError('')
    try {
      const r = await platformApi.orbiAbrirConversacion(conversationId, { motivo, detalle: detalleLimpio, ticket: ticket.trim() || undefined })
      setConversacion(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir la conversación.')
    } finally {
      setEnviando(false)
    }
  }

  // Un clic afuera no cierra ni con la conversación a la vista (reabrirla
  // dejaría un segundo registro de lectura) ni con el formulario empezado (se
  // perdería lo escrito). La cruz y los botones sí.
  if (conversacion) {
    return (
      <ModalShell title={conversacion.titulo ?? 'Conversación con Orbi'} onClose={onCerrar} cerrarAlClickAfuera={false}>
        <div className="sa-formulario">
          <p className="sa-nota">El texto sale redactado: emails, teléfonos, documentos y tarjetas aparecen tapados. Tu lectura ya quedó registrada.</p>
          {conversacion.mensajes.length === 0 ? <Empty text="La conversación no tiene mensajes de texto." /> : (
            <ol className="co-charla">
              {conversacion.mensajes.map((m, i) => (
                <li key={i} data-de={m.rol === 'user' ? 'persona' : 'orbi'}>
                  <small><b>{m.rol === 'user' ? 'Persona del negocio' : 'Orbi'}</b>{m.fecha && `, ${dateTime(m.fecha)}`}</small>
                  <p>{m.texto}</p>
                </li>
              ))}
            </ol>
          )}
          <div className="sa-acciones">
            <button type="button" className="ds-hover" style={btnGhost} onClick={onCerrar}>Cerrar</button>
          </div>
        </div>
      </ModalShell>
    )
  }

  return (
    <ModalShell title="Abrir conversación" onClose={onCerrar} cerrarAlClickAfuera={!enviando && !lecturaEmpezada({ motivo, detalle, ticket })}>
      <div className="sa-formulario">
        <fieldset className="co-motivos">
          <legend>Motivo</legend>
          {MOTIVOS_DE_LECTURA.map((m) => (
            <label key={m.value}>
              <input type="radio" name="motivo-lectura" value={m.value} checked={motivo === m.value} onChange={() => setMotivo(m.value)} />
              <span><b>{m.label}</b><small>{m.ayuda}</small></span>
            </label>
          ))}
        </fieldset>
        <Field label="Detalle" hint={`Por qué esta conversación en concreto. Mínimo 10 caracteres. ${detalleLimpio.length}/500`}>
          <textarea
            className="ds-field"
            style={areaDeTexto}
            value={detalle}
            maxLength={500}
            onChange={(e) => setDetalle(e.target.value)}
            placeholder="Ej.: el negocio reportó que Orbi le cambió un precio que no pidió"
          />
        </Field>
        <Field label="Ticket (opcional)" hint="Número de consulta de soporte o de Jira, si hay.">
          <input className="ds-field" style={{ ...inputStyle, width: '100%' }} value={ticket} maxLength={100} onChange={(e) => setTicket(e.target.value)} placeholder="Ej.: RBT-412" />
        </Field>
        <div className="sa-aviso" data-tono="amber">
          <span>Esta lectura queda registrada con tu nombre, la fecha y el motivo.</span>
        </div>
        {falta && <p className="sa-nota">{falta}</p>}
        <div className="co-firme">
          {error && <ErrorBox msg={error} />}
          <div className="sa-acciones">
            <button type="button" className="ds-hover" style={btnGhost} onClick={onCerrar}>Cancelar</button>
            <button
              type="button"
              className="ds-hover"
              disabled={!!falta || enviando}
              title={falta ?? undefined}
              style={btnPrimary}
              onClick={() => void confirmar()}
            >
              {enviando ? 'Abriendo…' : 'Abrir y registrar la lectura'}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  )
}
