import { useEffect, useState } from 'react'
import { Boxes, CalendarClock, ChartColumn, Contact, House, Package, Receipt, ScanBarcode, Settings, Truck, Users, Wallet, type LucideIcon } from 'lucide-react'
import { useEsCelular } from '@/design-system/app/barraApp'
import { Modal } from '@/design-system/reservas/piezas'
import { EspaciosEnReservas } from '@/components/cuenta/EspaciosEnReservas'
import { urlDelLoginDelPanel } from '@/lib/auth/volverAlPanel'
import { conProblema, pendientes } from '../datos/motor'
import { pesos, sumar } from '../datos/plata'
import type { Modulo } from '../datos/subrubros'
import type { Base, Operacion } from '../datos/tipos'
import { Armazon, type Seccion } from './Armazon'
import { DondeEstoy, useFormas, type Parte } from './Cabeza'
import Caja, { CualEs } from './Caja'
import Clientes from './Clientes'
import Configuracion from './Configuracion'
import Cupones from './Cupones'
import { Encargos, Presupuestos, paraHoy } from './Documentos'
import Equipo from './Equipo'
import Facturas from './Facturas'
import Gastos from './Gastos'
import Inicio from './Inicio'
import { Compras, Despostes, Mermas, Vencimientos } from './Mercaderia'
import Productos, { leFalta } from './Productos'
import Promociones from './Promociones'
import MiCuenta from './MiCuenta'
import Proveedores from './Proveedores'
import Reportes from './Reportes'
import Stock from './Stock'
import Pases, { EnDeposito } from './Sucursales'
import Vender from './Vender'
import Ventas from './VentasHechas'
import { puedeEn, sucursalEn, usePos } from './usePos'

const VISTAS = { inicio: Inicio, vender: Vender, ventas: Ventas, caja: Caja, encargos: Encargos, presupuestos: Presupuestos, clientes: Clientes, productos: Productos, stock: Stock, pases: Pases, promos: Promociones, cupones: Cupones, vencimientos: Vencimientos, merma: Mermas, desposte: Despostes, compras: Compras, proveedores: Proveedores, gastos: Gastos, reportes: Reportes, facturas: Facturas, equipo: Equipo, configuracion: Configuracion, cuenta: MiCuenta }
type Vista = keyof typeof VISTAS
/** La de la dirección, o null: la primera de quien entra. */
const vistaDe = (search: string): Vista | null => { const v = new URLSearchParams(search).get('vista'); return v && Object.hasOwn(VISTAS, v) ? (v as Vista) : null }

/** Los módulos del menú, en orden. Los que se usan juntos van en uno solo, con pestañas. */
const MODULOS = {
  vender: { label: 'Vender', Icon: ScanBarcode },
  inicio: { label: 'Inicio', Icon: House },
  ventas: { label: 'Ventas', Icon: Receipt },
  caja: { label: 'Caja', Icon: Wallet },
  pedidos: { label: 'Pedidos', Icon: CalendarClock },
  clientes: { label: 'Clientes', Icon: Contact },
  productos: { label: 'Productos', Icon: Package },
  stock: { label: 'Stock', Icon: Boxes },
  compras: { label: 'Compras', Icon: Truck },
  reportes: { label: 'Reportes', Icon: ChartColumn },
  equipo: { label: 'Equipo', Icon: Users },
  configuracion: { label: 'Configuración', Icon: Settings },
} satisfies Record<string, { label: string; Icon: LucideIcon }>
type NombreModulo = keyof typeof MODULOS
export interface Pantalla extends Parte { modulo: NombreModulo }

/**
 * Las pantallas de cada quien: dependen de lo que puede hacer y de las funciones de su rubro. Una función nueva con pantalla
 * propia se suma acá, con su `tiene('…')`. Lo que quedó sin terminar (alguien que debe, un encargo sin entregar) se sigue
 * viendo aunque la función esté apagada.
 */
export function seccionesDe({ base, tiene, rol }: { base: Base; tiene: (m: Modulo) => boolean; rol: string }): Pantalla[] {
  const puede = puedeEn(base)
  const { gestiona } = base.permisos
  const faltan = base.productos.filter(leFalta).length
  const quedan = (clase: string) => base.documentos?.some(d => d.clase === clase) ?? false
  const fia = tiene('fiado') || base.clientes.some(c => c.saldo > 0)
  const de = (modulo: NombreModulo, partes: (Parte | false)[]): Pantalla[] => partes.filter(p => p !== false).map(p => ({ ...p, modulo }))
  return [
    ...de('vender', [{ id: 'vender', label: 'Vender' }]),
    ...de('inicio', [puede('reportes') && { id: 'inicio', label: 'Inicio' }]),
    ...de('ventas', [{ id: 'ventas', label: 'Ventas' }, gestiona && { id: 'facturas', label: 'Facturas' }]),
    ...de('caja', [{ id: 'caja', label: 'Caja' }]),
    ...de('pedidos', [
      (tiene('encargos') || quedan('ENCARGO')) && { id: 'encargos', label: 'Encargos', badge: paraHoy(base.documentos) || undefined },
      (tiene('presup') || quedan('PRESUPUESTO')) && { id: 'presupuestos', label: 'Presupuestos' },
    ]),
    ...de('clientes', [(puede('clientes') || fia) && { id: 'clientes', label: 'Clientes' }]),
    ...de('productos', [
      { id: 'productos', label: 'Productos' },
      puede('productos') && tiene('promos') && { id: 'promos', label: 'Promociones' },
      puede('productos') && { id: 'cupones', label: 'Cupones' },
    ]),
    ...de('stock', [
      puede('productos') && { id: 'stock', label: 'Stock', badge: faltan || undefined },
      puede('productos') && tiene('venc') && { id: 'vencimientos', label: 'Vencimientos' },
      puede('productos') && tiene('merma') && { id: 'merma', label: 'Merma' },
      puede('productos') && sucursalEn(base) !== null && { id: 'pases', label: 'Pases' },
      puede('compras') && tiene('desposte') && { id: 'desposte', label: 'Desposte' },
    ]),
    ...de('compras', [
      puede('compras') && tiene('prov') && { id: 'compras', label: 'Compras' },
      puede('compras') && tiene('prov') && { id: 'proveedores', label: 'Proveedores' },
      puede('compras') && { id: 'gastos', label: 'Gastos' },
    ]),
    ...de('reportes', [puede('reportes') && { id: 'reportes', label: 'Reportes' }]),
    ...de('equipo', [(rol === 'owner' || rol === 'admin') && { id: 'equipo', label: 'Equipo' }]),
    ...de('configuracion', [gestiona && { id: 'configuracion', label: 'Configuración' }]),
  ]
}

/** El menú: un ítem por módulo. Si de un módulo se ve una sola pantalla, lleva el nombre de esa. */
export function menuDe(pantallas: Pantalla[]): Seccion[] {
  const menu = (Object.keys(MODULOS) as NombreModulo[]).flatMap((id): Seccion[] => {
    const suyas = pantallas.filter(p => p.modulo === id)
    if (!suyas.length) return []
    return [{ id, label: suyas.length === 1 ? suyas[0].label : MODULOS[id].label, Icon: MODULOS[id].Icon, badge: suyas.reduce((t, p) => t + (p.badge ?? 0), 0) || undefined }]
  })
  // Una línea entre tema y tema.
  const temas = [['vender', 'inicio'], ['ventas', 'caja', 'pedidos', 'clientes'], ['productos', 'stock', 'compras'], ['reportes', 'equipo', 'configuracion']]
  const ultimas = temas.map(t => menu.filter(s => t.includes(s.id)).at(-1)?.id)
  return menu.map((s, i) => ({ ...s, corte: i < menu.length - 1 && ultimas.includes(s.id) }))
}

export default function Panel({ alSalir }: { alSalir: () => Promise<void> }) {
  const { base, quien, sucursal, tiene, estado, avisar } = usePos()
  const [pedida, setVista] = useState<Vista | null>(() => vistaDe(window.location.search))
  const [mas, setMas] = useState(false)
  const celular = useEsCelular()
  const [formaDe, ponerForma] = useFormas(quien.miembroId)
  const [verEstado, setVerEstado] = useState(false)
  const items = seccionesDe({ base, tiene, rol: quien.rol })
  const primera = items[0].id as Vista
  // «Mi cuenta» no está en el menú: se entra desde el de la cuenta, y desde los correos.
  const vista = pedida && (pedida === 'cuenta' || items.some(i => i.id === pedida)) ? pedida : primera

  // Con el historial del navegador y no con el router de Next: su navegación le pregunta algo al servidor, y sin internet
  // termina recargando la página. Las entradas van sin la marca de Next (__N), así él no las toma como suyas.
  useEffect(() => {
    window.history.replaceState({ pos: true }, '')
    const atras = () => { setMas(false); setVista(vistaDe(window.location.search)) }
    window.addEventListener('popstate', atras)
    return () => window.removeEventListener('popstate', atras)
  }, [])
  const ir = (id: string) => {
    setMas(false)
    if (id === vista) return
    window.history.pushState({ pos: true }, '', id === primera ? window.location.pathname : `${window.location.pathname}?vista=${id}`)
    setVista(id as Vista)
  }

  const Pantalla = VISTAS[vista]
  const sinMandar = pendientes(estado.cola).length
  const conFalla = conProblema(estado.cola).length
  const antesDeSalir = async () => {
    if (estado.cola.length) {
      avisar('Todavía no podés cerrar sesión', 'Hay cosas guardadas en este dispositivo que no se mandaron. Tocá el estado de la caja, abajo en el menú, para verlas.', 'error')
      return false
    }
    // Al salir se borra lo guardado en este dispositivo, y sin internet no se puede volver a entrar.
    if (estado.conexion === 'sin_internet') {
      avisar('Sin internet no se puede cerrar sesión', 'No ibas a poder volver a entrar. Probá cuando vuelva.', 'error')
      return false
    }
    await alSalir()
    return true
  }
  const [tono, rotulo] = conFalla ? ['error', `${conFalla} sin guardar`] as const
    : estado.conexion === 'sin_sesion' ? ['aviso', 'Entrá de nuevo'] as const
      : estado.conexion === 'sin_internet' ? ['aviso', sinMandar ? `Sin internet · ${sinMandar} por mandar` : 'Sin internet'] as const
        : sinMandar ? ['ok', 'Guardando…'] as const : ['ok', 'Todo guardado'] as const

  const modulo = items.find(i => i.id === vista)?.modulo
  const partes = items.filter(i => i.modulo === modulo)
  const cuentaPropia = vista === 'cuenta'
  // Un módulo se abre en su primera pantalla; tocarlo estando adentro también vuelve a ella.
  const abrir = (m: string) => { const p = items.find(i => i.modulo === m); if (p) ir(p.id) }

  return (
    <Armazon secciones={menuDe(items)} activa={modulo ?? ''} onIr={abrir} nombre={quien.nombre} negocio={[base.negocio.nombre || quien.negocio, sucursal?.nombre].filter(Boolean).join(' · ')}
      estado={{ tono, rotulo, onVer: () => setVerEstado(true) }} enMas={mas} onMas={() => setMas(true)} onMiCuenta={() => ir('cuenta')} otrosEspacios={estado.conexion === 'conectada' ? <EspaciosEnReservas /> : undefined} antesDeSalir={antesDeSalir} celular={celular}>
      <DondeEstoy.Provider value={modulo && !cuentaPropia ? { titulo: MODULOS[modulo].label, partes, activa: vista, ir, forma: celular ? (modulo === 'vender' ? null : 'lista') : formaDe(modulo), ponerForma: f => ponerForma(modulo, f), celular } : null}>
        {sucursal?.deposito && (vista === 'vender' || vista === 'caja') && !base.caja ? <EnDeposito><CualEs /></EnDeposito> : <Pantalla ir={ir} />}
      </DondeEstoy.Provider>
      {verEstado && <EstadoDeLaCaja onCerrar={() => setVerEstado(false)} />}
    </Armazon>
  )
}

const hora = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
function contar(op: Operacion): { que: string; monto: number | null } {
  switch (op.tipo) {
    case 'venta': return { que: `Venta: ${op.renglones.map(r => r.nombre).join(', ')}`, monto: sumar(op.fiado, ...op.pagos.map(p => p.monto)) }
    case 'abrir_caja': return { que: 'Apertura de caja', monto: op.montoInicial }
    case 'cerrar_caja': return { que: 'Cierre de caja', monto: op.contado }
    case 'movimiento': return { que: op.concepto, monto: op.clase === 'INGRESO' ? op.monto : -op.monto }
    case 'cobro_fiado': return { que: 'Pago de fiado', monto: op.monto }
    case 'documento': return { que: `${op.clase === 'ENCARGO' ? 'Encargo' : 'Presupuesto'} de ${op.nombre}`, monto: op.sena?.monto ?? op.total }
    case 'cancelar_documento': return { que: 'Se canceló un encargo o presupuesto', monto: null }
    case 'cliente': return { que: `Cliente nuevo: ${op.nombre}`, monto: null }
  }
}

function EstadoDeLaCaja({ onCerrar }: { onCerrar: () => void }) {
  const { estado, motor } = usePos()
  const [borrar, setBorrar] = useState<number | null>(null)
  const espera = pendientes(estado.cola)
  const fallas = conProblema(estado.cola)
  const texto = estado.conexion === 'sin_sesion' ? 'Tu sesión venció. Podés seguir vendiendo: lo que hagas queda guardado acá y se manda cuando entres de nuevo.'
    : estado.conexion === 'sin_internet' ? 'Podés seguir vendiendo como siempre. Todo queda guardado en este dispositivo y se manda solo cuando vuelva internet.'
      : espera.length ? 'Se está mandando lo último.' : fallas.length ? 'Lo demás está guardado.' : 'No queda nada por mandar.'
  return (
    <Modal titulo={estado.conexion === 'sin_sesion' ? 'Entrá de nuevo' : estado.conexion === 'sin_internet' ? 'Sin internet' : fallas.length ? 'Hay algo sin guardar' : 'Todo guardado'} onCerrar={onCerrar}
      pie={estado.conexion === 'conectada' ? undefined : estado.conexion === 'sin_sesion'
        ? <button type="button" className="rv-btn rv-btn--primario" onClick={() => { window.location.href = urlDelLoginDelPanel() }}>Entrar</button>
        : <button type="button" className="rv-btn rv-btn--primario" onClick={() => motor.probarAhora()}>Probar ahora</button>}>
      <div className="pos-pila">
        <p className="rv-bajada" style={{ margin: 0 }}>{texto}</p>
        {fallas.length > 0 && <div><h3 className="rv-h3">No se pudo guardar</h3>
          <div className="rv-lista">{fallas.map(x => { const o = contar(x.op); return (
            <div key={x.seq} style={{ padding: '6px 0 12px' }}>
              <div className="pos-fila"><b>{o.que}</b><small>{hora(x.op.fecha)} · {x.problema}</small>{o.monto !== null && <span className="pos-der pos-n">{pesos(o.monto)}</span>}</div>
              <div className="rv-fila">{borrar === x.seq
                ? <><span style={{ fontSize: 13.5 }}>¿Borrarla? No va a quedar en ningún lado.</span><button type="button" className="rv-btn rv-btn--sm" onClick={() => setBorrar(null)}>No</button><button type="button" className="rv-btn rv-btn--sm rv-btn--peligro" onClick={() => void motor.descartar(x.seq)}>Sí, borrar</button></>
                : <><button type="button" className="rv-btn rv-btn--sm" onClick={() => void motor.reintentar(x.seq)}>Probar de nuevo</button><button type="button" className="rv-btn rv-btn--sm rv-btn--fantasma" onClick={() => setBorrar(x.seq)}>Borrar</button></>}</div>
            </div>) })}</div></div>}
        {espera.length > 0 && <div><h3 className="rv-h3">Por mandar</h3>
          <div className="rv-lista">{espera.map(x => { const o = contar(x.op); return <div key={x.seq} className="pos-fila"><b>{o.que}</b><small>{hora(x.op.fecha)}</small>{o.monto !== null && <span className="pos-der pos-n">{pesos(o.monto)}</span>}</div> })}</div></div>}
      </div>
    </Modal>
  )
}
