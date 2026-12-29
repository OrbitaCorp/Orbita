// De dónde saca sus datos el panel de Turnos: la demo (datos de ejemplo en
// memoria, /turnos-demo) o la API de reservas (apps/api/src/reservas, por
// lib/reservasApi). Tarea del 06/11 del plan de Turnos (super admin → Módulos):
// "un origen por sección, sin tocar las pantallas".
//
// Las pantallas no cambian: siguen recibiendo por props lo que les da
// PanelTurnos. Lo que cambia es de dónde lo saca PanelTurnos: en lugar de
// llamar a los datos de ejemplo, le pide al origen lo de cada sección.
//
//   catálogo  agendas (profesionales o espacios) y servicios   Servicios, Equipo, Espacios
//   clientes  la lista de clientes o pacientes                 Clientes
//   equipo    personas y roles                                 Equipo, Ganancias, "ver como"
//   agenda    la semana del negocio y los turnos de cada día   Resumen, Agenda, Pagos, Mensajes
//
// Cada origen implementa esas cuatro funciones (demo.ts y api.ts) y `cargar`
// las junta. El origen por defecto es la demo, así /turnos-demo sigue igual;
// el panel real de un negocio monta <OrigenTurnosProvider origen={origenApi}>.
//
// Las escrituras se conectan sección por sección (semanas 2 y 3 del plan).
// Servicios ya guarda en el origen (`servicios`, 19/11), y también las agendas
// de Equipo y Espacios (`agendas`): en la demo queda en memoria y en la API va
// a /reservas/servicios y /reservas/recursos. Horarios, feriados y vacaciones
// van a la config y a los bloqueos (`horarios`, solo en la API). Lo demás que
// se edita (dar un turno, los roles, cómo cobra cada uno) sigue en el estado de
// PanelTurnos. Configuración y
// Avanzado leen sus datos adentro de cada pantalla (useRubroDemo,
// useNegocioDemo): se pasan al origen cuando se conectan las reglas y los
// horarios (13/11). El mapa completo, con lo que el backend no cubre, está en
// la entrada "mapa-de-turnos-sobre-el-backend" de Auditoría.
import { createContext, createElement, useCallback, useContext, useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import type { EscrituraApariencia, EscrituraNegocio } from './negocioApi'
import type { EscrituraCuentas } from './cuentasApi'
import type { Cliente, EstadoTurno, Recurso, RubroTurnos } from '@/modules/turnos/datos'
import type { Semana, Tramo } from '@/modules/turnos/horario'
import type { ServicioBase, TurnoAgenda } from '@/modules/turnos/datos/agenda'
import type { PagoEquipo, Persona, Rol } from '@/modules/turnos/datos/equipo'
import type { CobrosPorAgenda, PorAgenda } from '@/modules/turnos/datos/resumen'
import type { Plantillas } from '@/modules/turnos/datos/mensajes'
import type { AvisosGuardados } from '@/modules/turnos/datos/avisos'
import type { DatosDeFicha } from '@/lib/reservasApi/cliente'
import type { CanalRecordatorio, MetodoDePago, ParaVolver, PremioConPuntos, PuntosDeCliente, PuntosDePersona, Tarjeta } from '@/lib/reservasApi/tipos'
import type { MembresiaDeCliente, IngresosMembresias, Membresia, PagarMembresia, PedidoMostrador } from '@/lib/reservasApi/turnos'
import type { AvanzadoGuardado } from '@/modules/turnos/datos/avanzado'
import type { Catalogo } from '@/modules/turnos/datos/catalogo'
import type { FuenteMovimientos } from '@/modules/turnos/datos/movimientos'
import type { PlanDelPanel } from '@/modules/turnos/datos/planes'
import type { Cierre, CierreNuevo, CobroTurno, DiasCerrados, EnEspera, PasoTurno, ReglasApi, Unidos } from './mapear'
import type { ExtrasReglas } from './datosConfig'
import { origenDemo } from './demo'

/**
 * La agenda: la semana del negocio y los turnos de cada día. Es una función y
 * no una lista porque en la demo los turnos se arman con las agendas como
 * están ahora (si se cambia el horario de alguien, sus turnos de ejemplo se
 * acomodan); en la API son las reservas que ya llegaron, por día.
 */
export interface FuenteAgenda {
  /** El horario del negocio. En la demo cambia apenas se guarda otro en Configuración → Horarios. */
  semana(rubro: RubroTurnos): Semana
  /** Los turnos de un día contado desde hoy (0 = hoy, -1 = ayer). */
  delDia(dia: number, recursos: Recurso[], semana: Semana): TurnoAgenda[]
  /** Con la API: los feriados, las vacaciones y los bloqueos de una agenda ese día. La demo no tiene. */
  cerrado?(recursoId: string, dia: number): Tramo[]
}

/** Todo lo que el panel necesita al abrir. */
export interface DatosPanel {
  recursos: Recurso[]
  servicios: ServicioBase[]
  clientes: Cliente[]
  personas: Persona[]
  roles: Rol[]
  agenda: FuenteAgenda
  /** Con la API: hoy y la hora de Argentina al cargar. Sin él, el panel usa el reloj de la demo. */
  reloj?: { hoy: string; minutos: number }
  /** Con la API: la seña de las reglas del negocio (en %). Sin ella, la del rubro. */
  senaPct?: number
  /** Con la API: la seña de monto fijo (en pesos, 0 = va por porcentaje). */
  senaFija?: number
  /** Con la API: las plantillas de WhatsApp que el dueño cambió. Las demás, de fábrica. */
  mensajes?: Partial<Plantillas>
  /** Con la API: los correos que el negocio prendió o apagó. */
  avisos?: AvisosGuardados
  /** Con la API: el recordatorio automático (por dónde sale y cuántas horas antes). */
  recordatorio?: Recordatorio
  /** Con la API: los pagos al equipo registrados en Ganancias. */
  pagosEquipo?: PagoEquipo[]
  /** Con la API: las fichas de clientes unidas a otra. */
  unidos?: Unidos
}

export interface Recordatorio { canal: CanalRecordatorio; horas: number }

/**
 * Lo que el panel guarda de los servicios. Pausar es editar con `pausado`.
 * Cada escritura devuelve el servicio como quedó (al crear, con el id que le
 * dio el origen); si falla, el error trae el mensaje para mostrar.
 */
export interface EscrituraServicios {
  /** `orden`: la posición en la lista; uno nuevo va al final. */
  crear(s: ServicioBase, orden: number): Promise<ServicioBase>
  editar(s: ServicioBase): Promise<ServicioBase>
  borrar(id: string): Promise<void>
}

/** Con qué se guarda una agenda: el rubro dice si es de una persona o un espacio; la semana, cuál es el horario del negocio. */
export interface CtxAgenda { rubro: RubroTurnos; semana: Semana; rolId?: string }

/**
 * Lo que el panel guarda de las agendas: las de las personas que atienden
 * (Equipo, rubros por profesional) y los espacios (Espacios, por sala o
 * cabina). Igual que los servicios, cada escritura devuelve la agenda como
 * quedó; al crear, con el id del origen.
 */
export interface EscrituraAgendas {
  crear(r: Recurso, ctx: CtxAgenda & { orden: number }): Promise<Recurso>
  editar(r: Recurso, ctx: CtxAgenda): Promise<Recurso>
  /** La API no borra una agenda con reservas por delante: el error lo dice. */
  borrar(id: string): Promise<void>
}

/** Cómo quedó todo después de guardar el horario semanal. */
export interface SemanaGuardada {
  semana: Semana
  /** Las agendas con el horario nuevo. */
  recursos: Recurso[]
  /** Quienes, con su horario propio, no atienden ningún día del horario nuevo. */
  sinDias: string[]
}

/**
 * El horario del negocio, los feriados y las vacaciones (Configuración →
 * Horarios). La demo no los guarda acá: la semana va al navegador y lo demás
 * queda en la pantalla, por eso solo los usa el origen de la API.
 */
export interface EscrituraHorarios {
  /** Las agendas no se tocan: la API cruza cada horario propio con el del negocio. */
  guardarSemana(semana: Semana, rubro: RubroTurnos): Promise<SemanaGuardada>
  /** Lo guardado de hoy en adelante. */
  diasCerrados(): Promise<DiasCerrados>
  /** Reemplaza solo lo que cambió. `hayTurnos`: quedaron turnos dados adentro (no se cancelan). */
  guardarDiasCerrados(antes: DiasCerrados, despues: DiasCerrados): Promise<{ hayTurnos: boolean }>
}

/** Las reglas de reserva que guarda la config (Reservas → Reglas). Como Horarios, solo en la API. */
export interface EscrituraReglas {
  /** Las de la config y las que viven en su `datos` (las que falten, de fábrica). */
  leer(rubro: RubroTurnos): Promise<{ reglas: ReglasApi; extras: Partial<ExtrasReglas> }>
  /** Una sola escritura de la config; si cambia la grilla, también el paso de cada agenda. */
  guardar(reglas: ReglasApi, extras: ExtrasReglas, rubro: RubroTurnos): Promise<void>
}

/**
 * El equipo (personas, roles y cómo cobra cada uno) mientras no existan las
 * cuentas del equipo: vive en `datos` de la config, solo para el panel.
 */
export interface EscrituraEquipo {
  guardar(personas: Persona[], roles: Rol[]): Promise<void>
  /** Las cuentas para entrar al panel (un negocio real). La demo no las tiene. */
  cuentas?: EscrituraCuentas
  /** Registra un pago (o el cobro de un alquiler) desde Ganancias. */
  pago(p: PagoEquipo): Promise<void>
  /** Deshace uno (el último de alguien, cargado por error). */
  quitarPago(id: string): Promise<void>
}

/**
 * Unir dos fichas de la misma persona (o separarlas). Cada una devuelve la lista de clientes como
 * queda y las uniones guardadas. Solo con la API.
 */
export interface EscrituraClientes {
  /** Alguien nuevo, sin turno todavía. Vuelve con la clave con que se le da uno. */
  crear(c: DatosDeFicha): Promise<Cliente>
  /** Corrige sus datos. La clave que vuelve puede ser otra. */
  editar(clave: string, c: DatosDeFicha): Promise<{ clave: string; clientes: Cliente[]; unidos: Unidos }>
  /** La ficha `clave` pasa a ser parte de `a` (la que queda). */
  unir(clave: string, a: string, como: { nombre: string; telefono: string | null }): Promise<{ clientes: Cliente[]; unidos: Unidos }>
  separar(clave: string): Promise<{ clientes: Cliente[]; unidos: Unidos }>
}

/** Quién reserva un turno dado desde el panel: alguien de la lista (con su ficha o sus datos) o alguien nuevo. */
export interface ClienteDelTurno { id?: string; nombre: string; telefono?: string; email?: string }

/**
 * Lo que el panel hace con un turno (semana 3 del plan). Cada acción devuelve
 * el turno como quedó en el origen; si el origen dice que no (el horario se
 * ocupó, alguien ya lo cambió), el error trae su mensaje. La demo no lo tiene:
 * ahí los turnos viven en el estado del panel.
 */
export interface EscrituraTurnos {
  crear(t: Omit<TurnoAgenda, 'id'>, cliente: ClienteDelTurno, servicioId?: string): Promise<TurnoAgenda>
  /**
   * Confirmar, atender, ausente o cancelar. Al cancelar, si alguien esperaba ese horario la API
   * le da el lugar en el acto: vuelve como `promovido`.
   */
  estado(id: string, estado: EstadoTurno, opciones?: { /** Al cancelar uno con algo pagado: el negocio se lo queda. Sin esto, se devuelve. */ quedaSena?: boolean }): Promise<{ turno: TurnoAgenda; promovido?: TurnoAgenda }>
  /** A otro día (contado desde hoy) y otra hora, y si se pide, a otra agenda. */
  mover(id: string, dia: number, inicio: number, recursoId?: string): Promise<TurnoAgenda>
  /** El mismo turno con otro servicio. `deMas`: lo que ya había pagado por encima del precio nuevo. */
  servicio(id: string, servicioId: string): Promise<{ turno: TurnoAgenda; deMas: number }>
  /** Registra lo que falta pagar de la seña. */
  sena(id: string): Promise<TurnoAgenda>
  cobrar(id: string, monto: number, metodo: MetodoDePago): Promise<TurnoAgenda>
  /** Lo que se le cobró, del más nuevo al más viejo. */
  cobros(id: string): Promise<CobroTurno[]>
  anularCobro(id: string, cobroId: string): Promise<TurnoAgenda>
  /** Un precio distinto solo para ese turno. */
  precio(id: string, precio: number): Promise<TurnoAgenda>
  /** Un «Atendido» o un «Ausente» marcado por error vuelve a estar confirmado. */
  reabrir(id: string): Promise<TurnoAgenda>
  nota(id: string, nota: string): Promise<TurnoAgenda>
  /** La dirección del turno en el sitio, para que esa persona lo vea, lo mueva o lo cancele. */
  enlace(id: string): Promise<string>
  /** Cada cambio del turno, del más nuevo al más viejo. */
  historial(id: string): Promise<PasoTurno[]>
  /** Quiénes esperan un horario, de hoy en adelante. */
  espera(): Promise<EnEspera[]>
  /** Le da el lugar a quien espera: vuelve su turno nuevo. */
  darLugar(id: string): Promise<TurnoAgenda>
  quitarDeEspera(id: string): Promise<void>
}

/** Los ratos y los días que una persona (o todos) no atiende. Los turnos ya dados adentro no se cancelan. */
export interface EscrituraCierres {
  /** Los que todavía no terminaron. */
  listar(): Promise<Cierre[]>
  /** Vuelve cuántos turnos dados quedaron adentro. */
  crear(c: CierreNuevo): Promise<{ afectados: number }>
  borrar(id: string): Promise<void>
}

/** Las plantillas de WhatsApp (Recordatorios y mensajes). Solo en la API: la demo las deja en la pantalla. */
export interface EscrituraMensajes {
  /** Guarda las que cambió el dueño: las que vuelven al texto de fábrica no van. */
  guardar(plantillas: Partial<Plantillas>): Promise<void>
  /**
   * El recordatorio automático, en las columnas de la config (lo manda la API). Por WhatsApp, antes crea la plantilla
   * en la cuenta de Meta del negocio (si ya estaba, no hace nada).
   */
  recordatorio(r: Recordatorio): Promise<void>
  /** Qué correos salen ("Qué avisa Órbita"). */
  avisos(a: AvisosGuardados): Promise<void>
  /** Cómo va la plantilla de WhatsApp del recordatorio en Meta (null: no se creó o no hay WhatsApp conectado). */
  plantillaWhatsapp(): Promise<{ estado: string; motivo: string | null } | null>
}

/**
 * El Avanzado de Turnos que aplica la API (tarjeta de fidelidad, regla de faltas y "te toca volver"): su configuración
 * (en `datos` de la config), lo que muestra cada pantalla y la plantilla de WhatsApp de "te toca volver". Solo en la
 * API: la demo lo deja en la pantalla.
 */
export interface EscrituraAvanzado {
  leer(): Promise<AvanzadoGuardado>
  guardar(a: AvanzadoGuardado): Promise<void>
  /** La tarjeta de cada cliente, por su ficha (la clave de Clientes cuando hay ficha). */
  tarjetas(): Promise<Record<string, Tarjeta>>
  paraVolver(): Promise<ParaVolver[]>
  /** Cómo va la plantilla de "te toca volver" en Meta (null: no se creó o no hay WhatsApp conectado). */
  plantillaVolver(): Promise<{ estado: string; motivo: string | null } | null>
  /** La crea en la cuenta de WhatsApp del negocio (si no hay WhatsApp conectado, el error lo dice). */
  crearPlantillaVolver(): Promise<{ estado: string; motivo: string | null }>
  /** Los puntos de un cliente, por su clave de Clientes (null: el negocio no los usa, o esa persona no tiene ficha). */
  puntos(clave: string): Promise<PuntosDeCliente | null>
  /** Los dos devuelven cómo quedó. `intento` es un uuid por vez que se abre: repetirlo no lo hace dos veces. */
  canjear(clave: string, premio: PremioConPuntos, intento: string): Promise<PuntosDePersona>
  ajustarPuntos(clave: string, puntos: number, motivo: string, intento: string): Promise<PuntosDePersona>
  /** Quién tiene membresía. Lo que cambia devuelve cómo quedó la de esa persona. */
  membresias(): Promise<Membresia[]>
  membresiaDe(clave: string): Promise<MembresiaDeCliente | null>
  ingresosMembresias(desde: string, hasta: string): Promise<IngresosMembresias>
  darMembresia(clave: string, planId: string): Promise<MembresiaDeCliente | null>
  pagarMembresia(datos: PagarMembresia): Promise<MembresiaDeCliente | null>
  cambiarMembresia(id: string, accion: 'pausar' | 'retomar' | 'baja'): Promise<MembresiaDeCliente | null>
  deshacerPago(id: string, pagoId: string): Promise<MembresiaDeCliente | null>
  /** Lo que alguien pidió con el QR del mostrador, o desde el sitio, y espera una respuesta. */
  pedidos(): Promise<PedidoMostrador[]>
  responderPedido(id: string, que: 'aceptar' | 'rechazar'): Promise<unknown>
  atendido(id: string, datos: { recursoId: string; servicioId: string }): Promise<unknown>
}

/**
 * El catálogo online (Avanzado → Catálogo online): los productos que el negocio vende en el local y muestra en su
 * sitio. Vive en `datos.publico.catalogo` de la config (datos/catalogo.ts). Solo en la API: la demo lo deja en la pantalla.
 */
export interface EscrituraCatalogo {
  leer(): Promise<Catalogo>
  /** `datos` se arma desde lo último guardado y cambia solo el catálogo. Si no entra en el tope de la API, el error lo dice. */
  guardar(c: Catalogo): Promise<void>
  /** Sube la foto de un producto y devuelve la URL pública (como la portada de Apariencia). */
  subirFoto(archivo: Blob, nombre: string): Promise<string>
}

export interface OrigenTurnos {
  tipo: 'demo' | 'api'
  /** Lo de cada sección, junto. Si falla, el error trae el mensaje para mostrar. */
  cargar(rubro: RubroTurnos): Promise<DatosPanel>
  /**
   * Los indicadores de cada agenda entre dos días contados desde hoy (incluidos). La demo no lo
   * tiene: los calcula con sus turnos de ejemplo (datos/resumen.ts).
   */
  resumen?(desde: number, hasta: number): Promise<PorAgenda>
  /** Lo atendido y lo cobrado de cada agenda entre dos días contados desde hoy (Ganancias). La demo tampoco lo tiene. */
  cobros?(desde: number, hasta: number): Promise<CobrosPorAgenda>
  /**
   * Lo que ya tuvo un cliente (atendidos y ausencias), de siempre y no solo de la ventana de la agenda: el de cada clave
   * (la suya y las unidas a ella), junto. La demo no lo tiene.
   */
  historialCliente?(claves: string[]): Promise<TurnoAgenda[]>
  clientes?: EscrituraClientes
  servicios: EscrituraServicios
  agendas: EscrituraAgendas
  horarios?: EscrituraHorarios
  reglas?: EscrituraReglas
  equipo?: EscrituraEquipo
  /** Los gastos y los adelantos (Ganancias). La demo los guarda en memoria. */
  movimientos?: FuenteMovimientos
  turnos?: EscrituraTurnos
  cierres?: EscrituraCierres
  mensajes?: EscrituraMensajes
  /** Datos del negocio (nombre, contacto, dirección, logo). La demo no lo tiene: se edita en memoria. */
  negocio?: EscrituraNegocio
  /** La plantilla del sitio. La demo la guarda en el navegador (useNegocioDemo). */
  apariencia?: EscrituraApariencia
  avanzado?: EscrituraAvanzado
  catalogo?: EscrituraCatalogo
  /** El plan de Órbita del negocio. La demo no tiene: ahí se puede todo. */
  plan?(): Promise<PlanDelPanel | null>
}

const Contexto = createContext<OrigenTurnos>(origenDemo)

/** El panel real de un negocio monta el panel adentro de este proveedor con `origenApi`. */
export function OrigenTurnosProvider({ origen, children }: { origen: OrigenTurnos; children: ReactNode }) {
  return createElement(Contexto.Provider, { value: origen }, children)
}

export const useOrigenTurnos = () => useContext(Contexto)

export interface CargaPanel {
  datos: DatosPanel | null
  error: string | null
  reintentar: () => void
}

/**
 * Carga los datos del panel una vez por montaje: el panel se monta de nuevo
 * al cambiar de rubro o de negocio (la key de PanelTurnos), así que no se
 * vuelve a cargar cuando el rubro cambia por adentro (guardar un horario),
 * que pisaría lo que se editó en memoria.
 */
export function useDatosPanel(origen: OrigenTurnos, rubro: RubroTurnos): CargaPanel {
  const [estado, setEstado] = useState<{ datos: DatosPanel | null; error: string | null }>({ datos: null, error: null })
  const [intento, setIntento] = useState(0)
  const cargar = useEffectEvent(() => origen.cargar(rubro))
  useEffect(() => {
    let vivo = true
    cargar().then(
      datos => { if (vivo) setEstado({ datos, error: null }) },
      (e: unknown) => { if (vivo) setEstado({ datos: null, error: e instanceof Error && e.message ? e.message : 'No pudimos traer los datos del panel.' }) },
    )
    return () => { vivo = false }
  }, [origen, intento])
  const reintentar = useCallback(() => { setEstado({ datos: null, error: null }); setIntento(n => n + 1) }, [])
  return { ...estado, reintentar }
}
