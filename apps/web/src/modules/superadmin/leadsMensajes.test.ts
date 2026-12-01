import { describe, expect, it } from 'vitest'
import type { MarketingLead } from '@/lib/platform/api'
import {
  CATALOGO_GUIONES_TIENDA,
  armarNotaSeguimiento,
  detectarSubrubroTienda,
  esIguazuLead,
  generarBloquesTienda,
  guionRecomendadoParaLead,
  seleccionarTandaDelDia,
  tiendaRecomendadaParaLead,
  whatsappConTexto,
  type TiendaEjemplo,
} from './leadsMensajes'

function leadBase(overrides: Partial<MarketingLead> = {}): MarketingLead {
  return {
    id: 'lead-1',
    clave: 'tienda::eldorado::coquetas-boutique',
    rubro: 'TIENDA',
    subrubro: 'Tienda de ropa de mujer',
    clasificacion: 'LEAD',
    negocio: 'Coquetas Boutique',
    zona: 'Norte',
    departamento: 'Eldorado',
    localidad: 'Eldorado',
    telefono: '+54 3751 40-4175',
    whatsappUrl: 'https://wa.me/5493751404175',
    instagram: '@coquetas10',
    webActual: 'Sin sitio web',
    resenas: null,
    direccion: null,
    fuente: 'Somaini',
    contactado: false,
    contactadoPor: null,
    contactadoAt: null,
    estado: 'NUEVO',
    asignadoA: null,
    notas: null,
    createdAt: '2026-11-25T12:00:00.000Z',
    updatedAt: '2026-11-25T12:00:00.000Z',
    ...overrides,
  }
}

describe('leadsMensajes', () => {
  it('detecta subrubros de tienda (CALZADO, INDUMENTARIA y OTRO)', () => {
    expect(detectarSubrubroTienda('Zapatería')).toBe('CALZADO')
    expect(detectarSubrubroTienda('Calzados y accesorios')).toBe('CALZADO')
    expect(detectarSubrubroTienda('Tienda de ropa de mujer')).toBe('INDUMENTARIA')
    expect(detectarSubrubroTienda('Lencería / Accesorios')).toBe('INDUMENTARIA')
    expect(detectarSubrubroTienda('Regalería')).toBe('OTRO')
    expect(detectarSubrubroTienda('Joyería')).toBe('OTRO')
  })

  it('normaliza Puerto Iguazú sin importar tildes o mayúsculas', () => {
    expect(esIguazuLead('Puerto Iguazú')).toBe(true)
    expect(esIguazuLead('  puerto iguazu ')).toBe(true)
    expect(esIguazuLead('Eldorado')).toBe(false)
  })

  it('recomienda el guion adecuado según estado, localidad y canales', () => {
    expect(guionRecomendadoParaLead(leadBase({ localidad: 'Puerto Iguazú' }))).toBe('VAR_C_IGUAZU')
    expect(guionRecomendadoParaLead(leadBase({ localidad: 'Eldorado' }))).toBe('VAR_A')
    expect(guionRecomendadoParaLead(leadBase({ whatsappUrl: null, instagram: '@salome' }))).toBe('SOLO_IG')
    expect(guionRecomendadoParaLead(leadBase({ contactado: true, estado: 'CONTACTADO', instagram: '@coquetas10' }))).toBe('SEG_D3_IG')
    expect(guionRecomendadoParaLead(leadBase({ contactado: true, estado: 'CONTACTADO', instagram: null }))).toBe('SEG_D3_WPP')
    expect(guionRecomendadoParaLead(leadBase({ contactado: true, estado: 'RESPONDIO' }))).toBe('RESP_MENSAJE')
  })

  it('genera bloques interpolados por rubro y sin frases prohibidas', () => {
    const calzado = generarBloquesTienda(
      leadBase({ negocio: 'Alma Mía Zapatería', subrubro: 'Zapatería', instagram: null, localidad: 'Puerto Iguazú' }),
      'VAR_A',
    )
    expect(calzado.bloques[1]).toBe('Estaba viendo Alma Mía Zapatería en Puerto Iguazú')
    expect(calzado.bloques[2]).toContain('numeración/precios')

    const iguazuSinIg = generarBloquesTienda(
      leadBase({ negocio: 'Alma Mía Zapatería', subrubro: 'Zapatería', instagram: null, localidad: 'Puerto Iguazú' }),
      'VAR_C_IGUAZU',
    )
    expect(iguazuSinIg.bloques[0]).toBe('Hola! Cómo andan? Soy Mateo')
    expect(iguazuSinIg.bloques[1]).toBe('Vi el local de Alma Mía Zapatería acá en Iguazú y que todavía no tienen tienda web')
    expect(iguazuSinIg.bloques[2]).toContain('numeración y stock al día')
    expect(iguazuSinIg.bloques[2]).toContain('podemos coordinar')
    expect(iguazuSinIg.bloques[2]).toContain('10k mensuales')

    const iguazuConIg = generarBloquesTienda(
      leadBase({ negocio: 'Antonela Carvallo Modas Plus Size', subrubro: 'Tienda de talles grandes', instagram: '@antonelacarvallo', localidad: 'Puerto Iguazú' }),
      'VAR_C_IGUAZU',
    )
    expect(iguazuConIg.bloques[0]).toBe('Hola! Cómo andan? Soy Mateo')
    expect(iguazuConIg.bloques[1]).toBe('Vi el Instagram de Antonela Carvallo Modas Plus Size y que todavía venden sin tienda web')
    expect(iguazuConIg.bloques[2]).toContain('con precios, talles y stock al día')
    expect(iguazuConIg.bloques[2]).toContain('10k mensuales')

    const otro = generarBloquesTienda(
      leadBase({ negocio: 'Presentitos', subrubro: 'Regalería' }),
      'VAR_A',
    )
    expect(otro.bloques[2]).toContain('catálogo online')

    // Verifica que ninguno de los guiones use frases descartadas ni competidores
    for (const meta of CATALOGO_GUIONES_TIENDA) {
      const generado = generarBloquesTienda(leadBase(), meta.tipo)
      const textoCompleto = generado.bloques.join(' ').toLowerCase()
      expect(textoCompleto).not.toContain('armamos tiendas')
      expect(textoCompleto).not.toContain('mercado pago')
      expect(textoCompleto).not.toContain('tienda nube')
      expect(textoCompleto).not.toContain('tiendanube')
      expect(generado.bloques.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('todos los guiones cierran con el gancho, el Instagram y la web, y ofrecen o muestran la tienda de un cliente', () => {
    for (const { tipo, canalSugerido } of CATALOGO_GUIONES_TIENDA) {
      const { bloques } = generarBloquesTienda(leadBase(), tipo)
      const cierre = bloques[bloques.length - 1]
      expect(cierre, tipo).toMatch(/descuentos, cupones.*promos.*juegos/)
      expect(cierre, tipo).toContain(canalSugerido === 'IG' ? ': @orbita.site\n' : ': https://www.instagram.com/orbita.site\n')
      expect(cierre, tipo).toContain(': https://www.orbita.site')
      // Una sola vez: los que ya la ofrecen en el cuerpo no la repiten en el cierre.
      expect(bloques.join('\n').match(/clientes? nuestros?/g), tipo).toHaveLength(1)
    }
  })

  it('la variante con precio aclara que los juegos son del paquete Avanzado', () => {
    const { bloques } = generarBloquesTienda(leadBase({ localidad: 'Puerto Iguazú' }), 'VAR_C_IGUAZU')
    expect(bloques[bloques.length - 1]).toContain('con el paquete Avanzado también juegos')
  })

  it('sin WhatsApp, el cierre usa la mención de Instagram en cualquier guion', () => {
    const { bloques } = generarBloquesTienda(leadBase({ whatsappUrl: null }), 'RESP_PRECIO')
    expect(bloques[bloques.length - 1]).toContain('@orbita.site')
    expect(bloques[bloques.length - 1]).not.toContain('instagram.com')
  })

  it('muestra la tienda elegida o, sin elegir, el directorio', () => {
    const ejemplo: TiendaEjemplo = { nombre: 'Tienda Uno', descripcion: null, url: 'https://uno.orbita.site/' }
    expect(generarBloquesTienda(leadBase(), 'RESP_EJEMPLO', ejemplo).bloques[1]).toBe('Tienda Uno: https://uno.orbita.site/')
    expect(generarBloquesTienda(leadBase(), 'RESP_EJEMPLO').bloques[1]).toBe('https://www.orbita.site/tiendas')
  })

  it('recomienda una tienda del rubro del lead y ninguna si no hay parecida', () => {
    const perfumes: TiendaEjemplo = { nombre: 'Aromas', descripcion: 'Perfumería', url: 'https://aromas.orbita.site/' }
    const ropa: TiendaEjemplo = { nombre: 'Uno', descripcion: 'Ropa deportiva', url: 'https://uno.orbita.site/' }
    const calzado: TiendaEjemplo = { nombre: 'Dos', descripcion: 'Zapatillas', url: 'https://dos.orbita.site/' }
    const zapateria = leadBase({ negocio: 'Pasos', subrubro: 'Zapatería' })

    expect(tiendaRecomendadaParaLead(leadBase(), [perfumes, calzado, ropa])).toBe(ropa)
    expect(tiendaRecomendadaParaLead(zapateria, [perfumes, ropa, calzado])).toBe(calzado)
    expect(tiendaRecomendadaParaLead(zapateria, [perfumes, ropa])).toBe(ropa)
    expect(tiendaRecomendadaParaLead(leadBase({ negocio: 'Presentitos', subrubro: 'Regalería' }), [perfumes, ropa])).toBeNull()
    expect(tiendaRecomendadaParaLead(leadBase(), [])).toBeNull()
  })

  it('arma URL de WhatsApp con texto codificado o null si falta teléfono', () => {
    expect(whatsappConTexto(null, 'Hola!')).toBeNull()
    expect(whatsappConTexto('https://wa.me/5493751404175', 'Hola! Cómo andan?')).toBe(
      'https://wa.me/5493751404175?text=Hola!%20C%C3%B3mo%20andan%3F',
    )
    expect(whatsappConTexto('https://wa.me/5493751404175?source=orbita', 'Hola!')).toBe(
      'https://wa.me/5493751404175?source=orbita&text=Hola!',
    )
  })

  it('arma la nota con fecha de seguimiento y conserva notas previas', () => {
    const ahora = new Date(2026, 10, 28, 10, 0, 0) // 28/11/2026
    expect(armarNotaSeguimiento(leadBase(), 'VAR_A', ahora)).toBe('01/12 IG · Var A')
    expect(armarNotaSeguimiento(leadBase({ instagram: null }), 'VAR_B', ahora)).toBe('01/12 WPP · Var B')
    expect(armarNotaSeguimiento(leadBase({ notas: 'Atiende de tarde' }), 'SEG_D3_IG', ahora)).toBe(
      '02/12 cierre\nAtiende de tarde',
    )
    expect(armarNotaSeguimiento(leadBase(), 'SEG_D7_CIERRE', ahora)).toBe('Sin respuesta · cerrado 28/11')
    expect(armarNotaSeguimiento(leadBase(), 'RESP_MENSAJE', ahora)).toBe('Respondió 28/11')
  })

  it('selecciona hasta 10 leads pendientes con canal digital', () => {
    const lista: MarketingLead[] = [
      leadBase({ id: 'ok-1' }),
      leadBase({ id: 'contactado', contactado: true }),
      leadBase({ id: 'descartado', estado: 'DESCARTADO' }),
      leadBase({ id: 'no-contactar', estado: 'NO_CONTACTAR' }),
      leadBase({ id: 'presencial', whatsappUrl: null, instagram: null }),
      ...Array.from({ length: 12 }, (_, i) => leadBase({ id: `pend-${i}` })),
    ]
    const tanda = seleccionarTandaDelDia(lista, 10)
    expect(tanda).toHaveLength(10)
    expect(tanda[0].id).toBe('ok-1')
    expect(tanda.every((l) => !l.contactado && (l.whatsappUrl || l.instagram))).toBe(true)
  })
})
