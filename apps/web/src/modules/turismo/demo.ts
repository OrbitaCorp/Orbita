// Datos inventados de la muestra interna de Traslados (/traslados-demo). El negocio, los testimonios y el teléfono no son
// de nadie. Las fotos de los vehículos están solo en la máquina de quien la armó (public/muestra-traslados, fuera de git).
import type { NotaPublica, PublicTestimonial, StorefrontConfigResponse } from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'
import type { DestinoDetalle } from './storefront/DestinoPagina'

const P = '/plantillas-turismo/'
const V = '/muestra-traslados/'

export const NUMERO_DEMO = '5493757000000'
export const NEGOCIO_DEMO = 'Traslados del Iguazú'

const FLOTA: Record<string, Record<string, string>> = {
  turismoVehiculo_0: { id: 'auto', nombre: 'Chevrolet Prisma', foto: `${V}auto.jpg`, pasajeros: '4', valijas: '2', aire: 'true', detalle: 'Para parejas y familias chicas.' },
  turismoVehiculo_1: { id: 'spin', nombre: 'Chevrolet Spin', foto: `${V}spin.jpg`, pasajeros: '6', valijas: '4', aire: 'true', detalle: 'Más lugar para las valijas del aeropuerto.' },
  turismoVehiculo_2: { id: 'minivan', nombre: 'Citroën Jumpy', foto: `${V}minivan.jpg`, foto2: `${V}minivan-asientos.jpg`, pasajeros: '8', valijas: '8', aire: 'true', detalle: 'Para grupos que quieren viajar juntos.' },
}

/** `vehiculos` recorta la flota: así se ve cómo queda con uno solo, que es el caso de casi todos. */
export function configDemo(plantilla: string, vehiculos: number): StorefrontConfigResponse {
  const flota = Object.fromEntries(Object.entries(FLOTA).slice(3 - vehiculos))
  return {
    business: { id: 'demo', name: NEGOCIO_DEMO, subdomain: 'demo', mode: 'SHOWCASE', isActive: true, isPaused: false, industry: 'turismo' },
    appearance: {
      storeName: NEGOCIO_DEMO, tagline: null, logoUrl: null, colorPrimary: null, heroSlides: [], homeTemplate: plantilla,
      homeTemplateData: {
        secciones: {
          turismoHero: { etiqueta: 'Puerto Iguazú, Misiones', titulo: 'Te buscamos en el aeropuerto y te llevamos a las Cataratas', subtitulo: 'Traslados en Puerto Iguazú, Foz do Iguaçu y Ciudad del Este.' },
          turismoSobreMi: { titulo: 'Vivimos acá y conocemos el camino', texto: 'Hacemos traslados todos los días entre el aeropuerto, los hoteles y los paseos de la zona. Te esperamos el tiempo que necesites y te traemos de vuelta.' },
          turismoDiferenciales: {
            t0: 'Te esperamos en el aeropuerto', d0: 'Con un cartel con tu nombre.',
            t1: 'Paseás a tu ritmo', d1: 'Coordinamos la vuelta cuando quieras.',
            t2: 'Lugar para las valijas', d2: 'Elegimos el vehículo según cuántos sean.',
            t3: 'Hablás con quien maneja', d3: 'Sin intermediarios.',
          },
          ...flota,
        },
      },
    },
    contact: { whatsapp: NUMERO_DEMO, email: null, scheduleText: null, instagram: null, tiktok: null, facebook: null },
    payment: { pickupAddress: 'Puerto Iguazú, Misiones' },
  } as unknown as StorefrontConfigResponse
}

export const DESTINOS_DEMO: DestinoDetalle[] = [
  {
    id: 'cataratas', nombre: 'Cataratas del Iguazú, lado argentino', precio: 45000,
    fotos: [`${P}cataratas-hero.jpg`, `${P}mis-garganta-del-diablo.jpg`, `${P}mis-pasarelas.jpg`, `${P}mis-coati.jpg`],
    descripcion: 'Te buscamos en tu hotel, te dejamos en la entrada del parque y coordinamos la hora para volver. Podés quedarte todo el día.',
    datos: [{ etiqueta: 'Distancia', valor: '18 km' }, { etiqueta: 'Tiempo de viaje', valor: '25 minutos' }, { etiqueta: 'Paseo recomendado', valor: 'Día completo' }],
    incluye: ['Búsqueda en tu hotel o alojamiento', 'Ida y vuelta', 'Estacionamiento'],
    aTenerEnCuenta: ['La entrada al parque se paga aparte.', 'Conviene salir temprano y llevar agua.', 'Llevá calzado cómodo y algo para la lluvia.'],
  },
  {
    id: 'aeropuerto', nombre: 'Traslado del aeropuerto al hotel', precio: 25000,
    fotos: [`${P}traslado-ejecutivo.jpg`],
    descripcion: 'Te esperamos a la salida con un cartel con tu nombre. Pasanos el número de vuelo y, si se atrasa, te esperamos igual.',
    datos: [{ etiqueta: 'Tiempo de viaje', valor: '25 minutos' }],
    incluye: ['Espera a la salida', 'Ayuda con las valijas'], aTenerEnCuenta: ['Mandanos el número de vuelo.'],
  },
  {
    id: 'tres-fronteras', nombre: 'Hito Tres Fronteras y centro', precio: 0,
    fotos: [`${P}triple-frontera.jpg`, `${P}mis-atardecer-puerto-iguazu.jpg`],
    descripcion: 'El punto donde se juntan Argentina, Brasil y Paraguay. Al atardecer es cuando más se disfruta.',
    datos: [{ etiqueta: 'Mejor horario', valor: 'Al atardecer' }], incluye: ['Búsqueda en tu hotel', 'Ida y vuelta'], aTenerEnCuenta: [],
  },
  {
    id: 'san-ignacio', nombre: 'Ruinas de San Ignacio', precio: 0,
    fotos: [`${P}mis-san-ignacio-mini.jpg`, `${P}mis-ruinas-portal.jpg`],
    descripcion: 'Un día por la Ruta 12 hasta las ruinas jesuíticas, con paradas en el camino.',
    datos: [{ etiqueta: 'Duración', valor: 'Día completo' }], incluye: ['Búsqueda en tu hotel', 'Ida y vuelta'], aTenerEnCuenta: ['La entrada se paga aparte.'],
  },
]

export const PRODUCTOS_DEMO: Producto[] = DESTINOS_DEMO.map((d) => ({
  id: d.id, nombre: d.nombre, cat: '', precio: d.precio, precioAnt: null, badge: null, hue: 145, stock: true, byOrder: true, imgUrl: d.fotos[0],
}))

const MAS_DESTINOS: [nombre: string, foto: string, precio: number][] = [
  ['Cataratas, lado brasileño', 'cataratas-brasil', 60000], ['Foz do Iguaçu', 'foz-do-iguacu', 35000], ['Ciudad del Este', 'ciudad-del-este', 40000],
  ['Parque das Aves', 'parque-das-aves', 0], ['Minas de Wanda', 'minas-de-wanda', 55000], ['La Aripuca', 'la-aripuca', 0],
  ['Represa de Itaipú', 'itaipu', 48000], ['Posadas', 'posadas', 0],
]

/** Cuántos destinos mostrar (?destinos=): cada diseño tiene que verse bien con uno solo y con doce. */
export function productosDemo(cantidad: number): Producto[] {
  const mas = MAS_DESTINOS.map(([nombre, foto, precio]) => ({ ...PRODUCTOS_DEMO[0], id: `demo-${foto}`, nombre, precio, imgUrl: `/destinos/${foto}.jpg` }))
  return [...PRODUCTOS_DEMO, ...mas].slice(0, cantidad)
}

export const TESTIMONIOS_DEMO: PublicTestimonial[] = [
  { id: 't1', authorName: 'Laura', authorOrigin: 'Rosario', serviceName: 'Cataratas', rating: 5, text: 'Nos pasó a buscar puntual por el hotel y nos esperó hasta la tarde. Muy buena onda con los chicos.', createdAt: '2026-11-20T12:00:00Z' },
  { id: 't2', authorName: 'Martín', authorOrigin: 'Córdoba', serviceName: 'Aeropuerto', rating: 5, text: 'El vuelo llegó dos horas tarde y estaba ahí con el cartel. Nos sacó un peso de encima.', createdAt: '2026-11-12T12:00:00Z' },
  { id: 't3', authorName: 'Silvia', authorOrigin: 'Montevideo', serviceName: 'Cataratas', rating: 4, text: 'Viajamos ocho en la misma camioneta, cómodos y con aire. Volveríamos a llamarlo.', createdAt: '2026-10-30T12:00:00Z' },
]

/** La misma dirección que usa el panel (lib/api.ts): demoPanel.ts contesta en su lugar. */
export const API_URL_DEMO = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

export const NOTAS_DEMO: NotaPublica[] = [
  {
    slug: 'que-llevar-a-las-cataratas', title: 'Qué llevar para pasar el día en las Cataratas', productId: 'cataratas',
    excerpt: 'Lo que conviene tener a mano para caminar tranquilo y no volver empapado.',
    imageUrl: `${P}mis-pasarelas.jpg`, publishedAt: '2026-12-10T12:00:00.000Z', updatedAt: '2026-12-10T12:00:00.000Z',
    sections: [
      { titulo: '', texto: 'Se camina bastante y casi todo el recorrido es al aire libre. Con pocas cosas bien elegidas el día se disfruta mucho más.' },
      { titulo: 'En la mochila', texto: '- Agua, sobre todo en verano\n- Calzado cómodo que se pueda mojar\n- Una muda de ropa y una bolsa para la mojada\n- Protector solar y repelente' },
      { titulo: 'Para volver', texto: 'Coordinamos la hora antes de que entres. Si se te hace tarde, nos escribís y te esperamos.\n\nHay partes del parque con poca señal: conviene avisarnos antes de empezar a caminar.' },
    ],
  },
]
