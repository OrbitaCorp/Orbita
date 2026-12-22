import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

// Dentro de la app de celular no se puede ofrecer nada pago de Órbita (el
// plan, el paquete Avanzado, un dominio): las tiendas de apps no lo permiten y
// rechazan la app. Casi todo lo que invita a pagar termina en Configuración →
// Suscripción, así que ese es el rastro que se sigue acá: todo archivo que
// lleve a esa pantalla tiene que saber si está dentro de la app (`useEnApp`,
// para esconder el botón o cambiar el texto), o figurar abajo con el motivo
// por el que no hace falta.
//
// Si este test falla porque sumaste un cartel o un botón que lleva a
// Suscripción: escondelo dentro de la app como en avanzado/Avanzado.tsx. Si
// solo informa y no invita a pagar, sumalo a SOLO_INFORMAN con su motivo.

const SRC = join(process.cwd(), 'src')

const LLEVA_A_SUSCRIPCION = /vista:\s*'suscripcion'|vista=suscripcion|'configuracion',\s*'suscripcion'|ir\('suscripcion'\)/

const SOLO_INFORMAN: Record<string, string> = {
  'layouts/components/Sidebar.tsx': 'El ítem del menú: Suscripción dentro de la app es de solo consulta.',
  'modules/ventas/panel/configuracion/components/apariencia/secciones/SeccionPlantillasPorDefecto.tsx':
    'Le pasa la acción a DemoPlantillaPremium, que es quien esconde el botón dentro de la app.',
  'modules/ventas/panel/mas/Mas.tsx': 'El ítem «Suscripción» del menú Más del celular: dentro de la app esa pantalla es de solo consulta.',
  'modules/ventas/panel/manual/contenido.ts': 'Texto del manual y su enlace a la pantalla de Suscripción (solo consulta en la app).',
  'modules/ventas/panel/tutoriales/copy.ts': 'El paso «Conocé tu plan» del tutorial: lleva a Suscripción (solo consulta en la app).',
  'pages/onboarding/plan-activado.tsx': 'Es del alta, que no se abre dentro de la app.',
}

function archivos(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap(e => {
    const ruta = join(carpeta, e.name)
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : archivos(ruta)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [ruta] : []
  })
}

const queLlevan = archivos(SRC)
  .filter(ruta => LLEVA_A_SUSCRIPCION.test(readFileSync(ruta, 'utf8')))
  .map(ruta => relative(SRC, ruta).split(sep).join('/'))

describe('lo que lleva a Suscripción sabe si está en la app', () => {
  it('encuentra las pantallas conocidas (si no, el patrón quedó viejo)', () => {
    expect(queLlevan).toContain('modules/ventas/panel/avanzado/Avanzado.tsx')
    expect(queLlevan).toContain('layouts/components/Header.tsx')
  })

  it.each(queLlevan.filter(r => !(r in SOLO_INFORMAN)))('%s usa useEnApp', ruta => {
    expect(readFileSync(join(SRC, ruta), 'utf8')).toMatch(/\buseEnApp\(\)/)
  })

  it('la lista de los que solo informan no tiene entradas viejas', () => {
    for (const ruta of Object.keys(SOLO_INFORMAN)) expect(queLlevan, ruta).toContain(ruta)
  })

  // Estos no navegan ellos mismos (reciben la acción desde afuera), pero son los que muestran el botón.
  it.each([
    'modules/ventas/panel/avanzado/queIncluye.tsx',
    'modules/ventas/panel/configuracion/components/apariencia/DemoPlantillaPremium.tsx',
    'modules/ventas/panel/configuracion/Suscripcion.tsx',
    'modules/ventas/panel/configuracion/Dominios.tsx',
    'layouts/components/SubscriptionStatusBanner.tsx',
  ])('%s usa useEnApp', ruta => {
    expect(readFileSync(join(SRC, ruta), 'utf8')).toMatch(/\buseEnApp\(\)/)
  })
})
