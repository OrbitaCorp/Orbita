// Las reglas de reserva, definidas una sola vez: cómo se llama cada una, qué vale ahora, cómo se
// dice en una frase y con qué se cambia. Las tres formas de verlas (ReglasFormas.tsx) salen de
// acá, así ninguna muestra una regla que las otras no tengan.
import type { ReactNode } from 'react'
import { duracionTxt, esSalud, pesos, type RubroTurnos } from '@/modules/turnos/datos'
import type { BeneficiosCuenta, PoliticaReserva } from '@/modules/turnos/datos/negocio'
import { Campo, Dos, FilaSwitch, Rotulo, Selector } from './ui'
import { vozDe } from './datos'

export interface Reglas {
  minAnt: number; maxAnt: number; buffer: number; grilla: number; confirmacion: 'auto' | 'manual'; elegirRecurso: boolean; cualquiera: boolean
  sena: boolean; senaTipo: 'pct' | 'fijo'; senaPct: number; senaFijo: string
  reprogramar: boolean; reproHoras: number; reproMax: number; limite: number; espera: boolean; esperaMin: number; ausentes: boolean
  obraSocial: boolean; dni: boolean; motivo: boolean
}
/** Un servicio para el ejemplo de la seña y la vista previa. */
export interface ServicioEjemplo { nombre: string; precio: number; duracion: number }

type Opcion<T> = { id: T; label: string }
const ANT_MIN: Opcion<number>[] = [{ id: 0, label: 'Sin mínimo' }, { id: 60, label: '1 hora' }, { id: 120, label: '2 horas' }, { id: 240, label: '4 horas' }, { id: 720, label: '12 horas' }, { id: 1440, label: '1 día' }]
const ANT_MAX: Opcion<number>[] = [{ id: 7, label: '1 semana' }, { id: 14, label: '2 semanas' }, { id: 30, label: '30 días' }, { id: 60, label: '2 meses' }, { id: 90, label: '3 meses' }]
const CANCEL_H: Opcion<number>[] = [2, 6, 12, 24, 48].map(h => ({ id: h, label: `${h} horas antes` }))
// Hasta cuándo se cancela sin cargo, en horas antes del turno (0 = hasta último momento).
const PLAZOS: Opcion<number>[] = [0, 2, 6, 12, 24, 48, 72].map(h => ({ id: h, label: h === 0 ? 'Hasta último momento' : h < 48 ? `${h} horas antes` : `${h / 24} días antes` }))
const FUERA: Opcion<PoliticaReserva['senaFueraDePlazo']>[] = [{ id: 'se-pierde', label: 'No se devuelve' }, { id: 'queda-a-favor', label: 'Queda a favor' }]
const TOLERANCIAS: Opcion<number>[] = [0, 5, 10, 15, 20, 30].map(m => ({ id: m, label: m ? `${m} min` : 'Sin tolerancia' }))
const LIMITE: Opcion<number>[] = [{ id: 0, label: 'Sin límite' }, { id: 1, label: '1 a la vez' }, { id: 2, label: '2 a la vez' }, { id: 3, label: '3 a la vez' }, { id: 5, label: '5 a la vez' }]
const VECES: Opcion<number>[] = [1, 2, 3].map(n => ({ id: n, label: n === 1 ? '1 vez' : `${n} veces` }))
const BIENVENIDA: Opcion<number>[] = [0, 5, 10, 15, 20].map(p => ({ id: p, label: p ? `${p}% de descuento` : 'No ofrecer' }))
const SELLOS: Opcion<number>[] = [0, 5, 6, 8, 10].map(n => ({ id: n, label: n ? `Premio a los ${n} sellos` : 'No ofrecer' }))
/** Con la API puede venir un valor que no está en la lista (cargado de otro lado): se suma para no mostrar otro. */
const conActual = (opciones: Opcion<number>[], valor: number, label: string) =>
  (opciones.some(o => o.id === valor) ? opciones : [...opciones, { id: valor, label }].sort((a, b) => a.id - b.id))
const labelDe = <T,>(opciones: Opcion<T>[], valor: T) => opciones.find(o => o.id === valor)?.label ?? ''

export interface Regla {
  id: string
  label: string
  /** Lo elegido, corto: "2 horas", "30% del precio". */
  valor: string
  /** Lo elegido como parte de una frase: "con 2 horas de anticipación". */
  frase: string
  /** Con qué se cambia. `listo` cierra lo abierto: lo usan las que se resuelven con un toque. */
  editor: (listo: () => void) => ReactNode
}
export interface GrupoReglas {
  id: string
  titulo: string
  /** La marca con la que el tutorial encuentra el grupo, en cualquiera de las formas. */
  marca: { 'data-ayuda': string }
  reglas: Regla[]
  /** El texto del grupo: las cadenas van tal cual y los objetos son los valores que se tocan. */
  texto: (string | Regla)[]
}

/** Un toque para elegir, todas las opciones a la vista. */
function Opciones<T extends string | number | boolean>({ label, valor, opciones, onChange, ayuda }: { label: string; valor: T; opciones: Opcion<T>[]; onChange: (v: T) => void; ayuda?: ReactNode }) {
  return (
    <>
      <div role="radiogroup" aria-label={label} className="tur-ops">
        {opciones.map(o => <button key={String(o.id)} type="button" role="radio" aria-checked={o.id === valor} onClick={() => onChange(o.id)}>{o.label}</button>)}
      </div>
      {ayuda && <p className="tuc-ayuda" style={{ margin: '12px 0 0' }}>{ayuda}</p>}
    </>
  )
}

export interface CtxReglas {
  rubro: RubroTurnos
  /** Un negocio real: lo que el motor no hace no se ofrece. */
  real: boolean
  v: Reglas
  set: <K extends keyof Reglas>(k: K, x: Reglas[K]) => void
  politica: PoliticaReserva
  ponerPolitica: (c: Partial<PoliticaReserva>) => void
  cuentas: BeneficiosCuenta
  ponerCuenta: (c: Partial<BeneficiosCuenta>) => void
  ejemplo: ServicioEjemplo
  senaMonto: number
}

export function gruposDeReglas({ rubro, real, v, set, politica, ponerPolitica, cuentas, ponerCuenta, ejemplo, senaMonto }: CtxReglas): GrupoReglas[] {
  const voz = vozDe(rubro)
  const conPersona = rubro.modo === 'profesional'

  /** Una regla que se resuelve eligiendo una opción. */
  const elegir = <T extends string | number | boolean>(id: string, label: string, valor: T, opciones: Opcion<T>[], onChange: (x: T) => void, frase: string, ayuda?: ReactNode): Regla => ({
    id, label, valor: labelDe(opciones, valor), frase,
    editor: listo => <Opciones label={label} valor={valor} opciones={opciones} ayuda={ayuda} onChange={x => { onChange(x); listo() }} />,
  })

  // ── Horarios ──
  const antMin = conActual(ANT_MIN, v.minAnt, `${v.minAnt} min`)
  const antMax = conActual(ANT_MAX, v.maxAnt, `${v.maxAnt} días`)
  const minAnt = elegir('min', 'Anticipación mínima', v.minAnt, antMin, x => set('minAnt', x), v.minAnt ? `con ${labelDe(antMin, v.minAnt)} de anticipación` : 'sin anticipación mínima')
  const maxAnt = elegir('max', 'Hasta cuánto antes', v.maxAnt, antMax, x => set('maxAnt', x), `hasta ${labelDe(antMax, v.maxAnt)} antes`)
  const grilla = elegir('grilla', 'Un horario cada', v.grilla, [15, 30, 60].map(g => ({ id: g, label: duracionTxt(g) })), x => set('grilla', x), `cada ${duracionTxt(v.grilla)}`)
  const buffer = elegir('margen', `Margen entre ${voz.turnos}`, v.buffer, [...new Set([0, 5, 10, 15, v.buffer])].sort((x, y) => x - y).map(m => ({ id: m, label: m ? `${m} min` : 'Sin margen' })), x => set('buffer', x), v.buffer ? `con ${v.buffer} min de margen` : 'sin margen')

  // ── Cómo reservan ──
  const confirmacion = elegir('confirmacion', 'Confirmación', v.confirmacion, [{ id: 'auto', label: 'Automática' }, { id: 'manual', label: 'La reviso yo' }], x => set('confirmacion', x),
    v.confirmacion === 'auto' ? 'se confirma solo' : 'lo confirmás vos')
  const quien: Regla = conPersona
    ? {
      id: 'quien', label: `Elegir ${voz.recurso}`, valor: v.elegirRecurso ? 'Lo eligen' : 'Lo asigna la agenda', frase: v.elegirRecurso ? 'eligen con quién atenderse' : 'no eligen con quién atenderse',
      editor: () => <>
        <Opciones label={`Elegir ${voz.recurso}`} valor={v.elegirRecurso} opciones={[{ id: true, label: 'Lo eligen' }, { id: false, label: 'Lo asigna la agenda' }]} onChange={x => set('elegirRecurso', x)} />
        {v.elegirRecurso && <div style={{ marginTop: 14 }}><FilaSwitch titulo="Mostrar la opción “Cualquiera”" ayuda="Muestra todos los horarios libres, sin importar quién atiende." on={v.cualquiera} onChange={x => set('cualquiera', x)} /></div>}
      </>,
    }
    : elegir('quien', `Asignar ${voz.recurso}`, v.elegirRecurso, [{ id: true, label: 'Automático' }, { id: false, label: 'Lo asigno yo' }], x => set('elegirRecurso', x), v.elegirRecurso ? 'se asigna solo' : 'lo asignás vos', 'Automático toma el primero que esté libre.')
  const topes = conActual(LIMITE, v.limite, `${v.limite} a la vez`)
  const limite = elegir('limite', `${voz.turnos.charAt(0).toUpperCase()}${voz.turnos.slice(1)} por ${voz.cliente}`, v.limite, topes, x => set('limite', x),
    v.limite === 0 ? `los ${voz.turnos} que hagan falta` : v.limite === 1 ? `un solo ${voz.turno}` : `hasta ${v.limite} ${voz.turnos}`)
  const siNo = (si = 'Sí', no = 'No'): Opcion<boolean>[] => [{ id: true, label: si }, { id: false, label: no }]
  const espera: Regla = {
    id: 'espera', label: 'Lista de espera', valor: v.espera ? 'Sí' : 'No', frase: v.espera ? 'se anotan en la lista de espera' : 'no se pueden anotar',
    editor: listo => <>
      <Opciones label="Lista de espera" valor={v.espera} opciones={siNo()} onChange={x => { set('espera', x); if (real || !x) listo() }}
        ayuda={real ? 'Si alguien cancela, el primero de la lista se queda con el lugar y le avisamos.' : 'Si alguien cancela, le ofrecemos el lugar al primero por WhatsApp.'} />
      {!real && v.espera && <div style={{ marginTop: 16 }}>
        <Rotulo>Tiempo para aceptar el lugar</Rotulo>
        <Opciones label="Tiempo para aceptar el lugar" valor={v.esperaMin} opciones={[15, 30, 60].map(m => ({ id: m, label: duracionTxt(m) }))} onChange={x => set('esperaMin', x)} />
      </div>}
    </>,
  }
  const lista = [v.obraSocial && 'obra social', v.dni && 'DNI', v.motivo && 'motivo de la consulta'].filter(x => typeof x === 'string')
  const pedidos = [lista.slice(0, -1).join(', '), lista.at(-1)].filter(Boolean).join(' y ')
  const datos: Regla = {
    id: 'datos', label: 'Datos del paciente', valor: pedidos ? pedidos.charAt(0).toUpperCase() + pedidos.slice(1) : 'No se piden', frase: pedidos ? `les pedís ${pedidos}` : 'no les pedís datos extra',
    editor: () => <>
      <FilaSwitch titulo="Obra social o prepaga" on={v.obraSocial} onChange={x => set('obraSocial', x)} />
      <FilaSwitch titulo="DNI" on={v.dni} onChange={x => set('dni', x)} />
      <FilaSwitch titulo="Motivo de la consulta" ayuda="Pedí que no escriban un diagnóstico: alcanza con “control” o “primera consulta”." on={v.motivo} onChange={x => set('motivo', x)} />
      <p className="tuc-ayuda" style={{ margin: '12px 0 0' }}>Solo lo ven vos y tu equipo.</p>
    </>,
  }
  // En un negocio real no hay nada para elegir: se reserva sin registrarse.
  const cuenta: Regla = {
    id: 'cuenta', label: `Cuenta de ${voz.clientes}`, valor: cuentas.activo ? 'Opcional' : 'Sin cuenta', frase: cuentas.activo ? 'pueden crearse una cuenta con beneficios' : 'no necesitan crearse una cuenta',
    editor: () => (
      <FilaSwitch titulo="Ofrecer una cuenta opcional" ayuda="Entra con su celular, sin contraseña. Para reservar nunca hace falta." on={cuentas.activo} onChange={x => ponerCuenta({ activo: x })}>
        <Dos>
          <Selector label="Descuento de bienvenida" ayuda={`En el primer ${voz.turno} con cuenta.`} valor={cuentas.bienvenida} opciones={BIENVENIDA} onChange={x => ponerCuenta({ bienvenida: x })} />
          <Selector label="Tarjeta de sellos" valor={cuentas.sellos} opciones={SELLOS} onChange={x => ponerCuenta({ sellos: x })} />
        </Dos>
        <FilaSwitch titulo="Promos por WhatsApp" on={cuentas.promos} onChange={x => ponerCuenta({ promos: x })} />
      </FilaSwitch>
    ),
  }

  // ── Seña y cancelaciones ──
  const montoFijo = pesos(Number(v.senaFijo) || 0)
  const sena: Regla = {
    id: 'sena', label: 'Seña', valor: !v.sena ? 'No se pide' : v.senaTipo === 'pct' ? `${v.senaPct}% del precio` : montoFijo,
    frase: !v.sena ? 'no pagan seña' : v.senaTipo === 'pct' ? `pagan una seña del ${v.senaPct}%` : `pagan una seña de ${montoFijo}`,
    editor: () => <>
      <Opciones label="Seña" valor={v.sena ? v.senaTipo : 'no'} opciones={[{ id: 'no', label: 'No pedir' }, { id: 'pct', label: 'Un porcentaje' }, { id: 'fijo', label: 'Un monto fijo' }]}
        onChange={x => { set('sena', x !== 'no'); if (x === 'pct' || x === 'fijo') set('senaTipo', x) }} />
      {v.sena && <div style={{ marginTop: 18, maxWidth: 420 }}>
        {v.senaTipo === 'pct' ? <>
          <Rotulo htmlFor="tuc-sena">Porcentaje del precio: <b className="rv-num">{v.senaPct}%</b></Rotulo>
          <input id="tuc-sena" type="range" min={10} max={100} step={5} value={v.senaPct} onChange={e => set('senaPct', Number(e.target.value))} className="tuc-rango" />
        </> : <Campo label="Monto" value={v.senaFijo} onChange={x => set('senaFijo', x.replace(/\D/g, ''))} prefijo="$" style={{ marginBottom: 0 }} />}
        <p className="tuc-ayuda" style={{ margin: '10px 0 0' }}>En “{ejemplo.nombre}” (<span className="rv-num">{pesos(ejemplo.precio)}</span>) la seña es <b className="rv-num" style={{ color: 'var(--color-text)' }}>{pesos(senaMonto)}</b>. {real ? 'Se paga con Mercado Pago si prendés el cobro online en Pagos. Si no, la coordinás vos.' : 'Se paga con Mercado Pago al reservar.'}</p>
      </div>}
    </>,
  }
  const ausentes = elegir('ausentes', 'Seña a quien faltó', v.ausentes, siNo('Se la pido', 'No'), x => set('ausentes', x), v.ausentes ? 'paga seña la próxima vez' : 'reserva como todos', 'En su próximo turno, aunque no le pidas a los demás.')
  const plazos = conActual(PLAZOS, politica.cancelaHasta, `${politica.cancelaHasta} horas antes`)
  const plazo = labelDe(plazos, politica.cancelaHasta)
  const cancela = elegir('cancelar', 'Cancelan sin cargo', politica.cancelaHasta, plazos, x => ponerPolitica({ cancelaHasta: x }), politica.cancelaHasta ? `hasta ${plazo}` : 'hasta último momento',
    real ? 'A tiempo, le devolvés la seña.' : 'A tiempo, la seña se devuelve al mismo medio de pago.')
  const fuera = elegir('fuera', politica.cancelaHasta > 0 ? 'La seña, fuera de plazo o si falta' : 'La seña, si falta', politica.senaFueraDePlazo, FUERA, x => ponerPolitica({ senaFueraDePlazo: x }), politica.senaFueraDePlazo === 'se-pierde' ? 'no se devuelve' : 'queda a favor')
  const plazosCambio = conActual(CANCEL_H, v.reproHoras, `${v.reproHoras} horas antes`)
  const reprogramar: Regla = {
    id: 'reprogramar', label: `Cambiar el ${voz.turno} de día`, valor: v.reprogramar ? `Hasta ${labelDe(plazosCambio, v.reproHoras)}` : 'No se puede',
    frase: v.reprogramar ? `se puede cambiar hasta ${labelDe(plazosCambio, v.reproHoras)}` : 'no se puede cambiar de día',
    editor: () => <>
      <Opciones label={`Cambiar el ${voz.turno} de día`} valor={v.reprogramar} opciones={siNo('Se puede', 'No se puede')} onChange={x => set('reprogramar', x)}
        ayuda={`Desde el link del ${real ? 'email de confirmación' : 'recordatorio'}. La seña pasa al nuevo ${voz.turno}.`} />
      {v.reprogramar && <div style={{ marginTop: 16 }}><Dos>
        <Selector label="Hasta" valor={v.reproHoras} opciones={plazosCambio} onChange={x => set('reproHoras', x)} />
        <Selector label="Cuántas veces" valor={v.reproMax} opciones={conActual(VECES, v.reproMax, `${v.reproMax} veces`)} onChange={x => set('reproMax', x)} />
      </Dos></div>}
    </>,
  }
  const tolerancia = elegir('tolerancia', 'Si llegan tarde', politica.tolerancia, conActual(TOLERANCIAS, politica.tolerancia, `${politica.tolerancia} min`), x => ponerPolitica({ tolerancia: x }), politica.tolerancia ? `los esperás ${politica.tolerancia} min` : 'no los esperás')

  const salud = esSalud(rubro)
  return [
    {
      id: 'horarios', titulo: 'Horarios', marca: { 'data-ayuda': 'reglas-horarios' }, reglas: [minAnt, maxAnt, grilla, buffer],
      texto: [`Tus ${voz.clientes} reservan `, minAnt, ' y ', maxAnt, '. Ven un horario ', grilla, ', ', buffer, ` entre ${voz.turnos}.`],
    },
    {
      id: 'reservan', titulo: 'Cómo reservan', marca: { 'data-ayuda': 'reglas-reservan' },
      reglas: [confirmacion, quien, limite, espera, ...(salud ? [datos] : []), ...(real ? [] : [cuenta])],
      texto: [
        `El ${voz.turno} `, confirmacion, '. ',
        ...(conPersona ? [`Tus ${voz.clientes} `, quien, ' y pueden tener '] : ['El lugar ', quien, `. Cada ${voz.cliente} puede tener `]), limite, ' a la vez. Si no hay lugar, ', espera, '.',
        ...(salud ? [' Al reservar, ', datos, '.'] : []),
        ...(real ? [] : [` Tus ${voz.clientes} `, cuenta, '.']),
      ],
    },
    {
      id: 'cancelan', titulo: 'Seña y cancelaciones', marca: { 'data-ayuda': 'reglas-sena' }, reglas: [sena, ...(real ? [] : [ausentes]), cancela, fuera, reprogramar, tolerancia],
      texto: [
        'Para reservar ', sena, '. ', ...(real ? [] : ['Quien faltó sin avisar ', ausentes, '. ']), 'Cancelan sin cargo ', cancela,
        ...(v.sena || (!real && v.ausentes) ? [politica.cancelaHasta > 0 ? '; después de eso, la seña ' : '; si faltan, la seña ', fuera] : []),
        `. El ${voz.turno} `, reprogramar, '. Si llegan tarde, ', tolerancia, '.',
      ],
    },
  ]
}
