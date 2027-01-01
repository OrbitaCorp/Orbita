// Cada pantalla de la caja se dibuja con datos de verdad, en los casos que más cambian lo que muestra: con la caja abierta
// o cerrada, para quien administra y para quien solo vende, y sin nada cargado.
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { base, producto } from '../../datos/__tests__/base'
import type { Promo } from '../../datos/promos'
import { VACIO, agregar, agregarMedida } from '../../datos/ticket'
import type { Cupon } from '../../datos/cupones'
import type { Base, Caja as TipoCaja, Documento, Proveedor, Sucursal } from '../../datos/tipos'
import Caja, { AbrirCaja, textoDiferencia } from '../Caja'
import Cupones, { FormCupon } from '../Cupones'
import Clientes, { ElegirCliente } from '../Clientes'
import { Cobrar, VentaHecha, quienesCobran } from '../Cobrar'
import { CloverDeLaCaja, DatosClover, vueltaDeClover } from '../ConfigurarClover'
import { ElegirSucursal, PosnetDeLaCaja } from '../ConfigurarMp'
import { DatosNave } from '../ConfigurarNave'
import { DatosPayway } from '../ConfigurarPayway'
import { AvisoLote } from '../LotePayway'
import { DevolverCobro, EsperarCobro } from '../EsperarCobro'
import Configuracion from '../Configuracion'
import { Balanza, loQueDice } from '../Balanza'
import { Encargos, GuardarDocumento, Presupuestos, VerDocumento, paraHoy } from '../Documentos'
import { EtiquetasPrecio } from '../EtiquetasPrecio'
import { Cambio, ElegirTalle, PedirSerie } from '../Extras'
import { VistaFactura } from '../Facturas'
import { Medir } from '../Medir'
import { FormGasto, VistaGastos, mesPasado } from '../Gastos'
import { CompraNueva, Compras, Despostes, Mermas, Vencimientos, leerCantidad } from '../Mercaderia'
import { CambiarPrecios } from '../PrecioRapido'
import { AbrirBolsa, SumarTalles, combinar, listaDe } from '../ProductoExtras'
import Productos, { FormProducto } from '../Productos'
import Promociones, { FormPromo } from '../Promociones'
import { FormProveedor, ListaProveedores } from '../Proveedores'
import Stock, { DetalleStock, valorDelStock } from '../Stock'
import { DevolverCompra, DevolverParte } from '../DevolverParte'
import { ImportarProductos, Problemas } from '../ImportarProductos'
import { EnDeposito, FormSucursal, PaseNuevo } from '../Sucursales'
import Reportes, { VistaCajas, VistaClientes, VistaProductos, VistaProveedores, VistaReporte, VistaStock, barrasDe, fechasDe, loQueQueda } from '../Reportes'
import Vender from '../Vender'
import Ventas from '../VentasHechas'
import Equipo, { Clave, FormRol, nombreRol } from '../Equipo'
import { Avisos, Contrasena, Datos } from '../MiCuenta'
import Inicio, { contraLaSemanaPasada, horasDe } from '../Inicio'
import { ListaDeMedios, mediosDe } from '../MediosDePago'
import { Contexto, funcionesDe, puedeEn, sucursalEn, type Pos } from '../usePos'

vi.stubGlobal('navigator', { onLine: true })
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ status: 'authenticated', user: null, login: vi.fn(), logout: vi.fn() }) }))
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
    base: b, gestiona: b.permisos.gestiona, puede: puedeEn(b), sucursal: sucursalEn(b), quien: { miembroId: 'u1', nombre: 'Ana', rol: 'owner', negocioId: 'n1', negocio: 'Kiosco', subrubros: ['kiosco'] },
    estado: { base: b, cola: [], conexion: 'conectada', enviando: false, numeros: {}, falla: null, puesto: '', sucursal: '' }, motor: { durable: true, leer: () => ({ base: b }) }, hacer: async () => null,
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

describe('por kilo y con balanza', () => {
  const asado = producto('asado', { nombre: 'Asado', precio: 9876, unidad: 'KG', stock: 8.744, codigo: '12' })
  const carniceria = { negocio: { ...base().negocio, subrubros: ['carniceria'] }, productos: [asado] } as Partial<Base>
  const kilo = { unidad: 'KG', milesimas: 1250, precio: 9876 } as const
  it('en Vender: el precio del kilo, lo que queda y el peso del renglón', () => {
    const h = dibujar(<Vender />, carniceria, { mostrador: { ticket: agregarMedida(VACIO, 'a', asado, kilo), espera: [] } } as Partial<Pos>)
    for (const t of ['/kg', '$9.876 el kilo', '1,250 kg', '$12.345']) expect(h, t).toContain(t)
    expect(h).not.toContain('Uno más de Asado')
  })
  it('la ventana de pesar', () => {
    const h = dibujar(<Medir producto={asado} medida={kilo} onCerrar={nada} onListo={nada} />)
    for (const t of ['Cuántos gramos', 'Por importe', '½ kg', '1,250 kg', '$12.345', 'Cambiar']) expect(h, t).toContain(t)
    expect(dibujar(<Medir producto={asado} medida={null} sugerida={250} onCerrar={nada} onListo={nada} />)).toContain('0,250 kg')
    expect(dibujar(<Medir producto={asado} medida={null} sugerida={3} onCerrar={nada} onListo={nada} />)).toContain('3,000 kg')
  })
  it('al cargarlo: por kilo o por metro solo donde se usa', () => {
    const form = (cambio: Partial<Base>, p?: typeof asado) => dibujar(<FormProducto producto={p} onCerrar={nada} onGuardado={nada} />, cambio)
    expect(form({})).not.toContain('Se vende')
    const h = form(carniceria, asado)
    for (const t of ['Por unidad', 'Por kilo', 'Precio del kilo', 'Número en la balanza', 'hay 8,744 kg']) expect(h, t).toContain(t)
    expect(h).not.toContain('Por metro')
    expect(form({ negocio: { ...base().negocio, subrubros: ['ferreteria'] } })).toContain('Por metro')
  })
  it('la balanza se enseña en Configuración, y dice lo que entendió', () => {
    expect(dibujar(<Configuracion en="equipos" />)).not.toContain('Leé una etiqueta')
    expect(dibujar(<Configuracion en="equipos" />, carniceria)).toContain('Leé una etiqueta')
    const formatos = [{ prefijo: '20', codigo: 4, dato: 'peso', decimales: 3 } as const]
    expect(dibujar(<Balanza formatos={formatos} onCambio={nada} />, carniceria)).toContain('Las que empiezan con 20')
    expect(loQueDice('2000120012509', formatos, [asado])).toContain('Asado, 1,250 kg: se cobra $12.345')
    expect(loQueDice('2000120012509', formatos, [])).toContain('Ese número todavía no lo tiene ningún producto')
  })
})

const con = (modulos: string[], cambio: Partial<Base> = {}): Partial<Base> => ({ config: { anchoTicket: 80, leyendaTicket: null, modulos } as Base['config'], ...cambio })
const encargo: Documento = {
  id: 'd1', clase: 'ENCARGO', estado: 'PENDIENTE', clienteId: null, nombre: 'Marta', telefono: '3757', nota: 'Sin crema', renglones: [{ varianteId: 'torta', nombre: 'Torta', detalle: null, cantidad: 1, precio: 20000 }],
  descuento: 0, total: 20000, sena: { metodo: 'CASH', monto: 5000 }, entrega: '2026-12-01T13:00:00.000Z', vence: null, fecha: '2026-11-28T13:00:00.000Z', quien: 'Ana', venta: null,
}

describe('lo de cada rubro', () => {
  it('sin las funciones, Vender no muestra nada de esto', () => {
    const h = dibujar(<Vender />, con([]), conVenta)
    for (const t of ['Mayorista', '>Cambio<', 'Encargo', 'Presupuesto', 'envase']) expect(h, t).not.toContain(t)
    const todo = dibujar(<Vender />, con(['mayor', 'cambios', 'encargos', 'presup']), conVenta)
    for (const t of ['Mayorista', '>Cambio<', 'Encargo', 'Presupuesto']) expect(todo, t).toContain(t)
  })
  it('la docena y el bulto se ven en el producto y en la cuenta', () => {
    const lata = producto('lata', { nombre: 'Lata', precio: 100, docena: 1000, bulto: { unidades: 24, precio: 1900 } })
    const h = dibujar(<Vender />, con(['docena', 'bulto'], { productos: [lata] }), { mostrador: { ticket: agregar(VACIO, lata, 12), espera: [] } } as Partial<Pos>)
    for (const t of ['12 por $1.000', '24 por $1.900', 'Docena de Lata', '−$200']) expect(h, t).toContain(t)
    expect(dibujar(<Vender />, con(['docena'], { productos: [lata] }))).not.toContain('24 por')
  })
  it('talles: uno solo en la lista, y al tocarlo se elige', () => {
    const talles = ['S', 'M'].map((d, i) => producto(d, { productoId: 'r', nombre: 'Remera', detalle: d, stock: i }))
    const h = dibujar(<Vender />, con(['variantes'], { productos: talles }))
    expect([h.split('<b>Remera</b>').length - 1, h.includes('2 opciones')]).toEqual([1, true])
    const v = dibujar(<ElegirTalle ficha={{ producto: talles[0], variantes: talles }} onCerrar={nada} onElegir={nada} />)
    for (const t of ['Sin stock', 'Quedan 1', '<b>M</b>']) expect(v, t).toContain(t)
  })
  it('envase, serie y cambio en la venta', () => {
    const lata = producto('lata', { nombre: 'Cerveza', precio: 100, envase: 50 })
    const h = dibujar(<Vender />, con(['envases', 'cambios'], { productos: [lata] }), { mostrador: { ticket: { ...agregar(VACIO, lata), devueltos: [{ clave: 'x', varianteId: null, nombre: 'Remera', detalle: 'M', cantidad: 1, precio: 500 }] }, espera: [] } } as Partial<Pos>)
    for (const t of ['+ envase $50', 'Devuelve', 'A devolverle', '$350']) expect(h, t).toContain(t)
    expect(dibujar(<PedirSerie producto={lata} serie={null} onCerrar={nada} onListo={nada} />)).toContain('IMEI o número de serie')
    expect(dibujar(<Cambio devueltos={[]} onCambio={nada} onCerrar={nada} />)).toContain('¿Qué trae para cambiar?')
  })
  it('encargos: el atrasado primero, y el papel con lo que falta pagar', () => {
    const h = dibujar(<Encargos ir={nada} />, con(['encargos'], { documentos: [encargo, { ...encargo, id: 'd2', nombre: 'Luis', entrega: '2099-01-01T13:00:00.000Z' }] }))
    expect(h.indexOf('Marta')).toBeLessThan(h.indexOf('Luis'))
    for (const t of ['Atrasado', 'Seña $5.000']) expect(h, t).toContain(t)
    expect(paraHoy([encargo, { ...encargo, entrega: '2099-01-01T13:00:00.000Z' }])).toBe(1)
    expect(dibujar(<Presupuestos ir={nada} />, con(['presup'], { documentos: [encargo] }))).toContain('Todavía no hay presupuestos')
    expect(dibujar(<VerDocumento documento={encargo} onCerrar={nada} />)).toContain('Mandar por WhatsApp')
    const g = dibujar(<GuardarDocumento clase="ENCARGO" onCerrar={nada} onListo={nada} />, con(['encargos']), conVenta)
    for (const t of ['A nombre de', 'A qué hora', 'Seña (opcional)', 'Total $3.000']) expect(g, t).toContain(t)
    expect(dibujar(<GuardarDocumento clase="PRESUPUESTO" onCerrar={nada} onListo={nada} />, con(['presup']), conVenta)).not.toContain('Seña')
  })
  it('productos: los botones y los campos de cada función', () => {
    const bolsa = producto('bolsa', { nombre: 'Bolsa 15 kg', stock: 3, suelto: { id: 'suelto', trae: 15 } }), suelto = producto('suelto', { nombre: 'Alimento suelto', unidad: 'KG', stock: 2 })
    const petshop = con(['suelto', 'precios', 'gondola'], { productos: [bolsa, suelto] })
    for (const t of ['Abrir bolsa', 'Imprimir etiquetas', 'Cambiar precios']) { expect(dibujar(<Productos />, petshop), t).toContain(t); expect(dibujar(<Productos />, con([])), t).not.toContain(t) }
    expect(dibujar(<AbrirBolsa onCerrar={nada} />, petshop)).toContain('Suma 15 kg a Alimento suelto')
    const form = dibujar(<FormProducto producto={{ ...bolsa, mayor: 900 }} onCerrar={nada} onGuardado={nada} />, con(['docena', 'bulto', 'envases', 'serie', 'suelto', 'peso'], { productos: [bolsa, suelto] }))
    // El mayorista está apagado, pero como ya lo tenía cargado se sigue viendo.
    for (const t of ['Precio mayorista', 'Las 12 juntas', 'Unidades por bulto', 'Envase', 'Pedir el número de serie', 'Kilos que trae']) expect(form, t).toContain(t)
    expect(dibujar(<FormProducto onCerrar={nada} onGuardado={nada} />, con(['variantes']))).toContain('Tiene talles o colores')
    expect(dibujar(<CambiarPrecios onCerrar={nada} />, petshop)).toContain('Precio nuevo de Bolsa 15 kg')
    expect(dibujar(<EtiquetasPrecio onCerrar={nada} />, petshop)).toContain('Una por unidad')
    expect(dibujar(<SumarTalles producto={producto('m', { productoId: 'p-gaseosa', detalle: 'M' })} onCerrar={nada} onListo={nada} />)).toContain('Negro, Blanco')
  })
  it('los talles y colores que se escriben', () => {
    expect(listaDe(' S, M ,s,, L')).toEqual(['S', 'M', 'L'])
    expect(combinar(['S', 'M'], ['Rojo'])).toEqual([{ talle: 'S', color: 'Rojo' }, { talle: 'M', color: 'Rojo' }])
    expect([combinar([], ['Rojo']), combinar(['S'], []), combinar([], [])]).toEqual([[{ talle: null, color: 'Rojo' }], [{ talle: 'S', color: null }], []])
  })
  it('compras, vencimientos, merma y desposte se abren cada una, y cómo se lee una cantidad', () => {
    const paginas: [ReactElement, string][] = [[<Compras key="c" />, 'Buscando las compras'], [<Vencimientos key="v" />, 'Buscando los vencimientos'], [<Mermas key="m" />, 'Buscando la merma'], [<Despostes key="d" />, 'Buscando los despostes']]
    for (const [p, t] of paginas) expect(dibujar(p), t).toContain(t)
    expect(dibujar(<CompraNueva proveedores={['Norte']} proveedor="Norte" onCerrar={nada} onLista={nada} />)).toContain('value="Norte"')
    expect([leerCantidad('2,5', 'KG'), leerCantidad('2,5', null), leerCantidad('3', null), leerCantidad('0', null)]).toEqual([2.5, null, 3, null])
  })
})

describe('proveedores, gastos y stock', () => {
  const norte = { id: 'n', nombre: 'Distribuidora Norte', contacto: null, telefono: '3757 111111', email: null, compras: 2, total: 30000, debe: 12000, ultima: '2026-12-20' }
  it('los proveedores: cuánto se les debe, y el primero', () => {
    const h = dibujar(<ListaProveedores lista={[norte, { ...norte, id: 'o', nombre: 'Otro', debe: 0 }]} onNuevo={nada} onAbrir={nada} />)
    for (const t of ['Distribuidora Norte', '$12.000', '3757 111111', 'Otro']) expect(h, t).toContain(t)
    expect(dibujar(<ListaProveedores lista={[]} onNuevo={nada} onAbrir={nada} />)).toContain('Todavía no hay proveedores')
    // A quien ya se le compró no se lo borra.
    const form = (compras: number) => dibujar(<FormProveedor proveedor={{ ...norte, compras }} onCerrar={nada} onListo={nada} onBorrado={nada} />)
    expect([form(2).includes('Borrar'), form(0).includes('Borrar')]).toEqual([false, true])
  })
  it('los gastos: el total, en qué se fue y cada uno', () => {
    const luz = { id: 'g', fecha: '2026-12-10', categoria: 'Luz', detalle: 'Bimestre', monto: 40000, quien: 'Ana' }
    const h = dibujar(<VistaGastos datos={{ total: 40000, porCategoria: [{ nombre: 'Luz', total: 40000 }], gastos: [luz] }} onAbrir={nada} />)
    for (const t of ['$40.000', 'Luz', 'Bimestre']) expect(h, t).toContain(t)
    expect(dibujar(<VistaGastos datos={{ total: 0, porCategoria: [], gastos: [] }} onAbrir={nada} />)).toContain('Sin gastos en esas fechas')
    expect(dibujar(<FormGasto gasto={luz} usadas={['Luz']} onCerrar={nada} onListo={nada} />)).toContain('Bimestre')
  })
  it('el mes pasado, también en enero', () => {
    expect([mesPasado('2027-01-15'), mesPasado('2027-03-31')]).toEqual([{ desde: '2026-12-01', hasta: '2026-12-31' }, { desde: '2027-02-01', hasta: '2027-02-28' }])
  })
  it('el stock: lo que vale, sin contar lo que quedó en negativo ni lo que no tiene costo', () => {
    expect(valorDelStock([{ stock: 3, costo: 10.1, precio: 20 }, { stock: -5, costo: 10, precio: 20 }, { stock: 1, costo: null, precio: 5 }, { stock: null, costo: 1, precio: 1 }])).toEqual({ costo: 30.3, venta: 65, sinCosto: 1 })
    const productos = [producto('a', { nombre: 'Yerba', stock: 2, stockMin: 5, costo: 1000 }), producto('b', { nombre: 'Flores', stock: null })]
    const h = dibujar(<Stock ir={nada} />, { productos })
    for (const t of ['Yerba', 'Para reponer', '$2.000']) expect(h, t).toContain(t)
    expect(h).not.toContain('Flores')
    expect(dibujar(<Stock ir={nada} />, { productos: [] })).toContain('Ir a Productos')
    expect(dibujar(<DetalleStock producto={productos[0]} onCerrar={nada} />)).toContain('Contar de nuevo')
  })
})

describe('reportes', () => {
  const r = { marcas: [{ nombre: 'Playadito', total: 5000 }], clientes: [{ id: 'c', nombre: 'Marta', ventas: 2, total: 5000, fiado: 2000 }], sucursales: [{ nombre: 'Centro', ventas: 2, total: 5000 }], proveedores: [{ nombre: 'Norte', compras: 1, total: 9000, debe: 4000 }], gastos: 700, porGasto: [{ nombre: 'Luz', total: 700 }], compras: 9000, fiado: 2000, desde: '2026-12-27', hasta: '2026-12-29', ventas: 2, total: 5000, devuelto: 0, promedio: 2500, ganancia: 1500, sinCosto: 800, merma: 300, dias: [{ dia: '2026-12-29', ventas: 2, total: 5000 }], medios: [{ metodo: 'CASH' as const, monto: 5000 }], vendedores: [], categorias: [], productos: [{ id: 'a', nombre: 'Yerba', detalle: null, categoria: null, marca: 'Playadito', unidad: null, cantidad: 2, total: 5000, ganancia: 1500 }] }
  it('las fechas de cada período', () => {
    const ahora = new Date(2027, 0, 3, 12)
    expect([fechasDe('hoy', ahora), fechasDe('semana', ahora), fechasDe('mes', ahora)]).toEqual([{ desde: '2027-01-03', hasta: '2027-01-03' }, { desde: '2026-12-28', hasta: '2027-01-03' }, { desde: '2027-01-01', hasta: '2027-01-03' }])
  })
  it('las barras: también los días sin ventas, y por mes si es largo', () => {
    expect(barrasDe(r)).toEqual([{ rotulo: '27', valor: 0 }, { rotulo: '28', valor: 0 }, { rotulo: '29', valor: 5000 }])
    expect(barrasDe({ desde: '2026-11-01', hasta: '2026-12-31', dias: r.dias }).map(b => b.valor)).toEqual([0, 5000])
  })
  it('la ganancia, y cuánto no se pudo calcular', () => {
    expect(dibujar(<Reportes />)).toContain('Elegir fechas')
    const h = dibujar(<VistaReporte r={r} />)
    for (const t of ['$1.500', 'no cuenta $800', 'Merma, al costo', 'Yerba', 'Luz', 'Fiado', 'compraste mercadería por $9.000']) expect(h, t).toContain(t)
    // $1.500 de ganancia, menos $300 de merma y $700 de gastos. Las compras no se restan.
    expect([loQueQueda(r), loQueQueda({ ...r, ganancia: null })]).toEqual([500, null])
    expect(h).toContain('$500')
    expect(dibujar(<VistaReporte r={{ ...r, ganancia: null }} />)).toContain('cargá el costo')
    expect(dibujar(<VistaReporte r={{ ...r, ventas: 0, merma: 0, gastos: 0 }} />)).toContain('Sin ventas en esas fechas')
  })
})

describe('las otras solapas de los reportes', () => {
  const vacio = { desde: '2026-12-27', hasta: '2026-12-29', ventas: 0, total: 0, devuelto: 0, promedio: 0, ganancia: null, sinCosto: 0, merma: 0, gastos: 0, porGasto: [], compras: 0, fiado: 0, dias: [], medios: [], vendedores: [], categorias: [], marcas: [], clientes: [], sucursales: [], proveedores: [], productos: [] }
  const yerba = { id: 'a', nombre: 'Yerba', detalle: null, categoria: 'Almacén', marca: 'Playadito', unidad: null, cantidad: 2, total: 5000, ganancia: 1500 }
  const r = { ...vacio, ventas: 2, total: 5000, productos: [yerba], marcas: [{ nombre: 'Playadito', total: 5000 }], clientes: [{ id: 'c', nombre: 'Marta', ventas: 2, total: 5000, fiado: 2000 }], proveedores: [{ nombre: 'Norte', compras: 1, total: 9000, debe: 4000 }] }
  it('productos y marcas, clientes y proveedores, con su planilla para bajar', () => {
    for (const [pantalla, textos] of [[<VistaProductos key="p" r={r} />, ['Yerba', 'Por marca', 'Playadito']], [<VistaClientes key="c" r={r} />, ['Marta', '$2.500', '$2.000 fiado']], [<VistaProveedores key="v" r={r} />, ['Norte', '$9.000', '$4.000']]] as [ReactElement, string[]][]) {
      for (const t of [...textos, 'Bajar en Excel']) expect(dibujar(pantalla), t).toContain(t)
    }
    expect(dibujar(<VistaProductos r={vacio} />)).toContain('Sin ventas en esas fechas')
    expect(dibujar(<VistaClientes r={vacio} />)).toContain('Ninguna venta tuvo cliente')
    expect(dibujar(<VistaProveedores r={vacio} />)).toContain('Sin compras en esas fechas')
  })
  it('de una sola sucursal no se restan los gastos, que son de todo el negocio', () => {
    const h = dibujar(<VistaReporte r={{ ...r, ganancia: 1500 }} porSucursal />)
    expect(h).toContain('Los gastos son de todo el negocio')
    expect(h).not.toContain('Te queda')
  })
  it('las cajas: cuánto faltó y cuánto sobró, y cada una', () => {
    const c = { id: '1', puesto: '', sucursal: 'Centro', abiertaEn: '2026-12-28T11:00:00.000Z', cerradaEn: '2026-12-28T20:00:00.000Z', quien: 'Ana', ventas: 3, total: 9000, esperado: 9500, contado: 9300, diferencia: -200 }
    const h = dibujar(<VistaCajas cajas={[c, { ...c, id: '2', puesto: 'Caja 2', contado: 9600, diferencia: 100 }]} />)
    for (const t of ['Faltan $200', 'Sobran $100', 'Caja principal', 'Caja 2']) expect(h, t).toContain(t)
  })
  it('el stock: cuánto vale y lo que no se mueve', () => {
    const s = { productos: 3, costo: 8000, venta: 12000, sinCosto: 1, categorias: [{ nombre: 'Almacén', costo: 8000, venta: 12000 }], quietos: [{ ...yerba, costo: 1000, venta: 3000 }] }
    const h = dibujar(<VistaStock r={s} />)
    for (const t of ['$8.000', '$12.000', 'sin contar 1 sin costo', 'Yerba', 'Hay 2']) expect(h, t).toContain(t)
    expect(dibujar(<VistaStock r={{ ...s, quietos: [] }} />)).toContain('Se vendió de todo')
    expect(dibujar(<VistaStock r={{ ...s, productos: 0 }} />)).toContain('No hay stock cargado')
  })
})

describe('cupones', () => {
  const diez: Cupon = { id: 'k', codigo: 'VUELVO10', porcentaje: 10, monto: null, minimo: 2000, desde: null, hasta: null, usosMax: 5, usos: 2, activo: true }
  const con10 = (cantidad: number) => ({ mostrador: { ticket: { ...agregar(VACIO, producto('gaseosa', { nombre: 'Gaseosa', precio: 1500 }), cantidad), cupon: 'VUELVO10' }, espera: [] } } as Partial<Pos>)
  it('en Vender: el botón solo si hay alguno que valga, y lo que descuenta', () => {
    expect(dibujar(<Vender />, {}, conVenta)).not.toContain('>Cupón<')
    expect(dibujar(<Vender />, { cupones: [{ ...diez, activo: false }] }, conVenta)).not.toContain('>Cupón<')
    expect(dibujar(<Vender />, { cupones: [diez] }, conVenta)).toContain('>Cupón<')
    const h = dibujar(<Vender />, { cupones: [diez] }, con10(2))
    for (const t of ['Cupón VUELVO10', '−$300', '$2.700']) expect(h, t).toContain(t)
    expect(dibujar(<Cobrar onCerrar={nada} onListo={nada} />, { cupones: [diez] }, con10(2))).toContain('Cobrar $2.700')
  })
  it('si no llega al mínimo lo dice y no descuenta', () => {
    const h = dibujar(<Vender />, { cupones: [diez] }, con10(1))
    for (const t of ['Vale desde $2.000 de compra.', 'Quitar cupón']) expect(h, t).toContain(t)
    expect(dibujar(<Cobrar onCerrar={nada} onListo={nada} />, { cupones: [diez] }, con10(1))).toContain('Cobrar $1.500')
  })
  it('la lista del dueño', () => {
    expect(dibujar(<Cupones />)).toContain('Todavía no hay cupones')
    const h = dibujar(<Cupones />, { cupones: [diez, { ...diez, id: 'j', codigo: 'VIEJO', hasta: '2020-01-01' }] })
    for (const t of ['VUELVO10', '10%', '$2.000', '2 de 5', 'Activo', 'Venció']) expect(h, t).toContain(t)
    expect(dibujar(<FormCupon cupon={diez} onCerrar={nada} />)).toContain('Se usó 2 veces')
  })
})

describe('devolver una parte', () => {
  const venta = { id: 'v', numero: 7, fecha: '2026-12-29T12:00:00.000Z', total: 2700, fiado: 0, estado: 'COBRADA', cliente: null, pagos: [{ metodo: 'CASH', monto: 2700 }], renglones: [{ id: 'r1', nombre: 'Gaseosa', detalle: null, cantidad: 2, precio: 1500, vale: 2700, devuelto: 0 }], devoluciones: [] } as never
  it('de una venta: propone lo que se cobró, con el descuento', () => {
    const h = dibujar(<DevolverParte venta={venta} onCerrar={nada} onListo={nada} />)
    for (const t of ['Gaseosa', '$1.350 c/u', 'Uno más de Gaseosa']) expect(h, t).toContain(t)
  })
  it('de una compra, al proveedor', () => {
    const compra = { id: 'e', proveedor: 'Norte', total: 1000, pagado: 0, devuelto: 0, renglones: [{ varianteId: 'a', nombre: 'Yerba', cantidad: 10, costo: 100, unidad: null, devuelta: 4 }] } as never
    const h = dibujar(<DevolverCompra entrada={compra} onCerrar={nada} onListo={nada} />)
    for (const t of ['Devolverle a Norte', 'Quedan 6 a $100']) expect(h, t).toContain(t)
  })
})

describe('sucursales, permisos e importación', () => {
  const centro = { id: 'a', nombre: 'Centro', direccion: null, deposito: false, principal: true }
  const galpon = { id: 'b', nombre: 'Galpón', direccion: 'Ruta 12', deposito: true, principal: false }
  const sucursales = [centro, galpon]
  it('la caja dice en qué lugar está y deja cambiarlo; con uno solo no aparece', () => {
    const h = dibujar(<Caja />, { sucursales, sucursal: 'a' })
    for (const t of ['Este dispositivo está en', 'Galpón (depósito)']) expect(h, t).toContain(t)
    expect(dibujar(<Caja />)).not.toContain('Este dispositivo está en')
    expect(dibujar(<EnDeposito><p>elegir</p></EnDeposito>, { sucursales, sucursal: 'b' })).toContain('En un depósito no se vende')
  })
  it('un pase propone que salga del depósito', () => {
    const h = dibujar(<PaseNuevo onCerrar={nada} onListo={nada} />, { sucursales, sucursal: 'a' })
    expect(h.indexOf('Sale de')).toBeLessThan(h.indexOf('Va a'))
    expect(h).toMatch(/Sale de[\s\S]*?value="b" selected=""[\s\S]*?Va a[\s\S]*?value="a" selected=""/)
  })
  it('la principal no se cierra ni pasa a ser depósito', () => {
    const form = (s: Sucursal) => dibujar(<FormSucursal sucursal={{ ...s, cajasAbiertas: 0, productos: 1, costo: 100 }} onCerrar={nada} onListo={nada} />)
    expect(form(centro)).not.toContain('Es un depósito')
    expect(form(galpon)).toContain('Cerrar el depósito')
  })
  it('un empleado ve lo que su rol le deja', () => {
    const vende = { permisos: { gestiona: false } }
    expect(dibujar(<Vender />, vende, conVenta)).not.toContain('Descuento')
    expect(dibujar(<Vender />, { permisos: { gestiona: false, descuentos: true } }, conVenta)).toContain('Descuento')
    expect(dibujar(<Productos />, vende)).not.toContain('Producto nuevo')
    expect(dibujar(<Productos />, { permisos: { gestiona: false, productos: true } })).toContain('Importar Excel')
  })
  it('un rol: sus tareas, y las demás solo si no puede todo', () => {
    const rol = { id: 'r', name: 'empleado', description: null, color: null, isDefault: true, permissions: ['pos.sell', 'pos.discount', 'sales.orders.view'], memberCount: 1, notificationEvents: [] } as never
    const h = dibujar(<FormRol rol={rol} roles={[rol]} onCerrar={nada} onListo={nada} />)
    for (const t of ['Puede todo', 'Hacer descuentos', 'Ver reportes y cierres', 'no cambia']) expect(h, t).toContain(t)
    expect(h).not.toContain('Borrar')
  })
  it('importar: con y sin productos, y los problemas con su fila', () => {
    expect(dibujar(<ImportarProductos onCerrar={nada} />)).toContain('Bajar mis productos')
    expect(dibujar(<ImportarProductos onCerrar={nada} />, { productos: [] })).toContain('Bajá la planilla para completar')
    expect(dibujar(<Problemas de={[{ fila: 8, nombre: 'Yerba', motivo: 'Sin precio.' }]} />)).toContain('Fila 8: Yerba')
  })
})

describe('la factura de una venta', () => {
  const vista = (datos: object, otro: { anulada?: boolean; gestiona?: boolean } = {}) => dibujar(<VistaFactura id="v" anulada={false} gestiona trabajando={false} error={null} hacer={async () => {}} pdf={nada} datos={{ activa: true, habilitada: true, total: 3000, comprobantes: [], ...datos } as never} {...otro} />)
  const emitida = { id: 'f', tipo: 'FACTURA_C', esNotaDeCredito: false, anulada: false, estado: 'AUTORIZADA', numero: '0002-00000001', cae: '75', total: 3000, fecha: '2026-12-29', dePrueba: false, mensaje: null }
  it('se ofrece solo si se puede', () => {
    expect(vista({})).toContain('Hacer factura')
    expect(vista({ habilitada: false })).toContain('falta que quede habilitado')
    expect(vista({}, { anulada: true })).toBe('')
  })
  it('emitida: se descarga, y anularla es de quien administra', () => {
    for (const t of ['0002-00000001', 'Descargar factura', 'Anular factura']) expect(vista({ comprobantes: [emitida] }), t).toContain(t)
    expect(vista({ comprobantes: [emitida] }, { gestiona: false })).not.toContain('Anular factura')
    expect(vista({ comprobantes: [emitida] }, { anulada: true })).toContain('la factura sigue vigente')
  })
})

describe('varias cajas', () => {
  it('cada dispositivo elige cuál es, y quien administra ve las otras', () => {
    const b = { caja, config: { anchoTicket: 80, leyendaTicket: null, modulos: ['cajas'], puestos: ['Caja 2'] }, otrasCajas: [{ ...caja, id: 'c2', puesto: 'Caja 2' }] } as unknown as Partial<Base>
    const h = dibujar(<Caja />, b)
    for (const t of ['Este dispositivo es', 'Caja principal', 'Las otras cajas abiertas', '$18.000']) expect(h, t).toContain(t)
    expect(dibujar(<Caja />, { ...b, permisos: { gestiona: false } })).not.toContain('Las otras cajas abiertas')
    expect(dibujar(<Caja />, { caja })).not.toContain('Este dispositivo es')
    expect(dibujar(<Configuracion en="sucursales" />, b)).toContain('Sumar caja')
    expect(dibujar(<Configuracion en="sucursales" />)).toContain('Tengo más de una caja')
  })
})

describe('cobrar', () => {
  it('ofrece los medios, fiado y los billetes', () => {
    const h = dibujar(<Cobrar onCerrar={nada} onListo={nada} />, {}, conVenta)
    for (const t of ['Efectivo', 'Transferencia', 'QR', 'Fiado', 'Cobrar $3.000', '¿Con cuánto paga?', '$5.000']) expect(h, t).toContain(t)
  })
  it('con un QR pago lo ofrece para esta venta, salvo que ya esté usado', () => {
    // Se dibuja en el servidor: lo que se pide a la API no llega. Alcanza con ver que no molesta mientras tanto.
    expect(dibujar(<Cobrar onCerrar={nada} onListo={nada} />, { qr: true }, conVenta)).not.toContain('no quedó en ninguna venta')
    expect(dibujar(<EsperarCobro proveedor="MERCADOPAGO" medio="QR" monto={3000} onPagado={nada} onCerrar={nada} />)).toContain('Armando el QR')
    expect(dibujar(<EsperarCobro proveedor="MERCADOPAGO" medio="DEBIT_CARD" monto={3000} onPagado={nada} onCerrar={nada} />)).toContain('Mandándolo al posnet')
  })
  it('el posnet de la caja: avisa si falta vincularlo o reiniciarlo', () => {
    const p = { id: 'A__1', nombre: 'Posnet terminado en 0001', vinculado: true, puestos: [''] }
    const caja = (mas: object) => dibujar(<PosnetDeLaCaja posnets={[p]} puesto="" actual={null} elegido="A__1" yendo={false} reiniciar={false} onElegir={nada} onGuardar={nada} onBuscar={nada} {...mas} />)
    expect(caja({ posnets: [] })).toContain('No encontramos ningún posnet')
    expect(caja({})).toContain('Usar en esta caja')
    expect(caja({ posnets: [{ ...p, vinculado: false }] })).toContain('todavía no está en una sucursal')
    const enUso = caja({ actual: 'A__1', reiniciar: true })
    for (const t of ['volvé a prenderlo', 'Dejar de usarlo']) expect(enUso, t).toContain(t)
    expect(enUso).not.toContain('Usar en esta caja')
  })
  it('el posnet recién aparece al elegir tarjeta', () => {
    const tarjeta = (b: Partial<Base>) => dibujar(<Cobrar onCerrar={nada} onListo={nada} />, b, conVenta)
    expect(tarjeta({ posnets: ['MERCADOPAGO', 'PAYWAY'] })).not.toContain('Posnet de Payway')
  })
  it('el QR se cobra en la pantalla o en el posnet de Payway; la tarjeta, en cualquiera de sus posnet', () => {
    expect(quienesCobran('QR', true, ['MERCADOPAGO', 'PAYWAY', 'CLOVER'])).toEqual(['MERCADOPAGO', 'PAYWAY'])
    expect(quienesCobran('QR', false, ['PAYWAY'])).toEqual(['PAYWAY'])
    expect(quienesCobran('CREDIT_CARD', true, ['PAYWAY', 'CLOVER'])).toEqual(['PAYWAY', 'CLOVER'])
    for (const m of ['CASH', 'TRANSFER', 'FIADO'] as const) expect(quienesCobran(m, true, ['PAYWAY'])).toEqual([])
    expect(dibujar(<EsperarCobro proveedor="PAYWAY" medio="QR" monto={3000} onPagado={nada} onCerrar={nada} />)).toContain('Mandándolo al posnet')
  })
  it('el cierre de lote de Payway: avisa mientras cierra y si no salió, y si no hay nada no molesta', () => {
    const ver = (estado: 'AL_DIA' | 'FALTA' | 'CERRANDO' | 'FALLO', termino = false) => dibujar(<AvisoLote estado={estado} termino={termino} yendo={false} onPedir={nada} />)
    expect(ver('AL_DIA') + ver('FALTA')).toBe('')
    expect(ver('CERRANDO')).toContain('Dejalo prendido')
    expect(ver('AL_DIA', true)).toContain('Ya lo podés apagar')
    for (const t of ['no te acredita esos pagos', 'Cerrarlo de nuevo', 'Ya lo cerré en el posnet']) expect(ver('FALLO'), t).toContain(t)
  })
  it('Payway: pide las claves, y después el número de la terminal de esta caja', () => {
    const datos = { disponible: true, conectada: false, cuit: null, terminales: {} }
    const ver = (d: object) => dibujar(<DatosPayway datos={{ ...datos, ...d }} yendo={false} hacer={async () => true} />)
    for (const t of ['Clave pública', 'type="password"', 'Conectar Payway', 'POS Integrado ECR']) expect(ver({}), t).toContain(t)
    const sinTerminal = ver({ conectada: true, cuit: '20-12345678-6' })
    for (const t of ['Número de terminal de esta caja', 'Usar en esta caja', '20-12345678-6']) expect(sinTerminal, t).toContain(t)
    expect(sinTerminal).not.toContain('Clave secreta')
    const lista = ver({ conectada: true, cuit: '20-12345678-6', terminales: { '': '38010829' } })
    expect(lista).toContain('value="38010829"')
    expect(lista).toContain('Dejar de usarlo')
  })
  it('Clover: se conecta con un botón, y después se elige el aparato de esta caja', () => {
    const ver = (d: object) => dibujar(<DatosClover datos={{ disponible: true, conectada: false, cuenta: null, posnets: {}, ...d }} yendo={false} onConectar={nada} onDesconectar={nada} />)
    expect(ver({})).toContain('Conectar Clover')
    expect(ver({ cuenta: 'Kiosco Ana' })).toContain('La cuenta de Kiosco Ana se desconectó')
    const lista = ver({ conectada: true, cuenta: 'Kiosco Ana' })
    for (const t of ['Kiosco Ana', 'Desconectar']) expect(lista, t).toContain(t)
    expect(lista).not.toContain('Conectar Clover')
    const caja = (puestos: string[], aparatos = [{ serie: 'C03', nombre: 'Clover Flex terminado en 0001', puestos }]) => dibujar(<CloverDeLaCaja aparatos={aparatos} puesto="" elegido={null} yendo={false} onElegir={nada} onGuardar={nada} onBuscar={nada} />)
    for (const t of ['Clover de esta caja', 'Cloud Pay Display', 'Usar en esta caja']) expect(caja([]), t).toContain(t)
    expect(caja([''])).toContain('Dejar de usarlo')
    expect(caja([], [])).toContain('Buscar de nuevo')
  })
  it('al volver de Clover lee lo que hace falta para terminar, y si falta algo no hace nada', () => {
    expect(vueltaDeClover('#clover=a.b&comercio=M1&code=c')).toEqual({ vinculo: 'a.b', comercio: 'M1', code: 'c' })
    for (const h of ['', '#', '#clover=a.b&comercio=M1', '#otra']) expect(vueltaDeClover(h)).toBeNull()
  })
  it('Nave: solo pide el ID del punto de venta de esta caja', () => {
    const id = '11111111-1111-4111-8111-111111111111'
    const ver = (d: object) => dibujar(<DatosNave datos={{ disponible: true, puntos: {}, ...d }} yendo={false} hacer={async () => true} />)
    for (const t of ['ID del punto de venta de esta caja', 'Usar en esta caja']) expect(ver({}), t).toContain(t)
    const listo = ver({ puntos: { '': id } })
    for (const t of [`value="${id}"`, 'Dejar de usarlo']) expect(listo, t).toContain(t)
    expect(listo).not.toContain('Usar en esta caja')
  })
  it('devolver dice de dónde sale la plata, y con Payway que se termina en el posnet', () => {
    const c = (proveedor: Proveedor, ya = false) => dibujar(<DevolverCobro cobro={{ id: 'c', monto: 3000, proveedor }} yaConfirmado={ya} onCerrar={nada} onListo={nada} />)
    expect(c('MERCADOPAGO')).toContain('tu cuenta de Mercado Pago')
    expect(c('NAVE')).toContain('tu cuenta de Nave')
    expect(c('CLOVER')).toContain('El Clover tiene que estar prendido')
    expect(c('PAYWAY')).toContain('en el posnet de Payway')
    expect(c('PAYWAY', true)).toContain('Devolviendo')
  })
  it('para el QR pide el local: uno que ya tiene en Mercado Pago, o la dirección', () => {
    const datos = { conectada: true, cuenta: 'Ana', sucursal: null, sucursales: [] }
    const nueva = dibujar(<ElegirSucursal datos={datos} yendo={false} hacer={nada} />, { negocio: { ...base().negocio, direccion: 'Av. San Martín 1250, Posadas' } })
    for (const t of ['value="Av. San Martín"', 'value="1250"', 'Tierra del Fuego', 'Cobrar en este local']) expect(nueva, t).toContain(t)
    const yaTiene = dibujar(<ElegirSucursal datos={{ ...datos, sucursales: [{ id: '9', nombre: 'Centro', direccion: 'Belgrano 5' }] }} yendo={false} hacer={nada} />)
    expect(yaTiene).toContain('Centro, Belgrano 5')
    expect(yaTiene).not.toContain('Calle')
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
    for (const t of ['Para empezar', 'Cargá tus productos', 'Abrí la caja', 'La caja está cerrada', 'Nada pendiente']) expect(nuevo, t).toContain(t)
    const andando = dibujar(<Inicio ir={nada} />, { productos: [producto('a', { stock: 1, stockMin: 2 })], masVendidos: ['a'] })
    for (const t of ['Reponer un producto', 'Producto a', 'Te deben $1.000', 'La caja está abierta']) expect(andando, t).toContain(t)
    expect(andando).not.toContain('Para empezar')
  })
  it('configuración: los 13 rubros y todas las funciones, también las de otro rubro', () => {
    const h = dibujar(<Configuracion en="rubro" />)
    for (const t of ['Verdulería', 'Ferretería', 'En lista', 'Fiado', 'Promociones', 'Ver las que usan otros rubros']) expect(h, t).toContain(t)
    // Lo de otro rubro se pide: no está de entrada.
    expect(h).not.toContain('Desposte')
    expect(dibujar(<Configuracion en="rubro" />, { negocio: { ...base().negocio, subrubros: ['carniceria'] } })).toContain('Desposte')
  })
  it('configuración: el índice está siempre, y se ve de a una parte', () => {
    const h = dibujar(<Configuracion />)
    for (const t of ['Rubro y funciones', 'Medios de pago', 'Sucursales y cajas', 'Balanza e impresora', 'Dirección', 'Suscripción']) expect(h, t).toContain(t)
    expect(h).not.toContain('Verdulería')
    expect(dibujar(<Configuracion en="ticket" />)).toContain('Imprimir una prueba')
  })
  it('los medios de pago: cómo está cada uno, y solo los que hay', () => {
    const qr = { conectada: true, cuenta: 'Kiosco', sucursal: null, sucursales: [] }
    const no = { qr: null, payway: null, nave: null, clover: null }
    expect(mediosDe(no, []).map(m => [m.id, m.estado])).toEqual([['qr', 'Conectar'], ['point', 'Conectar']])
    expect(mediosDe({ ...no, qr }, []).map(m => m.estado)).toEqual(['Falta un paso', 'Falta elegir el posnet'])
    const todos = mediosDe({ qr: { ...qr, sucursal: '1' }, payway: { disponible: false, conectada: false, cuit: null, terminales: {} }, nave: { disponible: true, puntos: {} }, clover: { disponible: true, conectada: true, cuenta: 'K', posnets: {} } }, ['CLOVER'])
    expect(todos.map(m => [m.id, m.tono])).toEqual([['qr', 'listo'], ['point', 'falta'], ['nave', 'conectar'], ['clover', 'listo']])
    expect(dibujar(<ListaDeMedios estados={no} onMedio={nada} />)).toContain('Efectivo, transferencia y fiado ya andan.')
  })
  it('inicio: las ventas por hora y contra la semana pasada, hasta la misma hora', () => {
    expect(horasDe([{ hora: 9, total: 100 }, { hora: 12, total: 50 }]).map(h => [h.hora, h.total])).toEqual([[9, 100], [10, 0], [11, 0], [12, 50]])
    expect(horasDe([])).toEqual([])
    const pasada = { horas: [{ hora: 9, total: 100 }, { hora: 20, total: 900 }] } as never
    expect(contraLaSemanaPasada(150, pasada, 12)).toBe(50)
    expect(contraLaSemanaPasada(150, pasada, 8)).toBeNull()
    // 9:30: de las 9 va la mitad.
    expect(contraLaSemanaPasada(50, pasada, 9.5)).toBe(0)
    expect(contraLaSemanaPasada(150, null, 12)).toBeNull()
  })
  it('configuración: los avisos de las funciones prendidas, y el reporte por WhatsApp', () => {
    const h = dibujar(<Configuracion en="avisos" />)
    for (const t of ['Avisos', 'Reporte de la semana por WhatsApp', 'Cajas sin cerrar', 'Productos para reponer']) expect(h, t).toContain(t)
    // Un kiosco no toma encargos.
    expect(h).not.toContain('Encargos para hoy')
  })
  it('mi cuenta: tus datos, y solo los avisos que esa persona puede recibir', () => {
    const datos = dibujar(<Datos perfil={{ name: 'Ana', email: 'ana@kiosco.test' } as never} onCambio={nada} />)
    expect(datos).toContain('ana@kiosco.test')
    // La contraseña se pide recién al cambiar el email.
    expect(datos).not.toContain('Tu contraseña')
    const cajero = { permisos: { gestiona: false } as Base['permisos'] }
    const suyos = dibujar(<Avisos avisos={[{ id: 'caja', prendido: true }]} />, cajero)
    expect(suyos).toContain('Si te quedó abierta la que abriste vos.')
    expect(suyos).not.toContain('Productos para reponer')
    // Con la función apagada no hay nada que avisar.
    expect(dibujar(<Avisos avisos={[{ id: 'encargos', prendido: true }]} />)).toBe('')
    expect(dibujar(<Contrasena email="ana@kiosco.test" />)).toContain('Cambiar contraseña')
  })
  it('al sumar a alguien dice si el correo salió', () => {
    const c = { nombre: 'Ana', email: 'ana@kiosco.test', clave: 'x', onCerrar: nada }
    expect(dibujar(<Clave {...c} mandado nueva />)).toMatch(/Le mandamos un correo para entrar.*24 horas/)
    expect(dibujar(<Clave {...c} mandado={false} nueva />)).toContain('El correo no salió')
    expect(dibujar(<Clave {...c} mandado nueva={false} />)).toContain('Sirve por 3 días')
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
    const h = dibujar(<Clientes />)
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
