// 27. Alguien entró al superadmin desde un dispositivo que esa cuenta nunca usó (../avisos-del-equipo.ts). Lógica pura.
//
// «Dispositivo» es el navegador y el sistema, que es lo que dice el pedido: «Chrome en Windows», «la app en iPhone». Dos
// computadoras con Chrome en Windows son la misma. No se guarda ni se muestra nada más: ni la IP ni la versión.

import type { AvisoAlEquipo } from '../avisos-del-equipo';

export interface Dispositivo {
  /** Para reconocerlo: `chrome-en-windows`, `app-ios`. */
  clave: string;
  /** Como se lee en el aviso, después del nombre de la cuenta. */
  nombre: string;
}

// El orden importa: Edge, Opera y Samsung también dicen Chrome, y Chrome también dice Safari.
const NAVEGADORES: readonly [RegExp, string][] = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\b(?:OPR|OPiOS|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'],
  [/\b(?:Chrome|CriOS)\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
];
const SISTEMAS: readonly [RegExp, string][] = [
  [/\biPhone\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bAndroid\b/, 'Android'],
  [/\bWindows\b/, 'Windows'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bMacintosh\b|\bMac OS X\b/, 'Mac'],
  [/\bLinux\b/, 'Linux'],
];
/** Los pedidos que hace la web por la persona, desde su servidor: no dicen desde dónde entró. */
const NUESTRO_SERVIDOR = /^(?:node|undici|vercel)\b/i;

const clave = (texto: string) => texto.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Desde qué dispositivo viene un pedido, por su User-Agent. null si no se sabe. */
export function dispositivoDe(userAgent: string | undefined): Dispositivo | null {
  const ua = userAgent?.trim().slice(0, 1000);
  if (!ua || NUESTRO_SERVIDOR.test(ua)) return null;
  const app = /\bOrbitaApp\/[\d.]+(?:\s*\((ios|android)\))?/i.exec(ua);
  if (app) {
    const plataforma = app[1]?.toLowerCase();
    return { clave: `app-${plataforma ?? 'otra'}`, nombre: plataforma ? `la app en ${plataforma === 'ios' ? 'iPhone' : 'Android'}` : 'la app' };
  }
  const navegador = NAVEGADORES.find(([es]) => es.test(ua))?.[1];
  const sistema = SISTEMAS.find(([es]) => es.test(ua))?.[1];
  // Con la sesión del equipo solo tendría que entrar un navegador o la app: cualquier otra cosa también se avisa.
  if (!navegador && !sistema) return { clave: 'programa', nombre: 'un programa que no es un navegador' };
  const nombre = [navegador ?? 'un navegador', sistema].filter(Boolean).join(' en ');
  return { clave: clave(nombre), nombre };
}

export function avisoDeIngreso(admin: { id: string; name: string }, dispositivo: Dispositivo): AvisoAlEquipo {
  return {
    evento: 'ingreso_nuevo',
    titulo: 'Ingreso desde un dispositivo nuevo',
    cuerpo: `Cuenta de ${admin.name}, desde ${dispositivo.nombre}.`,
    unaVez: `ingreso:${admin.id}:${dispositivo.clave}`,
  };
}
