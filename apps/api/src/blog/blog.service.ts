import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { GuardarNotaDto, ParteDto } from './dto/blog.dto';

/** Lo que Orbi deja marcado cuando no tiene el dato. Con una marca de estas la nota no se publica. */
export const FALTA_COMPLETAR = /\[\s*completar/i;

const MAX_NOTAS = 200;
const LARGO_DIRECCION = 70;

export function direccionDeNota(titulo: string): string {
  const s = titulo
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length <= LARGO_DIRECCION) return s || 'nota';
  const corte = s.slice(0, LARGO_DIRECCION + 1).lastIndexOf('-');
  return s.slice(0, corte > 0 ? corte : LARGO_DIRECCION);
}

const RESUMEN = { slug: true, title: true, excerpt: true, imageUrl: true, productId: true, publishedAt: true, updatedAt: true } as const;

const limpiar = (partes: ParteDto[]) =>
  partes.map((p) => ({ titulo: p.titulo.trim(), texto: p.texto.trim() })).filter((p) => p.titulo || p.texto);

@Injectable()
export class BlogService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Panel ────────────────────────────────────────────────────────────────

  /** El blog es del sitio de Traslados: una tienda no tiene dónde mostrarlo. */
  async exigirTraslados(businessId: string) {
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { industry: true, name: true } });
    if ((negocio?.industry ?? '').toLowerCase() !== 'turismo') throw new ForbiddenException('El blog es solo para negocios del rubro Traslados');
    return negocio!;
  }

  async listar(businessId: string) {
    await this.exigirTraslados(businessId);
    return this.prisma.blogPost.findMany({ where: { businessId }, orderBy: { updatedAt: 'desc' }, take: MAX_NOTAS });
  }

  async crear(businessId: string, dto: GuardarNotaDto) {
    await this.exigirTraslados(businessId);
    if ((await this.prisma.blogPost.count({ where: { businessId } })) >= MAX_NOTAS) {
      throw new BadRequestException(`Llegaste a ${MAX_NOTAS} notas, el máximo. Para sumar otra, borrá una.`);
    }
    const datos = await this.preparar(businessId, dto);
    return this.conDireccionLibre(businessId, dto.title, null, (slug) =>
      this.prisma.blogPost.create({ data: { ...datos, businessId, slug, publishedAt: dto.status === 'PUBLISHED' ? new Date() : null } }));
  }

  async editar(businessId: string, id: string, dto: GuardarNotaDto) {
    await this.exigirTraslados(businessId);
    const actual = await this.buscar(businessId, id);
    const datos = await this.preparar(businessId, dto);
    const publishedAt = actual.publishedAt ?? (dto.status === 'PUBLISHED' ? new Date() : null);
    // Una vez publicada, la dirección no cambia más: ya está en Google y en los enlaces que se compartieron.
    if (actual.publishedAt) return this.prisma.blogPost.update({ where: { id }, data: datos });
    return this.conDireccionLibre(businessId, dto.title, id, (slug) =>
      this.prisma.blogPost.update({ where: { id }, data: { ...datos, slug, publishedAt } }));
  }

  async borrar(businessId: string, id: string) {
    await this.buscar(businessId, id);
    await this.prisma.blogPost.delete({ where: { id } });
    return { deleted: true };
  }

  private async buscar(businessId: string, id: string) {
    const nota = await this.prisma.blogPost.findFirst({ where: { id, businessId }, select: { id: true, publishedAt: true } });
    if (!nota) throw new NotFoundException('No encontramos esa nota');
    return nota;
  }

  private async preparar(businessId: string, dto: GuardarNotaDto) {
    const partes = limpiar(dto.sections);
    const title = dto.title.trim();
    const excerpt = dto.excerpt.trim();
    if (title.length < 3) throw new BadRequestException('Escribí el título de la nota');
    if (dto.status === 'PUBLISHED') {
      if (!partes.some((p) => p.texto)) throw new BadRequestException('Escribí el texto antes de publicar la nota');
      if (FALTA_COMPLETAR.test([title, excerpt, ...partes.flatMap((p) => [p.titulo, p.texto])].join('\n'))) {
        throw new BadRequestException('Todavía hay datos por completar. Buscá lo que dice [COMPLETAR], escribí el dato o borralo.');
      }
    }
    if (dto.productId) {
      const destino = await this.prisma.product.findFirst({ where: { id: dto.productId, businessId, deletedAt: null }, select: { id: true } });
      if (!destino) throw new BadRequestException('Ese destino ya no existe. Elegí otro o dejalo sin destino.');
    }
    return { title, excerpt, sections: partes, imageUrl: dto.imageUrl, productId: dto.productId, status: dto.status };
  }

  /** Dos notas con el mismo título: la segunda suma un número. El índice único decide si llegan a la vez. */
  private async conDireccionLibre<T>(businessId: string, titulo: string, propia: string | null, guardar: (slug: string) => Promise<T>): Promise<T> {
    const base = direccionDeNota(titulo);
    const usadas = new Set(
      (await this.prisma.blogPost.findMany({
        where: { businessId, slug: { startsWith: base }, ...(propia ? { id: { not: propia } } : {}) },
        select: { slug: true },
      })).map((n) => n.slug),
    );
    for (let n = 1; ; n++) {
      const slug = n === 1 ? base : `${base}-${n}`;
      if (usadas.has(slug)) continue;
      try {
        return await guardar(slug);
      } catch (e) {
        const repetida = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!repetida || n > MAX_NOTAS + 5) throw e;
      }
    }
  }

  // ── Sitio público ────────────────────────────────────────────────────────

  private async negocioPublico(slug: string): Promise<string | null> {
    const negocio = await this.prisma.business.findFirst({
      where: { subdomain: slug.toLowerCase(), isActive: true, isPaused: false, deletedAt: null },
      select: { id: true, industry: true },
    });
    return negocio && (negocio.industry ?? '').toLowerCase() === 'turismo' ? negocio.id : null;
  }

  async listarPublicas(slug: string) {
    const businessId = await this.negocioPublico(slug);
    if (!businessId) return { items: [] };
    const items = await this.prisma.blogPost.findMany({
      where: { businessId, status: 'PUBLISHED' }, orderBy: { publishedAt: 'desc' }, take: MAX_NOTAS, select: RESUMEN,
    });
    return { items };
  }

  async verPublica(slug: string, direccion: string) {
    const businessId = await this.negocioPublico(slug);
    const nota = businessId
      ? await this.prisma.blogPost.findFirst({ where: { businessId, slug: direccion, status: 'PUBLISHED' }, select: { ...RESUMEN, sections: true } })
      : null;
    if (!nota) throw new NotFoundException('No encontramos esa nota');
    return nota;
  }
}
