import { ServiceUnavailableException } from '@nestjs/common';
import type { Prisma, PosCobro, PosCobroEstado, PosCobroProveedor } from '@prisma/client';
import type { MedioCobro } from './dto/pos-cobros.dto';

/** Lo que contó el proveedor de un cobro. Lo que no se conoce es PENDIENTE: nunca se da por pago. */
export interface Novedad {
  estado: PosCobroEstado;
  /** Con qué se pagó de verdad. */
  medio?: MedioCobro;
  detalle?: string | null;
  /** El que se encontró, si no se sabía cuál era. */
  ordenId?: string;
  /** Ya se ve en el aparato. No se guarda: se sabe al preguntar. */
  enPosnet?: boolean;
  /** El banco ya aprobó y falta que quede firme: no es momento de cancelar. */
  aprobado?: boolean;
  /** Se estaba devolviendo y no salió: por qué. */
  noDevuelto?: string;
}

/** Los ids que trae el aviso de un proveedor: el del cobro es el nuestro. */
export interface Aviso { cobro: string; pago?: string; orden?: string }

/**
 * Lo que tiene que saber hacer cada proveedor. Los errores salen ya dichos para quien cobra, y el tipo importa: **503** es que no se
 * sabe si llegó (se puede pedir de nuevo con el mismo cobro) y **422**, que dijo que no.
 */
export interface Procesador {
  readonly nombre: PosCobroProveedor;
  /** Si se corta la respuesta y no quedó el id de la orden, la encuentra igual por el id del cobro. */
  readonly recuperaSinOrden: boolean;
  /** A dónde va: la terminal de esa caja, o null si es un QR en la pantalla. Avisa si falta configurarlo. */
  destino(businessId: string, puesto: string, medio: MedioCobro): Promise<{ posnet: string | null; minutos: number }>;
  /** `otraVez`: ya se intentó y no se sabe si llegó. No puede cobrar dos veces. Sin `ordenId`: no hay forma de saber si llegó, y lo dirá su aviso. */
  pedir(c: PosCobro, otraVez: boolean): Promise<{ ordenId: string | null; qr: string | null }>;
  ver(c: PosCobro): Promise<Novedad>;
  cancelar(c: PosCobro): Promise<Novedad>;
  /** DEVUELTO, o PAGADO si falta que termine en el posnet: después lo cuenta `ver`. */
  devolver(c: PosCobro): Promise<Novedad>;
  /** Mandó un aviso por un cobro del que no se sabe la orden. Lo que dice no se cree: se le pregunta. null: no era de este cobro. */
  reconocer?(c: PosCobro, aviso: Aviso): Promise<Novedad | null>;
  /** El motivo en palabras de `detalle`. */
  motivo(detalle: string): string | null;
}

/** Un dato por caja, como está guardado: { puesto: valor }. */
export const porPuesto = (v: Prisma.JsonValue | undefined): Record<string, string> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {});
export const noContesta = (quien: string) => new ServiceUnavailableException(`${quien} no está contestando. Probá de nuevo en un momento.`);
