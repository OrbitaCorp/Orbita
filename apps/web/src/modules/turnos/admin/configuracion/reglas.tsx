// Las reglas de reserva: una pantalla fija, con un bloque por tema y cada regla con su control a la
// vista, sin nada que abrir para cambiarla. Lo que depende de otra elección (el monto de la seña,
// hasta cuándo se cambia de día) se despliega debajo. El estado y el guardado están en Reservas.tsx.
import { useId, type ReactNode } from 'react'
import { duracionTxt, esSalud, pesos, type RubroTurnos } from '@/modules/turnos/datos'
import type { BeneficiosCuenta, PoliticaReserva } from '@/modules/turnos/datos/negocio'
import { Campo, Desplegable, Dos, Mas, Rotulo, Segmentado, Selector, Switch } from './ui'
import { vozDe } from './datos'

export const CSS_REGLAS = `
  .tur { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .tur-bloque { padding: 22px 26px 24px; }
  .tur-bloque > h2 { margin: 0 0 14px; font-size: 17px; }
  .tur-filas { display: flex; flex-direction: column; gap: 14px; }
  .tur-fila { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 20px; min-height: 44px; }
  .tur-fila > :first-child { flex: 1 1 200px; min-width: 0; }
  .tur-fila-nombre { display: block; font-size: 14.5px; font-weight: 500; color: var(--color-text); }
  .tur-fila .tuc-ayuda { max-width: 52ch; }
  .tur-fila > .rv-select { flex: 0 0 210px; width: 210px; }
  .tur-sub { padding: 16px 18px; border-radius: 12px; background: var(--tuf-dentro); }
  /* El segmentado, dentro de un bloque: el fondo de adentro y la elegida con el acento. */
  .tur .rv-seg { border-color: transparent; background: var(--tuf-dentro); }
  .tur .rv-seg > button[aria-checked='true'] { background: var(--color-primary-bg); color: var(--chip-primary-fg); box-shadow: none; }
  .tur-leen p { margin: 0; font-size: 13.5px; line-height: 1.6; color: var(--color-body); text-wrap: pretty; }
  .tur-leen p + p { margin-top: 8px; }
  @media (max-width: 768px) {
    .tur-bloque { padding: 18px; }
    .tur-fila > .rv-select, .tur-fila > .rv-seg { flex: 1 1 100%; width: 100%; }
  }
`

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

/** Una regla: su nombre a la izquierda y con qué se cambia a la derecha. */
function Fila({ nombre, ayuda, htmlFor, children }: { nombre: string; ayuda?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="tur-fila">
      <div>
        {htmlFor ? <label htmlFor={htmlFor} className="tur-fila-nombre">{nombre}</label> : <span className="tur-fila-nombre">{nombre}</span>}
        {ayuda && <div className="tuc-ayuda">{ayuda}</div>}
      </div>
      {children}
    </div>
  )
}

/** Hasta tres opciones van todas a la vista; con más, una lista. */
function Elegir<T extends string | number>({ nombre, ayuda, valor, opciones, onChange }: { nombre: string; ayuda?: ReactNode; valor: T; opciones: Opcion<T>[]; onChange: (v: T) => void }) {
  const id = useId()
  if (opciones.length <= 3) return <Fila nombre={nombre} ayuda={ayuda}><Segmentado label={nombre} valor={valor} opciones={opciones} onChange={onChange} /></Fila>
  return (
    <Fila nombre={nombre} ayuda={ayuda} htmlFor={id}>
      <select id={id} className="rv-select" value={String(valor)} onChange={e => { const o = opciones.find(x => String(x.id) === e.target.value); if (o) onChange(o.id) }}>
        {opciones.map(o => <option key={String(o.id)} value={String(o.id)}>{o.label}</option>)}
      </select>
    </Fila>
  )
}

/** Un sí o no, y lo que se abre debajo cuando está prendido. */
function Llave({ nombre, ayuda, on, onChange, children }: { nombre: string; ayuda?: ReactNode; on: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div>
      <Fila nombre={nombre} ayuda={ayuda}><Switch on={on} onChange={onChange} label={nombre} /></Fila>
      {children && <Desplegable abierto={on}><div style={{ paddingTop: 10 }}><div className="tur-sub">{children}</div></div></Desplegable>}
    </div>
  )
}

function Bloque({ titulo, children, ...marca }: { titulo: string; /** Con esto lo encuentra el tutorial. */ 'data-ayuda'?: string; children: ReactNode }) {
  return <section className="tuf-pieza tur-bloque" aria-label={titulo} {...marca}><h2>{titulo}</h2><div className="tur-filas">{children}</div></section>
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
  /** La política escrita, como la lee quien reserva. */
  textos: { cambios: string; tarde: string }
  onCopiar: () => void
}

export function BloquesReglas({ rubro, real, v, set, politica, ponerPolitica, cuentas, ponerCuenta, ejemplo, senaMonto, textos, onCopiar }: CtxReglas) {
  const voz = vozDe(rubro)
  const conPersona = rubro.modo === 'profesional'
  const plazosCambio = conActual(CANCEL_H, v.reproHoras, `${v.reproHoras} horas antes`)
  const senaEs = v.sena ? v.senaTipo : 'no'
  return (
    <div className="tur">
      <Bloque titulo="Horarios" data-ayuda="reglas-horarios">
        <Elegir nombre="Anticipación mínima" valor={v.minAnt} opciones={conActual(ANT_MIN, v.minAnt, `${v.minAnt} min`)} onChange={x => set('minAnt', x)} />
        <Elegir nombre="Hasta cuánto antes" valor={v.maxAnt} opciones={conActual(ANT_MAX, v.maxAnt, `${v.maxAnt} días`)} onChange={x => set('maxAnt', x)} />
        <Elegir nombre="Un horario cada" valor={v.grilla} opciones={conActual([15, 30, 60].map(g => ({ id: g, label: duracionTxt(g) })), v.grilla, duracionTxt(v.grilla))} onChange={x => set('grilla', x)} />
        <Elegir nombre={`Margen entre ${voz.turnos}`} valor={v.buffer} opciones={conActual([0, 5, 10, 15].map(m => ({ id: m, label: m ? `${m} min` : 'Sin margen' })), v.buffer, `${v.buffer} min`)} onChange={x => set('buffer', x)} />
      </Bloque>

      <Bloque titulo="Cómo reservan" data-ayuda="reglas-reservan">
        <Elegir nombre="Confirmación" valor={v.confirmacion} opciones={[{ id: 'auto', label: 'Automática' }, { id: 'manual', label: 'La reviso yo' }]} onChange={x => set('confirmacion', x)} />
        {conPersona
          ? <Llave nombre={`Pueden elegir ${voz.recurso}`} on={v.elegirRecurso} onChange={x => set('elegirRecurso', x)}>
              <Fila nombre="Mostrar la opción “Cualquiera”" ayuda="Con todos los horarios libres, sin importar quién atiende."><Switch on={v.cualquiera} onChange={x => set('cualquiera', x)} label="Mostrar la opción “Cualquiera”" /></Fila>
            </Llave>
          : <Elegir nombre={`Asignar ${voz.recurso}`} valor={v.elegirRecurso ? 'si' : 'no'} opciones={[{ id: 'si', label: 'Automático' }, { id: 'no', label: 'Lo asigno yo' }]} onChange={x => set('elegirRecurso', x === 'si')} />}
        <Elegir nombre={`${voz.turnos.charAt(0).toUpperCase()}${voz.turnos.slice(1)} por ${voz.cliente}`} valor={v.limite} opciones={conActual(LIMITE, v.limite, `${v.limite} a la vez`)} onChange={x => set('limite', x)} />
        <Llave nombre="Lista de espera" ayuda={real ? 'Si alguien cancela, el primero se queda con el lugar.' : 'Si alguien cancela, le ofrecemos el lugar al primero por WhatsApp.'} on={v.espera} onChange={x => set('espera', x)}>
          {!real && <Elegir nombre="Tiempo para aceptar el lugar" valor={v.esperaMin} opciones={[15, 30, 60].map(m => ({ id: m, label: duracionTxt(m) }))} onChange={x => set('esperaMin', x)} />}
        </Llave>
        {/* En un negocio real no hay nada para elegir: se reserva sin registrarse. */}
        {!real && (
          <Llave nombre={`Cuenta de ${voz.clientes}, opcional`} ayuda="Entra con su celular, sin contraseña. Para reservar nunca hace falta." on={cuentas.activo} onChange={x => ponerCuenta({ activo: x })}>
            <Dos>
              <Selector label="Descuento de bienvenida" valor={cuentas.bienvenida} opciones={BIENVENIDA} onChange={x => ponerCuenta({ bienvenida: x })} />
              <Selector label="Tarjeta de sellos" valor={cuentas.sellos} opciones={SELLOS} onChange={x => ponerCuenta({ sellos: x })} />
            </Dos>
            <Fila nombre="Promos por WhatsApp"><Switch on={cuentas.promos} onChange={x => ponerCuenta({ promos: x })} label="Promos por WhatsApp" /></Fila>
          </Llave>
        )}
      </Bloque>

      {esSalud(rubro) && (
        <Bloque titulo="Datos del paciente">
          <Fila nombre="Obra social o prepaga"><Switch on={v.obraSocial} onChange={x => set('obraSocial', x)} label="Obra social o prepaga" /></Fila>
          <Fila nombre="DNI"><Switch on={v.dni} onChange={x => set('dni', x)} label="DNI" /></Fila>
          <Fila nombre="Motivo de la consulta" ayuda="Pedí que no escriban un diagnóstico: alcanza con “control” o “primera consulta”."><Switch on={v.motivo} onChange={x => set('motivo', x)} label="Motivo de la consulta" /></Fila>
          <p className="tuc-ayuda" style={{ margin: 0 }}>Solo lo ven vos y tu equipo.</p>
        </Bloque>
      )}

      <Bloque titulo="Seña" data-ayuda="reglas-sena">
        <div>
          <Elegir nombre="Pedir seña para reservar" valor={senaEs} opciones={[{ id: 'no', label: 'No' }, { id: 'pct', label: 'Un porcentaje' }, { id: 'fijo', label: 'Un monto fijo' }]}
            onChange={x => { set('sena', x !== 'no'); if (x === 'pct' || x === 'fijo') set('senaTipo', x) }} />
          <Desplegable abierto={v.sena}>
            <div style={{ paddingTop: 12 }}><div className="tur-sub">
              {v.senaTipo === 'pct' ? <>
                <Rotulo htmlFor="tuc-sena">Porcentaje del precio: <b className="rv-num">{v.senaPct}%</b></Rotulo>
                <input id="tuc-sena" type="range" min={10} max={100} step={5} value={v.senaPct} onChange={e => set('senaPct', Number(e.target.value))} className="tuc-rango" />
              </> : <Campo label="Monto" value={v.senaFijo} onChange={x => set('senaFijo', x.replace(/\D/g, ''))} prefijo="$" style={{ marginBottom: 0, maxWidth: 260 }} />}
              <p className="tuc-ayuda" style={{ margin: '10px 0 0' }}>En “{ejemplo.nombre}” (<span className="rv-num">{pesos(ejemplo.precio)}</span>) la seña es <b className="rv-num" style={{ color: 'var(--color-text)' }}>{pesos(senaMonto)}</b>. {real ? 'Se paga con Mercado Pago si prendés el cobro online en Pagos. Si no, la coordinás vos.' : 'Se paga con Mercado Pago al reservar.'}</p>
            </div></div>
          </Desplegable>
        </div>
        {!real && <Fila nombre="Pedírsela a quien faltó" ayuda={`En su próximo ${voz.turno}, aunque no le pidas a los demás.`}><Switch on={v.ausentes} onChange={x => set('ausentes', x)} label="Pedir seña a quien faltó" /></Fila>}
        {(v.sena || (!real && v.ausentes)) && <Elegir nombre={politica.cancelaHasta > 0 ? 'Si cancela fuera de plazo o falta' : 'Si falta'} valor={politica.senaFueraDePlazo} opciones={FUERA} onChange={x => ponerPolitica({ senaFueraDePlazo: x })} />}
      </Bloque>

      <Bloque titulo="Cancelaciones y cambios" data-ayuda="reglas-cancelan">
        <Elegir nombre="Cancelan sin cargo" valor={politica.cancelaHasta} opciones={conActual(PLAZOS, politica.cancelaHasta, `${politica.cancelaHasta} horas antes`)} onChange={x => ponerPolitica({ cancelaHasta: x })}
          ayuda={!v.sena ? undefined : real ? 'A tiempo, le devolvés la seña.' : 'A tiempo, la seña se devuelve al mismo medio de pago.'} />
        <Llave nombre={`Pueden cambiar el ${voz.turno} de día`} on={v.reprogramar} onChange={x => set('reprogramar', x)}>
          <div className="tur-filas">
            <Elegir nombre="Hasta" valor={v.reproHoras} opciones={plazosCambio} onChange={x => set('reproHoras', x)} />
            <Elegir nombre="Cuántas veces" valor={v.reproMax} opciones={conActual(VECES, v.reproMax, `${v.reproMax} veces`)} onChange={x => set('reproMax', x)} />
          </div>
        </Llave>
        <Elegir nombre="Si llegan tarde, los esperás" valor={politica.tolerancia} opciones={conActual(TOLERANCIAS, politica.tolerancia, `${politica.tolerancia} min`)} onChange={x => ponerPolitica({ tolerancia: x })} />
        <Mas titulo={`Lo que leen tus ${voz.clientes}`}>
          <div className="tur-sub tur-leen">
            <p>{textos.cambios}</p>
            <p>{textos.tarde}</p>
          </div>
          <button type="button" className="rv-btn rv-btn--sm" style={{ marginTop: 12 }} onClick={onCopiar}>Copiar el texto</button>
        </Mas>
      </Bloque>
    </div>
  )
}
