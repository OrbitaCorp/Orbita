// Reglas de reserva: la pantalla más propia de Turnos. Todo lo que decide
// cuándo y cómo puede reservar un cliente (anticipación, grilla, seña,
// cancelación, lista de espera). Las reglas están definidas en reglas.tsx y se
// ven en palabras, en renglones o en tablero (ReglasFormas.tsx), como elija cada
// persona. En palabras, al lado va "Así lo ve tu cliente": traduce cada elección
// a lo que va a leer el que reserva.
//
// En la demo casi todo se "guarda" en memoria. Las excepciones son la cuenta de
// clientes con sus beneficios y la política de cancelación y llegadas tarde:
// eso vive en el negocio de la demo (datos/negocio.ts) y el sitio, la reserva,
// "Mis turnos" y los Términos lo leen de ahí.
//
// En un negocio real todo va a la config de Turnos (origen.reglas): lo que el
// motor aplica en sus columnas (anticipación, margen, confirmación, seña en
// porcentaje o de monto fijo, cancelación, reprogramación, tope por persona y lista de espera)
// y lo demás en su `datos` (datosConfig.ts): la grilla, que el motor aplica
// como paso de cada agenda, y lo que lee el sitio (elegir profesional, datos
// del paciente, tolerancia, seña fuera de plazo, cuenta de clientes). Dos
// cosas no se muestran con la API porque el motor no las hace: pedir seña a
// quien faltó y el tiempo para aceptar un lugar de la lista de espera (el
// motor se lo da al primero en el acto).
//
// Con la API nada sale de la demo (03/12): lo que el negocio nunca guardó toma
// los valores de fábrica, no lo que haya quedado en el navegador; el ejemplo
// de la seña y la vista previa usan sus servicios y la fecha de hoy; y no se
// promete lo que un negocio real todavía no tiene: la seña se cobra online solo
// si el negocio lo prende en Pagos (Mercado Pago), la confirmación llega por email y la cuenta de
// clientes no tiene beneficios (es la de la tienda, con "Mis turnos").
import { useEffect, useState, type ReactNode } from 'react'
import { CalendarClock } from 'lucide-react'
import { esSalud, pesos, duracionTxt, horaTxt } from '@/modules/turnos/datos'
import { BENEFICIOS_INICIALES, POLITICA_INICIAL, plazoTxt, politicaTxt, useNegocioDemo, type BeneficiosCuenta, type PoliticaReserva } from '@/modules/turnos/datos/negocio'
import { DIAS } from '@/modules/turnos/datos'
import { AHORA as AHORA_PANEL } from '@/modules/turnos/horario'
import { fechaDe, indiceDia } from '@/modules/turnos/datos/agenda'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { Encabezado, Mas, BotonBorde, Vacio, type PropsTab } from './ui'
import { BarraGuardar, useBorrador } from '@/design-system/reservas/piezas'
import { SkeletonVista } from '@/design-system/reservas/skeleton'
import { useOrigenTurnos, type EscrituraReglas } from '@/modules/turnos/datos/origen'
import type { ReglasApi } from '@/modules/turnos/datos/origen/mapear'
import type { ExtrasReglas } from '@/modules/turnos/datos/origen/datosConfig'
import { vozDe } from './datos'
import { gruposDeReglas, type Reglas, type ServicioEjemplo } from './reglas'
import { CSS_REGLAS, ReglasFormas } from './ReglasFormas'
import { useForma } from '../VerComo'

const CSS = `
  .tuc-politica p { margin: 0; font-size: 13.5px; line-height: 1.6; color: var(--color-body); text-wrap: pretty; }
  .tuc-politica p + p { margin-top: 8px; }
  .tuc-leen { padding: 8px 22px; }
  .tuc-politica + .rv-btn { margin-bottom: 4px; }
  .tuc-resumen { overflow: hidden; }
  .tuc-resumen > h2 { margin: 0; padding: 14px 16px; font-size: 14px; font-weight: 600; color: var(--color-text); }
  .tuc-resumen-lineas { margin: 0; padding: 14px 18px; display: grid; gap: 8px; font-size: 13px; line-height: 1.5; color: var(--color-body); }
  .tuc-resumen-lineas p { margin: 0; }
  .tuc-res-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, 400px); gap: 20px; align-items: start; }
  .tuc-res-resumen { position: sticky; top: 16px; }
  @media (max-width: 1024px) {
    .tuc-res-split { grid-template-columns: minmax(0, 1fr); }
    .tuc-res-resumen { position: static; }
  }
`

type PropsReglas = PropsTab & {
  /** Con la API: los servicios activos del negocio. Sin ellos, los de ejemplo del rubro. */
  servicios?: ServicioEjemplo[]
}

export default function Reservas(props: PropsReglas) {
  const { reglas } = useOrigenTurnos()
  return reglas ? <ReservasApi {...props} reglas={reglas} /> : <FormReglas {...props} />
}

/** Con la API: trae las reglas guardadas antes de mostrar el formulario. */
function ReservasApi({ reglas, ...props }: PropsReglas & { reglas: EscrituraReglas }) {
  const { rubro } = props
  const [estado, setEstado] = useState<{ guardadas: { reglas: ReglasApi; extras: Partial<ExtrasReglas> } | null; error: string | null }>({ guardadas: null, error: null })
  const [vuelta, setVuelta] = useState(0)
  // Una vez por rubro y por intento: el rubro cambia de objeto al guardar otras pantallas.
  const clave = rubro.key
  useEffect(() => {
    let vivo = true
    reglas.leer(rubro).then(
      guardadas => { if (vivo) setEstado({ guardadas, error: null }) },
      (e: unknown) => { if (vivo) setEstado({ guardadas: null, error: e instanceof Error && e.message ? e.message : 'No pudimos traer las reglas.' }) },
    )
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reglas, clave, vuelta])
  if (estado.error) {
    return (
      <div className="rv-pagina">
        <Vacio Icon={CalendarClock} titulo="No pudimos abrir las reglas" accion={<BotonBorde onClick={() => { setEstado({ guardadas: null, error: null }); setVuelta(n => n + 1) }}>Reintentar</BotonBorde>}>{estado.error}</Vacio>
      </div>
    )
  }
  if (!estado.guardadas) return <SkeletonVista forma="formulario" nombre="Reglas de reserva" />
  return <FormReglas {...props} api={{ reglas, guardadas: estado.guardadas }} />
}

export function FormReglas({ rubro, avisar, servicios, api }: PropsReglas & { api?: { reglas: EscrituraReglas; guardadas: { reglas: ReglasApi; extras: Partial<ExtrasReglas> } } }) {
  const voz = vozDe(rubro)
  const salud = esSalud(rubro)
  const b = useBorrador<Reglas>(() => ({
    minAnt: salud ? 240 : 120, maxAnt: 30, buffer: rubro.familia === 'belleza' ? 5 : 0, grilla: 30,
    confirmacion: (rubro.sena > 0 ? 'auto' : salud ? 'manual' : 'auto') as 'auto' | 'manual',
    elegirRecurso: true, cualquiera: true,
    sena: rubro.sena > 0, senaTipo: 'pct' as 'pct' | 'fijo', senaPct: rubro.sena || 30, senaFijo: '5000',
    reprogramar: true, reproHoras: 12, reproMax: 2,
    limite: 2, espera: rubro.modo === 'profesional', esperaMin: 30, ausentes: true,
    // El motivo de la consulta va apagado en todos los rubros de salud (alcance en salud, 15/11).
    obraSocial: salud, dni: salud, motivo: false,
    ...(api ? (({ cancelaHasta, senaFijo, ...resto }) => { void cancelaHasta; return { ...resto, senaFijo: String(senaFijo) } })(api.guardadas.reglas) : {}),
    ...(api ? reglasDeExtras(api.guardadas.extras) : {}),
  }))
  const v = b.v
  const propios = api ? servicios ?? [] : []
  const ejemplo: ServicioEjemplo = propios.find(s => s.precio > 0) ?? propios[0] ?? rubro.servicios.find(s => s.precio > 0) ?? rubro.servicios[0]
  // Con la API, la misma cuenta que el motor (al peso, el fijo nunca pasa del precio); en la demo, redondeada a cientos.
  const senaMonto = v.senaTipo === 'fijo'
    ? Math.min(Number(v.senaFijo) || 0, ejemplo.precio || Infinity)
    : api ? Math.round(ejemplo.precio * v.senaPct / 100) : Math.round(ejemplo.precio * v.senaPct / 100 / 100) * 100

  // La cuenta de clientes. null = sin tocar: vale lo guardado en el negocio de la
  // demo (que llega del navegador recién después de hidratar, por eso no se copia
  // a un estado al montar).
  const { demo, guardar: guardarDemo } = useNegocioDemo()
  // Con la API no se escribe en el negocio de la demo: lo guardado queda acá, y el plazo de
  // cancelación sale de la config.
  const [baseApi, setBaseApi] = useState(() => {
    if (!api) return null
    const { extras, reglas: guardadas } = api.guardadas
    return {
      cuentas: extras.cuentas ?? BENEFICIOS_INICIALES,
      politica: { ...POLITICA_INICIAL, cancelaHasta: guardadas.cancelaHasta, ...(extras.tolerancia !== undefined ? { tolerancia: extras.tolerancia } : {}), ...(extras.senaFueraDePlazo ? { senaFueraDePlazo: extras.senaFueraDePlazo } : {}) },
    }
  })
  const cuentasGuardadas = baseApi?.cuentas ?? demo.cuentas
  const politicaGuardada = baseApi?.politica ?? demo.politica
  const [guardando, setGuardando] = useState(false)
  const [cuentasBorrador, setCuentasBorrador] = useState<BeneficiosCuenta | null>(null)
  const cuentas = cuentasBorrador ?? cuentasGuardadas
  const cuentasDirty = cuentasBorrador !== null && JSON.stringify(cuentasBorrador) !== JSON.stringify(cuentasGuardadas)
  const ponerCuenta = (cambio: Partial<BeneficiosCuenta>) => setCuentasBorrador({ ...cuentas, ...cambio })

  // La política de cancelación y llegadas tarde: mismo patrón que la cuenta.
  const [politicaBorrador, setPoliticaBorrador] = useState<PoliticaReserva | null>(null)
  const politica = politicaBorrador ?? politicaGuardada
  const politicaDirty = politicaBorrador !== null && JSON.stringify(politicaBorrador) !== JSON.stringify(politicaGuardada)
  const ponerPolitica = (cambio: Partial<PoliticaReserva>) => setPoliticaBorrador({ ...politica, ...cambio })
  const textos = politicaTxt(politica, { real: !!api })
  const copiarPolitica = () => {
    const texto = `Cambios y cancelaciones\n${textos.cambios}\n\nLlegadas tarde\n${textos.tarde}`
    navigator.clipboard?.writeText(texto).then(() => avisar('Política copiada', 'Pegala donde quieras: WhatsApp, Instagram o un cartel.'), () => avisar('No se pudo copiar', 'Seleccioná el texto y copialo a mano.'))
  }

  const seAplica = cuentasDirty || politicaDirty
  // Una seña fija necesita un monto: en $0 no se deja guardar.
  const senaFijaSinMonto = v.sena && v.senaTipo === 'fijo' && !(Number(v.senaFijo) > 0)
  const guardarEnApi = async ({ reglas }: NonNullable<typeof api>) => {
    setGuardando(true)
    try {
      await reglas.guardar({
        minAnt: v.minAnt, maxAnt: v.maxAnt, buffer: v.buffer, confirmacion: v.confirmacion, sena: v.sena, senaTipo: v.senaTipo, senaPct: v.senaPct, senaFijo: Number(v.senaFijo) || 0,
        reprogramar: v.reprogramar, reproHoras: v.reproHoras, reproMax: v.reproMax, limite: v.limite, espera: v.espera,
        cancelaHasta: politica.cancelaHasta,
      }, {
        grilla: v.grilla, elegirRecurso: v.elegirRecurso, cualquiera: v.cualquiera, campos: { obraSocial: v.obraSocial, dni: v.dni, motivo: v.motivo },
        tolerancia: politica.tolerancia, senaFueraDePlazo: politica.senaFueraDePlazo, cuentas,
      }, rubro)
    } catch (e) {
      avisar('No se guardaron las reglas', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
      setGuardando(false)
      return
    }
    setGuardando(false)
    b.guardar()
    setBaseApi({ cuentas, politica })
    setCuentasBorrador(null); setPoliticaBorrador(null)
    avisar('Reglas guardadas', 'Ya valen para las reservas nuevas de tu sitio.')
  }
  const guardar = () => {
    if (api) { void guardarEnApi(api); return }
    b.guardar()
    if (seAplica) guardarDemo({ cuentas, politica })
    setCuentasBorrador(null); setPoliticaBorrador(null)
    avisar('Reglas guardadas', seAplica ? 'Lo que cambiaste de la política y de la cuenta ya se ve en tu página. El resto es una demo.' : `Es una demo: tus ${voz.clientes} no ven ningún cambio.`)
  }
  const descartar = () => { b.descartar(); setCuentasBorrador(null); setPoliticaBorrador(null) }

  const { forma, verComo } = useForma('reglas')
  const grupos = gruposDeReglas({ rubro, real: !!api, v, set: b.set, politica, ponerPolitica, cuentas, ponerCuenta, ejemplo, senaMonto })
  const conVista = forma === 'palabras'

  return (
    <div className="rv-pagina">
      <style>{CSS}{CSS_REGLAS}</style>
      <Encabezado titulo="Reglas de reserva" />
      {verComo}

      <div className={conVista ? 'tuc-res-split' : undefined}>
        <div className="tur">
          <ReglasFormas forma={forma} grupos={grupos} />
          <div className="tuf-pieza tuc-leen">
            <Mas titulo={`Lo que leen tus ${voz.clientes}`}>
              <div className="tuc-politica">
                <p>{textos.cambios}</p>
                <p>{textos.tarde}</p>
              </div>
              <BotonBorde style={{ marginTop: 12 }} onClick={copiarPolitica}>Copiar el texto</BotonBorde>
            </Mas>
          </div>
        </div>

        {conVista && <aside className="tuc-res-resumen" aria-label="Así lo ve tu cliente">
          <Resumen v={v} rubro={rubro} ejemplo={ejemplo} senaMonto={senaMonto} politica={politica} motor={!!api} />
        </aside>}
      </div>

      <BarraGuardar cambiado={b.cambiado || seAplica} onDescartar={descartar} onGuardar={guardar}
        motivo={guardando ? 'Guardando…' : senaFijaSinMonto ? 'Poné el monto de la seña.' : undefined} />
    </div>
  )
}

/** Lo de `datos` en la forma del formulario. */
function reglasDeExtras(e: Partial<ExtrasReglas>): Partial<Reglas> {
  return Object.fromEntries(Object.entries({
    grilla: e.grilla, elegirRecurso: e.elegirRecurso, cualquiera: e.cualquiera,
    obraSocial: e.campos?.obraSocial, dni: e.campos?.dni, motivo: e.campos?.motivo,
  }).filter(([, x]) => x !== undefined))
}

const AHORA = 10 * 60 // la demo "está" a las 10:00

// Tarjeta que imita el paso de elegir horario del sitio público, con lo que
// más importa de las reglas: confirmación, seña y cancelación. Pinta con los colores del sitio del negocio
// (tema.ts) para que se sienta "del otro lado del mostrador".
function Resumen({ v, rubro, ejemplo, senaMonto, politica, motor }: { v: Reglas; rubro: PropsTab['rubro']; ejemplo: ServicioEjemplo; senaMonto: number; politica: PoliticaReserva; motor: boolean }) {
  const voz = vozDe(rubro)
  const t = temaDe(rubro)
  const paso = v.grilla
  const slots = Array.from({ length: 12 }, (_, i) => 9 * 60 + i * paso).filter(m => m <= 19 * 60).slice(0, 9)
  const primero = (motor ? AHORA_PANEL : AHORA) + v.minAnt
  const fuera = politica.senaFueraDePlazo === 'se-pierde' ? 'la seña no se devuelve' : 'la seña te queda a favor'
  // Hoy y los cuatro días que siguen, con la fecha del panel (la de la demo o la de hoy).
  const dias = [0, 1, 2, 3, 4].map(d => (d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `${DIAS[indiceDia(d)].slice(0, 3)} ${fechaDe(d).getDate()}`))
  const lineas: ReactNode[] = [
    v.confirmacion === 'auto' ? <>Tu {voz.turno} queda <b>confirmado al instante</b>.</> : motor ? <>El negocio <b>confirma tu {voz.turno}</b> y te avisa por email.</> : <>El negocio <b>confirma tu {voz.turno}</b> por WhatsApp.</>,
  ]
  if (v.sena) lineas.push(motor ? <>Lleva una <b>seña de {pesos(senaMonto)}</b>, que pagás con Mercado Pago o coordinás con el negocio.</> : <>Para reservar pagás una <b>seña de {pesos(senaMonto)}</b> con Mercado Pago.</>)
  lineas.push(<>Cancelás sin cargo <b>{plazoTxt(politica.cancelaHasta)}</b>{v.sena ? <>; {politica.cancelaHasta > 0 ? 'después' : 'si faltás'}, {fuera}</> : ''}.</>)

  return (
    <div className="rv-card tuc-resumen">
      <h2>Así lo ve tu {voz.cliente}</h2>
      <div style={{ background: t.c.bg, color: t.c.body, padding: 18, fontFamily: t.fb }}>
        <div style={{ fontFamily: t.fh, fontSize: 20, fontWeight: 700, color: t.c.text, textTransform: t.mayus ? 'uppercase' : 'none', lineHeight: 1.1 }}>Elegí día y horario</div>
        <div style={{ fontSize: 12.5, color: t.c.muted, marginTop: 4 }}>{ejemplo.nombre} · {duracionTxt(ejemplo.duracion)}</div>
        <div aria-hidden style={{ display: 'flex', gap: 6, marginTop: 14, overflow: 'hidden' }}>
          {dias.map((d, i) => {
            const fuera = i === 0 && primero > 19 * 60
            return <span key={d} style={{ flex: '0 0 auto', padding: '7px 10px', borderRadius: t.radio, fontSize: 12, fontWeight: 600, background: i === 0 ? t.c.primary : t.c.surfaceAlt, color: i === 0 ? t.c.onPrimary : t.c.body, opacity: fuera ? 0.4 : 1 }}>{d}</span>
          })}
        </div>
        <div aria-hidden style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 12 }}>
          {slots.map(m => {
            const no = m < primero
            return <span key={m} style={{ textAlign: 'center', padding: '8px 0', borderRadius: t.radio, fontSize: 12.5, fontWeight: 600, fontFamily: 'var(--rv-mono)', border: `1px solid ${t.c.border}`, color: no ? t.c.muted : t.c.text, background: no ? 'transparent' : t.c.surface, textDecoration: no ? 'line-through' : 'none', opacity: no ? 0.55 : 1 }}>{horaTxt(m)}</span>
          })}
        </div>
      </div>
      <div className="tuc-resumen-lineas">{lineas.map((txt, i) => <p key={i}>{txt}</p>)}</div>
      <div style={{ padding: '0 16px 16px' }}>
        <span aria-hidden style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 42, borderRadius: t.radio, background: t.c.primary, color: t.c.onPrimary, fontFamily: t.fb, fontWeight: 700, fontSize: 14 }}>
          {v.sena ? 'Pagar seña y confirmar' : `Confirmar ${voz.turno}`}
        </span>
      </div>
    </div>
  )
}
