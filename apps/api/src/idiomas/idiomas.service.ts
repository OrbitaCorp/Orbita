import { createHash } from 'crypto';
import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CuotaService } from '../common/cuota/cuota.service';
import { TRADUCCIONES_DIA_NEGOCIO } from '../common/cuota/limites';
import { DEFAULT_MODEL } from '../orbi/llm/gemini-client';
import { GROQ_DEFAULT_MODEL } from '../orbi/llm/groq-client';
import { generarTexto } from '../orbi/llm/text-generation';
import { medirConsumoDeTexto } from '../platform/costs/medir-texto';
import { UsageMeteringService } from '../platform/costs/usage-metering.service';
import { PrismaService } from '../prisma/prisma.service';
import { IDIOMAS, idiomasDelSitio, tieneAvanzado, type Idioma } from './idiomas-del-sitio';
import { textosDelSitio } from './textos-del-sitio';
import { enTandas, leerTraduccion, promptDeTraduccion } from './traducir';

const ESPERA_MS = 25_000;
const TANDAS_A_LA_VEZ = 3;

const huella = (t: string) => createHash('sha256').update(t).digest('hex');

export interface TextosDelIdioma {
  /** Texto en español → traducido. */
  textos: Record<string, string>;
  /** Cuántos quedan en español. */
  faltan: number;
}

/**
 * La página de Traslados en inglés y portugués. Cada texto del dueño se traduce una sola vez y queda guardado; si lo cambia,
 * se traduce el nuevo. No hay trabajo de fondo: Cloud Run frena el proceso al contestar. Se traduce adentro de un pedido,
 * que llega desde el panel o, si algo quedó sin traducir, desde el navegador de quien entra en ese idioma.
 */
@Injectable()
export class IdiomasService {
  private readonly logger = new Logger(IdiomasService.name);
  private readonly enCurso = new Map<string, Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly cuota: CuotaService,
    private readonly metering: UsageMeteringService,
  ) {}

  // ── Panel ────────────────────────────────────────────────────────────────

  private async exigirTraslados(businessId: string) {
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { industry: true } });
    if ((negocio?.industry ?? '').toLowerCase() !== 'turismo') throw new ForbiddenException('Esto es solo para negocios del rubro Traslados');
  }

  async estado(businessId: string) {
    await this.exigirTraslados(businessId);
    const [disponible, filas] = await Promise.all([
      tieneAvanzado(this.prisma, businessId),
      this.prisma.siteLanguage.findMany({ where: { businessId }, select: { language: true } }),
    ]);
    const prendidos = IDIOMAS.filter((i) => filas.some((f) => f.language === i));
    const originales = prendidos.length > 0 ? await this.originales(businessId) : [];
    const faltan = await Promise.all(prendidos.map(async (i) => (await this.conLoGuardado(businessId, i, originales)).faltan));
    return { disponible, idiomas: prendidos, faltan: faltan.reduce((a, b) => a + b, 0) };
  }

  /** Prende y apaga. Lo ya traducido no se borra: volver a prenderlo no cuesta nada. */
  async elegir(businessId: string, idiomas: Idioma[]) {
    await this.exigirTraslados(businessId);
    if (idiomas.length > 0 && !(await tieneAvanzado(this.prisma, businessId))) {
      throw new ForbiddenException('La página en otros idiomas viene con el plan Avanzado.');
    }
    await this.prisma.$transaction([
      this.prisma.siteLanguage.deleteMany({ where: { businessId, language: { notIn: idiomas } } }),
      this.prisma.siteLanguage.createMany({ data: idiomas.map((language) => ({ businessId, language })), skipDuplicates: true }),
    ]);
    return this.estado(businessId);
  }

  /** Traduce lo que falte en los idiomas prendidos y espera a que termine. */
  async ponerAlDia(businessId: string) {
    await this.exigirTraslados(businessId);
    const idiomas = await idiomasDelSitio(this.prisma, businessId);
    if (idiomas.length > 0) {
      const originales = await this.originales(businessId);
      await Promise.all(idiomas.map((i) => this.traducirLoQueFalta(businessId, i, originales)));
    }
    return this.estado(businessId);
  }

  // ── Sitio público ────────────────────────────────────────────────────────

  async publico(slug: string, idioma: Idioma, completar: boolean): Promise<TextosDelIdioma> {
    const negocio = await this.prisma.business.findUnique({ where: { subdomain: slug }, select: { id: true, industry: true, deletedAt: true } });
    if (!negocio || negocio.deletedAt || (negocio.industry ?? '').toLowerCase() !== 'turismo') throw new NotFoundException();
    if (!(await idiomasDelSitio(this.prisma, negocio.id)).includes(idioma)) throw new NotFoundException('La página no está en ese idioma');
    const originales = await this.originales(negocio.id);
    if (completar) await this.traducirLoQueFalta(negocio.id, idioma, originales);
    return this.conLoGuardado(negocio.id, idioma, originales);
  }

  // ── Traducción ───────────────────────────────────────────────────────────

  private async originales(businessId: string): Promise<string[]> {
    const [apariencia, contacto, zonas, destinos] = await Promise.all([
      this.prisma.storefrontConfig.findUnique({ where: { businessId }, select: { tagline: true, heroSlides: true, homeTemplateData: true } }),
      this.prisma.businessConfig.findUnique({ where: { businessId }, select: { scheduleText: true } }),
      this.prisma.category.findMany({ where: { businessId, isActive: true }, select: { name: true }, orderBy: { id: 'asc' } }),
      this.prisma.product.findMany({
        where: { businessId, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } },
        select: { name: true, description: true, specs: true }, orderBy: { createdAt: 'asc' }, take: 200,
      }),
    ]);
    return textosDelSitio({ ...apariencia, ...contacto, zonas: zonas.map((z) => z.name), destinos });
  }

  private async conLoGuardado(businessId: string, idioma: Idioma, originales: string[]): Promise<TextosDelIdioma> {
    const filas = await this.prisma.siteTranslation.findMany({ where: { businessId, language: idioma }, select: { hash: true, translated: true } });
    const guardado = new Map(filas.map((f) => [f.hash, f.translated]));
    const textos: Record<string, string> = {};
    for (const o of originales) {
      const t = guardado.get(huella(o));
      if (t !== undefined) textos[o] = t;
    }
    return { textos, faltan: originales.length - Object.keys(textos).length };
  }

  /** Dos pedidos a la vez del mismo idioma esperan la misma traducción en vez de pagarla dos veces. */
  private traducirLoQueFalta(businessId: string, idioma: Idioma, originales: string[]): Promise<void> {
    const clave = `${businessId}:${idioma}`;
    let tarea = this.enCurso.get(clave);
    if (!tarea) {
      tarea = this.traducir(businessId, idioma, originales).finally(() => this.enCurso.delete(clave));
      this.enCurso.set(clave, tarea);
    }
    return tarea;
  }

  private async traducir(businessId: string, idioma: Idioma, originales: string[]): Promise<void> {
    const { textos } = await this.conLoGuardado(businessId, idioma, originales);
    const tandas = enTandas(originales.filter((o) => !(o in textos)));
    for (let i = 0; i < tandas.length; i += TANDAS_A_LA_VEZ) {
      const seguir = await Promise.all(tandas.slice(i, i + TANDAS_A_LA_VEZ).map((t) => this.traducirTanda(businessId, idioma, t)));
      if (seguir.includes(false)) return;
    }
  }

  /** false = no conviene seguir (se llegó al tope del día o la IA no contesta). Lo que falte se ve en español. */
  private async traducirTanda(businessId: string, idioma: Idioma, tanda: string[]): Promise<boolean> {
    if (!(await this.cuota.consumir(`traduccion:${businessId}`, TRADUCCIONES_DIA_NEGOCIO))) return false;
    try {
      const r = await generarTexto(this.config, {
        system: promptDeTraduccion(idioma),
        user: JSON.stringify(Object.fromEntries(tanda.map((t, i) => [i, t]))),
        maxTokens: 6000, json: true, esperaMs: ESPERA_MS,
        geminiModel: this.config.get<string>('PRODUCT_AI_MODEL') ?? DEFAULT_MODEL, groqModel: GROQ_DEFAULT_MODEL,
      });
      medirConsumoDeTexto(this.metering, r, { feature: 'idiomas-sitio', businessId });
      const listos = leerTraduccion(r.text, tanda);
      if (listos.size < tanda.length) this.logger.warn(`Quedaron ${tanda.length - listos.size} de ${tanda.length} textos sin traducir al ${idioma} en ${businessId}`);
      await this.prisma.siteTranslation.createMany({
        data: [...listos].map(([original, translated]) => ({ businessId, language: idioma, hash: huella(original), translated })),
        skipDuplicates: true,
      });
      return true;
    } catch (e) {
      this.logger.error(`No se pudo traducir la página de ${businessId} al ${idioma}: ${e}`);
      return false;
    }
  }
}
