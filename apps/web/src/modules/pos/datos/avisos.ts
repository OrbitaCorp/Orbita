import type { Modulo } from './subrubros'

// Los avisos que manda el punto de venta. Las claves y a quién le llega cada uno son de la API
// (apps/api/src/pos/dominio/avisos.ts); un test compara las dos listas.

export type Aviso = 'caja' | 'cobros' | 'anulaciones' | 'encargos' | 'vencimientos' | 'reponer' | 'fiado' | 'proveedores'
/** El reporte de los lunes: va por WhatsApp al teléfono del negocio, no a cada persona. */
export const AVISO_SEMANA = 'semana'

/** `con`: la función que tiene que estar prendida para que haya algo que avisar. */
export const AVISOS: { id: Aviso; titulo: string; ayuda: string; con?: Modulo }[] = [
  { id: 'caja', titulo: 'Cajas sin cerrar', ayuda: 'Y al momento, si una cierra con diferencia de $500 o más.' },
  { id: 'cobros', titulo: 'Cobros para revisar', ayuda: 'Un pago que entró y quedó sin venta.' },
  { id: 'anulaciones', titulo: 'Ventas anuladas y devoluciones', ayuda: 'Las del día anterior, si las hizo otra persona.' },
  { id: 'encargos', titulo: 'Encargos para hoy', ayuda: 'Quién lo retira, a qué hora y cuánto falta cobrar.', con: 'encargos' },
  { id: 'vencimientos', titulo: 'Productos por vencer', ayuda: 'A los 15 días, a los 3 y el mismo día.', con: 'venc' },
  { id: 'reponer', titulo: 'Productos para reponer', ayuda: 'Los que bajaron de su mínimo el día anterior.' },
  { id: 'fiado', titulo: 'Fiado para mirar', ayuda: 'Los lunes: quién pasó su límite o hace un mes que no paga.', con: 'fiado' },
  { id: 'proveedores', titulo: 'Deudas con proveedores', ayuda: 'Los lunes, cuánto le debés a cada uno.', con: 'prov' },
]
