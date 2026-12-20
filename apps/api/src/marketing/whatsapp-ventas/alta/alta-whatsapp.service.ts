import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type AltaWhatsapp } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { SubscriptionsService } from '../../../subscriptions/subscriptions.service';
import { OnboardingService } from '../../../onboarding/onboarding.service';
import { AuthService } from '../../../auth/auth.service';
import { LLM_ADAPTER_BOT, type LlmAdapter } from '../../../orbi/llm/llm-adapter.interface';
import type { MensajeEntrante } from '../../../orbi/atencion/estado';
import { describeError } from '../../../common/utils/describe-error.util';
import { WhatsappDuenosService } from '../../../whatsapp/whatsapp-duenos';
import { escaparHtml } from '../../../common/utils/html';
import { enlacesDe, promptDeVentas } from '../../instagram-ventas/contenido';
import * as T from './textos';
import { ID_DISENOS_DESPUES, ID_DISENOS_VER, ofrecerDisenos } from '../../../whatsapp/whatsapp-dueno-disenos';
import {
  RUBROS_COMUNES, RUBRO_OTRO, RUBRO_TURISMO, aSubdominio, esOtroRubro, type OtroRubro, mencionaTurismo, nombreDeRubro, nombrePermitido, normalizar, promptDeRubros, rubrosDeRespuesta,
  rubrosPorPalabras,
} from './rubros';
import { esBotonDePago, esNoQuierePagar, esPedidoDePago } from './pago';

// Crear una tienda charlando con Orbi en el WhatsApp de la empresa (docs/producto/ALTA-POR-WHATSAPP.md, Etapa 1).
//
// Una máquina de estados guardada en la base (AltaWhatsapp): cada mensaje lee en qué paso va la persona, valida la
// respuesta y pasa al siguiente. Los pasos fijos van con botones; la IA solo traduce "qué vendés" a rubros. Al final la
// tienda queda publicada con una prueba gratis (SubscriptionsService.crearNegocioDePrueba) y el dueño recibe el link de
// su tienda y uno para elegir su contraseña (AuthService.crearAccesoPorWhatsapp): la contraseña nunca pasa por el chat.
//
// Quién manda los mensajes y guarda la charla es WhatsappVentasService (CanalDeAlta): este servicio solo decide qué decir.
//
// Turismo / Traslados (MVP, no se ofrece en público): si la persona trabaja en turismo, el alta no crea una tienda sino
// una página de ese rubro (Business.industry = 'turismo'). Se llega de tres formas: la persona lo nombra en la charla
// (lo detecta WhatsappVentasService y arranca con `empezar(..., { turismo: true })`), lo cuenta cuando se le pregunta qué
// vende, o el nombre que eligió lo dice ("Traslados Iguazú"). En esa rama cambian las palabras (página, destinos), no se
// pregunta carrito o catálogo (siempre le consultan por WhatsApp) y el cierre explica cómo cargar destinos.

/** Cómo le habla el alta a la persona. Lo implementa WhatsappVentasService con su envío de siempre. */
export interface CanalDeAlta {
  escribiendo(m: MensajeEntrante): Promise<void>;
  texto(m: MensajeEntrante, texto: string): Promise<void>;
  /** Hasta 3 botones (título de hasta 20 letras). */
  botones(m: MensajeEntrante, texto: string, botones: { id: string; titulo: string }[]): Promise<void>;
  /** Hasta 10 filas (título de hasta 24 letras). */
  lista(m: MensajeEntrante, texto: string, boton: string, filas: { id: string; titulo: string; descripcion?: string }[]): Promise<void>;
  /** Pasa la charla al equipo (deja de contestar el bot y avisa por correo). */
  derivar(m: MensajeEntrante, motivo: string, textos: string[]): Promise<void>;
  avisarAlEquipo(asunto: string, html: string): Promise<void>;
  /**
   * Pidió un rubro que el alta no crea (turnos, gimnasio, alquileres): le dice qué hay hoy, pasa la charla al equipo y
   * le avisa por correo con el pedido. `negocio`: el nombre que dio en el alta, si llegó a darlo.
   */
  otroRubro(m: MensajeEntrante, rubro: OtroRubro, negocio?: string): Promise<void>;
  /** ¿Se sabe por fuera del alta que trabaja en turismo o traslados (lo dijo el equipo en la charla, o su número está en la lista)? */
  esTurismo?(m: MensajeEntrante): Promise<boolean>;
  /** ¿El dueño puede manejar su tienda escribiéndole a este mismo número? Cambia los primeros pasos del cierre. */
  duenosPorWhatsapp?: boolean;
}

type Paso = 'condiciones' | 'nombre' | 'link' | 'link_propio' | 'rubro' | 'rubro_confirma' | 'rubro_lista' | 'modo' | 'email' | 'terminos' | 'lista';

interface Datos {
  nombre?: string;
  subdominio?: string;
  rubrosPropuestos?: string[];
  rubros?: string[];
  /** La persona trabaja en turismo o traslados: se crea una página de ese rubro, no una tienda. */
  vertical?: 'turismo';
  /** Se le propuso Turismo y dijo que no (vende productos): no se le vuelve a proponer. */
  noEsTurismo?: boolean;
  modo?: 'FULL' | 'SHOWCASE';
  email?: string;
  /** Respuestas que no se entendieron seguidas: a las 3 pasa al equipo. */
  fallos?: number;
  /** Ya recibió el recordatorio de "¿seguimos?" (va uno solo por alta). */
  recordada?: boolean;
  /** Dudas que interpretó la IA en esta alta (tope MAX_DUDAS, por costo). */
  dudas?: number;
  /** El aviso del día que venció la prueba: de qué vencimiento es (si se extiende la prueba, vuelve a avisar), si salió y los intentos. */
  avisoVencida?: { vence: string; enviado: boolean; intentos: number };
}

export const BOTON = {
  EMPEZAR: 'ALTA_EMPEZAR',
  DUDAS: 'ALTA_DUDAS',
  LINK_SI: 'ALTA_LINK_SI',
  LINK_OTRO: 'ALTA_LINK_OTRO',
  RUBRO_SI: 'ALTA_RUBRO_SI',
  RUBRO_LISTA: 'ALTA_RUBRO_LISTA',
  RUBRO_NO_TURISMO: 'ALTA_RUBRO_NO_TURISMO',
  MODO_FULL: 'ALTA_MODO_FULL',
  MODO_CATALOGO: 'ALTA_MODO_CATALOGO',
  ACEPTO: 'ALTA_ACEPTO',
  NO_ACEPTO: 'ALTA_NO_ACEPTO',
  COMO_CARGO: 'ALTA_COMO_CARGO',
  COMO_DESTINOS: 'ALTA_COMO_DESTINOS',
} as const;
const PREFIJO_RUBRO = 'ALTA_RUBRO_K_';

const DIA_MS = 86_400_000;
/** Un alta sin novedades por más de esto se da por abandonada: el próximo mensaje lo atiende el bot de siempre. */
const ABANDONO_MS = 7 * DIA_MS;
const MAX_FALLOS = 3;
/** Respuestas con sus palabras o preguntas que interpreta la IA por alta. Pasado el tope, cuentan como respuesta que no sirve. */
const MAX_DUDAS = 5;
const HORAS_ACCESO = 72;
const ESPERA_IA_MS = 15_000;
/** Hasta cuándo sale el aviso de "terminaron tus días gratis": si en 3 días no se pudo mandar, ya están los emails. */
const AVISAR_VENCIDA_HASTA_MS = 3 * DIA_MS;
const MAX_INTENTOS_DE_AVISO = 3;

const PALABRAS_CANCELAR = ['cancelar', 'cancela', 'salir', 'no quiero', 'chau', 'dejalo', 'basta'];
const PEDIDOS_DE_ALTA = ['crear mi tienda', 'crear una tienda', 'crear tienda', 'abrir mi tienda', 'armar mi tienda', 'quiero mi tienda', 'quiero una tienda', 'crear mi cuenta', 'crear cuenta', 'registrarme', 'darme de alta', 'quiero crearla', 'quiero armarla', 'armemos la tienda', 'crear mi espacio', 'crear un espacio', 'crear espacio', 'abrir mi espacio', 'armar mi espacio', 'quiero mi espacio', 'crear mi negocio', 'crear mi pagina', 'crear una pagina', 'crear pagina', 'armar mi pagina', 'quiero mi pagina', 'quiero una pagina', 'armemos la pagina'];
const PEDIDOS_DE_ACCESO = ['link del panel', 'entrar al panel', 'entrar a mi panel', 'contrasena', 'no puedo entrar', 'clave'];

const esCancelar = (t: string) => PALABRAS_CANCELAR.includes(normalizar(t).replace(/[¿?¡!.]/g, '').trim());
export const esPedidoDeAlta = (t: string) => PEDIDOS_DE_ALTA.some((p) => normalizar(t).includes(p));
const esPedidoDeAcceso = (t: string) => PEDIDOS_DE_ACCESO.some((p) => normalizar(t).includes(p));
const esSi = (t: string) => /^(si|sii+|dale|ok|okey|de una|listo|bueno|perfecto|empezar|arranquemos|vamos)\b/.test(normalizar(t).trim());
const esAcepto = (t: string) => /^(acepto|si acepto|si|dale|ok)\b/.test(normalizar(t).trim());
/**
 * ¿Es una respuesta corta? En los pasos con botones solo estas se toman al pie de la letra ("sí", "carrito"): una frase
 * larga puede traer negaciones o dudas ("no quiero que me paguen, ¿cuál me recomendás?") y la interpreta la IA.
 */
const esCorta = (t: string) => normalizar(t).split(/\s+/).filter(Boolean).length <= 3 && !/[?¿]/.test(t);
/** ¿Pregunta algo en vez de contestar? */
/** ¿Esta alta es de turismo (ya confirmado)? */
const esDeTurismo = (d: Datos) => d.vertical === 'turismo';
/** ¿Lo que se le está proponiendo como rubro es Turismo? */
const proponeTurismo = (d: Datos) => (d.rubrosPropuestos ?? []).includes(RUBRO_TURISMO);

const esPregunta = (t: string) =>
  /[?¿]/.test(t) || /^(que|como|cual|cuanto|cuando|donde|para que|por que|porque|no entiendo|no se|explicame|me explicas|recomenda|me recomenda)\b/.test(normalizar(t).trim());

/** Lee el JSON de la IA en `interpretar`. Una opción que no es del paso se descarta; la respuesta se limpia y se acota. */
export function leerInterpretacion(salida: string, opcionesValidas: string[]): { opcion: string | null; respuesta: string | null } {
  const json = salida.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return { opcion: null, respuesta: null };
  try {
    const r = JSON.parse(json) as { opcion?: unknown; respuesta?: unknown };
    const opcion = typeof r.opcion === 'string' && opcionesValidas.includes(r.opcion) ? r.opcion : null;
    const texto = typeof r.respuesta === 'string' ? r.respuesta.replace(/\[DERIVAR\]/g, '').trim() : '';
    return { opcion, respuesta: texto.length >= 2 ? texto.slice(0, 600) : null };
  } catch {
    return { opcion: null, respuesta: null };
  }
}

@Injectable()
export class AltaWhatsappService {
  private readonly logger = new Logger(AltaWhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly suscripciones: SubscriptionsService,
    private readonly onboarding: OnboardingService,
    private readonly auth: AuthService,
    @Inject(LLM_ADAPTER_BOT) private readonly llm: Pick<LlmAdapter, 'streamChat'>,
    @Optional() private readonly duenos?: WhatsappDuenosService,
  ) {}

  // ── Configuración ─────────────────────────────────────────────────────────

  /** Los días de prueba gratis (ALTA_WHATSAPP_DIAS_PRUEBA): los dice también la IA del bot de ventas. */
  get diasDePrueba(): number {
    return this.dias;
  }

  private get dias(): number {
    const n = Number(this.config.get<string>('ALTA_WHATSAPP_DIAS_PRUEBA') ?? 25);
    return Number.isFinite(n) && n >= 1 && n <= 90 ? Math.round(n) : 25;
  }

  private get topeDiario(): number {
    const n = Number(this.config.get<string>('ALTA_WHATSAPP_TOPE_DIARIO') ?? 30);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : 30;
  }

  private get sitio(): string {
    return (this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site').replace(/\/+$/, '');
  }

  /** El dominio de las tiendas sale del sitio: orbita.site en producción, el de staging en staging. */
  private urlDeTienda(subdominio: string): string {
    const host = new URL(this.sitio).hostname.replace(/^www\./, '');
    return `https://${subdominio}.${host}`;
  }

  // ── Entrada ───────────────────────────────────────────────────────────────

  /**
   * ¿Este mensaje es del alta? Lo es si tocó un botón del alta, si la persona tiene un alta en curso, o si pide su
   * link del panel y ya creó una tienda con este número. Devuelve true si lo atendió (el bot de ventas no hace nada más).
   * Los botones del menú de ventas (ORB_*) los atiende siempre el bot de ventas.
   */
  async atender(m: MensajeEntrante, canal: CanalDeAlta): Promise<boolean> {
    if (m.opcionId?.startsWith('ORB_')) return false;
    const alta = await this.enCurso(m);
    if (!alta) {
      if (m.opcionId === BOTON.COMO_CARGO) {
        await this.enviarVarios(m, canal, T.COMO_CARGO);
        return true;
      }
      if (m.opcionId === BOTON.COMO_DESTINOS) {
        await this.enviarVarios(m, canal, T.COMO_CARGO_DESTINOS);
        return true;
      }
      if (await this.atenderPago(m, canal)) return true;
      if (m.texto && esPedidoDeAcceso(m.texto)) return this.reenviarAcceso(m, canal);
      if (m.opcionId?.startsWith('ALTA_')) {
        // Un botón de un alta vieja (cancelada o abandonada): se arranca de nuevo.
        await this.empezar(m, canal);
        return true;
      }
      return false;
    }
    if (!m.esTexto && !m.opcionId) {
      await canal.texto(m, 'Por ahora necesito que me lo escribas. ' + this.preguntaDe(alta.paso as Paso, (alta.datos ?? {}) as Datos));
      return true;
    }
    if (m.texto && esCancelar(m.texto)) {
      await this.cerrar(alta, 'CANCELADA');
      await canal.texto(m, esDeTurismo((alta.datos ?? {}) as Datos) ? T.CANCELADA_TURISMO : T.CANCELADA);
      return true;
    }
    // Venía como tienda y el equipo aclaró que es de traslados: se le confirma el rubro en vez de seguir preguntando por la tienda.
    if ((await this.pasarATurismo(m, canal, alta)) === 'confirmar') {
      await this.preguntar(m, canal, alta.paso as Paso, alta.datos as Datos);
      return true;
    }
    // En la presentación, si en vez de tocar "Empezar" escribe otra cosa (una pregunta), se deja el alta y le contesta
    // el bot de ventas de siempre. Puede volver a empezar con "crear mi tienda".
    if (alta.paso === 'condiciones' && m.opcionId !== BOTON.EMPEZAR && m.opcionId !== BOTON.DUDAS && !esSi(m.texto ?? '')) {
      await this.cerrar(alta, 'CANCELADA');
      return false;
    }
    await this.seguir(m, canal, alta);
    return true;
  }

  /**
   * "Empezar ahora" / "crear mi tienda": arranca (o retoma) el alta. Con `turismo`, la de una página de turismo o
   * traslados: la presentación y las preguntas hablan de eso desde el primer mensaje.
   */
  async empezar(m: MensajeEntrante, canal: CanalDeAlta, o: { turismo?: boolean } = {}): Promise<void> {
    const creada = await this.creadaQueSigue(m);
    if (creada) {
      const d = creada.datos as Datos;
      await canal.texto(m, T.yaTenesTienda(d.nombre ?? 'tu tienda', this.urlDeTienda(d.subdominio ?? '')));
      return;
    }
    const enCurso = await this.enCurso(m);
    if (enCurso && enCurso.paso !== 'condiciones') {
      // Retoma donde quedó.
      await this.preguntar(m, canal, enCurso.paso as Paso, enCurso.datos as Datos);
      return;
    }
    const turismo = o.turismo === true || (!!enCurso && esDeTurismo(enCurso.datos as Datos));
    const datos: Datos = turismo ? { vertical: 'turismo' } : {};
    if (!enCurso) {
      await this.prisma.altaWhatsapp.create({
        data: { businessId: m.businessId, waId: m.waId, conversationId: m.conversationId, paso: 'condiciones', datos: datos as Prisma.InputJsonValue },
      });
    } else if (turismo && !esDeTurismo(enCurso.datos as Datos)) {
      await this.guardar(enCurso, { datos });
    }
    const textos = T.condiciones(this.dias, await this.precios(), turismo, canal.duenosPorWhatsapp === true);
    for (const t of textos.slice(0, -1)) await this.decir(m, canal, t);
    await canal.botones(m, textos[textos.length - 1], [
      { id: BOTON.EMPEZAR, titulo: 'Empezar' },
      { id: BOTON.DUDAS, titulo: 'Tengo dudas' },
    ]);
  }

  // ── Pasos ─────────────────────────────────────────────────────────────────

  private async seguir(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp): Promise<void> {
    const datos = (alta.datos ?? {}) as Datos;
    const texto = (m.texto ?? '').trim();
    const boton = m.opcionId;

    switch (alta.paso as Paso) {
      case 'condiciones': {
        if (boton === BOTON.EMPEZAR || (!boton && esSi(texto))) return this.ir(m, canal, alta, 'nombre', datos);
        // "Tengo dudas": se deja el alta; lo que pregunte después lo contesta el bot de ventas.
        await this.cerrar(alta, 'CANCELADA');
        return canal.texto(m, esDeTurismo(datos) ? T.DUDAS_TURISMO : T.DUDAS);
      }

      case 'nombre': {
        const tomar = () => this.tomarNombre(m, canal, alta, datos, texto);
        if (esPregunta(texto)) return this.duda(m, canal, alta, datos, texto, esDeTurismo(datos) ? T.NOMBRE_INVALIDO_TURISMO : T.NOMBRE_INVALIDO, tomar);
        return tomar();
      }

      case 'link': {
        const corta = !boton && esCorta(texto);
        if (boton === BOTON.LINK_SI || (corta && esSi(texto))) return this.despuesDelLink(m, canal, alta, { ...datos, fallos: 0 });
        if (boton === BOTON.LINK_OTRO || (corta && /^no\b/.test(normalizar(texto)))) return this.ir(m, canal, alta, 'link_propio', datos);
        // Una sola palabra: escribió directamente el link que quiere. Si no, es una duda o lo dijo con sus palabras.
        if (!boton && !/\s/.test(texto) && !esPregunta(texto)) return this.elegirLink(m, canal, alta, datos, texto);
        return this.duda(m, canal, alta, datos, texto, 'Tocá "Sí, ese" o "Quiero otro".');
      }

      case 'link_propio':
        if (esPregunta(texto)) return this.duda(m, canal, alta, datos, texto, this.preguntaDe('link_propio', datos), () => this.elegirLink(m, canal, alta, datos, texto));
        return this.elegirLink(m, canal, alta, datos, texto);

      case 'rubro':
        if (esPregunta(texto)) return this.duda(m, canal, alta, datos, texto, T.PIDE_RUBRO, () => this.proponerRubros(m, canal, alta, datos, texto));
        return this.proponerRubros(m, canal, alta, datos, texto);

      case 'rubro_confirma': {
        if (boton === BOTON.RUBRO_SI || (!boton && esCorta(texto) && esSi(texto))) {
          // Turismo no pregunta carrito o catálogo: la página muestra los destinos y le consultan por WhatsApp.
          if (proponeTurismo(datos)) return this.ir(m, canal, alta, 'email', this.comoTurismo({ ...datos, fallos: 0 }));
          return this.ir(m, canal, alta, 'modo', { ...datos, rubros: datos.rubrosPropuestos, fallos: 0 });
        }
        // Se le propuso Turismo y no es: vende productos. Se le pregunta qué vende y no se le vuelve a proponer.
        if (boton === BOTON.RUBRO_NO_TURISMO || (proponeTurismo(datos) && !boton && esCorta(texto) && /^no\b/.test(normalizar(texto)))) {
          return this.ir(m, canal, alta, 'rubro', { ...datos, rubrosPropuestos: [], noEsTurismo: true, fallos: 0 });
        }
        if (boton === BOTON.RUBRO_LISTA) return this.ir(m, canal, alta, 'rubro_lista', datos);
        if (esPregunta(texto)) return this.duda(m, canal, alta, datos, texto, T.PIDE_RUBRO, () => this.proponerRubros(m, canal, alta, datos, texto));
        return this.proponerRubros(m, canal, alta, datos, texto);
      }

      case 'rubro_lista': {
        if (boton?.startsWith(PREFIJO_RUBRO)) {
          const key = boton.slice(PREFIJO_RUBRO.length);
          return this.ir(m, canal, alta, 'modo', { ...datos, rubros: [key], fallos: 0 });
        }
        if (esPregunta(texto)) return this.duda(m, canal, alta, datos, texto, T.ELEGI_RUBRO, () => this.proponerRubros(m, canal, alta, datos, texto));
        return this.proponerRubros(m, canal, alta, datos, texto);
      }

      case 'modo': {
        // Solo una respuesta corta se toma al pie de la letra: "no quiero que me paguen" no es "con pago".
        const t = normalizar(texto);
        const corta = !boton && esCorta(texto);
        const modo =
          boton === BOTON.MODO_FULL || (corta && /carrito|pago|compr/.test(t)) ? 'FULL'
            : boton === BOTON.MODO_CATALOGO || (corta && /catalogo|consult/.test(t)) ? 'SHOWCASE'
              : null;
        if (!modo) return this.duda(m, canal, alta, datos, texto, 'Elegí una de las dos opciones: con carrito o solo catálogo.');
        return this.ir(m, canal, alta, 'email', { ...datos, modo, fallos: 0 });
      }

      case 'email': {
        const email = texto.match(/[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>().,;]+/)?.[0]?.toLowerCase();
        if (!email && esPregunta(texto)) return this.duda(m, canal, alta, datos, texto, T.EMAIL_INVALIDO);
        if (!email) return this.fallo(m, canal, alta, datos, T.EMAIL_INVALIDO);
        const { available } = await this.onboarding.checkEmail(email);
        if (!available) {
          await this.guardar(alta, { datos: { ...datos, fallos: 0 } });
          return canal.texto(m, T.emailUsado(`${this.sitio}/login`));
        }
        return this.ir(m, canal, alta, 'terminos', { ...datos, email, fallos: 0 });
      }

      case 'terminos': {
        if (boton === BOTON.ACEPTO || (!boton && esAcepto(texto))) {
          await this.guardar(alta, { terminosAceptadosAt: new Date(), terminosVersion: T.TERMINOS_VERSION });
          return this.crear(m, canal, alta.id);
        }
        if (boton === BOTON.NO_ACEPTO || (!boton && esCorta(texto) && /^no\b/.test(normalizar(texto)))) {
          await this.cerrar(alta, 'CANCELADA');
          return canal.texto(m, esDeTurismo(datos) ? T.SIN_TERMINOS_TURISMO : T.SIN_TERMINOS);
        }
        // Aceptar tiene que ser explícito: la IA solo contesta dudas sobre los Términos, nunca acepta por la persona.
        return this.duda(m, canal, alta, datos, texto, `Para crear la ${esDeTurismo(datos) ? 'página' : 'tienda'} necesito que toques "Acepto".`);
      }

      case 'lista':
        return;
    }
  }

  private async tomarNombre(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp, datos: Datos, texto: string): Promise<void> {
    const nombre = texto.replace(/\s+/g, ' ');
    if (nombre.length < 2 || nombre.length > 60) return this.fallo(m, canal, alta, datos, esDeTurismo(datos) ? T.NOMBRE_INVALIDO_TURISMO : T.NOMBRE_INVALIDO);
    if (!nombrePermitido(nombre)) return this.fallo(m, canal, alta, datos, T.NOMBRE_NO_PERMITIDO);
    const [sugerido] = await this.onboarding.suggestSubdomains(nombre, 1);
    const nuevos = { ...datos, nombre, subdominio: sugerido, fallos: 0 };
    return this.ir(m, canal, alta, sugerido ? 'link' : 'link_propio', nuevos);
  }

  private async elegirLink(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp, datos: Datos, texto: string): Promise<void> {
    const subdominio = aSubdominio(texto);
    const { available, reason } = await this.onboarding.checkSubdomain(subdominio);
    if (!available) return this.fallo(m, canal, alta, datos, T.linkNoDisponible(reason));
    return this.despuesDelLink(m, canal, alta, { ...datos, subdominio, fallos: 0 });
  }

  /** Lo que queda decidido cuando el alta es de turismo: el rubro, y que le consultan por WhatsApp (sin carrito). */
  private comoTurismo(datos: Datos): Datos {
    return { ...datos, vertical: 'turismo', rubros: [RUBRO_TURISMO], rubrosPropuestos: [RUBRO_TURISMO], modo: 'SHOWCASE', noEsTurismo: false };
  }

  /**
   * Con el link elegido, lo que sigue: en turismo, directo al email (el rubro y el modo ya están); si el nombre que eligió
   * habla de turismo ("Traslados Iguazú"), se le propone ese rubro en vez de preguntarle qué vende; si no, qué vende.
   */
  private despuesDelLink(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp, datos: Datos): Promise<void> {
    if (esDeTurismo(datos)) return this.ir(m, canal, alta, 'email', this.comoTurismo(datos));
    if (!datos.noEsTurismo && mencionaTurismo(datos.nombre)) return this.ir(m, canal, alta, 'rubro_confirma', { ...datos, rubrosPropuestos: [RUBRO_TURISMO] });
    return this.ir(m, canal, alta, 'rubro', datos);
  }

  private async proponerRubros(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp, datos: Datos, texto: string): Promise<void> {
    if (texto.length < 2) return this.fallo(m, canal, alta, datos, T.PIDE_RUBRO);
    await canal.escribiendo(m);
    // Si nombra turismo o traslados, es ese rubro (se le confirma con un botón): no hace falta preguntarle a la IA.
    const todos = !datos.noEsTurismo && mencionaTurismo(texto) ? [RUBRO_TURISMO] : await this.rubrosDe(texto);
    const rubros = datos.noEsTurismo ? todos.filter((k) => k !== RUBRO_TURISMO) : todos;
    // Un rubro que el alta no crea (turnos, gimnasio, alquileres): no se arma una tienda de productos que no tiene nada
    // que ver. Se corta el alta y el pedido pasa al equipo.
    const otro = rubros.find(esOtroRubro);
    if (otro) {
      await this.cerrar(alta, 'CANCELADA');
      return canal.otroRubro(m, otro, datos.nombre);
    }
    if (rubros.length === 0) return this.ir(m, canal, alta, 'rubro_lista', datos);
    return this.ir(m, canal, alta, 'rubro_confirma', { ...datos, rubrosPropuestos: rubros, fallos: 0 });
  }

  /** Pasa al paso siguiente y hace su pregunta. */
  private async ir(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp, paso: Paso, datos: Datos): Promise<void> {
    await this.guardar(alta, { paso, datos });
    await this.preguntar(m, canal, paso, datos);
  }

  private preguntaDe(paso: Paso, datos: Datos = {}): string {
    const turismo = esDeTurismo(datos);
    switch (paso) {
      case 'nombre': return turismo ? T.PIDE_NOMBRE_TURISMO : T.PIDE_NOMBRE;
      case 'link_propio': return turismo ? T.PIDE_LINK_TURISMO : T.PIDE_LINK;
      case 'rubro': return T.PIDE_RUBRO;
      case 'email': return T.PIDE_EMAIL;
      default: return 'Elegí una de las opciones.';
    }
  }

  private async preguntar(m: MensajeEntrante, canal: CanalDeAlta, paso: Paso, datos: Datos): Promise<void> {
    switch (paso) {
      case 'condiciones':
      case 'lista':
        return;
      case 'nombre':
      case 'link_propio':
      case 'rubro':
      case 'email':
        return this.decir(m, canal, this.preguntaDe(paso, datos));
      case 'link':
        return canal.botones(m, T.ofreceLink(this.urlDeTienda(datos.subdominio ?? ''), esDeTurismo(datos)), [
          { id: BOTON.LINK_SI, titulo: 'Sí, ese' },
          { id: BOTON.LINK_OTRO, titulo: 'Quiero otro' },
        ]);
      case 'rubro_confirma':
        return canal.botones(m, T.confirmaRubro((datos.rubrosPropuestos ?? []).map(nombreDeRubro)), [
          { id: BOTON.RUBRO_SI, titulo: 'Sí' },
          // Turismo no está en la lista de rubros de tienda: quien no lo es, cuenta qué vende.
          proponeTurismo(datos) ? { id: BOTON.RUBRO_NO_TURISMO, titulo: 'No, vendo productos' } : { id: BOTON.RUBRO_LISTA, titulo: 'Elegir de la lista' },
        ]);
      case 'rubro_lista':
        return canal.lista(m, T.ELEGI_RUBRO, 'Ver rubros', [
          ...RUBROS_COMUNES.map((k) => ({ id: PREFIJO_RUBRO + k, titulo: nombreDeRubro(k).slice(0, 24) })),
          { id: PREFIJO_RUBRO + RUBRO_OTRO, titulo: 'Otro', descripcion: 'De todo un poco' },
        ]);
      case 'modo':
        await this.decir(m, canal, T.PIDE_MODO[0]);
        return canal.botones(m, T.PIDE_MODO[1], [
          { id: BOTON.MODO_FULL, titulo: 'Carrito y pago' },
          { id: BOTON.MODO_CATALOGO, titulo: 'Solo catálogo' },
        ]);
      case 'terminos':
        return canal.botones(m, T.terminos(this.sitio), [
          { id: BOTON.ACEPTO, titulo: 'Acepto' },
          { id: BOTON.NO_ACEPTO, titulo: 'Ahora no' },
        ]);
    }
  }

  /**
   * La persona contestó con sus palabras o preguntó algo en vez de tocar un botón. La IA decide: si eligió claramente una
   * opción, se sigue como si la hubiera tocado; si tiene una duda (o pide una recomendación), se la contesta y se vuelve
   * a hacer la pregunta del paso. Si la IA no ve ni una cosa ni la otra: `siNoEsDuda` (en los pasos de texto, tomarlo
   * como la respuesta: "Como en casa" es un nombre, no una pregunta) o, si no hay, una respuesta que no sirve.
   */
  private async duda(
    m: MensajeEntrante,
    canal: CanalDeAlta,
    alta: AltaWhatsapp,
    datos: Datos,
    texto: string,
    aviso: string,
    siNoEsDuda?: () => Promise<void>,
  ): Promise<void> {
    const dudas = (datos.dudas ?? 0) + 1;
    if (dudas > MAX_DUDAS || texto.length < 2) return siNoEsDuda ? siNoEsDuda() : this.fallo(m, canal, alta, datos, aviso);
    await canal.escribiendo(m);
    const paso = alta.paso as Paso;
    const r = await this.interpretar(paso, datos, texto);
    if (r.opcion) {
      // guardar() deja los datos nuevos en `alta`: el paso sigue como si hubiera tocado el botón.
      await this.guardar(alta, { datos: { ...datos, dudas } });
      return this.seguir({ ...m, opcionId: r.opcion, texto: '' }, canal, alta);
    }
    if (!r.respuesta) return siNoEsDuda ? siNoEsDuda() : this.fallo(m, canal, alta, datos, aviso);
    await this.guardar(alta, { datos: { ...datos, dudas, fallos: 0 } });
    await canal.texto(m, r.respuesta);
    await this.repreguntar(m, canal, paso, datos);
  }

  /** Las opciones de un paso, como se las explica la IA. Sin opciones = paso de texto (solo contesta dudas). */
  private opcionesDe(paso: Paso, datos: Datos = {}): { id: string; significa: string }[] {
    switch (paso) {
      case 'link':
        return [
          { id: BOTON.LINK_SI, significa: 'quedarse con el link que se le propuso' },
          { id: BOTON.LINK_OTRO, significa: 'elegir otro link' },
        ];
      case 'rubro_confirma':
        return [
          { id: BOTON.RUBRO_SI, significa: 'confirmar el rubro propuesto' },
          proponeTurismo(datos)
            ? { id: BOTON.RUBRO_NO_TURISMO, significa: 'no trabaja en turismo ni traslados: vende productos' }
            : { id: BOTON.RUBRO_LISTA, significa: 'elegir otro rubro de una lista' },
        ];
      case 'modo':
        return [
          { id: BOTON.MODO_FULL, significa: 'con carrito: sus clientes arman el pedido y lo compran desde la tienda' },
          { id: BOTON.MODO_CATALOGO, significa: 'solo catálogo: sus clientes ven los productos y le consultan por WhatsApp; no compran ni pagan en la tienda' },
        ];
      default:
        // Los Términos incluidos: aceptarlos tiene que ser explícito, nunca lo decide la IA.
        return [];
    }
  }

  private preguntaParaIa(paso: Paso, datos: Datos): string {
    switch (paso) {
      case 'link': return T.ofreceLink(this.urlDeTienda(datos.subdominio ?? ''), esDeTurismo(datos));
      case 'rubro_confirma': return T.confirmaRubro((datos.rubrosPropuestos ?? []).map(nombreDeRubro));
      case 'rubro_lista': return T.ELEGI_RUBRO;
      case 'modo': return `${T.PIDE_MODO[0]} ${T.PIDE_MODO[1]}`;
      case 'terminos': return T.terminos(this.sitio);
      default: return this.preguntaDe(paso, datos);
    }
  }

  private async interpretar(paso: Paso, datos: Datos, texto: string): Promise<{ opcion: string | null; respuesta: string | null }> {
    const opciones = this.opcionesDe(paso, datos);
    const precios = await this.precios().catch(() => null);
    const sabe = precios ? promptDeVentas(enlacesDe(this.sitio, 'whatsapp'), precios, 'WhatsApp', { dias: this.dias }) : '';
    const instrucciones = [
      esDeTurismo(datos)
        ? `AHORA la persona está creando en esta charla, paso por paso, la página de su servicio de turismo o traslados en Órbita. ${T.SABE_DE_TURISMO} Lo de arriba es lo que sabés de Órbita; para responder seguí estas reglas, no las de formato de arriba.`
        : 'AHORA la persona está creando su tienda de Órbita en esta charla, paso por paso. Lo de arriba es lo que sabés de Órbita; para responder seguí estas reglas, no las de formato de arriba.',
      `Paso actual, lo que se le preguntó: "${this.preguntaParaIa(paso, datos)}"`,
      opciones.length
        ? `Opciones (id: qué significa):\n${opciones.map((o) => `- ${o.id}: ${o.significa}`).join('\n')}`
        : 'En este paso la persona tiene que escribir su respuesta; no hay opciones para elegir.',
      'Leé su último mensaje y respondé SOLO un JSON, sin nada alrededor: {"opcion": "<id o null>", "respuesta": "<texto o null>"}',
      '- "opcion": el id SOLO si eligió claramente una de las opciones. Si pide una recomendación o duda, no elijas por ella: null.',
      '- "respuesta": si preguntó algo o pidió una recomendación, contestale en 1 o 2 oraciones cortas, en español rioplatense, sin emojis ni listas. Si pide una recomendación, recomendá la opción que mejor encaje con lo que contó y decí por qué. No termines con una pregunta: después de tu respuesta se le vuelven a mostrar las opciones. Si el mensaje no es una pregunta (es la respuesta al paso) o no sabés contestarlo con lo de arriba: null.',
      '- Nunca pidas contraseñas, DNI ni datos de tarjeta.',
    ].join('\n');
    let salida = '';
    try {
      for await (const ev of this.llm.streamChat({
        messages: [
          { role: 'system', content: sabe ? `${sabe}\n\n${instrucciones}` : instrucciones },
          { role: 'user', content: texto.slice(0, 500) },
        ],
        signal: AbortSignal.timeout(ESPERA_IA_MS),
      })) {
        if (ev.type === 'text') salida += ev.chunk;
      }
    } catch (e) {
      this.logger.warn(`La IA no interpretó la respuesta del paso ${paso}: ${describeError(e)}`);
      return { opcion: null, respuesta: null };
    }
    return leerInterpretacion(salida, opciones.map((o) => o.id));
  }

  /** Después de contestar una duda: la pregunta del paso, más corta que la primera vez. */
  private async repreguntar(m: MensajeEntrante, canal: CanalDeAlta, paso: Paso, datos: Datos): Promise<void> {
    if (paso === 'modo') {
      return canal.botones(m, '¿Cuál elegís?', [
        { id: BOTON.MODO_FULL, titulo: 'Carrito y pago' },
        { id: BOTON.MODO_CATALOGO, titulo: 'Solo catálogo' },
      ]);
    }
    if (paso === 'terminos') {
      return canal.botones(m, `¿Aceptás para crear tu ${esDeTurismo(datos) ? 'página' : 'tienda'}?`, [
        { id: BOTON.ACEPTO, titulo: 'Acepto' },
        { id: BOTON.NO_ACEPTO, titulo: 'Ahora no' },
      ]);
    }
    return this.preguntar(m, canal, paso, datos);
  }

  /** Una respuesta que no sirve: lo dice y vuelve a preguntar. A la tercera seguida, pasa la charla al equipo. */
  private async fallo(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp, datos: Datos, aviso: string): Promise<void> {
    const fallos = (datos.fallos ?? 0) + 1;
    if (fallos >= MAX_FALLOS) {
      await this.cerrar(alta, 'ABANDONADA');
      return canal.derivar(m, `Se trabó creando su tienda por WhatsApp (paso: ${alta.paso}).`, [T.TRABADO]);
    }
    await this.guardar(alta, { datos: { ...datos, fallos } });
    await canal.texto(m, aviso);
  }

  // ── Creación ──────────────────────────────────────────────────────────────

  private async crear(m: MensajeEntrante, canal: CanalDeAlta, altaId: string): Promise<void> {
    const alta = await this.prisma.altaWhatsapp.findFirst({ where: { id: altaId, businessId: m.businessId, estado: 'EN_CURSO' } });
    if (!alta) return;
    const d = alta.datos as Datos;
    if (!d.nombre || !d.subdominio || !d.email || !d.modo) {
      await this.cerrar(alta, 'ABANDONADA');
      return canal.derivar(m, 'Su alta por WhatsApp quedó con datos incompletos.', [T.FALLO_AL_CREAR]);
    }

    // Frenos (docs § Etapa 1, punto 7), mirados de nuevo justo antes de crear.
    const desde = new Date(Date.now() - DIA_MS);
    const [yaCreada, hoy] = await Promise.all([
      this.creadaQueSigue(m),
      this.prisma.altaWhatsapp.count({ where: { businessId: m.businessId, estado: 'CREADA', creadaAt: { gte: desde } } }),
    ]);
    if (yaCreada) {
      await this.cerrar(alta, 'CANCELADA');
      return this.empezar(m, canal); // le recuerda la tienda que ya tiene
    }
    if (hoy >= this.topeDiario) {
      await this.cerrar(alta, 'ABANDONADA');
      return canal.derivar(m, `Quiere crear su tienda por WhatsApp y se llegó al tope de ${this.topeDiario} altas por día.`, [T.TOPE_DIARIO]);
    }

    const turismo = esDeTurismo(d);
    await canal.texto(m, turismo ? T.CREANDO_TURISMO : T.CREANDO);
    await canal.escribiendo(m);
    let creado: Awaited<ReturnType<SubscriptionsService['crearNegocioDePrueba']>>;
    try {
      const cliente = await this.prisma.customer.findFirst({ where: { id: m.customerId, businessId: m.businessId }, select: { firstName: true } });
      creado = await this.suscripciones.crearNegocioDePrueba({
        ownerName: (cliente?.firstName?.trim() || d.nombre).slice(0, 80),
        email: d.email,
        businessName: d.nombre,
        subdominio: d.subdominio,
        // Los subrubros son de tienda: una página de turismo no lleva ninguno.
        subrubros: turismo ? [] : d.rubros?.length ? d.rubros : [RUBRO_OTRO],
        modo: d.modo,
        whatsapp: m.waId,
        dias: this.dias,
        ...(turismo ? { rubro: 'turismo' as const } : {}),
      });
    } catch (e) {
      this.logger.error(`No se pudo crear la tienda del alta ${alta.id}: ${describeError(e)}`);
      await this.cerrar(alta, 'ABANDONADA');
      return canal.derivar(m, `Falló la creación de su tienda por WhatsApp: ${describeError(e)}`, [T.FALLO_AL_CREAR]);
    }

    await this.guardar(alta, {
      estado: 'CREADA',
      paso: 'lista',
      tiendaId: creado.businessId,
      creadaAt: new Date(),
      datos: { ...d, subdominio: creado.subdomain },
    });
    // Este número ya es del dueño: puede manejar la tienda desde este chat (whatsapp-dueno-asistente) sin vincularlo.
    await this.duenos?.vincularDesdeAlta(creado.businessId, m.waId, creado.memberId).catch((e) => this.logger.warn(`No se vinculó el número del alta ${alta.id}: ${describeError(e)}`));

    // El cierre: resumen, acceso al panel y primeros pasos (pedido del usuario 08/12: "un breve resumen, sus
    // credenciales, su tienda funcionando y otras cosas extras").
    const url = this.urlDeTienda(creado.subdomain);
    const precios = await this.precios().catch(() => null);
    const rubros = (d.rubros?.length ? d.rubros : [RUBRO_OTRO]).map(nombreDeRubro);
    if (precios && turismo) {
      await this.decir(m, canal, T.resumenDeTurismo({ nombre: d.nombre, url, rubro: nombreDeRubro(RUBRO_TURISMO), email: d.email, vence: creado.vence, precios, porWhatsapp: canal.duenosPorWhatsapp === true }));
    } else if (precios) {
      await this.decir(m, canal, T.resumenDeLaTienda({ nombre: d.nombre, url, rubros, modo: d.modo, email: d.email, vence: creado.vence, precios, porWhatsapp: canal.duenosPorWhatsapp === true }));
    } else {
      await this.decir(m, canal, `¡Listo! *${d.nombre}* ya está online: ${url}. Es gratis hasta el ${T.fechaCorta(creado.vence)}.`);
    }
    const { email, code } = await this.auth.crearAccesoPorWhatsapp(creado.memberId, creado.businessId, HORAS_ACCESO);
    await this.decir(m, canal, T.accesoAlPanel({ email, link: this.linkDeAcceso(email, code), horas: HORAS_ACCESO, sitio: this.sitio }));
    await this.decir(m, canal, T.SEGUINOS);
    if (turismo) {
      await canal.botones(m, T.primerosPasosTurismo(canal.duenosPorWhatsapp === true), [{ id: BOTON.COMO_DESTINOS, titulo: 'Cómo cargo destinos' }]);
    } else {
      await canal.botones(m, T.primerosPasos(d.modo, canal.duenosPorWhatsapp === true), [{ id: BOTON.COMO_CARGO, titulo: 'Cómo cargo productos' }]);
    }
    // "¿Avanzamos con el diseño?" (pedido de Mateo, 18/12/2026). Los botones los atiende el asistente del dueño, que es
    // quien le contesta a este número desde ahora: por eso solo si el dueño maneja la tienda por este chat.
    if (canal.duenosPorWhatsapp === true) {
      await canal.botones(m, ofrecerDisenos(turismo), [
        { id: ID_DISENOS_VER, titulo: 'Ver diseños' },
        { id: ID_DISENOS_DESPUES, titulo: 'Más tarde' },
      ]);
    }

    await canal
      .avisarAlEquipo(
        `WhatsApp: se creó ${d.nombre}`,
        `<p>Se creó una ${turismo ? 'página de turismo' : 'tienda'} por WhatsApp: <b>${escaparHtml(d.nombre)}</b> — <a href="${url}">${escaparHtml(url)}</a>.</p>` +
          `<p>Número: +${escaparHtml(m.waId)} · Email: ${escaparHtml(d.email)} · Rubros: ${escaparHtml((d.rubros ?? []).map(nombreDeRubro).join(', '))} · ${turismo ? 'Le consultan por WhatsApp' : d.modo === 'FULL' ? 'Con carrito' : 'Solo catálogo'}.</p>` +
          `<p>Prueba gratis hasta el ${escaparHtml(T.fechaCorta(creado.vence))}.</p>`,
      )
      .catch(() => undefined);
  }

  private linkDeAcceso(email: string, code: string): string {
    return `${this.sitio}/restablecer-contrasena?email=${encodeURIComponent(email)}&code=${code}`;
  }

  /** La tienda que se creó con ESTE número (tener el teléfono es la prueba de que es el dueño), o null. */
  private async tiendaDelNumero(m: MensajeEntrante): Promise<AltaWhatsapp | null> {
    const creada = await this.creadaQueSigue(m);
    return creada?.tiendaId ? creada : null;
  }

  /**
   * La última alta creada con este número cuya tienda sigue existiendo. Una que se borró no cuenta: la persona no tiene nada y
   * puede empezar de nuevo (antes quedaba trabada, y sin poder pasar a turismo: 19/12/2026).
   */
  private async creadaQueSigue(m: Pick<MensajeEntrante, 'businessId' | 'waId'>): Promise<AltaWhatsapp | null> {
    const creadas = await this.prisma.altaWhatsapp.findMany({ where: { businessId: m.businessId, waId: m.waId, estado: 'CREADA' }, orderBy: { creadaAt: 'desc' } });
    const ids = creadas.flatMap((a) => (a.tiendaId ? [a.tiendaId] : []));
    if (ids.length === 0) return creadas[0] ?? null;
    const borradas = await this.prisma.business.findMany({ where: { id: { in: ids }, deletedAt: { not: null } }, select: { id: true } });
    return creadas.find((a) => !borradas.some((b) => b.id === a.tiendaId)) ?? null;
  }

  /**
   * El dueño ya maneja su tienda por este número (whatsapp-dueno-asistente): lo que sigue resolviendo el alta. El link de
   * pago sirve a cualquier número vinculado a la tienda (solo lleva a pagar); el acceso al panel, solo al número con que
   * se creó la tienda, porque abre la cuenta del dueño. `empresaId`: el negocio de Órbita, dueño de las altas.
   */
  async atajoDelDueno(empresaId: string, tiendaId: string, waId: string, e: { texto?: string; opcionId?: string }): Promise<string[] | null> {
    if (e.opcionId === BOTON.COMO_CARGO) return T.COMO_CARGO_POR_WHATSAPP;
    if (e.opcionId === BOTON.COMO_DESTINOS) return T.COMO_CARGO_DESTINOS_POR_WHATSAPP;
    if (!e.texto) return null;
    const pago = await this.respuestaDePago(empresaId, waId, e.texto, tiendaId);
    if (pago) return [pago];
    if (!esPedidoDeAcceso(e.texto)) return null;
    const creada = await this.prisma.altaWhatsapp.findFirst({ where: { businessId: empresaId, waId, tiendaId, estado: 'CREADA' }, select: { id: true } });
    if (!creada) return null;
    const duenio = await this.prisma.member.findFirst({
      where: { businessId: tiendaId, role: { name: 'owner' }, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!duenio) return null;
    const { email, code } = await this.auth.crearAccesoPorWhatsapp(duenio.id, tiendaId, HORAS_ACCESO);
    return [T.accesoNuevo(this.linkDeAcceso(email, code), HORAS_ACCESO)];
  }

  /**
   * "Quiero pagar" / "No quiero pagar" (los botones del aviso del día que venció la prueba, o escrito): contesta con el
   * link de pago o con qué pasa si no paga. Solo a quien creó una tienda con este número; a los demás, false. Sin
   * plantilla ni costo: es la respuesta a su mensaje.
   */
  async atenderPago(m: MensajeEntrante, canal: CanalDeAlta): Promise<boolean> {
    const respuesta = m.texto ? await this.respuestaDePago(m.businessId, m.waId, m.texto) : null;
    if (!respuesta) return false;
    await canal.texto(m, respuesta);
    return true;
  }

  /** Lo que se contesta, o null si no habla de pagar el plan. `tiendaId`: la tienda que el dueño está manejando, si se sabe. */
  private async respuestaDePago(empresaId: string, waId: string, texto: string, tiendaId?: string): Promise<string | null> {
    const noPaga = esNoQuierePagar(texto);
    if (!noPaga && !esPedidoDePago(texto)) return null;
    const creada = await this.prisma.altaWhatsapp.findFirst({
      where: { businessId: empresaId, waId, estado: 'CREADA', tiendaId: { not: null } },
      orderBy: { creadaAt: 'desc' },
    });
    // Puede manejar varias tiendas: los botones hablan de la que creó por WhatsApp; lo escrito, de la que está manejando.
    const ids = (esBotonDePago(texto) ? [creada?.tiendaId, tiendaId] : [tiendaId, creada?.tiendaId]).filter((x): x is string => !!x);
    const opciones = [];
    for (const id of new Set(ids)) {
      const p = await this.suscripciones.comoPagar(id);
      if (p) opciones.push(p);
    }
    const elegida = opciones.find((p) => p.esPrueba) ?? opciones[0];
    if (!elegida) return null;
    if (elegida.alDia) return T.planYaActivo(elegida.nombre, elegida.link);
    if (!elegida.esPrueba) return noPaga ? null : T.linkDePagoDelPlan(elegida.nombre, elegida.link);
    return noPaga ? T.noPaga(elegida.nombre, elegida.hasta, elegida.pausada) : T.linkDePago(elegida.nombre, elegida.link);
  }

  // ── El día que termina la prueba ──────────────────────────────────────────

  /** Las altas cuya prueba venció en los últimos días y todavía no recibieron el aviso de ESE vencimiento. */
  async pruebasPorAvisar(empresaId: string, ahora: Date): Promise<{ alta: AltaWhatsapp; tiendaId: string; vence: Date }[]> {
    const vencidas = await this.suscripciones.pruebasVencidas(new Date(ahora.getTime() - AVISAR_VENCIDA_HASTA_MS), ahora);
    if (vencidas.length === 0) return [];
    const altas = await this.prisma.altaWhatsapp.findMany({
      where: { businessId: empresaId, estado: 'CREADA', tiendaId: { in: vencidas.map((v) => v.businessId) } },
    });
    return vencidas.flatMap((v) => {
      const alta = altas.find((a) => a.tiendaId === v.businessId);
      if (!alta) return [];
      const aviso = ((alta.datos ?? {}) as Datos).avisoVencida;
      const ya = aviso?.vence === v.vence.toISOString() && (aviso.enviado || aviso.intentos >= MAX_INTENTOS_DE_AVISO);
      return ya ? [] : [{ alta, tiendaId: v.businessId, vence: v.vence }];
    });
  }

  /**
   * Toma el aviso ANTES de mandarlo: si dos corridas del cron llegan juntas, la segunda no encuentra la fila como la
   * leyó y no manda nada. Si después el envío falla, `soltarAviso` deja reintentarlo (hasta MAX_INTENTOS_DE_AVISO).
   */
  async tomarAviso(alta: AltaWhatsapp, vence: Date): Promise<boolean> {
    const datos = (alta.datos ?? {}) as Datos;
    const antes = datos.avisoVencida?.vence === vence.toISOString() ? datos.avisoVencida.intentos : 0;
    const avisoVencida = { vence: vence.toISOString(), enviado: true, intentos: antes + 1 };
    const r = await this.prisma.altaWhatsapp.updateMany({
      where: { id: alta.id, businessId: alta.businessId, updatedAt: alta.updatedAt },
      data: { datos: { ...datos, avisoVencida } as unknown as Prisma.InputJsonValue },
    });
    if (r.count === 0) return false;
    alta.datos = { ...datos, avisoVencida } as unknown as Prisma.JsonValue;
    return true;
  }

  async soltarAviso(alta: AltaWhatsapp): Promise<void> {
    const datos = (alta.datos ?? {}) as Datos;
    if (datos.avisoVencida) await this.guardar(alta, { datos: { ...datos, avisoVencida: { ...datos.avisoVencida, enviado: false } } });
  }

  /** "Mandame el link del panel": solo a quien creó una tienda con ESTE número. */
  private async reenviarAcceso(m: MensajeEntrante, canal: CanalDeAlta): Promise<boolean> {
    const creada = await this.tiendaDelNumero(m);
    if (!creada?.tiendaId) return false;
    const duenio = await this.prisma.member.findFirst({
      where: { businessId: creada.tiendaId, role: { name: 'owner' }, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!duenio) return false;
    const { email, code } = await this.auth.crearAccesoPorWhatsapp(duenio.id, creada.tiendaId, HORAS_ACCESO);
    await canal.texto(m, T.accesoNuevo(this.linkDeAcceso(email, code), HORAS_ACCESO));
    return true;
  }

  // ── Turismo: lo que ya se sabe de este número ─────────────────────────────

  /**
   * Lo que dejó la última alta de este número (en curso, cancelada o creada): `es`, ya quedó como turismo; `descartado`,
   * dijo que no lo es o ya creó una tienda; `creada`, ya tiene su negocio hecho. Con eso el bot de ventas sabe si seguir
   * hablándole de su página de turismo, no se la vuelve a ofrecer a quien dijo que no y no insiste con armarla a quien
   * ya la tiene.
   */
  async turismoDe(m: Pick<MensajeEntrante, 'businessId' | 'waId'>): Promise<{ es: boolean; descartado: boolean; creada: boolean }> {
    const ultima = await this.prisma.altaWhatsapp.findFirst({
      where: { businessId: m.businessId, waId: m.waId },
      orderBy: { createdAt: 'desc' },
      select: { estado: true, datos: true },
    });
    const d = ((ultima?.datos ?? {}) as Datos);
    const es = esDeTurismo(d);
    const creada = ultima?.estado === 'CREADA' && !!(await this.creadaQueSigue(m));
    return { es, descartado: !es && (d.noEsTurismo === true || creada), creada };
  }

  /**
   * Un alta que arrancó como tienda y resulta ser de turismo o traslados (CanalDeAlta.esTurismo). Antes de elegir el rubro
   * pasa directo; después, vuelve a la confirmación del rubro ('confirmar'), por si vende productos. A quien ya dijo que no
   * es de turismo no se le vuelve a proponer.
   */
  private async pasarATurismo(m: MensajeEntrante, canal: CanalDeAlta, alta: AltaWhatsapp): Promise<'confirmar' | null> {
    const datos = (alta.datos ?? {}) as Datos;
    if (!canal.esTurismo || esDeTurismo(datos) || datos.noEsTurismo || proponeTurismo(datos) || alta.paso === 'lista') return null;
    if (!(await canal.esTurismo(m))) return null;
    if (['condiciones', 'nombre', 'link', 'link_propio'].includes(alta.paso)) {
      await this.guardar(alta, { datos: this.comoTurismo(datos) });
      return null;
    }
    await this.guardar(alta, { paso: 'rubro_confirma', datos: { ...datos, rubrosPropuestos: [RUBRO_TURISMO], fallos: 0 } });
    return 'confirmar';
  }

  // ── IA para el rubro ──────────────────────────────────────────────────────

  private async rubrosDe(texto: string): Promise<string[]> {
    let respuesta = '';
    try {
      const corte = AbortSignal.timeout(ESPERA_IA_MS);
      for await (const ev of this.llm.streamChat({
        messages: [
          { role: 'system', content: promptDeRubros() },
          { role: 'user', content: texto.slice(0, 300) },
        ],
        signal: corte,
      })) {
        if (ev.type === 'text') respuesta += ev.chunk;
      }
    } catch (e) {
      this.logger.warn(`La IA no clasificó el rubro: ${describeError(e)}`);
    }
    const deIa = rubrosDeRespuesta(respuesta).filter((k) => k !== RUBRO_OTRO);
    return deIa.length ? deIa : rubrosPorPalabras(texto);
  }

  // ── Recordatorio a quien dejó a mitad de camino ───────────────────────────

  /**
   * En qué quedó el alta de este número, para retomar la charla (WhatsappVentasService.retomarCharlas): `a_medias`, ya
   * contestó algo; `sin_empezar`, vio la presentación y no tocó "Empezar"; `no_molestar`, ya tiene su negocio o ya se le
   * recordó; `null`, no hay ninguna en curso.
   */
  async comoQuedo(m: Pick<MensajeEntrante, 'businessId' | 'waId'>): Promise<{ estado: 'a_medias' | 'sin_empezar' | 'no_molestar' | null; alta: AltaWhatsapp | null }> {
    const creada = await this.creadaQueSigue(m);
    if (creada) return { estado: 'no_molestar', alta: null };
    const alta = await this.enCurso(m);
    if (!alta) return { estado: null, alta: null };
    if (((alta.datos ?? {}) as Datos).recordada) return { estado: 'no_molestar', alta: null };
    return { estado: alta.paso === 'condiciones' ? 'sin_empezar' : 'a_medias', alta };
  }

  /** "¿Seguimos?" y la pregunta del paso donde quedó. Si en la charla se ve que es de traslados, le habla de su página. */
  async recordar(alta: AltaWhatsapp, m: MensajeEntrante, canal: CanalDeAlta): Promise<void> {
    const confirmar = (await this.pasarATurismo(m, canal, alta)) === 'confirmar';
    const datos: Datos = { ...((alta.datos ?? {}) as Datos), recordada: true };
    // Antes de mandar: si el envío falla, no se reintenta.
    await this.guardar(alta, { datos });
    await canal.texto(m, confirmar || esDeTurismo(datos) ? T.RECORDATORIO_TURISMO : T.RECORDATORIO);
    await this.preguntar(m, canal, alta.paso as Paso, datos);
  }

  // ── Base ──────────────────────────────────────────────────────────────────

  /** El alta en curso de este número, o null. Si quedó abandonada (más de 7 días sin novedades), la cierra. */
  private async enCurso(m: Pick<MensajeEntrante, 'businessId' | 'waId'>): Promise<AltaWhatsapp | null> {
    const alta = await this.prisma.altaWhatsapp.findFirst({
      where: { businessId: m.businessId, waId: m.waId, estado: 'EN_CURSO' },
      orderBy: { createdAt: 'desc' },
    });
    if (!alta) return null;
    if (Date.now() - alta.updatedAt.getTime() > ABANDONO_MS) {
      await this.cerrar(alta, 'ABANDONADA');
      return null;
    }
    return alta;
  }

  private async guardar(alta: AltaWhatsapp, data: { paso?: Paso; datos?: Datos; estado?: AltaWhatsapp['estado']; terminosAceptadosAt?: Date; terminosVersion?: string; tiendaId?: string; creadaAt?: Date }) {
    const { datos, ...resto } = data;
    await this.prisma.altaWhatsapp.updateMany({
      where: { id: alta.id, businessId: alta.businessId },
      data: { ...resto, ...(datos ? { datos: datos as Prisma.InputJsonValue } : {}) },
    });
    if (datos) alta.datos = datos as Prisma.JsonValue;
    if (data.paso) alta.paso = data.paso;
  }

  private cerrar(alta: AltaWhatsapp, estado: 'CANCELADA' | 'ABANDONADA') {
    return this.guardar(alta, { estado });
  }

  /** Un texto con "escribiendo…" antes, como el resto del bot. */
  private async decir(m: MensajeEntrante, canal: CanalDeAlta, texto: string): Promise<void> {
    await canal.escribiendo(m);
    await canal.texto(m, texto);
  }

  private async enviarVarios(m: MensajeEntrante, canal: CanalDeAlta, textos: string[]): Promise<void> {
    for (const t of textos) await this.decir(m, canal, t);
  }

  private async precios(): Promise<T.PreciosDeAlta> {
    const o = await this.suscripciones.ofertaPublica();
    return {
      base: o.list.base,
      avanzado: o.list.avanzado,
      campania: o.campaign ? { base: o.campaign.priceBase, avanzado: o.campaign.priceAdvanced, meses: o.campaign.months } : null,
    };
  }

  // ── Super panel ───────────────────────────────────────────────────────────

  /** Lo que muestra Superadmin → Marketing → WhatsApp: cuántas se empezaron y crearon, y las últimas tiendas. */
  async resumen(businessId: string) {
    const desde = new Date(Date.now() - 30 * DIA_MS);
    const [porEstado, ultimas] = await Promise.all([
      this.prisma.altaWhatsapp.groupBy({ by: ['estado'], where: { businessId, createdAt: { gte: desde } }, _count: { _all: true } }),
      this.prisma.altaWhatsapp.findMany({
        where: { businessId, estado: 'CREADA' },
        orderBy: { creadaAt: 'desc' },
        take: 20,
        select: { datos: true, creadaAt: true, tiendaId: true, waId: true },
      }),
    ]);
    const cuenta = (e: AltaWhatsapp['estado']) => porEstado.find((x) => x.estado === e)?._count._all ?? 0;
    const tiendas = ultimas.map((a) => a.tiendaId).filter((x): x is string => !!x);
    const subs = tiendas.length
      ? await this.prisma.subscription.findMany({
          where: { businessId: { in: tiendas } },
          select: { businessId: true, origin: true, status: true, currentPeriodEnd: true },
        })
      : [];
    return {
      dias: this.dias,
      ultimos30Dias: {
        empezadas: porEstado.reduce((n, x) => n + x._count._all, 0),
        creadas: cuenta('CREADA'),
        canceladas: cuenta('CANCELADA') + cuenta('ABANDONADA'),
        enCurso: cuenta('EN_CURSO'),
      },
      tiendas: ultimas.map((a) => {
        const d = a.datos as Datos;
        const sub = subs.find((s) => s.businessId === a.tiendaId);
        return {
          nombre: d.nombre ?? '',
          url: d.subdominio ? this.urlDeTienda(d.subdominio) : null,
          telefono: a.waId,
          creadaAt: a.creadaAt,
          // Pagó = ya no es cortesía. Si no, cuándo vence la prueba.
          pago: sub?.origin === 'PAID',
          venceAt: sub?.origin === 'COMP' ? sub.currentPeriodEnd : null,
          estado: sub?.status ?? null,
        };
      }),
    };
  }
}
