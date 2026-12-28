import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, catchError, concatMap } from 'rxjs';
import { describeError } from '../../common/utils/describe-error.util';
import type { AuthContext } from '../../common/types/auth-context.type';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificacionesEquipoService } from '../notificaciones-equipo.service';
import { avisoDeIngreso, dispositivoDe, type Dispositivo } from './ingresos';

/** Los primeros días se anotan los dispositivos de siempre, sin avisar: si no, saldría uno por cada computadora del equipo. */
export const DIAS_PARA_CONOCERLOS = 7;
const DIA_MS = 24 * 60 * 60_000;
/** Desde cuándo se miran (tabla avisos_equipo_estado). */
export const CLAVE_DESDE = 'dispositivos:desde';

interface Pedido {
  user?: AuthContext;
  headers: Record<string, string | undefined>;
}

/**
 * 27. Mira desde dónde usa el superadmin cada persona del equipo y avisa la primera vez que aparece un dispositivo.
 *
 * Va acá y no en el inicio de sesión porque al iniciar sesión el pedido lo hace el servidor de la web (el BFF) y no se
 * sabe desde qué navegador; lo primero que carga el superadmin sí sale del navegador.
 *
 * Corre en cada pedido de la API, así que:
 *   - Todo lo que no es del equipo (las tiendas, los paneles de los negocios, los webhooks) sigue de largo en la primera
 *     línea. Lo del equipo va a la base una vez por dispositivo, y después se acuerda en memoria.
 *   - Nunca traba ni rompe un ingreso. El pedido corre igual y a la vez: lo único que hace esto es esperar el aviso antes
 *     de contestar, porque lo que queda para después casi no recibe CPU (DEPLOYMENT.md), y no más de tres segundos. Si
 *     algo falla, queda en el log.
 *   - Del pedido lee solo de quién es la sesión y el User-Agent, y de ese guarda «Chrome en Windows»: ni la IP, ni la
 *     dirección que se pidió, ni lo que se mandó.
 */
@Injectable()
export class IngresosInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IngresosInterceptor.name);
  /** Los que ya se miraron en esta instancia. Son unos pocos: las personas del equipo por sus dispositivos. */
  private readonly vistos = new Set<string>();
  /** Lo más que un pedido espera al aviso. Pasa una vez por dispositivo: con uno ya visto no se espera nada. */
  esperaMaximaMs = 3_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly equipo: NotificacionesEquipoService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const mirando = this.mirar(context);
    if (!mirando) return next.handle();
    return next.handle().pipe(
      concatMap(async (respuesta: unknown) => {
        await mirando;
        return respuesta;
      }),
      catchError(async (error: unknown) => {
        await mirando;
        throw error;
      }),
    );
  }

  /** null si no hay nada que mirar, que es casi siempre. La promesa nunca falla. */
  private mirar(context: ExecutionContext): Promise<void> | null {
    try {
      const { user, headers } = context.switchToHttp().getRequest<Pedido>();
      // La cuenta de demostración la usan quienes revisan la app en las tiendas, cada vez desde otro teléfono.
      if (user?.type !== 'platform_admin' || user.adminRole === 'REVISOR') return null;
      const dispositivo = dispositivoDe(headers['user-agent']);
      if (!dispositivo) return null;
      const visto = `${user.adminId}:${dispositivo.clave}`;
      if (this.vistos.has(visto)) return null;
      // Antes de ir a la base y aunque falle: con la base caída no se la consulta en cada pedido.
      this.vistos.add(visto);
      const anotado = this.anotar(user.adminId, dispositivo).catch((e: unknown) => this.logger.warn(`No se pudo ver si el dispositivo es nuevo: ${describeError(e)}`));
      return hastaElTope(anotado, this.esperaMaximaMs);
    } catch (e) {
      this.logger.warn(`No se pudo mirar desde dónde entró: ${describeError(e)}`);
      return null;
    }
  }

  private async anotar(adminId: string, dispositivo: Dispositivo, ahora = new Date()): Promise<void> {
    const estado = this.prisma.avisoEquipoEstado;
    // Lo resuelve la base: el superadmin hace varios pedidos juntos al abrirse, y uno solo es el primero.
    const { count: esNuevo } = await estado.createMany({
      data: [{ clave: `dispositivo:${adminId}:${dispositivo.clave}`, valor: { nombre: dispositivo.nombre, desde: ahora.toISOString() } }],
      skipDuplicates: true,
    });
    if (!esNuevo) return;
    await estado.createMany({ data: [{ clave: CLAVE_DESDE, valor: { desde: ahora.toISOString() } }], skipDuplicates: true });
    const desde = ((await estado.findUnique({ where: { clave: CLAVE_DESDE } }))?.valor as { desde?: string } | undefined)?.desde;
    if (!desde || ahora.getTime() - new Date(desde).getTime() < DIAS_PARA_CONOCERLOS * DIA_MS) return;
    await this.equipo.avisar(async () => {
      const admin = await this.prisma.platformAdmin.findUnique({ where: { id: adminId }, select: { id: true, name: true } });
      return admin && avisoDeIngreso(admin, dispositivo);
    });
  }
}

function hastaElTope(tarea: Promise<void>, ms: number): Promise<void> {
  let reloj: NodeJS.Timeout | undefined;
  const tope = new Promise<void>((listo) => {
    reloj = setTimeout(listo, ms);
  });
  return Promise.race([tarea, tope]).finally(() => clearTimeout(reloj));
}
