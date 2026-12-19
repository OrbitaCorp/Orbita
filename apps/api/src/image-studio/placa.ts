import sharp from 'sharp';
import { ENTRADA_IMAGEN } from '../common/utils/subida-imagen';
import { TIPOGRAFIA, UNIDADES } from './placa-tipografia.generated';

// La imagen para publicar que arma Orbi cuando el dueño se la pide por WhatsApp: la foto del producto arriba y, abajo, el
// nombre, el precio y la dirección de la tienda. 1080 × 1350 (4:5): entra entera en Instagram y en un estado de WhatsApp.
//
// El texto va en trazos (placa-tipografia.generated.ts): el servidor no tiene fuentes instaladas.

const ANCHO = 1080;
const ALTO = 1350;
const LADO_FOTO = 1080;
const MARGEN = 64;
const UTIL = ANCHO - MARGEN * 2;

type Peso = keyof typeof TIPOGRAFIA;

/** Solo lo que la tipografía sabe escribir (los emojis y símbolos raros se sacan). */
const escribible = (t: string) => [...t.replace(/\s+/g, ' ')].filter((c) => c in TIPOGRAFIA.normal).join('').replace(/ +/g, ' ').trim();

export const anchoDelTexto = (t: string, tamano: number, peso: Peso) =>
  ([...t].reduce((s, c) => s + (TIPOGRAFIA[peso][c]?.[0] ?? 0), 0) * tamano) / UNIDADES;

function trazosDelTexto(t: string, x: number, y: number, tamano: number, peso: Peso, color: string): string {
  const escala = tamano / UNIDADES;
  let avance = 0;
  const letras = [...t].map((c) => {
    const [ancho, trazo] = TIPOGRAFIA[peso][c] ?? [0, ''];
    const g = trazo ? `<path transform="translate(${avance} 0)" d="${trazo}"/>` : '';
    avance += ancho;
    return g;
  });
  return `<g fill="${color}" transform="translate(${x} ${y}) scale(${escala} ${-escala})">${letras.join('')}</g>`;
}

/** El tamaño más grande (entre `max` y `min`) con el que el texto entra en `ancho`. */
function tamanoQueEntra(t: string, peso: Peso, max: number, min: number, ancho: number): number {
  const justo = (max * ancho) / Math.max(1, anchoDelTexto(t, max, peso));
  return Math.max(min, Math.min(max, Math.floor(justo)));
}

function cortar(t: string, tamano: number, peso: Peso, ancho: number): string {
  if (anchoDelTexto(t, tamano, peso) <= ancho) return t;
  let s = t;
  while (s.length > 1 && anchoDelTexto(`${s}…`, tamano, peso) > ancho) s = s.slice(0, -1).trimEnd();
  return `${s}…`;
}

/**
 * La foto, cuadrada. Si el fondo es liso (las cuatro esquinas del mismo color, como el blanco del recorte) se agranda con ese
 * mismo color y no se corta nada; si es una escena, se recorta al centro.
 */
async function fotoCuadrada(foto: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(foto, ENTRADA_IMAGEN).rotate().flatten({ background: '#ffffff' }).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  const pixel = (x: number, y: number) => [0, 1, 2].map((i) => data[(y * w + x) * ch + Math.min(i, ch - 1)]);
  const esquinas = [pixel(0, 0), pixel(w - 1, 0), pixel(0, h - 1), pixel(w - 1, h - 1)];
  const liso = [0, 1, 2].every((i) => Math.max(...esquinas.map((e) => e[i])) - Math.min(...esquinas.map((e) => e[i])) <= 8);
  const [r, g, b] = esquinas[0];
  return sharp(data, { raw: { width: w, height: h, channels: ch } })
    .resize(LADO_FOTO, LADO_FOTO, liso ? { fit: 'contain', background: { r, g, b } } : { fit: 'cover' })
    .removeAlpha()
    .png()
    .toBuffer();
}

export async function armarPlaca(p: { foto: Buffer; nombre?: string; precio: number; direccion?: string }): Promise<Buffer> {
  const nombre = escribible(p.nombre ?? '');
  const precio = escribible(`$${Math.round(p.precio).toLocaleString('es-AR')}`);
  const direccion = escribible(p.direccion ?? '');

  const tamNombre = tamanoQueEntra(nombre, 'normal', 48, 36, UTIL);
  const tamPrecio = tamanoQueEntra(precio, 'negrita', 96, 60, UTIL * 0.62);
  // La dirección va a la derecha del precio; si no entra ahí, abajo y entera: cortada no sirve para llegar a la tienda.
  const libre = UTIL - anchoDelTexto(precio, tamPrecio, 'negrita') - 40;
  const alLado = anchoDelTexto(direccion, 26, 'normal') <= libre;
  const tamDireccion = tamanoQueEntra(direccion, 'normal', 32, 18, alLado ? libre : UTIL);
  const base = (nombre ? 1272 : 1242) - (alLado ? 0 : 24);
  const textos = [
    nombre ? trazosDelTexto(cortar(nombre, tamNombre, 'normal', UTIL), MARGEN, alLado ? 1168 : 1148, tamNombre, 'normal', '#1f2328') : '',
    trazosDelTexto(precio, MARGEN, base, tamPrecio, 'negrita', '#111111'),
    direccion ? trazosDelTexto(direccion, alLado ? ANCHO - MARGEN - anchoDelTexto(direccion, tamDireccion, 'normal') : MARGEN, alLado ? base : base + 62, tamDireccion, 'normal', '#5b636e') : '',
  ].join('');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}">${textos}</svg>`);

  return sharp({ create: { width: ANCHO, height: ALTO, channels: 3, background: '#ffffff' } })
    .composite([{ input: await fotoCuadrada(p.foto), left: 0, top: 0 }, { input: svg, left: 0, top: 0 }])
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();
}
