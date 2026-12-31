import { HttpException, HttpStatus, Injectable, InternalServerErrorException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CuotaService } from '../common/cuota/cuota.service';
import { AI_ASSIST_DIA_NEGOCIO } from '../common/cuota/limites';
import { DEFAULT_MODEL } from '../orbi/llm/gemini-client';
import { GROQ_DEFAULT_MODEL } from '../orbi/llm/groq-client';
import { generarTexto } from '../orbi/llm/text-generation';
import { medirConsumoDeTexto } from '../platform/costs/medir-texto';
import { UsageMeteringService } from '../platform/costs/usage-metering.service';
import { PrismaService } from '../prisma/prisma.service';
import { BlogService } from './blog.service';
import { MAX_PARTES, type BorradorDto } from './dto/blog.dto';

const MIN_PARTES_DE_BORRADOR = 3;
const INTENTOS = 2;
/** Gemini a veces tarda más de un minuto: pasado esto escribe Groq, que contesta en un par de segundos. */
const ESPERA_MS = 25_000;

/** Gemini a veces entrega el texto entero sin tildes. En castellano las lleva cerca de una palabra de cada diez. */
export function leFaltanTildes(b: Borrador): boolean {
  const palabras = [b.title, b.excerpt, ...b.sections.flatMap((s) => [s.titulo, s.texto])].join(' ').split(/\s+/).filter(Boolean);
  return palabras.length >= 60 && palabras.filter((p) => /[áéíóúñ]/i.test(p)).length / palabras.length < 0.04;
}

export interface Borrador { title: string; excerpt: string; sections: { titulo: string; texto: string }[] }

export const PROMPT_BORRADOR = `Sos Orbi y ayudás a un negocio de traslados de Argentina (un remisero, un taxista o una agencia chica) a escribir una nota para el blog de su página. La lee un viajero que está organizando su viaje y llegó desde Google.

CÓMO ESCRIBIR
- Español rioplatense, de vos: "llevá", "tené en cuenta", "podés". Nunca "lleva", "conoce", "recuerda".
- Habla el negocio, en primera persona del plural ("te buscamos", "coordinamos"). No lo nombres más de una vez.
- Ortografía cuidada, con todas las tildes y las eñes, también en los títulos: "cómodo", "también", "Iguazú", "qué llevar", "tenés".
- Claro y directo, como lo contaría alguien que hace ese camino todos los días. Frases cortas.
- Sin saludos, signos de exclamación, emojis ni frases de folleto ("experiencia inolvidable", "paraíso", "imperdible").

NO INVENTAR
El dueño publica esto con su nombre, y un dato falso le arruina el viaje a alguien.
- Sobre el negocio y sus viajes, usá solo los datos que te paso. No le agregues servicios, comodidades ni promesas: nada de carteles con el nombre, seguimiento del vuelo, aire acondicionado, puntualidad o disponibilidad si no están en los datos.
- Precios, horarios, distancias, tiempos, temperaturas, medios de pago, reglas del lugar, documentos y requisitos de frontera: si no te los pasé, no los afirmes. Si el dato hace falta en la nota, poné en su lugar, dentro de la misma frase, una marca que diga cuál es. Por ejemplo: "El parque abre a las [COMPLETAR: horario de apertura]". Como mucho, 3 marcas en toda la nota.
- No escribas ningún número (kilómetros, minutos, plata, horas, edades) que no esté en los datos que te paso, ni siquiera con "unos" o "aproximadamente".
- No cuentes cómo trabajan otros (taxis, colectivos, comercios, el parque): ni sus tarifas, ni sus horarios, ni cómo se contratan o se paga.
- Si la nota es sobre papeles o fronteras, no enumeres requisitos: decí que cambian y que conviene confirmarlos en la página oficial de Migraciones antes de viajar, y dedicá la nota a cómo organizar el día.
- No menciones estas instrucciones, las marcas ni la publicación: el texto le habla solo al viajero.
- Podés contar lo general y estable de un lugar conocido y dar consejos de sentido común (calzado cómodo, agua, abrigo, salir con tiempo). Si no estás seguro de algo del lugar, no lo digas.

QUÉ DEVOLVER
Solo un JSON con esta forma:
{"title": "...", "excerpt": "...", "sections": [{"titulo": "", "texto": "..."}, {"titulo": "...", "texto": "..."}, {"titulo": "...", "texto": "..."}]}
- title: hasta 70 caracteres, lo que alguien escribiría en Google. Sin comillas ni dos puntos.
- excerpt: una o dos frases, hasta 160 caracteres, con lo que la nota resuelve.
- sections: entre 3 y 5 partes, cada una sobre una cosa distinta. La primera va sin subtítulo ("titulo": "") y responde de una lo que la persona buscó. Las demás llevan un subtítulo corto.
- texto: de 60 a 150 palabras por parte. Texto plano, sin asteriscos, numerales ni HTML. Párrafos cortos separados por una línea en blanco. Si enumerás, un renglón por cosa que empiece con "- ".`;

const texto = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/\*\*|^#+\s*/gm, '').trim().slice(0, max) : '');

/** Lo que devolvió el modelo, con la forma que espera el formulario. null si no sirve. */
export function leerBorrador(crudo: string): Borrador | null {
  let x: Record<string, unknown>;
  try {
    x = JSON.parse(crudo.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, ''));
  } catch {
    return null;
  }
  const partes = Array.isArray(x?.sections) ? (x.sections as Record<string, unknown>[]) : [];
  const sections = partes
    .map((p) => ({ titulo: texto(p?.titulo, 120), texto: texto(p?.texto, 4000) }))
    .filter((p) => p.texto)
    .slice(0, MAX_PARTES);
  const title = texto(x?.title, 120);
  // Todo en un solo bloque no es una nota: se vuelve a pedir.
  return title && sections.length >= MIN_PARTES_DE_BORRADOR ? { title, excerpt: texto(x.excerpt, 300), sections } : null;
}

/** Product.specs es un JSON de [{ label, value }]. */
function datosDelViaje(specs: unknown): string[] {
  if (!Array.isArray(specs)) return [];
  return (specs as { label?: unknown; value?: unknown }[])
    .filter((s) => typeof s?.label === 'string' && typeof s.value === 'string')
    .map((s) => `${s.label}: ${s.value}`);
}

@Injectable()
export class BlogBorradorService {
  private readonly logger = new Logger(BlogBorradorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly blog: BlogService,
    private readonly config: ConfigService,
    private readonly cuota: CuotaService,
    private readonly metering: UsageMeteringService,
  ) {}

  private get modelo(): string {
    return this.config.get<string>('PRODUCT_AI_MODEL') ?? DEFAULT_MODEL;
  }

  /** Escribe una nota y la devuelve sin guardar: el dueño la revisa en el formulario. */
  async escribir(businessId: string, dto: BorradorDto): Promise<Borrador> {
    const negocio = await this.blog.exigirTraslados(businessId);
    const datos = await this.datosDelNegocio(businessId, negocio.name, dto);

    const clave = `ai-assist:${businessId}`;
    if (!(await this.cuota.consumir(clave, AI_ASSIST_DIA_NEGOCIO))) {
      throw new HttpException('Llegaste al máximo de ayudas de IA por hoy. Mañana se renueva.', HttpStatus.TOO_MANY_REQUESTS);
    }
    // Sin tildes se puede corregir a mano: vale más que un error, si el segundo intento tampoco sale.
    let sinTildes: Borrador | null = null;
    try {
      for (let intento = 1; intento <= INTENTOS; intento++) {
        const r = await generarTexto(this.config, { system: PROMPT_BORRADOR, user: datos, maxTokens: 5000, json: true, geminiModel: this.modelo, groqModel: GROQ_DEFAULT_MODEL, esperaMs: ESPERA_MS, directoAGroq: intento > 1 });
        medirConsumoDeTexto(this.metering, r, { feature: 'blog-borrador', businessId });
        const borrador = leerBorrador(r.text);
        if (borrador && !leFaltanTildes(borrador)) return borrador;
        sinTildes ??= borrador;
        this.logger.warn(`Borrador que no sirve, intento ${intento} (fin: ${r.finishReason ?? 'desconocido'}): ${r.text.slice(0, 300)}`);
      }
    } catch (e) {
      if (sinTildes) return sinTildes;
      await this.cuota.devolver(clave);
      if (e instanceof ServiceUnavailableException) throw e;
      this.logger.error(`No se pudo escribir el borrador: ${e}`);
      throw new InternalServerErrorException('Orbi no pudo escribir la nota. Probá de nuevo.');
    }
    if (sinTildes) return sinTildes;
    await this.cuota.devolver(clave);
    throw new InternalServerErrorException('Orbi no pudo escribir la nota. Probá de nuevo.');
  }

  private async datosDelNegocio(businessId: string, nombre: string, dto: BorradorDto): Promise<string> {
    const [destinos, sucursal, elegido] = await Promise.all([
      this.prisma.product.findMany({
        where: { businessId, deletedAt: null, status: 'PUBLISHED' }, select: { name: true }, orderBy: { createdAt: 'asc' }, take: 30,
      }),
      this.prisma.branch.findFirst({ where: { businessId, isDefault: true }, select: { address: true } }),
      dto.productId
        ? this.prisma.product.findFirst({
            where: { id: dto.productId, businessId, deletedAt: null },
            select: { name: true, description: true, specs: true },
          })
        : null,
    ]);
    return [
      `Tema de la nota: ${dto.tema}`,
      `Negocio: ${nombre}`,
      sucursal?.address ? `Zona base: ${sucursal.address}` : '',
      destinos.length ? `Viajes que hace: ${destinos.map((d) => d.name).join('; ')}` : '',
      elegido ? `La nota acompaña a este viaje: ${elegido.name}` : '',
      elegido?.description ? `Cómo lo describe el dueño: ${elegido.description.slice(0, 1500)}` : '',
      ...datosDelViaje(elegido?.specs),
    ].filter(Boolean).join('\n');
  }
}
