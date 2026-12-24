import type { Reserva } from '@prisma/client';
import { OrbiSurface } from '../../dto/orbi-chat.dto';
import type { LlmToolDefinition } from '../../llm/llm-adapter.interface';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { MemberContext } from '../../../common/types/auth-context.type';
import type { ReservasService } from '../../../reservas/reservas.service';
import type { ReservasCatalogoService } from '../../../reservas/reservas-catalogo.service';
import type { DisponibilidadService } from '../../../reservas/disponibilidad.service';
import type { ReservasMovimientosService } from '../../../reservas/reservas-movimientos.service';
import { personasDelEquipo } from '../../../reservas/dominio/alcance-turnos';
import { ETIQUETA, OCUPAN } from '../../../reservas/dominio/estados';
import { cuandoEs, diaDeSemana, diasEntre, esFecha, fechaYMinutos, hhmm, instante, MINUTOS_DIA, sumarDias } from '../../../reservas/dominio/tiempo';
import type { OrbiTool, ToolExecutionContext, ToolResult } from '../tool.interface';
import { dato, entreComillas, monto, presente } from '../acciones/formato';
import { fallaDeDatos, tieneValor } from '../acciones/requisitos';
import { invalidoDeResolucion, resolverNombre, type Candidato, type Invalido } from '../acciones/resolver-nombres';
import { AccionInvalida, validarConServicio, type ResultadoDeValidacion } from '../acciones/validar-args';

// Lo que el dueño de un negocio de Turnos (una barbería, una estética) puede hacer con Orbi desde el WhatsApp de
// Órbita: mirar la agenda, cambiar un precio, avisar que un día no trabaja, mover o cancelar un turno, anotar un gasto.
//
// Llevan `modulo = 'turnos'`: no aparecen en el panel de una tienda ni en su WhatsApp (ToolRegistryService#getTools).
// Llaman a los mismos services que el panel, así que valen las mismas reglas, los mismos avisos al cliente y la misma
// auditoría. Son solo para el dueño y los administradores: el alcance por persona (Equipo → Roles) es del panel, y acá
// no se aplica, así que a otro rol no se le da nada.

export interface ServiciosDeTurnos {
  reservas: Pick<ReservasService, 'listar' | 'resumen' | 'crear' | 'cancelar' | 'reprogramar' | 'transicionPanel' | 'resolverPedido'>;
  catalogo: Pick<ReservasCatalogoService, 'recursos' | 'servicios' | 'crearServicio' | 'editarServicio' | 'bloqueos' | 'crearBloqueo' | 'borrarBloqueo' | 'configOFalla'>;
  disponibilidad: Pick<DisponibilidadService, 'delDia'>;
  movimientos: Pick<ReservasMovimientosService, 'crear' | 'listar'>;
  prisma: Pick<PrismaService, 'reserva'>;
}

type Args = Record<string, unknown>;
const MODULO = 'TURNOS' as const;
const MAX_DIAS_ADELANTE = 400;
const MAX_DIAS_AGENDA = 7;
const MAX_CANCELAR = 40;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const FECHA = 'AAAA-MM-DD';
const PROFESIONAL = { singular: 'profesional', plural: 'profesionales' };
const SERVICIO = { singular: 'servicio', plural: 'servicios' };

const texto = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');
/** "lunes 28 de diciembre". Lo que no es una fecha se muestra tal cual llegó: la tarjeta nunca esconde un valor. */
export const fechaTxt = (x: unknown): string => (esFecha(x) ? `${DIAS[diaDeSemana(x)]} ${Number(x.slice(8, 10))} de ${MESES[Number(x.slice(5, 7)) - 1]}` : dato(x));

/** "14:30" (o "24:00", para cerrar hasta el final del día) en minutos; null si no se entiende. */
export function minutosDe(x: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(texto(x));
  if (!m) return null;
  const n = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && n <= MINUTOS_DIA ? n : null;
}

const hoyEs = () => fechaYMinutos(new Date()).fecha;
const nombreDelServicio = (r: Pick<Reserva, 'servicio'>): string => {
  const n = r.servicio && typeof r.servicio === 'object' ? (r.servicio as { nombre?: unknown }).nombre : null;
  return typeof n === 'string' ? n : '';
};

/** Una fecha de hoy en adelante, y no de acá a dos años. */
function fechaFutura(campo: string, x: unknown): Invalido | null {
  if (!esFecha(x)) return { campo, motivo: `tiene que ser una fecha que exista, en formato ${FECHA}` };
  const dias = diasEntre(hoyEs(), x);
  if (dias < 0) return { campo, motivo: 'ya pasó' };
  return dias > MAX_DIAS_ADELANTE ? { campo, motivo: 'es demasiado lejos' } : null;
}

const horaInvalida = (campo: string, x: unknown): Invalido | null =>
  (minutosDe(x) === null ? { campo, motivo: 'tiene que ser una hora como 14:30' } : null);

abstract class ToolDeTurnos implements OrbiTool {
  abstract name: string;
  abstract description: string;
  abstract parameters: Record<string, unknown>;
  abstract requiredPermissions: string[];
  surfaces = [OrbiSurface.PANEL];
  readonly modulo = 'turnos' as const;

  constructor(protected readonly s: ServiciosDeTurnos) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  protected abstract correr(args: Args, ctx: ToolExecutionContext): Promise<Omit<ToolResult, 'success'>>;

  async execute(args: Args, ctx: ToolExecutionContext): Promise<ToolResult> {
    if (!esDueno(ctx)) return { success: false, error: 'Esto lo puede hacer solo el dueño del negocio o un administrador.', label: this.name };
    try {
      return { success: true, ...(await this.correr(args, ctx)) };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'no se pudo', label: this.name };
    }
  }

  // ─── Resolver lo que nombra la persona, siempre dentro de su negocio ───

  protected async profesionales(ctx: ToolExecutionContext): Promise<Candidato[]> {
    return (await this.s.catalogo.recursos(ctx.businessId, MODULO)).map((r) => ({ id: r.id, name: r.nombre }));
  }

  /** La agenda que nombró, o null si no nombró ninguna. */
  protected async profesional(args: Args, ctx: ToolExecutionContext): Promise<Candidato | null> {
    if (!tieneValor(args.profesional)) return null;
    const buscado = String(args.profesional);
    const r = resolverNombre(buscado, await this.profesionales(ctx));
    if (r.ok) return r.entidad;
    const i = invalidoDeResolucion('profesional', buscado, r, PROFESIONAL);
    throw new AccionInvalida(`${i.campo}: ${i.motivo}`, { invalidos: [i] });
  }

  protected async servicio(args: Args, ctx: ToolExecutionContext) {
    const buscado = String(args.servicio ?? '');
    const todos = await this.s.catalogo.servicios(ctx.businessId, MODULO);
    const r = resolverNombre(buscado, todos.map((x) => ({ id: x.id, name: x.nombre })));
    if (!r.ok) {
      const i = invalidoDeResolucion('servicio', buscado, r, SERVICIO);
      throw new AccionInvalida(`${i.campo}: ${i.motivo}`, { invalidos: [i] });
    }
    return todos.find((x) => x.id === r.entidad.id)!;
  }

  /** El turno por su código (el que devuelve verAgenda). */
  protected async turno(args: Args, ctx: ToolExecutionContext): Promise<Reserva> {
    const codigo = texto(args.turno);
    const r = codigo ? await this.s.prisma.reserva.findFirst({ where: { businessId: ctx.businessId, modulo: MODULO, codigo: { equals: codigo, mode: 'insensitive' } } }) : null;
    if (!r) throw new AccionInvalida(`No existe el turno ${dato(codigo)}`, { invalidos: [{ campo: 'turno', motivo: 'ese código no existe: buscá el turno con verAgenda' }] });
    return r;
  }

  protected async descripcionDelTurno(r: Reserva, ctx: ToolExecutionContext): Promise<string> {
    const con = (await this.profesionales(ctx)).find((p) => p.id === r.recursoId)?.name;
    const servicio = nombreDelServicio(r);
    return `el turno ${dato(r.codigo)} de ${entreComillas(r.clienteNombre)}${servicio ? ` (${dato(servicio)}${con ? ` con ${dato(con)}` : ''})` : con ? ` con ${dato(con)}` : ''}, ${cuandoEs(r)}`;
  }
}

/** Una que escribe: se propone, y corre solo si la persona toca Confirmar. */
abstract class EscrituraDeTurnos extends ToolDeTurnos {
  readonly requiresConfirmation = true;
  abstract describirAccion(args: Args, ctx: ToolExecutionContext): Promise<string>;
  protected abstract validar(args: Args, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion>;

  async validarArgs(args: Args, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    if (!esDueno(ctx)) return { ok: false, error: 'Esto lo puede hacer solo el dueño del negocio o un administrador.' };
    return this.validar(args, ctx);
  }
}

const esDueno = (ctx: ToolExecutionContext): boolean => ctx.roleName === 'owner' || ctx.roleName === 'admin';

const objeto = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const str = (description: string) => ({ type: 'string', description });
const num = (description: string) => ({ type: 'number', description });

// ─── Lecturas ────────────────────────────────────────────────────

export class VerAgendaTool extends ToolDeTurnos {
  name = 'verAgenda';
  description = 'Los turnos de un día (o de hasta 7 días seguidos) con su código, hora, cliente, servicio, con quién es, estado y precio, y los horarios cerrados. Usala antes de cambiar un turno: da el código.';
  requiredPermissions = ['reservas.view'];
  parameters = objeto({
    fecha: str(`Desde qué día, ${FECHA}. Sin esto, hoy.`),
    hasta: str(`Hasta qué día, ${FECHA}, para ver varios. Máximo 7 días.`),
    profesional: str('Nombre de quien atiende, para ver solo su agenda.'),
    cliente: str('Nombre, teléfono o código, para buscar un turno. Con esto se buscan los próximos 60 días si no das fechas.'),
  });

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const buscado = texto(args.cliente);
    const desde = tieneValor(args.fecha) ? String(args.fecha) : hoyEs();
    if (!esFecha(desde)) throw new Error(`La fecha tiene que ser ${FECHA}.`);
    const hasta = tieneValor(args.hasta) ? String(args.hasta) : buscado && !tieneValor(args.fecha) ? sumarDias(desde, 60) : desde;
    if (!esFecha(hasta) || hasta < desde) throw new Error('Revisá las fechas.');
    if (!buscado && diasEntre(desde, hasta) >= MAX_DIAS_AGENDA) throw new Error(`Pedí hasta ${MAX_DIAS_AGENDA} días por vez.`);
    const [quien, profesionales] = await Promise.all([this.profesional(args, ctx), this.profesionales(ctx)]);
    const [{ data, total }, cierres] = await Promise.all([
      this.s.reservas.listar(ctx.businessId, { modulo: MODULO, desde, hasta, limit: 60, ...(quien ? { recursoId: quien.id } : {}), ...(buscado ? { q: buscado } : {}) }),
      this.s.catalogo.bloqueos(ctx.businessId, MODULO, desde, hasta),
    ]);
    const con = new Map(profesionales.map((p) => [p.id, p.name]));
    const visibles = data.filter((r) => r.estado !== 'VENCIDA' && r.estado !== 'RETENIDA');
    return {
      label: `${visibles.length} turno${visibles.length === 1 ? '' : 's'}`,
      data: {
        desde: `${desde} (${fechaTxt(desde)})`, hasta: `${hasta} (${fechaTxt(hasta)})`,
        turnos: visibles.map((r) => ({
          codigo: r.codigo, dia: fechaTxt(r.fecha), hora: hhmm(fechaYMinutos(r.inicio).minutos), cliente: r.clienteNombre, telefono: r.clienteTelefono,
          servicio: nombreDelServicio(r), con: con.get(r.recursoId) ?? '', estado: ETIQUETA[r.estado], precio: Number(r.precio), pagado: Number(r.pagado),
        })),
        ...(total > data.length ? { aviso: `Hay ${total} en total: van los primeros ${data.length}.` } : {}),
        cierres: cierres.filter((b) => !quien || !b.recursoId || b.recursoId === quien.id).map((b) => ({ quien: b.recursoId ? con.get(b.recursoId) ?? '' : 'todo el negocio', cuando: cuandoEs(b), motivo: b.motivo })),
      },
    };
  }
}

export class VerHorariosLibresTool extends ToolDeTurnos {
  name = 'verHorariosLibres';
  description = 'Los horarios libres de un día para un servicio, por profesional. Usala cuando pregunta qué hueco tiene o antes de proponer un horario.';
  requiredPermissions = ['reservas.view'];
  parameters = objeto({ fecha: str(`El día, ${FECHA}.`), servicio: str('El servicio (sirve para saber cuánto dura).'), profesional: str('Nombre de quien atiende. Sin esto, todos.') }, ['fecha', 'servicio']);

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const fecha = args.fecha;
    if (!esFecha(fecha)) throw new Error(`La fecha tiene que ser ${FECHA}.`);
    const [servicio, quien, profesionales] = await Promise.all([this.servicio(args, ctx), this.profesional(args, ctx), this.profesionales(ctx)]);
    const agendas = quien ? [quien] : profesionales.filter((p) => !servicio.recursoIds.length || servicio.recursoIds.includes(p.id));
    const libres = await Promise.all(agendas.slice(0, 15).map(async (p) => {
      const d = await this.s.disponibilidad.delDia(ctx.businessId, { modulo: MODULO, recursoId: p.id, fecha, servicioId: servicio.id }, 'panel');
      return { con: p.name, ...(d.cerrado ? { cerrado: true } : { horarios: d.franjas.filter((f) => f.libres > 0).map((f) => hhmm(f.inicioMinutos)) }) };
    }));
    return { label: `Horarios del ${fechaTxt(fecha)}`, data: { dia: fechaTxt(fecha), servicio: servicio.nombre, dura: `${servicio.duracionMinutos} minutos`, libres } };
  }
}

export class VerServiciosTool extends ToolDeTurnos {
  name = 'verServicios';
  description = 'Los servicios que ofrece el negocio con su precio y su duración, y quiénes atienden.';
  requiredPermissions = ['reservas.view'];
  parameters = objeto({});

  protected async correr(_args: Args, ctx: ToolExecutionContext) {
    const [servicios, profesionales] = await Promise.all([this.s.catalogo.servicios(ctx.businessId, MODULO), this.profesionales(ctx)]);
    return {
      label: `${servicios.length} servicio${servicios.length === 1 ? '' : 's'}`,
      data: {
        servicios: servicios.map((x) => ({ nombre: x.nombre, precio: Number(x.precio), minutos: x.duracionMinutos, seReservaEnLaWeb: x.reservableOnline })),
        atienden: profesionales.map((p) => p.name),
      },
    };
  }
}

export class ResumenDeTurnosTool extends ToolDeTurnos {
  name = 'resumenDeTurnos';
  description = 'Cómo viene el negocio entre dos días: turnos atendidos, por venir, cancelados y ausentes, cuánto suman, cuánto se cobró, los gastos, lo de cada profesional y la comparación con los mismos días de antes.';
  requiredPermissions = ['reservas.view'];
  parameters = objeto({ desde: str(`Primer día, ${FECHA}.`), hasta: str(`Último día, ${FECHA}.`) }, ['desde', 'hasta']);

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const { desde, hasta } = args;
    if (!esFecha(desde) || !esFecha(hasta) || hasta < desde) throw new Error('Revisá las fechas.');
    const largo = diasEntre(desde, hasta) + 1;
    const [r, antes, profesionales, movimientos] = await Promise.all([
      this.s.reservas.resumen(ctx.businessId, MODULO, desde, hasta),
      this.s.reservas.resumen(ctx.businessId, MODULO, sumarDias(desde, -largo), sumarDias(desde, -1)),
      this.profesionales(ctx),
      this.s.movimientos.listar(cuentaDe(ctx), MODULO, desde, hasta),
    ]);
    const suma = (x: typeof r) => ({ atendidos: x.porEstado.COMPLETADA ?? 0, porVenir: x.porEstado.CONFIRMADA ?? 0, aConfirmar: x.porEstado.PENDIENTE ?? 0, cancelados: x.porEstado.CANCELADA ?? 0, ausentes: x.porEstado.AUSENTE ?? 0, sumanEnPesos: x.ingresos, cobrado: x.cobrado });
    const gastos = movimientos.filter((m) => m.tipo === 'GASTO_NEGOCIO').reduce((n, m) => n + m.monto, 0);
    return {
      label: 'Resumen de turnos',
      data: {
        periodo: `${fechaTxt(desde)} a ${fechaTxt(hasta)}`,
        ...suma(r), gastosDelNegocio: gastos,
        periodoAnterior: suma(antes),
        porProfesional: r.porRecurso.map((x) => {
          const hechos = x.porEstado.COMPLETADA;
          return { nombre: profesionales.find((p) => p.id === x.recursoId)?.name ?? 'una agenda que ya no está', atendidos: hechos?.cantidad ?? 0, facturado: hechos?.precio ?? 0 };
        }),
        aclaracion: 'sumanEnPesos cuenta los turnos confirmados y los atendidos.',
      },
    };
  }
}

const cuentaDe = (ctx: ToolExecutionContext): MemberContext =>
  ({ type: 'member', businessId: ctx.businessId, memberId: ctx.userId, roleName: ctx.roleName ?? '', permissions: ctx.permissions }) as MemberContext;

// ─── Servicios ───────────────────────────────────────────────────

/** Un precio o una duración que no sirven. */
function numeros(args: Args): Invalido[] {
  const out: Invalido[] = [];
  if (presente(args.precio) && !(typeof args.precio === 'number' && args.precio >= 0 && args.precio <= 100_000_000)) out.push({ campo: 'precio', motivo: 'tiene que ser un número en pesos, sin puntos' });
  if (presente(args.duracionMinutos) && !(typeof args.duracionMinutos === 'number' && Number.isInteger(args.duracionMinutos) && args.duracionMinutos >= 5 && args.duracionMinutos <= MINUTOS_DIA)) {
    out.push({ campo: 'duración', motivo: 'tiene que ser de 5 minutos en adelante' });
  }
  return out;
}

export class CambiarServicioTool extends EscrituraDeTurnos {
  name = 'cambiarServicio';
  description = 'Cambia el precio o la duración de un servicio. Los turnos ya sacados quedan con el precio de antes.';
  requiredPermissions = ['reservas.config'];
  parameters = objeto({ servicio: str('Nombre del servicio, como lo dijo la persona.'), precio: num('Precio nuevo en pesos, sin puntos: 12000.'), duracionMinutos: num('Duración nueva en minutos.') }, ['servicio']);

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    const x = await this.servicio(args, ctx);
    const cambios = [
      ...(presente(args.precio) ? [`precio ${monto(args.precio)} (hoy ${monto(Number(x.precio))})`] : []),
      ...(presente(args.duracionMinutos) ? [`duración ${dato(args.duracionMinutos)} minutos (hoy ${x.duracionMinutos})`] : []),
    ];
    return `Cambiar ${entreComillas(x.nombre)}: ${cambios.join(' y ')}`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const faltan = [...(tieneValor(args.servicio) ? [] : ['servicio']), ...(presente(args.precio) || presente(args.duracionMinutos) ? [] : ['el precio o la duración nueva'])];
    const invalidos = numeros(args);
    if (faltan.length || invalidos.length) return fallaDeDatos(faltan, invalidos);
    await this.servicio(args, ctx);
    return { ok: true as const };
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const x = await this.servicio(args, ctx);
    await this.s.catalogo.editarServicio(ctx.businessId, ctx.userId, x.id, {
      modulo: MODULO, nombre: x.nombre, duracionMinutos: presente(args.duracionMinutos) ? Number(args.duracionMinutos) : x.duracionMinutos,
      ...(presente(args.precio) ? { precio: Number(args.precio) } : {}),
    });
    return { label: `Servicio actualizado: ${x.nombre}` };
  }
}

export class AgregarServicioTool extends EscrituraDeTurnos {
  name = 'agregarServicio';
  description = 'Suma un servicio nuevo a la lista, con precio y duración. Lo hacen todos los que atienden y se puede reservar en la web.';
  requiredPermissions = ['reservas.config'];
  parameters = objeto({ nombre: str('Nombre del servicio.'), precio: num('Precio en pesos, sin puntos.'), duracionMinutos: num('Cuánto dura, en minutos.') }, ['nombre', 'precio', 'duracionMinutos']);

  async describirAccion(args: Args) {
    return `Agregar el servicio ${entreComillas(args.nombre)}: ${monto(args.precio)}, ${dato(args.duracionMinutos)} minutos`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const nombre = texto(args.nombre);
    const faltan = [...(nombre ? [] : ['nombre']), ...(presente(args.precio) ? [] : ['precio']), ...(presente(args.duracionMinutos) ? [] : ['cuánto dura'])];
    const invalidos = numeros(args);
    if (nombre.length > 120) invalidos.push({ campo: 'nombre', motivo: 'es demasiado largo' });
    if (faltan.length || invalidos.length) return fallaDeDatos(faltan, invalidos);
    const ya = (await this.s.catalogo.servicios(ctx.businessId, MODULO, true)).some((x) => x.nombre.trim().toLowerCase() === nombre.toLowerCase());
    return ya ? fallaDeDatos([], [{ campo: 'nombre', motivo: 'ya hay un servicio que se llama así: para cambiarle el precio usá cambiarServicio' }]) : { ok: true as const };
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const x = await this.s.catalogo.crearServicio(ctx.businessId, ctx.userId, { modulo: MODULO, nombre: texto(args.nombre), duracionMinutos: Number(args.duracionMinutos), precio: Number(args.precio) });
    return { label: `Servicio creado: ${x.nombre}` };
  }
}

// ─── Cerrar y abrir la agenda ─────────────────────────────────────

const RANGO = {
  desde: str(`Primer día, ${FECHA}.`),
  hasta: str(`Último día (incluido), ${FECHA}. Solo si son varios días.`),
  horaDesde: str('Hora de inicio (14:00), solo si es una parte de UN día.'),
  horaHasta: str('Hora de fin (18:00), solo si es una parte de UN día.'),
  profesional: str('Nombre de quien atiende. Sin esto, todo el negocio.'),
};

/** "el lunes 28 de diciembre, todo el día" / "del lunes … al viernes …" / "el lunes …, de 14:00 a 18:00". */
function rangoTxt(args: Args): string {
  const dias = tieneValor(args.hasta) && args.hasta !== args.desde ? `del ${fechaTxt(args.desde)} al ${fechaTxt(args.hasta)}` : `el ${fechaTxt(args.desde)}`;
  const [a, b] = [tieneValor(args.horaDesde), tieneValor(args.horaHasta)];
  if (!a && !b) return `${dias}, todo el día`;
  return `${dias}, ${a ? `desde las ${dato(args.horaDesde)}` : 'desde que abre'} ${b ? `hasta las ${dato(args.horaHasta)}` : 'hasta que cierra'}`;
}

function revisarRango(args: Args): ResultadoDeValidacion {
  if (!tieneValor(args.desde)) return fallaDeDatos(['qué día']);
  const invalidos = [fechaFutura('desde', args.desde), tieneValor(args.hasta) ? fechaFutura('hasta', args.hasta) : null,
    tieneValor(args.horaDesde) ? horaInvalida('horaDesde', args.horaDesde) : null, tieneValor(args.horaHasta) ? horaInvalida('horaHasta', args.horaHasta) : null].filter((x): x is Invalido => !!x);
  if (invalidos.length) return fallaDeDatos([], invalidos);
  if (tieneValor(args.hasta) && String(args.hasta) < String(args.desde)) return fallaDeDatos([], [{ campo: 'hasta', motivo: 'es antes del primer día' }]);
  if (tieneValor(args.hasta) && args.hasta !== args.desde && (tieneValor(args.horaDesde) || tieneValor(args.horaHasta))) {
    return fallaDeDatos([], [{ campo: 'horaDesde', motivo: 'con varios días va el día entero: para una parte del día, proponé un cierre por día' }]);
  }
  if ((minutosDe(args.horaHasta) ?? MINUTOS_DIA) <= (minutosDe(args.horaDesde) ?? 0)) return fallaDeDatos([], [{ campo: 'horaHasta', motivo: 'tiene que ser después de la hora de inicio' }]);
  return { ok: true };
}

const rangoEnInstantes = (args: Args): { inicio: Date; fin: Date } => ({
  inicio: instante(String(args.desde), minutosDe(args.horaDesde) ?? 0),
  fin: instante(tieneValor(args.hasta) ? String(args.hasta) : String(args.desde), minutosDe(args.horaHasta) ?? MINUTOS_DIA),
});

export class CerrarAgendaTool extends EscrituraDeTurnos {
  name = 'cerrarAgenda';
  description = 'Cierra la agenda para que nadie saque turno: un día que no trabaja, vacaciones, un feriado o unas horas. No cancela los turnos que ya están.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({ ...RANGO, motivo: str('Por qué, si lo dijo (lo ve solo el negocio).') }, ['desde']);

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    const quien = await this.profesional(args, ctx);
    return `Cerrar la agenda de ${quien ? entreComillas(quien.name) : 'todo el negocio'} ${rangoTxt(args)}${tieneValor(args.motivo) ? `. Motivo: ${entreComillas(args.motivo)}` : ''}`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const r = revisarRango(args);
    if (!r.ok) return r;
    await this.profesional(args, ctx);
    return r;
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const quien = await this.profesional(args, ctx);
    const [de, a] = [minutosDe(args.horaDesde), minutosDe(args.horaHasta)];
    const { afectadas } = await this.s.catalogo.crearBloqueo(ctx.businessId, ctx.userId, {
      modulo: MODULO, fechaDesde: String(args.desde),
      ...(quien ? { recursoId: quien.id } : {}), ...(tieneValor(args.hasta) ? { fechaHasta: String(args.hasta) } : {}),
      ...(de !== null ? { minutoDesde: de } : {}), ...(a !== null ? { minutoHasta: a } : {}),
      ...(tieneValor(args.motivo) ? { motivo: texto(args.motivo).slice(0, 200) } : {}),
    });
    return {
      label: 'Agenda cerrada', data: { turnosQueQuedaron: afectadas },
      ...(afectadas ? { aviso: `Ojo: en ese horario ya hay ${afectadas} turno${afectadas === 1 ? '' : 's'} y sigue${afectadas === 1 ? '' : 'n'} en pie. Si querés, decime "cancelalos" y les aviso por correo a los que dejaron uno.` } : {}),
    };
  }
}

export class AbrirAgendaTool extends EscrituraDeTurnos {
  name = 'abrirAgenda';
  description = 'Vuelve a abrir un día que estaba cerrado: saca los cierres que tocan ese día.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({ fecha: str(`El día a abrir, ${FECHA}.`), profesional: str('Nombre de quien atiende. Sin esto, todos los cierres de ese día.') }, ['fecha']);

  /** Los cierres del dueño que tocan ese día (y a esa persona, si la nombró). */
  private async cierres(args: Args, ctx: ToolExecutionContext) {
    const quien = await this.profesional(args, ctx);
    if (!esFecha(args.fecha)) return { quien, cierres: [] };
    const todos = await this.s.catalogo.bloqueos(ctx.businessId, MODULO, args.fecha, args.fecha);
    return { quien, cierres: todos.filter((b) => b.origen === 'DUENO' && (!quien || b.recursoId === quien.id)) };
  }

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    const { quien, cierres } = await this.cierres(args, ctx);
    const nombres = await this.profesionales(ctx);
    const cuales = cierres.map((b) => `${b.recursoId ? dato(nombres.find((p) => p.id === b.recursoId)?.name ?? 'una agenda') : 'todo el negocio'}, ${cuandoDelCierre(b)}`);
    return `Volver a abrir la agenda${quien ? ` de ${entreComillas(quien.name)}` : ''} el ${fechaTxt(args.fecha)}${cuales.length ? `. Se saca el cierre de ${cuales.join('; y de ')}` : ''}`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    if (!tieneValor(args.fecha)) return fallaDeDatos(['qué día']);
    const mala = fechaFutura('fecha', args.fecha);
    if (mala) return fallaDeDatos([], [mala]);
    const { quien, cierres } = await this.cierres(args, ctx);
    if (cierres.length) return { ok: true as const };
    return fallaDeDatos([], [{ campo: 'fecha', motivo: quien ? 'ese día no hay un cierre solo de esa persona: puede estar cerrado todo el negocio, o que ese día no atienda por su horario (eso se cambia en el panel)' : 'ese día no hay ningún cierre. Si no aparece abierto es por el horario de atención, que se cambia en el panel' }]);
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const { cierres } = await this.cierres(args, ctx);
    if (!cierres.length) throw new Error('ese día ya no tiene ningún cierre');
    for (const b of cierres) await this.s.catalogo.borrarBloqueo(ctx.businessId, ctx.userId, b.id);
    return { label: 'Agenda abierta' };
  }
}

/** Un cierre que termina a las 00:00 del día siguiente se dice por el último día cerrado, no por el que sigue. */
function cuandoDelCierre(b: { inicio: Date; fin: Date }): string {
  const de = fechaYMinutos(b.inicio);
  const a = fechaYMinutos(new Date(b.fin.getTime() - 60_000));
  if (de.fecha !== a.fecha) return `del ${fechaTxt(de.fecha)} al ${fechaTxt(a.fecha)}`;
  return de.minutos === 0 && a.minutos === MINUTOS_DIA - 1 ? `el ${fechaTxt(de.fecha)} entero` : `el ${fechaTxt(de.fecha)} de ${hhmm(de.minutos)} a ${hhmm(a.minutos + 1)}`;
}

// ─── Turnos ─────────────────────────────────────────────────────

const ACCIONES_DEL_TURNO = { confirmar: 'Confirmar', cancelar: 'Cancelar', atendido: 'Marcar como atendido', ausente: 'Marcar que no vino a' } as const;
type AccionDelTurno = keyof typeof ACCIONES_DEL_TURNO;

export class CambiarEstadoDeTurnoTool extends EscrituraDeTurnos {
  name = 'cambiarEstadoDeTurno';
  description = 'Confirma, cancela o marca como atendido o ausente UN turno. Al confirmar o cancelar, al cliente le llega un correo si dejó uno.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({
    turno: str('El código del turno, de verAgenda.'),
    accion: { type: 'string', enum: Object.keys(ACCIONES_DEL_TURNO), description: 'Qué hacer.' },
    motivo: str('El motivo, si lo dijo. Al cancelar, el cliente lo lee.'),
  }, ['turno', 'accion']);

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    const r = await this.turno(args, ctx);
    const que = ACCIONES_DEL_TURNO[args.accion as AccionDelTurno] ?? dato(args.accion);
    return `${que} ${await this.descripcionDelTurno(r, ctx)}${tieneValor(args.motivo) ? `. Motivo: ${entreComillas(args.motivo)}` : ''}`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const faltan = [...(tieneValor(args.turno) ? [] : ['qué turno']), ...(tieneValor(args.accion) ? [] : ['qué hacer con el turno'])];
    if (faltan.length) return fallaDeDatos(faltan);
    if (!Object.prototype.hasOwnProperty.call(ACCIONES_DEL_TURNO, String(args.accion))) return fallaDeDatos([], [{ campo: 'accion', motivo: 'no existe', opciones: Object.keys(ACCIONES_DEL_TURNO) }]);
    const r = await this.turno(args, ctx);
    if (!OCUPAN.includes(r.estado)) return fallaDeDatos([], [{ campo: 'turno', motivo: `ya está ${ETIQUETA[r.estado]}` }]);
    if (args.accion === 'confirmar' && r.estado !== 'PENDIENTE') return fallaDeDatos([], [{ campo: 'turno', motivo: `ya está ${ETIQUETA[r.estado]}` }]);
    if ((args.accion === 'atendido' || args.accion === 'ausente') && r.inicio > new Date()) return fallaDeDatos([], [{ campo: 'turno', motivo: 'todavía no llegó la hora de ese turno' }]);
    if ((args.accion === 'atendido' || args.accion === 'ausente') && r.estado === 'PENDIENTE') return fallaDeDatos([], [{ campo: 'turno', motivo: 'primero hay que confirmarlo' }]);
    return { ok: true as const };
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const r = await this.turno(args, ctx);
    const motivo = tieneValor(args.motivo) ? texto(args.motivo).slice(0, 300) : undefined;
    if (args.accion === 'cancelar') {
      const { sena } = await this.s.reservas.cancelar(ctx.businessId, { id: r.id }, { actor: 'NEGOCIO', memberId: ctx.userId, motivo });
      return { label: 'Turno cancelado', ...(sena === 'DEVUELTA' ? { aviso: `Había pagado ${monto(Number(r.pagado))}: acordate de devolvérselo, eso no sale solo.` } : {}) };
    }
    await this.s.reservas.transicionPanel(ctx.businessId, r.id, ctx.userId, args.accion === 'confirmar' ? 'CONFIRMADA' : args.accion === 'atendido' ? 'COMPLETADA' : 'AUSENTE', { motivo });
    return { label: 'Turno actualizado' };
  }
}

export class CancelarTurnosTool extends EscrituraDeTurnos {
  name = 'cancelarTurnos';
  description = 'Cancela TODOS los turnos por venir de un día, unas horas o varios días (por ejemplo, después de cerrar la agenda). Para uno solo usá cambiarEstadoDeTurno.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({ ...RANGO, motivo: str('El motivo: el cliente lo lee en el correo.') }, ['desde']);

  private async alcanzados(args: Args, ctx: ToolExecutionContext) {
    const quien = await this.profesional(args, ctx);
    if (!esFecha(args.desde) || (tieneValor(args.hasta) && !esFecha(args.hasta))) return { quien, turnos: [] as Reserva[] };
    const { inicio, fin } = rangoEnInstantes(args);
    const turnos = await this.s.prisma.reserva.findMany({
      where: { businessId: ctx.businessId, modulo: MODULO, estado: { in: ['PENDIENTE', 'CONFIRMADA'] }, inicio: { lt: fin, gt: new Date() }, fin: { gt: inicio }, ...(quien ? { recursoId: quien.id } : {}) },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }], take: MAX_CANCELAR + 1,
    });
    return { quien, turnos };
  }

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    const { quien, turnos } = await this.alcanzados(args, ctx);
    const lista = turnos.slice(0, 8).map((r) => `${dato(r.clienteNombre)} (${fechaTxt(r.fecha)} ${hhmm(fechaYMinutos(r.inicio).minutos)})`).join(', ');
    return `Cancelar ${turnos.length === 1 ? 'el turno' : `los ${turnos.length} turnos`} de ${quien ? entreComillas(quien.name) : 'todo el negocio'} ${rangoTxt(args)}${lista ? `: ${lista}${turnos.length > 8 ? ` y ${turnos.length - 8} más` : ''}` : ''}${tieneValor(args.motivo) ? `. Motivo: ${entreComillas(args.motivo)}` : ''}`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const r = revisarRango(args);
    if (!r.ok) return r;
    const { turnos } = await this.alcanzados(args, ctx);
    if (!turnos.length) return fallaDeDatos([], [{ campo: 'desde', motivo: 'no hay turnos por venir en ese horario' }]);
    return turnos.length > MAX_CANCELAR ? fallaDeDatos([], [{ campo: 'desde', motivo: `son más de ${MAX_CANCELAR} turnos: hacelo de a menos días` }]) : r;
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const { turnos } = await this.alcanzados(args, ctx);
    const motivo = tieneValor(args.motivo) ? texto(args.motivo).slice(0, 300) : undefined;
    let hechos = 0;
    let conSena = 0;
    let sinCorreo = 0;
    for (const t of turnos) {
      try {
        const { sena } = await this.s.reservas.cancelar(ctx.businessId, { id: t.id }, { actor: 'NEGOCIO', memberId: ctx.userId, motivo });
        hechos++;
        if (sena === 'DEVUELTA') conSena++;
        if (!t.clienteEmail) sinCorreo++;
      } catch { /* lo canceló o lo cambió otra persona en el medio: se cuenta abajo como no hecho */ }
    }
    if (!hechos) throw new Error('no se pudo cancelar ninguno');
    const avisos = [
      ...(hechos < turnos.length ? [`${turnos.length - hechos} no se pudieron cancelar: revisalos en la agenda.`] : []),
      ...(sinCorreo ? [`${sinCorreo} no ${sinCorreo === 1 ? 'dejó' : 'dejaron'} correo: a ${sinCorreo === 1 ? 'esa persona' : 'esas personas'} hay que avisarle${sinCorreo === 1 ? '' : 's'} por teléfono.`] : []),
      ...(conSena ? [`${conSena} había${conSena === 1 ? '' : 'n'} pagado algo: acordate de devolverlo, eso no sale solo.`] : []),
    ];
    return { label: `${hechos} turnos cancelados`, data: { cancelados: hechos }, ...(avisos.length ? { aviso: avisos.join('\n') } : {}) };
  }
}

export class MoverTurnoTool extends EscrituraDeTurnos {
  name = 'moverTurno';
  description = 'Pasa un turno a otro día u horario, con la misma persona. Al cliente le llega un correo si dejó uno.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({ turno: str('El código del turno, de verAgenda.'), fecha: str(`Día nuevo, ${FECHA}.`), hora: str('Hora nueva, como 14:30.') }, ['turno', 'fecha', 'hora']);

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    const r = await this.turno(args, ctx);
    return `Mover ${await this.descripcionDelTurno(r, ctx)}, al ${fechaTxt(args.fecha)} a las ${dato(args.hora)}`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const faltan = [...(tieneValor(args.turno) ? [] : ['qué turno']), ...(tieneValor(args.fecha) ? [] : ['a qué día']), ...(tieneValor(args.hora) ? [] : ['a qué hora'])];
    if (faltan.length) return fallaDeDatos(faltan);
    const invalidos = [fechaFutura('fecha', args.fecha), horaInvalida('hora', args.hora)].filter((x): x is Invalido => !!x);
    if (invalidos.length) return fallaDeDatos([], invalidos);
    const r = await this.turno(args, ctx);
    return r.estado === 'CONFIRMADA' || r.estado === 'PENDIENTE' ? { ok: true as const } : fallaDeDatos([], [{ campo: 'turno', motivo: `está ${ETIQUETA[r.estado]}: no se puede mover` }]);
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const r = await this.turno(args, ctx);
    await this.s.reservas.reprogramar(ctx.businessId, { id: r.id }, { fecha: String(args.fecha), inicioMinutos: minutosDe(args.hora)! }, { actor: 'NEGOCIO', memberId: ctx.userId });
    return { label: 'Turno movido' };
  }
}

export class AnotarTurnoTool extends EscrituraDeTurnos {
  name = 'anotarTurno';
  description = 'Anota un turno que le pidieron por teléfono o en persona. Queda confirmado.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({
    cliente: str('Nombre del cliente.'), telefono: str('Teléfono del cliente, si lo dio.'), servicio: str('Qué se va a hacer.'),
    profesional: str('Con quién. Se puede omitir solo si atiende una persona.'), fecha: str(`El día, ${FECHA}.`), hora: str('La hora, como 14:30.'),
  }, ['cliente', 'servicio', 'fecha', 'hora']);

  /** Con quién es: el que nombró, o el único que hace ese servicio. null si hay varios y no dijo. */
  private async conQuien(args: Args, ctx: ToolExecutionContext, recursoIds: string[]): Promise<Candidato | null> {
    const nombrado = await this.profesional(args, ctx);
    if (nombrado) return nombrado;
    const todos = (await this.profesionales(ctx)).filter((p) => !recursoIds.length || recursoIds.includes(p.id));
    return todos.length === 1 ? todos[0] : null;
  }

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    const x = await this.servicio(args, ctx);
    const quien = await this.conQuien(args, ctx, x.recursoIds);
    return `Anotar un turno para ${entreComillas(args.cliente)}${tieneValor(args.telefono) ? ` (tel. ${dato(args.telefono)})` : ''}: ${entreComillas(x.nombre)}${quien ? ` con ${entreComillas(quien.name)}` : ''}, el ${fechaTxt(args.fecha)} a las ${dato(args.hora)}, ${monto(Number(x.precio))}`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const faltan = ([['cliente', 'el nombre del cliente'], ['servicio', 'qué servicio'], ['fecha', 'qué día'], ['hora', 'a qué hora']] as const).filter(([k]) => !tieneValor(args[k])).map(([, t]) => t);
    const invalidos = [tieneValor(args.fecha) ? fechaFutura('fecha', args.fecha) : null, tieneValor(args.hora) ? horaInvalida('hora', args.hora) : null].filter((x): x is Invalido => !!x);
    if (faltan.length || invalidos.length) return fallaDeDatos(faltan, invalidos);
    const x = await this.servicio(args, ctx);
    const quien = await this.conQuien(args, ctx, x.recursoIds);
    if (!quien) return fallaDeDatos([`con quién (${(await this.profesionales(ctx)).map((p) => p.name).join(', ')})`]);
    return validarConServicio(() => this.s.reservas.resolverPedido(ctx.businessId, { modulo: MODULO, recursoId: quien.id, servicioId: x.id, fecha: String(args.fecha), inicioMinutos: minutosDe(args.hora)! }, 'panel', new Date()));
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const x = await this.servicio(args, ctx);
    const quien = await this.conQuien(args, ctx, x.recursoIds);
    if (!quien) throw new Error('falta decir con quién es');
    const r = await this.s.reservas.crear(
      ctx.businessId,
      { modulo: MODULO, recursoId: quien.id, servicioId: x.id, fecha: String(args.fecha), inicioMinutos: minutosDe(args.hora)! },
      { estado: 'CONFIRMADA', origen: 'PANEL', actor: 'NEGOCIO', memberId: ctx.userId, cliente: { nombre: texto(args.cliente).slice(0, 120), telefono: texto(args.telefono).slice(0, 40) || null, email: null } },
    );
    return { label: `Turno ${r.codigo} anotado`, data: { codigo: r.codigo } };
  }
}

// ─── Plata que no sale de un turno ──────────────────────────────────

const montoInvalido = (x: unknown): Invalido[] =>
  (typeof x === 'number' && x >= 1 && x <= 100_000_000 ? [] : [{ campo: 'monto', motivo: 'tiene que ser un número en pesos, sin puntos' }]);

/** Hoy o antes. Sin fecha, hoy. */
function fechaPasada(x: unknown): Invalido[] {
  if (!tieneValor(x)) return [];
  if (!esFecha(x)) return [{ campo: 'fecha', motivo: `tiene que ser una fecha que exista, en formato ${FECHA}` }];
  return x > hoyEs() ? [{ campo: 'fecha', motivo: 'todavía no llegó' }] : [];
}

export class AnotarGastoTool extends EscrituraDeTurnos {
  name = 'anotarGasto';
  description = 'Anota un gasto del negocio (insumos, alquiler, luz). Se resta en Ganancias.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({ concepto: str('En qué se gastó.'), monto: num('Cuánto, en pesos, sin puntos.'), fecha: str(`Qué día, ${FECHA}. Sin esto, hoy.`) }, ['concepto', 'monto']);

  async describirAccion(args: Args) {
    return `Anotar un gasto del negocio de ${monto(args.monto)}: ${entreComillas(args.concepto)}, ${tieneValor(args.fecha) ? `del ${fechaTxt(args.fecha)}` : 'de hoy'}`;
  }

  protected async validar(args: Args) {
    const faltan = [...(texto(args.concepto).length >= 2 ? [] : ['en qué se gastó']), ...(presente(args.monto) ? [] : ['cuánto'])];
    const invalidos = [...(presente(args.monto) ? montoInvalido(args.monto) : []), ...fechaPasada(args.fecha)];
    return faltan.length || invalidos.length ? fallaDeDatos(faltan, invalidos) : { ok: true as const };
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    await this.s.movimientos.crear(cuentaDe(ctx), {
      modulo: MODULO, tipo: 'GASTO_NEGOCIO', concepto: texto(args.concepto).slice(0, 120), monto: Number(args.monto), fecha: tieneValor(args.fecha) ? String(args.fecha) : hoyEs(),
    });
    return { label: 'Gasto anotado' };
  }
}

export class AnotarAdelantoTool extends EscrituraDeTurnos {
  name = 'anotarAdelanto';
  description = 'Anota plata que se le adelantó a alguien del equipo. Se descuenta de su próximo pago en Ganancias.';
  requiredPermissions = ['reservas.manage'];
  parameters = objeto({ persona: str('A quién.'), monto: num('Cuánto, en pesos, sin puntos.'), fecha: str(`Qué día, ${FECHA}. Sin esto, hoy.`) }, ['persona', 'monto']);

  private async persona(args: Args, ctx: ToolExecutionContext): Promise<Candidato> {
    const equipo = personasDelEquipo((await this.s.catalogo.configOFalla(ctx.businessId, MODULO)).datos).map((p) => ({ id: p.id, name: p.nombre }));
    const buscado = String(args.persona ?? '');
    const r = resolverNombre(buscado, equipo);
    if (r.ok) return r.entidad;
    const i = invalidoDeResolucion('persona', buscado, r, { singular: 'persona del equipo', plural: 'personas en el equipo', femenino: true });
    throw new AccionInvalida(`${i.campo}: ${i.motivo}`, { invalidos: [i] });
  }

  async describirAccion(args: Args, ctx: ToolExecutionContext) {
    return `Anotar un adelanto de ${monto(args.monto)} para ${entreComillas((await this.persona(args, ctx)).name)}, ${tieneValor(args.fecha) ? `del ${fechaTxt(args.fecha)}` : 'de hoy'}. Se descuenta de su próximo pago`;
  }

  protected async validar(args: Args, ctx: ToolExecutionContext) {
    const faltan = [...(tieneValor(args.persona) ? [] : ['a quién']), ...(presente(args.monto) ? [] : ['cuánto'])];
    const invalidos = [...(presente(args.monto) ? montoInvalido(args.monto) : []), ...fechaPasada(args.fecha)];
    if (faltan.length || invalidos.length) return fallaDeDatos(faltan, invalidos);
    await this.persona(args, ctx);
    return { ok: true as const };
  }

  protected async correr(args: Args, ctx: ToolExecutionContext) {
    const p = await this.persona(args, ctx);
    await this.s.movimientos.crear(cuentaDe(ctx), {
      modulo: MODULO, tipo: 'ADELANTO', personaId: p.id, concepto: 'Adelanto', monto: Number(args.monto), fecha: tieneValor(args.fecha) ? String(args.fecha) : hoyEs(),
    });
    return { label: 'Adelanto anotado' };
  }
}

/** Todas, para registrarlas juntas (orbi.module.ts) y probarlas juntas (tool-catalog.spec.ts). */
export const toolsDeTurnos = (s: ServiciosDeTurnos): OrbiTool[] => [
  new VerAgendaTool(s), new VerHorariosLibresTool(s), new VerServiciosTool(s), new ResumenDeTurnosTool(s),
  new CambiarServicioTool(s), new AgregarServicioTool(s), new CerrarAgendaTool(s), new AbrirAgendaTool(s),
  new CambiarEstadoDeTurnoTool(s), new CancelarTurnosTool(s), new MoverTurnoTool(s), new AnotarTurnoTool(s),
  new AnotarGastoTool(s), new AnotarAdelantoTool(s),
];
