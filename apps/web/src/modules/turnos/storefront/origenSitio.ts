// El sitio de un negocio real de Turnos sobre la API pública de reservas
// (/storefront/:slug/reservas, sin sesión). Semana 4 del plan de Turnos.
//
// Qué trae y de dónde:
//   servicios   los que el negocio ofrece online, con su duración y su precio
//   agendas     las del modo del rubro (profesionales o espacios)
//   horario     el del negocio (la config pública); la seña y la política, también de ahí
//   días        cuántos lugares hay cada día (disponibilidad/rango), por agenda
//   horarios    los libres de un día (disponibilidad), pedidos cuando se mira ese día
//   reservar    retener el horario y confirmarlo con los datos de la persona, con una
//               clave por intento: repetir el pedido devuelve la misma reserva
//
// Con "Cualquiera" se pregunta a todas las agendas y gana la primera libre.
// La demo (/turnos-demo) no usa nada de esto: arma todo con los datos de ejemplo.
import { createContext, createElement, useContext, type ReactNode } from 'react'
import { plantillaDeDatos } from '@/modules/turnos/datos/origen/negocioApi'
import { sitio } from '@/lib/reservasApi/cliente'
import { sumarDias as sumarIso, type ISO } from '@/lib/reservas/fechas'
import type { Recurso, RubroTurnos } from '@/modules/turnos/datos'
import type { PoliticaReserva } from '@/modules/turnos/datos/negocio'
import type { Semana } from '@/modules/turnos/horario'
import { ahoraArgentina, recursoDeApi, semanaDeHorario, tipoDeAgenda } from '@/modules/turnos/datos/origen/mapear'
import { leerDatos } from '@/modules/turnos/datos/origen/datosConfig'
import { leerCatalogoPublico, type Catalogo } from '@/modules/turnos/datos/catalogo'
import type { MiMembresia, PlanPublico } from '@/lib/reservasApi/turnos'

/** Un horario de un día: libre si alguna agenda pedida lo tiene, con la primera que lo tiene. */
export interface HorarioLibre { m: number; libre: boolean; recursoId: string | null
  /** Ocupado, en un negocio con lista de espera: la agenda en la que se puede esperar ese horario. */
  espera?: string
}

export interface ReservaHecha { codigo: string; token: string; estado: 'RETENIDA' | 'PENDIENTE' | 'CONFIRMADA' | string; precio: number; sena: number
  /** Quién (o qué espacio) le tocó: con "Cualquiera" se sabe recién acá. */
  recursoId?: string
  /** Si su membresía lo incluyó o le hizo un descuento, y cómo le quedó. */
  conMembresia?: { incluido: boolean; descuento: number; precioLista: number } | null
  membresia?: MiMembresia | null
}

/** Las membresías por mes que el negocio ofrece en su sitio, con los nombres para contarlas. */
export interface MembresiasDelSitio { planes: PlanPublico[]; servicios: { id: string; nombre: string }[]; recursos: { id: string; nombre: string }[] }

export interface SitioApi {
  slug: string
  /** El rubro con los servicios y la seña del negocio en lugar de los de ejemplo. */
  rubro: RubroTurnos
  /** El id de cada servicio de `rubro.servicios`, en el mismo orden. */
  servicioIds: string[]
  recursos: Recurso[]
  semana: Semana
  hoy: ISO
  minutos: number
  /** Qué agendas hacen cada servicio, en el mismo orden que `servicioIds`. */
  hacen: string[][]
  /** Si se elige con quién, y si se puede dejar en "Cualquiera". Lo define el dueño en Reglas; solo donde atienden personas. */
  elige: { recurso: boolean; cualquiera: boolean }
  /** Hasta cuántos días para adelante se reserva, contando hoy. */
  maxDias: number
  /** Si un horario ocupado se puede esperar. */
  listaDeEspera: boolean
  /** La política de la config: plazo para cancelar y, si el negocio la puso, tolerancia y seña fuera de plazo. */
  politica: Partial<PoliticaReserva> & { cancelaHasta: number }
  /** Si la seña se devuelve al cancelar a tiempo (config del motor). */
  senaSeDevuelve: boolean
  /** Si la seña se paga online con Mercado Pago (el negocio lo pidió y tiene MP conectado). */
  senaOnline: boolean
  /** El catálogo online (Avanzado), de `publico` de la config. Lo dibuja CatalogoSitio.tsx. */
  catalogo: Catalogo
  /** Las membresías que ofrece (Avanzado), o null. Las dibuja MembresiasSitio.tsx. */
  membresias: MembresiasDelSitio | null
  /** Cuántos lugares hay cada día, desde `desde`, sumando las agendas pedidas. */
  rango(recursoIds: string[], servicioId: string, desde: ISO, dias: number, tambien?: string[]): Promise<Map<ISO, { libres: number; cerrado: boolean }>>
  horarios(recursoIds: string[], servicioId: string, fecha: ISO, tambien?: string[]): Promise<HorarioLibre[]>
  /** Se anota para un horario ocupado: si se libera, el turno es suyo y le llega un correo. */
  esperar(p: { recursoId: string; servicioId: string; fecha: ISO; inicio: number; nombre: string; email: string; telefono?: string }): Promise<{ yaEstaba: boolean; posicion: number | null }>
  reservar(p: { recursoId: string; servicioId: string; tambien?: string[]; fecha: ISO; inicio: number; clave: string; nombre: string; telefono?: string; email?: string; notas?: string }): Promise<ReservaHecha>
}

/** Tope de días que se piden: el mismo que acepta la API por vez. */
export const MAX_DIAS = 90

const conMas = (tambien?: string[]) => (tambien?.length ? { tambien: tambien.join(',') } : {})

export async function cargarSitio(slug: string, rubro: RubroTurnos): Promise<SitioApi> {
  const api = sitio(slug)
  const [config, servicios, recursos] = await Promise.all([api.config('TURNOS'), api.servicios('TURNOS'), api.recursos('TURNOS')])
  const semana = semanaDeHorario(config.horario)
  const { hoy, minutos } = ahoraArgentina()
  const activos = servicios.filter(s => s.activo !== false && s.reservableOnline !== false).sort((a, b) => a.orden - b.orden)
  const tipo = tipoDeAgenda(rubro)
  const agendas = recursos.filter(r => r.tipo === tipo).sort((a, b) => a.orden - b.orden).map((r, i) => recursoDeApi(r, rubro, semana, i))
  const publico = leerDatos({ publico: (config as { publico?: unknown }).publico }).publico
  // La plantilla y el diseño que el dueño guardó en Apariencia (sin ellos, los de fábrica del rubro).
  const vestido = plantillaDeDatos((config as { publico?: Record<string, unknown> | null }).publico)

  return {
    slug, semana, hoy, minutos, recursos: agendas,
    rubro: {
      ...rubro, sena: config.senaPorcentaje, senaFija: config.senaMonto ?? 0,
      ...(vestido.plantilla ? { apariencia: { rubro: rubro.key, ...vestido.plantilla } } : {}),
      ...(vestido.simple ? { simple: vestido.simple } : {}),
      servicios: activos.map(s => ({ nombre: s.nombre, duracion: s.duracionMinutos, precio: s.precio })) },
    servicioIds: activos.map(s => s.id),
    hacen: activos.map(s => agendas.map(a => a.id).filter(id => !s.recursoIds?.length || s.recursoIds.includes(id))),
    elige: { recurso: rubro.modo === 'profesional' && (publico.elegirRecurso ?? true), cualquiera: publico.cualquiera ?? true },
    maxDias: Math.min(MAX_DIAS, Math.max(1, (config.anticipacionMaximaDias ?? 30) + 1)),
    listaDeEspera: config.listaDeEspera ?? false,
    senaSeDevuelve: config.senaReembolsable,
    senaOnline: config.senaOnline ?? false,
    catalogo: leerCatalogoPublico((config as { publico?: unknown }).publico),
    membresias: config.membresias?.length ? { planes: config.membresias, servicios: servicios.map(s => ({ id: s.id, nombre: s.nombre })), recursos: recursos.map(r => ({ id: r.id, nombre: r.nombre })) } : null,
    politica: {
      cancelaHasta: config.cancelacionHastaHoras,
      ...(publico.tolerancia !== undefined ? { tolerancia: publico.tolerancia } : {}),
      ...(publico.senaFueraDePlazo ? { senaFueraDePlazo: publico.senaFueraDePlazo } : {}),
    },
    async rango(recursoIds, servicioId, desde, dias, tambien) {
      const hasta = sumarIso(desde, dias - 1)
      const porAgenda = await Promise.all(recursoIds.map(recursoId => api.disponibilidadRango({ modulo: 'TURNOS', recursoId, servicioId, desde, hasta, ...conMas(tambien) })))
      const out = new Map<ISO, { libres: number; cerrado: boolean }>()
      for (const r of porAgenda) for (const d of r.dias) {
        const antes = out.get(d.fecha)
        out.set(d.fecha, { libres: (antes?.libres ?? 0) + d.libres, cerrado: (antes?.cerrado ?? true) && d.cerrado })
      }
      return out
    },
    async horarios(recursoIds, servicioId, fecha, tambien) {
      const porAgenda = await Promise.all(recursoIds.map(recursoId => api.disponibilidad({ modulo: 'TURNOS', recursoId, servicioId, fecha, ...conMas(tambien) })))
      const out = new Map<number, HorarioLibre>()
      for (const d of porAgenda) for (const f of d.franjas) {
        const antes = out.get(f.inicioMinutos)
        if (!antes) out.set(f.inicioMinutos, { m: f.inicioMinutos, libre: f.libres > 0, recursoId: f.libres > 0 ? d.recursoId : null, ...(f.libres > 0 || !config.listaDeEspera || tambien?.length ? {} : { espera: d.recursoId }) })
        else if (!antes.libre && f.libres > 0) out.set(f.inicioMinutos, { m: f.inicioMinutos, libre: true, recursoId: d.recursoId })
      }
      return [...out.values()].sort((a, b) => a.m - b.m)
    },
    async esperar(p) {
      const r = await api.anotarseEnEspera({ modulo: 'TURNOS', recursoId: p.recursoId, servicioId: p.servicioId, fecha: p.fecha, inicioMinutos: p.inicio, cliente: { nombre: p.nombre, email: p.email, ...(p.telefono ? { telefono: p.telefono } : {}) } })
      return { yaEstaba: r.yaEstaba, posicion: r.posicion }
    },
    async reservar(p) {
      const retenida = await api.retener({ modulo: 'TURNOS', recursoId: p.recursoId, servicioId: p.servicioId, ...(p.tambien?.length ? { tambien: p.tambien } : {}), fecha: p.fecha, inicioMinutos: p.inicio, clave: p.clave })
      const cliente = { nombre: p.nombre, ...(p.telefono ? { telefono: p.telefono } : {}), ...(p.email ? { email: p.email } : {}) }
      // Si ya estaba confirmada (el mismo intento repetido), la retención devuelve la reserva tal cual.
      const r = retenida.estado === 'RETENIDA' ? await api.confirmar(retenida.token, { cliente, ...(p.notas ? { notas: p.notas } : {}) }) : retenida
      const hecha: ReservaHecha = { codigo: r.codigo, token: r.token ?? retenida.token, estado: r.estado, precio: r.precio, sena: r.sena, recursoId: r.recursoId }
      // Salió menos que en la lista: puede ser su membresía, y conviene decírselo. Si esto falla, el turno ya está.
      if (r.precio < [p.servicioId, ...(p.tambien ?? [])].reduce((n, id) => n + (activos.find(s => s.id === id)?.precio ?? 0), 0)) {
        const mia = await api.miReserva(hecha.token).catch(() => null)
        if (mia?.conMembresia) return { ...hecha, conMembresia: mia.conMembresia, membresia: mia.membresia }
      }
      return hecha
    },
  }
}

const Contexto = createContext<string | null>(null)

/** El sitio de un negocio real monta la reserva adentro de este proveedor con su subdominio. */
export function SitioApiProvider({ slug, children }: { slug: string; children: ReactNode }) {
  return createElement(Contexto.Provider, { value: slug }, children)
}

export const useSlugSitio = () => useContext(Contexto)
