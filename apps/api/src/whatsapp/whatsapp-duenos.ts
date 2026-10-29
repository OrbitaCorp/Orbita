import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

// Los números del dueño: los OTROS números de WhatsApp (su celular personal, el de un socio o un empleado) desde los que le escribe
// al WhatsApp del negocio para cargar productos. El número del negocio no puede escribirse a sí mismo, por eso hace falta otro.
//
// Cómo se vincula uno, sin confiar en ningún nombre: en el panel (con sesión de propietario o admin) se genera un código de 6 dígitos
// de un solo uso; la persona lo manda por WhatsApp desde el número que quiere vincular ("VINCULAR 483 920") y el webhook, que sabe a
// qué negocio llegó el mensaje por el número que lo recibió, lo canjea. El código se guarda hasheado, vence a los 15 minutos y se
// anula tras 5 intentos fallidos.

export const MAX_NUMEROS_DEL_DUENO = 5;
export const VIGENCIA_DEL_CODIGO_MS = 15 * 60 * 1000;
export const MAX_INTENTOS_DEL_CODIGO = 5;
const MAX_CODIGOS_POR_HORA = 6;

/** El código dentro de "VINCULAR 483920" (con o sin espacio o guion en el medio), o null si el texto no es eso. */
export function codigoDeVinculo(texto: string | undefined | null): string | null {
  const m = /^\s*vincular\s+(\d{3})[\s-]?(\d{3})\s*[.!]?\s*$/i.exec(texto ?? '');
  return m ? `${m[1]}${m[2]}` : null;
}

/** ¿Parece que alguien quiso mandar un código ("VINCULAR 12…")? Sirve para avisarle que no sirvió, sin tocar el resto de los mensajes. */
export const pareceIntentoDeVinculo = (texto: string | undefined | null): boolean => /^\s*vincular\s+\d/i.test(texto ?? '');

const hashDelCodigo = (businessId: string, codigo: string) => createHash('sha256').update(`${businessId}:${codigo}`).digest('hex');

export interface NumeroDelDueno {
  id: string;
  waId: string;
  nombre: string | null;
  lastInboundAt: Date | null;
  lastReplyAt: Date | null;
}

/** Un mensaje que llegó de un número del dueño: lo que el webhook le pasa al asistente del dueño. */
export interface MensajeDelDueno {
  businessId: string;
  numero: NumeroDelDueno;
  /** Id del mensaje en Meta (wamid). */
  messageId: string;
  tipo: string;
  texto?: string;
  /** Si mandó una foto: su id en Meta, para bajarla. */
  mediaId?: string;
  /** Si tocó una opción de un menú (lista o botón): su id. */
  opcionId?: string;
}

export type ResultadoDeVinculo = { ok: true; numero: NumeroDelDueno; yaEstaba: boolean } | { ok: false; motivo: 'codigo' | 'limite' };

@Injectable()
export class WhatsappDuenosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Los números vinculados del negocio y, si hay un código vigente, cuándo vence (para el panel). */
  async estado(businessId: string) {
    const [numeros, codigo] = await Promise.all([
      this.prisma.whatsappOwnerNumber.findMany({ where: { businessId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.whatsappOwnerCode.findFirst({
        where: { businessId, usedAt: null, intentos: { lt: MAX_INTENTOS_DEL_CODIGO }, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: { expiresAt: true },
      }),
    ]);
    return {
      limite: MAX_NUMEROS_DEL_DUENO,
      numeros: numeros.map((n) => ({ id: n.id, waId: n.waId, nombre: n.nombre, vinculadoAt: n.createdAt.toISOString() })),
      codigoVigenteHasta: codigo?.expiresAt.toISOString() ?? null,
    };
  }

  /** Un código nuevo para vincular un número. El anterior deja de servir. El código solo se devuelve acá: después no se puede leer. */
  async generarCodigo(businessId: string, memberId: string | null): Promise<{ codigo: string; expiraAt: string }> {
    const hace1h = new Date(Date.now() - 3600_000);
    if ((await this.prisma.whatsappOwnerCode.count({ where: { businessId, createdAt: { gt: hace1h } } })) >= MAX_CODIGOS_POR_HORA) {
      throw new BadRequestException('Generaste muchos códigos en la última hora. Esperá un rato y probá de nuevo.');
    }
    const cantidad = await this.prisma.whatsappOwnerNumber.count({ where: { businessId } });
    if (cantidad >= MAX_NUMEROS_DEL_DUENO) throw new BadRequestException(`Ya tenés ${MAX_NUMEROS_DEL_DUENO} números vinculados: quitá uno para sumar otro.`);

    await this.prisma.whatsappOwnerCode.updateMany({ where: { businessId, usedAt: null }, data: { usedAt: new Date() } });
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiraAt = new Date(Date.now() + VIGENCIA_DEL_CODIGO_MS);
    await this.prisma.whatsappOwnerCode.create({ data: { businessId, createdBy: memberId, codeHash: hashDelCodigo(businessId, codigo), expiresAt: expiraAt } });
    return { codigo, expiraAt: expiraAt.toISOString() };
  }

  /**
   * Canjea el código que llegó por WhatsApp desde `waId`. Un código equivocado cuenta como intento fallido de TODOS los códigos
   * vigentes del negocio (quien adivina no sabe cuál es el bueno), y a los 5 se anulan.
   */
  async vincular(businessId: string, waId: string, codigo: string, nombre?: string): Promise<ResultadoDeVinculo> {
    const ahora = new Date();
    const vigentes = await this.prisma.whatsappOwnerCode.findMany({
      where: { businessId, usedAt: null, intentos: { lt: MAX_INTENTOS_DEL_CODIGO }, expiresAt: { gt: ahora } },
      select: { id: true, codeHash: true },
    });
    const bueno = vigentes.find((c) => c.codeHash === hashDelCodigo(businessId, codigo));
    if (!bueno) {
      if (vigentes.length > 0) await this.prisma.whatsappOwnerCode.updateMany({ where: { businessId, id: { in: vigentes.map((c) => c.id) } }, data: { intentos: { increment: 1 } } });
      return { ok: false, motivo: 'codigo' };
    }
    // Se "gasta" de forma atómica: si dos mensajes llegan a la vez, solo uno lo canjea.
    const gastado = await this.prisma.whatsappOwnerCode.updateMany({ where: { id: bueno.id, businessId, usedAt: null }, data: { usedAt: ahora } });
    if (gastado.count === 0) return { ok: false, motivo: 'codigo' };

    const existente = await this.prisma.whatsappOwnerNumber.findUnique({ where: { businessId_waId: { businessId, waId } } });
    if (existente) return { ok: true, numero: existente, yaEstaba: true };
    if ((await this.prisma.whatsappOwnerNumber.count({ where: { businessId } })) >= MAX_NUMEROS_DEL_DUENO) return { ok: false, motivo: 'limite' };
    const numero = await this.prisma.whatsappOwnerNumber.create({
      data: { businessId, waId, nombre: nombre?.trim().slice(0, 60) || null, createdBy: null, lastInboundAt: ahora },
    });
    return { ok: true, numero, yaEstaba: false };
  }

  /** ¿Este número es de un dueño de ESTE negocio? */
  async deNumero(businessId: string, waId: string): Promise<NumeroDelDueno | null> {
    return this.prisma.whatsappOwnerNumber.findUnique({ where: { businessId_waId: { businessId, waId } } });
  }

  async registrarEntrada(businessId: string, id: string): Promise<void> {
    await this.prisma.whatsappOwnerNumber.updateMany({ where: { id, businessId }, data: { lastInboundAt: new Date() } });
  }

  async registrarRespuesta(businessId: string, id: string): Promise<void> {
    await this.prisma.whatsappOwnerNumber.updateMany({ where: { id, businessId }, data: { lastReplyAt: new Date() } });
  }

  async renombrar(businessId: string, id: string, nombre: string): Promise<void> {
    const r = await this.prisma.whatsappOwnerNumber.updateMany({ where: { id, businessId }, data: { nombre: nombre.trim().slice(0, 60) || null } });
    if (r.count === 0) throw new BadRequestException('Ese número no está vinculado.');
  }

  async quitar(businessId: string, id: string): Promise<void> {
    const r = await this.prisma.whatsappOwnerNumber.deleteMany({ where: { id, businessId } });
    if (r.count === 0) throw new BadRequestException('Ese número no está vinculado.');
  }
}
