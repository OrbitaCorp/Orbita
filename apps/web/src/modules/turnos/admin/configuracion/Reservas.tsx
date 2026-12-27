// Reglas de reserva: la pantalla más propia de Turnos. Todo lo que decide
// cuándo y cómo puede reservar un cliente (anticipación, grilla, seña,
// cancelación, lista de espera). A la derecha, "Así lo ve tu cliente" traduce
// cada elección a lo que va a leer el que reserva: es la mejor forma de que el
// dueño entienda qué está configurando sin leer ayudas. A la izquierda, en
// pantallas anchas, el índice con lo elegido en cada apartado (Indice.tsx).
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
import { Encabezado, SecCard, Segmentado, Selector, Campo, Dos, FilaSwitch, Divisor, Mas, BotonBorde, Rotulo, OpcionTarjeta, Vacio, type PropsTab } from './ui'
import { BarraGuardar, useBorrador } from '@/design-system/reservas/piezas'
import { SkeletonVista } from '@/design-system/reservas/skeleton'
import { useOrigenTurnos, type EscrituraReglas } from '@/modules/turnos/datos/origen'
import type { ReglasApi } from '@/modules/turnos/datos/origen/mapear'
import type { ExtrasReglas } from '@/modules/turnos/datos/origen/datosConfig'
import { vozDe, cap } from './datos'
import { CSS_INDICE, Indice, type Apartado } from './Indice'

const ANT_MIN = [{ id: 0, label: 'Sin mínimo' }, { id: 60, label: '1 hora' }, { id: 120, label: '2 horas' }, { id: 240, label: '4 horas' }, { id: 720, label: '12 horas' }, { id: 1440, label: '1 día' }]
const ANT_MAX = [{ id: 7, label: '1 semana' }, { id: 14, label: '2 semanas' }, { id: 30, label: '30 días' }, { id: 60, label: '2 meses' }, { id: 90, label: '3 meses' }]
const CANCEL_H = [{ id: 2, label: '2 horas antes' }, { id: 6, label: '6 horas antes' }, { id: 12, label: '12 horas antes' }, { id: 24, label: '24 horas antes' }, { id: 48, label: '48 horas antes' }]
// Hasta cuándo se cancela sin cargo, en horas antes del turno (0 = hasta último momento).
const PLAZOS = [0, 2, 6, 12, 24, 48, 72].map(h => ({ id: h, label: h === 0 ? 'Hasta último momento' : h < 48 ? `${h} horas antes` : `${h / 24} días antes` }))
const FUERA: { id: PoliticaReserva['senaFueraDePlazo']; label: string }[] = [{ id: 'se-pierde', label: 'No se devuelve' }, { id: 'queda-a-favor', label: 'Queda a favor para otro turno' }]
const TOLERANCIAS = [0, 5, 10, 15, 20, 30].map(m => ({ id: m, label: m ? `${m} min` : 'Sin tolerancia' }))
const LIMITE = [{ id: 0, label: 'Sin límite' }, { id: 1, label: '1 a la vez' }, { id: 2, label: '2 a la vez' }, { id: 3, label: '3 a la vez' }, { id: 5, label: '5 a la vez' }]
const BIENVENIDA = [0, 5, 10, 15, 20].map(p => ({ id: p, label: p ? `${p}% de descuento` : 'No ofrecer' }))
const SELLOS = [0, 5, 6, 8, 10].map(n => ({ id: n, label: n ? `Premio a los ${n} sellos` : 'No ofrecer' }))
/** Con la API puede venir un valor que no está en la lista (cargado de otro lado): se suma para no mostrar otro. */
const conActual = (opciones: { id: number; label: string }[], valor: number, label: string) =>
  (opciones.some(o => o.id === valor) ? opciones : [...opciones, { id: valor, label }].sort((a, b) => a.id - b.id))

const CSS = `
  .tuc-politica p { margin: 0; font-size: 13.5px; line-height: 1.6; color: var(--color-body); text-wrap: pretty; }
  .tuc-politica p + p { margin-top: 8px; }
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

interface Reglas {
  minAnt: number; maxAnt: number; buffer: number; grilla: number; confirmacion: 'auto' | 'manual'; elegirRecurso: boolean; cualquiera: boolean
  sena: boolean; senaTipo: 'pct' | 'fijo'; senaPct: number; senaFijo: string
  reprogramar: boolean; reproHoras: number; reproMax: number; limite: number; espera: boolean; esperaMin: number; ausentes: boolean
  obraSocial: boolean; dni: boolean; motivo: boolean
}

/** Un servicio para el ejemplo de la seña y la vista previa. */
interface ServicioEjemplo { nombre: string; precio: number; duracion: number }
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
  const grillas = [15, 30, 60]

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

  const elegido = (opciones: { id: number; label: string }[], valor: number, si: string) => opciones.find(o => o.id === valor)?.label ?? si
  const minimo = elegido(ANT_MIN, v.minAnt, `${v.minAnt} min`)
  const pedidos = [v.obraSocial && 'Obra social', v.dni && 'DNI', v.motivo && 'Motivo'].filter(Boolean).join(', ')
  const apartados: Apartado[] = [
    { id: 'regla-cuando', titulo: 'Cuándo se puede reservar', valor: v.minAnt ? `Hasta ${minimo} antes` : 'Hasta último momento' },
    { id: 'regla-confirmacion', titulo: 'Confirmación', valor: v.confirmacion === 'auto' ? 'Automática' : 'La revisás vos' },
    ...(api ? [] : [{ id: 'regla-cuenta', titulo: 'Cuenta y beneficios', valor: cuentas.activo ? 'Opcional' : 'Sin cuenta' }]),
    { id: 'regla-quien', titulo: rubro.modo === 'profesional' ? `Elegir ${voz.recurso}` : 'Asignación de espacios', valor: rubro.modo === 'profesional' ? (v.elegirRecurso ? 'Elige quien reserva' : 'Lo asigna la agenda') : v.elegirRecurso ? 'Automática' : 'A mano' },
    { id: 'regla-sena', titulo: 'Seña', valor: !v.sena ? 'No se pide' : v.senaTipo === 'pct' ? `${v.senaPct}% del precio` : pesos(Number(v.senaFijo) || 0) },
    { id: 'regla-cancelar', titulo: 'Cancelaciones y cambios', valor: elegido(PLAZOS, politica.cancelaHasta, `${politica.cancelaHasta} horas antes`) },
    { id: 'regla-limites', titulo: 'Límites y lista de espera', valor: `${elegido(LIMITE, v.limite, `${v.limite} a la vez`)}${v.espera ? ', con espera' : ''}` },
    ...(salud ? [{ id: 'regla-datos', titulo: 'Datos del paciente', valor: pedidos || 'No se piden' }] : []),
  ]

  return (
    <div className="rv-pagina">
      <style>{CSS}{CSS_INDICE}</style>
      <Encabezado titulo="Reglas de reserva" />

      <div className="tuc-res-split">
        <div className="tuc-libro">
        <Indice apartados={apartados} etiqueta="Apartados de las reglas" />
        <div className="tuc-hoja">

          <SecCard id="regla-cuando" titulo="Cuándo se puede reservar">
            <Dos>
              <Selector label="Anticipación mínima" valor={v.minAnt} opciones={conActual(ANT_MIN, v.minAnt, `${v.minAnt} min`)} onChange={x => b.set('minAnt', x)} />
              <Selector label="Hasta cuánto antes" valor={v.maxAnt} opciones={conActual(ANT_MAX, v.maxAnt, `${v.maxAnt} días`)} onChange={x => b.set('maxAnt', x)} />
            </Dos>
            <Rotulo>Horarios disponibles cada</Rotulo>
            <Segmentado label="Horarios disponibles cada" valor={v.grilla} onChange={x => b.set('grilla', x)} opciones={grillas.map(g => ({ id: g, label: duracionTxt(g) }))} />
            <div style={{ height: 16 }} />
            <Rotulo>Margen entre {voz.turnos}</Rotulo>
            <Segmentado label={`Margen entre ${voz.turnos}`} valor={v.buffer} onChange={x => b.set('buffer', x)} opciones={[...new Set([0, 5, 10, 15, v.buffer])].sort((x, y) => x - y).map(m => ({ id: m, label: m ? `${m} min` : 'Sin margen' }))} />
          </SecCard>

          <SecCard id="regla-confirmacion" titulo="Confirmación">
            <div role="radiogroup" aria-label="Confirmación" className="rv-dos">
              <OpcionTarjeta activa={v.confirmacion === 'auto'} onClick={() => b.set('confirmacion', 'auto')} titulo="Automática" ayuda="Queda confirmado al instante." />
              <OpcionTarjeta activa={v.confirmacion === 'manual'} onClick={() => b.set('confirmacion', 'manual')} titulo="La reviso yo" ayuda="Queda pendiente hasta que lo aceptás." />
            </div>
          </SecCard>

          {/* En un negocio real no hay nada para elegir: se reserva sin registrarse. */}
          {!api && (
          <SecCard id="regla-cuenta" titulo={`Cuenta de ${voz.clientes} y beneficios`} bajada="Para reservar nunca hace falta registrarse.">
            <FilaSwitch titulo="Ofrecer una cuenta opcional" ayuda="Entra con su celular, sin contraseña." on={cuentas.activo} onChange={x => ponerCuenta({ activo: x })}>
              <Dos>
                <Selector label="Descuento de bienvenida" ayuda={`En el primer ${voz.turno} con cuenta.`} valor={cuentas.bienvenida} opciones={BIENVENIDA} onChange={x => ponerCuenta({ bienvenida: x })} />
                <Selector label="Tarjeta de sellos" valor={cuentas.sellos} opciones={SELLOS} onChange={x => ponerCuenta({ sellos: x })} />
              </Dos>
              <FilaSwitch titulo="Promos por WhatsApp" on={cuentas.promos} onChange={x => ponerCuenta({ promos: x })} />
            </FilaSwitch>
          </SecCard>
          )}

          <SecCard id="regla-quien" titulo={rubro.modo === 'profesional' ? `Elegir ${voz.recurso}` : 'Asignación de espacios'}>
            {rubro.modo === 'recurso' ? (
              <FilaSwitch titulo={`Asignar ${voz.recurso} automáticamente`} ayuda="Toma el primero que esté libre." on={v.elegirRecurso} onChange={x => b.set('elegirRecurso', x)} />
            ) : (
              <FilaSwitch titulo="Dejar elegir con quién atenderse" on={v.elegirRecurso} onChange={x => b.set('elegirRecurso', x)}>
                <FilaSwitch titulo="Mostrar la opción “Cualquiera”" ayuda="Muestra todos los horarios libres, sin importar quién atiende." on={v.cualquiera} onChange={x => b.set('cualquiera', x)} />
              </FilaSwitch>
            )}
          </SecCard>

          <SecCard id="regla-sena" titulo="Seña" bajada={api ? 'Se paga con Mercado Pago si prendés el cobro online en Pagos. Si no, la coordinás vos.' : 'Se paga con Mercado Pago al reservar.'}>
            <FilaSwitch titulo="Pedir seña para reservar" on={v.sena} onChange={x => b.set('sena', x)}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div>
                  <Rotulo>Tipo</Rotulo>
                  <Segmentado label="Tipo de seña" valor={v.senaTipo} onChange={x => b.set('senaTipo', x)} opciones={[{ id: 'pct', label: 'Porcentaje' }, { id: 'fijo', label: 'Monto fijo' }]} />
                </div>
                {v.senaTipo === 'pct' ? (
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <Rotulo htmlFor="tuc-sena">Porcentaje del precio: <span className="rv-num" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{v.senaPct}%</span></Rotulo>
                    <input id="tuc-sena" type="range" min={10} max={100} step={5} value={v.senaPct} onChange={e => b.set('senaPct', Number(e.target.value))} className="tuc-rango" />
                  </div>
                ) : (
                  <Campo label="Monto" value={v.senaFijo} onChange={x => b.set('senaFijo', x.replace(/\D/g, ''))} prefijo="$" style={{ flex: '1 1 160px', marginBottom: 0 }} />
                )}
              </div>
              <div className="tuc-ayuda" style={{ marginTop: 10 }}>Ejemplo: en “{ejemplo.nombre}” (<span className="rv-num">{pesos(ejemplo.precio)}</span>) la seña es <b className="rv-num" style={{ color: 'var(--color-text)' }}>{pesos(senaMonto)}</b>.</div>
            </FilaSwitch>
            {!api && (
              <>
                <Divisor />
                <FilaSwitch titulo="Pedir seña a quien faltó sin avisar" ayuda="En su próximo turno, aunque no le pidas a los demás." on={v.ausentes} onChange={x => b.set('ausentes', x)} />
              </>
            )}
          </SecCard>

          <SecCard id="regla-cancelar" titulo="Cancelaciones y cambios">
            <Dos>
              <Selector label="Se cancela sin cargo" ayuda={api ? 'A tiempo, le devolvés la seña.' : 'A tiempo, la seña se devuelve al mismo medio de pago.'} valor={politica.cancelaHasta} opciones={conActual(PLAZOS, politica.cancelaHasta, `${politica.cancelaHasta} horas antes`)} onChange={x => ponerPolitica({ cancelaHasta: x })} />
              <Selector label={politica.cancelaHasta > 0 ? 'Fuera de plazo o si falta, la seña…' : 'Si falta, la seña…'} valor={politica.senaFueraDePlazo} opciones={FUERA} onChange={x => ponerPolitica({ senaFueraDePlazo: x })} />
            </Dos>
            <FilaSwitch titulo="Permitir reprogramar" ayuda={`Desde el link del ${api ? 'email de confirmación' : 'recordatorio'}. La seña pasa al nuevo ${voz.turno}.`} on={v.reprogramar} onChange={x => b.set('reprogramar', x)}>
              <Dos>
                <Selector label="Hasta" valor={v.reproHoras} opciones={conActual(CANCEL_H, v.reproHoras, `${v.reproHoras} horas antes`)} onChange={x => b.set('reproHoras', x)} />
                <Selector label="Cuántas veces" valor={v.reproMax} opciones={conActual([1, 2, 3].map(n => ({ id: n, label: n === 1 ? '1 vez' : `${n} veces` })), v.reproMax, `${v.reproMax} veces`)} onChange={x => b.set('reproMax', x)} />
              </Dos>
            </FilaSwitch>
            <Divisor />
            <Rotulo>Tolerancia si llega tarde</Rotulo>
            <Segmentado label="Tolerancia si llega tarde" valor={politica.tolerancia} onChange={x => ponerPolitica({ tolerancia: x })} opciones={TOLERANCIAS} />
            <Mas titulo={`Lo que leen tus ${voz.clientes}`}>
              <div className="tuc-politica">
                <p>{textos.cambios}</p>
                <p>{textos.tarde}</p>
              </div>
              <BotonBorde style={{ marginTop: 12 }} onClick={copiarPolitica}>Copiar el texto</BotonBorde>
            </Mas>
          </SecCard>

          <SecCard id="regla-limites" titulo="Límites y lista de espera">
            <Selector label={`${cap(voz.turnos)} activos por ${voz.cliente}`} valor={v.limite} opciones={conActual(LIMITE, v.limite, `${v.limite} a la vez`)} onChange={x => b.set('limite', x)} />
            {api ? (
              <FilaSwitch titulo="Lista de espera" ayuda="Si alguien cancela, el primero de la lista se queda con el lugar y le avisamos." on={v.espera} onChange={x => b.set('espera', x)} />
            ) : (
              <FilaSwitch titulo="Lista de espera" ayuda="Si alguien cancela, le ofrecemos el lugar al primero por WhatsApp." on={v.espera} onChange={x => b.set('espera', x)}>
                <Rotulo>Tiempo para aceptar el lugar</Rotulo>
                <Segmentado label="Tiempo para aceptar el lugar" valor={v.esperaMin} onChange={x => b.set('esperaMin', x)} opciones={[15, 30, 60].map(m => ({ id: m, label: duracionTxt(m) }))} />
              </FilaSwitch>
            )}
          </SecCard>

          {salud && (
            <SecCard id="regla-datos" titulo="Datos del paciente" bajada="Lo que se pide al reservar. Solo lo ven vos y tu equipo.">
              <FilaSwitch titulo="Obra social o prepaga" on={v.obraSocial} onChange={x => b.set('obraSocial', x)} />
              <FilaSwitch titulo="DNI" on={v.dni} onChange={x => b.set('dni', x)} />
              <FilaSwitch titulo="Motivo de la consulta" ayuda="Pedí que no escriban un diagnóstico: alcanza con “control” o “primera consulta”." on={v.motivo} onChange={x => b.set('motivo', x)} />
            </SecCard>
          )}
        </div>
        </div>

        <aside className="tuc-res-resumen" aria-label="Así lo ve tu cliente">
          <Resumen v={v} rubro={rubro} ejemplo={ejemplo} senaMonto={senaMonto} politica={politica} motor={!!api} />
        </aside>
      </div>

      <BarraGuardar cambiado={b.cambiado || seAplica} onDescartar={descartar} onGuardar={guardar}
        motivo={guardando ? 'Guardando…' : senaFijaSinMonto ? 'Poné el monto de la seña.' : undefined}
 />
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
