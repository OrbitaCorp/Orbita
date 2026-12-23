// ─── Los datos de ejemplo de la demostración ────────────────────────────────
//
// Lo que ve la cuenta de demostración (rol REVISOR, ver ./modo.ts) en lugar de
// los negocios de verdad. TODO lo de este archivo es inventado, a propósito:
//
//   - Los nombres de negocios y de personas no son de clientes ni de nadie del
//     equipo. Si un nombre nuevo se parece al de un negocio real, se cambia.
//   - Los correos son solo `@ejemplo.com` y los dominios propios cuelgan de
//     `ejemplo.com`: no se le puede escribir a nadie por error.
//   - Los subdominios terminan en `-ejemplo`. La ficha de un negocio enlaza a
//     `<subdominio>.orbita.site`: con ese final el enlace no cae en la tienda de
//     un cliente, ni hoy ni cuando alguien elija un nombre parecido.
//   - Los teléfonos llevan 0000 en el medio: un número así no existe, así que
//     el enlace para llamar no le suena a nadie.
//   - La plata está en pesos, con los precios de lista de los planes.
//
// Acá no hay fechas: hay "hace cuántos días". Las fechas se calculan al
// contestar cada pedido (./negocios.ts), así los gráficos y los "hace 2 horas"
// se ven vivos el día que sea. Tampoco hay totales escritos a mano: los
// pedidos, las ventas y los clientes de cada negocio salen de su `ritmo` con
// una cuenta que da siempre lo mismo, y de ahí se arman el resumen, la lista y
// la ficha. Por eso los números coinciden entre pantallas.
//
// Si se cambia algo de acá, `pnpm exec vitest run src/lib/platform` revisa que
// no se haya colado un correo de otro dominio ni el nombre de un negocio real.

import type { BusinessStatus, ModuloNegocio, SupportCategory, SupportRequestStatus } from '../api'

// ─── El equipo de Órbita de la demostración ─────────────────────────────────
// Quienes firman las respuestas de Soporte y las acciones sobre los negocios.

export const EQUIPO_DE_EJEMPLO = {
  soporte: { name: 'Paula Miño', email: 'paula.mino@ejemplo.com', cargo: 'Soporte' },
  operaciones: { name: 'Tomás Aguirre', email: 'tomas.aguirre@ejemplo.com', cargo: 'Atención a clientes' },
} as const

export type PersonaDelEquipo = keyof typeof EQUIPO_DE_EJEMPLO

/** Con quién firma lo que la cuenta de demostración responde en Soporte. */
export const FIRMA_DE_LA_DEMOSTRACION = 'Cuenta de demostración'

// ─── Negocios ───────────────────────────────────────────────────────────────

export type ProductoDeEjemplo = {
  nombre: string
  categoria: string | null
  estado: 'PUBLISHED' | 'DRAFT' | 'OUT_OF_STOCK'
  precio: number
  stock: number
}

/** `hace`: días. El cliente va como en la tienda: nombre e inicial del apellido. */
export type ResenaDeEjemplo = { producto: string; cliente: string; texto: string; hace: number }

export type SuscripcionDeEjemplo =
  | {
      origen: 'PAID'
      estado: 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED'
      /** Lo que paga por mes. */
      monto: number
      /** Hace cuántos días fue el primer cobro. De ahí en más, uno cada 30 días. */
      desdeHace: number
      /** Los últimos cobros que fallaron (pago vencido o suspendida). */
      fallidos?: number
      /** Solo Turnos: el plan por tamaño y si sumó el Avanzado. */
      turnos?: { plan: 'independiente' | 'equipo' | 'centro'; avanzado: boolean }
    }
  | {
      origen: 'COMP'
      estado: 'ACTIVE'
      motivo: string
      cedidaHace: number
      /** En cuántos días vence. */
      venceEn: number
      por: PersonaDelEquipo
    }

export type DominioDeEjemplo = {
  dominio: string
  origen: 'PURCHASED' | 'LINKED'
  estado: 'PENDING' | 'VERIFYING' | 'ACTIVE'
  ssl: 'PROVISIONING' | 'ACTIVE'
  /** En cuántos días vence. Solo los comprados por Órbita vencen. */
  venceEn: number | null
  /** Si Google ya lo verificó en Search Console. */
  google: 'VERIFICADO' | 'PENDIENTE'
}

export type NegocioDeEjemplo = {
  id: string
  nombre: string
  subdominio: string
  modulo: Exclude<ModuloNegocio, 'POS'>
  /** `industry` en la API: el rubro en las tiendas, el módulo en los demás (que llevan el rubro en `subrubros`). */
  rubro: string
  subrubros: string[]
  descripcion: string | null
  modo: 'FULL' | 'SHOWCASE'
  estado: BusinessStatus
  /** Hace cuántos días se dio de alta. */
  creadoHace: number
  /** De prueba del equipo: sigue funcionando, pero va aparte de los reales y no cuenta en el resumen. */
  dePrueba?: true
  /** Oculto de Google y del directorio. */
  oculto?: { motivo: string | null }
  propietario: { nombre: string; email: string; ultimoAccesoHaceHoras: number | null }
  equipo?: { nombre: string; email: string; rol: 'admin' | 'empleado'; ultimoAccesoHaceHoras: number | null }[]
  suscripcion: SuscripcionDeEjemplo | null
  dominio?: DominioDeEjemplo
  /**
   * Cómo se mueve por día: pedidos, lo que sale un pedido promedio y clientes
   * nuevos (solo en Turnos, Gimnasio y Alquileres, que no tienen pedidos: en
   * una tienda los clientes nuevos salen de los pedidos). `hasta`: desde hace
   * cuántos días no se mueve (un negocio pausado).
   */
  ritmo: { pedidos: number; ticket: number; clientes: number; hasta?: number }
  catalogo: ProductoDeEjemplo[]
  resenas: ResenaDeEjemplo[]
  /** Turnos, Gimnasio y Alquileres: con qué palabra busca en Google quien necesita un negocio así ("barbería cerca"). */
  seBusca?: string
  /** Lo que el equipo hizo con este negocio, además de cederle la cortesía (que sale de su suscripción). */
  movimientos?: { accion: string; hace: number; por: PersonaDelEquipo; detalle?: Record<string, string> }[]
}

// Los precios de lista de los planes (apps/api: PLANES_POR_DEFECTO y PRECIOS_TURNOS_POR_DEFECTO).
const BASE = 16_500
const AVANZADO = 21_700
const TURNOS = { independiente: 12_900, equipo: 24_900, equipoProfesionales: 29_900, avanzado: 7_000 }

const SIN_MOVIMIENTO = { pedidos: 0, ticket: 0, clientes: 0 }

export const NEGOCIOS_DE_EJEMPLO: NegocioDeEjemplo[] = [
  // ── Tiendas ───────────────────────────────────────────────────────────────
  {
    id: 'demo-lapacho-deco',
    nombre: 'Lapacho Deco',
    subdominio: 'lapacho-deco-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Hogar / Deco / Bazar',
    subrubros: [],
    descripcion: 'Objetos de diseño, textiles y aromas para la casa.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 412,
    propietario: { nombre: 'Marisol Quintana', email: 'marisol.quintana@ejemplo.com', ultimoAccesoHaceHoras: 3 },
    equipo: [{ nombre: 'Ignacio Rolón', email: 'ignacio.rolon@ejemplo.com', rol: 'empleado', ultimoAccesoHaceHoras: 26 }],
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: AVANZADO, desdeHace: 387 },
    dominio: { dominio: 'lapachodeco.ejemplo.com', origen: 'PURCHASED', estado: 'ACTIVE', ssl: 'ACTIVE', venceEn: 18, google: 'VERIFICADO' },
    ritmo: { pedidos: 3.2, ticket: 38_000, clientes: 0 },
    catalogo: [
      { nombre: 'Almohadón de lino 45×45', categoria: 'Textiles', estado: 'PUBLISHED', precio: 18_900, stock: 24 },
      { nombre: 'Manta tejida de algodón', categoria: 'Textiles', estado: 'PUBLISHED', precio: 46_500, stock: 9 },
      { nombre: 'Lámpara de mesa de mimbre', categoria: 'Iluminación', estado: 'PUBLISHED', precio: 62_000, stock: 5 },
      { nombre: 'Florero de cerámica esmaltada', categoria: 'Deco', estado: 'PUBLISHED', precio: 27_400, stock: 14 },
      { nombre: 'Set de 4 individuales de yute', categoria: 'Mesa', estado: 'PUBLISHED', precio: 21_000, stock: 18 },
      { nombre: 'Espejo redondo con marco de madera', categoria: 'Deco', estado: 'OUT_OF_STOCK', precio: 84_900, stock: 0 },
      { nombre: 'Vela aromática de soja', categoria: 'Aromas', estado: 'PUBLISHED', precio: 9_800, stock: 40 },
      { nombre: 'Canasto de fibras naturales', categoria: 'Organización', estado: 'PUBLISHED', precio: 33_500, stock: 7 },
      { nombre: 'Cuadro botánico enmarcado', categoria: 'Deco', estado: 'DRAFT', precio: 38_000, stock: 3 },
    ],
    resenas: [
      { producto: 'Manta tejida de algodón', cliente: 'Lucía M.', texto: 'Hermosa y bien abrigada. Llegó antes de lo que esperaba.', hace: 3 },
      { producto: 'Lámpara de mesa de mimbre', cliente: 'Fernando R.', texto: 'Tal cual la foto. La luz queda cálida, justo lo que buscaba para el living.', hace: 11 },
      { producto: 'Vela aromática de soja', cliente: 'Agustina P.', texto: 'Rico aroma, aunque dura un poco menos de lo que pensaba.', hace: 26 },
      { producto: 'Almohadón de lino 45×45', cliente: 'Mariela G.', texto: 'Compré cuatro y quedaron bárbaros. Muy buena atención por WhatsApp.', hace: 40 },
    ],
  },
  {
    id: 'demo-yerbal',
    nombre: 'Yerbal Almacén Natural',
    subdominio: 'yerbal-almacen-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Almacén / Dietética',
    subrubros: [],
    descripcion: 'Almacén natural: yerbas, frutos secos, harinas y productos sin TACC.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 301,
    propietario: { nombre: 'Ramiro Benítez', email: 'ramiro.benitez@ejemplo.com', ultimoAccesoHaceHoras: 1 },
    equipo: [
      { nombre: 'Celeste Ayala', email: 'celeste.ayala@ejemplo.com', rol: 'admin', ultimoAccesoHaceHoras: 7 },
      { nombre: 'Matías Godoy', email: 'matias.godoy@ejemplo.com', rol: 'empleado', ultimoAccesoHaceHoras: 50 },
    ],
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: BASE, desdeHace: 276 },
    ritmo: { pedidos: 4.1, ticket: 14_500, clientes: 0 },
    catalogo: [
      { nombre: 'Yerba mate orgánica 500 g', categoria: 'Infusiones', estado: 'PUBLISHED', precio: 6_200, stock: 60 },
      { nombre: 'Mix de frutos secos 250 g', categoria: 'Frutos secos', estado: 'PUBLISHED', precio: 7_900, stock: 35 },
      { nombre: 'Granola artesanal 400 g', categoria: 'Cereales', estado: 'PUBLISHED', precio: 5_400, stock: 28 },
      { nombre: 'Miel de monte 500 g', categoria: 'Dulces', estado: 'PUBLISHED', precio: 8_700, stock: 22 },
      { nombre: 'Harina de almendras 250 g', categoria: 'Harinas', estado: 'PUBLISHED', precio: 9_300, stock: 15 },
      { nombre: 'Aceite de coco 360 ml', categoria: 'Aceites', estado: 'PUBLISHED', precio: 11_800, stock: 12 },
      { nombre: 'Té de hierbas serranas x20', categoria: 'Infusiones', estado: 'PUBLISHED', precio: 3_900, stock: 44 },
      { nombre: 'Pasta de maní sin azúcar 350 g', categoria: 'Untables', estado: 'OUT_OF_STOCK', precio: 4_800, stock: 0 },
      { nombre: 'Semillas de chía 250 g', categoria: 'Semillas', estado: 'PUBLISHED', precio: 2_900, stock: 50 },
      { nombre: 'Barritas de cereal x6', categoria: 'Snacks', estado: 'PUBLISHED', precio: 5_100, stock: 31 },
    ],
    resenas: [
      { producto: 'Yerba mate orgánica 500 g', cliente: 'Jorge S.', texto: 'Suave y rendidora. Ya es la tercera vez que compro.', hace: 5 },
      { producto: 'Granola artesanal 400 g', cliente: 'Carla B.', texto: 'Crocante y no tan dulce, como me gusta.', hace: 19 },
      { producto: 'Miel de monte 500 g', cliente: 'Pablo D.', texto: 'Muy rica. El envío llegó bien embalado.', hace: 33 },
    ],
  },
  {
    id: 'demo-tinta-guarani',
    nombre: 'Tinta Guaraní',
    subdominio: 'tinta-guarani-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Librería',
    subrubros: [],
    descripcion: 'Librería y papelería: útiles, agendas y materiales de arte.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 176,
    propietario: { nombre: 'Elena Vera', email: 'elena.vera@ejemplo.com', ultimoAccesoHaceHoras: 4 },
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: BASE, desdeHace: 151 },
    // Recién vinculado: es el dominio de la consulta de Soporte que sigue abierta.
    dominio: { dominio: 'tintaguarani.ejemplo.com', origen: 'LINKED', estado: 'ACTIVE', ssl: 'PROVISIONING', venceEn: null, google: 'PENDIENTE' },
    ritmo: { pedidos: 2, ticket: 9_800, clientes: 0 },
    catalogo: [
      { nombre: 'Cuaderno tapa dura A5 rayado', categoria: 'Cuadernos', estado: 'PUBLISHED', precio: 7_400, stock: 45 },
      { nombre: 'Set de 12 lápices de colores', categoria: 'Escolar', estado: 'PUBLISHED', precio: 6_900, stock: 30 },
      { nombre: 'Agenda 2027 semanal', categoria: 'Agendas', estado: 'PUBLISHED', precio: 15_800, stock: 20 },
      { nombre: 'Resaltadores pastel x6', categoria: 'Escritura', estado: 'PUBLISHED', precio: 8_200, stock: 26 },
      { nombre: 'Mochila escolar reforzada', categoria: 'Mochilas', estado: 'PUBLISHED', precio: 42_000, stock: 8 },
      { nombre: 'Block de acuarela A4', categoria: 'Artística', estado: 'PUBLISHED', precio: 12_500, stock: 11 },
      { nombre: 'Lapicera de gel negra', categoria: 'Escritura', estado: 'PUBLISHED', precio: 1_900, stock: 120 },
      { nombre: 'Cartuchera de tela', categoria: 'Escolar', estado: 'OUT_OF_STOCK', precio: 9_600, stock: 0 },
    ],
    resenas: [
      { producto: 'Agenda 2027 semanal', cliente: 'Romina A.', texto: 'Linda encuadernación y el papel no traspasa.', hace: 8 },
      { producto: 'Mochila escolar reforzada', cliente: 'Martín L.', texto: 'Resistente. Mi hijo la usa todos los días.', hace: 47 },
    ],
  },
  {
    id: 'demo-nube-de-lana',
    nombre: 'Nube de Lana',
    subdominio: 'nube-de-lana-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Bebés / Maternidad',
    subrubros: [],
    descripcion: 'Ropa y tejidos hechos a mano para bebés.',
    // Vidriera: muestra el catálogo y cierra la venta por WhatsApp, así que no tiene pedidos.
    modo: 'SHOWCASE',
    estado: 'active',
    creadoHace: 122,
    propietario: { nombre: 'Carolina Duarte', email: 'carolina.duarte@ejemplo.com', ultimoAccesoHaceHoras: 30 },
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: BASE, desdeHace: 97 },
    ritmo: SIN_MOVIMIENTO,
    catalogo: [
      { nombre: 'Enterito de algodón 0-3 meses', categoria: 'Recién nacido', estado: 'PUBLISHED', precio: 16_500, stock: 10 },
      { nombre: 'Manta de apego', categoria: 'Accesorios', estado: 'PUBLISHED', precio: 12_800, stock: 14 },
      { nombre: 'Gorro tejido a mano', categoria: 'Tejidos', estado: 'PUBLISHED', precio: 8_400, stock: 18 },
      { nombre: 'Conjunto polar 6-12 meses', categoria: 'Abrigo', estado: 'PUBLISHED', precio: 24_900, stock: 6 },
      { nombre: 'Babero impermeable x2', categoria: 'Accesorios', estado: 'PUBLISHED', precio: 6_700, stock: 25 },
      { nombre: 'Saquito de lana merino', categoria: 'Tejidos', estado: 'PUBLISHED', precio: 21_300, stock: 4 },
      { nombre: 'Zapatitos de lana', categoria: 'Tejidos', estado: 'PUBLISHED', precio: 7_200, stock: 12 },
    ],
    resenas: [],
  },
  {
    id: 'demo-tres-bulones',
    nombre: 'Ferretería Tres Bulones',
    subdominio: 'tres-bulones-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Ferretería',
    subrubros: [],
    descripcion: 'Ferretería de barrio: herramientas, pinturas y fijaciones.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 89,
    propietario: { nombre: 'Osvaldo Cabral', email: 'osvaldo.cabral@ejemplo.com', ultimoAccesoHaceHoras: 5 },
    // Cambió de tarjeta y el cobro de hace cuatro días no entró: sigue en los días de gracia, y es la consulta de
    // facturación que está abierta en Soporte.
    suscripcion: { origen: 'PAID', estado: 'PAST_DUE', monto: BASE, desdeHace: 64, fallidos: 1 },
    ritmo: { pedidos: 1.4, ticket: 22_000, clientes: 0 },
    catalogo: [
      { nombre: 'Taladro percutor 13 mm', categoria: 'Herramientas eléctricas', estado: 'PUBLISHED', precio: 96_500, stock: 6 },
      { nombre: 'Juego de llaves combinadas x8', categoria: 'Herramientas manuales', estado: 'PUBLISHED', precio: 38_900, stock: 9 },
      { nombre: 'Caja de tornillos autoperforantes x100', categoria: 'Fijaciones', estado: 'PUBLISHED', precio: 5_800, stock: 70 },
      { nombre: 'Cinta métrica 5 m', categoria: 'Medición', estado: 'PUBLISHED', precio: 6_400, stock: 33 },
      { nombre: 'Pintura látex interior 4 L', categoria: 'Pinturas', estado: 'PUBLISHED', precio: 31_200, stock: 12 },
      { nombre: 'Rodillo antigota 22 cm', categoria: 'Pinturas', estado: 'PUBLISHED', precio: 7_900, stock: 20 },
      { nombre: 'Candado de bronce 40 mm', categoria: 'Seguridad', estado: 'PUBLISHED', precio: 9_500, stock: 16 },
      { nombre: 'Manguera reforzada 15 m', categoria: 'Jardín', estado: 'OUT_OF_STOCK', precio: 18_700, stock: 0 },
      { nombre: 'Silicona transparente 280 ml', categoria: 'Adhesivos', estado: 'PUBLISHED', precio: 4_600, stock: 48 },
    ],
    resenas: [
      { producto: 'Taladro percutor 13 mm', cliente: 'Héctor V.', texto: 'Cumple de sobra para uso en casa. Buen precio.', hace: 15 },
    ],
  },
  {
    id: 'demo-mburucuya',
    nombre: 'Mburucuyá Cosmética Natural',
    subdominio: 'mburucuya-cosmetica-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Perfumería / Cosmética',
    subrubros: [],
    descripcion: 'Cosmética artesanal con ingredientes naturales.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 58,
    propietario: { nombre: 'Luciana Paredes', email: 'luciana.paredes@ejemplo.com', ultimoAccesoHaceHoras: 9 },
    suscripcion: { origen: 'COMP', estado: 'ACTIVE', motivo: 'Clienta fundadora: seis meses de cortesía', cedidaHace: 58, venceEn: 122, por: 'operaciones' },
    ritmo: { pedidos: 1.8, ticket: 17_500, clientes: 0 },
    catalogo: [
      { nombre: 'Jabón artesanal de caléndula', categoria: 'Jabones', estado: 'PUBLISHED', precio: 4_200, stock: 55 },
      { nombre: 'Crema facial de rosa mosqueta 50 g', categoria: 'Rostro', estado: 'PUBLISHED', precio: 14_900, stock: 18 },
      { nombre: 'Shampoo sólido de romero', categoria: 'Cabello', estado: 'PUBLISHED', precio: 8_600, stock: 27 },
      { nombre: 'Bálsamo labial de cacao', categoria: 'Labios', estado: 'PUBLISHED', precio: 3_800, stock: 60 },
      { nombre: 'Aceite corporal de almendras 100 ml', categoria: 'Cuerpo', estado: 'PUBLISHED', precio: 12_400, stock: 14 },
      { nombre: 'Desodorante natural en barra', categoria: 'Cuerpo', estado: 'PUBLISHED', precio: 7_300, stock: 22 },
      { nombre: 'Kit de regalo «Ritual de noche»', categoria: 'Regalos', estado: 'PUBLISHED', precio: 29_500, stock: 6 },
      { nombre: 'Exfoliante de café y coco', categoria: 'Cuerpo', estado: 'DRAFT', precio: 9_100, stock: 10 },
    ],
    resenas: [
      { producto: 'Crema facial de rosa mosqueta 50 g', cliente: 'Sofía T.', texto: 'Me dejó la piel suave desde la primera semana.', hace: 4 },
      { producto: 'Shampoo sólido de romero', cliente: 'Valeria N.', texto: 'Rinde un montón y no reseca.', hace: 13 },
      { producto: 'Kit de regalo «Ritual de noche»', cliente: 'Daniela C.', texto: 'Lo regalé para un cumpleaños y fue un éxito.', hace: 29 },
    ],
  },
  {
    id: 'demo-pedal-rojo',
    nombre: 'Pedal Rojo Bicicletas',
    subdominio: 'pedal-rojo-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Bicicletería',
    subrubros: [],
    descripcion: 'Bicicletas urbanas, repuestos y accesorios.',
    modo: 'FULL',
    // El cobro de hace 19 días no entró; pasados los días de gracia la suscripción se suspendió y la tienda quedó pausada.
    estado: 'paused',
    creadoHace: 224,
    propietario: { nombre: 'Gastón Ojeda', email: 'gaston.ojeda@ejemplo.com', ultimoAccesoHaceHoras: 400 },
    suscripcion: { origen: 'PAID', estado: 'SUSPENDED', monto: BASE, desdeHace: 199, fallidos: 1 },
    ritmo: { pedidos: 0.6, ticket: 41_000, clientes: 0, hasta: 12 },
    catalogo: [
      { nombre: 'Bicicleta urbana rodado 28', categoria: 'Bicicletas', estado: 'PUBLISHED', precio: 489_000, stock: 2 },
      { nombre: 'Casco urbano regulable', categoria: 'Seguridad', estado: 'PUBLISHED', precio: 41_500, stock: 7 },
      { nombre: 'Luz delantera recargable', categoria: 'Accesorios', estado: 'PUBLISHED', precio: 16_800, stock: 12 },
      { nombre: 'Cámara rodado 29', categoria: 'Repuestos', estado: 'PUBLISHED', precio: 6_900, stock: 25 },
      { nombre: 'Candado de cadena 90 cm', categoria: 'Seguridad', estado: 'PUBLISHED', precio: 14_200, stock: 9 },
      { nombre: 'Inflador de pie con manómetro', categoria: 'Accesorios', estado: 'PUBLISHED', precio: 27_300, stock: 4 },
    ],
    resenas: [
      { producto: 'Casco urbano regulable', cliente: 'Nicolás F.', texto: 'Cómodo y liviano.', hace: 52 },
    ],
    movimientos: [{ accion: 'suspend_business', hace: 12, por: 'operaciones', detalle: { reason: 'Suscripción vencida: no entró el cobro del mes' } }],
  },
  {
    id: 'demo-la-tranquera',
    nombre: 'La Tranquera Bazar',
    subdominio: 'la-tranquera-bazar-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Hogar / Deco / Bazar',
    subrubros: [],
    descripcion: null,
    modo: 'FULL',
    // Recién se anotó: está cargando el catálogo y todavía no publicó.
    estado: 'draft',
    creadoHace: 4,
    propietario: { nombre: 'Bruno Acosta', email: 'bruno.acosta@ejemplo.com', ultimoAccesoHaceHoras: 20 },
    suscripcion: null,
    ritmo: SIN_MOVIMIENTO,
    catalogo: [
      { nombre: 'Juego de 6 vasos de vidrio', categoria: 'Cocina', estado: 'DRAFT', precio: 13_500, stock: 12 },
      { nombre: 'Tabla de madera para picadas', categoria: 'Cocina', estado: 'DRAFT', precio: 19_800, stock: 8 },
      { nombre: 'Mate de calabaza forrado', categoria: null, estado: 'DRAFT', precio: 15_200, stock: 10 },
    ],
    resenas: [],
  },
  {
    id: 'demo-raiz-viva',
    nombre: 'Dietética Raíz Viva',
    subdominio: 'dietetica-raiz-viva-ejemplo',
    modulo: 'TIENDA',
    rubro: 'Almacén / Dietética',
    subrubros: [],
    descripcion: null,
    modo: 'SHOWCASE',
    estado: 'draft',
    creadoHace: 9,
    propietario: { nombre: 'Noelia Sánchez', email: 'noelia.sanchez@ejemplo.com', ultimoAccesoHaceHoras: 96 },
    suscripcion: null,
    ritmo: SIN_MOVIMIENTO,
    catalogo: [],
    resenas: [],
  },

  // ── Turnos ────────────────────────────────────────────────────────────────
  {
    id: 'demo-don-aurelio',
    nombre: 'Barbería Don Aurelio',
    subdominio: 'barberia-don-aurelio-ejemplo',
    modulo: 'TURNOS',
    rubro: 'Turnos',
    subrubros: ['Barbería'],
    descripcion: 'Cortes clásicos y arreglo de barba, con turno.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 143,
    propietario: { nombre: 'Aurelio Franco', email: 'aurelio.franco@ejemplo.com', ultimoAccesoHaceHoras: 2 },
    equipo: [
      { nombre: 'Ezequiel Barrios', email: 'ezequiel.barrios@ejemplo.com', rol: 'empleado', ultimoAccesoHaceHoras: 6 },
      { nombre: 'Lautaro Sosa', email: 'lautaro.sosa@ejemplo.com', rol: 'empleado', ultimoAccesoHaceHoras: 28 },
    ],
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: TURNOS.equipo + TURNOS.avanzado, desdeHace: 118, turnos: { plan: 'equipo', avanzado: true } },
    ritmo: { pedidos: 0, ticket: 0, clientes: 2.6 },
    seBusca: 'barbería',
    catalogo: [],
    resenas: [],
  },
  {
    id: 'demo-jazmin',
    nombre: 'Jazmín Uñas y Pestañas',
    subdominio: 'jazmin-unas-ejemplo',
    modulo: 'TURNOS',
    rubro: 'Turnos',
    subrubros: ['Uñas y pestañas'],
    descripcion: 'Esmaltado semipermanente, kapping y lifting de pestañas.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 27,
    propietario: { nombre: 'Jazmín Ledesma', email: 'jazmin.ledesma@ejemplo.com', ultimoAccesoHaceHoras: 11 },
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: TURNOS.independiente, desdeHace: 2, turnos: { plan: 'independiente', avanzado: false } },
    ritmo: { pedidos: 0, ticket: 0, clientes: 1.2 },
    seBusca: 'uñas esculpidas',
    catalogo: [],
    resenas: [],
  },
  {
    id: 'demo-kine-ribera',
    nombre: 'Kinesiología Ribera',
    subdominio: 'kinesiologia-ribera-ejemplo',
    modulo: 'TURNOS',
    rubro: 'Turnos',
    subrubros: ['Kinesiología'],
    descripcion: 'Consultorio de kinesiología y rehabilitación deportiva.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 71,
    propietario: { nombre: 'Hernán Ríos', email: 'hernan.rios@ejemplo.com', ultimoAccesoHaceHoras: 18 },
    equipo: [{ nombre: 'Julieta Maciel', email: 'julieta.maciel@ejemplo.com', rol: 'admin', ultimoAccesoHaceHoras: 40 }],
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: TURNOS.equipoProfesionales, desdeHace: 46, turnos: { plan: 'equipo', avanzado: false } },
    ritmo: { pedidos: 0, ticket: 0, clientes: 1.9 },
    seBusca: 'kinesiólogo',
    catalogo: [],
    resenas: [],
  },

  // ── Gimnasio ──────────────────────────────────────────────────────────────
  {
    id: 'demo-tacuara',
    nombre: 'Gimnasio Tacuara',
    subdominio: 'gimnasio-tacuara-ejemplo',
    modulo: 'GIMNASIO',
    rubro: 'Gimnasio',
    subrubros: ['Musculación y funcional'],
    descripcion: 'Musculación, funcional y clases grupales.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 39,
    propietario: { nombre: 'Diego Maidana', email: 'diego.maidana@ejemplo.com', ultimoAccesoHaceHoras: 6 },
    suscripcion: { origen: 'PAID', estado: 'ACTIVE', monto: BASE, desdeHace: 14 },
    ritmo: { pedidos: 0, ticket: 0, clientes: 3.4 },
    seBusca: 'gimnasio',
    catalogo: [],
    resenas: [],
  },
  {
    id: 'demo-aguaribay',
    nombre: 'Estudio Aguaribay Pilates',
    subdominio: 'aguaribay-pilates-ejemplo',
    modulo: 'GIMNASIO',
    rubro: 'Gimnasio',
    subrubros: ['Pilates y yoga'],
    descripcion: 'Pilates con equipos y yoga en grupos reducidos.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 16,
    propietario: { nombre: 'Florencia Giménez', email: 'florencia.gimenez@ejemplo.com', ultimoAccesoHaceHoras: 22 },
    suscripcion: { origen: 'COMP', estado: 'ACTIVE', motivo: 'Piloto del módulo Gimnasio: tres meses de cortesía', cedidaHace: 16, venceEn: 74, por: 'operaciones' },
    ritmo: { pedidos: 0, ticket: 0, clientes: 0.9 },
    seBusca: 'pilates',
    catalogo: [],
    resenas: [],
  },

  // ── Alquileres ────────────────────────────────────────────────────────────
  {
    id: 'demo-arroyo-dormido',
    nombre: 'Cabañas Arroyo Dormido',
    subdominio: 'arroyo-dormido-ejemplo',
    modulo: 'ALQUILERES',
    rubro: 'Alquileres',
    subrubros: ['Cabañas'],
    descripcion: 'Cuatro cabañas entre los árboles, con pileta y parrilla.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 21,
    oculto: { motivo: 'Piloto de Alquileres, todavía sin salir a los buscadores' },
    propietario: { nombre: 'Sergio Villalba', email: 'sergio.villalba@ejemplo.com', ultimoAccesoHaceHoras: 14 },
    suscripcion: { origen: 'COMP', estado: 'ACTIVE', motivo: 'Piloto del módulo Alquileres', cedidaHace: 21, venceEn: 69, por: 'soporte' },
    ritmo: { pedidos: 0, ticket: 0, clientes: 0.5 },
    seBusca: 'cabañas',
    catalogo: [],
    resenas: [],
    movimientos: [{ accion: 'hide_business_from_search', hace: 21, por: 'soporte', detalle: { reason: 'Piloto de Alquileres' } }],
  },
  {
    id: 'demo-la-chicharra',
    nombre: 'Quincho La Chicharra',
    subdominio: 'quincho-la-chicharra-ejemplo',
    modulo: 'ALQUILERES',
    rubro: 'Alquileres',
    subrubros: ['Salón de eventos'],
    descripcion: null,
    modo: 'FULL',
    estado: 'draft',
    creadoHace: 6,
    oculto: { motivo: 'Piloto de Alquileres, todavía sin salir a los buscadores' },
    propietario: { nombre: 'Mónica Escobar', email: 'monica.escobar@ejemplo.com', ultimoAccesoHaceHoras: null },
    suscripcion: { origen: 'COMP', estado: 'ACTIVE', motivo: 'Piloto del módulo Alquileres', cedidaHace: 6, venceEn: 84, por: 'soporte' },
    ritmo: SIN_MOVIMIENTO,
    catalogo: [],
    resenas: [],
    movimientos: [{ accion: 'hide_business_from_search', hace: 6, por: 'soporte', detalle: { reason: 'Piloto de Alquileres' } }],
  },

  // ── De prueba del equipo ──────────────────────────────────────────────────
  {
    id: 'demo-pruebas-tienda',
    nombre: 'Tienda de pruebas del equipo',
    subdominio: 'pruebas-tienda-ejemplo',
    modulo: 'TIENDA',
    rubro: 'De todo un poco',
    subrubros: [],
    descripcion: 'Donde el equipo prueba cada cambio antes de que lo vean los negocios.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 260,
    dePrueba: true,
    propietario: { nombre: 'Pruebas de tienda', email: 'pruebas.tienda@ejemplo.com', ultimoAccesoHaceHoras: 48 },
    suscripcion: { origen: 'COMP', estado: 'ACTIVE', motivo: 'Negocio interno de pruebas', cedidaHace: 260, venceEn: 105, por: 'operaciones' },
    ritmo: { pedidos: 0.3, ticket: 2_000, clientes: 0 },
    catalogo: [
      { nombre: 'Producto de prueba simple', categoria: 'Pruebas', estado: 'PUBLISHED', precio: 1_000, stock: 99 },
      { nombre: 'Producto de prueba con variantes', categoria: 'Pruebas', estado: 'PUBLISHED', precio: 2_500, stock: 10 },
      { nombre: 'Producto de prueba sin stock', categoria: 'Pruebas', estado: 'OUT_OF_STOCK', precio: 1_500, stock: 0 },
    ],
    resenas: [],
    movimientos: [{ accion: 'mark_business_test', hace: 259, por: 'operaciones' }],
  },
  {
    id: 'demo-pruebas-turnos',
    nombre: 'Peluquería de pruebas',
    subdominio: 'pruebas-turnos-ejemplo',
    modulo: 'TURNOS',
    rubro: 'Turnos',
    subrubros: ['Peluquería'],
    descripcion: 'La agenda de prueba del módulo Turnos.',
    modo: 'FULL',
    estado: 'active',
    creadoHace: 88,
    dePrueba: true,
    propietario: { nombre: 'Pruebas de turnos', email: 'pruebas.turnos@ejemplo.com', ultimoAccesoHaceHoras: 72 },
    suscripcion: { origen: 'COMP', estado: 'ACTIVE', motivo: 'Negocio interno de pruebas', cedidaHace: 88, venceEn: 277, por: 'operaciones' },
    ritmo: { pedidos: 0, ticket: 0, clientes: 0.2 },
    catalogo: [],
    resenas: [],
    movimientos: [{ accion: 'mark_business_test', hace: 88, por: 'operaciones' }],
  },
]

// ─── Soporte ────────────────────────────────────────────────────────────────
//
// Dudas como las que mandan los dueños desde Configuración → Soporte de su
// panel, con sus idas y vueltas. `hace` está en minutos. Lo que la cuenta de
// demostración responda o cierre vive en memoria (./soporte.ts) y se pierde al
// recargar: esto es el punto de partida.

export type MensajeDeEjemplo = {
  /** `negocio`: quien abrió la consulta. Si no, quién del equipo de Órbita contesta. */
  de: 'negocio' | PersonaDelEquipo
  texto: string
  /** Hace cuántos minutos. */
  hace: number
}

export type ConsultaDeEjemplo = {
  id: string
  numero: number
  categoria: SupportCategory
  asunto: string
  estado: SupportRequestStatus
  origen: 'PANEL' | 'LANDING' | 'WHATSAPP'
  /** El negocio de quien escribe; null si llegó por el formulario de la web y ese correo no es de ningún negocio. */
  negocio: string | null
  /** Quién escribe cuando no es el propietario del negocio (el formulario de la web, sin cuenta). */
  contacto?: { nombre: string; email: string }
  telefono?: string
  /** El primero es la consulta; van del más viejo al más nuevo. */
  mensajes: MensajeDeEjemplo[]
}

const HORA = 60
const DIA_EN_MINUTOS = 24 * HORA

export const CONSULTAS_DE_EJEMPLO: ConsultaDeEjemplo[] = [
  {
    id: 'demo-consulta-48',
    numero: 48,
    categoria: 'TECNICO',
    asunto: 'Las fotos nuevas no se ven en la tienda',
    estado: 'OPEN',
    origen: 'PANEL',
    negocio: 'demo-lapacho-deco',
    mensajes: [
      {
        de: 'negocio',
        hace: 95,
        texto: 'Hola. Ayer cambié las fotos de tres productos (la manta tejida y dos floreros). En el panel las veo bien, pero cuando entro a la tienda desde el celular siguen apareciendo las viejas.\n\n¿Tengo que hacer algo más para que se actualicen?',
      },
    ],
  },
  {
    id: 'demo-consulta-47',
    numero: 47,
    categoria: 'FACTURACION',
    asunto: 'No me pudieron cobrar la suscripción',
    estado: 'OPEN',
    origen: 'PANEL',
    negocio: 'demo-tres-bulones',
    mensajes: [
      {
        de: 'negocio',
        hace: 5 * HORA,
        texto: 'Buenas. Me llegó un mail que dice que no pudieron cobrar la suscripción de este mes. Cambié de tarjeta hace poco y debe ser eso.\n\n¿Desde dónde cargo la nueva? No quiero que se me pause la tienda.',
      },
    ],
  },
  {
    id: 'demo-consulta-46',
    numero: 46,
    categoria: 'DOMINIO',
    asunto: 'Mi dominio quedó en «Verificando»',
    // El negocio volvió a escribir después de la respuesta: la consulta se reabre sola.
    estado: 'OPEN',
    origen: 'PANEL',
    negocio: 'demo-tinta-guarani',
    mensajes: [
      {
        de: 'negocio',
        hace: 2 * DIA_EN_MINUTOS + 3 * HORA,
        texto: 'Hola. Vinculé mi dominio hace dos días y sigue diciendo «Verificando». Cargué los registros que me mostró el panel en la página donde lo compré. ¿Es normal que tarde tanto?',
      },
      {
        de: 'soporte',
        hace: 2 * DIA_EN_MINUTOS + HORA,
        texto: 'Hola, Elena. Revisé tu dominio: los dos registros A están bien, pero falta el CNAME del www, y sin ese no termina de verificar.\n\nEn el panel de DNS de donde compraste el dominio agregá un registro CNAME con el nombre www y el valor que te muestra Órbita en Configuración → Dominios. Después tocá Verificar. Puede tardar hasta media hora en quedar activo.',
      },
      {
        de: 'negocio',
        hace: 3 * HORA + 20,
        texto: 'Listo, anoche cargué el CNAME y ahora dice «Activo». Pero cuando entro con www todavía no aparece el candado. ¿Hay que esperar o me falta algo?',
      },
    ],
  },
  {
    id: 'demo-consulta-45',
    numero: 45,
    categoria: 'OTRO',
    asunto: '¿Puedo cargar todos los productos juntos desde un Excel?',
    estado: 'ANSWERED',
    origen: 'PANEL',
    negocio: 'demo-yerbal',
    mensajes: [
      {
        de: 'negocio',
        hace: DIA_EN_MINUTOS + 6 * HORA,
        texto: 'Hola. Tengo unos 180 productos en una planilla y cargarlos de a uno me va a llevar días. ¿Hay forma de subirlos todos juntos?',
      },
      {
        de: 'soporte',
        hace: DIA_EN_MINUTOS + 4 * HORA,
        texto: 'Hola, Ramiro. Sí: en Productos tenés la opción de importar desde Excel. Bajás la planilla modelo, pegás tus productos respetando las columnas y la subís.\n\nAntes de guardar te muestra lo que va a crear y te marca las filas que tengan algo para corregir. Si algo de la planilla no te cierra, mandámela y la miramos.',
      },
    ],
  },
  {
    id: 'demo-consulta-44',
    numero: 44,
    categoria: 'CUENTA',
    asunto: 'Sumar a un barbero nuevo a la agenda',
    estado: 'ANSWERED',
    origen: 'PANEL',
    negocio: 'demo-don-aurelio',
    mensajes: [
      {
        de: 'negocio',
        hace: 3 * DIA_EN_MINUTOS + 2 * HORA,
        texto: 'Buen día. Entró un barbero nuevo al local y quiero que tenga su propia agenda y su usuario. ¿Cómo lo agrego? ¿Me cambia el precio del plan?',
      },
      {
        de: 'operaciones',
        hace: 3 * DIA_EN_MINUTOS + 30,
        texto: 'Hola, Aurelio. Lo sumás desde Configuración → Equipo: le llega un mail para que elija su contraseña, y después le armás su agenda con sus horarios.\n\nEl plan Equipo incluye hasta 5 agendas, así que con cuatro barberos seguís pagando lo mismo.',
      },
    ],
  },
  {
    id: 'demo-consulta-43',
    numero: 43,
    // Como las arma la API cuando alguien le cuenta una idea a Orbi por WhatsApp: «Otra consulta» y el asunto con el comienzo del mensaje.
    categoria: 'OTRO',
    asunto: 'Sugerencia por WhatsApp: Sería bueno poder duplicar un producto para no cargar todo de nuevo',
    estado: 'ANSWERED',
    origen: 'WHATSAPP',
    negocio: 'demo-mburucuya',
    telefono: '+54 9 11 0000-0142',
    mensajes: [
      {
        de: 'negocio',
        hace: 4 * DIA_EN_MINUTOS + 5 * HORA,
        texto: 'Sería bueno poder duplicar un producto para no cargar todo de nuevo. Tengo varios jabones que cambian solo el aroma.',
      },
      {
        de: 'soporte',
        hace: 4 * DIA_EN_MINUTOS + HORA,
        texto: 'Hola, Luciana. Gracias por la idea: ya se la pasamos al equipo.\n\nMientras tanto, para los jabones te conviene cargar un solo producto con el aroma como variante. Así comparten las fotos, la descripción y el precio, y cada aroma lleva su stock.',
      },
    ],
  },
  {
    id: 'demo-consulta-42',
    numero: 42,
    categoria: 'FACTURACION',
    asunto: 'Necesito el comprobante del último pago',
    estado: 'CLOSED',
    origen: 'PANEL',
    negocio: 'demo-kine-ribera',
    mensajes: [
      {
        de: 'negocio',
        hace: 9 * DIA_EN_MINUTOS + 4 * HORA,
        texto: 'Hola. Necesito el comprobante del pago de este mes para pasárselo a mi contador. ¿De dónde lo bajo?',
      },
      {
        de: 'operaciones',
        hace: 9 * DIA_EN_MINUTOS + 2 * HORA,
        texto: 'Hola, Hernán. El comprobante de cada cobro te lo manda Mercado Pago al mail de la cuenta con la que pagaste, y también queda en tu actividad de Mercado Pago. Si no lo encontrás, avisanos y lo buscamos juntos.',
      },
      {
        de: 'negocio',
        hace: 9 * DIA_EN_MINUTOS + HORA,
        texto: 'Perfecto, estaba en el mail. Gracias.',
      },
    ],
  },
  {
    id: 'demo-consulta-41',
    numero: 41,
    categoria: 'OTRO',
    asunto: '¿Órbita me sirve para un vivero?',
    estado: 'CLOSED',
    // Llegó por el formulario de orbita.site y ese correo no es de ningún negocio: todavía no es cliente.
    origen: 'LANDING',
    negocio: null,
    contacto: { nombre: 'Graciela Otaño', email: 'graciela.otano@ejemplo.com' },
    telefono: '+54 9 11 0000-0117',
    mensajes: [
      {
        de: 'negocio',
        hace: 12 * DIA_EN_MINUTOS + 3 * HORA,
        texto: 'Hola, tengo un vivero y hoy vendo solo por Instagram. ¿Puedo tener el catálogo con los precios y que me hagan los pedidos por ahí? ¿Hay algún período de prueba?',
      },
      {
        de: 'soporte',
        hace: 12 * DIA_EN_MINUTOS + HORA,
        texto: 'Hola, Graciela. Sí: armás tu tienda con el catálogo, los precios y el stock, y tus clientes compran desde ahí o te escriben por WhatsApp, como prefieras.\n\nTenés 25 días gratis para probarla, sin cargar una tarjeta. Si te trabás armándola, escribinos por acá.',
      },
    ],
  },
]

// Lo que opinaron los negocios de cada capítulo del manual del panel (pulgar
// arriba o abajo, con un comentario opcional). Los capítulos son los de
// modules/ventas/panel/manual/contenido.ts. `hace` está en días.
export const OPINIONES_DEL_MANUAL: {
  capitulo: string
  util: number
  noUtil: number
  comentarios: { negocio: string; texto: string; util: boolean; hace: number }[]
}[] = [
  {
    capitulo: 'productos',
    util: 14,
    noUtil: 3,
    comentarios: [
      { negocio: 'demo-yerbal', texto: 'Con el paso a paso del Excel cargué todo en una tarde.', util: true, hace: 1 },
      { negocio: 'demo-tres-bulones', texto: 'No encontré cómo cargar lo que vendo por metro.', util: false, hace: 6 },
    ],
  },
  { capitulo: 'arranque', util: 11, noUtil: 0, comentarios: [] },
  {
    capitulo: 'pedidos',
    util: 9,
    noUtil: 1,
    comentarios: [{ negocio: 'demo-lapacho-deco', texto: 'Clarísimo lo de los estados del pedido.', util: true, hace: 10 }],
  },
  {
    capitulo: 'configuracion',
    util: 7,
    noUtil: 4,
    comentarios: [{ negocio: 'demo-tinta-guarani', texto: 'La parte de dominios me costó. Vendría bien una captura de dónde van los registros.', util: false, hace: 2 }],
  },
  {
    capitulo: 'descuentos',
    util: 5,
    noUtil: 2,
    comentarios: [{ negocio: 'demo-mburucuya', texto: 'Me sirvió para armar el cupón de bienvenida.', util: true, hace: 15 }],
  },
]
