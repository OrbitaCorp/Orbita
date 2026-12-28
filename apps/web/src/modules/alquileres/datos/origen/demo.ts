// El origen de la demo: los negocios de ejemplo con lo que el dueño cambió en
// el navegador (datos/negocio.ts). Es lo que el panel usaba antes de tener
// origen, tal cual: /alquileres-demo no cambia.
import { clientesDelDemo, negocioDe, reservasDelDemo, type DemoAlquiler } from '../negocio'
import { HOY, pagadoDe, type TipoAlquiler } from '../index'
import { armarSerie } from '../series'
import { useNegocio } from '../../demo/useNegocio'
import type { DatosPanelAlquiler, OrigenAlquileres } from './index'

/** Lo que la demo muestra de un modo, con lo guardado en el navegador encima. */
export function datosDemo(demo: DemoAlquiler, tipo: TipoAlquiler): Pick<DatosPanelAlquiler, 'tipo' | 'negocio' | 'reservas' | 'clientes'> {
  return { tipo, negocio: negocioDe(demo, tipo), reservas: reservasDelDemo(demo, tipo), clientes: clientesDelDemo(demo) }
}

const nada = () => {}

export const origenDemo: OrigenAlquileres = {
  tipo: 'demo',
  useDatos() {
    const n = useNegocio()
    return {
      tipo: n.tipo,
      negocio: n.negocio,
      reservas: n.reservas,
      clientes: n.clientes,
      registros: n.registros,
      modulos: {
        crear: r => { n.crearRegistro(n.tipo, r) },
        cambiar: (r, c) => n.cambiarRegistro(n.tipo, r.id, c),
        borrar: r => n.borrarRegistro(n.tipo, r.id),
        crearSerie: s => {
          const id = `s${Date.now().toString(36)}`
          const cliente = n.clientes.find(c => c.nombre === s.clienteNombre) ?? { id: `k${id}`, nombre: s.clienteNombre, telefono: s.telefono }
          const a = armarSerie(n.negocio, n.reservas, s, cliente.id, HOY, id)
          if (!a.reservas.length) throw new Error('Ese horario no está libre en ninguna de las próximas semanas.')
          for (const r of a.reservas) n.reservar(n.tipo, r, cliente)
          const { recursoId, ...datos } = s
          n.crearRegistro(n.tipo, { tipo: 'serie', recursoId, datos: { ...datos, turnos: a.turnos } })
        },
        terminarSerie: r => {
          for (const t of r.datos.turnos) {
            const x = t.reservaId ? n.reservas.find(y => y.id === t.reservaId) : undefined
            if (x && x.estado !== 'cancelada' && x.estado !== 'completada' && (x.fecha ?? '') > HOY && pagadoDe(x) === 0) n.cambiarReserva(x.id, { estado: 'cancelada' })
          }
          n.cambiarRegistro(n.tipo, r.id, { estado: 'terminada', datos: { ...r.datos, hasta: HOY } })
        },
      },
      listo: n.hidratado,
      error: null,
      reintentar: nada,
      demo: n.demo,
      soloLectura: false,
      configurar: n.configurar,
      reservar: n.reservar,
      cambiarReserva: n.cambiarReserva,
      agregarBloqueo: n.agregarBloqueo,
      quitarBloqueo: n.quitarBloqueo,
      agregarCalendario: n.agregarCalendario,
      quitarCalendario: n.quitarCalendario,
      sincronizarCalendario: n.sincronizarCalendario,
    }
  },
}
