import { BadRequestException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { AuditService } from '../audit/audit.service';
import { CuotaService } from '../common/cuota/cuota.service';
import { AI_ASSIST_DIA_NEGOCIO } from '../common/cuota/limites';
import { direccionesDeDestinos } from '../common/utils/direccion-destino';
import { fechaArgentina } from '../common/utils/hora-argentina';
import { SELECT_DIRECCION_DE_LA_TIENDA, linksDeLaTienda } from '../common/utils/links-de-la-tienda';
import { DEFAULT_MODEL } from '../orbi/llm/gemini-client';
import { GROQ_DEFAULT_MODEL } from '../orbi/llm/groq-client';
import { generarTexto } from '../orbi/llm/text-generation';
import { medirConsumoDeTexto } from '../platform/costs/medir-texto';
import { UsageMeteringService } from '../platform/costs/usage-metering.service';
import { PrismaService } from '../prisma/prisma.service';
import { PROMPT_ANUNCIO, aMicros, borradorBase, leerBorradorDeAnuncio, operacionesDeAnuncio, revisarTextos, type TextosDelAnuncio } from './anuncio';
import { ConexionGoogleAdsService } from './conexion.service';
import type { CambiarAnuncioDto, CrearAnuncioDto } from './dto/google-ads.dto';
import { ErrorDeGoogleAds } from './errores';
import { DESTINO_FUERA, PAGINA_CAIDA, type DestinoFuera, type PaginaCaida } from './eventos';
import { GoogleAdsClient, type Fila } from './google-ads.client';

const DIAS = 30;
const DIA_MS = 24 * 60 * 60 * 1000;
const ESPERA_IA_MS = 25_000;

const ESTADO = { prendido: 'ENABLED', pausado: 'PAUSED' } as const;
/** El primero de los 30 días, con hoy adentro. */
const desdeCuando = () => fechaArgentina(new Date(Date.now() - (DIAS - 1) * DIA_MS));
const num = (x: unknown) => Number(x ?? 0) || 0;
const ultimaParte = (recurso: string) => recurso.split('/').pop() ?? '';

/** En qué anda el anuncio, en una frase. null = funciona normal. */
export function situacion(status: string, primario: string, motivos: string[]): string | null {
  if (status === 'PAUSED') return null;
  const hay = (...m: string[]) => m.some((x) => motivos.includes(x));
  if (hay('HAS_ADS_DISAPPROVED')) return 'Google rechazó el texto. Pausalo y creá otro con otras palabras.';
  if (hay('MOST_ADS_UNDER_REVIEW')) return 'Google lo está revisando. Suele tardar un día hábil.';
  if (hay('SEARCH_VOLUME_LIMITED')) return 'Poca gente busca eso. Probá con búsquedas más generales o más lugares.';
  if (hay('HAS_ADS_LIMITED_BY_POLICY')) return 'Google lo muestra menos por sus reglas.';
  if (hay('BUDGET_CONSTRAINED')) return 'Con más presupuesto por día lo vería más gente.';
  if (primario === 'NOT_ELIGIBLE' || primario === 'MISCONFIGURED') return 'No se está mostrando. Fijate en Google Ads que tengas cargada la forma de pago.';
  if (primario === 'LEARNING') return 'Google está aprendiendo a quién mostrárselo. Son unos días.';
  return null;
}

/** Los anuncios de búsqueda que el dueño crea desde Órbita, uno por destino. No se toca ningún otro anuncio de su cuenta. */
@Injectable()
export class AnunciosGoogleAdsService {
  private readonly logger = new Logger(AnunciosGoogleAdsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly google: GoogleAdsClient,
    private readonly conexion: ConexionGoogleAdsService,
    private readonly cuota: CuotaService,
    private readonly metering: UsageMeteringService,
    private readonly audit: AuditService,
    // Opcional solo para las pruebas que arman el servicio a mano.
    private readonly eventos?: EventEmitter2,
  ) {}

  // ── Ver ──────────────────────────────────────────────────────────────────

  /** Con lo gastado y los clics según Google, y los contactos que contó la página, en los últimos 30 días. */
  async listar(businessId: string) {
    const { customerId, moneda } = await this.conexion.cuentaElegida(businessId);
    const guardados = await this.prisma.googleAdsCampaign.findMany({ where: { businessId, customerId }, orderBy: { createdAt: 'desc' } });
    if (guardados.length === 0) return { dias: DIAS, moneda, anuncios: [] };
    const productos = guardados.map((g) => g.productId);
    const [enGoogle, contactos, publicados] = await Promise.all([
      this.conexion.conMensaje(async () => this.enGoogle(await this.conexion.token(businessId), customerId, guardados.map((g) => g.campaignId)), businessId),
      this.prisma.contactTapDaily.groupBy({
        by: ['place'], where: { businessId, fromAds: true, place: { in: productos }, day: { gte: new Date(desdeCuando()) } }, _sum: { taps: true },
      }),
      this.prisma.product.findMany({ where: { businessId, id: { in: productos }, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } }, select: { id: true, name: true } }),
    ]);
    return {
      dias: DIAS,
      moneda,
      anuncios: guardados.flatMap((g) => {
        const f = enGoogle.get(g.campaignId);
        // Lo borró desde Google.
        if (!f) return [];
        const publicado = publicados.find((p) => p.id === g.productId);
        return [{
          id: g.id, productId: g.productId, destino: publicado?.name ?? g.destination, publicado: !!publicado,
          ...f,
          contactos: contactos.find((c) => c.place === g.productId)?._sum.taps ?? 0,
        }];
      }),
    };
  }

  private async enGoogle(token: string, customerId: string, ids: string[]) {
    const lista = ids.filter((id) => /^\d+$/.test(id)).join(', ');
    // Dos consultas: con fechas, Google no devuelve los que todavía no se mostraron.
    const [campanias, numeros] = await Promise.all([
      this.google.consultar(token, customerId, `SELECT campaign.id, campaign.status, campaign.primary_status, campaign.primary_status_reasons, campaign_budget.amount_micros FROM campaign WHERE campaign.id IN (${lista}) AND campaign.status != 'REMOVED'`),
      this.google.consultar(token, customerId, `SELECT campaign.id, metrics.cost_micros, metrics.clicks, metrics.impressions FROM campaign WHERE campaign.id IN (${lista}) AND segments.date BETWEEN '${desdeCuando()}' AND '${fechaArgentina(new Date())}'`),
    ]);
    const metricas = new Map<string, Fila>(numeros.map((f) => [String(f.campaign?.id), f]));
    return new Map(campanias.map((f) => {
      const id = String(f.campaign?.id), m = metricas.get(id)?.metrics, status = String(f.campaign?.status);
      return [id, {
        estado: status === 'PAUSED' ? 'pausado' as const : 'prendido' as const,
        aviso: situacion(status, String(f.campaign?.primaryStatus ?? ''), (f.campaign?.primaryStatusReasons as string[] | undefined) ?? []),
        presupuestoDiario: num(f.campaignBudget?.amountMicros) / 1e6,
        gasto: num(m?.costMicros) / 1e6,
        clics: num(m?.clicks),
        vistas: num(m?.impressions),
      }];
    }));
  }

  async lugares(businessId: string, texto: string) {
    await this.conexion.exigirTraslados(businessId);
    const limpio = texto.trim().slice(0, 80);
    if (limpio.length < 3) return [];
    return this.conexion.conMensaje(async () => this.google.lugares(await this.conexion.token(businessId), limpio), businessId);
  }

  // ── Crear ────────────────────────────────────────────────────────────────

  private async destino(businessId: string, productId: string) {
    const [negocio, destinos] = await Promise.all([
      this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { name: true, ...SELECT_DIRECCION_DE_LA_TIENDA, branches: { where: { isDefault: true }, select: { address: true }, take: 1 } } }),
      this.prisma.product.findMany({ where: { businessId, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } }, select: { id: true, name: true, description: true, specs: true } }),
    ]);
    const d = destinos.find((x) => x.id === productId);
    if (!d) throw new NotFoundException('Ese destino no está publicado en tu página.');
    const direccion = direccionesDeDestinos(destinos.map((x) => ({ id: x.id, nombre: x.name }))).get(d.id);
    return { ...d, negocio: negocio.name, ciudad: ciudadDe(negocio.branches[0]?.address), url: `${linksDeLaTienda(negocio).portada}/traslados/${direccion}` };
  }

  /** Los textos para arrancar. Los escribe Orbi; si no puede, van los de fábrica. No publica nada. */
  async borrador(businessId: string, productId: string): Promise<TextosDelAnuncio & { url: string; ciudad: string | null }> {
    await this.conexion.exigirTraslados(businessId);
    await this.conexion.exigirAvanzado(businessId);
    const d = await this.destino(businessId, productId);
    const datos = { destino: d.name, negocio: d.negocio, ciudad: d.ciudad };
    if (!(await this.cuota.consumir(`ai-assist:${businessId}`, AI_ASSIST_DIA_NEGOCIO))) return { ...borradorBase(datos), url: d.url, ciudad: d.ciudad };
    try {
      const specs = Array.isArray(d.specs) ? (d.specs as { label?: unknown; value?: unknown }[]).map((s) => `${s?.label}: ${s?.value}`) : [];
      const r = await generarTexto(this.config, {
        system: PROMPT_ANUNCIO,
        user: JSON.stringify({ destino: d.name, descripcion: (d.description ?? '').slice(0, 1500), datos: specs.slice(0, 30), negocio: d.negocio, zona: d.ciudad }),
        maxTokens: 2000, json: true, esperaMs: ESPERA_IA_MS,
        geminiModel: this.config.get<string>('PRODUCT_AI_MODEL') ?? DEFAULT_MODEL, groqModel: GROQ_DEFAULT_MODEL,
      });
      medirConsumoDeTexto(this.metering, r, { feature: 'google-ads-borrador', businessId });
      return { ...leerBorradorDeAnuncio(r.text, datos), url: d.url, ciudad: d.ciudad };
    } catch (e) {
      this.logger.warn(`Sin borrador de la IA para ${businessId}: ${e}`);
      return { ...borradorBase(datos), url: d.url, ciudad: d.ciudad };
    }
  }

  /** Lo crea prendido: el dueño ya vio cuánto puede gastar y tocó Publicar. */
  async crear(businessId: string, memberId: string, dto: CrearAnuncioDto): Promise<{ id: string }> {
    const { customerId, moneda } = await this.conexion.cuentaElegida(businessId);
    await this.conexion.exigirAvanzado(businessId);
    const previo = await this.prisma.googleAdsCampaign.findUnique({ where: { id: dto.id }, select: { businessId: true } });
    if (previo) {
      if (previo.businessId !== businessId) throw new BadRequestException('Volvé a abrir el formulario.');
      return { id: dto.id };
    }
    const textos = revisarTextos(dto);
    const d = await this.destino(businessId, dto.productId);
    // El nombre lleva el id del pedido: si se repite, Google lo rechaza por duplicado en vez de crear otro que también cobra.
    const nombre = `Órbita: ${d.name.slice(0, 80)} (${dto.id})`;

    const creada = await this.conexion.conMensaje(async () => {
      const token = await this.conexion.token(businessId);
      try {
        const recursos = await this.google.crear(token, customerId, operacionesDeAnuncio({ ...textos, customerId, nombre, url: d.url, presupuestoDiario: dto.presupuestoDiario, lugares: [...new Set(dto.lugares)] }));
        const id = (tipo: string) => ultimaParte(recursos.find((r) => r.includes(`/${tipo}/`)) ?? '');
        return { campaignId: id('campaigns'), budgetId: id('campaignBudgets') };
      } catch (e) {
        if (!(e instanceof ErrorDeGoogleAds) || !(e.dudoso || e.tiene('DUPLICATE_CAMPAIGN_NAME', 'DUPLICATE_NAME'))) throw e;
        const existente = await this.buscarPorNombre(token, customerId, nombre).catch(() => null);
        if (!existente) throw e;
        return existente;
      }
    }, businessId);

    await this.prisma.googleAdsCampaign.create({ data: { id: dto.id, businessId, customerId, ...creada, productId: d.id, destination: d.name } });
    await this.audit.registrar({
      businessId, memberId, entityType: 'google_ads_anuncio', entityId: dto.id, action: 'CREATE',
      changes: [{ field: 'destino', before: null, after: d.name }, { field: 'presupuestoDiario', before: null, after: `${dto.presupuestoDiario} ${moneda}` }],
    });
    return { id: dto.id };
  }

  private async buscarPorNombre(token: string, customerId: string, nombre: string) {
    const id = nombre.match(/\(([0-9a-f-]{36})\)$/i)?.[1] ?? '';
    const [f] = await this.google.consultar(token, customerId, `SELECT campaign.id, campaign_budget.id FROM campaign WHERE campaign.name LIKE '%${id}%' AND campaign.status != 'REMOVED' LIMIT 1`);
    return f?.campaign?.id ? { campaignId: String(f.campaign.id), budgetId: String(f.campaignBudget?.id) } : null;
  }

  // ── Cambiar ──────────────────────────────────────────────────────────────

  async cambiar(businessId: string, memberId: string, id: string, dto: CambiarAnuncioDto): Promise<{ ok: true }> {
    if (!dto.estado && dto.presupuestoDiario === undefined) throw new BadRequestException('No hay nada que cambiar.');
    const { customerId, moneda } = await this.conexion.cuentaElegida(businessId);
    if (dto.estado !== 'pausado' || dto.presupuestoDiario !== undefined) await this.conexion.exigirAvanzado(businessId);
    const a = await this.prisma.googleAdsCampaign.findFirst({ where: { id, businessId, customerId } });
    if (!a) throw new NotFoundException('No encontramos ese anuncio.');
    await this.conexion.conMensaje(async () => {
      const token = await this.conexion.token(businessId);
      if (dto.presupuestoDiario !== undefined) await this.google.cambiar(token, customerId, 'campaignBudgets', [{ id: a.budgetId, campo: 'amountMicros', valor: aMicros(dto.presupuestoDiario) }]);
      if (dto.estado) await this.google.cambiar(token, customerId, 'campaigns', [{ id: a.campaignId, campo: 'status', valor: ESTADO[dto.estado] }]);
    }, businessId);
    await this.audit.registrar({
      businessId, memberId, entityType: 'google_ads_anuncio', entityId: id, action: 'UPDATE',
      changes: [
        ...(dto.estado ? [{ field: 'estado', before: null, after: dto.estado }] : []),
        ...(dto.presupuestoDiario !== undefined ? [{ field: 'presupuestoDiario', before: null, after: `${dto.presupuestoDiario} ${moneda}` }] : []),
      ],
    });
    return { ok: true };
  }

  /**
   * Antes de cortar el permiso, pausa lo que se creó desde acá: después Órbita ya no puede, y seguiría gastando.
   * `pausados: false` = Google no dejó (por ejemplo, porque ya habían cortado el permiso allá) y hay que mirarlo en Google.
   */
  async desconectar(businessId: string, memberId: string): Promise<{ pausados: boolean }> {
    await this.conexion.exigirTraslados(businessId);
    const pausados = await this.pausar(businessId).then(() => true).catch((e) => { this.logger.warn(`${businessId}: no se pudieron pausar los anuncios al desconectar: ${e}`); return e instanceof ErrorDeGoogleAds && e.dudoso ? null : false; });
    if (pausados === null) throw new HttpException('Google no contesta y no pudimos pausar tus anuncios. Probá de nuevo en unos minutos.', HttpStatus.SERVICE_UNAVAILABLE);
    await this.conexion.borrar(businessId, memberId);
    return { pausados };
  }

  // ── Pausar solos ─────────────────────────────────────────────────────────
  // El anuncio de un destino que ya no está, o de una página que no se ve, cobra clics que no llegan a ningún lado. No se
  // vuelven a prender solos: lo decide el dueño.

  @OnEvent(DESTINO_FUERA)
  async alSacarUnDestino({ businessId, productId }: DestinoFuera): Promise<void> {
    await this.pausarYAvisar(businessId, productId);
  }

  @OnEvent(PAGINA_CAIDA)
  async alCaerLaPagina({ businessId }: PaginaCaida): Promise<void> {
    await this.pausarYAvisar(businessId);
  }

  private async pausarYAvisar(businessId: string, productId?: string): Promise<void> {
    if (!this.google.configurado) return;
    try {
      await this.avisar(businessId, await this.pausar(businessId, productId), productId);
    } catch (e) {
      this.logger.warn(`${businessId}: no se pudieron pausar los anuncios: ${e}`);
      await this.eventos?.emitAsync('notification.anuncio_pausado', { businessId, motivo: productId ? 'destino' : 'pagina', destinos: [], pausado: false });
    }
  }

  private async avisar(businessId: string, destinos: string[], productId?: string): Promise<void> {
    if (destinos.length > 0) await this.eventos?.emitAsync('notification.anuncio_pausado', { businessId, motivo: productId ? 'destino' : 'pagina', destinos, pausado: true });
  }

  /** Cada noche, lo que no se pudo pausar en el momento. Uno que falla no frena a los otros y se reintenta mañana. */
  async pausarSinPagina(): Promise<void> {
    if (!this.google.configurado) return;
    const caidos = (await this.prisma.googleAdsConnection.findMany({
      where: { customerId: { not: null }, business: { OR: [{ isPaused: true }, { cancelledAt: { not: null } }, { deletedAt: { not: null } }] } }, select: { businessId: true },
    })).map((c) => c.businessId);
    const pendientes: { businessId: string; productId?: string }[] = caidos.map((businessId) => ({ businessId }));

    const conAnuncio = await this.prisma.googleAdsCampaign.findMany({ where: { businessId: { notIn: caidos } }, select: { businessId: true, productId: true }, distinct: ['businessId', 'productId'] });
    const publicados = new Set((await this.prisma.product.findMany({
      where: { id: { in: conAnuncio.map((a) => a.productId) }, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } }, select: { id: true },
    })).map((p) => p.id));
    pendientes.push(...conAnuncio.filter((a) => !publicados.has(a.productId)));

    for (const { businessId, productId } of pendientes) {
      try {
        await this.avisar(businessId, await this.pausar(businessId, productId), productId);
      } catch (e) {
        this.logger.warn(`${businessId}: no se pudieron pausar los anuncios sin página: ${e}`);
      }
    }
  }

  /** Pausa los que estén prendidos, todos o los de un destino. Devuelve los nombres de los destinos que pausó. */
  private async pausar(businessId: string, productId?: string): Promise<string[]> {
    const guardados = await this.prisma.googleAdsCampaign.findMany({ where: { businessId, ...(productId && { productId }) }, select: { campaignId: true, customerId: true, destination: true } });
    if (guardados.length === 0) return [];
    const { customerId } = await this.conexion.cuentaElegida(businessId).catch((e) => {
      // Sin cuenta conectada ya se pausaron al desconectar. Otra falla (la base) no es «no había nada».
      if (e instanceof HttpException) return { customerId: null };
      throw e;
    });
    const deEstaCuenta = guardados.filter((g) => g.customerId === customerId);
    if (!customerId || deEstaCuenta.length === 0) return [];
    const token = await this.conexion.token(businessId);
    const enGoogle = await this.enGoogle(token, customerId, deEstaCuenta.map((g) => g.campaignId));
    const prendidos = deEstaCuenta.filter((g) => enGoogle.get(g.campaignId)?.estado === 'prendido');
    if (prendidos.length > 0) await this.google.cambiar(token, customerId, 'campaigns', prendidos.map((g) => ({ id: g.campaignId, campo: 'status', valor: ESTADO.pausado })));
    return [...new Set(prendidos.map((g) => g.destination))];
  }
}

const ES_CALLE = /\d|^(av|avda|avenida|calle|ruta|barrio|pasaje|diagonal)\b/i;

/** «Av. Aguirre 100, Eldorado» → Eldorado. Sin una ciudad clara, null: un anuncio no la adivina. Igual que en la web (seoTraslados.ts). */
export function ciudadDe(zona: string | null | undefined): string | null {
  const ciudad = (zona ?? '').split(',').map((p) => p.trim()).find((p) => p && !ES_CALLE.test(p));
  return ciudad && ciudad.length <= 40 ? ciudad : null;
}
