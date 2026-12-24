// El origen de la demo (/turnos-demo): los mismos datos de ejemplo que el panel
// usaba directo, ahora detrás de una función por sección. Nada viaja a la red:
// todo sale de datos/ y del navegador. La espera que se ve en la demo la pone
// el panel (useCargaSimulada), no este origen.
import { clientesDe, recursosDe, semanaDe, type Cliente, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import { turnosDelDia, type ServicioBase } from '@/modules/turnos/datos/agenda'
import { personasDe, rolesDe, type Persona, type Rol } from '@/modules/turnos/datos/equipo'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { subdominioDe } from '@/modules/turnos/admin/configuracion/datos'
import { sumarDias } from '@/lib/reservas/fechas'
import { hoyISO } from '@/modules/turnos/datos/equipo'
import type { Movimiento } from '@/modules/turnos/datos/movimientos'
import type { DatosPanel, FuenteAgenda, OrigenTurnos } from './index'

/** Catálogo: las agendas del rubro, con el rol de cada persona debajo de su nombre, y sus servicios. */
export function catalogoDemo(rubro: RubroTurnos): { recursos: Recurso[]; servicios: ServicioBase[] } {
  const base = recursosDe(rubro)
  const servicios = rubro.servicios.map((s, i) => ({ ...s, id: `s${i + 1}`, online: i !== 3 }))
  if (rubro.modo !== 'profesional') return { recursos: base, servicios }
  // Cada agenda es de una persona: debajo del nombre va su rol (Aprendiz, Colorista…).
  const equipo = personasDe(rubro, base, '')
  const deFabrica = rolesDe(rubro)
  const recursos = base.map(r => {
    const rol = deFabrica.find(x => x.id === equipo.find(p => p.recursoId === r.id)?.rolId)
    return rol && !rol.fijo ? { ...r, rol: rol.nombre } : r
  })
  return { recursos, servicios }
}

/** Clientes (o pacientes, con su obra social) de ejemplo. */
export const clientesDemo = (rubro: RubroTurnos): Cliente[] => clientesDe(rubro)

/** Equipo: las personas de ejemplo, con mails del dominio del negocio, y los roles de fábrica del rubro. */
export function equipoDemo(rubro: RubroTurnos): { personas: Persona[]; roles: Rol[] } {
  return { personas: personasDe(rubro, recursosDe(rubro), `${subdominioDe(temaDe(rubro).nombre)}.com.ar`), roles: rolesDe(rubro) }
}

/** Agenda: los turnos de ejemplo se arman para cada día con las agendas como están en ese momento. */
export const agendaDemo = (rubro: RubroTurnos): FuenteAgenda => ({
  semana: r => semanaDe(r),
  delDia: (dia, recursos, semana) => turnosDelDia(rubro, recursos, semana, dia),
})

/** Los gastos y adelantos de ejemplo: del negocio, un adelanto a la segunda persona y gastos propios de ella. */
export function movimientosDemo(): Movimiento[] {
  const m = (id: string, tipo: Movimiento['tipo'], dia: number, concepto: string, monto: number, personaId: string | null = null): Movimiento =>
    ({ id, tipo, personaId, fecha: sumarDias(hoyISO(), dia), concepto, monto })
  return [
    m('mov1', 'GASTO_NEGOCIO', -1, 'Insumos', 38000), m('mov2', 'GASTO_NEGOCIO', -3, 'Luz', 46500), m('mov3', 'GASTO_NEGOCIO', -16, 'Alquiler', 380000),
    m('mov4', 'ADELANTO', -2, 'Adelanto', 15000, 'p2'), m('mov5', 'GASTO_PROPIO', -2, 'Transporte', 4800, 'p2'), m('mov6', 'GASTO_PROPIO', -9, 'Herramientas', 32000, 'p2'),
  ]
}
let enMemoria: Movimiento[] | null = null

export const origenDemo: OrigenTurnos = {
  movimientos: {
    listar: async () => (enMemoria ??= movimientosDemo()),
    crear: async m => { const nuevo = { ...m, id: crypto.randomUUID() }; enMemoria = [...(enMemoria ?? movimientosDemo()), nuevo]; return nuevo },
    borrar: async id => { enMemoria = (enMemoria ?? movimientosDemo()).filter(x => x.id !== id) },
  },
  tipo: 'demo',
  cargar: async (rubro): Promise<DatosPanel> => ({
    ...catalogoDemo(rubro),
    clientes: clientesDemo(rubro),
    ...equipoDemo(rubro),
    agenda: agendaDemo(rubro),
  }),
  // En la demo lo que se guarda vive en el estado del panel: el servicio queda como vino.
  // Los pausados, además, van al navegador para que el sitio deje de ofrecerlos (lo hace el panel).
  servicios: {
    crear: async s => s,
    editar: async s => s,
    borrar: async () => {},
  },
  agendas: {
    crear: async r => r,
    editar: async r => r,
    borrar: async () => {},
  },
}
