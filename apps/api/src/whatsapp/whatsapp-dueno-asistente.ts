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
import {
  MAX_BYTES_EXCEL, WhatsappDuenoImportacionService, esImportacionPendiente, esRondaDeFotos, textoDelResultado, type ImportacionPendiente, type RondaDeFotos,
} from './whatsapp-dueno-importacion';
import { pareceTablaPegada } from '../products/importacion/excel-productos';
import { esRespuestaAutomatica } from '../marketing/captacion/mensajes';
import { armarPlantilla, filasDePendiente } from '../products/importacion/tabla-libre';
import { metricasDeUsos, pareceListaDeProductos } from './whatsapp-dueno-lectura-ia';
import type { LlmUsage } from '../orbi/llm/llm-adapter.interface';
import {
  ID_CAMBIAR, ID_COMO_BORRADOR, ID_FOTOS_NO, ID_FOTOS_OK, ID_PUBLICAR, MAX_FOTOS_POR_WHATSAPP, autoAsignarFotos, borradorVacio, borradorVigente, esConfirmacion, faltantes, normal, resumenDelBorrador,
  type BorradorProducto,
} from './whatsapp-dueno-borrador';
import { HerramientasDelDueno } from './whatsapp-dueno-tools';
import { MENSAJE_DERIVADO_A_HUMANO, esPedidoDeHumano, gracias, tipoDeFeedback } from './whatsapp-dueno-feedback';
import {
  ID_LOTE_CANCELAR,
  ID_LOTE_CONSULTAR,
  ID_LOTE_CORREGIR,
  ID_LOTE_PRECIOS,
  ID_LOTE_PUBLICAR,
  MAX_FOTOS_LOTE_TURISMO,
  WhatsappTurismoLoteService,
  aplicarCorreccionesAlLote,
  aplicarPreciosAlLote,
  esCancelacionDeLote,
  esLoteTurismoPendiente,
  esLoteVisualDeDestinos,
  esTodosAConsultarTexto,
  resumenDelLote,
  type LoteTurismoPendiente,
} from './whatsapp-turismo-lote';
import { SupportService } from '../support/support.service';
import { MENSAJE_CUPO_AGOTADO, MENSAJE_FALLA_TECNICA, MENSAJE_SIN_ENTENDER } from './whatsapp-dueno-prompt';
import { turnoDelDueno, type ResultadoDelTurno } from './whatsapp-dueno-turno';
import { esPedidoDelLink, mensajeDelLink } from './whatsapp-dueno-link';
import { esPedidoDeConsejos, mejorasPara, mensajeDeMejoras, revisarTienda } from '../weekly-reports/mejoras-de-la-tienda';
import { SELECT_DIRECCION_DE_LA_TIENDA, linksDeLaTienda } from '../common/utils/links-de-la-tienda';
import { BusinessesService } from '../businesses/businesses.service';
import { TURISMO_HOME_TEMPLATES } from '../businesses/dto/set-home-template.dto';
import {
  DISENOS_DESPUES,
  DISENOS_POR_PAGINA,
  ID_DISENOS,
  ID_DISENOS_APLICAR,
  ID_DISENOS_DESPUES,
  ID_DISENOS_PAGINA,
  disenoAplicado,
  disenosDe,
  disenosEnElTexto,
  eleccionDeDiseno,
  esPedidoDeDisenos,
  esPlantillaLibre,
  esVerMasDisenos,
  paginaDeDisenos,
  sinAvanzado,
} from './whatsapp-dueno-disenos';

// Orbi cuando le escribe el DUEÑO (un número vinculado, ver whatsapp-duenos.ts) para manejar su tienda. Es otra conversación que
// la de los clientes: no se guarda en la bandeja de Mensajes ni la atiende el Orbi de atención al público. Le puede escribir al
// número de su propia tienda (paquete Avanzado) o al de Órbita (`canalId` distinto de `businessId`), y en los dos es lo mismo:
//
// - Fotos o "cargar producto": se arma el producto nuevo en un borrador (whatsapp-dueno-tools.ts). Cuando está completo, el
//   SISTEMA le muestra el resumen con botones; recién cuando toca "Publicar" o "Guardar borrador" se crea, con el mismo servicio
//   que usa el formulario del panel.
// - Un Excel (.xlsx o .csv) o filas pegadas de una planilla: se leen con la lógica de Importar del panel, se le muestra el
//   resumen y recién con "Importar" se crean (whatsapp-dueno-importacion.ts). Si no es la plantilla (otras columnas, una lista del
//   bloc de notas, un texto largo), la IA lo acomoda y se ofrece "Ver en Excel". Después de importar, Orbi pide las fotos de cada
//   producto nuevo, de a uno. Si pide "la plantilla", se la manda como archivo.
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
/** La ronda de fotos después de importar: puede mandarlas a la tarde. */
const VIGENCIA_DE_LA_RONDA_MS = 12 * 3600_000;
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const TIPOS_QUE_ENTIENDE = new Set(['text', 'image', 'interactive', 'button', 'document']);
const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const ID_CONFIRMAR = 'dueno-ok:';
export const ID_CANCELAR = 'dueno-no:';
export const ID_IMPORTAR = 'dueno-importar';
export const ID_NO_IMPORTAR = 'dueno-no-importar';
export const ID_VER_EXCEL = 'dueno-ver-excel';
export const ID_RONDA_SALTAR = 'dueno-fotos-saltar';
export const ID_RONDA_FIN = 'dueno-fotos-fin';

/** "Mandame la plantilla", "¿tenés el formato del Excel?", "pasame la planilla para cargar productos". */
export const esPedidoDePlantilla = (t: string): boolean =>
  t.length <= 200 && /\b(plantilla|planilla|formato|modelo)\b/i.test(t) && /\b(mand|pas|envi|dame|dame|quiero|necesit|ten[eé]s|tienen|baj|descarg|d[oó]nde|c[oó]mo|cu[aá]l|hay)\w*/i.test(t) && !/\b(precio|stock|descuento|cup[oó]n)\b/i.test(t);

/** "Mandámelo en Excel", "pasalo a la planilla", "quiero verlo en el excel": con una importación a la vista, el Excel acomodado. */
const esPedidoDelExcel = (t: string): boolean => t.length <= 200 && /\b(excel|planilla|plantilla|archivo)\b/i.test(t) && /\b(mand|pas|envi|ver|quiero|acomod|devol)\w*/i.test(t);

const esSaltar = (t: string): boolean => /^\s*(saltar|salte[aá]|siguiente|pas[aá]|no tengo( fotos?)?|despu[eé]s)\s*[.!]*\s*$/i.test(t);
const esTerminarRonda = (t: string): boolean => /^\s*(terminar|termin[eé]|listo|ya est[aá]|basta|fin|no m[aá]s( fotos)?)\s*[.!]*\s*$/i.test(t);

const tieneContenido = (b: BorradorProducto) =>
  b.fotos.length > 0 || b.nombre !== undefined || b.precio !== undefined || b.categoria !== undefined || b.stock !== undefined || b.descripcion !== undefined || b.porPedido !== undefined || b.variantes !== undefined || b.caracteristicas !== undefined;

/** "Cargar producto", "subir un destino nuevo", "quiero agregar un traslado"…: va al armado con fotos, no a Orbi del panel. */
export const esPedidoDeCarga = (t: string): boolean =>
  /\b(carg\w*|sub\w*|agreg\w*|crea\w*|publica\w*|nuevo)\b[^.?!\n]{0,25}\b(productos?|destinos?|traslados?|excursi[oó]n(?:es)?|tours?|paseos?)\b/i.test(t) && !/\b(import|excel|planilla|varios|muchos|masiv)/i.test(t);

export const esFotoParaChofer = (t: string): boolean =>
  /\b(ch[oó]fer(?:es)?|conductor(?:es|a)?|mi\s+flota|flota\s+de\s+autos|equipo\s+de\s+choferes)\b/i.test(t) && !/\bsobre\s+nosotros\b/i.test(t);

export const ultimoMensajePidioFotoChofer = (t: string | null | undefined): boolean =>
  !!t && /\bch[oó]fer(?:es)?\b/i.test(t) && /\b(foto|imagen|auto|veh[ií]culo|sumar|agregar|cargar)\b/i.test(t) && !/\bsobre\s+nosotros\b/i.test(t);

export const esCambioDeFotoEnBorrador = (t: string): boolean =>
  /\b(otra\s+foto|m[aá]s\s+fotos?|sum[aá]|agreg[aá]|cambi[aá]|reemplaz[aá]|principal|portada|esta\s+tambi[eé]n|del\s+mismo|este\s+mismo)\b/i.test(t);

export const esFotoParaSobreNosotros = (t: string): boolean =>
  /\b(sobre\s+nosotros|sobre\s+m[ií]|mi\s+foto|foto\s+m[ií]a|foto\s+(de\s+m[ií]|del\s+auto|de\s+mi\s+auto|del\s+veh[ií]culo|de\s+mi\s+veh[ií]culo|del\s+chofer|de\s+la\s+chofer|del\s+taxi|de\s+mi\s+taxi|de\s+presentaci[oó]n|de\s+perfil)|mi\s+(auto|veh[ií]culo|taxi|camioneta|historia|presentaci[oó]n))\b/i.test(t);

export const ultimoMensajePidioFotoSobreNosotros = (t: string | null | undefined): boolean =>
  !!t && /\bsobre\s+nosotros\b/i.test(t) && /\b(foto|imagen|auto|veh[ií]culo|chofer|tuya)\b/i.test(t);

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
    @Optional() private readonly turismoLote?: WhatsappTurismoLoteService,
    @Optional() private readonly negocios?: BusinessesService,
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

    // 3b. El saludo o la ausencia automática del WhatsApp Business del dueño ("¡Gracias por escribir a…! En un ratito te
    // respondemos") no es el dueño hablando: no se contesta. Pasó con el aviso «tu tienda se maneja por WhatsApp» (16/12):
    // el celular de la tienda le respondió solo y Orbi le contestó como si fuera el dueño.
    if (entrantes.every((e) => !e.opcionId && !e.adjuntos && esRespuestaAutomatica(e.texto ?? ''))) return;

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
    // 6b. Los diseños de la portada: "Ver diseños" (al terminar el alta), "Ver más diseños" o el que eligió de la lista.
    if (ultimo.opcionId?.startsWith(ID_DISENOS)) {
      await this.botonDeDisenos(c, ultimo.opcionId);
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
    if (ultimo.opcionId === ID_VER_EXCEL || (!ultimo.opcionId && importacionVigente(actual) && esPedidoDelExcel(ultimo.texto))) {
      await this.enviarExcelAcomodado(c);
      return;
    }
    const ronda = rondaVigente(actual);
    if (ultimo.opcionId === ID_RONDA_SALTAR || ultimo.opcionId === ID_RONDA_FIN || (ronda && !ultimo.opcionId && (esSaltar(ultimo.texto) || esTerminarRonda(ultimo.texto)))) {
      await this.seguirRonda(c, ultimo.opcionId === ID_RONDA_FIN || (!ultimo.opcionId && esTerminarRonda(ultimo.texto)) ? 'terminar' : 'saltar');
      return;
    }
    const loteTurismo = loteTurismoVigente(actual);
    if (ultimo.opcionId === ID_LOTE_CANCELAR || (loteTurismo && !ultimo.opcionId && esCancelacionDeLote(ultimo.texto))) {
      await this.prisma.whatsappOwnerNumber.updateMany({ where: { id: actual.id, businessId }, data: { importacion: Prisma.DbNull, importacionAt: null } });
      await respuesta('Listo, cancelé la carga de destinos.');
      return;
    }
    if (ultimo.opcionId === ID_LOTE_CONSULTAR || ultimo.opcionId === ID_LOTE_PUBLICAR) {
      await this.publicarLoteTurismo(c, ultimo.opcionId === ID_LOTE_CONSULTAR);
      return;
    }
    if (ultimo.opcionId === ID_LOTE_PRECIOS) {
      if (!loteTurismo) {
        await respuesta('Ese lote ya venció o se publicó. Mandame las fotos de nuevo si querés cargarlo.');
        return;
      }
      await this.guardarLoteTurismo(c, { ...loteTurismo, fase: 'ESPERANDO_PRECIOS' });
      await respuesta('Pasame las tarifas por número, por ejemplo:\n`1: 25000, 2: 40 mil`\n\nLos que no nombres quedan *A consultar por WhatsApp*.');
      return;
    }
    if (ultimo.opcionId === ID_LOTE_CORREGIR) {
      if (!loteTurismo) {
        await respuesta('Ese lote ya venció o se publicó. Mandame las fotos de nuevo si querés cargarlo.');
        return;
      }
      await this.guardarLoteTurismo(c, { ...loteTurismo, fase: 'CORRIGIENDO' });
      await respuesta('Decime qué corregir por número, por ejemplo:\n`3: Represa de Itaipú (Brasil)`\n`sacar 2`');
      return;
    }

    // 7. Audios, videos, stickers…: por ahora no.
    if (entrantes.every((e) => !TIPOS_QUE_ENTIENDE.has(e.tipo))) {
      await respuesta('Por ahora entiendo texto, fotos y archivos de Excel. Escribime lo que necesitás 🙏');
      return;
    }

    // 8. Pedido explícito de consulta humana (por el WhatsApp de Órbita): pausa Orbi y avisa por mail al equipo.
    const textoJunto = entrantes.filter((e) => !e.opcionId && e.texto.trim()).map((e) => e.texto).join('\n');
    if (porOrbita && !ultimo.opcionId && esPedidoDeHumano(textoJunto)) {
      await this.ruteo?.derivarDuenoAHumano(c.canalId, c.businessId, c.numero.waId, c.numero.nombre, textoJunto);
      await respuesta(MENSAJE_DERIVADO_A_HUMANO);
      return;
    }

    // 9. Un Excel (o un .csv) o filas pegadas de una planilla: importación masiva.
    const documento = [...entrantes].reverse().map((e) => documentoDe(e.adjuntos)).find(Boolean);
    if (documento) {
      // Lo que escribió con el archivo ("van todos en Ropa", "ponele 40% de ganancia") lo usa la lectura.
      const pistas = entrantes.filter((e) => !e.opcionId && e.texto.trim() && !e.texto.startsWith('[Archivo ')).map((e) => e.texto).join('\n');
      await this.leerImportacion(c, { ...documento, ...(pistas ? { pistas } : {}) });
      return;
    }
    if (pareceTablaPegada(textoJunto)) {
      await this.leerImportacion(c, { texto: textoJunto });
      return;
    }
    const conFotos = entrantes.some((e) => fotosDe(e.adjuntos).length > 0);
    if (loteTurismo && !ultimo.opcionId && !conFotos && textoJunto.trim()) {
      if (loteTurismo.fase === 'ESPERANDO_PRECIOS') {
        const res = aplicarPreciosAlLote(loteTurismo.destinos, textoJunto);
        if (!res.ok) {
          await respuesta(res.error);
          return;
        }
        const actualizado: LoteTurismoPendiente = { ...loteTurismo, fase: 'ELIGIENDO_TARIFA', destinos: res.destinos };
        await this.guardarLoteTurismo(c, actualizado);
        if (res.todosAConsultar) {
          await this.publicarLoteTurismo(c, true);
          return;
        }
        await this.enviarResumenLoteTurismo(c, actualizado);
        return;
      }
      if (loteTurismo.fase === 'CORRIGIENDO') {
        const res = aplicarCorreccionesAlLote(loteTurismo.destinos, textoJunto);
        if (!res.ok) {
          await respuesta(res.error);
          return;
        }
        const actualizado: LoteTurismoPendiente = { ...loteTurismo, fase: 'ELIGIENDO_TARIFA', destinos: res.destinos };
        await this.guardarLoteTurismo(c, actualizado);
        await this.enviarResumenLoteTurismo(c, actualizado);
        return;
      }
      if (loteTurismo.fase === 'ELIGIENDO_TARIFA' && esTodosAConsultarTexto(textoJunto)) {
        await this.publicarLoteTurismo(c, true);
        return;
      }
    }
    // Los diseños de la portada, escritos: "quiero ver diseños", y justo después de una tanda, "ver más" o "quiero el 2".
    // Antes que la plantilla del Excel: "¿qué plantillas hay?" habla del diseño (esPedidoDeDisenos deja afuera lo de cargar).
    if (!conFotos && !ultimo.opcionId && textoJunto.trim() && (await this.disenosEscritos(c, textoJunto, actual))) return;
    if (!conFotos && esPedidoDePlantilla(textoJunto)) {
      const bizRubro = await this.prisma.business.findFirst({ where: { id: businessId }, select: { industry: true } });
      if ((bizRubro?.industry ?? '').toLowerCase() !== 'turismo') {
        await this.enviarPlantilla(c);
        return;
      }
    }
    // "Pasame el link del catálogo / de mi tienda": la dirección real, sin IA (y sin tocar un producto a medio armar).
    if (!conFotos && !ultimo.opcionId && esPedidoDelLink(textoJunto)) {
      await this.enviarLink(c);
      return;
    }
    // "¿Cómo mejoro mi tienda?": la revisión de la tienda con reglas fijas, la misma del reporte de los lunes (sin IA).
    if (!conFotos && !ultimo.opcionId && esPedidoDeConsejos(textoJunto)) {
      await this.contestar(c, mensajeDeMejoras(mejorasPara(await revisarTienda(this.prisma, c.businessId), 4)));
      return;
    }
    // Una lista escrita (bloc de notas, un mensaje largo): con un producto a medio armar, solo si es claramente una lista.
    const borradorEnCurso = borradorVigente(actual.borrador);
    if (!conFotos && pareceListaDeProductos(textoJunto, { estricto: !!borradorEnCurso && tieneContenido(borradorEnCurso) })) {
      if (!(await this.hayCupo(c, porOrbita))) return;
      await this.leerImportacion(c, { texto: textoJunto, lista: true });
      return;
    }
    // Las fotos que llegan en la ronda después de importar son del producto que se pidió (si no hay otro a medio armar).
    if (conFotos && ronda && !(borradorEnCurso && tieneContenido(borradorEnCurso))) {
      await this.fotosDeRonda(c, ronda, entrantes);
      return;
    }

    // Un botón de una plantilla ("Quiero pagar" del aviso de prueba vencida) llega como texto: se mira antes del armado,
    // que con un producto a medio cargar lo tomaría como parte del producto.
    if (ultimo.tipo === 'button' && (await this.atenderAtajo(c, ultimo, ultimo.texto))) return;

    // 9. Fotos, un producto a medio armar, sus botones o "cargar producto": el armado del producto nuevo
    // (salvo en Turismo cuando manda una foto suya/del vehículo para "Sobre nosotros", que la atiende Orbi).
    const borradorActivo = borradorVigente(actual.borrador);
    const urlsFotos = entrantes.flatMap((e) => fotosDe(e.adjuntos));
    if (urlsFotos.length > 0 && this.orbi) {
      const bizRubro = await this.prisma.business.findFirst({ where: { id: businessId }, select: { industry: true } });
      if ((bizRubro?.industry ?? '').toLowerCase() === 'turismo') {
        let esChofer = esFotoParaChofer(textoJunto);
        let esSobreNosotros = !esChofer && esFotoParaSobreNosotros(textoJunto);
        if (!esChofer && !esSobreNosotros && !(borradorActivo && tieneContenido(borradorActivo))) {
          const ultimoSaliente = await this.prisma.whatsappOwnerMessage.findFirst({
            where: { businessId, ownerNumberId: actual.id, direction: 'OUT' },
            orderBy: { createdAt: 'desc' },
            select: { texto: true, createdAt: true },
          });
          if (ultimoSaliente && Date.now() - ultimoSaliente.createdAt.getTime() <= VIGENCIA_DEL_RESUMEN_MS) {
            if (ultimoMensajePidioFotoChofer(ultimoSaliente.texto)) esChofer = true;
            else if (ultimoMensajePidioFotoSobreNosotros(ultimoSaliente.texto)) esSobreNosotros = true;
          }
        }
        if (esChofer) {
          const notaFotos = urlsFotos
            .map((u, i) => `[Foto ${urlsFotos.length > 1 ? `${i + 1} ` : ''}adjunta subida por la dueña para la sección Choferes: ${u}]`)
            .join('\n');
          const mensajeParaOrbi = [textoJunto, notaFotos].filter(Boolean).join('\n');
          await this.gestionar(c, entrantes, mensajeParaOrbi);
          return;
        }
        if (esSobreNosotros) {
          const notaFotos = urlsFotos
            .map((u, i) => `[Foto ${urlsFotos.length > 1 ? `${i + 1} ` : ''}adjunta subida por la dueña para Sobre nosotros: ${u}]`)
            .join('\n');
          const mensajeParaOrbi = [textoJunto, notaFotos].filter(Boolean).join('\n');
          await this.gestionar(c, entrantes, mensajeParaOrbi);
          return;
        }
        if (this.turismoLote && !(borradorActivo && tieneContenido(borradorActivo)) && esLoteVisualDeDestinos(urlsFotos.length, textoJunto)) {
          if (!(await this.hayCupo(c, porOrbita))) return;
          await this.analizarLoteTurismo(c, urlsFotos, textoJunto, ultimo.externalId);
          return;
        }
      }
    }

    const armando =
      conFotos ||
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

  private async leerImportacion(c: Charla, fuente: { mediaId: string; nombre: string; pistas?: string } | { texto: string; lista?: boolean }): Promise<void> {
    if (!this.importacion) return;
    let lectura: Awaited<ReturnType<WhatsappDuenoImportacionService['leer']>>;
    const inicio = Date.now();
    if ('texto' in fuente) {
      if (fuente.lista) await this.contestar(c, 'Dale, leo la lista y te muestro cómo quedan los productos antes de cargarlos…');
      lectura = await this.importacion.leer(c.businessId, { texto: fuente.texto });
    } else {
      if (!/\.(xlsx|csv|txt)$/i.test(fuente.nombre)) {
        await this.contestar(c, 'Ese archivo no lo puedo leer. Mandame un Excel (.xlsx), un .csv, o escribime la lista de productos (uno por renglón, con su precio). Si querés la plantilla, pedime "la plantilla".');
        return;
      }
      const archivo = await this.whatsapp.bajarDocumentoDelDueno(c.canalId, fuente.mediaId, MAX_BYTES_EXCEL);
      if (!archivo) {
        await this.contestar(c, `No pude bajar el archivo (tiene que pesar menos de ${MAX_BYTES_EXCEL / 1024 / 1024} MB). Probá mandarlo de nuevo.`);
        return;
      }
      lectura = await this.importacion.leer(c.businessId, { archivo, nombre: fuente.nombre, ...(fuente.pistas ? { pistas: fuente.pistas } : {}) });
    }
    await this.anotarLectura(c.businessId, lectura.usos ?? [], Date.now() - inicio);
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
          ...(lectura.pendiente.acomodado ? [{ type: 'reply', reply: { id: ID_VER_EXCEL, title: 'Ver en Excel' } }] : []),
          { type: 'reply', reply: { id: ID_NO_IMPORTAR, title: 'Cancelar' } },
        ],
      },
    };
    const enTexto = `${lectura.resumen}\n\nRespondé *importar* para cargarlos${lectura.pendiente.acomodado ? ', o "mandame el excel" para revisarlo antes' : ''}.`;
    await this.enviarInteractivo(c, interactivo, lectura.resumen, null, enTexto);
  }

  /** Lo que gastó la IA al leer una planilla o una lista: un turno más de Orbi en WhatsApp. */
  private async anotarLectura(businessId: string, usos: LlmUsage[], latencyMs: number): Promise<void> {
    if (usos.length === 0) return;
    await this.registrarTurno(businessId, { status: 'ok', latencyMs, ...metricasDeUsos(usos, 'leer_productos') });
  }

  /** El link del catálogo (y de la portada) de la tienda: su dominio propio activo o su subdominio. */
  private async enviarLink(c: Charla): Promise<void> {
    const negocio = await this.prisma.business.findFirst({
      where: { id: c.businessId },
      select: { industry: true, isActive: true, isPaused: true, ...SELECT_DIRECCION_DE_LA_TIENDA },
    });
    if (!negocio?.subdomain) {
      await this.contestar(c, 'No encontré la dirección de tu tienda. Probá de nuevo en un rato.');
      return;
    }
    await this.contestar(c, mensajeDelLink({
      links: linksDeLaTienda(negocio),
      esTurismo: (negocio.industry ?? '').toLowerCase() === 'turismo',
      publicada: negocio.isActive !== false,
      pausada: negocio.isPaused === true,
    }));
  }

  // ── Diseños de la portada (whatsapp-dueno-disenos.ts) ─────────────────────

  /** Lo que hace falta del negocio para recomendarle diseños y armar los links de vista previa. */
  private async negocioParaDisenos(businessId: string) {
    const negocio = await this.prisma.business.findFirst({
      where: { id: businessId },
      select: { industry: true, subrubros: true, storefrontConfig: { select: { homeTemplate: true } }, ...SELECT_DIRECCION_DE_LA_TIENDA },
    });
    if (!negocio?.subdomain) return null;
    const turismo = (negocio.industry ?? '').toLowerCase() === 'turismo';
    return {
      turismo,
      disenos: disenosDe(turismo, negocio.subrubros ?? []),
      portada: linksDeLaTienda(negocio).portada,
      actual: negocio.storefrontConfig?.homeTemplate ?? null,
    };
  }

  private async botonDeDisenos(c: Charla, opcionId: string): Promise<void> {
    if (opcionId === ID_DISENOS_DESPUES) {
      await this.contestar(c, DISENOS_DESPUES);
      return;
    }
    if (opcionId.startsWith(ID_DISENOS_APLICAR)) {
      await this.aplicarDiseno(c, opcionId.slice(ID_DISENOS_APLICAR.length));
      return;
    }
    const pagina = opcionId.startsWith(ID_DISENOS_PAGINA) ? Number(opcionId.slice(ID_DISENOS_PAGINA.length)) || 0 : 0;
    await this.enviarDisenos(c, pagina);
  }

  /** Devuelve si el mensaje era sobre los diseños (y ya se contestó). Con un producto a medio armar, solo el pedido explícito. */
  private async disenosEscritos(c: Charla, texto: string, actual: WhatsappOwnerNumber): Promise<boolean> {
    if (esPedidoDeDisenos(texto)) {
      await this.enviarDisenos(c, 0);
      return true;
    }
    const borrador = borradorVigente(actual.borrador);
    if (borrador && tieneContenido(borrador)) return false;
    const mostrados = await this.disenosMostrados(c);
    if (mostrados.length === 0) return false;
    if (esVerMasDisenos(texto)) {
      const n = await this.negocioParaDisenos(c.businessId);
      if (!n) return false;
      const ultimo = n.disenos.findIndex((d) => d.id === mostrados[mostrados.length - 1]);
      if (ultimo + 1 >= n.disenos.length) {
        await this.contestar(c, 'Esos son todos los diseños que tenemos por ahora. Si te gusta alguno, escribime su nombre y lo aplico.');
        return true;
      }
      await this.enviarDisenos(c, Math.floor((ultimo + 1) / DISENOS_POR_PAGINA));
      return true;
    }
    const n = await this.negocioParaDisenos(c.businessId);
    const elegido = n ? eleccionDeDiseno(texto, mostrados, n.disenos) : null;
    if (!elegido) return false;
    await this.aplicarDiseno(c, elegido.id);
    return true;
  }

  /**
   * Los diseños de la última tanda que se le mandó, si fue hace menos de 2 horas y es de lo último que se le dijo (sale de
   * los links de vista previa del mensaje: no hace falta guardar en qué tanda va).
   */
  private async disenosMostrados(c: Charla): Promise<string[]> {
    const salientes = await this.prisma.whatsappOwnerMessage.findMany({
      where: { businessId: c.businessId, ownerNumberId: c.numero.id, direction: 'OUT', createdAt: { gte: new Date(Date.now() - 2 * 3_600_000) } },
      orderBy: { createdAt: 'desc' },
      take: 2,
      select: { texto: true },
    });
    for (const s of salientes) {
      const ids = disenosEnElTexto(s.texto ?? '');
      if (ids.length > 0) return ids;
    }
    return [];
  }

  /** Una tanda de 5: el mensaje con los links de vista previa y la lista para elegir (con "Ver más diseños" si quedan). */
  private async enviarDisenos(c: Charla, pagina: number): Promise<void> {
    const n = await this.negocioParaDisenos(c.businessId);
    if (!n) {
      await this.contestar(c, 'No encontré la dirección de tu tienda. Probá de nuevo en un rato.');
      return;
    }
    const conAvanzado = n.turismo || !this.negocios || (await this.negocios.hasActiveAddon(c.businessId, 'ADVANCED'));
    const p = paginaDeDisenos({ disenos: n.disenos, pagina, portada: n.portada, turismo: n.turismo, conAvanzado, actual: n.actual });
    await this.contestar(c, p.texto);
    const lista = {
      type: 'list',
      body: { text: p.pregunta.slice(0, 1024) },
      action: { button: 'Elegir diseño', sections: [{ title: 'Diseños', rows: p.filas.map((f) => ({ id: f.id, title: f.titulo, description: f.descripcion })) }] },
    };
    await this.enviarInteractivo(c, lista, p.pregunta, null, p.enTexto);
  }

  /** Aplica el diseño elegido con las mismas reglas del panel (el paquete Avanzado para los que no son del plan Base). */
  private async aplicarDiseno(c: Charla, id: string): Promise<void> {
    const n = await this.negocioParaDisenos(c.businessId);
    const diseno = n?.disenos.find((d) => d.id === id);
    if (!n || !diseno || !this.negocios) {
      await this.contestar(c, 'No pude encontrar ese diseño. Escribime *ver diseños* y te paso las opciones de nuevo.');
      return;
    }
    if (!n.turismo && !esPlantillaLibre(id) && !(await this.negocios.hasActiveAddon(c.businessId, 'ADVANCED'))) {
      await this.contestar(c, sinAvanzado(diseno.nombre));
      return;
    }
    try {
      if (n.turismo) await this.negocios.setTurismoTemplate(c.businessId, { template: id as (typeof TURISMO_HOME_TEMPLATES)[number] });
      else await this.negocios.setHomeTemplate(c.businessId, { template: id });
    } catch (e) {
      this.logger.warn(`No se pudo aplicar el diseño ${id} en ${c.businessId}: ${describeError(e)}`);
      await this.contestar(c, 'Uy, no pude aplicar el diseño por un problema de nuestro lado. Probá de nuevo en un rato.');
      return;
    }
    const sitio = (this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site').replace(/\/+$/, '');
    await this.contestar(c, disenoAplicado({ nombre: diseno.nombre, portada: n.portada, turismo: n.turismo, panel: `${sitio}/login` }));
  }

  /** La plantilla para completar, con las categorías de la tienda en la lista desplegable. */
  private async enviarPlantilla(c: Charla): Promise<void> {
    const categorias = (await this.prisma.category.findMany({ where: { businessId: c.businessId }, select: { name: true }, orderBy: { name: 'asc' }, take: 200 })).map((x) => x.name);
    const leyenda = 'Acá tenés la plantilla. Una fila por producto (las grises son ejemplos). Si tiene talles o colores, va en la misma fila: "Talle" y "S, M, L". Cuando la completes, mandámela por acá y te muestro cómo quedan antes de cargarlos.';
    await this.enviarArchivo(c, await armarPlantilla(categorias), 'plantilla-productos.xlsx', leyenda);
  }

  /** Tocó "Ver en Excel": los productos que acomodó Orbi, en la plantilla, para revisarlos (o corregirlos y volver a mandarlo). */
  private async enviarExcelAcomodado(c: Charla): Promise<void> {
    const pendiente = c.numero.importacion && importacionVigente(c.numero) ? (c.numero.importacion as unknown as ImportacionPendiente) : null;
    if (!pendiente) {
      await this.contestar(c, 'Esa lista ya venció o ya se importó. Mandámela de nuevo y te la paso a la plantilla.');
      return;
    }
    const categorias = (await this.prisma.category.findMany({ where: { businessId: c.businessId }, select: { name: true }, orderBy: { name: 'asc' }, take: 200 })).map((x) => x.name);
    const nuevas = [...new Set(pendiente.productos.map((p) => p.categoria))].filter((n) => !categorias.includes(n));
    const leyenda = 'Así quedan tus productos en la plantilla. Si está bien, tocá *Importar* en el mensaje anterior. Si querés cambiar algo, corregilo en el Excel y mandámelo de nuevo.';
    await this.enviarArchivo(c, await armarPlantilla([...categorias, ...nuevas], filasDePendiente(pendiente.productos)), 'productos-acomodados.xlsx', leyenda);
  }

  private async enviarArchivo(c: Charla, buffer: Buffer, nombre: string, leyenda: string): Promise<void> {
    try {
      const id = await this.whatsapp.enviarDocumentoAlNumero(c.canalId, c.numero.waId, { buffer, nombre, mimetype: MIME_XLSX }, leyenda, c.ultimaEntrada);
      await this.guardarSaliente(c, `[Archivo ${nombre}] ${leyenda}`, id);
      await this.duenos.registrarRespuesta(c.businessId, c.numero.id);
    } catch (e) {
      this.logger.warn(`No se pudo mandar el archivo al dueño (${c.businessId}): ${describeError(e)}`);
      await this.contestar(c, 'No pude mandarte el archivo por acá. La plantilla la bajás desde el panel: Productos → Importar Excel → Descargar plantilla.');
    }
  }

  // ── Fotos de los productos importados, de a uno ────────────────────────────

  private async empezarRonda(c: Charla, nuevos: { id: string; nombre: string }[]): Promise<void> {
    const ronda: RondaDeFotos = { ronda: { productos: nuevos.slice(0, MAX_PRODUCTOS_EN_RONDA), indice: 0, conFotos: 0 }, creadaAt: new Date().toISOString() };
    await this.guardarRonda(c, ronda);
    await this.pedirFotos(c, ronda, 'Ahora sumemos las fotos, de a un producto. ');
  }

  private async guardarRonda(c: Charla, ronda: RondaDeFotos | null): Promise<void> {
    await this.prisma.whatsappOwnerNumber.updateMany({
      where: { id: c.numero.id, businessId: c.businessId },
      data: ronda ? { importacion: ronda as unknown as Prisma.InputJsonValue, importacionAt: new Date() } : { importacion: Prisma.DbNull, importacionAt: null },
    });
    c.numero = { ...c.numero, importacion: (ronda as unknown as Prisma.JsonValue) ?? null, importacionAt: ronda ? new Date() : null };
  }

  private async pedirFotos(c: Charla, r: RondaDeFotos, antes = ''): Promise<void> {
    const { productos, indice } = r.ronda;
    const p = productos[indice];
    const texto = `${antes}Mandame las fotos de *${p.nombre}* (${indice + 1} de ${productos.length}). La primera queda de portada.`;
    const interactivo = {
      type: 'button',
      body: { text: texto.slice(0, 1024) },
      action: {
        buttons: [
          { type: 'reply', reply: { id: ID_RONDA_SALTAR, title: 'Saltar' } },
          { type: 'reply', reply: { id: ID_RONDA_FIN, title: 'Terminar' } },
        ],
      },
    };
    await this.enviarInteractivo(c, interactivo, texto, null, `${texto}\nSi no tenés, escribí *saltar*; para dejarlo acá, *terminar*.`);
  }

  private async seguirRonda(c: Charla, accion: 'saltar' | 'terminar'): Promise<void> {
    const ronda = rondaVigente(c.numero);
    if (!ronda) {
      await this.contestar(c, 'Listo. Cuando quieras sumarle fotos a un producto, mandámelas y decime de cuál son.');
      return;
    }
    await this.avanzarRonda(c, ronda, accion);
  }

  private async avanzarRonda(c: Charla, ronda: RondaDeFotos, accion: 'saltar' | 'terminar' | 'listo', antes = ''): Promise<void> {
    const siguiente = ronda.ronda.indice + 1;
    if (accion === 'terminar' || siguiente >= ronda.ronda.productos.length) {
      await this.guardarRonda(c, null);
      const { conFotos, productos } = ronda.ronda;
      const faltan = productos.length - conFotos;
      const cierre = faltan > 0
        ? `${conFotos > 0 ? `Listo, cargué fotos a ${conFotos}. ` : ''}Quedan ${faltan} sin fotos: cuando las tengas, mandámelas y decime de qué producto son. Los que estén en borrador los publicás cuando quieras ("publicá la remera").`
        : 'Listo, todos tienen fotos 🙌 Los que estén en borrador los publicás cuando quieras ("publicá todo" o "publicá la remera").';
      await this.contestar(c, `${antes}${cierre}`);
      return;
    }
    const nueva: RondaDeFotos = { ...ronda, ronda: { ...ronda.ronda, indice: siguiente } };
    await this.guardarRonda(c, nueva);
    await this.pedirFotos(c, nueva, antes);
  }

  /** Llegaron fotos en la ronda: se suman al producto que se pidió, con el mismo método que el editor de fotos del panel. */
  private async fotosDeRonda(c: Charla, ronda: RondaDeFotos, entrantes: Entrante[]): Promise<void> {
    const actual = ronda.ronda.productos[ronda.ronda.indice];
    const fotos = entrantes.flatMap((e) => fotosDe(e.adjuntos).map((url) => ({ url, ...(e.texto.trim() ? { leyenda: e.texto.trim().slice(0, 200) } : {}) }))).slice(0, MAX_FOTOS_POR_WHATSAPP);
    const r = await this.productos.aplicarFotos(c.businessId, { productoId: actual.id, nombre: actual.nombre, modo: 'agregar' }, fotos);
    if (!r.ok) {
      await this.avanzarRonda(c, ronda, 'saltar', `${r.error} `);
      return;
    }
    const conFotos = ronda.ronda.conFotos + (r.subidas > 0 ? 1 : 0);
    const antes = r.subidas > 0 ? `✅ ${r.subidas === 1 ? 'Cargué la foto' : `Cargué ${r.subidas} fotos`} de ${actual.nombre}.${r.subidas < r.total ? ` (${r.total - r.subidas} no se pudieron guardar.)` : ''}\n` : 'No pude guardar esas fotos. ';
    await this.avanzarRonda(c, { ...ronda, ronda: { ...ronda.ronda, conFotos } }, 'listo', antes);
  }

  /** Por el número de su tienda gasta del paquete; por el de Órbita, del tope diario. Si no hay, lo avisa y devuelve false. */
  private async hayCupo(c: Charla, porOrbita: boolean): Promise<boolean> {
    if (!porOrbita) {
      const cfg = await this.prisma.whatsappBotConfig.findUnique({ where: { businessId: c.businessId }, select: { topeCreditos: true } });
      const cupo = await this.bot.cupo(c.businessId, cfg?.topeCreditos ?? null);
      if (cupo.usados >= cupo.limite) {
        await this.contestar(c, MENSAJE_CUPO_AGOTADO);
        return false;
      }
    } else if (this.cuota && !(await this.cuota.consumir(`whatsapp-dueno:${c.businessId}`, TURNOS_DE_ARMADO_POR_DIA))) {
      await this.contestar(c, 'Llegaste al máximo de cargas por WhatsApp por hoy. Mañana se renueva; mientras, podés cargarlos desde Productos en el panel.');
      return false;
    }
    return true;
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
    if (r.nuevos?.length) await this.empezarRonda(c, r.nuevos);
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

    const negocio = await this.prisma.business.findFirst({ where: { id: businessId }, select: { name: true, subdomain: true, industry: true } });
    if (!negocio) return;
    const vidriera = await this.productos.esVidriera(businessId);
    const esTurismo = (negocio.industry ?? '').toLowerCase() === 'turismo';
    let borrador = borradorVigente(actual.borrador) ?? borradorVacio();

    // Si en Turismo quedó un borrador ya confirmado de otro destino y manda una foto nueva con título distinto, arrancamos limpio para no mezclar fotos.
    if (esTurismo && borrador.fase === 'CONFIRMANDO' && borrador.nombre && !borrador.destino) {
      const captionFoto = entrantes.find((e) => fotosDe(e.adjuntos).length > 0 && e.texto.trim() !== '')?.texto.trim();
      if (captionFoto && !esCambioDeFotoEnBorrador(captionFoto) && !normal(captionFoto).includes(normal(borrador.nombre))) {
        borrador = borradorVacio();
      }
    }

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
    const resumenVigente = borrador.fase === 'CONFIRMANDO' && fotosNuevas === 0 && faltantes(borrador, { vidriera, esTurismo }).length === 0;
    if (resumenVigente && (ultimo.opcionId === ID_PUBLICAR || (!ultimo.opcionId && esConfirmacion(ultimo.texto)))) {
      await this.finalizar(businessId, actual, borrador, true, negocio.subdomain, respuesta, esTurismo);
      return;
    }
    if (resumenVigente && ultimo.opcionId === ID_COMO_BORRADOR) {
      await this.finalizar(businessId, actual, borrador, false, negocio.subdomain, respuesta, esTurismo);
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
      esTurismo,
    });
    const inicio = Date.now();
    let turno: ResultadoDelTurno;
    try {
      const historial = await this.historial(businessId, actual.id);
      const categorias = (await this.productos.cargarCategorias(businessId)).map((x) => x.name);
      let prefiereConsultar = false;
      if (esTurismo && this.prisma.product?.findMany) {
        const existentes = await this.prisma.product.findMany({
          where: { businessId, deletedAt: null },
          select: { basePrice: true },
          take: 20,
        });
        prefiereConsultar = existentes.length > 0 && existentes.every((p) => Number(p.basePrice) === 0);
      }
      const hayTexto = entrantes.some((e) => e.texto.trim() !== '' && !e.opcionId && e.tipo !== 'interactive' && e.tipo !== 'button');
      turno = await turnoDelDueno({
        llm: this.llm, modelo: this.config.get<string>('ORBI_MODEL_DUENO') ?? undefined, herramientas, historial, hayTexto,
        tienda: negocio.name, nombreDelDueno: actual.nombre, vidriera, esTurismo, prefiereConsultar, categorias, fotosNuevas,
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
    if (herramientas.pidioResumen) await this.enviarResumen(c, borrador, avisoDeFotos, esTurismo);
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
  private async finalizar(businessId: string, numero: NumeroDelDueno, borrador: BorradorProducto, publicar: boolean, subdominio: string, respuesta: (t: string) => Promise<void>, esTurismo = false) {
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
    const donde = r.estado === 'PUBLISHED'
      ? `ya está publicado en tu ${esTurismo ? 'página' : 'tienda'}${fotos}.\nVerlo: https://${subdominio}.orbita.site${esTurismo ? '' : `/p/${r.id.slice(0, 8)}`}`
      : `quedó guardado como borrador${fotos}. Lo ves en ${esTurismo ? 'Destinos' : 'Productos'}, en el panel, y lo publicás cuando quieras.`;
    const cierre = esTurismo
      ? '¿Cargamos más? Tip: podés mandarme *varias fotos juntas* (hasta 10) de tus otros destinos y detecto cada lugar solo para publicarlos de una. O si preferís, armamos tu sección *Sobre nosotros* (tu historia y foto del vehículo).'
      : '¿Cargamos otro? Mandame las fotos y los datos.';
    await respuesta(`Listo ✅ *${borrador.nombre}* ${donde}\n\n${cierre}`);
  }

  // ── Lote visual de destinos en Turismo ────────────────────────────────────

  private async analizarLoteTurismo(c: Charla, urls: string[], textoExtra: string, externalId: string | null): Promise<void> {
    if (!this.turismoLote) return;
    if (externalId) await this.whatsapp.mostrarEscribiendo(c.canalId, externalId);
    const total = Math.min(urls.length, MAX_FOTOS_LOTE_TURISMO);
    await this.contestar(c, `Recibí ${total} fotos 📸 Analizo los destinos y enseguida te armo la lista…`);
    const inicio = Date.now();
    const res = await this.turismoLote.analizarFotos(c.businessId, urls, textoExtra);
    await this.anotarLectura(c.businessId, res.usos, Date.now() - inicio);
    if (!res.ok) {
      await this.contestar(c, res.error);
      return;
    }
    await this.guardarLoteTurismo(c, res.lote);
    const aviso = res.omitidas > 0 ? `Ojo: por envío analizo hasta ${MAX_FOTOS_LOTE_TURISMO} fotos; las ${res.omitidas} de más mandalas aparte.` : '';
    await this.enviarResumenLoteTurismo(c, res.lote, aviso);
  }

  private async guardarLoteTurismo(c: Charla, lote: LoteTurismoPendiente | null): Promise<void> {
    await this.prisma.whatsappOwnerNumber.updateMany({
      where: { id: c.numero.id, businessId: c.businessId },
      data: lote ? { importacion: lote as unknown as Prisma.InputJsonValue, importacionAt: new Date() } : { importacion: Prisma.DbNull, importacionAt: null },
    });
    c.numero = { ...c.numero, importacion: (lote as unknown as Prisma.JsonValue) ?? null, importacionAt: lote ? new Date() : null };
  }

  private async enviarResumenLoteTurismo(c: Charla, lote: LoteTurismoPendiente, extra = ''): Promise<void> {
    const cuerpo = resumenDelLote(lote, extra);
    const todosTienenPrecio = lote.destinos.every((d) => d.precio !== null);
    const botones = todosTienenPrecio
      ? [
          { type: 'reply', reply: { id: ID_LOTE_PUBLICAR, title: 'Publicar todos' } },
          { type: 'reply', reply: { id: ID_LOTE_CORREGIR, title: 'Corregir lista' } },
          { type: 'reply', reply: { id: ID_LOTE_CANCELAR, title: 'Cancelar' } },
        ]
      : [
          { type: 'reply', reply: { id: ID_LOTE_CONSULTAR, title: 'Todos a consultar' } },
          { type: 'reply', reply: { id: ID_LOTE_PRECIOS, title: 'Poner precios' } },
          { type: 'reply', reply: { id: ID_LOTE_CORREGIR, title: 'Corregir lista' } },
        ];
    const interactivo = { type: 'button', body: { text: cuerpo }, action: { buttons: botones } };
    const enTexto = todosTienenPrecio
      ? `${cuerpo}\n\nRespondé *publicar* para cargarlos o *cancelar*.`
      : `${cuerpo}\n\nRespondé *todos a consultar* para publicarlos directo.`;
    await this.enviarInteractivo(c, interactivo, cuerpo, null, enTexto);
  }

  private async publicarLoteTurismo(c: Charla, forzarAConsultar: boolean): Promise<void> {
    if (!this.turismoLote) return;
    const fila = await this.prisma.whatsappOwnerNumber.findFirst({
      where: { id: c.numero.id, businessId: c.businessId },
      select: { importacion: true, importacionAt: true },
    });
    const lote = fila ? loteTurismoVigente(fila) : null;
    const reclamado = lote
      ? await this.prisma.whatsappOwnerNumber.updateMany({
          where: { id: c.numero.id, businessId: c.businessId, importacion: { not: Prisma.DbNull } },
          data: { importacion: Prisma.DbNull, importacionAt: null },
        })
      : { count: 0 };
    if (!lote || reclamado.count === 0) {
      await this.contestar(c, 'Ese lote ya se publicó o venció. Mandame las fotos de nuevo si querés cargarlo.');
      return;
    }
    const n = lote.destinos.length;
    await this.contestar(c, `Publicando ${n} destino${n === 1 ? '' : 's'} en tu página…`);
    const r = await this.turismoLote.publicarLote(c.businessId, lote, forzarAConsultar);
    const negocio = await this.prisma.business.findFirst({ where: { id: c.businessId }, select: { subdomain: true } });
    const sub = negocio?.subdomain ?? 'destino-iguazu';
    const listaOk = r.creados.map((x) => `• *${x.nombre}*${x.precio > 0 ? ` (\$${Math.round(x.precio).toLocaleString('es-AR')} est.)` : ' (a consultar)'}`).join('\n');
    const listaErr = r.fallidos.length > 0 ? `\n\nNo pude cargar:\n${r.fallidos.map((f) => `• ${f.nombre}: ${f.error}`).join('\n')}` : '';
    const okMsg =
      r.creados.length > 0
        ? `Listo ✅ Publiqué *${r.creados.length}* destino${r.creados.length === 1 ? '' : 's'} en tu página:\n${listaOk}\n\nVerlos: https://${sub}.orbita.site${listaErr}\n\n¿Mandás otra tanda de fotos o armamos tu sección *Sobre nosotros*?`
        : `No pude publicar los destinos.${listaErr}`;
    await this.contestar(c, okMsg);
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
  private async enviarResumen(c: Charla, borrador: BorradorProducto, extra: string, esTurismo = false): Promise<void> {
    const resumen = resumenDelBorrador(borrador, { esTurismo });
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

const MAX_PRODUCTOS_EN_RONDA = 300;

function rondaVigente(n: { importacion: unknown; importacionAt: Date | null }): RondaDeFotos | null {
  return esRondaDeFotos(n.importacion) && !!n.importacionAt && Date.now() - n.importacionAt.getTime() <= VIGENCIA_DE_LA_RONDA_MS ? n.importacion : null;
}

function importacionVigente(n: { importacion: unknown; importacionAt: Date | null }): boolean {
  return esImportacionPendiente(n.importacion) && !!n.importacionAt && Date.now() - n.importacionAt.getTime() <= VIGENCIA_DEL_RESUMEN_MS;
}

function loteTurismoVigente(n: { importacion: unknown; importacionAt: Date | null }): LoteTurismoPendiente | null {
  return esLoteTurismoPendiente(n.importacion) && !!n.importacionAt && Date.now() - n.importacionAt.getTime() <= VIGENCIA_DEL_RESUMEN_MS ? n.importacion : null;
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
  if (id === ID_LOTE_CONSULTAR) return 'Todos a consultar';
  if (id === ID_LOTE_PRECIOS) return 'Poner precios';
  if (id === ID_LOTE_CORREGIR) return 'Corregir lista';
  if (id === ID_LOTE_PUBLICAR) return 'Publicar todos';
  if (id === ID_LOTE_CANCELAR) return 'Cancelar lote';
  if (id === ID_FOTOS_OK) return 'Confirmar las fotos';
  if (id === ID_FOTOS_NO) return 'Cancelar las fotos';
  return id === ID_PUBLICAR ? 'Publicar' : id === ID_COMO_BORRADOR ? 'Guardar borrador' : id === ID_CAMBIAR ? 'Cambiar' : 'una opción';
}
