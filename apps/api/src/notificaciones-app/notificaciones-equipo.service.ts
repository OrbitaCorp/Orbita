import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TOKEN_DE_EXPO } from './avisos';
import { armarMensajeAlEquipo, EVENTOS_DEL_EQUIPO, type AvisoAlEquipo } from './avisos-del-equipo';
import { ExpoPush, type TicketExpo } from './expo-push';

// ─── Las notificaciones de la app del equipo de Órbita ──────────────────────
//
// La app de celular (apps/mobile) es del equipo: muestra el superadmin. El
// teléfono de alguien del equipo se registra con su token de Expo cuando abre
// el superadmin adentro de la app: la web le pasa el token a esta API junto con
// su sesión (la cookie de refresh, por el BFF: apps/web/src/pages/api/app/dispositivo.ts).
// Desde ahí le llegan los avisos de la plataforma (avisos-del-equipo.ts) que
// su rol puede abrir.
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
// voltear la consulta o el alta que lo disparó.

/** Lo mismo que REFRESH_ROTATION_GRACE_MS de AuthService: un token recién rotado sigue vivo un instante. */
const GRACIA_DE_ROTACION_MS = 30_000;
/** Expo recomienda mirar el recibo 15 minutos después de mandar; lo guarda 24 horas. */
const ESPERA_DEL_RECIBO_MS = 15 * 60_000;
const VIDA_DEL_RECIBO_MS = 24 * 60 * 60_000;

export interface DatosDelTelefono {
  token: string;
  plataforma: 'ios' | 'android';
  version?: string;
}

const hashDe = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class NotificacionesEquipoService {
  private readonly logger = new Logger(NotificacionesEquipoService.name);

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
      select: { id: true, token: true },
    });
    if (!dispositivo) return { enviado: false, motivo: 'sin-registrar' };
    const [ticket] = await this.expo.enviar([
      armarMensajeAlEquipo(dispositivo.token, {
        evento: 'prueba',
        titulo: 'Las notificaciones ya llegan a este teléfono',
        cuerpo: 'Te vamos a avisar acá cuando haya algo para mirar en Órbita.',
      }),
    ]);
    await this.anotar([dispositivo], [ticket ?? null]);
    return ticket?.status === 'ok' ? { enviado: true } : { enviado: false, motivo: 'no-llego' };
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

  /** Manda el aviso a los teléfonos del equipo a los que les corresponde. Nunca tira. */
  async avisar(aviso: AvisoAlEquipo): Promise<void> {
    try {
      await this.enviarATodos(aviso);
    } catch (e) {
      this.logger.warn(`No se pudo mandar "${aviso.evento}" al teléfono del equipo: ${describir(e)}`);
    }
  }

  // El envío va primero y con lo mínimo antes (una sola consulta): en
  // producción la API corre en Cloud Run con --cpu-throttling, y lo que queda
  // pendiente después de responder el pedido que disparó el aviso casi no
  // recibe CPU (apps/api/DEPLOYMENT.md). Una vez que el pedido a Expo salió,
  // el aviso llega aunque lo que sigue (anotar, recibos, limpieza) se demore.
  private async enviarATodos(aviso: AvisoAlEquipo): Promise<void> {
    const ahora = new Date();
    const desde = new Date(ahora.getTime() - GRACIA_DE_ROTACION_MS);
    const roles = [...EVENTOS_DEL_EQUIPO[aviso.evento].roles];

    const destinatarios = await this.prisma.dispositivoEquipo.findMany({
      where: {
        admin: { is: { isActive: true, role: { in: roles } } },
        refreshToken: { is: { expiresAt: { gt: ahora }, OR: [{ revokedAt: null }, { replacedAt: { gt: desde } }] } },
      },
      select: { id: true, token: true, ticketId: true, ticketEn: true },
    });

    if (destinatarios.length) {
      const tickets = await this.expo.enviar(destinatarios.map((d) => armarMensajeAlEquipo(d.token, aviso)));
      await this.anotar(destinatarios, tickets);
      // Los recibos de los envíos anteriores (los tickets leídos antes de anotar los nuevos).
      await this.revisarRecibos(destinatarios, ahora);
    }

    // Los de sesiones que ya no existen y los de quien dejó de estar activo se van,
    // así la tabla no junta teléfonos muertos.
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
