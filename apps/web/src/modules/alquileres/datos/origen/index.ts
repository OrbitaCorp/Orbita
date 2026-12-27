// De dónde saca sus datos el panel de Alquileres: la demo (datos de ejemplo y
// lo guardado en el navegador, /alquileres-demo) o la API de reservas
// (apps/api/src/reservas, por lib/reservasApi). Tarea del 06/11 del plan de
// Alquileres (super admin → Módulos): "un origen por sección, sin tocar las
// pantallas". Mismo patrón que Turnos (modules/turnos/datos/origen), sin
// importarlo: los módulos no se importan entre sí.
//
// Las pantallas no cambian: siguen recibiendo por props el negocio, las
// reservas y los clientes. Lo que cambia es de dónde los saca Panel.tsx: en
// lugar de useNegocio() (la demo), le pide al origen del contexto su
// useDatos(). El origen por defecto es la demo, así /alquileres-demo queda
// igual; el panel de un negocio real monta
// <OrigenAlquileresProvider origen={origenApi}>.
//
// Las escrituras tienen la misma forma que las del almacén de la demo
// (datos/negocio.ts). En la demo escriben en el navegador; en la API todavía
// no escriben (`soloLectura`): se conectan sección por sección en las semanas
// 2 a 4 del plan. El mapa completo, con lo que el backend no cubre, está en
// docs/superpowers/specs/2026-11-18-alquileres-sobre-el-backend-design.md.
import { createContext, createElement, useContext, type ReactElement, type ReactNode } from 'react'
import type { Bloqueo, Cliente, NegocioAlquiler, Reserva, TipoAlquiler } from '../index'
import type { Visita } from '../fidelidad'
import type { DemoAlquiler, useDemoAlquiler } from '../negocio'
import type { CambioRegistro, NuevaSerie, NuevoRegistro, Registro } from '../registros'
import { origenDemo } from './demo'
import type { ImportadoApi, ResumenDeGanancias, UnionDeAviso, VistaPreviaApi } from './alquileresApi'

/**
 * Las ganancias de Airbnb de un alojamiento real: importar el archivo que el
 * dueño descarga, en dos pasos (ver y guardar), y borrar lo importado. Las
 * estadías ya importadas vienen en `negocio.ingresosExternos`.
 */
export interface Ganancias {
  /** De todo lo importado: cuántas estadías, cuándo fue la última vez y hasta qué fecha llegan. */
  resumen: ResumenDeGanancias
  /** Lee el archivo y cuenta qué trae. No guarda nada. */
  vistaPrevia(texto: string): Promise<VistaPreviaApi>
  /** Guarda, y vuelve a cargar el panel. */
  importar(texto: string, avisos: UnionDeAviso[]): Promise<ImportadoApi>
  /** Borra todo lo importado, y vuelve a cargar el panel. */
  borrar(): Promise<void>
  /** Borra lo importado de un solo aviso de Airbnb y olvida su unión con la propiedad, y vuelve a cargar el panel. */
  borrarAviso(nombre: string): Promise<void>
}

/** Lo que escribe el panel: las mismas firmas que el almacén de la demo. */
export type Escrituras = Pick<ReturnType<typeof useDemoAlquiler>, 'configurar' | 'reservar' | 'cambiarReserva' | 'agregarBloqueo' | 'quitarBloqueo' | 'agregarCalendario' | 'quitarCalendario' | 'sincronizarCalendario'>

/** Lo que escriben los módulos de cada subrubro (datos/registros.ts). */
export interface EscriturasDeModulos {
  crear(r: NuevoRegistro): Promise<void> | void
  cambiar(r: Registro, c: CambioRegistro): Promise<void> | void
  borrar(r: Registro): Promise<void> | void
  /** Crea la serie y una reserva por semana. Las fechas que no se pudieron quedan anotadas en la serie con su motivo. */
  crearSerie(s: NuevaSerie): Promise<void> | void
  /** Termina la serie y cancela las reservas que quedaban por delante y sin pagar. */
  terminarSerie(r: Registro<'serie'>): Promise<void> | void
}

/** Todo lo que el panel necesita, con el estado de la carga. */
export interface DatosPanelAlquiler extends Escrituras {
  tipo: TipoAlquiler
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  /** Lo anotado en los módulos. null: la API todavía no los tiene (el front se publica unos minutos antes) y no se ofrecen. */
  registros: Registro[] | null
  /** Solo con la API y con Fidelidad o Faltas prendido: quién vino y quién faltó desde hace dos años (las reservas del panel llegan a seis meses). */
  historial?: Visita[]
  modulos: EscriturasDeModulos
  /** false mientras llegan los datos (en la demo, antes de leer lo guardado en el navegador). */
  listo: boolean
  /** El mensaje para mostrar si la carga falló. */
  error: string | null
  reintentar: () => void
  /** Solo en la demo: el almacén del navegador (lo usa la campanita para las reservas nuevas). */
  demo?: DemoAlquiler
  /** Sube cada vez que llegan datos nuevos de la API: los formularios se vuelven a montar con lo guardado. La demo no lo usa. */
  version?: number
  /** true si lo que se cambia en el panel todavía no llega a la API. */
  soloLectura: boolean
  /** Solo un alojamiento real (y con una API que ya las tenga): importar las ganancias de Airbnb. La demo no lo trae. */
  ganancias?: Ganancias
  /**
   * Solo con la API: varios bloqueos de una (un día en todas las canchas), con una sola recarga y un solo
   * aviso. En la demo no hacen falta: ahí cada escritura es al instante.
   */
  agregarBloqueos?: (tipo: TipoAlquiler, bs: Bloqueo[]) => Promise<void>
  quitarBloqueos?: (tipo: TipoAlquiler, ids: string[]) => Promise<void>
  /**
   * Solo con la API, en un negocio por hora: cuántas canchas no tienen el turno o los extras del negocio (un
   * guardado que falló por la mitad). Cualquier guardado las termina de reescribir; el panel lo avisa arriba.
   */
  canchasPendientes?: number
}

export interface OrigenAlquileres {
  tipo: 'demo' | 'api'
  /** Un hook: el panel lo llama en cada render, siempre del mismo origen. */
  useDatos(): DatosPanelAlquiler
}

const Contexto = createContext<OrigenAlquileres>(origenDemo)

/** El panel de un negocio real va adentro de este proveedor con `origenApi`. */
export function OrigenAlquileresProvider({ origen, children }: { origen: OrigenAlquileres; children: ReactNode }): ReactElement {
  return createElement(Contexto.Provider, { value: origen }, children)
}

export const useOrigenAlquileres = () => useContext(Contexto)
