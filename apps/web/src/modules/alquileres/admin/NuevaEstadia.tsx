// Cargar una reserva por noche, en el orden en que la piden por teléfono:
// ¿cuándo?, ¿cuál está libre?, ¿para quién?, ¿cuánto? Se ve un paso por vez;
// lo ya elegido queda arriba en un renglón y se toca para cambiarlo. La lista
// de propiedades trae solo las libres para esas fechas, con su total: no hay
// que adivinar cuál tiene lugar. Pensado para el pulgar: nada de desplegables.
//
// Lo que se alquila por mes sigue en el formulario de siempre (Reservas.tsx).
import { useRef, useState, type ReactNode } from 'react'
import { Check, ChevronRight, Minus, Pencil, Plus, UserPlus } from 'lucide-react'
import { diaSemana, fechaCorta, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { chocaRango, motivoNoReservable, nochesEntre, nochesOcupadas, precioEstadia, salidaMaxima, type RangoOcupado } from '@/lib/reservas/estadia'
import { CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { Area, Campo, Modal } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, cuenta, esMensual, nochesTxt, palabrasDe, rangosOcupados, senaPara, type Cliente, type MetodoDePago, type NegocioAlquiler, type Propiedad, type Reserva } from '../datos'
import { CampoNumero, idNuevo } from './configuracion/comun'
import { Llavero } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'
import { AvisoDeCliente } from './modulos/situacion'

const CSS = `
  .aln { --fob-txt: #12275A; display: flex; flex-direction: column; gap: 10px; }
  .aln-hecho { appearance: none; border: 1px solid var(--color-border); background: var(--color-surface); border-radius: 14px; font: inherit; color: var(--color-text); text-align: left; cursor: pointer; display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 14px; font-size: 16px; font-weight: 600; }
  .aln-hecho > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .aln-hecho small { display: block; font-size: 13px; font-weight: 500; color: var(--color-body); }
  .aln-hecho svg:last-child { color: var(--color-muted); flex-shrink: 0; }
  .aln-paso > h3 { margin: 6px 0 12px; font-size: 26px; line-height: 1.05; font-weight: 700; letter-spacing: -0.03em; color: var(--color-text); }
  .aln-falta { margin: 0; padding: 4px 2px; font-size: 16px; font-weight: 600; color: var(--color-muted); }
  .aln-atajos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
  .aln-atajo { appearance: none; border: 0; background: var(--color-primary-bg); color: var(--chip-primary-fg); border-radius: 12px; font: inherit; font-size: 14.5px; line-height: 1.2; font-weight: 700; min-height: 58px; padding: 6px 4px; cursor: pointer; }
  .aln-atajo small { display: block; font-size: 13px; font-weight: 500; margin-top: 2px; }
  .aln-atajo:disabled { background: var(--color-surface-alt); color: var(--color-muted); cursor: not-allowed; }
  .aln .rv-cal { max-width: none; }
  .aln-guia { margin: 10px 0 0; font-size: 14.5px; color: var(--color-body); min-height: 22px; }
  .aln-gente { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; font-size: 16px; color: var(--color-text); }
  .aln-gente > span { flex: 1; }
  .aln-gente b { font-size: 22px; min-width: 28px; text-align: center; font-variant-numeric: tabular-nums; }
  .aln .rv-btn--icono { width: 48px; min-height: 48px; }
  .aln-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .aln-op { appearance: none; border: 1px solid var(--color-border); background: var(--color-bg); border-radius: 14px; font: inherit; color: var(--color-text); text-align: left; width: 100%; cursor: pointer; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 14px 8px 10px; }
  .aln-op > span { flex: 1; min-width: 0; font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
  .aln-op small { display: block; font-size: 13.5px; font-weight: 400; color: var(--color-body); }
  .aln-op strong { font-size: 18px; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .aln-op:disabled { background: transparent; border-style: dashed; cursor: not-allowed; }
  .aln-op:disabled :is(.alh-llavero, strong) { opacity: 0.45; }
  @media (hover: hover) { .aln-op:not(:disabled):hover, .aln-hecho:hover { border-color: var(--color-primary); } }
  .aln :is(.aln-op, .aln-hecho, .aln-atajo, .aln-medio):focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .aln .rv-input { min-height: 52px; font-size: 17px; border-radius: 12px; }
  .aln-total { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 0 0 4px; font-size: 16px; color: var(--color-body); }
  .aln-total b { font-size: 34px; line-height: 1; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; color: var(--color-text); }
  .aln-dos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 14px 0 0; }
  .aln-medios { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .aln-medio { appearance: none; border: 2px solid var(--color-border); background: var(--color-bg); color: var(--color-text); border-radius: 12px; font: inherit; font-size: 15px; font-weight: 600; min-height: 48px; padding: 6px 14px; cursor: pointer; }
  .aln-medio small { display: block; font-size: 13.5px; font-weight: 500; color: var(--color-body); }
  .aln-medio[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .aln .alh-llavero { flex-shrink: 0; }
  .aln .alh-llavero path { fill: var(--fob); stroke: var(--fob-txt); stroke-width: 3; }
  .aln .alh-llavero text { fill: var(--fob-txt); font-weight: 800; letter-spacing: -0.03em; }
  .dark .aln .alh-llavero path { stroke: var(--fob); }
`

type Paso = 'cuando' | 'cual' | 'quien' | 'plata'
export interface Opcion { p: Propiedad; i: number; total: number; motivo: string | null; ocupada: boolean }

/** Cada propiedad por noche para esas fechas: su total, y por qué no si no se puede. Primero las que sí, de la más barata. */
export function opcionesPara(n: NegocioAlquiler, reservas: Reserva[], entrada: ISO, salida: ISO, personas: number): Opcion[] {
  return n.propiedades.map((p, i) => ({ p, i })).filter(({ p }) => !esMensual(p)).map(({ p, i }) => {
    const ocupadas = rangosOcupados(n, reservas, p.id)
    const ocupada = !!chocaRango(entrada, salida, ocupadas)
    const motivo = ocupada ? 'Ocupada esos días' : personas > p.huespedes ? `Entran hasta ${p.huespedes}` : motivoNoReservable(entrada, salida, p.tarifa, ocupadas)
    return { p, i, total: precioEstadia(entrada, salida, p.tarifa).total, motivo, ocupada }
  }).sort((a, b) => Number(!!a.motivo) - Number(!!b.motivo) || a.total - b.total || a.i - b.i)
}

/** Lo que más se pregunta: esta noche, este finde (viernes a domingo) y el otro. */
export function atajosDe(hoy: ISO): { label: string; entrada: ISO; salida: ISO }[] {
  const d = diaSemana(hoy)
  // Sábado o domingo: lo que queda de este finde es "esta noche". Van los dos que siguen.
  const viernes = sumarDias(hoy, d <= 4 ? 4 - d : 11 - d)
  return [
    { label: 'Esta noche', entrada: hoy, salida: sumarDias(hoy, 1) },
    { label: d <= 4 ? 'Este finde' : 'Finde que viene', entrada: viernes, salida: sumarDias(viernes, 2) },
    { label: d <= 4 ? 'El otro finde' : 'El siguiente', entrada: sumarDias(viernes, 7), salida: sumarDias(viernes, 9) },
  ]
}

/**
 * Hasta cuándo sería ese atajo: si lo que está libre pide más noches que las del atajo, las que pide. Así "Esta noche"
 * ofrece dos noches en lugar de decir que no hay lugar. null = no hay ninguna libre.
 */
export function salidaDeAtajo(a: { entrada: ISO; salida: ISO }, unidades: { minNoches: number; ocupadas: RangoOcupado[] }[]): ISO | null {
  const pedidas = nochesEntre(a.entrada, a.salida)
  return unidades.map(u => ({ s: sumarDias(a.entrada, Math.max(pedidas, u.minNoches)), u })).filter(x => !chocaRango(a.entrada, x.s, x.u.ocupadas)).map(x => x.s).sort()[0] ?? null
}

const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
/** Los que coinciden con lo escrito, por nombre o teléfono. */
export function buscarClientes(clientes: Cliente[], texto: string): Cliente[] {
  const q = plano(texto), tel = q.replace(/\D/g, '')
  return q ? clientes.filter(c => plano(c.nombre).includes(q) || (tel.length >= 3 && c.telefono.replace(/\D/g, '').includes(tel))) : []
}

export function NuevaEstadia({ negocio, reservas, clientes, pre, onCerrar, onReservar, onPorMes }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; pre: Partial<Reserva>; onCerrar: () => void; onReservar: (r: Reserva, c: Cliente) => Promise<string | null>; onPorMes: (unidadId: string) => void }) {
  const palabras = palabrasDe(negocio)
  const porNoche = negocio.propiedades.filter(p => !esMensual(p))
  const porMes = negocio.propiedades.filter(p => esMensual(p))
  const [rango, setRango] = useState<Rango>({ entrada: pre.entrada ?? null, salida: pre.salida ?? null })
  const [mes, setMes] = useState<ISO>(pre.entrada ?? HOY)
  const [personas, setPersonas] = useState(pre.huespedes ?? 2)
  const [unidadId, setUnidadId] = useState(pre.unidadId ?? (porNoche.length === 1 ? porNoche[0].id : ''))
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [busca, setBusca] = useState('')
  const [nuevo, setNuevo] = useState<{ nombre: string; telefono: string } | null>(null)
  const [acordado, setAcordado] = useState<number | null>(null)
  const [cambiaPrecio, setCambiaPrecio] = useState(false)
  const [yaPago, setYaPago] = useState(false)
  const [metodo, setMetodo] = useState<MetodoDePago>('TRANSFERENCIA')
  const [conNota, setConNota] = useState(false)
  const [nota, setNota] = useState('')
  const [abierto, setAbierto] = useState<Paso | null>(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Lo toma el botón de agregar a alguien nuevo: el clic y el toque seguidos no lo guardan dos veces.
  const mandando = useRef(false)

  const { entrada, salida } = rango
  const hayFechas = !!entrada && !!salida
  const opciones = hayFechas ? opcionesPara(negocio, reservas, entrada, salida, personas) : []
  const opcion = opciones.find(o => o.p.id === unidadId && !o.motivo)
  const nuevoListo = !!nuevo && nuevo.nombre.trim().length >= 3
  const quien: Cliente | null = cliente
  const paso: Paso = abierto ?? (!hayFechas ? 'cuando' : !opcion ? 'cual' : !quien ? 'quien' : 'plata')
  const total = opcion ? acordado ?? opcion.total : 0
  const sena = opcion ? (acordado !== null ? senaPara(negocio, acordado, acordado) : senaPara(negocio, precioEstadia(entrada!, salida!, opcion.p.tarifa).subtotal, opcion.total)) : 0

  // Una noche está ocupada en el calendario si no queda ninguna libre (o si ya se eligió cuál, si esa no está).
  const fija = pre.unidadId ? porNoche.find(p => p.id === pre.unidadId) : undefined
  const miradas = (fija ? [fija] : porNoche).map(p => rangosOcupados(negocio, reservas, p.id))
  const tomadas = miradas.map(nochesOcupadas)
  const topeDe = (e: ISO) => miradas.map((o: RangoOcupado[]) => salidaMaxima(e, o)).filter((x): x is ISO => !!x).sort().at(-1) ?? null
  const elegirFechas = (r: Rango) => { setRango(r); setAcordado(null); setError(''); if (r.entrada && r.salida) setAbierto(null); else setAbierto('cuando') }

  const agendar = async () => {
    if (!opcion || !quien || !entrada || !salida) { setAbierto(null); setError(!hayFechas ? 'Elegí las fechas.' : !opcion ? `Elegí ${palabras.genero === 'm' ? 'un' : 'una'} ${palabras.unidad}.` : `Falta para quién es.`); return }
    if (total <= 0) { setError('Escribí el precio.'); return }
    if (mandando.current) return
    mandando.current = true
    setError(''); setGuardando(true)
    const senaYa = sena > 0 && yaPago
    const motivo = await onReservar({
      id: idNuevo('n'), unidadId: opcion.p.id, clienteId: quien.id, creada: HOY, extras: [], total, sena, senaPagada: senaYa, saldoPagado: false, estado: sena > 0 && !senaYa ? 'pendiente' : 'confirmada',
      ...(senaYa ? { pagoMetodo: metodo } : {}), ...(acordado !== null ? { precioAcordado: true } : {}), nota: nota.trim() || undefined, entrada, salida, huespedes: personas,
    }, quien)
    mandando.current = false
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }

  const hecho = (p: Paso, contenido: ReactNode, dibujo?: ReactNode) => <button type="button" className="aln-hecho" onClick={() => setAbierto(p)}>{dibujo}<span>{contenido}</span><Pencil size={17} aria-label="Cambiar" /></button>
  const coinciden = buscarClientes(clientes, busca)
  // Sin escribir nada: los últimos que reservaron, que son los que más vuelven a llamar.
  const recientes = [...reservas].sort((a, b) => b.creada.localeCompare(a.creada)).map(r => clientes.find(c => c.id === r.clienteId)).filter((c, i, l): c is Cliente => !!c && l.indexOf(c) === i).slice(0, 4)
  const sugeridos = busca.trim() ? coinciden.slice(0, 6) : recientes
  const elegirCliente = (c: Cliente) => { setCliente(c); setNuevo(null); setBusca(''); setAbierto(null); setError('') }
  const abrirNuevo = () => { const soloTel = /^[\d\s()+-]{6,}$/.test(busca.trim()); setNuevo(soloTel ? { nombre: '', telefono: busca.trim() } : { nombre: busca.trim(), telefono: '' }) }
  const ocupadasTxt = opciones.filter(o => o.ocupada).length

  return (
    <Modal titulo="Nueva reserva" onCerrar={onCerrar} ancho={520} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span>}
      <button type="button" className="rv-btn rv-btn--primario" style={{ minHeight: 54, fontSize: 17, flex: '1 1 100%', borderRadius: 14 }} onClick={() => void agendar()} disabled={guardando || !opcion || !quien} aria-busy={guardando}>
        <Check size={19} aria-hidden /> {guardando ? 'Guardando…' : opcion ? `Agendar por ${pesos(total)}` : 'Agendar'}
      </button>
    </>}>
      <div className="aln">
        <style>{CSS}</style>
        {/* 1 · Cuándo */}
        {paso !== 'cuando' ? hecho('cuando', <>{rangoTxt(entrada!, salida!)}<small>{nochesTxt(nochesEntre(entrada!, salida!))}</small></>) : (
          <section className="aln-paso">
            <h3>¿Cuándo?</h3>
            <div className="aln-atajos">
              {atajosDe(HOY).map(a => {
                const hasta = salidaDeAtajo(a, (fija ? [fija] : porNoche).map((p, i) => ({ minNoches: p.tarifa.minNoches, ocupadas: miradas[i] })))
                const de = hasta ? nochesEntre(a.entrada, hasta) : 0
                return <button key={a.label} type="button" className="aln-atajo" disabled={!hasta} onClick={() => { setMes(a.entrada); elegirFechas({ entrada: a.entrada, salida: hasta }) }}>{a.label}<small>{!hasta ? 'sin lugar' : de > nochesEntre(a.entrada, a.salida) ? `desde ${nochesTxt(de)}` : fechaCorta(a.entrada)}</small></button>
              })}
            </div>
            <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} minMes={HOY} rango={rango} onRango={elegirFechas} estadoDe={f => ({ deshabilitado: f < HOY, ocupado: tomadas.every(t => t.has(f)) })} salidaMaxima={topeDe} />
            <p className="aln-guia">{!entrada ? 'Tocá el día que llegan.' : !salida ? `Llegan el ${fechaCorta(entrada)}. Ahora tocá el día que se van.` : 'Para cambiarlas, tocá otro día de llegada.'}</p>
          </section>
        )}

        {/* 2 · Cuál */}
        {hayFechas && paso !== 'cuando' && (paso !== 'cual' && opcion ? hecho('cual', <>{opcion.p.nombre}<small>{cuenta(personas, 'persona', 'personas')} · {pesos(opcion.total)}</small></>, <Llavero i={opcion.i} sigla={siglaDeUnidad(opcion.p.nombre)} size={38} />) : paso === 'cual' && (
          <section className="aln-paso">
            <h3>{opciones.some(o => !o.motivo) ? '¿Cuál?' : 'No hay lugar'}</h3>
            <div className="aln-gente" role="group" aria-label="Cuántas personas">
              <span>Personas</span>
              <button type="button" className="rv-btn rv-btn--icono" onClick={() => setPersonas(Math.max(1, personas - 1))} disabled={personas <= 1} aria-label="Una menos"><Minus size={18} aria-hidden /></button>
              <b aria-live="polite">{personas}</b>
              <button type="button" className="rv-btn rv-btn--icono" onClick={() => setPersonas(personas + 1)} disabled={personas >= Math.max(...porNoche.map(p => p.huespedes))} aria-label="Una más"><Plus size={18} aria-hidden /></button>
            </div>
            <ul className="aln-lista">
              {opciones.filter(o => !o.ocupada).map(o => (
                <li key={o.p.id}><button type="button" className="aln-op" disabled={!!o.motivo} onClick={() => { setUnidadId(o.p.id); setAcordado(null); setAbierto(null); setError('') }}>
                  <Llavero i={o.i} sigla={siglaDeUnidad(o.p.nombre)} size={42} /><span>{o.p.nombre}<small>{o.motivo ?? `Entran hasta ${o.p.huespedes}`}</small></span><strong>{pesos(o.total)}</strong>
                </button></li>
              ))}
            </ul>
            {ocupadasTxt > 0 && <p className="aln-guia">{opciones.length === ocupadasTxt ? `Está todo ocupado del ${rangoTxt(entrada!, salida!)}. Probá con otras fechas.` : `${cuenta(ocupadasTxt, `${palabras.unidad} más está ocupada`, `${palabras.unidades} más están ocupadas`)} esos días.`}</p>}
          </section>
        ))}

        {/* 3 · Para quién */}
        {opcion && paso !== 'cuando' && paso !== 'cual' && (paso !== 'quien' && quien ? <>{hecho('quien', <>{quien.nombre}{quien.telefono && <small>{quien.telefono}</small>}</>)}<AvisoDeCliente id={quien.id} /></> : paso === 'quien' && (
          <section className="aln-paso">
            <h3>¿Para quién?</h3>
            {nuevo ? (
              <div className="rv-pila">
                <Campo label="Nombre" value={nuevo.nombre} onChange={nombre => setNuevo({ ...nuevo, nombre })} />
                <Campo label="Celular" value={nuevo.telefono} onChange={telefono => setNuevo({ ...nuevo, telefono })} inputMode="tel" ayuda="Para escribirle por WhatsApp." />
                <div className="aln-dos" style={{ marginTop: 0 }}>
                  <button type="button" className="rv-btn" style={{ minHeight: 48 }} onClick={() => setNuevo(null)}>Volver a buscar</button>
                  <button type="button" className="rv-btn rv-btn--primario" style={{ minHeight: 48 }} disabled={!nuevoListo} onClick={() => elegirCliente({ id: idNuevo('ka'), nombre: nuevo.nombre.trim(), telefono: nuevo.telefono.trim() })}>Listo</button>
                </div>
              </div>
            ) : (
              <>
                <Campo label="Nombre o teléfono" value={busca} onChange={setBusca} placeholder="Escribí para buscar" />
                <ul className="aln-lista" style={{ marginTop: 12 }}>
                  <li><button type="button" className="aln-op" onClick={abrirNuevo}><UserPlus size={22} aria-hidden style={{ margin: '0 8px', color: 'var(--color-primary)' }} /><span>{busca.trim() ? `Agregar a ${busca.trim()}` : 'Alguien nuevo'}</span><ChevronRight size={18} aria-hidden /></button></li>
                  {sugeridos.map(c => { const veces = reservas.filter(r => r.clienteId === c.id && r.estado !== 'cancelada' && (r.salida ?? '') <= HOY).length; return <li key={c.id}><button type="button" className="aln-op" style={{ paddingLeft: 14 }} onClick={() => elegirCliente(c)}><span>{c.nombre}<small>{[c.telefono, veces ? `ya vino ${cuenta(veces, 'vez', 'veces')}` : ''].filter(Boolean).join(' · ')}</small></span><ChevronRight size={18} aria-hidden /></button></li> })}
                </ul>
              </>
            )}
          </section>
        ))}

        {/* 4 · Cuánto */}
        {paso === 'plata' && opcion && (
          <section className="aln-paso">
            <h3>¿Cuánto?</h3>
            <p className="aln-total"><span>Total</span><b>{pesos(total)}</b></p>
            {cambiaPrecio ? <CampoNumero label="El precio que arreglaron" plata valor={total} onValor={setAcordado} ayuda={`Con tus precios serían ${pesos(opcion.total)}.`} /> : <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15 }} onClick={() => setCambiaPrecio(true)}>Arreglamos otro precio</button>}
            {sena > 0 && (
              <>
                <div className="aln-dos" role="group" aria-label="La seña">
                  <button type="button" className="aln-medio" aria-pressed={!yaPago} onClick={() => setYaPago(false)}>Falta la seña<small>{pesos(sena)}</small></button>
                  <button type="button" className="aln-medio" aria-pressed={yaPago} onClick={() => setYaPago(true)}>Ya la pagó<small>queda confirmada</small></button>
                </div>
                {yaPago && <div className="aln-medios" role="group" aria-label="Cómo la pagó">{METODOS_DE_PAGO.map(m => <button key={m.id} type="button" className="aln-medio" aria-pressed={metodo === m.id} onClick={() => setMetodo(m.id)}>{m.label}</button>)}</div>}
              </>
            )}
            {conNota ? <div style={{ marginTop: 14 }}><Area label="Nota" value={nota} onChange={setNota} maxLength={300} placeholder="Vienen con perro, llegan tarde…" /></div> : <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15, marginTop: 6 }} onClick={() => setConNota(true)}><Plus size={16} aria-hidden /> Agregar una nota</button>}
          </section>
        )}

        {/* Lo que falta, para saber cuánto queda. */}
        {paso === 'cuando' && <p className="aln-falta">Después: cuál, para quién y cuánto</p>}
        {paso === 'cual' && <p className="aln-falta">Después: para quién y cuánto</p>}
        {porMes.length > 0 && (paso === 'cuando' || paso === 'cual') && <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15, alignSelf: 'flex-start' }} onClick={() => onPorMes(porMes[0].id)}>Es un alquiler por mes</button>}
      </div>
    </Modal>
  )
}
