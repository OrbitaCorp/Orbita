// Qué trae cada negocio de prueba del POS (seed-pos-prueba.ts): su equipo, sus productos y cómo vende. Todo es inventado:
// sin marcas, sin personas reales, y los precios son de referencia (fines de 2026).
import type { SubrubroPos } from '../src/pos/dominio/subrubros';

export interface Extras {
  /** Se vende por kilo o por metro: el precio, el costo y el stock van en esa unidad. */
  u?: 'KG' | 'M';
  /** Qué tan seguido se lleva. Sin ponerlo, 3. */
  pop?: number;
  /** A cuántos días de comprado vence. */
  vence?: number;
  mayor?: number;
  docena?: number;
  /** Cuántos trae y cuánto vale entero. */
  bulto?: [number, number];
  envase?: number;
  serie?: boolean;
  /** La bolsa: a qué producto suelto pasa al abrirla y cuánto trae. */
  suelto?: [string, number];
  talles?: string[];
  colores?: string[];
}
/** [nombre, precio, costo, stock (null: no se le lleva), lo propio] */
export type ProductoDePrueba = [string, number, number, number | null, Extras?];

export interface Categoria { nombre: string; proveedor: string | null; productos: ProductoDePrueba[] }

export interface NegocioPos {
  rubro: SubrubroPos;
  nombre: string;
  direccion: string;
  /** El primero es el dueño; los demás atienden. */
  equipo: string[];
  categorias: Categoria[];
  /** Ventas de un día común. */
  porDia: number;
  /** Cuántos productos distintos lleva cada uno, en promedio. */
  renglones: number;
  /** Los tramos en que abre, en horas. */
  horario: [number, number][];
  /** Días que no abre: 0 es domingo. */
  cierra?: number[];
  /** Lo que se suele pedir de lo que va por kilo o por metro. */
  medidas?: number[];
  /** Lo que paga de alquiler por mes: de ahí salen los demás gastos. */
  alquiler: number;
  promos?: { nombre: string; lleva: number; paga: number; descuento?: number; combina?: boolean; productos?: string[]; categorias?: string[]; dias?: number[] }[];
  cupon?: { codigo: string; porcentaje?: number; monto?: number; minimo?: number };
  puestos?: string[];
  leyenda: string;
  /** Por qué se tira algo. */
  mermas?: string[];
  /** De dónde salen los cortes, cuánto cuesta el kilo entero y qué parte es cada uno. */
  desposte?: { nombre: string; categoria: string; kilos: number; costo: number; rinde: Record<string, number> };
}

const CORRIDO: [number, number][] = [[8, 21]];
const PARTIDO: [number, number][] = [[8.5, 12.5], [16.5, 20.5]];

export const NEGOCIOS_POS: NegocioPos[] = [
  {
    rubro: 'kiosco', nombre: 'Kiosco La Esquina', direccion: 'Av. de Prueba 101', equipo: ['Laura Benítez', 'Nico Duarte', 'Brenda Ojeda'],
    porDia: 24, renglones: 2, horario: [[7, 23]], alquiler: 380000, leyenda: '¡Gracias por tu compra!',
    promos: [
      { nombre: '2x1 en gaseosa cola 500 ml', lleva: 2, paga: 1, productos: ['Gaseosa cola 500 ml'], dias: [5, 6] },
      { nombre: '50% en la segunda golosina', lleva: 2, paga: 1, descuento: 50, combina: true, categorias: ['Golosinas'] },
    ],
    cupon: { codigo: 'VECINO10', porcentaje: 10, minimo: 5000 },
    categorias: [
      { nombre: 'Golosinas', proveedor: 'Distribuidora Dulce Norte', productos: [
        ['Alfajor de chocolate', 1200, 750, 48, { pop: 8, vence: 60 }], ['Alfajor blanco', 1200, 750, 36, { pop: 5, vence: 60 }], ['Alfajor triple', 1900, 1250, 24, { pop: 4, vence: 60 }],
        ['Chocolate con leche 100 g', 3800, 2600, 12, { vence: 120 }], ['Chicles de menta', 700, 400, 50, { pop: 5 }], ['Caramelos masticables', 100, 45, null, { pop: 4 }], ['Chupetín', 300, 150, null],
        ['Turrón de maní', 500, 280, 60, { vence: 90 }], ['Pastillas de mentol', 900, 550, 25], ['Gomitas 80 g', 1500, 950, 14, { vence: 120 }], ['Oblea rellena', 850, 520, 30],
      ] },
      { nombre: 'Bebidas', proveedor: 'Bebidas del Litoral', productos: [
        ['Gaseosa cola 500 ml', 1800, 1150, 60, { pop: 9 }], ['Gaseosa cola 1,5 L', 3400, 2300, 30, { pop: 5 }], ['Gaseosa lima 500 ml', 1800, 1150, 24, { pop: 4 }], ['Agua sin gas 500 ml', 1100, 600, 60, { pop: 7 }],
        ['Agua con gas 500 ml', 1100, 600, 24], ['Jugo de naranja 1 L', 2600, 1800, 10, { vence: 25 }], ['Energizante 250 ml', 2900, 1900, 24, { pop: 4 }], ['Cerveza rubia lata 473 ml', 2200, 1450, 48, { pop: 6 }], ['Hielo 2 kg', 2500, 1400, null],
      ] },
      { nombre: 'Snacks', proveedor: 'Distribuidora Dulce Norte', productos: [
        ['Papas fritas 85 g', 2400, 1600, 24, { pop: 5, vence: 70 }], ['Palitos salados 120 g', 1700, 1050, 15, { vence: 70 }], ['Maní salado 100 g', 1500, 900, 18], ['Galletitas dulces surtidas', 2300, 1550, 14, { vence: 100 }], ['Galletitas de agua', 1600, 1050, 16],
        ['Sándwich de miga x2', 3900, 2500, 10, { pop: 5, vence: 3 }],
      ] },
      { nombre: 'Varios', proveedor: null, productos: [
        ['Encendedor', 1200, 650, 25, { pop: 4 }], ['Pilas AA x2', 2900, 1800, 10], ['Pañuelos descartables', 800, 450, 20], ['Preservativos x3', 3200, 2000, 12], ['Fósforos', 600, 350, 20], ['Fotocopia', 150, 40, null, { pop: 2 }],
      ] },
    ],
  },
  {
    rubro: 'almacen', nombre: 'Almacén Don Tito', direccion: 'Calle Falsa 202', equipo: ['Héctor Villalba', 'Marisa Leiva'],
    porDia: 18, renglones: 3, horario: PARTIDO, cierra: [0], alquiler: 420000, medidas: [0.1, 0.15, 0.2, 0.25, 0.3, 0.5], leyenda: 'Gracias, vecino.',
    categorias: [
      { nombre: 'Almacén', proveedor: 'Mayorista El Trébol', productos: [
        ['Yerba 500 g', 3200, 2350, 24, { pop: 5 }], ['Yerba 1 kg', 5900, 4400, 18, { pop: 5 }], ['Azúcar 1 kg', 1500, 1100, 30, { pop: 6 }], ['Fideos tirabuzón 500 g', 1400, 950, 24, { pop: 5 }], ['Arroz largo fino 1 kg', 2100, 1500, 20, { pop: 4 }],
        ['Aceite de girasol 900 ml', 3300, 2500, 18, { pop: 4 }], ['Harina 000 1 kg', 1250, 850, 24, { pop: 4 }], ['Puré de tomate 520 g', 1150, 780, 24, { pop: 4 }], ['Sal fina 500 g', 900, 560, 12], ['Café molido 250 g', 5200, 3800, 10], ['Mermelada de durazno', 2700, 1850, 10], ['Atún en lata', 3100, 2250, 14],
      ] },
      { nombre: 'Lácteos', proveedor: 'Lácteos del Alto', productos: [
        ['Leche entera 1 L', 1700, 1300, 36, { pop: 9, vence: 14 }], ['Yogur bebible 1 L', 2600, 1850, 12, { pop: 4, vence: 18 }], ['Queso crema 290 g', 3500, 2550, 8, { vence: 30 }], ['Manteca 200 g', 3100, 2300, 10, { vence: 45 }], ['Dulce de leche 400 g', 3300, 2350, 12, { vence: 90 }],
      ] },
      { nombre: 'Fiambres', proveedor: 'Fiambres San Roque', productos: [
        ['Jamón cocido', 14500, 9800, 9, { u: 'KG', pop: 7, vence: 20 }], ['Queso en barra', 11900, 8100, 8, { u: 'KG', pop: 7, vence: 30 }], ['Salame', 17800, 12300, 4, { u: 'KG', vence: 60 }], ['Mortadela', 7900, 5200, 6, { u: 'KG', vence: 20 }], ['Queso cremoso', 9800, 6900, 8, { u: 'KG', pop: 5, vence: 12 }],
      ] },
      { nombre: 'Limpieza', proveedor: 'Mayorista El Trébol', productos: [
        ['Lavandina 1 L', 1500, 950, 14], ['Detergente 500 ml', 2100, 1400, 12], ['Jabón en polvo 800 g', 4300, 3000, 10], ['Papel higiénico x4', 2800, 1950, 18, { pop: 4 }], ['Rollo de cocina x3', 2900, 2000, 12], ['Esponja', 700, 380, 20],
      ] },
    ],
  },
  {
    rubro: 'super', nombre: 'Súper Avenida', direccion: 'Av. de Prueba 1500', equipo: ['Graciela Montiel', 'Tomás Rivero', 'Yamila Cáceres', 'Ezequiel Bravo'],
    porDia: 34, renglones: 4, horario: CORRIDO, alquiler: 1900000, medidas: [0.2, 0.3, 0.5, 0.75, 1, 1.5, 2], puestos: ['Caja 2', 'Caja 3'], leyenda: 'Cambios con este ticket, dentro de los 15 días.',
    promos: [
      { nombre: '3x2 en fideos', lleva: 3, paga: 2, combina: true, productos: ['Fideos tirabuzón 500 g', 'Fideos spaghetti 500 g'] },
      { nombre: '40% en la segunda bebida', lleva: 2, paga: 1, descuento: 40, combina: true, categorias: ['Bebidas'], dias: [3, 4] },
    ],
    cupon: { codigo: 'SUPER2000', monto: 2000, minimo: 20000 },
    categorias: [
      { nombre: 'Almacén', proveedor: 'Mayorista Central', productos: [
        ['Yerba 1 kg', 5700, 4300, 60, { pop: 5 }], ['Azúcar 1 kg', 1450, 1080, 80, { pop: 6 }], ['Fideos tirabuzón 500 g', 1350, 920, 80, { pop: 6 }], ['Fideos spaghetti 500 g', 1350, 920, 80, { pop: 5 }], ['Arroz largo fino 1 kg', 2000, 1450, 60, { pop: 5 }],
        ['Aceite de girasol 1,5 L', 5200, 3950, 40, { pop: 5 }], ['Harina 000 1 kg', 1200, 830, 60, { pop: 4 }], ['Puré de tomate 520 g', 1100, 760, 70, { pop: 5 }], ['Galletitas de agua x3', 2900, 2050, 40, { pop: 4 }], ['Café molido 500 g', 9400, 7000, 20], ['Mayonesa 475 g', 2900, 2000, 30],
      ] },
      { nombre: 'Lácteos', proveedor: 'Lácteos del Alto', productos: [
        ['Leche entera 1 L', 1650, 1280, 120, { pop: 10, vence: 14 }], ['Yogur firme x4', 3400, 2450, 30, { pop: 4, vence: 20 }], ['Queso rallado 40 g', 1500, 1020, 40, { vence: 90 }], ['Manteca 200 g', 3000, 2250, 24, { vence: 45 }], ['Crema 200 ml', 2200, 1600, 24, { vence: 16 }],
      ] },
      { nombre: 'Fiambres', proveedor: 'Fiambres San Roque', productos: [
        ['Jamón cocido', 13900, 9600, 14, { u: 'KG', pop: 6, vence: 20 }], ['Queso en barra', 11500, 8000, 14, { u: 'KG', pop: 6, vence: 30 }], ['Salame', 17200, 12100, 6, { u: 'KG', vence: 60 }],
      ] },
      { nombre: 'Verdulería', proveedor: 'Mercado de frutas', productos: [
        ['Papa', 1100, 620, 80, { u: 'KG', pop: 7 }], ['Cebolla', 1300, 760, 50, { u: 'KG', pop: 6 }], ['Tomate', 2600, 1600, 40, { u: 'KG', pop: 6 }], ['Banana', 2200, 1350, 40, { u: 'KG', pop: 6 }], ['Manzana roja', 2900, 1850, 30, { u: 'KG', pop: 4 }],
      ] },
      { nombre: 'Carnicería', proveedor: 'Frigorífico del Este', productos: [
        ['Carne picada', 10900, 7900, 30, { u: 'KG', pop: 6 }], ['Milanesa de nalga', 15900, 11800, 25, { u: 'KG', pop: 5 }], ['Pata y muslo', 4900, 3300, 40, { u: 'KG', pop: 6 }],
      ] },
      { nombre: 'Bebidas', proveedor: 'Bebidas del Litoral', productos: [
        ['Gaseosa cola 2,25 L', 4400, 3100, 72, { pop: 8 }], ['Agua mineral 2 L', 1700, 1050, 60, { pop: 6 }], ['Cerveza rubia 1 L', 3900, 2700, 48, { pop: 5 }], ['Vino tinto 750 ml', 5200, 3600, 30], ['Jugo en polvo', 450, 260, 150, { pop: 5 }],
      ] },
      { nombre: 'Congelados', proveedor: 'Mayorista Central', productos: [['Hamburguesas x4', 5900, 4200, 24, { pop: 4, vence: 90 }], ['Papas prefritas 1 kg', 5400, 3800, 20, { vence: 120 }], ['Helado 1 L', 6900, 4700, 12, { vence: 150 }]] },
      { nombre: 'Limpieza', proveedor: 'Mayorista Central', productos: [['Lavandina 2 L', 2400, 1600, 30], ['Detergente 750 ml', 2900, 1950, 30], ['Jabón líquido 3 L', 9900, 7100, 16], ['Papel higiénico x12', 7900, 5600, 30, { pop: 4 }]] },
    ],
  },
  {
    rubro: 'carniceria', nombre: 'Carnicería El Gaucho', direccion: 'Calle Falsa 340', equipo: ['Rubén Acosta', 'Maxi Ferreyra'],
    porDia: 20, renglones: 2, horario: PARTIDO, cierra: [0], alquiler: 520000, medidas: [0.5, 0.75, 1, 1.2, 1.5, 2, 2.5], leyenda: 'Carne fresca todos los días.',
    mermas: ['Recorte', 'Hueso y grasa', 'Pasado de fecha'],
    desposte: { nombre: 'Media res', categoria: 'Vacuno', kilos: 105, costo: 8200, rinde: { Asado: 0.14, 'Vacío': 0.05, Matambre: 0.02, Nalga: 0.07, 'Bola de lomo': 0.06, Cuadril: 0.05, Lomo: 0.02, 'Bife ancho': 0.09, Paleta: 0.09, 'Carne picada': 0.13, Osobuco: 0.06 } },
    categorias: [
      { nombre: 'Vacuno', proveedor: null, productos: [
        ['Asado', 14500, 9000, 30, { u: 'KG', pop: 9, mayor: 12800 }], ['Vacío', 17900, 11000, 9, { u: 'KG', pop: 6, mayor: 15900 }], ['Matambre', 16500, 10200, 4, { u: 'KG' }], ['Nalga', 16900, 10400, 14, { u: 'KG', pop: 6, mayor: 14900 }],
        ['Bola de lomo', 15900, 9800, 12, { u: 'KG', pop: 5, mayor: 13900 }], ['Cuadril', 16400, 10100, 10, { u: 'KG', pop: 4 }], ['Lomo', 24500, 15200, 4, { u: 'KG' }], ['Bife ancho', 13900, 8600, 18, { u: 'KG', pop: 5 }],
        ['Paleta', 13200, 8100, 18, { u: 'KG', pop: 5, mayor: 11500 }], ['Carne picada', 10900, 6700, 26, { u: 'KG', pop: 9, mayor: 9400 }], ['Osobuco', 8900, 5500, 12, { u: 'KG' }],
      ] },
      { nombre: 'Pollo', proveedor: 'Avícola Santa Rita', productos: [['Pollo entero', 5200, 3500, 45, { u: 'KG', pop: 7, mayor: 4600 }], ['Pata y muslo', 4900, 3200, 35, { u: 'KG', pop: 6, mayor: 4300 }], ['Suprema', 9900, 6900, 25, { u: 'KG', pop: 7 }], ['Alitas', 3900, 2400, 12, { u: 'KG' }]] },
      { nombre: 'Cerdo', proveedor: 'Granja Los Aromos', productos: [['Bondiola', 11900, 8200, 14, { u: 'KG', pop: 5 }], ['Costillas de cerdo', 10400, 7100, 14, { u: 'KG', pop: 4 }], ['Pechito de cerdo', 9900, 6700, 16, { u: 'KG', pop: 5 }]] },
      { nombre: 'Pescado', proveedor: 'Pescados del Puerto', productos: [['Filet de merluza', 11900, 8300, 10, { u: 'KG', pop: 3 }]] },
      { nombre: 'Preparados', proveedor: 'Granja Los Aromos', productos: [['Chorizo parrillero', 9800, 6400, 20, { u: 'KG', pop: 7 }], ['Morcilla', 6900, 4300, 10, { u: 'KG', pop: 4 }], ['Milanesas preparadas', 13900, 9300, 14, { u: 'KG', pop: 5 }], ['Carbón 4 kg', 4900, 3100, 25, { pop: 4 }]] },
    ],
  },
  {
    rubro: 'verduleria', nombre: 'Verdulería La Huerta', direccion: 'Calle Falsa 415', equipo: ['Silvia Cardozo', 'Iván Ledesma'],
    porDia: 22, renglones: 4, horario: PARTIDO, alquiler: 300000, medidas: [0.25, 0.5, 1, 1.5, 2, 3], leyenda: 'Fresco del día.', mermas: ['Se pudrió', 'Golpeado', 'Quedó de ayer'],
    categorias: [
      { nombre: 'Verdura', proveedor: 'Mercado Concentrador, puesto 14', productos: [
        ['Papa', 1100, 600, 100, { u: 'KG', pop: 9 }], ['Papa negra', 1400, 800, 40, { u: 'KG', pop: 4 }], ['Cebolla', 1300, 740, 60, { u: 'KG', pop: 8 }], ['Zanahoria', 1200, 680, 40, { u: 'KG', pop: 6 }], ['Tomate perita', 2600, 1550, 45, { u: 'KG', pop: 8 }],
        ['Morrón rojo', 4900, 3100, 14, { u: 'KG', pop: 4 }], ['Zapallo anco', 1500, 850, 40, { u: 'KG', pop: 5 }], ['Berenjena', 2300, 1350, 14, { u: 'KG' }], ['Lechuga', 3200, 1900, 14, { u: 'KG', pop: 6 }],
        ['Acelga (atado)', 1800, 1000, 15, { pop: 4 }], ['Perejil (atado)', 700, 300, 20, { pop: 4 }], ['Choclo', 900, 480, 40, { pop: 4 }], ['Ajo (cabeza)', 800, 420, 50, { pop: 4 }],
      ] },
      { nombre: 'Fruta', proveedor: 'Frutas Doña Elvira', productos: [
        ['Banana', 2200, 1300, 50, { u: 'KG', pop: 8 }], ['Manzana roja', 2900, 1800, 35, { u: 'KG', pop: 6 }], ['Naranja para jugo', 1400, 780, 60, { u: 'KG', pop: 6 }], ['Mandarina', 1700, 950, 30, { u: 'KG', pop: 4 }], ['Limón', 1900, 1050, 25, { u: 'KG', pop: 5 }],
        ['Durazno', 3400, 2100, 25, { u: 'KG', pop: 5 }], ['Uva', 4200, 2700, 16, { u: 'KG', pop: 3 }], ['Sandía', 1200, 650, 80, { u: 'KG', pop: 4 }], ['Ananá', 3500, 2100, 15], ['Palta', 1600, 950, 40, { pop: 4 }],
      ] },
      { nombre: 'Otros', proveedor: 'Granja Los Aromos', productos: [['Huevos (docena)', 4200, 2900, 25, { pop: 7 }], ['Maple de huevos', 9900, 7100, 10, { pop: 4 }], ['Bolsa de carbón 4 kg', 4900, 3100, 12], ['Miel 500 g', 6500, 4300, 8]] },
    ],
  },
  {
    rubro: 'fiambreria', nombre: 'Fiambrería y Dietética San Telmo', direccion: 'Pasaje de Prueba 55', equipo: ['Norma Zárate', 'Pablo Quiroga'],
    porDia: 15, renglones: 3, horario: PARTIDO, cierra: [0], alquiler: 450000, medidas: [0.1, 0.15, 0.2, 0.25, 0.3, 0.5], leyenda: 'Cortamos en el momento.',
    categorias: [
      { nombre: 'Fiambres', proveedor: 'Fiambres San Roque', productos: [
        ['Jamón cocido natural', 16900, 11500, 12, { u: 'KG', pop: 8, vence: 20 }], ['Jamón crudo', 38900, 27000, 5, { u: 'KG', pop: 4, vence: 90 }], ['Salame de campo', 21900, 14800, 6, { u: 'KG', pop: 6, vence: 60 }], ['Mortadela con pistacho', 13900, 9200, 5, { u: 'KG', vence: 20 }], ['Bondiola curada', 32900, 22500, 4, { u: 'KG', vence: 80 }], ['Lomo ahumado', 19900, 13400, 4, { u: 'KG', vence: 30 }],
      ] },
      { nombre: 'Quesos', proveedor: 'Quesería La Colonia', productos: [
        ['Queso en barra', 12900, 8800, 14, { u: 'KG', pop: 8, vence: 30 }], ['Queso cremoso', 10900, 7600, 12, { u: 'KG', pop: 6, vence: 12 }], ['Queso azul', 21900, 15100, 4, { u: 'KG', vence: 25 }], ['Sardo', 19900, 13700, 6, { u: 'KG', pop: 4, vence: 90 }], ['Provolone', 18900, 13000, 5, { u: 'KG', vence: 90 }],
      ] },
      { nombre: 'Dietética', proveedor: 'Semillas del Valle', productos: [
        ['Almendras', 24900, 16800, 6, { u: 'KG', pop: 5, vence: 150 }], ['Nueces', 21900, 14500, 6, { u: 'KG', pop: 5, vence: 120 }], ['Mix de frutos secos', 17900, 11700, 8, { u: 'KG', pop: 6, vence: 120 }], ['Avena arrollada', 3900, 2300, 15, { u: 'KG', pop: 4 }], ['Granola', 9900, 6300, 10, { u: 'KG', pop: 5, vence: 60 }], ['Semillas de chía', 11900, 7600, 5, { u: 'KG' }], ['Lentejas', 4200, 2700, 12, { u: 'KG' }],
      ] },
      { nombre: 'Por unidad', proveedor: 'Quesería La Colonia', productos: [['Aceitunas verdes 300 g', 3900, 2600, 18, { pop: 4 }], ['Pan de campo', 3500, 2100, 12, { pop: 6, vence: 4 }], ['Galletas de arroz', 2100, 1350, 20], ['Miel 500 g', 6900, 4600, 10], ['Vino tinto 750 ml', 7900, 5300, 12]] },
    ],
  },
  {
    rubro: 'panaderia', nombre: 'Panadería La Espiga', direccion: 'Av. de Prueba 720', equipo: ['Elena Brítez', 'Julián Maidana', 'Rocío Sanabria'],
    porDia: 28, renglones: 2, horario: [[7, 13], [16, 20.5]], cierra: [1], alquiler: 480000, medidas: [0.25, 0.5, 0.75, 1, 1.5], leyenda: 'Horneado hoy.', mermas: ['Quedó del día', 'Se quemó', 'Se cayó'],
    categorias: [
      { nombre: 'Pan', proveedor: null, productos: [['Pan francés', 2900, 1300, null, { u: 'KG', pop: 10 }], ['Pan de campo', 3600, 1700, null, { u: 'KG', pop: 4 }], ['Pan rallado', 2600, 1200, null, { u: 'KG' }], ['Pan lactal', 3400, 1700, null, { pop: 4 }], ['Pebete', 600, 260, null, { docena: 6200, pop: 4 }]] },
      { nombre: 'Facturas', proveedor: null, productos: [['Medialuna de manteca', 900, 380, null, { docena: 9000, pop: 10 }], ['Medialuna de grasa', 800, 330, null, { docena: 8000, pop: 6 }], ['Vigilante', 850, 350, null, { docena: 8600, pop: 3 }], ['Cañoncito de dulce de leche', 1100, 480, null, { docena: 11000, pop: 5 }], ['Berlinesa', 1100, 470, null, { docena: 11000, pop: 4 }]] },
      { nombre: 'Pastelería', proveedor: null, productos: [['Torta de cumpleaños (12 porciones)', 48000, 22000, null, { pop: 0.4 }], ['Tarta de frutilla', 26000, 12000, null, { pop: 1 }], ['Lemon pie', 24000, 10500, null, { pop: 1 }], ['Masas finas', 21900, 9800, null, { u: 'KG', pop: 3 }], ['Porción de torta', 4500, 1900, null, { pop: 3 }]] },
      { nombre: 'Sándwiches', proveedor: null, productos: [['Sándwich de miga', 1500, 700, null, { docena: 15600, pop: 6 }], ['Sándwich de miga especial', 1900, 900, null, { docena: 20000, pop: 3 }]] },
      { nombre: 'Salado', proveedor: null, productos: [['Chipá', 9900, 4600, null, { u: 'KG', pop: 6 }], ['Libritos', 6900, 2900, null, { u: 'KG', pop: 4 }], ['Pizza prepizza', 3200, 1400, null, { pop: 3 }], ['Empanada', 1700, 800, null, { docena: 18000, pop: 4 }]] },
      { nombre: 'Bebidas', proveedor: 'Bebidas del Litoral', productos: [['Gaseosa cola 1,5 L', 3400, 2300, 24, { pop: 4 }], ['Agua sin gas 500 ml', 1100, 600, 24, { pop: 2 }], ['Café para llevar', 1900, 500, null, { pop: 5 }], ['Leche entera 1 L', 1700, 1300, 24, { pop: 3 }]] },
    ],
  },
  {
    rubro: 'bebidas', nombre: 'Vinoteca y Bebidas Malbec', direccion: 'Calle Falsa 610', equipo: ['Gustavo Paredes', 'Antonella Ríos'],
    porDia: 16, renglones: 2, horario: [[10, 13], [17, 23]], cierra: [1], alquiler: 550000, leyenda: 'Beber con moderación. Prohibida su venta a menores de 18 años.',
    categorias: [
      { nombre: 'Cerveza', proveedor: 'Cervecería del Litoral', productos: [
        ['Cerveza rubia 1 L retornable', 3600, 2450, 120, { envase: 900, bulto: [12, 39600], pop: 9 }], ['Cerveza negra 1 L retornable', 4100, 2800, 48, { envase: 900, bulto: [12, 45600], pop: 4 }], ['Cerveza rubia lata 473 ml', 2200, 1450, 144, { bulto: [24, 47000], pop: 8 }], ['Cerveza IPA lata 473 ml', 3500, 2350, 48, { bulto: [24, 76000], pop: 5 }], ['Cerveza sin alcohol lata', 2300, 1550, 24],
      ] },
      { nombre: 'Gaseosas', proveedor: 'Bebidas del Litoral', productos: [['Gaseosa cola 2,25 L', 4400, 3100, 60, { bulto: [6, 24600], pop: 8 }], ['Gaseosa cola 1,25 L retornable', 2700, 1750, 36, { envase: 1200, pop: 4 }], ['Gaseosa lima 2,25 L', 4200, 2950, 36, { bulto: [6, 23400], pop: 5 }], ['Agua mineral 2 L', 1700, 1050, 48, { bulto: [6, 9300], pop: 6 }], ['Soda en sifón', 1900, 1000, 24, { envase: 2500, pop: 3 }], ['Agua tónica 1,5 L', 3300, 2250, 24]] },
      { nombre: 'Vinos', proveedor: 'Bodega Valle Alto', productos: [['Malbec 750 ml', 6900, 4600, 60, { bulto: [6, 37200], pop: 7 }], ['Malbec reserva 750 ml', 14900, 9900, 24, { bulto: [6, 82000], pop: 4 }], ['Cabernet 750 ml', 6900, 4600, 36, { bulto: [6, 37200], pop: 4 }], ['Blanco dulce 750 ml', 5900, 3900, 24, { pop: 3 }], ['Espumante extra brut', 11900, 7900, 30, { bulto: [6, 65000], pop: 5 }]] },
      { nombre: 'Destilados', proveedor: 'Distribuidora La Barra', productos: [['Fernet 750 ml', 13900, 9700, 30, { pop: 7 }], ['Gin 750 ml', 15900, 10800, 12, { pop: 4 }], ['Vodka 750 ml', 11900, 8000, 12], ['Whisky 750 ml', 32900, 23000, 6, { pop: 1.5 }], ['Aperitivo 750 ml', 8900, 6000, 18, { pop: 4 }]] },
      { nombre: 'Extras', proveedor: 'Distribuidora La Barra', productos: [['Hielo 4 kg', 4200, 2300, 30, { pop: 6 }], ['Vasos descartables x50', 3900, 2500, 15], ['Papas fritas 500 g', 7900, 5400, 15, { pop: 3 }], ['Descorchador', 4900, 2900, 8, { pop: 1 }]] },
    ],
  },
  {
    rubro: 'ferreteria', nombre: 'Ferretería El Tornillo', direccion: 'Av. de Prueba 2210', equipo: ['Oscar Medina', 'Cristian Vallejos'],
    porDia: 14, renglones: 2, horario: PARTIDO, cierra: [0], alquiler: 600000, medidas: [1, 2, 3, 5, 10, 15, 25], leyenda: 'Cambios con ticket, dentro de los 10 días.',
    categorias: [
      { nombre: 'Electricidad', proveedor: 'Eléctrica Central', productos: [
        ['Cable de 2 x 1,5 mm', 1450, 880, 200, { u: 'M', mayor: 1250, pop: 5 }], ['Cable de 1 x 2,5 mm', 1150, 700, 300, { u: 'M', mayor: 990, pop: 5 }], ['Lámpara LED 9 W', 2400, 1450, 60, { mayor: 2050, pop: 6 }], ['Tomacorriente doble', 4900, 3100, 30, { mayor: 4200, pop: 4 }], ['Llave térmica 20 A', 9900, 6500, 15, { mayor: 8600 }], ['Cinta aisladora', 1600, 900, 40, { pop: 5 }], ['Zapatilla de 5 tomas', 12900, 8300, 12],
      ] },
      { nombre: 'Fijaciones', proveedor: 'Bulonera Norte', productos: [
        ['Clavos de 2"', 5900, 3600, 25, { u: 'KG', mayor: 5100, pop: 4 }], ['Alambre galvanizado', 7200, 4500, 30, { u: 'KG', mayor: 6300, pop: 3 }], ['Tornillo autoperforante (x100)', 6900, 4200, 30, { mayor: 5900, pop: 5 }], ['Tarugo 8 mm (x50)', 3200, 1800, 40, { pop: 5 }], ['Tornillo con tuerca 1/4"', 250, 110, 600, { mayor: 190, pop: 4 }], ['Silicona transparente', 6400, 4100, 25, { pop: 5 }],
      ] },
      { nombre: 'Plomería', proveedor: 'Sanitarios Paraná', productos: [['Caño de PVC 40 mm', 3900, 2400, 60, { u: 'M', mayor: 3400, pop: 3 }], ['Manguera reforzada 1/2"', 2300, 1350, 100, { u: 'M', pop: 4 }], ['Llave de paso 1/2"', 11900, 7600, 14], ['Cinta de teflón', 900, 420, 80, { pop: 6 }], ['Canilla para lavadero', 18900, 12200, 10], ['Flexible 1/2" x 40 cm', 5900, 3600, 20, { pop: 3 }]] },
      { nombre: 'Obra', proveedor: 'Corralón del Sur', productos: [['Cemento 25 kg', 9800, 7600, 80, { mayor: 9200, pop: 6 }], ['Cal hidratada 25 kg', 6900, 5200, 50, { mayor: 6400, pop: 4 }], ['Arena (bolsón chico)', 5900, 3700, 40, { pop: 3 }], ['Hierro del 8 (barra 12 m)', 15900, 12100, 40, { mayor: 14900, pop: 3 }], ['Ladrillo hueco 12', 890, 610, 800, { mayor: 820, pop: 2 }]] },
      { nombre: 'Pinturería', proveedor: 'Pinturas del Centro', productos: [['Látex interior 20 L', 89900, 63000, 8, { mayor: 82000, pop: 2 }], ['Látex interior 4 L', 23900, 16200, 15, { pop: 3 }], ['Rodillo de lana', 7900, 4800, 18, { pop: 3 }], ['Pincel n.º 15', 3900, 2200, 24, { pop: 4 }], ['Lija al agua', 900, 450, 100, { pop: 4 }]] },
    ],
  },
  {
    rubro: 'libreria', nombre: 'Librería y Bazar Papelito', direccion: 'Calle Falsa 88', equipo: ['Verónica Aranda', 'Luciano Prieto'],
    porDia: 15, renglones: 2, horario: PARTIDO, cierra: [0], alquiler: 340000, medidas: [0.5, 1, 1.5, 2, 3, 5], leyenda: '¡Gracias por elegirnos!',
    categorias: [
      { nombre: 'Escolar', proveedor: 'Papelera del Centro', productos: [['Cuaderno tapa dura', 6900, 4300, 40, { pop: 6 }], ['Repuesto de hojas rayadas', 8900, 5900, 25, { pop: 4 }], ['Lápiz negro', 600, 290, 120, { pop: 6 }], ['Lapicera azul', 900, 450, 120, { pop: 8 }], ['Goma de borrar', 500, 230, 80, { pop: 4 }], ['Lápices de colores x12', 7900, 4900, 25, { pop: 4 }], ['Marcadores x10', 8900, 5600, 20], ['Adhesivo en barra', 2400, 1400, 40, { pop: 5 }], ['Tijera escolar', 2900, 1700, 20], ['Cartuchera', 12900, 7800, 12, { pop: 2 }]] },
      { nombre: 'Papel', proveedor: 'Papelera del Centro', productos: [['Resma A4', 11900, 8400, 40, { pop: 5 }], ['Cartulina', 900, 430, 100, { pop: 5 }], ['Papel afiche', 700, 320, 80, { pop: 3 }], ['Papel de regalo', 1900, 850, 60, { u: 'M', pop: 5 }], ['Papel contact', 4200, 2500, 40, { u: 'M', pop: 4 }], ['Cinta de tela', 750, 330, 100, { u: 'M', pop: 3 }], ['Fotocopia', 150, 40, null, { pop: 7 }], ['Impresión color', 600, 200, null, { pop: 4 }]] },
      { nombre: 'Bazar', proveedor: 'Bazar Mayorista Sol', productos: [['Vaso de vidrio', 1900, 1050, 48, { pop: 3 }], ['Taza de cerámica', 5900, 3400, 24, { pop: 3 }], ['Fuente para horno', 16900, 10600, 8, { pop: 1.5 }], ['Repasador', 2900, 1600, 30, { pop: 4 }], ['Botella térmica 500 ml', 21900, 14000, 10, { pop: 2 }], ['Vela aromática', 7900, 4500, 15, { pop: 3 }]] },
      { nombre: 'Limpieza', proveedor: 'Bazar Mayorista Sol', productos: [['Escoba', 6900, 4200, 12, { pop: 2 }], ['Trapo de piso', 2100, 1150, 30, { pop: 4 }], ['Desodorante de ambiente', 3400, 2200, 20, { pop: 3 }], ['Bolsas de residuo x30', 2900, 1800, 30, { pop: 4 }]] },
    ],
  },
  {
    rubro: 'ropa', nombre: 'Nómade Ropa y Calzado', direccion: 'Peatonal de Prueba 33', equipo: ['Carla Insaurralde', 'Abril Fretes'],
    porDia: 8, renglones: 1.6, horario: PARTIDO, cierra: [0], alquiler: 700000, leyenda: 'Cambios con ticket y etiqueta, dentro de los 30 días.',
    categorias: [
      { nombre: 'Remeras', proveedor: 'Textil Oeste', productos: [['Remera lisa', 17900, 8900, 5, { talles: ['S', 'M', 'L', 'XL'], colores: ['Blanco', 'Negro', 'Verde'], pop: 8 }], ['Remera estampada', 22900, 11500, 4, { talles: ['S', 'M', 'L'], colores: ['Negro', 'Crudo'], pop: 6 }], ['Musculosa morley', 14900, 7200, 5, { talles: ['S', 'M', 'L'], colores: ['Blanco', 'Negro'], pop: 6 }]] },
      { nombre: 'Pantalones', proveedor: 'Textil Oeste', productos: [['Jean recto', 49900, 26000, 3, { talles: ['36', '38', '40', '42', '44'], pop: 6 }], ['Bermuda de gabardina', 36900, 18900, 3, { talles: ['38', '40', '42', '44'], colores: ['Beige', 'Azul'], pop: 6 }], ['Jogging', 34900, 17500, 4, { talles: ['S', 'M', 'L', 'XL'], colores: ['Gris', 'Negro'], pop: 4 }]] },
      { nombre: 'Vestidos', proveedor: 'Showroom Amapola', productos: [['Vestido de verano', 45900, 23500, 3, { talles: ['S', 'M', 'L'], colores: ['Coral', 'Celeste'], pop: 6 }], ['Pollera midi', 32900, 16500, 3, { talles: ['S', 'M', 'L'], pop: 3 }]] },
      { nombre: 'Calzado', proveedor: 'Calzados del Norte', productos: [['Zapatillas urbanas', 79900, 45000, 2, { talles: ['36', '37', '38', '39', '40', '41', '42'], colores: ['Blanco', 'Negro'], pop: 5 }], ['Ojotas', 14900, 7400, 4, { talles: ['36', '38', '40', '42'], pop: 6 }], ['Sandalia de cuero', 52900, 28900, 2, { talles: ['36', '37', '38', '39'], pop: 3 }]] },
      { nombre: 'Accesorios', proveedor: 'Showroom Amapola', productos: [['Gorra', 15900, 7800, 20, { pop: 5 }], ['Cinturón de cuero', 21900, 11200, 12, { pop: 3 }], ['Medias x3', 8900, 4200, 40, { pop: 6 }], ['Riñonera', 24900, 12900, 10, { pop: 3 }]] },
    ],
  },
  {
    rubro: 'petshop', nombre: 'Pet Shop Huellitas', direccion: 'Calle Falsa 905', equipo: ['Florencia Almirón', 'Damián Escobar'],
    porDia: 13, renglones: 1.8, horario: PARTIDO, cierra: [0], alquiler: 390000, medidas: [0.5, 1, 1.5, 2, 3], leyenda: 'Gracias de parte de tu mascota.',
    categorias: [
      { nombre: 'Alimento en bolsa', proveedor: 'Distribuidora Animalia', productos: [
        ['Alimento perro adulto 15 kg', 42900, 31500, 16, { suelto: ['Alimento perro adulto suelto', 15], vence: 200, pop: 5 }], ['Alimento perro cachorro 15 kg', 49900, 37000, 8, { suelto: ['Alimento cachorro suelto', 15], vence: 200, pop: 3 }],
        ['Alimento gato adulto 10 kg', 45900, 33900, 10, { suelto: ['Alimento gato suelto', 10], vence: 180, pop: 4 }], ['Alimento perro raza chica 3 kg', 15900, 11200, 12, { vence: 180, pop: 4 }],
      ] },
      { nombre: 'Alimento suelto', proveedor: null, productos: [['Alimento perro adulto suelto', 3600, 2100, 30, { u: 'KG', pop: 9 }], ['Alimento cachorro suelto', 4200, 2470, 20, { u: 'KG', pop: 5 }], ['Alimento gato suelto', 5600, 3390, 18, { u: 'KG', pop: 7 }]] },
      { nombre: 'Sanitarios', proveedor: 'Distribuidora Animalia', productos: [['Piedras sanitarias 4 kg', 6900, 4400, 30, { pop: 7 }], ['Bolsitas para paseo x60', 3900, 2100, 25, { pop: 4 }], ['Pañales de entrenamiento x30', 19900, 13200, 10, { pop: 2 }]] },
      { nombre: 'Salud', proveedor: 'Veterinaria Mayorista Sur', productos: [['Pipeta perro 10 a 20 kg', 11900, 7900, 25, { vence: 160, pop: 6 }], ['Pipeta gato', 9900, 6500, 20, { vence: 160, pop: 5 }], ['Antiparasitario en comprimidos', 7900, 5100, 20, { vence: 45, pop: 4 }], ['Champú para perros', 8900, 5700, 14, { vence: 150, pop: 3 }]] },
      { nombre: 'Accesorios', proveedor: 'Veterinaria Mayorista Sur', productos: [['Correa', 12900, 7100, 12, { pop: 3 }], ['Collar regulable', 7900, 4200, 18, { pop: 3 }], ['Pelota de goma', 4900, 2600, 24, { pop: 4 }], ['Cama mediana', 39900, 24500, 5, { pop: 1 }], ['Comedero de acero', 9900, 5800, 12, { pop: 2 }], ['Lata de alimento húmedo', 3400, 2250, 48, { vence: 40, pop: 6 }]] },
    ],
  },
  {
    rubro: 'celulares', nombre: 'TecnoPunto Celulares', direccion: 'Peatonal de Prueba 120', equipo: ['Matías Gauna', 'Sol Espíndola'],
    porDia: 7, renglones: 1.5, horario: PARTIDO, cierra: [0], alquiler: 650000, leyenda: 'Garantía con este ticket y el número de serie.',
    categorias: [
      { nombre: 'Celulares', proveedor: 'Importadora Digital', productos: [['Celular 128 GB negro', 389000, 298000, 6, { serie: true, pop: 3 }], ['Celular 128 GB azul', 389000, 298000, 5, { serie: true, pop: 2 }], ['Celular 256 GB', 569000, 442000, 4, { serie: true, pop: 1.5 }], ['Celular reacondicionado', 259000, 189000, 4, { serie: true, pop: 1.5 }]] },
      { nombre: 'Audio', proveedor: 'Importadora Digital', productos: [['Auriculares inalámbricos', 39900, 24500, 15, { serie: true, pop: 4 }], ['Auriculares con cable', 12900, 6900, 25, { pop: 5 }], ['Parlante portátil', 54900, 34500, 8, { serie: true, pop: 2 }]] },
      { nombre: 'Accesorios', proveedor: 'Accesorios Express', productos: [['Funda de silicona', 9900, 3900, 60, { pop: 9 }], ['Vidrio templado', 7900, 2400, 80, { pop: 9 }], ['Cargador rápido 20 W', 24900, 13500, 20, { pop: 5 }], ['Cable USB-C', 9900, 4400, 40, { pop: 7 }], ['Batería portátil 10.000 mAh', 42900, 26900, 10, { serie: true, pop: 3 }], ['Memoria 64 GB', 17900, 10400, 15, { pop: 3 }], ['Soporte para auto', 14900, 7600, 12, { pop: 3 }]] },
      { nombre: 'Servicio', proveedor: null, productos: [['Cambio de pantalla', 95000, 58000, null, { pop: 2 }], ['Cambio de batería', 48000, 27000, null, { pop: 2 }], ['Diagnóstico', 12000, 0, null, { pop: 2 }], ['Colocación de vidrio', 3000, 0, null, { pop: 3 }]] },
    ],
  },
];
