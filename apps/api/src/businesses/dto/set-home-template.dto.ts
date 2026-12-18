import { IsIn, IsOptional, ValidateIf } from 'class-validator';

// Whitelist de plantillas enganchadas al storefront: hoy son las dieciséis.
//
// Vidriera y Escaparate van con `soloCuerpo` (la tienda real pone header,
// hero y pie); las otras catorce declaran headerPropio/heroPropio/piePropio y
// se dibujan enteras con las acciones reales adentro. El catálogo con sus
// definiciones vive en apps/web/.../plantillas/datos.tsx — si se da de baja
// una, sacarla también de acá o el panel podría guardar un id que el
// storefront no sabe dibujar.
export const TURISMO_HOME_TEMPLATES = [
  'turismo-selva',
  'turismo-ejecutivo',
  'turismo-postal',
  'turismo-costa',
  'turismo-nocturno',
  // Segunda tanda (18/12/2026). Espejo de PLANTILLAS_TURISMO en apps/web/src/modules/turismo/tipos.ts (su test lo controla).
  'turismo-aventura',
  'turismo-cordillera',
  'turismo-tropical',
  'turismo-ciudad',
  'turismo-ruta',
] as const;

export const HOME_TEMPLATES_DISPONIBLES = [
  'vidriera',
  'escaparate',
  'mosaico',
  'premium',
  'nocturno',
  'glow',
  'papeleria',
  'corralon',
  'atleta',
  'patitas',
  'bodega',
  'crecer',
  'circuito',
  'vera',
  'cobijo',
  'nitida',
  // Las de receta (ver tipos.ts en el panel): no escriben su propio
  // bloque, declaran que secciones muestran. Igual van listadas una por
  // una -- esta lista tiene que coincidir con PLANTILLAS de datos.tsx o
  // el panel ofrece una que la API rechaza con 400.
  'lienzo',
  'pulso',
  'terracota',
  'base',
  'carbon',
  'bloque',
  'sobrio',
  'roble',
  'petalo',
  'sello',
  'granel',
  'horno',
  'brote',
  'voltio',
  'piston',
  'confeti',
  // Plantillas exclusivas del rubro Turismo (incluidas en el plan base del rubro).
  ...TURISMO_HOME_TEMPLATES,
] as const;

// Las que se pueden activar SIN el paquete Avanzado (pedido de Mateo, 17/11):
// tres de "cualquier rubro" y bien distintas entre sí —neutra clara, oscura y
// de color fuerte— para que el plan Base tenga una portada distinta a la
// clásica. Las de diseño propio de un rubro siguen siendo del Avanzado.
// Espejo de PLANTILLAS_LIBRES en el panel (plantillas/libres.ts): un test del
// front lee este archivo y falla si se separan.
export const HOME_TEMPLATES_LIBRES = ['base', 'carbon', 'bloque'] as const;

export function esPlantillaLibre(template: string | null): boolean {
  return template === null || (HOME_TEMPLATES_LIBRES as readonly string[]).includes(template);
}

export class SetHomeTemplateDto {
  @ValidateIf((o) => o.template !== null)
  @IsIn(HOME_TEMPLATES_DISPONIBLES, { message: `template debe ser null o uno de: ${HOME_TEMPLATES_DISPONIBLES.join(', ')}` })
  @IsOptional()
  template!: string | null;
}

export class SetTurismoTemplateDto {
  @IsIn(TURISMO_HOME_TEMPLATES, { message: `template debe ser uno de: ${TURISMO_HOME_TEMPLATES.join(', ')}` })
  template!: (typeof TURISMO_HOME_TEMPLATES)[number];
}
