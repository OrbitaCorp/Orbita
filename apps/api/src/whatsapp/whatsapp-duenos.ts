import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { createHash, randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { PrimerosPasos } from './whatsapp-dueno-pasos';
import { CuotaService } from '../common/cuota/cuota.service';
import { CHARLA_NUEVA_MS, MODULOS_SIN_ORBI_DEL_DUENO, negociosNombrados, rubroDelNegocio, type NegocioParaElegir } from './whatsapp-dueno-negocios';
import { pideAyuda } from './lo-que-nos-cuenta';
import { esPedidoDeHumano } from './whatsapp-dueno-feedback';

// Los números del dueño: los OTROS números de WhatsApp (su celular personal, el de un socio o un empleado) desde los que le escribe
// al WhatsApp del negocio para cargar productos. El número del negocio no puede escribirse a sí mismo, por eso hace falta otro.
//
// Cómo se vincula uno, sin confiar en ningún nombre: en el panel (con sesión de propietario o admin) se genera un código de 6 dígitos
// de un solo uso; la persona lo manda por WhatsApp desde el número que quiere vincular ("VINCULAR 483 920") y el webhook, que sabe a
// qué negocio llegó el mensaje por el número que lo recibió, lo canjea. El código se guarda hasheado, vence a los 15 minutos y se
// anula tras 5 intentos fallidos.

export const MAX_NUMEROS_DEL_DUENO = 5;
/** Id de la opción de la lista "Cambiar de tienda" (por el número de Órbita): va seguido del id del número vinculado. */
export const ID_ELEGIR_TIENDA = 'dueno-tienda:';
export const VIGENCIA_DEL_CODIGO_MS = 15 * 60 * 1000;
export const MAX_INTENTOS_DEL_CODIGO = 5;
const MAX_CODIGOS_POR_HORA = 6;
/** Códigos equivocados por día que puede mandar un número al WhatsApp de Órbita (ahí no se sabe de qué tienda es el código). */
export const MAX_FALLOS_POR_NUMERO_DIA = 5;

/** El código dentro de "VINCULAR 483920" (con o sin espacio o guion en el medio), o null si el texto no es eso. */
export function codigoDeVinculo(texto: string | undefined | null): string | null {
  const m = /^\s*vincular\s+(\d{3})[\s-]?(\d{3})\s*[.!]?\s*$/i.exec(texto ?? '');
  return m ? `${m[1]}${m[2]}` : null;
}

/** ¿Parece que alguien quiso mandar un código ("VINCULAR 12…")? Sirve para avisarle que no sirvió, sin tocar el resto de los mensajes. */
export const pareceIntentoDeVinculo = (texto: string | undefined | null): boolean => /^\s*vincular\s+\d/i.test(texto ?? '');

const soloDigitos = (s: string) => s.replace(/\D/g, '');

/**
 * Las formas de 10 dígitos (área + número, sin 0 ni 15) en que pudo quedar escrito un celular argentino. El "Teléfono" del
 * alta es texto libre: "3757 31-4451", "+54 9 3757 314451", "03757 15 314451"… Con el 15 intercalado no se sabe dónde termina
 * el código de área sin una tabla, así que se prueban los tres cortes posibles (áreas de 2, 3 y 4 dígitos).
 */
function formasNacionales(valor: string): string[] {
  let d = soloDigitos(valor);
  if (d.startsWith('54')) d = d.slice(2);
  if (d.startsWith('9') && d.length === 11) d = d.slice(1);
  d = d.replace(/^0/, '');
  if (d.length === 10) return [d];
  if (d.length === 12) return [2, 3, 4].filter((a) => d.slice(a, a + 2) === '15').map((a) => d.slice(0, a) + d.slice(a + 2));
  return [];
}

/**
 * ¿El celular cargado en la tienda es el número de WhatsApp que escribe? `waId` viene de Meta: solo dígitos y con código de
 * país (los celulares argentinos, 549 + 10 dígitos). Fuera de Argentina se compara el número entero.
 */
export function mismoCelular(guardado: string | null | undefined, waId: string): boolean {
  if (!guardado) return false;
  const wa = soloDigitos(waId);
  if (!wa.startsWith('54')) return wa.length >= 8 && soloDigitos(guardado) === wa;
  const nacional = wa.slice(-10);
  return nacional.length === 10 && formasNacionales(guardado).includes(nacional);
}

const hashDelCodigo =(businessId: string, codigo: string) => createHash('sha256').update(`${businessId}:${codigo}`).digest('hex');

export interface NumeroDelDueno {
  id: string;
  waId: string;
  nombre: string | null;
  /** Quien generó el código en el panel (null si se vinculó al crear la tienda por WhatsApp): con sus permisos actúa Orbi. */
  createdBy?: string | null;
  lastInboundAt: Date | null;
  lastReplyAt: Date | null;
}

/** Un mensaje que llegó de un número del dueño: lo que el webhook le pasa al asistente del dueño. */
export interface MensajeDelDueno {
  /** La tienda del dueño. */
  businessId: string;
  /**
   * El negocio dueño del número de WhatsApp que recibió el mensaje: la misma tienda, o Órbita si el dueño le escribió al
   * número de la empresa. Con sus credenciales se contesta y se bajan las fotos y los Excel.
   */
  canalId: string;
  numero: NumeroDelDueno;
  /** Id del mensaje en Meta (wamid). */
  messageId: string;
  tipo: string;
  texto?: string;
  /** Si mandó una foto: su id en Meta, para bajarla. */
  mediaId?: string;
  /** Si tocó una opción de un menú (lista o botón): su id. */
  opcionId?: string;
  /** Si mandó un archivo (el Excel para importar): su id en Meta y el nombre con que lo mandó. */
  documento?: { mediaId: string; nombre: string };
  /** Por el número de Órbita, si el número es dueño de más de un negocio: todos, para poder cambiar de uno a otro. */
  tiendas?: { numeroId: string; businessId: string; nombre: string; rubro?: string; esTurnos?: boolean }[];
  /** Es un negocio de Turnos: Orbi maneja la agenda, no una tienda (whatsapp-dueno-asistente#atenderTurnos). */
  esTurnos?: boolean;
  /** Tiene varios negocios, empieza una charla y no dijo de cuál habla: antes de hacer nada, se le pregunta. */
  preguntarNegocio?: boolean;
}

/** Un negocio del que es dueño un número, como lo ve el WhatsApp de Órbita. */
export type NegocioDelNumero = NumeroDelDueno & NegocioParaElegir & { businessId: string };

export type ResultadoDeVinculo = { ok: true; numero: NumeroDelDueno; yaEstaba: boolean } | { ok: false; motivo: 'codigo' | 'limite' };

@Injectable()
export class WhatsappDuenosService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cuota?: CuotaService,
  ) {}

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
      select: { id: true, codeHash: true, createdBy: true },
    });
    const bueno = vigentes.find((c) => c.codeHash === hashDelCodigo(businessId, codigo));
    if (!bueno) {
      if (vigentes.length > 0) await this.prisma.whatsappOwnerCode.updateMany({ where: { businessId, id: { in: vigentes.map((c) => c.id) } }, data: { intentos: { increment: 1 } } });
      return { ok: false, motivo: 'codigo' };
    }
    return this.canjear(businessId, bueno, waId, nombre);
  }

  /**
   * El código llegó al WhatsApp de ÓRBITA: no se sabe de qué tienda es, así que se busca entre los vigentes de todas (son
   * pocos: duran 15 minutos). Como no hay a qué tienda anotarle el intento fallido, el límite es por número que escribe.
   */
  async vincularPorOrbita(waId: string, codigo: string, nombre?: string): Promise<ResultadoDeVinculo & { businessId?: string }> {
    const clave = `vincular-orbita:${waId}`;
    if (this.cuota && !(await this.cuota.disponible(clave, MAX_FALLOS_POR_NUMERO_DIA))) return { ok: false, motivo: 'codigo' };
    const vigentes = await this.prisma.whatsappOwnerCode.findMany({
      where: { usedAt: null, intentos: { lt: MAX_INTENTOS_DEL_CODIGO }, expiresAt: { gt: new Date() } },
      select: { id: true, businessId: true, codeHash: true, createdBy: true },
      take: 500,
    });
    const bueno = vigentes.find((c) => c.codeHash === hashDelCodigo(c.businessId, codigo));
    if (!bueno) {
      if (this.cuota) await this.cuota.consumir(clave, MAX_FALLOS_POR_NUMERO_DIA);
      return { ok: false, motivo: 'codigo' };
    }
    return { ...(await this.canjear(bueno.businessId, bueno, waId, nombre)), businessId: bueno.businessId };
  }

  /** Gasta el código (de forma atómica: si dos mensajes llegan a la vez, solo uno lo canjea) y vincula el número. */
  private async canjear(businessId: string, codigo: { id: string; createdBy?: string | null }, waId: string, nombre?: string): Promise<ResultadoDeVinculo> {
    const ahora = new Date();
    const gastado = await this.prisma.whatsappOwnerCode.updateMany({ where: { id: codigo.id, businessId, usedAt: null }, data: { usedAt: ahora } });
    if (gastado.count === 0) return { ok: false, motivo: 'codigo' };

    const existente = await this.prisma.whatsappOwnerNumber.findUnique({ where: { businessId_waId: { businessId, waId } } });
    if (existente) {
      await this.prisma.whatsappOwnerNumber.updateMany({ where: { id: existente.id, businessId }, data: { lastInboundAt: ahora } });
      return { ok: true, numero: { ...existente, lastInboundAt: ahora }, yaEstaba: true };
    }
    if ((await this.prisma.whatsappOwnerNumber.count({ where: { businessId } })) >= MAX_NUMEROS_DEL_DUENO) return { ok: false, motivo: 'limite' };
    const numero = await this.prisma.whatsappOwnerNumber.create({
      // createdBy: quien generó el código en el panel. Con sus permisos actúa Orbi cuando este número pide cambios.
      data: { businessId, waId, nombre: nombre?.trim().slice(0, 60) || null, createdBy: codigo.createdBy ?? null, lastInboundAt: ahora },
    });
    return { ok: true, numero, yaEstaba: false };
  }

  /**
   * La tienda se creó por WhatsApp (alta-whatsapp): ese número ya es del dueño, sin código. Nunca tira: si falla, el dueño
   * lo vincula después desde el panel.
   */
  async vincularDesdeAlta(businessId: string, waId: string, memberId: string | null, nombre?: string | null): Promise<void> {
    await this.prisma.whatsappOwnerNumber.upsert({
      where: { businessId_waId: { businessId, waId } },
      create: { businessId, waId, nombre: nombre?.trim().slice(0, 60) || null, createdBy: memberId, lastInboundAt: new Date() },
      update: {},
    });
  }

  /** Terminó el alta: queda en la guía de primeros pasos (whatsapp-dueno-pasos.ts), que sigue el asistente del dueño. */
  async empezarPrimerosPasos(businessId: string, waId: string, guia: PrimerosPasos): Promise<void> {
    await this.prisma.whatsappOwnerNumber.updateMany({ where: { businessId, waId }, data: { primerosPasos: { ...guia } } });
  }

  /**
   * Por el WhatsApp de Órbita escribe un número que no está vinculado a ninguna tienda: si es el celular que el dueño cargó
   * en el alta (BusinessConfig.whatsapp), se lo vincula solo, sin código. Ese número lo cargó el propio dueño, y quien
   * escribe desde él lo tiene en la mano (Meta garantiza el remitente). Se saltea la tienda que lo quitó a propósito
   * (`whatsappDuenoQuitado`) y la que ya tiene el máximo. Devuelve las tiendas vinculadas ahora.
   *
   * El filtro por los últimos 6 dígitos (en SQL, sobre el número sin separadores) achica la lista; la comparación de verdad
   * es `mismoCelular`. Los 6 últimos son los mismos escriba o no el 15.
   *
   * Tiendas y negocios de Turnos. Alquileres y Gimnasio no: Orbi todavía no los maneja por este chat y les ofrecería
   * cosas que no tienen.
   */
  async vincularPorCelular(waId: string, nombre?: string): Promise<{ businessId: string; tienda: string }[]> {
    const wa = soloDigitos(waId);
    if (wa.length < 8) return [];
    const candidatas = await this.prisma.$queryRaw<{ business_id: string; whatsapp: string; quitado: string | null; name: string; industry?: string | null }[]>`
      SELECT c.business_id, c.whatsapp, c.whatsapp_dueno_quitado AS quitado, b.name, b.industry
      FROM business_config c JOIN businesses b ON b.id = c.business_id
      WHERE b.deleted_at IS NULL AND c.whatsapp IS NOT NULL AND COALESCE(b.industry, '') NOT IN ('alquileres', 'gimnasio')
        AND regexp_replace(c.whatsapp, '[^0-9]', '', 'g') LIKE ${'%' + wa.slice(-6)}
      LIMIT 20`;
    const vinculadas: { businessId: string; tienda: string }[] = [];
    for (const c of candidatas) {
      if (!mismoCelular(c.whatsapp, wa) || c.quitado === wa || MODULOS_SIN_ORBI_DEL_DUENO.includes(c.industry ?? '')) continue;
      if ((await this.prisma.whatsappOwnerNumber.count({ where: { businessId: c.business_id } })) >= MAX_NUMEROS_DEL_DUENO) continue;
      await this.prisma.whatsappOwnerNumber.upsert({
        where: { businessId_waId: { businessId: c.business_id, waId: wa } },
        create: { businessId: c.business_id, waId: wa, nombre: nombre?.trim().slice(0, 60) || null, createdBy: null },
        update: {},
      });
      vinculadas.push({ businessId: c.business_id, tienda: c.name });
      if (vinculadas.length >= 10) break;
    }
    return vinculadas;
  }

  /**
   * Los negocios de los que es dueño este número (para el WhatsApp de Órbita), el que usó por última vez primero. Solo los
   * vivos: uno dado de baja no se maneja por chat. Ni los de los módulos que Orbi no maneja (ver vincularPorCelular).
   */
  async enTiendas(waId: string): Promise<NegocioDelNumero[]> {
    const filas = await this.prisma.whatsappOwnerNumber.findMany({
      // industry es NOT NULL (schema y migración init): "notIn" no deja afuera tiendas sin rubro. En el SQL de
      // vincularPorCelular va COALESCE igual, por si algún día deja de serlo.
      where: { waId, business: { deletedAt: null, industry: { notIn: MODULOS_SIN_ORBI_DEL_DUENO } } },
      orderBy: [{ lastInboundAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }],
      select: { id: true, businessId: true, waId: true, nombre: true, createdBy: true, lastInboundAt: true, lastReplyAt: true, business: { select: { name: true, industry: true, subrubros: true } } },
      take: 10,
    });
    return filas.map(({ business, ...n }) => ({
      ...n, tienda: business.name, rubro: rubroDelNegocio(business.industry, business.subrubros), esTurnos: business.industry === 'turnos',
    }));
  }

  /**
   * De cuál de sus negocios habla el dueño. Con uno solo, de ese. Con varios: el que eligió en la lista, el del mensaje
   * cuyo botón tocó o el que nombra; si no, sigue con el último, salvo que la charla sea nueva: entonces hay que
   * preguntarle, para no cerrar la agenda de un negocio cuando hablaba de otro.
   *
   * Mientras no elija, no se registra la entrada (el que llama) y sus mensajes quedan sin procesar en `negocios[0]`: la
   * charla sigue siendo «nueva» y, cuando elige, pasan al negocio elegido y se atienden ahí, sin que los repita.
   */
  async elegirNegocio(negocios: NegocioDelNumero[], m: { texto?: string; opcionId?: string; esBoton?: boolean }): Promise<{ negocio: NegocioDelNumero; preguntar: boolean }> {
    const ultimo = negocios[0];
    if (negocios.length === 1) return { negocio: ultimo, preguntar: false };
    const ids = negocios.map((n) => n.id);
    const desde = new Date(Date.now() - CHARLA_NUEVA_MS);
    const nueva = !negocios.some((n) => n.lastInboundAt && n.lastInboundAt > desde);
    const elegir = async (negocio: NegocioDelNumero) => {
      if (nueva) await this.pasarPendientes(ids, negocio, desde);
      return { negocio, preguntar: false };
    };
    if (m.opcionId?.startsWith(ID_ELEGIR_TIENDA)) {
      const elegido = negocios.find((n) => n.id === m.opcionId!.slice(ID_ELEGIR_TIENDA.length));
      if (elegido) return elegir(elegido);
    }
    if (m.opcionId) {
      // «Confirmar» y «Cancelar» llevan el id de lo propuesto: es del negocio donde se propuso, no del último que usó.
      const id = m.opcionId.slice(m.opcionId.lastIndexOf(':') + 1);
      const de = id.length < 20 ? null : await this.prisma.whatsappOwnerMessage.findFirst({
        where: { businessId: { in: negocios.map((n) => n.businessId) }, ownerNumberId: { in: ids }, direction: 'OUT', opcionId: { endsWith: id } }, orderBy: { createdAt: 'desc' }, select: { ownerNumberId: true },
      });
      return { negocio: negocios.find((n) => n.id === de?.ownerNumberId) ?? ultimo, preguntar: false };
    }
    if (m.esBoton) return { negocio: ultimo, preguntar: false };
    const nombrados = negociosNombrados(m.texto, negocios, nueva);
    if (nombrados.length === 1) return elegir(nombrados[0]);
    if (!nueva || esPedidoDeHumano(m.texto) || pideAyuda(m.texto)) return elegir(ultimo);
    return { negocio: ultimo, preguntar: true };
  }

  /** Lo que escribió antes de elegir pasa al negocio elegido. Lo que quedó sin contestar de otra charla se da por visto. */
  private async pasarPendientes(ids: string[], a: { id: string; businessId: string }, desde: Date): Promise<void> {
    const sinProcesar = { ownerNumberId: { in: ids }, direction: 'IN', procesadoAt: null };
    await this.prisma.whatsappOwnerMessage.updateMany({ where: { ...sinProcesar, createdAt: { lt: desde } }, data: { procesadoAt: new Date() } });
    await this.prisma.whatsappOwnerMessage.updateMany({ where: { ...sinProcesar, createdAt: { gte: desde } }, data: { ownerNumberId: a.id, businessId: a.businessId } });
  }

  /** ¿Es el dueño de un negocio de Turnos? En el WhatsApp del propio negocio se lo atiende como a un cliente. */
  async esDeTurnos(businessId: string): Promise<boolean> {
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { industry: true } });
    return b?.industry === 'turnos';
  }

  /** ¿Este número es de un dueño de ESTE negocio? */
  async deNumero(businessId: string, waId: string): Promise<NumeroDelDueno | null> {
    return this.prisma.whatsappOwnerNumber.findUnique({ where: { businessId_waId: { businessId, waId } } });
  }

  async registrarEntrada(businessId: string, id: string): Promise<void> {
    await this.prisma.whatsappOwnerNumber.updateMany({ where: { id, businessId }, data: { lastInboundAt: new Date() } });
  }

  /** Lo que Orbi le preguntó desde un seguimiento: el asistente lo encuentra como su último mensaje (lo-que-nos-cuenta.ts). */
  async guardarPregunta(n: { id: string; businessId: string }, canalId: string, texto: string, externalId: string | null, opcionId: string): Promise<void> {
    await this.prisma.whatsappOwnerMessage.create({
      data: { businessId: n.businessId, canalId, ownerNumberId: n.id, externalId, direction: 'OUT', tipo: 'text', texto, opcionId, procesadoAt: new Date() },
    });
    await this.registrarRespuesta(n.businessId, n.id);
  }

  async registrarRespuesta(businessId: string, id: string): Promise<void> {
    await this.prisma.whatsappOwnerNumber.updateMany({ where: { id, businessId }, data: { lastReplyAt: new Date() } });
  }

  async renombrar(businessId: string, id: string, nombre: string): Promise<void> {
    const r = await this.prisma.whatsappOwnerNumber.updateMany({ where: { id, businessId }, data: { nombre: nombre.trim().slice(0, 60) || null } });
    if (r.count === 0) throw new BadRequestException('Ese número no está vinculado.');
  }

  async quitar(businessId: string, id: string): Promise<void> {
    const numero = await this.prisma.whatsappOwnerNumber.findFirst({ where: { id, businessId }, select: { waId: true } });
    const r = await this.prisma.whatsappOwnerNumber.deleteMany({ where: { id, businessId } });
    if (r.count === 0) throw new BadRequestException('Ese número no está vinculado.');
    // Si era el celular de la tienda, que no vuelva a vincularse solo en el próximo mensaje (ver vincularPorCelular).
    if (numero) {
      const cfg = await this.prisma.businessConfig.findUnique({ where: { businessId }, select: { whatsapp: true } });
      if (mismoCelular(cfg?.whatsapp, numero.waId)) {
        await this.prisma.businessConfig.update({ where: { businessId }, data: { whatsappDuenoQuitado: numero.waId } });
      }
    }
  }
}
