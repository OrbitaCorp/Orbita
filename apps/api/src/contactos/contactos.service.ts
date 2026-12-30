import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { fechaArgentina, inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import { ConversionGoogle, leerConversion } from './conversion-google';
import type { RegistrarContactoDto } from './dto/contactos.dto';

const DIAS = 30;
const DIA_MS = 24 * 60 * 60 * 1000;
const MAX_LUGARES = 6;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const esTraslados = (industry: string | null | undefined) => (industry ?? '').toLowerCase() === 'turismo';

/** El día de Argentina de hace `dias`, como lo guarda una columna DATE. */
const dia = (dias: number) => new Date(fechaArgentina(new Date(Date.now() - dias * DIA_MS)));

/**
 * Cuánta gente tocó Llamar o WhatsApp en el sitio de Traslados. Una fila por día, botón, lugar y si vino de un anuncio de
 * Google: es un contador, no guarda nada de la persona. El navegador avisa una vez por visita, botón y lugar.
 */
@Injectable()
export class ContactosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Nunca falla hacia el visitante: contar no puede romper el botón de llamar. */
  async registrar(slug: string, dto: RegistrarContactoDto): Promise<{ ok: boolean }> {
    try {
      const negocio = await this.prisma.business.findUnique({ where: { subdomain: slug }, select: { id: true, industry: true, deletedAt: true } });
      if (!negocio || negocio.deletedAt || !esTraslados(negocio.industry)) return { ok: false };
      const lugar = await this.lugarValido(negocio.id, dto.lugar);
      await this.prisma.$executeRaw`
        INSERT INTO contact_taps_daily (business_id, day, channel, place, from_ads, taps)
        VALUES (${negocio.id}, ${fechaArgentina(new Date())}::date, ${dto.canal}, ${lugar}, ${dto.deAnuncio === true}, 1)
        ON CONFLICT (business_id, day, channel, place, from_ads) DO UPDATE SET taps = contact_taps_daily.taps + 1`;
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  /** Un destino que no es del negocio no se guarda, pero el contacto existió: cuenta para la página de inicio. */
  private async lugarValido(businessId: string, lugar: string): Promise<string> {
    if (lugar === 'blog') return lugar;
    if (!UUID.test(lugar)) return 'inicio';
    return (await this.prisma.product.findFirst({ where: { id: lugar, businessId }, select: { id: true } }))?.id ?? 'inicio';
  }

  // ── Panel ────────────────────────────────────────────────────────────────

  private async exigirTraslados(businessId: string) {
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { industry: true } });
    if (!esTraslados(negocio?.industry)) throw new ForbiddenException('Esto es solo para negocios del rubro Traslados');
  }

  /** Los últimos 30 días, con hoy adentro, y el total de los 30 anteriores para comparar. */
  async resumen(businessId: string) {
    await this.exigirTraslados(businessId);
    const desde = dia(DIAS - 1);
    const [filas, anteriores, visitas] = await Promise.all([
      this.prisma.contactTapDaily.groupBy({ by: ['channel', 'place', 'fromAds'], where: { businessId, day: { gte: desde } }, _sum: { taps: true } }),
      this.prisma.contactTapDaily.aggregate({ where: { businessId, day: { gte: dia(2 * DIAS - 1), lt: desde } }, _sum: { taps: true } }),
      this.prisma.storeVisit.count({ where: { businessId, createdAt: { gte: inicioDeDiaArgentina(fechaArgentina(new Date(Date.now() - (DIAS - 1) * DIA_MS))) } } }),
    ]);

    const sumar = (cuales: (f: (typeof filas)[number]) => boolean) => filas.filter(cuales).reduce((n, f) => n + (f._sum.taps ?? 0), 0);
    const ids = [...new Set(filas.map((f) => f.place))];
    const destinos = await this.prisma.product.findMany({ where: { businessId, id: { in: ids.filter((id) => UUID.test(id)) } }, select: { id: true, name: true } });
    const nombre = (id: string) =>
      id === 'inicio' ? 'Página de inicio' : id === 'blog' ? 'Blog' : destinos.find((d) => d.id === id)?.name ?? 'Un destino que borraste';

    return {
      dias: DIAS,
      total: sumar(() => true),
      totalAnterior: anteriores._sum.taps ?? 0,
      llamadas: sumar((f) => f.channel === 'llamar'),
      whatsapp: sumar((f) => f.channel === 'whatsapp'),
      deAnuncios: sumar((f) => f.fromAds),
      visitas,
      lugares: ids
        .map((id) => ({ id, nombre: nombre(id), contactos: sumar((f) => f.place === id) }))
        .sort((a, b) => b.contactos - a.contactos)
        .slice(0, MAX_LUGARES),
    };
  }

  async conversion(businessId: string): Promise<{ conversion: ConversionGoogle | null }> {
    await this.exigirTraslados(businessId);
    return { conversion: await this.prisma.googleAdsTag.findUnique({ where: { businessId }, select: { conversionId: true, label: true } }) };
  }

  async guardarConversion(businessId: string, codigo: string) {
    await this.exigirTraslados(businessId);
    const conversion = leerConversion(codigo);
    if (!conversion) {
      throw new BadRequestException(
        /AW-\d/i.test(codigo)
          ? 'Ese código es el general de tu cuenta. Falta el de la conversión: el que tiene una barra y más letras, como AW-123456789/AbCdEfGh.'
          : 'No encontramos el código. Copiá entero el fragmento que te da Google Ads: adentro tiene algo como AW-123456789/AbCdEfGh.',
      );
    }
    await this.prisma.googleAdsTag.upsert({ where: { businessId }, create: { businessId, ...conversion }, update: conversion });
    return { conversion };
  }

  async quitarConversion(businessId: string) {
    await this.prisma.googleAdsTag.deleteMany({ where: { businessId } });
    return { conversion: null };
  }
}
