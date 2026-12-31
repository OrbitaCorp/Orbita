// Los 13 subrubros del punto de venta y sus funciones, como se los nombra en pantalla. Lo usan el alta (modules/onboarding)
// y el panel. Qué funciones trae cada uno lo decide también la API (apps/api/src/pos/dominio/subrubros.ts): las dos listas
// tienen que decir lo mismo y lo cuida __tests__/subrubros.test.ts.
//
// Una función se construye una vez y la prenden los subrubros que la necesitan. `CONSTRUIDAS` dice cuáles ya andan. Cómo sumar una: apps/api/src/pos/README.md.
import {
  Beef, Candy, Carrot, Croissant, Ham, Hammer, PawPrint, PencilRuler, Shirt, ShoppingCart, Smartphone, Store, Wine,
  type LucideIcon,
} from 'lucide-react'

export const MODULOS = {
  peso: { nombre: 'Venta por peso', para: 'Se vende por kilo o por importe: «dame $5.000 de asado».' },
  medida: { nombre: 'Venta por medida', para: 'Cable, tela o caño por metro.' },
  balanza: { nombre: 'Etiquetas de balanza', para: 'La caja lee la etiqueta que imprime la balanza.' },
  fiado: { nombre: 'Fiado', para: 'Lo que debe cada cliente, sus pagos a cuenta y su límite.' },
  promos: { nombre: 'Promociones', para: '2x1 y segunda unidad, aplicadas solas.' },
  docena: { nombre: 'Precio por docena', para: 'Al llegar a 12 cambia el precio.' },
  bulto: { nombre: 'Precio por bulto', para: 'Al completar el cajón o la caja cambia el precio.' },
  envases: { nombre: 'Envases retornables', para: 'Cobra el envase si el cliente no lo trae.' },
  variantes: { nombre: 'Talles y colores', para: 'Pregunta talle y color, con el stock de cada uno.' },
  cambios: { nombre: 'Cambios', para: 'Entra una prenda, sale otra y se cobra la diferencia.' },
  serie: { nombre: 'Número de serie', para: 'Guarda el IMEI o la serie para la garantía.' },
  mayor: { nombre: 'Lista mayorista', para: 'Cambia toda la venta a precio mayorista.' },
  suelto: { nombre: 'Bolsa y suelto', para: 'Abrir una bolsa pasa sus kilos al stock suelto.' },
  encargos: { nombre: 'Encargos', para: 'Pedidos para otro día, con seña.' },
  presup: { nombre: 'Presupuestos', para: 'Se guarda sin cobrar y después pasa a venta.' },
  venc: { nombre: 'Vencimientos', para: 'Avisa qué vence pronto para rebajarlo o darlo de baja.' },
  merma: { nombre: 'Merma', para: 'Lo que se tira o se pierde, descontado del stock.' },
  desposte: { nombre: 'Desposte', para: 'De la media res, el cerdo o el pollo a los cortes, con el costo de cada uno.' },
  precios: { nombre: 'Cambio rápido de precios', para: 'Subir o bajar el precio del día con un toque.' },
  prov: { nombre: 'Compras y proveedores', para: 'Entra mercadería, sube el stock, sugiere el precio y anota lo que debés.' },
  gondola: { nombre: 'Etiquetas de precio', para: 'Para la góndola o la prenda, con código de barras.' },
  cajas: { nombre: 'Varias cajas', para: 'Cada caja con su cajero, y el total del local.' },
} as const satisfies Record<string, { nombre: string; para: string }>
export type Modulo = keyof typeof MODULOS
export const MODULOS_ORDEN = Object.keys(MODULOS) as Modulo[]

/** Las funciones que ya andan: hoy, todas. Una nueva a medio hacer se saca de acá y se muestra como «En camino». */
export const CONSTRUIDAS: ReadonlySet<Modulo> = new Set<Modulo>(MODULOS_ORDEN)

export type Vista = 'lista' | 'botones'
export interface Subrubro {
  nombre: string
  /** Cómo vende: la bajada de su tarjeta en el alta. */
  bajada: string
  Icon: LucideIcon
  /** Cómo se ven los productos al vender, si nadie lo cambió. */
  vista: Vista
  modulos: readonly Modulo[]
  /** Las que se ofrecen al cargar un producto. No se crean solas. */
  categorias: readonly string[]
  /** El ejemplo del nombre de un producto. */
  ejemplo: string
}

export const SUBRUBROS = {
  kiosco: { nombre: 'Kiosco', bajada: 'Por unidad, rápido y con lector', Icon: Candy, vista: 'lista', modulos: ['fiado', 'venc', 'promos', 'prov'], categorias: ['Golosinas', 'Bebidas', 'Snacks', 'Varios'], ejemplo: 'Gaseosa cola 1,5 L' },
  almacen: { nombre: 'Almacén y minimercado', bajada: 'Por unidad y algo por peso', Icon: Store, vista: 'lista', modulos: ['peso', 'fiado', 'venc', 'prov', 'gondola'], categorias: ['Almacén', 'Lácteos', 'Fiambres', 'Limpieza'], ejemplo: 'Yerba 1 kg' },
  super: { nombre: 'Supermercado', bajada: 'Por unidad y por peso, varias cajas', Icon: ShoppingCart, vista: 'lista', modulos: ['peso', 'balanza', 'promos', 'cajas', 'venc', 'prov', 'gondola', 'fiado'], categorias: ['Almacén', 'Lácteos', 'Fiambres', 'Limpieza', 'Verdulería', 'Carnicería', 'Bebidas', 'Congelados'], ejemplo: 'Leche entera 1 L' },
  carniceria: { nombre: 'Carnicería, pollería y pescadería', bajada: 'Todo por peso', Icon: Beef, vista: 'botones', modulos: ['peso', 'balanza', 'desposte', 'merma', 'fiado', 'mayor', 'prov'], categorias: ['Vacuno', 'Pollo', 'Cerdo', 'Pescado', 'Preparados'], ejemplo: 'Asado' },
  verduleria: { nombre: 'Verdulería', bajada: 'Por peso, unidad o atado', Icon: Carrot, vista: 'botones', modulos: ['peso', 'precios', 'merma', 'prov'], categorias: ['Verdura', 'Fruta', 'Otros'], ejemplo: 'Lechuga' },
  fiambreria: { nombre: 'Fiambrería y dietética', bajada: 'Por peso y por unidad', Icon: Ham, vista: 'botones', modulos: ['peso', 'balanza', 'venc', 'prov'], categorias: ['Fiambres', 'Quesos', 'Dietética', 'Por unidad'], ejemplo: 'Jamón cocido' },
  panaderia: { nombre: 'Panadería', bajada: 'Por peso, unidad o docena', Icon: Croissant, vista: 'botones', modulos: ['peso', 'docena', 'encargos', 'merma', 'prov'], categorias: ['Pan', 'Facturas', 'Pastelería', 'Sándwiches', 'Salado'], ejemplo: 'Medialuna' },
  bebidas: { nombre: 'Bebidas y vinoteca', bajada: 'Por unidad y por bulto', Icon: Wine, vista: 'lista', modulos: ['envases', 'bulto', 'prov'], categorias: ['Cerveza', 'Gaseosas', 'Vinos', 'Destilados', 'Extras'], ejemplo: 'Malbec 750 ml' },
  ferreteria: { nombre: 'Ferretería y corralón', bajada: 'Por unidad, metro o kilo', Icon: Hammer, vista: 'lista', modulos: ['medida', 'peso', 'presup', 'fiado', 'mayor', 'prov'], categorias: ['Electricidad', 'Fijaciones', 'Plomería', 'Obra', 'Pinturería'], ejemplo: 'Llave de paso 1/2"' },
  libreria: { nombre: 'Librería, bazar y limpieza', bajada: 'Por unidad o suelto', Icon: PencilRuler, vista: 'lista', modulos: ['medida', 'prov'], categorias: ['Escolar', 'Papel', 'Bazar', 'Limpieza'], ejemplo: 'Cuaderno tapa dura' },
  ropa: { nombre: 'Ropa y calzado', bajada: 'Por talle y color', Icon: Shirt, vista: 'botones', modulos: ['variantes', 'cambios', 'gondola', 'prov'], categorias: ['Remeras', 'Pantalones', 'Vestidos', 'Calzado', 'Accesorios'], ejemplo: 'Remera lisa' },
  petshop: { nombre: 'Pet shop', bajada: 'Por bolsa y suelto', Icon: PawPrint, vista: 'botones', modulos: ['peso', 'suelto', 'venc', 'fiado', 'prov'], categorias: ['Alimento en bolsa', 'Alimento suelto', 'Sanitarios', 'Salud', 'Accesorios'], ejemplo: 'Alimento perro adulto 15 kg' },
  celulares: { nombre: 'Celulares y electrónica', bajada: 'Por unidad, con garantía', Icon: Smartphone, vista: 'lista', modulos: ['serie', 'presup', 'prov'], categorias: ['Celulares', 'Audio', 'Accesorios', 'Servicio'], ejemplo: 'Funda de silicona' },
} as const satisfies Record<string, Subrubro>
export type ClaveSubrubro = keyof typeof SUBRUBROS
export const CLAVES_SUBRUBROS = Object.keys(SUBRUBROS) as ClaveSubrubro[]
export const esSubrubro = (v: unknown): v is ClaveSubrubro => typeof v === 'string' && Object.hasOwn(SUBRUBROS, v)

const deVerdad = (subrubros: readonly string[]): Subrubro[] => subrubros.filter(esSubrubro).map(s => SUBRUBROS[s])

/** Las funciones de esos subrubros, sin repetir y siempre en el mismo orden. */
export const modulosDe = (subrubros: readonly string[]): Modulo[] => {
  const suma = new Set<Modulo>(deVerdad(subrubros).flatMap(s => [...s.modulos]))
  return MODULOS_ORDEN.filter(m => suma.has(m))
}
/** «Kiosco», «Kiosco y Verdulería», «Kiosco, Verdulería y Panadería». */
export const nombreDe = (subrubros: readonly string[]): string => {
  const n = deVerdad(subrubros).map(s => s.nombre)
  return n.length < 2 ? n[0] ?? 'Punto de venta' : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`
}
/** Manda el primero que se eligió. */
export const vistaDe = (subrubros: readonly string[]): Vista => deVerdad(subrubros)[0]?.vista ?? 'lista'
export const categoriasDe = (subrubros: readonly string[]): string[] => [...new Set(deVerdad(subrubros).flatMap(s => [...s.categorias]))]
export const ejemploDe = (subrubros: readonly string[]): string => deVerdad(subrubros)[0]?.ejemplo ?? SUBRUBROS.kiosco.ejemplo

/**
 * Las funciones que quedan prendidas al sumar o sacar un subrubro: entran las del nuevo y salen las que solo usaba el que
 * se fue. Lo que el dueño prendió o apagó a mano en los demás queda como estaba.
 */
export function cambiarSubrubros(prendidas: readonly Modulo[], antes: readonly string[], ahora: readonly string[]): Modulo[] {
  const entran = modulosDe(ahora.filter(s => !antes.includes(s)))
  const siguen = modulosDe(ahora)
  const salen = modulosDe(antes.filter(s => !ahora.includes(s))).filter(m => !siguen.includes(m))
  return MODULOS_ORDEN.filter(m => entran.includes(m) || (prendidas.includes(m) && !salen.includes(m)))
}
