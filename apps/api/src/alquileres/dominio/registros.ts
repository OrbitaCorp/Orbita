// Lo que guarda cada módulo de Alquileres (un consumo, una entrada, un contrato): qué forma tiene `datos` según el
// tipo, qué estados admite y cuáles hay uno solo por reserva o por unidad. Dice lo mismo que
// apps/web/src/modules/alquileres/datos/registros.ts: si cambia uno, cambia el otro.
//
// Es una lista blanca: un campo que no está acá no se guarda (se saca sin decir nada, como hace el ValidationPipe),
// y uno que está mal se rechaza con un motivo para mostrar. Sin base y sin reloj: todo entra por parámetro.
import { diaDeSemana, esFecha, MINUTOS_DIA, sumarDias } from '../../reservas/dominio/tiempo';

export const METODOS = ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'MERCADOPAGO', 'OTRO'] as const;
export type Metodo = (typeof METODOS)[number];

/** Los estados de cada tipo. El primero es con el que nace si no se dice otro. */
export const ESTADOS = {
  serie: ['activa', 'terminada'],
  jugadores: ['abierto'],
  producto: ['activo'],
  cargo: ['abierto'],
  equipo: ['activo'],
  uso: ['pedido', 'devuelto', 'roto'],
  pack: ['activo'],
  hoja: ['abierta', 'lista'],
  presupuesto: ['consulta', 'enviado', 'aceptado', 'perdido'],
  plan: ['abierto'],
  inventario: ['activo'],
  entrega: ['pendiente', 'entregado', 'cerrado'],
  entrada: ['adentro', 'salio'],
  limpieza: ['pendiente', 'lista'],
  guia: ['activa'],
  huesped: ['activo'],
  gasto: ['activo'],
  contrato: ['vigente', 'terminado'],
  arreglo: ['pendiente', 'encurso', 'resuelto'],
  premio: ['usado'],
  ficha: ['activa'],
  llave: ['entregada', 'devuelta'],
  oferta: ['abierta', 'tomada'],
  espera: ['esperando', 'cerrada'],
} as const satisfies Record<string, readonly string[]>;
export type TipoRegistro = keyof typeof ESTADOS;
export const TIPOS = Object.keys(ESTADOS) as TipoRegistro[];
export const esTipo = (x: unknown): x is TipoRegistro => typeof x === 'string' && Object.prototype.hasOwnProperty.call(ESTADOS, x);
export const estadoValido = (tipo: TipoRegistro, estado: string): boolean => (ESTADOS[tipo] as readonly string[]).includes(estado);

/**
 * Lo que vuelve siempre en la lista del panel, por vieja que sea su fecha: lo que sigue sin cerrar, los contratos y los
 * packs, y todos los huéspedes (son datos personales: el dueño tiene que poder verlos y borrarlos siempre). Un gasto
 * está 'activo' toda la vida y no por eso está pendiente: ese sí se corta por fecha. Lo que está sin cobrar se suma
 * aparte, por `pagado` (AlquileresRegistrosService.listar).
 */
export const VUELVEN_SIEMPRE: Partial<Record<TipoRegistro, string[]>> = {
  serie: ['activa'], uso: ['pedido', 'roto'], hoja: ['abierta'], presupuesto: ['consulta', 'enviado'], entrega: ['pendiente', 'entregado'],
  entrada: ['adentro'], limpieza: ['pendiente'], contrato: ['vigente', 'terminado'], arreglo: ['pendiente', 'encurso'],
  pack: ['activo'], huesped: ['activo'],
};

export const UNICO_POR: Partial<Record<TipoRegistro, 'reserva' | 'recurso' | 'recurso-fecha' | 'cliente'>> = {
  jugadores: 'reserva', hoja: 'reserva', plan: 'reserva', entrega: 'reserva', inventario: 'recurso', guia: 'recurso', limpieza: 'recurso-fecha', premio: 'reserva', ficha: 'cliente', llave: 'reserva',
};

export interface TurnoDeSerie { fecha: string; reservaId?: string; motivo?: string }
export interface DatosSerie {
  clienteNombre: string; telefono: string;
  /** 0 = lunes … 6 = domingo, como el panel. OJO: no es el diaDeSemana del motor (0 = domingo). */
  dia: number;
  inicio: number; fin: number; desde: string; hasta?: string;
  /** Lo acordado por turno; sin precio, el de la cancha. */
  precio?: number;
  turnos: TurnoDeSerie[];
}
export interface DatosGuia { llegada: string; wifi: string; claveWifi: string; acceso: string; normas: string; contacto: string; recomendaciones: string }

export type Datos = Record<string, unknown>;
export type Resultado<T> = { ok: true; valor: T } | { ok: false; motivo: string };

/** Cuánto puede ocupar `datos`, serializado. */
export const MAXIMO_DATOS = 30_000;
const MONTO_MAXIMO = 1_000_000_000;

class Invalido extends Error {}
const mal = (motivo: string): never => { throw new Invalido(motivo); };

// ─── Las piezas ──────────────────────────────────────────────────────────────
// Cada una lee un campo y lo devuelve limpio, o corta con el motivo. `nombre` es cómo se le dice a quien lo cargó.
// null y el texto vacío en algo opcional es lo mismo que no mandarlo.

const objeto = (x: unknown, nombre: string): Datos => (x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Datos) : mal(`Revisá ${nombre}: no se entiende lo que llegó.`));
const vacio = (x: unknown) => x === undefined || x === null || x === '';

function texto(x: unknown, nombre: string, maximo: number): string {
  if (typeof x !== 'string' || !x.trim()) return mal(`Falta ${nombre}.`);
  return textoLibre(x, nombre, maximo);
}
/** Puede estar vacío, pero el campo queda siempre. */
function textoLibre(x: unknown, nombre: string, maximo: number): string {
  if (vacio(x)) return '';
  if (typeof x !== 'string') return mal(`Revisá ${nombre}.`);
  const t = x.trim();
  return t.length > maximo ? mal(`Es demasiado largo ${nombre}: hasta ${maximo} caracteres.`) : t;
}
const textoOpcional = (x: unknown, nombre: string, maximo: number) => textoLibre(x, nombre, maximo) || undefined;

function entero(x: unknown, nombre: string, minimo: number, maximo: number): number {
  if (vacio(x)) return mal(`Falta ${nombre}.`);
  if (typeof x !== 'number' || !Number.isInteger(x) || x < minimo || x > maximo) return mal(`Revisá ${nombre}: tiene que ser un número entero de ${minimo} a ${maximo}.`);
  return x;
}
const enteroOpcional = (x: unknown, nombre: string, minimo: number, maximo: number) => (vacio(x) ? undefined : entero(x, nombre, minimo, maximo));
function plata(x: unknown, nombre: string): number {
  if (vacio(x)) return mal(`Falta ${nombre}.`);
  if (typeof x !== 'number' || !Number.isInteger(x) || x < 0 || x > MONTO_MAXIMO) return mal(`Revisá ${nombre}: va en pesos, sin centavos y sin signo menos.`);
  return x;
}
const plataOpcional = (x: unknown, nombre: string) => (vacio(x) ? undefined : plata(x, nombre));
/** Las horas de un pack, de a cuartos de hora. */
function horas(x: unknown, nombre: string): number {
  if (typeof x !== 'number' || !Number.isFinite(x) || x <= 0 || x > 10_000 || !Number.isInteger(x * 4)) return mal(`Revisá ${nombre}: van de a cuartos de hora (0,25).`);
  return x;
}
const cierto = (x: unknown, nombre: string): boolean => (vacio(x) ? false : typeof x === 'boolean' ? x : mal(`Revisá ${nombre}.`));
const fecha = (x: unknown, nombre: string): string => (vacio(x) ? mal(`Falta ${nombre}.`) : esFecha(x) ? x : mal(`Revisá ${nombre}: esa fecha no existe.`));
const fechaOpcional = (x: unknown, nombre: string) => (vacio(x) ? undefined : fecha(x, nombre));
const mes = (x: unknown, nombre: string): string => (typeof x === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(x) ? x : mal(`Revisá ${nombre}: tiene que ser un mes (AAAA-MM).`));
const metodo = (x: unknown): Metodo => ((METODOS as readonly unknown[]).includes(x) ? (x as Metodo) : mal('Elegí cómo pagó.'));
const metodoOpcional = (x: unknown) => (vacio(x) ? undefined : metodo(x));
const referencia = (x: unknown, nombre: string): string => (typeof x === 'string' && /^[\w:-]{1,60}$/.test(x) ? x : mal(`Falta ${nombre}.`));
const referenciaOpcional = (x: unknown, nombre: string) => (vacio(x) ? undefined : referencia(x, nombre));

function lista<T>(x: unknown, nombre: string, maximo: number, leer: (o: Datos) => T): T[] {
  if (vacio(x)) return [];
  if (!Array.isArray(x)) return mal(`Revisá ${nombre}.`);
  if (x.length > maximo) return mal(`Son demasiados: ${nombre} llega hasta ${maximo}.`);
  return x.map((o) => leer(objeto(o, nombre)));
}
/** Una lista cuyos renglones llevan `id` (el panel los marca o los borra por él): no se puede repetir. */
function listaConId<T extends { id: string }>(x: unknown, nombre: string, maximo: number, leer: (o: Datos) => Omit<T, 'id'>): T[] {
  const filas = lista(x, nombre, maximo, (o) => ({ id: referencia(o.id, `el id en ${nombre}`), ...leer(o) }) as T);
  return new Set(filas.map((f) => f.id)).size === filas.length ? filas : mal(`Hay renglones repetidos en ${nombre}.`);
}

/** Sin las claves `undefined`: lo que se guarda y se compara es lo que hay. */
const sinHuecos = (o: Datos): Datos => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const pago = (d: Datos) => ({ pagado: cierto(d.pagado, 'si está pagado'), metodo: metodoOpcional(d.metodo) });
const persona = (d: Datos) => ({ clienteNombre: texto(d.clienteNombre, 'el nombre', 120), telefono: textoLibre(d.telefono, 'el teléfono', 40) });

// ─── Cada tipo ───────────────────────────────────────────────────────────────

const LEER: Record<TipoRegistro, (d: Datos) => Datos> = {
  serie: (d) => {
    const inicio = entero(d.inicio, 'la hora de inicio', 0, MINUTOS_DIA - 1);
    const fin = entero(d.fin, 'la hora de fin', 1, MINUTOS_DIA);
    if (fin <= inicio) mal('La hora de fin tiene que ser después de la de inicio.');
    const desde = fecha(d.desde, 'desde cuándo');
    const hasta = fechaOpcional(d.hasta, 'hasta cuándo');
    return {
      ...persona(d), dia: entero(d.dia, 'el día de la semana', 0, 6), inicio, fin, desde, hasta, precio: plataOpcional(d.precio, 'el precio'),
      turnos: lista(d.turnos, 'los turnos', 400, (t) => sinHuecos({ fecha: fecha(t.fecha, 'la fecha del turno'), reservaId: referenciaOpcional(t.reservaId, 'la reserva'), motivo: textoOpcional(t.motivo, 'el motivo', 300) })),
    };
  },
  jugadores: (d) => ({
    jugadores: listaConId(d.jugadores, 'los jugadores', 60, (j) => sinHuecos({ nombre: textoLibre(j.nombre, 'el nombre', 80), monto: plata(j.monto, 'lo que pone cada uno'), ...pago(j) })),
  }),
  producto: (d) => ({ nombre: texto(d.nombre, 'el nombre', 120), precio: plata(d.precio, 'el precio') }),
  // El cargo guarda el concepto y el precio del momento: `productoId` es solo de dónde salió, y puede ya no existir.
  cargo: (d) => ({ concepto: texto(d.concepto, 'qué es', 160), cantidad: entero(d.cantidad, 'la cantidad', 1, 10_000), precio: plata(d.precio, 'el precio'), ...pago(d), productoId: referenciaOpcional(d.productoId, 'el producto') }),
  equipo: (d) => ({ nombre: texto(d.nombre, 'el nombre', 120), cantidad: entero(d.cantidad, 'cuántos hay', 0, 10_000), precio: plata(d.precio, 'el precio') }),
  uso: (d) => ({ equipoId: referencia(d.equipoId, 'elegir el equipo'), cantidad: entero(d.cantidad, 'la cantidad', 1, 10_000) }),
  pack: (d) => ({
    ...persona(d), nombre: texto(d.nombre, 'el nombre del pack', 120), horas: horas(d.horas, 'las horas del pack'), precio: plata(d.precio, 'el precio'), ...pago(d), vence: fechaOpcional(d.vence, 'el vencimiento'),
    usos: listaConId(d.usos, 'los usos', 200, (u) => sinHuecos({ fecha: fecha(u.fecha, 'la fecha del uso'), horas: horas(u.horas, 'las horas usadas'), reservaId: referenciaOpcional(u.reservaId, 'la reserva') })),
  }),
  hoja: (d) => {
    const campos = Object.entries(vacio(d.campos) ? {} : objeto(d.campos, 'los datos de la hoja'));
    if (campos.length > 60) mal('La hoja tiene demasiados datos: hasta 60.');
    return {
      campos: Object.fromEntries(campos.map(([k, v]) => [k.length > 60 || k === '__proto__' ? mal('Un dato de la hoja tiene un nombre que no sirve.') : k, textoLibre(v, 'un dato de la hoja', 2_000)])),
      tareas: listaConId(d.tareas, 'las tareas', 100, (t) => ({ texto: texto(t.texto, 'qué hay que hacer', 200), hecha: cierto(t.hecha, 'si está hecha') })),
    };
  },
  presupuesto: (d) => ({
    ...persona(d), empresa: textoOpcional(d.empresa, 'la empresa', 120), cuit: textoOpcional(d.cuit, 'el CUIT', 20), evento: textoLibre(d.evento, 'qué evento es', 160), invitados: enteroOpcional(d.invitados, 'cuántos invitados', 0, 100_000),
    items: listaConId(d.items, 'los renglones', 60, (i) => ({ concepto: texto(i.concepto, 'qué es el renglón', 160), cantidad: entero(i.cantidad, 'la cantidad', 0, 100_000), precio: plata(i.precio, 'el precio') })),
    vence: fechaOpcional(d.vence, 'hasta cuándo vale'), notas: textoOpcional(d.notas, 'la nota', 2_000),
  }),
  plan: (d) => ({
    cuotas: listaConId(d.cuotas, 'las cuotas', 60, (c) => sinHuecos({ vence: fecha(c.vence, 'cuándo vence la cuota'), monto: plata(c.monto, 'el monto de la cuota'), pagada: cierto(c.pagada, 'si está pagada'), metodo: metodoOpcional(c.metodo), pagadaEl: fechaOpcional(c.pagadaEl, 'cuándo se pagó') })),
  }),
  inventario: (d) => ({ items: listaConId(d.items, 'las cosas', 200, (i) => ({ nombre: texto(i.nombre, 'el nombre', 80), cantidad: entero(i.cantidad, 'la cantidad', 0, 10_000) })) }),
  entrega: (d) => ({
    deposito: plata(d.deposito ?? 0, 'el depósito'), metodo: metodoOpcional(d.metodo), recibidoEl: fechaOpcional(d.recibidoEl, 'cuándo se recibió'),
    faltantes: lista(d.faltantes, 'lo que falta', 200, (f) => ({ nombre: texto(f.nombre, 'qué falta', 80), cantidad: entero(f.cantidad, 'la cantidad', 1, 10_000) })),
    descuento: plata(d.descuento ?? 0, 'el descuento'), motivo: textoOpcional(d.motivo, 'el motivo', 500), devueltoEl: fechaOpcional(d.devueltoEl, 'cuándo se devolvió'),
  }),
  // Quien entra a la noche puede salir pasada la medianoche: la salida sigue contando desde las 00:00 del día en que entró.
  entrada: (d) => ({
    nombre: texto(d.nombre, 'el nombre', 120), telefono: textoOpcional(d.telefono, 'el teléfono', 40), cantidad: entero(d.cantidad, 'cuántos entran', 1, 1_000), precio: plata(d.precio, 'el precio'), ...pago(d),
    ingreso: entero(d.ingreso, 'la hora de entrada', 0, MINUTOS_DIA), duracionMin: enteroOpcional(d.duracionMin, 'cuánto se queda', 1, 7 * MINUTOS_DIA), salida: enteroOpcional(d.salida, 'la hora de salida', 0, 7 * MINUTOS_DIA), nota: textoOpcional(d.nota, 'la nota', 500),
  }),
  limpieza: (d) => ({ quien: textoOpcional(d.quien, 'quién limpia', 80), telefono: textoOpcional(d.telefono, 'el teléfono', 40), hora: enteroOpcional(d.hora, 'la hora', 0, MINUTOS_DIA), nota: textoOpcional(d.nota, 'la nota', 500) }),
  guia: (d) => ({
    llegada: textoLibre(d.llegada, 'cómo llegar', 2_000), wifi: textoLibre(d.wifi, 'el nombre del wifi', 120), claveWifi: textoLibre(d.claveWifi, 'la clave del wifi', 120), acceso: textoLibre(d.acceso, 'cómo entrar', 2_000),
    normas: textoLibre(d.normas, 'las normas', 3_000), contacto: textoLibre(d.contacto, 'el contacto', 500), recomendaciones: textoLibre(d.recomendaciones, 'las recomendaciones', 4_000),
  }),
  huesped: (d) => ({
    nombre: texto(d.nombre, 'el nombre', 120), documento: textoLibre(d.documento, 'el documento', 40), nacionalidad: textoLibre(d.nacionalidad, 'la nacionalidad', 60),
    nacimiento: fechaOpcional(d.nacimiento, 'la fecha de nacimiento'), domicilio: textoOpcional(d.domicilio, 'el domicilio', 200), vehiculo: textoOpcional(d.vehiculo, 'el vehículo', 60),
  }),
  gasto: (d) => ({ concepto: texto(d.concepto, 'en qué se gastó', 160), categoria: textoLibre(d.categoria, 'la categoría', 60), monto: plata(d.monto, 'el monto'), arregloId: referenciaOpcional(d.arregloId, 'el arreglo') }),
  contrato: (d) => {
    const inicio = fecha(d.inicio, 'cuándo empieza');
    const fin = fechaOpcional(d.fin, 'cuándo termina');
    if (fin && fin <= inicio) mal('El contrato tiene que terminar después de empezar.');
    const porMes = (x: unknown, nombre: string) => lista(x, nombre, 120, (p) => ({ desde: mes(p.desde, 'desde qué mes vale'), monto: plata(p.monto, 'el monto por mes') }));
    const precios = porMes(d.precios, 'los precios');
    if (precios.length === 0) mal('Falta el precio por mes.');
    return {
      inquilino: texto(d.inquilino, 'quién alquila', 120), telefono: textoLibre(d.telefono, 'el teléfono', 40), email: textoOpcional(d.email, 'el email', 200), documento: textoOpcional(d.documento, 'el documento', 40), garante: textoOpcional(d.garante, 'el garante', 200), patente: textoOpcional(d.patente, 'la patente', 40),
      inicio, fin, diaPago: entero(d.diaPago, 'el día de pago', 1, 28), precios, expensas: vacio(d.expensas) ? undefined : porMes(d.expensas, 'las expensas'), cadaMeses: entero(d.cadaMeses, 'cada cuántos meses aumenta', 0, 60), indice: textoLibre(d.indice, 'el índice', 60),
      deposito: plata(d.deposito ?? 0, 'el depósito'), depositoDevueltoEl: fechaOpcional(d.depositoDevueltoEl, 'cuándo se devolvió el depósito'), terminadoEl: fechaOpcional(d.terminadoEl, 'cuándo terminó'), notas: textoOpcional(d.notas, 'la nota', 2_000),
      pagos: listaConId(d.pagos, 'los pagos', 250, (p) => ({ periodo: mes(p.periodo, 'de qué mes es el pago'), monto: plata(p.monto, 'el monto del pago'), metodo: metodo(p.metodo), fecha: fecha(p.fecha, 'la fecha del pago') })),
    };
  },
  arreglo: (d) => ({ titulo: texto(d.titulo, 'qué hay que arreglar', 160), detalle: textoOpcional(d.detalle, 'el detalle', 2_000), quien: textoOpcional(d.quien, 'quién lo arregla', 120), costo: plataOpcional(d.costo, 'el costo'), resueltoEl: fechaOpcional(d.resueltoEl, 'cuándo se resolvió') }),
  // Fidelidad: el premio que se usó en una reserva, con qué visitas se pagó (cada una con cuánto puso: 1, o sus noches).
  premio: (d) => {
    const usos = lista(d.usos, 'las visitas', 400, (u) => ({ reservaId: referencia(u.reservaId, 'la visita'), cantidad: entero(u.cantidad, 'cuánto suma la visita', 1, 1_000) }));
    if (usos.length === 0) mal('Faltan las visitas con las que se ganó el premio.');
    return { clienteId: texto(d.clienteId, 'el cliente', 80), clienteNombre: textoLibre(d.clienteNombre, 'el nombre', 120), descuento: plata(d.descuento, 'el descuento'), usos };
  },
  // Hoy: el huésped ya llegó (tiene la llave) o ya se fue (la devolvió). La hora, en minutos desde las 00:00.
  llave: (d) => ({ entro: enteroOpcional(d.entro, 'la hora de llegada', 0, MINUTOS_DIA), salio: enteroOpcional(d.salio, 'la hora de salida', 0, MINUTOS_DIA) }),
  // Faltas: lo que el negocio decidió de una persona. Las faltas mismas son reservas marcadas como ausentes.
  ficha: (d) => ({
    clienteId: texto(d.clienteId, 'el cliente', 80), clienteNombre: textoLibre(d.clienteNombre, 'el nombre', 120), telefono: textoLibre(d.telefono, 'el teléfono', 40),
    bloqueado: cierto(d.bloqueado, 'si está bloqueado'), motivo: textoOpcional(d.motivo, 'el motivo', 300),
    perdonadas: lista(Array.isArray(d.perdonadas) ? d.perdonadas.map((id: unknown) => ({ id })) : d.perdonadas, 'las faltas perdonadas', 400, (x) => ({ id: referencia(x.id, 'la falta') })).map((x) => x.id),
    // Llenar huecos: pidió que no le ofrezcan más.
    ...(d.sinAvisos === true ? { sinAvisos: true } : {}),
  }),
  // «Avisame si se libera»: qué lugar ocupado quiere y cómo avisarle. Lo escribe el sitio (alquileres-espera.service.ts).
  espera: (d) => {
    const inicio = enteroOpcional(d.inicio, 'desde qué hora es', 0, MINUTOS_DIA), fin = enteroOpcional(d.fin, 'hasta qué hora es', 0, MINUTOS_DIA), salida = fechaOpcional(d.salida, 'el día de salida');
    if (!salida && (inicio === undefined || fin === undefined || fin <= inicio)) mal('Falta de qué hora a qué hora es.');
    return { inicio, fin, salida, nombre: texto(d.nombre, 'el nombre', 120), telefono: texto(d.telefono, 'el teléfono', 40) };
  },
  // Llenar huecos: un lugar que se liberó, a cuánto se ofreció y a quién se le escribió.
  oferta: (d) => {
    const inicio = enteroOpcional(d.inicio, 'desde qué hora es', 0, MINUTOS_DIA), fin = enteroOpcional(d.fin, 'hasta qué hora es', 0, MINUTOS_DIA), salida = fechaOpcional(d.salida, 'el día de salida');
    if (!salida && (inicio === undefined || fin === undefined || fin <= inicio)) mal('Falta de qué hora a qué hora es.');
    return {
      inicio, fin, salida, precio: plata(d.precio, 'el precio'), antes: plata(d.antes, 'el precio de siempre'),
      avisados: lista(d.avisados, 'a quién se le escribió', 120, (a) => ({ clienteId: texto(a.clienteId, 'el cliente', 80), clienteNombre: textoLibre(a.clienteNombre, 'el nombre', 120), telefono: textoLibre(a.telefono, 'el teléfono', 40), el: fecha(a.el, 'cuándo se le escribió') })),
    };
  },
};

/** `datos` limpio, listo para guardar, o por qué no. */
export function normalizarDatos(tipo: TipoRegistro, datos: unknown): Resultado<Datos> {
  try {
    const valor = sinHuecos(LEER[tipo](objeto(datos, 'lo que cargaste')));
    if (JSON.stringify(valor).length > MAXIMO_DATOS) return { ok: false, motivo: 'Es demasiado para guardar en un solo lugar. Sacá lo que ya no haga falta.' };
    return { ok: true, valor };
  } catch (e) {
    if (e instanceof Invalido) return { ok: false, motivo: e.message };
    throw e;
  }
}

/** Lo que cada tipo no puede no tener: de qué reserva, de qué unidad o de qué día es. */
const EXIGE: Partial<Record<TipoRegistro, ('reservaId' | 'recursoId' | 'fecha')[]>> = {
  jugadores: ['reservaId'], hoja: ['reservaId'], plan: ['reservaId'], entrega: ['reservaId'], uso: ['reservaId'], huesped: ['reservaId'], premio: ['reservaId'],
  // Con fecha, así las viejas dejan de volver en la lista.
  llave: ['reservaId', 'fecha'], oferta: ['recursoId', 'fecha'], espera: ['recursoId', 'fecha'],
  inventario: ['recursoId'], guia: ['recursoId'], contrato: ['recursoId'], serie: ['recursoId'], limpieza: ['recursoId', 'fecha'], gasto: ['fecha'], entrada: ['fecha'],
};
const FALTA = { reservaId: 'Elegí la reserva.', recursoId: 'Elegí la unidad.', fecha: 'Elegí la fecha.' };

export interface Ubicacion { reservaId: string | null; recursoId: string | null; fecha: string | null }

/** El motivo si le falta la reserva, la unidad o la fecha que su tipo necesita; null si está bien. */
export function faltaUbicacion(tipo: TipoRegistro, u: Ubicacion): string | null {
  if (u.fecha !== null && !esFecha(u.fecha)) return 'Esa fecha no existe.';
  const falta = EXIGE[tipo]?.find((k) => !u[k]);
  return falta ? FALTA[falta] : null;
}

/** Lo que no se puede repetir en un negocio para ese tipo; null si puede haber varios. */
export function claveDe(tipo: TipoRegistro, u: Ubicacion, datos: Datos = {}): string | null {
  switch (UNICO_POR[tipo]) {
    case 'reserva': return u.reservaId;
    case 'recurso': return u.recursoId;
    case 'recurso-fecha': return `${u.recursoId}:${u.fecha}`;
    case 'cliente': return typeof datos.clienteId === 'string' ? datos.clienteId : null;
    default: return null;
  }
}

const YA_HAY: Partial<Record<TipoRegistro, string>> = {
  jugadores: 'Esa reserva ya tiene su lista de jugadores.', hoja: 'Esa reserva ya tiene su hoja.', plan: 'Esa reserva ya tiene su plan de cuotas.', entrega: 'Esa reserva ya tiene su entrega.',
  inventario: 'Esa unidad ya tiene su inventario.', guia: 'Esa unidad ya tiene su guía.', limpieza: 'Ya hay una limpieza de esa unidad para ese día.',
  premio: 'En esa reserva ya se usó un premio.', ficha: 'Esa persona ya tiene su ficha.', llave: 'Eso ya estaba marcado.',
};
export const yaHay = (tipo: TipoRegistro) => `${YA_HAY[tipo] ?? 'Eso ya está anotado.'} Recargá la página para verlo.`;

/** Los rubros que traen Llenar huecos prendido de fábrica: lo mismo que datos/modulos.ts del panel. */
export const RUBROS_CON_HUECOS = ['canchas'];
/** Si el negocio usa Llenar huecos: lo que eligió el dueño o, si nunca lo tocó, lo de su rubro. */
export function conHuecos(datosConfig: unknown, subrubros: string[]): boolean {
  const elegido = ['alquileres', 'modulos', 'huecos'].reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Datos)[k] : undefined), datosConfig);
  return typeof elegido === 'boolean' ? elegido : subrubros.some((r) => RUBROS_CON_HUECOS.includes(r));
}

// ─── Turnos fijos ────────────────────────────────────────────────────────────

/** Cuántas semanas hacia adelante tiene siempre creadas una serie. */
export const SEMANAS_DE_SERIE = 8;

/** El día de la semana como lo cuenta el panel: 0 = lunes … 6 = domingo. */
export const diaDelPanel = (f: string): number => (diaDeSemana(f) + 6) % 7;

/** Las próximas fechas de una serie, desde `hoy` (o desde que empieza). La misma cuenta que fechasDeSerie del panel. */
export function fechasDeSerie(s: Pick<DatosSerie, 'dia' | 'desde' | 'hasta'>, hoy: string, semanas = SEMANAS_DE_SERIE): string[] {
  const desde = s.desde > hoy ? s.desde : hoy;
  const primera = sumarDias(desde, (s.dia - diaDelPanel(desde) + 7) % 7);
  return Array.from({ length: semanas }, (_, i) => sumarDias(primera, i * 7)).filter((f) => !s.hasta || f <= s.hasta);
}

// ─── Equipos ─────────────────────────────────────────────────────────────────

export interface UsoDeEquipo { id: string; estado: string; cantidad: number; reserva: { id: string; estado: string; inicio: Date; fin: Date } | null }

/**
 * Cuántos quedan de un equipo para una reserva: los que hay menos los anotados a la misma hora. La misma regla que
 * equiposLibres del panel: uno roto falta siempre, uno devuelto nunca, y una reserva cancelada no ocupa. Acá además
 * cuentan los otros renglones de la MISMA reserva (menos `salvo`, el que se está guardando): si no, pedir dos veces
 * lo mismo pasaría de lo que hay.
 */
export function equiposLibres(hay: number, usos: UsoDeEquipo[], r: { id: string; inicio: Date; fin: Date }, salvo?: string): number {
  const tomados = usos.filter((u) => u.id !== salvo && u.estado !== 'devuelto' && u.reserva
    && (u.estado === 'roto' || (!['CANCELADA', 'VENCIDA'].includes(u.reserva.estado) && u.reserva.inicio < r.fin && r.inicio < u.reserva.fin)));
  return Math.max(0, hay - tomados.reduce((s, u) => s + u.cantidad, 0));
}

// ─── Contratos ───────────────────────────────────────────────────────────────

/** Si dos contratos de una misma unidad se pisan. El día en que termina uno ya puede empezar el otro; sin fin, sigue para siempre. */
export function contratosSePisan(a: Datos, b: Datos): boolean {
  const fin = (c: Datos) => (c.terminadoEl ?? c.fin ?? '9999-12-31') as string;
  return (a.inicio as string) < fin(b) && (b.inicio as string) < fin(a);
}

/** Cuánto para adelante ocupa un alquiler por mes sin fecha de fin. Más que lo que se puede reservar (un año). */
export const DIAS_SIN_FIN = 3650;

/**
 * Lo que un contrato ocupa en el calendario, [desde, hasta): hasta que se fue, hasta que termina o, sin fin, los próximos
 * diez años. null si no ocupa nada (terminó antes de empezar).
 */
export function ocupaElContrato(datos: Datos, hoy: string): { desde: string; hasta: string } | null {
  const desde = datos.inicio as string;
  const hasta = (datos.terminadoEl ?? datos.fin ?? sumarDias(hoy > desde ? hoy : desde, DIAS_SIN_FIN)) as string;
  return hasta > desde ? { desde, hasta } : null;
}

// ─── La guía del huésped ─────────────────────────────────────────────────────

/** Desde cuántas horas antes de la entrada se ve cómo entrar. */
export const HORAS_ANTES_DEL_ACCESO = 48;

export type GuiaPublica = Pick<DatosGuia, 'llegada' | 'normas' | 'contacto' | 'recomendaciones'> & {
  wifi: string | null; claveWifi: string | null; acceso: string | null;
  /** Por qué todavía no se ve cómo entrar; null si se ve. */
  faltaPara: 'pago' | 'fecha' | null;
};

/**
 * Lo que ve el huésped. Cómo entrar y el wifi (lo que abre la propiedad) van recién con todo pago y desde 48 horas
 * antes de la entrada hasta el final del día de salida. `diaHoy` y `diaSalida` son días de Argentina.
 */
export function guiaParaElHuesped(datos: unknown, r: { inicio: Date; pagado: number; precio: number; diaSalida: string }, ahora: Date, diaHoy: string): GuiaPublica {
  const d = (datos && typeof datos === 'object' ? datos : {}) as Partial<DatosGuia>;
  const aTiempo = ahora.getTime() >= r.inicio.getTime() - HORAS_ANTES_DEL_ACCESO * 3_600_000 && diaHoy <= r.diaSalida;
  // Medio centavo de margen: los montos son Decimal y acá llegan como número.
  // Sin nada cargado para entrar no falta nada: decir "pagá y te lo mostramos" sería prometer algo que no existe.
  const hayQueMostrar = !!(d.wifi || d.claveWifi || d.acceso);
  const faltaPara = !hayQueMostrar ? null : r.pagado + 0.005 < r.precio ? 'pago' : aTiempo ? null : 'fecha';
  const secreto = (x: string | undefined) => (faltaPara ? null : x ?? '');
  return {
    llegada: d.llegada ?? '', normas: d.normas ?? '', contacto: d.contacto ?? '', recomendaciones: d.recomendaciones ?? '',
    wifi: secreto(d.wifi), claveWifi: secreto(d.claveWifi), acceso: secreto(d.acceso), faltaPara,
  };
}
