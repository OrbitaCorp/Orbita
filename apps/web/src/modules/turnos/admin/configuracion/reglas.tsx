// Las reglas de reserva: arriba se elige una manera de trabajar ya armada (estilosReglas.ts) y abajo se
// ajusta cada regla por separado. Una regla es una ficha con lo que vale hoy; al tocarla se abren, debajo
// de su fila, los valores más usados y un campo para escribir cualquier otro. Lo que se toca a mano deja
// de ser un estilo y pasa a ser "A tu manera". El estado y el guardado están en Reservas.tsx.
import { useId, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { esSalud, pesos, type RubroTurnos } from '@/modules/turnos/datos'
import type { BeneficiosCuenta, PoliticaReserva } from '@/modules/turnos/datos/negocio'
import { Campo, Desplegable } from './ui'
import { vozDe } from './datos'
import { CSS_OPCIONES, Elegir, SiNo, Valor, con, type Opcion } from './opciones'
import {
  ESTILOS, aplicarEstilo, confirmaTxt, diasTxt, esperaTxt, estiloDe, loDelEstilo, plazoAntes, plazoHasta, senaTxt, tiempoTxt,
  type DeEstilo, type Estilo, type Reglas,
} from './estilosReglas'

export type { Reglas } from './estilosReglas'

export const CSS_REGLAS = CSS_OPCIONES + `
  .tur { display: flex; flex-direction: column; gap: 36px; min-width: 0; }
  .tur-parte > h2 { margin: 0 0 14px; font-size: 19px; font-weight: 600; color: var(--rv-tinta-fondo, var(--color-text)); }
  .tur-parte > h3 { margin: 22px 0 10px; font-size: 14px; font-weight: 600; color: var(--rv-tinta-fondo, var(--color-body)); }
  .tur-parte > h2 + h3 { margin-top: 0; }

  /* ── Los estilos: tres armados y el propio ── */
  .tur-estilos { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
  .tur-estilo { display: flex; flex-direction: column; gap: 20px; min-width: 0; padding: 22px; border: 2px solid transparent; border-radius: 18px; background: var(--tuf-pieza); color: var(--color-body); font: inherit; text-align: left; cursor: pointer; transition: background 200ms ease, border-color 200ms ease; }
  .tur-estilo[aria-pressed='true'] { border-color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 12%, var(--tuf-pieza)); }
  .tur-estilo-cab { display: flex; justify-content: space-between; gap: 10px; }
  .tur-estilo-cab b { display: block; font-size: 21px; font-weight: 650; letter-spacing: -0.01em; line-height: 1.2; color: var(--color-text); }
  .tur-estilo-cab small { display: block; margin-top: 5px; font-size: 13.5px; line-height: 1.4; }
  .tur-tilde { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border: 2px solid var(--color-border-strong); border-radius: 50%; color: transparent; transition: background 200ms ease, border-color 200ms ease; }
  [aria-pressed='true'] .tur-tilde { border-color: var(--color-primary); background: var(--color-primary); color: var(--color-on-primary); }
  .tur-estilo-datos { display: grid; gap: 12px; }
  .tur-estilo-datos small, .tur-ficha small { display: block; font-size: 13px; line-height: 1.4; color: var(--color-body); }
  .tur-estilo-datos span > span { display: block; margin-top: 1px; font-size: 15.5px; font-weight: 600; line-height: 1.35; color: var(--color-text); }

  /* ── Las fichas: la que se abre muestra sus valores debajo de su fila. "dense" sube las que siguen al hueco que
        deja el panel, y el aire de abajo va en cada ficha (no en la grilla) para que un panel cerrado no ocupe nada. ── */
  .tur-fichas { display: grid; grid-auto-flow: dense; grid-template-columns: repeat(var(--col), minmax(0, 1fr)); column-gap: 12px; margin-bottom: -12px; }
  .tur-ficha { display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 88px; margin-bottom: 12px; padding: 16px 18px; border: 2px solid transparent; border-radius: 16px; background: var(--tuf-pieza); font: inherit; text-align: left; cursor: pointer; transition: background 200ms ease, border-color 200ms ease; }
  .tur-ficha > span { font-size: 17px; font-weight: 600; line-height: 1.3; color: var(--chip-primary-fg); overflow-wrap: anywhere; }
  .tur-ficha[aria-expanded='true'] { border-color: var(--color-primary); }
  .tur-estilo:focus-visible, .tur-ficha:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) {
    .tur-estilo:not([aria-pressed='true']):hover, .tur-ficha:not([aria-expanded='true']):hover { border-color: var(--color-border-strong); }
  }
  .tur-panel { grid-column: 1 / -1; min-width: 0; }
  .tur-panel-caja { display: flex; flex-direction: column; gap: 20px; margin-bottom: 12px; padding: 20px 22px; border-radius: 16px; background: var(--tuf-pieza); }
  .tur-panel-caja > p { margin: 0; max-width: 68ch; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }

  .tur-leen { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px 32px; }
  .tur-leen > div { flex: 1 1 420px; min-width: 0; }
  .tur-leen p { margin: 0; max-width: 75ch; font-size: 14px; line-height: 1.55; color: var(--color-body); text-wrap: pretty; }
  .tur-leen p + p { margin-top: 8px; }
  @media (max-width: 1180px) { .tur-estilos { grid-template-columns: repeat(2, minmax(0, 1fr)); } .tur-fichas { grid-template-columns: repeat(min(3, var(--col)), minmax(0, 1fr)); } }
  @media (max-width: 768px) {
    .tur { gap: 30px; }
    .tur-estilos { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .tur-estilo { gap: 14px; padding: 18px; }
    .tur-estilo-datos { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 14px; }
    .tur-estilo-datos span > span { font-size: 14.5px; }
    .tur-fichas { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 10px; }
    .tur-ficha { padding: 14px; }
    .tur-ficha > span { font-size: 15.5px; }
    .tur-panel-caja { padding: 18px 16px; }
  }
  @media (prefers-reduced-motion: reduce) { .tur-estilo, .tur-tilde, .tur-ficha { transition: none; } }
`

/** Un servicio para el ejemplo de la seña y la vista previa. */
export interface ServicioEjemplo { nombre: string; precio: number; duracion: number }

const FUERA: Opcion<PoliticaReserva['senaFueraDePlazo']>[] = [{ id: 'se-pierde', label: 'No se devuelve' }, { id: 'queda-a-favor', label: 'Queda a favor' }]
const MINUTOS = [{ id: 1, label: 'minutos' }, { id: 60, label: 'horas' }, { id: 1440, label: 'días' }]
const HORAS = [{ id: 1, label: 'horas' }, { id: 24, label: 'días' }]
export interface FichaDe { id: string; nombre: string; valor: string; panel: ReactNode }

/** Las reglas de un tema (o los servicios de "Te toca volver", en el Avanzado). Se abre una por vez. */
export function Fichas({ titulo, fichas, abierta, onAbrir, columnas }: { titulo?: string; fichas: FichaDe[]; abierta: string | null; onAbrir: (id: string | null) => void; columnas?: number }) {
  const base = useId()
  const n = fichas.length
  return <>
    {titulo && <h3>{titulo}</h3>}
    <div className="tur-fichas" style={{ '--col': columnas ?? (n <= 5 ? n : n === 6 ? 3 : 4) } as React.CSSProperties}>
      {fichas.flatMap(f => [
        <button key={f.id} type="button" className="tur-ficha" aria-expanded={abierta === f.id} aria-controls={`${base}${f.id}`} onClick={() => onAbrir(abierta === f.id ? null : f.id)}>
          <small>{f.nombre}</small><span>{f.valor}</span>
        </button>,
        <div key={`${f.id}-panel`} className="tur-panel">
          <Desplegable id={`${base}${f.id}`} abierto={abierta === f.id} siempre><div className="tur-panel-caja">{f.panel}</div></Desplegable>
        </div>,
      ])}
    </div>
  </>
}

function TarjetaEstilo({ nombre, bajada, datos, elegido, onElegir }: { nombre: string; bajada: string; datos: DeEstilo; elegido: boolean; onElegir: () => void }) {
  const filas = [
    ['Seña', senaTxt(datos)],
    ['Cancelan sin cargo', plazoHasta(datos.cancelaHasta)],
    ['Si llegan tarde', esperaTxt(datos.tolerancia)],
    ['El turno queda', confirmaTxt(datos.confirmacion)],
  ]
  return (
    <button type="button" className="tur-estilo" aria-pressed={elegido} onClick={onElegir}>
      <span className="tur-estilo-cab"><span><b>{nombre}</b><small>{bajada}</small></span><span className="tur-tilde" aria-hidden><Check size={13} strokeWidth={3} /></span></span>
      <span className="tur-estilo-datos">{filas.map(([k, x]) => <span key={k}><small>{k}</small><span>{x}</span></span>)}</span>
    </button>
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
  /** La política escrita, como la lee quien reserva. */
  textos: { cambios: string; tarde: string }
  onCopiar: () => void
}

export function BloquesReglas(ctx: CtxReglas) {
  const { rubro, v, set, politica, ponerPolitica, textos, onCopiar } = ctx
  const voz = vozDe(rubro)
  const [abierta, setAbierta] = useState<string | null>(null)

  // Lo propio se recuerda al probar un estilo, para poder volver. `mia`: tocó "A tu manera" aunque los valores coincidan con uno.
  const ahora = loDelEstilo(v, politica)
  const [propio, setPropio] = useState<DeEstilo | null>(null)
  const [mia, setMia] = useState(false)
  const estilo = mia ? null : estiloDe(ahora)
  const poner = ({ cancelaHasta, tolerancia, ...reglas }: DeEstilo) => {
    for (const k of Object.keys(reglas) as (keyof typeof reglas)[]) set(k, reglas[k] as never)
    ponerPolitica({ cancelaHasta, tolerancia })
  }
  const elegir = (e: Estilo) => { if (!estilo) setPropio(ahora); setMia(false); poner(aplicarEstilo(e, ahora)) }
  const aMiManera = () => { if (!estilo) return; setMia(true); if (propio) poner(propio) }

  return (
    <div className="tur">
      <section className="tur-parte" aria-label="Cómo querés trabajar" data-ayuda="reglas-estilos">
        <h2>¿Cómo querés trabajar?</h2>
        <div className="tur-estilos">
          {ESTILOS.map(e => <TarjetaEstilo key={e.id} nombre={e.nombre} bajada={e.bajada} datos={aplicarEstilo(e, ahora)} elegido={estilo === e.id} onElegir={() => elegir(e)} />)}
          <TarjetaEstilo nombre="A tu manera" bajada="Cada regla como vos quieras" datos={estilo ? propio ?? ahora : ahora} elegido={!estilo} onElegir={aMiManera} />
        </div>
      </section>

      <section className="tur-parte" aria-label="Ajustá lo que quieras" data-ayuda="reglas-ajustar">
        <h2>Ajustá lo que quieras</h2>
        {temasDe(ctx).map(t => <Fichas key={t.titulo} titulo={t.titulo} fichas={t.fichas} abierta={abierta} onAbrir={setAbierta} />)}
      </section>

      <section className="tuf-pieza tur-leen" aria-label={`Lo que leen tus ${voz.clientes}`} data-ayuda="reglas-leen">
        <div>
          <h2 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600, color: 'var(--color-text)' }}>Lo que leen tus {voz.clientes}</h2>
          <p>{textos.cambios}</p>
          <p>{textos.tarde}</p>
        </div>
        <button type="button" className="rv-btn" onClick={onCopiar}>Copiar el texto</button>
      </section>
    </div>
  )
}

/** Cada regla, agrupada por tema, con lo que vale y con qué se cambia. */
function temasDe({ rubro, real, v, set, politica, ponerPolitica, cuentas, ponerCuenta, ejemplo, senaMonto }: CtxReglas): { titulo: string; fichas: FichaDe[] }[] {
  const voz = vozDe(rubro)
  const senaEs = v.sena ? v.senaTipo : 'no'
  const datos = [v.obraSocial && 'Obra social', v.dni && 'DNI', v.motivo && 'Motivo'].filter(Boolean).join(', ')
  const recurso: FichaDe = rubro.modo === 'profesional'
    ? {
        id: 'recurso', nombre: `Elegir ${voz.recurso}`, valor: !v.elegirRecurso ? 'No eligen' : v.cualquiera ? 'Eligen, o cualquiera' : 'Lo eligen ellos',
        panel: <>
          <SiNo nombre={`¿Pueden elegir ${voz.recurso}?`} on={v.elegirRecurso} onChange={x => set('elegirRecurso', x)} />
          {v.elegirRecurso && <SiNo nombre="¿Mostrar la opción “Cualquiera”?" ayuda="Con todos los horarios libres, sin importar quién atiende." on={v.cualquiera} onChange={x => set('cualquiera', x)} />}
        </>,
      }
    : { id: 'recurso', nombre: `Asignar ${voz.recurso}`, valor: v.elegirRecurso ? 'Automático' : 'Lo asignás vos', panel: <SiNo nombre={`¿Quién asigna ${voz.recurso}?`} si="Automático" no="Lo asigno yo" on={v.elegirRecurso} onChange={x => set('elegirRecurso', x)} /> }

  return [
    {
      titulo: 'Horarios', fichas: [
        { id: 'maxAnt', nombre: 'Abrís la agenda', valor: `${diasTxt(v.maxAnt)} antes`,
          panel: <Valor nombre="¿Con cuánta anticipación pueden reservar?" valor={v.maxAnt} opciones={con([7, 14, 30, 60, 90], diasTxt)} unidades={[{ id: 1, label: 'días' }, { id: 7, label: 'semanas' }, { id: 30, label: 'meses' }]} min={1} max={365} onChange={x => set('maxAnt', x)} /> },
        { id: 'minAnt', nombre: 'Cerrás la reserva', valor: v.minAnt ? `${tiempoTxt(v.minAnt)} antes` : 'A último momento',
          panel: <Valor nombre={`¿Hasta cuánto antes del ${voz.turno} pueden reservar?`} valor={v.minAnt} opciones={con([0, 60, 120, 240, 720, 1440], m => (m ? tiempoTxt(m) : 'Último momento'))} unidades={MINUTOS} min={0} max={10_080} onChange={x => set('minAnt', x)} /> },
        { id: 'grilla', nombre: 'Un horario cada', valor: tiempoTxt(v.grilla),
          panel: <Valor nombre="¿Cada cuánto ofrecés un horario?" ayuda={`Cada 30 minutos: 9:00, 9:30, 10:00. No cambia cuánto dura el ${voz.turno}.`} valor={v.grilla} opciones={con([15, 30, 60], tiempoTxt)} unidades={MINUTOS.slice(0, 2)} min={5} max={720} onChange={x => set('grilla', x)} /> },
        { id: 'buffer', nombre: `Entre ${voz.turnos}`, valor: v.buffer ? tiempoTxt(v.buffer) : 'Sin margen',
          panel: <Valor nombre={`¿Dejás un margen entre ${voz.turnos}?`} ayuda="Para limpiar, preparar o descansar." valor={v.buffer} opciones={con([0, 5, 10, 15], m => (m ? tiempoTxt(m) : 'Sin margen'))} unidades={MINUTOS.slice(0, 2)} min={0} max={240} onChange={x => set('buffer', x)} /> },
      ],
    },
    {
      titulo: 'Al reservar', fichas: [
        { id: 'confirmacion', nombre: `El ${voz.turno} queda`, valor: confirmaTxt(v.confirmacion),
          panel: <SiNo nombre={`¿Cómo se confirma el ${voz.turno}?`} si="Al instante" no="Lo reviso yo" on={v.confirmacion === 'auto'} onChange={x => set('confirmacion', x ? 'auto' : 'manual')} ayuda={v.confirmacion === 'manual' ? 'Queda pendiente hasta que lo aceptás desde la agenda.' : undefined} /> },
        recurso,
        { id: 'limite', nombre: `Cada ${voz.cliente}`, valor: v.limite ? `Hasta ${v.limite} ${v.limite === 1 ? voz.turno : voz.turnos}` : 'Sin límite',
          panel: <Valor nombre={`¿Cuántos ${voz.turnos} puede tener a la vez?`} valor={v.limite} opciones={con([0, 1, 2, 3, 5], n => (n ? String(n) : 'Sin límite'))} unidades={[{ id: 1, label: voz.turnos }]} min={1} max={50} onChange={x => set('limite', x)} /> },
        { id: 'espera', nombre: 'Si no hay lugar', valor: v.espera ? 'Lista de espera' : 'No se anotan',
          panel: <>
            <SiNo nombre="¿Pueden anotarse en una lista de espera?" ayuda={real ? 'Si alguien cancela, el primero se queda con el lugar.' : 'Si alguien cancela, le ofrecemos el lugar al primero por WhatsApp.'} on={v.espera} onChange={x => set('espera', x)} />
            {!real && v.espera && <Valor nombre="¿Cuánto tiempo tiene para aceptar?" valor={v.esperaMin} opciones={con([15, 30, 60], tiempoTxt)} unidades={MINUTOS.slice(0, 2)} min={5} max={1440} onChange={x => set('esperaMin', x)} />}
          </> },
        ...(esSalud(rubro) ? [{ id: 'datos', nombre: 'Datos del paciente', valor: datos || 'Nada extra',
          panel: <>
            <SiNo nombre="¿Pedís la obra social o prepaga?" on={v.obraSocial} onChange={(x: boolean) => set('obraSocial', x)} />
            <SiNo nombre="¿Pedís el DNI?" on={v.dni} onChange={(x: boolean) => set('dni', x)} />
            <SiNo nombre="¿Pedís el motivo de la consulta?" ayuda="Pedí que no escriban un diagnóstico: alcanza con “control” o “primera consulta”." on={v.motivo} onChange={(x: boolean) => set('motivo', x)} />
            <p>Solo lo ven vos y tu equipo.</p>
          </> }] : []),
        // En un negocio real no hay nada para elegir: se reserva sin registrarse.
        ...(!real ? [{ id: 'cuenta', nombre: `Cuenta de ${voz.clientes}`, valor: cuentas.activo ? 'Opcional' : 'Sin cuentas',
          panel: <>
            <SiNo nombre="¿Pueden crear una cuenta?" ayuda="Entra con su celular, sin contraseña. Para reservar nunca hace falta." on={cuentas.activo} onChange={(x: boolean) => ponerCuenta({ activo: x })} />
            {cuentas.activo && <>
              <Elegir nombre="Descuento de bienvenida" valor={cuentas.bienvenida} opciones={con([0, 5, 10, 15, 20], p => (p ? `${p}%` : 'No ofrecer'))} onChange={x => ponerCuenta({ bienvenida: x })} />
              <Elegir nombre="Tarjeta de sellos" valor={cuentas.sellos} opciones={con([0, 5, 6, 8, 10], n => (n ? `Premio a los ${n}` : 'No ofrecer'))} onChange={x => ponerCuenta({ sellos: x })} />
              <SiNo nombre="Promos por WhatsApp" on={cuentas.promos} onChange={(x: boolean) => ponerCuenta({ promos: x })} />
            </>}
          </> }] : []),
      ],
    },
    {
      titulo: 'Seña, cancelaciones y cambios', fichas: [
        { id: 'sena', nombre: 'Seña', valor: senaTxt(v),
          panel: <>
            <Elegir nombre="¿Pedís seña para reservar?" valor={senaEs} opciones={[{ id: 'no', label: 'No' }, { id: 'pct', label: 'Un porcentaje' }, { id: 'fijo', label: 'Un monto fijo' }]}
              onChange={x => { set('sena', x !== 'no'); if (x === 'pct' || x === 'fijo') set('senaTipo', x) }} />
            {v.sena && (v.senaTipo === 'pct'
              ? <Valor nombre="¿Qué porcentaje del precio?" valor={v.senaPct} opciones={con([10, 20, 30, 50, 100], p => `${p}%`)} unidades={[{ id: 1, label: '%' }]} min={1} max={100} onChange={x => set('senaPct', x)} />
              : <Campo label="¿De cuánto?" value={v.senaFijo} onChange={x => set('senaFijo', x.replace(/\D/g, '').slice(0, 8))} prefijo="$" style={{ marginBottom: 0, maxWidth: 260 }} />)}
            {v.sena && <p>En “{ejemplo.nombre}” (<span className="rv-num">{pesos(ejemplo.precio)}</span>) la seña es <b className="rv-num" style={{ color: 'var(--color-text)' }}>{pesos(senaMonto)}</b>. {real ? 'Se paga con Mercado Pago si prendés el cobro online en Pagos. Si no, la coordinás vos.' : 'Se paga con Mercado Pago al reservar.'}</p>}
            {!real && <SiNo nombre="¿Se la pedís a quien faltó?" ayuda={`En su próximo ${voz.turno}, aunque no le pidas a los demás.`} on={v.ausentes} onChange={x => set('ausentes', x)} />}
          </> },
        ...(v.sena || (!real && v.ausentes) ? [{ id: 'fuera', nombre: 'Si faltan, la seña', valor: FUERA.find(o => o.id === politica.senaFueraDePlazo)!.label,
          panel: <Elegir nombre={politica.cancelaHasta > 0 ? 'Si cancela fuera de plazo o falta, la seña' : 'Si falta, la seña'} valor={politica.senaFueraDePlazo} opciones={FUERA} onChange={x => ponerPolitica({ senaFueraDePlazo: x })} /> }] : []),
        { id: 'cancela', nombre: 'Cancelan sin cargo', valor: plazoHasta(politica.cancelaHasta),
          panel: <Valor nombre="¿Hasta cuándo cancelan sin cargo?" ayuda={!v.sena ? undefined : real ? 'A tiempo, le devolvés la seña.' : 'A tiempo, la seña se devuelve al mismo medio de pago.'} valor={politica.cancelaHasta} opciones={con([0, 2, 6, 12, 24, 48, 72], h => (h ? plazoAntes(h).replace(' antes', '') : 'Último momento'))} unidades={HORAS} min={0} max={720} onChange={x => ponerPolitica({ cancelaHasta: x })} /> },
        { id: 'cambian', nombre: 'Cambian de día', valor: v.reprogramar ? `${plazoHasta(v.reproHoras)}, ${v.reproMax === 1 ? '1 vez' : `${v.reproMax} veces`}` : 'No pueden',
          panel: <>
            <SiNo nombre={`¿Pueden cambiar el ${voz.turno} de día?`} on={v.reprogramar} onChange={x => set('reprogramar', x)} />
            {v.reprogramar && <>
              <Valor nombre="¿Hasta cuándo?" valor={v.reproHoras} opciones={con([0, 2, 6, 12, 24, 48], h => (h ? plazoAntes(h).replace(' antes', '') : 'Último momento'))} unidades={HORAS} min={0} max={720} onChange={x => set('reproHoras', x)} />
              <Valor nombre="¿Cuántas veces?" valor={v.reproMax} opciones={con([1, 2, 3], n => (n === 1 ? '1 vez' : `${n} veces`))} unidades={[{ id: 1, label: 'veces' }]} min={1} max={10} onChange={x => set('reproMax', x)} />
            </>}
          </> },
        { id: 'tarde', nombre: 'Si llegan tarde', valor: esperaTxt(politica.tolerancia),
          panel: <Valor nombre="¿Cuánto los esperás?" valor={politica.tolerancia} opciones={con([0, 5, 10, 15, 20, 30], m => (m ? `${m} min` : 'Nada'))} unidades={[{ id: 1, label: 'minutos' }]} min={0} max={240} onChange={x => ponerPolitica({ tolerancia: x })} /> },
      ],
    },
  ]
}
