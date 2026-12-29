import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TOKEN_DE_EXPO } from './avisos';
import {
  armarMensajeAlEquipo,
  datosDelEvento,
  EVENTOS_DEL_EQUIPO,
  rolesDelAviso,
  rutaDelAviso,
  sigueALaVista,
  textoDelAviso,
  TIPOS_DE_AVISO,
  tiposDelRol,
  VIDA_DEL_REGISTRO_MS,
  type AvisoAlEquipo,
  type EventoDelEquipo,
  type TipoDeAviso,
} from './avisos-del-equipo';
import { ExpoPush, type TicketExpo } from './expo-push';

// ─── Las notificaciones de la app del equipo de Órbita ──────────────────────
//
// La app de celular (apps/mobile) es del equipo: muestra el superadmin. El
// teléfono de alguien del equipo se registra con su token de Expo cuando abre
// el superadmin adentro de la app: la web le pasa el token a esta API junto con
// su sesión (la cookie de refresh, por el BFF: apps/web/src/pages/api/app/dispositivo.ts).
// Desde ahí le llegan los avisos de la plataforma (avisos-del-equipo.ts) que
// su rol puede abrir, menos los que esa persona apagó (misAvisos). Lo mismo
// queda en su historial aunque no tenga ningún teléfono (recibidos).
//
// El teléfono vale mientras viva esa sesión del superadmin:
//   - Cuando el refresh token rota, AuthService.refresh() lo pasa a la sesión
//     nueva (seguirSesion).
//   - Al cerrar sesión, AuthService.logout() lo borra (olvidarSesion).
//   - Si la sesión se revoca (contraseña nueva, reuso de un token), vence, o a
//     la persona se la desactiva en Superadmin → Admins, el teléfono deja de
//     recibir y se borra en el envío siguiente.
// Así un teléfono que alguien dejó o perdió no sigue mostrando consultas.
//
// Nada de esto tira hacia afuera en un envío: un aviso que no sale no puede
// voltear la consulta, el alta o el cobro que lo disparó. Y no molesta de más:
// lo que se repite sale una vez o se junta (toca), y si aun así llegan muchos
// de un tipo en una hora, el teléfono recibe uno que lo dice (conTope).

/** Lo mismo que REFRESH_ROTATION_GRACE_MS de AuthService: un token recién rotado sigue vivo un instante. */
const GRACIA_DE_ROTACION_MS = 30_000;
/** Lo más que espera quien dispara un aviso. Si Expo está lento, el envío sigue por su cuenta. */
const ESPERA_MAXIMA_MS = 5_000;
/** Expo recomienda mirar el recibo 15 minutos después de mandar; lo guarda 24 horas. */
const ESPERA_DEL_RECIBO_MS = 15 * 60_000;
const VIDA_DEL_RECIBO_MS = 24 * 60 * 60_000;
const HORA_MS = 60 * 60_000;
/** Lo más que le llega al teléfono de un mismo tipo en una hora. */
export const TOPE_POR_HORA = 12;
/** Pasadas estas novedades juntas, el aviso se actualiza de diez en diez. */
const JUNTAS_DE_A_UNA = 10;
/** Cuánto se guardan los avisos recibidos, y cuántos se muestran. */
const VIDA_DEL_HISTORIAL_MS = 30 * 24 * HORA_MS;
const RECIBIDOS_A_LA_VISTA = 100;
/** Lo que se apaga aparte de los tipos: los montos y los mensajes a la vista. */
export const DETALLE = 'detalle';

export interface DatosDelTelefono {
  token: string;
  plataforma: 'ios' | 'android';
  version?: string;
}

/** Un tipo de aviso como se elige en el superadmin. */
export interface AvisoElegible {
  tipo: TipoDeAviso;
  nombre: string;
  detalle: string;
  recibe: boolean;
}

export interface MisAvisos {
  tipos: AvisoElegible[];
  /** Si el aviso muestra los montos y lo que escribió la gente. */
  detalle: boolean;
}

/** Un aviso del historial de una persona. */
export interface AvisoRecibido {
  id: string;
  evento: string;
  /** null: de un evento que ya no existe. */
  tipo: TipoDeAviso | null;
  titulo: string;
  cuerpo: string;
  ir: string;
  enviadoEn: Date;
}

/**
 * Un aviso, o cómo armarlo. Con una función, lo que haya que leer para escribirlo se lee adentro de avisar(): si eso
 * falla, tampoco corta lo que lo disparó. Si devuelve null, no hay nada que avisar.
 */
export type AvisoOComoArmarlo = AvisoAlEquipo | (() => AvisoAlEquipo | null | Promise<AvisoAlEquipo | null>);

/** Lo que decidió toca(): si suena o actualiza callado el anterior (`juntaDesde`), y cuántas novedades lleva. */
interface Paso {
  clave: string | null;
  veces: number;
  juntaDesde: Date | null;
}

const hashDe = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class NotificacionesEquipoService {
  private readonly logger = new Logger(NotificacionesEquipoService.name);
  // En memoria, y por instancia: es un freno, no una cuenta exacta.
  private readonly enLaHora = new Map<TipoDeAviso, { desde: number; van: number }>();
  private ultimaLimpieza = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly expo: ExpoPush,
  ) {}

  // ── Registro ───────────────────────────────────────────────────────────

  /** La sesión del superadmin del refresh token, si está viva y la persona sigue activa. */
  private async sesionDelEquipo(refreshToken: string) {
    const fila = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashDe(refreshToken) } });
    if (!fila || fila.revokedAt || fila.expiresAt <= new Date() || fila.userType !== 'PLATFORM_ADMIN') return null;
    const admin = await this.prisma.platformAdmin.findFirst({ where: { id: fila.userId, isActive: true }, select: { id: true } });
    return admin ? { id: fila.id, adminId: admin.id } : null;
  }

  /**
   * El teléfono queda recibiendo los avisos del equipo con la cuenta de la
   * sesión. Si ya estaba registrado (con otra persona, o con una sesión
   * anterior), pasa a esta: un teléfono es de una sola persona a la vez.
   * La sesión de un negocio no registra nada: la app no es de los negocios.
   */
  async registrar(refreshToken: string, datos: DatosDelTelefono): Promise<{ ok: true }> {
    if (!TOKEN_DE_EXPO.test(datos.token)) throw new BadRequestException('El token de notificaciones no es válido');
    const sesion = await this.sesionDelEquipo(refreshToken);
    if (!sesion) throw new UnauthorizedException('La sesión venció');
    const fila = {
      plataforma: datos.plataforma,
      versionApp: datos.version?.slice(0, 32) ?? null,
      platformAdminId: sesion.adminId,
      refreshTokenId: sesion.id,
    };
    await this.prisma.dispositivoEquipo.upsert({
      where: { token: datos.token },
      create: { token: datos.token, ...fila },
      update: fila,
    });
    return { ok: true };
  }

  /** "Probar en este teléfono": un aviso solo para este teléfono, con lo mismo que los de verdad. */
  async probar(refreshToken: string, token: string): Promise<{ enviado: boolean; motivo?: 'sin-registrar' | 'no-llego' }> {
    const sesion = await this.sesionDelEquipo(refreshToken);
    if (!sesion) throw new UnauthorizedException('La sesión venció');
    const dispositivo = await this.prisma.dispositivoEquipo.findFirst({
      where: { token, platformAdminId: sesion.adminId },
      select: { id: true, token: true, plataforma: true },
    });
    if (!dispositivo) return { enviado: false, motivo: 'sin-registrar' };
    const [ticket] = await this.expo.enviar([
      armarMensajeAlEquipo(dispositivo, {
        evento: 'prueba',
        titulo: 'Notificaciones activadas',
        cuerpo: 'Este teléfono ya recibe los avisos de Órbita.',
      }),
    ]);
    await this.anotar([dispositivo], [ticket ?? null]);
    return ticket?.status === 'ok' ? { enviado: true } : { enviado: false, motivo: 'no-llego' };
  }

  // ── Qué recibe cada persona ───────────────────────────────────────────────

  /** Los tipos de aviso que le corresponden a su rol y si los recibe, y si ve los montos y los mensajes. */
  async misAvisos(adminId: string, rol: string): Promise<MisAvisos> {
    const filas = await this.prisma.avisoEquipoApagado.findMany({ where: { platformAdminId: adminId }, select: { tipo: true } });
    const apagados = new Set(filas.map((f) => f.tipo));
    return {
      tipos: tiposDelRol(rol).map((tipo) => ({ tipo, ...TIPOS_DE_AVISO[tipo], recibe: !apagados.has(tipo) })),
      detalle: !apagados.has(DETALLE),
    };
  }

  /** Prende o apaga un tipo de aviso (o el detalle) para esa persona, en todos sus teléfonos. */
  async elegirAviso(adminId: string, rol: string, tipo: TipoDeAviso | typeof DETALLE, recibe: boolean): Promise<{ tipo: string; recibe: boolean }> {
    if (tipo !== DETALLE && !tiposDelRol(rol).includes(tipo)) throw new BadRequestException('Ese aviso no le corresponde a tu cuenta');
    if (recibe) await this.prisma.avisoEquipoApagado.deleteMany({ where: { platformAdminId: adminId, tipo } });
    else await this.prisma.avisoEquipoApagado.createMany({ data: [{ platformAdminId: adminId, tipo }], skipDuplicates: true });
    return { tipo, recibe };
  }

  /**
   * Los últimos avisos de esa persona, del más nuevo al más viejo. Lo que ya no le corresponde a su rol deja de verse
   * también acá: si a alguien se le cierra una parte del panel (marketing y el WhatsApp de Órbita, 29/12/2026), lo que
   * le había llegado de esa parte no queda a la vista en su historial.
   */
  async recibidos(adminId: string, rol: string): Promise<AvisoRecibido[]> {
    const filas = await this.prisma.avisoEquipoRecibido.findMany({
      where: { platformAdminId: adminId, enviadoEn: { gte: new Date(Date.now() - VIDA_DEL_HISTORIAL_MS) } },
      orderBy: { enviadoEn: 'desc' },
      take: RECIBIDOS_A_LA_VISTA,
      select: { id: true, evento: true, titulo: true, cuerpo: true, ir: true, enviadoEn: true },
    });
    return filas
      .filter((f) => sigueALaVista(rol, f.evento, f.ir))
      .map((f) => ({ ...f, tipo: f.evento in EVENTOS_DEL_EQUIPO ? datosDelEvento(f.evento as EventoDelEquipo).tipo : null }));
  }

  // ── La sesión del teléfono (la llama AuthService) ─────────────────────────

  /** El refresh token rotó: los teléfonos de esa sesión pasan a la nueva. */
  async seguirSesion(anterior: string, nueva: string): Promise<void> {
    try {
      await this.prisma.dispositivoEquipo.updateMany({ where: { refreshTokenId: anterior }, data: { refreshTokenId: nueva } });
    } catch (e) {
      this.logger.warn(`No se pudo pasar los teléfonos del equipo a la sesión nueva: ${describir(e)}`);
    }
  }

  /**
   * Cerró sesión: dejan de recibir los teléfonos de esa sesión y, si la web
   * mandó el token del teléfono (lo hace adentro de la app), ese teléfono
   * aunque haya quedado atado a otra fila de la misma persona.
   */
  async olvidarSesion(sesion: { id: string; adminId: string }, token?: string): Promise<void> {
    try {
      await this.prisma.dispositivoEquipo.deleteMany({
        where: { OR: [{ refreshTokenId: sesion.id }, ...(token ? [{ token, platformAdminId: sesion.adminId }] : [])] },
      });
    } catch (e) {
      this.logger.warn(`No se pudo dar de baja el teléfono del equipo al cerrar sesión: ${describir(e)}`);
    }
  }

  // ── Envío ────────────────────────────────────────────────────────────────

  /**
   * Manda el aviso a los teléfonos del equipo a los que les corresponde, y lo deja en su historial. Nunca tira ni demora
   * más de unos segundos a quien lo dispara.
   *
   * Hay que esperarlo (`await`): en producción la API corre en Cloud Run con --cpu-throttling, y lo que queda pendiente
   * después de responder el pedido que disparó el aviso casi no recibe CPU (apps/api/DEPLOYMENT.md). Suelto con `void`,
   * puede no salir.
   */
  async avisar(aviso: AvisoOComoArmarlo): Promise<void> {
    const envio = this.armarYMandar(aviso).catch((e) => {
      this.logger.warn(`No se pudo avisar al equipo${typeof aviso === 'function' ? '' : ` (${aviso.evento})`}: ${describir(e)}`);
    });
    let reloj: NodeJS.Timeout | undefined;
    const tope = new Promise<void>((listo) => {
      reloj = setTimeout(listo, ESPERA_MAXIMA_MS);
    });
    await Promise.race([envio, tope]);
    clearTimeout(reloj);
  }

  private async armarYMandar(como: AvisoOComoArmarlo): Promise<void> {
    const aviso = typeof como === 'function' ? await como() : como;
    if (!aviso) return;
    const ahora = new Date();
    const personas = await this.aQuienes(aviso, ahora);
    if (personas.length) {
      const paso = await this.toca(aviso, ahora);
      if (paso) {
        const texto = paso.juntaDesde ? { ...aviso, cuerpo: `${paso.veces} ${aviso.agrupa}. ${aviso.cuerpo}` } : aviso;
        await Promise.all([this.alTelefono(personas, texto, paso, ahora), this.alHistorial(personas, texto, paso, ahora)]);
      }
    }
    await this.limpiar(ahora);
  }

  /** Quiénes lo reciben (activos, con el rol, que no hayan apagado ese tipo ni lo hayan hecho), con sus teléfonos de sesiones vivas. */
  private aQuienes(aviso: AvisoAlEquipo, ahora: Date) {
    const { salvo } = aviso;
    const { tipo } = datosDelEvento(aviso.evento);
    // Los del evento, menos quien no ve el canal de esa charla (marketing y el WhatsApp de Órbita).
    const roles = rolesDelAviso(aviso);
    const desde = new Date(ahora.getTime() - GRACIA_DE_ROTACION_MS);
    return this.prisma.platformAdmin.findMany({
      where: { isActive: true, role: { in: [...roles] }, ...(tipo ? { avisosApagados: { none: { tipo } } } : {}), ...(salvo ? { id: { not: salvo } } : {}) },
      select: {
        id: true,
        role: true,
        avisosApagados: { where: { tipo: DETALLE }, select: { tipo: true } },
        dispositivos: {
          where: { refreshToken: { is: { expiresAt: { gt: ahora }, OR: [{ revokedAt: null }, { replacedAt: { gt: desde } }] } } },
          select: { id: true, token: true, plataforma: true, ticketId: true, ticketEn: true },
        },
      },
    });
  }

  /**
   * Si el aviso sale. null: ya salió (`unaVez`) o todavía no pasó la espera de ese asunto (`esperaMs`), y no junta. Lo
   * resuelve la base, no una lectura previa: con dos pedidos a la vez (un webhook que Mercado Pago reintenta, dos
   * mensajes seguidos) suena uno solo.
   */
  private async toca(aviso: AvisoAlEquipo, ahora: Date): Promise<Paso | null> {
    const { asunto, esperaMs, unaVez, agrupa, evento } = aviso;
    const clave = unaVez ?? (asunto !== undefined && esperaMs !== undefined ? `${evento}:${asunto}` : null);
    if (clave === null) return { clave, veces: 1, juntaDesde: null };
    try {
      const { count: primero } = await this.prisma.avisoEquipoEnviado.createMany({ data: [{ asunto: clave, enviadoEn: ahora }], skipDuplicates: true });
      if (primero > 0) return { clave, veces: 1, juntaDesde: null };
      if (unaVez !== undefined) return null;
      const { count: vencido } = await this.prisma.avisoEquipoEnviado.updateMany({
        where: { asunto: clave, enviadoEn: { lte: new Date(ahora.getTime() - (esperaMs ?? 0)) } },
        data: { enviadoEn: ahora, veces: 1 },
      });
      if (vencido > 0) return { clave, veces: 1, juntaDesde: null };
      if (!agrupa) return null;
      const { veces, enviadoEn } = await this.prisma.avisoEquipoEnviado.update({
        where: { asunto: clave },
        data: { veces: { increment: 1 } },
        select: { veces: true, enviadoEn: true },
      });
      return { clave, veces, juntaDesde: enviadoEn };
    } catch (e) {
      this.logger.warn(`No se pudo ver si el aviso "${clave}" ya salió: ${describir(e)}`);
      // Uno repetido molesta y uno perdido es peor, así que sale igual. Menos lo que se revisa cada tanto: vuelve a intentarlo solo.
      return unaVez === undefined ? { clave: null, veces: 1, juntaDesde: null } : null;
    }
  }

  /**
   * Nada en catarata: pasados TOPE_POR_HORA avisos de un tipo en una hora, al teléfono le llega uno que lo dice y los que
   * siguen quedan en el historial.
   */
  private conTope(aviso: AvisoAlEquipo, ahora: Date): AvisoAlEquipo | null {
    const { tipo } = datosDelEvento(aviso.evento);
    if (!tipo) return aviso;
    const hora = this.enLaHora.get(tipo);
    if (!hora || ahora.getTime() - hora.desde >= HORA_MS) {
      this.enLaHora.set(tipo, { desde: ahora.getTime(), van: 1 });
      return aviso;
    }
    hora.van += 1;
    if (hora.van <= TOPE_POR_HORA) return aviso;
    if (hora.van > TOPE_POR_HORA + 1) return null;
    return {
      evento: aviso.evento,
      titulo: `Más avisos: ${TIPOS_DE_AVISO[tipo].nombre}`,
      cuerpo: `Hubo más de ${TOPE_POR_HORA} en una hora. Los siguientes quedan en Notificaciones, en el menú de la app.`,
      asunto: `tope:${tipo}`,
    };
  }

  /**
   * El tope cuenta lo que le llegó al teléfono, no los intentos. Si no, con Expo caído los reintentos lo llenan y el aviso
   * que sigue se da por mandado sin haber salido.
   */
  private devolverAlTope({ evento }: AvisoAlEquipo): void {
    const { tipo } = datosDelEvento(evento);
    const hora = tipo ? this.enLaHora.get(tipo) : undefined;
    if (hora) hora.van -= 1;
  }

  // El pedido a Expo sale antes que nada de lo que se anota después: una vez que
  // salió, el aviso llega aunque los recibos o la limpieza se demoren.
  private async alTelefono(personas: Awaited<ReturnType<typeof this.aQuienes>>, aviso: AvisoAlEquipo, paso: Paso, ahora: Date): Promise<void> {
    const telefonos = personas
      .flatMap((p) => p.dispositivos.map((d) => ({ ...d, rol: p.role as string, oculta: p.avisosApagados.length > 0 })))
      // Actualizar el que ya está se puede solo en el iPhone: en Android sería otro aviso más.
      .filter((d) => !paso.juntaDesde || d.plataforma === 'ios');
    if (telefonos.length === 0) return;
    if (paso.juntaDesde && paso.veces > JUNTAS_DE_A_UNA && paso.veces % 10 !== 0) return;
    const sale = paso.juntaDesde ? aviso : this.conTope(aviso, ahora);
    if (!sale) return;

    const tickets = await this.expo.enviar(telefonos.map((d) => armarMensajeAlEquipo(d, sale, ahora, !!paso.juntaDesde)));
    // Expo no lo tomó para nadie: no cuenta como avisado ni gasta el tope, así el próximo sale.
    if (!paso.juntaDesde && !tickets.some((t) => t?.status === 'ok')) {
      this.devolverAlTope(aviso);
      if (paso.clave !== null) await this.prisma.avisoEquipoEnviado.deleteMany({ where: { asunto: paso.clave, enviadoEn: ahora } });
    }
    await this.anotar(telefonos, tickets);
    // Los recibos de los envíos anteriores (los tickets leídos antes de anotar los nuevos).
    await this.revisarRecibos(telefonos, ahora);
  }

  /** Lo que le salió a cada persona, tenga o no un teléfono. Si no se puede guardar, el aviso sale igual. */
  private async alHistorial(personas: { id: string; role: string }[], aviso: AvisoAlEquipo, paso: Paso, ahora: Date): Promise<void> {
    const { evento } = aviso;
    const asunto = aviso.unaVez ?? aviso.asunto ?? null;
    // Entero: se lee con la app abierta, detrás del bloqueo. Los correos y los teléfonos van tapados igual.
    const texto = textoDelAviso(aviso);
    try {
      if (paso.juntaDesde) {
        await this.prisma.avisoEquipoRecibido.updateMany({
          where: { platformAdminId: { in: personas.map((p) => p.id) }, evento, asunto, enviadoEn: { gte: paso.juntaDesde } },
          data: { ...texto, enviadoEn: ahora },
        });
        return;
      }
      // Si Expo falló, el que se manda una sola vez se vuelve a intentar: queda una fila, la última.
      if (aviso.unaVez !== undefined) await this.prisma.avisoEquipoRecibido.deleteMany({ where: { evento, asunto } });
      await this.prisma.avisoEquipoRecibido.createMany({
        data: personas.map((p) => ({ platformAdminId: p.id, evento, ...texto, ir: rutaDelAviso(aviso, p.role), asunto, enviadoEn: ahora })),
      });
    } catch (e) {
      this.logger.warn(`No se pudo guardar "${evento}" en el historial del equipo: ${describir(e)}`);
    }
  }

  // Los teléfonos de sesiones que ya no existen y los de quien dejó de estar
  // activo, los avisos viejos y las marcas vencidas. Una vez por hora alcanza.
  private async limpiar(ahora: Date): Promise<void> {
    if (ahora.getTime() - this.ultimaLimpieza < HORA_MS) return;
    this.ultimaLimpieza = ahora.getTime();
    const desde = new Date(ahora.getTime() - GRACIA_DE_ROTACION_MS);
    await this.prisma.dispositivoEquipo.deleteMany({
      where: {
        OR: [
          { refreshTokenId: null },
          { admin: { is: { isActive: false } } },
          { refreshToken: { is: { expiresAt: { lte: ahora } } } },
          { refreshToken: { is: { revokedAt: { not: null }, OR: [{ replacedAt: null }, { replacedAt: { lte: desde } }] } } },
        ],
      },
    });
    await this.prisma.avisoEquipoRecibido.deleteMany({ where: { enviadoEn: { lt: new Date(ahora.getTime() - VIDA_DEL_HISTORIAL_MS) } } });
    await this.prisma.avisoEquipoEnviado.deleteMany({ where: { enviadoEn: { lt: new Date(ahora.getTime() - VIDA_DEL_REGISTRO_MS) } } });
  }

  /**
   * El recibo del envío anterior a cada teléfono, si ya pasaron 15 minutos (Expo
   * los guarda 24 horas). Si dice que la app ya no está, el teléfono se borra.
   */
  private async revisarRecibos(dispositivos: { id: string; ticketId: string | null; ticketEn: Date | null }[], ahora: Date): Promise<void> {
    const conRecibo = dispositivos.filter((d) => {
      if (!d.ticketId || !d.ticketEn) return false;
      const pasaron = ahora.getTime() - d.ticketEn.getTime();
      return pasaron >= ESPERA_DEL_RECIBO_MS && pasaron < VIDA_DEL_RECIBO_MS;
    });
    if (!conRecibo.length) return;
    const recibos = await this.expo.recibos(conRecibo.map((d) => d.ticketId as string));
    const idos: string[] = [];
    for (const d of conRecibo) {
      const r = recibos[d.ticketId as string];
      if (r?.status !== 'error') continue;
      if (r.details?.error === 'DeviceNotRegistered') idos.push(d.id);
      else this.logger.warn(`Expo no pudo entregar un aviso al equipo (${r.details?.error ?? 'sin detalle'}): ${r.message ?? ''}`);
    }
    if (idos.length) await this.prisma.dispositivoEquipo.deleteMany({ where: { id: { in: idos } } });
  }

  /** Guarda el ticket de cada envío para mirar su recibo la vez siguiente; borra los que Expo ya rechazó. */
  private async anotar(dispositivos: { id: string }[], tickets: (TicketExpo | null)[]): Promise<void> {
    const ahora = new Date();
    const idos: string[] = [];
    const anotaciones: Prisma.PrismaPromise<unknown>[] = [];
    dispositivos.forEach((d, i) => {
      const t = tickets[i];
      if (t?.status === 'ok') {
        anotaciones.push(this.prisma.dispositivoEquipo.update({ where: { id: d.id }, data: { ticketId: t.id, ticketEn: ahora } }));
      } else if (t?.status === 'error') {
        if (t.details?.error === 'DeviceNotRegistered') idos.push(d.id);
        else this.logger.warn(`Expo rechazó un aviso al equipo (${t.details?.error ?? 'sin detalle'}): ${t.message ?? ''}`);
      }
    });
    if (idos.length) anotaciones.push(this.prisma.dispositivoEquipo.deleteMany({ where: { id: { in: idos } } }));
    if (anotaciones.length) await Promise.all(anotaciones);
  }
}

function describir(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
