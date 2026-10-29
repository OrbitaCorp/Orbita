import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { describeError } from '../common/utils/describe-error.util';
import { LLM_ADAPTER_DUENO, type LlmAdapter, type LlmMessage } from '../orbi/llm/llm-adapter.interface';
import { WhatsappService } from './whatsapp.service';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappDuenosService, type MensajeDelDueno, type NumeroDelDueno } from './whatsapp-duenos';
import { WhatsappDuenoProductosService } from './whatsapp-dueno-productos';
import {
  ID_CAMBIAR, ID_COMO_BORRADOR, ID_PUBLICAR, MAX_FOTOS_POR_WHATSAPP, borradorVacio, borradorVigente, esConfirmacion, faltantes, resumenDelBorrador, type BorradorProducto,
} from './whatsapp-dueno-borrador';
import { HerramientasDelDueno } from './whatsapp-dueno-tools';
import { MENSAJE_CUPO_AGOTADO, MENSAJE_FALLA_TECNICA, MENSAJE_SIN_ENTENDER } from './whatsapp-dueno-prompt';
import { turnoDelDueno, type ResultadoDelTurno } from './whatsapp-dueno-turno';

// Orbi cuando le escribe el DUEÑO (un número vinculado, ver whatsapp-duenos.ts) para cargar un producto. Es otra conversación que la de
// los clientes: no se guarda en la bandeja de Mensajes ni la atiende el Orbi de atención al público.
//
// El dueño manda fotos y mensajes (de a uno, como se escribe en WhatsApp). Se espera unos segundos a que termine, se juntan las fotos
// y los textos, y la IA arma el borrador con herramientas que validan cada dato (whatsapp-dueno-tools.ts). Cuando está completo, el
// SISTEMA le muestra el resumen con botones; recién cuando toca "Publicar" o "Guardar borrador" se crea el producto, con el mismo
// servicio que usa el formulario del panel. La IA propone, el sistema valida y el dueño confirma.
//
// Corre DENTRO del pedido del webhook (Cloud Run no le da CPU a lo que queda corriendo después de contestar), por eso la espera es
// un sleep: al despertar mira si llegó otro mensaje y, si llegó, le deja el turno a ese.

const HISTORIAL = 16;
const AVISO_SIN_PACK_CADA_MS = 3600_000;
const TIPOS_QUE_ENTIENDE = new Set(['text', 'image', 'interactive', 'button']);
const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const tieneContenido = (b: BorradorProducto) =>
  b.fotos.length > 0 || b.nombre !== undefined || b.precio !== undefined || b.categoria !== undefined || b.stock !== undefined || b.descripcion !== undefined || b.porPedido !== undefined;

interface Entrante {
  id: string;
  tipo: string;
  texto: string;
  opcionId: string | null;
  adjuntos: unknown;
  createdAt: Date;
}

@Injectable()
export class WhatsappAsistenteDelDuenoService {
  private readonly logger = new Logger(WhatsappAsistenteDelDuenoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
    private readonly duenos: WhatsappDuenosService,
    private readonly bot: WhatsappBotService,
    private readonly productos: WhatsappDuenoProductosService,
    @Inject(LLM_ADAPTER_DUENO) private readonly llm: Pick<LlmAdapter, 'streamChat'>,
  ) {}

  /** Llamado por el webhook con lo que escribieron los números vinculados. Nunca tira: el webhook tiene que contestar 200. */
  async atender(mensajes: MensajeDelDueno[]): Promise<void> {
    const porNumero = new Map<string, MensajeDelDueno[]>();
    for (const m of mensajes) porNumero.set(m.numero.id, [...(porNumero.get(m.numero.id) ?? []), m]);
    for (const grupo of porNumero.values()) {
      try {
        await this.atenderNumero(grupo);
      } catch (e) {
        this.logger.error(`No se pudo atender al dueño (${grupo[0].businessId}): ${describeError(e)}`);
      }
    }
  }

  private async atenderNumero(grupo: MensajeDelDueno[]): Promise<void> {
    const { businessId, numero } = grupo[0];

    // 1. Se guardan los mensajes nuevos. Meta reintenta si no recibe el 200 a tiempo: el que ya está guardado no se procesa de nuevo.
    const guardados: Entrante[] = [];
    for (const m of grupo) {
      const g = await this.guardarEntrante(businessId, numero, m);
      if (g) guardados.push(g);
    }
    if (guardados.length === 0) return;

    // 2. Se espera a que termine de escribir; si llegó otro mensaje, ese aviso se encarga (con todo el contexto).
    const espera = Number(this.config.get<string>('WHATSAPP_DUENO_ESPERA_MS') ?? 3500);
    if (espera > 0) await dormir(espera);
    const ultimaEntrada = guardados.reduce((a, g) => (g.createdAt > a ? g.createdAt : a), guardados[0].createdAt);
    const masNuevo = await this.prisma.whatsappOwnerMessage.findFirst({ where: { businessId, ownerNumberId: numero.id, direction: 'IN', createdAt: { gt: ultimaEntrada } }, select: { id: true } });
    if (masNuevo) return;

    // 3. Se "reclaman" los pendientes: si dos avisos corren a la vez, uno solo los procesa.
    const pendientes = await this.prisma.whatsappOwnerMessage.findMany({
      where: { businessId, ownerNumberId: numero.id, direction: 'IN', procesadoAt: null },
      orderBy: { createdAt: 'asc' },
    });
    if (pendientes.length === 0) return;
    const reclamo = await this.prisma.whatsappOwnerMessage.updateMany({ where: { businessId, id: { in: pendientes.map((p) => p.id) }, procesadoAt: null }, data: { procesadoAt: new Date() } });
    if (reclamo.count === 0) return;

    const actual = await this.prisma.whatsappOwnerNumber.findFirst({ where: { id: numero.id, businessId } });
    if (!actual) return; // lo desvincularon mientras tanto
    const entrantes: Entrante[] = pendientes.map((p) => ({ id: p.id, tipo: p.tipo, texto: p.texto, opcionId: p.opcionId, adjuntos: p.adjuntos, createdAt: p.createdAt }));
    const respuesta = (texto: string) => this.contestar(businessId, actual, texto, ultimaEntrada);

    // 4. Función del paquete Avanzado y cupo del mes.
    if (!(await this.bot.tienePack(businessId))) {
      if (!actual.lastReplyAt || Date.now() - actual.lastReplyAt.getTime() > AVISO_SIN_PACK_CADA_MS) await respuesta('Cargar productos desde WhatsApp es una función del paquete Avanzado. Cuando lo tengas activo, podés mandarme las fotos y los datos desde acá.');
      return;
    }
    const cfg = await this.prisma.whatsappBotConfig.findUnique({ where: { businessId }, select: { topeCreditos: true } });
    const cupo = await this.bot.cupo(businessId, cfg?.topeCreditos ?? null);
    if (cupo.usados >= cupo.limite) {
      await respuesta(MENSAJE_CUPO_AGOTADO);
      return;
    }

    // 5. Audios, videos, documentos…: por ahora solo se entienden el texto y las fotos.
    if (entrantes.every((e) => !TIPOS_QUE_ENTIENDE.has(e.tipo))) {
      await respuesta('Por ahora solo entiendo texto y fotos. Mandame el nombre, el precio y las fotos del producto 🙏');
      return;
    }

    const negocio = await this.prisma.business.findFirst({ where: { id: businessId }, select: { name: true, subdomain: true } });
    if (!negocio) return;
    const vidriera = await this.productos.esVidriera(businessId);
    let borrador = borradorVigente(actual.borrador) ?? borradorVacio();

    // 6. Las fotos que llegaron se suman al borrador (hasta el tope).
    let fotosNuevas = 0;
    let fotosDeMas = 0;
    for (const e of entrantes) {
      for (const url of fotosDe(e.adjuntos)) {
        if (borrador.fotos.length >= MAX_FOTOS_POR_WHATSAPP) fotosDeMas++;
        else {
          borrador = { ...borrador, fotos: [...borrador.fotos, { url }], fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() };
          fotosNuevas++;
        }
      }
    }

    // 7. Un botón (o un "sí") con el resumen a la vista se resuelve sin pasar por la IA.
    const ultimo = entrantes[entrantes.length - 1];
    const resumenVigente = borrador.fase === 'CONFIRMANDO' && fotosNuevas === 0 && faltantes(borrador, { vidriera }).length === 0;
    if (resumenVigente && (ultimo.opcionId === ID_PUBLICAR || (!ultimo.opcionId && esConfirmacion(ultimo.texto)))) {
      await this.finalizar(businessId, actual, borrador, true, negocio.subdomain, respuesta);
      return;
    }
    if (resumenVigente && ultimo.opcionId === ID_COMO_BORRADOR) {
      await this.finalizar(businessId, actual, borrador, false, negocio.subdomain, respuesta);
      return;
    }
    if (ultimo.opcionId === ID_CAMBIAR && borrador.fase === 'CONFIRMANDO') {
      borrador = { ...borrador, fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() };
      await this.guardarBorrador(businessId, actual.id, borrador);
      await respuesta('Dale, ¿qué querés cambiar? Decime el dato nuevo (por ejemplo: "el precio es 50 mil", "sacá la foto 2" o "cambiá el nombre a…").');
      return;
    }

    // 8. La IA arma o corrige el borrador.
    const herramientas = new HerramientasDelDueno(borrador, {
      categorias: () => this.productos.cargarCategorias(businessId),
      crearCategoria: (nombre) => this.productos.crearCategoria(businessId, nombre),
      vidriera,
    });
    const inicio = Date.now();
    let turno: ResultadoDelTurno;
    try {
      const historial = await this.historial(businessId, actual.id);
      const categorias = (await this.productos.cargarCategorias(businessId)).map((c) => c.name);
      const hayTexto = entrantes.some((e) => e.texto.trim() !== '' && !e.opcionId && e.tipo !== 'interactive' && e.tipo !== 'button');
      turno = await turnoDelDueno({
        llm: this.llm, modelo: this.config.get<string>('ORBI_MODEL_DUENO') ?? undefined, herramientas, historial, hayTexto,
        tienda: negocio.name, nombreDelDueno: actual.nombre, vidriera, categorias, fotosNuevas,
      });
    } catch (e) {
      this.logger.error(`La IA falló al armar un producto (${businessId}): ${describeError(e)}`);
      // Las fotos que llegaron no se pierden.
      await this.guardarBorrador(businessId, actual.id, herramientas.borrador);
      await this.registrarTurno(businessId, { status: 'error', errorCategory: 'modelo', latencyMs: Date.now() - inicio });
      await respuesta(MENSAJE_FALLA_TECNICA);
      return;
    }

    borrador = herramientas.borrador;
    await this.guardarBorrador(businessId, actual.id, herramientas.descartado ? null : borrador);
    await this.registrarTurno(businessId, { status: 'ok', latencyMs: Date.now() - inicio, ...turno.metricas });

    const avisoDeFotos = fotosDeMas > 0 ? `\n\nOjo: por WhatsApp entran hasta ${MAX_FOTOS_POR_WHATSAPP} fotos por producto; las ${fotosDeMas} de más no las guardé.` : '';
    if (herramientas.pidioResumen) await this.enviarResumen(businessId, actual, borrador, ultimaEntrada, avisoDeFotos);
    else await respuesta(`${turno.texto.trim() || MENSAJE_SIN_ENTENDER}${avisoDeFotos}`);
  }

  // ── Crear el producto ──────────────────────────────────────────────────────

  /** El dueño confirmó. Se "reclama" el borrador (tocar dos veces el botón no crea dos productos) y se crea con el servicio del formulario. */
  private async finalizar(businessId: string, numero: NumeroDelDueno, borrador: BorradorProducto, publicar: boolean, subdominio: string, respuesta: (t: string) => Promise<void>) {
    const reclamado = await this.prisma.whatsappOwnerNumber.updateMany({
      where: { id: numero.id, businessId, borrador: { not: Prisma.DbNull } },
      data: { borrador: Prisma.DbNull, borradorAt: null },
    });
    if (reclamado.count === 0) {
      await respuesta('Ese producto ya se cargó o se descartó.');
      return;
    }
    const r = await this.productos.crear(businessId, borrador, publicar);
    if (!r.ok) {
      // No se perdió nada: el borrador vuelve para corregirlo.
      await this.guardarBorrador(businessId, numero.id, { ...borrador, fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() });
      await respuesta(`No pude crear el producto: ${r.error}\n\nDecime cómo lo arreglamos (por ejemplo, cambiá el nombre o el dato que falle) o cargalo desde Productos en el panel.`);
      return;
    }
    const fotos = r.fotosTotal === 0 ? '' : r.fotosSubidas === r.fotosTotal ? ` con ${r.fotosTotal} foto${r.fotosTotal === 1 ? '' : 's'}` : `. Ojo: solo pude guardar ${r.fotosSubidas} de ${r.fotosTotal} fotos, sumá el resto desde el panel`;
    const donde = r.estado === 'PUBLISHED' ? `ya está publicado en tu tienda${fotos}.\nVerlo: https://${subdominio}.orbita.site/p/${r.id.slice(0, 8)}` : `quedó guardado como borrador${fotos}. Lo ves en Productos, en el panel, y lo publicás cuando quieras.`;
    await respuesta(`Listo ✅ *${borrador.nombre}* ${donde}\n\n¿Cargamos otro? Mandame las fotos y los datos.`);
  }

  // ── Mensajes ───────────────────────────────────────────────────────────────

  private async guardarEntrante(businessId: string, numero: NumeroDelDueno, m: MensajeDelDueno): Promise<Entrante | null> {
    if (await this.prisma.whatsappOwnerMessage.findUnique({ where: { externalId: m.messageId }, select: { id: true } })) return null;
    const url = m.tipo === 'image' && m.mediaId ? await this.whatsapp.guardarFotoDelDueno(businessId, m.mediaId) : null;
    const texto = m.texto ?? (url ? '' : m.tipo === 'image' ? '[Foto que no se pudo bajar]' : '');
    const fila = await this.prisma.whatsappOwnerMessage.create({
      data: { businessId, ownerNumberId: numero.id, externalId: m.messageId, direction: 'IN', tipo: m.tipo, texto, opcionId: m.opcionId ?? null, adjuntos: url ? [{ tipo: 'image', url }] : Prisma.DbNull },
    });
    return { id: fila.id, tipo: m.tipo, texto, opcionId: m.opcionId ?? null, adjuntos: fila.adjuntos, createdAt: fila.createdAt };
  }

  private async guardarSaliente(businessId: string, numero: NumeroDelDueno, texto: string, externalId: string | null): Promise<void> {
    await this.prisma.whatsappOwnerMessage.create({
      data: { businessId, ownerNumberId: numero.id, externalId, direction: 'OUT', tipo: 'text', texto, procesadoAt: new Date() },
    });
  }

  private async contestar(businessId: string, numero: NumeroDelDueno, texto: string, ultimaEntrada: Date): Promise<void> {
    try {
      const id = await this.whatsapp.responderAlNumero(businessId, numero.waId, texto, ultimaEntrada);
      await this.guardarSaliente(businessId, numero, texto, id);
      await this.duenos.registrarRespuesta(businessId, numero.id);
    } catch (e) {
      this.logger.warn(`No se pudo contestar al dueño (${businessId}): ${describeError(e)}`);
    }
  }

  /** El resumen del producto con los botones "Publicar", "Guardar borrador" y "Cambiar" (o, si WhatsApp no deja los botones, en texto). */
  private async enviarResumen(businessId: string, numero: NumeroDelDueno, borrador: BorradorProducto, ultimaEntrada: Date, extra: string): Promise<void> {
    const resumen = resumenDelBorrador(borrador);
    const enTexto = `${resumen}\n\nRespondé *sí* para publicarlo, o decime qué cambiar.${extra}`;
    const interactivo = {
      type: 'button',
      body: { text: `${resumen}${extra}`.slice(0, 1024) },
      action: {
        buttons: [
          { type: 'reply', reply: { id: ID_PUBLICAR, title: 'Publicar' } },
          { type: 'reply', reply: { id: ID_COMO_BORRADOR, title: 'Guardar borrador' } },
          { type: 'reply', reply: { id: ID_CAMBIAR, title: 'Cambiar' } },
        ],
      },
    };
    try {
      const id = await this.whatsapp.enviarInteractivoAlNumero(businessId, numero.waId, interactivo, ultimaEntrada);
      await this.guardarSaliente(businessId, numero, resumen, id);
      await this.duenos.registrarRespuesta(businessId, numero.id);
    } catch (e) {
      this.logger.warn(`WhatsApp no aceptó los botones del producto (${businessId}); va en texto: ${describeError(e)}`);
      await this.contestar(businessId, numero, enTexto, ultimaEntrada);
    }
  }

  private async guardarBorrador(businessId: string, id: string, b: BorradorProducto | null): Promise<void> {
    const vacio = !b || !tieneContenido(b);
    await this.prisma.whatsappOwnerNumber.updateMany({
      where: { id, businessId },
      data: vacio ? { borrador: Prisma.DbNull, borradorAt: null } : { borrador: b as unknown as Prisma.InputJsonValue, borradorAt: new Date() },
    });
  }

  /** La charla reciente (del dueño y de Orbi), para que la IA tenga el hilo. Mensajes seguidos del mismo lado se juntan en uno. */
  private async historial(businessId: string, ownerNumberId: string): Promise<LlmMessage[]> {
    const filas = await this.prisma.whatsappOwnerMessage.findMany({ where: { businessId, ownerNumberId }, orderBy: { createdAt: 'desc' }, take: HISTORIAL });
    const mensajes: LlmMessage[] = [];
    for (const f of filas.reverse()) {
      const fotos = fotosDe(f.adjuntos).length;
      const texto = [f.texto, fotos > 0 ? `[mandó ${fotos === 1 ? 'una foto' : `${fotos} fotos`}]` : ''].filter(Boolean).join(' ') || (f.opcionId ? `[tocó ${etiquetaDeLaOpcion(f.opcionId)}]` : '');
      if (!texto) continue;
      const role = f.direction === 'IN' ? 'user' : 'assistant';
      const anterior = mensajes[mensajes.length - 1];
      if (anterior && anterior.role === role) anterior.content = `${anterior.content}\n${texto}`;
      else mensajes.push({ role, content: texto });
    }
    while (mensajes.length > 0 && mensajes[0].role !== 'user') mensajes.shift();
    return mensajes;
  }

  /** El gasto de cada turno queda con el del resto de Orbi en WhatsApp (cuenta para el cupo del mes). */
  private async registrarTurno(
    businessId: string,
    t: { status: 'ok' | 'error'; latencyMs: number; errorCategory?: string; rounds?: number; toolsUsed?: string[]; model?: string; provider?: string; promptTokens?: number; completionTokens?: number; costUsd?: number; credits?: number },
  ): Promise<void> {
    try {
      await this.prisma.whatsappBotTurn.create({
        data: {
          businessId, conversationId: null, status: t.status, rounds: t.rounds ?? 0, toolsUsed: t.toolsUsed ?? [], model: t.model ?? null, provider: t.provider ?? null,
          promptTokens: t.promptTokens ?? null, completionTokens: t.completionTokens ?? null, costUsd: t.costUsd ?? null, credits: t.credits ?? 0, latencyMs: t.latencyMs, errorCategory: t.errorCategory ?? null,
        },
      });
    } catch (e) {
      this.logger.warn(`No se pudo anotar el turno del dueño: ${describeError(e)}`);
    }
  }
}

function fotosDe(adjuntos: unknown): string[] {
  return Array.isArray(adjuntos) ? adjuntos.filter((a): a is { tipo: string; url: string } => !!a && typeof a === 'object' && (a as { tipo?: unknown }).tipo === 'image' && typeof (a as { url?: unknown }).url === 'string').map((a) => a.url) : [];
}

function etiquetaDeLaOpcion(id: string): string {
  return id === ID_PUBLICAR ? 'Publicar' : id === ID_COMO_BORRADOR ? 'Guardar borrador' : id === ID_CAMBIAR ? 'Cambiar' : 'una opción';
}
