// DEMO — el equipo de un negocio de Turnos: los roles con los que se entra al
// panel, qué puede ver y hacer cada uno, las personas, y cómo cobra cada una
// (comisión, sueldo, las dos cosas o alquiler del sillón).
//
// Cada rubro trae sus roles de fábrica: una barbería tiene Barbero y Aprendiz,
// un consultorio tiene Secretaría y Administración. El dueño los ajusta
// permiso por permiso, o crea los suyos. Con eso se arma el panel de cada
// persona: quien entra con el rol "Barbero" ve su agenda, sus clientes y lo
// que le corresponde cobrar, y nada más.
//
// Todo es de ejemplo y vive en el estado de PanelTurnos: no hay cuentas ni
// invitaciones de verdad.
import { esSalud, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import { diasEntre, esISO, iso, type ISO } from '@/lib/reservas/fechas'
import { fechaDe, fechaCorta, fechaLarga, lunesDe, type TurnoAgenda } from './agenda'

// ─── Permisos ────────────────────────────────────────────────────────────────

/** Cuánto alcanza un permiso: todo, solo lo propio (su agenda, sus clientes, sus ganancias) o nada. */
export type Alcance = 'todo' | 'propio' | 'no'

export type PermisoId =
  | 'agenda.ver' | 'agenda.editar'
  | 'clientes.ver' | 'clientes.contacto'
  | 'caja.cobrar' | 'ganancias.ver' | 'ganancias.liquidar' | 'reportes.ver'
  | 'servicios.editar' | 'equipo.editar' | 'config.editar'

export interface Permiso {
  id: PermisoId
  grupo: string
  label: string
  ayuda: string
  /** Si admite el punto medio, cómo se llama: "Solo la suya", "Solo los suyos". */
  propio?: string
  /** Cómo se llama el alcance completo cuando hay punto medio: "Toda", "Las de todos". Sin punto medio es "Sí". */
  todo?: string
}

export type Permisos = Record<PermisoId, Alcance>

/** Cómo le dice el rubro a quien reserva, en plural y minúscula. */
export const clientesTxt = (r: RubroTurnos) => (esSalud(r) ? 'pacientes' : 'clientes')
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Los permisos del panel, con las palabras del rubro (clientes o pacientes). */
export function permisosDe(r: RubroTurnos): Permiso[] {
  const c = clientesTxt(r)
  const C = cap(c)
  return [
    { id: 'agenda.ver', grupo: 'Agenda', label: 'Ver la agenda', ayuda: 'Los turnos del día, de la semana y del mes.', propio: 'Solo la suya', todo: 'Toda' },
    { id: 'agenda.editar', grupo: 'Agenda', label: 'Dar, mover y cancelar turnos', ayuda: 'También confirmar y marcar atendido o ausente.', propio: 'Solo los suyos', todo: 'Todos' },
    { id: 'clientes.ver', grupo: C, label: `Ver ${c} y su historial`, ayuda: 'Con “solo los suyos” ve únicamente a quienes atendió.', propio: 'Solo los suyos', todo: 'Todos' },
    { id: 'clientes.contacto', grupo: C, label: 'Ver teléfonos y escribirles', ayuda: 'Sin este permiso el teléfono se ve tapado y no puede mandar WhatsApp.' },
    { id: 'caja.cobrar', grupo: 'Plata', label: 'Cobrar y registrar señas', ayuda: 'Marcar una seña como cobrada desde el turno.' },
    { id: 'ganancias.ver', grupo: 'Plata', label: 'Ver ganancias y comisiones', ayuda: 'Con “solo las suyas” ve lo que le corresponde cobrar, no lo del resto.', propio: 'Solo las suyas', todo: 'Las de todos' },
    { id: 'ganancias.liquidar', grupo: 'Plata', label: 'Liquidar y registrar pagos al equipo', ayuda: 'Cerrar un período, marcarlo como pagado y cambiar cómo cobra cada uno.' },
    { id: 'reportes.ver', grupo: 'Plata', label: 'Ver los números del negocio', ayuda: 'Cuánto se factura y los ingresos estimados del día.' },
    { id: 'servicios.editar', grupo: 'Negocio', label: 'Editar servicios y precios', ayuda: 'Lo que se ofrece en la página de reservas.' },
    { id: 'equipo.editar', grupo: 'Negocio', label: 'Sumar gente y cambiar roles', ayuda: 'Invitar, dar de baja y decidir qué puede hacer cada uno.' },
    { id: 'config.editar', grupo: 'Negocio', label: 'Configuración, sitio y suscripción', ayuda: 'El diseño del sitio, los horarios, las reglas de reserva, los cobros y el plan de Órbita.' },
  ]
}

const armar = (agendaVer: Alcance, agendaEditar: Alcance, clientesVer: Alcance, contacto: Alcance, cobrar: Alcance, gananciasVer: Alcance, liquidar: Alcance, reportes: Alcance, servicios: Alcance, equipo: Alcance, config: Alcance): Permisos => ({
  'agenda.ver': agendaVer, 'agenda.editar': agendaEditar, 'clientes.ver': clientesVer, 'clientes.contacto': contacto,
  'caja.cobrar': cobrar, 'ganancias.ver': gananciasVer, 'ganancias.liquidar': liquidar, 'reportes.ver': reportes,
  'servicios.editar': servicios, 'equipo.editar': equipo, 'config.editar': config,
})

export const TODO: Permisos = armar('todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo')
/** Con qué arranca un rol que el dueño crea de cero: ve su agenda y nada más. */
export const PERMISOS_MINIMOS: Permisos = armar('propio', 'no', 'no', 'no', 'no', 'no', 'no', 'no', 'no', 'no', 'no')

/**
 * Hay permisos que dependen de otro: no se puede mover turnos sin ver la agenda,
 * ni escribirle a un cliente que no se ve, ni liquidar sin ver las ganancias de
 * todos. Deja los permisos coherentes después de cada cambio.
 */
export function normalizar(p: Permisos): Permisos {
  const tope = (v: Alcance, max: Alcance): Alcance => (max === 'no' ? 'no' : max === 'propio' && v === 'todo' ? 'propio' : v)
  return {
    ...p,
    'agenda.editar': tope(p['agenda.editar'], p['agenda.ver']),
    'clientes.contacto': p['clientes.ver'] === 'no' ? 'no' : p['clientes.contacto'],
    'ganancias.liquidar': p['ganancias.ver'] === 'todo' ? p['ganancias.liquidar'] : 'no',
  }
}

/** Qué alcances de un permiso están trabados por otro, y por qué. */
export function trabaDe(id: PermisoId, p: Permisos, r: RubroTurnos): { alcances: Alcance[]; motivo: string } | null {
  if (id === 'agenda.editar') {
    if (p['agenda.ver'] === 'no') return { alcances: ['propio', 'todo'], motivo: 'Primero tiene que poder ver la agenda.' }
    if (p['agenda.ver'] === 'propio') return { alcances: ['todo'], motivo: 'Ve solo su agenda: no puede cambiar la de otros.' }
  }
  if (id === 'clientes.contacto' && p['clientes.ver'] === 'no') return { alcances: ['todo'], motivo: `Primero tiene que poder ver ${clientesTxt(r)}.` }
  if (id === 'ganancias.liquidar' && p['ganancias.ver'] !== 'todo') return { alcances: ['todo'], motivo: 'Primero tiene que ver las ganancias de todos.' }
  return null
}

// Puntos de partida de los roles de fábrica.
const BASE = {
  encargado: armar('todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'no'),
  recepcion: armar('todo', 'todo', 'todo', 'todo', 'todo', 'no', 'no', 'no', 'no', 'no', 'no'),
  administracion: armar('todo', 'no', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'no', 'no', 'no'),
  /** Quien atiende: su agenda, sus clientes y lo que le toca cobrar. */
  atiende: armar('propio', 'propio', 'propio', 'no', 'todo', 'propio', 'no', 'no', 'no', 'no', 'no'),
  /** En salud el profesional sí ve cómo contactar a sus pacientes, y no cobra él. */
  atiendeSalud: armar('propio', 'propio', 'propio', 'todo', 'no', 'propio', 'no', 'no', 'no', 'no', 'no'),
  aprendiz: armar('propio', 'no', 'propio', 'no', 'no', 'propio', 'no', 'no', 'no', 'no', 'no'),
  /** Ayuda sin atender: necesita saber quién viene, y nada más. */
  asistente: armar('todo', 'no', 'no', 'no', 'no', 'no', 'no', 'no', 'no', 'no', 'no'),
}

// ─── Roles ───────────────────────────────────────────────────────────────────

export interface Rol {
  id: string
  nombre: string
  descripcion: string
  /** Viene con el rubro: se puede ajustar y volver a como venía. Los que crea el dueño, no. */
  deFabrica: boolean
  /** El del dueño: puede todo, no se cambia ni se borra. */
  fijo?: boolean
  /** Quien tiene este rol atiende turnos: tiene agenda propia. */
  atiende: boolean
  permisos: Permisos
  /** En un negocio real: el rol del negocio que tienen las cuentas con este rol (origen/cuentasApi.ts). */
  cuentaRolId?: string
}

type RolExtra = [id: string, nombre: string, descripcion: string, base: keyof typeof BASE, atiende: boolean]

// Lo propio de cada rubro, además de Dueño, Encargado, Recepción y quien atiende.
const EXTRAS: Record<string, RolExtra[]> = {
  barberia: [['aprendiz', 'Aprendiz', 'Corta con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos ni ve teléfonos.', 'aprendiz', true]],
  peluqueria: [
    ['colorista', 'Colorista', 'Hace color y mechas. Ve su agenda, sus clientes y su comisión.', 'atiende', true],
    ['asistente', 'Asistente', 'Lava, prepara y asiste. Ve la agenda del salón para saber quién sigue; sin precios ni ganancias.', 'asistente', false],
  ],
  estilista: [['asistente', 'Asistente', 'Te acompaña en los servicios. Ve la agenda para saber adónde y a qué hora; nada más.', 'asistente', false]],
  maquillaje: [['asistente', 'Asistente', 'Te acompaña en eventos y producciones. Ve la agenda; sin precios ni ganancias.', 'asistente', false]],
  estetica: [['masajista', 'Masajista', 'Atiende en cabina. Ve su agenda, sus clientes y su comisión.', 'atiende', true]],
  unas: [['aprendiz', 'Aprendiz', 'Atiende con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos.', 'aprendiz', true]],
  pestanas: [['aprendiz', 'Aprendiz', 'Atiende con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos.', 'aprendiz', true]],
  spa: [['cosmetologa', 'Cosmetóloga', 'Hace los tratamientos faciales. Ve su agenda, sus clientes y su comisión.', 'atiende', true]],
  tatuajes: [
    ['perforador', 'Perforador/a', 'Hace los piercings. Ve su agenda, sus clientes y su comisión.', 'atiende', true],
    ['aprendiz', 'Aprendiz', 'Tatúa con supervisión. Ve su agenda y lo que le toca cobrar; no da turnos.', 'aprendiz', true],
  ],
  'centro-medico': [['enfermeria', 'Enfermería', 'Asiste en los consultorios. Ve la agenda del centro; no da turnos ni ve la caja.', 'asistente', false]],
  clinica: [['enfermeria', 'Enfermería', 'Asiste en consultorios y estudios. Ve la agenda de la clínica; no da turnos ni ve la caja.', 'asistente', false]],
  odonto: [['asistente', 'Asistente dental', 'Prepara el sillón y asiste en la atención. Ve la agenda; no da turnos ni ve la caja.', 'asistente', false]],
}

/** Los roles con los que arranca un negocio de ese rubro. */
export function rolesDe(r: RubroTurnos): Rol[] {
  const c = clientesTxt(r)
  const salud = esSalud(r)
  const dueno: Rol = { id: 'dueno', nombre: 'Dueño/a', descripcion: 'Ve y puede todo. Es la cuenta con la que se creó el negocio.', deFabrica: true, fijo: true, atiende: r.modo === 'profesional', permisos: TODO }

  const roles: Rol[] = [
    dueno,
    { id: 'encargado', nombre: 'Encargado/a', descripcion: 'Maneja el día a día cuando no estás: agenda, equipo y caja. No toca el sitio ni la suscripción.', deFabrica: true, atiende: false, permisos: BASE.encargado },
    {
      id: 'recepcion', nombre: salud ? 'Secretaría' : 'Recepción', deFabrica: true, atiende: false, permisos: BASE.recepcion,
      descripcion: salud ? 'Da los turnos, recibe a los pacientes y cobra. No ve ganancias ni cambia la configuración.' : `Atiende el mostrador y el teléfono: da turnos, recibe a los ${c} y cobra. No ve ganancias.`,
    },
    {
      id: 'profesional', nombre: r.profesional, deFabrica: true, atiende: true, permisos: salud ? BASE.atiendeSalud : BASE.atiende,
      descripcion: `Entra a su panel y atiende: ve su agenda, sus ${c} y lo que le corresponde cobrar. No ve lo del resto.`,
    },
    ...(EXTRAS[r.key] ?? []).map(([id, nombre, descripcion, base, atiende]): Rol => ({ id, nombre, descripcion, deFabrica: true, atiende, permisos: BASE[base] })),
  ]
  if (salud) roles.push({ id: 'administracion', nombre: 'Administración', descripcion: 'Cierra la caja y lleva los números. Ve las ganancias; no da turnos.', deFabrica: true, atiende: false, permisos: BASE.administracion })
  return roles
}

/** Lo que puede un rol, en frases cortas (para la tarjeta del rol). */
export function resumenRol(rol: Rol, r: RubroTurnos): string[] {
  const p = rol.permisos
  const c = clientesTxt(r)
  if (rol.fijo) return ['Toda la agenda', `Todos los ${c}`, 'Ganancias y pagos', 'Equipo y configuración']
  const out: string[] = []
  if (p['agenda.ver'] !== 'no') out.push(`${p['agenda.ver'] === 'todo' ? 'Toda la agenda' : 'Solo su agenda'}${p['agenda.editar'] === 'no' ? ', sin cambiarla' : ''}`)
  if (p['clientes.ver'] !== 'no') out.push(`${p['clientes.ver'] === 'todo' ? `Todos los ${c}` : `Sus ${c}`}${p['clientes.contacto'] === 'no' ? ', sin teléfonos' : ''}`)
  if (p['caja.cobrar'] !== 'no') out.push('Cobra')
  out.push(p['ganancias.ver'] === 'todo' ? `Ve las ganancias de todos${p['ganancias.liquidar'] !== 'no' ? ' y liquida' : ''}` : p['ganancias.ver'] === 'propio' ? 'Ve lo que le corresponde' : 'No ve ganancias')
  if (p['equipo.editar'] !== 'no') out.push('Maneja el equipo')
  if (p['config.editar'] !== 'no') out.push('Configura el negocio')
  return out
}

/** Cómo viene de fábrica un rol del rubro (para "volver a como venía"). null si lo creó el dueño. */
export const rolDeFabrica = (id: string, r: RubroTurnos): Rol | null => rolesDe(r).find(x => x.id === id) ?? null

/** Un rol de fábrica ¿se cambió? (compara con cómo viene para ese rubro). */
export function rolCambiado(rol: Rol, r: RubroTurnos): boolean {
  const original = rolDeFabrica(rol.id, r)
  return !!original && (original.nombre !== rol.nombre || original.descripcion !== rol.descripcion || original.atiende !== rol.atiende || JSON.stringify(original.permisos) !== JSON.stringify(rol.permisos))
}

// ─── Cómo cobra cada uno ─────────────────────────────────────────────────────

export type FormaPago = 'comision' | 'sueldo' | 'mixto' | 'alquiler'
export type Cada = 'semana' | 'quincena' | 'mes'

export interface Pago {
  forma: FormaPago
  /** % de cada turno que atiende. */
  comision: number
  /** Fijo por mes. */
  sueldo: number
  /** Lo que la persona le paga al negocio por mes para usar el sillón o el consultorio. */
  alquiler: number
  /** Cada cuánto se le liquida. */
  cada: Cada
}

export const PAGO_INICIAL: Pago = { forma: 'comision', comision: 50, sueldo: 0, alquiler: 0, cada: 'semana' }
export const CADA_TXT: Record<Cada, string> = { semana: 'por semana', quincena: 'por quincena', mes: 'por mes' }

/** Qué alquila quien alquila, según el rubro: "el sillón", "el consultorio". */
export function lugarAlquiler(r: RubroTurnos) {
  if (esSalud(r)) return 'el consultorio'
  if (['barberia', 'peluqueria', 'estilista', 'maquillaje'].includes(r.key)) return 'el sillón'
  if (['unas', 'pestanas'].includes(r.key)) return 'la mesa'
  if (r.familia === 'belleza') return 'la cabina'
  return 'el espacio'
}

/** Las formas de pago de un negocio de turnos: todas se liquidan por lo que se atiende, salvo el sueldo fijo. */
export function formasDe(r: RubroTurnos): { id: FormaPago; label: string; ayuda: string }[] {
  return [
    { id: 'comision', label: 'Comisión', ayuda: 'Un porcentaje de cada turno que atiende. Si no atiende, no cobra.' },
    { id: 'sueldo', label: 'Sueldo fijo', ayuda: 'Lo mismo todos los meses, atienda lo que atienda.' },
    { id: 'mixto', label: 'Sueldo + comisión', ayuda: 'Un fijo más chico y, encima, un porcentaje de lo que atiende.' },
    { id: 'alquiler', label: `Alquila ${lugarAlquiler(r)}`, ayuda: 'Se queda con lo que factura y te paga un fijo por mes.' },
  ]
}

/** La forma de pago con la que arranca alguien nuevo. */
export const pagoInicialDe = (): Pago => PAGO_INICIAL

export const plata = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('es-AR')}`

/**
 * Sin forma de pago y sin ser el dueño: una agenda que llegó sin su ficha (creada antes que el
 * equipo, o desde otro lado). Todavía no se definió cómo cobra; mientras tanto no se le liquida
 * nada, pero no es "el dueño" (QA del 06/12: los barberos figuraban como dueños).
 */
export const sinPagoDefinido = (p: Pick<Persona, 'pago' | 'rolId'>): boolean => !p.pago && p.rolId !== 'dueno'

/** La forma de pago, en una frase. */
export function pagoTxt(p: Pago | null, r: RubroTurnos, sinDefinir = false): string {
  if (!p) return sinDefinir ? 'Todavía no se definió cómo cobra' : 'Es el dueño: no se liquida'
  if (p.forma === 'comision') return `Comisión del ${p.comision}%`
  if (p.forma === 'sueldo') return `Sueldo de ${plata(p.sueldo)}`
  if (p.forma === 'mixto') return `Sueldo de ${plata(p.sueldo)} + ${p.comision}%`
  return `Alquila ${lugarAlquiler(r)}: ${plata(p.alquiler)}`
}
/** La forma, en una o dos palabras (para el chip). */
export const formaCorta = (p: Pago | null, sinDefinir = false): string =>
  !p ? (sinDefinir ? 'Sin definir' : 'Dueño') : p.forma === 'comision' ? `Comisión ${p.comision}%` : p.forma === 'sueldo' ? 'Sueldo fijo' : p.forma === 'mixto' ? `Sueldo + ${p.comision}%` : 'Alquila'

// ─── Personas ────────────────────────────────────────────────────────────────

export interface Persona {
  id: string
  nombre: string
  rolId: string
  email: string
  telefono: string
  color: string
  /** Su columna en la agenda (rubros por profesional) o la cabina donde atiende. */
  recursoId?: string
  /** null = el dueño: lo que factura queda para el negocio. */
  pago: Pago | null
  /** Se la invitó y todavía no entró. */
  pendiente?: boolean
  /** En un negocio real: su cuenta (el miembro del negocio con el que entra al panel). */
  memberId?: string
  /** El día en que se la sumó (AAAA-MM-DD): desde ahí se le debe, hasta el primer pago. */
  desde?: ISO
}

export const COLORES_EQUIPO = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#EF4444']

const mail = (nombre: string, dominio: string) => `${nombre.split(' ')[0].normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()}@${dominio}`

/** El equipo de ejemplo del rubro. `dominio` arma los mails ("lucia@estudionorte.com.ar"). */
export function personasDe(r: RubroTurnos, recursos: Recurso[], dominio: string): Persona[] {
  const p = (id: string, nombre: string, rolId: string, color: string, pago: Pago | null, recursoId?: string): Persona =>
    ({ id, nombre, rolId, email: mail(nombre, dominio), telefono: '', color, pago, ...(recursoId ? { recursoId } : {}) })
  const pago = (forma: FormaPago, v: Partial<Pago>): Pago => ({ ...PAGO_INICIAL, forma, ...v })
  const [c0, c1, c2, c3] = COLORES_EQUIPO

  if (r.modo === 'profesional') {
    const [a, b, c] = recursos
    // El tercero cobra distinto según el rubro: aprendiz con un fijo, o alquila su consultorio.
    const tercero = !c ? [] : [
      EXTRAS[r.key]?.some(x => x[0] === 'aprendiz') ? p('p3', c.nombre, 'aprendiz', c.color, pago('mixto', { sueldo: 160000, comision: 15, cada: 'mes' }), c.id)
        : esSalud(r) ? p('p3', c.nombre, 'profesional', c.color, pago('alquiler', { alquiler: 260000, cada: 'mes' }), c.id)
          : p('p3', c.nombre, 'profesional', c.color, pago('comision', { comision: 40, cada: 'quincena' }), c.id),
    ]
    return [
      ...(a ? [p('p1', a.nombre, 'dueno', a.color, null, a.id)] : []),
      ...(b ? [p('p2', b.nombre, 'profesional', b.color, pago('comision', { comision: 50, cada: 'semana' }), b.id)] : []),
      ...tercero,
      p('p4', 'Caro Gómez', 'recepcion', c3, pago('sueldo', { sueldo: 520000, cada: 'mes' })),
    ]
  }
  // Por sala o cabina: quien atiende tiene su espacio fijo.
  return [
    p('p1', 'Carla Méndez', 'dueno', c0, null),
    p('p2', 'Lucía Benítez', 'profesional', c1, pago('comision', { comision: 45, cada: 'semana' }), recursos[0]?.id),
    p('p3', 'Julieta Sosa', 'profesional', c2, pago('mixto', { sueldo: 300000, comision: 25, cada: 'mes' }), recursos[1]?.id),
    p('p4', 'Paula Ortiz', 'recepcion', c3, pago('sueldo', { sueldo: 520000, cada: 'mes' })),
  ]
}

// ─── Ganancias ───────────────────────────────────────────────────────────────

export type Periodo = 'hoy' | 'semana' | 'mes' | 'anterior'

/**
 * Cada período, como días contados desde hoy: [desde, hasta]. Sale del calendario de hoy (en la
 * demo, el sábado 26/09: la semana va del lunes 21, el mes del 1 y el mes pasado es agosto entero).
 */
export function rangoDe(p: Periodo): [number, number] {
  const dia = fechaDe(0).getDate()
  switch (p) {
    case 'hoy': return [0, 0]
    case 'semana': return [lunesDe(0), 0]
    case 'mes': return [1 - dia, 0]
    case 'anterior': return [-dia + 1 - diasDelMes(-dia), -dia]
  }
}
export const PERIODO_LABEL: Record<Periodo, string> = { hoy: 'Hoy', semana: 'Esta semana', mes: 'Este mes', anterior: 'Mes pasado' }

const mesDe = (f: Date) => f.toLocaleDateString('es-AR', { month: 'long' })
/** "Del 21 al 26 de septiembre", "Del 28 de septiembre al 3 de octubre". */
export function entreTxt(desde: number, hasta: number): string {
  if (desde === hasta) return fechaLarga(desde)
  const a = fechaDe(desde), b = fechaDe(hasta)
  return a.getMonth() === b.getMonth() ? `Del ${a.getDate()} al ${b.getDate()} de ${mesDe(b)}` : `Del ${a.getDate()} de ${mesDe(a)} al ${b.getDate()} de ${mesDe(b)}`
}
export const periodoTxt = (p: Periodo) => entreTxt(...rangoDe(p))

/** Los días que tiene el mes en el que cae ese día: un sueldo mensual se reparte entre todos. */
function diasDelMes(dia: number) { const f = fechaDe(dia); return new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate() }

export interface Renglon { dia: number; inicio: number; clienteId: string; servicio: string; precio: number; /** Lo que le toca a la persona de ese turno. */ parte: number; /** Lo cubrió una membresía: no se cobró en el momento. */ incluido?: boolean }

export interface Liquidacion {
  desde: number
  hasta: number
  /** Turnos atendidos de su agenda. */
  turnos: number
  /** Lo que se cobró por los turnos que atendió. */
  facturado: number
  comision: number
  /** La parte del sueldo que corresponde a los días del período. */
  fijo: number
  /** Lo que le paga al negocio por el alquiler en el período. */
  alquiler: number
  /** Lo que se lleva la persona. */
  paraLaPersona: number
  /** Lo que le deja al negocio. Puede ser negativo: un sueldo sin turnos propios. */
  paraElNegocio: number
  renglones: Renglon[]
}

const VACIA: Omit<Liquidacion, 'desde' | 'hasta'> = { turnos: 0, facturado: 0, comision: 0, fijo: 0, alquiler: 0, paraLaPersona: 0, paraElNegocio: 0, renglones: [] }

/**
 * Lo que le corresponde a una persona entre dos días (contados desde hoy), según
 * cómo cobra. Cuenta los turnos ATENDIDOS de su agenda (los cancelados y las
 * ausencias no suman). El sueldo y el alquiler son mensuales: se llevan la
 * parte de los días que entran en el rango.
 */
export function liquidarEntre(persona: Persona, desde: number, hasta: number, turnosDelDia: (dia: number) => TurnoAgenda[]): Liquidacion {
  if (hasta < desde) return { desde, hasta, ...VACIA }
  const p = persona.pago
  const pct = !p ? 0 : p.forma === 'comision' || p.forma === 'mixto' ? p.comision : p.forma === 'alquiler' ? 100 : 0
  const renglones: Renglon[] = []
  let fijo = 0, alquiler = 0
  for (let d = desde; d <= hasta; d++) {
    if (p && (p.forma === 'sueldo' || p.forma === 'mixto')) fijo += p.sueldo / diasDelMes(d)
    if (p?.forma === 'alquiler') alquiler += p.alquiler / diasDelMes(d)
    if (persona.recursoId) {
      for (const t of turnosDelDia(d)) {
        if (t.recursoId !== persona.recursoId || t.estado !== 'completado') continue
        renglones.push({ dia: d, inicio: t.inicio, clienteId: t.clienteId, servicio: t.servicio, precio: t.precio, parte: Math.round((t.baseComision ?? t.precio) * pct / 100), ...(t.membresia === 'incluido' ? { incluido: true } : {}) })
      }
    }
  }
  renglones.sort((a, b) => b.dia - a.dia || b.inicio - a.inicio)
  fijo = Math.round(fijo)
  alquiler = Math.round(alquiler)
  const facturado = renglones.reduce((s, x) => s + x.precio, 0)
  const comision = p && (p.forma === 'comision' || p.forma === 'mixto') ? renglones.reduce((s, x) => s + x.parte, 0) : 0
  const paraLaPersona = !p ? 0 : p.forma === 'alquiler' ? renglones.reduce((s, x) => s + x.parte, 0) - alquiler : comision + fijo
  return { desde, hasta, turnos: renglones.length, facturado, comision, fijo, alquiler, paraLaPersona, paraElNegocio: facturado - paraLaPersona, renglones }
}

export const liquidar = (persona: Persona, periodo: Periodo, turnosDelDia: (dia: number) => TurnoAgenda[]) =>
  liquidarEntre(persona, ...rangoDe(periodo), turnosDelDia)

/**
 * Hasta qué día (contado desde hoy) se le pagó a alguien de quien no hay ningún pago registrado:
 * el último cierre según cada cuánto cobra. Por semana, el domingo pasado; por quincena, el 15 o
 * el último del mes pasado; por mes, el último del mes pasado. De ahí en adelante está pendiente.
 * (En la demo: el domingo 20, el 15 y el 31 de agosto.)
 */
export function pagadoHastaInicial(p: Persona): number {
  const dia = fechaDe(0).getDate()
  switch (p.pago?.cada) {
    case 'semana': return lunesDe(0) - 1
    case 'quincena': return dia > 15 ? 15 - dia : -dia
    default: return -dia
  }
}

/**
 * Hasta qué día está pago alguien de un negocio real de quien no se registró ningún pago: hasta el
 * anterior al que empezó. Es el día en que se lo sumó o, si atendió desde antes, el de su primer turno
 * (mira los dos meses que trae la agenda). Sin ninguno de los dos, el último cierre.
 */
export function sinPagosHasta(p: Persona, turnosDelDia: (dia: number) => TurnoAgenda[]): number {
  const alta = p.desde ? diasEntre(hoyISO(), p.desde) : null
  for (let d = -62; d <= 0 && p.recursoId; d++) {
    if (alta !== null && d >= alta) break
    if (turnosDelDia(d).some(t => t.recursoId === p.recursoId && t.estado === 'completado')) return d - 1
  }
  return alta !== null ? Math.min(0, alta) - 1 : pagadoHastaInicial(p)
}

/** Un pago (o un cobro de alquiler) registrado desde Ganancias: deja a la persona al día hasta `hasta`. */
export interface PagoEquipo {
  id: string
  personaId: string
  monto: number
  hasta: ISO
  /** Los adelantos que descontó (datos/movimientos.ts): deshacer el pago los vuelve a dejar pendientes. */
  adelantos?: string[]
  /** Los turnos del día del pago que ya estaban atendidos: los que se atendieron después entran en el próximo. */
  turnos?: string[]
}

/** Agrega un pago a los guardados. Los turnos del día solo hacen falta en el último de cada persona: a los de antes se les sacan, para no llenar la config. */
export const sumarPago = (antes: PagoEquipo[], p: PagoEquipo): PagoEquipo[] =>
  [...antes.map(x => (x.personaId === p.personaId && x.turnos ? { ...x, turnos: undefined } : x)), p].slice(-PAGOS_GUARDADOS)

/** Hoy como AAAA-MM-DD, del reloj del panel (en la demo, el sábado 26/09). */
export const hoyISO = (): ISO => { const f = fechaDe(0); return iso(f.getFullYear(), f.getMonth() + 1, f.getDate()) }

/** Los pagos de una persona, del más nuevo al más viejo. Solo el primero se puede deshacer: los de antes ya no mueven hasta cuándo está al día. */
export const pagosDe = (pagos: PagoEquipo[], personaId: string): PagoEquipo[] =>
  pagos.map((p, i) => ({ p, i })).filter(x => x.p.personaId === personaId).sort((a, b) => b.p.hasta.localeCompare(a.p.hasta) || b.i - a.i).map(x => x.p)

/** Los pagos que se guardan: los últimos, que alcanzan para saber hasta cuándo está al día cada uno. */
export const PAGOS_GUARDADOS = 300

/** Hasta qué día (contado desde hoy) está al día cada uno según los pagos registrados: el último que lo cubre. */
export function pagadoHastaDe(pagos: PagoEquipo[], hoy: ISO): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of pagos) {
    const d = diasEntre(hoy, p.hasta)
    if (!(p.personaId in out) || d > out[p.personaId]) out[p.personaId] = d
  }
  return out
}

/** Los pagos registrados que sirven, de lo que haya en `datos`: lo que no tiene la forma de un pago queda afuera. */
export function leerPagosEquipo(x: unknown): PagoEquipo[] | undefined {
  if (!Array.isArray(x)) return undefined
  return x.filter((p): p is PagoEquipo => {
    const o = p as Partial<PagoEquipo> | null
    return !!o && typeof o.id === 'string' && typeof o.personaId === 'string' && typeof o.monto === 'number' && Number.isFinite(o.monto) && typeof o.hasta === 'string' && esISO(o.hasta)
  })
}

/** La plata que se mueve entre el negocio y la persona: el negocio le paga (comisión o sueldo) o ella le paga el alquiler. */
export const aPagar = (persona: Persona, l: Liquidacion) => (!persona.pago || persona.pago.forma === 'alquiler' ? 0 : l.paraLaPersona)
export const aCobrar = (persona: Persona, l: Liquidacion) => (persona.pago?.forma === 'alquiler' ? l.alquiler : 0)

/** Todo lo que se facturó entre dos días: los turnos atendidos de todas las agendas. */
export function facturadoEntre(desde: number, hasta: number, turnosDelDia: (dia: number) => TurnoAgenda[]) {
  let total = 0, turnos = 0
  for (let d = desde; d <= hasta; d++) for (const t of turnosDelDia(d)) if (t.estado === 'completado') { total += t.precio; turnos++ }
  return { total, turnos }
}

export interface Entrada { desde: number; label: string; /** Para el eje de un gráfico. */ corto: string; valor: number }

/** Lo que entró, día por día; en períodos de más de una semana, por semana (de lunes a domingo). */
export function entradasDe(desde: number, hasta: number, turnosDelDia: (dia: number) => TurnoAgenda[]): Entrada[] {
  const porDia = hasta - desde < 7
  const out: Entrada[] = []
  for (let d = desde; d <= hasta;) {
    const fin = porDia ? d : Math.min(lunesDe(d) + 6, hasta)
    out.push({ desde: d, label: d === 0 && porDia ? 'Hoy' : entreTxt(d, fin), corto: fechaCorta(d), valor: facturadoEntre(d, fin, turnosDelDia).total })
    d = fin + 1
  }
  return out
}

/**
 * Todo lo atendido entre dos días, del más nuevo al más viejo, sin repartir: para quien atiende solo (Ganancias en el
 * plan Independiente). Va por todas las agendas y no por persona: en los rubros por cabina el dueño puede no tener una.
 */
export function atendidosEntre(desde: number, hasta: number, turnosDelDia: (dia: number) => TurnoAgenda[]): Liquidacion {
  const renglones: Renglon[] = []
  for (let d = desde; d <= hasta; d++) for (const t of turnosDelDia(d)) {
    if (t.estado === 'completado') renglones.push({ dia: d, inicio: t.inicio, clienteId: t.clienteId, servicio: t.servicio, precio: t.precio, parte: t.precio })
  }
  renglones.sort((a, b) => b.dia - a.dia || b.inicio - a.inicio)
  const facturado = renglones.reduce((s, x) => s + x.precio, 0)
  return { desde, hasta, ...VACIA, turnos: renglones.length, facturado, paraElNegocio: facturado, renglones }
}

/** A quiénes atendió una persona (para "ve solo sus clientes"): los de su agenda, de la semana pasada a las dos que vienen. */
export function clientesDeLaAgenda(recursoId: string | undefined, turnosDelDia: (dia: number) => TurnoAgenda[]): Set<string> {
  const ids = new Set<string>()
  if (!recursoId) return ids
  for (let d = -7; d <= 14; d++) for (const t of turnosDelDia(d)) if (t.recursoId === recursoId) ids.add(t.clienteId)
  return ids
}

// ─── Con qué rol se mira el panel ────────────────────────────────────────────

/** "Ver el panel como…": una persona del equipo, o un rol sin nadie en particular. */
export interface VerComo { rolId: string; personaId?: string }

/** Lo que puede quien está mirando el panel. Sin `como` es el dueño: todo. */
export function puedeDe(como: VerComo | null, roles: Rol[]): (id: PermisoId) => Alcance {
  const rol = como ? roles.find(r => r.id === como.rolId) : null
  // Sin "ver como", el panel completo. Con un rol que no existe (una cuenta que no está en el equipo), nada.
  return id => (rol ? rol.permisos[id] ?? 'no' : como ? 'no' : 'todo')
}

/** El teléfono con los números tapados (quedan los dos últimos): para quien no puede ver cómo contactar. */
export const taparTelefono = (telefono: string) => telefono.replace(/\d(?=(?:\D*\d){2})/g, '•')
