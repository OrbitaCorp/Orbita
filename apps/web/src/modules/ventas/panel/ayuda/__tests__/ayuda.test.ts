import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { SECCIONES_DEL_PANEL, VISTAS_DE_CONFIGURACION } from '../../secciones'
import { soloConCheckout } from '../../vidriera'
import { RECORRIDOS, RECORRIDO_ORBI, claveDeAyuda, recorridoDe } from '../recorridos'
import { coincide, normalizar } from '../ubicar'
import { COPY_CIERRE, COPY_PASO, DESTINO_DEL_PASO, NOMBRES_DE_PASOS, TRAMOS, decidirPrimerosPasos, guiandoPrimerProducto, pasoInicial, textoDeTira } from '../primerosPasos'
import { guiaPrimerProductoActiva, hayProductoCreandose, marcarGuiaPrimerProducto, productosConfirmados } from '../guiaPrimerProducto'
import { beginProductCreation, clearProductUpload, markProductCreated, markProductCreationFailed } from '@/lib/productUploadTracker'
import { ESTADO_AYUDA_VACIO, parsear } from '../almacen'
import { puedeUsarModoPrueba, comandoDeQuery, cumplidasSimuladas, siguientePasoDePrueba } from '../acceso'
import { INTERVALO_MS, SUGERENCIAS, claveDeSugerencia, elegirSugerencia } from '../sugerencias'
import { VIDEOS_PROPIOS, agruparPorPantalla, sumarPropios } from '../videos'
import { NOVEDADES, indiceInicialNovedades, novedadesSinVer, novedadesVigentes, leidaEn, LEIDAS_SIN_FECHA_DESDE, NOVEDAD_LEIDA_DURA_MS } from '../novedades'

describe('recorrido por módulo', () => {
    it('las claves son secciones del panel o una vista de Configuración', () => {
        for (const clave of Object.keys(RECORRIDOS)) {
            const [seccion, vista] = clave.split('/')
            expect(SECCIONES_DEL_PANEL as readonly string[]).toContain(seccion)
            if (!vista) continue
            // Configuración: una vista suya. El resto: la vista del formulario de creación.
            if (seccion === 'configuracion') expect(VISTAS_DE_CONFIGURACION as readonly string[]).toContain(vista)
            else expect(['crear', 'nuevo', 'nueva', 'plantilla']).toContain(vista)
        }
    })

    it('cada pantalla de Configuración tiene su recorrido (menos la zona peligrosa)', () => {
        for (const v of VISTAS_DE_CONFIGURACION) {
            if (v === 'peligro' || v === 'general') continue
            expect(recorridoDe(claveDeAyuda('configuracion', v)), `configuracion/${v}`).not.toBeNull()
        }
    })

    it('cada sección del panel tiene recorrido, salvo el manual', () => {
        for (const sec of SECCIONES_DEL_PANEL) {
            if (sec === 'manual' || sec === 'configuracion') continue
            expect(recorridoDe(claveDeAyuda(sec)), sec).not.toBeNull()
        }
    })

    it('los formularios de creación tienen su propia guía, y la lista apunta a ella', () => {
        expect(claveDeAyuda('descuentos', 'crear')).toBe('descuentos/crear')
        expect(claveDeAyuda('cupones', 'crear')).toBe('cupones/crear')
        expect(claveDeAyuda('catalogo', 'nuevo')).toBe('catalogo/nuevo')
        expect(claveDeAyuda('pedidos', 'nuevo')).toBe('pedidos/nuevo')
        // Lo que no es creación sigue con la guía del módulo.
        expect(claveDeAyuda('pedidos', 'historial')).toBe('pedidos')
        expect(claveDeAyuda('descuentos', 'metricas')).toBe('descuentos')
        for (const clave of ['descuentos/crear', 'cupones/crear', 'catalogo/nuevo', 'pedidos/nuevo', 'categorias/nueva', 'mensajes/plantilla', 'configuracion/equipo/invitar']) {
            expect(recorridoDe(clave), clave).not.toBeNull()
            expect(recorridoDe(clave)?.pregunta, clave).toBeTruthy()
        }
    })

    it('tocar lo señalado en un paso lleva a una guía que existe', () => {
        for (const [clave, r] of Object.entries(RECORRIDOS)) {
            for (const p of r.pasos) {
                if (p.alTocar) expect(recorridoDe(p.alTocar), `${clave} → ${p.alTocar}`).not.toBeNull()
            }
        }
    })

    it('Configuración sin vista (o con la vieja "general") abre el recorrido de Negocio', () => {
        expect(claveDeAyuda('configuracion')).toBe('configuracion/negocio')
        expect(claveDeAyuda('configuracion', 'general')).toBe('configuracion/negocio')
        expect(claveDeAyuda('configuracion', 'apariencia')).toBe('configuracion/apariencia')
        expect(claveDeAyuda('catalogo', 'otra')).toBe('catalogo')
    })

    it('breves: pocos pasos y poco texto, para que se terminen en el celular', () => {
        for (const [clave, r] of Object.entries(RECORRIDOS)) {
            expect(r.pasos.length, clave).toBeGreaterThan(0)
            expect(r.pasos.length, clave).toBeLessThanOrEqual(5)
            for (const p of r.pasos) {
                expect(p.titulo.length, `${clave}: ${p.titulo}`).toBeLessThanOrEqual(40)
                expect(p.texto.length, `${clave}: ${p.titulo}`).toBeLessThanOrEqual(190)
            }
        }
    })

    it('cada recorrido tiene algo que se vea siempre: un paso que no depende de la pantalla', () => {
        // Un recorrido hecho solo de pasos opcionales podría saltarse entero y dejar al usuario con nada.
        for (const [clave, r] of Object.entries(RECORRIDOS)) {
            expect(r.pasos.some(p => !p.opcional), clave).toBe(true)
        }
    })
})

describe('encontrar textos en la pantalla', () => {
    it('ignora tildes, mayúsculas, flechas y espacios', () => {
        expect(normalizar('  Más   Tarde →')).toBe('mas tarde')
        expect(normalizar('✓ Tienda online')).toBe('tienda online')
        expect(coincide('Pendientes', 'pendientes')).toBe(true)
        expect(coincide('Pendientes 5', 'Pendientes')).toBe(false)
        expect(coincide('Pendientes 5', 'Pendientes', true)).toBe(true)
    })
})

describe('primeros pasos', () => {
    const base = { seccion: 'dashboard', pospuesto: false, enCurso: false, tramo: 'apariencia' as const }

    it('categoría → producto → listo, según lo que la API deduce', () => {
        expect(pasoInicial([])).toBe('categoria')
        expect(pasoInicial(['negocio'])).toBe('categoria')
        expect(pasoInicial(['categorias'])).toBe('producto')
        expect(pasoInicial(['producto'])).toBe('listo')
        // Con producto no hace falta categoría.
        expect(pasoInicial(['categorias', 'producto'])).toBe('listo')
    })

    it('sin saber qué tiene hecho no muestra nada', () => {
        expect(decidirPrimerosPasos({ ...base, cumplidas: null })).toEqual({ tipo: 'nada' })
    })

    it('al entrar al Inicio pide empezar; "Más tarde" lo calla ahí', () => {
        expect(decidirPrimerosPasos({ ...base, cumplidas: [] })).toEqual({ tipo: 'modal', paso: 'categoria' })
        expect(decidirPrimerosPasos({ ...base, cumplidas: [], pospuesto: true })).toEqual({ tipo: 'nada' })
    })

    it('no interrumpe en el resto del panel', () => {
        for (const seccion of ['pedidos', 'perfil', 'manual', 'clientes']) {
            expect(decidirPrimerosPasos({ ...base, cumplidas: [], seccion })).toEqual({ tipo: 'nada' })
        }
    })

    it('en la pantalla del paso acompaña con una tira, aunque haya dicho "Más tarde"', () => {
        const r = decidirPrimerosPasos({ ...base, cumplidas: [], seccion: 'categorias', pospuesto: true })
        expect(r.tipo).toBe('tira')
        const p = decidirPrimerosPasos({ ...base, cumplidas: ['categorias'], seccion: 'catalogo', vista: 'nuevo' })
        expect(p).toMatchObject({ tipo: 'tira', paso: 'producto' })
    })

    it('al crear la categoría (sigue en Categorías) pide el producto', () => {
        expect(decidirPrimerosPasos({ ...base, cumplidas: ['categorias'], seccion: 'categorias' }))
            .toEqual({ tipo: 'modal', paso: 'producto' })
    })

    it('mientras el producto se crea no le pide crearlo otra vez', () => {
        const enLista = { ...base, cumplidas: ['categorias'], seccion: 'catalogo' }
        const creando = decidirPrimerosPasos({ ...enLista, creandoProducto: true })
        expect(creando.tipo === 'tira' && creando.texto).toContain('creando tu producto')
        const quieto = decidirPrimerosPasos(enLista)
        expect(quieto.tipo === 'tira' && quieto.texto).toContain('Crear producto')
        // En el formulario se sigue explicando cómo completarlo.
        const enFormulario = decidirPrimerosPasos({ ...enLista, vista: 'nuevo', creandoProducto: true })
        expect(enFormulario.tipo === 'tira' && enFormulario.texto).toContain('Publicar')
    })

    it('el primer producto vuelve a la lista solo durante la guía (aunque esté tildado "Cargar otro después")', () => {
        // También sin categoría: es opcional, y puede ir directo al producto.
        expect(guiandoPrimerProducto([], true)).toBe(true)
        expect(guiandoPrimerProducto(['categorias'], true)).toBe(true)
        expect(guiandoPrimerProducto(['categorias', 'producto'], true)).toBe(false)
        expect(guiandoPrimerProducto(['categorias'], false)).toBe(false)
        expect(guiandoPrimerProducto(null, true)).toBe(false)

        expect(guiaPrimerProductoActiva()).toBe(false)
        marcarGuiaPrimerProducto(true)
        expect(guiaPrimerProductoActiva()).toBe(true)
        marcarGuiaPrimerProducto(false)
        expect(guiaPrimerProductoActiva()).toBe(false)
    })

    it('sabe cuándo el producto se está creando, cuándo se confirmó y cuándo falló', () => {
        const datos = { name: 'Remera', basePrice: 1, totalStock: 1, categoryName: null, status: 'PUBLISHED' as const }
        expect([hayProductoCreandose(), productosConfirmados()]).toEqual([false, 0])
        beginProductCreation('a', datos)
        expect([hayProductoCreandose(), productosConfirmados()]).toEqual([true, 0])
        // Confirmado aunque falten sus dos fotos.
        markProductCreated('a', 'id-a', 2)
        expect([hayProductoCreandose(), productosConfirmados()]).toEqual([true, 1])
        clearProductUpload('a')
        // Si falla, se le vuelve a pedir que lo cree.
        beginProductCreation('b', datos)
        markProductCreationFailed('b', 'sin red')
        expect([hayProductoCreandose(), productosConfirmados()]).toEqual([false, 0])
        clearProductUpload('b')
    })

    it('lo que sigue al producto solo lo ve quien pasó por los pasos', () => {
        for (const tramo of TRAMOS) {
            expect(decidirPrimerosPasos({ ...base, cumplidas: ['producto'], tramo }), tramo).toEqual({ tipo: 'nada' })
        }
        expect(decidirPrimerosPasos({ ...base, cumplidas: ['producto'], enCurso: true })).toEqual({ tipo: 'modal', paso: 'apariencia' })
    })

    describe('después del producto', () => {
        const hecho = { ...base, cumplidas: ['categorias', 'producto'], enCurso: true }

        it('pide Apariencia al volver a la lista de productos y en Inicio, no en el resto', () => {
            for (const seccion of ['catalogo', 'dashboard']) {
                expect(decidirPrimerosPasos({ ...hecho, seccion }), seccion).toEqual({ tipo: 'modal', paso: 'apariencia' })
            }
            for (const seccion of ['pedidos', 'perfil', 'categorias', 'configuracion']) {
                expect(decidirPrimerosPasos({ ...hecho, seccion }), seccion).toEqual({ tipo: 'nada' })
            }
        })

        it('no tapa el formulario de quien está cargando otro producto', () => {
            expect(decidirPrimerosPasos({ ...hecho, seccion: 'catalogo', vista: 'nuevo' })).toEqual({ tipo: 'nada' })
        })

        it('en Apariencia acompaña, y con algo elegido pide guardar', () => {
            const enApariencia = { ...hecho, seccion: 'configuracion', vista: 'apariencia' }
            expect(decidirPrimerosPasos(enApariencia)).toMatchObject({ tipo: 'tira', paso: 'apariencia' })
            const conCambios = decidirPrimerosPasos({ ...enApariencia, conCambios: true })
            expect(conCambios.tipo === 'tira' && conCambios.texto).toContain('Guardar cambios')
        })

        it('el cierre, Orbi y el correo van en Inicio y en ningún otro lado', () => {
            for (const tramo of ['cierre', 'orbi', 'correo'] as const) {
                expect(decidirPrimerosPasos({ ...hecho, tramo }), tramo).toEqual({ tipo: tramo })
                expect(decidirPrimerosPasos({ ...hecho, tramo, seccion: 'catalogo' }), tramo).toEqual({ tipo: 'nada' })
                expect(decidirPrimerosPasos({ ...hecho, tramo, seccion: 'configuracion', vista: 'apariencia' }), tramo).toEqual({ tipo: 'nada' })
            }
        })
    })

    it('cada paso lleva a una pantalla que existe y dice bien su número', () => {
        const total = NOMBRES_DE_PASOS.length
        for (const paso of ['categoria', 'producto', 'apariencia'] as const) {
            expect(SECCIONES_DEL_PANEL as readonly string[]).toContain(DESTINO_DEL_PASO[paso].seccion)
            expect(textoDeTira(paso, undefined)).toContain(`Paso ${COPY_PASO[paso].numero} de ${total}`)
        }
        expect(textoDeTira('producto', 'nuevo')).toContain(`Paso 2 de ${total}`)
        expect(textoDeTira('apariencia', 'apariencia', { conCambios: true })).toContain(`Paso 3 de ${total}`)
        expect(VISTAS_DE_CONFIGURACION as readonly string[]).toContain(DESTINO_DEL_PASO.apariencia.query?.vista)
    })

    it('el cierre nombra módulos del menú, y todos sirven también en una vidriera', () => {
        const menu = readFileSync(fileURLToPath(new URL('../../../../../layouts/components/Sidebar.tsx', import.meta.url)), 'utf8')
        for (const { nombre } of COPY_CIERRE.puntos) {
            const seccion = menu.match(new RegExp(`id: '[a-z]+', label: '${nombre}', Icon: \\w+, seccion: '([a-z]+)'`))?.[1]
            expect(seccion, nombre).toBeTruthy()
            expect(soloConCheckout(seccion), nombre).toBe(false)
        }
    })

    it('la explicación de Orbi es breve y señala su botón de la barra', () => {
        const barra = readFileSync(fileURLToPath(new URL('../../../../../layouts/components/Header.tsx', import.meta.url)), 'utf8')
        expect(RECORRIDO_ORBI.pasos).toHaveLength(1)
        const [paso] = RECORRIDO_ORBI.pasos
        expect(paso.donde).toEqual({ ayuda: 'orbi' })
        expect(barra).toContain('data-ayuda="orbi"')
        expect(paso.titulo.length).toBeLessThanOrEqual(40)
        expect(paso.texto.length).toBeLessThanOrEqual(190)
    })
})

describe('sugerencias', () => {
    const base = { cumplidas: [] as string[], sabe: [] as string[], posponer: {}, ultima: 0, silenciadoHasta: 0, ahora: 40 * INTERVALO_MS, claveActual: 'dashboard' }

    it('cada sugerencia lleva a un tutorial que existe y los ids no se repiten', () => {
        const ids = SUGERENCIAS.map(s => s.id)
        expect(new Set(ids).size).toBe(ids.length)
        for (const s of SUGERENCIAS) expect(recorridoDe(claveDeSugerencia(s)), s.id).not.toBeNull()
    })

    it('sugiere primero lo que deja la tienda lista para vender', () => {
        expect(elegirSugerencia(base)?.id).toBe('negocio')
    })

    it('nunca sugiere lo que ya hizo ni lo que dijo que ya sabe', () => {
        const r = elegirSugerencia({ ...base, cumplidas: ['negocio', 'mp'], sabe: ['envios'] })
        expect(r?.id).toBe('pedidos')
    })

    it('no sugiere el tutorial de la pantalla en que está parado', () => {
        const r = elegirSugerencia({ ...base, cumplidas: ['negocio', 'mp', 'envios'], claveActual: 'pedidos' })
        expect(r?.id).toBe('descuentos')
    })

    it('"Más tarde" calla esa sugerencia hasta la fecha, y pasa a la que sigue', () => {
        const r = elegirSugerencia({ ...base, posponer: { negocio: base.ahora + 1 } })
        expect(r?.id).toBe('mp')
        expect(elegirSugerencia({ ...base, posponer: { negocio: base.ahora - 1 } })?.id).toBe('negocio')
    })

    it('de vez en cuando: no sugiere si hubo otra hace poco', () => {
        expect(elegirSugerencia({ ...base, ultima: base.ahora - 1000 })).toBeNull()
        expect(elegirSugerencia({ ...base, ultima: base.ahora - INTERVALO_MS })).not.toBeNull()
    })

    it('una por día como mucho, y si las descarta seguidas se callan todas un tiempo', () => {
        expect(INTERVALO_MS).toBe(24 * 60 * 60 * 1000)
        expect(elegirSugerencia({ ...base, silenciadoHasta: base.ahora + 1 })).toBeNull()
        expect(elegirSugerencia({ ...base, silenciadoHasta: base.ahora - 1 })).not.toBeNull()
    })

    it('con todo hecho no queda nada que sugerir', () => {
        expect(elegirSugerencia({ ...base, cumplidas: SUGERENCIAS.map(s => s.id) })).toBeNull()
    })
})

describe('lo que recuerda el dispositivo', () => {
    it('un valor roto o ajeno vuelve al estado vacío', () => {
        expect(parsear(null)).toEqual(ESTADO_AYUDA_VACIO)
        expect(parsear('no es json')).toEqual(ESTADO_AYUDA_VACIO)
        expect(parsear('{"vistos":[1,"pedidos"],"enCurso":"si"}')).toEqual({ ...ESTADO_AYUDA_VACIO, vistos: ['pedidos'] })
        expect(parsear('{"sabe":["mp",3],"posponer":{"a":5,"b":"x"},"ultimaSugerencia":"ayer"}'))
            .toEqual({ ...ESTADO_AYUDA_VACIO, sabe: ['mp'], posponer: { a: 5 } })
    })
})

describe('quién puede usar el modo prueba', () => {
    it('solo la tienda "negocio"', () => {
        expect(puedeUsarModoPrueba('negocio')).toBe(true)
        expect(puedeUsarModoPrueba('Negocio')).toBe(true)
        for (const otra of ['euge-joyas', 'negocio-2', 'minegocio', '', null, undefined]) {
            expect(puedeUsarModoPrueba(otra), String(otra)).toBe(false)
        }
    })

    it('solo se entienden los tres comandos de la dirección', () => {
        expect(comandoDeQuery('probar')).toBe('probar')
        expect(comandoDeQuery('reiniciar')).toBe('reiniciar')
        expect(comandoDeQuery('salir')).toBe('salir')
        for (const raro of ['PROBAR', 'borrar', '', undefined, ['probar']]) expect(comandoDeQuery(raro)).toBeNull()
    })

    it('la tienda simulada avanza de categoría a producto a listo, como lo haría la API', () => {
        expect(pasoInicial(cumplidasSimuladas('categoria'))).toBe('categoria')
        expect(pasoInicial(cumplidasSimuladas('producto'))).toBe('producto')
        expect(pasoInicial(cumplidasSimuladas('listo'))).toBe('listo')
        expect(siguientePasoDePrueba('categoria')).toBe('producto')
        expect(siguientePasoDePrueba('producto')).toBe('listo')
    })

    it('lo guardado con prueba se lee; un valor inventado, no', () => {
        expect(parsear('{"prueba":"producto"}').prueba).toBe('producto')
        expect(parsear('{"prueba":"otro"}').prueba).toBeNull()
        // Un tramo desconocido (o un estado guardado antes de que existiera) arranca en Apariencia.
        expect(parsear('{"tramo":"orbi"}').tramo).toBe('orbi')
        expect(parsear('{"tramo":"otro"}').tramo).toBe('apariencia')
        expect(parsear('{"enCurso":true,"esperaCorreo":true}')).toEqual({ ...ESTADO_AYUDA_VACIO, enCurso: true })
        // Sin la marca, la tienda de pruebas todavía no arrancó sola.
        expect(parsear('{"prueba":"listo"}').pruebaElegida).toBe(false)
        expect(parsear('{"pruebaElegida":true}').pruebaElegida).toBe(true)
        expect(parsear('{"descartadasSeguidas":2,"silenciadoHasta":"x"}')).toMatchObject({ descartadasSeguidas: 2, silenciadoHasta: 0 })
    })
})

describe('videos tutoriales', () => {
    it('agrupa los videos por pantalla, en el orden de la lista, y descarta ids que no son de YouTube', () => {
        const m = agruparPorPantalla([
            { titulo: 'Cargar una venta a mano', youtubeId: 'aaaaaaaaaaa', pantallas: ['pedidos', 'pedidos/nuevo'] },
            { titulo: 'Pedidos en lote', youtubeId: 'bbbbbbbbbbb', pantallas: ['pedidos'] },
            { titulo: 'Roto', youtubeId: 'x"><script>', pantallas: ['pedidos'] },
        ])
        expect(m.get('pedidos')).toEqual([{ titulo: 'Cargar una venta a mano', id: 'aaaaaaaaaaa' }, { titulo: 'Pedidos en lote', id: 'bbbbbbbbbbb' }])
        expect(m.get('pedidos/nuevo')).toEqual([{ titulo: 'Cargar una venta a mano', id: 'aaaaaaaaaaa' }])
        expect(m.get('clientes')).toBeUndefined()
    })

    it('los propios (R2) van después de los de la lista, sin repetirse, y aparecen aunque la lista no traiga nada', () => {
        const propio = { titulo: 'WhatsApp en tu panel', id: 'r2:whatsapp', src: 'https://r2/w.mp4' }
        const lista = agruparPorPantalla([{ titulo: 'Responder mensajes', youtubeId: 'ccccccccccc', pantallas: ['mensajes'] }])
        const m = sumarPropios(lista, { mensajes: [propio], difusion: [{ ...propio, id: 'r2:difusion' }] })
        expect(m.get('mensajes')?.map(v => v.id)).toEqual(['ccccccccccc', 'r2:whatsapp'])
        expect(m.get('difusion')?.map(v => v.id)).toEqual(['r2:difusion'])
        expect(sumarPropios(m, { mensajes: [propio] }).get('mensajes')?.length).toBe(2)
    })

    it('Mensajes y Difusión tienen su video propio, y su clave tiene recorrido (si no, «Ver tutorial» no abre)', () => {
        for (const clave of Object.keys(VIDEOS_PROPIOS)) {
            expect(recorridoDe(clave)).not.toBeNull()
            for (const v of VIDEOS_PROPIOS[clave]) expect(v.src).toMatch(/^https:\/\/.+\.mp4$/)
        }
        expect(Object.keys(VIDEOS_PROPIOS).sort()).toEqual(['difusion', 'mensajes'])
    })
})

describe('novedades del panel', () => {
    it('cada novedad tiene id único, contenido completo, al menos una imagen y destino válido', () => {
        const ids = NOVEDADES.map(n => n.id)
        expect(new Set(ids).size).toBe(ids.length)
        for (const n of NOVEDADES) {
            expect(n.id.trim().length).toBeGreaterThan(0)
            expect(n.titulo.trim().length).toBeGreaterThan(0)
            expect(n.descripcion.trim().length).toBeGreaterThan(0)
            expect(n.imagenes.length).toBeGreaterThan(0)
            for (const img of n.imagenes) {
                expect(img.src.trim().length).toBeGreaterThan(0)
                expect(img.epigrafe.trim().length).toBeGreaterThan(0)
            }
            if (n.irA) {
                expect(SECCIONES_DEL_PANEL as readonly string[]).toContain(n.irA.seccion)
            }
        }
    })

    it('novedadesSinVer e indiceInicialNovedades filtran y posicionan según novedadesVistas', () => {
        expect(novedadesSinVer([])).toEqual([...NOVEDADES])
        expect(indiceInicialNovedades([])).toBe(0)

        if (NOVEDADES.length >= 2) {
            expect(novedadesSinVer([NOVEDADES[0].id])).toEqual(NOVEDADES.slice(1))
            expect(indiceInicialNovedades([NOVEDADES[0].id])).toBe(1)
        }

        const todasVistas = NOVEDADES.map(n => n.id)
        expect(novedadesSinVer(todasVistas)).toEqual([])
        expect(indiceInicialNovedades(todasVistas)).toBe(0)
    })

    it('parsear conserva novedadesVistas válidas y descarta valores inválidos', () => {
        expect(parsear('{"novedadesVistas":["2026-11-orbi-barra",42,null,"otra"]}').novedadesVistas)
            .toEqual(['2026-11-orbi-barra', 'otra'])
        expect(parsear('{"novedadesVistas":"no-es-array"}').novedadesVistas).toEqual([])
    })

    describe('cuánto dura una novedad: hasta leerla, y 3 días más', () => {
        const DIA = 24 * 60 * 60 * 1000
        const lista = [{ ...NOVEDADES[0], id: 'a' }, { ...NOVEDADES[0], id: 'b' }]
        const ahora = Date.parse('2026-12-10T12:00:00-03:00')

        it('una sin leer no se va nunca, aunque pasen meses', () => {
            expect(novedadesVigentes({ novedadesVistas: [], novedadesLeidasEn: {} }, ahora + 400 * DIA, lista).map(n => n.id)).toEqual(['a', 'b'])
        })

        it('leída, sigue 3 días y después se va', () => {
            const leida = { novedadesVistas: ['a'], novedadesLeidasEn: { a: ahora } }
            expect(novedadesVigentes(leida, ahora + 2 * DIA, lista).map(n => n.id)).toEqual(['a', 'b'])
            expect(novedadesVigentes(leida, ahora + 3 * DIA, lista).map(n => n.id)).toEqual(['b'])
        })

        it('las "vistas" de antes del cambio (sin fecha) cuentan como leídas el día del cambio', () => {
            expect(leidaEn('a', { novedadesVistas: ['a'], novedadesLeidasEn: {} })).toBe(LEIDAS_SIN_FECHA_DESDE)
            expect(novedadesVigentes({ novedadesVistas: ['a'], novedadesLeidasEn: {} }, LEIDAS_SIN_FECHA_DESDE + NOVEDAD_LEIDA_DURA_MS, lista).map(n => n.id)).toEqual(['b'])
        })

        it('parsear guarda la fecha de lectura y descarta valores rotos', () => {
            expect(parsear('{"novedadesLeidasEn":{"a":123,"otra":"x"}}').novedadesLeidasEn).toEqual({ a: 123 })
        })
    })
})
