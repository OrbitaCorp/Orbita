// El negocio que se está mirando en la demo: el modo que viaja en ?tipo= y,
// encima del negocio de ejemplo de ese modo, lo que el dueño cambió y las
// reservas que se hicieron. Lo usan el sitio, la reserva, "Mis reservas" y el
// panel: es la única puerta a los datos.
import { useMemo } from 'react'
import { clientesDelDemo, negocioDe, registrosDelDemo, reservasDelDemo, useDemoAlquiler, useHidratado } from '../datos/negocio'
import { HOY } from '../datos'
import { conContratos } from '../datos/contratos'
import { useTipoDemo } from './BarraDemo'

export function useNegocio() {
  const [tipo, setTipo] = useTipoDemo()
  const almacen = useDemoAlquiler()
  // Para las keys de lo que siembra su estado con el negocio: ver useHidratado.
  const hidratado = useHidratado()
  // Con lo alquilado por mes ya puesto en el calendario: así el sitio tampoco lo ofrece.
  const negocio = useMemo(() => conContratos(negocioDe(almacen.demo, tipo), registrosDelDemo(almacen.demo, tipo), HOY), [almacen.demo, tipo])
  const reservas = useMemo(() => reservasDelDemo(almacen.demo, tipo), [almacen.demo, tipo])
  const clientes = useMemo(() => clientesDelDemo(almacen.demo), [almacen.demo])
  const registros = useMemo(() => registrosDelDemo(almacen.demo, tipo), [almacen.demo, tipo])
  return { tipo, setTipo, negocio, registros, reservas, clientes, hidratado, ...almacen }
}
