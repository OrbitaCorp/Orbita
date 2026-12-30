// ─── Super panel · pestaña Wizard ────────────────────────────────────────────
//
// Lo que pasa ANTES de que alguien sea cliente. Todo el resto del super panel
// mira negocios que ya existen; acá se mira a la gente que entró a darse de
// alta y —la mayoría— se fue por el camino, sin dejar cuenta, mail ni nombre.
//
// Tres preguntas, tres secciones, en este orden porque así se leen:
//   1. ¿Dónde se cae la gente?      → el embudo
//   2. ¿Qué dato le cuesta?          → el ranking de fricción
//   3. ¿Orbi le sirve a alguien?     → uso y calidad de la IA
//
// Los datos salen de /platform/wizard/* (ver apps/api/src/wizard-analytics).

import { useState } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { platformApi, type WizardFriction, type WizardFieldFriction, type WizardFunnelStep, type WizardOrigenes } from '@/lib/platform/api'
import { AltaModulos } from './AltaModulos'
import { useFetch, Grid, Card, Kpi, Table, Chip, Loader, ErrorBox, Empty, PageHeader, Renglon } from './ui'
import { BarDistribution, ChartSkeleton, RangePicker, useRange } from './charts'

// Nombres internos → lo que un humano entiende. Las claves son las de
// STEP_NAMES/campos del wizard (SetupUnificado.tsx).
const PASOS: Record<string, string> = {
  rubro: 'Rubro',
  subrubros: 'Qué ofrece',
  'tu-negocio': 'Tu negocio',
  ubicacion: 'Ubicación',
  cuenta: 'Tu cuenta',
  pago: 'Pago',
}

const CAMPOS: Record<string, string> = {
  nombre: 'Nombre del negocio',
  descripcion: 'Descripción',
  telefono: 'Teléfono',
  subdominio: 'Subdominio',
  direccion: 'Dirección',
  modoVenta: 'Modo de venta',
  tipoLocal: 'Forma de operar',
  ownerName: 'Nombre del dueño',
  email: 'Email',
  password: 'Contraseña',
  terms: 'Términos',
  subrubros: 'Qué ofrece',
}

const TEMAS: Record<string, string> = {
  'no-entiende-un-campo': 'No entiende un campo',
  'pide-ideas-de-nombre-o-descripcion': 'Pide ideas de nombre/descripción',
  'duda-de-precio-o-plan': 'Duda de precio o plan',
  'duda-de-que-hace-orbita': 'Qué hace Órbita',
  'problema-tecnico': 'Problema técnico',
  'quiere-que-orbi-lo-complete': 'Quiere que Orbi lo complete',
  'fuera-de-tema': 'Fuera de tema',
  otro: 'Otro',
}

/** Con coma decimal y punto de miles, como el resto del panel. */
const num = (n: number) => n.toLocaleString('es-AR')
const nombrePaso = (k: string) => PASOS[k] ?? k
const nombreCampo = (k: string) => CAMPOS[k] ?? k

export function TabWizard({ puedeAbrirModulos = false }: {
  /** Abrir o cerrar el alta de un módulo es de superadmin (la API lo exige): el resto mira cómo está. */
  puedeAbrirModulos?: boolean
}) {
  const [rango, setRango] = useRange(30)

  const { data: funnel, error: errorFunnel, loading: cargandoFunnel } = useFetch(
    () => platformApi.wizardFunnel(rango), [rango],
  )
  const { data: origenes, loading: cargandoOrigenes } = useFetch(() => platformApi.wizardOrigenes(rango), [rango])
  const { data: friccion, loading: cargandoFriccion } = useFetch(
    () => platformApi.wizardFriction(rango), [rango],
  )
  const { data: ia, loading: cargandoIa } = useFetch(() => platformApi.wizardAi(rango), [rango])
  const { data: temas } = useFetch(() => platformApi.wizardAiTopics(rango), [rango])

  if (errorFunnel) return <ErrorBox msg="No pudimos cargar la analítica del wizard." />

  return (
    <div className="sa-pantalla co-aire">
      <PageHeader
        title="Wizard de alta"
        action={<RangePicker value={rango} onChange={setRango} />}
      />

      <div className="co-manda"><Grid>
        <Kpi label="Conversión" value={cargandoFunnel ? '—' : `${num(funnel?.pctConversion ?? 0)}%`} accent hint="De los que entran, cuántos terminan el wizard" />
        <Kpi label="Visitaron la web" value={cargandoOrigenes ? '—' : num(origenes?.personas ?? 0)} hint="Personas distintas en orbita.site" />
        <Kpi label="Entraron al wizard" value={cargandoFunnel ? '—' : num(funnel?.sesiones ?? 0)} hint="Visitas distintas al recorrido" />
        <Kpi label="Llegaron al pago" value={cargandoFunnel ? '—' : num(funnel?.completaron ?? 0)} />
        <Kpi label="Usaron a Orbi" value={cargandoIa ? '—' : `${num(ia?.pctAdopcion ?? 0)}%`} hint={ia ? `${ia.sesionesConOrbi} sesiones le escribieron` : undefined} />
      </Grid></div>

      <div className="sa-ancho-y-lado sa-parejo">
        <Embudo pasos={funnel?.pasos ?? []} cargando={cargandoFunnel} />
        <AltaModulos puedeCambiar={puedeAbrirModulos} />
      </div>

      <Origenes datos={origenes} cargando={cargandoOrigenes} />

      <Friccion datos={friccion} cargando={cargandoFriccion} />

      <SeccionIa
        ia={ia}
        cargando={cargandoIa}
        temas={temas?.temas ?? []}
        sinClasificar={temas?.sinClasificar ?? 0}
        rango={rango}
      />
    </div>
  )
}

// ─── 0. De dónde viene la gente ──────────────────────────────────────────────
// Visitas a orbita.site por origen (anuncio de Instagram, Google, WhatsApp, directo…) y cuánto avanza cada grupo en
// el alta. Cada persona cuenta por el origen de su primera visita del período. Lo registra origenVisita.ts desde el
// 14/12/2026; la categoría la decide la API (wizard-analytics/origen.ts).

function Origenes({ datos, cargando }: { datos: WizardOrigenes | null | undefined; cargando: boolean }) {
  const filas = datos?.filas ?? []
  const pctDe = (parte: number, total: number) => (total ? `${Math.round((parte / total) * 100)}%` : '—')
  return (
    <Card
      title="De dónde viene la gente"
      subtitle="Cada persona, por cómo llegó la primera vez"
      noPad
    >
      {cargando ? <Loader /> : filas.length === 0 ? (
        <Empty text="Todavía no hay visitas registradas en este período. Se cuentan desde el 14/12/2026." />
      ) : (
        <Table
          head={['Origen', 'Personas', 'Entraron al alta', 'Llegaron al pago', 'Salieron a pagar']}
          alignRight={[1, 2, 3, 4]}
          rows={filas.map((f) => ({
            key: f.origen,
            movil: {
              titulo: f.etiqueta,
              detalle: [`${f.entraron} ${f.entraron === 1 ? 'entró' : 'entraron'} al alta (${pctDe(f.entraron, f.personas)})`, <span key="p" className="co-entero">{f.completaron} {f.completaron === 1 ? 'llegó' : 'llegaron'} al pago · {f.salieronAPagar} {f.salieronAPagar === 1 ? 'salió' : 'salieron'} a pagar</span>],
              derecha: <span className="sa-apilado"><strong className="sa-monto">{num(f.personas)}</strong><span className="sa-hora">{f.personas === 1 ? 'persona' : 'personas'}</span></span>,
            },
            cells: [
              <span key="o" className="sa-fuerte">{f.etiqueta}</span>,
              num(f.personas),
              <span key="e">{f.entraron} <span className="sa-apagado">({pctDe(f.entraron, f.personas)})</span></span>,
              <Cuenta key="c" n={f.completaron} />,
              <Cuenta key="s" n={f.salieronAPagar} />,
            ],
          }))}
        />
      )}
      <p className="sa-nota co-pie">
        Para separar un anuncio del resto, su link tiene que llevar <code className="sa-codigo">utm_medium=paid</code>. Por ejemplo: <code className="sa-codigo">orbita.site/?utm_source=instagram&amp;utm_medium=paid&amp;utm_campaign=reel</code>
      </p>
    </Card>
  )
}

/** Un cero no dice nada: queda apagado para que se vean los que sí. */
function Cuenta({ n }: { n: number }) {
  return <span className={n === 0 ? 'sa-apagado' : 'sa-numero'}>{n}</span>
}

// ─── 1. El embudo ────────────────────────────────────────────────────────────
// Barras horizontales en vez de la silueta de embudo clásica: la caída entre
// pasos es un NÚMERO que hay que poder leer, no una forma que hay que
// interpretar. Cada barra muestra dos cosas: los que siguieron y, al lado, los que
// se fueron al entrar a ese paso. La peor caída es lo único que va con color.

function Embudo({ pasos, cargando }: { pasos: WizardFunnelStep[]; cargando: boolean }) {
  const total = pasos[0]?.sessions ?? 0
  const peor = pasos.find((p) => p.peorPaso)

  return (
    <Card
      title="Dónde se cae la gente"
      subtitle={peor ? `La peor caída está al entrar a "${nombrePaso(peor.stepName)}": se va el ${num(peor.pctCaida)}% de los que venían.` : 'Cada paso, contra el total que entró al wizard.'}
    >
      {cargando ? <ChartSkeleton alto={280} /> : pasos.length === 0 ? (
        <Empty text="Todavía no hay visitas al wizard en este período." />
      ) : (
        <ol className="co-embudo">
          {pasos.map((p, i) => {
            const pctDelTotal = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)
            const ancho = pctDelTotal(p.sessions)
            const antes = i > 0 ? pctDelTotal(pasos[i - 1].sessions) : ancho
            return (
              <li key={p.step} data-peor={p.peorPaso ? '' : undefined}>
                <span className="co-paso">{p.step + 1}. {nombrePaso(p.stepName)}</span>
                <span className="co-caida">{i > 0 && p.perdidos > 0 && <>−{num(p.perdidos)}<em> {p.perdidos === 1 ? 'persona' : 'personas'}</em> ({num(p.pctCaida)}%)</>}</span>
                <span className="co-cuantos"><b>{num(p.sessions)}</b><small>{num(p.pctDelTotal)}%</small></span>
                {/* El primer tramo es quién siguió; el segundo, quién se fue al entrar a este paso. */}
                <span className="co-tramo" aria-hidden="true"><i style={{ width: `${ancho}%` }} />{antes > ancho && <u style={{ width: `${antes - ancho}%` }} />}</span>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}

// ─── 2. Los datos más pesados ────────────────────────────────────────────────

function Friccion({ datos, cargando }: { datos: WizardFriction | null; cargando: boolean }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const campos = datos?.campos ?? []

  return (
    <Card
      title="Qué dato le cuesta más a la gente"
      subtitle="Fricción de 0 a 100: junta errores de validación, tiempo, abandono y reintentos. Tocá una fila para ver de dónde sale el número."
      noPad
    >
      {cargando ? (
        <Loader />
      ) : campos.length === 0 ? (
        // Un ranking vacío es ambiguo, así que se dice POR QUÉ está vacío: no
        // es lo mismo "nadie completó nada todavía" que "hay datos pero son
        // pocos para sacar conclusiones".
        <Empty
          text={
            (datos?.insuficientes ?? 0) > 0
              ? `${datos!.insuficientes} ${datos!.insuficientes === 1 ? 'campo ya tiene' : 'campos ya tienen'} datos, pero ninguno llegó todavía a las ${datos!.muestraMinima} personas que hacen falta para que el número signifique algo.`
              : 'Todavía nadie completó campos del formulario en este período. Pasar de paso sin tocar ningún campo no genera datos acá.'
          }
        />
      ) : (
        <div className="co-friccion">
          <Table
            head={['Campo', 'Paso', 'Fricción', 'Mediana', 'Con error', 'Abandonos', 'Personas']}
            alignRight={[2, 3, 4, 5, 6]}
            rows={campos.map((c) => ({
              key: c.field,
              onClick: () => setAbierto(abierto === c.field ? null : c.field),
              movil: {
                titulo: nombreCampo(c.field),
                detalle: [`${nombrePaso(c.stepName)} · mediana ${c.medianaSegundos}s`, `${c.sesionesConError} con error · ${c.sesionesAbandonadas} ${c.sesionesAbandonadas === 1 ? 'abandono' : 'abandonos'}`],
                derecha: <BarraFriccion valor={c.indiceFriccion} />,
                pie: abierto === c.field ? <Desglose campo={c} /> : undefined,
              },
              cells: [
                <span key="c" className={abierto === c.field ? 'sa-fuerte co-elegido' : 'sa-fuerte'}>{nombreCampo(c.field)}</span>,
                nombrePaso(c.stepName),
                <BarraFriccion key="f" valor={c.indiceFriccion} />,
                `${c.medianaSegundos}s`,
                <PctSobre key="e" parte={c.sesionesConError} total={c.sesiones} />,
                <PctSobre key="a" parte={c.sesionesAbandonadas} total={c.sesiones} />,
                c.sesiones,
              ],
            }))}
          />
          {abierto && <div className="sa-solo-compu"><Desglose campo={campos.find((c) => c.field === abierto)!} /></div>}
        </div>
      )}
    </Card>
  )
}

// El número solo no dice nada: 62 puede ser "todos se equivocan" o "todos
// tardan". El desglose evita que el índice sea una caja negra en la que hay
// que confiar a ciegas.
function Desglose({ campo }: { campo: WizardFieldFriction }) {
  const partes = [
    { label: 'Errores de validación', value: campo.desglose.errores },
    { label: 'Tiempo en el campo', value: campo.desglose.lentitud },
    { label: 'Abandonos ahí', value: campo.desglose.abandono },
    { label: 'Reintentos', value: campo.desglose.reintentos },
  ].filter((p) => p.value > 0)

  return (
    <div className="co-desglose">
      <h3 className="sa-subtitulo">De qué está hecho el {num(campo.indiceFriccion)} de «{nombreCampo(campo.field)}»</h3>
      {partes.length === 0
        ? <p className="sa-nota">Este campo no muestra fricción medible.</p>
        : <BarDistribution partes items={partes.map((p) => ({ ...p, tono: 'var(--co-barra)' }))} formatValue={(n) => `${num(n)} pts`} />}
      <p className="sa-nota">
        Sobre {campo.sesiones} personas que tocaron el campo · {num(campo.reintentosPromedio)} ediciones promedio
      </p>
    </div>
  )
}

function BarraFriccion({ valor }: { valor: number }) {
  // Tres tramos, y el número siempre al lado: el color solo no puede ser el
  // que carga el significado.
  const tono = valor >= 50 ? 'red' : valor >= 25 ? 'amber' : undefined
  return (
    <span className="co-indice" data-tono={tono}>
      <u aria-hidden="true"><i style={{ width: `${Math.min(valor, 100)}%` }} /></u>
      <b>{num(valor)}</b>
    </span>
  )
}

function PctSobre({ parte, total }: { parte: number; total: number }) {
  const pct = total > 0 ? Math.round((parte / total) * 100) : 0
  return (
    <span>{parte} <span className="sa-apagado">({pct}%)</span></span>
  )
}

// ─── 3. Orbi dentro del wizard ───────────────────────────────────────────────

function SeccionIa({ ia, cargando, temas, sinClasificar, rango }: {
  ia: import('@/lib/platform/api').WizardAiOverview | null
  cargando: boolean
  temas: { topic: string; turnos: number; pctBienRespondidas: number }[]
  sinClasificar: number
  rango: 7 | 30 | 90 | 180
}) {
  if (cargando) return <Card title="Orbi en el wizard"><ChartSkeleton alto={200} /></Card>
  if (!ia || ia.turnos === 0) {
    return (
      <Card title="Orbi en el wizard">
        <Empty text="Nadie le escribió a Orbi en este período." />
      </Card>
    )
  }

  const diferencia = Math.round((ia.conversionConOrbi - ia.conversionSinOrbi) * 10) / 10

  return (
    <>
      <div className="sa-ancho-y-lado sa-parejo">
      <Card
        title="Orbi en el wizard"
        subtitle="La conversión comparada es la única métrica que dice si vale la pena."
      >
        <div className="co-cuatro"><Grid small>
          <Kpi label="Preguntas totales" value={num(ia.turnos)} hint={`${num(ia.turnosPorSesion)} por persona que lo usó`} />
          <Kpi label="Abrieron el panel" value={num(ia.aperturas)} hint={`${ia.sesionesConOrbi} llegaron a escribir`} />
          <Kpi
            label="Conversión con Orbi"
            value={`${num(ia.conversionConOrbi)}%`}
            accent={diferencia > 0}
            hint={`Sin Orbi: ${num(ia.conversionSinOrbi)}% · ${diferencia >= 0 ? '+' : ''}${num(diferencia)} puntos`}
          />
          <Kpi label="Respuesta (mediana)" value={`${(ia.latenciaP50Ms / 1000).toFixed(1).replace('.', ',')}s`} hint={`El 5% más lento: ${(ia.latenciaP95Ms / 1000).toFixed(1).replace('.', ',')}s`} />
        </Grid></div>

        <div className="co-senales">
          <Renglon
            titulo="Sugerencias que sobrevivieron"
            detalle={`${ia.sugerenciasAplicadas} aplicadas · ${ia.sugerenciasPisadas} pisadas a mano después`}
            derecha={<strong className="sa-monto">{num(ia.pctSugerenciasQueSobrevivieron)}%</strong>}
          />
          <Renglon
            titulo="Votos de los usuarios"
            detalle="Vota poca gente: leelo como señal de los casos fuertes, no como promedio"
            derecha={(
              <span className="co-votos">
                <span><ThumbsUp size={15} strokeWidth={2} aria-hidden="true" /> {ia.pulgarArriba}<span className="sa-oculto"> a favor</span></span>
                <span><ThumbsDown size={15} strokeWidth={2} aria-hidden="true" /> {ia.pulgarAbajo}<span className="sa-oculto"> en contra</span></span>
              </span>
            )}
          />
        </div>
      </Card>

      <Card
        title="De qué le habla la gente a Orbi"
        subtitle={sinClasificar > 0 ? `${sinClasificar} preguntas todavía sin clasificar (se etiquetan de madrugada).` : undefined}
        noPad
      >
        {temas.length === 0 ? (
          <Empty text="Todavía no hay preguntas clasificadas." />
        ) : (
          <Table
            head={['Tema', 'Preguntas', 'Bien respondidas']}
            alignRight={[1, 2]}
            rows={temas.map((t) => {
              const bien = <Chip text={`${num(t.pctBienRespondidas)}%`} tone={t.pctBienRespondidas >= 70 ? 'green' : t.pctBienRespondidas >= 40 ? 'amber' : 'red'} dot />
              const tema = TEMAS[t.topic] ?? t.topic
              return {
                key: t.topic,
                movil: { titulo: <span className="co-entero">{tema}</span>, detalle: `${t.turnos} ${t.turnos === 1 ? 'pregunta' : 'preguntas'}`, derecha: <span className="sa-apilado">{bien}<span className="sa-hora">bien respondidas</span></span> },
                cells: [<span key="t" className="sa-fuerte">{tema}</span>, t.turnos, bien],
              }
            })}
          />
        )}
      </Card>
      </div>

      <UltimasPreguntas rango={rango} />
    </>
  )
}

// Leer 20 preguntas reales enseña más que cualquier gráfico. Van al final
// porque son el detalle, no el titular.
function UltimasPreguntas({ rango }: { rango: 7 | 30 | 90 | 180 }) {
  const { data, loading } = useFetch(() => platformApi.wizardAiQuestions(rango), [rango])

  if (loading) return <Card title="Últimas preguntas"><Loader /></Card>

  const voto = (rating: number | null) => (rating === 1
    ? <span title="A favor" className="co-voto"><ThumbsUp size={15} strokeWidth={2} aria-label="A favor" /></span>
    : rating === -1 ? <span title="En contra" className="co-voto sa-falta"><ThumbsDown size={15} strokeWidth={2} aria-label="En contra" /></span> : null)

  return (
    <Card title="Últimas preguntas" subtitle="Con mail y teléfono tapados automáticamente. Nunca se guarda lo que la gente tipea en el formulario." noPad>
      <Table
        head={['Pregunta', 'Paso', 'Tema', '¿Respondió?', 'Voto']}
        alignRight={[3, 4]}
        rows={(data ?? []).map((q) => {
          const paso = q.stepName ? nombrePaso(q.stepName) : '—'
          const tema = q.topic ? (TEMAS[q.topic] ?? q.topic) : 'sin clasificar'
          const bien = q.answeredWell === null ? null : <Chip text={q.answeredWell ? 'Sí' : 'No'} tone={q.answeredWell ? 'green' : 'red'} dot />
          return {
            key: q.id,
            movil: {
              titulo: <span className="co-entero co-pregunta">{q.question}</span>,
              detalle: `${paso} · ${tema}`,
              derecha: q.answeredWell === false || q.rating ? <span className="sa-apilado">{q.answeredWell === false && <Chip text="No respondió" tone="red" dot />}{voto(q.rating)}</span> : undefined,
            },
            cells: [
              <span key="q" className="co-pregunta">{q.question}</span>,
              paso,
              <span key="t" className={q.topic ? undefined : 'sa-apagado'}>{tema}</span>,
              bien ?? '—',
              voto(q.rating) ?? '—',
            ],
          }
        })}
      />
    </Card>
  )
}
