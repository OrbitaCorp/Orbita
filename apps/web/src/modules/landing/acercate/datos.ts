// Los lugares de la ciudad a los que se baja en «Acercate» y qué se ve adentro. Todo es de muestra: negocios, nombres y montos
// inventados. Lo que dice cada ficha es lo que muestra de verdad el panel de ese módulo (modules/<modulo>/manual.ts y
// turismo/planes.ts). Si el producto deja de hacerlo, se saca de acá.
import type { Modulo } from '@/modules/onboarding/alta/modelo'

export type IdLugar = 'hotel' | 'canchas' | 'gimnasio' | 'peluqueria' | 'tienda' | 'traslados' | 'kiosco'
export const IDS: readonly IdLugar[] = ['hotel', 'canchas', 'gimnasio', 'peluqueria', 'tienda', 'traslados', 'kiosco']
/** Hasta dónde se bajó: desde el planeta hasta una habitación, una cancha o un cajón. */
export type Paso = 'orbita' | 'ciudad' | 'frente' | 'adentro' | 'detalle'
export interface Vista { lugar: IdLugar; paso: Paso; cual?: number }

export interface Detalle {
    titulo: string
    bajada: string
    /** La pastilla de arriba a la derecha. */
    estado?: string
    /** Lo que pasa ahora, en una frase. */
    ahora: string
    /** Lo que el dueño tiene que hacer o cobrar, si hay algo. */
    pendiente?: string
    /** Horas libres, talles… `si`: hay lugar o hay stock. */
    chips?: { que: string; dice: string; si: boolean }[]
}

// ── Hotel ──
export type EstadoHab = 'ocupada' | 'llega' | 'seva' | 'limpiar' | 'libre'
export interface Habitacion extends Detalle { numero: string; como: EstadoHab; estado: string; col: number; piso: number }
const ROTULO_HAB: Record<EstadoHab, string> = { ocupada: 'Ocupada', llega: 'Llega hoy', seva: 'Se va hoy', limpiar: 'A limpiar', libre: 'Libre' }
const hab = (numero: string, col: number, piso: number, como: EstadoHab, bajada: string, ahora: string, pendiente?: string): Habitacion => ({ numero, col, piso, como, estado: ROTULO_HAB[como], titulo: `Habitación ${numero}`, bajada, ahora, pendiente })
export const HABITACIONES: Habitacion[] = [
    hab('301', 0, 0, 'ocupada', 'Doble', 'Familia Acosta, hasta el jueves.'),
    hab('302', 1, 0, 'libre', 'Doble', 'Libre esta noche. $52.000 la noche.'),
    hab('303', 2, 0, 'llega', 'Triple', 'Sofía llega a las 15. Se queda tres noches.', 'Ya pagó la seña. Faltan $104.000.'),
    hab('304', 3, 0, 'ocupada', 'Doble', 'Bruno, hasta mañana a las 10.'),
    hab('201', 0, 1, 'limpiar', 'Doble', 'Se desocupó a las 9.', 'Hay que limpiarla antes de las 15.'),
    hab('202', 1, 1, 'ocupada', 'Triple', 'Camila y dos más, hasta el sábado.'),
    hab('203', 2, 1, 'libre', 'Doble', 'Libre hasta el viernes. $52.000 la noche.'),
    hab('204', 3, 1, 'seva', 'Doble', 'Lautaro se va hoy a las 10.', 'Falta cobrarle $183.100.'),
    hab('103', 2, 2, 'ocupada', 'Para seis', 'Los de la moto, hasta el lunes.'),
    hab('104', 3, 2, 'libre', 'Para seis', 'Libre esta noche. $96.000 la noche.'),
]

// ── Canchas y sillones: las horas de hoy, «x» tomada y «.» libre ──
const horas = (xs: string, desde: number) => [...xs].map((x, i) => ({ que: `${desde + i} h`, dice: x === '.' ? 'Libre' : 'Tomada', si: x === '.' }))
export type TipoCancha = 'futbol' | 'padel' | 'tenis'
export interface Cancha extends Detalle { tipo: TipoCancha; x: number; y: number; w: number; h: number; jugando: boolean; techada?: boolean }
export const CANCHAS: Cancha[] = [
    { tipo: 'futbol', titulo: 'Cancha 1', bajada: 'Fútbol 5, césped sintético. $45.000 la hora.', ahora: 'Juega Juan hasta las 19.', pendiente: 'Falta cobrarle $22.500.', chips: horas('x.xx.', 18), x: 14, y: 20, w: 124, h: 74, jugando: true },
    { tipo: 'futbol', titulo: 'Cancha 2', bajada: 'Fútbol 5, techada. $52.000 la hora.', ahora: 'Libre hasta las 20. Después, Mateo.', chips: horas('..x.x', 18), x: 162, y: 20, w: 124, h: 74, jugando: false, techada: true },
    { tipo: 'padel', titulo: 'Pádel', bajada: 'Cristal panorámico. $36.000 la hora.', ahora: 'Juega Camila hasta las 19.', pendiente: 'Es su turno fijo de todos los jueves.', chips: horas('xx..x', 18), x: 14, y: 124, w: 80, h: 42, jugando: true },
    { tipo: 'tenis', titulo: 'Tenis', bajada: 'Polvo de ladrillo. $28.000 la hora.', ahora: 'Libre ahora.', chips: horas('..x..', 18), x: 112, y: 120, w: 92, h: 48, jugando: false },
]

// ── Gimnasio: la clase de las 19, lugar por lugar ──
export interface Lugar extends Detalle { nombre: string; vino: boolean; libre?: boolean; avisa?: boolean }
const alumno = (nombre: string, plan: string, ahora: string, mas: Partial<Lugar> = {}): Lugar => ({ nombre, titulo: nombre, bajada: plan, estado: 'Al día', ahora, vino: true, ...mas })
export const CLASE: Lugar[] = [
    alumno('Valentina', 'Tres veces por semana', 'Ya llegó. Vino 11 veces este mes.', { estado: 'Vence pronto', pendiente: 'La cuota le vence el martes.', avisa: true }),
    alumno('Lautaro', 'Pase libre', 'Ya llegó. Tiene la cuota al día.'),
    { nombre: 'Libre', titulo: 'Lugar libre', bajada: 'Clase de las 19. Quedan 2 de 10.', estado: 'Libre', ahora: 'Se reserva desde el celular. Si se llena, hay lista de espera.', vino: false, libre: true },
    alumno('Bruno', 'Clase de prueba', 'Es su primera vez.', { estado: 'Prueba' }),
    alumno('Camila', 'Dos veces por semana', 'Ya llegó.', { estado: 'Vencida', pendiente: 'La cuota le venció hace 4 días.', avisa: true }),
    alumno('Agustina', 'Pack de 8 clases', 'Ya llegó. Le quedan 3 clases.'),
    alumno('Mateo', 'Pase libre', 'Se anotó y todavía no llegó.', { vino: false }),
    alumno('Sofía', 'Tres veces por semana', 'Ya llegó. Tiene la cuota al día.'),
    alumno('Juan', 'Pack de 12 clases', 'Ya llegó. Le quedan 9 clases.'),
    { nombre: 'Libre', titulo: 'Lugar libre', bajada: 'Clase de las 19. Quedan 2 de 10.', estado: 'Libre', ahora: 'Lo liberó Brenda hace un rato, desde su celular.', vino: false, libre: true },
]

// ── Peluquería ──
export interface Sillon extends Detalle { con: string; ocupado: boolean }
export const SILLONES: Sillon[] = [
    { con: 'Martín', titulo: 'El sillón de Martín', bajada: 'Corte y barba. $16.500.', estado: 'En curso', ahora: 'Juan, hasta las 10:45. Sigue Valentina.', pendiente: 'Juan ya pagó la seña.', chips: horas('xx.x.', 10), ocupado: true },
    { con: 'Lucía', titulo: 'El sillón de Lucía', bajada: 'Corte clásico. $12.000.', estado: 'En curso', ahora: 'Lautaro, hasta las 11.', chips: horas('x..xx', 10), ocupado: true },
    { con: 'Tomás', titulo: 'El sillón de Tomás', bajada: 'Tiene un hueco para ofrecer.', estado: 'Libre', ahora: 'Libre hasta las 12. Se reserva solo, desde tu link.', chips: horas('..xx.', 10), ocupado: false },
    { con: 'Espera', titulo: 'La espera', bajada: 'Quién sigue.', estado: '1 persona', ahora: 'Valentina llegó antes. Va con Martín a las 11.', pendiente: 'Nicolás, de las 12, no confirmó todavía.', ocupado: true },
]

// ── Tienda ──
export type Prenda = 'remera' | 'pantalon' | 'vestido' | 'campera' | 'zapatilla' | 'gorra'
export interface Producto extends Detalle { prenda: Prenda; precio: string }
const talles = (xs: [string, number][]) => xs.map(([que, n]) => ({ que, dice: n ? `Hay ${n}` : 'No hay', si: n > 0 }))
export const PRODUCTOS: Producto[] = [
    { prenda: 'remera', precio: '$18.900', titulo: 'Remera básica', bajada: '$18.900. Con transferencia, $17.010.', ahora: 'Se ve el precio y los talles, sin preguntarte.', chips: talles([['S', 6], ['M', 9], ['L', 4], ['XL', 2]]) },
    { prenda: 'pantalon', precio: '$62.999', titulo: 'Pantalón cargo', bajada: '$62.999. Verde o negro.', estado: 'Poco stock', ahora: 'Alguien lo tiene en el carrito.', pendiente: 'Se acabó el 40. Conviene reponer.', chips: talles([['36', 3], ['38', 1], ['40', 0], ['42', 2]]) },
    { prenda: 'vestido', precio: '$54.500', titulo: 'Vestido floreado', bajada: '$54.500. Hasta tres cuotas.', estado: 'Nuevo', ahora: 'Lo cargaste hoy, con la foto del celular.', chips: talles([['S', 4], ['M', 5], ['L', 3]]) },
    { prenda: 'campera', precio: '$89.900', titulo: 'Campera de jean', bajada: '$89.900. Azul.', estado: 'Vendida', ahora: 'Pedido de Agustina, pagado con Mercado Pago.', pendiente: 'Falta prepararlo.', chips: talles([['M', 2], ['L', 1]]) },
    { prenda: 'zapatilla', precio: '$74.000', titulo: 'Zapatillas urbanas', bajada: '$74.000. Blancas.', estado: '15 % off', ahora: 'El descuento se aplica solo en el carrito.', chips: talles([['38', 2], ['39', 4], ['41', 0], ['42', 3]]) },
    { prenda: 'gorra', precio: '$15.000', titulo: 'Gorra bordada', bajada: '$15.000. Talle único.', ahora: 'Quedan 7.', chips: talles([['Único', 7]]) },
]

// ── Traslados ──
export interface Destino extends Detalle { dibujo: 'hotel' | 'cataratas' | 'mirador'; corto: string; x: number; y: number }
export const DESTINOS: Destino[] = [
    { dibujo: 'hotel', corto: 'Al hotel', x: 128, y: 22, titulo: 'Del aeropuerto al hotel', bajada: '25 km, 30 minutos.', estado: '$25.000', ahora: 'El pasajero ve la foto, el precio y tu WhatsApp.', pendiente: '8 tocaron Llamar o WhatsApp este mes.' },
    { dibujo: 'cataratas', corto: 'A las Cataratas', x: 232, y: 84, titulo: 'A las Cataratas', bajada: '18 km, 25 minutos. Ida y vuelta.', estado: '$45.000', ahora: 'Tiene su propia página: tu anuncio puede llevar justo ahí.', pendiente: '14 tocaron Llamar o WhatsApp este mes.' },
    { dibujo: 'mirador', corto: 'Al mirador', x: 104, y: 134, titulo: 'Al mirador, al atardecer', bajada: 'Dos horas, con espera.', estado: 'A consultar', ahora: 'Sin precio a la vista: te escriben y lo arreglás vos.', pendiente: '4 tocaron Llamar o WhatsApp este mes.' },
]

// ── Kiosco ──
export interface Rincon extends Detalle { corto: string; x: number; y: number; w: number; h: number }
export const RINCONES: Rincon[] = [
    { corto: 'La venta', x: 104, y: 60, w: 58, h: 42, titulo: 'La venta', bajada: 'Una gaseosa, dos alfajores y unas papas.', estado: '$8.600', ahora: 'Paga con $20.000. La pantalla te dice el vuelto: $11.400.' },
    { corto: 'El fiado', x: 20, y: 72, w: 52, h: 34, titulo: 'El fiado', bajada: 'Quién te debe, con nombre.', estado: '$31.500', ahora: 'Rosa, la del 3.º B: $9.400. El taller de Beto: $22.100.' },
    { corto: 'El cajón', x: 98, y: 112, w: 70, h: 32, titulo: 'El cajón', bajada: 'Al final del día contás el efectivo.', estado: 'Cierra justo', ahora: 'Tendría que haber $76.400 y hay $76.400.' },
    { corto: 'Lo que falta', x: 12, y: 14, w: 84, h: 44, titulo: 'Lo que falta', bajada: 'Papas fritas y maní.', estado: 'Reponer', ahora: 'Quedan 5 papas y 3 maníes.', pendiente: 'El panel te lo avisa solo.' },
    { corto: 'Sin internet', x: 214, y: 12, w: 46, h: 34, titulo: 'Se cortó internet', bajada: 'Y seguís vendiendo.', estado: 'Sin señal', ahora: 'Las ventas quedan guardadas y se suben solas cuando vuelve.', pendiente: 'El QR de Mercado Pago sí necesita señal.' },
]

export const DETALLES: Record<IdLugar, Detalle[]> = { hotel: HABITACIONES, canchas: CANCHAS, gimnasio: CLASE, peluqueria: SILLONES, tienda: PRODUCTOS, traslados: DESTINOS, kiosco: RINCONES }

export interface DatosLugar {
    /** La pestaña. */
    nombre: string
    /** El negocio inventado: el cartel del mapa. */
    cartel: string
    modulo: Modulo
    pista: string
    /** Lo que dice la ficha antes de elegir algo. */
    resumen: string
    /** Dónde está en la ciudad, cuánto se achica para entrar ahí y cuánto mide en sus unidades. */
    en: { x: number; y: number; escala: number; w: number; h: number }
    /** Por cuáles pasa el recorrido que se hace solo. */
    muestra: number[]
}
export const LUGARES: Record<IdLugar, DatosLugar> = {
    hotel: { nombre: 'Hotel o cabañas', cartel: 'Posada del Río', modulo: 'alquileres', pista: 'Tocá una habitación', resumen: 'Cada habitación, con quién está, quién llega y qué falta cobrar.', en: { x: 380, y: 330, escala: 0.2, w: 240, h: 170 }, muestra: [2, 7] },
    canchas: { nombre: 'Canchas', cartel: 'Complejo La Cancha', modulo: 'alquileres', pista: 'Tocá una cancha', resumen: 'Cada cancha, con quién juega ahora y qué horas quedan.', en: { x: 760, y: 470, escala: 0.26, w: 300, h: 190 }, muestra: [0, 1] },
    gimnasio: { nombre: 'Gimnasio', cartel: 'Box Norte', modulo: 'gimnasio', pista: 'Tocá a alguien', resumen: 'La clase de las 19, con quién vino, qué lugares quedan y a quién se le vence la cuota.', en: { x: 590, y: 630, escala: 0.2, w: 280, h: 170 }, muestra: [4, 2] },
    peluqueria: { nombre: 'Peluquería', cartel: 'Estudio Norte', modulo: 'turnos', pista: 'Tocá un sillón', resumen: 'Quién está en cada sillón, quién sigue y qué huecos quedan para ofrecer.', en: { x: 890, y: 165, escala: 0.2, w: 280, h: 170 }, muestra: [0, 2] },
    tienda: { nombre: 'Tienda', cartel: 'Nébula Moda', modulo: 'tienda', pista: 'Tocá una prenda', resumen: 'Cada producto, con su precio, sus talles y cuántos quedan.', en: { x: 610, y: 215, escala: 0.2, w: 270, h: 170 }, muestra: [1, 3] },
    traslados: { nombre: 'Traslados', cartel: 'Traslados del Iguazú', modulo: 'traslados', pista: 'Tocá un destino', resumen: 'Cada destino, con su foto, su precio y cuántos te escribieron.', en: { x: 330, y: 690, escala: 0.3, w: 320, h: 196 }, muestra: [1, 0] },
    kiosco: { nombre: 'Kiosco', cartel: 'Kiosco La Esquina', modulo: 'pos', pista: 'Tocá algo del mostrador', resumen: 'La venta, el fiado, el cajón y lo que hay que reponer.', en: { x: 1010, y: 410, escala: 0.2, w: 280, h: 170 }, muestra: [0, 1, 2] },
}

/** El recorrido que se hace solo, y cuánto dura cada parada. Al terminar un negocio, vuela al que sigue. */
export function recorrido(lugar: IdLugar): { vista: Omit<Vista, 'lugar'>; ms: number }[] {
    return [
        { vista: { paso: 'ciudad' }, ms: 2300 },
        ...(lugar === 'hotel' ? [{ vista: { paso: 'frente' as const }, ms: 2200 }] : []),
        { vista: { paso: 'adentro' }, ms: 2800 },
        ...LUGARES[lugar].muestra.map(cual => ({ vista: { paso: 'detalle' as const, cual }, ms: 4000 })),
        { vista: { paso: 'adentro' }, ms: 1300 },
    ]
}
