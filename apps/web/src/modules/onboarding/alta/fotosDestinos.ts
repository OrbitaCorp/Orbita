// El catálogo de fotos por destino: al sumar un lugar conocido en el alta de Traslados, su foto aparece sola y la página
// no nace vacía. La persona la cambia por una suya o la saca cuando quiere.
//
// Solo entran fotos del lugar de verdad y sin la firma de otro: esto lo publican todos los negocios del rubro. De dónde
// sale cada una está en public/destinos/FUENTES.md. Para sumar un lugar: la foto (3:2, hasta 960 × 640, JPG) en esa
// carpeta y una línea acá.
//
// Mientras se arma el alta, `foto` es la dirección del catálogo (liviana, se puede guardar en el navegador). Recién al
// enviarla se convierte en imagen, que es lo que recibe la API (AltaTrasladosDto).
import type { WizardData } from '@/lib/api'
import { plano, type DestinoAlta } from './modelo'

const CARPETA = '/destinos/'

/** Van en orden: gana el primero que coincide, así que lo más específico va arriba. */
const CATALOGO: readonly [archivo: string, lugar: RegExp][] = [
  ['aeropuerto', /aeropuerto|aeroparque/],
  ['cataratas-brasil', /cataratas.*(brasil|foz)|foz.*cataratas/],
  ['cataratas-argentina', /cataratas|garganta del diablo|parque nacional iguazu/],
  ['san-ignacio', /san ignacio/],
  ['encarnacion', /encarnacion/],
  ['hito-tres-fronteras', /tres fronteras|triple frontera/],
  ['parque-das-aves', /parque das aves|parque de (las )?aves/],
  ['itaipu', /itaipu/],
  ['valle-dinosaurios', /dinosaurio|museo de cera/],
  ['templo-budista', /templo budista/],
  ['foz-do-iguacu', /^foz( do iguacu)?( centro)?$/],
  ['saltos-del-monday', /monday/],
  ['lago-acaray', /acaray/],
  ['ciudad-del-este', /ciudad del este/],
  ['la-aripuca', /aripuca/],
  ['guira-oga', /guira oga/],
  ['duty-free', /duty free/],
  ['fly-park', /fly ?park/],
  ['casa-de-botellas', /casa de (las )?botellas/],
  ['museo-de-la-selva', /museo.*selva/],
  ['minas-de-wanda', /wanda/],
  ['salto-encantado', /salto encantado/],
  ['cruz-santa-ana', /santa ana/],
  ['puerto-iguazu', /^puerto iguazu( centro)?$/],
  ['posadas', /^posadas( centro)?$|costanera de posadas/],
]

/** La foto del catálogo para ese lugar, o '' si no hay. Un aeropuerto lleva la del avión, y una terminal o un hotel ninguna: no la de su ciudad. */
export function fotoDeCatalogo(nombre: string): string {
  const n = plano(nombre).replace(/[^a-z0-9]+/g, ' ').trim()
  const lugar = /terminal|hotel/.test(n) ? undefined : CATALOGO.find(([, re]) => re.test(n))
  return lugar ? `${CARPETA}${lugar[0]}.jpg` : ''
}

export const esDeCatalogo = (foto: string | undefined): foto is string => Boolean(foto?.startsWith(CARPETA))

/** Al cambiar el nombre, la foto acompaña solo si la había puesto el catálogo. Una foto propia no se toca, y la que se sacó no vuelve hasta que el lugar sea otro. */
export function renombrar(d: DestinoAlta, nombre: string): Partial<DestinoAlta> {
  const nueva = fotoDeCatalogo(nombre)
  const acompania = (!d.foto || esDeCatalogo(d.foto)) && nueva !== fotoDeCatalogo(d.nombre)
  return acompania ? { nombre, foto: nueva } : { nombre }
}

async function comoImagen(direccion: string): Promise<string | undefined> {
  try {
    const r = await fetch(direccion)
    if (!r.ok) return undefined
    const blob = await r.blob()
    return await new Promise<string>((ok, mal) => {
      const lector = new FileReader()
      lector.onload = () => ok(String(lector.result))
      lector.onerror = () => mal(lector.error)
      lector.readAsDataURL(blob)
    })
  } catch {
    return undefined // sin esa foto el alta sigue igual: se carga después desde el panel
  }
}

/** Lo que se le manda a la API: las del catálogo, convertidas en imagen. */
export async function conFotosDelCatalogo(wizard: WizardData): Promise<WizardData> {
  if (!wizard.traslados) return wizard
  const destinos = await Promise.all(wizard.traslados.destinos.map(async d => (esDeCatalogo(d.foto) ? { ...d, foto: await comoImagen(d.foto) } : d)))
  return { ...wizard, traslados: { ...wizard.traslados, destinos } }
}
