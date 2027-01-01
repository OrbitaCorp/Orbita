import { describe, expect, it } from 'vitest'
import { CONTENIDO_POR_DEFECTO, ORDEN_POR_DEFECTO } from '@/lib/sitio/defaults'
import { normalizarGuardado } from '@/lib/sitio/normalizar'
import { TEMATICA_ORIGINAL, tematicaDeFabrica } from '@/lib/sitio/tematicas'
import type { ContenidoGuardado, SitioGuardado } from '@/lib/sitio/tipos'
import {
    SITIO_DE_FABRICA, alternarSeccion, conPreguntas, conTematica, conTexto, conTextoDeSeccion, estaCambiado, estaOculta, iconoDe, moverSeccion, ordenDe,
    preguntasDe, preguntasIncompletas, resumenDeCambios, seccionCambiada, situacion, textoDe, textoDeSeccion,
} from './estado'

const ACERCATE = tematicaDeFabrica('acercate')!.tematica
const NAVIDAD = tematicaDeFabrica('navidad')!.tematica
const sitio = (contenido: ContenidoGuardado = {}, tematica = TEMATICA_ORIGINAL): SitioGuardado => ({ v: 1, contenido, tematica })

describe('los campos del contenido', () => {
    it('sin nada guardado, la casilla muestra el texto de fábrica y no figura como cambiada', () => {
        expect(textoDe({}, 'hero', 'titulo')).toBe(CONTENIDO_POR_DEFECTO.hero.titulo)
        expect(estaCambiado({}, 'hero', 'titulo')).toBe(false)
        expect(textoDeSeccion({}, 'modulos', 'bajada')).toBe(CONTENIDO_POR_DEFECTO.secciones.modulos.bajada)
        expect(seccionCambiada({}, 'modulos', 'bajada')).toBe(false)
    })

    it('escribir guarda solo ese campo, y restaurar lo saca', () => {
        const uno = conTexto({}, 'hero', 'titulo', 'Otro título')
        expect(uno).toEqual({ hero: { titulo: 'Otro título' } })
        expect(textoDe(uno, 'hero', 'titulo')).toBe('Otro título')
        expect(estaCambiado(uno, 'hero', 'titulo')).toBe(true)
        expect(estaCambiado(uno, 'hero', 'bajada')).toBe(false)

        const dos = conTexto(uno, 'hero', 'bajada', '')
        expect(dos).toEqual({ hero: { titulo: 'Otro título', bajada: '' } })
        // Vacío es un cambio: la bajada se borró a propósito.
        expect(estaCambiado(dos, 'hero', 'bajada')).toBe(true)

        expect(conTexto(dos, 'hero', 'bajada', null)).toEqual({ hero: { titulo: 'Otro título' } })
        // Al restaurar el último campo no queda un grupo vacío.
        expect(conTexto(uno, 'hero', 'titulo', null)).toEqual({})
    })

    it('escribir de nuevo el texto de fábrica no cuenta como cambio', () => {
        const c = conTexto({}, 'cierre', 'cta', CONTENIDO_POR_DEFECTO.cierre.cta)
        expect(estaCambiado(c, 'cierre', 'cta')).toBe(false)
    })

    it('las secciones: mismo trato, sin dejar objetos vacíos', () => {
        const c = conTextoDeSeccion({}, 'faq', 'titulo', 'Dudas')
        expect(c).toEqual({ secciones: { faq: { titulo: 'Dudas' } } })
        expect(seccionCambiada(c, 'faq', 'titulo')).toBe(true)
        expect(conTextoDeSeccion(c, 'faq', 'titulo', null)).toEqual({})
        const dos = conTextoDeSeccion(c, 'demo', 'eyebrow', 'Probala')
        expect(conTextoDeSeccion(dos, 'faq', 'titulo', null)).toEqual({ secciones: { demo: { eyebrow: 'Probala' } } })
    })

    it('no cambia el objeto que recibe', () => {
        const original: ContenidoGuardado = { hero: { titulo: 'A' } }
        conTexto(original, 'hero', 'titulo', 'B')
        conTextoDeSeccion(original, 'faq', 'titulo', 'C')
        moverSeccion(original, 'modulos', 1)
        alternarSeccion(original, 'faq')
        expect(original).toEqual({ hero: { titulo: 'A' } })
    })
})

describe('las secciones', () => {
    it('mover sube o baja un lugar y en el borde no hace nada', () => {
        expect(ordenDe({})).toEqual(ORDEN_POR_DEFECTO)
        // Con la primera y la segunda de fábrica, sean las que sean (el 21/12 se sumó «Por WhatsApp» adelante).
        const [primera, segunda] = ORDEN_POR_DEFECTO
        const bajada = moverSeccion({}, primera, 1)
        expect(ordenDe(bajada).slice(0, 2)).toEqual([segunda, primera])
        expect(ordenDe(moverSeccion(bajada, primera, -1))).toEqual(ORDEN_POR_DEFECTO)
        expect(moverSeccion({}, primera, -1)).toEqual({})
        expect(moverSeccion({}, 'cierre', 1)).toEqual({})
    })

    it('una en prueba la prende la temática, no el ojo', () => {
        expect(estaOculta({}, 'acercate')).toBe(true)
        expect(estaOculta({}, 'acercate', ACERCATE)).toBe(false)
        expect(alternarSeccion({}, 'acercate')).toEqual({})
    })

    it('ocultar y volver a mostrar', () => {
        const oculta = alternarSeccion({}, 'faq')
        expect(estaOculta(oculta, 'faq')).toBe(true)
        expect(estaOculta(oculta, 'demo')).toBe(false)
        expect(alternarSeccion(oculta, 'faq')).toEqual({})
    })
})

describe('las preguntas', () => {
    it('son las de fábrica hasta que se tocan, y se puede volver', () => {
        expect(preguntasDe({})).toEqual(CONTENIDO_POR_DEFECTO.faq)
        const propias = conPreguntas({}, [{ pregunta: '¿Una?', respuesta: 'Sí.' }])
        expect(preguntasDe(propias)).toHaveLength(1)
        expect(conPreguntas(propias, null)).toEqual({})
    })

    it('cuenta las incompletas', () => {
        expect(preguntasIncompletas({})).toBe(0)
        expect(preguntasIncompletas({ faq: [{ pregunta: '¿Una?', respuesta: '' }, { pregunta: ' ', respuesta: 'x' }, { pregunta: '¿Dos?', respuesta: 'Sí.' }] })).toBe(2)
    })
})

describe('la temática', () => {
    it('poner una reemplaza la ambientación entera y no toca el contenido', () => {
        const antes = sitio({ hero: { titulo: 'Mi título' } }, { ...TEMATICA_ORIGINAL, anuncio: { ...TEMATICA_ORIGINAL.anuncio, activo: true, texto: 'Anuncio viejo' } })
        const despues = conTematica(antes, NAVIDAD)
        expect(despues.tematica).toEqual(NAVIDAD)
        expect(despues.contenido).toEqual({ hero: { titulo: 'Mi título' } })
    })

    it('el ícono es el de su base, o el genérico si la base ya no existe', () => {
        expect(iconoDe(NAVIDAD)).toBe('arbol')
        expect(iconoDe({ ...NAVIDAD, base: 'la-que-borraron' })).toBe('orbita')
    })
})

describe('qué cambió', () => {
    const publicado = normalizarGuardado({ contenido: { hero: { titulo: 'Publicado' } } })

    it('igual que lo publicado: nada que guardar ni que publicar', () => {
        expect(situacion(publicado, publicado, null)).toEqual({ sinGuardar: false, sinPublicar: false })
        // Ni aunque en pantalla haya un campo "cambiado" al mismo texto de fábrica.
        const mismo = sitio({ hero: { titulo: 'Publicado', cta: CONTENIDO_POR_DEFECTO.hero.cta } })
        expect(situacion(mismo, publicado, null)).toEqual({ sinGuardar: false, sinPublicar: false })
    })

    it('un cambio en pantalla está sin guardar y sin publicar', () => {
        expect(situacion(sitio({ hero: { titulo: 'Nuevo' } }), publicado, null)).toEqual({ sinGuardar: true, sinPublicar: true })
    })

    it('con el borrador guardado ya no hay nada que guardar, pero sí que publicar', () => {
        const borrador = normalizarGuardado({ contenido: { hero: { titulo: 'Nuevo' } } })
        expect(situacion(borrador, publicado, borrador)).toEqual({ sinGuardar: false, sinPublicar: true })
        // Y si en pantalla se volvió a lo publicado, lo que falta es guardar eso (pisa el borrador).
        expect(situacion(publicado, publicado, borrador)).toEqual({ sinGuardar: true, sinPublicar: false })
    })

    // De fábrica Navidad ya no trae anuncio: acá va uno escrito por el equipo.
    const CON_ANUNCIO = { ...NAVIDAD, anuncio: { ...NAVIDAD.anuncio, activo: true, texto: 'Cerramos el 25' } }

    it('el resumen dice qué cambia, en palabras', () => {
        expect(resumenDeCambios(SITIO_DE_FABRICA, SITIO_DE_FABRICA)).toEqual([])
        const cambios = resumenDeCambios(
            sitio({ hero: { titulo: 'Nuevo' }, secciones: { faq: { titulo: 'Dudas' } }, ocultas: ['demo'], orden: [...ORDEN_POR_DEFECTO].reverse(), faq: [{ pregunta: '¿Una?', respuesta: 'Sí.' }], seo: { titulo: 'Otro' } }, CON_ANUNCIO),
            SITIO_DE_FABRICA,
        )
        expect(cambios).toEqual([
            'Temática: de «Órbita original» a «Navidad»',
            'Anuncio: se prende',
            'Textos del hero de la temática',
            'Hero',
            'Textos de «Preguntas frecuentes»',
            'Orden de las secciones',
            'Se oculta: Demo',
            'Preguntas frecuentes',
            'Título y descripción para Google',
        ])
    })

    it('dentro de la misma temática, detalla qué parte cambió', () => {
        const cambios = resumenDeCambios(sitio({}, { ...CON_ANUNCIO, color: '#00ff00', efecto: 'ninguno', adorno: 'ninguno', anuncio: { ...CON_ANUNCIO.anuncio, activo: false } }), sitio({}, CON_ANUNCIO))
        expect(cambios).toEqual(['Colores de la temática', 'Efecto de la temática', 'Adorno de la temática', 'Anuncio: se apaga'])
    })

    it('poner y sacar «Acercate» se cuenta como lo que es', () => {
        expect(resumenDeCambios(sitio({}, ACERCATE), SITIO_DE_FABRICA)).toEqual(['Temática: de «Órbita original» a «Acercate»', 'Se suma a la portada, en prueba: Acercate'])
        expect(resumenDeCambios(SITIO_DE_FABRICA, sitio({}, ACERCATE))).toEqual(['Temática: de «Acercate» a «Órbita original»', 'Se oculta: Acercate'])
    })

    it('volver a mostrar una sección también se cuenta', () => {
        expect(resumenDeCambios(sitio({}), sitio({ ocultas: ['demo', 'faq'] }))).toEqual(['Vuelven a verse: Demo, Preguntas frecuentes'])
    })
})
