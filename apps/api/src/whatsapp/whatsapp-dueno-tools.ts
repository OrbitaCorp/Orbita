import type { LlmToolDefinition } from '../orbi/llm/llm-adapter.interface';
import { resolverNombre, type Candidato } from '../orbi/tools/acciones/resolver-nombres';
import { aplicarCambios, borradorVacio, estadoParaElModelo, faltantes, type BorradorProducto } from './whatsapp-dueno-borrador';

// Las herramientas de Orbi cuando le escribe el dueño para cargar un producto. El modelo NO crea nada: arma el borrador con estas
// herramientas (cada dato se valida) y pide el resumen; el producto se crea recién cuando el dueño toca "Publicar" o "Guardar
// borrador", y lo hace el sistema.

export type ResultadoDeHerramienta = { ok: true; datos: unknown } | { ok: false; error: string };

/** La herramienta que guarda los datos del producto. Es la única que usa el paso de extracción (ver whatsapp-dueno-turno.ts). */
export const HERRAMIENTA_ACTUALIZAR: LlmToolDefinition = {
  name: 'actualizar_borrador',
  description:
    'Guarda o corrige datos del producto que está armando el dueño. Mandá SOLO los campos que el dueño dijo o que corresponde cambiar. Los números van como número, sin puntos ni signos ("45 mil" = 45000). Devuelve el estado del borrador y qué falta.',
  parameters: {
    type: 'object',
    properties: {
      nombre: { type: ['string', 'null'], description: 'Nombre del producto, como lo diría un cliente (sin precios ni cantidades).' },
      precio: { type: ['number', 'null'], description: 'Precio de venta en pesos.' },
      precio_anterior: { type: ['number', 'null'], description: 'Precio de antes (tachado), solo si el dueño dijo que es una oferta o que antes costaba más. null para sacarlo.' },
      costo: { type: ['number', 'null'], description: 'Lo que le cuesta al negocio (privado). Solo si el dueño lo dijo.' },
      descripcion: { type: ['string', 'null'], description: 'Descripción para la tienda, 1 a 3 oraciones, solo con lo que el dueño contó: nada inventado.' },
      categoria: { type: ['string', 'null'], description: 'Nombre de la categoría. Tiene que ser una de las que existen.' },
      stock: { type: ['integer', 'null'], description: 'Cuántas unidades hay.' },
      por_pedido: { type: ['boolean', 'null'], description: 'true si se hace por pedido y no lleva stock.' },
      menciona_variantes: { type: ['boolean', 'null'], description: 'true si en el mensaje el dueño habla de talles, colores, medidas o versiones distintas del producto.' },
    },
  },
};

export const HERRAMIENTAS_DEL_DUENO: LlmToolDefinition[] = [
  HERRAMIENTA_ACTUALIZAR,
  {
    name: 'ver_categorias',
    description: 'Las categorías que existen en la tienda. Usala antes de preguntarle al dueño en cuál va el producto.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'crear_categoria',
    description: 'Crea una categoría nueva. Usala SOLO si el dueño pidió esa categoría nueva o aceptó que la crees: nunca por tu cuenta.',
    parameters: { type: 'object', properties: { nombre: { type: 'string', description: 'Nombre de la categoría (hasta 60 caracteres).' } }, required: ['nombre'] },
  },
  {
    name: 'quitar_foto',
    description: 'Saca una de las fotos del borrador. numero es la posición de la foto, empezando en 1, en el orden en que llegaron.',
    parameters: { type: 'object', properties: { numero: { type: 'integer', description: 'Posición de la foto (1 = la primera).' } }, required: ['numero'] },
  },
  {
    name: 'mostrar_resumen',
    description:
      'Cuando ya están el nombre, el precio, la categoría y el stock (o es por pedido): el sistema le muestra al dueño el resumen con botones para publicar. No escribas tu propio resumen ni le preguntes si lo publica. Si falta algo, devuelve qué.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'descartar_borrador',
    description: 'Tira el borrador entero. Usala solo si el dueño dice que no quiere cargarlo o pide empezar de cero.',
    parameters: { type: 'object', properties: {} },
  },
];

export interface DependenciasDeLasHerramientas {
  /** Las categorías de la tienda (siempre acotadas al negocio). */
  categorias: () => Promise<Candidato[]>;
  crearCategoria: (nombre: string) => Promise<Candidato>;
  /** Una vidriera no maneja stock. */
  vidriera: boolean;
}

/** Corre las herramientas sobre un borrador en memoria. Quien lo usa lo guarda al final de la vuelta. */
export class HerramientasDelDueno {
  borrador: BorradorProducto;
  /** El resumen hay que mandarlo con botones (lo pidió el modelo o lo decidió el sistema porque quedó completo). */
  pidioResumen = false;
  descartado = false;
  /** En lo último que dijo el dueño aparecieron variantes (talles, colores…): por ahora no se cargan por WhatsApp. */
  mencionoVariantes = false;

  constructor(
    inicial: BorradorProducto,
    private readonly deps: DependenciasDeLasHerramientas,
  ) {
    this.borrador = inicial;
  }

  estado() {
    return estadoParaElModelo(this.borrador, { vidriera: this.deps.vidriera });
  }

  async ejecutar(nombre: string, args: Record<string, unknown>): Promise<ResultadoDeHerramienta> {
    try {
      switch (nombre) {
        case 'actualizar_borrador':
          return await this.actualizar(args);
        case 'ver_categorias': {
          const cats = await this.deps.categorias();
          return { ok: true, datos: { categorias: cats.map((c) => c.name) } };
        }
        case 'crear_categoria':
          return await this.crearCategoria(typeof args.nombre === 'string' ? args.nombre : '');
        case 'quitar_foto': {
          const n = Number(args.numero);
          if (!Number.isInteger(n) || n < 1 || n > this.borrador.fotos.length) return { ok: false, error: `No hay una foto ${Number.isFinite(n) ? n : '?'}: el borrador tiene ${this.borrador.fotos.length}.` };
          this.borrador = { ...this.borrador, fotos: this.borrador.fotos.filter((_, i) => i !== n - 1), fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() };
          return { ok: true, datos: this.estado() };
        }
        case 'mostrar_resumen': {
          const falta = faltantes(this.borrador, { vidriera: this.deps.vidriera });
          if (falta.length > 0) return { ok: false, error: `Todavía falta: ${falta.join(', ')}. Preguntáselo al dueño.` };
          this.borrador = { ...this.borrador, fase: 'CONFIRMANDO', actualizadoEn: new Date().toISOString() };
          this.pidioResumen = true;
          return { ok: true, datos: 'El sistema le muestra el resumen con los botones. No lo repitas ni preguntes si lo publica: terminá tu respuesta.' };
        }
        case 'descartar_borrador':
          this.borrador = borradorVacio();
          this.descartado = true;
          this.pidioResumen = false;
          return { ok: true, datos: 'Borrador descartado.' };
        default:
          return { ok: false, error: `No existe la herramienta ${nombre}.` };
      }
    } catch {
      return { ok: false, error: 'No se pudo hacer eso ahora. Decile al dueño que pruebe de nuevo en un rato.' };
    }
  }

  private async actualizar(args: Record<string, unknown>): Promise<ResultadoDeHerramienta> {
    const { categoria: categoriaCruda, menciona_variantes: variantes, ...resto } = args;
    const categoria = categoriaCruda === null ? undefined : categoriaCruda;
    if (variantes === true) this.mencionoVariantes = true;
    const errores: string[] = [];
    const r = aplicarCambios(this.borrador, resto);
    this.borrador = r.borrador;
    errores.push(...r.errores);

    if (categoria !== undefined) {
      const buscada = typeof categoria === 'string' ? categoria.trim() : '';
      if (!buscada) errores.push('Falta el nombre de la categoría.');
      else {
        const cats = await this.deps.categorias();
        const res = resolverNombre(buscada, cats);
        if (res.ok) this.borrador = { ...this.borrador, categoria: { id: res.entidad.id, nombre: res.entidad.name }, fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() };
        else if (res.motivo === 'ambiguo') errores.push(`"${buscada}" puede ser varias categorías (${res.opciones.join(', ')}): preguntale al dueño cuál.`);
        else errores.push(cats.length === 0 ? `No hay categorías en la tienda. Si el dueño quiere "${buscada}", preguntale si la creás (crear_categoria).` : `No existe la categoría "${buscada}". Las que hay: ${cats.map((c) => c.name).join(', ')}. Preguntale al dueño si es alguna de esas o si querés crear "${buscada}".`);
      }
    }
    return errores.length > 0 ? { ok: false, error: `${errores.join(' ')} Estado actual: ${JSON.stringify(this.estado())}` } : { ok: true, datos: this.estado() };
  }

  private async crearCategoria(nombre: string): Promise<ResultadoDeHerramienta> {
    const n = nombre.replace(/\s+/g, ' ').trim();
    if (n.length < 2 || n.length > 60) return { ok: false, error: 'El nombre de la categoría tiene que tener entre 2 y 60 caracteres.' };
    const cats = await this.deps.categorias();
    const existente = resolverNombre(n, cats);
    // Si ya existe (aunque la haya escrito distinto) no se duplica: se usa esa.
    const cat = existente.ok ? existente.entidad : await this.deps.crearCategoria(n);
    this.borrador = { ...this.borrador, categoria: { id: cat.id, nombre: cat.name }, fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() };
    return { ok: true, datos: { ...this.estado(), yaExistia: existente.ok } };
  }
}
