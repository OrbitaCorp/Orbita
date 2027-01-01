import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { ENTRADA_IMAGEN } from '../common/utils/subida-imagen';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseService } from '../supabase/supabase.service';
import type { MiembroPos } from './dominio/sucursal';

const CAJON = 'product-images';

/** La foto de un producto del mostrador: una sola, la principal. Es la misma tabla y el mismo lugar que usa Tienda. */
@Injectable()
export class PosFotosService {
  private readonly logger = new Logger(PosFotosService.name);
  constructor(private readonly prisma: PrismaService, private readonly supabase: SupabaseService) {}

  async poner(m: MiembroPos, varianteId: string, archivo: Buffer): Promise<{ foto: string }> {
    const productId = await this.producto(m.businessId, varianteId);
    let webp: Buffer;
    try {
      // rotate(): las del celular vienen acostadas y con la vuelta anotada aparte.
      webp = await sharp(archivo, ENTRADA_IMAGEN).rotate().resize(800, 800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    } catch {
      throw new BadRequestException('Ese archivo no es una foto que podamos abrir. Probá con otra.');
    }
    const cajon = this.supabase.adminClient.storage.from(CAJON);
    const ruta = `${m.businessId}/${productId}/${randomUUID()}.webp`;
    const { error } = await cajon.upload(ruta, webp, { contentType: 'image/webp', upsert: false });
    if (error) {
      this.logger.error(`No se pudo subir la foto de ${productId}: ${error.message}`);
      throw new ServiceUnavailableException('No pudimos guardar la foto. Probá de nuevo en un rato.');
    }
    const url = cajon.getPublicUrl(ruta).data.publicUrl;
    const viejas = await this.principales(productId);
    await this.prisma.$transaction([
      this.prisma.productImage.deleteMany({ where: { productId, id: { in: viejas.map((v) => v.id) } } }),
      this.prisma.productImage.create({ data: { productId, url, position: 0, isPrimary: true } }),
    ]);
    await this.borrarArchivos(m.businessId, viejas);
    return { foto: url };
  }

  async quitar(m: MiembroPos, varianteId: string): Promise<{ foto: null }> {
    const productId = await this.producto(m.businessId, varianteId);
    const viejas = await this.principales(productId);
    await this.prisma.productImage.deleteMany({ where: { productId, id: { in: viejas.map((v) => v.id) } } });
    await this.borrarArchivos(m.businessId, viejas);
    return { foto: null };
  }

  private async producto(businessId: string, varianteId: string): Promise<string> {
    const v = await this.prisma.productVariant.findFirst({ where: { id: varianteId, deletedAt: null, product: { businessId, deletedAt: null } }, select: { productId: true } });
    if (!v) throw new NotFoundException('No encontramos ese producto.');
    return v.productId;
  }

  private principales(productId: string) {
    return this.prisma.productImage.findMany({ where: { productId, isPrimary: true }, select: { id: true, url: true, originalUrl: true } });
  }

  /** Lo guardado se borra solo si está en la carpeta de este negocio y ningún otro producto lo usa. Si falla, queda el archivo suelto y nada más. */
  private async borrarArchivos(businessId: string, fotos: { url: string; originalUrl: string | null }[]): Promise<void> {
    const urls = fotos.flatMap((f) => [f.url, f.originalUrl]).filter((u): u is string => !!u);
    if (!urls.length) return;
    try {
      const usadas = await this.prisma.productImage.findMany({ where: { OR: [{ url: { in: urls } }, { originalUrl: { in: urls } }] }, select: { url: true, originalUrl: true } });
      const quedan = new Set(usadas.flatMap((f) => [f.url, f.originalUrl]));
      const rutas = urls.filter((u) => !quedan.has(u)).map((u) => u.split(`/public/${CAJON}/`)[1]).filter((r) => r?.startsWith(`${businessId}/`));
      if (rutas.length) await this.supabase.adminClient.storage.from(CAJON).remove(rutas);
    } catch (e) {
      this.logger.warn(`Quedó una foto sin borrar de ${businessId}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
