import { OrbiSurface } from '../../dto/orbi-chat.dto';
import type { OrbiTool, ToolExecutionContext, ToolResult } from '../tool.interface';
import type { LlmToolDefinition } from '../../llm/llm-adapter.interface';
import type { BusinessesService } from '../../../businesses/businesses.service';
import type { TestimonialsService } from '../../../testimonials/testimonials.service';
import type { PrismaService } from '../../../prisma/prisma.service';
import { TURISMO_HOME_TEMPLATES } from '../../../businesses/dto/set-home-template.dto';
import type { ResultadoDeValidacion } from '../acciones/validar-args';
import { fallaDeDatos } from '../acciones/requisitos';

export const NOMBRES_PLANTILLAS_TURISMO: Record<(typeof TURISMO_HOME_TEMPLATES)[number], string> = {
  'turismo-selva': 'Selva Editorial',
  'turismo-ejecutivo': 'Ejecutivo & Aeropuerto',
  'turismo-postal': 'Postal Inmersiva',
  'turismo-costa': 'Ruta & Boutique',
  'turismo-nocturno': 'VIP Privado',
  'turismo-aventura': 'Aventura & Río',
  'turismo-iguazu': 'Río Iguazú',
  'turismo-fauna': 'Selva & Fauna',
  'turismo-ruinas': 'Ruinas Jesuíticas',
  'turismo-ruta': 'Ruta & Combi',
};

const ESTADO_TESTIMONIO_LABEL: Record<string, string> = {
  APPROVED: 'Publicar',
  HIDDEN: 'Ocultar',
};

export class CambiarPlantillaTurismoTool implements OrbiTool {
  name = 'cambiarPlantillaTurismo';
  description =
    `Cambia el diseño (plantilla) de la página de traslados entre las ${TURISMO_HOME_TEMPLATES.length} opciones: ${Object.entries(NOMBRES_PLANTILLAS_TURISMO).map(([id, n]) => `${id} (${n})`).join(', ')}.`;
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['config.edit'];
  requiresConfirmation = true;
  parameters = {
    type: 'object',
    properties: {
      template: {
        type: 'string',
        enum: [...TURISMO_HOME_TEMPLATES],
        description: 'ID de la plantilla de turismo elegida.',
      },
    },
    required: ['template'],
  };

  constructor(private readonly businessesService: BusinessesService) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  describirAccion(args: Record<string, unknown>): string {
    const tpl = String(args.template ?? '') as (typeof TURISMO_HOME_TEMPLATES)[number];
    const nombre = NOMBRES_PLANTILLAS_TURISMO[tpl] ?? tpl;
    return `Cambiar la plantilla de la página a "${nombre}"`;
  }

  async validarArgs(args: Record<string, unknown>): Promise<ResultadoDeValidacion> {
    const tpl = typeof args.template === 'string' ? args.template : '';
    if (!(TURISMO_HOME_TEMPLATES as readonly string[]).includes(tpl)) {
      return fallaDeDatos([], [
        {
          campo: 'plantilla',
          motivo: `tiene que ser una de: ${TURISMO_HOME_TEMPLATES.join(', ')}`,
        },
      ]);
    }
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const template = String(args.template ?? '') as (typeof TURISMO_HOME_TEMPLATES)[number];
      await this.businessesService.setTurismoTemplate(ctx.businessId, { template });
      const nombre = NOMBRES_PLANTILLAS_TURISMO[template] ?? template;
      return {
        success: true,
        label: `Plantilla cambiada a ${nombre}`,
        data: { template, nombre },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        label: 'No se pudo cambiar la plantilla',
      };
    }
  }
}

export class ListarTestimoniosTool implements OrbiTool {
  name = 'listarTestimonios';
  description =
    'Lista los testimonios dejados por pasajeros en la página de traslados (pendientes de aprobación, publicados u ocultos) y sus conteos.';
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['catalog.view'];
  parameters = {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        enum: ['PENDING', 'APPROVED', 'HIDDEN'],
        description: 'Filtrar por estado: PENDING (pendientes), APPROVED (publicados) o HIDDEN (ocultos). Omitir para ver todos.',
      },
    },
  };

  constructor(private readonly testimonialsService: TestimonialsService) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const status = typeof args.status === 'string' ? args.status : undefined;
      const res = await this.testimonialsService.listForPanel(ctx.businessId, status);
      return {
        success: true,
        label: `${res.items.length} testimonio${res.items.length === 1 ? '' : 's'}`,
        data: {
          counts: res.counts,
          items: res.items.slice(0, 20).map((t) => ({
            id: t.id,
            pasajero: t.authorName,
            origen: t.authorOrigin,
            destino: t.serviceName,
            estrellas: t.rating,
            texto: t.text,
            estado: t.status,
          })),
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Error al listar testimonios: ${error}`,
        label: 'Error listando testimonios',
      };
    }
  }
}

export class ModerarTestimonioTool implements OrbiTool {
  name = 'moderarTestimonio';
  description = 'Publica (APPROVED) u oculta (HIDDEN) un testimonio dejado por un pasajero.';
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['config.edit'];
  requiresConfirmation = true;
  parameters = {
    type: 'object',
    properties: {
      testimonialId: { type: 'string', description: 'ID del testimonio (obtenido con listarTestimonios).' },
      status: { type: 'string', enum: ['APPROVED', 'HIDDEN'], description: 'APPROVED para publicar, HIDDEN para ocultar.' },
    },
    required: ['testimonialId', 'status'],
  };

  constructor(
    private readonly testimonialsService: TestimonialsService,
    private readonly prisma: PrismaService,
  ) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  async describirAccion(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<string> {
    const id = String(args.testimonialId ?? '');
    const status = String(args.status ?? 'APPROVED');
    const accion = ESTADO_TESTIMONIO_LABEL[status] ?? status;
    const t = id
      ? await this.prisma.testimonial
          .findFirst({ where: { id, businessId: ctx.businessId }, select: { authorName: true, rating: true } })
          .catch(() => null)
      : null;
    const autor = t?.authorName ? `${t.authorName} (${t.rating}★)` : 'pasajero';
    return `${accion} el testimonio de ${autor} [${id}]`;
  }

  async validarArgs(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion> {
    const id = typeof args.testimonialId === 'string' ? args.testimonialId.trim() : '';
    const status = typeof args.status === 'string' ? args.status : '';
    if (!id) {
      return fallaDeDatos(['testimonialId'], []);
    }
    if (status !== 'APPROVED' && status !== 'HIDDEN') {
      return fallaDeDatos([], [{ campo: 'estado', motivo: 'debe ser APPROVED o HIDDEN' }]);
    }
    const existe = await this.prisma.testimonial.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true },
    });
    if (!existe) {
      return fallaDeDatos([], [{ campo: 'testimonio', motivo: 'no encontré ese testimonio en tu negocio' }]);
    }
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const id = String(args.testimonialId ?? '');
      const status = String(args.status ?? 'APPROVED') as 'APPROVED' | 'HIDDEN';
      const updated = await this.testimonialsService.updateStatus(ctx.businessId, id, { status });
      return {
        success: true,
        label: status === 'APPROVED' ? 'Testimonio publicado' : 'Testimonio ocultado',
        data: { id: updated.id, status: updated.status },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        label: 'No se pudo actualizar el testimonio',
      };
    }
  }
}

export class ActualizarSobreNosotrosTurismoTool implements OrbiTool {
  name = 'actualizarSobreNosotrosTurismo';
  description =
    'Actualiza la sección "Sobre nosotros" de la página de traslados: tu historia/presentación (sobreTexto) y/o la foto del chofer o vehículo (sobreImagen).';
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['config.edit'];
  requiresConfirmation = true;
  parameters = {
    type: 'object',
    properties: {
      sobreTexto: {
        type: 'string',
        description:
          'Tu historia o presentación para "Sobre nosotros" (quién maneja, el vehículo, cómo trabajan). Hasta 800 caracteres.',
      },
      sobreImagen: {
        type: 'string',
        description:
          'URL https de la foto del chofer o vehículo (usá exactamente la URL que el sistema adjunta cuando la dueña manda una foto para Sobre nosotros).',
      },
    },
  };

  constructor(private readonly businessesService: BusinessesService) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  describirAccion(args: Record<string, unknown>): string {
    const partes: string[] = [];
    if (typeof args.sobreTexto === 'string' && args.sobreTexto.trim()) {
      partes.push(`historia: "${args.sobreTexto.trim()}"`);
    }
    if (typeof args.sobreImagen === 'string' && args.sobreImagen.trim()) {
      partes.push(`foto: ${args.sobreImagen.trim()}`);
    }
    return partes.length > 0
      ? `Actualizar "Sobre nosotros" (${partes.join(' · ')})`
      : 'Actualizar "Sobre nosotros"';
  }

  async validarArgs(args: Record<string, unknown>): Promise<ResultadoDeValidacion> {
    const texto = typeof args.sobreTexto === 'string' ? args.sobreTexto.trim() : '';
    const imagen = typeof args.sobreImagen === 'string' ? args.sobreImagen.trim() : '';
    if (!texto && !imagen) {
      return fallaDeDatos(['sobreTexto o sobreImagen'], []);
    }
    if (texto.length > 800) {
      return fallaDeDatos([], [{ campo: 'sobreTexto', motivo: 'no puede superar los 800 caracteres' }]);
    }
    if (imagen && !/^https?:\/\/\S+$/i.test(imagen)) {
      return fallaDeDatos([], [{ campo: 'sobreImagen', motivo: 'tiene que ser una URL http/https válida' }]);
    }
    if (imagen.length > 1000) {
      return fallaDeDatos([], [{ campo: 'sobreImagen', motivo: 'la URL es demasiado larga' }]);
    }
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const texto = typeof args.sobreTexto === 'string' ? args.sobreTexto.trim() : '';
      const imagen = typeof args.sobreImagen === 'string' ? args.sobreImagen.trim() : '';
      const data = await this.businessesService.updateTurismoSobreNosotros(ctx.businessId, {
        ...(texto ? { sobreTexto: texto } : {}),
        ...(imagen ? { sobreImagen: imagen } : {}),
      });
      return {
        success: true,
        label: 'Sobre nosotros actualizado',
        data,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        label: 'No se pudo actualizar Sobre nosotros',
      };
    }
  }
}

const ACCIONES_CHOFERES = ['activar', 'desactivar', 'agregar', 'actualizar', 'eliminar'] as const;

export class GestionarChoferesTurismoTool implements OrbiTool {
  name = 'gestionarChoferesTurismo';
  description =
    'Activa o desactiva la sección opcional de Choferes de la página de traslados, y permite agregar, actualizar o eliminar choferes con su foto, vehículo, descripción, idiomas y WhatsApp opcional.';
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['config.edit'];
  requiresConfirmation = true;
  parameters = {
    type: 'object',
    properties: {
      accion: {
        type: 'string',
        enum: [...ACCIONES_CHOFERES],
        description: 'Acción a realizar sobre la sección Choferes: activar, desactivar, agregar, actualizar o eliminar.',
      },
      nombre: {
        type: 'string',
        description: 'Nombre del chofer o unidad (ej. "Chófer 01 — Damaris"). Obligatorio para agregar, actualizar o eliminar.',
      },
      vehiculo: {
        type: 'string',
        description: 'Vehículo del chofer (ej. "Chevrolet Spin blanco · A/C").',
      },
      descripcion: {
        type: 'string',
        description: 'Presentación breve del chofer (hasta 280 caracteres).',
      },
      foto: {
        type: 'string',
        description: 'URL https de la foto del chofer o su auto (usá exactamente la URL adjunta cuando mandó la foto por WhatsApp).',
      },
      idiomas: {
        type: 'string',
        description: 'Insignia o idiomas cortos (ej. "Esp / Port").',
      },
      whatsapp: {
        type: 'string',
        description: 'WhatsApp directo opcional del chofer si difiere del general.',
      },
    },
    required: ['accion'],
  };

  constructor(private readonly businessesService: BusinessesService) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  describirAccion(args: Record<string, unknown>): string {
    const accion = String(args.accion ?? '');
    const verbo: Record<string, string> = {
      activar: 'Activar la sección Choferes',
      desactivar: 'Desactivar la sección Choferes',
      agregar: 'Agregar chofer',
      actualizar: 'Actualizar chofer',
      eliminar: 'Eliminar chofer',
    };
    const detalles: string[] = [];
    for (const [k, et] of [
      ['nombre', 'nombre'],
      ['vehiculo', 'vehículo'],
      ['descripcion', 'descripción'],
      ['idiomas', 'idiomas'],
      ['whatsapp', 'WhatsApp'],
      ['foto', 'foto'],
    ] as const) {
      if (typeof args[k] === 'string' && args[k].trim()) {
        detalles.push(`${et}: ${args[k].trim()}`);
      }
    }
    const base = verbo[accion] ?? `Gestionar choferes (${accion})`;
    return detalles.length > 0 ? `${base} (${detalles.join(' · ')})` : base;
  }

  async validarArgs(args: Record<string, unknown>): Promise<ResultadoDeValidacion> {
    const accion = typeof args.accion === 'string' ? args.accion : '';
    if (!(ACCIONES_CHOFERES as readonly string[]).includes(accion)) {
      return fallaDeDatos([], [{ campo: 'accion', motivo: `tiene que ser una de: ${ACCIONES_CHOFERES.join(', ')}` }]);
    }
    const nombre = typeof args.nombre === 'string' ? args.nombre.trim() : '';
    if ((accion === 'agregar' || accion === 'actualizar' || accion === 'eliminar') && !nombre) {
      return fallaDeDatos(['nombre'], []);
    }
    const foto = typeof args.foto === 'string' ? args.foto.trim() : '';
    if (foto && !/^https?:\/\/\S+$/i.test(foto)) {
      return fallaDeDatos([], [{ campo: 'foto', motivo: 'tiene que ser una URL http/https válida' }]);
    }
    if (nombre.length > 80) {
      return fallaDeDatos([], [{ campo: 'nombre', motivo: 'no puede superar los 80 caracteres' }]);
    }
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const accion = String(args.accion ?? '') as (typeof ACCIONES_CHOFERES)[number];
      const str = (k: string) => (typeof args[k] === 'string' ? args[k].trim() : undefined);
      const res = await this.businessesService.gestionarTurismoChoferes(ctx.businessId, {
        accion,
        ...(str('nombre') !== undefined ? { nombre: str('nombre') } : {}),
        ...(str('vehiculo') !== undefined ? { vehiculo: str('vehiculo') } : {}),
        ...(str('descripcion') !== undefined ? { descripcion: str('descripcion') } : {}),
        ...(str('foto') !== undefined ? { foto: str('foto') } : {}),
        ...(str('idiomas') !== undefined ? { idiomas: str('idiomas') } : {}),
        ...(str('whatsapp') !== undefined ? { whatsapp: str('whatsapp') } : {}),
      });
      return {
        success: true,
        label: accion === 'desactivar' ? 'Sección Choferes desactivada' : `Choferes actualizados (${res.total})`,
        data: res,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        label: 'No se pudo actualizar la sección Choferes',
      };
    }
  }
}

const ACCIONES_VEHICULOS = ['agregar', 'actualizar', 'eliminar'] as const;
const MAX_LUGARES = 60; // el mismo tope del panel (TurismoVehiculos.tsx)

export class GestionarVehiculosTurismoTool implements OrbiTool {
  name = 'gestionarVehiculosTurismo';
  description =
    'Agrega, actualiza o elimina un vehículo de la flota que se muestra en la página de traslados y en cada destino: marca y modelo, foto, cuántos pasajeros y valijas entran, si tiene aire y un detalle. Mandá solo lo que el dueño dijo: nunca supongas pasajeros, valijas ni aire.';
  surfaces = [OrbiSurface.PANEL];
  requiredPermissions = ['config.edit'];
  requiresConfirmation = true;
  parameters = {
    type: 'object',
    properties: {
      accion: { type: 'string', enum: [...ACCIONES_VEHICULOS], description: 'agregar, actualizar o eliminar.' },
      nombre: { type: 'string', description: 'Marca y modelo (ej. "Chevrolet Spin"). Para actualizar o eliminar, el nombre exacto con que está cargado.' },
      nombreNuevo: { type: 'string', description: 'Solo al actualizar, si le cambia el nombre.' },
      pasajeros: { type: 'number', description: 'Cuántos pasajeros entran.' },
      valijas: { type: 'number', description: 'Cuántas valijas entran.' },
      aire: { type: 'boolean', description: 'Si tiene aire acondicionado. Solo si lo dijo.' },
      detalle: { type: 'string', description: 'Algo más, corto (ej. "Tiene butaca para chicos"). Hasta 200 caracteres.' },
      foto: { type: 'string', description: 'URL https de la foto de afuera (usá exactamente la URL adjunta cuando mandó la foto por WhatsApp).' },
      fotoInterior: { type: 'string', description: 'URL https de la foto de adentro, si mandó una segunda foto.' },
    },
    required: ['accion', 'nombre'],
  };

  constructor(private readonly businessesService: BusinessesService) {}

  toLlmDefinition(): LlmToolDefinition {
    return { name: this.name, description: this.description, parameters: this.parameters };
  }

  describirAccion(args: Record<string, unknown>): string {
    const verbo: Record<string, string> = { agregar: 'Agregar vehículo', actualizar: 'Actualizar vehículo', eliminar: 'Sacar vehículo' };
    const accion = String(args.accion ?? '');
    const detalles: string[] = [];
    if (typeof args.nombreNuevo === 'string' && args.nombreNuevo.trim()) detalles.push(`nombre nuevo: ${args.nombreNuevo.trim()}`);
    if (args.pasajeros !== undefined) detalles.push(`pasajeros: ${args.pasajeros}`);
    if (args.valijas !== undefined) detalles.push(`valijas: ${args.valijas}`);
    if (args.aire !== undefined) detalles.push(`aire acondicionado: ${args.aire === true ? 'sí' : 'no'}`);
    if (typeof args.detalle === 'string' && args.detalle.trim()) detalles.push(`detalle: ${args.detalle.trim()}`);
    if (typeof args.foto === 'string' && args.foto.trim()) detalles.push(`foto: ${args.foto.trim()}`);
    if (typeof args.fotoInterior === 'string' && args.fotoInterior.trim()) detalles.push(`foto de adentro: ${args.fotoInterior.trim()}`);
    return `${verbo[accion] ?? accion} ${String(args.nombre ?? '').trim()}${detalles.length > 0 ? ` (${detalles.join(' · ')})` : ''}`;
  }

  async validarArgs(args: Record<string, unknown>): Promise<ResultadoDeValidacion> {
    const accion = typeof args.accion === 'string' ? args.accion : '';
    if (!(ACCIONES_VEHICULOS as readonly string[]).includes(accion)) {
      return fallaDeDatos([], [{ campo: 'accion', motivo: `tiene que ser una de: ${ACCIONES_VEHICULOS.join(', ')}` }]);
    }
    if (typeof args.nombre !== 'string' || !args.nombre.trim()) return fallaDeDatos(['nombre'], []);
    const malos: { campo: string; motivo: string }[] = [];
    for (const campo of ['nombre', 'nombreNuevo'] as const) {
      if (typeof args[campo] === 'string' && args[campo].trim().length > 80) malos.push({ campo, motivo: 'no puede superar los 80 caracteres' });
    }
    for (const campo of ['pasajeros', 'valijas'] as const) {
      const n = args[campo];
      if (n !== undefined && (!Number.isInteger(n) || (n as number) < 0 || (n as number) > MAX_LUGARES)) malos.push({ campo, motivo: `tiene que ser un número entre 0 y ${MAX_LUGARES}` });
    }
    if (args.aire !== undefined && typeof args.aire !== 'boolean') malos.push({ campo: 'aire', motivo: 'tiene que ser sí o no' });
    if (typeof args.detalle === 'string' && args.detalle.trim().length > 200) malos.push({ campo: 'detalle', motivo: 'no puede superar los 200 caracteres' });
    for (const campo of ['foto', 'fotoInterior'] as const) {
      const url = args[campo];
      if (typeof url === 'string' && url.trim() && (!/^https?:\/\/\S+$/i.test(url.trim()) || url.length > 1000)) malos.push({ campo, motivo: 'tiene que ser una URL http/https válida' });
    }
    if (malos.length > 0) return fallaDeDatos([], malos);
    if (accion === 'actualizar' && !Object.keys(args).some((k) => k !== 'accion' && k !== 'nombre' && args[k] !== undefined && args[k] !== '')) {
      return fallaDeDatos(['qué cambiar del vehículo'], []);
    }
    return { ok: true };
  }

  async execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult> {
    try {
      const accion = String(args.accion ?? '') as (typeof ACCIONES_VEHICULOS)[number];
      const str = (k: string) => (typeof args[k] === 'string' && args[k].trim() ? { [k]: args[k].trim() } : {});
      const num = (k: string) => (typeof args[k] === 'number' ? { [k]: args[k] } : {});
      const res = await this.businessesService.gestionarTurismoVehiculos(ctx.businessId, {
        accion,
        nombre: String(args.nombre ?? '').trim(),
        ...str('nombreNuevo'),
        ...num('pasajeros'),
        ...num('valijas'),
        ...(typeof args.aire === 'boolean' ? { aire: args.aire } : {}),
        ...str('detalle'),
        ...str('foto'),
        ...str('fotoInterior'),
      });
      return { success: true, label: `Vehículos actualizados (${res.total})`, data: res };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error), label: 'No se pudieron actualizar los vehículos' };
    }
  }
}
