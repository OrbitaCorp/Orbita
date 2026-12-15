import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Part } from '@google/genai';
import sharp from 'sharp';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { WhatsappDuenoProductosService } from './whatsapp-dueno-productos';
import { createGeminiClient, DEFAULT_MODEL, THINKING_MINIMO } from '../orbi/llm/gemini-client';
import type { LlmUsage } from '../orbi/llm/llm-adapter.interface';
import { ENTRADA_IMAGEN } from '../common/utils/subida-imagen';
import { describeError } from '../common/utils/describe-error.util';
import { normal, type BorradorProducto } from './whatsapp-dueno-borrador';

/**
 * Carga masiva visual de destinos/traslados por WhatsApp para el rubro Turismo.
 * Cuando la dueña manda 2 a 10 fotos juntas de sus destinos sin armar uno solo,
 * Gemini Vision analiza todas las fotos en una llamada, agrupa las que son del
 * mismo lugar, propone nombre, zona/categoría y descripción sobria, y deja todo
 * listo para publicar en un toque ("Todos a consultar") o poniéndoles tarifa.
 */

export const MAX_FOTOS_LOTE_TURISMO = 10;
const EN_PARALELO = 3;
const TIMEOUT_VISION_MS = 45_000;
const MAX_PRECIO = 1_000_000_000;

export const ID_LOTE_CONSULTAR = 'tur-lote-consultar';
export const ID_LOTE_PRECIOS = 'tur-lote-precios';
export const ID_LOTE_CORREGIR = 'tur-lote-corregir';
export const ID_LOTE_PUBLICAR = 'tur-lote-publicar';
export const ID_LOTE_CANCELAR = 'tur-lote-cancelar';

export interface DestinoDetectadoLote {
  nombre: string;
  categoria: string;
  descripcion: string;
  precio: number | null;
  fotos: string[];
  incierto?: boolean;
}

export interface LoteTurismoPendiente {
  loteTurismo: true;
  fase: 'ELIGIENDO_TARIFA' | 'ESPERANDO_PRECIOS' | 'CORRIGIENDO';
  destinos: DestinoDetectadoLote[];
  creadaAt: string;
}

export const esLoteTurismoPendiente = (x: unknown): x is LoteTurismoPendiente =>
  !!x &&
  typeof x === 'object' &&
  (x as { loteTurismo?: unknown }).loteTurismo === true &&
  Array.isArray((x as { destinos?: unknown }).destinos);

const INTENCION_LOTE_RE =
  /\b(estos\s+destinos|varios\s+destinos|todos\s+estos|las\s+fotos|mis\s+destinos|cargar\s+estos|subir\s+estos|todos\s+a\s+consultar|cargar\s+todos|subir\s+todos|lote|por\s+separado)\b/i;

const INTENCION_CONSULTAR_RE = /\b(todos?\s+a\s+consultar|a\s+consultar|sin\s+precio)\b/i;

/**
 * Decide cuándo 2+ fotos en Turismo disparan el detector visual por lote en lugar
 * de juntarlas en un único destino: si vienen sin texto o con intención explícita
 * de lote ("cargame estos destinos", "todos a consultar"). Si manda 3 fotos con
 * "Cataratas lado argentino", van las 3 al mismo destino.
 */
export function esLoteVisualDeDestinos(cantidadFotos: number, textoJunto: string): boolean {
  if (cantidadFotos < 2) return false;
  const t = textoJunto.trim();
  if (!t) return true;
  return INTENCION_LOTE_RE.test(t);
}

export const esCancelacionDeLote = (t: string): boolean =>
  /^\s*(cancelar|cancel[aá]|descartar|descart[aá]|no,?\s*dej[aá]|salir|nada)\s*[.!]*\s*$/i.test(t);

export const esTodosAConsultarTexto = (t: string): boolean =>
  /^\s*(todos?\s+(van\s+)?a\s+consultar|a\s+consultar(\s+todos?)?|sin\s+precio(\s+todos?)?|consultar(\s+todos?)?|publicar\s+todos?\s+a\s+consultar)\s*[.!]*\s*$/i.test(t);

export function parsearPrecioTexto(crudo: string): number | null {
  const s = crudo.trim().toLowerCase();
  if (!s) return null;
  if (/\b(consultar|whatsapp|sin\s+precio|privado)\b/.test(s) || /^0+$/.test(s)) return 0;

  const mil = s.match(/\$?\s*(\d+(?:[.,]\d{1,2})?)\s*(mil|k|lucas?)\b/);
  if (mil) {
    const n = Number(mil[1].replace(',', '.')) * 1000;
    return Number.isFinite(n) && n > 0 && n <= MAX_PRECIO ? Math.round(n) : null;
  }

  let limpio = s.replace(/[^\d.,]/g, '');
  if (!limpio) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(limpio)) {
    limpio = limpio.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(limpio)) {
    limpio = limpio.replace(/,/g, '');
  } else if (/^\d{1,3}\.\d{3}$/.test(limpio)) {
    limpio = limpio.replace('.', '');
  } else {
    limpio = limpio.replace(',', '.');
  }
  const n = Number(limpio);
  if (!Number.isFinite(n) || n < 0 || n > MAX_PRECIO) return null;
  return Math.round(n);
}

export function aplicarPreciosAlLote(
  destinos: DestinoDetectadoLote[],
  texto: string,
): { ok: true; destinos: DestinoDetectadoLote[]; todosAConsultar: boolean } | { ok: false; error: string } {
  if (esTodosAConsultarTexto(texto)) {
    return {
      ok: true,
      destinos: destinos.map((d) => ({ ...d, precio: 0 })),
      todosAConsultar: true,
    };
  }

  const todosMonto = texto.trim().match(/^todos?\s*(?:a\s+|$|:\s*)?(.+)$/i);
  if (todosMonto && !/\d\s*[:\-–=]/.test(texto)) {
    const pTodos = parsearPrecioTexto(todosMonto[1]);
    if (pTodos !== null) {
      return {
        ok: true,
        destinos: destinos.map((d) => ({ ...d, precio: pTodos })),
        todosAConsultar: pTodos === 0,
      };
    }
  }

  const actualizados = destinos.map((d) => ({ ...d }));
  const trozos = texto
    .split(/[\r\n;]+|,(?=\s*(?:#?\d{1,2}\b))/)
    .map((x) => x.trim())
    .filter(Boolean);

  let aplicados = 0;
  for (const trozo of trozos) {
    const m = trozo.match(/^(?:la\s+|el\s+|destino\s+|#)?(\d{1,2})\s*(?:[:\-–=)]|\s)\s*(.+)$/i);
    if (!m) continue;
    const idx = Number(m[1]) - 1;
    if (idx < 0 || idx >= actualizados.length) continue;
    const precio = parsearPrecioTexto(m[2]);
    if (precio === null) continue;
    actualizados[idx] = { ...actualizados[idx], precio };
    aplicados++;
  }

  if (aplicados === 0) {
    return {
      ok: false,
      error:
        'No entendí las tarifas. Mandamelas por número, por ejemplo:\n`1: 25000, 2: 40000`\n(los que no nombres quedan *a consultar*, o escribí *todos a consultar*).',
    };
  }

  for (let i = 0; i < actualizados.length; i++) {
    if (actualizados[i].precio === null) actualizados[i].precio = 0;
  }

  return {
    ok: true,
    destinos: actualizados,
    todosAConsultar: actualizados.every((d) => d.precio === 0),
  };
}

export function aplicarCorreccionesAlLote(
  destinos: DestinoDetectadoLote[],
  texto: string,
): { ok: true; destinos: DestinoDetectadoLote[]; cambios: number } | { ok: false; error: string } {
  const copia = destinos.map((d) => ({ ...d }));
  const aBorrar = new Set<number>();
  let cambios = 0;

  const lineas = texto
    .split(/[\r\n;]+|,(?=\s*(?:(?:la|el|foto|destino)\s+)?#?\d{1,2}\b|\s*(?:sacar|quitar|borrar|eliminar|sac[aá]|quit[aá]|borr[aá])\b)/i)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const linea of lineas) {
    const borrar = linea.match(/^(?:sacar|quitar|borrar|eliminar|sac[aá]|quit[aá]|borr[aá])\s+(?:la\s+|el\s+|foto\s+|destino\s+)?#?(\d{1,2})\b/i);
    if (borrar) {
      const idx = Number(borrar[1]) - 1;
      if (idx >= 0 && idx < copia.length) {
        aBorrar.add(idx);
        cambios++;
      }
      continue;
    }

    const editar = linea.match(/^(?:la\s+|el\s+|foto\s+|destino\s+)?#?(\d{1,2})\s*(?:[:\-–=)]|\bes\b)\s*(.+)$/i);
    if (editar) {
      const idx = Number(editar[1]) - 1;
      if (idx < 0 || idx >= copia.length) continue;
      let nuevo = editar[2].trim();
      let categoria = copia[idx].categoria;
      const catMatch = nuevo.match(/^(.+?)\s*\(([^()]{2,40})\)\s*$/);
      if (catMatch) {
        nuevo = catMatch[1].trim();
        categoria = catMatch[2].trim();
      }
      if (!nuevo) continue;
      copia[idx] = { ...copia[idx], nombre: nuevo.slice(0, 140), categoria: categoria.slice(0, 60), incierto: false };
      cambios++;
    }
  }

  if (cambios === 0) {
    return {
      ok: false,
      error:
        'No entendí el cambio. Podés escribir por ejemplo:\n`3: Represa de Itaipú (Brasil)`\n`sacar 2`',
    };
  }

  const filtrados = copia.filter((_, i) => !aBorrar.has(i));
  if (filtrados.length === 0) {
    return {
      ok: false,
      error: 'Si sacás todos no queda ningún destino para publicar. Tocá *Cancelar* si querés empezar de nuevo.',
    };
  }

  return { ok: true, destinos: filtrados, cambios };
}

function formatoPesos(n: number): string {
  return '$' + Math.round(n).toLocaleString('es-AR');
}

export function resumenDelLote(lote: LoteTurismoPendiente, extra = ''): string {
  const n = lote.destinos.length;
  const todosTienenPrecio = lote.destinos.every((d) => d.precio !== null);
  const hayInciertos = lote.destinos.some((d) => d.incierto);

  const encabezado = todosTienenPrecio
    ? `Así queda tu lista de *${n} destino${n === 1 ? '' : 's'}*:`
    : `Detecté *${n} destino${n === 1 ? '' : 's'}* en tus fotos:`;

  const renglones = lote.destinos.map((d, i) => {
    const fotos = d.fotos.length > 1 ? ` _(${d.fotos.length} fotos)_` : '';
    const tarifa =
      d.precio === null ? '' : d.precio === 0 ? ' · A consultar' : ` · ${formatoPesos(d.precio)} est.`;
    const marca = d.incierto ? ' ⚠️' : '';
    return `${i + 1}. *${d.nombre}* (${d.categoria})${fotos}${tarifa}${marca}`;
  });

  const avisoIncierto = hayInciertos
    ? '\n\n⚠️ Los marcados no los reconocí con seguridad: podés tocar *Corregir lista* para ponerles nombre.'
    : '';
  const pie = todosTienenPrecio
    ? `\n\n¿Publicamos ${n === 1 ? 'este destino' : `los ${n} destinos`} así?`
    : '\n\n¿Cómo querés mostrar las tarifas?';

  const cuerpo = `${encabezado}\n${renglones.join('\n')}${avisoIncierto}${pie}${extra ? `\n\n${extra}` : ''}`;
  return cuerpo.slice(0, 1020);
}

interface ItemVision {
  nombre?: unknown;
  categoria?: unknown;
  descripcion?: unknown;
  fotosIndices?: unknown;
  incierto?: unknown;
}

export function parsearRespuestaVision(textoJson: string, urls: string[]): DestinoDetectadoLote[] {
  const limpio = textoJson
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: { destinos?: ItemVision[] } | ItemVision[] | null = null;
  try {
    parsed = JSON.parse(limpio) as { destinos?: ItemVision[] } | ItemVision[];
  } catch {
    parsed = null;
  }

  const crudos: ItemVision[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.destinos)
      ? parsed.destinos
      : [];

  const usados = new Set<number>();
  const resultado: DestinoDetectadoLote[] = [];

  for (const item of crudos) {
    if (!item || typeof item !== 'object') continue;
    const indicesRaw = Array.isArray(item.fotosIndices) ? item.fotosIndices : [];
    const fotosItem: string[] = [];
    for (const r of indicesRaw) {
      const idx = typeof r === 'number' ? Math.trunc(r) - 1 : -1;
      if (idx >= 0 && idx < urls.length && !usados.has(idx)) {
        usados.add(idx);
        fotosItem.push(urls[idx]);
      }
    }
    if (fotosItem.length === 0) continue;

    const nombre =
      typeof item.nombre === 'string' && item.nombre.trim()
        ? item.nombre.trim().slice(0, 140)
        : `Destino foto ${usados.size}`;
    const categoria =
      typeof item.categoria === 'string' && item.categoria.trim()
        ? item.categoria.trim().slice(0, 60)
        : 'Excursiones';
    const descripcion =
      typeof item.descripcion === 'string' && item.descripcion.trim()
        ? item.descripcion.trim().slice(0, 500)
        : 'Traslado privado y a medida. Consultá disponibilidad y horarios por WhatsApp.';

    resultado.push({
      nombre,
      categoria,
      descripcion,
      precio: null,
      fotos: fotosItem,
      ...(item.incierto === true ? { incierto: true } : {}),
    });
  }

  for (let i = 0; i < urls.length; i++) {
    if (usados.has(i)) continue;
    resultado.push({
      nombre: `Destino foto ${i + 1} (sin identificar)`,
      categoria: 'Excursiones',
      descripcion: 'Traslado privado y a medida. Consultá disponibilidad y horarios por WhatsApp.',
      precio: null,
      fotos: [urls[i]],
      incierto: true,
    });
  }

  return resultado.slice(0, MAX_FOTOS_LOTE_TURISMO);
}

@Injectable()
export class WhatsappTurismoLoteService {
  private readonly logger = new Logger(WhatsappTurismoLoteService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly medios: WhatsappMediosService,
    private readonly productos: WhatsappDuenoProductosService,
    @Optional() private readonly clientOverride?: ReturnType<typeof createGeminiClient>,
  ) {}

  async analizarFotos(
    businessId: string,
    urls: string[],
    textoExtra = '',
  ): Promise<
    | { ok: true; lote: LoteTurismoPendiente; usos: LlmUsage[]; omitidas: number }
    | { ok: false; error: string; usos: LlmUsage[] }
  > {
    const tope = urls.slice(0, MAX_FOTOS_LOTE_TURISMO);
    const omitidas = Math.max(0, urls.length - tope.length);

    const [negocio, categoriasExistentes, descargadas] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: businessId },
        select: { name: true, description: true },
      }),
      this.productos.cargarCategorias(businessId),
      Promise.all(tope.map((url) => this.prepararThumb(businessId, url))),
    ]);

    const validas = descargadas.filter((x): x is { url: string; base64: string } => x !== null);
    if (validas.length === 0) {
      return {
        ok: false,
        error: 'No pude leer esas fotos para analizarlas. Probá mandarlas de nuevo.',
        usos: [],
      };
    }

    const catHint =
      categoriasExistentes.length > 0
        ? `Categorías existentes del negocio (reusalas cuando aplique): ${categoriasExistentes.map((c) => c.name).join(', ')}.`
        : 'Sugerí una zona/categoría corta por destino: Argentina, Brasil, Paraguay, Aeropuertos o Excursiones.';

    const prompt = [
      `Negocio de Turismo y Traslados: "${negocio?.name ?? 'Turismo'}".`,
      negocio?.description ? `Contexto del negocio: ${negocio.description}` : '',
      textoExtra.trim() ? `La dueña escribió junto con las fotos: "${textoExtra.trim()}"` : '',
      catHint,
      `Te paso ${validas.length} fotos numeradas del 1 al ${validas.length}.`,
      'Identificá qué lugar turístico, ciudad, cruce fronterizo, aeropuerto o atractivo se ve en cada foto.',
      '- Si dos o más fotos muestran claramente el MISMO atractivo o lugar, agrupálas en un solo destino juntando sus índices en `fotosIndices`.',
      '- Si muestran destinos distintos, devolvé un destino por cada uno.',
      '- Escribí `nombre` comercial claro en español rioplatense (ej. "Cataratas del Iguazú — Lado Argentino", "Hito Tres Fronteras", "Represa de Itaipú").',
      '- Escribí `descripcion` en 1 o 2 oraciones breves, sobrias y vendedoras sobre ese destino/traslado sin inventar precios ni horarios falsos.',
      '- Si una foto no tiene referencias claras para identificar el lugar (ej. una ruta genérica, un hotel sin cartel), marcá `incierto: true` y poné un nombre descriptivo corto como "Traslado a destino (revisar nombre)".',
      'Devolvé JSON con la forma exacta: {"destinos":[{"nombre":"...","categoria":"...","descripcion":"...","fotosIndices":[1],"incierto":false}]}.',
    ]
      .filter(Boolean)
      .join('\n');

    const parts: Part[] = [{ text: prompt }];
    validas.forEach((v, i) => {
      parts.push({ text: `Foto ${i + 1}:` });
      parts.push({ inlineData: { mimeType: 'image/jpeg', data: v.base64 } });
    });

    const client = this.clientOverride ?? createGeminiClient(this.config);
    const model = this.config.get<string>('ORBI_MODEL') ?? DEFAULT_MODEL;

    try {
      const response = await client.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: {
          temperature: 0.2,
          maxOutputTokens: 4096,
          thinkingConfig: { thinkingLevel: THINKING_MINIMO },
          responseMimeType: 'application/json',
          abortSignal: AbortSignal.timeout(TIMEOUT_VISION_MS),
        },
      });

      const usoMeta = response.usageMetadata;
      const usos: LlmUsage[] = usoMeta
        ? [
            {
              provider: 'gemini',
              model,
              promptTokens: usoMeta.promptTokenCount ?? 0,
              completionTokens: (usoMeta.candidatesTokenCount ?? 0) + (usoMeta.thoughtsTokenCount ?? 0),
              ...(usoMeta.cachedContentTokenCount ? { cachedTokens: usoMeta.cachedContentTokenCount } : {}),
            },
          ]
        : [];

      const destinos = parsearRespuestaVision(response.text ?? '', validas.map((v) => v.url));
      const quiereConsultar = INTENCION_CONSULTAR_RE.test(textoExtra);
      const conPrecioInicial = quiereConsultar ? destinos.map((d) => ({ ...d, precio: 0 })) : destinos;

      return {
        ok: true,
        lote: {
          loteTurismo: true,
          fase: 'ELIGIENDO_TARIFA',
          destinos: conPrecioInicial,
          creadaAt: new Date().toISOString(),
        },
        usos,
        omitidas,
      };
    } catch (e) {
      this.logger.warn(`Falló el análisis visual de lote Turismo (${businessId}): ${describeError(e)}`);
      return {
        ok: false,
        error: 'No pude analizar esas fotos ahora. Probá mandarlas de nuevo en un momento o cargá un destino con su nombre.',
        usos: [],
      };
    }
  }

  async publicarLote(
    businessId: string,
    lote: LoteTurismoPendiente,
    forzarAConsultar: boolean,
  ): Promise<{ creados: { nombre: string; precio: number; fotos: number }[]; fallidos: { nombre: string; error: string }[] }> {
    const categoriasMap = new Map<string, { id: string; nombre: string }>();
    for (const c of await this.productos.cargarCategorias(businessId)) {
      categoriasMap.set(normal(c.name), { id: c.id, nombre: c.name });
    }

    const resolverCategoria = async (nombreCat: string): Promise<{ id: string; nombre: string } | null> => {
      const clave = normal(nombreCat || 'Excursiones');
      const ya = categoriasMap.get(clave);
      if (ya) return ya;
      try {
        const creada = await this.productos.crearCategoria(businessId, nombreCat.trim() || 'Excursiones');
        const entrada = { id: creada.id, nombre: creada.name };
        categoriasMap.set(clave, entrada);
        return entrada;
      } catch (e) {
        this.logger.warn(`No se pudo crear categoría "${nombreCat}" (${businessId}): ${describeError(e)}`);
        return categoriasMap.values().next().value ?? null;
      }
    };

    // Resolvemos categorías antes del paralelo para no intentar crear dos veces la misma zona.
    const catPorDestino: ({ id: string; nombre: string } | null)[] = [];
    for (const d of lote.destinos) {
      catPorDestino.push(await resolverCategoria(d.categoria));
    }

    const creados: { nombre: string; precio: number; fotos: number }[] = [];
    const fallidos: { nombre: string; error: string }[] = [];

    for (let i = 0; i < lote.destinos.length; i += EN_PARALELO) {
      const bloque = lote.destinos.slice(i, i + EN_PARALELO);
      const resultados = await Promise.all(
        bloque.map(async (d, j) => {
          const cat = catPorDestino[i + j];
          if (!cat) return { ok: false as const, nombre: d.nombre, error: 'No se pudo asignar categoría' };
          const precio = forzarAConsultar ? 0 : (d.precio ?? 0);
          const borrador: BorradorProducto = {
            nombre: d.nombre,
            descripcion: d.descripcion,
            precio,
            categoria: cat,
            porPedido: true,
            fotos: d.fotos.map((url) => ({ url })),
            fase: 'CONFIRMANDO',
            actualizadoEn: new Date().toISOString(),
          };
          const r = await this.productos.crear(businessId, borrador, true);
          return r.ok
            ? { ok: true as const, nombre: d.nombre, precio, fotos: r.fotosSubidas }
            : { ok: false as const, nombre: d.nombre, error: r.error };
        }),
      );
      for (const res of resultados) {
        if (res.ok) creados.push({ nombre: res.nombre, precio: res.precio, fotos: res.fotos });
        else fallidos.push({ nombre: res.nombre, error: res.error });
      }
    }

    return { creados, fallidos };
  }

  private async prepararThumb(businessId: string, url: string): Promise<{ url: string; base64: string } | null> {
    try {
      const raw = await this.medios.leerFotoPropia(businessId, url);
      if (!raw) return null;
      const jpg = await sharp(raw, ENTRADA_IMAGEN)
        .rotate()
        .resize(768, 768, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 72, mozjpeg: true })
        .toBuffer();
      return { url, base64: jpg.toString('base64') };
    } catch (e) {
      this.logger.warn(`No se pudo preparar thumbnail (${businessId}): ${describeError(e)}`);
      return null;
    }
  }
}
