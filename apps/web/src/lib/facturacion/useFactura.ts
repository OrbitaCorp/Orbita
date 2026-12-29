// La factura de una venta (un pedido, un turno o una de la caja): traerla, emitirla, reintentar y anular. Sin nada visual: lo dibujan
// FacturaPedido (Tienda) y FacturaTurno (Turnos), cada una con las piezas de su panel.
import { useCallback, useEffect, useState } from 'react'
import { ApiError, type ArcaApi, type ArcaComprobante, type ArcaDeVenta, type ArcaReceptorInput } from '@/lib/api'

export type FacturaActiva = Extract<ArcaDeVenta, { activa: true }>
export type Comprador = 'final' | 'dni' | 'cuit'
export type CondicionIva = 1 | 4 | 5 | 6

export const mensajeDe = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal. Probá de nuevo.')
export const nombreDe = (c: ArcaComprobante) => `${c.esNotaDeCredito ? 'Nota de crédito' : 'Factura'} ${c.letra}`

export const COMPRADORES: { id: Comprador; label: string }[] = [
  { id: 'final', label: 'Consumidor final, sin identificar' },
  { id: 'dni', label: 'Consumidor final con DNI' },
  { id: 'cuit', label: 'Con CUIT' },
]
export const CONDICIONES: { id: CondicionIva; label: string }[] = [
  { id: 5, label: 'Consumidor final' },
  { id: 6, label: 'Monotributo' },
  { id: 1, label: 'Responsable inscripto' },
  { id: 4, label: 'Exento' },
]

/** Qué mostrar de lo emitido: la factura vigente, lo que quedó a medias, lo viejo y el último rechazo. */
export function leerComprobantes(todos: ArcaComprobante[]) {
  const factura = todos.find((c) => !c.asociadoId && c.estado !== 'RECHAZADA' && !c.anulada)
  const notaPendiente = todos.find((c) => c.asociadoId && c.estado === 'PENDIENTE')
  return {
    factura,
    notaPendiente,
    pendientes: [factura?.estado === 'PENDIENTE' ? factura : undefined, notaPendiente].filter((c): c is ArcaComprobante => !!c),
    historial: todos.filter((c) => c.estado === 'AUTORIZADA' && c.id !== factura?.id),
    rechazo: !factura && todos[0]?.estado === 'RECHAZADA' ? todos[0].mensaje : null,
  }
}

/** A nombre de quién sale: el formulario, sin cómo se ve. */
export function useReceptor(datos: FacturaActiva) {
  // Desde el tope de ARCA hay que identificar a quien compra.
  const obligatorio = datos.total >= datos.topeConsumidorFinal
  const [comprador, setComprador] = useState<Comprador>(obligatorio ? 'dni' : 'final')
  const [nombre, setNombre] = useState(datos.nombreSugerido)
  const [doc, setDoc] = useState('')
  const [condicion, setCondicion] = useState<CondicionIva>(5)
  return {
    comprador, setComprador, nombre, setNombre, doc, setDoc, condicion, setCondicion,
    compradores: obligatorio ? COMPRADORES.filter((c) => c.id !== 'final') : COMPRADORES,
    listo: comprador === 'final' || (!!doc.trim() && !!nombre.trim()),
    receptor: (): ArcaReceptorInput =>
      comprador === 'final' ? {} : { docTipo: comprador === 'dni' ? 96 : 80, docNro: doc, nombre, condicion: comprador === 'cuit' ? condicion : 5 },
  }
}

export function useFactura(api: ArcaApi, ventaId: string, vuelta: unknown = 0) {
  const [datos, setDatos] = useState<ArcaDeVenta | null>(null)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => api.de(ventaId).then(setDatos).catch(() => setDatos(null)), [api, ventaId])
  useEffect(() => { void cargar() }, [cargar, vuelta])

  /** Emitir, reintentar o anular: al terminar (bien o mal) se vuelve a leer lo que quedó. */
  async function hacer(accion: () => Promise<unknown>) {
    setTrabajando(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      await cargar()
      setTrabajando(false)
    }
  }
  const pdf = (c: ArcaComprobante): void => void api.descargarPdf(c).catch((e) => setError(mensajeDe(e)))

  return { datos: datos?.activa ? datos : null, trabajando, error, hacer, pdf }
}
