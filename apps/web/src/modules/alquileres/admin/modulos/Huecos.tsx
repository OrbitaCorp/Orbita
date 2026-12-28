// Llenar huecos: alguien avisa que no viene y ese horario se ofrece en el
// momento a quienes más probable es que lo quieran, con el descuento que el
// dueño decida. WhatsApp abre cada mensaje escrito y se manda con un toque: no
// se manda solo (mandar en masa por WhatsApp exige su servicio pago). Queda
// anotado a quién se le escribió, para no repetir ni cansar a nadie, y al que
// dice que sí se le reserva desde acá.
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BellOff, BellRing, Check, ChevronRight, MessageCircle, Pencil, Plus, Users, X } from 'lucide-react'
import { DIAS_SEMANA, diaSemana, fechaCorta, hhmm, rangoTxt, type ISO } from '@/lib/reservas/fechas'
import { franjasDelDia } from '@/lib/reservas/disponibilidad'
import { pesos } from '@/lib/reservas/precio'
import { Area, Modal, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, aperturaDe, cuenta, unidadPorId, type Cliente, type Reserva } from '../../datos'
import { aQuienOfrecer, claveDeHueco, conDescuento, enEspera, liberados, loEsperan, mensajeDeHueco, nochesSueltas, paraQuienPidio, paraTodos, paraUno, precioDeHueco, sigueLibre, tituloDeHueco, type Hueco } from '../../datos/huecos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { libreEnFechas } from '../../datos/series'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero, idNuevo } from '../configuracion/comun'
import { Facil, Pregunta } from '../facil'
import { nombreDePila } from '../llaves'
import { Semana } from '../Semana'
import { quienDe, type PropsModulo } from './comunes'

const CSS = `
  .hue h1 { margin: 0 0 18px; font-size: clamp(30px, 8vw, 40px); line-height: 1.02; font-weight: 700; letter-spacing: -0.035em; color: var(--color-text); text-wrap: balance; }
  .hue h2 { margin: 26px 0 10px; font-size: 20px; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
  .hue-ancho { max-width: 640px; }
  /* El cupón: lo que se pierde si nadie viene. El borde troquelado separa cuándo es de cuánto vale. */
  .hue-cupon { appearance: none; width: 100%; border: 0; padding: 0; font: inherit; text-align: left; cursor: pointer; display: grid; grid-template-columns: minmax(0, 1fr) auto; border-radius: 18px; background: #12275A; color: #FFFFFF; margin-bottom: 12px; position: relative; }
  .hue-cupon > span { padding: 18px 16px 18px 20px; min-width: 0; }
  .hue-cupon b { display: block; font-size: 24px; line-height: 1.1; letter-spacing: -0.03em; }
  .hue-cupon small { display: block; margin-top: 5px; font-size: 14.5px; line-height: 1.35; color: #D5E2FB; }
  .hue-cupon > strong { position: relative; display: grid; align-content: center; justify-items: center; gap: 4px; min-width: 116px; padding: 14px 12px; border-left: 3px dotted rgba(255,255,255,0.4); font-size: 20px; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .hue-cupon > strong::before, .hue-cupon > strong::after { content: ''; position: absolute; left: -11px; width: 20px; height: 20px; border-radius: 50%; background: var(--color-surface); }
  .hue-cupon > strong::before { top: -10px; }
  .hue-cupon > strong::after { bottom: -10px; }
  .hue-cupon > strong em { font-style: normal; font-size: 13.5px; font-weight: 600; letter-spacing: 0; padding: 4px 10px; border-radius: 999px; background: #FFC83D; color: #2E1D00; white-space: nowrap; }
  .hue-cupon > strong s { font-size: 14px; font-weight: 500; color: #D5E2FB; }
  .hue-espera { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; padding: 5px 10px; border-radius: 999px; font-style: normal; font-size: 14px; font-weight: 600; background: #8FE3BE; color: #06301F; }
  .hue-cupon:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 3px; }
  div.hue-cupon { cursor: default; }
  .hue-suelta { background: var(--color-bg); color: var(--color-text); box-shadow: inset 0 0 0 1px var(--color-border); }
  .hue-suelta small, .hue-suelta > strong s { color: var(--color-body); }
  .hue-suelta > strong { border-left-color: var(--color-border-strong); }
  .hue-volver { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 8px 0 0; border: 0; background: none; font: inherit; font-size: 15px; font-weight: 600; color: var(--color-body); cursor: pointer; }
  .hue-texto { margin: 0; padding: 14px 16px; border-radius: 4px 16px 16px 16px; background: #DDF6E3; color: #0F2A18; font-size: 15px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
  .hue-gente { list-style: none; margin: 0; padding: 0; border-radius: 18px; background: var(--color-bg); overflow: hidden; }
  .hue-gente li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 10px; padding: 12px 14px; }
  .hue-gente li + li { border-top: 1px solid var(--color-border); }
  .hue-gente li > div:first-child b { display: block; font-size: 16px; color: var(--color-text); }
  .hue-gente li > div:first-child span { font-size: 14px; line-height: 1.35; color: var(--color-body); }
  .hue-gente li > div:first-child span b.hue-pidio { display: inline; font-size: 14px; color: var(--chip-success-fg, #0B6B42); }
  .hue-gente li[data-escrito='true'] { background: var(--color-surface-alt); }
  .hue-gente .rv-btn { min-height: 44px; }
  .hue-acc { display: flex; gap: 6px; }
  .hue-pie { position: sticky; bottom: calc(12px + env(safe-area-inset-bottom)); z-index: 5; margin-top: 18px; }
  .hue-pie .rv-btn { width: 100%; min-height: 58px; border-radius: 16px; font-size: 17px; box-shadow: 0 10px 24px -12px rgba(18,39,90,0.55); }
`
type Avisado = DatosDe['oferta']['avisados'][number]
const PCTS = [0, 10, 20, 30]
const menosTxt = (n: number, u: string, v: string, t: string) => (n ? `${cuenta(n, u, v)} ${t}` : '')

export default function Huecos(p: PropsModulo) {
  const { negocio, reservas, clientes, registros, reservaInicial } = p
  const libres = liberados(negocio, reservas, HOY, AHORA)
  const sueltas = nochesSueltas(negocio, reservas, HOY).filter(h => !libres.some(l => claveDeHueco(l) === claveDeHueco(h)))
  const [elegido, setElegido] = useState<Hueco | null>(() => libres.find(h => h.de === reservaInicial) ?? null)
  const [otro, setOtro] = useState(false)
  const [todas, setTodas] = useState(false)
  const [quitar, setQuitar] = useState<Registro<'espera'> | null>(null)
  const esperan = enEspera(registros, HOY)
  const ofertas = deTipo(registros, 'oferta')
  const llenos = ofertas.filter(o => o.estado === 'tomada' && o.fecha && o.fecha.slice(0, 7) === HOY.slice(0, 7))
  const ofertaDe = (h: Hueco) => ofertas.find(o => o.recursoId === h.unidadId && o.fecha === h.fecha && (o.datos.inicio ?? o.datos.salida) === (h.inicio ?? h.salida))

  if (elegido) return <Ofrecer key={claveDeHueco(elegido)} {...p} hueco={elegido} oferta={ofertaDe(elegido)} onVolver={() => setElegido(null)} />
  const cupon = (h: Hueco, suelta = false) => {
    const de = reservas.find(r => r.id === h.de)
    const escritos = ofertaDe(h)?.datos.avisados.length ?? 0
    const loQuieren = loEsperan(registros, h, HOY)
    return (
      <button key={claveDeHueco(h)} type="button" className={`hue-cupon${suelta ? ' hue-suelta' : ''}`} onClick={() => setElegido(h)}>
        <span><b>{tituloDeHueco(h, HOY)}</b><small>{unidadPorId(negocio, h.unidadId)?.nombre}{de ? `. Era de ${quienDe(de, clientes)}` : ''}{escritos > 0 ? `. Ya le escribiste a ${escritos}` : ''}</small>{loQuieren.length > 0 && <em className="hue-espera"><BellRing size={15} aria-hidden /> {loQuieren.length === 1 ? `${nombreDePila(loQuieren[0].datos.nombre)} lo está esperando` : `${loQuieren.length} lo están esperando`}</em>}</span>
        <strong>{pesos(h.precio)}<em>Ofrecer</em></strong>
      </button>
    )
  }
  return (
    <div className="rv-pagina hue"><style>{CSS}</style>
      <div className="hue-ancho">
        <h1>{libres.length ? `${libres.length === 1 ? 'Se liberó un lugar' : `Se liberaron ${libres.length} lugares`} y nadie lo${libres.length === 1 ? '' : 's'} tomó` : sueltas.length ? `Tenés ${cuenta(sueltas.length, 'hueco', 'huecos')} entre reservas` : 'Nada para llenar por ahora'}</h1>
        {libres.map(h => cupon(h))}
        {!libres.length && !sueltas.length && <p style={{ margin: '0 0 16px', fontSize: 16, lineHeight: 1.45 }}>Cuando alguien cancele, va a aparecer acá para que se lo ofrezcas a otros.</p>}
        {negocio.tipo === 'cancha' && <button type="button" className="rv-btn" style={{ minHeight: 52, width: '100%', fontSize: 16, borderRadius: 14 }} onClick={() => setOtro(true)}><Plus size={18} aria-hidden /> Ofrecer otro horario</button>}
        {sueltas.length > 0 && <>{libres.length > 0 && <h2>Noches sueltas entre dos reservas</h2>}{sueltas.slice(0, todas ? undefined : 4).map(h => cupon(h, true))}{sueltas.length > 4 && !todas && <button type="button" className="rv-btn" style={{ width: '100%', minHeight: 48 }} onClick={() => setTodas(true)}>Ver las {sueltas.length}</button>}</>}
        {esperan.length > 0 && <><h2>Esperan que se libere ({esperan.length})</h2><ul className="hue-gente">{esperan.map(e => {
          const wa = linkWhatsApp(e.datos.telefono)
          return <li key={e.id}><div><b>{e.datos.nombre}</b><span>{unidadPorId(negocio, e.recursoId ?? '')?.nombre}, {e.datos.salida ? rangoTxt(e.fecha!, e.datos.salida) : `${fechaCorta(e.fecha!)} a las ${hhmm(e.datos.inicio ?? 0)}`}</span></div><div className="hue-acc">{wa && <a className="rv-btn" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${e.datos.nombre} por WhatsApp`}><MessageCircle size={18} aria-hidden /></a>}<button type="button" className="rv-btn rv-btn--icono" onClick={() => setQuitar(e)} aria-label={`Quitar de la espera a ${e.datos.nombre}`}><X size={17} aria-hidden /></button></div></li>
        })}</ul></>}
        {llenos.length > 0 && <p style={{ margin: '22px 0 0', fontSize: 16, lineHeight: 1.45 }}><b style={{ color: 'var(--color-text)' }}>Este mes recuperaste {pesos(llenos.reduce((s, o) => s + o.datos.precio, 0))}</b> llenando {cuenta(llenos.length, 'hueco', 'huecos')}.</p>}
      </div>
      {quitar && <Pregunta titulo={`¿Quitar a ${quitar.datos.nombre} de la espera?`} texto="No te lo vamos a proponer cuando ese lugar se libere." volver="Volver" onVolver={() => setQuitar(null)} respuestas={[{ label: 'Quitar', Icon: X, onElegir: () => { void p.cambiar(quitar, { estado: 'cerrada' }, 'Quitado de la espera'); setQuitar(null) } }]} />}
      {otro && <OtroHorario {...p} onCerrar={() => setOtro(false)} onElegir={h => { setOtro(false); setElegido(h) }} />}
    </div>
  )
}

/** Una hora floja que nadie reservó: también se puede ofrecer. */
function OtroHorario({ negocio: n, reservas, onElegir, onCerrar }: PropsModulo & { onElegir: (h: Hueco) => void; onCerrar: () => void }) {
  const [dia, setDia] = useState<ISO>(HOY)
  const [hora, setHora] = useState<number | null>(null)
  const libresA = (f: ISO, h: number) => (f === HOY && h <= AHORA ? [] : n.unidades.filter(u => libreEnFechas(n, reservas, u.id, [f], h, h + n.duracionMin).libres.length > 0))
  const horasDe = (f: ISO) => franjasDelDia(aperturaDe(n, f), [], { paso: n.pasoMin, duracion: n.duracionMin }).map(x => x.inicio).filter(h => f !== HOY || h > AHORA)
  return (
    <Modal titulo="Ofrecer otro horario" ancho={520} onCerrar={onCerrar}>
      <Facil>
        <Semana dia={dia} onDia={f => { setDia(f); setHora(null) }} hay={f => horasDe(f).some(h => libresA(f, h).length > 0)} />
        <h4 style={{ marginTop: 0 }}>¿A qué hora?</h4>
        <div className="car-horas" role="group" aria-label="A qué hora">{horasDe(dia).map(h => { const k = libresA(dia, h).length; return <button key={h} type="button" aria-pressed={hora === h} disabled={!k} onClick={() => setHora(h)}>{hhmm(h)}<small>{k ? cuenta(k, 'libre', 'libres') : 'nada'}</small></button> })}</div>
        {hora !== null && <><h4 style={{ marginTop: 0 }}>¿Cuál?</h4><ul className="aln-lista">{libresA(dia, hora).map(u => {
          const h = { unidadId: u.id, fecha: dia, inicio: hora, fin: hora + n.duracionMin }
          const precio = precioDeHueco(n, h)
          return <li key={u.id}><button type="button" className="aln-op" style={{ paddingLeft: 14 }} onClick={() => onElegir({ ...h, precio })}><span>{u.nombre}<small>{u.detalle}</small></span><strong>{pesos(precio)}</strong></button></li>
        })}</ul></>}
      </Facil>
    </Modal>
  )
}

function Ofrecer({ negocio: n, reservas, clientes, registros, personas = [], hueco: h, oferta, crear, cambiar, onReservar, onVerReserva, onVolver }: PropsModulo & { hueco: Hueco; oferta?: Registro<'oferta'>; onVolver: () => void }) {
  const yaPct = oferta ? Math.round((1 - oferta.datos.precio / Math.max(1, h.precio)) * 100) : 0
  const [pct, setPct] = useState<number | null>(oferta && !PCTS.includes(yaPct) ? null : yaPct)
  const [aMano, setAMano] = useState(oferta?.datos.precio ?? h.precio)
  const precio = pct === null ? aMano : conDescuento(h.precio, pct)
  const [cuerpo, setCuerpo] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [recien, setRecien] = useState<Avisado[]>([])
  const [dijoQueSi, setDijoQueSi] = useState<Cliente | null>(null)
  const [callar, setCallar] = useState<Cliente | null>(null)
  const [cuantos, setCuantos] = useState(8)
  const [error, setError] = useState('')
  const texto = cuerpo ?? mensajeDeHueco(n, h, precio, HOY)
  const { candidatos, afuera } = aQuienOfrecer(n, reservas, clientes, registros, personas, h, HOY)
  const avisados = [...(oferta?.datos.avisados ?? []), ...recien.filter(a => !oferta?.datos.avisados.some(b => b.clienteId === a.clienteId))]
  const escrito = (c: Cliente) => avisados.some(a => a.clienteId === c.id)
  const siguiente = candidatos.find(c => !escrito(c.cliente))
  const libre = sigueLibre(n, reservas, h, HOY, AHORA)
  const tomada = oferta?.estado === 'tomada' ? oferta : undefined
  const unidad = unidadPorId(n, h.unidadId)
  const loPidio = (c: Cliente) => candidatos.find(x => x.cliente.id === c.id)?.espera
  const mensajePara = (c: Cliente) => (loPidio(c) ? paraQuienPidio : paraUno)(n, nombreDePila(c.nombre), texto)
  const enlace = (c: Cliente) => linkWhatsApp(c.telefono, mensajePara(c)) ?? '#'
  const pidieron = candidatos.filter(c => c.espera).length

  // Se toca uno atrás de otro, más rápido de lo que contesta el servidor: se junta lo pendiente y se guarda de a una vez.
  const ultima = useRef(oferta)
  useEffect(() => { ultima.current = oferta })
  const cola = useRef<Avisado[]>([])
  const guardando = useRef(false)
  const datosCon = (l: Avisado[]): DatosDe['oferta'] => ({ ...(h.salida ? { salida: h.salida } : { inicio: h.inicio, fin: h.fin }), precio, antes: h.precio, avisados: [...(ultima.current?.datos.avisados ?? []), ...l.filter(a => !ultima.current?.datos.avisados.some(b => b.clienteId === a.clienteId))] })
  const guardar = async () => {
    if (guardando.current) return
    guardando.current = true
    while (cola.current.length) {
      const l = cola.current
      cola.current = []
      const motivo = ultima.current ? await cambiar(ultima.current, { datos: datosCon(l) }) : await crear({ tipo: 'oferta', recursoId: h.unidadId, fecha: h.fecha, datos: datosCon(l) })
      if (motivo) { setError(`No se pudo anotar a quién le escribiste: ${motivo}`); break }
      // Que llegue lo guardado (con su versión nueva) antes de seguir con lo que se tocó mientras tanto.
      await new Promise(r => setTimeout(r, 60))
    }
    guardando.current = false
  }
  const anotar = (c: Cliente) => {
    if (escrito(c)) return
    const a: Avisado = { clienteId: c.id, clienteNombre: c.nombre, telefono: c.telefono, el: HOY }
    setRecien(l => [...l, a]); cola.current.push(a); void guardar()
  }

  const reservar = async (c: Cliente) => {
    setDijoQueSi(null); setError('')
    if (!onReservar) return
    const r: Reserva = {
      id: idNuevo('n'), unidadId: h.unidadId, clienteId: c.id, estado: 'confirmada', creada: HOY, extras: [], total: precio, sena: 0, senaPagada: false, saldoPagado: false, nota: 'De un hueco que se ofreció',
      ...(precio !== h.precio ? { precioAcordado: true } : {}), ...(h.salida ? { entrada: h.fecha, salida: h.salida, huespedes: Math.max(1, h.huespedes ?? 1) } : { fecha: h.fecha, inicio: h.inicio, fin: h.fin }),
    }
    const motivo = await onReservar(r, c)
    if (motivo) { setError(motivo); return }
    const pedido = loPidio(c)
    if (pedido) await cambiar(pedido, { estado: 'cerrada' })
    const datos = datosCon([])
    const fallo = ultima.current ? await cambiar(ultima.current, { estado: 'tomada', datos: { ...datos, precio } }) : await crear({ tipo: 'oferta', estado: 'tomada', recursoId: h.unidadId, fecha: h.fecha, datos })
    if (fallo) setError(`La reserva quedó hecha, pero no se pudo anotar el hueco como lleno: ${fallo}`)
  }
  const noMas = async (c: Cliente) => {
    setCallar(null)
    const f = deTipo(registros, 'ficha').find(x => x.datos.clienteId === c.id)
    const motivo = f ? await cambiar(f, { datos: { ...f.datos, sinAvisos: true } }, 'No le vas a ofrecer más huecos') : await crear({ tipo: 'ficha', datos: { clienteId: c.id, clienteNombre: c.nombre, telefono: c.telefono, bloqueado: false, perdonadas: [], sinAvisos: true } }, 'No le vas a ofrecer más huecos')
    if (motivo) setError(motivo)
  }
  const nueva = tomada || !libre ? reservas.find(r => r.estado !== 'cancelada' && r.unidadId === h.unidadId && (h.salida ? r.entrada === h.fecha : r.fecha === h.fecha && r.inicio === h.inicio)) : undefined
  const fueraTxt = [menosTxt(afuera.conReserva, 'ya tiene', 'ya tienen', 'reserva ese día'), menosTxt(afuera.frenados, 'está frenado', 'están frenados', 'por faltas'), menosTxt(afuera.noQuieren, 'pidió', 'pidieron', 'que no le escriban'), menosTxt(afuera.sinTelefono, 'no tiene', 'no tienen', 'teléfono')].filter(Boolean).join(', ')

  return (
    <div className="rv-pagina hue"><style>{CSS}</style>
      <div className="hue-ancho">
        <button type="button" className="hue-volver" onClick={onVolver}><ArrowLeft size={18} aria-hidden /> Todos los huecos</button>
        <div className="hue-cupon"><span><b>{tituloDeHueco(h, HOY)}</b><small>{unidad?.nombre}{h.salida ? '' : ` · ${DIAS_SEMANA[diaSemana(h.fecha)].toLowerCase()} de ${hhmm(h.inicio ?? 0)} a ${hhmm(h.fin ?? 0)}`}</small></span><strong>{precio < h.precio && <s>{pesos(h.precio)}</s>}{pesos(precio)}</strong></div>
        {error && <p className="rv-error" role="alert" style={{ fontSize: 15 }}>{error}</p>}

        {!libre ? (
          <Vacio titulo={nueva ? `Se lo quedó ${quienDe(nueva, clientes)}` : 'Ya no está libre'} texto={nueva ? 'El hueco está lleno. Ya figura en la agenda.' : 'Pasó la hora o se bloqueó.'} accion={nueva ? <button type="button" className="rv-btn rv-btn--primario" onClick={() => onVerReserva(nueva.id)}>Ver la reserva</button> : undefined} />
        ) : <>
          <h2>¿A cuánto lo ofrecés?</h2>
          {pidieron > 0 && <p style={{ margin: '-4px 0 12px', fontSize: 15, lineHeight: 1.4 }}><b style={{ color: 'var(--color-text)' }}>{pidieron === 1 ? 'Hay alguien esperándolo' : `Hay ${pidieron} esperándolo`}.</b> Probá primero sin descuento.</p>}
          <Facil>
            <div className="aln-medios" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }} role="group" aria-label="Descuento">
              {PCTS.map(x => <button key={x} type="button" className="aln-medio" aria-pressed={pct === x} onClick={() => setPct(x)}>{x ? `−${x}%` : 'Igual'}</button>)}
              <button type="button" className="aln-medio" aria-pressed={pct === null} onClick={() => { setAMano(precio); setPct(null) }}>Otro</button>
            </div>
            {pct === null && <CampoNumero label="El precio" plata valor={aMano} onValor={setAMano} />}
          </Facil>

          <h2>Lo que les llega</h2>
          {editando ? <Area label="El mensaje" ayuda="El saludo con su nombre y cómo dejar de recibir estos avisos se agregan solos." value={texto} onChange={setCuerpo} maxLength={600} /> : <p className="hue-texto">{(siguiente ? mensajePara(siguiente.cliente) : paraUno(n, 'Ana', texto)).split(/\*([^*\n]+)\*/).map((t, i) => (i % 2 ? <b key={i}>{t}</b> : t))}</p>}
          <div className="rv-fila" style={{ gap: 8, marginTop: 10 }}>
            <button type="button" className="rv-btn" style={{ minHeight: 44 }} onClick={() => setEditando(!editando)}>{editando ? <Check size={16} aria-hidden /> : <Pencil size={16} aria-hidden />} {editando ? 'Listo' : 'Cambiar'}</button>
            <a className="rv-btn" style={{ minHeight: 44 }} href={`https://wa.me/?text=${encodeURIComponent(paraTodos(n, texto))}`} target="_blank" rel="noopener noreferrer"><Users size={16} aria-hidden /> Mandar a un grupo o estado</a>
          </div>

          <h2>{candidatos.length ? `A quién le conviene (${candidatos.length})` : 'No hay a quién ofrecérselo'}</h2>
          {candidatos.length > 0 && <p style={{ margin: '-4px 0 12px', fontSize: 15, lineHeight: 1.4 }}>Primero, quienes más probable es que vengan. {avisados.length > 0 && <b style={{ color: 'var(--color-text)' }}>Ya le escribiste a {avisados.length}.</b>}</p>}
          <ul className="hue-gente">{candidatos.slice(0, cuantos).map(({ cliente: c, motivo, escritoEl, espera }) => {
            const ya = escrito(c)
            return (
              <li key={c.id} data-escrito={ya}>
                <div><b>{c.nombre}</b><span>{ya ? 'Le escribiste' : escritoEl ? `Le escribiste por otro hueco el ${fechaCorta(escritoEl)}` : espera ? <b className="hue-pidio">{motivo}</b> : motivo}</span></div>
                <div className="hue-acc">
                  {ya ? <button type="button" className="rv-btn rv-btn--primario" onClick={() => setDijoQueSi(c)}><Check size={16} aria-hidden /> Dijo que sí</button>
                    : <a className="rv-btn" href={enlace(c)} target="_blank" rel="noopener noreferrer" onClick={() => anotar(c)} aria-label={`Escribirle a ${c.nombre} por WhatsApp`}><MessageCircle size={18} aria-hidden /></a>}
                  {!espera && <button type="button" className="rv-btn rv-btn--icono" onClick={() => setCallar(c)} aria-label={`No ofrecerle más huecos a ${c.nombre}`}><BellOff size={17} aria-hidden /></button>}
                </div>
              </li>
            )
          })}</ul>
          {candidatos.length > cuantos && <button type="button" className="rv-btn" style={{ width: '100%', minHeight: 48, marginTop: 10 }} onClick={() => setCuantos(candidatos.length)}>Ver los {candidatos.length}</button>}
          {fueraTxt && <p style={{ margin: '12px 0 0', fontSize: 14, lineHeight: 1.4 }}>No aparecen: {fueraTxt}.</p>}
          {siguiente && precio > 0 && <div className="hue-pie"><a className="rv-btn rv-btn--primario" href={enlace(siguiente.cliente)} target="_blank" rel="noopener noreferrer" onClick={() => anotar(siguiente.cliente)}><MessageCircle size={20} aria-hidden /> {avisados.length ? 'Seguir con' : 'Escribirle a'} {nombreDePila(siguiente.cliente.nombre)} <ChevronRight size={18} aria-hidden /></a></div>}
        </>}
      </div>
      {dijoQueSi && <Pregunta titulo={`¿Se lo reservás a ${dijoQueSi.nombre}?`} texto={`${unidad?.nombre}, ${tituloDeHueco(h, HOY).toLowerCase()}, por ${pesos(precio)}.`} volver="Todavía no" onVolver={() => setDijoQueSi(null)} respuestas={[{ label: 'Sí, reservar', detalle: 'Queda en la agenda, con el pago pendiente.', Icon: Check, onElegir: () => void reservar(dijoQueSi) }]} />}
      {callar && <Pregunta titulo={`¿No escribirle más a ${callar.nombre}?`} texto="No va a aparecer más en estas listas. Puede seguir reservando como siempre." volver="Volver" onVolver={() => setCallar(null)} respuestas={[{ label: 'No ofrecerle más', Icon: BellOff, onElegir: () => void noMas(callar) }]} />}
    </div>
  )
}
