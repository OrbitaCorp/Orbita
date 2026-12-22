// Revisión genérica de los JSON que guarda el sitio (la config de orbita.site y
// las temáticas de las plantillas y las programaciones).
//
// La API NO conoce los campos: el esquema es de la web
// (apps/web/src/lib/sitio/normalizar.ts), que sanea de nuevo todo lo que lee
// antes de dibujarlo. Acá se garantiza lo que tiene que valer para CUALQUIER
// documento, lo escriba quien lo escriba: que sea JSON simple (texto, números,
// sí/no, listas y objetos), que no traiga claves raras, y que no sea enorme ni
// tenga una profundidad absurda. Con eso, sumar un campo editable al sitio no
// pide desplegar la API, y aun así nadie puede guardar un documento que tumbe
// la base o la respuesta pública.
//
// Sin dependencias de Nest a propósito: el service traduce DocumentoInvalido a
// un 400, y los tests corren sin levantar nada.

export interface LimitesDocumento {
  /** Tamaño máximo del JSON serializado. */
  maxBytes: number;
  /** Niveles de objetos y listas anidados (la raíz es el nivel 1). */
  maxProfundidad: number;
  /** Largo máximo de un texto. */
  maxTexto: number;
  /** Elementos máximos de una lista. */
  maxLista: number;
  /** Claves máximas de un objeto. */
  maxClaves: number;
}

// La config entera (contenido + temática) hoy pesa menos de 6 KB con todo
// editado. 48 KB deja margen para crecer sin dejar pasar algo desproporcionado.
export const LIMITES_CONFIG: LimitesDocumento = { maxBytes: 48_000, maxProfundidad: 7, maxTexto: 2_000, maxLista: 60, maxClaves: 60 };
export const LIMITES_TEMATICA: LimitesDocumento = { ...LIMITES_CONFIG, maxBytes: 12_000, maxProfundidad: 5 };

export class DocumentoInvalido extends Error {
  constructor(
    public readonly motivo: string,
    public readonly ruta: string,
  ) {
    super(ruta ? `${motivo} (en «${ruta}»)` : motivo);
    this.name = 'DocumentoInvalido';
  }
}

// Letras, números, guion y guion bajo, empezando por una letra. Deja afuera
// `__proto__` por la forma; `constructor` y `prototype` cumplen la forma y se
// rechazan por nombre.
const CLAVE_VALIDA = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const CLAVES_PROHIBIDAS = new Set(['constructor', 'prototype']);

type Json = string | number | boolean | null | Json[] | { [clave: string]: Json };

function esObjetoSimple(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

// Saca los caracteres de control (menos el salto de línea y la tabulación): no
// tienen sentido en un texto del sitio y son la forma clásica de romper un log
// o un parser. Con códigos y no con una expresión regular con escapes, que es
// fácil de escribir mal.
function sinControl(texto: string): string {
  let salida = '';
  for (const letra of texto) {
    const codigo = letra.codePointAt(0) ?? 0;
    const esControl = (codigo < 32 && codigo !== 10 && codigo !== 9) || codigo === 127;
    if (!esControl) salida += letra;
  }
  return salida;
}

function copiar(valor: unknown, limites: LimitesDocumento, ruta: string, nivel: number): Json {
  if (valor === null) return null;
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) throw new DocumentoInvalido('Hay un número que no es válido', ruta);
    return valor;
  }
  if (typeof valor === 'string') {
    const limpio = sinControl(valor);
    if (limpio.length > limites.maxTexto) {
      throw new DocumentoInvalido(`Hay un texto demasiado largo: el máximo es ${limites.maxTexto} caracteres`, ruta);
    }
    return limpio;
  }
  if (Array.isArray(valor)) {
    if (nivel > limites.maxProfundidad) throw new DocumentoInvalido('El contenido tiene demasiados niveles', ruta);
    if (valor.length > limites.maxLista) {
      throw new DocumentoInvalido(`Hay una lista demasiado larga: el máximo es ${limites.maxLista} elementos`, ruta);
    }
    return valor.map((v, i) => copiar(v, limites, `${ruta}[${i}]`, nivel + 1));
  }
  if (esObjetoSimple(valor)) {
    if (nivel > limites.maxProfundidad) throw new DocumentoInvalido('El contenido tiene demasiados niveles', ruta);
    const claves = Object.keys(valor);
    if (claves.length > limites.maxClaves) {
      throw new DocumentoInvalido(`Hay un bloque con demasiados campos: el máximo es ${limites.maxClaves}`, ruta);
    }
    const salida: { [clave: string]: Json } = {};
    for (const clave of claves) {
      if (!CLAVE_VALIDA.test(clave) || CLAVES_PROHIBIDAS.has(clave)) {
        throw new DocumentoInvalido('Hay un campo con un nombre que no se admite', ruta ? `${ruta}.${clave}` : clave);
      }
      const hijo = valor[clave];
      // `undefined` no existe en JSON: el campo simplemente no se guarda.
      if (hijo === undefined) continue;
      salida[clave] = copiar(hijo, limites, ruta ? `${ruta}.${clave}` : clave, nivel + 1);
    }
    return salida;
  }
  throw new DocumentoInvalido('Hay un valor de un tipo que no se admite', ruta);
}

/**
 * Devuelve una copia limpia del documento, o tira DocumentoInvalido diciendo qué
 * está mal y dónde. La raíz tiene que ser un objeto.
 */
export function revisarDocumento(valor: unknown, limites: LimitesDocumento): { [clave: string]: Json } {
  if (!esObjetoSimple(valor)) throw new DocumentoInvalido('Se esperaba un objeto', '');
  const copia = copiar(valor, limites, '', 1) as { [clave: string]: Json };
  const bytes = Buffer.byteLength(JSON.stringify(copia), 'utf8');
  if (bytes > limites.maxBytes) {
    throw new DocumentoInvalido(`El contenido es demasiado grande (${Math.ceil(bytes / 1000)} KB): el máximo es ${Math.floor(limites.maxBytes / 1000)} KB`, '');
  }
  return copia;
}

// Lo único que la API sabe de la config del sitio: que tiene dos partes, el
// contenido (los textos) y la temática (la ambientación), porque una
// programación vigente reemplaza la segunda sin tocar la primera.
const PARTES_DE_LA_CONFIG = new Set(['v', 'contenido', 'tematica']);

export interface ConfigDelSitio {
  [clave: string]: Json;
  contenido: { [clave: string]: Json };
  tematica: { [clave: string]: Json };
}

export function revisarConfig(valor: unknown): ConfigDelSitio {
  const copia = revisarDocumento(valor, LIMITES_CONFIG);
  for (const clave of Object.keys(copia)) {
    if (!PARTES_DE_LA_CONFIG.has(clave)) throw new DocumentoInvalido('La configuración del sitio trae una parte que no se reconoce', clave);
  }
  const contenido = copia.contenido ?? {};
  const tematica = copia.tematica ?? {};
  if (!esObjetoSimple(contenido)) throw new DocumentoInvalido('El contenido del sitio tiene que ser un objeto', 'contenido');
  if (!esObjetoSimple(tematica)) throw new DocumentoInvalido('La temática del sitio tiene que ser un objeto', 'tematica');
  return { ...copia, contenido: contenido as { [clave: string]: Json }, tematica: tematica as { [clave: string]: Json } };
}

export function revisarTematica(valor: unknown): { [clave: string]: Json } {
  return revisarDocumento(valor, LIMITES_TEMATICA);
}
