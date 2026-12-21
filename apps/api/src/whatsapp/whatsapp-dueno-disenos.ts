// Los diseños (plantillas de portada) que Orbi le recomienda al dueño por WhatsApp, de a 5, con un link de vista previa
// de SU tienda con cada uno (?plantilla=<id>, ver Inicio.tsx y TurismoHome.tsx en apps/web): "así se puede ver tu tienda
// si aplicás este". Si no le convence ninguno, "Ver más diseños" trae los 5 siguientes; con la última tanda no se
// ofrecen más. Elige uno de la lista (o lo escribe) y se aplica en el momento. Colores, logo y textos, en el panel.
//
// Pedido de Mateo (18/12/2026): al terminar el alta, "¿te parece si avanzamos con el diseño de tu tienda?", para tiendas
// y para agencias de turismo.
//
// El catálogo es un espejo de las plantillas del panel (datos.tsx de las de tienda, tipos.ts de las de turismo): los
// tests de apps/web leen este archivo y fallan si falta una o cambió su nombre. El orden de cada lista es el orden en
// que se recomiendan.

import { HOME_TEMPLATES_LIBRES } from '../businesses/dto/set-home-template.dto';

export interface Diseno {
  id: string;
  nombre: string;
  /** Para qué es, en minúscula: va después del nombre ("Vidriera, para indumentaria y accesorios"). */
  para: string;
  /** Los subrubros de tienda (Business.subrubros) a los que se recomienda primero. Vacío: cualquier rubro. */
  rubros: readonly string[];
}

/** Las 32 de tienda. Una línea por plantilla con `id: '…', nombre: '…'` tal cual: así la busca el test del panel. */
export const DISENOS_TIENDA: readonly Diseno[] = [
  { id: 'vidriera', nombre: 'Vidriera', para: 'indumentaria, accesorios y venta masiva', rubros: ['indumentaria', 'calzado', 'mayorista', 'merceria'] },
  { id: 'escaparate', nombre: 'Escaparate', para: 'indumentaria, calzado y moda urbana', rubros: ['indumentaria', 'calzado'] },
  { id: 'mosaico', nombre: 'Mosaico', para: 'casa, deco y tiendas con muchas categorías', rubros: ['muebleria', 'hogar', 'detodo', 'mayorista', 'limpieza'] },
  { id: 'premium', nombre: 'Premium', para: 'joyería, relojería y accesorios de alta gama', rubros: ['joyeria'] },
  { id: 'nocturno', nombre: 'Nocturno', para: 'gaming, audio y componentes', rubros: ['informatica', 'electronica', 'celulares'] },
  { id: 'glow', nombre: 'Glow', para: 'cosmética, skincare y perfumería', rubros: ['cosmetica'] },
  { id: 'papeleria', nombre: 'Papelería', para: 'librería, papelería, arte e insumos de oficina', rubros: ['libreria', 'artistica', 'insumos'] },
  { id: 'corralon', nombre: 'Corralón', para: 'ferretería, corralón, materiales y pinturería', rubros: ['ferreteria', 'corralon'] },
  { id: 'atleta', nombre: 'Atleta', para: 'running, entrenamiento y ropa deportiva', rubros: ['indumentaria', 'calzado'] },
  { id: 'patitas', nombre: 'Patitas', para: 'pet shop, alimento y accesorios', rubros: ['petshop'] },
  { id: 'bodega', nombre: 'Bodega', para: 'vinotecas, bebidas y delicatessen', rubros: ['alimentos'] },
  { id: 'crecer', nombre: 'Crecer', para: 'bebés, juguetería y ropa infantil', rubros: ['jugueteria'] },
  { id: 'circuito', nombre: 'Circuito', para: 'tecnología, audio, periféricos y gaming', rubros: ['electronica', 'informatica', 'celulares'] },
  { id: 'vera', nombre: 'Vera', para: 'joyería en plata y oro y relojería', rubros: ['joyeria'] },
  { id: 'cobijo', nombre: 'Cobijo', para: 'muebles, deco, textiles y bazar', rubros: ['muebleria', 'hogar'] },
  { id: 'nitida', nombre: 'Nítida', para: 'cosmética, skincare y perfumería', rubros: ['cosmetica'] },
  { id: 'lienzo', nombre: 'Lienzo', para: 'moda, indumentaria y diseño de autor', rubros: ['indumentaria', 'merceria'] },
  { id: 'pulso', nombre: 'Pulso', para: 'deportes, suplementos y outdoor', rubros: ['pesca'] },
  { id: 'terracota', nombre: 'Terracota', para: 'deco, muebles y bazar', rubros: ['muebleria', 'hogar', 'vivero'] },
  { id: 'base', nombre: 'Base', para: 'cualquier rubro', rubros: [] },
  { id: 'carbon', nombre: 'Carbón', para: 'cualquier rubro', rubros: [] },
  { id: 'bloque', nombre: 'Bloque', para: 'cualquier rubro', rubros: [] },
  { id: 'sobrio', nombre: 'Sobrio', para: 'cualquier rubro', rubros: [] },
  { id: 'roble', nombre: 'Roble', para: 'ferretería, construcción e industria', rubros: ['ferreteria', 'corralon', 'insumos', 'repuestos'] },
  { id: 'petalo', nombre: 'Pétalo', para: 'bebés, infantil y juguetería', rubros: ['jugueteria'] },
  { id: 'sello', nombre: 'Sello', para: 'joyería, relojería y regalos finos', rubros: ['joyeria', 'jugueteria'] },
  { id: 'granel', nombre: 'Granel', para: 'almacén, dietética y alimentos naturales', rubros: ['alimentos', 'mayorista'] },
  { id: 'horno', nombre: 'Horno', para: 'panadería, pastelería y cafetería', rubros: ['pasteleria', 'alimentos'] },
  { id: 'brote', nombre: 'Brote', para: 'vivero, plantas y florería', rubros: ['vivero'] },
  { id: 'voltio', nombre: 'Voltio', para: 'electrodomésticos, hogar y bazar eléctrico', rubros: ['electronica', 'hogar'] },
  { id: 'piston', nombre: 'Pistón', para: 'autopartes, motos, bicis y taller', rubros: ['repuestos'] },
  { id: 'confeti', nombre: 'Confeti', para: 'cualquier rubro, con mucho color', rubros: [] },
];

/** Las 10 de turismo: las cinco primeras y después la segunda tanda (18/12/2026). */
export const DISENOS_TURISMO: readonly Diseno[] = [
  { id: 'turismo-selva', nombre: 'Selva Editorial', para: 'Cataratas, traslados y recorridos de naturaleza', rubros: [] },
  { id: 'turismo-ejecutivo', nombre: 'Ejecutivo & Aeropuerto', para: 'remises, aeropuerto y viajes corporativos', rubros: [] },
  { id: 'turismo-postal', nombre: 'Postal Inmersiva', para: 'agencias de viajes y circuitos con fotos grandes', rubros: [] },
  { id: 'turismo-costa', nombre: 'Ruta & Boutique', para: 'choferes y guías locales, tours familiares', rubros: [] },
  { id: 'turismo-nocturno', nombre: 'VIP Privado', para: 'traslados VIP en modo oscuro elegante', rubros: [] },
  { id: 'turismo-aventura', nombre: 'Aventura & Río', para: 'lancha bajo las Cataratas, rafting, kayak y tirolesa', rubros: [] },
  { id: 'turismo-iguazu', nombre: 'Río Iguazú', para: 'las Cataratas, la Garganta del Diablo y circuitos de varios días', rubros: [] },
  { id: 'turismo-fauna', nombre: 'Selva & Fauna', para: 'avistaje de aves y fauna y senderos por la selva', rubros: [] },
  { id: 'turismo-ruinas', nombre: 'Ruinas Jesuíticas', para: 'el circuito jesuítico, San Ignacio Miní y city tour por Posadas', rubros: [] },
  { id: 'turismo-ruta', nombre: 'Ruta & Combi', para: 'traslados grupales por la Ruta 12 y 14, contingentes y egresados', rubros: [] },
];

export const DISENOS_POR_PAGINA = 5;

// Los botones y filas de la lista. Llegan al asistente del dueño (no al alta) porque al crear la tienda el número ya
// quedó vinculado: por eso no empiezan con ALTA_, que reinicia un alta.
export const ID_DISENOS = 'DIS_';
export const ID_DISENOS_VER = 'DIS_VER';
export const ID_DISENOS_DESPUES = 'DIS_DESPUES';
export const ID_DISENOS_PAGINA = 'DIS_PAGINA_';
export const ID_DISENOS_APLICAR = 'DIS_APLICAR_';

export const esPlantillaLibre = (id: string) => (HOME_TEMPLATES_LIBRES as readonly string[]).includes(id);

/**
 * El orden en que se recomiendan a una tienda: primero las de su rubro, después las de cualquier rubro (las tres que
 * vienen con el plan Base adelante) y al final el resto. Sin rubros cargados, las de cualquier rubro van primero.
 */
export function disenosParaTienda(subrubros: readonly string[]): Diseno[] {
  const propios = new Set(subrubros);
  const puesto = (d: Diseno): number => {
    if (d.rubros.some((r) => propios.has(r))) return 0;
    if (esPlantillaLibre(d.id)) return 1;
    if (d.rubros.length === 0) return 2;
    return 3;
  };
  return DISENOS_TIENDA.map((d, i) => ({ d, i })).sort((a, b) => puesto(a.d) - puesto(b.d) || a.i - b.i).map((x) => x.d);
}

export const disenosDe = (turismo: boolean, subrubros: readonly string[]): Diseno[] => (turismo ? [...DISENOS_TURISMO] : disenosParaTienda(subrubros));

export const linkDeVistaPrevia = (portada: string, id: string) => `${portada.replace(/\/+$/, '')}/?plantilla=${encodeURIComponent(id)}`;

/** Los diseños que se mostraron en un mensaje: los ids de sus links de vista previa, en orden. */
export function disenosEnElTexto(texto: string): string[] {
  return [...texto.matchAll(/[?&]plantilla=([a-z-]+)/g)].map((m) => m[1]);
}

export interface PaginaDeDisenos {
  /** El mensaje con los links (va como texto: en una lista de WhatsApp los links no se pueden tocar). */
  texto: string;
  /** El que va con la lista para elegir. */
  pregunta: string;
  filas: { id: string; titulo: string; descripcion: string }[];
  hayMas: boolean;
  /** Lo mismo en texto, por si WhatsApp no acepta la lista. */
  enTexto: string;
}

/**
 * La tanda `pagina` (desde 0). `conAvanzado`: si la tienda tiene el paquete (la prueba gratis lo trae); sin él, las que
 * no son del plan Base se marcan. Con la última tanda no se ofrece "ver más": son todas las que hay.
 */
export function paginaDeDisenos(o: {
  disenos: readonly Diseno[];
  pagina: number;
  portada: string;
  turismo: boolean;
  conAvanzado: boolean;
  actual?: string | null;
}): PaginaDeDisenos {
  const total = o.disenos.length;
  const desde = Math.max(0, Math.min(o.pagina, Math.ceil(total / DISENOS_POR_PAGINA) - 1)) * DISENOS_POR_PAGINA;
  const tanda = o.disenos.slice(desde, desde + DISENOS_POR_PAGINA);
  const hayMas = desde + tanda.length < total;
  const cosa = o.turismo ? 'tu página' : 'tu tienda';
  const marca = (d: Diseno) => (!o.turismo && !o.conAvanzado && !esPlantillaLibre(d.id) ? ' (plan Avanzado)' : '');
  const enUso = (d: Diseno) => (o.actual === d.id ? ' (es la que tenés ahora)' : '');

  const intro =
    desde === 0
      ? `Así se puede ver ${cosa} si aplicás cada uno de estos diseños. Tocá un link y la ves con tu nombre (es solo una vista previa: no cambia nada hasta que elijas):`
      : `Te paso ${tanda.length === 1 ? 'otro diseño' : `${tanda.length} diseños más`}. Así se vería ${cosa} con cada uno:`;
  const lineas = tanda.map((d, i) => `${desde + i + 1}. *${d.nombre}*, para ${d.para}${marca(d)}${enUso(d)}:\n${linkDeVistaPrevia(o.portada, d.id)}`);
  const texto = [intro, '', lineas.join('\n\n')].join('\n');

  const cierre = hayMas
    ? '¿Te gusta alguno? Elegilo en la lista y lo aplico. Si no te convence ninguno, tocá *Ver más diseños*.'
    : desde > 0
      ? 'Estos son todos los diseños que tenemos por ahora. Elegí el que más te guste en la lista y lo aplico.'
      : '¿Te gusta alguno? Elegilo en la lista y lo aplico.';
  const filas = tanda.map((d) => ({ id: `${ID_DISENOS_APLICAR}${d.id}`, titulo: d.nombre.slice(0, 24), descripcion: `Para ${d.para}`.slice(0, 72) }));
  if (hayMas) filas.push({ id: `${ID_DISENOS_PAGINA}${desde / DISENOS_POR_PAGINA + 1}`, titulo: 'Ver más diseños', descripcion: `Quedan ${total - desde - tanda.length} opciones más`.slice(0, 72) });

  const enTexto = [
    hayMas
      ? '¿Te gusta alguno? Escribime su nombre (por ejemplo "quiero el 2") y lo aplico. Si no te convence ninguno, escribime *ver más*.'
      : desde > 0
        ? 'Estos son todos los diseños que tenemos por ahora. Escribime el nombre del que más te guste (por ejemplo "quiero el 2") y lo aplico.'
        : '¿Te gusta alguno? Escribime su nombre (por ejemplo "quiero el 2") y lo aplico.',
  ].join('\n');
  return { texto, pregunta: cierre, filas, hayMas, enTexto };
}

/** Al terminar el alta: la invitación a elegir el diseño. */
export const ofrecerDisenos = (turismo: boolean) =>
  turismo
    ? 'Tu página ya está creada. ¿Te parece si avanzamos con el diseño? Te paso algunas opciones para que veas cómo puede quedar con cada una.'
    : 'Tu tienda ya está creada. ¿Te parece si avanzamos con el diseño? Te paso algunas opciones para que veas cómo puede quedar con cada una.';

export const DISENOS_DESPUES = 'Dale. Cuando quieras verlos, escribime *ver diseños* y te paso las opciones.';

/** Lo que se contesta después de aplicar uno. `panel`: dónde entra al panel. */
export function disenoAplicado(o: { nombre: string; portada: string; turismo: boolean; panel: string }): string {
  return [
    `Listo, apliqué *${o.nombre}*. Ya se ve así: ${o.portada}`,
    '',
    o.turismo
      ? `Si querés cambiar más detalles, como los colores, la foto de portada o los textos, te recomiendo hacerlo desde el panel, en *Mi Página*: ${o.panel}`
      : `Si querés cambiar más detalles, como el logo, los textos, las fotos o qué secciones se ven, te recomiendo hacerlo desde el panel, en *Configuración → Apariencia*: ${o.panel}. Ahí también podés volver a la apariencia clásica para usar tus propios colores.`,
    '',
    'Si querés probar otro diseño, escribime *ver diseños*.',
  ].join('\n');
}

export const sinAvanzado = (nombre: string) =>
  `*${nombre}* viene con el paquete Avanzado, y tu plan no lo tiene. Con tu plan podés usar *Base*, *Carbón* o *Bloque*. Si querés pasarte al Avanzado, escribime *quiero pagar* y te mando el link.`;

// ── Lo que escribe ───────────────────────────────────────────────────────────

const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Habla de cargar productos o del Excel: entonces "plantilla" es la planilla para importar, no un diseño. */
const DE_PRODUCTOS = /\b(excel|planilla|cargar?|carga|productos?|archivo|columnas?|precios?|stock|talles?|importar)\b|\$|\d{3,}/;

/** "Quiero ver diseños", "¿qué plantillas hay?", "cambiar el diseño de mi tienda", "¿cómo queda mi página?". */
export function esPedidoDeDisenos(texto: string): boolean {
  const t = normalizar(texto);
  if (!t || t.length > 160 || DE_PRODUCTOS.test(t)) return false;
  if (/\bdisenos?\b/.test(t)) {
    return t.split(/\s+/).length <= 3 || /\b(ver|mostr|pas|mand|envi|cambi|quier|quer|ten[eé]s|tienen|hay|otr[oa]s?|opcion|eleg|avanc|arm|tienda|pagina|web|portada|plantilla)\w*/.test(t);
  }
  if (/\bplantillas\b/.test(t)) return true;
  if (/\b(cambi\w*|otra|eleg\w*|aplic\w*|ver|mostr\w*)\s+(la\s+|una\s+|de\s+|otra\s+)?plantilla\b/.test(t)) return true;
  return /\bcomo (se ve|queda|quedaria|se veria) (mi |la )?(tienda|pagina|web)\b/.test(t);
}

/** "Ver más", "más", "otros", "mostrame otras": la tanda siguiente (solo justo después de una tanda). */
export function esVerMasDisenos(texto: string): boolean {
  const t = normalizar(texto).replace(/[.!?¿¡]/g, '').trim();
  if (t.length > 50) return false;
  return /^(ver |quiero ver |dale |si )?(mas|otr[oa]s)( disenos| opciones| plantillas)?( por favor)?$/.test(t) || /^(mostrame|pasame|mandame|quiero) (otr[oa]s|mas)( disenos| opciones| plantillas)?$/.test(t) || /no me (gusta|convence) ninguno/.test(t);
}

/**
 * ¿Eligió uno de los que se le mostraron? "El 2", "quiero la 3", "Vidriera", "me gusta Carbón", "aplicá la selva".
 * `mostrados`: los ids de la última tanda, en orden (el número es el de la lista, que sigue entre tandas). `todos`: el
 * catálogo, por si nombra uno de otra tanda.
 */
export function eleccionDeDiseno(texto: string, mostrados: readonly string[], todos: readonly Diseno[]): Diseno | null {
  const t = normalizar(texto).replace(/[.!?¿¡,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 80) return null;
  const numero = t.match(/^(?:(?:quiero|me gusta|aplica|aplicame|pone|poneme|usa|elijo|dale(?: con)?|prefiero)\s+)?(?:(?:el|la|opcion|numero|nro|diseno)\s+)?(\d{1,2})$/);
  if (numero) {
    const n = Number(numero[1]);
    // El número que se ve en el mensaje: sigue de una tanda a la otra (6 a 10 en la segunda).
    const primero = todos.findIndex((d) => d.id === mostrados[0]);
    const enLaTanda = primero >= 0 && n > primero && n <= primero + mostrados.length ? mostrados[n - primero - 1] : n >= 1 && n <= mostrados.length ? mostrados[n - 1] : undefined;
    return todos.find((d) => d.id === enLaTanda) ?? null;
  }
  // Por nombre entero, o por su primera palabra si no la comparte con otro ("la selva", "city"). Gana el más largo.
  const palabras = (s: string) => normalizar(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\b(y|e|el|la)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const dicho = ` ${palabras(t)} `;
  const primeras = todos.map((d) => palabras(d.nombre).split(' ')[0]);
  const conNombre = todos
    .map((d, i) => {
      const entero = palabras(d.nombre);
      const primera = primeras[i];
      const unica = primera.length >= 4 && primeras.filter((x) => x === primera).length === 1;
      const largo = dicho.includes(` ${entero} `) ? entero.length : unica && dicho.includes(` ${primera} `) ? primera.length : 0;
      return { d, largo };
    })
    .filter((x) => x.largo > 0)
    .sort((a, b) => b.largo - a.largo);
  if (conNombre.length === 0) return null;
  // Varios nombres son palabras comunes (Base, Bloque, Sello, Horno): sin un "quiero", "me gusta" o "aplicá", solo cuenta
  // uno de los que se acaban de mostrar y si el mensaje es casi nada más que el nombre ("Carbón", "la Vera").
  const quiere = /\b(quiero|quiera|me gusta|me gusto|aplica|aplicame|aplicala|aplicalo|pone|poneme|ponela|ponelo|usa|elijo|eligo|dale|prefiero|me quedo)\b/.test(t);
  if (quiere) return conNombre[0].d;
  const suelto = conNombre.find(({ d }) => mostrados.includes(d.id));
  if (!suelto) return null;
  return dicho.trim().split(' ').length <= palabras(suelto.d.nombre).split(' ').length + 1 ? suelto.d : null;
}
