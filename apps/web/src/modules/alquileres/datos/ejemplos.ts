// La demo, por subrubro: el negocio de ejemplo de cada uno de los veinte y lo
// que sus módulos ya tienen anotado. Sale del ejemplo de su modo (los mismos
// ids, así las reservas de ejemplo sirven), con sus nombres, sus precios y lo
// que ese negocio alquila de verdad.
import { sumarDias, type ISO } from '@/lib/reservas/fechas'
import { AHORA, HOY, NEGOCIOS_DEMO, CLIENTES, clientePorId, pagadoDe, reservasDe, rubroPorKey, type Cliente, type NegocioAlquiler, type Propiedad, type Reserva, type TipoPropiedad } from './index'
import { precioEstadia } from '@/lib/reservas/estadia'
import { armarSerie } from './series'
import { fidelidadDe, personasDe, usosDelPremio, visitasDe } from './fidelidad'
import type { ModulosElegidos } from './modulos'
import type { DatosDe, EstadoDe, Registro, TipoRegistro } from './registros'

/** Cuántos entran en cada unidad de ejemplo. */
const HUESPEDES: Record<string, number[]> = { hostel: [2, 4], depto: [2, 4], casa: [6, 4], quinta: [12, 4], camping: [6, 6] }

/** El subrubro con el que abre cada modo. */
export const RUBRO_DEFAULT = { cancha: 'canchas', bloque: 'salon-cumples', estadia: 'cabana' } as const

interface Molde { nombre: string; descripcion: string; unidades: [nombre: string, detalle: string, precio: number][]; extras?: [string, number][]; paquetes?: [string, number, number][]; tipo?: TipoPropiedad }
const MOLDES: Record<string, Molde> = {
  'salas-ensayo': { nombre: 'Sala Ruido', descripcion: 'Salas de ensayo acustizadas, con batería y equipos.', unidades: [['Sala A', 'Grande · hasta 8 músicos', 22000], ['Sala B', 'Mediana · hasta 5 músicos', 17000], ['Sala C', 'Dúos y solistas', 11000]], extras: [['Grabación de demo', 15000]] },
  boxes: { nombre: 'Consultorios del Centro', descripcion: 'Consultorios equipados por hora para profesionales.', unidades: [['Box 1', 'Camilla y lavatorio', 9000], ['Box 2', 'Escritorio y diván', 8000], ['Box 3', 'Amplio · dos ambientes', 11000]], extras: [] },
  estudio: { nombre: 'Estudio Claro', descripcion: 'Estudio de foto y grabación, con luces y asistente.', unidades: [['Estudio de foto', 'Ciclorama blanco · 60 m²', 38000], ['Cabina de audio', 'Voz y podcast', 24000]], extras: [['Asistente', 20000]] },
  cowork: { nombre: 'Punto Cowork', descripcion: 'Escritorios y salas para trabajar por hora.', unidades: [['Escritorio 1', 'Puesto individual', 3500], ['Escritorio 2', 'Puesto individual', 3500], ['Oficina privada', 'Hasta 4 personas', 14000]], extras: [] },
  'sala-reuniones': { nombre: 'Salas Tres Fronteras', descripcion: 'Salas de reuniones para empresas y capacitaciones.', unidades: [['Sala Iguazú', 'Hasta 12 personas · pantalla', 26000], ['Sala Paraná', 'Hasta 6 personas', 16000]], extras: [] },
  'salon-eventos': { nombre: 'Quinta Aurora Eventos', descripcion: 'Casamientos, quince y fiestas, con parque.', unidades: [['Salón Principal', 'Pista y barra · hasta 180', 0], ['Salón Jardín', 'Galería y parque · hasta 90', 0]], paquetes: [['Hasta 90 invitados', 90, 1900000], ['Hasta 180 invitados', 180, 3200000]], extras: [['DJ y luces', 380000], ['Barra de tragos', 450000]] },
  pelotero: { nombre: 'Saltarines', descripcion: 'Pelotero con entrada libre y cumpleaños.', unidades: [['Pelotero Selva', 'Hasta 40 chicos', 0], ['Pelotero Mini', 'Hasta 4 años', 0]], paquetes: [['Cumple hasta 20 chicos', 20, 260000], ['Cumple hasta 40 chicos', 40, 390000]], extras: [['Animador', 75000], ['Torta', 40000]] },
  quincho: { nombre: 'Quincho Los Lapachos', descripcion: 'Quincho con parrilla y pileta, por turno.', unidades: [['Quincho Grande', 'Parrilla y pileta · hasta 50', 0], ['Quincho Chico', 'Parrilla · hasta 20', 0]], paquetes: [['Turno completo', 50, 150000]], extras: [['Leña y carbón', 12000]] },
  auditorio: { nombre: 'Auditorio Yguazú', descripcion: 'Sala para charlas, cursos y jornadas de empresas.', unidades: [['Auditorio', 'Butacas · hasta 120', 0], ['Aula 1', 'Mesas móviles · hasta 35', 0]], paquetes: [['Medio día', 120, 320000]], extras: [['Técnico de sonido', 60000]] },
  casa: { nombre: 'Casa del Lago', descripcion: 'Dos casas con jardín para las vacaciones.', unidades: [['Casa del Lago', 'Para 6', 140000], ['Casa Chica', 'Para 4', 95000]], tipo: 'Casa' },
  depto: { nombre: 'Deptos Centro', descripcion: 'Departamentos por noche, a cuadras de la terminal.', unidades: [['Depto 2.º A', 'Para 2', 58000], ['Depto 5.º B', 'Para 4', 82000]], tipo: 'Departamento' },
  quinta: { nombre: 'Quinta El Descanso', descripcion: 'Quinta con parque, pileta y parrilla.', unidades: [['Quinta El Descanso', 'Para 12', 260000], ['Casa de huéspedes', 'Para 4', 110000]], tipo: 'Quinta' },
  hostel: { nombre: 'Hostel La Mochila', descripcion: 'Habitaciones por noche, con desayuno y patio.', unidades: [['Habitación doble', 'Baño privado', 52000], ['Habitación cuádruple', 'Baño compartido', 76000]], tipo: 'Habitación' },
  camping: { nombre: 'Camping Río Claro', descripcion: 'Parcelas con sombra, luz y parrilla junto al río.', unidades: [['Parcela 1', 'Sombra y luz', 24000], ['Parcela 2', 'Frente al río', 30000]] },
  'depto-mes': { nombre: 'Alquileres Benítez', descripcion: 'Departamentos por mes en el centro.', unidades: [['San Martín 240, 1.º A', '2 ambientes', 480000], ['San Martín 240, 3.º B', 'Monoambiente', 360000], ['Belgrano 85', '3 ambientes', 620000]], tipo: 'Departamento' },
  cochera: { nombre: 'Cocheras Brasil', descripcion: 'Cocheras cubiertas por mes.', unidades: [['Cochera 1', 'Cubierta', 75000], ['Cochera 2', 'Cubierta', 75000], ['Cochera 3', 'Cubierta · camioneta', 95000], ['Cochera 4', 'Descubierta', 55000]], tipo: 'Cochera' },
  'oficina-mes': { nombre: 'Oficinas Plaza', descripcion: 'Oficinas y consultorios por mes.', unidades: [['Oficina 101', '35 m²', 540000], ['Oficina 102', '22 m²', 390000], ['Consultorio 3', 'Con sala de espera', 450000]], tipo: 'Oficina' },
}

/** Opcionales que la demo muestra prendidos, para poder mirarlos. En un negocio real vienen apagados. */
const PRENDIDOS: Record<string, ModulosElegidos> = { canchas: { fidelidad: true, faltas: true }, cabana: { fidelidad: true, contratos: true, huecos: true }, casa: { fidelidad: true }, depto: { fidelidad: true } }

/** El negocio de ejemplo de un subrubro. */
export function negocioDeEjemplo(rubro: string): NegocioAlquiler {
  const n = elNegocio(rubro)
  return PRENDIDOS[n.rubro] ? { ...n, modulos: PRENDIDOS[n.rubro] } : n
}
function elNegocio(rubro: string): NegocioAlquiler {
  const r = rubroPorKey(rubro)
  const base = NEGOCIOS_DEMO[r.tipo]
  const m = MOLDES[r.key]
  if (!m) return base
  const n: NegocioAlquiler = { ...base, rubro: r.key, nombre: m.nombre, slug: r.key, descripcion: m.descripcion, bloqueos: [], calendariosExternos: [], ingresosExternos: [], ...(m.extras ? { extras: m.extras.map(([nombre, precio], i) => ({ id: `x${i + 1}`, nombre, precio })) } : {}) }
  if (r.tipo === 'cancha') return { ...n, reglasPrecio: [], unidades: m.unidades.map(([nombre, detalle, tarifaHora], i) => ({ id: `u${i + 1}`, nombre, detalle, tarifaHora, foto: '' })) }
  if (r.tipo === 'bloque') {
    return { ...n, fotoPortada: '', salones: m.unidades.map(([nombre, detalle], i) => {
      const s = base.salones[i]
      const paquetes = (m.paquetes ?? []).map(([p, hasta, precio], j) => ({ id: `${s.id}${j}`, nombre: p, hastaInvitados: hasta, precio: i === 0 ? precio : Math.round((precio * 0.7) / 1000) * 1000, incluye: [] }))
      return { ...s, nombre, detalle, capacidad: Math.max(...paquetes.map(p => p.hastaInvitados)), paquetes, fotos: [] }
    }) }
  }
  const porMes = r.key.endsWith('-mes') || r.key === 'cochera'
  return { ...n, propiedades: m.unidades.map(([nombre, descripcion, precio], i): Propiedad => {
    const p = base.propiedades[porMes ? 2 : i]
    const huespedes = HUESPEDES[r.key]?.[i] ?? p.huespedes
    return { ...p, id: `c${i + 1}`, huespedes, nombre, descripcion, tipo: m.tipo ?? p.tipo,
      ...(porMes ? { mensual: { precioMes: precio, minMeses: 1, maxMeses: 24, deposito: precio } } : { tarifa: { ...p.tarifa, precioNoche: precio, temporadas: [] } }) }
  }) }
}

/** Lo que se festeja o se hace en los rubros por bloque que no son de cumpleaños. */
const EVENTOS: Record<string, string[]> = {
  'salon-eventos': ['Casamiento de Mica y Fede', 'Quince de Abril', 'Bodas de plata', '50 años de Raúl', 'Fiesta de egresados'],
  quincho: ['Asado de fin de año', 'Reunión familiar', 'Cumple de Graciela', 'Despedida del trabajo'],
  auditorio: ['Capacitación de ventas', 'Jornada docente', 'Charla de seguridad', 'Asamblea de cooperativa'],
}
const conEvento = (rubro: string, l: Reserva[]): Reserva[] => (EVENTOS[rubro] ? l.map((r, i) => (r.evento ? { ...r, evento: { agasajado: EVENTOS[rubro][i % EVENTOS[rubro].length], invitados: r.evento.invitados } } : r)) : l)

// Los turnos fijos de ejemplo: [quién, teléfono, unidad, día (0 = lunes), hora, horas, precio acordado].
const FIJOS: Record<string, [string, string, string, number, number, number, number?][]> = {
  canchas: [['Los del Martes', '3757 55-1201', 'u1', 1, 21, 1], ['Pádel Mixto', '3757 55-1202', 'u3', 3, 20, 1, 34000]],
  'salas-ensayo': [['Los Nísperos', '3757 55-1203', 'u1', 2, 20, 2, 38000], ['Trío Yaguareté', '3757 55-1204', 'u2', 4, 19, 2]],
  boxes: [['Lic. Ana Duarte', '3757 55-1205', 'u2', 0, 9, 4, 28000], ['Kinesio Vera', '3757 55-1206', 'u1', 2, 14, 4]],
}
/** Quienes tienen un turno fijo de ejemplo: no están entre los clientes de siempre. */
export const CLIENTES_FIJOS: Cliente[] = Object.entries(FIJOS).flatMap(([rubro, l]) => l.map(([nombre, telefono], i) => ({ id: `kf-${rubro}-${i}`, nombre, telefono })))

/** Las series de ejemplo con las reservas que crearon: la misma cuenta que un turno fijo nuevo. */
function fijosDeEjemplo(n: NegocioAlquiler, reservas: Reserva[]) {
  const nuevas: Reserva[] = []
  const series = (FIJOS[n.rubro] ?? []).map(([clienteNombre, telefono, recursoId, dia, hora, horas, precio], i) => {
    const s = { recursoId, clienteNombre, telefono, dia, inicio: hora * 60, fin: (hora + horas) * 60, desde: sumarDias(HOY, -30), ...(precio ? { precio } : {}) }
    const a = armarSerie(n, [...reservas, ...nuevas], s, `kf-${n.rubro}-${i}`, HOY, `rf-${n.rubro}-${i}`)
    nuevas.push(...a.reservas)
    const { recursoId: _r, ...datos } = s
    void _r
    return { recursoId, datos: { ...datos, turnos: a.turnos } }
  })
  return { series, nuevas }
}

/** Lo que hace falta para mirar Fidelidad y Faltas: quien vuelve siempre, y quien reservó y no vino. */
function conHistoria(n: NegocioAlquiler, l: Reserva[]): Reserva[] {
  if (n.modulos?.faltas) {
    const pasadas = (id: string, k: number) => l.filter(r => r.clienteId === id && r.estado === 'completada').slice(-k).map(r => r.id)
    const noVino = new Set([...pasadas('k2', 2), ...pasadas('k4', 3)])
    const deAyer = new Set(l.filter(r => r.fecha === sumarDias(HOY, -1) && r.estado === 'completada' && !noVino.has(r.id)).slice(-3).map(r => r.id))
    return l.map(r => (noVino.has(r.id) ? { ...r, estado: 'cancelada', noVino: true, saldoPagado: false } : deAyer.has(r.id) ? { ...r, estado: 'confirmada', saldoPagado: false } : r))
  }
  // El que se alquila por mes va con su contrato, no con reservas sueltas.
  if (n.modulos?.contratos) l = l.filter(r => !r.meses)
  const p = n.propiedades[0]
  const vuelve = l.find(r => r.estado === 'confirmada' && (r.entrada ?? '') > HOY)
  if (!n.modulos?.fidelidad || !p || !vuelve) return l
  return [...[-300, -230, -170, -110, -60].map((d, i): Reserva => {
    const entrada = sumarDias(HOY, d), salida = sumarDias(entrada, 2 + (i % 2))
    return { id: `rh${i}`, unidadId: p.id, clienteId: vuelve.clienteId, estado: 'completada', creada: sumarDias(entrada, -20), entrada, salida, huespedes: 2, extras: [], total: precioEstadia(entrada, salida, p.tarifa).total, sena: 0, senaPagada: false, saldoPagado: true }
  }), ...l]
}

/** Alguien que avisó que no viene, para mirar Llenar huecos. */
const seCayo = (n: NegocioAlquiler): Reserva[] => {
  const r = { clienteId: 'k2', estado: 'cancelada' as const, creada: sumarDias(HOY, -6), extras: [], sena: 0, senaPagada: false, saldoPagado: false }
  if (n.rubro === 'canchas') return [{ ...r, id: 'rc-hoy', unidadId: 'u1', fecha: HOY, inicio: 1200, fin: 1260, total: 51800 }, { ...r, id: 'rc-jue', clienteId: 'k4', unidadId: 'u3', fecha: sumarDias(HOY, 5), inicio: 1260, fin: 1320, total: 41400 }]
  return []
}

/** Las reservas de ejemplo de un subrubro. Por mes no hay: se administra con contratos. */
export const reservasDeEjemplo = (rubro: string): Reserva[] => {
  const n = negocioDeEjemplo(rubro)
  if (n.propiedades.length > 0 && n.propiedades.every(p => p.modalidad === 'mes')) return []
  const base = [...conHistoria(n, conEvento(rubro, reservasDe(n))), ...seCayo(n)]
  return [...base, ...fijosDeEjemplo(n, base).nuevas]
}

// ─── Lo que ya anotaron los módulos ──────────────────────────────────────────

/** Los registros de ejemplo de un subrubro: fijos, iguales en el servidor y en el navegador. */
export function registrosDeEjemplo(rubro: string): Registro[] {
  const n = negocioDeEjemplo(rubro)
  const out: Registro[] = []
  const reg = <T extends TipoRegistro>(tipo: T, estado: EstadoDe<T>, datos: DatosDe[T], de: { recursoId?: string; reservaId?: string; fecha?: ISO } = {}) => {
    const r = { id: `g-${rubro}-${out.length + 1}`, tipo, estado, datos, version: 1, creado: `${HOY}T12:00:00.000Z`, ...de }
    out.push(r as unknown as Registro)
    return r.id
  }
  const reservas = reservasDeEjemplo(rubro).filter(r => r.estado === 'confirmada' || r.estado === 'pendiente')
  const dia = (r: Reserva) => r.entrada ?? r.fecha ?? HOY
  const proximas = reservas.filter(r => (r.salida ?? dia(r)) >= HOY).sort((a, b) => dia(a).localeCompare(dia(b)) || (a.inicio ?? 0) - (b.inicio ?? 0))
  const [p1, p2] = proximas
  const quien = (r: Reserva) => clientePorId(r.clienteId)?.nombre ?? '—'
  const mes = HOY.slice(0, 7)

  for (const s of FIJOS[n.rubro] ? fijosDeEjemplo(n, reservasDe(n)).series : []) reg('serie', 'activa', s.datos, { recursoId: s.recursoId })
  const productos = (lista: [string, number][]) => lista.map(([nombre, precio]) => reg('producto', 'activo', { nombre, precio }))
  const cargo = (r: Reserva | undefined, concepto: string, cantidad: number, precio: number, pagado = false) => { if (r) reg('cargo', 'abierto', { concepto, cantidad, precio, pagado, ...(pagado ? { metodo: 'EFECTIVO' as const } : {}) }, { reservaId: r.id, fecha: HOY }) }
  const equipos = (lista: [string, number, number][]) => {
    const ids = lista.map(([nombre, cantidad, precio]) => reg('equipo', 'activo', { nombre, cantidad, precio }))
    if (p1) reg('uso', 'pedido', { equipoId: ids[0], cantidad: 1 }, { reservaId: p1.id })
    if (p2) reg('uso', 'pedido', { equipoId: ids[1], cantidad: 1 }, { reservaId: p2.id })
  }
  const hoja = (r: Reserva | undefined, campos: Record<string, string>, tareas: string[]) => { if (r) reg('hoja', 'abierta', { campos, tareas: tareas.map((texto, i) => ({ id: `t${i}`, texto, hecha: i === 0 })) }, { reservaId: r.id }) }
  const limpieza = () => { if (n.propiedades[0]) reg('limpieza', 'pendiente', { quien: 'Rosa', telefono: '3757 55-0177', hora: 11 * 60, nota: 'Cambiar toallas y sábanas' }, { recursoId: n.propiedades[0].id, fecha: HOY }) }
  const guia = () => { if (n.propiedades[0]) reg('guia', 'activa', { llegada: `${n.direccion}. Entrando por el portón verde, a la derecha.`, wifi: 'Huespedes', claveWifi: 'bienvenidos2026', acceso: 'La llave está en la caja de la entrada. Código 4821.', normas: 'Sin fiestas. Silencio de 23 a 8.', contacto: `${n.equipo[0]?.nombre} · ${n.telefono}`, recomendaciones: 'La feria del centro, los sábados a la tarde.' }, { recursoId: n.propiedades[0].id }) }
  const gasto = (concepto: string, categoria: string, monto: number, i = 0) => reg('gasto', 'activo', { concepto, categoria, monto }, { fecha: sumarDias(HOY, -3 * (i + 1)), ...(n.propiedades[i] ? { recursoId: n.propiedades[i].id } : {}) })
  const huesped = (nombre: string, documento: string, nacionalidad: string, vehiculo?: string) => { if (p1 && out.filter(x => x.tipo === 'huesped').length < (p1.huespedes ?? 1)) reg('huesped', 'activo', { nombre, documento, nacionalidad, ...(vehiculo ? { vehiculo } : {}) }, { reservaId: p1.id }) }
  const inventario = (items: [string, number][]) => {
    for (const u of n.salones.length ? [n.salones[0].id] : n.propiedades.map(x => x.id)) reg('inventario', 'activo', { items: items.map(([nombre, cantidad], i) => ({ id: `i${i}`, nombre, cantidad })) }, { recursoId: u })
    if (p1) reg('entrega', 'entregado', { deposito: 80000, metodo: 'EFECTIVO', recibidoEl: HOY, faltantes: [], descuento: 0 }, { reservaId: p1.id })
  }
  const presupuesto = (estado: EstadoDe<'presupuesto'>, clienteNombre: string, evento: string, invitados: number, items: [string, number, number][], empresa?: string) =>
    reg('presupuesto', estado, { clienteNombre, telefono: '3757 55-0188', evento, invitados, ...(empresa ? { empresa, cuit: '30-00000000-0' } : {}), items: items.map(([concepto, cantidad, precio], i) => ({ id: `p${i}`, concepto, cantidad, precio })), vence: sumarDias(HOY, 7) }, { fecha: sumarDias(HOY, 42) })
  const contrato = (i: number, inquilino: string, meses: number, debe: number, extra: Partial<DatosDe['contrato']> = {}) => {
    const p = n.propiedades[i]
    if (!p?.mensual) return
    const inicioMes = (() => { let [a, m] = mes.split('-').map(Number); m -= meses; while (m < 1) { m += 12; a-- } return `${a}-${String(m).padStart(2, '0')}` })()
    const monto = p.mensual.precioMes
    // El que lleva ocho meses o más ya tuvo un aumento, a los cuatro.
    const subio = meses >= 8 ? sumarDias(`${inicioMes}-15`, 122).slice(0, 7) : null
    const antes = Math.round(monto * 0.84 / 1000) * 1000
    const pagos: DatosDe['contrato']['pagos'] = []
    for (let k = 0, per = inicioMes; per <= mes; k++) {
      if (k <= meses - debe) pagos.push({ id: `c${i}${k}`, periodo: per, monto: subio && per < subio ? antes : monto, metodo: 'TRANSFERENCIA', fecha: `${per}-05` })
      const [a, m] = per.split('-').map(Number)
      per = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
    }
    reg('contrato', 'vigente', { inquilino, telefono: '3757 55-01' + (60 + i), inicio: `${inicioMes}-01`, diaPago: 10, precios: subio ? [{ desde: inicioMes, monto: antes }, { desde: subio, monto }] : [{ desde: inicioMes, monto }], cadaMeses: 4, indice: 'IPC', deposito: monto, pagos, ...extra }, { recursoId: p.id })
  }

  switch (n.rubro) {
    case 'canchas': {
      // En un mes de demo todos juntan de más: casi todos ya usaron los suyos, y a dos les queda uno listo.
      const todas = reservasDeEjemplo(rubro)
      const regla = fidelidadDe(n)
      const visitas = visitasDe(todas, CLIENTES, HOY, AHORA)
      for (const [i, c] of CLIENTES.slice(0, 8).entries()) {
        for (;;) {
          const p = personasDe(n, visitas, out, todas, HOY).find(x => x.id === c.id)
          if (!p || p.premios <= (i % 4 === 0 ? 1 : 0)) break
          const usos = usosDelPremio(p.saldo, regla.cada)
          const en = p.saldo.at(-1)!.reservaId
          if (usos.some(u => u.reservaId === en)) break
          reg('premio', 'usado', { clienteId: c.id, clienteNombre: c.nombre, descuento: n.unidades[0].tarifaHora, usos }, { reservaId: en })
        }
      }
      // Desde el sitio: una quiere el pádel que se liberó; el otro, una hora que sigue tomada.
      reg('espera', 'esperando', { inicio: 1260, fin: 1320, nombre: 'Rocío Benítez', telefono: '3757 55-1301' }, { recursoId: 'u3', fecha: sumarDias(HOY, 5) })
      reg('espera', 'esperando', { inicio: 1140, fin: 1200, nombre: 'Diego Sosa', telefono: '3757 55-1302' }, { recursoId: 'u1', fecha: HOY })
      productos([['Agua', 1800], ['Gaseosa', 2800], ['Cerveza', 4000], ['Alquiler de paletas', 5000]])
      cargo(p1, 'Gaseosa', 3, 2800); cargo(p1, 'Agua', 2, 1800, true)
      if (p1) { const parte = Math.round((p1.total - pagadoDe(p1)) / 10); reg('jugadores', 'abierto', { jugadores: Array.from({ length: 10 }, (_, i) => ({ id: `j${i}`, nombre: i === 0 ? quien(p1) : ['Nico', 'Lucas', 'Mariano', 'Fede', 'Seba', 'Gonza', 'Tomi', 'Rodri', 'Dani'][i - 1], monto: parte, pagado: false })) }, { reservaId: p1.id }) }
      break
    }
    case 'salas-ensayo':
      equipos([['Amplificador de bajo', 2, 4000], ['Teclado', 1, 6000], ['Micrófono', 6, 1500]])
      reg('pack', 'activo', { clienteNombre: 'Los Nísperos', telefono: '3757 55-1203', nombre: '10 horas', horas: 10, precio: 180000, pagado: true, metodo: 'TRANSFERENCIA', vence: sumarDias(HOY, 60), usos: [{ id: 'h1', fecha: sumarDias(HOY, -7), horas: 2 }, { id: 'h2', fecha: sumarDias(HOY, -14), horas: 2 }] })
      break
    case 'estudio':
      equipos([['Flash con softbox', 3, 9000], ['Fondo de papel', 2, 12000], ['Micrófono de condensador', 2, 8000]])
      hoja(p1, { tipo: 'Producto', personas: '3', contacto: p1 ? quien(p1) : '' }, ['Montar fondo blanco', 'Probar luces', 'Agua y café']); break
    case 'cowork':
      reg('pack', 'activo', { clienteNombre: 'Camila López', telefono: '3757 55-1105', nombre: 'Plan 20 horas', horas: 20, precio: 60000, pagado: true, metodo: 'MERCADOPAGO', vence: sumarDias(HOY, 16), usos: [{ id: 'h1', fecha: sumarDias(HOY, -2), horas: 6 }, { id: 'h2', fecha: sumarDias(HOY, -5), horas: 5 }] })
      reg('pack', 'activo', { clienteNombre: 'Mateo Díaz', telefono: '3757 55-1106', nombre: 'Pack 10 horas', horas: 10, precio: 32000, pagado: false, vence: sumarDias(HOY, 3), usos: [{ id: 'h3', fecha: sumarDias(HOY, -1), horas: 9 }] }); break
    case 'sala-reuniones':
      equipos([['Proyector', 1, 8000], ['Micrófono inalámbrico', 2, 5000], ['Rotafolio', 2, 3000]]); productos([['Café por persona', 2500], ['Desayuno por persona', 7000]])
      hoja(p1, { personas: '10', armado: 'Mesa en U', empresa: 'Yerbatera del Este' }, ['Armar mesa en U', 'Probar pantalla', 'Café para 10']); cargo(p1, 'Café por persona', 10, 2500); break
    case 'salon-cumples': case 'pelotero':
      productos([['Agua', 1800], ['Gaseosa grande', 6000], ['Pizza', 14000]]); cargo(p1, 'Pizza', 4, 14000)
      hoja(p1, { menu: 'Panchos y pizza', alergias: 'Un invitado celíaco', tematica: 'Dinosaurios', llegada: 'La torta la trae la familia' }, ['Inflar globos', 'Separar menú sin TACC', 'Preparar mesa dulce'])
      if (n.rubro === 'pelotero') {
        reg('entrada', 'adentro', { nombre: 'Benja y Lola', telefono: '3757 55-1210', cantidad: 2, precio: 16000, pagado: true, metodo: 'EFECTIVO', ingreso: AHORA - 50, duracionMin: 60, nota: 'Mamá: Carla' }, { fecha: HOY })
        reg('entrada', 'adentro', { nombre: 'Thiago', cantidad: 1, precio: 8000, pagado: false, ingreso: AHORA - 15, duracionMin: 60 }, { fecha: HOY })
        reg('entrada', 'salio', { nombre: 'Emma', cantidad: 1, precio: 8000, pagado: true, metodo: 'MERCADOPAGO', ingreso: AHORA - 100, duracionMin: 60, salida: AHORA - 38 }, { fecha: HOY })
      }
      break
    case 'salon-eventos':
      presupuesto('enviado', 'Julieta y Marcos', 'Casamiento', 150, [['Salón Principal', 1, 3200000], ['DJ y luces', 1, 380000]]); presupuesto('consulta', 'Familia Acuña', 'Quince de Mora', 110, []); presupuesto('aceptado', 'Brenda Ojeda', '50 años', 80, [['Salón Jardín', 1, 1330000]])
      hoja(p1, { menu: 'Recepción, plato y mesa dulce', alergias: '2 celíacos, 1 vegano', proveedores: 'DJ Leo 3757 55-0190 · Flores Abril', cronograma: '21 recepción · 23 cena · 1 vals' }, ['Confirmar DJ', 'Mesas con mantel blanco', 'Prueba de sonido'])
      if (p1) { const ya = pagadoDe(p1); const falta = p1.total - ya; const c = Math.floor(falta / 2); reg('plan', 'abierto', { cuotas: [...(ya ? [{ id: 'q1', vence: sumarDias(HOY, -20), monto: ya, pagada: true, metodo: 'TRANSFERENCIA' as const, pagadaEl: sumarDias(HOY, -21) }] : []), { id: 'q2', vence: sumarDias(HOY, 3), monto: c, pagada: false }, { id: 'q3', vence: sumarDias(HOY, 20), monto: falta - c, pagada: false }] }, { reservaId: p1.id }) }
      break
    case 'quincho': inventario([['Platos', 50], ['Vasos', 50], ['Cubiertos (juegos)', 50], ['Sillas', 48], ['Mesas', 8]]); break
    case 'auditorio':
      presupuesto('enviado', 'Laura Sosa', 'Capacitación de ventas', 90, [['Auditorio, medio día', 2, 320000], ['Técnico de sonido', 2, 60000]], 'Cooperativa Norte')
      equipos([['Proyector', 2, 15000], ['Micrófono inalámbrico', 4, 6000], ['Grabación', 1, 45000]]); hoja(p1, { armado: 'Auditorio', personas: '90', empresa: 'Cooperativa Norte' }, ['Acomodar 90 sillas', 'Probar proyector', 'Agua en el atril']); break
    case 'casa': case 'quinta': limpieza(); guia(); inventario([['Platos', 12], ['Copas', 12], ['Sábanas (juegos)', 6], ['Reposeras', 6]]); break
    case 'depto': limpieza(); guia(); huesped('Ariel Costa', '30.111.222', 'Argentina'); gasto('Expensas de noviembre', 'Expensas', 68000); gasto('Luz', 'Servicios', 24500, 1); break
    case 'cabana': contrato(2, 'Brenda Ojeda', 2, 1); limpieza(); guia(); productos([['Bolsa de leña', 6000], ['Desayuno', 9000], ['Salida tarde', 20000]]); cargo(p1, 'Bolsa de leña', 2, 6000); gasto('Arreglo de bomba', 'Mantenimiento', 85000); gasto('Artículos de limpieza', 'Limpieza', 32000, 1); break
    case 'hostel': limpieza(); guia(); huesped('Marie Laurent', 'AB123456', 'Francia'); huesped('Diego Ruiz', '33.222.111', 'Argentina'); productos([['Cerveza', 4000], ['Lavado de ropa', 9000], ['Cena', 12000]]); cargo(p1, 'Cerveza', 2, 4000); cargo(p2, 'Lavado de ropa', 1, 9000, true); break
    case 'camping':
      huesped('Familia Ortiz (titular)', '28.333.444', 'Argentina', 'AB 123 CD'); productos([['Bolsa de leña', 5000], ['Hielo', 3000]]); cargo(p1, 'Bolsa de leña', 2, 5000)
      reg('entrada', 'adentro', { nombre: 'Familia Rojas', cantidad: 5, precio: 30000, pagado: true, metodo: 'EFECTIVO', ingreso: 9 * 60 + 30, nota: 'Auto AC 456 EF' }, { fecha: HOY }); break
    case 'depto-mes': contrato(0, 'Lucía Fernández', 11, 0, { fin: sumarDias(HOY, 400), garante: 'Pedro Fernández · 3757 55-0195' }); contrato(1, 'Matías Rolón', 4, 1, { fin: sumarDias(HOY, 40), expensas: [{ desde: mes, monto: 45000 }] }); reg('arreglo', 'pendiente', { titulo: 'Pierde el calefón', detalle: 'Avisó Matías por WhatsApp', quien: 'Gasista Sosa' }, { recursoId: 'c2', fecha: sumarDias(HOY, -2) }); gasto('Expensas extraordinarias', 'Expensas', 45000); break
    case 'cochera': contrato(0, 'Sergio Báez', 9, 0, { patente: 'AB 123 CD' }); contrato(1, 'Nadia Ferro', 3, 2, { patente: 'AF 555 GH' }); contrato(2, 'Fletes Mbarigüí', 5, 1, { patente: 'KJH 210' }); break
    case 'oficina-mes': contrato(0, 'Estudio Paredes', 11, 0, { fin: sumarDias(HOY, 50), documento: '30-00000000-0' }); contrato(1, 'Diseño Ñandú', 2, 1); gasto('Limpieza de áreas comunes', 'Limpieza', 60000); reg('arreglo', 'encurso', { titulo: 'Aire acondicionado sin frío', quien: 'Clima Norte', costo: 55000 }, { recursoId: 'c1', fecha: sumarDias(HOY, -4) }); break
  }
  return out
}
