// Cada pantalla de la caja se dibuja con datos de verdad, en los casos que más cambian lo que muestra: con la caja abierta
// o cerrada, para quien administra y para quien solo vende, y sin nada cargado.
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { base, producto } from '../../datos/__tests__/base'
import type { Promo } from '../../datos/promos'
import { VACIO, agregar, agregarMedida } from '../../datos/ticket'
import type { Base, Caja as TipoCaja, Documento } from '../../datos/tipos'
import Caja, { AbrirCaja, textoDiferencia } from '../Caja'
import Fiado, { ElegirCliente } from '../Clientes'
import { Cobrar, VentaHecha } from '../Cobrar'
import Configuracion from '../Configuracion'
import { Balanza, loQueDice } from '../Balanza'
import { Encargos, GuardarDocumento, Presupuestos, VerDocumento, paraHoy } from '../Documentos'
import { EtiquetasPrecio } from '../EtiquetasPrecio'
import { Cambio, ElegirTalle, PedirSerie } from '../Extras'
import { VistaFactura } from '../Facturas'
import { Medir } from '../Medir'
import Mercaderia, { leerCantidad } from '../Mercaderia'
import { CambiarPrecios } from '../PrecioRapido'
import { AbrirBolsa, SumarTalles, combinar, listaDe } from '../ProductoExtras'
import Productos, { FormProducto } from '../Productos'
import Promociones, { FormPromo } from '../Promociones'
import Reportes, { VistaReporte, barrasDe, fechasDe } from '../Reportes'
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

describe('por kilo y con balanza', () => {
  const asado = producto('asado', { nombre: 'Asado', precio: 9876, unidad: 'KG', stock: 8.744, codigo: '12' })
  const carniceria = { negocio: { ...base().negocio, subrubros: ['carniceria'] }, productos: [asado] } as Partial<Base>
  const kilo = { unidad: 'KG', milesimas: 1250, precio: 9876 } as const
  it('en Vender: el precio del kilo, lo que queda y el peso del renglón', () => {
    const h = dibujar(<Vender />, carniceria, { mostrador: { ticket: agregarMedida(VACIO, 'a', asado, kilo), espera: [] } } as Partial<Pos>)
    for (const t of ['/kg', 'Quedan 8,744 kg', '$9.876 el kilo', '1,250 kg', '$12.345']) expect(h, t).toContain(t)
    expect(h).not.toContain('Uno más de Asado')
  })
  it('la ventana de pesar', () => {
    const h = dibujar(<Medir producto={asado} medida={kilo} onCerrar={nada} onListo={nada} />)
    for (const t of ['Cuántos kilos', 'Por importe', '1,250 kg', '$12.345', 'Cambiar']) expect(h, t).toContain(t)
    expect(dibujar(<Medir producto={asado} medida={null} sugerida={250} onCerrar={nada} onListo={nada} />)).toContain('Para 250 gramos poné 0,25.')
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
    expect(dibujar(<Configuracion />)).not.toContain('Leé una etiqueta')
    expect(dibujar(<Configuracion />, carniceria)).toContain('Leé una etiqueta')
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
  it('mercadería: las pestañas de lo que se usa, y cómo se lee una cantidad', () => {
    const h = dibujar(<Mercaderia />, con(['prov', 'merma']))
    for (const t of ['Compras', 'Merma', 'Buscando las compras']) expect(h, t).toContain(t)
    expect(h).not.toContain('Desposte')
    expect([leerCantidad('2,5', 'KG'), leerCantidad('2,5', null), leerCantidad('3', null), leerCantidad('0', null)]).toEqual([2.5, null, 3, null])
  })
})

describe('reportes', () => {
  const r = { desde: '2026-12-27', hasta: '2026-12-29', ventas: 2, total: 5000, devuelto: 0, promedio: 2500, ganancia: 1500, sinCosto: 800, merma: 300, dias: [{ dia: '2026-12-29', ventas: 2, total: 5000 }], medios: [{ metodo: 'CASH' as const, monto: 5000 }], vendedores: [], categorias: [], productos: [{ id: 'a', nombre: 'Yerba', detalle: null, categoria: null, unidad: null, cantidad: 2, total: 5000, ganancia: 1500 }] }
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
    for (const t of ['$1.500', 'no cuenta $800', 'Merma, al costo', 'Yerba']) expect(h, t).toContain(t)
    expect(dibujar(<VistaReporte r={{ ...r, ganancia: null }} />)).toContain('cargá el costo')
    expect(dibujar(<VistaReporte r={{ ...r, ventas: 0, merma: 0 }} />)).toContain('Sin ventas en esas fechas')
  })
})

describe('la factura de una venta', () => {
  const vista = (datos: object, otro: { anulada?: boolean; gestiona?: boolean } = {}) => dibujar(<VistaFactura id="v" anulada={false} gestiona trabajando={false} error={null} hacer={async () => {}} pdf={nada} datos={{ activa: true, habilitada: true, total: 3000, comprobantes: [], ...datos } as never} {...otro} />)
  const emitida = { id: 'f', tipo: 'FACTURA_C', esNotaDeCredito: false, anulada: false, estado: 'AUTORIZADA', numero: '0002-00000001', cae: '75', total: 3000, fecha: '2026-12-29', dePrueba: false, mensaje: null }
  it('se ofrece solo si se puede', () => {
    expect(vista({})).toContain('Facturar')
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
    expect(dibujar(<Configuracion />, b)).toContain('Sumar caja')
  })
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
  it('configuración: los 13 rubros y todas las funciones, también las de otro rubro', () => {
    const h = dibujar(<Configuracion />)
    for (const t of ['Verdulería', 'Ferretería', 'En lista', 'Fiado', 'Desposte', 'Vencimientos', 'Promociones', 'Suscripción']) expect(h, t).toContain(t)
    expect(h).not.toContain('En camino')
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
