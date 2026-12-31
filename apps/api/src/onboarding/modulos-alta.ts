// Qué módulos se pueden crear desde el alta web (14/12). Lo prende y lo apaga
// el superadmin (Superadmin → Wizard) y queda en la tabla alta_modulos; sin
// fila vale el de fábrica de abajo. El alta lo lee en GET /onboarding/modulos
// para mostrar cada módulo abierto o "Próximamente", y la API lo exige al
// pedir el checkout: un módulo apagado no se puede crear aunque alguien llame
// a la API a mano.
//
// LISTO dice qué módulos tienen un alta que de verdad crea su negocio. Hoy
// Alquileres y Gimnasio solo se recorren en las demos: el alta real los
// mandaría como una tienda. Hasta que estén, no se dejan prender (la API lo
// rechaza y el superadmin muestra el interruptor bloqueado con el motivo).
import type { PrismaService } from '../prisma/prisma.service';

export const MODULOS_ALTA = ['tienda', 'turnos', 'alquileres', 'gimnasio', 'traslados', 'pos'] as const;
export type ModuloAlta = (typeof MODULOS_ALTA)[number];

export const ABIERTO_DE_FABRICA: Record<ModuloAlta, boolean> = { tienda: true, turnos: false, alquileres: false, gimnasio: false, traslados: true, pos: false };
export const LISTO: Record<ModuloAlta, boolean> = { tienda: true, turnos: true, alquileres: false, gimnasio: false, traslados: true, pos: true };

export const esModuloAlta = (v: unknown): v is ModuloAlta => typeof v === 'string' && (MODULOS_ALTA as readonly string[]).includes(v);

/** Con qué rubro (Business.industry) nace un negocio de Traslados: se llamó Turismo hasta el 27/12 y así quedó guardado. */
export const RUBRO_TRASLADOS = 'turismo';

/** Qué módulo crea un alta, según el rubro que manda el wizard. */
export const moduloDelRubro = (rubro: string | null | undefined): ModuloAlta =>
  rubro === 'turnos' || rubro === 'pos' ? rubro : rubro === RUBRO_TRASLADOS ? 'traslados' : 'tienda';

export async function leerModulosAlta(prisma: PrismaService): Promise<Record<ModuloAlta, boolean>> {
  // Los specs que arman los services con un prisma parcial no tienen la tabla.
  const tabla = (prisma as { altaModulo?: PrismaService['altaModulo'] }).altaModulo;
  const filas = tabla ? await tabla.findMany() : [];
  const out = { ...ABIERTO_DE_FABRICA };
  for (const f of filas) if (esModuloAlta(f.modulo)) out[f.modulo] = f.activo && LISTO[f.modulo];
  return out;
}
