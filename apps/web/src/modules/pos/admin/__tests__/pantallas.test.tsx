// Cada pantalla de la caja se dibuja con datos de verdad, en los casos que más cambian lo que muestra: con la caja abierta
// o cerrada, para quien administra y para quien solo vende, y sin nada cargado.
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { base, producto } from '../../datos/__tests__/base'
import type { Promo } from '../../datos/promos'
import { VACIO, agregar } from '../../datos/ticket'
import type { Base, Caja as TipoCaja } from '../../datos/tipos'
import Caja, { AbrirCaja, textoDiferencia } from '../Caja'
import Fiado, { ElegirCliente } from '../Clientes'
import { Cobrar, VentaHecha } from '../Cobrar'
import Configuracion from '../Configuracion'
import Productos, { FormProducto } from '../Productos'
import Promociones, { FormPromo } from '../Promociones'
import Vender from '../Vender'
import Ventas from '../VentasHechas'
import Equipo, { nombreRol } from '../Equipo'
import Inicio from '../Inicio'
import { Contexto, funcionesDe, type Pos } from '../usePos'

vi.stubGlobal('navigator', { onLine: true })
const caja: TipoCaja = {
  id: 'c1', estado: 'ABIERTA', abiertaEn: '2026-12-28T11:00:00.000Z', cerradaEn: null, abiertaPor: 'Ana', cerradaPor: null, montoInicial: 5000,
  ventas: { cantidad: 3, total: 9000, fiado: 1000, anuladas: 0 }, porMedio: [{ metodo: 'CASH', monto: 6000 }, { metodo: 'QR', monto: 2000 }], efectivoVentas: 6000, efectivoFiado: 0, ingresos: 0, retiros: 1500,
  devueltoEfectivo: 0, esperado: 9500, contado: null, diferencia: null, nota: null, movimientos: [{ id: 'm1', clase: 'RETIRO', monto: 1500, concepto: 'Pago del pan', fecha: '2026-12-28T12:00:00.000Z', quien: 'Ana' }],
} as TipoCaja
const nada = () => {}
function dibujar(pantalla: ReactElement, cambio: Partial<Base> = {}, otro: Partial<Pos> = {}) {
  const b = base({ caja, categorias: [{ id: 'k1', nombre: 'Bebidas' }] as Base['categorias'], ...cambio })
  if (b.productos.length) b.productos[0] = { ...b.productos[0], categoriaId: 'k1' }
  const pos = {
    base: b, gestiona: b.permisos.gestiona, quien: { miembroId: 'u1', nombre: 'Ana', rol: 'owner', negocioId: 'n1', negocio: 'Kiosco', subrubros: ['kiosco'] },
    estado: { base: b, cola: [], conexion: 'conectada', enviando: false, numeros: {}, falla: null }, motor: { durable: true, leer: () => ({ base: b }) }, hacer: async () => null,
    mostrador: { ticket: VACIO, espera: [] }, setMostrador: nada, setTicket: nada, avisar: nada, ...funcionesDe(b), ...otro,
  } as unknown as Pos
  return renderToStaticMarkup(<Contexto.Provider value={pos}>{pantalla}</Contexto.Provider>)
}
const conVenta = { mostrador: { ticket: agregar(VACIO, producto('gaseosa', { nombre: 'Gaseosa', precio: 1500 }), 2), espera: [] } } as Partial<Pos>

const dosPorUno: Promo = { id: 'p1', nombre: '2x1 en Gaseosa', lleva: 2, paga: 1, descuento: 100, combina: false, variantes: ['gaseosa'], categorias: [], desde: null, hasta: null, dias: [], activa: true }

describe('promociones', () => {
  it('en Vender se ven en el producto, en el renglón y en el total', () => {
    const h = dibujar(<Vender />, { promos: [dosPorUno] }, conVenta)
    for (const t of ['<em>2x1</em>', '2x1 en Gaseosa', '−$1.500', 'Subtotal', '$3.000']) expect(h, t).toContain(t)
    expect(dibujar(<Cobrar onCerrar={nada} onListo={nada} />, { promos: [dosPorUno] }, conVenta)).toContain('Cobrar $1.500')
  })
  it('pausada o con la función apagada no descuenta', () => {
    const cobrar = (cambio: Partial<Base>) => dibujar(<Cobrar onCerrar={nada} onListo={nada} />, cambio, conVenta)
    expect(cobrar({ promos: [{ ...dosPorUno, activa: false }] })).toContain('Cobrar $3.000')
    expect(cobrar({ promos: [dosPorUno], config: { anchoTicket: 80, leyendaTicket: null, modulos: ['fiado'] } })).toContain('Cobrar $3.000')
    expect(cobrar({})).toContain('Cobrar $3.000')
  })
  it('la lista del dueño, vacía y con una', () => {
    expect(dibujar(<Promociones />)).toContain('Todavía no hay promociones')
    const h = dibujar(<Promociones />, { promos: [dosPorUno, { ...dosPorUno, id: 'p2', nombre: 'Vieja', activa: false, variantes: ['borrado'] }] })
    for (const t of ['2x1 en Gaseosa', 'Activa', 'Producto gaseosa', 'Pausada', 'Lo que tenía ya no está']) expect(h, t).toContain(t)
  })
  it('el formulario muestra cuánto se cobra con lo elegido', () => {
    const h = dibujar(<FormPromo promo={dosPorUno} onCerrar={nada} />)
    for (const t of ['Editar promoción', 'Sacar Producto gaseosa', '$1.500', 'en lugar de $3.000', 'Categorías enteras']) expect(h, t).toContain(t)
    expect(dibujar(<FormPromo onCerrar={nada} />)).not.toContain('en lugar de')
  })
})

describe('Vender', () => {
  it('muestra los productos con precio y stock, y el total de lo que se lleva', () => {
    const h = dibujar(<Vender />, {}, conVenta)
    for (const t of ['Producto gaseosa', '$1.500', 'Quedan 10', 'Bebidas', '$3.000', 'Descuento']) expect(h, t).toContain(t)
  })
  it('con la caja cerrada ofrece abrirla, y quien solo vende no ve el descuento', () => {
    const h = dibujar(<Vender />, { caja: null, permisos: { gestiona: false } })
    expect(h).toContain('La caja está cerrada')
    expect(h).not.toContain('Descuento')
  })
  it('sin productos lo dice', () => { expect(dibujar(<Vender />, { productos: [] })).toContain('Todavía no hay productos') })
})

describe('cobrar', () => {
  it('ofrece los medios, fiado y los billetes', () => {
    const h = dibujar(<Cobrar onCerrar={nada} onListo={nada} />, {}, conVenta)
    for (const t of ['Efectivo', 'Transferencia', 'QR', 'Fiado', 'Cobrar $3.000', '¿Con cuánto paga?', '$5.000']) expect(h, t).toContain(t)
  })
  it('sin la función prendida no se puede fiar', () => {
    expect(dibujar(<Cobrar onCerrar={nada} onListo={nada} />, { config: { anchoTicket: 80, leyendaTicket: null, modulos: [] } }, conVenta)).not.toContain('Fiado')
  })
  it('hecha: el vuelto', () => {
    const h = dibujar(<VentaHecha onCerrar={nada} venta={{ tipo: 'venta', id: 'v1', fecha: caja.abiertaEn, miembroId: 'u1', sinConexion: false, cajaId: 'c1', clienteId: null, renglones: [{ varianteId: null, nombre: 'Varios', detalle: null, cantidad: 1, precio: 3000 }], descuento: 0, pagos: [{ metodo: 'CASH', monto: 3000 }], fiado: 0, recibido: 5000 }} />)
    expect(h).toContain('Dale de vuelto')
    expect(h).toContain('$2.000')
  })
})

describe('lo del dueño', () => {
  it('inicio: los primeros pasos hasta la primera venta, y después lo que hay para mirar', () => {
    const nuevo = dibujar(<Inicio ir={nada} />, { caja: null, productos: [], clientes: [] })
    for (const t of ['Para empezar', 'Cargá tus productos', 'Abrir caja']) expect(nuevo, t).toContain(t)
    const andando = dibujar(<Inicio ir={nada} />, { productos: [producto('a', { stock: 1, stockMin: 2 })], masVendidos: ['a'] })
    for (const t of ['Para reponer', 'Te deben', '$1.000', 'Ver caja']) expect(andando, t).toContain(t)
    expect(andando).not.toContain('Para empezar')
  })
  it('configuración: los 13 rubros, lo que se prende y lo que está en camino', () => {
    const h = dibujar(<Configuracion />)
    for (const t of ['Verdulería', 'Ferretería', 'En lista', 'Fiado', 'En camino para tu rubro', 'Vencimientos', 'Promociones', 'Suscripción']) expect(h, t).toContain(t)
    expect(h).not.toContain('Desposte')
  })
  it('equipo se dibuja mientras busca, y los roles tienen nombre', () => {
    expect(dibujar(<Equipo />)).toContain('Buscando el equipo')
    expect(['owner', 'empleado', 'encargada'].map(nombreRol)).toEqual(['Propietario', 'Cajero', 'Encargada'])
  })
})

describe('las demás', () => {
  it('la caja no dice cuánto tiene que haber: se cuenta primero', () => {
    const h = dibujar(<Caja />)
    expect(h).toContain('Pago del pan')
    expect(h).not.toContain('$9.500')
    expect(h).not.toContain('Tendría que haber')
  })
  it('quien solo vende no ve lo vendido ni los cierres', () => {
    const h = dibujar(<Caja />, { permisos: { gestiona: false } })
    expect(h).not.toContain('Vendido')
    expect(h).not.toContain('Cierres anteriores')
  })
  it('fiado: cuánto le deben y quién', () => {
    const h = dibujar(<Fiado />)
    expect(h).toContain('Te deben $1.000 entre 1 cliente.')
    expect(h).toContain('Marta')
  })
  it('productos: solo quien administra los puede tocar', () => {
    expect(dibujar(<Productos />)).toContain('Producto nuevo')
    expect(dibujar(<Productos />, { permisos: { gestiona: false } })).not.toContain('Producto nuevo')
  })
  it('se dibujan las ventanas y lo que falta', () => {
    for (const p of [<Ventas key="1" />, <Configuracion key="2" />, <AbrirCaja key="3" onCerrar={nada} onAbierta={nada} />, <ElegirCliente key="4" onCerrar={nada} onElegir={nada} />, <FormProducto key="5" codigo="779" onCerrar={nada} onGuardado={nada} />, <FormProducto key="6" producto={producto('a', { stock: 3 })} onCerrar={nada} onGuardado={nada} />]) expect(dibujar(p).length).toBeGreaterThan(100)
    expect([0, 100, -100].map(textoDiferencia)).toEqual(['Cierra justo', 'Sobran $100', 'Faltan $100'])
  })
})
