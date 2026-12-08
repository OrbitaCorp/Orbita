import type { Logger } from '@nestjs/common';
import type { ToolRegistryService } from '../tool-registry.service';
import type { FilaPendiente, PendingActionService } from '../pending-action.service';
import type { ToolExecutionContext, ToolResult } from '../tool.interface';
import { ERROR_DESACTUALIZADA, ERROR_INTERNO } from './nota-conversacion';

/**
 * Ejecuta de verdad una acción que Orbi propuso y la persona confirmó, y SIEMPRE la deja resuelta (executed o failed,
 * con result y resolvedAt), también si la tool tira. La usan el panel (POST /orbi/confirm) y WhatsApp (el botón
 * "Confirmar" del dueño): las dos puertas ejecutan exactamente lo mismo.
 *
 * `ctx` lleva los permisos de AHORA, no los de cuando se propuso: entre una cosa y la otra le pueden haber sacado el
 * permiso a la persona. Si la tarjeta ya no describe lo que pasaría (el pedido cambió de estado desde la propuesta), no
 * se ejecuta: la persona aprobó otra cosa.
 */
export async function ejecutarAccionConfirmada(
  deps: { toolRegistry: Pick<ToolRegistryService, 'sigueVigente' | 'execute'>; pendingActions: Pick<PendingActionService, 'resolver'>; logger: Logger },
  accion: FilaPendiente,
  ctx: ToolExecutionContext,
  soloLectura: boolean,
): Promise<ToolResult> {
  // Arranca como fallo interno: si algo falla antes de asignarlo, o dentro del catch, el finally igual tiene qué guardar.
  // Si la fila quedara en executing, el próximo clic recibiría "no sé si se aplicó" para siempre.
  let result: ToolResult = { success: false, error: ERROR_INTERNO, label: accion.tool };
  try {
    const args = (accion.args ?? {}) as Record<string, unknown>;
    if (!(await deps.toolRegistry.sigueVigente(accion.tool, args, ctx, accion.summary))) {
      result = { success: false, error: ERROR_DESACTUALIZADA, label: accion.tool };
    } else {
      // soloLectura: la demo ya la frena DemoGuard antes de llegar acá, pero si esa puerta se rompiera, una acción
      // confirmada desde la demo se escribiría (las tools llaman a los services directo).
      result = await deps.toolRegistry.execute(accion.tool, args, ctx, undefined, { soloLectura });
    }
  } catch (e) {
    // Sin el mensaje: puede traer valores e internos de Prisma.
    deps.logger.warn(`Falló la acción confirmada ${accion.tool}: ${(e as Error)?.name ?? 'error'}`);
    result = { success: false, error: ERROR_INTERNO, label: accion.tool };
  } finally {
    await guardarResultado(deps, accion, result);
  }
  return result;
}

/**
 * Deja la acción en su estado final, con un reintento. Nunca tira: cuando se llega acá la escritura ya ocurrió (o ya
 * falló), y un error le haría creer a la persona que no pasó nada. Si los dos intentos fallan, la fila queda en
 * `executing` y a los 2 minutos un segundo clic recibe "no sé si se aplicó; revisalo en...", que es la verdad; nunca se
 * vuelve a ejecutar sola.
 */
async function guardarResultado(
  deps: { pendingActions: Pick<PendingActionService, 'resolver'>; logger: Logger },
  accion: FilaPendiente,
  result: ToolResult,
): Promise<void> {
  const estado = result.success ? 'executed' : 'failed';
  for (let intento = 1; intento <= 2; intento++) {
    try {
      await deps.pendingActions.resolver(accion.id, accion.businessId, estado, result);
      return;
    } catch (e) {
      // Sin el mensaje: puede traer valores e internos de Prisma.
      if (intento === 2) deps.logger.warn(`No se pudo guardar el resultado de la acción confirmada ${accion.tool}: ${(e as Error)?.name ?? 'error'}`);
    }
  }
}
