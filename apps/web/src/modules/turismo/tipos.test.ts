import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  PLANTILLAS_TURISMO,
  esRubroTurismo,
  esPlantillaTurismo,
  obtenerPlantillaTurismo,
  textoPrecioTurismo,
  urlWhatsappMensaje,
  mensajeWhatsappDestino,
  mensajeWhatsappCotizador,
  leerConfigTurismo,
  serializarConfigTurismo,
  mensajeWhatsappChofer,
} from './tipos'

describe('Rubro Turismo — tipos, 10 plantillas y helpers', () => {
  it('define 10 plantillas distintas con ids únicos', () => {
    expect(PLANTILLAS_TURISMO).toHaveLength(10)
    const ids = new Set(PLANTILLAS_TURISMO.map((p) => p.id))
    expect(ids.size).toBe(10)
    for (const p of PLANTILLAS_TURISMO) {
      expect(esPlantillaTurismo(p.id)).toBe(true)
    }
    expect(esPlantillaTurismo('vidriera')).toBe(false)
    expect(obtenerPlantillaTurismo('inexistente').id).toBe('turismo-selva')
  })

  // La API solo acepta las de su lista (TURISMO_HOME_TEMPLATES) y Orbi manda por WhatsApp los links de las de su
  // catálogo (whatsapp-dueno-disenos.ts): si una se queda afuera, el panel la ofrece y la API la rechaza.
  it('coinciden con la lista de la API y con el catálogo de Orbi por WhatsApp', () => {
    const leer = (ruta: string) => readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), 'utf8')
    const dto = leer('../../../../api/src/businesses/dto/set-home-template.dto.ts')
    const m = dto.match(/TURISMO_HOME_TEMPLATES = \[([^\]]*)\]/)
    expect(m).not.toBeNull()
    const api = [...m![1].matchAll(/'(turismo-[a-z]+)'/g)].map((x) => x[1])
    expect(api).toEqual(PLANTILLAS_TURISMO.map((p) => p.id))
    const catalogo = leer('../../../../api/src/whatsapp/whatsapp-dueno-disenos.ts')
    for (const p of PLANTILLAS_TURISMO) expect(catalogo, p.id).toContain(`id: '${p.id}', nombre: '${p.nombre}'`)
  })

  it('cada plantilla tiene su propia foto de portada, y todas son de Misiones', () => {
    const fotos = PLANTILLAS_TURISMO.flatMap((p) => [p.heroDefaultImg, p.sobreDefaultImg])
    expect(new Set(fotos).size).toBe(fotos.length)
    // Las de Misiones van con el prefijo mis-; las dos de antes también son de la provincia.
    for (const f of fotos) expect(f).toMatch(/^\/plantillas-turismo\/(mis-[a-z-]+|cataratas-hero|triple-frontera)\.jpg$/)
  })

  it('detecta el rubro turismo sin importar mayúsculas', () => {
    expect(esRubroTurismo('turismo')).toBe(true)
    expect(esRubroTurismo('Turismo')).toBe(true)
    expect(esRubroTurismo('tienda')).toBe(false)
    expect(esRubroTurismo(undefined)).toBe(false)
  })

  it('formatea precio estimado o consulta por WhatsApp según corresponda', () => {
    expect(textoPrecioTurismo(0)).toEqual({ tienePrecio: false, etiqueta: 'A consultar por WhatsApp' })
    const conPrecio = textoPrecioTurismo(25000)
    expect(conPrecio.tienePrecio).toBe(true)
    expect(conPrecio.etiqueta).toContain('25.000')
  })

  it('arma links de WhatsApp limpios para destinos y cotizador', () => {
    const msgDest = mensajeWhatsappDestino('Cataratas del Iguazú', 30000)
    expect(msgDest).toContain('Cataratas del Iguazú')
    expect(msgDest).toContain('30.000')

    const msgCot = mensajeWhatsappCotizador({
      origen: 'Aeropuerto IGR',
      destino: 'Hotel Cataratas',
      fecha: '2026-12-20',
      pasajeros: '3 a 4 personas',
    })
    expect(msgCot).toContain('Aeropuerto IGR')
    expect(msgCot).toContain('Hotel Cataratas')
    expect(msgCot).toContain('3 a 4 personas')

    const url = urlWhatsappMensaje('+54 9 3757 61-4539', msgCot)
    expect(url).toMatch(/^https:\/\/wa\.me\/5493757614539\?text=/)
    expect(urlWhatsappMensaje('', msgCot)).toBeNull()
  })

  it('serializa y vuelve a leer la configuración de Turismo sin perder datos', () => {
    const base = leerConfigTurismo(null)
    const modificado = {
      ...base,
      heroTitulo: 'Traslados en Puerto Iguazú',
      mostrarCotizador: false,
      experienciaBadge: '+10 años de experiencia',
    }
    const secciones = serializarConfigTurismo({ otra: { x: '1' } }, modificado)
    expect(secciones.otra).toEqual({ x: '1' })
    expect(secciones.turismoHero.titulo).toBe('Traslados en Puerto Iguazú')
    expect(secciones.turismoCotizador.activo).toBe('false')
    expect(secciones.turismoSobreMi.badge).toBe('+10 años de experiencia')
    expect(secciones.turismoChoferes.activo).toBe('false')
  })

  it('serializa y lee choferes opcionales purgando los eliminados', () => {
    const base = leerConfigTurismo(null)
    expect(base.mostrarChoferes).toBe(false)
    expect(base.choferes).toEqual([])

    const conDos = {
      ...base,
      mostrarChoferes: true,
      choferesTitulo: 'Nuestros choferes',
      choferes: [
        {
          id: 'c1',
          nombre: 'Chófer 01 — Damaris',
          vehiculo: 'Chevrolet Spin blanco · A/C',
          descripcion: 'Puntual y conocedora de Iguazú.',
          foto: 'https://img.test/damaris.jpg',
          whatsapp: '5493757367481',
          idiomas: 'Español / Portugués',
        },
        {
          id: 'c2',
          nombre: 'Chófer 02 — Lucas',
          vehiculo: 'Toyota Corolla',
          descripcion: 'Traslados ejecutivos.',
          foto: 'https://img.test/lucas.jpg',
          whatsapp: '',
          idiomas: '',
        },
      ],
    }

    const sec1 = serializarConfigTurismo({ turismoChofer_5: { id: 'viejo', nombre: 'Viejo' } }, conDos)
    expect(sec1.turismoChoferes.activo).toBe('true')
    expect(sec1.turismoChoferes.cantidad).toBe('2')
    expect(sec1.turismoChofer_0.nombre).toBe('Chófer 01 — Damaris')
    expect(sec1.turismoChofer_1.nombre).toBe('Chófer 02 — Lucas')
    expect(sec1.turismoChofer_5).toBeUndefined()

    const leido = leerConfigTurismo({
      business: { id: 'b', name: 'Destino Iguazú', subdomain: 'destino-iguazu', mode: 'SHOWCASE', industry: 'turismo', isActive: true, isPaused: false },
      appearance: { homeTemplateData: { secciones: sec1 } },
    } as never)
    expect(leido.mostrarChoferes).toBe(true)
    expect(leido.choferes).toHaveLength(2)
    expect(leido.choferes[0].vehiculo).toBe('Chevrolet Spin blanco · A/C')

    const msg = mensajeWhatsappChofer('Chófer 01 — Damaris', 'Chevrolet Spin blanco')
    expect(msg).toContain('Chófer 01 — Damaris')
    expect(msg).toContain('Chevrolet Spin blanco')
  })
})
