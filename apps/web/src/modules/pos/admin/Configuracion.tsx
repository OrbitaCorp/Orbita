import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { panelGetSubscription } from '@/lib/api'
import { estadoCortesiaDe } from '@/lib/cortesia'
import { Area, BarraGuardar, Campo, Encabezado, FilaSwitch, Seccion, Segmentado, useBorrador } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { AVISOS, AVISO_SEMANA } from '../datos/avisos'
import type { FormatoBalanza } from '../datos/balanza'
import { puedeAbrirSinInternet } from '../datos/sinInternet'
import { CLAVES_SUBRUBROS, CONSTRUIDAS, MODULOS, MODULOS_ORDEN, SUBRUBROS, cambiarSubrubros, vistaDe, type Modulo, type Vista } from '../datos/subrubros'
import type { ConfigPos } from '../datos/tipos'
import { Balanza } from './Balanza'
import { ConfigurarClover } from './ConfigurarClover'
import { ConfigurarMp } from './ConfigurarMp'
import { ConfigurarNave } from './ConfigurarNave'
import { ConfigurarPayway } from './ConfigurarPayway'
import { Papel, type PapelRef } from './Papel'
import { Sucursales } from './Sucursales'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

interface Borrador { nombre: string; direccion: string; telefono: string; subrubros: string[]; modulos: Modulo[]; vista: Vista; anchoTicket: number; leyendaTicket: string; balanza: FormatoBalanza[]; puestos: string[]; avisosApagados: string[] }

export default function Configuracion() {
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
  const enCamino = MODULOS_ORDEN.filter(m => v.modulos.includes(m) && !CONSTRUIDAS.has(m))
  const paraElTicket: ConfigPos = { anchoTicket: v.anchoTicket, leyendaTicket: v.leyendaTicket }
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Configuración" />
      <div className="rv-pila">
        <Seccion titulo="Tu negocio" bajada="Sale arriba del ticket.">
          <div className="pos-form">
            <div className="pos-entero"><Campo label="Nombre" value={v.nombre} onChange={x => set('nombre', x)} maxLength={60} autoComplete="organization" /></div>
            <Campo label="Dirección" value={v.direccion} onChange={x => set('direccion', x)} maxLength={200} autoComplete="street-address" />
            <Campo label="Teléfono" type="tel" value={v.telefono} onChange={x => set('telefono', x)} maxLength={30} autoComplete="tel" />
          </div>
        </Seccion>
        <Seccion titulo="Qué vendés" bajada="Elegí uno o varios. Cada rubro prende las funciones que usa.">
          <div className="pos-pila">
            <div className="pos-rubros" role="group" aria-label="Rubros">
              {CLAVES_SUBRUBROS.map(k => <button key={k} type="button" className="rv-chip" aria-pressed={v.subrubros.includes(k)} onClick={() => elegirRubro(k)}>{SUBRUBROS[k].nombre}</button>)}
            </div>
            <div className="rv-campo"><span className="pos-rotulo">Cómo ves los productos al vender</span>
              <Segmentado label="Cómo ves los productos al vender" valor={v.vista} onChange={x => set('vista', x)} lleno opciones={[{ id: 'lista', label: 'En lista' }, { id: 'botones', label: 'En botones' }]} /></div>
          </div>
        </Seccion>
        <Seccion titulo="Funciones">
          <div className="pos-pila">
            {MODULOS_ORDEN.filter(m => CONSTRUIDAS.has(m)).map(m => (
              <FilaSwitch key={m} titulo={MODULOS[m].nombre} ayuda={MODULOS[m].para} on={v.modulos.includes(m)}
                onChange={on => set('modulos', MODULOS_ORDEN.filter(x => (x === m ? on : v.modulos.includes(x))))} />
            ))}
            {enCamino.length > 0 && (
              <div>
                <h3 className="rv-h3">En camino para tu rubro</h3>
                <ul className="pos-camino">{enCamino.map(m => <li key={m}><b>{MODULOS[m].nombre}</b><span>{MODULOS[m].para}</span></li>)}</ul>
              </div>
            )}
          </div>
        </Seccion>
        {(v.modulos.includes('cajas') || v.puestos.length > 0) && <Cajas nombres={v.puestos} onCambio={p => set('puestos', p)} />}
        <Sucursales />
        {v.modulos.includes('balanza') && <Balanza formatos={v.balanza} onCambio={b => set('balanza', b)} />}
        <ConfigurarMp />
        <ConfigurarPayway />
        <ConfigurarNave />
        <ConfigurarClover />
        <Seccion titulo="Ticket" bajada="Se imprime con la impresora de tickets que tengas instalada en esta computadora.">
          <div className="pos-form">
            <div className="pos-pila" style={{ alignContent: 'start' }}>
              <div className="rv-campo"><span className="pos-rotulo">Ancho del papel</span>
                <Segmentado label="Ancho del papel" valor={v.anchoTicket} onChange={a => set('anchoTicket', a)} lleno opciones={[{ id: 80, label: '80 mm' }, { id: 58, label: '58 mm' }]} /></div>
              <Area label="Texto al pie" value={v.leyendaTicket} onChange={t => set('leyendaTicket', t)} maxLength={160} placeholder="Gracias por tu compra" />
              <button type="button" className="rv-btn" onClick={() => papel.current?.imprimir()}>Imprimir uno de prueba</button>
              <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>En la ventana de imprimir, elegí la impresora de tickets y márgenes “Ninguno”. El navegador se acuerda para la próxima.</p>
            </div>
            <Papel ref={papel} config={paraElTicket} datos={EJEMPLO} />
          </div>
        </Seccion>
        <Avisos apagados={v.avisosApagados} modulos={v.modulos} telefono={v.telefono} onCambio={a => set('avisosApagados', a)} />
        <Seccion titulo="Vender sin internet">
          <p className="rv-bajada" style={{ margin: 0 }}>{!motor.durable
            ? 'Este navegador no deja guardar datos (puede ser una ventana de incógnito). Con internet se vende igual, pero si se corta no cierres la página.'
            : puedeAbrirSinInternet()
              ? 'Está listo en este dispositivo: si se corta, seguí vendiendo como siempre. Las ventas quedan guardadas acá y se mandan solas cuando vuelve.'
              : 'Si se corta, seguí vendiendo sin cerrar esta página: las ventas quedan guardadas acá y se mandan solas cuando vuelve.'}</p>
        </Seccion>
        {quien.rol === 'owner' && <Suscripcion />}
        <BarraGuardar cambiado={cambiado} onGuardar={() => void guardar()} onDescartar={descartar} motivo={guardando ? 'Guardando…' : falta ?? undefined} />
      </div>
    </div>
  )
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
    <Seccion titulo="Cajas" bajada="Cada una con su efectivo y su cierre. En cada computadora se elige cuál es, desde Caja.">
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
    </Seccion>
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
