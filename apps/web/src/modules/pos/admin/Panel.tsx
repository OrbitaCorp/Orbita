import { useEffect, useState } from 'react'
import { ArrowLeftRight, Beef, Boxes, CalendarClock, ChartColumn, Contact, FileCheck, FileText, HandCoins, Hourglass, House, Package, PackagePlus, Receipt, ScanBarcode, Settings, Tag, TicketPercent, Trash2, Truck, Users, Wallet } from 'lucide-react'
import LayoutPanel, { type ItemNav } from '@/design-system/reservas/LayoutPanel'
import { Modal } from '@/design-system/reservas/piezas'
import { EspaciosEnReservas } from '@/components/cuenta/EspaciosEnReservas'
import { urlDelLoginDelPanel } from '@/lib/auth/volverAlPanel'
import { conProblema, pendientes } from '../datos/motor'
import { pesos, sumar } from '../datos/plata'
import { nombreDe } from '../datos/subrubros'
import type { Modulo } from '../datos/subrubros'
import type { Base, Operacion } from '../datos/tipos'
import Caja, { CualEs } from './Caja'
import Clientes from './Clientes'
import Configuracion from './Configuracion'
import Cupones from './Cupones'
import { Encargos, Presupuestos, paraHoy } from './Documentos'
import Equipo, { nombreRol } from './Equipo'
import { ESTILO_POS } from './estilo'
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

/**
 * Las secciones de cada quien: dependen de lo que puede hacer y de las funciones de su rubro. Una función nueva con pantalla
 * propia se suma acá, con su `tiene('…')`. Lo que quedó sin terminar (alguien que debe, un encargo sin entregar) se sigue
 * viendo aunque la función esté apagada. Van agrupadas por tema: con todo prendido son veinte.
 */
export function seccionesDe({ base, tiene, rol }: { base: Base; tiene: (m: Modulo) => boolean; rol: string }): ItemNav[] {
  const puede = puedeEn(base)
  const { gestiona } = base.permisos
  const faltan = base.productos.filter(leFalta).length
  const quedan = (clase: string) => base.documentos?.some(d => d.clase === clase) ?? false
  const fia = tiene('fiado') || base.clientes.some(c => c.saldo > 0)
  const de = (grupo: string, items: (ItemNav | false)[]): ItemNav[] => items.filter(i => i !== false).map(i => ({ ...i, grupo }))
  return [
    ...(puede('reportes') ? [{ id: 'inicio', label: 'Inicio', Icon: House }] : []),
    ...de('Mostrador', [
      { id: 'vender', label: 'Vender', Icon: ScanBarcode },
      { id: 'ventas', label: 'Ventas', Icon: Receipt },
      { id: 'caja', label: 'Caja', Icon: Wallet },
      (tiene('encargos') || quedan('ENCARGO')) && { id: 'encargos', label: 'Encargos', Icon: CalendarClock, badge: paraHoy(base.documentos) || undefined },
      (tiene('presup') || quedan('PRESUPUESTO')) && { id: 'presupuestos', label: 'Presupuestos', Icon: FileText },
      (puede('clientes') || fia) && { id: 'clientes', label: fia ? 'Clientes y fiado' : 'Clientes', Icon: Contact },
    ]),
    ...de('Mercadería', [
      { id: 'productos', label: 'Productos', Icon: Package },
      puede('productos') && { id: 'stock', label: 'Stock', Icon: Boxes, badge: faltan || undefined },
      puede('productos') && sucursalEn(base) !== null && { id: 'pases', label: 'Pases', Icon: ArrowLeftRight },
      puede('productos') && tiene('promos') && { id: 'promos', label: 'Promociones', Icon: Tag },
      puede('productos') && { id: 'cupones', label: 'Cupones', Icon: TicketPercent },
      puede('productos') && tiene('venc') && { id: 'vencimientos', label: 'Vencimientos', Icon: Hourglass },
      puede('productos') && tiene('merma') && { id: 'merma', label: 'Merma', Icon: Trash2 },
      puede('compras') && tiene('desposte') && { id: 'desposte', label: 'Desposte', Icon: Beef },
    ]),
    ...de('Compras y gastos', [
      puede('compras') && tiene('prov') && { id: 'compras', label: 'Compras', Icon: PackagePlus },
      puede('compras') && tiene('prov') && { id: 'proveedores', label: 'Proveedores', Icon: Truck },
      puede('compras') && { id: 'gastos', label: 'Gastos', Icon: HandCoins },
    ]),
    ...de('Negocio', [
      puede('reportes') && { id: 'reportes', label: 'Reportes', Icon: ChartColumn },
      gestiona && { id: 'facturas', label: 'Facturas', Icon: FileCheck },
      (rol === 'owner' || rol === 'admin') && { id: 'equipo', label: 'Equipo', Icon: Users },
      gestiona && { id: 'configuracion', label: 'Configuración', Icon: Settings },
    ]),
  ]
}

export default function Panel({ alSalir }: { alSalir: () => Promise<void> }) {
  const { base, quien, sucursal, tiene, estado, avisar } = usePos()
  const [pedida, setVista] = useState<Vista | null>(() => vistaDe(window.location.search))
  const [verEstado, setVerEstado] = useState(false)
  const items = seccionesDe({ base, tiene, rol: quien.rol })
  const primera = items[0].id as Vista
  // «Mi cuenta» no está en el menú: se entra desde el de la cuenta, y desde los correos.
  const vista = pedida && (pedida === 'cuenta' || items.some(i => i.id === pedida)) ? pedida : primera

  // Con el historial del navegador y no con el router de Next: su navegación le pregunta algo al servidor, y sin internet
  // termina recargando la página. Las entradas van sin la marca de Next (__N), así él no las toma como suyas.
  useEffect(() => {
    window.history.replaceState({ pos: true }, '')
    const atras = () => setVista(vistaDe(window.location.search))
    window.addEventListener('popstate', atras)
    return () => window.removeEventListener('popstate', atras)
  }, [])
  const ir = (id: string) => {
    if (id === vista) return
    window.history.pushState({ pos: true }, '', id === primera ? window.location.pathname : `${window.location.pathname}?vista=${id}`)
    setVista(id as Vista)
  }

  const Pantalla = VISTAS[vista]
  const sinMandar = pendientes(estado.cola).length
  const conFalla = conProblema(estado.cola).length
  const antesDeSalir = async () => {
    if (estado.cola.length) {
      avisar('Todavía no podés cerrar sesión', 'Hay cosas guardadas en este dispositivo que no se mandaron. Tocá el estado, arriba, para verlas.', 'error')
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

  return (
    <LayoutPanel producto="Punto de venta" negocio={base.negocio.nombre || quien.negocio} rubro={sucursal?.nombre ?? nombreDe(base.negocio.subrubros)} items={items} activo={vista} onIr={ir} sinTira mostrador antesDeSalir={antesDeSalir}
      usuario={{ id: quien.miembroId, nombre: quien.nombre, rol: nombreRol(quien.rol), color: 'var(--color-primary)' }} onMiCuenta={() => ir('cuenta')} pieCuenta={estado.conexion === 'conectada' ? <EspaciosEnReservas /> : undefined}
      accion={<button type="button" className="pos-estado" data-tono={tono} onClick={() => setVerEstado(true)} aria-label={`Estado: ${rotulo}`}><span role="status">{rotulo}</span></button>}>
      <style>{ESTILO_POS}</style>
      {sucursal?.deposito && (vista === 'vender' || vista === 'caja') && !base.caja ? <EnDeposito><CualEs /></EnDeposito> : <Pantalla ir={ir} />}
      {verEstado && <EstadoDeLaCaja onCerrar={() => setVerEstado(false)} />}
    </LayoutPanel>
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
