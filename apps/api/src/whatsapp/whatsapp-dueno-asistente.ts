import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type WhatsappOwnerNumber } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CuotaService } from '../common/cuota/cuota.service';
import { describeError } from '../common/utils/describe-error.util';
import { LLM_ADAPTER_DUENO, type LlmAdapter, type LlmMessage } from '../orbi/llm/llm-adapter.interface';
import { OrbiParaElDuenoService, type PropuestaParaElDueno } from '../orbi/whatsapp/orbi-para-el-dueno.service';
import { WhatsappService } from './whatsapp.service';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappRuteoService } from './whatsapp-ruteo.service';
import { ID_ELEGIR_TIENDA, WhatsappDuenosService, type MensajeDelDueno, type NumeroDelDueno } from './whatsapp-duenos';
import { WhatsappDuenoProductosService } from './whatsapp-dueno-productos';
import { MAX_BYTES_EXCEL, WhatsappDuenoImportacionService, textoDelResultado, type ImportacionPendiente } from './whatsapp-dueno-importacion';
import { pareceTablaPegada } from '../products/importacion/excel-productos';
import {
  ID_CAMBIAR, ID_COMO_BORRADOR, ID_FOTOS_NO, ID_FOTOS_OK, ID_PUBLICAR, MAX_FOTOS_POR_WHATSAPP, autoAsignarFotos, borradorVacio, borradorVigente, esConfirmacion, faltantes, resumenDelBorrador,
  type BorradorProducto,
} from './whatsapp-dueno-borrador';
import { HerramientasDelDueno } from './whatsapp-dueno-tools';
import { gracias, tipoDeFeedback } from './whatsapp-dueno-feedback';
import { SupportService } from '../support/support.service';
import { MENSAJE_CUPO_AGOTADO, MENSAJE_FALLA_TECNICA, MENSAJE_SIN_ENTENDER } from './whatsapp-dueno-prompt';
import { turnoDelDueno, type ResultadoDelTurno } from './whatsapp-dueno-turno';

// Orbi cuando le escribe el DUEÑO (un número vinculado, ver whatsapp-duenos.ts) para manejar su tienda. Es otra conversación que
// la de los clientes: no se guarda en la bandeja de Mensajes ni la atiende el Orbi de atención al público. Le puede escribir al
// número de su propia tienda (paquete Avanzado) o al de Órbita (`canalId` distinto de `businessId`), y en los dos es lo mismo:
//
// - Fotos o "cargar producto": se arma el producto nuevo en un borrador (whatsapp-dueno-tools.ts). Cuando está completo, el
//   SISTEMA le muestra el resumen con botones; recién cuando toca "Publicar" o "Guardar borrador" se crea, con el mismo servicio
//   que usa el formulario del panel.
// - Un Excel (.xlsx o .csv) o filas pegadas de una planilla: se leen con la lógica de Importar del panel, se le muestra el
//   resumen y recién con "Importar" se crean (whatsapp-dueno-importacion.ts).
// - Todo lo demás (precios, stock, descuentos, cupones, pedidos, ventas): el MISMO Orbi del panel, con sus herramientas, permisos
//   y cuota (OrbiParaElDuenoService). Cada cambio le llega como un mensaje con "Confirmar" y "Cancelar".
//
// La IA propone, el sistema valida y el dueño confirma: nada se escribe sin que toque un botón (o diga "sí" al resumen).
//
// Corre DENTRO del pedido del webhook (Cloud Run no le da CPU a lo que queda corriendo después de contestar), por eso la espera es
// un sleep: al despertar mira si llegó otro mensaje y, si llegó, le deja el turno a ese.

const HISTORIAL = 16;
const AVISO_SIN_PACK_CADA_MS = 3600_000;
/** Por el número de Órbita no hay cupo del paquete: el armado de productos tiene este tope diario por tienda. */
const TURNOS_DE_ARMADO_POR_DIA = 150;
/** El resumen de una importación o de un cambio vale este tiempo: después hay que volver a pedirlo. */
const VIGENCIA_DEL_RESUMEN_MS = 30 * 60_000;
const TIPOS_QUE_ENTIENDE = new Set(['text', 'image', 'interactive', 'button', 'document']);
const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const ID_CONFIRMAR = 'dueno-ok:';
export const ID_CANCELAR = 'dueno-no:';
export const ID_IMPORTAR = 'dueno-importar';
export const ID_NO_IMPORTAR = 'dueno-no-importar';

const tieneContenido = (b: BorradorProducto) =>
  b.fotos.length > 0 || b.nombre !== undefined || b.precio !== undefined || b.categoria !== undefined || b.stock !== undefined || b.descripcion !== undefined || b.porPedido !== undefined || b.variantes !== undefined || b.caracteristicas !== undefined;

/** "Cargar producto", "subir un producto nuevo", "quiero agregar un producto"…: va al armado con fotos, no a Orbi del panel. */
export const esPedidoDeCarga = (t: string): boolean =>
  /\b(carg\w*|sub\w*|agreg\w*|crea\w*|publica\w*|nuevo)\b[^.?!\n]{0,25}\bproductos?\b/i.test(t) && !/\b(import|excel|planilla|varios|muchos|masiv)/i.test(t);

export const esCambiarDeTienda = (t: string): boolean => /\b(cambiar|otra|elegir|cambi[aá])\b\s*(de\s+)?(la\s+)?tienda\b/i.test(t);

const esImportar = (t: string): boolean => /^\s*(importar|importalos|importá|dale importar|s[ií],? importar)\s*[.!]*\s*$/i.test(t);

interface Entrante {
  id: string;
  externalId: string | null;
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
    @Optional() private readonly importacion?: WhatsappDuenoImportacionService,
    @Optional() private readonly orbi?: OrbiParaElDuenoService,
    @Optional() private readonly ruteo?: WhatsappRuteoService,
    @Optional() private readonly cuota?: CuotaService,
    @Optional() private readonly soporte?: SupportService,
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
    const canalId = grupo[0].canalId ?? businessId;
    const porOrbita = canalId !== businessId;
    const tiendas = grupo[grupo.length - 1].tiendas ?? [];

    // 1. Se guardan los mensajes nuevos. Meta reintenta si no recibe el 200 a tiempo: el que ya está guardado no se procesa de nuevo.
    const guardados: Entrante[] = [];
    for (const m of grupo) {
      const g = await this.guardarEntrante(businessId, canalId, numero, m);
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
    const entrantes: Entrante[] = pendientes.map((p) => ({ id: p.id, externalId: p.externalId, tipo: p.tipo, texto: p.texto, opcionId: p.opcionId, adjuntos: p.adjuntos, createdAt: p.createdAt }));
    const c: Charla = { businessId, canalId, numero: actual, ultimaEntrada };
    const respuesta = (texto: string, opcionId?: string) => this.contestar(c, texto, opcionId);
    const ultimo = entrantes[entrantes.length - 1];

    // 4. Por el número de su tienda es una función del paquete Avanzado. Por el de Órbita, no.
    if (!porOrbita && !(await this.bot.tienePack(businessId))) {
      if (!actual.lastReplyAt || Date.now() - actual.lastReplyAt.getTime() > AVISO_SIN_PACK_CADA_MS) await respuesta('Manejar la tienda desde WhatsApp es una función del paquete Avanzado. Cuando lo tengas activo, podés escribirme desde acá.');
      return;
    }

    // 5. Cambiar de tienda (solo por el número de Órbita, si el número es dueño de varias).
    if (ultimo.opcionId?.startsWith(ID_ELEGIR_TIENDA)) {
      const negocio = await this.prisma.business.findFirst({ where: { id: businessId }, select: { name: true } });
      await respuesta(`Listo, ahora estás manejando *${negocio?.name ?? 'tu tienda'}*. ¿Qué necesitás?`);
      return;
    }
    if (tiendas.length > 1 && entrantes.some((e) => esCambiarDeTienda(e.texto))) {
      await this.enviarTiendas(c, tiendas);
      return;
    }

    // 6. Botones de un cambio que propuso Orbi, y de una importación.
    if (ultimo.opcionId?.startsWith(ID_CONFIRMAR) || ultimo.opcionId?.startsWith(ID_CANCELAR)) {
      await this.resolverPropuesta(c, ultimo.opcionId);
      return;
    }
    if (ultimo.opcionId === ID_NO_IMPORTAR) {
      await this.prisma.whatsappOwnerNumber.updateMany({ where: { id: actual.id, businessId }, data: { importacion: Prisma.DbNull, importacionAt: null } });
      await respuesta('Listo, no importé nada.');
      return;
    }
    if (ultimo.opcionId === ID_IMPORTAR || (!ultimo.opcionId && esImportar(ultimo.texto) && importacionVigente(actual))) {
      await this.importar(c);
      return;
    }

    // 7. Audios, videos, stickers…: por ahora no.
    if (entrantes.every((e) => !TIPOS_QUE_ENTIENDE.has(e.tipo))) {
      await respuesta('Por ahora entiendo texto, fotos y archivos de Excel. Escribime lo que necesitás 🙏');
      return;
    }

    // 8. Un Excel (o un .csv) o filas pegadas de una planilla: importación masiva.
    const documento = [...entrantes].reverse().map((e) => documentoDe(e.adjuntos)).find(Boolean);
    if (documento) {
      await this.leerImportacion(c, documento);
      return;
    }
    const textoJunto = entrantes.filter((e) => !e.opcionId && e.texto.trim()).map((e) => e.texto).join('\n');
    if (pareceTablaPegada(textoJunto)) {
      await this.leerImportacion(c, { texto: textoJunto });
      return;
    }

    // Un botón de una plantilla ("Quiero pagar" del aviso de prueba vencida) llega como texto: se mira antes del armado,
    // que con un producto a medio cargar lo tomaría como parte del producto.
    if (ultimo.tipo === 'button' && (await this.atenderAtajo(c, ultimo, ultimo.texto))) return;

    // 9. Fotos, un producto a medio armar, sus botones o "cargar producto": el armado del producto nuevo.
    const borradorActivo = borradorVigente(actual.borrador);
    const armando =
      entrantes.some((e) => fotosDe(e.adjuntos).length > 0) ||
      (!!borradorActivo && tieneContenido(borradorActivo)) ||
      [ID_PUBLICAR, ID_COMO_BORRADOR, ID_CAMBIAR, ID_FOTOS_OK, ID_FOTOS_NO].includes(ultimo.opcionId ?? '') ||
      esPedidoDeCarga(textoJunto) ||
      !this.orbi;
    if (armando) {
      await this.armarProducto(c, entrantes, porOrbita);
      return;
    }

    // 10. "Sí" a un cambio que Orbi acaba de proponer (si no tocó el botón).
    if (!ultimo.opcionId && esConfirmacion(ultimo.texto)) {
      const propuesta = await this.ultimaPropuesta(c);
      if (propuesta) {
        await this.resolverPropuesta(c, `${ID_CONFIRMAR}${propuesta}`);
        return;
      }
    }

    // 11. Lo demás: Orbi del panel.
    await this.gestionar(c, entrantes, textoJunto);
  }

  // ── Manejar la tienda: Orbi del panel ──────────────────────────────────────

  private async gestionar(c: Charla, entrantes: Entrante[], texto: string): Promise<void> {
    if (!this.orbi) return;
    const ultimo = entrantes[entrantes.length - 1];
    if (!texto.trim()) {
      await this.contestar(c, MENSAJE_SIN_ENTENDER);
      return;
    }
    // Por el número de Órbita, pagar el plan y el acceso al panel los resuelve la empresa (alta por WhatsApp).
    if (await this.atenderAtajo(c, ultimo, texto)) return;
    // Un error o una idea sobre Órbita: queda en Soporte del superadmin y se avisa por mail. Una sugerencia termina acá;
    // un error sigue a Orbi, que a lo mejor lo resuelve en el momento ("no me deja cargar" puede ser un dato que falta).
    const feedback = tipoDeFeedback(texto);
    if (feedback && this.soporte) {
      const numero = await this.soporte.desdeWhatsapp(c.businessId, c.numero.waId, texto, feedback).catch((e) => {
        this.logger.warn(`No se pudo anotar el reporte de ${c.businessId}: ${e instanceof Error ? e.message : e}`);
        return null;
      });
      if (numero) {
        await this.contestar(c, gracias(feedback, numero));
        if (feedback === 'sugerencia') return;
      }
    }
    if (ultimo.externalId) await this.whatsapp.mostrarEscribiendo(c.canalId, ultimo.externalId);
    const historial = await this.historial(c.businessId, c.numero.id);
    while (historial.length > 0 && historial[historial.length - 1].role === 'user') historial.pop(); // lo de ahora va en `mensaje`
    const turno = await this.orbi.turno({ businessId: c.businessId, memberId: c.numero.createdBy ?? null, mensaje: texto, historial });
    if (turno.texto) await this.contestar(c, turno.texto);
    for (const p of turno.propuestas) await this.enviarPropuesta(c, p);
    if (!turno.texto && turno.propuestas.length === 0) await this.contestar(c, 'No logré entenderte. ¿Me lo decís de otra forma?');
  }

  /** Lo que resuelve la empresa y no la tienda (solo por el número de Órbita). Devuelve si lo contestó. */
  private async atenderAtajo(c: Charla, ultimo: Entrante, texto: string): Promise<boolean> {
    if (c.canalId === c.businessId || !this.ruteo) return false;
    const atajo = await this.ruteo.atajoDelDueno(c.businessId, c.numero.waId, { texto, ...(ultimo.opcionId ? { opcionId: ultimo.opcionId } : {}) });
    if (!atajo) return false;
    for (const t of atajo) await this.contestar(c, t);
    return true;
  }

  /** Cada cambio que propuso Orbi, con "Confirmar" y "Cancelar". El botón lleva solo el id: lo que se aplica vive en el servidor. */
  private async enviarPropuesta(c: Charla, p: PropuestaParaElDueno): Promise<void> {
    const interactivo = {
      type: 'button',
      body: { text: p.resumen.slice(0, 1024) },
      action: {
        buttons: [
          { type: 'reply', reply: { id: `${ID_CONFIRMAR}${p.actionId}`, title: 'Confirmar' } },
          { type: 'reply', reply: { id: `${ID_CANCELAR}${p.actionId}`, title: 'Cancelar' } },
        ],
      },
    };
    await this.enviarInteractivo(c, interactivo, p.resumen, `${ID_CONFIRMAR}${p.actionId}`, `${p.resumen}\n\nRespondé *sí* para confirmarlo.`);
  }

  private async resolverPropuesta(c: Charla, opcionId: string): Promise<void> {
    if (!this.orbi) return;
    const confirmar = opcionId.startsWith(ID_CONFIRMAR);
    const actionId = opcionId.slice((confirmar ? ID_CONFIRMAR : ID_CANCELAR).length);
    const memberId = c.numero.createdBy ?? null;
    const mensaje = confirmar ? (await this.orbi.confirmar(actionId, c.businessId, memberId)).mensaje : await this.orbi.cancelar(actionId, c.businessId, memberId);
    await this.contestar(c, mensaje);
  }

  /** El id del último cambio que propuso Orbi en esta charla, si es reciente y no hubo nada en el medio. */
  private async ultimaPropuesta(c: Charla): Promise<string | null> {
    const ultimoSaliente = await this.prisma.whatsappOwnerMessage.findFirst({
      where: { businessId: c.businessId, ownerNumberId: c.numero.id, direction: 'OUT' },
      orderBy: { createdAt: 'desc' },
      select: { opcionId: true, createdAt: true },
    });
    if (!ultimoSaliente?.opcionId?.startsWith(ID_CONFIRMAR) || Date.now() - ultimoSaliente.createdAt.getTime() > VIGENCIA_DEL_RESUMEN_MS) return null;
    return ultimoSaliente.opcionId.slice(ID_CONFIRMAR.length);
  }

  private async enviarTiendas(c: Charla, tiendas: NonNullable<MensajeDelDueno['tiendas']>): Promise<void> {
    const interactivo = {
      type: 'list',
      body: { text: '¿Qué tienda querés manejar?' },
      action: {
        button: 'Elegir tienda',
        sections: [{ title: 'Tus tiendas', rows: tiendas.slice(0, 10).map((t) => ({ id: `${ID_ELEGIR_TIENDA}${t.numeroId}`, title: t.nombre.slice(0, 24) })) }],
      },
    };
    const enTexto = `Tus tiendas: ${tiendas.map((t) => t.nombre).join(', ')}. Para cambiar, tocá "Elegir tienda".`;
    await this.enviarInteractivo(c, interactivo, '¿Qué tienda querés manejar?', null, enTexto);
  }

  // ── Importar muchos productos ──────────────────────────────────────────────

  private async leerImportacion(c: Charla, fuente: { mediaId: string; nombre: string } | { texto: string }): Promise<void> {
    if (!this.importacion) return;
    let lectura: Awaited<ReturnType<WhatsappDuenoImportacionService['leer']>>;
    if ('texto' in fuente) {
      lectura = await this.importacion.leer(c.businessId, { texto: fuente.texto });
    } else {
      if (!/\.(xlsx|csv|txt)$/i.test(fuente.nombre)) {
        await this.contestar(c, 'Ese archivo no lo puedo leer. Para importar productos mandame el Excel de la plantilla (.xlsx) o un .csv. La plantilla la bajás desde Productos → Importar en el panel.');
        return;
      }
      const archivo = await this.whatsapp.bajarDocumentoDelDueno(c.canalId, fuente.mediaId, MAX_BYTES_EXCEL);
      if (!archivo) {
        await this.contestar(c, `No pude bajar el archivo (tiene que pesar menos de ${MAX_BYTES_EXCEL / 1024 / 1024} MB). Probá mandarlo de nuevo.`);
        return;
      }
      lectura = await this.importacion.leer(c.businessId, { archivo, nombre: fuente.nombre });
    }
    if (!lectura.ok) {
      await this.contestar(c, lectura.error);
      return;
    }
    await this.prisma.whatsappOwnerNumber.updateMany({
      where: { id: c.numero.id, businessId: c.businessId },
      data: { importacion: lectura.pendiente as unknown as Prisma.InputJsonValue, importacionAt: new Date() },
    });
    const interactivo = {
      type: 'button',
      body: { text: lectura.resumen.slice(0, 1024) },
      action: {
        buttons: [
          { type: 'reply', reply: { id: ID_IMPORTAR, title: 'Importar' } },
          { type: 'reply', reply: { id: ID_NO_IMPORTAR, title: 'Cancelar' } },
        ],
      },
    };
    await this.enviarInteractivo(c, interactivo, lectura.resumen, null, `${lectura.resumen}\n\nRespondé *importar* para cargarlos.`);
  }

  /** Tocó "Importar": se "reclama" la importación (tocar dos veces no importa dos veces) y se crean los productos. */
  private async importar(c: Charla): Promise<void> {
    if (!this.importacion) return;
    const fila = await this.prisma.whatsappOwnerNumber.findFirst({ where: { id: c.numero.id, businessId: c.businessId }, select: { importacion: true, importacionAt: true } });
    const pendiente = fila && importacionVigente(fila) ? (fila.importacion as unknown as ImportacionPendiente) : null;
    const reclamado = pendiente
      ? await this.prisma.whatsappOwnerNumber.updateMany({ where: { id: c.numero.id, businessId: c.businessId, importacion: { not: Prisma.DbNull } }, data: { importacion: Prisma.DbNull, importacionAt: null } })
      : { count: 0 };
    if (!pendiente || reclamado.count === 0) {
      await this.contestar(c, 'Esa importación ya se hizo o venció. Mandame el archivo de nuevo si querés importarlo.');
      return;
    }
    await this.contestar(c, `Importando ${pendiente.productos.length} producto${pendiente.productos.length === 1 ? '' : 's'}… te aviso cuando termine.`);
    const r = await this.importacion.importar(c.businessId, pendiente);
    const negocio = await this.prisma.business.findFirst({ where: { id: c.businessId }, select: { subdomain: true } });
    await this.contestar(c, textoDelResultado(r, negocio?.subdomain ?? ''));
  }

  // ── Cargar un producto nuevo (armado con fotos) ────────────────────────────

  private async armarProducto(c: Charla, entrantes: Entrante[], porOrbita: boolean): Promise<void> {
    const { businessId, numero: actual } = c;
    const respuesta = (texto: string) => this.contestar(c, texto);

    // Cupo: por el número de su tienda, el de Orbi en WhatsApp del paquete; por el de Órbita, un tope diario por tienda.
    if (!porOrbita) {
      const cfg = await this.prisma.whatsappBotConfig.findUnique({ where: { businessId }, select: { topeCreditos: true } });
      const cupo = await this.bot.cupo(businessId, cfg?.topeCreditos ?? null);
      if (cupo.usados >= cupo.limite) {
        await respuesta(MENSAJE_CUPO_AGOTADO);
        return;
      }
    } else if (this.cuota && !(await this.cuota.consumir(`whatsapp-dueno:${businessId}`, TURNOS_DE_ARMADO_POR_DIA))) {
      await respuesta('Llegaste al máximo de productos por WhatsApp por hoy. Mañana se renueva; mientras, podés cargarlos desde Productos en el panel.');
      return;
    }

    const negocio = await this.prisma.business.findFirst({ where: { id: businessId }, select: { name: true, subdomain: true } });
    if (!negocio) return;
    const vidriera = await this.productos.esVidriera(businessId);
    let borrador = borradorVigente(actual.borrador) ?? borradorVacio();

    // Las fotos que llegaron se suman al borrador (hasta el tope).
    let fotosNuevas = 0;
    let fotosDeMas = 0;
    for (const e of entrantes) {
      // Lo que escribió con la foto ("la roja", "esta es la principal") queda con ella: sirve para saber de qué es.
      const leyenda = e.texto.trim().slice(0, 200);
      for (const url of fotosDe(e.adjuntos)) {
        if (borrador.fotos.length >= MAX_FOTOS_POR_WHATSAPP) fotosDeMas++;
        else {
          borrador = { ...borrador, fotos: [...borrador.fotos, { url, ...(leyenda ? { leyenda } : {}) }], fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() };
          fotosNuevas++;
        }
      }
    }
    if (fotosNuevas > 0) borrador = autoAsignarFotos(borrador);

    // Un botón (o un "sí") con el resumen a la vista se resuelve sin pasar por la IA.
    const ultimo = entrantes[entrantes.length - 1];
    if (borrador.destino && borrador.fase === 'CONFIRMANDO' && fotosNuevas === 0) {
      if (ultimo.opcionId === ID_FOTOS_OK || (!ultimo.opcionId && esConfirmacion(ultimo.texto))) {
        await this.aplicarFotos(c, borrador, negocio.subdomain);
        return;
      }
      if (ultimo.opcionId === ID_FOTOS_NO) {
        await this.guardarBorrador(businessId, actual.id, null);
        await respuesta('Listo, no cambié ninguna foto.');
        return;
      }
    }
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

    // La IA arma o corrige el borrador.
    const herramientas = new HerramientasDelDueno(borrador, {
      categorias: () => this.productos.cargarCategorias(businessId),
      crearCategoria: (nombre) => this.productos.crearCategoria(businessId, nombre),
      buscarProducto: (nombre) => this.productos.buscarProducto(businessId, nombre),
      vidriera,
    });
    const inicio = Date.now();
    let turno: ResultadoDelTurno;
    try {
      const historial = await this.historial(businessId, actual.id);
      const categorias = (await this.productos.cargarCategorias(businessId)).map((x) => x.name);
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
    if (herramientas.pidioResumen) await this.enviarResumen(c, borrador, avisoDeFotos);
    else await respuesta(`${turno.texto.trim() || MENSAJE_SIN_ENTENDER}${avisoDeFotos}`);
  }

  /** Confirmó las fotos para un producto que ya existe. Se "reclama" el borrador (tocar dos veces no las sube dos veces). */
  private async aplicarFotos(c: Charla, borrador: BorradorProducto, subdominio: string): Promise<void> {
    const reclamado = await this.prisma.whatsappOwnerNumber.updateMany({ where: { id: c.numero.id, businessId: c.businessId, borrador: { not: Prisma.DbNull } }, data: { borrador: Prisma.DbNull, borradorAt: null } });
    if (reclamado.count === 0 || !borrador.destino) {
      await this.contestar(c, 'Esas fotos ya se cargaron o se descartaron.');
      return;
    }
    const d = borrador.destino;
    const r = await this.productos.aplicarFotos(c.businessId, d, borrador.fotos);
    if (!r.ok) {
      await this.contestar(c, `No pude cambiar las fotos: ${r.error}`);
      return;
    }
    const cuantas = r.subidas === r.total ? `${r.total === 1 ? 'la foto' : `las ${r.total} fotos`}` : `${r.subidas} de ${r.total} fotos (las otras no se pudieron guardar)`;
    await this.contestar(c, `Listo ✅ ${d.modo === 'reemplazar' ? 'Cambié' : 'Sumé'} ${cuantas}${d.valor ? ` de ${d.valor}` : ''} en *${d.nombre}*.\nVerlo: https://${subdominio}.orbita.site/p/${d.productoId.slice(0, 8)}`);
  }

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

  private async guardarEntrante(businessId: string, canalId: string, numero: NumeroDelDueno, m: MensajeDelDueno): Promise<Entrante | null> {
    if (await this.prisma.whatsappOwnerMessage.findUnique({ where: { externalId: m.messageId }, select: { id: true } })) return null;
    // La foto se baja con las credenciales del número que la recibió y se guarda en la carpeta de la tienda.
    const url = m.tipo === 'image' && m.mediaId ? await this.whatsapp.guardarFotoDelDueno(canalId, m.mediaId, businessId) : null;
    const texto = m.texto ?? (url ? '' : m.tipo === 'image' ? '[Foto que no se pudo bajar]' : m.documento ? `[Archivo ${m.documento.nombre}]` : '');
    // El archivo NO se baja acá: se guarda su id de Meta y se baja recién al leerlo (vale días; su dirección, minutos).
    const adjuntos = url ? [{ tipo: 'image', url }] : m.documento ? [{ tipo: 'documento', mediaId: m.documento.mediaId, nombre: m.documento.nombre }] : null;
    const fila = await this.prisma.whatsappOwnerMessage.create({
      data: { businessId, canalId, ownerNumberId: numero.id, externalId: m.messageId, direction: 'IN', tipo: m.tipo, texto, opcionId: m.opcionId ?? null, adjuntos: adjuntos ?? Prisma.DbNull },
    });
    return { id: fila.id, externalId: fila.externalId, tipo: m.tipo, texto, opcionId: m.opcionId ?? null, adjuntos: fila.adjuntos, createdAt: fila.createdAt };
  }

  private async guardarSaliente(c: Charla, texto: string, externalId: string | null, opcionId?: string | null): Promise<void> {
    await this.prisma.whatsappOwnerMessage.create({
      data: { businessId: c.businessId, canalId: c.canalId, ownerNumberId: c.numero.id, externalId, direction: 'OUT', tipo: 'text', texto, opcionId: opcionId ?? null, procesadoAt: new Date() },
    });
  }

  /** `opcionId`: en un saliente, el botón que lleva (para entender un "sí" escrito en vez de tocarlo). */
  private async contestar(c: Charla, texto: string, opcionId?: string): Promise<void> {
    try {
      const id = await this.whatsapp.responderAlNumero(c.canalId, c.numero.waId, texto, c.ultimaEntrada);
      await this.guardarSaliente(c, texto, id, opcionId);
      await this.duenos.registrarRespuesta(c.businessId, c.numero.id);
    } catch (e) {
      this.logger.warn(`No se pudo contestar al dueño (${c.businessId}): ${describeError(e)}`);
    }
  }

  /** Un mensaje con botones o lista; si WhatsApp no lo acepta, va `enTexto`. */
  private async enviarInteractivo(c: Charla, interactivo: Record<string, unknown>, paraElHistorial: string, opcionId: string | null, enTexto: string): Promise<void> {
    try {
      const id = await this.whatsapp.enviarInteractivoAlNumero(c.canalId, c.numero.waId, interactivo, c.ultimaEntrada);
      await this.guardarSaliente(c, paraElHistorial, id, opcionId);
      await this.duenos.registrarRespuesta(c.businessId, c.numero.id);
    } catch (e) {
      this.logger.warn(`WhatsApp no aceptó el mensaje con botones (${c.businessId}); va en texto: ${describeError(e)}`);
      await this.contestar(c, enTexto, opcionId ?? undefined);
    }
  }

  /** El resumen del producto con los botones "Publicar", "Guardar borrador" y "Cambiar" (o, si WhatsApp no deja los botones, en texto). */
  private async enviarResumen(c: Charla, borrador: BorradorProducto, extra: string): Promise<void> {
    const resumen = resumenDelBorrador(borrador);
    if (borrador.destino) {
      const fotos = {
        type: 'button',
        body: { text: `${resumen}${extra}`.slice(0, 1024) },
        action: { buttons: [{ type: 'reply', reply: { id: ID_FOTOS_OK, title: 'Confirmar' } }, { type: 'reply', reply: { id: ID_FOTOS_NO, title: 'Cancelar' } }] },
      };
      await this.enviarInteractivo(c, fotos, resumen, null, `${resumen}\n\nRespondé *sí* para confirmarlo.${extra}`);
      return;
    }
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
    await this.enviarInteractivo(c, interactivo, resumen, null, `${resumen}\n\nRespondé *sí* para publicarlo, o decime qué cambiar.${extra}`);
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

  /** El gasto de cada turno de armado queda con el del resto de Orbi en WhatsApp (por el número de la tienda, cuenta para el cupo del mes). */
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

/** Con quién y por dónde se habla: la tienda, el número de WhatsApp que recibe (el de la tienda o el de Órbita) y el del dueño. */
interface Charla {
  businessId: string;
  canalId: string;
  numero: WhatsappOwnerNumber;
  ultimaEntrada: Date;
}

function importacionVigente(n: { importacion: unknown; importacionAt: Date | null }): boolean {
  return !!n.importacion && !!n.importacionAt && Date.now() - n.importacionAt.getTime() <= VIGENCIA_DEL_RESUMEN_MS;
}

function fotosDe(adjuntos: unknown): string[] {
  return Array.isArray(adjuntos) ? adjuntos.filter((a): a is { tipo: string; url: string } => !!a && typeof a === 'object' && (a as { tipo?: unknown }).tipo === 'image' && typeof (a as { url?: unknown }).url === 'string').map((a) => a.url) : [];
}

function documentoDe(adjuntos: unknown): { mediaId: string; nombre: string } | null {
  if (!Array.isArray(adjuntos)) return null;
  const d = adjuntos.find((a) => !!a && typeof a === 'object' && (a as { tipo?: unknown }).tipo === 'documento') as { mediaId?: unknown; nombre?: unknown } | undefined;
  return d && typeof d.mediaId === 'string' ? { mediaId: d.mediaId, nombre: typeof d.nombre === 'string' ? d.nombre : 'archivo' } : null;
}

function etiquetaDeLaOpcion(id: string): string {
  if (id.startsWith(ID_CONFIRMAR)) return 'Confirmar';
  if (id.startsWith(ID_CANCELAR)) return 'Cancelar';
  if (id === ID_IMPORTAR) return 'Importar';
  if (id === ID_NO_IMPORTAR) return 'Cancelar la importación';
  if (id === ID_FOTOS_OK) return 'Confirmar las fotos';
  if (id === ID_FOTOS_NO) return 'Cancelar las fotos';
  return id === ID_PUBLICAR ? 'Publicar' : id === ID_COMO_BORRADOR ? 'Guardar borrador' : id === ID_CAMBIAR ? 'Cambiar' : 'una opción';
}
