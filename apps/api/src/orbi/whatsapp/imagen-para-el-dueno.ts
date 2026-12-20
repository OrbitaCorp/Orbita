import type { LlmToolDefinition } from '../llm/llm-adapter.interface';
import type { ToolResult } from '../tools/tool.interface';
import { PRODUCTO, cargarProductos, invalidoDeResolucion, resolverNombre, type PrismaDeNombres } from '../tools/acciones/resolver-nombres';

// La imagen para publicar, pedida con una frase que el detector (whatsapp/whatsapp-dueno-imagen.ts) no reconoció: "¿me puedes pasar
// una imagen de eso?" terminaba en Orbi, que no sabía que las imágenes existen y contestaba que no podía (20/12/2026). Con esta
// herramienta decide él. No escribe nada: deja anotado qué producto y el asistente del dueño arma la imagen y la manda.
//
// Es SIEMPRE una imagen nueva de un producto cargado. La foto que manda el dueño no se toca si él no lo pide.

export const HACER_IMAGEN = 'hacerImagenDeProducto';

export interface ImagenParaElDueno {
  productoId: string;
  conPrecio: boolean;
  fondo?: string;
}

export const HERRAMIENTA_DE_IMAGEN: LlmToolDefinition = {
  name: HACER_IMAGEN,
  description:
    'Arma y le manda al dueño por este chat una imagen de un producto de su tienda, lista para publicar en historias, estados de WhatsApp o Instagram. Usala apenas te la pida, con la frase que sea (imagen, foto, placa, flyer, historia, "algo para publicar"), sin pedir confirmación. No cambia nada en la tienda.',
  parameters: {
    type: 'object',
    properties: {
      producto: { type: 'string', description: 'El nombre del producto. Si dice "eso", "ese" o no lo nombra, es el último del que hablaron.' },
      conPrecio: { type: 'boolean', description: 'false solo si la pide sin precio. Por defecto va con el nombre y el precio de hoy.' },
      fondo: { type: 'string', description: 'El fondo, solo si lo pidió ("madera", "negro", "una playa").' },
    },
    required: ['producto'],
  },
};

export const GUIA_DE_IMAGENES = [
  `- IMÁGENES: sí podés hacer y mandar imágenes por este chat, con ${HACER_IMAGEN}: usa la foto que el producto ya tiene en la tienda y le pone el nombre, el precio y la dirección. NUNCA digas que no podés generar o mandar imágenes ni le sugieras una captura de pantalla, aunque antes en esta charla hayas dicho que no.`,
  '- Si pide una imagen de "eso" o no nombra el producto, es el último del que hablaron (el que se acaba de cambiar o consultar). Si de verdad puede ser más de uno, preguntale cuál.',
  '- Si ofreciste una imagen y contesta "dale", "sí" u "ok", hacela. No la ofrezcas en cada mensaje.',
  '- Si el producto no está cargado, que te mande la foto con "haceme una imagen".',
].join('\n');

/** Lo que hace la herramienta: ver que el producto exista. La imagen la arma y la manda el asistente cuando termina el turno. */
export async function pedirImagen(args: Record<string, unknown>, businessId: string, prisma: PrismaDeNombres, anotar: (i: ImagenParaElDueno) => void): Promise<ToolResult> {
  const nombre = typeof args.producto === 'string' ? args.producto.trim() : '';
  if (!nombre) return { success: false, error: 'Falta de qué producto es. Si no está claro por la charla, preguntale cuál.', label: HACER_IMAGEN };
  const r = resolverNombre(nombre, await cargarProductos(prisma, businessId));
  if (!r.ok) {
    const { motivo, opciones } = invalidoDeResolucion('producto', nombre, r, PRODUCTO);
    return { success: false, error: motivo, ...(opciones ? { data: { opciones } } : {}), label: HACER_IMAGEN };
  }
  const fondo = typeof args.fondo === 'string' ? args.fondo.trim().slice(0, 80) : '';
  anotar({ productoId: r.entidad.id, conPrecio: args.conPrecio !== false, ...(fondo ? { fondo } : {}) });
  return { success: true, data: { producto: r.entidad.name, estado: 'El sistema la arma y la manda sola apenas termines. No digas que ya está ni la describas.' }, label: HACER_IMAGEN };
}
