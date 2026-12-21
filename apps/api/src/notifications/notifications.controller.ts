import { Controller, Get, Patch, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { AllowWhenPaused } from '../common/decorators/allow-when-paused.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { NotificationsService } from './notifications.service';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto';

// Campana del panel — cualquier miembro del negocio ve las mismas
// notificaciones (no hay preferencia por miembro individual, ver spec).
// @AllowWhenPaused: con la tienda suspendida por falta de pago el panel queda en
// solo lectura, pero marcar avisos como leídos («Limpiar todas») no cambia nada
// de la tienda; sin esto la campana daba 403 y el botón no hacía nada.
@AllowWhenPaused()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  findAll(@CurrentBusiness() ctx: AuthContext, @Query() query: ListNotificationsQueryDto) {
    const member = assertMemberContext(ctx);
    return this.notificationsService.findAll(member.businessId, query);
  }

  // Contador liviano para el polling de la campana (cada 15s) — separado de
  // findAll() a propósito, mismo criterio que unread-count de conversations.
  @Get('unread-count')
  unreadCount(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.notificationsService.unreadCount(member.businessId);
  }

  // ParseUUIDPipe: un id que no es UUID era un error de Prisma (500) en vez
  // de un 400 (auditoría interna 10/09, ítem api.notifications).
  @Patch(':id/read')
  markRead(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const member = assertMemberContext(ctx);
    return this.notificationsService.markRead(member.businessId, id);
  }

  @Patch('read-all')
  markAllRead(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.notificationsService.markAllRead(member.businessId);
  }
}
