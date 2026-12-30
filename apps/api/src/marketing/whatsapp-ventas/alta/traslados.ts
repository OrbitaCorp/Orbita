import { MAX_VEHICULOS_ALTA, type VehiculoAltaDto } from '../../../onboarding/dto/alta-traslados.dto';
import { normalizar } from './rubros';

// Lo que el alta por WhatsApp de un negocio de Traslados pregunta además de lo común, igual que el alta web: desde qué
// ciudad sale y en qué vehículos lleva a la gente. Los vehículos se escriben con sus palabras: los lee la IA
// (promptDeVehiculos) y, si no contesta, vehiculosDeTexto. Se guardan donde los guarda la web: la ciudad en la dirección
// de la sucursal y la flota en las secciones de la página (OnboardingService.sembrarTraslados).

/** Sin foto: por el chat se manda después, desde el asistente del dueño. */
export type VehiculoDeAlta = Omit<VehiculoAltaDto, 'foto'>;

const limpiar = (t: string) => t.replace(/\s+/g, ' ').trim();
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "No", "después", "todavía no tengo": lo deja para más adelante. */
export const loDejaParaDespues = (texto: string): boolean =>
  /^(no|nop|ninguno|ninguna|despues|luego|mas tarde|ahora no|todavia no|por ahora no|no tengo|saltear)\b/.test(normalizar(texto).trim()) && texto.trim().split(/\s+/).length <= 5;

/** "Soy de Puerto Iguazú, Misiones" → "Puerto Iguazú, Misiones". null si no parece una ciudad. */
export function ciudadDeTexto(texto: string): string | null {
  const sola = limpiar(texto)
    .replace(/^(hola|buenas|bueno|dale|ok|si|sí)[\s,.!]+/i, '')
    .replace(/^(yo\s+)?(soy|somos|estoy|estamos|salgo|salimos|trabajo|trabajamos|vivo|vivimos)\s+/i, '')
    .replace(/^(desde|de|en)\s+/i, '')
    .replace(/[.!]+$/, '')
    .trim();
  if (sola.length < 3 || sola.length > 80 || !/\p{L}{3}/u.test(sola) || /[@?¿]|https?:/.test(sola)) return null;
  return mayuscula(sola);
}

/** Los que se pueden guardar (los topes de VehiculoAltaDto), o null si no queda ninguno. */
export function vehiculosValidos(v: unknown): VehiculoDeAlta[] | null {
  if (!Array.isArray(v)) return null;
  const cantidad = (x: unknown) => {
    const n = Math.round(Number(x ?? 0));
    return Number.isFinite(n) && n > 0 && n <= 99 ? n : 0;
  };
  const vistos = new Set<string>();
  const ok = v.flatMap((x) => {
    const o = x as { nombre?: unknown; pasajeros?: unknown; valijas?: unknown; aire?: unknown } | null;
    const nombre = typeof o?.nombre === 'string' ? mayuscula(limpiar(o.nombre).slice(0, 80)) : '';
    if (!nombre || !/\p{L}/u.test(nombre)) return [];
    const uno = { nombre, pasajeros: cantidad(o?.pasajeros), valijas: cantidad(o?.valijas), aire: o?.aire === true };
    // Dos iguales no suman nada en la página: se muestra uno.
    const clave = `${normalizar(nombre)}|${uno.pasajeros}`;
    if (vistos.has(clave)) return [];
    vistos.add(clave);
    return [uno];
  });
  return ok.length ? ok.slice(0, MAX_VEHICULOS_ALTA) : null;
}

/** `actuales`: los que ya anotó. Puede escribir la lista entera o pedir un cambio sobre ella. */
export function promptDeVehiculos(actuales: VehiculoDeAlta[]): string {
  return [
    'VEHICULOS. La persona hace traslados y cuenta en qué vehículos lleva a los pasajeros. Pasalo a JSON.',
    ...(actuales.length
      ? ['Ya tiene anotados:', ...actuales.map((v) => `- ${enUnaLinea(v)}`), 'Puede escribir su lista completa (reemplaza a la de arriba) o pedir un cambio sobre ella. Devolvé la lista final.']
      : []),
    'nombre: la marca y el modelo como los escribió, prolijos ("toyota corolla" = "Toyota Corolla"); si solo dice el tipo, ese ("una combi" = "Combi"). No inventes la marca ni el modelo.',
    'pasajeros y valijas: solo si los dice; si no, 0. aire: true solo si dice que tiene aire acondicionado. Si tiene varios iguales, ponelo una sola vez.',
    'Respondé SOLO con JSON, sin texto alrededor: {"vehiculos":[{"nombre":"Toyota Corolla","pasajeros":4,"valijas":0,"aire":true}]} o {"vehiculos": null} si no nombra ningún vehículo.',
  ].join('\n');
}

export function vehiculosDeRespuesta(respuesta: string): VehiculoDeAlta[] | null {
  const json = respuesta.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    return vehiculosValidos((JSON.parse(json) as { vehiculos?: unknown }).vehiculos);
  } catch {
    return null;
  }
}

const NUMERO: Record<string, string> = { un: '1', una: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9', diez: '10', doce: '12', quince: '15' };
const PASAJEROS = /(?:para|hasta|de|con|entran|lleva|llevo)?\s*(?:para|hasta|de)?\s*(\d{1,2})\s*(?:\+\s*1\s*)?(?:pasajeros?|personas?|pax|plazas?|asientos?|lugares?)/i;
/** "una Trafic para 8": sin decir de qué. */
const PARA_CUANTOS = /\b(?:para|hasta)\s+(\d{1,2})\b(?!\s*(?:valijas?|maletas?|equipajes?))/i;
const VALIJAS = /(?:y|con|hasta)?\s*(\d{1,2})\s*(?:valijas?|maletas?|equipajes?)/i;
const AIRE = /(?:con|tiene|y)?\s*\baire(?:\s+acondicionado)?\b/i;

/** Lector sin IA: "Toyota Corolla, 4 pasajeros con aire y una Trafic para 8 personas". null si no nombra ninguno. */
export function vehiculosDeTexto(texto: string): VehiculoDeAlta[] | null {
  const conCifras = limpiar(texto.replace(/\n/g, ' ; '))
    .replace(/\p{L}+/gu, (p) => NUMERO[normalizar(p)] ?? p)
    .replace(/^(tengo|tenemos|son|manejo|uso|usamos)\s+/i, '');
  const vehiculos: VehiculoDeAlta[] = [];
  for (const parte of conCifras.split(/[;,]|\s+(?:y|e|más|mas)\s+/i)) {
    const pasajeros = Number((PASAJEROS.exec(parte) ?? PARA_CUANTOS.exec(parte))?.[1] ?? 0);
    const valijas = Number(VALIJAS.exec(parte)?.[1] ?? 0);
    const aire = AIRE.test(parte);
    const nombre = limpiar(
      parte.replace(PASAJEROS, ' ').replace(PARA_CUANTOS, ' ').replace(VALIJAS, ' ').replace(AIRE, ' ').replace(/[().:!-]+/g, ' ')
        .replace(/^\s*(?:\d{1,2}\s+)?(?:el|la|los|las|mi|otro|otra|también|tambien)?\s*/i, '')
        .replace(/\s+(?:para|con|de|hasta|que|lleva|entran)\s*$/i, ''),
    );
    const anterior = vehiculos[vehiculos.length - 1];
    if (/\p{L}{2}/u.test(nombre)) vehiculos.push({ nombre, pasajeros, valijas, aire });
    // "…, 4 pasajeros": es un dato del que acaba de nombrar.
    else if (anterior) {
      anterior.pasajeros ||= pasajeros;
      anterior.valijas ||= valijas;
      anterior.aire ||= aire;
    }
  }
  return vehiculosValidos(vehiculos);
}

/** "Toyota Corolla (4 pasajeros, con aire)". */
function enUnaLinea(v: VehiculoDeAlta): string {
  const datos = [
    ...(v.pasajeros ? [`${v.pasajeros} ${v.pasajeros === 1 ? 'pasajero' : 'pasajeros'}`] : []),
    ...(v.valijas ? [`${v.valijas} ${v.valijas === 1 ? 'valija' : 'valijas'}`] : []),
    ...(v.aire ? ['con aire'] : []),
  ];
  return `${v.nombre.slice(0, 40)}${datos.length ? ` (${datos.join(', ')})` : ''}`;
}

/** Una línea por vehículo. Entran los 12 en un mensaje con botones (1024 letras). */
export const vehiculosEnTexto = (vehiculos: VehiculoDeAlta[]): string => vehiculos.map((v) => `- ${enUnaLinea(v)}`).join('\n');
