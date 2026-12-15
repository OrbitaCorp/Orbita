import { NotFoundException } from '@nestjs/common';
import { TestimonialStatus } from '@prisma/client';
import { TestimonialsService } from '../../src/testimonials/testimonials.service';

function createPrismaMock() {
  return {
    business: {
      findFirst: jest.fn(),
    },
    testimonial: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      groupBy: jest.fn(),
    },
  };
}

describe('TestimonialsService', () => {
  it('devuelve solo testimonios APPROVED con promedio y total', async () => {
    const prisma = createPrismaMock();
    prisma.business.findFirst.mockResolvedValue({ id: 'biz-1', name: 'Destino Iguazú', isPaused: false });
    prisma.testimonial.findMany.mockResolvedValue([
      { id: 't1', authorName: 'Laura', authorOrigin: 'CABA', serviceName: 'Cataratas', rating: 5, text: 'Excelente trato', createdAt: new Date() },
      { id: 't2', authorName: 'Pedro', authorOrigin: 'Córdoba', serviceName: 'Aeropuerto', rating: 4, text: 'Muy puntual', createdAt: new Date() },
    ]);

    const svc = new TestimonialsService(prisma as never);
    const res = await svc.listPublicBySlug('destino-iguazu');

    expect(res.total).toBe(2);
    expect(res.avgRating).toBe(4.5);
    expect(prisma.testimonial.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { businessId: 'biz-1', status: TestimonialStatus.APPROVED },
      }),
    );
  });

  it('crea testimonio público en PENDING e ignora bots por honeypot', async () => {
    const prisma = createPrismaMock();
    prisma.business.findFirst.mockResolvedValue({ id: 'biz-1', name: 'Destino Iguazú', isPaused: false });
    prisma.testimonial.create.mockResolvedValue({ id: 't-new', status: TestimonialStatus.PENDING, createdAt: new Date() });

    const svc = new TestimonialsService(prisma as never);

    // Bot llena el honeypot `website`: no escribe en base.
    const botRes = await svc.createPublicBySlug('destino-iguazu', {
      authorName: 'Spammer',
      rating: 5,
      text: 'Compre barato en mi sitio web',
      website: 'https://spam.example',
    });
    expect(botRes.id).toBe('ignored');
    expect(prisma.testimonial.create).not.toHaveBeenCalled();

    // Pasajero real: crea en PENDING.
    const okRes = await svc.createPublicBySlug('destino-iguazu', {
      authorName: 'Martín',
      authorOrigin: 'Rosario',
      serviceName: 'Cataratas Brasil',
      rating: 5,
      text: 'Súper puntual y nos esperó sin apuro todo el día.',
    });
    expect(okRes.status).toBe(TestimonialStatus.PENDING);
    expect(prisma.testimonial.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: 'biz-1',
          status: TestimonialStatus.PENDING,
        }),
      }),
    );
  });

  it('respeta aislamiento multi-tenant al moderar estado', async () => {
    const prisma = createPrismaMock();
    prisma.testimonial.findFirst.mockResolvedValue(null);

    const svc = new TestimonialsService(prisma as never);
    await expect(svc.updateStatus('biz-otro', 't1', { status: 'APPROVED' })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.testimonial.update).not.toHaveBeenCalled();
  });
});
