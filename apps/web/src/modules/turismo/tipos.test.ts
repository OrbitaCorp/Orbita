import { describe, expect, it } from 'vitest'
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
} from './tipos'

describe('Rubro Turismo — tipos, 5 plantillas y helpers', () => {
  it('define 5 plantillas distintas con ids únicos', () => {
    expect(PLANTILLAS_TURISMO).toHaveLength(5)
    const ids = new Set(PLANTILLAS_TURISMO.map((p) => p.id))
    expect(ids.size).toBe(5)
    for (const p of PLANTILLAS_TURISMO) {
      expect(esPlantillaTurismo(p.id)).toBe(true)
    }
    expect(esPlantillaTurismo('vidriera')).toBe(false)
    expect(obtenerPlantillaTurismo('inexistente').id).toBe('turismo-selva')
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
  })
})
