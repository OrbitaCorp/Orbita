import type { Base, Caja, Documento, Metodo, Operacion, PorMedio } from './tipos'
import { alGramo, salidaDeStock } from './medida'
import { sumar } from './plata'
import { totalVendido } from './ticket'

// Lo que se ve en la caja es lo último que mandó la API más lo que se hizo acá y todavía no llegó. Esta función suma una
// operación: se usa para mostrar lo pendiente y, cuando la API la confirma, para dejarla sumada hasta el próximo refresco.

const conMedio = (lista: PorMedio[], metodo: Metodo, monto: number): PorMedio[] =>
  lista.some(x => x.metodo === metodo) ? lista.map(x => (x.metodo === metodo ? { ...x, monto: sumar(x.monto, monto) } : x)) : [...lista, { metodo, monto }]

const cajaNueva = (id: string, fecha: string, montoInicial: number, quien: string | null, puesto: string): Caja => ({
  id, puesto, abiertaEn: fecha, abiertaPor: quien, cerradaEn: null, cerradaPor: null, montoInicial, contado: null, diferencia: null, nota: null,
  ventas: { cantidad: 0, total: 0, fiado: 0, anuladas: 0 }, porMedio: [], efectivoVentas: 0, efectivoFiado: 0, efectivoSenas: 0, devueltoEfectivo: 0, ingresos: 0, retiros: 0, esperado: montoInicial, movimientos: [],
})

const conSaldo = (b: Base, clienteId: string, monto: number, fecha: string): Base['clientes'] =>
  b.clientes.map(c => (c.id === clienteId ? { ...c, saldo: sumar(c.saldo, monto), ultimo: fecha } : c))

export function aplicar(b: Base, op: Operacion, quien: string | null = null): Base {
  const caja = b.caja
  switch (op.tipo) {
    case 'cliente':
      if (b.clientes.some(c => c.id === op.id)) return b
      return { ...b, clientes: [...b.clientes, { id: op.id, nombre: op.nombre, telefono: op.telefono, limite: null, saldo: 0, ultimo: null }].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')) }
    case 'abrir_caja':
      return caja ? b : { ...b, caja: cajaNueva(op.id, op.fecha, op.montoInicial, quien, op.puesto ?? '') }
    case 'cerrar_caja':
      return caja?.id === op.cajaId ? { ...b, caja: null } : b
    case 'movimiento': {
      if (!caja) return b
      const entra = op.clase === 'INGRESO'
      return {
        ...b,
        caja: {
          ...caja,
          ingresos: entra ? sumar(caja.ingresos, op.monto) : caja.ingresos,
          retiros: entra ? caja.retiros : sumar(caja.retiros, op.monto),
          esperado: sumar(caja.esperado, entra ? op.monto : -op.monto),
          movimientos: [{ id: op.id, clase: op.clase, monto: op.monto, concepto: op.concepto, fecha: op.fecha, quien }, ...caja.movimientos],
        },
      }
    }
    case 'cobro_fiado': {
      const efectivo = op.metodo === 'CASH' ? op.monto : 0
      return {
        ...b,
        clientes: conSaldo(b, op.clienteId, -op.monto, op.fecha),
        caja: caja && { ...caja, porMedio: conMedio(caja.porMedio, op.metodo, op.monto), efectivoFiado: sumar(caja.efectivoFiado, efectivo), esperado: sumar(caja.esperado, efectivo) },
      }
    }
    case 'venta': {
      const total = totalVendido(op)
      const unidad = new Map(b.productos.map(p => [p.id, p.unidad]))
      const salen = new Map<string, number>()
      for (const d of op.devueltos ?? []) if (d.varianteId) salen.set(d.varianteId, (salen.get(d.varianteId) ?? 0) - d.cantidad)
      for (const r of op.renglones) if (r.varianteId) salen.set(r.varianteId, (salen.get(r.varianteId) ?? 0) + salidaDeStock(r, unidad.get(r.varianteId)))
      const efectivo = sumar(...op.pagos.filter(p => p.metodo === 'CASH').map(p => p.monto))
      return {
        ...b,
        documentos: b.documentos?.filter(d => d.id !== op.documentoId),
        cupones: op.cupon ? b.cupones?.map(c => (c.id === op.cupon!.id ? { ...c, usos: c.usos + 1 } : c)) : b.cupones,
        productos: b.productos.map(p => (p.stock !== null && salen.has(p.id) ? { ...p, stock: alGramo(p.stock - salen.get(p.id)!) } : p)),
        clientes: op.fiado > 0 && op.clienteId ? conSaldo(b, op.clienteId, op.fiado, op.fecha) : b.clientes,
        caja: caja && {
          ...caja,
          ventas: { ...caja.ventas, cantidad: caja.ventas.cantidad + 1, total: sumar(caja.ventas.total, total), fiado: sumar(caja.ventas.fiado, op.fiado) },
          porMedio: op.pagos.reduce((l, p) => conMedio(l, p.metodo, p.monto), caja.porMedio),
          efectivoVentas: sumar(caja.efectivoVentas, efectivo), esperado: sumar(caja.esperado, efectivo),
        },
      }
    }
    case 'documento': {
      if (b.documentos?.some(d => d.id === op.id)) return b
      const { id, clase, clienteId, nombre, telefono, nota, renglones, descuento, total, sena, entrega, vence, fecha } = op
      const d: Documento = { id, clase, estado: 'PENDIENTE', clienteId, nombre, telefono, nota, renglones, descuento, total, sena, entrega, vence, fecha, quien, venta: null }
      const efectivo = sena?.metodo === 'CASH' ? sena.monto : 0
      return {
        ...b,
        documentos: [d, ...(b.documentos ?? [])],
        caja: caja && sena ? { ...caja, porMedio: conMedio(caja.porMedio, sena.metodo, sena.monto), efectivoSenas: sumar(caja.efectivoSenas ?? 0, efectivo), esperado: sumar(caja.esperado, efectivo) } : caja,
      }
    }
    case 'cancelar_documento':
      return { ...b, documentos: b.documentos?.filter(d => d.id !== op.documentoId) }
  }
}
