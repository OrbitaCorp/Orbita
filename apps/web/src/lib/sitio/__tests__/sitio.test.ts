import { describe, expect, it } from 'vitest'
import { CONTENIDO_POR_DEFECTO, LIMITES, NOMBRE_DE_SECCION, ORDEN_POR_DEFECTO, SECCION_DE_ANCLA } from '../defaults'
import {
    SITIO_POR_DEFECTO, color, enlace, heroVigente, mismoGuardado, normalizarContenido, normalizarGuardado, normalizarTematica,
    ordenEfectivo, podar, resolver, resolverCrudo, seccionesVisibles,
} from '../normalizar'
import { ANUNCIOS_RETIRADOS, TEMATICAS_DE_FABRICA, TEMATICA_ORIGINAL, tematicaDeFabrica } from '../tematicas'
import { SECCIONES, SECCIONES_CON_ENCABEZADO, SECCIONES_EN_PRUEBA, type Tematica } from '../tipos'

// La API guarda la config del sitio como un documento sin conocer los campos
// (apps/api/src/sitio/documento.ts): el esquema de verdad es normalizar.ts. Lo
// que se fija acá es que, llegue lo que llegue, la portada se dibuja y nada
// escrito por una persona termina en un <style> o en un href sin revisar.

describe('lo de fábrica', () => {
    it('declara todas las secciones, una sola vez, y cada una tiene nombre para el editor', () => {
        expect([...ORDEN_POR_DEFECTO].sort()).toEqual([...SECCIONES].sort())
        expect(Object.keys(NOMBRE_DE_SECCION).sort()).toEqual([...SECCIONES].sort())
        expect(Object.keys(CONTENIDO_POR_DEFECTO.secciones).sort()).toEqual([...SECCIONES_CON_ENCABEZADO].sort())
    })

    it('los textos de fábrica entran en sus propios topes', () => {
        const h = CONTENIDO_POR_DEFECTO.hero
        expect(h.insignia.length).toBeLessThanOrEqual(LIMITES.insignia)
        expect(h.titulo.length).toBeLessThanOrEqual(LIMITES.titulo)
        expect(h.bajada.length).toBeLessThanOrEqual(LIMITES.bajada)
        for (const s of Object.values(CONTENIDO_POR_DEFECTO.secciones)) {
            expect(s.eyebrow.length).toBeLessThanOrEqual(LIMITES.eyebrow)
            expect(s.titulo.length).toBeLessThanOrEqual(LIMITES.titulo)
            expect(s.resalte.length).toBeLessThanOrEqual(LIMITES.resalte)
            expect(s.bajada.length).toBeLessThanOrEqual(LIMITES.bajada)
        }
        expect(CONTENIDO_POR_DEFECTO.faq.length).toBeLessThanOrEqual(LIMITES.preguntas)
        for (const p of CONTENIDO_POR_DEFECTO.faq) {
            expect(p.pregunta.length).toBeLessThanOrEqual(LIMITES.pregunta)
            expect(p.respuesta.length).toBeLessThanOrEqual(LIMITES.respuesta)
        }
    })

    it('las anclas del menú apuntan a secciones que existen', () => {
        for (const id of Object.values(SECCION_DE_ANCLA)) expect(SECCIONES).toContain(id)
    })

    it('sin nada guardado, lo que se dibuja es exactamente lo de fábrica', () => {
        expect(resolverCrudo(null)).toEqual(SITIO_POR_DEFECTO)
        expect(resolverCrudo({})).toEqual(SITIO_POR_DEFECTO)
        expect(resolverCrudo('basura')).toEqual(SITIO_POR_DEFECTO)
        expect(resolverCrudo({ contenido: [], tematica: 7 })).toEqual(SITIO_POR_DEFECTO)
    })
})

describe('normalizarContenido y podar', () => {
    it('guarda solo lo que difiere de fábrica', () => {
        const guardado = podar({
            hero: { titulo: 'Tu negocio,', resalte: 'en Navidad.', cta: 'Crear tu espacio' },
            secciones: { modulos: { ...CONTENIDO_POR_DEFECTO.secciones.modulos, bajada: 'Otra bajada.' } },
            faq: CONTENIDO_POR_DEFECTO.faq,
            orden: ORDEN_POR_DEFECTO,
            ocultas: [...SECCIONES_EN_PRUEBA],
        })
        expect(guardado).toEqual({ hero: { resalte: 'en Navidad.' }, secciones: { modulos: { bajada: 'Otra bajada.' } } })
    })

    it('el contenido completo de fábrica se poda a nada', () => {
        expect(podar(CONTENIDO_POR_DEFECTO)).toEqual({})
    })

    it('un campo opcional vacío se guarda vacío (se borró a propósito); uno obligatorio vacío vuelve al de fábrica', () => {
        const guardado = podar({ hero: { titulo: '   ', bajada: '', cta: '' }, secciones: { faq: { titulo: '', eyebrow: '' } } })
        expect(guardado).toEqual({ hero: { bajada: '' }, secciones: { faq: { eyebrow: '' } } })
        const sitio = resolver({ v: 1, contenido: guardado, tematica: TEMATICA_ORIGINAL })
        expect(sitio.contenido.hero.titulo).toBe(CONTENIDO_POR_DEFECTO.hero.titulo)
        expect(sitio.contenido.hero.bajada).toBe('')
        expect(sitio.contenido.hero.cta).toBe(CONTENIDO_POR_DEFECTO.hero.cta)
        expect(sitio.contenido.secciones.faq).toMatchObject({ eyebrow: '', titulo: 'Lo que' })
    })

    it('corta los textos al tope, saca los caracteres de control y deja los títulos en una línea', () => {
        const control = String.fromCharCode(0) + String.fromCharCode(27)
        const c = normalizarContenido({ hero: { titulo: `Hola${control}\nmundo`, bajada: 'x'.repeat(5000) } })
        expect(c.hero?.titulo).toBe('Hola mundo')
        expect(c.hero?.bajada).toHaveLength(LIMITES.bajada)
    })

    it('ignora campos que no existen, secciones inventadas y tipos equivocados', () => {
        const c = normalizarContenido({
            hero: { titulo: 7, inventado: 'x', __proto__: { esAdmin: true } },
            secciones: { inventada: { titulo: 'x' }, modulos: 'texto', demo: { titulo: 'Demo nueva', onclick: 'alert(1)' } },
            otraCosa: { a: 1 },
            seo: [],
        })
        expect(c).toEqual({ secciones: { demo: { titulo: 'Demo nueva' } } })
    })

    it('las preguntas: saca las incompletas, respeta saltos de línea en la respuesta y tiene tope', () => {
        const muchas = Array.from({ length: 30 }, (_, i) => ({ pregunta: `¿P${i}?`, respuesta: `R${i}` }))
        const c = normalizarContenido({ faq: [{ pregunta: '¿Sin respuesta?' }, { pregunta: '  ¿Una?  ', respuesta: 'Línea 1\nLínea 2' }, 'basura', ...muchas] })
        expect(c.faq?.[0]).toEqual({ pregunta: '¿Una?', respuesta: 'Línea 1\nLínea 2' })
        expect(c.faq).toHaveLength(LIMITES.preguntas)
    })

    it('una lista de preguntas vacía son las de fábrica (la sección se oculta desde Secciones)', () => {
        expect(resolverCrudo({ contenido: { faq: [] } }).contenido.faq).toEqual(CONTENIDO_POR_DEFECTO.faq)
    })
})

describe('orden y visibilidad de las secciones', () => {
    it('respeta el orden guardado y descarta lo repetido y lo que no es una sección', () => {
        const guardado = [...ORDEN_POR_DEFECTO].reverse()
        expect(ordenEfectivo([...guardado, 'precios', 'inventada' as never])).toEqual(guardado)
        // Con un orden a medias, las guardadas conservan su orden entre sí y no falta ninguna.
        const orden = ordenEfectivo(['precios', 'modulos'])
        expect(orden.indexOf('precios')).toBeLessThan(orden.indexOf('modulos'))
        expect([...orden].sort()).toEqual([...SECCIONES].sort())
    })

    it('una sección que no estaba en lo guardado entra detrás de la que la precede de fábrica', () => {
        // Guardado de cuando no existía "demo": queda detrás de "como-funciona", donde va de fábrica.
        const sinDemo = ORDEN_POR_DEFECTO.filter(id => id !== 'demo').reverse()
        const orden = ordenEfectivo(sinDemo)
        expect(orden.indexOf('demo')).toBe(orden.indexOf('como-funciona') + 1)
        // Y si faltaba la primera de fábrica, va al principio.
        expect(ordenEfectivo(['cierre', 'faq'])[0]).toBe(ORDEN_POR_DEFECTO[0])
    })

    it('una sección en prueba viene apagada, aunque lo guardado sea de antes de que existiera', () => {
        for (const guardado of [null, {}, { contenido: { ocultas: ['faq'] } }, { contenido: { orden: ['modulos', 'acercate', 'faq'] } }]) {
            expect(seccionesVisibles(resolverCrudo(guardado).contenido)).not.toContain('acercate')
        }
        expect(normalizarContenido({ ocultas: ['acercate'] })).toEqual({})
    })

    it('la temática que la trae la muestra, sin dejar nada en el contenido; al sacarla se va', () => {
        const con = resolverCrudo({ tematica: { base: 'acercate' } })
        expect(seccionesVisibles(con.contenido)[0]).toBe('acercate')
        expect(podar(con.contenido)).toEqual({})
        expect(seccionesVisibles(resolverCrudo({ tematica: { base: 'original' } }).contenido)).not.toContain('acercate')
        // Se puede sumar a otra (Navidad con «Acercate»), y apagar en la propia.
        expect(seccionesVisibles(resolverCrudo({ tematica: { base: 'navidad', secciones: ['acercate'] } }).contenido)).toContain('acercate')
        expect(seccionesVisibles(resolverCrudo({ tematica: { base: 'acercate', secciones: [] } }).contenido)).not.toContain('acercate')
    })

    it('una temática no puede prender una sección que no está en prueba', () => {
        const sitio = resolverCrudo({ contenido: { ocultas: ['faq'] }, tematica: { base: 'navidad', secciones: ['faq', 'no-existe', 7] } })
        expect(sitio.tematica.secciones).toEqual([])
        expect(seccionesVisibles(sitio.contenido)).not.toContain('faq')
        expect(normalizarTematica({ secciones: 'acercate' }).secciones).toEqual([])
    })

    it('las ocultas no se dibujan y el resto conserva su orden', () => {
        const guardado = [...ORDEN_POR_DEFECTO].reverse()
        const sitio = resolverCrudo({ contenido: { orden: guardado, ocultas: ['faq', 'demo', 'no-existe'] } })
        expect(sitio.contenido.ocultas).toEqual(['faq', 'demo', ...SECCIONES_EN_PRUEBA])
        expect(seccionesVisibles(sitio.contenido)).toEqual(guardado.filter(id => id !== 'faq' && id !== 'demo' && !SECCIONES_EN_PRUEBA.includes(id)))
    })
})

describe('normalizarTematica', () => {
    it('cada temática de fábrica pasa sin cambios y tiene un id único', () => {
        const ids = TEMATICAS_DE_FABRICA.map(t => t.id)
        expect(new Set(ids).size).toBe(ids.length)
        // El sitio de siempre y las dos fiestas (decisión del 22/12/2026), más la de la sección en prueba.
        expect(ids).toEqual(['original', 'navidad', 'anio-nuevo', 'acercate'])
        for (const t of TEMATICAS_DE_FABRICA) {
            expect(t.tematica.base).toBe(t.id)
            expect(normalizarTematica(t.tematica)).toEqual(t.tematica)
            // Ida y vuelta por JSON, que es como viaja y como se guarda.
            expect(normalizarTematica(JSON.parse(JSON.stringify(t.tematica)))).toEqual(t.tematica)
        }
    })

    it('las fiestas no cambian los colores de la marca: van en el ambiente y saludan', () => {
        for (const t of TEMATICAS_DE_FABRICA.filter(x => x.id === 'navidad' || x.id === 'anio-nuevo')) {
            expect(t.tematica.color, t.id).toBeNull()
            expect(t.tematica.color2, t.id).toBeNull()
            expect(t.tematica.efecto, t.id).not.toBe('ninguno')
            expect(t.tematica.adorno, t.id).toBe('colgantes')
            expect(t.tematica.panel, t.id).toBe(true)
            expect(t.tematica.hero.insignia, t.id).toMatch(/^Feliz /)
            expect(t.tematica.anuncio.activo, t.id).toBe(false)
        }
        expect(TEMATICA_ORIGINAL.panel).toBe(false)
    })

    it('«Acercate» es el sitio de siempre más su sección: no cambia nada de la marca', () => {
        expect(tematicaDeFabrica('acercate')!.tematica).toEqual({ ...TEMATICA_ORIGINAL, base: 'acercate', nombre: 'Acercate', secciones: ['acercate'] })
    })

    it('los anuncios retirados no se muestran aunque estén guardados, y los propios sí', () => {
        for (const base of ['navidad', 'anio-nuevo']) {
            for (const texto of ANUNCIOS_RETIRADOS) {
                const guardada = { base, anuncio: { activo: true, texto, enlaceTexto: 'Crear mi tienda', enlaceUrl: '/onboarding/rubro', estilo: 'sutil', cerrable: true } }
                expect(normalizarTematica(guardada)).toEqual(tematicaDeFabrica(base)!.tematica)
            }
            expect(normalizarTematica({ base, anuncio: { activo: true, texto: 'Cerramos el 25' } }).anuncio).toMatchObject({ activo: true, texto: 'Cerramos el 25' })
        }
    })

    it('el detalle del panel se prende y se apaga, y con basura queda como el de fábrica', () => {
        expect(normalizarTematica({ base: 'navidad', panel: false }).panel).toBe(false)
        expect(normalizarTematica({ base: 'navidad', panel: 'sí' }).panel).toBe(true)
        expect(normalizarTematica({ panel: true }).panel).toBe(true)
        expect(normalizarTematica({ panel: 1 }).panel).toBe(false)
    })

    it('con basura devuelve la original', () => {
        for (const malo of [null, undefined, 'x', 3, [], { base: 9 }]) expect(normalizarTematica(malo)).toEqual(TEMATICA_ORIGINAL)
    })

    it('lo que falta sale de su temática de fábrica', () => {
        const navidad = tematicaDeFabrica('navidad')!.tematica
        expect(normalizarTematica({ base: 'navidad' })).toEqual(navidad)
        expect(normalizarTematica({ base: 'navidad', efecto: 'ninguno' })).toEqual({ ...navidad, efecto: 'ninguno' })
        // Una base que ya no existe en el código no rompe: queda con ese nombre y lo demás original.
        expect(normalizarTematica({ base: 'la-que-borraron', nombre: 'Vieja' })).toEqual({ ...TEMATICA_ORIGINAL, base: 'la-que-borraron', nombre: 'Vieja' })
    })

    it('un color que no es un hex no llega a ningún lado', () => {
        const inyeccion = 'red;}</style><script>alert(1)</script>'
        const t = normalizarTematica({ color: inyeccion, color2: 'url(javascript:alert(1))' })
        expect(t.color).toBeNull()
        expect(t.color2).toBeNull()
        expect(color('#ABC')).toBe('#aabbcc')
        expect(color(' #12AbEf ')).toBe('#12abef')
        expect(color('#12345')).toBeNull()
        expect(color('rgb(1,2,3)')).toBeNull()
    })

    it('las opciones que no existen caen en la de fábrica', () => {
        const t = normalizarTematica({ efecto: 'lluvia de sapos', intensidad: 11, adorno: 'calaveras', anuncio: { estilo: 'neon' } })
        expect(t).toMatchObject({ efecto: 'ninguno', intensidad: 'media', adorno: 'ninguno', anuncio: { estilo: 'sutil' } })
    })

    it('el enlace del anuncio solo acepta rutas del sitio, anclas y https', () => {
        expect(enlace('/planes')).toBe('/planes')
        expect(enlace('#precios')).toBe('#precios')
        expect(enlace('https://orbita.site/planes?a=1')).toBe('https://orbita.site/planes?a=1')
        for (const malo of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', '//otro.sitio', 'http://sin-s.com', 'planes', 'https://', '#', '/con espacio', '/\\\\otro.sitio', 7, null]) {
            expect(enlace(malo)).toBe('')
        }
    })

    it('un anuncio prendido sin texto queda apagado, y un enlace a medias no se guarda', () => {
        const sinTexto = normalizarTematica({ anuncio: { activo: true, texto: '   ' } })
        expect(sinTexto.anuncio.activo).toBe(false)
        const sinDestino = normalizarTematica({ anuncio: { activo: true, texto: 'Hola', enlaceTexto: 'Ver', enlaceUrl: 'javascript:x' } })
        expect(sinDestino.anuncio).toMatchObject({ activo: true, enlaceTexto: '', enlaceUrl: '' })
        const sinEtiqueta = normalizarTematica({ anuncio: { activo: true, texto: 'Hola', enlaceTexto: '', enlaceUrl: '/planes' } })
        expect(sinEtiqueta.anuncio).toMatchObject({ enlaceTexto: '', enlaceUrl: '' })
    })

    it('la cuenta regresiva necesita una fecha válida', () => {
        expect(normalizarTematica({ cuenta: { activa: true, hasta: 'mañana' } }).cuenta).toMatchObject({ activa: false, hasta: '' })
        expect(normalizarTematica({ cuenta: { activa: true, hasta: '2026-12-25T00:00:00-03:00' } }).cuenta)
            .toEqual({ activa: true, hasta: '2026-12-25T03:00:00.000Z', etiqueta: 'Termina en' })
        expect(normalizarTematica({ cuenta: { activa: true, hasta: '9999-01-01T00:00:00Z' } }).cuenta.activa).toBe(false)
    })
})

describe('el hero que se ve', () => {
    const conTematica = (hero: Partial<Tematica['hero']>) =>
        resolverCrudo({ contenido: { hero: { titulo: 'Título propio,', resalte: 'resalte propio.' } }, tematica: { hero } })

    it('sin textos de temática es el del contenido', () => {
        expect(heroVigente(conTematica({}))).toMatchObject({ titulo: 'Título propio,', resalte: 'resalte propio.', insignia: CONTENIDO_POR_DEFECTO.hero.insignia })
    })

    it('la temática pisa solo lo que trae', () => {
        expect(heroVigente(conTematica({ insignia: 'Especial de Navidad' }))).toMatchObject({ insignia: 'Especial de Navidad', titulo: 'Título propio,', resalte: 'resalte propio.' })
    })

    it('si la temática cambia el título, el resalte es el suyo aunque esté vacío (no se mezclan dos frases)', () => {
        expect(heroVigente(conTematica({ titulo: 'Felices fiestas' }))).toMatchObject({ titulo: 'Felices fiestas', resalte: '' })
        expect(heroVigente(conTematica({ titulo: 'Felices', resalte: 'fiestas.' }))).toMatchObject({ titulo: 'Felices', resalte: 'fiestas.' })
    })
})

describe('la config entera', () => {
    it('normalizar es estable: aplicarlo dos veces da lo mismo', () => {
        const crudo = { contenido: { hero: { titulo: ' Hola ' }, ocultas: ['faq'], orden: ['faq', 'modulos'] }, tematica: { base: 'navidad', color: '#F00' } }
        const una = normalizarGuardado(crudo)
        expect(normalizarGuardado(una)).toEqual(una)
        expect(normalizarGuardado(JSON.parse(JSON.stringify(una)))).toEqual(una)
    })

    it('dos configs iguales con las claves en otro orden son la misma', () => {
        const a = normalizarGuardado({ contenido: { hero: { titulo: 'A', bajada: 'B' } } })
        const b = normalizarGuardado({ contenido: { hero: { bajada: 'B', titulo: 'A' } } })
        expect(mismoGuardado(a, b)).toBe(true)
        expect(mismoGuardado(a, normalizarGuardado({ contenido: { hero: { titulo: 'A', bajada: 'C' } } }))).toBe(false)
    })
})
