import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type MuestraWhatsapp } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { CuotaService } from '../../../common/cuota/cuota.service';
import { describeError } from '../../../common/utils/describe-error.util';
import { inicioDeDiaArgentina, fechaArgentina } from '../../../common/utils/hora-argentina';
import type { MensajeEntrante } from '../../../orbi/atencion/estado';
import { dormir } from '../../../orbi/atencion/bloques';
import { ProductsService } from '../../../products/products.service';
import { ProductAiService } from '../../../products/product-ai.service';
import { SubscriptionsService } from '../../../subscriptions/subscriptions.service';
import { WhatsappMediosService } from '../../../whatsapp/whatsapp-medios.service';
import { WhatsappService, variantesWaId } from '../../../whatsapp/whatsapp.service';
import { aplicarLoDicho } from '../../../whatsapp/whatsapp-dueno-tanda';
import { esBotonDeMuestra, esBotonDePlantilla, esUnNo, loVaAPensar, mensajeDeVariante, ofreceMuestra, pideLaMuestra, quiereProbar, vaAMandarFotos, DEJARLA_FUNCIONANDO, DESPEDIDA_PENSARLO_SIN_IG, MUESTRA_VENCE, DEJAR_QUE_VENZA, LES_MANDO_FOTOS, TENGO_UNA_DUDA, VER_UN_EJEMPLO, aLaWeb } from '../../captacion/mensajes';
import { OPCION, esSaludo, esSi } from '../../instagram-ventas/contenido';
import { nombreDeRubro, nombrePermitido, RUBRO_OTRO } from '../alta/rubros';
import { AltaWhatsappService, esPedidoDeAlta, esPregunta, type CanalDeAlta } from '../alta/alta-whatsapp.service';
import { DUDA, PIDE_LA_DUDA, cerroLaCharla, esHoraDeRetomar, tocaRetomar } from '../seguimiento';
import * as M from './muestra';

// La muestra con las fotos del comercio (pedido de Mateo, 23/12/2026; docs/marketing/CAPTACION-WHATSAPP.md § La muestra).
//
// El comercio manda 3 a 5 fotos por WhatsApp y Orbi le devuelve el link de una tienda con su nombre y sus productos. Es una
// tienda de verdad (Business) pero aparte: de prueba (isTest: no cuenta en las métricas), oculta de Google y del directorio,
// con un subdominio que no se adivina, en modo vidriera (le consultan a SU WhatsApp), sin dueño, sin suscripción y sin
// correos. Vence a los 7 días. Si dice que la quiere, hace el alta de siempre (alta-whatsapp.service.ts) y al terminar sus
// productos pasan a la tienda nueva (traspaso.ts): el registro y los cobros no cambian.
//
// Las fotos no se guardan acá: salen de los mensajes de la charla (message.attachments) desde `desde`. Así, si llegan cinco
// juntas, cada pedido del webhook ve las mismas y no se pierde ninguna. `fotos` son las que ya son un producto.

const MARCA_OCULTA = 'Muestra de la captación por WhatsApp';
/** Con estas la charla es de la muestra: el seguimiento general (retomarCharlas) no le escribe. */
const EN_CURSO: MuestraWhatsapp['estado'][] = ['NOMBRE', 'ESPERANDO_FOTOS', 'ARMANDO', 'LISTA'];
/** Un armado que se cortó por la mitad (se reinició el servidor): el cron lo destraba. */
const ARMADO_COLGADO_MS = 10 * 60_000;
/** El cron arma lo que quedó sin armar recién cuando la última foto tiene este tiempo: antes lo está haciendo el webhook. */
const FOTO_SIN_ATENDER_MS = 3 * 60_000;
const POR_CORRIDA = 5;
const ESPERA_IA_MS = 9_000;

type ProductoDeLaMuestra = { id: string; nombre: string; precio: number };
export type SituacionDeLaMuestra = { estado: 'ofrecida' | 'esperando' | 'lista'; contexto: string } | null;

@Injectable()
export class MuestraWhatsappService {
  private readonly logger = new Logger(MuestraWhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly medios: WhatsappMediosService,
    private readonly productos: ProductsService,
    private readonly ia: ProductAiService,
    private readonly cuota: CuotaService,
    private readonly suscripciones: SubscriptionsService,
    private readonly whatsapp: WhatsappService,
    @Optional() private readonly alta?: AltaWhatsappService,
  ) {}

  /** Cuánto se espera después de una foto por si vienen más: WhatsApp manda cada una por separado. */
  private get espera(): number {
    const n = Number(this.config.get<string>('MUESTRA_ESPERA_MS') ?? 8_000);
    return Number.isFinite(n) && n >= 0 ? n : 8_000;
  }

  private get sitio(): string {
    return (this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site').replace(/\/+$/, '');
  }

  private get dias(): number {
    return this.alta?.diasDePrueba ?? 25;
  }

  private async urlDe(tiendaId: string): Promise<string> {
    const t = await this.prisma.business.findUnique({ where: { id: tiendaId }, select: { subdomain: true } });
    const host = new URL(this.sitio).hostname.replace(/^www\./, '');
    return `https://${t?.subdomain ?? ''}.${host}`;
  }

  private async precio(): Promise<string> {
    const o = await this.suscripciones.ofertaPublica();
    const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;
    return o.campaign ? `desde ${pesos(o.campaign.priceBase)} por mes los primeros ${o.campaign.months} meses` : `desde ${pesos(o.list.base)} por mes`;
  }

  private leer(businessId: string, waId: string) {
    return this.prisma.muestraWhatsapp.findUnique({ where: { businessId_waId: { businessId, waId } } });
  }

  private async guardar(m: MuestraWhatsapp, data: Prisma.MuestraWhatsappUpdateManyMutationInput): Promise<void> {
    await this.prisma.muestraWhatsapp.updateMany({ where: { id: m.id, businessId: m.businessId }, data });
    Object.assign(m, data);
  }

  // ── Lo que llega ──────────────────────────────────────────────────────────

  /** ¿Lo atendió la muestra? `captada`: es una tienda a la que le escribimos. Los mensajes de un alta a medias son del alta. */
  async atender(m: MensajeEntrante, canal: CanalDeAlta, o: { captada: boolean; altaActiva: boolean }): Promise<boolean> {
    const alta = o.altaActiva ? this.alta : undefined;
    const texto = (m.texto ?? '').trim();
    const pideVerla = m.opcionId === M.BOTON_MUESTRA.QUIERO || esBotonDeMuestra(texto, LES_MANDO_FOTOS);
    const pideEjemplo = m.opcionId === M.BOTON_MUESTRA.EJEMPLO || esBotonDeMuestra(texto, VER_UN_EJEMPLO);
    const laDeja = m.opcionId === M.BOTON_MUESTRA.DEJARLA || esBotonDeMuestra(texto, DEJARLA_FUNCIONANDO);
    const propio = pideVerla || pideEjemplo || laDeja || esBotonDeMuestra(texto, DEJAR_QUE_VENZA);
    const muestra = await this.leer(m.businessId, m.waId);
    if (muestra?.estado === 'TIENDA') return false;
    if (!propio && alta && (await alta.enMedio(m))) return false;
    // Desde la plantilla llega como un texto más: con la muestra armada se leería como un cambio en los productos.
    if ((m.opcionId === DUDA || esBotonDeMuestra(texto, TENGO_UNA_DUDA)) && (muestra || (await this.seLaOfrecimos(m)))) {
      await canal.texto(m, PIDE_LA_DUDA);
      return true;
    }

    if (!muestra || !EN_CURSO.includes(muestra.estado)) {
      // Dijo que sí y no terminó el alta: la retoma con sus productos, no con una tienda vacía.
      const laRetoma = muestra?.estado === 'ACEPTADA' && (m.opcionId === OPCION.EMPEZAR || esPedidoDeAlta(texto));
      if ((laDeja || laRetoma) && muestra?.tiendaId) return this.aceptar(m, canal, muestra, alta);
      if (esBotonDeMuestra(texto, DEJAR_QUE_VENZA) && muestra) return this.noLaQuiere(m, canal, muestra);
      const mandoFotos = !!m.fotos?.length && (o.captada || (await this.seLaOfrecimos(m)));
      // Un "hola" a la plantilla de la muestra: se le vuelve a ofrecer eso, no el menú de siempre.
      if (!muestra && !propio && m.esTexto && esSaludo(texto) && (await this.seLaOfrecimos(m, 1))) {
        await canal.botones(m, M.HOLA, M.BOTONES_OFERTA);
        return true;
      }
      const dijoQueSi = !propio && m.esTexto && (pideLaMuestra(texto) || (quiereProbar(texto) && (await this.seLaOfrecimos(m, 1))) || (vaAMandarFotos(texto) && (await this.seLaOfrecimos(m))));
      if (!pideVerla && !pideEjemplo && !mandoFotos && !dijoQueSi) return false;
      return this.empezar(m, canal, muestra, pideEjemplo);
    }

    if (m.fotos?.length) return this.llegaronFotos(m, canal, muestra);
    if (pideEjemplo) return this.mostrarEjemplo(m, canal);
    if (esBotonDeMuestra(texto, DEJAR_QUE_VENZA)) return this.noLaQuiere(m, canal, muestra);
    // Un video, un archivo o una foto que no se pudo bajar: si no se le dice nada, se queda esperando.
    if (!m.esTexto && !m.audio) {
      await canal.texto(m, M.SOLO_FOTOS);
      return true;
    }
    if (muestra.estado === 'ARMANDO') return false;

    if (muestra.estado === 'LISTA') {
      if (laDeja || m.opcionId === OPCION.EMPEZAR || esPedidoDeAlta(texto) || (m.esTexto && esSi(texto) && (await this.ultimoTermina(m, M.PREGUNTA)))) return this.aceptar(m, canal, muestra, alta);
      if (pideVerla) {
        await canal.botones(m, `${M.DE_NUEVO}: ${await this.urlDe(muestra.tiendaId!)}\n\n${M.SUMAR_FOTOS}\n\n${M.PREGUNTA}`, M.BOTONES_LISTA);
        return true;
      }
      if (m.esTexto && !m.opcionId && esUnNo(texto)) return this.noLaQuiere(m, canal, muestra);
      if (m.esTexto && !m.opcionId && !/[?¿]/.test(texto)) return this.cambiar(m, canal, muestra, texto);
      return false;
    }

    // Faltan el nombre o las fotos.
    if (m.esTexto && !m.opcionId && esUnNo(texto)) return this.noLaQuiere(m, canal, muestra);
    if (m.esTexto && !m.opcionId && loVaAPensar(texto)) {
      await canal.texto(m, DESPEDIDA_PENSARLO_SIN_IG);
      return true;
    }
    if (muestra.estado === 'NOMBRE' && m.esTexto && !m.opcionId && !propio && !esBotonDePlantilla(texto) && !esPregunta(texto) && !esSaludo(texto)) return this.tomarNombre(m, canal, muestra, texto);
    if (propio || (m.esTexto && (esSaludo(texto) || esSi(texto)))) return this.pedirLoQueFalta(m, canal, muestra);
    return false;
  }

  /** Lo que la IA (y el menú) tienen que saber cuando la persona pregunta algo. null: no hay ninguna muestra de por medio. */
  async situacion(m: Pick<MensajeEntrante, 'businessId' | 'waId' | 'conversationId'>): Promise<SituacionDeLaMuestra> {
    const muestra = await this.leer(m.businessId, m.waId);
    if (muestra?.estado === 'LISTA' && muestra.tiendaId) {
      return { estado: 'lista', contexto: M.contextoParaLaIa({ estado: 'lista', url: await this.urlDe(muestra.tiendaId), vence: muestra.venceAt }) };
    }
    if (muestra && EN_CURSO.includes(muestra.estado)) return { estado: 'esperando', contexto: M.contextoParaLaIa({ estado: 'esperando', tengo: (await this.fotosDe(muestra)).length }) };
    if (!muestra && (await this.seLaOfrecimos(m))) return { estado: 'ofrecida', contexto: M.contextoParaLaIa({ estado: 'ofrecida' }) };
    return null;
  }

  /** ¿Pasó por la muestra? El seguimiento general no le escribe: seguir() tiene los suyos, y a quien la descartó no se le insiste. */
  async laSigue(businessId: string, waId: string): Promise<boolean> {
    return !!(await this.leer(businessId, waId));
  }

  /** Pidió la baja: no se le escribe más y la muestra se apaga. */
  async cancelar(businessId: string, waId: string): Promise<void> {
    const muestra = await this.leer(businessId, waId);
    if (muestra && muestra.estado !== 'TIENDA') await this.apagar(muestra, 'CANCELADA');
  }

  /** ¿Alguno de los últimos mensajes nuestros le ofrecía la muestra? */
  private async seLaOfrecimos(m: Pick<MensajeEntrante, 'businessId' | 'conversationId'>, cuantos = 6): Promise<boolean> {
    const ultimos = await this.prisma.message.findMany({
      where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, sender: 'STORE' },
      orderBy: { createdAt: 'desc' },
      take: cuantos,
      select: { text: true },
    });
    return ultimos.some((x) => ofreceMuestra(x.text));
  }

  private async ultimoTermina(m: MensajeEntrante, con: string): Promise<boolean> {
    const ultimo = await this.prisma.message.findFirst({ where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, sender: 'STORE' }, orderBy: { createdAt: 'desc' }, select: { text: true } });
    return !!ultimo?.text.trim().endsWith(con);
  }

  // ── Pasos ─────────────────────────────────────────────────────────────────

  private async empezar(m: MensajeEntrante, canal: CanalDeAlta, anterior: MuestraWhatsapp | null, conEjemplo: boolean): Promise<boolean> {
    // Venció o la había descartado y vuelve: es la misma, con otros 7 días.
    if (anterior?.tiendaId && anterior.listaAt) {
      await this.prisma.business.updateMany({ where: { id: anterior.tiendaId, isTest: true, deletedAt: null }, data: { isActive: true } });
      await this.guardar(anterior, { estado: 'LISTA', venceAt: M.vencimientoDe(new Date()), avisoListaAt: null, avisoVenceAt: null, desde: await this.fechaDe(m) });
      if (m.fotos?.length) return this.llegaronFotos(m, canal, anterior);
      await canal.botones(m, `${M.DE_NUEVO}: ${await this.urlDe(anterior.tiendaId)}\n\n${M.PREGUNTA}`, M.BOTONES_LISTA);
      return true;
    }
    const lead = await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantesWaId(m.waId) }, envioAt: { not: null } }, select: { negocio: true, subrubro: true } });
    const negocio = anterior?.negocio ?? (lead?.negocio ? M.nombreLimpio(lead.negocio) : null);
    // Unos minutos antes: si llegaron varias fotos juntas, la primera que se atiende puede no ser la primera que mandó.
    const desde = new Date((await this.fechaDe(m)).getTime() - 10 * 60_000);
    const datos = { estado: negocio ? ('ESPERANDO_FOTOS' as const) : ('NOMBRE' as const), negocio, subrubro: lead?.subrubro ?? null, desde, conversationId: m.conversationId, avisoFotosAt: null };
    const muestra = await this.prisma.muestraWhatsapp.upsert({
      where: { businessId_waId: { businessId: m.businessId, waId: m.waId } },
      create: { businessId: m.businessId, waId: m.waId, ...datos },
      // Si otra foto de la misma tanda la creó recién, no se pisa.
      update: anterior ? datos : {},
    });
    if (m.fotos?.length) return this.llegaronFotos(m, canal, muestra);
    if (conEjemplo) return this.mostrarEjemplo(m, canal);
    return this.pedirLoQueFalta(m, canal, muestra);
  }

  private async fechaDe(m: MensajeEntrante): Promise<Date> {
    return (await this.prisma.message.findUnique({ where: { id: m.messageId }, select: { createdAt: true } }))?.createdAt ?? new Date();
  }

  private async pedirLoQueFalta(m: MensajeEntrante, canal: CanalDeAlta, muestra: MuestraWhatsapp): Promise<boolean> {
    await canal.escribiendo(m);
    if (muestra.estado === 'NOMBRE') await canal.texto(m, M.PIDE_NOMBRE);
    else {
      const tengo = (await this.fotosDe(muestra)).length;
      await canal.texto(m, tengo > 0 && tengo < M.FOTOS_MINIMAS ? M.faltanFotos(tengo) : M.PIDE_FOTOS);
    }
    return true;
  }

  private async mostrarEjemplo(m: MensajeEntrante, canal: CanalDeAlta): Promise<boolean> {
    const demo = await canal.demoPara?.(m);
    if (!demo) return false;
    for (const t of M.conEjemplo(demo)) {
      await canal.escribiendo(m);
      await canal.texto(m, t);
    }
    return true;
  }

  private async tomarNombre(m: MensajeEntrante, canal: CanalDeAlta, muestra: MuestraWhatsapp, texto: string): Promise<boolean> {
    const nombre = texto.replace(/\s+/g, ' ').trim();
    if (nombre.length < 2 || nombre.length > 60 || !nombrePermitido(nombre)) {
      await canal.texto(m, 'Pasame solo el nombre del negocio, por ejemplo: Ropa Lucía.');
      return true;
    }
    await this.guardar(muestra, { estado: 'ESPERANDO_FOTOS', negocio: nombre });
    if ((await this.fotosDe(muestra)).length >= M.FOTOS_MINIMAS) await this.armar(muestra, m, canal);
    else await this.pedirLoQueFalta(m, canal, muestra);
    return true;
  }

  private async noLaQuiere(m: MensajeEntrante, canal: CanalDeAlta, muestra: MuestraWhatsapp): Promise<boolean> {
    await this.apagar(muestra, 'CANCELADA');
    await canal.texto(m, muestra.tiendaId ? M.NO_LA_QUIERE : M.NO_LA_QUIERE_SIN_FOTOS);
    return true;
  }

  private async apagar(muestra: MuestraWhatsapp, estado: 'VENCIDA' | 'CANCELADA'): Promise<void> {
    await this.guardar(muestra, { estado });
    // Con isTest de más: por acá nunca se apaga una tienda de verdad.
    if (muestra.tiendaId) await this.prisma.business.updateMany({ where: { id: muestra.tiendaId, isTest: true }, data: { isActive: false } });
  }

  /** La quiere: el alta de siempre, con lo que ya se sabe (nombre, rubro y modo). Al terminar, los productos pasan solos. */
  private async aceptar(m: MensajeEntrante, canal: CanalDeAlta, muestra: MuestraWhatsapp, alta: AltaWhatsappService | undefined): Promise<boolean> {
    if (!alta) {
      await canal.texto(m, aLaWeb(this.sitio, this.dias));
      return true;
    }
    await this.guardar(muestra, { estado: 'ACEPTADA' });
    await alta.empezarDesdeMuestra(m, canal, { muestraId: muestra.id, nombre: muestra.negocio ?? 'Mi tienda', rubros: M.rubrosDeLaMuestra(muestra.subrubro) });
    return true;
  }

  // ── Las fotos ─────────────────────────────────────────────────────────────

  private async fotosDe(muestra: MuestraWhatsapp): Promise<(M.FotoDeLaMuestra & { fecha: Date })[]> {
    const mensajes = await this.prisma.message.findMany({
      where: { conversationId: muestra.conversationId, conversation: { businessId: muestra.businessId }, sender: 'CUSTOMER', channel: 'WHATSAPP', createdAt: { gte: muestra.desde }, attachments: { not: Prisma.DbNull } },
      orderBy: { createdAt: 'asc' },
      take: 60,
      select: { text: true, attachments: true, createdAt: true },
    });
    return mensajes.flatMap((x) => M.fotosDelMensaje(x).map((f) => ({ ...f, fecha: x.createdAt })));
  }

  private async nuevasDe(muestra: MuestraWhatsapp) {
    return (await this.fotosDe(muestra)).filter((f) => !muestra.fotos.includes(f.url));
  }

  private async llegaronFotos(m: MensajeEntrante, canal: CanalDeAlta, muestra: MuestraWhatsapp): Promise<boolean> {
    // Hay otra foto más nueva: la atiende el pedido de esa, que las ve todas.
    const hayOtra = async () => {
      const ultima = (await this.fotosDe(muestra)).at(-1);
      return !!ultima && !m.fotos?.includes(ultima.url);
    };
    if (await hayOtra()) return true;
    await dormir(this.espera);
    if (await hayOtra()) return true;
    const ahora = await this.leer(m.businessId, m.waId);
    if (!ahora) return true;
    if (ahora.estado === 'NOMBRE') return this.pedirLoQueFalta(m, canal, ahora);
    if (ahora.estado !== 'ESPERANDO_FOTOS' && ahora.estado !== 'LISTA') return true;
    if (ahora.fotos.length >= M.MAX_FOTOS) {
      await canal.botones(m, M.NO_ENTRAN_MAS, M.BOTONES_LISTA);
      return true;
    }
    const nuevas = await this.nuevasDe(ahora);
    if (ahora.estado === 'ESPERANDO_FOTOS' && nuevas.length + ahora.fotos.length < M.FOTOS_MINIMAS) {
      await canal.texto(m, M.faltanFotos(nuevas.length));
      return true;
    }
    if (nuevas.length > 0) await this.armar(ahora, m, canal);
    return true;
  }

  /** Arma la tienda con las fotos que haya (o suma las nuevas) y la manda. La toma antes: dos a la vez no la arman dos veces. */
  private async armar(muestra: MuestraWhatsapp, m: MensajeEntrante, canal: CanalDeAlta, avisar = true): Promise<void> {
    const antes = muestra.estado;
    const primera = !muestra.listaAt;
    if (primera && !muestra.tiendaId && (await this.muestrasDeHoy(muestra.businessId)) >= M.MUESTRAS_POR_DIA) {
      if (avisar) await canal.texto(m, M.MUCHO_PEDIDO);
      return;
    }
    const { count } = await this.prisma.muestraWhatsapp.updateMany({ where: { id: muestra.id, businessId: muestra.businessId, estado: antes }, data: { estado: 'ARMANDO' } });
    if (count === 0) return;
    let sumados = 0;
    try {
      const tanda = await this.nuevasDe(muestra);
      if (primera && avisar) await canal.texto(m, M.armando(Math.min(tanda.length, M.MAX_FOTOS)));
      await canal.escribiendo(m);
      if (!muestra.tiendaId) await this.guardar(muestra, { tiendaId: await this.crearTienda(muestra) });
      // Las que lleguen mientras se arma entran en la misma vuelta.
      for (let vuelta = 0; vuelta < 3; vuelta++) {
        const nuevas = (await this.nuevasDe(muestra)).slice(0, Math.max(0, M.MAX_FOTOS - muestra.fotos.length));
        if (nuevas.length === 0) break;
        sumados += await this.cargar(muestra, nuevas);
      }
      if ((await this.productosDe(muestra.tiendaId!)).length === 0) throw new Error('no quedó ningún producto');
    } catch (e) {
      // Vuelve a como estaba: el cron lo intenta de nuevo con las mismas fotos.
      await this.guardar(muestra, { estado: antes });
      this.logger.error(`No se pudo armar la muestra ${muestra.id}: ${describeError(e)}`);
      if (avisar) await canal.texto(m, M.NO_SE_PUDO);
      return;
    }
    const ahora = new Date();
    await this.guardar(muestra, { estado: 'LISTA', listaAt: muestra.listaAt ?? ahora, venceAt: muestra.venceAt ?? M.vencimientoDe(ahora) });

    const url = await this.urlDe(muestra.tiendaId!);
    if (!primera) {
      if (sumados > 0) await canal.botones(m, M.sumadas(sumados, url), M.BOTONES_LISTA);
      return;
    }
    const textos = M.muestraLista({ negocio: muestra.negocio!, url, productos: await this.productosDe(muestra.tiendaId!), vence: muestra.venceAt!, dias: this.dias, precio: await this.precio() });
    for (const t of textos.slice(0, -1)) {
      await canal.escribiendo(m);
      await canal.texto(m, t);
    }
    await canal.botones(m, textos[textos.length - 1], M.BOTONES_LISTA);
  }

  private muestrasDeHoy(businessId: string): Promise<number> {
    return this.prisma.muestraWhatsapp.count({ where: { businessId, listaAt: { gte: inicioDeDiaArgentina(fechaArgentina(new Date())) } } });
  }

  /** La tienda aparte. Sin dueño, roles, suscripción ni correos: lo mínimo para que el link abra. */
  private async crearTienda(muestra: MuestraWhatsapp): Promise<string> {
    const nombre = muestra.negocio!;
    const rubros = M.rubrosDeLaMuestra(muestra.subrubro);
    return this.prisma.$transaction(
      async (tx) => {
        const tienda = await tx.business.create({
          data: {
            name: nombre, industry: 'tienda', subrubros: rubros, subdomain: M.subdominioDeMuestra(nombre), mode: 'SHOWCASE',
            isActive: true, operatesOnline: true, isTest: true, hiddenFromSearch: true, hiddenFromSearchReason: MARCA_OCULTA,
          },
        });
        await tx.branch.create({ data: { businessId: tienda.id, name: 'Principal', isDefault: true } });
        await tx.businessConfig.create({
          data: {
            // `whatsappDuenoQuitado`: este número NO es (todavía) el dueño. Sin eso, al volver a escribir lo reconocería como tal
            // y lo atendería el asistente de los dueños (WhatsappDuenosService.vincularPorCelular).
            businessId: tienda.id, whatsapp: muestra.waId, whatsappDuenoQuitado: muestra.waId,
            acceptsMercadopago: false, acceptsCash: false, acceptsTransfer: false, acceptsPickup: false, acceptsCard: false, acceptsCoordinateLater: false,
          },
        });
        await tx.storefrontConfig.create({ data: { businessId: tienda.id, storeName: nombre, colorMode: 'light', showRating: false, showNewBadge: false, showWhatsapp: true, showLowStock: false } });
        const categoria = rubros[0] === RUBRO_OTRO ? 'Productos' : nombreDeRubro(rubros[0]);
        await tx.category.create({ data: { businessId: tienda.id, name: categoria, slug: rubros[0] === RUBRO_OTRO ? 'productos' : rubros[0] } });
        return tienda.id;
      },
      { timeout: 15_000 },
    );
  }

  /** Un producto por foto. Devuelve cuántos quedaron. */
  private async cargar(muestra: MuestraWhatsapp, fotos: M.FotoDeLaMuestra[]): Promise<number> {
    const tiendaId = muestra.tiendaId!;
    const [sucursal, categoria] = await Promise.all([
      this.prisma.branch.findFirstOrThrow({ where: { businessId: tiendaId, isDefault: true }, select: { id: true } }),
      this.prisma.category.findFirst({ where: { businessId: tiendaId }, select: { id: true } }),
    ]);
    // Se miran todas a la vez: es lo que más tarda.
    const vistas = await Promise.all(fotos.map(async (f) => {
      const buffer = await this.medios.leerFotoPropia(muestra.businessId, f.url);
      return { ...f, buffer, visto: buffer ? await this.mirar(tiendaId, buffer) : null };
    }));
    let cargados = 0;
    for (const f of vistas) {
      if (f.buffer) {
        const dicho = f.dicho ? M.cambiosDelPie(f.dicho) : {};
        const usados = (await this.productosDe(tiendaId)).map((p) => p.nombre);
        const nombre = M.nombreLibre((dicho.nombre ?? f.visto?.nombre ?? `Producto ${usados.length + 1}`).slice(0, 120), usados);
        const precio = dicho.precio ?? 0;
        // Directo y no con ProductsService.create, que exige precio: acá sin precio se ve como «Consultar».
        const producto = await this.prisma.product.create({
          data: {
            businessId: tiendaId, categoryId: categoria?.id ?? null, name: nombre, description: f.visto?.descripcion ?? null, basePrice: precio, status: 'PUBLISHED',
            variants: { create: { price: precio, isDefault: true, showStock: false, stock: { create: { branchId: sucursal.id, quantity: 0 } } } },
          },
          select: { id: true },
        });
        try {
          await this.productos.addImage(tiendaId, producto.id, { isPrimary: true } as never, { buffer: f.buffer, mimetype: 'image/jpeg', originalname: 'muestra.jpg' });
          cargados++;
        } catch (e) {
          // Sin foto no muestra nada: se saca y se reintenta con el cron.
          await this.prisma.product.deleteMany({ where: { id: producto.id, businessId: tiendaId } });
          throw e;
        }
      }
      // Una por una: si se corta por la mitad, las que ya están no se repiten. Una foto que no se puede leer tampoco traba.
      await this.guardar(muestra, { fotos: [...muestra.fotos, f.url] });
    }
    return cargados;
  }

  /** Qué se ve en la foto. Mejor esfuerzo: sin IA, el producto queda como "Producto 1" y se le puede cambiar por chat. */
  private async mirar(tiendaId: string, buffer: Buffer): Promise<{ nombre?: string; descripcion?: string } | null> {
    try {
      if (!(await this.cuota.consumir('muestra-fotos', M.FOTOS_MIRADAS_POR_DIA))) return null;
      const r = await this.ia.scanProductImage(tiendaId, { buffer, mimetype: 'image/jpeg', originalname: 'muestra.jpg' } as Express.Multer.File, ESPERA_IA_MS);
      return { ...(r.name && r.name !== 'Producto escaneado' ? { nombre: r.name } : {}), ...(r.description ? { descripcion: r.description } : {}) };
    } catch (e) {
      this.logger.warn(`No se pudo mirar una foto de una muestra: ${describeError(e)}`);
      return null;
    }
  }

  private async productosDe(tiendaId: string): Promise<ProductoDeLaMuestra[]> {
    const productos = await this.prisma.product.findMany({ where: { businessId: tiendaId, deletedAt: null }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, basePrice: true } });
    return productos.map((p) => ({ id: p.id, nombre: p.name, precio: Number(p.basePrice) }));
  }

  /** "1: 25000", "2: Remera negra", "3: sacala", "todos 15 mil": con los números de la lista que se le pasó. */
  private async cambiar(m: MensajeEntrante, canal: CanalDeAlta, muestra: MuestraWhatsapp, texto: string): Promise<boolean> {
    const tiendaId = muestra.tiendaId!;
    const productos = await this.productosDe(tiendaId);
    // En `fotos` va el id: con eso se sabe después a cuál corresponde cada cambio.
    const leidos = aplicarLoDicho(productos.map((p) => ({ fotos: [p.id], nombre: p.nombre })), texto);
    if (!leidos) return false;
    let cambios = 0;
    for (const p of productos) {
      const leido = leidos.find((l) => l.fotos.includes(p.id));
      if (!leido) {
        // La saca, salvo que se quede sin ninguna.
        if (productos.length > 1) cambios += (await this.prisma.product.updateMany({ where: { id: p.id, businessId: tiendaId }, data: { deletedAt: new Date() } })).count;
        continue;
      }
      const c = leido.dicho ? M.cambiosDe(leido.dicho) : {};
      if (!c.nombre && c.precio === undefined) continue;
      const nombre = c.nombre ? M.nombreLibre(c.nombre, productos.filter((x) => x.id !== p.id).map((x) => x.nombre)) : undefined;
      await this.prisma.$transaction([
        this.prisma.product.updateMany({ where: { id: p.id, businessId: tiendaId }, data: { ...(nombre ? { name: nombre } : {}), ...(c.precio !== undefined ? { basePrice: c.precio } : {}) } }),
        ...(c.precio !== undefined ? [this.prisma.productVariant.updateMany({ where: { productId: p.id, product: { businessId: tiendaId } }, data: { price: c.precio } })] : []),
      ]);
      cambios++;
    }
    if (cambios === 0) return false;
    await canal.botones(m, M.cambiada(await this.urlDe(tiendaId)), M.BOTONES_LISTA);
    return true;
  }

  // ── El seguimiento (cron de 5 minutos) ────────────────────────────────────

  /**
   * Los tres mensajes de la muestra, cada uno una sola vez y de día: (1) dijo que sí y no mandó las fotos; (2) ya la tiene y
   * no contestó; (3) vence mañana. Los dos primeros van dentro de las 24 h (gratis); el tercero, con plantilla si ya pasaron.
   * También arma lo que haya quedado sin armar y apaga las vencidas, a cualquier hora. No le escribe si la charla la tiene
   * el equipo ni a quien la cerró.
   */
  async seguir(businessId: string, canal: CanalDeAlta, ahora = new Date()): Promise<{ enviados: number; vencidas: number }> {
    const r = { enviados: 0, vencidas: 0 };
    await this.prisma.muestraWhatsapp.updateMany({ where: { businessId, estado: 'ARMANDO', listaAt: null, updatedAt: { lt: new Date(ahora.getTime() - ARMADO_COLGADO_MS) } }, data: { estado: 'ESPERANDO_FOTOS' } });
    await this.prisma.muestraWhatsapp.updateMany({ where: { businessId, estado: 'ARMANDO', listaAt: { not: null }, updatedAt: { lt: new Date(ahora.getTime() - ARMADO_COLGADO_MS) } }, data: { estado: 'LISTA' } });
    for (const v of await this.prisma.muestraWhatsapp.findMany({ where: { businessId, estado: { in: ['LISTA', 'ACEPTADA'] }, venceAt: { lt: ahora } }, take: 50 })) {
      await this.apagar(v, 'VENCIDA');
      r.vencidas++;
    }

    const activas = await this.prisma.muestraWhatsapp.findMany({ where: { businessId, estado: { in: ['NOMBRE', 'ESPERANDO_FOTOS', 'LISTA', 'ACEPTADA'] } }, orderBy: { updatedAt: 'asc' }, take: 200 });
    for (const muestra of activas) {
      if (r.enviados >= POR_CORRIDA) break;
      try {
        if (await this.seguirUna(muestra, canal, ahora)) r.enviados++;
      } catch (e) {
        this.logger.warn(`No se pudo seguir la muestra ${muestra.id}: ${describeError(e)}`);
      }
    }
    return r;
  }

  private async seguirUna(muestra: MuestraWhatsapp, canal: CanalDeAlta, ahora: Date): Promise<boolean> {
    const charla = await this.prisma.conversation.findFirst({
      where: { id: muestra.conversationId, businessId: muestra.businessId, botEstado: { in: ['DEFAULT', 'ON'] } },
      select: { customerId: true, messages: { where: { channel: 'WHATSAPP' }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, sender: true, text: true, createdAt: true } } },
    });
    const suyo = charla?.messages.find((x) => x.sender === 'CUSTOMER');
    if (!charla || !suyo) return false;
    const m: MensajeEntrante = { businessId: muestra.businessId, conversationId: muestra.conversationId, customerId: charla.customerId, messageId: suyo.id, waId: muestra.waId, esTexto: true, texto: suyo.text };
    const gratis = ahora.getTime() - suyo.createdAt.getTime() <= M.LIMITE_GRATIS_MS;
    const silencio = (ms: number) => tocaRetomar(suyo.createdAt, charla.messages[0].createdAt, ahora, ms, M.LIMITE_GRATIS_MS);

    // Quedó con fotos sin armar (se cortó, o se había llegado al tope del día).
    if (gratis && (muestra.estado === 'ESPERANDO_FOTOS' || muestra.estado === 'LISTA')) {
      const nuevas = await this.nuevasDe(muestra);
      const quietas = nuevas.length > 0 && ahora.getTime() - nuevas[nuevas.length - 1].fecha.getTime() > FOTO_SIN_ATENDER_MS;
      if (quietas && muestra.fotos.length < M.MAX_FOTOS && nuevas.length + muestra.fotos.length >= M.FOTOS_MINIMAS) {
        await this.armar(muestra, m, canal, false);
        return true;
      }
    }

    if (!esHoraDeRetomar(ahora) || cerroLaCharla(suyo.text)) return false;
    // Pidió la baja, o el equipo lo marcó «No contactar» o «Descartado» en Superadmin → Leads.
    const fuera = { OR: [{ bajaAt: { not: null } }, { estado: { in: ['NO_CONTACTAR' as const, 'DESCARTADO' as const] } }] };
    if (await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantesWaId(muestra.waId) }, ...fuera }, select: { id: true } })) return false;
    // Está en el medio de un alta sin la muestra: esa charla la sigue el alta.
    if (muestra.estado !== 'ACEPTADA' && (await this.alta?.enMedio(m))) return false;
    if (muestra.estado === 'NOMBRE' || muestra.estado === 'ESPERANDO_FOTOS') {
      if (muestra.avisoFotosAt || !silencio(M.SILENCIO_FOTOS_MS) || !(await this.tomar(muestra, 'avisoFotosAt', ahora))) return false;
      await canal.texto(m, muestra.estado === 'NOMBRE' ? M.RECORDAR_NOMBRE : M.recordarFotos({ tengo: (await this.fotosDe(muestra)).length, negocio: muestra.negocio }));
      return true;
    }
    if (!muestra.tiendaId || !muestra.venceAt) return false;
    const o = { negocio: muestra.negocio!, url: await this.urlDe(muestra.tiendaId), dias: this.dias };
    if (M.venceManana(muestra.venceAt, ahora)) {
      if (muestra.avisoVenceAt) return false;
      if (gratis) {
        if (!(await this.tomar(muestra, 'avisoVenceAt', ahora))) return false;
        await canal.botones(m, M.avisarQueVence(o), M.BOTONES_LISTA);
        return true;
      }
      const estado = await this.whatsapp.estadoPlantilla(muestra.businessId, MUESTRA_VENCE.nombre).catch(() => null);
      if (estado?.estado !== 'APPROVED' || !(await this.tomar(muestra, 'avisoVenceAt', ahora))) return false;
      const { componentes, texto } = mensajeDeVariante(MUESTRA_VENCE, { negocio: o.negocio, localidad: '', link: o.url });
      const externalId = await this.whatsapp.enviarPlantilla(muestra.businessId, muestra.waId, MUESTRA_VENCE.nombre, componentes);
      await this.prisma.message.create({ data: { conversationId: muestra.conversationId, sender: 'STORE', text: texto, channel: 'WHATSAPP', externalId, viaOrbi: true, deliveryStatus: 'sent' } });
      return true;
    }
    if (muestra.estado !== 'LISTA' || muestra.avisoListaAt || !silencio(M.SILENCIO_LISTA_MS) || !(await this.tomar(muestra, 'avisoListaAt', ahora))) return false;
    await canal.botones(m, M.preguntarQueLesParecio(o), M.BOTONES_LISTA);
    return true;
  }

  /** La marca va antes de mandar: si dos corridas se pisan, sale una sola vez. */
  private async tomar(muestra: MuestraWhatsapp, cual: 'avisoFotosAt' | 'avisoListaAt' | 'avisoVenceAt', ahora: Date): Promise<boolean> {
    const { count } = await this.prisma.muestraWhatsapp.updateMany({ where: { id: muestra.id, businessId: muestra.businessId, [cual]: null }, data: { [cual]: ahora } });
    return count > 0;
  }
}
