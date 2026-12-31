// El alta de Traslados: lo que se cargó en los pasos de destinos, vehículos y página, con la forma en que lo recibe la
// API (wizard.traslados del checkout → SubscriptionsService.armarPaginaDeTraslados), y de vuelta, para retomar el alta.
import type { AltaTraslados } from '@/lib/api'
import { plano, type DatosAlta, type DestinoAlta, type VehiculoAlta } from './modelo'

export function altaTrasladosDe(d: DatosAlta): AltaTraslados {
  return {
    destinos: d.destinos.filter(x => x.nombre.trim()).map(x => ({ nombre: x.nombre.trim(), precio: x.precio, ...(x.foto ? { foto: x.foto } : {}) })),
    vehiculos: d.flota.filter(v => v.nombre.trim())
      .map(v => ({ nombre: v.nombre.trim(), pasajeros: v.pasajeros, valijas: v.valijas, aire: v.aire, ...(v.foto ? { foto: v.foto } : {}) })),
    ...(d.plantilla ? { plantilla: d.plantilla } : {}),
    ...(d.fotoPortada ? { fotoPortada: d.fotoPortada } : {}),
  }
}

export function datosDeAltaTraslados(t: AltaTraslados | undefined): Partial<DatosAlta> {
  if (!t) return {}
  return {
    destinos: t.destinos.map((x, i): DestinoAlta => ({ id: `guardado-${i}`, nombre: x.nombre, precio: x.precio, foto: x.foto ?? '' })),
    flota: t.vehiculos.map((v, i): VehiculoAlta => ({ id: `guardado-${i}`, nombre: v.nombre, pasajeros: v.pasajeros, valijas: v.valijas, aire: v.aire, foto: v.foto ?? '' })),
    plantilla: t.plantilla ?? null,
    fotoPortada: t.fotoPortada ?? '',
  }
}

const DE_IGUAZU = ['Aeropuerto de Puerto Iguazú', 'Cataratas, lado argentino', 'Cataratas, lado brasileño', 'Foz do Iguaçu', 'Ciudad del Este', 'Hito Tres Fronteras', 'Ruinas de San Ignacio', 'Posadas']
const DE_POSADAS = ['Aeropuerto de Posadas', 'Terminal de Posadas', 'Encarnación', 'Ruinas de San Ignacio', 'Puerto Iguazú', 'Ituzaingó', 'Oberá']
const DE_BUENOS_AIRES = ['Aeropuerto de Ezeiza', 'Aeroparque', 'Terminal de Retiro', 'Puerto de Buenos Aires', 'Mar del Plata', 'Rosario', 'La Plata']

export interface ZonaDeDestinos { zona: string; lugares: string[] }
const MISIONES: ZonaDeDestinos = { zona: 'Misiones', lugares: ['Minas de Wanda', 'Saltos del Moconá', 'Salto Encantado', 'Saltos del Tabay', 'Jardín Botánico de Oberá', 'Cruz de Santa Ana'] }
const ZONAS_DE_IGUAZU: ZonaDeDestinos[] = [
  { zona: 'Puerto Iguazú', lugares: ['La Aripuca', 'Güirá Oga', 'Duty Free Shop', 'Icebar Iguazú', 'Fly Park', 'Jardín de los Picaflores', 'Casa de Botellas', 'Museo Imágenes de la Selva'] },
  MISIONES,
  { zona: 'Foz do Iguaçu', lugares: ['Parque das Aves', 'Represa de Itaipú', 'Templo Budista', 'Museo de Cera y Dinosaurios'] },
  { zona: 'Ciudad del Este', lugares: ['Saltos del Monday', 'Lago Acaray'] },
]

/** Los paseos de la zona, además de los sugeridos: se abren con «Ver más lugares». Vacío si no los conocemos. */
export function masDestinos(ciudad: string): ZonaDeDestinos[] {
  const c = plano(ciudad.trim())
  if (/iguazu/.test(c)) return ZONAS_DE_IGUAZU
  return /posadas/.test(c) ? [MISIONES] : []
}

/** Destinos para cargar con un toque, según la ciudad base. Son nombres: el precio siempre lo pone cada uno. */
export function destinosSugeridos(ciudad: string): string[] {
  const c = plano(ciudad.trim())
  if (/iguazu/.test(c)) return DE_IGUAZU
  if (/posadas/.test(c)) return DE_POSADAS
  if (/buenos aires|\bcaba\b|capital federal|ezeiza/.test(c)) return DE_BUENOS_AIRES
  return ['Aeropuerto', 'Terminal de ómnibus', 'Hoteles y cabañas', 'Viajes a otras ciudades']
}
