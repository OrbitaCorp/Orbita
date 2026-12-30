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
      count: jest.fn().mockResolvedValue(1),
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

    const svc = new TestimonialsService(prisma as never, { emit: jest.fn() } as never);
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

    const svc = new TestimonialsService(prisma as never, { emit: jest.fn() } as never);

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

    const svc = new TestimonialsService(prisma as never, { emit: jest.fn() } as never);
    await expect(svc.updateStatus('biz-otro', 't1', { status: 'APPROVED' })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.testimonial.update).not.toHaveBeenCalled();
  });

  describe('aviso al dueño', () => {
    const dto = { authorName: ' Lucía ', rating: 5, text: 'Nos esperó en el aeropuerto.' };
    const armar = () => {
      const prisma = createPrismaMock();
      prisma.business.findFirst.mockResolvedValue({ id: 'biz-1', name: 'X', isPaused: false });
      prisma.testimonial.create.mockResolvedValue({ id: 't1', status: TestimonialStatus.PENDING, createdAt: new Date() });
      const emit = jest.fn();
      return { prisma, emit, svc: new TestimonialsService(prisma as never, { emit } as never) };
    };

    it('avisa cuando un pasajero deja uno, no cuando lo llena un bot ni cuando lo carga el dueño', async () => {
      const { svc, emit } = armar();
      await svc.createPublicBySlug('x', { ...dto, website: 'spam' } as never);
      await svc.createManual('biz-1', dto as never);
      expect(emit).not.toHaveBeenCalled();
      await svc.createPublicBySlug('x', dto as never);
      expect(emit).toHaveBeenCalledWith('notification.testimonio_nuevo', { businessId: 'biz-1', testimonialId: 't1', autor: 'Lucía', estrellas: 5, texto: 'Nos esperó en el aeropuerto.' });
    });

    it('si alguien llena el formulario a propósito deja de avisar, y si el aviso falla el testimonio queda igual', async () => {
      const { svc, prisma, emit } = armar();
      prisma.testimonial.count.mockResolvedValue(6);
      await svc.createPublicBySlug('x', dto as never);
      expect(emit).not.toHaveBeenCalled();
      prisma.testimonial.count.mockRejectedValue(new Error('base caída'));
      await expect(svc.createPublicBySlug('x', dto as never)).resolves.toMatchObject({ id: 't1' });
    });
  });
});
