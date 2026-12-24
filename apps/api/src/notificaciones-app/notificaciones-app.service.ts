import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { armarMensaje, leCorresponde, TOKEN_DE_EXPO, type AvisoAlCelular } from './avisos';
import { ExpoPush, type TicketExpo } from './expo-push';

// ─── Las notificaciones de la app de celular ────────────────────────────────
//
// Un teléfono con la app de Órbita (apps/mobile) se registra con su token de
// Expo cuando la persona abre el panel adentro de la app: la web le pasa el
// token a esta API junto con su sesión (la cookie de refresh, por el BFF:
// apps/web/src/pages/api/app/dispositivo.ts). Desde ahí, los avisos del negocio
// que van al celular (NotificationsService.dispatch) le llegan como notificación.
//
// El teléfono vale mientras viva esa sesión del panel:
//   - Cuando el refresh token rota, AuthService.refresh() lo pasa a la sesión
//     nueva (seguirSesion).
//   - Al cerrar sesión, AuthService.logout() lo borra (olvidarSesion).
//   - Si la sesión se revoca (Sesiones activas, contraseña nueva, reuso de un
//     token) o vence (60 días sin abrir la app), el teléfono deja de recibir y
//     se borra en el envío siguiente.
// Así un teléfono que alguien dejó o perdió no sigue mostrando pedidos.
//
// Nada de esto tira hacia afuera en un envío: un aviso que no sale no puede
// voltear el pedido o la reserva que lo disparó.

/** Lo mismo que REFRESH_ROTATION_GRACE_MS de AuthService: un token recién rotado sigue vivo un instante. */
const GRACIA_DE_ROTACION_MS = 30_000;
/** Expo recomienda mirar el recibo 15 minutos después de mandar; lo guarda 24 horas. */
const ESPERA_DEL_RECIBO_MS = 15 * 60_000;
const VIDA_DEL_RECIBO_MS = 24 * 60 * 60_000;

export interface DatosDelDispositivo {
  token: string;
  plataforma: 'ios' | 'android';
  version?: string;
}

const hashDe = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class NotificacionesAppService {
  private readonly logger = new Logger(NotificacionesAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly expo: ExpoPush,
  ) {}

  // ── Registro ──────────────────────────────────────────────────────────────

  /** La sesión del panel del refresh token, si está viva. */
  private async sesionDelPanel(refreshToken: string) {
    const fila = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashDe(refreshToken) } });
    if (!fila || fila.revokedAt || fila.expiresAt <= new Date() || fila.userType !== 'MEMBER' || !fila.businessId) return null;
    const miembro = await this.prisma.member.findFirst({
      where: { id: fila.userId, businessId: fila.businessId, status: 'ACTIVE' },
      select: { id: true },
    });
    return miembro ? { id: fila.id, memberId: fila.userId, businessId: fila.businessId } : null;
  }

  /**
   * El teléfono queda recibiendo los avisos del negocio de la sesión. Si ya
   * estaba registrado (con otro negocio, o con una sesión anterior), pasa a esta:
   * un teléfono recibe los de un solo negocio a la vez.
   */
  async registrar(refreshToken: string, datos: DatosDelDispositivo): Promise<{ ok: true }> {
    if (!TOKEN_DE_EXPO.test(datos.token)) throw new BadRequestException('El token de notificaciones no es válido');
    const sesion = await this.sesionDelPanel(refreshToken);
    if (!sesion) throw new UnauthorizedException('La sesión venció');
    const fila = {
      plataforma: datos.plataforma,
      versionApp: datos.version?.slice(0, 32) ?? null,
      businessId: sesion.businessId,
      memberId: sesion.memberId,
      refreshTokenId: sesion.id,
    };
    await this.prisma.dispositivoApp.upsert({
      where: { token: datos.token },
      create: { token: datos.token, ...fila },
      update: fila,
    });
    return { ok: true };
  }

  /** "Probar en este teléfono": un aviso solo para este teléfono, con lo mismo que los de verdad. */
  async probar(refreshToken: string, token: string): Promise<{ enviado: boolean; motivo?: 'sin-registrar' | 'no-llego' }> {
    const sesion = await this.sesionDelPanel(refreshToken);
    if (!sesion) throw new UnauthorizedException('La sesión venció');
    const dispositivo = await this.prisma.dispositivoApp.findFirst({
      where: { token, memberId: sesion.memberId, businessId: sesion.businessId },
      select: { id: true, token: true, business: { select: { subdomain: true } } },
    });
    if (!dispositivo) return { enviado: false, motivo: 'sin-registrar' };
    const aviso: AvisoAlCelular = {
      evento: 'prueba',
      titulo: 'Las notificaciones ya llegan a este teléfono',
      cuerpo: 'Te vamos a avisar acá cuando haya algo para atender.',
      ruta: '/panel',
    };
    const [ticket] = await this.expo.enviar([armarMensaje(dispositivo.token, aviso, dispositivo.business.subdomain)]);
    await this.anotar(sesion.businessId, [dispositivo], [ticket ?? null]);
    return ticket?.status === 'ok' ? { enviado: true } : { enviado: false, motivo: 'no-llego' };
  }

  // ── La sesión del teléfono (la llama AuthService) ─────────────────────────
  //
  // Siempre con el negocio de la sesión: un teléfono se registra con el negocio
  // de su sesión y lo conserva al rotar, así que el filtro no deja nada afuera
  // y ninguna de estas escrituras puede tocar un teléfono de otro negocio.

  /** El refresh token rotó: los teléfonos de esa sesión pasan a la nueva. */
  async seguirSesion(businessId: string, anterior: string, nueva: string): Promise<void> {
    try {
      await this.prisma.dispositivoApp.updateMany({ where: { businessId, refreshTokenId: anterior }, data: { refreshTokenId: nueva } });
    } catch (e) {
      this.logger.warn(`No se pudo pasar los teléfonos a la sesión nueva: ${describir(e)}`);
    }
  }

  /**
   * Cerró sesión: dejan de recibir los teléfonos de esa sesión y, si la web
   * mandó el token del teléfono (lo hace adentro de la app), ese teléfono
   * aunque haya quedado atado a otra fila de la misma persona.
   */
  async olvidarSesion(sesion: { id: string; memberId: string; businessId: string }, token?: string): Promise<void> {
    try {
      await this.prisma.dispositivoApp.deleteMany({
        where: {
          businessId: sesion.businessId,
          OR: [{ refreshTokenId: sesion.id }, ...(token ? [{ token, memberId: sesion.memberId }] : [])],
        },
      });
    } catch (e) {
      this.logger.warn(`No se pudo dar de baja el teléfono al cerrar sesión: ${describir(e)}`);
    }
  }

  // ── Envío ─────────────────────────────────────────────────────────────────

  /** Manda el aviso a los teléfonos del negocio que les corresponde (`solo` o `salvo` esas cuentas). Nunca tira. */
  async enviar(businessId: string, aviso: AvisoAlCelular, cuentas: { solo?: string[]; salvo?: string[] } = {}): Promise<void> {
    try {
      await this.enviarATodos(businessId, aviso, cuentas);
    } catch (e) {
      this.logger.warn(`No se pudo mandar "${aviso.evento}" al celular (negocio ${businessId}): ${describir(e)}`);
    }
  }

  // El envío va primero y con lo mínimo antes (una sola consulta): en
  // producción la API corre en Cloud Run con --cpu-throttling, y lo que queda
  // pendiente después de responder el pedido que disparó el aviso casi no
  // recibe CPU (apps/api/DEPLOYMENT.md). Una vez que el pedido a Expo salió,
  // el aviso llega aunque lo que sigue (anotar, recibos, limpieza) se demore.
  private async enviarATodos(businessId: string, aviso: AvisoAlCelular, { solo, salvo }: { solo?: string[]; salvo?: string[] }): Promise<void> {
    const ahora = new Date();
    const desde = new Date(ahora.getTime() - GRACIA_DE_ROTACION_MS);

    const dispositivos = await this.prisma.dispositivoApp.findMany({
      where: {
        businessId,
        member: { is: { status: 'ACTIVE' } },
        refreshToken: { is: { expiresAt: { gt: ahora }, OR: [{ revokedAt: null }, { replacedAt: { gt: desde } }] } },
      },
      select: {
        id: true, token: true, ticketId: true, ticketEn: true, memberId: true,
        member: { select: { role: { select: { name: true, notificationEvents: true } } } },
        business: { select: { subdomain: true } },
      },
    });
    const destinatarios = dispositivos.filter((d) => leCorresponde(d.member.role, aviso.evento) && (!solo || solo.includes(d.memberId)) && !salvo?.includes(d.memberId));

    if (destinatarios.length) {
      const tickets = await this.expo.enviar(destinatarios.map((d) => armarMensaje(d.token, aviso, d.business.subdomain)));
      await this.anotar(businessId, destinatarios, tickets);
      // Los recibos de los envíos anteriores (los tickets leídos antes de anotar los nuevos).
      await this.revisarRecibos(businessId, destinatarios, ahora);
    }

    // Los de sesiones que ya no existen se van, así la tabla no junta teléfonos muertos.
    await this.prisma.dispositivoApp.deleteMany({
      where: {
        businessId,
        OR: [
          { refreshTokenId: null },
          { refreshToken: { is: { expiresAt: { lte: ahora } } } },
          { refreshToken: { is: { revokedAt: { not: null }, OR: [{ replacedAt: null }, { replacedAt: { lte: desde } }] } } },
        ],
      },
    });
  }

  /**
   * El recibo del envío anterior a cada teléfono, si ya pasaron 15 minutos (Expo
   * los guarda 24 horas). Si dice que la app ya no está, el teléfono se borra.
   */
  private async revisarRecibos(businessId: string, dispositivos: { id: string; ticketId: string | null; ticketEn: Date | null }[], ahora: Date): Promise<void> {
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
      else this.logger.warn(`Expo no pudo entregar un aviso (${r.details?.error ?? 'sin detalle'}): ${r.message ?? ''}`);
    }
    if (idos.length) await this.prisma.dispositivoApp.deleteMany({ where: { businessId, id: { in: idos } } });
  }

  /** Guarda el ticket de cada envío para mirar su recibo la vez siguiente; borra los que Expo ya rechazó. */
  private async anotar(businessId: string, dispositivos: { id: string }[], tickets: (TicketExpo | null)[]): Promise<void> {
    const ahora = new Date();
    const idos: string[] = [];
    const anotaciones: Prisma.PrismaPromise<unknown>[] = [];
    dispositivos.forEach((d, i) => {
      const t = tickets[i];
      if (t?.status === 'ok') {
        anotaciones.push(this.prisma.dispositivoApp.update({ where: { id: d.id, businessId }, data: { ticketId: t.id, ticketEn: ahora } }));
      } else if (t?.status === 'error') {
        if (t.details?.error === 'DeviceNotRegistered') idos.push(d.id);
        else this.logger.warn(`Expo rechazó un aviso (${t.details?.error ?? 'sin detalle'}): ${t.message ?? ''}`);
      }
    });
    if (idos.length) anotaciones.push(this.prisma.dispositivoApp.deleteMany({ where: { businessId, id: { in: idos } } }));
    if (anotaciones.length) await Promise.all(anotaciones);
  }
}

function describir(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
