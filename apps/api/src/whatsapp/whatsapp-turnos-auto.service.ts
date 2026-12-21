import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappService, type EstadoPlantilla } from './whatsapp.service';
import { numeroWhatsApp } from './plantillas';
import {
  AUTOMATICOS, ESTADO_DE, componentesDeTurno, convertir, cuandoRelativo, leerAutomaticos, plantillaDeTurno,
  type Automatico, type Automaticos, type EnMeta, type Variable,
} from './mensajes-turnos';

// Los mensajes de después del turno ("Gracias por venir", "No vino", "Turno
// cancelado") que salen solos por el WhatsApp Business del negocio. Qué es y
// por qué así: mensajes-turnos.ts. El disparo de cada 5 minutos
// (internal-cron → WhatsappRecordatoriosService.avisarCambiosDeTurno) mira los
// turnos que cambiaron de estado y manda el de cada uno, una sola vez.

/** Lo que ve el panel de cada mensaje. */
export interface EstadoMensajeAuto {
  activo: boolean;
  /** El texto que está en Meta (el último mandado a revisión), o null si nunca se mandó. */
  texto: string | null;
  plantilla: EstadoPlantilla | null;
  /** Mientras Meta revisa el actual, el anterior aprobado (que es el que sale). */
  anterior: { texto: string } | null;
}

/** Hasta cuánto después del cambio de estado se avisa (uno de la noche sale a la mañana; uno de hace días, no). */
const VENTANA_HORAS = 14;
const MAX_POR_CORRIDA = 40;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

@Injectable()
export class WhatsappTurnosAutoService {
  private readonly logger = new Logger(WhatsappTurnosAutoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
  ) {}

  private async config(businessId: string) {
    return this.prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } }, select: { id: true, datos: true } });
  }

  /** Guarda lo de los mensajes automáticos sin tocar lo demás de `datos` (lo del panel). */
  private async guardar(businessId: string, w: Automaticos): Promise<void> {
    const c = await this.config(businessId);
    if (!c) throw new BadRequestException('Turnos todavía no está configurado.');
    const datos = obj(c.datos) ?? {};
    const turnos = obj(datos.turnos) ?? {};
    await this.prisma.reservaConfig.update({ where: { id: c.id }, data: { datos: { ...datos, turnos: { ...turnos, whatsappAuto: w } } as unknown as Prisma.InputJsonValue } });
  }

  /** Cómo va cada mensaje (null si no hay WhatsApp conectado: sin él no sale nada solo). */
  async estado(businessId: string): Promise<Record<Automatico, EstadoMensajeAuto> | null> {
    const conexion = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { status: true } });
    if (conexion?.status !== 'ACTIVE') return null;
    const w = leerAutomaticos((await this.config(businessId))?.datos);
    const out = {} as Record<Automatico, EstadoMensajeAuto>;
    for (const id of AUTOMATICOS) {
      const m = w[id];
      const plantilla = m.actual ? await this.whatsapp.estadoPlantilla(businessId, m.actual.nombre) : null;
      const anteriorVale = m.anterior && plantilla?.estado !== 'APPROVED' && (await this.whatsapp.estadoPlantilla(businessId, m.anterior.nombre))?.estado === 'APPROVED';
      out[id] = { activo: m.activo, texto: m.actual?.texto ?? null, plantilla, anterior: anteriorVale ? { texto: m.anterior!.texto } : null };
    }
    return out;
  }

  /**
   * Manda a Meta el texto del dueño como plantilla nueva. Si la que había estaba aprobada, queda como "anterior" y
   * sigue saliendo hasta que Meta apruebe esta. Un texto que ya estaba en Meta no se vuelve a mandar.
   */
  async enviarARevision(businessId: string, id: Automatico, texto: string): Promise<EstadoMensajeAuto> {
    let c;
    try { c = convertir(texto); } catch (e) { throw new BadRequestException(e instanceof Error ? e.message : 'El mensaje no sirve.'); }
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true } });
    if (!negocio) throw new BadRequestException('Negocio no encontrado');
    const definicion = plantillaDeTurno(id, c, { nombre: negocio.name, subdominio: negocio.subdomain });
    const plantilla = await this.whatsapp.asegurarPlantilla(businessId, definicion);

    const w = leerAutomaticos((await this.config(businessId))?.datos);
    const m = w[id];
    const nueva: EnMeta = { nombre: definicion.name, texto: texto.trim(), variables: c.variables };
    if (m.actual?.nombre !== nueva.nombre) {
      const actualAprobada = m.actual && (await this.whatsapp.estadoPlantilla(businessId, m.actual.nombre))?.estado === 'APPROVED';
      w[id] = { ...m, anterior: actualAprobada ? m.actual : m.anterior, actual: nueva };
      await this.guardar(businessId, w);
    }
    return (await this.estado(businessId))?.[id] ?? { activo: m.activo, texto: nueva.texto, plantilla, anterior: null };
  }

  /** Prende o apaga que un mensaje salga solo. Para prenderlo tiene que haberse mandado a revisión alguna vez. */
  async activar(businessId: string, id: Automatico, activo: boolean): Promise<EstadoMensajeAuto> {
    const w = leerAutomaticos((await this.config(businessId))?.datos);
    if (activo && !w[id].actual) throw new BadRequestException('Primero mandá el mensaje a revisión de Meta.');
    w[id] = { ...w[id], activo };
    await this.guardar(businessId, w);
    return (await this.estado(businessId))![id];
  }

  /** La plantilla que sale hoy: la actual si Meta la aprobó, si no la anterior aprobada. */
  private async queSale(businessId: string, m: Automaticos[Automatico]): Promise<EnMeta | null> {
    for (const p of [m.actual, m.anterior]) {
      if (p && (await this.whatsapp.estadoPlantilla(businessId, p.nombre))?.estado === 'APPROVED') return p;
    }
    return null;
  }

  /**
   * Manda los mensajes de los turnos que cambiaron de estado en las últimas horas, una vez por turno y estado (queda
   * anotado en `Reserva.datos.whatsappAuto`). Solo de 9 a 21 de Argentina; lo de la noche sale a la mañana.
   */
  async avisarCambios(ahora = new Date()): Promise<{ enviados: number; fallidos: number }> {
    const cuenta = { enviados: 0, fallidos: 0 };
    const hora = (ahora.getUTCHours() + 21) % 24;
    if (hora < 9 || hora >= 21) return cuenta;
    const configs = await this.prisma.reservaConfig.findMany({ where: { modulo: 'TURNOS', activo: true }, select: { businessId: true, datos: true } });
    for (const c of configs) {
      const w = leerAutomaticos(c.datos);
      const prendidos = AUTOMATICOS.filter((id) => w[id].activo && w[id].actual);
      if (!prendidos.length) continue;
      const conexion = await this.prisma.whatsappConnection.findUnique({ where: { businessId: c.businessId }, select: { status: true } });
      if (conexion?.status !== 'ACTIVE') continue;
      const negocio = await this.prisma.business.findUnique({ where: { id: c.businessId }, select: { name: true, subdomain: true } });
      if (!negocio) continue;
      for (const id of prendidos) {
        const plantilla = await this.queSale(c.businessId, w[id]);
        if (!plantilla) continue;
        const cambios = await this.prisma.reservaHistorial.findMany({
          where: { businessId: c.businessId, a: ESTADO_DE[id], createdAt: { gte: new Date(ahora.getTime() - VENTANA_HORAS * 3_600_000) }, reserva: { modulo: 'TURNOS', estado: ESTADO_DE[id] } },
          select: { reserva: { select: { id: true, clienteNombre: true, clienteTelefono: true, servicio: true, inicio: true, datos: true } } },
          take: MAX_POR_CORRIDA,
        });
        for (const { reserva: r } of cambios) {
          const datos = obj(r.datos) ?? {};
          const hechos = obj(datos.whatsappAuto) ?? {};
          if (hechos[id]) continue;
          const numero = numeroWhatsApp(r.clienteTelefono);
          let ok = false;
          if (numero) {
            const valores: Record<Variable, string> = {
              nombre: r.clienteNombre.split(' ')[0] || r.clienteNombre,
              servicio: (typeof obj(r.servicio)?.nombre === 'string' ? (obj(r.servicio)!.nombre as string) : 'tu turno').toLowerCase(),
              cuando: cuandoRelativo(r.inicio, ahora),
              negocio: negocio.name,
              link: `https://${negocio.subdomain}.orbita.site/reserva`,
            };
            try {
              await this.whatsapp.enviarPlantilla(c.businessId, numero, plantilla.nombre, componentesDeTurno(plantilla.variables, valores));
              ok = true;
            } catch (e) {
              this.logger.warn(`Mensaje "${id}" de la reserva ${r.id}: no salió — ${describeError(e)}`);
            }
          }
          // Se anota aunque no salga (sin teléfono que sirva, o Meta lo rechazó): no se reintenta cada 5 minutos.
          await this.prisma.reserva.update({
            where: { id: r.id },
            data: { datos: { ...datos, whatsappAuto: { ...hechos, [id]: { en: ahora.toISOString(), ok } } } as Prisma.InputJsonValue },
          });
          if (ok) cuenta.enviados++; else cuenta.fallidos++;
        }
      }
    }
    if (cuenta.enviados || cuenta.fallidos) this.logger.log(`Mensajes de turnos por WhatsApp: ${JSON.stringify(cuenta)}`);
    return cuenta;
  }
}
