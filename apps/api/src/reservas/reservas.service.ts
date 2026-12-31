import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma, Reserva, ReservaActor, ReservaConfig, ReservaEstado, ReservaEspera, ReservaModulo, ReservaOrigen, ReservaRecurso } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { describeError } from '../common/utils/describe-error.util';
import { ReservasCatalogoService, datosAlojamiento } from './reservas-catalogo.service';
import { SIN_LA_SENA, plazoDeLaSena } from './dominio/plazo-sena';
import { DisponibilidadService, type Modo, type ReglasDelRecurso } from './disponibilidad.service';
import { ReservasAvisosService } from './reservas-avisos.service';
import { ReservasAvanzadoService, type Ajuste } from './reservas-avanzado.service';
import { ReservasFaltasService } from './reservas-faltas.service';
import { ReservasPuntosService } from './reservas-puntos.service';
import { desdeDonde, ETIQUETA, mensajeTransicion, OCUPAN } from './dominio/estados';
import { aperturaDelDia, horarioEfectivo, sesionesDelDia, type HorarioSemanal } from './dominio/horario';
import { minutosAbiertos, seMidePorTiempo } from './dominio/ocupacion';
import { extrasElegidos, precioTotal, sena as calcularSena, type ExtraElegido } from './dominio/precio';
import { precioConReglas, reglasDePrecio } from './dominio/precio-por-horario';
import { precioDeEstadia, tarifaDeAlojamiento } from './dominio/estadia';
import { diasEntre, esFecha, fechaYMinutos, instante, MINUTOS_DIA } from './dominio/tiempo';
import { generarCodigo, generarToken } from './dominio/codigos';
import { deMasDe, partesDe, type ParteDeServicio } from './dominio/servicios-juntos';
import { sinClavesDeModulo } from './dominio/datos-del-modulo';
import { finalDelTelefono, mismoTelefono, telefonoCanonico } from './dominio/telefono';
import { esDeUnaSerie, SEGUIDOS_DE_UN_TURNO_FIJO } from './dominio/turnos-fijos';
import { tomarRecurso as tomarFilaDelRecurso, type FilaRecurso } from './candado';
import type { PedidoReservaDto } from './dto/reservas.dto';
import { ClienteDeReservasDto, miReservaDto, MisReservasDto, PoliticaDto, ResumenDto, ResumenRecursoDto } from './reservas.types';

/** Lo que hace falta de la config para calcular la seña: el porcentaje o el monto fijo. */
type ReglaDeSena = { senaPorcentaje: number; senaMonto: number };

type Db = Prisma.TransactionClient | PrismaService;

/** Una fila del resumen: las reservas de un recurso en un estado. La plata llega como Decimal. */
interface FilaResumen { recursoId: string; estado: ReservaEstado; cantidad: number; minutos: number; precio: Prisma.Decimal; pagado: Prisma.Decimal }

interface FilaCliente {
  clave: string; nombre: string; telefono: string | null; email?: string | null; visitas: number; ausencias: number; ultimaVisita: string | null; gastado: Prisma.Decimal | null;
}

/**
 * La clave de la persona de una reserva, la misma que arma el panel (clienteKey en
 * apps/web/src/modules/turnos/datos/origen/mapear.ts): la ficha, el teléfono con 6 dígitos o
 * más, el email en minúsculas o la reserva sola. Si cambia una, cambia la otra (y la tercera:
 * claveDeCliente en dominio/alcance-turnos.ts).
 */
export const CLAVE_CLIENTE = Prisma.sql`COALESCE(
  "cliente_id",
  CASE WHEN length(regexp_replace(COALESCE("cliente_telefono", ''), '[^0-9]', '', 'g')) >= 6 THEN 'tel:' || regexp_replace("cliente_telefono", '[^0-9]', '', 'g') END,
  CASE WHEN COALESCE("cliente_email", '') <> '' THEN 'mail:' || lower("cliente_email") END,
  'reserva:' || "id"
)`;

const soloDe = (recursoId?: string) => (recursoId ? Prisma.sql`AND "recurso_id" = ${recursoId}` : Prisma.empty);

/** Hasta cuántas personas trae la lista de clientes (las que reservaron hace menos), y cuántas reservas el historial de una. */
export const MAX_CLIENTES = 2000;
export const MAX_HISTORIAL_CLIENTE = 300;

/** Sumar plata con decimales deja restos (0.1 + 0.2): se redondea al centavo. */
const aCentavos = (n: number): number => Math.round(n * 100) / 100;

export interface DatosCliente {
  nombre: string;
  telefono?: string | null;
  email?: string | null;
}

export interface OpcionesCrear {
  estado: 'RETENIDA' | 'PENDIENTE' | 'CONFIRMADA';
  origen: ReservaOrigen;
  actor: ReservaActor;
  memberId?: string;
  cliente?: DatosCliente;
  clienteId?: string;
  clave?: string;
  notas?: string;
  notaInterna?: string;
  fueraDeHorario?: boolean;
  precioManual?: number;
  /** Sin el correo de "te esperamos": a quien vino sin turno ya lo atendieron. */
  sinAviso?: boolean;
  /** Cuántas franjas seguidas entran, en vez de las del recurso. Lo dice solo un turno fijo (dominio/turnos-fijos.ts): no viene en ningún DTO. */
  seguidos?: number;
}

export type SenaAlCancelar = 'DEVUELTA' | 'PERDIDA' | 'SIN_SENA';

interface PedidoResuelto {
  reglas: ReglasDelRecurso;
  inicio: Date;
  fin: Date;
  fecha: string;
  cantidad: number;
  precio: number;
  sena: number;
  extras: ExtraElegido[];
  servicio: { id: string; nombre: string; duracionMinutos: number; precio: number; partes?: ParteDeServicio[] } | null;
}

/**
 * Lo que hace falta del recurso para darle un lugar a alguien de la lista de
 * espera. El margen es el que cuenta una reserva nueva (0 en una clase). El
 * cupo y si está activo no van acá: salen de la fila tomada con el candado.
 */
type RecursoDeEspera = { id: string; precio: Prisma.Decimal; modulo: ReservaModulo; margenMinutos: number };

/** Por qué en un horario no se le da el lugar a nadie, aunque quede cupo. */
type TrabaDeLugar = 'ya-empezo' | 'pausado' | 'bloqueado';

/** Lo que se le dice al negocio en cada caso ('pausado' lleva el nombre del recurso: se arma donde se usa). */
const MENSAJE_TRABA: Record<Exclude<TrabaDeLugar, 'pausado'>, string> = {
  'ya-empezo': 'Ese horario ya empezó: si la persona vino, anotala directo.',
  bloqueado: 'Ese horario está bloqueado por el negocio.',
};

/** Con qué empieza ese paso en el historial: el panel lo reconoce por esto (datos/origen/mapear.ts). */
const CAMBIO_DE_SERVICIO = 'Cambio de servicio';
const INTENTOS_CODIGO = 5;
/** "Mis turnos": cuántas próximas se muestran como mucho, y cuántas anteriores por página. */
const PROXIMAS_MAXIMAS = 50;
const ANTERIORES_POR_PAGINA = 20;
const HORA_MS = 3_600_000;
const MAX_DIAS_LISTADO = 93;

// El motor de reservas: el único lugar que crea, mueve y cierra reservas de
// los tres módulos. Cómo se defiende (ver README.md):
//
// - Crear y reprogramar corren en una transacción que PRIMERO toma el candado
//   de la fila del recurso (SELECT … FOR UPDATE). Dos pedidos sobre el mismo
//   recurso entran de a uno: el segundo espera al primero y, cuando cuenta,
//   ya ve la reserva nueva y recibe 409. Debajo, la base tiene la restricción
//   de exclusión para los recursos exclusivos: si algún camino se la saltea,
//   el INSERT falla igual (23P01 → 409).
// - Antes de contar se vencen las retenidas pasadas de ese recurso: un lugar
//   que alguien dejó a medias se libera solo, sin esperar al cron.
// - Toda transición de estado es un compare-and-set (updateMany con el estado
//   de partida y, si viene, la version): nunca se pisa lo que otro hizo.
// - La clave de idempotencia hace que repetir un pedido devuelva la misma
//   reserva en vez de crear dos.
@Injectable()
export class ReservasService {
  private readonly logger = new Logger(ReservasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: ReservasCatalogoService,
    private readonly disponibilidad: DisponibilidadService,
    private readonly avisos: ReservasAvisosService,
    // Opcional solo para los tests unitarios; Nest lo inyecta siempre.
    private readonly audit?: AuditService,
    // El Avanzado de Turnos (tarjeta de fidelidad y regla de faltas). Opcional por lo mismo: sin él, nada cambia.
    @Optional() private readonly avanzado?: ReservasAvanzadoService,
    // Los puntos que suma un turno atendido. Opcional por lo mismo.
    @Optional() private readonly puntos?: ReservasPuntosService,
    // El módulo «Faltas» de Alquileres. Opcional por lo mismo.
    @Optional() private readonly faltas?: ReservasFaltasService,
  ) {}

  // ─── Resolver qué se pide ──────────────────────────────────────────────────

  /**
   * Traduce el pedido (recurso, día, hora, servicio…) a un rango de instantes
   * con su precio, verificando todo lo que no necesita el candado: que el
   * recurso y el servicio existan y estén activos, que el horario caiga en la
   * apertura y en la grilla, la anticipación mínima y máxima, los bloqueos.
   */
  async resolverPedido(
    businessId: string,
    pedido: PedidoReservaDto,
    modo: Modo,
    ahora: Date,
    /** `desdeAntes`: cuándo empieza la reserva que se está moviendo. Si no cambia, puede haber empezado hace días (alargar una estadía en curso). */
    opciones: { fueraDeHorario?: boolean; precioManual?: number; desdeAntes?: Date; seguidos?: number } = {},
  ): Promise<PedidoResuelto> {
    if (!esFecha(pedido.fecha) || (pedido.fechaHasta && !esFecha(pedido.fechaHasta))) throw new BadRequestException('Esa fecha no existe.');
    const reglas = await this.disponibilidad.reglasDe(businessId, pedido.modulo, pedido.recursoId, pedido.servicioId, pedido.duracionMinutos, opciones.seguidos, pedido.tambien);
    const { config, recurso, servicio } = reglas;
    if (modo === 'publico' && !config.activo) throw new NotFoundException('Las reservas online están pausadas por el momento.');
    if (!recurso.activo) throw new BadRequestException(`${recurso.nombre} no está disponible por el momento.`);
    if (modo === 'publico' && servicio && !servicio.reservableOnline) throw new BadRequestException(`${servicio.nombre} se reserva solo por el negocio.`);
    const cantidad = pedido.cantidad ?? 1;
    if (cantidad > recurso.cupo) throw new BadRequestException(recurso.cupo === 1 ? 'Acá se reserva de a un lugar.' : `Hay ${recurso.cupo} lugares como máximo.`);
    // En el sitio de un gimnasio cada persona reserva su lugar: con más de uno por pedido, una sola persona dejaba una
    // clase completa sin dar sus datos (auditoría de seguridad de Gimnasio, 29/11). El panel sí anota de a varios.
    if (modo === 'publico' && pedido.modulo === 'GIMNASIO' && cantidad > 1) throw new BadRequestException('Desde el sitio se reserva de a un lugar por persona.');

    let inicio: Date;
    let fin: Date;
    let unidades = 1;
    if (recurso.tipo === 'ALOJAMIENTO') {
      if (!pedido.fechaHasta) throw new BadRequestException('Decinos hasta qué día (check-out).');
      const noches = diasEntre(pedido.fecha, pedido.fechaHasta);
      const { checkIn, checkOut, nochesMinimas, nochesMaximas } = datosAlojamiento(recurso.datos);
      if (noches < 1) throw new BadRequestException('El check-out tiene que ser después del check-in.');
      if (noches < nochesMinimas) throw new BadRequestException(`La estadía mínima es de ${nochesMinimas} ${nochesMinimas === 1 ? 'noche' : 'noches'}.`);
      // Solo desde el sitio: sin tope, cualquiera tomaba la propiedad por años sin pagar. El negocio, en su panel, carga lo que quiera.
      if (modo === 'publico' && noches > nochesMaximas) throw new BadRequestException(`La estadía máxima es de ${nochesMaximas} ${nochesMaximas === 1 ? 'noche' : 'noches'}. Para quedarte más, escribile al negocio.`);
      inicio = instante(pedido.fecha, checkIn);
      fin = instante(pedido.fechaHasta, checkOut);
      unidades = noches;
    } else {
      if (pedido.inicioMinutos === undefined) throw new BadRequestException('Elegí un horario.');
      const m = pedido.inicioMinutos;
      if (recurso.tipo === 'CLASE') {
        const sesion = sesionesDelDia(reglas.horario, pedido.fecha).find((s) => s[0] === m);
        if (!sesion && !opciones.fueraDeHorario) throw new BadRequestException('Ese día no hay clase a esa hora.');
        inicio = instante(pedido.fecha, m);
        fin = instante(pedido.fecha, sesion ? sesion[1] : m + reglas.duracionBase);
      } else {
        inicio = instante(pedido.fecha, m);
        fin = new Date(inicio.getTime() + reglas.duracion * 60_000);
        unidades = reglas.duracion / reglas.duracionBase;
        if (!opciones.fueraDeHorario) {
          const apertura = aperturaDelDia(reglas.horario, pedido.fecha);
          const tramo = apertura.find(([a, b]) => m >= a && m + reglas.duracion <= b);
          if (!tramo) throw new BadRequestException(apertura.length === 0 ? 'Ese día está cerrado.' : 'Ese horario está fuera de la apertura.');
          // En Turnos el negocio da el turno a la hora que quiere: la grilla es para el sitio.
          if (!(modo === 'panel' && pedido.modulo === 'TURNOS') && (m - tramo[0]) % reglas.paso !== 0) throw new BadRequestException(`Los horarios arrancan cada ${reglas.paso} minutos.`);
        }
      }
    }

    // Anticipación: en el sitio, ni demasiado pronto ni demasiado lejos. En el
    // panel se puede registrar algo que ya pasó (hasta un día atrás; en Turnos, una semana: quien vino sin turno).
    if (modo === 'publico') {
      const minimo = ahora.getTime() + config.anticipacionMinimaMinutos * 60_000;
      if (inicio.getTime() < minimo) {
        throw new BadRequestException(inicio < ahora ? 'Ese horario ya pasó.' : `Hay que reservar con al menos ${describirMinutos(config.anticipacionMinimaMinutos)} de anticipación.`);
      }
      if (diasEntre(fechaYMinutos(ahora).fecha, pedido.fecha) > config.anticipacionMaximaDias) {
        throw new BadRequestException(`Se puede reservar hasta ${config.anticipacionMaximaDias} días adelante.`);
      }
    } else if (inicio.getTime() < ahora.getTime() - (pedido.modulo === 'TURNOS' ? 7 * 24 : 24) * HORA_MS && inicio.getTime() !== opciones.desdeAntes?.getTime()) {
      throw new BadRequestException('Ese horario ya pasó.');
    }

    const bloqueos = await this.disponibilidad.bloqueosEntre(businessId, pedido.modulo, recurso.id, inicio, fin);
    this.rechazarSiEstaBloqueado(bloqueos, modo, recurso.tipo);

    const datos = (recurso.datos && typeof recurso.datos === 'object' ? recurso.datos : {}) as Record<string, unknown>;
    const extras = extrasElegidos(datos.extras, pedido.extras);
    const base = servicio ? Number(servicio.precio) : Number(recurso.precio);
    // Una estadía se cobra noche por noche (temporadas, fin de semana, limpieza: dominio/estadia.ts).
    // Sin tarifa cargada da lo de siempre: el precio del recurso por las noches.
    // Una cancha (Alquileres) con precios por horario cobra cada turno con el ajuste de su franja
    // (dominio/precio-por-horario.ts, el mismo cálculo que muestra el sitio). Sin reglas, lo de siempre.
    const conReglas = recurso.tipo === 'CANCHA' && !servicio && pedido.inicioMinutos !== undefined
      ? precioConReglas(base, reglas.duracionBase, unidades, pedido.fecha, pedido.inicioMinutos, reglasDePrecio(recurso.datos))
      : null;
    const calculado = recurso.tipo === 'ALOJAMIENTO' && pedido.fechaHasta
      ? precioTotal(precioDeEstadia(pedido.fecha, pedido.fechaHasta, tarifaDeAlojamiento(base, recurso.datos)).total, 1, extras)
      : conReglas !== null
        ? precioTotal(conReglas, 1, extras)
        : precioTotal(base, recurso.tipo === 'CLASE' ? cantidad : unidades, extras);
    const precio = opciones.precioManual ?? calculado;
    return {
      reglas, inicio, fin, fecha: fechaYMinutos(inicio).fecha, cantidad, precio,
      sena: calcularSena(precio, config.senaPorcentaje, config.senaMonto), extras,
      servicio: servicio ? { id: servicio.id, nombre: servicio.nombre, duracionMinutos: servicio.duracionMinutos, precio: Number(servicio.precio), ...(reglas.partes ? { partes: reglas.partes } : {}) } : null,
    };
  }

  // ─── Crear ────────────────────────────────────────────────────────────────

  /**
   * La única forma de crear una reserva. Si viene `clave` y ya existe una
   * reserva con esa clave en el negocio, la devuelve sin crear otra.
   */
  async crear(businessId: string, pedido: PedidoReservaDto, o: OpcionesCrear, ahora = new Date()): Promise<Reserva> {
    if (o.clave) {
      const repetida = await this.prisma.reserva.findUnique({ where: { businessId_claveIdempotencia: { businessId, claveIdempotencia: o.clave } } });
      if (repetida) return repetida;
    }
    const modo: Modo = o.origen === 'PANEL' ? 'panel' : 'publico';
    const p = await this.resolverPedido(businessId, pedido, modo, ahora, { fueraDeHorario: o.fueraDeHorario, precioManual: o.precioManual, seguidos: o.seguidos });
    // Desde el sitio, `datos` llega sin lo que escribe un módulo con sus reglas (datos.gimnasio: con qué se pagó un
    // lugar). El panel lo trae solo por GimnasioService; la ruta del motor en el panel lo saca antes (controlador).
    const datosDelPedido = o.origen === 'TIENDA' ? sinClavesDeModulo(pedido.datos) : pedido.datos;
    const { config, recurso } = p.reglas;

    let cliente: DatosCliente | null = o.cliente ?? null;
    let clienteId: string | null = null;
    if (o.clienteId) {
      const ficha = await this.prisma.customer.findFirst({ where: { id: o.clienteId, businessId, deletedAt: null } });
      if (!ficha) throw new BadRequestException('Esa ficha de cliente no existe.');
      clienteId = ficha.id;
      cliente ??= { nombre: [ficha.firstName, ficha.lastName].filter(Boolean).join(' '), telefono: ficha.phone, email: ficha.email };
    }
    if (o.estado !== 'RETENIDA' && !cliente) throw new BadRequestException('Elegí un cliente o cargá sus datos.');
    if (cliente && o.origen === 'TIENDA') await this.verificarTope(businessId, config.maximoActivasPorCliente, cliente, ahora);
    if (cliente && !clienteId) clienteId = await this.vincularCliente(businessId, cliente);
    // Alquileres: quien juntó faltas o fue bloqueado no reserva solo por el sitio (reservas-faltas.service.ts).
    if (cliente && o.origen === 'TIENDA' && pedido.modulo === 'ALQUILERES') await this.faltas?.exigirQuePueda(businessId, config.datos, { clienteId, telefono: cliente.telefono, email: cliente.email }, ahora);

    // Turnos con la persona ya identificada: el canje de la tarjeta y la regla de faltas (reservas-avanzado.service.ts).
    // Una retenida todavía no tiene a nadie: se aplica al confirmarla (confirmarRetenida).
    let estado = o.estado;
    let precio = p.precio;
    let sena = p.sena;
    let datos: Record<string, unknown> | null = datosDelPedido ? { ...(datosDelPedido as Record<string, unknown>) } : null;
    let notaInterna = o.notaInterna ?? null;
    if (this.avanzado && pedido.modulo === 'TURNOS' && clienteId && estado !== 'RETENIDA') {
      const aj = await this.ajustar(businessId, config.datos, p.reglas.partes ?? null, {
        clienteId, servicioId: p.servicio?.id ?? null, precio, sena, origen: o.origen, precioManual: o.precioManual !== undefined,
        turno: { fecha: p.fecha, minutos: fechaYMinutos(p.inicio).minutos, recursoId: recurso.id },
      });
      ({ precio, sena } = aj);
      if (aj.pendiente && estado === 'CONFIRMADA') estado = 'PENDIENTE';
      if (aj.datos) datos = { ...(datos ?? {}), ...aj.datos };
      if (aj.nota) notaInterna = [notaInterna, aj.nota].filter(Boolean).join(' ').slice(0, 500);
    }

    for (let intento = 1; ; intento++) {
      try {
        const creada = await this.prisma.$transaction(
          async (tx) => {
            await this.tomarRecurso(tx, businessId, recurso.id);
            await this.vencerRetenidasDe(tx, businessId, recurso.id, ahora);
            await this.verificarLugar(tx, businessId, p, modo, ahora);
            const reserva = await tx.reserva.create({
              data: {
                businessId, modulo: pedido.modulo, recursoId: recurso.id, servicioId: p.servicio?.id ?? null,
                codigo: generarCodigo(), tokenAcceso: generarToken(), estado, origen: o.origen,
                inicio: p.inicio, fin: p.fin, fecha: p.fecha, cantidad: p.cantidad, exclusivo: recurso.cupo === 1,
                retenidaHasta: estado === 'RETENIDA'
                  ? new Date(ahora.getTime() + config.retencionMinutos * 60_000)
                  : plazoDeLaSena({ modulo: pedido.modulo, origen: o.origen, estado, inicio: p.inicio, sena }, ahora),
                clienteId, clienteNombre: cliente?.nombre ?? '', clienteTelefono: cliente?.telefono ?? null, clienteEmail: cliente?.email?.toLowerCase() ?? null,
                notas: o.notas ?? null, notaInterna,
                servicio: p.servicio ? (p.servicio as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
                extras: p.extras.length ? (p.extras as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
                datos: datos ? (datos as Prisma.InputJsonValue) : Prisma.DbNull,
                precio, sena,
                confirmadaEn: estado === 'CONFIRMADA' ? ahora : null,
                claveIdempotencia: o.clave ?? null, creadaPorMemberId: o.memberId ?? null,
              },
            });
            await tx.reservaHistorial.create({ data: { businessId, reservaId: reserva.id, de: null, a: estado, quien: o.actor, memberId: o.memberId ?? null } });
            return reserva;
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5000, timeout: 15000 },
        );
        if (o.origen === 'PANEL') {
          await this.audit?.registrar({ businessId, memberId: o.memberId, entityType: 'reserva', entityId: creada.id, action: 'CREATE', changes: [{ field: 'estado', before: null, after: creada.estado }, { field: 'inicio', before: null, after: creada.inicio }] });
        }
        // Anotar en Turnos a alguien que ya vino no le manda un "te esperamos".
        const yaPaso = creada.modulo === 'TURNOS' && p.inicio <= ahora;
        if (creada.estado === 'CONFIRMADA' && !o.sinAviso && !yaPaso) void this.avisos.confirmada(creada, recurso.nombre);
        if (creada.estado === 'PENDIENTE') void this.avisos.pendiente(creada, recurso.nombre);
        // Reservó alguien desde el sitio: se le avisa al negocio (al celular). Lo que carga el negocio no se le avisa a él mismo.
        if (o.origen === 'TIENDA' && (creada.estado === 'CONFIRMADA' || creada.estado === 'PENDIENTE')) {
          await this.avisos.alNegocio?.('reserva_nueva', creada, recurso.nombre);
        } else if (o.origen === 'PANEL') {
          // Lo cargó alguien del negocio en la agenda de otra persona: a esa persona sí.
          await this.avisos.alEquipo?.('reserva_nueva', creada, recurso.nombre, o.memberId ?? null);
        }
        return creada;
      } catch (e) {
        const choque = this.choqueDeUnico(e);
        if (choque === 'clave' && o.clave) {
          const repetida = await this.prisma.reserva.findUnique({ where: { businessId_claveIdempotencia: { businessId, claveIdempotencia: o.clave } } });
          if (repetida) return repetida;
        }
        if (choque === 'codigo' && intento < INTENTOS_CODIGO) continue;
        throw this.traducirError(e, recurso.cupo);
      }
    }
  }

  /** Sitio: tomar el lugar mientras la persona carga sus datos. */
  retener(businessId: string, pedido: PedidoReservaDto, clave: string, notas?: string, clienteId?: string, ahora = new Date()): Promise<Reserva> {
    return this.crear(businessId, pedido, { estado: 'RETENIDA', origen: 'TIENDA', actor: 'CLIENTE', clave, notas, clienteId }, ahora);
  }

  /** Sitio: reservar en un paso, con los datos ya cargados. */
  async reservar(businessId: string, pedido: PedidoReservaDto, clave: string, cliente: DatosCliente, notas?: string, clienteId?: string, ahora = new Date()): Promise<Reserva> {
    const config = await this.catalogo.configOFalla(businessId, pedido.modulo);
    return this.crear(businessId, pedido, {
      estado: config.confirmacion === 'MANUAL' ? 'PENDIENTE' : 'CONFIRMADA', origen: 'TIENDA', actor: 'CLIENTE', clave, cliente, notas, clienteId,
    }, ahora);
  }

  /**
   * "Mis turnos": las reservas que esta cuenta guardó. Mira `cuentaId` y no
   * `clienteId`: esa es la ficha que se busca por email o teléfono, y mostrar
   * por ella le dejaría ver a una persona la reserva de otra (un teléfono
   * compartido alcanza). Va solo lo que hace falta para la lista: ni notas ni
   * datos de contacto; el detalle se abre con el enlace personal (token).
   */
  async misReservas(businessId: string, cuentaId: string, modulo: ReservaModulo, pagina = 1, ahora = new Date()): Promise<MisReservasDto> {
    const base = { businessId, cuentaId, modulo };
    const include = { recurso: { select: { nombre: true } } };
    const saltar = (pagina - 1) * ANTERIORES_POR_PAGINA;
    const [proximas, anteriores] = await Promise.all([
      this.prisma.reserva.findMany({ where: { ...base, estado: { in: ['CONFIRMADA', 'PENDIENTE'] }, fin: { gte: ahora } }, include, orderBy: { inicio: 'asc' }, take: PROXIMAS_MAXIMAS }),
      this.prisma.reserva.findMany({
        where: { ...base, OR: [{ estado: { in: ['COMPLETADA', 'CANCELADA', 'AUSENTE'] } }, { estado: { in: ['CONFIRMADA', 'PENDIENTE'] }, fin: { lt: ahora } }] },
        include, orderBy: [{ inicio: 'desc' }, { id: 'desc' }], skip: saltar, take: ANTERIORES_POR_PAGINA + 1,
      }),
    ]);
    return {
      proximas: proximas.map((r) => miReservaDto(r, r.recurso.nombre)),
      anteriores: anteriores.slice(0, ANTERIORES_POR_PAGINA).map((r) => miReservaDto(r, r.recurso.nombre)),
      hayMas: anteriores.length > ANTERIORES_POR_PAGINA,
    };
  }

  /**
   * Guarda una reserva en la cuenta de quien tiene la sesión. El token prueba
   * que la reserva es suya y la sesión, de qué cuenta es: hacen falta las dos.
   * La primera cuenta que la guarda se la queda; repetirlo no falla.
   */
  async guardarEnCuenta(businessId: string, token: string, cuentaId: string): Promise<{ guardada: true }> {
    const r = await this.porTokenOFalla(businessId, token);
    if (r.cuentaId === cuentaId) return { guardada: true };
    if (r.estado === 'RETENIDA' || r.estado === 'VENCIDA') throw new ConflictException('Esta reserva no se terminó: no hay nada para guardar.');
    const cambio = await this.prisma.reserva.updateMany({ where: { id: r.id, businessId, cuentaId: null }, data: { cuentaId } });
    if (cambio.count === 0) {
      const actual = await this.porTokenOFalla(businessId, token);
      if (actual.cuentaId !== cuentaId) throw new ConflictException('Esta reserva ya está guardada en otra cuenta.');
    }
    return { guardada: true };
  }

  /** Sitio, paso 2: la retenida pasa a firme (o a pendiente si el negocio confirma a mano) con los datos de la persona. */
  async confirmarRetenida(businessId: string, token: string, cliente: DatosCliente, notas?: string, clienteIdSesion?: string, ahora = new Date()): Promise<Reserva> {
    const r = await this.porTokenOFalla(businessId, token);
    if (r.estado === 'CONFIRMADA' || r.estado === 'PENDIENTE') return r; // dos clics en "Confirmar"
    if (r.estado !== 'RETENIDA') throw new ConflictException(`La reserva está ${ETIQUETA[r.estado]}.`);
    if (!r.retenidaHasta || r.retenidaHasta < ahora) {
      await this.prisma.reserva.updateMany({ where: { id: r.id, businessId, estado: 'RETENIDA' }, data: { estado: 'VENCIDA', version: { increment: 1 } } });
      throw new ConflictException('Se venció el tiempo para confirmar. Elegí el horario de nuevo.');
    }
    const config = await this.catalogo.configOFalla(businessId, r.modulo);
    await this.verificarTope(businessId, config.maximoActivasPorCliente, cliente, ahora, r.id);
    const clienteId = clienteIdSesion ?? (await this.vincularCliente(businessId, cliente));
    if (r.modulo === 'ALQUILERES') await this.faltas?.exigirQuePueda(businessId, config.datos, { clienteId, telefono: cliente.telefono, email: cliente.email }, ahora);
    // Recién acá se sabe quién es: el canje de la tarjeta y la regla de faltas de Turnos (como en crear).
    const aj = this.avanzado && r.modulo === 'TURNOS' && clienteId
      ? await this.ajustar(businessId, config.datos, partesDe(r.servicio), { clienteId, servicioId: r.servicioId, precio: Number(r.precio), sena: Number(r.sena), origen: 'TIENDA', salvo: r.id, turno: { fecha: r.fecha, minutos: fechaYMinutos(r.inicio).minutos, recursoId: r.recursoId } })
      : null;
    const estado: ReservaEstado = config.confirmacion === 'MANUAL' || aj?.pendiente ? 'PENDIENTE' : 'CONFIRMADA';
    const conAjuste = aj && (aj.datos || aj.nota || aj.precio !== Number(r.precio) || aj.sena !== Number(r.sena))
      ? {
        precio: aj.precio, sena: aj.sena,
        ...(aj.datos ? { datos: { ...((r.datos as Record<string, unknown> | null) ?? {}), ...aj.datos } as Prisma.InputJsonValue } : {}),
        ...(aj.nota ? { notaInterna: [r.notaInterna, aj.nota].filter(Boolean).join(' ').slice(0, 500) } : {}),
      }
      : {};
    const cambio = await this.prisma.reserva.updateMany({
      where: { id: r.id, businessId, estado: 'RETENIDA', retenidaHasta: { gte: ahora } },
      data: {
        estado, confirmadaEn: estado === 'CONFIRMADA' ? ahora : null, version: { increment: 1 },
        clienteId, clienteNombre: cliente.nombre, clienteTelefono: cliente.telefono ?? null, clienteEmail: cliente.email?.toLowerCase() ?? null,
        ...(notas !== undefined ? { notas } : {}),
        ...conAjuste,
        retenidaHasta: plazoDeLaSena({ modulo: r.modulo, origen: r.origen, estado, inicio: r.inicio, sena: aj?.sena ?? Number(r.sena) }, ahora),
      },
    });
    if (cambio.count === 0) {
      const actual = await this.porTokenOFalla(businessId, token);
      if (actual.estado === 'CONFIRMADA' || actual.estado === 'PENDIENTE') return actual;
      throw new ConflictException(actual.estado === 'RETENIDA' ? 'Se venció el tiempo para confirmar. Elegí el horario de nuevo.' : `La reserva está ${ETIQUETA[actual.estado]}.`);
    }
    await this.prisma.reservaHistorial.create({ data: { businessId, reservaId: r.id, de: 'RETENIDA', a: estado, quien: 'CLIENTE' } });
    const final = await this.porTokenOFalla(businessId, token);
    const recurso = await this.catalogo.recurso(businessId, final.recursoId).catch(() => null);
    if (estado === 'CONFIRMADA') void this.avisos.confirmada(final, recurso?.nombre ?? '');
    else void this.avisos.pendiente(final, recurso?.nombre ?? '');
    await this.avisos.alNegocio?.('reserva_nueva', final, recurso?.nombre ?? '');
    return final;
  }

  // ─── Cancelar ─────────────────────────────────────────────────────────────

  /**
   * Cancela y, si el negocio tiene lista de espera, le da el lugar al primero
   * que esperaba por ese mismo horario (dentro de la misma transacción, con el
   * recurso tomado: nadie se mete en el medio). No pasa nadie si el horario ya
   * empezó, si el recurso está pausado o si ese horario quedó bloqueado: la
   * persona recibiría un "es tuyo" que no puede usar.
   */
  async cancelar(
    businessId: string,
    quien: { id: string } | { token: string },
    o: { actor: ReservaActor; memberId?: string; motivo?: string; mantenerSena?: boolean; version?: number; /** Turnos: avisa que no va aunque ya pasó el plazo. El horario queda libre y la seña se pierde. */ aunqueTarde?: boolean; /** Solo si sigue pendiente, sin ningún pago y con el plazo de la seña vencido. */ siVencioLaSena?: boolean; /** Solo si no tiene ningún pago (un turno fijo que termina): si justo entró uno, 409 y no se toca. */ soloSinPagos?: boolean },
    ahora = new Date(),
  ): Promise<{ reserva: Reserva; sena: SenaAlCancelar; promovida: Reserva | null }> {
    const r = 'id' in quien ? await this.porIdOFalla(businessId, quien.id) : await this.porTokenOFalla(businessId, quien.token);
    if (r.estado === 'CANCELADA') return { reserva: r, sena: 'SIN_SENA', promovida: null }; // dos clics en "Cancelar"
    if (!OCUPAN.includes(r.estado)) throw new ConflictException(mensajeTransicion(r.estado, 'CANCELADA'));
    const config = await this.catalogo.configOFalla(businessId, r.modulo);
    const recurso = await this.catalogo.recurso(businessId, r.recursoId);

    let sena: SenaAlCancelar = 'SIN_SENA';
    // Un lugar retenido todavía no es una reserva: quien lo tomó (tiene su token) lo suelta cuando elige otro horario o
    // se arrepiente, sin pasar por la política de cancelación, y el lugar queda libre en el momento en vez de quedar
    // tapado hasta que se venza.
    if (o.actor === 'CLIENTE' && r.estado !== 'RETENIDA') {
      if (r.inicio <= ahora) throw new BadRequestException('La reserva ya empezó: no se puede cancelar desde acá.');
      const politica = this.politica(r, config, ahora);
      if (!politica.puedeCancelar && !(o.aunqueTarde && r.modulo === 'TURNOS')) throw new BadRequestException(politica.motivo ?? 'Ya no se puede cancelar: comunicate con el negocio.');
      if (Number(r.pagado) > 0) sena = politica.senaSiCancela;
    } else if (Number(r.pagado) > 0) {
      sena = o.mantenerSena ? 'PERDIDA' : 'DEVUELTA';
    }

    const resultado = await this.prisma.$transaction(
      async (tx) => {
        const fila = await this.tomarRecurso(tx, businessId, recurso.id);
        const cambio = await tx.reserva.updateMany({
          where: {
            id: r.id, businessId, estado: { in: [...OCUPAN] }, ...(o.version ? { version: o.version } : {}),
            // Lo repite acá, con el candado: si justo entró el pago o la confirmaron, no se toca.
            ...(o.siVencioLaSena ? { ...SIN_LA_SENA, retenidaHasta: { lt: ahora } } : {}),
            ...(o.soloSinPagos ? { pagado: 0 } : {}),
          },
          data: { estado: 'CANCELADA', canceladaEn: ahora, canceladaPor: o.actor, motivoCancelacion: o.motivo ?? null, retenidaHasta: null, version: { increment: 1 } },
        });
        if (cambio.count === 0) return null;
        await tx.reservaHistorial.create({
          data: { businessId, reservaId: r.id, de: r.estado, a: 'CANCELADA', quien: o.actor, memberId: o.memberId ?? null, motivo: o.motivo ?? null, datos: { sena, pagado: Number(r.pagado) } },
        });
        const promovida = config.listaDeEspera && r.estado !== 'RETENIDA'
          ? await this.promoverEspera(tx, businessId, this.recursoDeEspera(recurso, config), fila, r.inicio, r.fin, config, ahora)
          : null;
        const reserva = await tx.reserva.findFirstOrThrow({ where: { id: r.id, businessId } });
        return { reserva, promovida };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5000, timeout: 15000 },
    );
    if (!resultado) {
      const actual = await this.porIdOFalla(businessId, r.id);
      if (actual.estado === 'CANCELADA') return { reserva: actual, sena: 'SIN_SENA', promovida: null };
      throw new ConflictException(o.version && actual.version !== o.version ? 'La reserva cambió mientras la mirabas. Volvé a cargarla.' : mensajeTransicion(actual.estado, 'CANCELADA'));
    }
    if (o.actor === 'NEGOCIO') {
      await this.audit?.registrar({ businessId, memberId: o.memberId, entityType: 'reserva', entityId: r.id, action: 'UPDATE', changes: [{ field: 'estado', before: r.estado, after: 'CANCELADA' }, { field: 'sena', before: null, after: sena }] });
    }
    if (r.estado !== 'RETENIDA') void this.avisos.cancelada(resultado.reserva, recurso.nombre, sena);
    if (resultado.promovida) {
      void this.avisos.lugarTomado(resultado.promovida, recurso.nombre);
      if (r.modulo === 'TURNOS') await this.avisos.alNegocio?.('reserva_nueva', resultado.promovida, recurso.nombre);
    }
    // Canceló quien reservó, desde su enlace: se le avisa al negocio. Un lugar retenido que se suelta no es una reserva.
    if (o.actor === 'CLIENTE' && r.estado !== 'RETENIDA') await this.avisos.alNegocio?.('reserva_cancelada', resultado.reserva, recurso.nombre);
    if (o.actor === 'NEGOCIO') await this.avisos.alEquipo?.('reserva_cancelada', resultado.reserva, recurso.nombre, o.memberId ?? null, { titulo: 'Se canceló un turno' });
    return { ...resultado, sena };
  }

  /**
   * Lo que cambian la membresía, la tarjeta y la regla de faltas (reservas-avanzado.service.ts). Con varios servicios en
   * el turno, miran solo el principal: el resto se cobra siempre.
   */
  private async ajustar(businessId: string, datosConfig: unknown, partes: ParteDeServicio[] | null, x: Parameters<ReservasAvanzadoService['ajustar']>[2]): Promise<Ajuste> {
    const resto = partes && !x.precioManual ? Math.min(x.precio, partes.slice(1).reduce((n, p) => n + p.precio, 0)) : 0;
    if (!resto) return this.avanzado!.ajustar(businessId, datosConfig, x);
    const precio = x.precio - resto;
    const sena = Math.round((x.sena * precio) / x.precio);
    const aj = await this.avanzado!.ajustar(businessId, datosConfig, { ...x, precio, sena });
    return { ...aj, precio: aj.precio + resto, sena: Math.min(aj.precio + resto, aj.sena + (x.sena - sena)) };
  }

  // ─── Cambiar el servicio ──────────────────────────────────────────────────

  /**
   * Turnos, desde el panel: el mismo turno con otro servicio. Empieza a la misma hora; la duración y el precio pasan a
   * ser los del servicio nuevo, con la membresía o la tarjeta de la persona aplicadas otra vez. Si dura más, el rato de
   * más tiene que estar libre y dentro del horario.
   *
   * La seña que ya estaba paga no sube: nadie la vuelve a pedir por un cambio que hizo el negocio.
   */
  async cambiarServicio(businessId: string, id: string, cambio: { servicioId: string; version?: number }, memberId: string | null, ahora = new Date()): Promise<Reserva> {
    const r = await this.porIdOFalla(businessId, id);
    if (r.modulo !== 'TURNOS') throw new BadRequestException('Solo se cambia el servicio de un turno.');
    if (r.estado !== 'CONFIRMADA' && r.estado !== 'PENDIENTE') throw new ConflictException(`El turno está ${ETIQUETA[r.estado]}: no se le puede cambiar el servicio.`);
    if (cambio.version && cambio.version !== r.version) throw new ConflictException('El turno cambió mientras lo mirabas. Volvé a cargarlo.');
    if (r.servicioId === cambio.servicioId && !partesDe(r.servicio)) return r;
    // Sin nadie del negocio atrás, lo cambia quien reservó desde su enlace: con sus reglas y como uno de sus cambios.
    const esCliente = memberId === null;

    const reglas = await this.disponibilidad.reglasDe(businessId, r.modulo, r.recursoId, cambio.servicioId);
    const { config, recurso, servicio } = reglas;
    if (!servicio) throw new BadRequestException('Elegí un servicio.');
    if (esCliente) {
      const politica = this.politica(r, config, ahora);
      if (!politica.puedeReprogramar) throw new BadRequestException(politica.motivo ?? 'Ya no se puede cambiar: comunicate con el negocio.');
      if (!servicio.reservableOnline) throw new BadRequestException(`${servicio.nombre} se reserva solo por el negocio.`);
    }
    const fin = new Date(r.inicio.getTime() + reglas.duracion * 60_000);
    const seAlarga = fin > r.fin;
    const { minutos } = fechaYMinutos(r.inicio);
    if (seAlarga) {
      // Si el turno ya estaba fuera del horario (o el horario cambió después), no hay cierre que respetar.
      const antes = Math.round((r.fin.getTime() - r.inicio.getTime()) / 60_000);
      const tramo = aperturaDelDia(reglas.horario, r.fecha).find(([a, b]) => minutos >= a && minutos + antes <= b);
      if (tramo && minutos + reglas.duracion > tramo[1]) throw new BadRequestException(esCliente ? `${servicio.nombre} dura más y a esa hora no entra. Cambiá primero el horario.` : `${servicio.nombre} termina después del cierre. Primero mové el turno a otro horario.`);
    }

    const extras = Array.isArray(r.extras) ? (r.extras as unknown as ExtraElegido[]) : [];
    const lista = precioTotal(Number(servicio.precio), 1, extras);
    const queda = { precio: lista, sena: calcularSena(lista, config.senaPorcentaje, config.senaMonto) };
    // Lo que había hecho la membresía o la tarjeta era por el otro servicio: se mira de nuevo.
    const { membresia: _m, fidelidad: _f, ...resto } = (r.datos as Record<string, unknown> | null) ?? {};
    let datos: Record<string, unknown> = resto;
    if (this.avanzado && r.clienteId) {
      const aj = await this.avanzado.ajustar(businessId, config.datos, { clienteId: r.clienteId, servicioId: servicio.id, ...queda, origen: 'PANEL', salvo: r.id, turno: { fecha: r.fecha, minutos, recursoId: r.recursoId } });
      queda.precio = aj.precio;
      queda.sena = aj.sena;
      if (aj.datos) datos = { ...resto, ...aj.datos };
    }
    if (Number(r.pagado) >= Number(r.sena)) queda.sena = Math.min(Number(r.sena), queda.precio);

    const nombreAntes = (r.servicio as { nombre?: string } | null)?.nombre ?? 'Turno';
    const nuevo = { id: servicio.id, nombre: servicio.nombre, duracionMinutos: servicio.duracionMinutos, precio: Number(servicio.precio) };
    let final: Reserva | null;
    try {
      final = await this.prisma.$transaction(
        async (tx) => {
          await this.tomarRecurso(tx, businessId, r.recursoId);
          if (seAlarga) {
            await this.vencerRetenidasDe(tx, businessId, r.recursoId, ahora);
            await this.verificarLugar(tx, businessId, { reglas, inicio: r.inicio, fin, fecha: r.fecha, cantidad: r.cantidad, ...queda, extras, servicio: nuevo }, esCliente ? 'publico' : 'panel', ahora, r.id).catch((e) => {
              if (e instanceof ConflictException) throw new ConflictException(esCliente ? `${servicio.nombre} dura más y a esa hora no entra. Cambiá primero el horario.` : `${servicio.nombre} no entra: se superpone con el turno que sigue. Primero mové uno de los dos.`);
              throw e;
            });
          }
          const res = await tx.reserva.updateMany({
            where: { id: r.id, businessId, version: r.version, estado: { in: ['CONFIRMADA', 'PENDIENTE'] } },
            data: {
              servicioId: servicio.id, servicio: nuevo as Prisma.InputJsonValue, fin, ...queda, version: { increment: 1 }, ...(esCliente ? { reprogramaciones: { increment: 1 } } : {}),
              datos: Object.keys(datos).length ? (datos as Prisma.InputJsonValue) : Prisma.DbNull,
            },
          });
          if (res.count === 0) return null;
          await tx.reservaHistorial.create({
            data: {
              businessId, reservaId: r.id, de: r.estado, a: r.estado, quien: esCliente ? 'CLIENTE' : 'NEGOCIO', memberId, motivo: `${CAMBIO_DE_SERVICIO}: ${nombreAntes} → ${servicio.nombre}.`,
              datos: {
                antes: { servicioId: r.servicioId, fin: r.fin.toISOString(), precio: Number(r.precio), sena: Number(r.sena) },
                despues: { servicioId: servicio.id, fin: fin.toISOString(), ...queda },
              },
            },
          });
          return tx.reserva.findFirstOrThrow({ where: { id: r.id, businessId } });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5000, timeout: 15000 },
      );
    } catch (e) {
      throw this.traducirError(e, recurso.cupo);
    }
    if (!final) throw new ConflictException('El turno cambió mientras lo mirabas. Volvé a cargarlo.');
    if (!esCliente) await this.audit?.registrar({ businessId, memberId, entityType: 'reserva', entityId: r.id, action: 'UPDATE', changes: [{ field: 'servicio', before: nombreAntes, after: servicio.nombre }, { field: 'precio', before: Number(r.precio), after: queda.precio }] });
    // Con el turno ya empezado se corrige lo que se hizo: no hay nada que avisar.
    if (r.inicio > ahora) {
      void this.avisos.cambioElServicio(final, recurso.nombre);
      if (esCliente) await this.avisos.alNegocio?.('reserva_reprogramada', final, recurso.nombre);
      else await this.avisos.alEquipo?.('reserva_reprogramada', final, recurso.nombre, memberId, { titulo: 'Cambió el servicio de un turno' });
    }
    return final;
  }

  // ─── Reprogramar ──────────────────────────────────────────────────────────

  async reprogramar(
    businessId: string,
    quien: { id: string } | { token: string },
    cambio: { fecha: string; inicioMinutos?: number; fechaHasta?: string; recursoId?: string; fueraDeHorario?: boolean; precio?: number; version?: number },
    o: { actor: ReservaActor; memberId?: string },
    ahora = new Date(),
  ): Promise<Reserva> {
    const r = 'id' in quien ? await this.porIdOFalla(businessId, quien.id) : await this.porTokenOFalla(businessId, quien.token);
    if (r.estado !== 'CONFIRMADA' && r.estado !== 'PENDIENTE') throw new ConflictException(`La reserva está ${ETIQUETA[r.estado]}: no se puede mover.`);
    const config = await this.catalogo.configOFalla(businessId, r.modulo);
    if (o.actor === 'CLIENTE') {
      if (!reprogramableDesdeElSitio(r.modulo)) throw new BadRequestException(MENSAJE_SIN_REPROGRAMAR);
      const politica = this.politica(r, config, ahora);
      if (!politica.puedeReprogramar) throw new BadRequestException(politica.motivo ?? 'Ya no se puede reprogramar: comunicate con el negocio.');
    }
    const recursoViejo = await this.catalogo.recurso(businessId, r.recursoId);
    const recursoId = cambio.recursoId ?? r.recursoId;
    if (recursoId !== r.recursoId) {
      const nuevo = await this.catalogo.recurso(businessId, recursoId);
      if (nuevo.modulo !== r.modulo || nuevo.tipo !== recursoViejo.tipo) throw new BadRequestException('Solo se puede cambiar a otro del mismo tipo.');
    }
    const duracionActual = Math.round((r.fin.getTime() - r.inicio.getTime()) / 60_000);
    const servicioSnap = r.servicio && typeof r.servicio === 'object' ? (r.servicio as { id?: string }) : null;
    const modo: Modo = o.actor === 'CLIENTE' ? 'publico' : 'panel';
    const p = await this.resolverPedido(
      businessId,
      {
        modulo: r.modulo, recursoId, servicioId: servicioSnap?.id ?? undefined, tambien: deMasDe(r.servicio), fecha: cambio.fecha, inicioMinutos: cambio.inicioMinutos,
        fechaHasta: cambio.fechaHasta, cantidad: r.cantidad,
        // Canchas: la misma cantidad de franjas que tenía.
        duracionMinutos: recursoViejo.tipo === 'CANCHA' || recursoViejo.tipo === 'SALON' ? duracionActual : undefined,
      },
      modo,
      ahora,
      o.actor === 'NEGOCIO' ? { fueraDeHorario: cambio.fueraDeHorario, precioManual: cambio.precio, desdeAntes: r.inicio, seguidos: esDeUnaSerie(r.claveIdempotencia) ? SEGUIDOS_DE_UN_TURNO_FIJO : undefined } : { fueraDeHorario: false },
    ).catch((e) => {
      // Un servicio borrado después de reservar no impide mover el turno.
      if (e instanceof NotFoundException && servicioSnap?.id) throw new BadRequestException('El servicio de esta reserva ya no existe: cancelala y creá una nueva.');
      throw e;
    });
    const precioAcordado = o.actor === 'NEGOCIO' ? cambio.precio : undefined;
    const seMueve = p.inicio.getTime() !== r.inicio.getTime() || p.fin.getTime() !== r.fin.getTime() || recursoId !== r.recursoId;
    if (!seMueve && (precioAcordado === undefined || precioAcordado === Number(r.precio))) return r;
    // El precio solo se recalcula en un alojamiento, si el total de las noches nuevas es otro (más o menos noches,
    // otra temporada, un fin de semana) o si el negocio puso otro a mano; lo demás queda como se pactó.
    const precioNuevo = (recursoViejo.tipo === 'ALOJAMIENTO' || precioAcordado !== undefined) && p.precio !== Number(r.precio) ? p.precio : null;

    try {
      // El lugar que deja al moverse, si alguien lo esperaba (solo Turnos: los demás módulos lo dan al cancelar).
      const configVieja = seMueve && r.modulo === 'TURNOS' ? await this.catalogo.configOFalla(businessId, r.modulo) : null;
      let promovida: Reserva | null = null;
      let movida = await this.prisma.$transaction(
        async (tx) => {
          let filaVieja: FilaRecurso | null = null;
          // Los dos recursos, siempre en el mismo orden, para que dos movimientos cruzados no se traben entre sí.
          for (const id of [...new Set([r.recursoId, recursoId])].sort()) {
            const fila = await this.tomarRecurso(tx, businessId, id);
            if (id === r.recursoId) filaVieja = fila;
          }
          await this.vencerRetenidasDe(tx, businessId, recursoId, ahora);
          await this.verificarLugar(tx, businessId, p, modo, ahora, r.id);
          const res = await tx.reserva.updateMany({
            where: { id: r.id, businessId, estado: { in: ['CONFIRMADA', 'PENDIENTE'] }, ...(cambio.version ? { version: cambio.version } : {}) },
            data: {
              recursoId, inicio: p.inicio, fin: p.fin, fecha: p.fecha, version: { increment: 1 },
              // Horario nuevo, recordatorio nuevo (ReservasRecordatoriosService).
              recordatorioEnviadoEn: null,
              ...(o.actor === 'CLIENTE' ? { reprogramaciones: { increment: 1 } } : {}),
              ...(precioNuevo !== null ? { precio: precioNuevo, sena: p.sena } : {}),
            },
          });
          if (res.count === 0) return null;
          await tx.reservaHistorial.create({
            data: {
              businessId, reservaId: r.id, de: r.estado, a: r.estado, quien: o.actor, memberId: o.memberId ?? null, motivo: seMueve ? 'Reprogramada.' : 'Cambio de precio.',
              datos: {
                antes: { recursoId: r.recursoId, inicio: r.inicio.toISOString(), fin: r.fin.toISOString(), ...(precioNuevo !== null ? { precio: Number(r.precio) } : {}) },
                despues: { recursoId, inicio: p.inicio.toISOString(), fin: p.fin.toISOString(), ...(precioNuevo !== null ? { precio: precioNuevo } : {}) },
              },
            },
          });
          promovida = configVieja?.listaDeEspera && filaVieja
            ? await this.promoverEspera(tx, businessId, this.recursoDeEspera(recursoViejo, configVieja), filaVieja, r.inicio, r.fin, configVieja, ahora)
            : null;
          return tx.reserva.findFirstOrThrow({ where: { id: r.id, businessId } });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5000, timeout: 15000 },
      );
      if (movida && promovida) {
        void this.avisos.lugarTomado(promovida, recursoViejo.nombre);
        await this.avisos.alNegocio?.('reserva_nueva', promovida, recursoViejo.nombre);
      }
      if (!movida) {
        const actual = await this.porIdOFalla(businessId, r.id);
        throw new ConflictException(cambio.version && actual.version !== cambio.version ? 'La reserva cambió mientras la mirabas. Volvé a cargarla.' : `La reserva está ${ETIQUETA[actual.estado]}: no se puede mover.`);
      }
      if (seMueve && this.avanzado && r.modulo === 'TURNOS' && r.clienteId && precioAcordado === undefined) {
        await this.avanzado.trasMoverse(movida);
        movida = await this.porIdOFalla(businessId, r.id);
      }
      if (o.actor === 'NEGOCIO') {
        await this.audit?.registrar({ businessId, memberId: o.memberId, entityType: 'reserva', entityId: r.id, action: 'UPDATE', changes: [{ field: 'inicio', before: r.inicio, after: movida.inicio }, { field: 'recursoId', before: r.recursoId, after: movida.recursoId }, ...(precioNuevo !== null ? [{ field: 'precio', before: Number(r.precio), after: precioNuevo }] : [])] });
      }
      // Solo cambió el precio: nadie cambió de fecha ni de lugar, así que no hay nada que avisar como un cambio de horario.
      if (!seMueve) return movida;
      void this.avisos.reprogramada(movida, p.reglas.recurso.nombre, { inicio: r.inicio, fin: r.fin });
      if (o.actor === 'CLIENTE') await this.avisos.alNegocio?.('reserva_reprogramada', movida, p.reglas.recurso.nombre, { inicio: r.inicio, fin: r.fin });
      else if (movida.recursoId === r.recursoId) await this.avisos.alEquipo?.('reserva_reprogramada', movida, p.reglas.recurso.nombre, o.memberId ?? null, { antes: { inicio: r.inicio, fin: r.fin }, titulo: 'Se cambió un turno' });
      else {
        // Pasó de una persona a otra: a cada una lo suyo.
        await Promise.all([
          this.avisos.alEquipo?.('reserva_nueva', movida, p.reglas.recurso.nombre, o.memberId ?? null, { titulo: 'Te pasaron un turno' }),
          this.avisos.alEquipo?.('reserva_cancelada', r, '', o.memberId ?? null, { titulo: 'Un turno tuyo pasó a otra persona' }),
        ]);
      }
      return movida;
    } catch (e) {
      throw this.traducirError(e, p.reglas.recurso.cupo);
    }
  }

  // ─── Transiciones del panel ───────────────────────────────────────────────

  /** PENDIENTE → CONFIRMADA, CONFIRMADA → COMPLETADA o AUSENTE. Idempotente: repetirla devuelve la reserva tal cual. */
  async transicionPanel(businessId: string, id: string, memberId: string, a: 'CONFIRMADA' | 'COMPLETADA' | 'AUSENTE', o: { motivo?: string; version?: number } = {}, ahora = new Date()): Promise<Reserva> {
    const r = await this.porIdOFalla(businessId, id);
    if (r.estado === a) return r;
    if ((a === 'COMPLETADA' || a === 'AUSENTE') && r.inicio > ahora) throw new BadRequestException('Todavía no es la hora: no se puede marcar como atendida ni ausente.');
    const desde = desdeDonde(a).filter((d) => d !== 'RETENIDA'); // una retenida la confirma el cliente, no el panel
    // Turnos: uno que nadie llegó a confirmar igual se atendió, o la persona no vino.
    if (r.modulo === 'TURNOS' && a !== 'CONFIRMADA') desde.push('PENDIENTE');
    const cambio = await this.prisma.reserva.updateMany({
      where: { id, businessId, estado: { in: desde }, ...(o.version ? { version: o.version } : {}) },
      data: {
        estado: a, version: { increment: 1 },
        ...(a === 'CONFIRMADA' ? { confirmadaEn: ahora, retenidaHasta: null, recordatorioEnviadoEn: null } : {}),
        ...(a === 'COMPLETADA' ? { completadaEn: ahora } : {}),
      },
    });
    if (cambio.count === 0) {
      const actual = await this.porIdOFalla(businessId, id);
      if (actual.estado === a) return actual;
      throw new ConflictException(o.version && actual.version !== o.version ? 'La reserva cambió mientras la mirabas. Volvé a cargarla.' : mensajeTransicion(actual.estado, a));
    }
    await this.prisma.reservaHistorial.create({ data: { businessId, reservaId: id, de: r.estado, a, quien: 'NEGOCIO', memberId, motivo: o.motivo ?? null } });
    await this.audit?.registrar({ businessId, memberId, entityType: 'reserva', entityId: id, action: 'UPDATE', changes: [{ field: 'estado', before: r.estado, after: a }] });
    if (a === 'COMPLETADA') await this.puntos?.sumarPorTurno(r, memberId, ahora);
    const final = await this.porIdOFalla(businessId, id);
    if (a === 'CONFIRMADA') {
      const recurso = await this.catalogo.recurso(businessId, final.recursoId).catch(() => null);
      void this.avisos.confirmada(final, recurso?.nombre ?? '');
    }
    return final;
  }

  async registrarPago(businessId: string, id: string, memberId: string, pago: { monto: number; metodo: string; referencia?: string }, ahora = new Date()): Promise<Reserva> {
    const r = await this.porIdOFalla(businessId, id);
    if (!['PENDIENTE', 'CONFIRMADA', 'COMPLETADA'].includes(r.estado)) throw new BadRequestException(`La reserva está ${ETIQUETA[r.estado]}: no se le registran pagos.`);
    const total = Number(r.precio);
    const pagado = Number(r.pagado) + pago.monto;
    if (total > 0 && pagado > total + 0.009) throw new BadRequestException(`Con ese monto se pasa del total (${total}). Ya pagó ${Number(r.pagado)}.`);
    const cambio = await this.prisma.reserva.updateMany({ where: { id, businessId, pagado: r.pagado }, data: { pagado, pagoMetodo: pago.metodo } });
    if (cambio.count === 0) throw new ConflictException('Alguien registró un pago al mismo tiempo. Volvé a cargar la reserva.');
    await this.prisma.reservaHistorial.create({
      data: { businessId, reservaId: id, de: r.estado, a: r.estado, quien: 'NEGOCIO', memberId, motivo: `Pago registrado: ${pago.monto} (${pago.metodo}).`, datos: { monto: pago.monto, metodo: pago.metodo, referencia: pago.referencia ?? null, en: ahora.toISOString() } },
    });
    await this.audit?.registrar({ businessId, memberId, entityType: 'reserva', entityId: id, action: 'UPDATE', changes: [{ field: 'pagado', before: Number(r.pagado), after: pagado }] });
    return this.porIdOFalla(businessId, id);
  }

  async nota(businessId: string, id: string, memberId: string, notaInterna: string | null): Promise<Reserva> {
    const r = await this.porIdOFalla(businessId, id);
    await this.prisma.reserva.updateMany({ where: { id, businessId }, data: { notaInterna } });
    await this.audit?.registrar({ businessId, memberId, entityType: 'reserva', entityId: id, action: 'UPDATE', changes: [{ field: 'notaInterna', before: r.notaInterna, after: notaInterna }] });
    return this.porIdOFalla(businessId, id);
  }

  // ─── Leer ─────────────────────────────────────────────────────────────────

  async porIdOFalla(businessId: string, id: string): Promise<Reserva> {
    const r = await this.prisma.reserva.findFirst({ where: { id, businessId } });
    if (!r) throw new NotFoundException('Esa reserva no existe.');
    return r;
  }

  async porTokenOFalla(businessId: string, token: string): Promise<Reserva> {
    const r = await this.prisma.reserva.findFirst({ where: { tokenAcceso: token, businessId } });
    if (!r) throw new NotFoundException('Esa reserva no existe.');
    return r;
  }

  async historial(businessId: string, reservaId: string) {
    return this.prisma.reservaHistorial.findMany({ where: { businessId, reservaId }, orderBy: { createdAt: 'asc' } });
  }

  /** Qué puede hacer el cliente con su reserva ahora, según las reglas del negocio. */
  politica(r: Reserva, config: { cancelacionHastaHoras: number; reprogramacionHastaHoras: number; reprogramacionesMaximas: number; senaReembolsable: boolean }, ahora: Date): PoliticaDto {
    const activa = (r.estado === 'CONFIRMADA' || r.estado === 'PENDIENTE') && r.inicio > ahora;
    const cancelarHasta = new Date(r.inicio.getTime() - config.cancelacionHastaHoras * HORA_MS);
    const reprogramarHasta = new Date(r.inicio.getTime() - config.reprogramacionHastaHoras * HORA_MS);
    const puedeCancelar = activa && ahora <= cancelarHasta;
    const reprogramable = reprogramableDesdeElSitio(r.modulo);
    const restantes = reprogramable ? Math.max(0, config.reprogramacionesMaximas - r.reprogramaciones) : 0;
    const puedeReprogramar = reprogramable && activa && ahora <= reprogramarHasta && restantes > 0;
    let motivo: string | null = null;
    if (!activa) motivo = r.estado === 'CONFIRMADA' || r.estado === 'PENDIENTE' ? 'La reserva ya empezó.' : `La reserva está ${ETIQUETA[r.estado]}.`;
    else if (!puedeCancelar && !puedeReprogramar) motivo = `Se podía cancelar hasta ${config.cancelacionHastaHoras} horas antes. Comunicate con el negocio.`;
    else if (!puedeReprogramar) motivo = !reprogramable ? null : restantes === 0 ? 'Ya se reprogramó las veces permitidas.' : `Se podía reprogramar hasta ${config.reprogramacionHastaHoras} horas antes.`;
    const pagado = Number(r.pagado);
    return {
      puedeCancelar, puedeReprogramar,
      cancelarHasta: activa ? cancelarHasta.toISOString() : null,
      reprogramarHasta: activa ? reprogramarHasta.toISOString() : null,
      reprogramacionesRestantes: restantes,
      senaSiCancela: pagado > 0 ? (puedeCancelar && config.senaReembolsable ? 'DEVUELTA' : 'PERDIDA') : 'SIN_SENA',
      motivo,
    };
  }

  async listar(businessId: string, q: { modulo?: ReservaModulo; desde?: string; hasta?: string; recursoId?: string; clienteId?: string; estado?: ReservaEstado[]; q?: string; page?: number; limit?: number; /** Sin `modulo`, uno que no va. */ menosModulo?: ReservaModulo; /** Por dónde busca `q`: quien no ve teléfonos no puede dar con uno probando números. */ buscaPor?: 'todo' | 'nombre' | 'codigo' }, ahora = new Date()) {
    const hoy = fechaYMinutos(ahora).fecha;
    const desde = q.desde ?? hoy;
    const hasta = q.hasta ?? (q.desde ? q.desde : hoy);
    if (!esFecha(desde) || !esFecha(hasta)) throw new BadRequestException('Esa fecha no existe.');
    if (hasta < desde) throw new BadRequestException('El fin del rango es anterior al inicio.');
    if (diasEntre(desde, hasta) >= MAX_DIAS_LISTADO) throw new BadRequestException(`Pedí hasta ${MAX_DIAS_LISTADO} días por vez.`);
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;
    const where: Prisma.ReservaWhereInput = {
      businessId,
      fecha: { gte: desde, lte: hasta },
      ...(q.modulo ? { modulo: q.modulo } : q.menosModulo ? { modulo: { not: q.menosModulo } } : {}),
      ...(q.recursoId ? { recursoId: q.recursoId } : {}),
      ...(q.clienteId ? { clienteId: q.clienteId } : {}),
      ...(q.estado?.length ? { estado: { in: q.estado } } : {}),
      ...(q.q
        ? {
          OR: [
            { codigo: { equals: q.q.toUpperCase() } },
            ...(q.buscaPor === 'codigo' ? [] : [{ clienteNombre: { contains: q.q, mode: 'insensitive' as const } }]),
            ...(q.buscaPor === undefined || q.buscaPor === 'todo' ? [{ clienteTelefono: { contains: q.q } }, { clienteEmail: { contains: q.q, mode: 'insensitive' as const } }] : []),
          ],
        }
        : {}),
    };
    // El id desempata: todas las reservas de una clase empiezan a la misma hora y, sin un orden
    // total, una página podría repetir o saltear una fila que la anterior ya mostró.
    const [data, total] = await this.prisma.$transaction([
      this.prisma.reserva.findMany({ where, orderBy: [{ inicio: 'asc' }, { id: 'asc' }], skip: (page - 1) * limit, take: limit }),
      this.prisma.reserva.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  /**
   * Cuántas hay por estado y cuánta plata, entre dos días (para los tableros
   * de Hoy e Ingresos), y lo mismo por recurso, con los minutos reservados y
   * los que estuvo o está abierto: de ahí salen la ocupación y lo de cada uno.
   * Todo sale de una sola lectura, así el total y lo de cada recurso no se
   * contradicen. Un recurso activo sin reservas también va (con su tiempo
   * abierto); uno pausado o borrado, solo si tiene reservas en esos días.
   * Con `ve`, solo las agendas que dice, también en los totales.
   */
  async resumen(businessId: string, modulo: ReservaModulo, desde: string, hasta: string, ve: (recursoId: string) => boolean = () => true): Promise<ResumenDto> {
    if (!esFecha(desde) || !esFecha(hasta) || hasta < desde) throw new BadRequestException('Revisá las fechas.');
    if (diasEntre(desde, hasta) > 400) throw new BadRequestException('Pedí hasta 400 días por vez.');
    const [todas, config, todos, bloqueos] = await Promise.all([
      this.prisma.$queryRaw<FilaResumen[]>`
        SELECT "recurso_id" AS "recursoId", "estado"::text AS "estado", COUNT(*)::int AS "cantidad",
          ROUND(SUM(EXTRACT(EPOCH FROM ("fin" - "inicio")) / 60))::int AS "minutos", SUM("precio") AS "precio", SUM("pagado") AS "pagado"
        FROM "reservas"
        WHERE "business_id" = ${businessId} AND "modulo" = ${modulo}::"ReservaModulo" AND "fecha" >= ${desde} AND "fecha" <= ${hasta}
        GROUP BY "recurso_id", "estado"`,
      this.catalogo.config(businessId, modulo),
      this.catalogo.recursos(businessId, modulo),
      this.prisma.reservaBloqueo.findMany({
        where: { businessId, modulo, inicio: { lt: instante(hasta, MINUTOS_DIA) }, fin: { gt: instante(desde, 0) } },
        select: { recursoId: true, inicio: true, fin: true },
      }),
    ]);

    const filas = todas.filter((f) => ve(f.recursoId));
    const recursos = todos.filter((r) => ve(r.id));

    const porRecurso = new Map<string, ResumenRecursoDto>();
    for (const r of recursos) {
      const horario = horarioEfectivo(r.tipo, r.horario as HorarioSemanal | null, config?.horario as HorarioSemanal | null);
      const suyos = bloqueos.filter((b) => !b.recursoId || b.recursoId === r.id);
      porRecurso.set(r.id, { recursoId: r.id, minutosAbiertos: seMidePorTiempo(r.tipo) ? minutosAbiertos(horario, desde, hasta, suyos) : null, porEstado: {} });
    }
    const conteo: ResumenDto['porEstado'] = {};
    let ingresos = 0;
    let cobrado = 0;
    for (const f of filas) {
      const fila = { cantidad: f.cantidad, minutos: f.minutos, precio: Number(f.precio), pagado: Number(f.pagado) };
      const r = porRecurso.get(f.recursoId) ?? { recursoId: f.recursoId, minutosAbiertos: null, porEstado: {} };
      r.porEstado[f.estado] = fila;
      porRecurso.set(f.recursoId, r);
      conteo[f.estado] = (conteo[f.estado] ?? 0) + fila.cantidad;
      if (f.estado === 'CONFIRMADA' || f.estado === 'COMPLETADA') {
        ingresos += fila.precio;
        cobrado += fila.pagado;
      }
    }
    return { desde, hasta, porEstado: conteo, ingresos: aCentavos(ingresos), cobrado: aCentavos(cobrado), porRecurso: [...porRecurso.values()] };
  }

  // ─── Lista de espera ──────────────────────────────────────────────────────

  /**
   * Anota a alguien en la lista de espera de un horario lleno. Desde el sitio
   * se anota la persona (modo 'publico': vale la anticipación del negocio);
   * desde el panel la anota el negocio (modo 'panel': un horario de hoy se
   * puede anotar hasta que empieza) y queda en audit_logs.
   *
   * Hace falta un teléfono o un email: es con lo que se le avisa y con lo que
   * se la reconoce. Si ya estaba esperando ese horario, devuelve la misma fila
   * y `yaEstaba: true` (el sitio no repite su enlace personal: ver
   * ReservasPublicoController). La búsqueda y el alta van con el recurso
   * tomado: dos pedidos a la vez de la misma persona dejan una sola fila.
   */
  async anotarseEnEspera(
    businessId: string,
    d: { modulo: ReservaModulo; recursoId: string; fecha: string; inicioMinutos: number; servicioId?: string; cliente: DatosCliente },
    clienteId?: string,
    ahora = new Date(),
    o: { modo?: Modo; memberId?: string } = {},
  ): Promise<{ espera: ReservaEspera; yaEstaba: boolean }> {
    const config = await this.catalogo.configOFalla(businessId, d.modulo);
    if (!config.listaDeEspera) throw new BadRequestException('Este negocio no tiene lista de espera.');
    const email = d.cliente.email?.trim().toLowerCase() || null;
    const telefono = d.cliente.telefono?.trim() || null;
    if (!email && !telefono && !clienteId) throw new BadRequestException('Hace falta un teléfono o un email para avisarle cuando se libere un lugar.');
    // En Turnos la franja depende del servicio (su duración): sin él, la disponibilidad pide elegirlo.
    const dia = await this.disponibilidad.delDia(businessId, { modulo: d.modulo, recursoId: d.recursoId, fecha: d.fecha, ...(d.servicioId ? { servicioId: d.servicioId } : {}) }, o.modo ?? 'publico', ahora);
    const franja = dia.franjas.find((f) => f.inicioMinutos === d.inicioMinutos);
    if (!franja) throw new BadRequestException('Ese horario no existe o ya pasó.');
    if (franja.libres > 0) throw new BadRequestException('Todavía hay lugar en ese horario: reservá directo.');
    const inicio = instante(d.fecha, franja.inicioMinutos);
    const fin = instante(d.fecha, franja.finMinutos);
    const ficha = clienteId ?? (await this.buscarFicha(businessId, d.cliente));
    const quien: Prisma.ReservaEsperaWhereInput[] = [
      ...(email ? [{ clienteEmail: email }] : []),
      ...(telefono ? [{ clienteTelefono: telefono }] : []),
      ...(ficha ? [{ clienteId: ficha }] : []),
    ];
    const yaEspera = (db: Db) => db.reservaEspera.findFirst({ where: { businessId, recursoId: d.recursoId, inicio, estado: 'ESPERANDO', OR: quien } });
    const yaEsta = await yaEspera(this.prisma);
    if (yaEsta) return { espera: yaEsta, yaEstaba: true };
    const vinculado = ficha ?? (await this.vincularCliente(businessId, d.cliente));
    // El que está frenado tampoco entra por la lista de espera: de ahí el lugar se da solo.
    if (d.modulo === 'ALQUILERES' && o.modo !== 'panel') await this.faltas?.exigirQuePueda(businessId, config.datos, { clienteId: vinculado, telefono, email }, ahora);
    const resultado = await this.prisma.$transaction(
      async (tx) => {
        await this.tomarRecurso(tx, businessId, d.recursoId);
        const repetida = await yaEspera(tx);
        if (repetida) return { espera: repetida, yaEstaba: true };
        const creada = await tx.reservaEspera.create({
          data: {
            businessId, modulo: d.modulo, recursoId: d.recursoId, inicio, fin, clienteId: vinculado,
            clienteNombre: d.cliente.nombre, clienteTelefono: telefono, clienteEmail: email, tokenAcceso: generarToken(),
            servicioId: d.servicioId ?? null,
          },
        });
        return { espera: creada, yaEstaba: false };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5000, timeout: 15000 },
    );
    if (!resultado.yaEstaba && o.memberId) {
      await this.audit?.registrar({ businessId, memberId: o.memberId, entityType: 'reserva_espera', entityId: resultado.espera.id, action: 'CREATE', changes: [{ field: 'clienteNombre', before: null, after: resultado.espera.clienteNombre }] });
    }
    return resultado;
  }

  /**
   * El negocio le da el lugar a alguien de la lista de espera (el botón "Darle
   * el lugar" del panel). Hace falta cuando se libera un lugar sin que nadie
   * cancele: le subieron el cupo a la clase o venció una retenida; al
   * cancelar, el primero ya pasa solo. Mismo candado y mismas reglas que una
   * reserva nueva en ese horario: si no queda lugar (contando el margen entre
   * reservas), 409 y la persona sigue esperando; si el horario ya empezó, está
   * bloqueado o el recurso está pausado, 400. Repetirlo devuelve la reserva
   * que ya tomó.
   */
  async darLugarDesdeEspera(businessId: string, esperaId: string, memberId: string, ahora = new Date()): Promise<Reserva> {
    const espera = await this.prisma.reservaEspera.findFirst({ where: { id: esperaId, businessId } });
    if (!espera) throw new NotFoundException('Esa persona no está en la lista de espera.');
    if (espera.estado === 'TOMADA' && espera.reservaId) return this.reservaDeEsperaTomada(businessId, espera.reservaId);
    if (espera.estado !== 'ESPERANDO') throw new ConflictException('Esa persona ya salió de la lista de espera.');
    if (espera.inicio <= ahora) throw new BadRequestException(MENSAJE_TRABA['ya-empezo']);
    const config = await this.catalogo.configOFalla(businessId, espera.modulo);
    const recurso = await this.catalogo.recurso(businessId, espera.recursoId);
    const deEspera = this.recursoDeEspera(recurso, config);
    let reserva: Reserva;
    try {
      reserva = await this.prisma.$transaction(
        async (tx) => {
          const fila = await this.tomarRecurso(tx, businessId, recurso.id);
          await this.vencerRetenidasDe(tx, businessId, recurso.id, ahora);
          const traba = await this.trabaDeLugar(tx, businessId, deEspera, fila, espera.inicio, espera.fin, ahora);
          if (traba) throw new BadRequestException(traba === 'pausado' ? `${fila.nombre} no está disponible por el momento.` : MENSAJE_TRABA[traba]);
          const r = await this.tomarLugarDeEspera(tx, businessId, deEspera, fila.cupo, espera, config, ahora, { quien: 'NEGOCIO', origen: 'PANEL', memberId });
          if (r === 'sin-lugar') throw new ConflictException('No queda lugar en ese horario.');
          if (r === 'ya-no-espera') throw new ConflictException('Esa persona ya salió de la lista de espera.');
          return r;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5000, timeout: 15000 },
      );
    } catch (e) {
      // Dos clics, o la promovió una cancelación en el medio: si ya tiene su lugar, es ese.
      const ahoraEsta = await this.prisma.reservaEspera.findFirst({ where: { id: esperaId, businessId } });
      if (ahoraEsta?.estado === 'TOMADA' && ahoraEsta.reservaId) return this.reservaDeEsperaTomada(businessId, ahoraEsta.reservaId);
      throw e;
    }
    await this.audit?.registrar({
      businessId, memberId, entityType: 'reserva', entityId: reserva.id, action: 'CREATE',
      changes: [{ field: 'estado', before: null, after: reserva.estado }, { field: 'esperaId', before: null, after: espera.id }],
    });
    void this.avisos.lugarTomado(reserva, recurso.nombre);
    return reserva;
  }

  /**
   * La reserva que ya tomó alguien de la espera. Si después se canceló, repetir
   * "darle el lugar" no la revive: se avisa, para que el panel no dé por
   * anotada a una persona que quedó sin lugar y fuera de la lista.
   */
  private async reservaDeEsperaTomada(businessId: string, reservaId: string): Promise<Reserva> {
    const r = await this.porIdOFalla(businessId, reservaId);
    if (r.estado === 'CANCELADA' || r.estado === 'VENCIDA') {
      throw new ConflictException('Esa persona ya tuvo su lugar y esa reserva se canceló. Si quiere venir, anotala de nuevo.');
    }
    return r;
  }

  async esperaOFalla(businessId: string, id: string): Promise<ReservaEspera> {
    const e = await this.prisma.reservaEspera.findFirst({ where: { id, businessId } });
    if (!e) throw new NotFoundException('Esa persona no está en la lista de espera.');
    return e;
  }

  async posicionEnEspera(businessId: string, token: string): Promise<{ espera: ReservaEspera; posicion: number | null; reserva: Reserva | null }> {
    const espera = await this.prisma.reservaEspera.findFirst({ where: { tokenAcceso: token, businessId } });
    if (!espera) throw new NotFoundException('No estás en ninguna lista de espera.');
    const posicion = espera.estado === 'ESPERANDO'
      ? (await this.prisma.reservaEspera.count({ where: { businessId, recursoId: espera.recursoId, inicio: espera.inicio, estado: 'ESPERANDO', createdAt: { lte: espera.createdAt } } }))
      : null;
    const reserva = espera.reservaId ? await this.prisma.reserva.findFirst({ where: { id: espera.reservaId, businessId } }) : null;
    return { espera, posicion, reserva };
  }

  /**
   * Sale de la lista (la persona con su enlace, o el negocio con el id).
   * Repetirlo no falla. Si ya había tomado su lugar, 409: lo que queda por
   * hacer es cancelar esa reserva, no sacarla de una lista en la que ya no está.
   */
  async salirDeEspera(businessId: string, quien: { token: string } | { id: string }, memberId?: string): Promise<{ ok: true }> {
    const where = 'token' in quien ? { tokenAcceso: quien.token, businessId } : { id: quien.id, businessId };
    const r = await this.prisma.reservaEspera.updateMany({ where: { ...where, estado: 'ESPERANDO' }, data: { estado: 'CANCELADA' } });
    if (r.count === 0) {
      const fila = await this.prisma.reservaEspera.findFirst({ where, select: { id: true, estado: true } });
      if (!fila) throw new NotFoundException('No estás en ninguna lista de espera.');
      if (fila.estado === 'TOMADA') {
        throw new ConflictException('token' in quien ? 'Ya tenés tu lugar: si no vas a ir, cancelá la reserva.' : 'Esa persona ya tiene su lugar: si no viene, liberá su lugar desde la reserva.');
      }
      return { ok: true };
    }
    if (memberId && 'id' in quien) await this.audit?.registrar({ businessId, memberId, entityType: 'reserva_espera', entityId: quien.id, action: 'DELETE' });
    return { ok: true };
  }

  /**
   * Quiénes esperan. Con `fecha`, los de ese día (el que sea); sin fecha, los
   * de hoy en adelante: quien esperó un horario que ya pasó no vuelve en cada
   * lectura del panel.
   */
  async listarEspera(businessId: string, modulo: ReservaModulo, recursoId?: string, fecha?: string, ahora = new Date()) {
    if (fecha !== undefined && !esFecha(fecha)) throw new BadRequestException('Esa fecha no existe.');
    const inicio = fecha
      ? { gte: instante(fecha, 0), lt: instante(fecha, 24 * 60) }
      : { gte: instante(fechaYMinutos(ahora).fecha, 0) };
    return this.prisma.reservaEspera.findMany({
      where: { businessId, modulo, estado: 'ESPERANDO', ...(recursoId ? { recursoId } : {}), inicio },
      orderBy: [{ inicio: 'asc' }, { createdAt: 'asc' }],
    });
  }

  // ─── Clientes ─────────────────────────────────────────────────────────────

  /**
   * Quienes reservaron en el módulo, con todo su historial: cuántas veces vinieron, cuántas
   * faltaron, la última visita y lo que pagaron en lo atendido. El panel de Turnos los muestra en
   * Clientes. Las vencidas (una retención que nadie terminó) no cuentan. Con `recursoId`, solo lo
   * de esa agenda (un empleado que ve a sus clientes y no a los del resto).
   */
  async clientes(businessId: string, modulo: ReservaModulo, recursoId?: string): Promise<ClienteDeReservasDto[]> {
    const filas = await this.prisma.$queryRaw<FilaCliente[]>`
      SELECT "clave",
        (array_agg("cliente_nombre" ORDER BY "created_at" DESC))[1] AS "nombre",
        (array_agg("cliente_telefono" ORDER BY "created_at" DESC))[1] AS "telefono",
        (array_agg("cliente_email" ORDER BY "created_at" DESC))[1] AS "email",
        (COUNT(*) FILTER (WHERE "estado" = 'COMPLETADA'))::int AS "visitas",
        (COUNT(*) FILTER (WHERE "estado" = 'AUSENTE'))::int AS "ausencias",
        MAX("fecha") FILTER (WHERE "estado" = 'COMPLETADA') AS "ultimaVisita",
        SUM("pagado") FILTER (WHERE "estado" = 'COMPLETADA') AS "gastado"
      FROM (
        SELECT *, ${CLAVE_CLIENTE} AS "clave" FROM "reservas"
        WHERE "business_id" = ${businessId} AND "modulo" = ${modulo}::"ReservaModulo" AND "estado" <> 'VENCIDA' ${soloDe(recursoId)}
      ) r
      GROUP BY "clave"
      ORDER BY MAX("fecha") DESC
      LIMIT ${MAX_CLIENTES}`;
    const lista = filas.map((f): ClienteDeReservasDto => ({
      clave: f.clave, nombre: f.nombre, telefono: f.telefono, email: f.email ?? null, visitas: f.visitas, ausencias: f.ausencias,
      ultimaVisita: f.ultimaVisita, gastado: aCentavos(Number(f.gastado ?? 0)),
    }));
    if (modulo !== 'TURNOS' || recursoId) return lista;
    // En Turnos, también a quien se agregó a Clientes y todavía no tuvo un turno.
    const conTurno = new Set(lista.map((c) => c.clave));
    const fichas = await this.prisma.customer.findMany({
      where: { businessId, deletedAt: null, isChatContact: false }, orderBy: { createdAt: 'desc' }, take: MAX_CLIENTES,
      select: { id: true, firstName: true, lastName: true, phone: true, email: true },
    });
    const sinTurno = fichas.filter((f) => !conTurno.has(f.id)).map((f): ClienteDeReservasDto => ({
      clave: f.id, nombre: [f.firstName, f.lastName].filter(Boolean).join(' '), telefono: f.phone, email: f.email, visitas: 0, ausencias: 0, ultimaVisita: null, gastado: 0,
    }));
    return [...lista, ...sinTurno].slice(0, MAX_CLIENTES);
  }

  /** Lo que reservó una persona (la clave de `clientes`), de lo más nuevo a lo más viejo, sin las vencidas. */
  async historialDeCliente(businessId: string, modulo: ReservaModulo, clave: string, recursoId?: string): Promise<Reserva[]> {
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "reservas"
      WHERE "business_id" = ${businessId} AND "modulo" = ${modulo}::"ReservaModulo" AND "estado" <> 'VENCIDA' AND ${CLAVE_CLIENTE} = ${clave} ${soloDe(recursoId)}
      ORDER BY "inicio" DESC
      LIMIT ${MAX_HISTORIAL_CLIENTE}`;
    if (!ids.length) return [];
    return this.prisma.reserva.findMany({ where: { businessId, id: { in: ids.map((x) => x.id) } }, orderBy: [{ inicio: 'desc' }, { id: 'asc' }] });
  }

  // ─── Lo privado ───────────────────────────────────────────────────────────

  /** El candado del recurso (ver candado.ts): serializa todo lo que lo toca hasta que la transacción termina. */
  private tomarRecurso(tx: Prisma.TransactionClient, businessId: string, recursoId: string): Promise<FilaRecurso> {
    return tomarFilaDelRecurso(tx, businessId, recursoId);
  }

  /** Lo que la lista de espera necesita del recurso, con el margen que cuenta una reserva nueva. */
  private recursoDeEspera(recurso: ReservaRecurso, config: ReservaConfig): RecursoDeEspera {
    return { id: recurso.id, precio: recurso.precio, modulo: recurso.modulo, margenMinutos: DisponibilidadService.margenDe(recurso, config) };
  }

  /**
   * Con el recurso ya tomado: por qué en ese horario no se le da el lugar a
   * nadie aunque quede cupo, o null si se puede. Son las mismas reglas que
   * frenan una reserva nueva (resolverPedido): que no haya empezado, que el
   * recurso esté activo y que el negocio no lo haya bloqueado.
   */
  private async trabaDeLugar(tx: Prisma.TransactionClient, businessId: string, recurso: RecursoDeEspera, fila: FilaRecurso, inicio: Date, fin: Date, ahora: Date): Promise<TrabaDeLugar | null> {
    if (inicio <= ahora) return 'ya-empezo';
    if (!fila.activo) return 'pausado';
    const bloqueo = await tx.reservaBloqueo.findFirst({
      where: { businessId, modulo: recurso.modulo, OR: [{ recursoId: null }, { recursoId: recurso.id }], inicio: { lt: fin }, fin: { gt: inicio } },
      select: { id: true },
    });
    return bloqueo ? 'bloqueado' : null;
  }

  /** Vence las retenidas pasadas de un recurso, adentro de la transacción: un lugar a medias no bloquea a nadie. */
  private async vencerRetenidasDe(tx: Prisma.TransactionClient, businessId: string, recursoId: string, ahora: Date): Promise<void> {
    const pasadas = await tx.reserva.findMany({ where: { businessId, recursoId, estado: 'RETENIDA', retenidaHasta: { lt: ahora } }, select: { id: true } });
    if (pasadas.length === 0) return;
    const ids = pasadas.map((p) => p.id);
    await tx.reserva.updateMany({ where: { businessId, id: { in: ids }, estado: 'RETENIDA' }, data: { estado: 'VENCIDA', version: { increment: 1 } } });
    await tx.reservaHistorial.createMany({ data: ids.map((id) => ({ businessId, reservaId: id, de: 'RETENIDA' as const, a: 'VENCIDA' as const, quien: 'SISTEMA' as const, motivo: 'Se venció el tiempo para confirmar.' })) });
  }

  /** 400 si alguno de esos bloqueos tapa lo pedido. */
  private rechazarSiEstaBloqueado(bloqueos: { origen: string; externoTipo: string | null }[], modo: Modo, tipo: ReservaRecurso['tipo']): void {
    // Desde el panel, lo que el dueño cerró a mano en Airbnb ("no disponible") no le impide cargar su propia
    // reserva: suele cerrarlo allá justamente para anotarla acá, y ese bloqueo no se puede quitar a mano. Una
    // reserva hecha en Airbnb sí tapa, también para el panel. Desde el sitio tapa todo.
    const tapan = bloqueos.filter((b) => !(modo === 'panel' && b.origen === 'ICAL' && b.externoTipo === 'CERRADO'));
    if (tapan.length === 0) return;
    if (modo === 'panel' && tapan.some((b) => b.origen === 'ICAL')) throw new BadRequestException('Esas noches están reservadas en Airbnb.');
    // En un alojamiento el bloqueo puede venir del dueño o de su calendario de Airbnb: se dice en noches y sin culpar a nadie.
    throw new BadRequestException(tipo === 'ALOJAMIENTO' ? 'Esas noches no están disponibles. Elegí otras fechas.' : 'Ese horario está bloqueado por el negocio.');
  }

  /**
   * Con el recurso ya tomado, si entra lo pedido: 400 si se bloqueó después de resolver el pedido (Airbnb sincronizó
   * o el negocio cerró el día mientras se esperaba el candado), 409 si no queda lugar.
   */
  private async verificarLugar(tx: Prisma.TransactionClient, businessId: string, p: PedidoResuelto, modo: Modo, ahora: Date, salvo?: string): Promise<void> {
    const { recurso } = p.reglas;
    const bloqueos = await tx.reservaBloqueo.findMany({
      where: { businessId, modulo: recurso.modulo, OR: [{ recursoId: null }, { recursoId: recurso.id }], inicio: { lt: p.fin }, fin: { gt: p.inicio } },
      select: { origen: true, externoTipo: true },
    });
    this.rechazarSiEstaBloqueado(bloqueos, modo, recurso.tipo);
    // El descanso entre turnos es para lo que se reserva solo: si el negocio pone uno pegado a otro, lo decidió.
    const margenMs = modo === 'panel' && recurso.modulo === 'TURNOS' ? 0 : p.reglas.margen * 60_000;
    const ocupadas = await tx.reserva.findMany({
      where: {
        businessId, recursoId: recurso.id,
        ...(salvo ? { id: { not: salvo } } : {}),
        inicio: { lt: new Date(p.fin.getTime() + margenMs) }, fin: { gt: new Date(p.inicio.getTime() - margenMs) },
        OR: [{ estado: { in: ['PENDIENTE', 'CONFIRMADA'] } }, { estado: 'RETENIDA', retenidaHasta: { gte: ahora } }],
      },
      select: { cantidad: true },
    });
    const usados = ocupadas.reduce((s, o) => s + o.cantidad, 0);
    if (usados + p.cantidad > recurso.cupo) {
      if (recurso.cupo === 1) throw new ConflictException('Ese horario se acaba de ocupar. Elegí otro.');
      const quedan = Math.max(0, recurso.cupo - usados);
      throw new ConflictException(quedan === 0 ? 'No queda lugar en ese horario.' : `Queda${quedan === 1 ? '' : 'n'} ${quedan} ${quedan === 1 ? 'lugar' : 'lugares'} en ese horario.`);
    }
  }

  /**
   * El primero que esperaba por ese horario toma el lugar que se liberó. Con el
   * recurso ya tomado (`fila` es lo que devolvió el candado). Si justo salió de
   * la lista (o ya lo promovió otro camino), pasa el siguiente. No pasa nadie
   * si en ese horario hoy no se podría reservar (ver trabaDeLugar): quien
   * espera recibiría un "es tuyo" de una clase que ya empezó o de un día que
   * el negocio cerró.
   */
  private async promoverEspera(tx: Prisma.TransactionClient, businessId: string, recurso: RecursoDeEspera, fila: FilaRecurso, inicio: Date, fin: Date, senaDe: ReglaDeSena, ahora: Date): Promise<Reserva | null> {
    if (await this.trabaDeLugar(tx, businessId, recurso, fila, inicio, fin, ahora)) return null;
    if (recurso.modulo === 'TURNOS') return this.promoverEsperaDeTurnos(tx, businessId, recurso, fila, inicio, fin, senaDe, ahora);
    for (let intento = 0; intento < 5; intento++) {
      const espera = await tx.reservaEspera.findFirst({ where: { businessId, recursoId: recurso.id, inicio, fin, estado: 'ESPERANDO' }, orderBy: { createdAt: 'asc' } });
      if (!espera) return null;
      const r = await this.tomarLugarDeEspera(tx, businessId, recurso, fila.cupo, espera, senaDe, ahora, { quien: 'SISTEMA', origen: 'TIENDA' });
      if (r === 'sin-lugar') return null;
      if (r !== 'ya-no-espera') return r;
    }
    return null;
  }

  /**
   * En Turnos cada servicio dura distinto: en el rato que se liberó puede entrar alguien que esperaba otra hora o un
   * servicio más corto. Pasa el primero de la lista que ahora entra; los que no, siguen esperando.
   */
  private async promoverEsperaDeTurnos(tx: Prisma.TransactionClient, businessId: string, recurso: RecursoDeEspera, fila: FilaRecurso, inicio: Date, fin: Date, senaDe: ReglaDeSena, ahora: Date): Promise<Reserva | null> {
    const esperan = await tx.reservaEspera.findMany({
      where: { businessId, recursoId: recurso.id, estado: 'ESPERANDO', inicio: { gt: ahora, lt: fin }, fin: { gt: inicio } },
      orderBy: { createdAt: 'asc' }, take: 20,
    });
    for (const espera of esperan) {
      if (await this.trabaDeLugar(tx, businessId, recurso, fila, espera.inicio, espera.fin, ahora)) continue;
      const r = await this.tomarLugarDeEspera(tx, businessId, recurso, fila.cupo, espera, senaDe, ahora, { quien: 'SISTEMA', origen: 'TIENDA' });
      if (typeof r !== 'string') return r;
    }
    return null;
  }

  /**
   * Con el recurso ya tomado: si entra un lugar más en el horario de la
   * espera, la persona lo toma (reserva CONFIRMADA con sus datos y el precio
   * del recurso) y la espera queda TOMADA. Cuenta como una reserva nueva
   * (verificarLugar): contra el cupo de la fila tomada y con el margen entre
   * reservas del recurso. La fila de la espera se reclama antes de crear nada
   * (compare-and-set sobre ESPERANDO): si la persona salió de la lista en el
   * medio, no se crea ninguna reserva.
   */
  private async tomarLugarDeEspera(
    tx: Prisma.TransactionClient,
    businessId: string,
    recurso: RecursoDeEspera,
    cupo: number,
    espera: ReservaEspera,
    senaDe: ReglaDeSena,
    ahora: Date,
    por: { quien: ReservaActor; origen: ReservaOrigen; memberId?: string },
  ): Promise<Reserva | 'sin-lugar' | 'ya-no-espera'> {
    const { inicio, fin } = espera;
    const margenMs = recurso.margenMinutos * 60_000;
    const ocupadas = await tx.reserva.findMany({
      where: {
        businessId, recursoId: recurso.id,
        inicio: { lt: new Date(fin.getTime() + margenMs) }, fin: { gt: new Date(inicio.getTime() - margenMs) },
        OR: [{ estado: { in: ['PENDIENTE', 'CONFIRMADA'] } }, { estado: 'RETENIDA', retenidaHasta: { gte: ahora } }],
      },
      select: { cantidad: true },
    });
    if (ocupadas.reduce((s, o) => s + o.cantidad, 0) + 1 > cupo) return 'sin-lugar';
    const reclamada = await tx.reservaEspera.updateMany({ where: { id: espera.id, businessId, estado: 'ESPERANDO' }, data: { estado: 'TOMADA' } });
    if (reclamada.count === 0) return 'ya-no-espera';
    // Turnos: el precio y la foto del servicio que eligió al anotarse; si el servicio ya no está, el del recurso.
    const servicio = espera.servicioId ? await tx.reservaServicio.findFirst({ where: { id: espera.servicioId, businessId, eliminadoEn: null } }) : null;
    const precio = Number(servicio?.precio ?? recurso.precio);
    const reserva = await tx.reserva.create({
      data: {
        businessId, modulo: recurso.modulo, recursoId: recurso.id, codigo: generarCodigo(), tokenAcceso: generarToken(),
        ...(servicio ? { servicioId: servicio.id, servicio: { id: servicio.id, nombre: servicio.nombre, duracionMinutos: servicio.duracionMinutos, precio } } : {}),
        estado: 'CONFIRMADA', origen: por.origen, inicio, fin, fecha: fechaYMinutos(inicio).fecha, cantidad: 1, exclusivo: cupo === 1,
        clienteId: espera.clienteId, clienteNombre: espera.clienteNombre, clienteTelefono: espera.clienteTelefono, clienteEmail: espera.clienteEmail,
        precio, sena: calcularSena(precio, senaDe.senaPorcentaje, senaDe.senaMonto), confirmadaEn: ahora, creadaPorMemberId: por.memberId ?? null,
      },
    });
    await tx.reservaHistorial.create({ data: { businessId, reservaId: reserva.id, de: null, a: 'CONFIRMADA', quien: por.quien, memberId: por.memberId ?? null, motivo: 'Tomó el lugar desde la lista de espera.' } });
    await tx.reservaEspera.updateMany({ where: { id: espera.id, businessId }, data: { reservaId: reserva.id } });
    return reserva;
  }

  /** Sitio: una misma persona no acumula más reservas activas que las que permite el negocio. */
  private async verificarTope(businessId: string, maximo: number, cliente: DatosCliente, ahora: Date, salvo?: string): Promise<void> {
    if (maximo <= 0) return;
    const email = cliente.email?.toLowerCase();
    const quien: Prisma.ReservaWhereInput[] = [];
    if (email) quien.push({ clienteEmail: email });
    if (cliente.telefono) quien.push({ clienteTelefono: cliente.telefono });
    if (quien.length === 0) return;
    // La misma persona con el celular escrito de otra forma: se la reconoce por su ficha.
    const ficha = await this.buscarFicha(businessId, cliente);
    if (ficha) quien.push({ clienteId: ficha });
    const activas = await this.prisma.reserva.count({
      where: { businessId, ...(salvo ? { id: { not: salvo } } : {}), estado: { in: ['PENDIENTE', 'CONFIRMADA'] }, fin: { gt: ahora }, OR: quien },
    });
    if (activas >= maximo) throw new BadRequestException(`Ya tenés ${maximo} ${maximo === 1 ? 'reserva activa' : 'reservas activas'}. Cancelá alguna para reservar otra.`);
  }

  /**
   * La ficha de cliente de una persona, por su email o su teléfono (si no está, la crea); null si no trae
   * ninguno de los dos o si no se pudo. Es la misma que queda vinculada a sus reservas: la usan los módulos que
   * guardan algo propio de cada cliente al lado del motor (los alumnos de Gimnasio).
   */
  fichaDe(businessId: string, cliente: DatosCliente): Promise<string | null> {
    return this.vincularCliente(businessId, cliente);
  }

  /**
   * Busca la ficha del cliente por email o teléfono y, si no está, la crea.
   * Es una comodidad para las pantallas de Clientes: si falla, la reserva
   * sigue con su propia foto del cliente (nombre, teléfono, email).
   */
  private async vincularCliente(businessId: string, cliente: DatosCliente): Promise<string | null> {
    const email = cliente.email?.trim().toLowerCase() || null;
    const telefono = cliente.telefono?.trim() || null;
    if (!email && !telefono) return null;
    try {
      const existente = await this.buscarFicha(businessId, cliente);
      if (existente) return existente;
      const [firstName, ...resto] = cliente.nombre.trim().split(/\s+/);
      const creado = await this.prisma.customer.create({ data: { businessId, firstName: firstName || cliente.nombre, lastName: resto.join(' ') || null, email, phone: telefono } });
      return creado.id;
    } catch (e) {
      this.logger.warn(`No se pudo vincular la ficha del cliente (${businessId}): ${describeError(e)}`);
      return null;
    }
  }

  /** La ficha que ya tiene esa persona, por su email o su celular escrito de cualquier forma. No crea nada ni tira. */
  async buscarFicha(businessId: string, cliente: Pick<DatosCliente, 'telefono' | 'email'>): Promise<string | null> {
    const email = cliente.email?.trim().toLowerCase() || null;
    const telefono = cliente.telefono?.trim() || null;
    try {
      if (email) {
        const porEmail = await this.prisma.customer.findFirst({ where: { businessId, email: { equals: email, mode: 'insensitive' }, deletedAt: null }, select: { id: true } });
        if (porEmail) return porEmail.id;
      }
      if (!telefono) return null;
      const igual = await this.prisma.customer.findFirst({ where: { businessId, phone: telefono, deletedAt: null }, select: { id: true } });
      if (igual) return igual.id;
      if (!telefonoCanonico(telefono)) return null;
      const parecidas = await this.prisma.customer.findMany({
        where: { businessId, deletedAt: null, phone: { endsWith: finalDelTelefono(telefono) } },
        select: { id: true, phone: true }, orderBy: { createdAt: 'asc' }, take: 2000,
      });
      return parecidas.find((f) => mismoTelefono(f.phone, telefono))?.id ?? null;
    } catch (e) {
      this.logger.warn(`No se pudo buscar la ficha del cliente (${businessId}): ${describeError(e)}`);
      return null;
    }
  }

  /** 'clave' si chocó la clave de idempotencia, 'codigo' si chocó el código, null si no fue un unique. */
  private choqueDeUnico(e: unknown): 'clave' | 'codigo' | 'otro' | null {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return null;
    const target = JSON.stringify(e.meta?.target ?? '');
    if (/clave_idempotencia|claveIdempotencia/.test(target)) return 'clave';
    if (/codigo/.test(target)) return 'codigo';
    return 'otro';
  }

  /** La restricción de exclusión de la base (23P01) y los demás errores, en palabras. */
  private traducirError(e: unknown, cupo: number): unknown {
    const texto = e instanceof Error ? e.message : String(e);
    if (/reservas_sin_solapamiento|23P01|exclusion_violation/.test(texto)) {
      return new ConflictException(cupo === 1 ? 'Ese horario se acaba de ocupar. Elegí otro.' : 'No queda lugar en ese horario.');
    }
    return e;
  }
}

/**
 * Gimnasio no se reprograma desde el sitio: un lugar pagado con el plan del alumno tiene que volver a pasar por las
 * reglas del plan (vencimiento, tope de la semana), y esas cuentas son de GimnasioService, no del motor. Para cambiar
 * de clase, la persona cancela su lugar (con la política del negocio) y reserva otro; desde el panel se mueve igual
 * que siempre (auditoría de seguridad de Gimnasio, 29/11).
 */
function reprogramableDesdeElSitio(modulo: ReservaModulo): boolean {
  return modulo !== 'GIMNASIO';
}
const MENSAJE_SIN_REPROGRAMAR = 'Para cambiar de clase, cancelá tu lugar y reservá otro.';

function describirMinutos(min: number): string {
  if (min % 1440 === 0) return `${min / 1440} ${min / 1440 === 1 ? 'día' : 'días'}`;
  if (min % 60 === 0) return `${min / 60} ${min / 60 === 1 ? 'hora' : 'horas'}`;
  return `${min} minutos`;
}
