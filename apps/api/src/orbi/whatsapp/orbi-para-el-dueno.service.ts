import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { CuotaService } from '../../common/cuota/cuota.service';
import { describeError } from '../../common/utils/describe-error.util';
import { OrbiSurface, type OrbiChatDto } from '../dto/orbi-chat.dto';
import { LLM_ADAPTER, type LlmAdapter, type LlmMessage } from '../llm/llm-adapter.interface';
import { OrbiTurnService, type EstadoDelTurno } from '../orbi-turn.service';
import { OrbiSaludService } from '../salud/orbi-salud.service';
import { CupoOrbiService, MENSAJE_CUPO_MIEMBRO, MENSAJE_CUPO_NEGOCIO } from '../cupo/cupo-orbi.service';
import { ContextBuilderService } from '../context/context-builder.service';
import { ToolRegistryService } from '../tools/tool-registry.service';
import type { ToolExecutionContext, ToolResult } from '../tools/tool.interface';
import { PendingActionService } from '../tools/pending-action.service';
import { pantallaDe } from '../tools/acciones/nota-conversacion';
import { ejecutarAccionConfirmada } from '../tools/acciones/ejecutar-confirmada';
import { permisosDeOrbi } from '../permisos-orbi';
import { mensajesDelTurno } from '../turno/mensajes-del-turno';
import { correrTurno, nuevoProgresoDelTurno, type EmisorDelTurno } from '../turno/motor-de-turno';
import { costoDelTurno } from '../turno/costo-del-turno';
import { proveedorDelTurno, totalesDelConsumo } from '../turno/ficha-del-turno';
import { clasificarError } from '../salud/clasificar-error';
import { SELECT_DIRECCION_DE_LA_TIENDA, linksDeLaTienda, type LinksDeLaTienda } from '../../common/utils/links-de-la-tienda';
import { corregirLinksDelPanel, linksDelPanelParaElPrompt } from './links-del-panel';
import { TURISMO_HOME_TEMPLATES } from '../../businesses/dto/set-home-template.dto';
import { NOMBRES_PLANTILLAS_TURISMO } from '../tools/definitions/turismo.tools';
import { armarContextoTurnos } from './turnos-para-el-dueno';
import { CORE_PROMPT } from '../prompts/core';
import { GUIA_DE_IMAGENES, HACER_IMAGEN, HERRAMIENTA_DE_IMAGEN, pedirImagen, type ImagenParaElDueno } from './imagen-para-el-dueno';

/**
 * Orbi del panel, cuando el dueño le escribe por WhatsApp (al número de Órbita o al de su propia tienda) para manejar
 * la tienda: precios, stock, descuentos, cupones, pedidos, ventas. Es el MISMO Orbi del panel: las mismas herramientas,
 * los mismos permisos del miembro, la misma cuota y las mismas acciones pendientes. Lo único que cambia es la puerta:
 * en vez de la tarjeta con "Confirmar" del panel, cada escritura le llega al dueño como un mensaje con botones, y el
 * botón trae solo el id de la propuesta (la herramienta y los argumentos viven en el servidor).
 *
 * No manda nada por WhatsApp: devuelve el texto y las propuestas, y el asistente del dueño (whatsapp/) los envía.
 */

/** Lo que el panel no tiene sentido ofrecer por WhatsApp. Crear un producto va por el armado con fotos (whatsapp-dueno-*). */
const HERRAMIENTAS_FUERA_DE_WHATSAPP = new Set(['navigateTo', 'createProduct', 'fillWizardField', 'selectWizardOption']);
const HERRAMIENTAS_SOLO_TURISMO = new Set([
  'cambiarPlantillaTurismo',
  'actualizarSobreNosotrosTurismo',
  'gestionarChoferesTurismo',
  'gestionarVehiculosTurismo',
  'listarTestimonios',
  'moderarTestimonio',
]);
const HERRAMIENTAS_SOLO_TIENDA = new Set([
  'listOrders', 'getOrderDetail', 'updateOrderStatus',
  'listDiscounts', 'listCoupons', 'createDiscount', 'createCoupon', 'updatePromo', 'setDiscountStatus', 'deletePromo',
  'adjustPrices', 'getSalesReport', 'getProductReport', 'getCustomerReport', 'getResumenDelPeriodo', 'getVistasDeProductos',
  'listCustomers', 'getCustomerDetail', 'updatePaymentMethods', 'updateShipping',
]);
const TURNOS_DIA_NEGOCIO = 300; // la misma cuota diaria que el panel: es el mismo Orbi
const MAX_PROPUESTAS = 3;

export const MENSAJE_CUOTA_DIARIA = 'Llegaste al máximo de mensajes a Orbi por hoy. Mañana se renueva.';
export const MENSAJE_FALLA = 'Tuve un problema para procesar tu mensaje. Probá de nuevo en un rato.';

/** El texto de fábrica de «Sobre nosotros», el de ahora y el de antes (los guardó Mi Página): no es la historia del dueño. Espejo de tipos.ts en la web. */
const TEXTOS_SOBRE_DEFAULT = [
  'Hacemos traslados. Contanos a dónde vas, qué día y cuántos son, y te respondemos por WhatsApp.',
  'Acompañamos tu viaje con puntualidad, conocimiento local y vehículos cómodos para que solo te ocupes de disfrutar cada destino.',
];

export interface ContextoTurismoWhatsapp {
  subdomain: string;
  emailDuena: string;
  destinosCount: number;
  tieneHistoriaPropia: boolean;
  tieneFotoSobreNosotros: boolean;
  choferesActivo?: boolean;
  choferesCount?: number;
  choferesNombres?: string[];
  vehiculosNombres?: string[];
}

export function contextoTurismoWhatsapp(p: ContextoTurismoWhatsapp): string {
  const base = `https://${p.subdomain}.orbita.site`;
  const panelUrl = `${base}/admin`;
  const choferesCount = p.choferesCount ?? 0;
  const choferesEstado = p.choferesActivo
    ? `ACTIVADA (${choferesCount} chofer${choferesCount === 1 ? '' : 'es'}${p.choferesNombres?.length ? `: ${p.choferesNombres.join(', ')}` : ''})`
    : 'desactivada (sección opcional — todavía no le preguntaste si quiere mostrar un equipo de choferes)';
  return [
    'IMPORTANTE: este negocio es del rubro *Traslados* (NO es una tienda de ropa ni e-commerce). La dueña te escribe por WhatsApp desde su celular.',
    '- Mensajes cortos de WhatsApp: sin títulos, sin tablas ni markdown (solo *negrita*). Listas de hasta 8 renglones.',
    '- Nunca hables de stock, talles, cupones, descuentos, envíos ni pedidos con carrito: este rubro NO tiene nada de eso.',
    '- Nunca pegues ni muestres links internos de fotos (URLs de storage/supabase) en tus mensajes; para confirmar, con que la dueña lo revise en su página alcanza.',
    '- Cuando propongas un cambio, el sistema le manda el resumen con los botones Confirmar y Cancelar: no los describas ni le pidas que escriba "sí".',
    '',
    '*Estado actual de su página:*',
    `- Destinos cargados: ${p.destinosCount}${p.destinosCount === 0 ? ' (todavía está desde cero: prioridad guiarla para empezar)' : ''}`,
    `- Sección "Sobre nosotros" — tu historia: ${p.tieneHistoriaPropia ? 'ya tiene texto propio' : 'todavía tiene el texto genérico por defecto'}`,
    `- Sección "Sobre nosotros" — foto del chofer o vehículo: ${p.tieneFotoSobreNosotros ? 'ya tiene foto subida' : 'FALTA CAMBIAR (no subió foto propia todavía; es muy importante avisarle y pedírsela)'}`,
    `- Sección opcional "Choferes": ${choferesEstado}`,
    `- Vehículos (la flota): ${p.vehiculosNombres?.length ? p.vehiculosNombres.join(', ') : 'ninguno cargado todavía'}`,
    `- Panel web para detalles finos: ${panelUrl} (email de su cuenta: ${p.emailDuena})`,
    '',
    '*Guía inteligente desde cero:*',
    '- Si te saluda, recién empieza (`Destinos cargados: 0`) o pregunta cómo arrancar, dale la bienvenida y proponé armar la página en 2 pasos simples (de a uno, sin abrumarla):',
    '  1) *Cargar sus destinos y traslados (modo rápido):* preguntale qué destinos o traslados hace y recomendale el camino más rápido: que seleccione *varias fotos juntas* (hasta 10 por envío) de su galería y te las mande sin texto; el sistema detecta cada lugar solo con IA, arma descripción y zona, y le pregunta una sola vez si van todos *a consultar* o con precio para publicarlos de una. Si prefiere cargar de a uno, también puede mandar 1 foto con *nombre*, *zona/categoría* (ej. Argentina, Brasil, Aeropuertos, Excursiones), *qué incluye* y *tarifa* (estimada en pesos o *"a consultar por WhatsApp"*). Aclarale que vos acomodás prolijo todo lo que te mande.',
    '  2) *Personalizar "Sobre nosotros" (SOLO historia y foto):* recordale que es clave reemplazar la foto de *"Sobre nosotros"* por una *foto suya o de su auto/vehículo* y contar brevemente *su historia* (quién maneja, en qué auto viajan, cómo trabajan). Aclarale que los demás textos genéricos de la página (diferenciales, portada) ya vienen bien armados y NO hace falta que pierda tiempo completándolos por WhatsApp.',
    '  3) *Sección opcional "Choferes":* como no todos los negocios tienen varios choferes, preguntale de forma amable (cuando ya cargó destinos o está armando la página) si quiere activar una sección aparte de *Choferes* en su web para mostrar a su equipo y vehículos. NUNCA cargues un chofer como destino ni crees categoría "Choferes": usá siempre la herramienta `gestionarChoferesTurismo` (`activar`, `desactivar`, `agregar`, `actualizar`, `eliminar`).',
    '- *Cómo gestionar "Choferes" desde acá:*',
    '  - Cuando un mensaje traiga `[Foto ... subida por la dueña para la sección Choferes: <URL>]`, usá esa URL exacta en el parámetro `foto` de `gestionarChoferesTurismo` (`accion: "agregar"` o `"actualizar"`), junto con el nombre (ej. "Chófer 01 — Damaris") y los datos del vehículo o descripción que haya contado (si solo mandó la foto y el nombre, podés guardarlo ya mismo o pedir en 1 línea el modelo del auto).',
    '- *Cómo gestionar "Sobre nosotros" desde acá:*',
    '  - Para *tu historia*: hacé 2 o 3 preguntas simples (nombre/quién maneja, vehículo y qué destaca de su servicio) O sugerile una redacción profesional cálida y confiable (estilo la presentación por defecto, adaptada a lo que te cuente). Cuando te confirme, guardalo con `actualizarSobreNosotrosTurismo` (`sobreTexto`).',
    '  - Para *la foto*: pedile que te mande directo por acá una foto suya o de su auto diciendo que es para *"Sobre nosotros"*. Cuando un mensaje traiga `[Foto ... subida por la dueña para Sobre nosotros: <URL>]`, llamá a `actualizarSobreNosotrosTurismo` pasando esa URL exacta en `sobreImagen` (y `sobreTexto` también si en ese mismo mensaje contó su historia).',
    '- *Para sumar o cambiar fotos de un destino ya cargado:* que te mande las fotos diciendo de qué destino son (ej. "fotos para Cataratas").',
    `- *Plantillas (${TURISMO_HOME_TEMPLATES.length} diseños incluidos):* si pregunta qué plantillas hay o quiere ver cómo queda su página, decile que escriba *ver diseños*: le llegan de a 5, con un link de vista previa de su página con cada uno y una lista para elegir.`,
    `- Si te dice cuál plantilla quiere activar, usá \`cambiarPlantillaTurismo\` con el ID exacto (${Object.entries(NOMBRES_PLANTILLAS_TURISMO).map(([id, n]) => `\`${id}\` = ${n}`).join(', ')}).`,
    '- *Vehículos (la flota):* se cargan desde acá con `gestionarVehiculosTurismo`. Pedile *una foto del auto* diciendo que es para *la flota*, con la marca y el modelo y cuántos pasajeros entran. Cuando un mensaje traiga `[Foto ... para la flota de Vehículos: <URL>]`, usá esa URL exacta en `foto` (y la segunda, si manda dos, en `fotoInterior`). Si no dijo la marca y el modelo, preguntáselo; lo demás es opcional. Para cambiar o sacar uno, usá el nombre exacto de la lista de arriba. Un vehículo NO es un chofer ni un destino.',
    '- *Distancia, tiempo de viaje, qué incluye y qué saber antes de viajar de cada destino:* eso se completa al editarlo en el panel, en *Destinos*.',
    '- *No inventes datos del servicio:* si la dueña no lo dijo, no escribas en su página que es puntual, que está habilitada, que atiende 24 horas ni que el vehículo tiene aire o seguro.',
    `- *Testimonios de pasajeros:* el link para que sus pasajeros dejen testimonios sin registrarse es ${base}/opinar. Podés listar los pendientes o publicados con \`listarTestimonios\` y aprobar/ocultar con \`moderarTestimonio\`.`,
    '- Podés editar destinos existentes (`updateProduct`, con price=0 si es "a consultar"), borrarlos (`deleteProduct`), quitar fotos (`deleteProductPhoto`), listar destinos (`listProducts`), listar o crear zonas/categorías (`listCategories`, `createCategory`), y actualizar nombre/descripción/WhatsApp del negocio (`updateBusinessInfo`).',
    linksDelPanelParaElPrompt(p.subdomain, true),
    `- *Recordatorio de acceso al panel:* siempre que cierres un paso o cuando pida editar detalles más finos (portada, diferenciales, cotizador, colores), recordale en una frase que puede entrar al panel en ${panelUrl} con su email *${p.emailDuena}* (y que si necesita el link de acceso o no se acuerda la clave, con escribir *"quiero entrar al panel"* acá mismo se lo mandamos).`,
    '- Si la persona pide hablar con un humano o con alguien del equipo de Órbita, NUNCA la mandes a Configuración → Soporte del panel: decile que escriba *"hablar con una persona"* acá mismo: le llega el aviso al equipo y lo contactan apenas puedan. Vos seguís contestándole.',
  ].join('\n');
}

/** Cómo hablar por WhatsApp: va con el contexto del turno, así el sistema (y su caché) queda igual que en el panel. */
const POR_WHATSAPP = [
  'IMPORTANTE: esta charla NO es en el panel. El dueño te escribe por WhatsApp desde su celular.',
  '- Mensajes cortos de WhatsApp: sin títulos, sin tablas ni markdown (solo *negrita*). Listas de hasta 8 renglones.',
  '- No le digas que toque botones de la pantalla ni que vaya a una sección del panel, salvo que lo que pide solo se pueda hacer ahí: entonces decíselo en una frase, con el link directo a esa pantalla.',
  '- Cuando propongas un cambio, el sistema le manda el resumen con los botones Confirmar y Cancelar: no los describas ni le pidas que escriba "sí".',
  '- Para cargar un producto NUEVO no uses herramientas: decile que te mande una foto del producto (o que escriba "cargar producto" con el nombre y el precio).',
  '- Para cargar muchos productos juntos: que te mande el Excel que tenga (con las columnas que sean, o la plantilla: si la pide, que escriba "mandame la plantilla"), que pegue las filas copiadas, o que te escriba la lista (uno por renglón, con precio y stock). Después de importar, le pedís las fotos de cada uno.',
  '- Para cambiar o sumar fotos de un producto ya cargado: que te mande las fotos con el nombre del producto en el mensaje (por ejemplo "foto nueva de la remera negra").',
  '- Lo que podés hacer desde acá, si su usuario tiene el permiso: cambiar un producto: precio, stock, descripción, publicar/ocultar, nombre, categoría, costo, precio anterior de oferta, por pedido, y sumarle o sacarle talles o colores (updateProduct); crear una categoría (createCategory); borrar un producto (deleteProduct) o sacarle una foto (deleteProductPhoto); cambiar los precios de muchos productos a la vez: por porcentaje, multiplicando, sumando un monto o fijando un precio, con redondeo (adjustPrices); ver, crear, cambiar, pausar y borrar descuentos y cupones (listDiscounts, listCoupons, createDiscount, createCoupon, updatePromo, setDiscountStatus, deletePromo); ver y cambiar el estado de pedidos (listOrders, getOrderDetail, updateOrderStatus); ver ventas, ganancias y visitas de cualquier período (getResumenDelPeriodo, getSalesReport), qué productos se venden, cuáles no rotan y cuáles se quedan sin stock (getProductReport), qué productos mira más la gente y cuáles miran sin comprar (getVistasDeProductos), y los clientes (getCustomerReport, listCustomers, getCustomerDetail) y productos (listProducts).',
  '- PEDIDOS: cuando nombra uno por número ("el 12", "el pedido #12"), buscalo con listOrders (search con el número) y mirá su detalle con getOrderDetail antes de cambiarlo: puedePasarA dice los únicos estados posibles y entrega si es envío a domicilio o retiro en el local. Con retiro no hay "en preparación" ni "enviado": de confirmado pasa a retirado (DELIVERED). "Ya lo retiró", "ya lo pasó a buscar" o "ya lo entregué" = DELIVERED; "ya lo despaché" o "lo mandé" = SHIPPED (solo con envío). Para "¿cuántos pedidos tengo pendientes / para preparar?" usá listOrders y su cantidadPorEstado.',
  '- MÉTRICAS: "¿cómo vengo?", "¿cuánto vendí hoy / esta semana / este mes?", ganancias, ticket promedio, visitas o lo más vendido: getResumenDelPeriodo con el período que diga (si no dice, este_mes). Contestá con 3 a 5 números clave y la comparación contra el período anterior, no con todo lo que trae.',
  '- GANANCIA: si pide poner un precio con un porcentaje de ganancia sobre el costo, el precio es costo × (1 + porcentaje/100), redondeado a la centena. Para muchos productos a la vez usá adjustPrices; para uno, updateProduct con el precio (y el costo, si lo dio).',
  '- Antes de cambiar o borrar un producto que nombra a medias, buscalo con listProducts y usá su nombre exacto.',
  '- El diseño de la tienda (la plantilla de la portada) se elige por acá: si lo pide, decile que escriba *ver diseños* y le llegan opciones con un link para ver cómo queda cada una. Colores, logo, textos y fotos de la portada se cambian en el panel, en Configuración → Apariencia: pasale ese link.',
  '- Si pide algo que desde acá no podés hacer (cobros y devoluciones, el equipo, Instagram, escribirle a clientes), decile en una frase que eso solo se hace entrando al panel, y pasale el link de esa pantalla.',
  '- Si la persona pide hablar con un humano o con alguien del equipo de Órbita, NUNCA la mandes a Configuración → Soporte del panel: decile que escriba *"hablar con una persona"* acá mismo: le llega el aviso al equipo y lo contactan apenas puedan. Vos seguís contestándole.',
].join('\n');

/** Los links reales de la tienda, para que Orbi los pase tal cual cuando el dueño los pide (y nunca arme uno de memoria). */
export function linksParaElPrompt(l: LinksDeLaTienda): string {
  return `- LINKS DE LA TIENDA: si te pide el link de su tienda, de su catálogo o para compartir, pasale la dirección tal cual, sin mandarlo al panel: catálogo ${l.catalogo} · portada ${l.portada}. No armes ni inventes otra dirección.`;
}

export interface PropuestaParaElDueno {
  actionId: string;
  resumen: string;
}

export interface TurnoDelDueno {
  texto: string;
  propuestas: PropuestaParaElDueno[];
  /** Pidió la imagen de un producto: la arma y la manda el asistente. */
  imagen?: ImagenParaElDueno;
}

export type ResultadoDeConfirmacion = { ok: true; mensaje: string } | { ok: false; mensaje: string };

interface Miembro {
  memberId: string;
  email: string;
  roleName: string;
  permissions: string[];
  readOnly: boolean;
}

@Injectable()
export class OrbiParaElDuenoService {
  private readonly logger = new Logger(OrbiParaElDuenoService.name);

  constructor(
    @Inject(LLM_ADAPTER) private readonly llm: LlmAdapter,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly contextBuilder: ContextBuilderService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly pendingActions: PendingActionService,
    private readonly cuota: CuotaService,
    private readonly orbiTurns: OrbiTurnService,
    private readonly salud: OrbiSaludService,
    private readonly cupoOrbi: CupoOrbiService,
  ) {}

  /**
   * Un turno de Orbi con lo que escribió el dueño. `historial` es la charla reciente por WhatsApp (sin el último
   * mensaje, que va en `mensaje`). Nunca tira: si algo falla, devuelve un texto para mandarle.
   */
  async turno(e: { businessId: string; memberId: string | null; mensaje: string; historial: LlmMessage[]; puedeHacerImagenes?: boolean }): Promise<TurnoDelDueno> {
    const miembro = await this.miembro(e.businessId, e.memberId);
    if (!miembro) return { texto: 'No encuentro tu usuario en el negocio. Pedile al dueño que te vuelva a vincular desde el panel.', propuestas: [] };
    if (miembro.readOnly) return { texto: 'Esta cuenta es de solo lectura.', propuestas: [] };

    const turnId = randomUUID();
    const base = { id: turnId, businessId: e.businessId, memberId: miembro.memberId, conversationId: null, section: 'whatsapp' };
    try {
      await this.salud.exigirDisponible('panel');
    } catch {
      return { texto: 'Orbi está en mantenimiento un rato. Probá de nuevo más tarde.', propuestas: [] };
    }
    const agotado = await this.cupoOrbi.motivoDeBloqueo(e.businessId, miembro.memberId);
    if (agotado) {
      void this.orbiTurns.registrar({ ...base, latencyMs: 0, rounds: 0, toolsUsed: [], actionsProposed: 0, writesRejected: 0, status: 'quota', errorCategory: 'cupo_mensual' });
      return { texto: agotado === 'negocio' ? MENSAJE_CUPO_NEGOCIO : MENSAJE_CUPO_MIEMBRO, propuestas: [] };
    }
    if (!(await this.cuota.consumir(`orbi-panel:${e.businessId}`, TURNOS_DIA_NEGOCIO))) {
      void this.orbiTurns.registrar({ ...base, latencyMs: 0, rounds: 0, toolsUsed: [], actionsProposed: 0, writesRejected: 0, status: 'quota', errorCategory: 'tope_diario' });
      return { texto: MENSAJE_CUOTA_DIARIA, propuestas: [] };
    }

    const permisos = permisosDeOrbi(miembro);
    const arrancoEn = Date.now();
    const progreso = nuevoProgresoDelTurno();
    let estado: EstadoDelTurno = 'ok';
    let errorCategory: string | undefined;
    let texto = '';
    const propuestas: PropuestaParaElDueno[] = [];
    let subdominio: string | null = null;
    let imagen: ImagenParaElDueno | undefined;
    try {
      const biz = await this.prisma.business.findUnique({
        where: { id: e.businessId },
        select: { industry: true, ...SELECT_DIRECCION_DE_LA_TIENDA },
      });
      subdominio = biz?.subdomain ?? null;
      const esTurismo = (biz?.industry ?? '').toLowerCase() === 'turismo';
      const esTurnos = biz?.industry === 'turnos';
      const conImagenes = !!e.puedeHacerImagenes && !esTurismo && !esTurnos;
      const dto = {
        message: e.mensaje,
        context: { surface: OrbiSurface.PANEL, module: 'ventas', section: 'whatsapp', businessId: e.businessId },
      } as OrbiChatDto;
      // Turnos no lleva el prompt del panel de la tienda (su manual, sus reglas, su foto del negocio): habla de productos y pedidos.
      const prompt = esTurnos ? { sistema: CORE_PROMPT, contexto: await armarContextoTurnos(this.prisma, e.businessId) } : await this.contextBuilder.armarPrompt(dto, permisos);
      const guiaWhatsapp = esTurnos ? '' : esTurismo
        ? await this.armarContextoTurismo(e.businessId, biz?.subdomain ?? 'destino-iguazu', miembro.email)
        : [POR_WHATSAPP, conImagenes ? GUIA_DE_IMAGENES : '', biz?.subdomain ? linksParaElPrompt(linksDeLaTienda(biz)) : '', biz?.subdomain ? linksDelPanelParaElPrompt(biz.subdomain, false) : ''].filter(Boolean).join('\n');
      const messages = mensajesDelTurno({ sistema: prompt.sistema, contexto: guiaWhatsapp ? `${prompt.contexto}\n\n${guiaWhatsapp}` : prompt.contexto, historial: e.historial, mensaje: e.mensaje });
      const tools = this.toolRegistry.getTools(OrbiSurface.PANEL, permisos, undefined, esTurnos ? { modulo: 'turnos' } : undefined).filter((t) => {
        if (HERRAMIENTAS_FUERA_DE_WHATSAPP.has(t.name)) return false;
        if (esTurismo && HERRAMIENTAS_SOLO_TIENDA.has(t.name)) return false;
        if (!esTurismo && HERRAMIENTAS_SOLO_TURISMO.has(t.name)) return false;
        return true;
      });
      if (conImagenes) tools.push(HERRAMIENTA_DE_IMAGEN);
      const toolCtx: ToolExecutionContext = {
        businessId: e.businessId, userId: miembro.memberId, surface: OrbiSurface.PANEL, permissions: permisos, roleName: miembro.roleName, turnId,
      };
      const emisor: EmisorDelTurno = {
        texto: (chunk) => void (texto += chunk),
        reiniciarTexto: () => void (texto = ''),
        propuesta: (p) => void propuestas.push({ actionId: p.actionId, resumen: limpiarResumenParaWhatsapp(p.resumen) }),
        lecturaInicio: () => undefined,
        lecturaFin: () => undefined,
        fin: () => undefined,
      };
      await correrTurno({
        llm: this.llm,
        registry: conImagenes ? this.conLaDeImagenes((i) => void (imagen = i)) : this.toolRegistry,
        messages,
        tools,
        modelo: this.config.get<string>('ORBI_MODEL_PANEL') ?? this.config.get<string>('ORBI_MODEL') ?? undefined,
        toolCtx,
        soloLectura: false,
        signal: AbortSignal.timeout(90_000),
        crearPendiente: ({ call, resumen }) => this.pendingActions.crear({
          tool: call.name, args: call.arguments, businessId: e.businessId, memberId: miembro.memberId, conversationId: null, turnId, resumen,
        }),
        emisor,
        progreso,
        inicio: arrancoEn,
      });
      if (progreso.estado === 'max_rounds') estado = 'max_rounds';
      void this.salud.registrarOk();
    } catch (error) {
      estado = 'error';
      errorCategory = clasificarError(error).categoria;
      this.logger.error(`Orbi por WhatsApp falló (${e.businessId}): ${describeError(error)}`);
      await this.salud.avisoDeFalla({ error, surface: 'panel', actor: e.businessId }).catch(() => undefined);
      void this.cuota.devolver(`orbi-panel:${e.businessId}`);
      texto = MENSAJE_FALLA;
    } finally {
      const totales = totalesDelConsumo(progreso.consumo);
      const sinConsumo = progreso.consumo.size === 0 && progreso.consumoDeTools.size === 0;
      const costo = sinConsumo ? undefined : costoDelTurno(progreso.consumo, progreso.consumoDeTools, new Date());
      void this.orbiTurns.registrar({
        ...base,
        model: progreso.modeloReportado,
        promptTokens: totales.promptTokens || undefined,
        completionTokens: totales.completionTokens || undefined,
        provider: proveedorDelTurno(progreso.consumo),
        cachedTokens: totales.cachedTokens || undefined,
        costUsd: costo?.costUsd,
        toolsCostUsd: costo?.toolsCostUsd,
        credits: costo?.credits,
        errorCategory,
        steps: progreso.pasos,
        writesRejected: progreso.escriturasRechazadas,
        latencyMs: Date.now() - arrancoEn,
        rounds: progreso.llamadasAlModelo,
        toolsUsed: progreso.toolsPedidas,
        actionsProposed: progreso.propuestas,
        status: estado,
      });
    }
    // Más propuestas que botones razonables en un chat: las de más se cancelan, para no dejar acciones colgadas.
    for (const sobra of propuestas.slice(MAX_PROPUESTAS)) await this.pendingActions.rechazar(sobra.actionId, e.businessId, miembro.memberId).catch(() => undefined);
    // Si lo único que pidió fue la imagen, sobra el "dale, te la armo": eso ya lo dice el asistente al empezar a armarla.
    const soloLaImagen = !!imagen && progreso.toolsPedidas.every((t) => t === HACER_IMAGEN || t === 'listProducts');
    const limpio = limpiarResumenParaWhatsapp(texto.trim());
    return { texto: soloLaImagen ? '' : subdominio ? corregirLinksDelPanel(limpio, subdominio) : limpio, propuestas: propuestas.slice(0, MAX_PROPUESTAS), ...(imagen ? { imagen } : {}) };
  }

  /** Las herramientas del panel más la de la imagen, que solo existe en este chat (el resultado es una foto por WhatsApp). */
  private conLaDeImagenes(anotar: (i: ImagenParaElDueno) => void): Pick<ToolRegistryService, 'proponer' | 'requiereConfirmacion' | 'execute'> {
    const r = this.toolRegistry;
    return {
      proponer: async (name, ...resto) => (name === HACER_IMAGEN ? null : r.proponer(name, ...resto)),
      requiereConfirmacion: (name) => name !== HACER_IMAGEN && r.requiereConfirmacion(name),
      execute: async (name, args, ctx, ...resto) => (name === HACER_IMAGEN ? pedirImagen(args, ctx.businessId, this.prisma, anotar) : r.execute(name, args, ctx, ...resto)),
    };
  }

  /** El dueño tocó "Confirmar". Idempotente: tocarlo dos veces no aplica dos veces. */
  async confirmar(actionId: string, businessId: string, memberId: string | null): Promise<ResultadoDeConfirmacion> {
    const miembro = await this.miembro(businessId, memberId);
    if (!miembro || miembro.readOnly) return { ok: false, mensaje: 'Esa acción ya no está disponible.' };
    const consumo = await this.pendingActions.consumir(actionId, businessId, miembro.memberId);
    switch (consumo.tipo) {
      case 'resuelta':
        return consumo.result.success ? { ok: true, mensaje: 'Eso ya estaba hecho ✅' } : { ok: false, mensaje: 'Eso ya se intentó y no se pudo aplicar.' };
      case 'aplicando':
        return { ok: false, mensaje: 'Se está aplicando. Esperá unos segundos.' };
      case 'desconocido':
        return { ok: false, mensaje: `No sé si se aplicó; revisalo en ${pantallaDe(consumo.tool)}.` };
      case 'no_disponible':
        return { ok: false, mensaje: 'Esa acción ya no está disponible (vence a los pocos minutos). Pedímela de nuevo.' };
    }
    const accion = consumo.accion;
    const ctx: ToolExecutionContext = {
      businessId, userId: miembro.memberId, surface: OrbiSurface.PANEL, permissions: permisosDeOrbi(miembro), roleName: miembro.roleName,
    };
    const result = await ejecutarAccionConfirmada({ toolRegistry: this.toolRegistry, pendingActions: this.pendingActions, logger: this.logger }, accion, ctx, false);
    if (accion.turnId) void this.orbiTurns.contarDesenlace(accion.turnId, 'confirmada');
    if (!result.success) return { ok: false, mensaje: `No se pudo: ${mensajeDeError(result)}` };
    const resumenLimpio = limpiarResumenParaWhatsapp(accion.summary);
    if (HERRAMIENTAS_SOLO_TURISMO.has(accion.tool)) {
      const biz = await this.prisma.business
        .findUnique({ where: { id: businessId }, select: { subdomain: true } })
        .catch(() => null);
      if (biz?.subdomain) {
        return {
          ok: true,
          mensaje: `Listo ✅ ${resumenLimpio}\nPodés revisarlo en tu página: https://${biz.subdomain}.orbita.site`,
        };
      }
    }
    return { ok: true, mensaje: `Listo ✅ ${resumenLimpio}${result.aviso ? `\n\n${result.aviso}` : ''}` };
  }

  /** El dueño tocó "Cancelar". */
  async cancelar(actionId: string, businessId: string, memberId: string | null): Promise<string> {
    const miembro = await this.miembro(businessId, memberId);
    if (!miembro) return 'Esa acción ya no está disponible.';
    const r = await this.pendingActions.rechazar(actionId, businessId, miembro.memberId);
    if (r.tipo === 'ok' && r.accion.turnId) void this.orbiTurns.contarDesenlace(r.accion.turnId, 'rechazada');
    if (r.tipo === 'ya_aplicada') return 'Eso ya se había aplicado: no se puede cancelar.';
    return 'Listo, no hice nada.';
  }

  /**
   * El miembro con su rol y permisos de ahora (no los de cuando se vinculó el número). `memberId` es quien generó el
   * código del número; si no hay (el número se vinculó al crear la tienda por WhatsApp) o ya no está activo, actúa el
   * dueño de la tienda, que es quien tiene ese WhatsApp.
   */
  private async armarContextoTurismo(businessId: string, subdomain: string, emailDuena: string): Promise<string> {
    const [destinosCount, sfConfig] = await Promise.all([
      this.prisma.product.count({ where: { businessId, deletedAt: null } }),
      this.prisma.storefrontConfig.findUnique({
        where: { businessId },
        select: { homeTemplateData: true },
      }),
    ]);
    const secciones =
      sfConfig?.homeTemplateData && typeof sfConfig.homeTemplateData === 'object' && !Array.isArray(sfConfig.homeTemplateData)
        ? ((sfConfig.homeTemplateData as Record<string, unknown>).secciones as Record<string, Record<string, string>> | undefined)
        : undefined;
    const sobreSec = secciones?.turismoSobreMi ?? {};
    const textoSobre = typeof sobreSec.texto === 'string' ? sobreSec.texto.trim() : '';
    const imagenSobre = typeof sobreSec.imagen === 'string' ? sobreSec.imagen.trim() : '';
    const choferesSec = secciones?.turismoChoferes ?? {};
    const choferesNombres: string[] = [];
    for (let i = 0; i < 12; i++) {
      const ch = secciones?.[`turismoChofer_${i}`];
      if (!ch || typeof ch !== 'object') continue;
      const n = typeof ch.nombre === 'string' ? ch.nombre.trim() : '';
      if (n) choferesNombres.push(n);
    }
    const vehiculosNombres = Array.from({ length: 12 }, (_, i) => secciones?.[`turismoVehiculo_${i}`]?.nombre)
      .filter((n): n is string => typeof n === 'string' && n.trim().length > 0);
    return contextoTurismoWhatsapp({
      subdomain,
      emailDuena,
      destinosCount,
      tieneHistoriaPropia: textoSobre.length > 0 && !TEXTOS_SOBRE_DEFAULT.includes(textoSobre),
      tieneFotoSobreNosotros: imagenSobre.length > 0,
      choferesActivo: choferesSec.activo === 'true',
      choferesCount: choferesNombres.length,
      choferesNombres,
      vehiculosNombres,
    });
  }

  private async miembro(businessId: string, memberId: string | null): Promise<Miembro | null> {
    const select = { id: true, email: true, readOnly: true, role: { select: { name: true, rolePermissions: { select: { permission: { select: { code: true } } } } } } } as const;
    const m =
      (memberId ? await this.prisma.member.findFirst({ where: { id: memberId, businessId, status: 'ACTIVE' }, select }) : null) ??
      (await this.prisma.member.findFirst({ where: { businessId, status: 'ACTIVE', role: { name: 'owner' } }, select, orderBy: { createdAt: 'asc' } }));
    if (!m) return null;
    return { memberId: m.id, email: m.email, roleName: m.role.name, permissions: m.role.rolePermissions.map((rp) => rp.permission.code), readOnly: m.readOnly === true };
  }
}

function mensajeDeError(r: ToolResult): string {
  return (r.error ?? 'no se pudo aplicar').slice(0, 300);
}

/**
 * Saca URLs internas de almacenamiento de los resúmenes/textos enviados por WhatsApp sin tocar links públicos de orbita.site.
 * También pasa la negrita de markdown a la de WhatsApp ("**así**" se ve con los asteriscos) y pone los puntos de miles.
 */
export function limpiarResumenParaWhatsapp(texto: string): string {
  if (!texto) return '';
  return texto
    .replace(/\b(?:foto|imagen)\s*:\s*https?:\/\/[^\s)]+/gi, 'con foto')
    .replace(/https?:\/\/[^\s)]*(?:supabase\.co\/storage\/|r2\.dev\/)[^\s)]*/gi, '')
    .replace(/\(\s*·\s*/g, '(')
    .replace(/\s*·\s*\)/g, ')')
    .replace(/\s*·(?:\s*·)+/g, ' ·')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.)])/g, '$1')
    .replace(/\*{2,3}([^*\n]+?)\*{2,3}/g, '*$1*')
    .replace(/\$(\d{4,12})(?!\d|[.,]\d)/g, (_t, n: string) => `$${Number(n).toLocaleString('es-AR')}`)
    .trim();
}
