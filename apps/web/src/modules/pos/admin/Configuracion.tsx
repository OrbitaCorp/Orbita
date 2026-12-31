// Todo lo que se elige una vez: un índice y, al lado, de a una parte. Lo que se cambia en una sigue ahí al pasar a otra, hasta guardar.
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { panelGetSubscription } from '@/lib/api'
import { estadoCortesiaDe } from '@/lib/cortesia'
import { Area, BarraGuardar, Campo, FilaSwitch, Seccion, Segmentado, useBorrador } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { AVISOS, AVISO_SEMANA } from '../datos/avisos'
import type { FormatoBalanza } from '../datos/balanza'
import { puedeAbrirSinInternet } from '../datos/sinInternet'
import { CLAVES_SUBRUBROS, CONSTRUIDAS, MODULOS, MODULOS_ORDEN, SUBRUBROS, cambiarSubrubros, vistaDe, type Modulo, type Vista } from '../datos/subrubros'
import type { ConfigPos } from '../datos/tipos'
import { Balanza } from './Balanza'
import { MediosDePago, type Medio } from './MediosDePago'
import { vueltaDeClover } from './ConfigurarClover'
import { Papel, type PapelRef } from './Papel'
import { Sucursales } from './Sucursales'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { DondeEstoy, Encabezado } from './Cabeza'

interface Borrador { nombre: string; direccion: string; telefono: string; subrubros: string[]; modulos: Modulo[]; vista: Vista; anchoTicket: number; leyendaTicket: string; balanza: FormatoBalanza[]; puestos: string[]; avisosApagados: string[] }

const PARTES = ['negocio', 'rubro', 'cobros', 'sucursales', 'ticket', 'equipos', 'avisos'] as const
export type ParteDeConfig = (typeof PARTES)[number]
const parteDe = (v: string | null) => PARTES.find(p => p === v) ?? null
const enLaDireccion = () => (typeof window === 'undefined' ? '' : window.location.search)

export default function Configuracion({ en: inicial }: { en?: ParteDeConfig }) {
  const celular = useContext(DondeEstoy)?.celular ?? false
  // Clover devuelve acá con su vínculo después del #: se abre derecho donde se termina de conectar.
  const [deClover] = useState(() => typeof window !== 'undefined' && !!vueltaDeClover(window.location.hash))
  const [en, setEn] = useState<ParteDeConfig | null>(() => inicial ?? (deClover ? 'cobros' : parteDe(new URLSearchParams(enLaDireccion()).get('en'))))
  const [medio, setMedio] = useState<Medio | null>(deClover ? 'clover' : null)
  useEffect(() => {
    const atras = () => { setEn(parteDe(new URLSearchParams(window.location.search).get('en'))); setMedio(null) }
    window.addEventListener('popstate', atras)
    return () => window.removeEventListener('popstate', atras)
  }, [])
  const ir = (p: ParteDeConfig | null) => {
    setMedio(null)
    if (p === en) return
    window.history.pushState({ pos: true }, '', `${window.location.pathname}?vista=configuracion${p ? `&en=${p}` : ''}`)
    setEn(p)
  }
  const parte = en ?? (celular ? null : 'negocio')
  const { base, quien, modulos, motor, avisar } = usePos()
  const { negocio, config } = base
  const { v, set, cambiado, descartar } = useBorrador<Borrador>({
    nombre: negocio.nombre, direccion: negocio.direccion ?? '', telefono: negocio.telefono ?? '', subrubros: negocio.subrubros, modulos,
    vista: config.vista ?? vistaDe(negocio.subrubros), anchoTicket: config.anchoTicket, leyendaTicket: config.leyendaTicket ?? '', balanza: config.balanza ?? [], puestos: config.puestos ?? [], avisosApagados: config.avisosApagados ?? [],
  })
  const [guardando, setGuardando] = useState(false)
  const papel = useRef<PapelRef>(null)
  const falta = !v.nombre.trim() ? 'Poné el nombre del negocio.' : !v.subrubros.length ? 'Elegí al menos un rubro.' : null
  const guardar = async () => {
    if (guardando || falta) return
    setGuardando(true)
    try {
      await posApi.guardarNegocio({ nombre: v.nombre.trim(), direccion: v.direccion.trim() || null, telefono: v.telefono.trim() || null })
      await posApi.guardarConfig({
        anchoTicket: v.anchoTicket, leyendaTicket: v.leyendaTicket.trim() || null, subrubros: v.subrubros, modulos: v.modulos, balanza: v.balanza, puestos: v.puestos, avisosApagados: v.avisosApagados,
        // Si es la típica de su rubro no se guarda: así acompaña al rubro si después lo cambia.
        vista: v.vista === vistaDe(v.subrubros) ? null : v.vista,
      })
      await motor.refrescar()
      avisar('Guardado')
    } catch (e) { avisar('No se pudo guardar', (e as Error).message, 'error') }
    setGuardando(false)
  }
  const elegirRubro = (k: string) => {
    const nuevos = v.subrubros.includes(k) ? v.subrubros.filter(x => x !== k) : [...v.subrubros, k]
    if (v.vista === vistaDe(v.subrubros)) set('vista', vistaDe(nuevos))
    set('modulos', cambiarSubrubros(v.modulos, v.subrubros, nuevos))
    set('subrubros', nuevos)
  }
  const paraElTicket: ConfigPos = { anchoTicket: v.anchoTicket, leyendaTicket: v.leyendaTicket }
  const lugares = base.sucursales?.length ?? 1
  const deHoy: Record<ParteDeConfig, [string, string]> = {
    negocio: ['Negocio', quien.rol === 'owner' ? 'Tus datos y la suscripción' : 'Los datos que salen en el ticket'],
    rubro: ['Rubro y funciones', v.subrubros.length > 2 ? `${v.subrubros.length} rubros` : CLAVES_SUBRUBROS.filter(k => v.subrubros.includes(k)).map(k => SUBRUBROS[k].nombre).join(' y ') || 'Qué vendés'],
    cobros: ['Medios de pago', base.qr || base.posnets?.length ? 'QR y posnet conectados a la caja' : 'Conectá tu QR o tu posnet'],
    sucursales: ['Sucursales y cajas', lugares > 1 ? `${lugares} lugares` : v.puestos.length ? `${v.puestos.length + 1} cajas` : 'Un local, una caja'],
    ticket: ['Ticket', `Papel de ${v.anchoTicket} mm`],
    equipos: ['Balanza e impresora', 'También el lector'],
    avisos: ['Avisos', 'Por correo y WhatsApp'],
  }
  // Las de su rubro van a la vista, y también las que ya usa. Se mira lo guardado: así ninguna se mueve de lugar al apagarla.
  const suyas = new Set<Modulo>([...cambiarSubrubros([], [], v.subrubros), ...modulos])
  const construidas = MODULOS_ORDEN.filter(m => CONSTRUIDAS.has(m) && m !== 'cajas')
  const llave = (m: Modulo) => (
    <FilaSwitch key={m} titulo={MODULOS[m].nombre} ayuda={MODULOS[m].para} on={v.modulos.includes(m)}
      onChange={on => set('modulos', MODULOS_ORDEN.filter(x => (x === m ? on : v.modulos.includes(x))))} />
  )
  const resto = construidas.filter(m => !suyas.has(m))
  const que: Record<ParteDeConfig, () => ReactNode> = {
    negocio: () => <>
      <Seccion titulo="Negocio" bajada="Sale arriba del ticket.">
        <div className="pos-form">
          <Campo label="Nombre" value={v.nombre} onChange={x => set('nombre', x)} maxLength={60} autoComplete="organization" />
          <Campo label="Teléfono" type="tel" value={v.telefono} onChange={x => set('telefono', x)} maxLength={30} autoComplete="tel" />
          <div className="pos-entero"><Campo label="Dirección" value={v.direccion} onChange={x => set('direccion', x)} maxLength={200} autoComplete="street-address" /></div>
        </div>
      </Seccion>
      {quien.rol === 'owner' && <Suscripcion />}
    </>,
    rubro: () => <>
      <Seccion titulo="Qué vendés" bajada="Podés elegir más de uno. Cada rubro prende lo que usa.">
        <div className="pos-rubros" role="group" aria-label="Rubros">
          {CLAVES_SUBRUBROS.map(k => <button key={k} type="button" className="rv-chip" aria-pressed={v.subrubros.includes(k)} onClick={() => elegirRubro(k)}>{SUBRUBROS[k].nombre}</button>)}
        </div>
      </Seccion>
      <Seccion titulo="Funciones de tu rubro">
        {construidas.filter(m => suyas.has(m)).map(llave)}
        {resto.length > 0 && <Mas titulo="Ver las que usan otros rubros">{resto.map(llave)}</Mas>}
      </Seccion>
      <Seccion titulo="Cómo se ven los productos al vender" bajada="Es la forma con la que arranca. Después, en Vender, cada persona elige la suya.">
        <div className="pos-corto"><Segmentado label="Cómo se ven los productos al vender" valor={v.vista} onChange={x => set('vista', x)} lleno opciones={[{ id: 'lista', label: 'En lista' }, { id: 'botones', label: 'En botones' }]} /></div>
      </Seccion>
    </>,
    cobros: () => <MediosDePago medio={medio} onMedio={setMedio} />,
    sucursales: () => <>
      <Sucursales />
      <Seccion titulo="Cajas" bajada="Cada una con su efectivo y su cierre. En cada computadora se elige cuál es, desde Caja.">
        {v.modulos.includes('cajas') || v.puestos.length ? <Cajas nombres={v.puestos} onCambio={p => set('puestos', p)} /> : <FilaSwitch titulo="Tengo más de una caja" ayuda="Por local, cada una en su computadora." on={false} onChange={() => set('modulos', MODULOS_ORDEN.filter(x => x === 'cajas' || v.modulos.includes(x)))} />}
      </Seccion>
    </>,
    ticket: () => (
      <Seccion titulo="Ticket">
        <div className="pos-ticket-prueba">
          <div className="pos-pila">
            <Area label="Lo que dice abajo" value={v.leyendaTicket} onChange={t => set('leyendaTicket', t)} maxLength={160} placeholder="Gracias por tu compra" />
            <div className="rv-campo"><span className="pos-rotulo">Ancho del papel</span>
              <Segmentado label="Ancho del papel" valor={v.anchoTicket} onChange={x => set('anchoTicket', x)} lleno opciones={[{ id: 80, label: '80 mm' }, { id: 58, label: '58 mm' }]} /></div>
            <div><button type="button" className="rv-btn" onClick={() => papel.current?.imprimir()}>Imprimir una prueba</button></div>
            <p className="rv-bajada" style={{ margin: 0, fontSize: 13.5 }}>En la ventana de imprimir, elegí la impresora de tickets y márgenes “Ninguno”. El navegador se acuerda para la próxima.</p>
          </div>
          <Papel ref={papel} config={paraElTicket} datos={EJEMPLO} />
        </div>
      </Seccion>
    ),
    equipos: () => <>
      <Seccion titulo="Balanza e impresora">
        <dl className="pos-cuenta pos-equipos">
          <Equipo nombre="Lector de códigos" texto="Enchufalo y usalo. No hay que configurar nada.">Listo</Equipo>
          <Equipo nombre="Impresora de tickets" texto="Imprime desde la ventana del navegador, en 58 u 80 mm."><button type="button" className="pos-enlace" onClick={() => ir('ticket')}>Probar</button></Equipo>
          <Equipo nombre="Vender sin internet" texto={!motor.durable
            ? 'Este navegador no deja guardar datos (puede ser una ventana de incógnito). Si se corta internet, no cierres la página.'
            : puedeAbrirSinInternet() ? 'Si se corta, seguí vendiendo como siempre. Las ventas quedan acá y se mandan solas cuando vuelve.'
              : 'Si se corta, seguí vendiendo sin cerrar esta página: las ventas quedan acá y se mandan solas cuando vuelve.'}>{motor.durable ? 'Listo' : 'Con cuidado'}</Equipo>
          {!v.modulos.includes('balanza') && <Equipo nombre="Balanza con etiquetas" texto="Para cobrar leyendo la etiqueta que imprime la balanza."><button type="button" className="pos-enlace" onClick={() => set('modulos', MODULOS_ORDEN.filter(x => x === 'balanza' || v.modulos.includes(x)))}>Usar una</button></Equipo>}
        </dl>
      </Seccion>
      {v.modulos.includes('balanza') && <Balanza formatos={v.balanza} onCambio={b => set('balanza', b)} />}
    </>,
    avisos: () => <Avisos apagados={v.avisosApagados} modulos={v.modulos} telefono={v.telefono} onCambio={a => set('avisosApagados', a)} />,
  }
  return (
    <div className="rv-pagina rv-pagina--form">
      {!(celular && parte) && <Encabezado titulo="Configuración" />}
      <div className="pos-config" data-en={parte ? 'parte' : 'indice'}>
        {!(celular && parte) && (
          <nav aria-label="Partes de la configuración">
            {PARTES.map(p => <button key={p} type="button" aria-current={p === parte ? 'page' : undefined} onClick={() => ir(p)}><b>{deHoy[p][0]}</b><small>{deHoy[p][1]}</small></button>)}
          </nav>
        )}
        {parte && (
          <div className="rv-pila">
            {celular && !medio && <button type="button" className="pos-enlace pos-volver" onClick={() => ir(null)}>Volver a Configuración</button>}
            {que[parte]()}
          </div>
        )}
      </div>
      <BarraGuardar cambiado={cambiado} onGuardar={() => void guardar()} onDescartar={descartar} motivo={guardando ? 'Guardando…' : falta ?? undefined} />
    </div>
  )
}

const Equipo = ({ nombre, texto, children }: { nombre: string; texto: string; children: ReactNode }) => <div><dt><b>{nombre}</b><small>{texto}</small></dt><dd>{children}</dd></div>

/** Lo que casi nadie necesita: está, pero se pide. */
function Mas({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [ver, setVer] = useState(false)
  return ver ? <>{children}</> : <button type="button" className="pos-enlace pos-aparte" onClick={() => setVer(true)}>{titulo}</button>
}

/** Lo que el negocio no quiere recibir. Cada persona elige además lo suyo, en «Mi cuenta». */
function Avisos({ apagados, modulos, telefono, onCambio }: { apagados: string[]; modulos: Modulo[]; telefono: string; onCambio: (a: string[]) => void }) {
  const fila = (id: string, titulo: string, ayuda: string) => (
    <FilaSwitch key={id} titulo={titulo} ayuda={ayuda} on={!apagados.includes(id)} onChange={on => onCambio(on ? apagados.filter(x => x !== id) : [...apagados, id])} />
  )
  return (
    <Seccion titulo="Avisos" bajada="A cada persona le llega un correo a la mañana con lo que su rol puede ver, si hay algo nuevo. Acá lo apagás para todos.">
      {fila(AVISO_SEMANA, 'Reporte de la semana por WhatsApp', telefono.trim() ? `Los lunes, al ${telefono.trim()}: cuánto vendiste y cuánto ganaste.` : 'Los lunes, cuánto vendiste y cuánto ganaste. Para recibirlo, cargá el teléfono del negocio.')}
      {AVISOS.filter(a => !a.con || modulos.includes(a.con)).map(a => fila(a.id, a.titulo, a.ayuda))}
    </Seccion>
  )
}

/** Los nombres de las otras cajas del local. La principal está siempre. */
function Cajas({ nombres, onCambio }: { nombres: string[]; onCambio: (p: string[]) => void }) {
  const [nueva, setNueva] = useState('')
  const [error, setError] = useState('')
  const sumar = () => {
    const n = nueva.trim().replace(/\s+/g, ' ')
    if (!n) return
    if (['caja principal', ...nombres.map(x => x.toLowerCase())].includes(n.toLowerCase())) { setError('Ya hay una con ese nombre.'); return }
    onCambio([...nombres, n])
    setNueva('')
  }
  return (
      <div className="pos-pila">
        <ul className="pos-camino">
          <li><b>Caja principal</b></li>
          {nombres.map(n => <li key={n} style={{ display: 'flex', alignItems: 'center', gap: 12 }}><b style={{ flex: 1 }}>{n}</b><button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Sacar ${n}`} onClick={() => onCambio(nombres.filter(x => x !== n))}><X size={17} /></button></li>)}
        </ul>
        {nombres.length < 20 && <div className="pos-form" style={{ alignItems: 'end' }}>
          <Campo label="Otra caja" value={nueva} onChange={x => { setNueva(x); setError('') }} error={error || undefined} placeholder="Caja 2" maxLength={30} autoComplete="off" />
          <button type="button" className="rv-btn" disabled={!nueva.trim()} onClick={sumar}>Sumar caja</button>
        </div>}
      </div>
  )
}

/** Solo cuánto queda de prueba: el punto de venta todavía no tiene precio, así que no hay plan para elegir ni pagar acá. */
function Suscripcion() {
  const { datos, error } = useTraer(panelGetSubscription)
  const c = estadoCortesiaDe(datos)
  const hasta = datos?.currentPeriodEnd ? new Date(datos.currentPeriodEnd).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : ''
  const texto = !datos ? error ? 'No pudimos ver cómo está tu suscripción.' : 'Viendo cómo está…'
    : c?.vencida ? 'Tu prueba terminó. Escribinos para seguir: no se borró nada.'
      : c?.mostrarContador ? `Estás en la prueba gratis: te quedan ${c.tiempoRestante}, hasta el ${hasta}.` : 'Está al día.'
  return <Seccion titulo="Suscripción"><p className="rv-bajada" role="status" style={{ margin: 0 }}>{texto}</p></Seccion>
}

const EJEMPLO = {
  numero: 128, fecha: '2026-12-28T13:20:00.000Z', vendedor: null, cliente: null, descuento: 0, total: 4300, pagos: [{ metodo: 'CASH' as const, monto: 4300 }], fiado: 0, recibido: 5000,
  renglones: [{ varianteId: null, nombre: 'Gaseosa cola', detalle: '1,5 L', cantidad: 1, precio: 2500 }, { varianteId: null, nombre: 'Alfajor', detalle: null, cantidad: 2, precio: 900 }],
}
