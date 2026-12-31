// El rubro de cada espacio, con su ícono, para la grilla de "¿A qué espacio
// querés entrar?" (ElegirEspacio). Los de Turnos van copiados de RUBROS_TURNOS
// (modules/turnos/datos) porque el login no carga los datos de ese módulo; un
// test cuida que sean los mismos.
import {
  Activity, Apple, BookOpen, Brain, Brush, Building2, CarFront, Dumbbell, Ear, Eye, Feather, Flower, Footprints, Hand, Hospital, House, Leaf, PenTool, ScanBarcode,
  Scissors, Smile, Sparkles, Stethoscope, Store, Syringe, UserRound, Zap, type LucideIcon,
} from 'lucide-react'
import { moduloDe, type Espacio } from '@/lib/auth/espacios'
import { rubroDeTurnos } from '@/lib/reservas/destinoPanel'

export interface RubroDeEspacio { label: string; Icon: LucideIcon }

export const DE_TURNOS: Record<string, RubroDeEspacio> = {
  barberia: { label: 'Barbería', Icon: Scissors },
  peluqueria: { label: 'Peluquería', Icon: Scissors },
  estilista: { label: 'Estilista independiente', Icon: UserRound },
  maquillaje: { label: 'Maquillaje', Icon: Brush },
  estetica: { label: 'Centro de estética', Icon: Sparkles },
  unas: { label: 'Uñas / manicuría', Icon: Hand },
  pestanas: { label: 'Pestañas y cejas', Icon: Eye },
  depilacion: { label: 'Depilación', Icon: Feather },
  spa: { label: 'Spa y masajes', Icon: Flower },
  tatuajes: { label: 'Tatuajes y piercing', Icon: PenTool },
  consulta: { label: 'Consulta médica particular', Icon: Stethoscope },
  'centro-medico': { label: 'Centro médico', Icon: Building2 },
  clinica: { label: 'Clínica', Icon: Hospital },
  odonto: { label: 'Clínica odontológica', Icon: Smile },
  'medicina-estetica': { label: 'Clínica de medicina estética', Icon: Syringe },
  kinesio: { label: 'Kinesiólogo o fisioterapeuta', Icon: Activity },
  psico: { label: 'Psicología', Icon: Brain },
  nutricion: { label: 'Nutricionista', Icon: Apple },
  podologia: { label: 'Podología', Icon: Footprints },
  fono: { label: 'Fonoaudiología', Icon: Ear },
  'medicina-alternativa': { label: 'Medicina alternativa', Icon: Leaf },
  electro: { label: 'Electroestimulación', Icon: Zap },
  clases: { label: 'Clases particulares', Icon: BookOpen },
}

const DEL_MODULO: Record<string, RubroDeEspacio> = {
  Tienda: { label: 'Tienda', Icon: Store },
  Traslados: { label: 'Página web de traslados', Icon: CarFront },
  Turnos: { label: 'Turnos', Icon: Scissors },
  Alquileres: { label: 'Alquileres', Icon: House },
  Gimnasio: { label: 'Gimnasio', Icon: Dumbbell },
  'Punto de venta': { label: 'Punto de venta', Icon: ScanBarcode },
}

export const rubroDeEspacio = (e: Espacio): RubroDeEspacio =>
  DE_TURNOS[rubroDeTurnos(e.industry, e.subrubros) ?? ''] ?? DEL_MODULO[moduloDe(e)]

/** Desde cuántos espacios hay buscador y se ordenan por nombre; con menos se ven de un vistazo. */
export const CON_BUSCADOR = 9

const plano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Los espacios a mostrar: los que coinciden con lo buscado por nombre, rubro o dirección. */
export function espaciosAMostrar(espacios: Espacio[], busqueda: string): Espacio[] {
  const lista = espacios.length < CON_BUSCADOR ? espacios : [...espacios].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const palabras = plano(busqueda).split(/\s+/).filter(Boolean)
  return lista.filter(e => {
    const texto = plano(`${e.nombre} ${moduloDe(e)} ${rubroDeEspacio(e).label} ${e.subdominio}`)
    return palabras.every(p => texto.includes(p))
  })
}

/** Columnas en una pantalla ancha: que las filas queden completas con pocos y no haya que deslizar con muchos. */
export const columnasDe = (n: number): number => (n >= 10 ? 4 : n === 2 || n === 4 ? 2 : 3)

/** El ancho de la tarjeta que contiene la grilla (login, vuelta de Google y app). */
export const anchoDeLaTarjeta = (n: number): number => ({ 2: 520, 3: 720, 4: 940 })[columnasDe(n)] ?? 720
