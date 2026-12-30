import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TestimonialStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePublicTestimonialDto } from './dto/create-public-testimonial.dto';
import { CreateManualTestimonialDto } from './dto/create-manual-testimonial.dto';
import { UpdateTestimonialStatusDto } from './dto/update-testimonial-status.dto';

export interface PublicTestimonialItem {
  id: string;
  authorName: string;
  authorOrigin: string | null;
  serviceName: string | null;
  rating: number;
  text: string;
  createdAt: Date;
}

/** Con más que esto en una hora ya no se avisa uno por uno: es alguien llenando el formulario a propósito. */
const AVISOS_POR_HORA = 5;

@Injectable()
export class TestimonialsService {
  constructor(private readonly prisma: PrismaService, private readonly eventos: EventEmitter2) {}

  private async resolveActiveBusinessBySlug(slug: string) {
    const business = await this.prisma.business.findFirst({
      where: { subdomain: slug.toLowerCase(), isActive: true, deletedAt: null },
      select: { id: true, name: true, isPaused: true },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    return business;
  }

  /** Testimonios públicos aprobados de un negocio + promedio y total. */
  async listPublicBySlug(slug: string) {
    const business = await this.resolveActiveBusinessBySlug(slug);
    const items = await this.prisma.testimonial.findMany({
      where: { businessId: business.id, status: TestimonialStatus.APPROVED },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: {
        id: true,
        authorName: true,
        authorOrigin: true,
        serviceName: true,
        rating: true,
        text: true,
        createdAt: true,
      },
    });
    const total = items.length;
    const avgRating = total > 0
      ? Math.round((items.reduce((acc, it) => acc + it.rating, 0) / total) * 10) / 10
      : 0;
    return { items, total, avgRating };
  }

  /** Envío público desde la web o `/opinar` (siempre entra como PENDING). */
  async createPublicBySlug(slug: string, dto: CreatePublicTestimonialDto) {
    const business = await this.resolveActiveBusinessBySlug(slug);
    if (business.isPaused) {
      throw new BadRequestException('Este sitio se encuentra pausado temporalmente');
    }

    // Honeypot anti-spam: si un bot llena `website`, respondemos OK sin guardar.
    if (dto.website && dto.website.trim().length > 0) {
      return {
        id: 'ignored',
        status: TestimonialStatus.PENDING,
        message: 'Gracias por tu testimonio. Quedó pendiente de publicación.',
      };
    }

    const authorName = dto.authorName.trim();
    const text = dto.text.trim();
    if (authorName.length < 2 || text.length < 10) {
      throw new BadRequestException('Completá tu nombre y contanos un poco más de tu experiencia');
    }

    const created = await this.prisma.testimonial.create({
      data: {
        businessId: business.id,
        authorName,
        authorOrigin: dto.authorOrigin?.trim() || null,
        serviceName: dto.serviceName?.trim() || null,
        rating: dto.rating,
        text,
        status: TestimonialStatus.PENDING,
      },
      select: { id: true, status: true, createdAt: true },
    });
    await this.avisarAlDueno(business.id, created.id, { autor: authorName, estrellas: dto.rating, texto: text });

    return {
      ...created,
      message: '¡Gracias por compartir tu experiencia! El dueño lo revisará para publicarlo en la página.',
    };
  }

  /** El testimonio ya quedó guardado: si el aviso falla, al pasajero no le importa. */
  private async avisarAlDueno(businessId: string, testimonialId: string, datos: { autor: string; estrellas: number; texto: string }) {
    try {
      const recientes = await this.prisma.testimonial.count({
        where: { businessId, status: TestimonialStatus.PENDING, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
      });
      if (recientes <= AVISOS_POR_HORA) this.eventos.emit('notification.testimonio_nuevo', { businessId, testimonialId, ...datos });
    } catch {
      // Queda en Testimonios → Pendientes igual.
    }
  }

  /** Lista del panel (todos los estados) + conteos por estado. */
  async listForPanel(businessId: string, status?: string) {
    const validStatus =
      status === 'PENDING' || status === 'APPROVED' || status === 'HIDDEN'
        ? (status as TestimonialStatus)
        : undefined;

    const [items, countsRaw] = await Promise.all([
      this.prisma.testimonial.findMany({
        where: { businessId, ...(validStatus ? { status: validStatus } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.testimonial.groupBy({
        by: ['status'],
        where: { businessId },
        _count: { _all: true },
      }),
    ]);

    const counts = { PENDING: 0, APPROVED: 0, HIDDEN: 0 };
    for (const row of countsRaw) {
      counts[row.status] = row._count._all;
    }

    return { items, counts };
  }

  /** Carga manual desde el panel (por defecto APPROVED). */
  async createManual(businessId: string, dto: CreateManualTestimonialDto) {
    return this.prisma.testimonial.create({
      data: {
        businessId,
        authorName: dto.authorName.trim(),
        authorOrigin: dto.authorOrigin?.trim() || null,
        serviceName: dto.serviceName?.trim() || null,
        rating: dto.rating,
        text: dto.text.trim(),
        status: (dto.status as TestimonialStatus) ?? TestimonialStatus.APPROVED,
      },
    });
  }

  /** Cambiar estado (PENDING / APPROVED / HIDDEN) verificando aislamiento multi-tenant. */
  async updateStatus(businessId: string, id: string, dto: UpdateTestimonialStatusDto) {
    const existing = await this.prisma.testimonial.findFirst({
      where: { id, businessId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Testimonio no encontrado');

    return this.prisma.testimonial.update({
      where: { id },
      data: { status: dto.status as TestimonialStatus },
    });
  }

  /** Eliminar un testimonio (verificando businessId). */
  async remove(businessId: string, id: string) {
    const existing = await this.prisma.testimonial.findFirst({
      where: { id, businessId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Testimonio no encontrado');

    await this.prisma.testimonial.delete({ where: { id } });
    return { deleted: true };
  }
}
