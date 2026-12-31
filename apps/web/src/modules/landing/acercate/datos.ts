// Los lugares de la ciudad a los que se baja en «Acercate» y qué se ve adentro. Todo es de muestra: negocios, nombres y montos
// inventados. Lo que dice cada uno es lo que el panel de Alquileres muestra de verdad (Hoy, Reservas, Qué hay libre).

export type IdLugar = 'hotel' | 'canchas'
/** Hasta dónde se bajó: desde el planeta hasta una habitación o una cancha. */
export type Paso = 'orbita' | 'ciudad' | 'frente' | 'adentro' | 'detalle'
export interface Vista { lugar: IdLugar; paso: Paso; cual?: number }

export interface Detalle {
    titulo: string
    bajada: string
    /** Lo que pasa ahora, en una frase. */
    ahora: string
    /** Lo que el dueño tiene que hacer o cobrar, si hay algo. */
    pendiente?: string
    horas?: { hora: string; libre: boolean }[]
}

export type EstadoHab = 'ocupada' | 'llega' | 'seva' | 'limpiar' | 'libre'
export interface Habitacion extends Detalle { numero: string; estado: EstadoHab; col: number; piso: number }
export const ROTULO_HAB: Record<EstadoHab, string> = { ocupada: 'Ocupada', llega: 'Llega hoy', seva: 'Se va hoy', limpiar: 'A limpiar', libre: 'Libre' }

const hab = (numero: string, col: number, piso: number, estado: EstadoHab, bajada: string, ahora: string, pendiente?: string): Habitacion => ({ numero, col, piso, estado, titulo: `Habitación ${numero}`, bajada, ahora, pendiente })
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

export type TipoCancha = 'futbol' | 'padel' | 'tenis'
export interface Cancha extends Detalle { tipo: TipoCancha; corto: string; x: number; y: number; w: number; h: number; jugando: boolean; techada?: boolean }
const horas = (xs: string, desde = 18) => [...xs].map((x, i) => ({ hora: `${desde + i}`, libre: x === '.' }))
export const CANCHAS: Cancha[] = [
    { tipo: 'futbol', corto: 'Cancha 1', titulo: 'Cancha 1', bajada: 'Fútbol 5, césped sintético. $45.000 la hora.', ahora: 'Juega Juan hasta las 19.', pendiente: 'Falta cobrarle $22.500.', horas: horas('x.xx.'), x: 14, y: 20, w: 124, h: 74, jugando: true },
    { tipo: 'futbol', corto: 'Cancha 2', titulo: 'Cancha 2', bajada: 'Fútbol 5, techada. $52.000 la hora.', ahora: 'Libre hasta las 20. Después, Mateo.', horas: horas('..x.x'), x: 162, y: 20, w: 124, h: 74, jugando: false, techada: true },
    { tipo: 'padel', corto: 'Pádel', titulo: 'Pádel', bajada: 'Cristal panorámico. $36.000 la hora.', ahora: 'Juega Camila hasta las 19.', pendiente: 'Todos los jueves: turno fijo.', horas: horas('xx..x'), x: 14, y: 124, w: 80, h: 42, jugando: true },
    { tipo: 'tenis', corto: 'Tenis', titulo: 'Tenis', bajada: 'Polvo de ladrillo. $28.000 la hora.', ahora: 'Libre ahora.', horas: horas('..x..'), x: 112, y: 120, w: 92, h: 48, jugando: false },
]

export const LUGARES: Record<IdLugar, { nombre: string; cartel: string; pista: string; en: { x: number; y: number; escala: number } }> = {
    hotel: { nombre: 'Hotel o cabañas', cartel: 'Posada del Río', pista: 'Tocá una habitación', en: { x: 380, y: 330, escala: 0.2 } },
    canchas: { nombre: 'Canchas', cartel: 'Complejo La Cancha', pista: 'Tocá una cancha', en: { x: 760, y: 470, escala: 0.26 } },
}

/** El recorrido que se hace solo, y cuánto dura cada parada. Al terminar uno, sigue el otro. */
export const RECORRIDO: Record<IdLugar, { vista: Omit<Vista, 'lugar'>; ms: number }[]> = {
    hotel: [
        { vista: { paso: 'ciudad' }, ms: 2600 }, { vista: { paso: 'frente' }, ms: 2400 }, { vista: { paso: 'adentro' }, ms: 2800 },
        { vista: { paso: 'detalle', cual: 2 }, ms: 4200 }, { vista: { paso: 'detalle', cual: 7 }, ms: 4200 }, { vista: { paso: 'adentro' }, ms: 2200 },
    ],
    canchas: [
        { vista: { paso: 'ciudad' }, ms: 2400 }, { vista: { paso: 'adentro' }, ms: 2800 },
        { vista: { paso: 'detalle', cual: 0 }, ms: 4200 }, { vista: { paso: 'detalle', cual: 1 }, ms: 4200 }, { vista: { paso: 'detalle', cual: 2 }, ms: 4200 }, { vista: { paso: 'adentro' }, ms: 2200 },
    ],
}
