import { ReservaEstado, ReservaModulo } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDefined, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min,
  MinLength, ValidateNested,
} from 'class-validator';
import { ClienteDto, JsonHasta, MAX_DATOS_RESERVA, MENSAJE_FECHA, MENSAJE_MODULO, PaginacionDto, RE_FECHA, recortar } from './comunes.dto';

// Un `cliente` que no vino no se valida solo: @ValidateNested saltea lo que falta. Sin @IsDefined el pedido
// pasaba y el service terminaba leyendo `cliente.email` de undefined (un 500 en vez de un 400).
const MENSAJE_SIN_CLIENTE = 'Faltan los datos de contacto: el nombre y un teléfono o un email.';

// Qué se quiere reservar: el recurso, el día y la hora (minutos de Argentina),
// y según el tipo: el servicio (Turnos), cuántas franjas seguidas (canchas),
// hasta qué día (alojamientos) o cuántos lugares (clases).
export class PedidoReservaDto {
  @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo!: ReservaModulo;

  @IsUUID('4', { message: 'Elegí qué querés reservar.' })
  recursoId!: string;

  @IsOptional() @IsUUID('4')
  servicioId?: string;

  /** Turnos: otros servicios que se hacen seguidos, en el mismo turno. */
  @IsOptional() @IsArray() @ArrayMaxSize(2) @IsUUID('4', { each: true })
  tambien?: string[];

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha!: string;

  /** Minutos desde las 00:00 de Argentina. Un alojamiento lo ignora (usa su hora de check-in). */
  @IsOptional() @IsInt() @Min(0) @Max(1439)
  inicioMinutos?: number;

  /** Canchas y salones: minutos totales (múltiplo de la duración del recurso). Sin esto, una franja. */
  @IsOptional() @IsInt() @Min(5) @Max(1440)
  duracionMinutos?: number;

  /** Alojamientos: día del check-out. */
  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fechaHasta?: string;

  /** Lugares que ocupa (clases). */
  @IsOptional() @IsInt() @Min(1) @Max(50)
  cantidad?: number;

  /** Ids de los extras del recurso. */
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true })
  extras?: string[];

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(500)
  notas?: string;

  /** Lo propio del módulo, que el motor guarda sin interpretar (cuántos huéspedes vienen, por dónde llegó la reserva). */
  @IsOptional() @JsonHasta(MAX_DATOS_RESERVA)
  datos?: Record<string, unknown>;
}

/** Sitio público, paso 1: tomar el lugar mientras la persona carga sus datos. */
export class RetenerDto extends PedidoReservaDto {
  /** Un uuid por intento. Repetir el pedido con la misma clave devuelve la misma reserva (doble clic, reintento). */
  @IsUUID('4', { message: 'Falta la clave del intento (un uuid).' })
  clave!: string;
}

/** Sitio público, paso 2: confirmar la retenida con los datos de contacto. */
export class ConfirmarRetenidaDto {
  @IsDefined({ message: MENSAJE_SIN_CLIENTE }) @ValidateNested() @Type(() => ClienteDto)
  cliente!: ClienteDto;

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(500)
  notas?: string;
}

/** Sitio público, en un paso: reservar con los datos ya cargados. */
export class ReservarDto extends RetenerDto {
  @IsDefined({ message: MENSAJE_SIN_CLIENTE }) @ValidateNested() @Type(() => ClienteDto)
  cliente!: ClienteDto;
}

/** Panel: el negocio carga una reserva (nace confirmada). */
export class CrearReservaPanelDto extends PedidoReservaDto {
  @IsOptional() @ValidateNested() @Type(() => ClienteDto)
  cliente?: ClienteDto;

  /** Una ficha de cliente que ya existe (en vez de cargar los datos). */
  @IsOptional() @IsUUID('4')
  clienteId?: string;

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(500)
  notaInterna?: string;

  /** Precio a mano (exige reservas.config): un arreglo, un descuento puntual. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100_000_000)
  precio?: number;

  /** Nace PENDIENTE en vez de CONFIRMADA (a confirmar con el cliente). */
  @IsOptional() @IsIn(['CONFIRMADA', 'PENDIENTE'])
  estado?: 'CONFIRMADA' | 'PENDIENTE';

  /** Permite un horario fuera de la apertura (un turno excepcional). Nunca saltea el cupo ni los bloqueos. */
  @IsOptional() @IsBoolean()
  fueraDeHorario?: boolean;

  /** Un uuid por intento, como en el sitio: dos clics no crean dos reservas. */
  @IsOptional() @IsUUID('4')
  clave?: string;
}

/** Al volver de Mercado Pago: el id del pago que trae la URL, para acreditarlo sin esperar el aviso. */
export class ConfirmarSenaDto {
  @IsString() @MaxLength(40) @Matches(/^\d+$/)
  pago!: string;
}

export class CancelarDto {
  @Transform(recortar) @IsOptional() @IsString() @MaxLength(300)
  motivo?: string;

  /** Panel: la seña paga no se devuelve (por defecto, si cancela el negocio, se devuelve). */
  @IsOptional() @IsBoolean()
  mantenerSena?: boolean;

  /** Si viene y no coincide con la versión actual, 409: alguien la cambió antes. */
  @IsOptional() @IsInt() @Min(1)
  version?: number;
}

/** Panel, Turnos: el mismo turno con otro servicio. El precio y la duración salen del servicio. */
/** Sitio: la persona cambia el servicio de su turno, a la misma hora. */
export class CambiarMiServicioDto {
  @IsUUID('4', { message: 'Elegí un servicio.' })
  servicioId!: string;

  @IsOptional() @IsInt() @Min(1)
  version?: number;
}

export class CambiarServicioDto {
  @IsUUID('4')
  servicioId!: string;

  @IsOptional() @IsInt() @Min(1)
  version?: number;
}

export class ReprogramarDto {
  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha!: string;

  @IsOptional() @IsInt() @Min(0) @Max(1439)
  inicioMinutos?: number;

  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fechaHasta?: string;

  /** Cambiar de agenda, cancha o clase (mismo módulo y tipo).  */
  @IsOptional() @IsUUID('4')
  recursoId?: string;

  @IsOptional() @IsBoolean()
  fueraDeHorario?: boolean;

  /** El precio acordado para la reserva movida (exige reservas.config). Solo desde el panel: el sitio no lo usa. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100_000_000)
  precio?: number;

  @IsOptional() @IsInt() @Min(1)
  version?: number;
}

export class CambioDeEstadoDto {
  @Transform(recortar) @IsOptional() @IsString() @MaxLength(300)
  motivo?: string;

  @IsOptional() @IsInt() @Min(1)
  version?: number;
}

export const METODOS_DE_PAGO = ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'MERCADOPAGO', 'OTRO'] as const;

export class RegistrarPagoDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01, { message: 'El monto tiene que ser mayor a 0.' }) @Max(100_000_000)
  monto!: number;

  @IsIn(METODOS_DE_PAGO, { message: 'El método tiene que ser EFECTIVO, TRANSFERENCIA, TARJETA, MERCADOPAGO u OTRO.' })
  metodo!: (typeof METODOS_DE_PAGO)[number];

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(120)
  referencia?: string;
}

/** Sacar un cobro cargado por error: `pagoId` es su renglón del historial del turno. */
export class AnularPagoDto {
  @IsUUID('4')
  pagoId!: string;
}

/** Turnos: otro precio para un turno ya dado. */
export class PrecioDelTurnoDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100_000_000)
  precio!: number;
}

/** Turnos: alguien nuevo en Clientes, o sus datos corregidos. El teléfono y el email pueden faltar. */
export class EditarClienteDto extends ClienteDto {
  /** La clave de Clientes: el id de la ficha, o `tel:…`, `mail:…` y `reserva:…` de quien no tiene. */
  @IsString() @MaxLength(240)
  clave!: string;
}

/** Juntar dos fichas de la misma persona. Sin `a`, se separa. */
export class UnirClientesDto {
  @IsString() @MaxLength(240)
  clave!: string;

  @IsOptional() @IsString() @MaxLength(240)
  a?: string;

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(120)
  nombre?: string;

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(40)
  telefono?: string;
}

export class NotaInternaDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional() @IsString() @MaxLength(500)
  notaInterna?: string | null;
}

export class ListarReservasQueryDto extends PaginacionDto {
  @IsOptional() @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo?: ReservaModulo;

  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  desde?: string;

  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  hasta?: string;

  @IsOptional() @IsUUID('4')
  recursoId?: string;

  @IsOptional() @IsUUID('4')
  clienteId?: string;

  /** Lista separada por comas: CONFIRMADA,PENDIENTE */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter(Boolean) : value))
  @IsArray() @IsEnum(ReservaEstado, { each: true })
  estado?: ReservaEstado[];

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(120)
  q?: string;
}

export class DisponibilidadQueryDto {
  @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo!: ReservaModulo;

  @IsUUID('4')
  recursoId!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha!: string;

  @IsOptional() @IsUUID('4')
  servicioId?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(1440)
  duracionMinutos?: number;

  /** Turnos: otros servicios seguidos, separados por coma. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((x) => x.trim()).filter(Boolean) : value))
  @IsArray() @ArrayMaxSize(2) @IsUUID('4', { each: true })
  tambien?: string[];

  /** Sitio: el token del turno que la persona está cambiando, para que el suyo no le tape los horarios de al lado. */
  @IsOptional() @IsString() @MaxLength(100)
  mi?: string;

  /** Panel: la reserva que se está moviendo no cuenta como ocupada. */
  @IsOptional() @IsUUID('4')
  salvo?: string;
}

export class DisponibilidadRangoQueryDto {
  @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo!: ReservaModulo;

  @IsUUID('4')
  recursoId!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  desde!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  hasta!: string;

  @IsOptional() @IsUUID('4')
  servicioId?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(1440)
  duracionMinutos?: number;

  /** Turnos: otros servicios seguidos, separados por coma. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((x) => x.trim()).filter(Boolean) : value))
  @IsArray() @ArrayMaxSize(2) @IsUUID('4', { each: true })
  tambien?: string[];

  /** Sitio: el token del turno que la persona está cambiando, para que el suyo no le tape los horarios de al lado. */
  @IsOptional() @IsString() @MaxLength(100)
  mi?: string;
}

export class AnotarseEnEsperaDto {
  @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo!: ReservaModulo;

  @IsUUID('4')
  recursoId!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha!: string;

  @IsInt() @Min(0) @Max(1439)
  inicioMinutos!: number;

  /** Turnos: el servicio que se quiere (da la duración del turno). Los demás módulos no lo mandan. */
  @IsOptional() @IsUUID('4')
  servicioId?: string;

  @IsDefined({ message: MENSAJE_SIN_CLIENTE }) @ValidateNested() @Type(() => ClienteDto)
  cliente!: ClienteDto;
}

export class ListarEsperaQueryDto {
  @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo!: ReservaModulo;

  @IsOptional() @IsUUID('4')
  recursoId?: string;

  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha?: string;
}

/** El historial de una persona en el panel: la clave es la de GET /reservas/clientes. */
export class HistorialClienteQueryDto {
  @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo!: ReservaModulo;

  @IsString() @MinLength(3) @MaxLength(260)
  clave!: string;
}

export class ResumenQueryDto {
  @IsEnum(ReservaModulo, { message: MENSAJE_MODULO })
  modulo!: ReservaModulo;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  desde!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  hasta!: string;
}
