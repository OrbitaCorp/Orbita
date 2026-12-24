// Catálogo online de Turnos (datos/catalogo.ts): lectura validada, rubros, textos y ejemplos.
import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS as RUBROS, rubroPorKey } from '@/modules/turnos/datos'
import {
  LIMITES_CATALOGO, MAX_DATOS_CONFIG, articuloDe, ejemplosCatalogo, entraEnDatos, leerCatalogo, leerCatalogoPublico, mensajePedido,
  ofreceCatalogo, porCategoria, productosVisibles, recomiendaCatalogo, type ProductoCatalogo,
} from '../catalogo'

const prod = (x: Partial<ProductoCatalogo> = {}): ProductoCatalogo => ({ id: 'a', nombre: 'Pomada mate', precio: 12000, disponible: true, ...x })

describe('leer el catálogo', () => {
  it('sale de datos.publico.catalogo y conserva lo válido', () => {
    const datos = { publico: { tolerancia: 10, catalogo: { activo: true, productos: [
      { id: 'a', nombre: ' Pomada  mate ', precio: 12000, descripcion: 'Fijación fuerte', foto: 'https://x.supabase.co/a.jpg', categoria: 'Peinado', disponible: true },
    ] } }, turnos: {} }
    expect(leerCatalogo(datos)).toEqual({ activo: true, productos: [
      { id: 'a', nombre: 'Pomada mate', precio: 12000, descripcion: 'Fijación fuerte', foto: 'https://x.supabase.co/a.jpg', categoria: 'Peinado', disponible: true },
    ] })
  })

  it('sin catálogo, o con cualquier otra cosa, es uno vacío y apagado', () => {
    for (const d of [null, undefined, 'x', [], {}, { publico: null }, { publico: { catalogo: 'si' } }, { publico: { catalogo: [] } }]) {
      expect(leerCatalogo(d)).toEqual({ activo: false, productos: [] })
    }
    expect(leerCatalogo({ publico: { catalogo: { activo: 'true', productos: 'x' } } })).toEqual({ activo: false, productos: [] })
  })

  it('descarta los productos sin nombre o sin precio válido', () => {
    const c = leerCatalogoPublico({ catalogo: { activo: true, productos: [
      { nombre: '', precio: 100 }, { nombre: 'Sin precio' }, { nombre: 'Texto', precio: '100' }, { nombre: 'Negativo', precio: -1 },
      { nombre: 'Infinito', precio: Infinity }, { nombre: 'Caro', precio: LIMITES_CATALOGO.precio + 1 }, null, 'x',
      { nombre: 'Bien', precio: 99.6 },
    ] } })
    expect(c.productos).toEqual([{ id: 'p9', nombre: 'Bien', precio: 100, disponible: true }])
  })

  it('lo opcional que no sirve queda afuera y los textos largos se recortan', () => {
    const [p] = leerCatalogoPublico({ catalogo: { activo: true, productos: [{
      id: 'con espacios', nombre: 'N'.repeat(200), precio: 5, descripcion: '   ', categoria: 'C'.repeat(99),
      foto: 'data:image/png;base64,AAAA', disponible: 'no',
    }] } }).productos
    expect(p.id).toBe('p1')
    expect(p.nombre).toHaveLength(LIMITES_CATALOGO.nombre)
    expect(p.categoria).toHaveLength(LIMITES_CATALOGO.categoria)
    expect(p).not.toHaveProperty('descripcion')
    expect(p).not.toHaveProperty('foto')
    // Solo un false explícito lo saca del sitio.
    expect(p.disponible).toBe(true)
  })

  it('solo acepta fotos https', () => {
    const foto = (f: unknown) => leerCatalogoPublico({ catalogo: { productos: [{ nombre: 'x', precio: 1, foto: f }] } }).productos[0].foto
    expect(foto('https://cdn.orbita.site/f.webp')).toBe('https://cdn.orbita.site/f.webp')
    expect(foto('http://inseguro.com/f.jpg')).toBeUndefined()
    expect(foto('javascript:alert(1)')).toBeUndefined()
    expect(foto('https://a.com/"onerror=x')).toBeUndefined()
    expect(foto(`https://a.com/${'x'.repeat(LIMITES_CATALOGO.foto)}`)).toBeUndefined()
  })

  it('respeta el tope de productos y no repite ids', () => {
    const productos = Array.from({ length: 30 }, (_, i) => ({ id: i < 2 ? 'mismo' : `p-${i}`, nombre: `P ${i}`, precio: i }))
    const c = leerCatalogoPublico({ catalogo: { activo: true, productos } })
    expect(c.productos).toHaveLength(LIMITES_CATALOGO.productos)
    expect(new Set(c.productos.map(p => p.id)).size).toBe(LIMITES_CATALOGO.productos)
    expect(c.productos[1].id).toBe('mismo-2')
  })
})

describe('qué se ve en el sitio', () => {
  it('nada si está apagado; si no, los disponibles', () => {
    const productos = [prod(), prod({ id: 'b', disponible: false })]
    expect(productosVisibles({ activo: false, productos })).toEqual([])
    expect(productosVisibles({ activo: true, productos }).map(p => p.id)).toEqual(['a'])
    expect(productosVisibles(null)).toEqual([])
  })

  it('agrupa por categoría en el orden en que aparecen, con los sueltos al final', () => {
    const g = porCategoria([prod({ id: '1' }), prod({ id: '2', categoria: 'Barba' }), prod({ id: '3', categoria: 'Peinado' }), prod({ id: '4', categoria: 'Barba' })])
    expect(g.map(x => [x.categoria, x.productos.map(p => p.id)])).toEqual([['Barba', ['2', '4']], ['Peinado', ['3']], [null, ['1']]])
  })

  it('mide el datos entero contra el tope de la API', () => {
    expect(entraEnDatos({ publico: {} })).toBe(true)
    expect(entraEnDatos({ x: 'y'.repeat(MAX_DATOS_CONFIG) })).toBe(false)
    // El catálogo más grande posible tiene que dejar lugar para lo demás de `datos`.
    const lleno = { activo: true, productos: Array.from({ length: LIMITES_CATALOGO.productos }, (_, i) => ({
      id: `p${i}`, nombre: 'N'.repeat(LIMITES_CATALOGO.nombre), precio: LIMITES_CATALOGO.precio, descripcion: 'D'.repeat(LIMITES_CATALOGO.descripcion),
      foto: `https://x.supabase.co/storage/v1/object/public/storefront/negocio/${'f'.repeat(80)}.webp`, categoria: 'C'.repeat(LIMITES_CATALOGO.categoria), disponible: true,
    })) }
    expect(JSON.stringify(lleno).length).toBeLessThan(MAX_DATOS_CONFIG * 0.7)
  })
})

describe('rubros', () => {
  it('no se ofrece en consultas, centros médicos, clínicas, psicología ni fono; sí en el resto', () => {
    expect(RUBROS.filter(r => !ofreceCatalogo(r)).map(r => r.key).sort()).toEqual(['centro-medico', 'clinica', 'consulta', 'fono', 'psico'])
  })

  it('se recomienda en belleza y cuidado personal, no en los demás', () => {
    const recomendados = RUBROS.filter(recomiendaCatalogo).map(r => r.key).sort()
    expect(recomendados).toEqual(['barberia', 'depilacion', 'estetica', 'estilista', 'maquillaje', 'peluqueria', 'pestanas', 'spa', 'tatuajes', 'unas'])
  })

  it('cada rubro que lo ofrece tiene ejemplos válidos', () => {
    for (const r of RUBROS.filter(ofreceCatalogo)) {
      const ej = ejemplosCatalogo(r)
      expect(ej.length).toBeGreaterThan(0)
      expect(ej[0].nombre).not.toBe('Producto de ejemplo')
      // Pasan la misma validación que lo guardado.
      expect(leerCatalogoPublico({ catalogo: { activo: true, productos: ej } }).productos).toEqual(ej)
    }
    expect(ejemplosCatalogo(rubroPorKey('barberia')).map(p => p.nombre)).toContain('Aceite para barba')
    expect(ejemplosCatalogo(rubroPorKey('unas')).map(p => p.nombre)).toContain('Esmalte semipermanente')
  })
})

describe('el mensaje de WhatsApp', () => {
  it('arma el pedido con el artículo, el producto y el precio', () => {
    expect(mensajePedido({ nombre: 'Pomada mate', precio: 12000 })).toBe('Hola, quiero la Pomada mate ($12.000) que vi en tu página')
    expect(mensajePedido({ nombre: 'Aceite para barba', precio: 9500 })).toBe('Hola, quiero el Aceite para barba ($9.500) que vi en tu página')
  })

  it('elige el artículo en los casos comunes', () => {
    const casos: [string, string][] = [
      ['Shampoo', 'el'], ['Esmalte semipermanente', 'el'], ['Sérum', 'el'], ['Kit de uñas', 'el'], ['Jabón neutro', 'el'],
      ['Crema', 'la'], ['Loción', 'la'], ['Base líquida', 'la'], ['Máscara capilar', 'la'],
      ['Sales de baño', 'las'], ['Velas', 'las'], ['Guantes', 'los'], ['Aros', 'los'],
    ]
    for (const [nombre, art] of casos) expect([nombre, articuloDe(nombre)]).toEqual([nombre, art])
  })
})
