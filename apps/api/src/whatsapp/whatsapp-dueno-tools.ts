import type { LlmToolDefinition } from '../orbi/llm/llm-adapter.interface';
import { resolverNombre, type Candidato } from '../orbi/tools/acciones/resolver-nombres';
import {
  aplicarCambios, asignarFoto, borradorVacio, cargarCaracteristicas, cargarVariantes, definirVariantes, estadoParaElModelo, faltantes, normal,
  type BorradorProducto, type ResultadoDeCambios,
} from './whatsapp-dueno-borrador';
import { separarFotos } from './whatsapp-dueno-apartadas';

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
    name: 'separar_fotos',
    description:
      'Algunas fotos del borrador son de OTRO producto nuevo: las saca de este y las guarda aparte, con el nombre del otro. Cuando termine este, el sistema sigue solo con ese. numeros: las posiciones de las fotos del OTRO producto, empezando en 1.',
    parameters: {
      type: 'object',
      properties: {
        numeros: { type: 'array', items: { type: 'integer' }, description: 'Posiciones de las fotos que son del otro producto (1 = la primera).' },
        nombre: { type: 'string', description: 'Nombre del OTRO producto (el de las fotos que se sacan), como lo dijo el dueño.' },
        nombre_de_este: { type: ['string', 'null'], description: 'Nombre del producto que QUEDA en el borrador, solo si el que tiene ahora está mal.' },
      },
      required: ['numeros', 'nombre'],
    },
  },
  {
    name: 'definir_variantes',
    description:
      'Define las variantes del producto: hasta 2 opciones con sus valores, por ejemplo [{"nombre":"Talle","valores":["S","M","L"]},{"nombre":"Color","valores":["Rojo","Azul"]}]. Arma todas las combinaciones (lo ya cargado de cada una se conserva). Lista vacía = sin variantes. Después cargá el stock con cargar_variantes.',
    parameters: {
      type: 'object',
      properties: {
        opciones: {
          type: 'array',
          items: { type: 'object', properties: { nombre: { type: 'string' }, valores: { type: 'array', items: { type: 'string' } } }, required: ['nombre', 'valores'] },
        },
      },
      required: ['opciones'],
    },
  },
  {
    name: 'cargar_variantes',
    description:
      'Carga stock, precio o costo de las combinaciones. valores filtra: ["Rojo"] = todas las rojas, ["Rojo","M"] = solo esa, sin valores = todas ("3 de cada una"). Mandá precio o costo solo si esa combinación es distinta del producto. Llamala varias veces si el dueño dio números distintos.',
    parameters: {
      type: 'object',
      properties: {
        valores: { type: 'array', items: { type: 'string' }, description: 'Valores de la combinación a cargar (vacío = todas).' },
        stock: { type: ['integer', 'null'] },
        precio: { type: ['number', 'null'] },
        costo: { type: ['number', 'null'] },
      },
    },
  },
  {
    name: 'asignar_foto',
    description:
      'Dice de qué es una foto del borrador: a="principal" la pone como foto principal del producto; a="Rojo" (un valor de las variantes, normalmente un color) la deja como foto de ese color. numero es su posición (1 = la primera).',
    parameters: { type: 'object', properties: { numero: { type: 'integer' }, a: { type: 'string' } }, required: ['numero', 'a'] },
  },
  {
    name: 'cargar_ficha_tecnica',
    description: 'Carga la ficha técnica del producto (material, medidas, peso, garantía…), solo con lo que dijo el dueño. Se pisa la que había: mandá la lista completa.',
    parameters: {
      type: 'object',
      properties: { caracteristicas: { type: 'array', items: { type: 'object', properties: { nombre: { type: 'string' }, valor: { type: 'string' } }, required: ['nombre', 'valor'] } } },
      required: ['caracteristicas'],
    },
  },
  {
    name: 'fotos_para_producto_existente',
    description:
      'Las fotos del borrador son para un producto que YA está cargado en la tienda (no uno nuevo). modo "agregar" las suma a las que tiene; "reemplazar" borra las que tiene y deja estas. valor: si son las fotos de un color (o valor de variante) de ese producto. El sistema le pide confirmación al dueño.',
    parameters: {
      type: 'object',
      properties: {
        producto: { type: 'string', description: 'Nombre del producto ya cargado.' },
        modo: { type: 'string', enum: ['agregar', 'reemplazar'] },
        valor: { type: ['string', 'null'], description: 'Color o valor de variante, si las fotos son de uno.' },
      },
      required: ['producto', 'modo'],
    },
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
  /** Rubro Turismo: permite tarifa 0 ("A consultar por WhatsApp") y omite stock/talles. */
  esTurismo?: boolean;
  /** Un producto ya cargado, por su nombre (con los valores de sus variantes), para mandarle fotos. */
  buscarProducto?: (nombre: string) => Promise<{ ok: true; id: string; nombre: string; valores: string[] } | { ok: false; error: string }>;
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
        case 'separar_fotos': {
          const r = separarFotos(this.borrador, args.numeros, args.nombre, args.nombre_de_este);
          if (r.error) return { ok: false, error: r.error };
          this.borrador = r.borrador;
          return { ok: true, datos: this.estado() };
        }
        case 'definir_variantes':
          return this.aplicar(definirVariantes(this.borrador, args.opciones));
        case 'cargar_variantes':
          return this.aplicar(cargarVariantes(this.borrador, args));
        case 'asignar_foto':
          return this.aplicar(asignarFoto(this.borrador, args.numero, args.a));
        case 'cargar_ficha_tecnica':
          return this.aplicar(cargarCaracteristicas(this.borrador, args.caracteristicas));
        case 'fotos_para_producto_existente':
          return await this.fotosParaExistente(args);
        case 'mostrar_resumen': {
          if (this.borrador.destino) {
            this.borrador = { ...this.borrador, fase: 'CONFIRMANDO', actualizadoEn: new Date().toISOString() };
            this.pidioResumen = true;
            return { ok: true, datos: 'El sistema le pide confirmación con botones. Terminá tu respuesta.' };
          }
          const falta = faltantes(this.borrador, { vidriera: this.deps.vidriera });
          if (falta.length > 0) return { ok: false, error: `Todavía falta: ${falta.join(', ')}. Preguntáselo al dueño.` };
          this.borrador = { ...this.borrador, fase: 'CONFIRMANDO', actualizadoEn: new Date().toISOString() };
          this.pidioResumen = true;
          return { ok: true, datos: 'El sistema le muestra el resumen con los botones. No lo repitas ni preguntes si lo publica: terminá tu respuesta.' };
        }
        case 'descartar_borrador':
          // Los productos que esperan atrás no se descartan con este.
          this.borrador = { ...borradorVacio(), ...(this.borrador.siguientes ? { siguientes: this.borrador.siguientes } : {}) };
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
    const r = aplicarCambios(this.borrador, resto, new Date(), { esTurismo: this.deps.esTurismo });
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

  private aplicar(r: ResultadoDeCambios): ResultadoDeHerramienta {
    this.borrador = r.borrador;
    return r.errores.length > 0 ? { ok: false, error: `${r.errores.join(' ')} Estado actual: ${JSON.stringify(this.estado())}` } : { ok: true, datos: this.estado() };
  }

  private async fotosParaExistente(args: Record<string, unknown>): Promise<ResultadoDeHerramienta> {
    if (!this.deps.buscarProducto) return { ok: false, error: 'Desde acá no puedo cambiar fotos de productos cargados: que lo haga desde Productos en el panel.' };
    if (this.borrador.fotos.length === 0) return { ok: false, error: 'No hay fotos en el borrador: pedile que mande las fotos.' };
    if (this.borrador.nombre || this.borrador.precio !== undefined) return { ok: false, error: 'Hay un producto NUEVO a medio armar con estas fotos. Preguntale si lo descartás (descartar_borrador) antes de usar las fotos para otro producto.' };
    const modo = args.modo === 'reemplazar' ? 'reemplazar' : args.modo === 'agregar' ? 'agregar' : null;
    if (!modo) return { ok: false, error: 'modo tiene que ser "agregar" o "reemplazar": preguntale si las suma o si cambia las que tiene.' };
    const p = await this.deps.buscarProducto(typeof args.producto === 'string' ? args.producto : '');
    if (!p.ok) return { ok: false, error: p.error };
    let valor: string | undefined;
    if (typeof args.valor === 'string' && args.valor.trim()) {
      valor = p.valores.find((v) => normal(v) === normal(args.valor as string));
      if (!valor) return { ok: false, error: p.valores.length === 0 ? `"${p.nombre}" no tiene variantes: las fotos van como generales.` : `"${args.valor}" no es una variante de "${p.nombre}" (tiene: ${p.valores.join(', ')}).` };
    }
    this.borrador = { fotos: this.borrador.fotos.map(({ valor: _v, ...f }) => f), destino: { productoId: p.id, nombre: p.nombre, modo, ...(valor ? { valor } : {}) }, fase: 'CONFIRMANDO', actualizadoEn: new Date().toISOString() };
    this.pidioResumen = true;
    return { ok: true, datos: 'El sistema le pide confirmación con botones. Terminá tu respuesta sin repetir el pedido.' };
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
