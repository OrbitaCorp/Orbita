import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { Prisma, type WhatsappOwnerNumber } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CuotaService } from '../common/cuota/cuota.service';
import { describeError } from '../common/utils/describe-error.util';
import { LLM_ADAPTER_DUENO, type LlmAdapter, type LlmMessage } from '../orbi/llm/llm-adapter.interface';
import { OrbiParaElDuenoService, type PropuestaParaElDueno } from '../orbi/whatsapp/orbi-para-el-dueno.service';
import { esSoloSaludo, WhatsappService } from './whatsapp.service';
import { esSoloElNegocio, sonTodasTiendas } from './whatsapp-dueno-negocios';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappRuteoService } from './whatsapp-ruteo.service';
import { ID_PEDIDO, idDelPedido } from './whatsapp-dueno-pedidos';
import { WhatsappDuenoPedidosService } from './whatsapp-dueno-pedidos.service';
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
  type BorradorProducto, type ProductoApartado,
} from './whatsapp-dueno-borrador';
import {
  ID_JUNTAR, avisoDeApartadas, borradorDelSiguiente, datosDelSiguiente, diceQueSonDelMismo, juntarApartadas, repartirFotos, type MensajeConFotos, type Reparto,
} from './whatsapp-dueno-apartadas';
import { HerramientasDelDueno } from './whatsapp-dueno-tools';
import {
  ESCRIBIMELO, NO_ERA_NADA, NO_QUEDO_ANOTADO, PREGUNTA, VIGENCIA_DE_LA_PREGUNTA_MS, eraNada, idDeLaPregunta, motivoDeLaPregunta, noConto, pideAyuda, quedoAnotado, yaContoParaQue,
  type Motivo,
} from './lo-que-nos-cuenta';
import { esPedidoDeHumano, gracias, tipoDeFeedback } from './whatsapp-dueno-feedback';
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
import { SupportService, type TipoPorWhatsapp } from '../support/support.service';
import { MENSAJE_CUPO_AGOTADO, MENSAJE_FALLA_TECNICA, MENSAJE_SIN_ENTENDER } from './whatsapp-dueno-prompt';
import { turnoDelDueno, type ResultadoDelTurno } from './whatsapp-dueno-turno';
import { esParaLaPortada, esPedidoDelLink, mensajeDeLaPortada, mensajeDelLink } from './whatsapp-dueno-link';
import { ID_PASO, etiquetaDelPaso, leerPrimerosPasos, saludoDe } from './whatsapp-dueno-pasos';
import { WhatsappPrimerosPasosService, type DuenoEnLaGuia, type HablarleAlDueno } from './whatsapp-dueno-pasos.service';
import { mensajeSinAvanzado } from './whatsapp-dueno-plan';
import { WhatsappDuenoImagenService, type ProductoParaLaImagen } from './whatsapp-dueno-imagen.service';
import {
  ARMANDO, ID_IMAGEN, ID_IMAGEN_CON_PRECIO, ID_IMAGEN_FALTA_FOTO, ID_IMAGEN_FALTA_PRECIO, ID_IMAGEN_LISTA, ID_IMAGEN_OTRA, ID_IMAGEN_SIN_PRECIO, ID_IMAGEN_USADA, ID_IMAGEN_USAR,
  NO_SE_PUDO, PIDE_FOTO, PIDE_PRECIO, QUE_HACEMOS, cualDeEstos, deQueEsLaImagen, esFotoParaOtroProducto, esOtraVersion, esPedidoDeImagen, esPedidoGuardado, esUsarla, fondoPedido, leyendaDeLaImagen,
  pideConPrecio, precioContestado, precioEnElTexto, preguntaDeLoQueFalta, propuestaDesdeLaFoto, sinFotos, type PedidoDeImagen,
} from './whatsapp-dueno-imagen';
import {
  CANCELADA, CARGADOS_PARA_SUGERIR, CUAL_ES, DE_A_UNO, ID_TANDA, ID_TANDA_MISMO, ID_TANDA_NO, ID_TANDA_SI, ID_TANDA_SUGERIDA, ID_TANDA_VARIOS, MAX_PRODUCTOS_EN_TANDA, MIRANDO,
  SUGERIR_CADA_MS, aplicarLoDicho, conSusFotos, diceVarios, esCancelarTanda, esTandaPendiente, estaCompleta, invitacionATanda, listaDeLaTanda, nombreDicho, pedirPrecios,
  sonVariosPorLoEscrito, sugerenciaDeTanda, type ProductoDeLaTanda, type TandaPendiente,
} from './whatsapp-dueno-tanda';
import { contestarElAnalisis, pideAnalisisDeLaPagina } from '../weekly-reports/analisis-de-la-pagina';
import { esPedidoDeConsejos, mejorasPara, mensajeDeMejoras, revisarTienda } from '../weekly-reports/mejoras-de-la-tienda';
import { SELECT_DIRECCION_DE_LA_TIENDA, linkDelPanel, linksDeLaTienda } from '../common/utils/links-de-la-tienda';
import { rutaDelPanel } from '../orbi/navegacion/ruta';
import { diaYHoraArgentina } from '../common/utils/hora-argentina';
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
// número de su propia tienda o al de Órbita (`canalId` distinto de `businessId`), y en los dos es lo mismo. Es del plan Avanzado (los
// días de prueba lo tienen); con el plan normal, Orbi se lo explica (whatsapp-dueno-plan.ts).
//
// - Fotos o "cargar producto": se arma el producto nuevo en un borrador (whatsapp-dueno-tools.ts). Cuando está completo, el
//   SISTEMA le muestra el resumen con botones; recién cuando toca "Publicar" o "Guardar borrador" se crea, con el mismo servicio
//   que usa el formulario del panel. Con la foto, Orbi ya propone el nombre, la categoría y la descripción, y pregunta el precio.
// - Varias fotos, una por producto: las mira todas, pide los precios juntos y sigue como una lista (whatsapp-dueno-tanda.ts).
// - "Haceme una imagen para publicarlo con el precio", "ponele fondo blanco": la foto trabajada con "Fondo con IA", con el nombre
//   y el precio abajo (whatsapp-dueno-imagen.ts). Solo si lo pide: si no, la foto queda como la mandó.
// - Un Excel (.xlsx o .csv) o filas pegadas de una planilla: se leen con la lógica de Importar del panel, se le muestra el
//   resumen y recién con "Importar" se crean (whatsapp-dueno-importacion.ts). Si no es la plantilla (otras columnas, una lista del
//   bloc de notas, un texto largo), la IA lo acomoda y se ofrece "Ver en Excel". Después de importar, Orbi pide las fotos de cada
//   producto nuevo, de a uno. Si pide "la plantilla", se la manda como archivo.
// - Quien creó su tienda por WhatsApp recibe los primeros pasos de a uno: productos, email, diseño y cobros (whatsapp-dueno-pasos.ts).
// - Todo lo demás (precios, stock, descuentos, cupones, pedidos, ventas): el MISMO Orbi del panel, con sus herramientas, permisos
//   y cuota (OrbiParaElDuenoService). Cada cambio le llega como un mensaje con "Confirmar" y "Cancelar".
//
// La IA propone, el sistema valida y el dueño confirma: nada se escribe sin que toque un botón (o diga "sí" al resumen).
//
// Corre DENTRO del pedido del webhook (Cloud Run no le da CPU a lo que queda corriendo después de contestar), por eso la espera es
// un sleep: al despertar mira si llegó otro mensaje y, si llegó, le deja el turno a ese.

const HISTORIAL = 16;
const ESPERA_DEL_ALBUM_MS = 8000;
const AVISO_SIN_PACK_CADA_MS = 3600_000;
/** Por el número de Órbita no hay cupo del paquete: el armado de productos tiene este tope diario por tienda. */
const TURNOS_DE_ARMADO_POR_DIA = 150;
/** El resumen de una importación o de un cambio vale este tiempo: después hay que volver a pedirlo. */
const VIGENCIA_DEL_RESUMEN_MS = 30 * 60_000;
/** La ronda de fotos después de importar: puede mandarlas a la tarde. */
const VIGENCIA_DE_LA_RONDA_MS = 12 * 3600_000;
/** "Haceme una imagen" sin foto: se usa la última que mandó, si es de hace poco. */
const VIGENCIA_DE_LA_FOTO_MS = 2 * 3600_000;
/** En el saliente que avisa que un producto quedó cargado: para contarlos y para saber de cuál era la última foto. */
export const ID_PRODUCTO_CARGADO = 'dueno-cargado';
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
  /\b(ch[oó]fer(?:es)?|conductor(?:es|a)?|equipo\s+de\s+choferes)\b/i.test(t) && !/\bsobre\s+nosotros\b/i.test(t);

/** Una foto de un vehículo para la flota de la página. "Foto de mi auto", sin más, sigue siendo de Sobre nosotros. */
export const esFotoParaFlota = (t: string): boolean =>
  /\b(flota|(?:para|en)\s+(?:mis\s+|los\s+)?veh[ií]culos|veh[ií]culo\s+nuevo|nuevo\s+veh[ií]culo|(?:sum|agreg|carg|sub)\w*[áéíó]?\s+(?:(?:este|esta|mi|otr[oa]|un|una|el|la)\s+)?(?:veh[ií]culo|auto|camioneta|combi|van|minib[uú]s|remis|taxi))\b/i.test(t) &&
  !/\bsobre\s+nosotros\b|\bch[oó]fer/i.test(t);

export const ultimoMensajePidioFotoFlota = (t: string | null | undefined): boolean =>
  !!t && /\b(flota|veh[ií]culos?)\b/i.test(t) && /\bfotos?\b/i.test(t) && !/\bsobre\s+nosotros\b|\bch[oó]fer/i.test(t);

export const ultimoMensajePidioFotoChofer = (t: string | null | undefined): boolean =>
  !!t && /\bch[oó]fer(?:es)?\b/i.test(t) && /\b(foto|imagen|auto|veh[ií]culo|sumar|agregar|cargar)\b/i.test(t) && !/\bsobre\s+nosotros\b/i.test(t);

export const esCambioDeFotoEnBorrador = (t: string): boolean =>
  /\b(otra\s+foto|m[aá]s\s+fotos?|sum[aá]|agreg[aá]|cambi[aá]|reemplaz[aá]|principal|portada|esta\s+tambi[eé]n|del\s+mismo|este\s+mismo)\b/i.test(t);

export const esFotoParaSobreNosotros = (t: string): boolean =>
  /\b(sobre\s+nosotros|sobre\s+m[ií]|mi\s+foto|foto\s+m[ií]a|foto\s+(de\s+m[ií]|del\s+auto|de\s+mi\s+auto|del\s+veh[ií]culo|de\s+mi\s+veh[ií]culo|del\s+chofer|de\s+la\s+chofer|del\s+taxi|de\s+mi\s+taxi|de\s+presentaci[oó]n|de\s+perfil)|mi\s+(auto|veh[ií]culo|taxi|camioneta|historia|presentaci[oó]n))\b/i.test(t);

export const ultimoMensajePidioFotoSobreNosotros = (t: string | null | undefined): boolean =>
  !!t && /\bsobre\s+nosotros\b/i.test(t) && /\b(foto|imagen|auto|veh[ií]culo|chofer|tuya)\b/i.test(t);

export const esCambiarDeTienda = (t: string): boolean => /\b(cambiar|otra|otro|elegir|cambi[aá])\s+(de\s+)?(la\s+|el\s+)?(tienda|negocio|espacio|local)\b/i.test(t);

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
    @Optional() private readonly imagenes?: WhatsappDuenoImagenService,
    @Optional() private readonly pasos?: WhatsappPrimerosPasosService,
    @Optional() private readonly pedidos?: WhatsappDuenoPedidosService,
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
    // 3a. Tiene varios negocios y no dijo de cuál habla: se le pregunta, y lo que escribió queda pendiente hasta que elija
    // (WhatsappDuenosService#elegirNegocio lo pasa al negocio elegido).
    if (grupo[grupo.length - 1].preguntarNegocio && tiendas.length > 1 && !pendientes.every((p) => esRespuestaAutomatica(p.texto ?? ''))) {
      const quien = await this.prisma.whatsappOwnerNumber.findFirst({ where: { id: numero.id, businessId } });
      if (quien) await this.enviarTiendas({ businessId, canalId, numero: quien, ultimaEntrada }, tiendas);
      return;
    }
    const reclamo = await this.prisma.whatsappOwnerMessage.updateMany({ where: { businessId, id: { in: pendientes.map((p) => p.id) }, procesadoAt: null }, data: { procesadoAt: new Date() } });
    if (reclamo.count === 0) return;

    const actual = await this.prisma.whatsappOwnerNumber.findFirst({ where: { id: numero.id, businessId } });
    if (!actual) return; // lo desvincularon mientras tanto
    let entrantes: Entrante[] = pendientes.map((p) => ({ id: p.id, externalId: p.externalId, tipo: p.tipo, texto: p.texto, opcionId: p.opcionId, adjuntos: p.adjuntos, createdAt: p.createdAt }));
    const esTurnos = !!grupo[grupo.length - 1].esTurnos;
    const este = tiendas.length > 1 ? tiendas.find((t) => t.businessId === businessId) : undefined;
    const c: Charla = { businessId, canalId, numero: actual, ultimaEntrada, ...(este ? { deVarios: este.nombre } : {}) };
    const respuesta = (texto: string, opcionId?: string) => this.contestar(c, texto, opcionId);
    let ultimo = entrantes[entrantes.length - 1];

    // 3b. El saludo o la ausencia automática del WhatsApp Business del dueño ("¡Gracias por escribir a…! En un ratito te
    // respondemos") no es el dueño hablando: no se contesta. Pasó con el aviso «tu tienda se maneja por WhatsApp» (16/12):
    // el celular de la tienda le respondió solo y Orbi le contestó como si fuera el dueño.
    if (entrantes.every((e) => !e.opcionId && !e.adjuntos && esRespuestaAutomatica(e.texto ?? ''))) return;

    // 4. Cambiar de tienda (solo por el número de Órbita, si el número es dueño de varias). Antes que el plan: puede tener una tienda
    // con el Avanzado y otra sin.
    const soloEligio = !!este && !ultimo.opcionId && esSoloElNegocio(ultimo.texto, { tienda: este.nombre, rubro: este.rubro ?? '', esTurnos });
    if (ultimo.opcionId?.startsWith(ID_ELEGIR_TIENDA) || soloEligio) {
      // Lo que había pedido antes de elegir: se atiende ahora, sin que lo repita. Un «hola» no es un pedido.
      const antes = entrantes.slice(0, -1).filter((e) => e.opcionId || e.adjuntos || (e.texto.trim() && !esSoloSaludo({ type: 'text', text: { body: e.texto } })));
      if (antes.length === 0) {
        const nombre = este?.nombre ?? (await this.prisma.business.findFirst({ where: { id: businessId }, select: { name: true } }))?.name;
        await respuesta(`Listo, ahora estás manejando *${nombre ?? 'tu negocio'}*. ¿Qué necesitás?`);
        return;
      }
      entrantes = antes;
      ultimo = antes[antes.length - 1];
    }
    if (tiendas.length > 1 && entrantes.some((e) => esCambiarDeTienda(e.texto))) {
      await this.enviarTiendas(c, tiendas);
      return;
    }

    // 4b. Contesta lo que le preguntó Orbi, o pide ayuda o una persona: se anota, se avisa por correo y la charla sigue. Antes que el
    // plan: vale para todos.
    if (!ultimo.opcionId && (await this.loQueNosCuenta(c, entrantes))) return;

    // 5. Tener a Orbi de asistente por WhatsApp es del plan Avanzado, por los dos números (los días de prueba lo incluyen).
    if (!(await this.bot.tienePack(businessId))) {
      await this.atenderSinAvanzado(c, entrantes, porOrbita, esTurnos);
      return;
    }

    // 6. Botones de un cambio que propuso Orbi, y de una importación.
    if (ultimo.opcionId?.startsWith(ID_CONFIRMAR) || ultimo.opcionId?.startsWith(ID_CANCELAR)) {
      await this.resolverPropuesta(c, ultimo.opcionId);
      return;
    }
    // Un negocio de Turnos no tiene productos ni pedidos: lo que sigue es de la tienda.
    if (esTurnos) {
      await this.atenderTurnos(c, entrantes);
      return;
    }
    // 6a. Los botones de un pedido (el aviso de pedido nuevo y los que siguen). Puede tocar los de dos pedidos seguidos: se
    // atienden todos, y si además escribió algo, sigue.
    const dePedidos = this.pedidos ? entrantes.filter((e) => e.opcionId?.startsWith(ID_PEDIDO)) : [];
    for (const e of dePedidos) await this.botonDePedido(c, e.opcionId!);
    if (dePedidos.some((e) => e.id === ultimo.id)) return;
    // 6b. Los diseños de la portada: "Ver diseños" (al terminar el alta), "Ver más diseños" o el que eligió de la lista.
    if (ultimo.opcionId?.startsWith(ID_DISENOS)) {
      await this.botonDeDisenos(c, ultimo.opcionId);
      return;
    }
    // 6b bis. Los primeros pasos después de crear la tienda, de a uno.
    if (this.pasos && ultimo.opcionId?.startsWith(ID_PASO)) {
      await this.pasos.boton(this.enLaGuia(c), ultimo.opcionId, this.hablarle(c));
      return;
    }
    // 6c. Los botones de la imagen para publicar y de varios productos juntos.
    if (ultimo.opcionId?.startsWith(ID_IMAGEN)) {
      await this.botonDeImagen(c, ultimo);
      return;
    }
    if (ultimo.opcionId?.startsWith(ID_TANDA) && (await this.tandaDeProductos(c, entrantes, '', porOrbita))) return;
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
      // Un álbum de fotos llega con un aviso 'unsupported' adelante y las fotos unos segundos después: si vienen, las atiende ese aviso.
      if (entrantes.every((e) => e.tipo === 'unsupported')) {
        await dormir(espera > 0 ? ESPERA_DEL_ALBUM_MS : 0);
        if (await this.prisma.whatsappOwnerMessage.findFirst({ where: { businessId, ownerNumberId: numero.id, direction: 'IN', createdAt: { gt: ultimaEntrada } }, select: { id: true } })) return;
      }
      await respuesta('Por ahora entiendo texto, fotos y archivos de Excel. Escribime lo que necesitás 🙏');
      return;
    }

    const textoJunto = entrantes.filter((e) => !e.opcionId && e.texto.trim()).map((e) => e.texto).join('\n');

    // 8. Lo que contesta a los primeros pasos: el código del email, su alias, "seguir". Va antes que la lectura de productos,
    // que tomaría esos números como precios.
    if (this.pasos && !ultimo.opcionId && entrantes.every((e) => e.tipo === 'text')) {
      const guia = this.enLaGuia(c);
      if (await this.pasos.aceptaVerDisenos(guia, textoJunto)) {
        await this.enviarDisenos(c, 0);
        return;
      }
      const b = borradorVigente(actual.borrador);
      if (await this.pasos.escrito(guia, textoJunto, this.hablarle(c), (!!b && tieneContenido(b)) || !!actual.importacion)) return;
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
    // «Poné esta en la portada»: va el link de esa pantalla. Con un producto a medio armar, la portada es su foto principal.
    const enCurso = borradorVigente(actual.borrador);
    if (!ultimo.opcionId && !ronda && !loteTurismo && !(enCurso && tieneContenido(enCurso)) && esParaLaPortada(textoJunto, conFotos)) {
      const negocio = await this.prisma.business.findFirst({ where: { id: businessId }, select: { subdomain: true } });
      if (negocio) {
        await this.contestar(c, mensajeDeLaPortada(linkDelPanel(negocio.subdomain, rutaDelPanel('configuracion', 'apariencia')), conFotos));
        return;
      }
    }
    // "Haceme una imagen para publicarlo con el precio": antes que el armado, que tomaría la foto como un producto nuevo.
    if (!ultimo.opcionId && (await this.imagenPedida(c, entrantes, textoJunto, borradorVigente(actual.borrador)))) return;
    // Varias fotos, una por producto (y lo que contesta después: los precios, "son del mismo").
    if (!ultimo.opcionId && (await this.tandaDeProductos(c, entrantes, textoJunto, porOrbita))) return;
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
    // "Analizá mi página": lo que está bien, qué le mejoraría y cómo llegar a más gente (sin IA).
    if (!conFotos && !ultimo.opcionId && pideAnalisisDeLaPagina(textoJunto)) {
      await this.contestar(c, await contestarElAnalisis(this.prisma, this.config, c.businessId));
      return;
    }
    // "¿Cómo mejoro mi tienda?": la revisión de la tienda con reglas fijas, la misma del reporte de los lunes (sin IA).
    if (!conFotos && !ultimo.opcionId && esPedidoDeConsejos(textoJunto)) {
      const revision = await revisarTienda(this.prisma, c.businessId);
      await this.contestar(c, mensajeDeMejoras(mejorasPara(revision, 4), revision.esTurismo));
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
        let esFlota = esFotoParaFlota(textoJunto);
        let esChofer = !esFlota && esFotoParaChofer(textoJunto);
        let esSobreNosotros = !esFlota && !esChofer && esFotoParaSobreNosotros(textoJunto);
        // "Mi auto" se entiende según lo último que le pidió Orbi: para la flota o para Sobre nosotros.
        const dudoso = !esFlota && !esChofer && !/\bsobre\s+nosotros\b/i.test(textoJunto);
        if (dudoso && !(borradorActivo && tieneContenido(borradorActivo))) {
          const ultimoSaliente = await this.prisma.whatsappOwnerMessage.findFirst({
            where: { businessId, ownerNumberId: actual.id, direction: 'OUT' },
            orderBy: { createdAt: 'desc' },
            select: { texto: true, createdAt: true },
          });
          if (ultimoSaliente && Date.now() - ultimoSaliente.createdAt.getTime() <= VIGENCIA_DEL_RESUMEN_MS) {
            if (ultimoMensajePidioFotoFlota(ultimoSaliente.texto)) esFlota = true;
            else if (esSobreNosotros) { /* lo dijo el texto y no se le pidió otra cosa */ }
            else if (ultimoMensajePidioFotoChofer(ultimoSaliente.texto)) esChofer = true;
            else if (ultimoMensajePidioFotoSobreNosotros(ultimoSaliente.texto)) esSobreNosotros = true;
          }
        }
        if (esFlota) {
          const notaFotos = urlsFotos
            .map((u, i) => `[Foto ${urlsFotos.length > 1 ? `${i + 1} ` : ''}adjunta para la flota de Vehículos: ${u}]`)
            .join('\n');
          await this.gestionar(c, entrantes, [textoJunto, notaFotos].filter(Boolean).join('\n'));
          return;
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
      !!ultimo.opcionId?.startsWith(ID_JUNTAR) ||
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

  // ── Un negocio de Turnos ───────────────────────────────────────────────────

  /** El dueño de una barbería, una estética…: confirmar con un «sí», y lo demás con Orbi. */
  private async atenderTurnos(c: Charla, entrantes: Entrante[]): Promise<void> {
    const ultimo = entrantes[entrantes.length - 1];
    if (this.pasos && ultimo.opcionId?.startsWith(ID_PASO)) {
      await this.pasos.boton(this.enLaGuia(c), ultimo.opcionId, this.hablarle(c));
      return;
    }
    const texto = entrantes.filter((e) => !e.opcionId && e.texto.trim() && !(e.adjuntos && e.texto.startsWith('[')) && !e.texto.startsWith('[Foto que no')).map((e) => e.texto).join('\n');
    if (!texto.trim()) {
      await this.contestar(c, entrantes.some((e) => e.tipo === 'image' || e.tipo === 'document')
        ? 'Las fotos y los archivos de tu negocio se cargan en el panel. Por acá escribime lo que necesitás: tu agenda, un precio, un día que no trabajás…'
        : 'Por ahora entiendo solo texto. Escribime lo que necesitás 🙏');
      return;
    }
    // Lo que contesta a los primeros pasos: el código del email, «están bien», «listo».
    if (this.pasos && !ultimo.opcionId && (await this.pasos.escrito(this.enLaGuia(c), texto, this.hablarle(c), false))) return;
    if (!ultimo.opcionId && esConfirmacion(ultimo.texto)) {
      const propuesta = await this.ultimaPropuesta(c);
      if (propuesta) {
        await this.resolverPropuesta(c, `${ID_CONFIRMAR}${propuesta}`);
        return;
      }
    }
    await this.gestionar(c, entrantes, texto);
  }

  // ── Los primeros pasos (whatsapp-dueno-pasos.ts) ──────────────────────────

  private enLaGuia(c: Charla): DuenoEnLaGuia {
    return { businessId: c.businessId, numeroId: c.numero.id, memberId: c.numero.createdBy ?? null };
  }

  private hablarle(c: Charla): HablarleAlDueno {
    return {
      texto: (t, opcionId) => this.contestar(c, t, opcionId),
      botones: (t, botones, opcionId) =>
        this.enviarInteractivo(
          c,
          { type: 'button', body: { text: t.slice(0, 1024) }, action: { buttons: botones.map((b) => ({ type: 'reply', reply: { id: b.id, title: b.titulo } })) } },
          t, opcionId, t,
        ),
    };
  }

  /** Si con esto terminó el paso en el que estaba, le manda el siguiente. */
  private async seguirPasos(c: Charla): Promise<void> {
    if (!(await this.pasos?.avanzar(this.enLaGuia(c), this.hablarle(c)))) await this.pasos?.trasCambio(this.enLaGuia(c), this.hablarle(c));
  }

  /**
   * Sigue la guía con quien creó su tienda por WhatsApp y dejó de contestar: le dice qué hizo ya y le manda el paso que falta,
   * dentro de las 24 h en que se le puede escribir (texto común, sin plantilla ni costo). Uno por cada vez que deja de
   * contestar, y no más de dos por el mismo paso. Lo llama el cron por el número de Órbita (`canalId`).
   * `toca`: si ya corresponde. `libre`: nadie del equipo está hablando con esa persona.
   */
  async recordarPrimerosPasos(
    canalId: string,
    ahora: Date,
    o: { desde: Date; toca: (n: { ultimaEntrada: Date; recordarAt?: string }) => boolean; reclamar: (clave: string) => Promise<boolean>; libre: (waId: string) => Promise<boolean> },
  ): Promise<{ enviados: number }> {
    if (!this.pasos) return { enviados: 0 };
    const numeros = await this.prisma.whatsappOwnerNumber.findMany({
      where: { primerosPasos: { not: Prisma.DbNull }, lastInboundAt: { gte: o.desde }, business: { deletedAt: null } },
      orderBy: { lastInboundAt: 'asc' },
      take: 200,
    });
    let enviados = 0;
    for (const numero of numeros) {
      const guia = leerPrimerosPasos(numero.primerosPasos);
      const ultimaEntrada = numero.lastInboundAt;
      if (!guia || guia.terminado || !ultimaEntrada) continue;
      if (guia.avisadoAt && new Date(guia.avisadoAt) > ultimaEntrada) continue;
      if (!o.toca({ ultimaEntrada, recordarAt: guia.recordarAt })) continue;
      try {
        if (!(await o.libre(numero.waId)) || !(await this.bot.tienePack(numero.businessId)) || !(await o.reclamar(`${numero.id}:${ultimaEntrada.toISOString()}`))) continue;
        const c: Charla = { businessId: numero.businessId, canalId, numero, ultimaEntrada };
        if (await this.pasos.avanzar(this.enLaGuia(c), this.hablarle(c), { forzar: true, saludo: saludoDe(diaYHoraArgentina(ahora).hhmm) })) enviados++;
      } catch (e) {
        this.logger.warn(`No se pudo recordar los primeros pasos (${numero.businessId}): ${describeError(e)}`);
      }
    }
    return { enviados };
  }

  // ── Sin el plan Avanzado ───────────────────────────────────────────────────

  /**
   * La tienda tiene el plan normal (o se le terminó la prueba). Orbi no maneja la tienda, pero sigue resolviendo lo que no es ser su
   * asistente: pagar el plan, entrar al panel y avisar de un error.
   */
  private async atenderSinAvanzado(c: Charla, entrantes: Entrante[], porOrbita: boolean, esTurnos = false): Promise<void> {
    const ultimo = entrantes[entrantes.length - 1];
    const texto = entrantes.filter((e) => !e.opcionId && e.texto.trim()).map((e) => e.texto).join('\n');
    const yaAvisado = !!c.numero.lastReplyAt && Date.now() - c.numero.lastReplyAt.getTime() <= AVISO_SIN_PACK_CADA_MS;
    if (!porOrbita && yaAvisado) return;
    if (porOrbita) {
      if (!ultimo.opcionId && (await this.atenderAtajo(c, ultimo, texto))) return;
      const reporte = tipoDeFeedback(texto);
      if (reporte && (await this.anotarFeedback(c, texto, reporte))) return;
    }
    const [negocio, sub] = await Promise.all([
      this.prisma.business.findFirst({ where: { id: c.businessId }, select: { name: true, industry: true } }),
      this.prisma.subscription.findUnique({ where: { businessId: c.businessId }, select: { esPrueba: true, origin: true } }),
    ]);
    await this.contestar(c, mensajeSinAvanzado({ tienda: negocio?.name ?? (esTurnos ? 'tu negocio' : 'tu tienda'), pruebaVencida: !!sub?.esPrueba && sub.origin === 'COMP', yaAvisado, esTurnos, esTraslados: negocio?.industry === 'turismo' }));
  }

  /**
   * Lo que el dueño nos quiere contar (lo-que-nos-cuenta.ts): «necesito ayuda», «quiero hablar con una persona» o la respuesta a lo
   * que Orbi le preguntó. Queda en Soporte, sale el correo al equipo y Orbi sigue en la charla. Devuelve si ya se lo atendió.
   */
  private async loQueNosCuenta(c: Charla, entrantes: Entrante[]): Promise<boolean> {
    const fotos = entrantes.flatMap((e) => fotosDe(e.adjuntos));
    const texto = entrantes.filter((e) => !e.opcionId && e.texto.trim() && !e.texto.startsWith('[Foto que no') && !e.texto.startsWith('[Archivo ')).map((e) => e.texto.trim()).join('\n');
    const preguntar = (m: Motivo) => this.contestar(c, PREGUNTA[m], idDeLaPregunta(m));
    if (esPedidoDeHumano(texto)) {
      const numero = await this.anotar(c, texto, 'persona');
      if (numero === null) await this.contestar(c, NO_QUEDO_ANOTADO);
      else if (yaContoParaQue(texto)) await this.contestar(c, quedoAnotado('persona', numero));
      else await preguntar('persona');
      return true;
    }
    if (pideAyuda(texto)) {
      await preguntar('ayuda');
      return true;
    }
    const motivo = await this.preguntaPendiente(c);
    if (!motivo) return false;
    if (!texto && fotos.length === 0) {
      await this.contestar(c, ESCRIBIMELO, idDeLaPregunta(motivo));
      return true;
    }
    if (fotos.length === 0 && noConto(texto)) {
      await preguntar(motivo === 'persona' ? 'ayuda' : motivo);
      return true;
    }
    if (fotos.length === 0 && eraNada(texto)) {
      await this.contestar(c, NO_ERA_NADA);
      return true;
    }
    // «Quiero pagar» o «quiero entrar al panel» no es la respuesta: le va el link. Salvo que cuente que no pudo.
    if (fotos.length === 0 && texto.length <= 40 && tipoDeFeedback(texto) !== 'error' && (await this.atenderAtajo(c, entrantes[entrantes.length - 1], texto))) return true;
    const numero = await this.anotar(c, [texto, ...fotos.map((f) => `Mandó una foto: ${f}`)].filter(Boolean).join('\n'), motivo);
    if (numero === null) {
      await this.contestar(c, NO_QUEDO_ANOTADO, idDeLaPregunta(motivo));
      return true;
    }
    // Una duda («¿cómo pongo el precio?») a lo mejor la resuelve Orbi en el momento, si lo tiene en su plan.
    const sigueOrbi = (motivo === 'ayuda' || motivo === 'persona') && fotos.length === 0 && !!this.orbi && (await this.bot.tienePack(c.businessId));
    await this.contestar(c, quedoAnotado(motivo, numero, sigueOrbi));
    if (sigueOrbi) await this.gestionar(c, entrantes, texto, true);
    return true;
  }

  /** ¿Lo último que dijo Orbi fue preguntarle algo de esto? */
  private async preguntaPendiente(c: Charla): Promise<Motivo | null> {
    const ultimo = await this.prisma.whatsappOwnerMessage.findFirst({
      where: { businessId: c.businessId, ownerNumberId: c.numero.id, direction: 'OUT' }, orderBy: { createdAt: 'desc' }, select: { opcionId: true, createdAt: true },
    });
    return ultimo && Date.now() - ultimo.createdAt.getTime() <= VIGENCIA_DE_LA_PREGUNTA_MS ? motivoDeLaPregunta(ultimo.opcionId) : null;
  }

  /** Un error o una idea sobre Órbita: queda en Soporte del superadmin y se avisa por mail. Devuelve si quedó anotado. */
  private async anotarFeedback(c: Charla, texto: string, tipo: 'error' | 'sugerencia'): Promise<boolean> {
    const numero = await this.anotar(c, texto, tipo);
    if (numero === null) return false;
    await this.contestar(c, gracias(tipo, numero));
    return true;
  }

  /** El número de consulta que le quedó en Soporte, o null si no se pudo. */
  private async anotar(c: Charla, texto: string, tipo: TipoPorWhatsapp): Promise<number | null> {
    try {
      return (await this.soporte?.desdeWhatsapp(c.businessId, c.numero.waId, texto, tipo)) ?? null;
    } catch (e) {
      this.logger.warn(`No se pudo anotar el reporte de ${c.businessId}: ${describeError(e)}`);
      return null;
    }
  }

  // ── Varios productos de una, por foto (whatsapp-dueno-tanda.ts) ───────────

  private async guardarTanda(c: Charla, t: TandaPendiente | null): Promise<void> {
    const data = t ? { importacion: t as unknown as Prisma.InputJsonValue, importacionAt: new Date() } : { importacion: Prisma.DbNull, importacionAt: null };
    await this.prisma.whatsappOwnerNumber.updateMany({ where: { id: c.numero.id, businessId: c.businessId }, data });
    c.numero = { ...c.numero, importacion: (t as unknown as Prisma.JsonValue) ?? null, importacionAt: t ? new Date() : null };
  }

  /**
   * ¿Es una tanda de productos? Sí cuando él lo dijo (el botón, o cada foto con su nombre y precio); con 3 fotos o más sin nada
   * escrito se le pregunta. Devuelve si el mensaje era para esto.
   */
  private async tandaDeProductos(c: Charla, entrantes: Entrante[], texto: string, porOrbita: boolean): Promise<boolean> {
    if (!this.imagenes || !this.importacion) return false;
    const tanda = tandaVigente(c.numero);
    const ultimo = entrantes[entrantes.length - 1];
    const mensajes = entrantes.map((e) => ({ fotos: fotosDe(e.adjuntos), texto: e.opcionId ? '' : e.texto }));
    const nuevas: ProductoDeLaTanda[] = mensajes.flatMap((m) => m.fotos.map((url) => ({ fotos: [url], ...(m.texto.trim() ? { dicho: m.texto.trim().slice(0, 300) } : {}) })));

    if (ultimo.opcionId === ID_TANDA_SI) {
      await this.guardarTanda(c, { tanda: 'ESPERANDO_FOTOS', productos: [] });
      await this.contestar(c, invitacionATanda(await this.productos.esVidriera(c.businessId)));
      return true;
    }
    if (ultimo.opcionId === ID_TANDA_NO) {
      await this.contestar(c, DE_A_UNO);
      return true;
    }
    if (ultimo.opcionId === ID_TANDA_MISMO || ultimo.opcionId === ID_TANDA_VARIOS) {
      if (!tanda?.productos.length) {
        await this.contestar(c, 'Esas fotos ya las usamos. Mandámelas de nuevo si querés cargarlas.');
        return true;
      }
      if (ultimo.opcionId === ID_TANDA_VARIOS) await this.leerTanda(c, tanda.productos, porOrbita);
      else await this.tandaDeUnSoloProducto(c, tanda, [], porOrbita);
      return true;
    }
    if (ultimo.opcionId) return false;

    if (nuevas.length === 0) {
      if (!tanda || tanda.productos.length === 0 || !texto.trim()) return false;
      if (esCancelarTanda(texto)) {
        await this.guardarTanda(c, null);
        await this.contestar(c, CANCELADA);
        return true;
      }
      if (tanda.tanda === 'CUAL') {
        if (diceVarios(texto)) await this.leerTanda(c, tanda.productos, porOrbita);
        else await this.tandaDeUnSoloProducto(c, tanda, entrantes, porOrbita);
        return true;
      }
      const productos = aplicarLoDicho(tanda.productos, texto);
      if (!productos) return false;
      if (productos.length === 0) {
        await this.guardarTanda(c, null);
        await this.contestar(c, CANCELADA);
        return true;
      }
      await this.leerTanda(c, productos, porOrbita);
      return true;
    }

    // Llegan fotos. Un álbum puede entrar partido en dos: las que siguen se suman a las que ya mandó.
    const borrador = borradorVigente(c.numero.borrador);
    if (borrador && tieneContenido(borrador)) return false;
    if (tanda) {
      const juntas = [...tanda.productos, ...nuevas];
      if (tanda.tanda !== 'CUAL') await this.leerTanda(c, juntas, porOrbita);
      else if (diceVarios(texto) || sonVariosPorLoEscrito(mensajes)) await this.leerTanda(c, juntas, porOrbita);
      else if (texto.trim()) await this.tandaDeUnSoloProducto(c, tanda, entrantes, porOrbita);
      else await this.preguntarCual(c, juntas);
      return true;
    }
    if (nuevas.length < 2 || (await this.productos.esTurismo(c.businessId))) return false;
    if (sonVariosPorLoEscrito(mensajes) || diceVarios(texto)) {
      await this.leerTanda(c, diceVarios(texto) && !sonVariosPorLoEscrito(mensajes) ? nuevas.map(({ fotos }) => ({ fotos })) : nuevas, porOrbita);
      return true;
    }
    if (nuevas.length >= 3 && !texto.trim()) {
      await this.preguntarCual(c, nuevas);
      return true;
    }
    return false;
  }

  private async preguntarCual(c: Charla, productos: ProductoDeLaTanda[]): Promise<void> {
    await this.guardarTanda(c, { tanda: 'CUAL', productos: productos.slice(0, MAX_PRODUCTOS_EN_TANDA) });
    const interactivo = {
      type: 'button',
      body: { text: CUAL_ES },
      action: { buttons: [{ type: 'reply', reply: { id: ID_TANDA_MISMO, title: 'Del mismo' } }, { type: 'reply', reply: { id: ID_TANDA_VARIOS, title: 'Uno por foto' } }] },
    };
    await this.enviarInteractivo(c, interactivo, CUAL_ES, null, `${CUAL_ES} Escribime *del mismo* o *uno por foto*.`);
  }

  /** Eran todas del mismo producto: sigue el armado de siempre, con esas fotos. */
  private async tandaDeUnSoloProducto(c: Charla, tanda: TandaPendiente, entrantes: Entrante[], porOrbita: boolean): Promise<void> {
    await this.guardarTanda(c, null);
    const fotos = tanda.productos.flatMap((p) => p.fotos).map((url) => ({ tipo: 'image', url }));
    const soloElMismo = /^\W*(son |es )?(todas? )?(el |del |de el |lo )?mism[oa]( producto)?\W*$/.test(normal(entrantes.map((e) => e.texto).join(' ')));
    const anteriores: Entrante = { id: '', externalId: null, tipo: 'image', texto: '', opcionId: null, adjuntos: fotos, createdAt: new Date() };
    await this.armarProducto(c, [anteriores, ...(soloElMismo ? [] : entrantes)], porOrbita);
  }

  /** Mira las fotos que falten, pide los precios si no los tiene y, con todo, la lee como cualquier lista: resumen y "Importar". */
  private async leerTanda(c: Charla, crudos: ProductoDeLaTanda[], porOrbita: boolean): Promise<void> {
    if (!(await this.hayCupo(c, porOrbita))) return;
    const productos = crudos.slice(0, MAX_PRODUCTOS_EN_TANDA).map((p) => ({ ...p }));
    const sinMirar = productos.filter((p) => !p.nombre && !nombreDicho(p.dicho));
    if (sinMirar.length > 0) {
      await this.contestar(c, MIRANDO);
      const categorias = await this.productos.cargarCategorias(c.businessId);
      const cola = [...sinMirar];
      const mirar = async () => {
        for (let p = cola.shift(); p; p = cola.shift()) {
          const v = await this.imagenes!.mirarFoto(c.businessId, p.fotos[0], categorias);
          if (v?.nombre) p.nombre = v.nombre;
          if (v?.categoria) p.categoria = v.categoria.nombre;
        }
      };
      await Promise.all([mirar(), mirar(), mirar()]);
    }
    if (!estaCompleta(productos)) {
      await this.guardarTanda(c, { tanda: 'PRECIOS', productos });
      await this.contestar(c, pedirPrecios(productos, { vidriera: await this.productos.esVidriera(c.businessId), deMas: crudos.length - productos.length }));
      return;
    }
    await this.leerImportacion(c, { texto: listaDeLaTanda(productos), productos });
  }

  /** Viene cargando de a uno: se le cuenta que puede mandar varios juntos, una sola vez, y sigue como quiera. */
  private async sugerirTanda(c: Charla): Promise<void> {
    if (!this.imagenes || !this.importacion) return;
    const de = { businessId: c.businessId, ownerNumberId: c.numero.id, direction: 'OUT' as const };
    const [cargados, yaSugerida] = await Promise.all([
      this.prisma.whatsappOwnerMessage.count({ where: { ...de, opcionId: ID_PRODUCTO_CARGADO, createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } } }),
      this.prisma.whatsappOwnerMessage.findFirst({ where: { ...de, opcionId: ID_TANDA_SUGERIDA, createdAt: { gte: new Date(Date.now() - SUGERIR_CADA_MS) } }, select: { id: true } }),
    ]);
    if (cargados < CARGADOS_PARA_SUGERIR || yaSugerida) return;
    const texto = sugerenciaDeTanda(cargados);
    const interactivo = {
      type: 'button',
      body: { text: texto },
      action: { buttons: [{ type: 'reply', reply: { id: ID_TANDA_SI, title: 'Mandar varias' } }, { type: 'reply', reply: { id: ID_TANDA_NO, title: 'Sigo de a uno' } }] },
    };
    await this.enviarInteractivo(c, interactivo, texto, ID_TANDA_SUGERIDA, texto);
  }

  // ── La imagen para publicar (whatsapp-dueno-imagen.ts) ────────────────────

  /**
   * "Haceme una imagen para publicarlo con el precio", y lo que sigue en esa charla (el precio, la foto que faltaba, "otra"). Devuelve
   * si era para esto. La foto sale de: la que mandó ahora, la del producto que está armando, la del producto que nombra, la
   * del producto del que venían hablando ("una imagen de eso"), o la última que mandó.
   */
  private async imagenPedida(c: Charla, entrantes: Entrante[], texto: string, borrador: BorradorProducto | null): Promise<boolean> {
    if (!this.imagenes) return false;
    const fotos = entrantes.flatMap((e) => fotosDe(e.adjuntos));
    const pide = esPedidoDeImagen(texto);
    const previa = await this.imagenAnterior(c);
    if (!pide && !previa) return false;
    if (await this.productos.esTurismo(c.businessId)) return false;

    if (!pide && previa) {
      const { pedido, opcionId, ref } = previa;
      if (opcionId.startsWith(ID_IMAGEN_FALTA_PRECIO) && fotos.length === 0) {
        const precio = precioContestado(texto);
        if (precio === undefined) return false;
        await this.hacerImagen(c, entrantes, precio === 'sin' ? { ...pedido, conPrecio: false } : { ...pedido, precio });
        return true;
      }
      if (opcionId.startsWith(ID_IMAGEN_FALTA_FOTO)) {
        if (fotos.length === 0) return this.imagenDeUnProducto(c, entrantes, pedido, texto);
        const precio = precioEnElTexto(texto);
        await this.hacerImagen(c, entrantes, { ...pedido, foto: fotos[0], ...(precio ? { precio, conPrecio: true } : {}) });
        return true;
      }
      if (opcionId.startsWith(ID_IMAGEN_LISTA) && fotos.length === 0) {
        if (esOtraVersion(texto)) await this.hacerImagen(c, entrantes, pedido, true);
        else if (esUsarla(texto)) await this.usarImagen(c, ref, pedido);
        else return false;
        return true;
      }
      return false;
    }

    const precio = precioEnElTexto(texto);
    const pedido: PedidoDeImagen = { tipo: 'imagen-ia', conPrecio: pideConPrecio(texto), ...(precio ? { precio } : {}), ...fondoPedido(texto) };
    if (fotos.length > 0) {
      await this.hacerImagen(c, entrantes, { ...pedido, foto: fotos[0] });
      return true;
    }
    const deQue = deQueEsLaImagen(texto);
    // Recién le mandó una y pide la de otro producto: "ahora una del termo".
    if (previa?.opcionId.startsWith(ID_IMAGEN_LISTA) && deQue === 'otro' && (await this.imagenDeUnProducto(c, entrantes, pedido, texto))) return true;
    // Sigue con la imagen que recién le mandó: "ponele fondo negro".
    if (previa?.opcionId.startsWith(ID_IMAGEN_LISTA) && previa.pedido.foto) {
      const { limpia: _l, motor: _m, estilo: _e, escena: _s, ...antes } = previa.pedido;
      await this.hacerImagen(c, entrantes, { ...antes, ...pedido, conPrecio: pedido.conPrecio || antes.conPrecio, precio: precio ?? antes.precio });
      return true;
    }
    if (borrador && !borrador.destino && borrador.fotos.length > 0) {
      const n = Number(/\bfoto (\d{1,2})\b/i.exec(texto)?.[1] ?? 1);
      const foto = (borrador.fotos[n - 1] ?? borrador.fotos[0]).url;
      const { nombre, descripcion, categoria } = borrador;
      await this.hacerImagen(c, entrantes, { ...pedido, foto, nombre, descripcion, categoria, precio: precio ?? borrador.precio });
      return true;
    }
    if (await this.imagenDeUnProducto(c, entrantes, pedido, texto)) return true;
    if (deQue !== 'otro' && (await this.imagenDe(c, entrantes, pedido, await this.productoDeLaCharla(c)))) return true;
    const reciente = await this.fotoReciente(c);
    if (reciente?.producto && (await this.imagenDeUnProducto(c, entrantes, pedido, reciente.producto))) return true;
    if (reciente && !reciente.producto) {
      await this.hacerImagen(c, entrantes, { ...pedido, foto: reciente.url });
      return true;
    }
    await this.contestarConPedido(c, PIDE_FOTO, ID_IMAGEN_FALTA_FOTO, pedido);
    return true;
  }

  /** La imagen de un producto que ya está en la tienda, por su nombre. False si el texto no nombra ninguno. */
  private async imagenDeUnProducto(c: Charla, entrantes: Entrante[], pedido: PedidoDeImagen, texto: string): Promise<boolean> {
    return this.imagenDe(c, entrantes, pedido, await this.imagenes!.buscarProducto(c.businessId, texto));
  }

  private async imagenDe(c: Charla, entrantes: Entrante[], pedido: PedidoDeImagen, r: ProductoParaLaImagen): Promise<boolean> {
    if (r.varios) {
      await this.contestarConPedido(c, cualDeEstos(r.varios), ID_IMAGEN_FALTA_FOTO, pedido);
      return true;
    }
    if (!r.producto) return false;
    const { id, nombre, precio, foto } = r.producto;
    const conDatos: PedidoDeImagen = { ...pedido, nombre, producto: { id, nombre }, precio: pedido.precio ?? (precio > 0 ? precio : undefined) };
    if (!foto) await this.contestarConPedido(c, sinFotos(nombre), ID_IMAGEN_FALTA_FOTO, conDatos);
    else await this.hacerImagen(c, entrantes, { ...conDatos, foto });
    return true;
  }

  /** Arma la imagen y la manda. Si va con precio y no lo sabe, primero lo pregunta: es lo único que la foto no dice. */
  private async hacerImagen(c: Charla, entrantes: Entrante[], p: PedidoDeImagen, rehacer = false): Promise<void> {
    if (p.conPrecio && !p.precio) {
      const ref = randomUUID();
      const interactivo = { type: 'button', body: { text: PIDE_PRECIO }, action: { buttons: [{ type: 'reply', reply: { id: `${ID_IMAGEN_SIN_PRECIO}${ref}`, title: 'Sin precio' } }] } };
      await this.enviarInteractivo(c, interactivo, PIDE_PRECIO, `${ID_IMAGEN_FALTA_PRECIO}${ref}`, `${PIDE_PRECIO} Si la querés sin precio, escribí *sin precio*.`, { id: ref, adjuntos: [p] });
      return;
    }
    // La foto ya está trabajada: ponerle el precio no gasta otra imagen.
    if (p.limpia && !rehacer) {
      await this.mandarImagen(c, p);
      return;
    }
    await this.contestar(c, ARMANDO);
    await this.mostrarEscribiendo(c, entrantes);
    let pedido = p;
    if (!pedido.mirada) {
      const v = await this.imagenes!.mirarFoto(c.businessId, pedido.foto!, await this.productos.cargarCategorias(c.businessId));
      pedido = { ...pedido, mirada: true, nombre: pedido.nombre ?? v?.nombre, descripcion: pedido.descripcion ?? v?.descripcion, categoria: pedido.categoria ?? v?.categoria, limpiar: v?.mano };
    }
    const r = await this.imagenes!.trabajar(c.businessId, pedido, rehacer);
    if (!r.ok) {
      await this.contestar(c, r.error);
      return;
    }
    await this.mandarImagen(c, { ...pedido, limpia: r.limpia, motor: r.motor });
  }

  /** La imagen va suelta (para guardarla o reenviarla) y los botones en el mensaje de abajo. */
  private async mandarImagen(c: Charla, p: PedidoDeImagen): Promise<void> {
    const url = await this.imagenes!.terminar(c.businessId, p);
    if (!url) {
      await this.contestar(c, NO_SE_PUDO);
      return;
    }
    const leyenda = leyendaDeLaImagen(p.motor);
    try {
      const id = await this.whatsapp.enviarImagenAlNumero(c.canalId, c.numero.waId, url, leyenda, c.ultimaEntrada);
      await this.guardarSaliente(c, leyenda, id, null, { adjuntos: [{ tipo: 'image', url }] });
      await this.duenos.registrarRespuesta(c.businessId, c.numero.id);
    } catch (e) {
      this.logger.warn(`No se pudo mandar la imagen al dueño (${c.businessId}): ${describeError(e)}`);
      await this.contestar(c, `${leyenda} Abrila desde acá: ${url}`);
    }
    // Meta baja la imagen antes de entregarla: sin esta espera, los botones llegan primero.
    await dormir(Number(this.config.get<string>('WHATSAPP_DUENO_ESPERA_IMAGEN_MS') ?? 2000));
    const ref = randomUUID();
    const conPrecio = p.conPrecio && !!p.precio;
    const interactivo = {
      type: 'button',
      body: { text: QUE_HACEMOS },
      action: {
        buttons: [
          { type: 'reply', reply: { id: `${ID_IMAGEN_USAR}${ref}`, title: 'Usarla en mi tienda' } },
          { type: 'reply', reply: { id: `${ID_IMAGEN_OTRA}${ref}`, title: 'Hacer otra' } },
          { type: 'reply', reply: conPrecio ? { id: `${ID_IMAGEN_SIN_PRECIO}${ref}`, title: 'Sin precio' } : { id: `${ID_IMAGEN_CON_PRECIO}${ref}`, title: 'Ponerle el precio' } },
        ],
      },
    };
    await this.enviarInteractivo(c, interactivo, QUE_HACEMOS, `${ID_IMAGEN_LISTA}${ref}`, `${QUE_HACEMOS} Escribí *usala* para ponerla en tu tienda u *otra* para hacer otra.`, { id: ref, adjuntos: [p] });
  }

  private async botonDeImagen(c: Charla, e: Entrante): Promise<void> {
    const opcion = e.opcionId!;
    const ref = opcion.slice(opcion.indexOf(':') + 1);
    const fila = await this.prisma.whatsappOwnerMessage.findFirst({ where: { id: ref, businessId: c.businessId, ownerNumberId: c.numero.id }, select: { adjuntos: true } });
    const pedido = pedidoDe(fila?.adjuntos);
    if (!this.imagenes || !pedido?.foto) {
      await this.contestar(c, 'Esa imagen ya venció. Mandame la foto y te la armo de nuevo.');
      return;
    }
    if (opcion.startsWith(ID_IMAGEN_USAR)) await this.usarImagen(c, ref, pedido);
    else if (opcion.startsWith(ID_IMAGEN_OTRA)) await this.hacerImagen(c, [e], pedido, true);
    else await this.hacerImagen(c, [e], { ...pedido, conPrecio: opcion.startsWith(ID_IMAGEN_CON_PRECIO) });
  }

  /** "Usarla en mi tienda": se suma al producto (como principal), o arranca el producto nuevo con lo que ya se sabe. Va sin el precio escrito. */
  private async usarImagen(c: Charla, ref: string, p: PedidoDeImagen): Promise<void> {
    if (!p.limpia) return;
    const enCurso = borradorVigente(c.numero.borrador);
    const esDeEste = !!enCurso && enCurso.fotos.some((f) => f.url === p.foto);
    if (!p.producto && enCurso && tieneContenido(enCurso) && !esDeEste) {
      await this.contestar(c, `Tenés *${enCurso.nombre ?? 'otro producto'}* a medio cargar. Terminémoslo primero (o decime que lo descarte) y después tocá de nuevo "Usarla en mi tienda".`);
      return;
    }
    // Tocar dos veces no la carga dos veces.
    const reclamo = await this.prisma.whatsappOwnerMessage.updateMany({ where: { id: ref, businessId: c.businessId, opcionId: `${ID_IMAGEN_LISTA}${ref}` }, data: { opcionId: `${ID_IMAGEN_USADA}${ref}` } });
    if (reclamo.count === 0) {
      await this.contestar(c, 'Esa imagen ya la usamos.');
      return;
    }
    if (p.producto) {
      const r = await this.productos.aplicarFotos(c.businessId, { productoId: p.producto.id, nombre: p.producto.nombre, modo: 'agregar', principal: true }, [{ url: p.limpia }]);
      const negocio = await this.prisma.business.findFirst({ where: { id: c.businessId }, select: SELECT_DIRECCION_DE_LA_TIENDA });
      await this.contestar(
        c,
        r.ok && r.subidas > 0
          ? `Listo ✅ Ahora es la foto principal de *${p.producto.nombre}*. Las otras siguen ahí.${negocio ? `\nVerlo: ${linksDeLaTienda(negocio).portada}/p/${p.producto.id.slice(0, 8)}` : ''}`
          : `No pude ponerla en el producto${r.ok ? '' : `: ${r.error}`}. Guardala y sumala desde Productos, en el panel.`,
      );
      return;
    }
    const vidriera = await this.productos.esVidriera(c.businessId);
    const base = esDeEste ? enCurso! : borradorVacio();
    const borrador: BorradorProducto = {
      ...base,
      ...(base.nombre || !p.nombre ? {} : { nombre: p.nombre }),
      ...(base.descripcion || !p.descripcion ? {} : { descripcion: p.descripcion }),
      ...(base.categoria || !p.categoria ? {} : { categoria: p.categoria }),
      ...(base.precio !== undefined || !p.precio ? {} : { precio: p.precio }),
      fotos: esDeEste ? base.fotos.map((f) => (f.url === p.foto ? { ...f, url: p.limpia! } : f)) : [{ url: p.limpia }],
      fase: 'RECOLECTANDO',
      actualizadoEn: new Date().toISOString(),
    };
    const completo = faltantes(borrador, { vidriera }).length === 0;
    if (completo) borrador.fase = 'CONFIRMANDO';
    await this.guardarBorrador(c.businessId, c.numero.id, borrador);
    if (completo) await this.enviarResumen(c, borrador, '');
    else await this.contestar(c, `Dale, la cargo en tu tienda${borrador.nombre ? ` como *${borrador.nombre}*` : ''}. ${preguntaDeLoQueFalta(borrador, { vidriera })}`);
  }

  /** Lo último que le mandó Orbi, si fue de una imagen y es reciente. */
  private async imagenAnterior(c: Charla): Promise<{ pedido: PedidoDeImagen; opcionId: string; ref: string } | null> {
    const ultimo = await this.prisma.whatsappOwnerMessage.findFirst({
      where: { businessId: c.businessId, ownerNumberId: c.numero.id, direction: 'OUT' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, opcionId: true, adjuntos: true, createdAt: true },
    });
    const pedido = pedidoDe(ultimo?.adjuntos);
    if (!pedido || !ultimo?.opcionId?.startsWith(ID_IMAGEN) || Date.now() - ultimo.createdAt.getTime() > VIGENCIA_DEL_RESUMEN_MS) return null;
    return { pedido, opcionId: ultimo.opcionId, ref: ultimo.id };
  }

  /** El producto del que venían hablando: el último que nombró cualquiera de los dos. Una foto más nueva corta ahí: "eso" es la foto. */
  private async productoDeLaCharla(c: Charla): Promise<ProductoParaLaImagen> {
    const filas = await this.prisma.whatsappOwnerMessage.findMany({ where: { businessId: c.businessId, ownerNumberId: c.numero.id }, orderBy: { createdAt: 'desc' }, take: HISTORIAL });
    const textos: string[] = [];
    for (const f of filas) {
      if (Date.now() - f.createdAt.getTime() > VIGENCIA_DE_LA_FOTO_MS) break;
      const pedido = pedidoDe(f.adjuntos);
      if (pedido && !pedido.producto && pedido.foto) break;
      if (f.direction === 'IN' && fotosDe(f.adjuntos).length > 0) break;
      const texto = pedido?.producto?.nombre ?? f.texto;
      if (texto) textos.push(texto);
    }
    return this.imagenes!.productoDeLaCharla(c.businessId, textos);
  }

  /** La última foto que mandó, si es reciente. `producto`: el nombre con el que se cargó, si después de esa foto se creó un producto. */
  private async fotoReciente(c: Charla): Promise<{ url: string; producto?: string } | null> {
    const filas = await this.prisma.whatsappOwnerMessage.findMany({ where: { businessId: c.businessId, ownerNumberId: c.numero.id }, orderBy: { createdAt: 'desc' }, take: HISTORIAL });
    let producto: string | undefined;
    for (const f of filas) {
      if (f.direction === 'OUT') {
        if (f.opcionId === ID_PRODUCTO_CARGADO) producto ??= /\*(.+?)\*/.exec(f.texto)?.[1];
        continue;
      }
      const url = fotosDe(f.adjuntos)[0];
      if (url) return Date.now() - f.createdAt.getTime() <= VIGENCIA_DE_LA_FOTO_MS ? { url, ...(producto ? { producto } : {}) } : null;
    }
    return null;
  }

  private async contestarConPedido(c: Charla, texto: string, prefijo: string, p: PedidoDeImagen): Promise<void> {
    const ref = randomUUID();
    await this.contestar(c, texto, `${prefijo}${ref}`, { id: ref, adjuntos: [p] });
  }

  private async mostrarEscribiendo(c: Charla, entrantes: Entrante[]): Promise<void> {
    const externo = [...entrantes].reverse().find((e) => e.externalId)?.externalId;
    if (externo) await this.whatsapp.mostrarEscribiendo(c.canalId, externo);
  }

  // ── Manejar la tienda: Orbi del panel ──────────────────────────────────────

  private async gestionar(c: Charla, entrantes: Entrante[], texto: string, yaAnotado = false): Promise<void> {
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
    const feedback = yaAnotado ? null : tipoDeFeedback(texto);
    if (feedback && (await this.anotarFeedback(c, texto, feedback)) && feedback === 'sugerencia') return;
    if (ultimo.externalId) await this.whatsapp.mostrarEscribiendo(c.canalId, ultimo.externalId);
    const historial = await this.historial(c.businessId, c.numero.id);
    while (historial.length > 0 && historial[historial.length - 1].role === 'user') historial.pop(); // lo de ahora va en `mensaje`
    const turno = await this.orbi.turno({ businessId: c.businessId, memberId: c.numero.createdBy ?? null, mensaje: texto, historial, puedeHacerImagenes: !!this.imagenes });
    if (turno.texto) await this.contestar(c, turno.texto);
    for (const p of turno.propuestas) await this.enviarPropuesta(c, p);
    if (turno.imagen && this.imagenes) {
      const { productoId, conPrecio, fondo } = turno.imagen;
      const pedido: PedidoDeImagen = { tipo: 'imagen-ia', conPrecio, ...(fondo ? fondoPedido(`fondo ${fondo}`) : {}) };
      if (!(await this.imagenDe(c, entrantes, pedido, await this.imagenes.productoPorId(c.businessId, productoId)))) await this.contestar(c, NO_SE_PUDO);
      return;
    }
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
  private async enviarPropuesta(c: Charla, propuesta: PropuestaParaElDueno): Promise<void> {
    // Con varios negocios, lo que confirma dice en cuál.
    const p = c.deVarios ? { ...propuesta, resumen: `*${c.deVarios}*\n${propuesta.resumen}` } : propuesta;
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

  private async botonDePedido(c: Charla, opcionId: string): Promise<void> {
    const r = await this.pedidos!.boton(c.businessId, c.numero.createdBy ?? null, opcionId);
    if (!r.botones?.length) return this.contestar(c, r.texto);
    const orderId = opcionId.slice(opcionId.lastIndexOf(':') + 1);
    const buttons = r.botones.map(([accion, title]) => ({ type: 'reply', reply: { id: idDelPedido(accion, orderId), title } }));
    await this.enviarInteractivo(c, { type: 'button', body: { text: r.texto.slice(0, 1024) }, action: { buttons } }, r.texto, null, r.texto);
  }

  private async resolverPropuesta(c: Charla, opcionId: string): Promise<void> {
    if (!this.orbi) return;
    const confirmar = opcionId.startsWith(ID_CONFIRMAR);
    const actionId = opcionId.slice((confirmar ? ID_CONFIRMAR : ID_CANCELAR).length);
    const memberId = c.numero.createdBy ?? null;
    const mensaje = confirmar ? (await this.orbi.confirmar(actionId, c.businessId, memberId)).mensaje : await this.orbi.cancelar(actionId, c.businessId, memberId);
    await this.contestar(c, mensaje);
    // Pudo ser justo lo que le faltaba (cómo cobra, por ejemplo).
    if (confirmar) await this.seguirPasos(c);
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
    const soloTiendas = sonTodasTiendas(tiendas);
    const pregunta = soloTiendas ? '¿Qué tienda querés manejar?' : '¡Hola! ¿Con cuál de tus negocios seguimos?';
    const interactivo = {
      type: 'list',
      body: { text: pregunta },
      action: {
        button: soloTiendas ? 'Elegir tienda' : 'Elegir negocio',
        sections: [{
          title: soloTiendas ? 'Tus tiendas' : 'Tus negocios',
          rows: tiendas.slice(0, 10).map((t) => ({ id: `${ID_ELEGIR_TIENDA}${t.numeroId}`, title: t.nombre.slice(0, 24), ...(!soloTiendas && t.rubro ? { description: t.rubro.slice(0, 72) } : {}) })),
        }],
      },
    };
    const enTexto = `${pregunta}\n${tiendas.map((t) => `• ${t.nombre}${!soloTiendas && t.rubro ? ` (${t.rubro})` : ''}`).join('\n')}\n\nContestame con el nombre.`;
    await this.enviarInteractivo(c, interactivo, pregunta, null, enTexto);
  }

  // ── Importar muchos productos ──────────────────────────────────────────────

  private async leerImportacion(c: Charla, fuente: { mediaId: string; nombre: string; pistas?: string } | { texto: string; lista?: boolean; productos?: ProductoDeLaTanda[] }): Promise<void> {
    if (!this.importacion) return;
    let lectura: Awaited<ReturnType<WhatsappDuenoImportacionService['leer']>>;
    const inicio = Date.now();
    if ('texto' in fuente) {
      if (fuente.lista) await this.contestar(c, 'Dale, leo la lista y te muestro cómo quedan los productos antes de cargarlos…');
      lectura = await this.importacion.leer(c.businessId, { texto: fuente.texto, ...(fuente.productos ? { publicar: true } : {}) });
      if (lectura.ok && fuente.productos) lectura = { ...lectura, pendiente: conSusFotos(lectura.pendiente, fuente.productos) };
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
      await this.contestar(c, 'No encontré la dirección de tu página. Probá de nuevo en un rato.');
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
      apariencia: linkDelPanel(negocio.subdomain, rutaDelPanel('configuracion', 'apariencia')),
      actual: negocio.storefrontConfig?.homeTemplate ?? null,
    };
  }

  private async botonDeDisenos(c: Charla, opcionId: string): Promise<void> {
    if (opcionId === ID_DISENOS_DESPUES) {
      if (await this.pasos?.saltearDiseno(this.enLaGuia(c), this.hablarle(c))) return;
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
      await this.contestar(c, 'No encontré la dirección de tu página. Probá de nuevo en un rato.');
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
    await this.contestar(c, disenoAplicado({ nombre: diseno.nombre, portada: n.portada, turismo: n.turismo, apariencia: n.apariencia }));
    await this.seguirPasos(c);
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
      await this.seguirPasos(c);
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
    // Los de una tanda ya vinieron con su foto: la ronda pide solo las que faltan.
    const conFoto = (r.nuevos ?? []).filter((n) => n.fotos?.length);
    const sinFoto = (r.nuevos ?? []).filter((n) => !n.fotos?.length);
    const cola = [...conFoto];
    const subir = async () => {
      for (let n = cola.shift(); n; n = cola.shift()) {
        const f = await this.productos.aplicarFotos(c.businessId, { productoId: n.id, nombre: n.nombre, modo: 'agregar' }, n.fotos!.map((url) => ({ url })));
        if (!f.ok || f.subidas === 0) sinFoto.push(n);
      }
    };
    await Promise.all([subir(), subir(), subir()]);
    if (sinFoto.length) await this.empezarRonda(c, sinFoto.map(({ id, nombre }) => ({ id, nombre })));
    else {
      const guia = (await this.pasos?.trasCargar(this.enLaGuia(c))) ?? null;
      if (conFoto.length) await this.contestar(c, `Cada uno quedó con su foto.${guia === null ? ' ¿Cargamos más? Mandame las que siguen.' : guia && ` ${guia}`}`);
      if (guia === '') await this.seguirPasos(c);
    }
  }

  // ── Cargar un producto nuevo (armado con fotos) ────────────────────────────

  /** `historialPropio`: al seguir con un producto apartado, la IA lee solo lo que el dueño dijo de ese. */
  private async armarProducto(c: Charla, entrantes: Entrante[], porOrbita: boolean, historialPropio?: LlmMessage[]): Promise<void> {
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

    // "Son del mismo": las fotos que se habían guardado aparte vuelven a este producto.
    const boton = entrantes[entrantes.length - 1];
    if (boton.opcionId?.startsWith(ID_JUNTAR) || (borrador.siguientes && !boton.opcionId && diceQueSonDelMismo(entrantes.map((e) => e.texto).join(' ')))) {
      const marca = boton.opcionId ? Number(boton.opcionId.slice(ID_JUNTAR.length)) : undefined;
      const r = juntarApartadas(borrador, marca);
      if (r.fotos === 0) {
        await respuesta('Esas fotos ya quedaron en su producto. Si hay que moverlas, se hace desde Productos, en el panel.');
        return;
      }
      await this.seguirConEste(c, r.borrador, `Listo, sumé ${r.fotos === 1 ? 'esa foto' : `esas ${r.fotos} fotos`} a *${borrador.nombre}*.`, vidriera);
      return;
    }

    // Las que traen el nombre de otro producto se guardan aparte: primero se termina este (whatsapp-dueno-apartadas.ts).
    let reparto: Reparto | null = null;
    if (!esTurismo) {
      const comoMensaje = (e: Entrante): MensajeConFotos => ({ id: e.id, texto: e.texto, fotos: fotosDe(e.adjuntos) });
      const ultimaFoto = entrantes.reduce((n, e, i) => (fotosDe(e.adjuntos).length > 0 ? i : n), -1);
      const suelto = entrantes.slice(ultimaFoto + 1).filter((e) => !e.opcionId && e.texto.trim() && !esConfirmacion(e.texto)).map(comoMensaje);
      const r = repartirFotos(borrador, entrantes.map(comoMensaje), { completo: faltantes(borrador, { vidriera }).length === 0, suelto });
      if (r.nuevas.length > 0) {
        reparto = r;
        borrador = r.borrador;
        entrantes = entrantes.filter((e) => !r.apartados.has(e.id));
        if (entrantes.length === 0) {
          await this.seguirConEste(c, borrador, '', vidriera, r);
          return;
        }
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

    // Orbi se anticipa: mira la foto y propone el nombre, la categoría y la descripción (lo que diga el dueño los pisa).
    const conTexto = entrantes.some((e) => e.texto.trim() !== '' && !e.opcionId);
    if (this.imagenes && !esTurismo && fotosNuevas > 0 && !borrador.nombre && !borrador.destino && !esFotoParaOtroProducto(entrantes.map((e) => e.texto).join(' '))) {
      await this.mostrarEscribiendo(c, entrantes);
      const v = await this.imagenes.mirarFoto(businessId, borrador.fotos[0].url, await this.productos.cargarCategorias(businessId));
      if (v?.nombre) {
        borrador = {
          ...borrador,
          nombre: v.nombre,
          nombrePropuesto: true,
          ...(v.descripcion && !borrador.descripcion ? { descripcion: v.descripcion } : {}),
          ...(v.categoria && !borrador.categoria ? { categoria: v.categoria } : {}),
        };
        if (!conTexto) {
          await this.guardarBorrador(businessId, actual.id, borrador);
          await respuesta(`${propuestaDesdeLaFoto(borrador, { vidriera })}${fotosDeMas > 0 ? `\n\nOjo: por WhatsApp entran hasta ${MAX_FOTOS_POR_WHATSAPP} fotos por producto.` : ''}`);
          return;
        }
      }
    }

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
      await this.finalizar(c, borrador, true, negocio.subdomain, esTurismo, porOrbita);
      return;
    }
    if (resumenVigente && ultimo.opcionId === ID_COMO_BORRADOR) {
      await this.finalizar(c, borrador, false, negocio.subdomain, esTurismo, porOrbita);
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
      const ajenos = new Set((borrador.siguientes ?? []).flatMap((p) => p.mensajes));
      const historial = historialPropio ?? (await this.historial(businessId, actual.id, ajenos));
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
    if (herramientas.descartado) await this.seguirConElSiguiente(c, borrador.siguientes, porOrbita);
    else if (reparto) await this.avisarApartadas(c, borrador, reparto);
  }

  /** Guarda el borrador y pide lo que le falta o, si está completo, muestra el resumen. `reparto`: avisa además qué fotos se apartaron. */
  private async seguirConEste(c: Charla, b: BorradorProducto, antes: string, vidriera: boolean, reparto?: Reparto): Promise<void> {
    const completo = faltantes(b, { vidriera }).length === 0;
    const borrador: BorradorProducto = { ...b, fase: completo ? 'CONFIRMANDO' : 'RECOLECTANDO', actualizadoEn: new Date().toISOString() };
    await this.guardarBorrador(c.businessId, c.numero.id, borrador);
    const pregunta = completo ? '' : preguntaDeLoQueFalta(borrador, { vidriera }) || `Me falta ${faltantes(borrador, { vidriera }).join(' y ')}.`;
    if (reparto) await this.avisarApartadas(c, borrador, reparto, pregunta);
    else if (antes || pregunta) await this.contestar(c, [antes, pregunta].filter(Boolean).join('\n\n'));
    if (completo) await this.enviarResumen(c, borrador, '');
  }

  private async avisarApartadas(c: Charla, b: BorradorProducto, r: Reparto, pregunta = ''): Promise<void> {
    const texto = [avisoDeApartadas(b.nombre ?? 'este', r.nuevas), pregunta].filter(Boolean).join('\n\n');
    const marca = Date.parse(b.siguientes?.at(-1)?.cuando ?? '');
    const interactivo = { type: 'button', body: { text: texto.slice(0, 1024) }, action: { buttons: [{ type: 'reply', reply: { id: `${ID_JUNTAR}${marca}`, title: 'Son del mismo' } }] } };
    await this.enviarInteractivo(c, interactivo, texto, null, `${texto}\n\nSi me equivoqué, escribime *son del mismo*.`);
  }

  /** Terminó un producto y había fotos de otro esperando: arranca ese, con su nombre, lo que se ve en la foto y lo que ya dijo. */
  private async seguirConElSiguiente(c: Charla, cola: ProductoApartado[] | undefined, porOrbita: boolean): Promise<void> {
    if (!cola?.length) return;
    const vidriera = await this.productos.esVidriera(c.businessId);
    let borrador = borradorDelSiguiente(cola);
    // Se guarda antes de mirar la foto: si algo falla en el medio, las fotos no se pierden.
    await this.guardarBorrador(c.businessId, c.numero.id, borrador);
    const v = await this.imagenes?.mirarFoto(c.businessId, borrador.fotos[0].url, await this.productos.cargarCategorias(c.businessId));
    if (v) borrador = { ...borrador, ...(v.descripcion ? { descripcion: v.descripcion } : {}), ...(v.categoria ? { categoria: v.categoria } : {}) };
    const n = borrador.fotos.length;
    const saludo = `Ahora seguimos con *${borrador.nombre}* (${n === 1 ? '1 foto' : `${n} fotos`}).`;
    const datos = datosDelSiguiente(cola[0]);
    if (!datos) {
      await this.seguirConEste(c, borrador, saludo, vidriera);
      return;
    }
    await this.guardarBorrador(c.businessId, c.numero.id, borrador);
    await this.contestar(c, saludo);
    const dicho: Entrante = { id: '', externalId: null, tipo: 'text', texto: datos, opcionId: null, adjuntos: null, createdAt: new Date() };
    const numero = { ...c.numero, borrador: borrador as unknown as Prisma.JsonValue };
    await this.armarProducto({ ...c, numero }, [dicho], porOrbita, [{ role: 'user', content: datos }]);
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
  private async finalizar(c: Charla, borrador: BorradorProducto, publicar: boolean, subdominio: string, esTurismo = false, porOrbita = false) {
    const { businessId, numero } = c;
    const respuesta = (t: string, opcionId?: string) => this.contestar(c, t, opcionId);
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
    if (borrador.siguientes?.length) {
      await respuesta(`Listo ✅ *${borrador.nombre}* ${donde}`, ID_PRODUCTO_CARGADO);
      await this.seguirConElSiguiente(c, borrador.siguientes, porOrbita);
      return;
    }
    // En los primeros pasos se le dice cuántos van; al llegar, sigue el próximo paso.
    const guia = (await this.pasos?.trasCargar(this.enLaGuia(c))) ?? null;
    await respuesta([`Listo ✅ *${borrador.nombre}* ${donde}`, guia ?? cierre].filter(Boolean).join('\n\n'), ID_PRODUCTO_CARGADO);
    if (guia === '') await this.seguirPasos(c);
    else if (guia === null && !esTurismo) await this.sugerirTanda(c);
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
    const guia = (await this.pasos?.trasCargar(this.enLaGuia(c))) ?? null;
    const cierre = guia === null ? '\n\n¿Mandás otra tanda de fotos o armamos tu sección *Sobre nosotros*?' : guia && `\n\n${guia}`;
    const okMsg =
      r.creados.length > 0
        ? `Listo ✅ Publiqué *${r.creados.length}* destino${r.creados.length === 1 ? '' : 's'} en tu página:\n${listaOk}\n\nVerlos: https://${sub}.orbita.site${listaErr}${cierre}`
        : `No pude publicar los destinos.${listaErr}`;
    await this.contestar(c, okMsg);
    if (guia === '') await this.seguirPasos(c);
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

  private async guardarSaliente(c: Charla, texto: string, externalId: string | null, opcionId?: string | null, extra?: ExtraDelSaliente): Promise<void> {
    await this.prisma.whatsappOwnerMessage.create({
      data: {
        ...(extra?.id ? { id: extra.id } : {}),
        businessId: c.businessId, canalId: c.canalId, ownerNumberId: c.numero.id, externalId, direction: 'OUT', tipo: 'text', texto, opcionId: opcionId ?? null, procesadoAt: new Date(),
        // Pasa por JSON para sacar los campos undefined, que Prisma no acepta adentro de un Json.
        ...(extra ? { adjuntos: JSON.parse(JSON.stringify(extra.adjuntos)) as Prisma.InputJsonValue } : {}),
      },
    });
  }

  /** `opcionId`: en un saliente, el botón que lleva (para entender un "sí" escrito en vez de tocarlo). */
  private async contestar(c: Charla, texto: string, opcionId?: string, extra?: ExtraDelSaliente): Promise<void> {
    try {
      const id = await this.whatsapp.responderAlNumero(c.canalId, c.numero.waId, texto, c.ultimaEntrada);
      await this.guardarSaliente(c, texto, id, opcionId, extra);
      await this.duenos.registrarRespuesta(c.businessId, c.numero.id);
    } catch (e) {
      this.logger.warn(`No se pudo contestar al dueño (${c.businessId}): ${describeError(e)}`);
    }
  }

  /** Un mensaje con botones o lista; si WhatsApp no lo acepta, va `enTexto`. */
  private async enviarInteractivo(c: Charla, interactivo: Record<string, unknown>, paraElHistorial: string, opcionId: string | null, enTexto: string, extra?: ExtraDelSaliente): Promise<void> {
    try {
      const id = await this.whatsapp.enviarInteractivoAlNumero(c.canalId, c.numero.waId, interactivo, c.ultimaEntrada);
      await this.guardarSaliente(c, paraElHistorial, id, opcionId, extra);
      await this.duenos.registrarRespuesta(c.businessId, c.numero.id);
    } catch (e) {
      this.logger.warn(`WhatsApp no aceptó el mensaje con botones (${c.businessId}); va en texto: ${describeError(e)}`);
      await this.contestar(c, enTexto, opcionId ?? undefined, extra);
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
  private async historial(businessId: string, ownerNumberId: string, ajenos: ReadonlySet<string> = new Set()): Promise<LlmMessage[]> {
    const filas = await this.prisma.whatsappOwnerMessage.findMany({ where: { businessId, ownerNumberId }, orderBy: { createdAt: 'desc' }, take: HISTORIAL });
    const mensajes: LlmMessage[] = [];
    for (const f of filas.reverse()) {
      // Lo que mandó de un producto que quedó para después.
      if (ajenos.has(f.id)) continue;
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
  /** El nombre del negocio, si el dueño tiene varios: va en cada cambio que se le pide confirmar. */
  deVarios?: string;
}

/** Lo que guarda un mensaje de Orbi además del texto: el pedido de una imagen (con su id, que va en los botones) o la imagen mandada. */
interface ExtraDelSaliente {
  id?: string;
  adjuntos: unknown[];
}

const pedidoDe = (adjuntos: unknown): PedidoDeImagen | null => (Array.isArray(adjuntos) ? (adjuntos.find(esPedidoGuardado) ?? null) : null);

const MAX_PRODUCTOS_EN_RONDA = 300;

/** Los precios los puede pasar a la tarde; lo demás se contesta en el momento. */
function tandaVigente(n: { importacion: unknown; importacionAt: Date | null }): TandaPendiente | null {
  if (!esTandaPendiente(n.importacion) || !n.importacionAt) return null;
  return Date.now() - n.importacionAt.getTime() <= (n.importacion.tanda === 'PRECIOS' ? VIGENCIA_DE_LA_RONDA_MS : VIGENCIA_DEL_RESUMEN_MS) ? n.importacion : null;
}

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
  if (id.startsWith(ID_PASO)) return etiquetaDelPaso(id);
  if (id === ID_IMPORTAR) return 'Importar';
  if (id === ID_NO_IMPORTAR) return 'Cancelar la importación';
  if (id === ID_LOTE_CONSULTAR) return 'Todos a consultar';
  if (id === ID_LOTE_PRECIOS) return 'Poner precios';
  if (id === ID_LOTE_CORREGIR) return 'Corregir lista';
  if (id === ID_LOTE_PUBLICAR) return 'Publicar todos';
  if (id === ID_LOTE_CANCELAR) return 'Cancelar lote';
  if (id === ID_FOTOS_OK) return 'Confirmar las fotos';
  if (id === ID_FOTOS_NO) return 'Cancelar las fotos';
  if (id.startsWith(ID_IMAGEN_USAR)) return 'Usarla en mi tienda';
  if (id.startsWith(ID_IMAGEN_OTRA)) return 'Hacer otra';
  if (id.startsWith(ID_IMAGEN_SIN_PRECIO)) return 'Sin precio';
  if (id.startsWith(ID_IMAGEN_CON_PRECIO)) return 'Ponerle el precio';
  if (id.startsWith(ID_JUNTAR)) return 'Son del mismo';
  if (id === ID_TANDA_MISMO) return 'Del mismo';
  if (id === ID_TANDA_VARIOS) return 'Uno por foto';
  if (id === ID_TANDA_SI) return 'Mandar varias';
  if (id === ID_TANDA_NO) return 'Sigo de a uno';
  return id === ID_PUBLICAR ? 'Publicar' : id === ID_COMO_BORRADOR ? 'Guardar borrador' : id === ID_CAMBIAR ? 'Cambiar' : 'una opción';
}
