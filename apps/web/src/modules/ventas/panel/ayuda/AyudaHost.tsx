// ─── Ayuda del panel: primeros pasos, tutorial por módulo y sugerencias ──────
//
// Reemplaza al tutorial de bienvenida anterior (cinco variantes que movían a la
// persona de sección en sección). Dos reglas, pensadas para el celular:
//   · NUNCA navega solo: el usuario toca un botón y recién ahí cambia de pantalla.
//     Una sola excepción, a pedido: al guardar en el paso 3 vuelve al Inicio.
//   · Una sola cosa a la vez: primeros pasos, o el aviso del módulo, o una sugerencia.
//
// 1. Primeros pasos (solo dueño/admin): UN flujo de tres pasos, categoría →
//    producto → apariencia. Un modal que pide cada uno, y una tira fina y un
//    foco (o una guía corta) mientras lo hace. Al guardar en Apariencia vuelve
//    al Inicio: qué más hace Órbita, el foco sobre Orbi y, si falta, verificar
//    el correo. Qué mostrar lo decide decidirPrimerosPasos.
// 2. Aviso por módulo: la primera vez que se entra a un módulo, una tarjeta
//    "¿Querés ver cómo funciona?" con [Ver tutorial] [Ahora no]. El tutorial es
//    el Recorrido: pasos cortos que señalan la pantalla real, sin navegar ni
//    mover nada (recorridos.ts cubre todos los módulos).
// 3. Sugerencias: de vez en cuando, "¿Ya sabés crear un descuento?" para lo que
//    todavía no hizo (la API lo sabe). Elige sugerencias.ts.
//
// Se monta en AdminLayout, debajo del banner de verificación de correo: la tira
// ocupa su lugar en el flujo; modales, tarjetas y sugerencias son fixed.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '@/lib/auth/AuthContext'
import { adminPath } from '@/lib/tenant'
import { panelEstadoVerificacionEmail, panelGetCategoriesFlat, panelGetProductStats, panelGetTutorial } from '@/lib/api'
import { useOrbiStore } from '@/components/orbi/useOrbiStore'
import { RECORRIDO_ORBI, claveDeAyuda, recorridoDe } from './recorridos'
import { escucharApariencia } from './avisosApariencia'
import { marcarGuiaPrimerProducto, useProductoEnCamino } from './guiaPrimerProducto'
import { puedeUsarModoPrueba, comandoDeQuery, cumplidasSimuladas } from './acceso'
import {
    COPY_CIERRE, COPY_PASO, DESTINO_DEL_PASO, NOMBRES_DE_PASOS, decidirPrimerosPasos, guiandoPrimerProducto, pasoInicial, type Tramo, type VistaPrimerosPasos,
} from './primerosPasos'
import {
    DESCARTADAS_PARA_SILENCIAR, ESPERA_INICIAL_MS, INTERVALO_MS, POSPONER_IGNORADA_MS, POSPONER_SUGERENCIA_MS, SILENCIO_MS,
    claveDeSugerencia, elegirSugerencia,
    type Sugerencia,
} from './sugerencias'
import { esRubroTurismo } from '@/modules/turismo/tipos'
import {
    COPY_CIERRE_TURISMO, COPY_PASO_TURISMO, DESTINO_DEL_PASO_TURISMO, NOMBRES_DE_PASOS_TURISMO,
    RECORRIDO_ORBI_TURISMO, SUGERENCIAS_TURISMO, decidirPrimerosPasosTurismo, recorridoTurismoDe,
} from '@/modules/turismo/panel/ayudaTurismo'
import { ESTADO_AYUDA_VACIO, POSPONER_MS, guardarAyuda, leerAyuda, type EstadoAyuda } from './almacen'
import { AvisoChico, EstilosAyuda, Tarjeta } from './piezas'
import Recorrido from './Recorrido'
import { EVENTO_ABRIR_AYUDA } from './AyudaBoton'
import { EVENTO_ABRIR_NOVEDADES } from './NovedadesBoton'
import Foco from './Foco'
import EleccionTutorial from './EleccionTutorial'
import ModalNovedades from './ModalNovedades'
import { NOVEDADES, indiceInicialNovedades, novedadesSinVer, novedadesVigentes, type Novedad } from './novedades'

// Mientras hay un paso a medias se vuelve a preguntar cada tanto: crear la
// categoría o el producto no cambia de ruta, y el cierre tiene que aparecer
// solo cuando el dato ya existe.
const REVISAR_CADA_MS = 3000

// Paso 3: la guía que se abre sola al llegar a Apariencia, y cuánto se espera
// después de guardar para volver al Inicio (que se llegue a leer "Cambios guardados").
const APARIENCIA = 'configuracion/apariencia'
const GUIA_APARIENCIA = 'configuracion/apariencia/plantilla'
const VOLVER_AL_INICIO_MS = 1400

/** Termina los primeros pasos. El tramo queda listo por si un día se empieza de nuevo. */
const terminarPasos = (a: EstadoAyuda): EstadoAyuda => ({ ...a, enCurso: false, tramo: 'apariencia' })

export default function AyudaHost() {
    const router = useRouter()
    const { user } = useAuth()
    const esMember = user?.type === 'member'
    const esTurismo = esMember && esRubroTurismo(user.business.industry)
    const negocioId = esMember ? user.business.id : ''
    // El modo prueba (?ayuda=probar) es solo de la tienda "negocio" (ver acceso.ts).
    const modoPruebaPermitido = user?.type === 'member' && puedeUsarModoPrueba(user.business.subdomain)
    // Mismo criterio que el tutorial anterior: configurar la tienda es cosa del
    // dueño (o de un admin); a un empleado no se le pide cargar el catálogo.
    const esAdmin = user?.type === 'member' && (user.role === 'owner' || user.role === 'admin')

    const [ayuda, setAyuda] = useState<EstadoAyuda | null>(null)
    // "Más tarde" vigente. Se calcula al leer lo guardado y al tocarlo (no en el
    // render: la hora no es parte del estado de la pantalla).
    const [pospuesto, setPospuesto] = useState(false)
    const [cumplidasReales, setCumplidasReales] = useState<string[] | null>(null)
    const [fallo, setFallo] = useState(false)
    const [hojaAbierta, setHojaAbierta] = useState(false)
    // Clave del tutorial cuyo aviso se está mostrando ahora (no se vuelve a ofrecer).
    const [avisada, setAvisada] = useState<string | null>(null)
    const [avisoCerrado, setAvisoCerrado] = useState(false)
    // true = se comprobó que falta verificar el correo.
    const [correoPendiente, setCorreoPendiente] = useState(false)
    // Apariencia tiene algo elegido sin guardar (ver avisosApariencia.ts).
    const [conCambios, setConCambios] = useState(false)
    const { creandoProducto, creados } = useProductoEnCamino()
    // Con el chat de Orbi abierto no se le pone nada encima.
    const orbiAbierto = useOrbiStore(s => s.isOpen)
    // Sugerencia en pantalla, y la que se está confirmando ("No, mostrame").
    const [sugerencia, setSugerencia] = useState<Sugerencia | null>(null)
    const [confirmando, setConfirmando] = useState<Sugerencia | null>(null)
    // Tutorial que la persona pidió con una sugerencia: se abre al llegar a su pantalla.
    const [pedida, setPedida] = useState<string | null>(null)
    // Modal de novedades del panel (carrusel compacto).
    const [novedadesAbiertas, setNovedadesAbiertas] = useState(false)
    const [indiceNovedadInicial, setIndiceNovedadInicial] = useState(0)
    // Las vigentes al momento de abrir (ver novedadesVigentes). Quedan fijas
    // mientras el modal está abierto: leer una no la saca de la lista ahí mismo.
    const [novedadesMostradas, setNovedadesMostradas] = useState<readonly Novedad[]>([])
    const novedadesAutoYa = useRef(false)

    const path = router.asPath.split(/[?#]/)[0]
    const segmentos = path.split('/').filter(Boolean)
    const seccion = segmentos[segmentos.length - 1] ?? ''
    const vista = typeof router.query.vista === 'string' ? router.query.vista : undefined
    // Qué tutorial corresponde a donde está parado (cada vista de Configuración tiene el suyo).
    const clave = claveDeAyuda(seccion, vista)

    // Lo recordado en este dispositivo (solo en el cliente).
    useEffect(() => {
        if (!negocioId) return
        let guardado = leerAyuda(negocioId)
        // La tienda de pruebas arranca SOLA como si fuera nueva (la primera vez en
        // cada navegador), para ver el flujo sin tener que armar la dirección.
        if (modoPruebaPermitido && !guardado.pruebaElegida) {
            guardado = { ...ESTADO_AYUDA_VACIO, prueba: 'categoria', pruebaElegida: true }
            guardarAyuda(negocioId, guardado)
        }
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAyuda(guardado)
        setPospuesto(guardado.pospuestoHasta > Date.now())
    }, [negocioId, modoPruebaPermitido])

    const actualizarAyuda = useCallback((cambio: (a: EstadoAyuda) => EstadoAyuda) => {
        setAyuda(prev => {
            const base = prev ?? ESTADO_AYUDA_VACIO
            const nuevo = cambio(base)
            if (negocioId) guardarAyuda(negocioId, nuevo)
            return nuevo
        })
    }, [negocioId])
    // Para los temporizadores, que no deben reiniciarse cada vez que cambia el estado.
    const ayudaRef = useRef<EstadoAyuda | null>(null)
    useEffect(() => { ayudaRef.current = ayuda }, [ayuda])

    // Qué tiene hecho el negocio (categoría, producto, descuentos…), deducido por la API.
    const ultimaConsulta = useRef(0)
    const consultar = useCallback((forzar = false) => {
        if (!esAdmin) return
        const ahora = Date.now()
        if (!forzar && ahora - ultimaConsulta.current < 3000) return
        ultimaConsulta.current = ahora
        panelGetTutorial()
            .then(r => { setCumplidasReales(r.cumplidas); setFallo(false) })
            // Sin respuesta no se muestra nada de los primeros pasos: mejor un
            // panel limpio que una tarjeta que pide algo que quizás ya está.
            .catch(() => setFallo(true))
    }, [esAdmin])

    useEffect(() => {
        if (!router.isReady || !negocioId) return
        consultar()
    }, [router.isReady, path, negocioId, consultar])

    useEffect(() => {
        const alVolver = () => { if (document.visibilityState === 'visible') consultar() }
        window.addEventListener('focus', alVolver)
        document.addEventListener('visibilitychange', alVolver)
        return () => {
            window.removeEventListener('focus', alVolver)
            document.removeEventListener('visibilitychange', alVolver)
        }
    }, [consultar])

    // En el modo prueba (ver acceso.ts) se simula una tienda recién creada: no se
    // mira lo que hay en la base. Fuera de la prueba, lo que diga la API.
    const cumplidas = ayuda?.prueba && modoPruebaPermitido ? cumplidasSimuladas(ayuda.prueba) : cumplidasReales

    // ── Comandos de la dirección: ?ayuda=probar | reiniciar | salir ──
    const comando = modoPruebaPermitido ? comandoDeQuery(router.query.ayuda) : null
    useEffect(() => {
        if (!comando || !ayuda) return
        const { ayuda: _quitar, ...resto } = router.query
        void _quitar
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (comando === 'salir') actualizarAyuda(a => ({ ...terminarPasos(a), prueba: null, pruebaElegida: true }))
        else actualizarAyuda(a => ({ ...ESTADO_AYUDA_VACIO, pruebaElegida: true, prueba: comando === 'probar' ? 'categoria' : a.prueba }))
        // Lo que estaba en pantalla de la vez anterior se descarta.
        setPospuesto(false)
        setAvisada(null); setAvisoCerrado(false); setHojaAbierta(false)
        setSugerencia(null); setConfirmando(null); setPedida(null); setCorreoPendiente(false)
        // La orden se consume: recargar la página no vuelve a reiniciar.
        void router.replace({ pathname: router.pathname, query: resto }, undefined, { shallow: true })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [comando, !!ayuda])

    // ── Modo prueba: notar solo cuando se crea la categoría o el producto ──
    // La tienda de pruebas ya tiene de todo, así que no sirve preguntarle a la API
    // "¿hay algún producto?". En cambio se cuenta lo que hay al empezar cada paso y
    // se avanza cuando ese número sube: o sea, cuando la persona crea uno de verdad.
    const pasoDePrueba = modoPruebaPermitido ? ayuda?.prueba : null
    useEffect(() => {
        if (pasoDePrueba !== 'categoria' && pasoDePrueba !== 'producto') return
        let vigente = true
        const revisar = async () => {
            try {
                const [categorias, stats] = await Promise.all([panelGetCategoriesFlat(), panelGetProductStats()])
                if (!vigente) return
                const ahora = { categorias: categorias.length, productos: stats.total }
                const base = ayudaRef.current?.pruebaBase
                if (!base) { actualizarAyuda(a => ({ ...a, pruebaBase: ahora })); return }
                if (pasoDePrueba === 'categoria' && ahora.categorias > base.categorias) {
                    actualizarAyuda(a => ({ ...a, prueba: 'producto', pruebaBase: ahora }))
                } else if (pasoDePrueba === 'producto' && ahora.productos > base.productos) {
                    actualizarAyuda(a => ({ ...a, prueba: 'listo', pruebaBase: null }))
                }
            } catch { /* sin respuesta se vuelve a intentar en la próxima vuelta */ }
        }
        void revisar()
        const t = setInterval(() => void revisar(), 2500)
        return () => { vigente = false; clearInterval(t) }
        // `creados`: apenas se confirma el producto se vuelve a contar, sin esperar la próxima vuelta.
    }, [pasoDePrueba, creados, actualizarAyuda])

    // Durante la guía, el primer producto vuelve siempre a la lista (ver guiaPrimerProducto.ts).
    const guiandoProducto = !esTurismo && esAdmin && guiandoPrimerProducto(cumplidas, !!ayuda?.enCurso)
    useEffect(() => { marcarGuiaPrimerProducto(guiandoProducto) }, [guiandoProducto])
    useEffect(() => () => marcarGuiaPrimerProducto(false), [])

    const primeros: VistaPrimerosPasos = !esAdmin || !ayuda
        ? { tipo: 'nada' }
        : esTurismo
            ? (decidirPrimerosPasosTurismo({ cumplidas, seccion, vista, pospuesto, enCurso: ayuda.enCurso, tramo: ayuda.tramo, conCambios }) as VistaPrimerosPasos)
            : decidirPrimerosPasos({ cumplidas, seccion, vista, pospuesto, enCurso: ayuda.enCurso, tramo: ayuda.tramo, conCambios, creandoProducto })

    // Quien llegó a ver el modal o la tira está "en curso": al crear el producto
    // sigue con Apariencia y el cierre. Quien ya tenía todo hecho antes nunca los ve.
    const hayPasoVisible = primeros.tipo === 'modal' || primeros.tipo === 'tira'
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (hayPasoVisible && ayuda && !ayuda.enCurso) actualizarAyuda(a => ({ ...a, enCurso: true }))
    }, [hayPasoVisible, ayuda, actualizarAyuda])

    // Con un paso a medias se revisa cada tanto si ya lo hizo. El de Apariencia
    // no hace falta preguntarlo: avisa la propia pantalla al guardar.
    const hayQuePreguntar = (primeros.tipo === 'modal' || primeros.tipo === 'tira') && primeros.paso !== 'apariencia'
    useEffect(() => {
        if (!hayQuePreguntar) return
        const t = setInterval(() => consultar(true), REVISAR_CADA_MS)
        return () => clearInterval(t)
    }, [hayQuePreguntar, consultar])
    // Se confirmó el producto: se pregunta ya, así el paso 3 aparece enseguida.
    useEffect(() => {
        if (creados > 0 && guiandoProducto) consultar(true)
    }, [creados, guiandoProducto, consultar])

    // Lo último: verificar el correo, solo si falta. Sin respuesta se asume
    // verificado: no se le pide verificar algo que no podemos comprobar. En la
    // prueba se muestra siempre, para poder ver ese paso.
    const enPrueba = !!ayuda?.prueba
    const tocaCorreo = primeros.tipo === 'correo'
    useEffect(() => {
        if (!tocaCorreo || enPrueba) return
        let vigente = true
        const listo = () => { if (vigente) actualizarAyuda(terminarPasos) }
        panelEstadoVerificacionEmail()
            .then(e => { if (e.emailVerified) listo(); else if (vigente) setCorreoPendiente(true) })
            .catch(listo)
        return () => { vigente = false }
    }, [tocaCorreo, enPrueba, actualizarAyuda])

    const pasarA = useCallback((tramo: Tramo) => actualizarAyuda(a => ({ ...a, tramo })), [actualizarAyuda])

    // Abrió Orbi (con el botón señalado, el del menú o el atajo): ya lo conoce.
    const tocaOrbi = primeros.tipo === 'orbi'
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (tocaOrbi && orbiAbierto) pasarA('correo')
    }, [tocaOrbi, orbiAbierto, pasarA])

    const ir = useCallback((destino: string, query?: Record<string, string>) => {
        const qs = query ? `?${new URLSearchParams(query).toString()}` : ''
        void router.push(`${adminPath(negocioId, 'ventas', destino)}${qs}`)
    }, [router, negocioId])

    // ── Paso 3: Apariencia ──
    const enPasoApariencia = primeros.tipo === 'tira' && primeros.paso === 'apariencia'
    // Lo que miran los avisos de Apariencia y la vuelta al Inicio, que llegan después del render.
    const aparienciaRef = useRef({ enPaso: false, conCambios: false, clave, ir })
    useEffect(() => { aparienciaRef.current = { enPaso: enPasoApariencia, conCambios, clave, ir } })
    useEffect(() => {
        let vuelta: ReturnType<typeof setTimeout> | null = null
        const dejar = escucharApariencia(aviso => {
            if (aviso !== 'guardada') { setConCambios(aviso === 'con-cambios'); return }
            if (!aparienciaRef.current.enPaso) return
            setHojaAbierta(false)
            actualizarAyuda(a => ({ ...a, tramo: 'cierre' }))
            vuelta = setTimeout(() => {
                // Si ya se fue, o siguió cambiando cosas, no se la mueve (perdería
                // lo que no guardó): el cierre la espera en el Inicio.
                const ahora = aparienciaRef.current
                if (ahora.clave === APARIENCIA && !ahora.conCambios) ahora.ir('dashboard')
            }, VOLVER_AL_INICIO_MS)
        })
        return () => { dejar(); if (vuelta) clearTimeout(vuelta) }
    }, [actualizarAyuda])

    // ── Aviso por módulo ──
    // Espera a saber si hay primeros pasos pendientes (cumplidas o fallo) para
    // no mostrar dos cosas a la vez ni parpadear.
    const listoParaAviso = !!ayuda && (!esAdmin || cumplidas !== null || fallo)
    const obtenerRecorrido = useCallback(
        (c: string) => (esTurismo ? recorridoTurismoDe(c) : recorridoDe(c)),
        [esTurismo],
    )
    const modulo = obtenerRecorrido(clave)
    // Un recorrido es de UNA pantalla: si la persona cambia de pantalla (por ejemplo, tocó
    // "Crear descuento"), el de la lista se cierra y no se queda flotando sobre el formulario.
    // Si el cambio vino de tocar lo señalado, `encadenar` abre la guía que sigue.
    const clavePrevia = useRef(clave)
    useEffect(() => {
        if (clavePrevia.current === clave) return
        clavePrevia.current = clave
        setHojaAbierta(false)
    }, [clave])

    // La guía del paso 3 se abre sola al llegar a Apariencia, una vez. Va después
    // del efecto de arriba, que cierra la guía de la pantalla anterior. La
    // completa de Apariencia se da por ofrecida: sería preguntar dos veces.
    const abrirGuiaApariencia = enPasoApariencia && !ayuda?.vistos.includes(GUIA_APARIENCIA)
    useEffect(() => {
        if (!abrirGuiaApariencia) return
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAvisada(GUIA_APARIENCIA)
        setAvisoCerrado(true)
        setSugerencia(null)
        setHojaAbierta(true)
        actualizarAyuda(a => ({ ...a, vistos: [...new Set([...a.vistos, APARIENCIA, GUIA_APARIENCIA])] }))
    }, [abrirGuiaApariencia, actualizarAyuda])

    const hayNovedadesPendientes = !esTurismo && esAdmin && seccion === 'dashboard' && !!ayuda && novedadesSinVer(ayuda.novedadesVistas).length > 0
    const libre = esMember && listoParaAviso && primeros.tipo === 'nada' && !orbiAbierto && !!modulo && !novedadesAbiertas && !hayNovedadesPendientes
    const ofrecer = libre && !ayuda?.vistos.includes(clave)
    // Pidió este tutorial desde una sugerencia: se abre directo, sin preguntarle de nuevo.
    const pedidaAqui = libre && pedida === clave
    useEffect(() => {
        if (!pedidaAqui && !ofrecer) return
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAvisada(clave)
        setAvisoCerrado(pedidaAqui)
        setHojaAbierta(pedidaAqui)
        if (pedidaAqui) setPedida(null)
        actualizarAyuda(a => (a.vistos.includes(clave) ? a : { ...a, vistos: [...a.vistos, clave] }))
    }, [pedidaAqui, ofrecer, clave, actualizarAyuda])

    // Tocó lo señalado en un paso que sigue con otra guía: se cierra esta y, cuando el
    // formulario (o la ventana) ya está en pantalla, se abre la que sigue.
    const encadenar = useCallback((siguiente: string) => {
        setHojaAbierta(false)
        setTimeout(() => {
            if (!obtenerRecorrido(siguiente)) return
            setAvisada(siguiente)
            setAvisoCerrado(true)
            setSugerencia(null)
            setHojaAbierta(true)
            actualizarAyuda(a => (a.vistos.includes(siguiente) ? a : { ...a, vistos: [...a.vistos, siguiente] }))
        }, 600)
    }, [actualizarAyuda, obtenerRecorrido])

    // "Ver tutorial" (la barra de arriba, la fila del celular o el aviso del módulo) primero
    // pregunta cómo verlo: video o recorrido guiado (EleccionTutorial). En Turismo va directo al recorrido.
    const [eligiendo, setEligiendo] = useState<string | null>(null)
    const abrirRecorrido = useCallback((c: string) => {
        setEligiendo(null)
        if (!obtenerRecorrido(c)) return
        setAvisada(c)
        setAvisoCerrado(true)
        setSugerencia(null)
        setHojaAbierta(true)
    }, [obtenerRecorrido])
    const claveRef = useRef(clave)
    const esTurismoRef = useRef(esTurismo)
    const obtenerRecorridoRef = useRef(obtenerRecorrido)
    const abrirRecorridoRef = useRef(abrirRecorrido)
    useEffect(() => {
        claveRef.current = clave
        esTurismoRef.current = esTurismo
        obtenerRecorridoRef.current = obtenerRecorrido
        abrirRecorridoRef.current = abrirRecorrido
    })
    useEffect(() => {
        const abrir = () => {
            const c = claveRef.current
            if (!obtenerRecorridoRef.current(c)) return
            setHojaAbierta(false)
            setAvisoCerrado(true)
            setSugerencia(null)
            if (esTurismoRef.current) abrirRecorridoRef.current(c)
            else setEligiendo(c)
        }
        window.addEventListener(EVENTO_ABRIR_AYUDA, abrir)
        return () => window.removeEventListener(EVENTO_ABRIR_AYUDA, abrir)
    }, [])

    // ── Novedades del panel ──
    // Se abren automáticamente 1 vez por actualización al entrar a Inicio
    // (dashboard) cuando no hay primeros pasos activos, y se pueden reabrir
    // desde el botón compacto del encabezado en cualquier momento.
    // Leída = su diapositiva se mostró (la avisa ModalNovedades). Desde ahí la
    // novedad sigue 3 días y se va (ver novedades.ts).
    const marcarNovedadLeida = useCallback((id: string) => {
        actualizarAyuda(a => {
            if (typeof a.novedadesLeidasEn[id] === 'number') return a
            return {
                ...a,
                novedadesVistas: a.novedadesVistas.includes(id) ? a.novedadesVistas : [...a.novedadesVistas, id],
                novedadesLeidasEn: { ...a.novedadesLeidasEn, [id]: Date.now() },
            }
        })
    }, [actualizarAyuda])

    // Abre el modal con las vigentes, parado en la primera sin leer.
    const abrirConVigentes = useCallback((a: { novedadesVistas: string[]; novedadesLeidasEn: Record<string, number> }) => {
        const vigentes = novedadesVigentes(a, Date.now())
        if (vigentes.length === 0) return false
        setNovedadesMostradas(vigentes)
        setIndiceNovedadInicial(indiceInicialNovedades(a.novedadesVistas, vigentes))
        setNovedadesAbiertas(true)
        return true
    }, [])

    const mostrarNovedadesAuto = hayNovedadesPendientes && listoParaAviso && primeros.tipo === 'nada' && !orbiAbierto
        && !novedadesAbiertas && !hojaAbierta && !eligiendo && !confirmando

    useEffect(() => {
        if (!mostrarNovedadesAuto || !ayuda || novedadesAutoYa.current) return
        // Una sola vez por visita: si la cierra sin pasar por todas, las que
        // quedaron sin leer siguen en el botón y vuelven a abrirse en la
        // próxima visita a Inicio, no apenas cierra.
        novedadesAutoYa.current = true
        // eslint-disable-next-line react-hooks/set-state-in-effect
        abrirConVigentes(ayuda)
    }, [mostrarNovedadesAuto, ayuda, abrirConVigentes])

    useEffect(() => {
        if (esTurismo || !esAdmin || NOVEDADES.length === 0) return
        const abrirNovedades = () => {
            setHojaAbierta(false)
            setAvisoCerrado(true)
            setSugerencia(null)
            setEligiendo(null)
            setConfirmando(null)
            abrirConVigentes(ayudaRef.current ?? { novedadesVistas: [], novedadesLeidasEn: {} })
        }
        window.addEventListener(EVENTO_ABRIR_NOVEDADES, abrirNovedades)
        return () => window.removeEventListener(EVENTO_ABRIR_NOVEDADES, abrirNovedades)
    }, [esAdmin, abrirConVigentes])

    // ── Sugerencias ──
    // Solo a quien ya terminó los primeros pasos y no tiene nada más en pantalla.
    const avisoVisible = avisada === clave && !avisoCerrado && !hojaAbierta && !novedadesAbiertas
    const puedeSugerir = esAdmin && !!ayuda && cumplidas !== null && pasoInicial(cumplidas) === 'listo'
        && primeros.tipo === 'nada' && !orbiAbierto && !avisoVisible && !hojaAbierta && !confirmando && !eligiendo && !novedadesAbiertas
    useEffect(() => {
        if (!puedeSugerir || sugerencia || !cumplidas) return
        // En la prueba no se espera 25 segundos ni se respeta el intervalo entre sugerencias.
        const t = setTimeout(() => {
            const a = ayudaRef.current
            if (!a) return
            const ahora = Date.now()
            const elegida = esTurismoRef.current
                ? (ahora >= (a.prueba ? 0 : a.silenciadoHasta) && ahora - (a.prueba ? 0 : a.ultimaSugerencia) >= INTERVALO_MS
                    ? SUGERENCIAS_TURISMO.find(s =>
                        !cumplidas.includes(s.id)
                        && !a.sabe.includes(s.id)
                        && (a.posponer[s.id] ?? 0) <= ahora
                        && claveDeSugerencia(s) !== clave,
                    ) ?? null
                    : null)
                : elegirSugerencia({
                    cumplidas, sabe: a.sabe, posponer: a.posponer, ultima: a.prueba ? 0 : a.ultimaSugerencia,
                    silenciadoHasta: a.prueba ? 0 : a.silenciadoHasta,
                    ahora, claveActual: clave,
                })
            if (!elegida) return
            setSugerencia(elegida)
            actualizarAyuda(x => ({ ...x, ultimaSugerencia: Date.now() }))
        }, ayudaRef.current?.prueba ? 4000 : ESPERA_INICIAL_MS)
        return () => clearTimeout(t)
    }, [puedeSugerir, sugerencia, cumplidas, clave, actualizarAyuda])

    // Si en el medio apareció otra cosa (un modal, un tutorial), la sugerencia se baja.
    const sugerenciaVisible = puedeSugerir ? sugerencia : null

    const posponerSugerencia = (s: Sugerencia, ms: number) =>
        actualizarAyuda(a => ({ ...a, posponer: { ...a.posponer, [s.id]: Date.now() + ms } }))
    // Contestó (sí sé / no, mostrame): vuelve a contar desde cero las que dejó pasar.
    const respondida = () => actualizarAyuda(a => ({ ...a, descartadasSeguidas: 0 }))
    // La cerró o la ignoró. Con varias seguidas se entiende que no las quiere: se callan todas un tiempo.
    const descartada = (s: Sugerencia, ms: number) => actualizarAyuda(a => {
        const seguidas = a.descartadasSeguidas + 1
        const silenciar = seguidas >= DESCARTADAS_PARA_SILENCIAR
        return {
            ...a,
            posponer: { ...a.posponer, [s.id]: Date.now() + ms },
            descartadasSeguidas: silenciar ? 0 : seguidas,
            silenciadoHasta: silenciar ? Date.now() + SILENCIO_MS : a.silenciadoHasta,
        }
    })

    if (!esMember || !ayuda) return null

    const recorridoAbierto = hojaAbierta ? obtenerRecorrido(avisada ?? clave) : null
    const recorridoNodo = recorridoAbierto && (
        <Recorrido
            // Otra guía arranca de su primer paso, aunque reemplace a una abierta.
            key={avisada ?? clave}
            recorrido={recorridoAbierto}
            onCerrar={() => { setHojaAbierta(false); setAvisoCerrado(true) }}
            onAbrir={encadenar}
        />
    )
    const eleccionNodo = !esTurismo && eligiendo && (
        <EleccionTutorial
            key={eligiendo}
            clave={eligiendo}
            hayRecorrido={!!obtenerRecorrido(eligiendo)}
            onRecorrido={() => abrirRecorrido(eligiendo)}
            onCerrar={() => setEligiendo(null)}
        />
    )
    const novedadesNodo = novedadesAbiertas && novedadesMostradas.length > 0 && (
        <ModalNovedades
            novedades={novedadesMostradas}
            indiceInicial={indiceNovedadInicial}
            onLeida={marcarNovedadLeida}
            onCerrar={() => setNovedadesAbiertas(false)}
            onIrA={(destino, query) => {
                setNovedadesAbiertas(false)
                ir(destino, query)
            }}
        />
    )

    // ── Primeros pasos ──
    if (primeros.tipo === 'tira') {
        // El foco resalta el botón de entrada de cada paso. Dentro del formulario
        // del producto no hay uno solo que tocar (son varios campos), así que ahí
        // acompaña únicamente la tira.
        // Tampoco en Apariencia: ahí la guía corta señala las plantillas, y después
        // la pantalla tiene que quedar nítida para ver cómo queda cada una.
        const foco = esTurismo
            ? (primeros.paso === 'apariencia'
                ? null
                : { objetivo: 'turismo-nuevo-destino', texto: 'Tocá acá para cargar tu primer destino' })
            : (primeros.paso === 'categoria'
                ? { objetivo: 'nueva-categoria', texto: 'Tocá acá para crear tu primera categoría' }
                : primeros.paso === 'apariencia' || vista === 'nuevo' || creandoProducto
                    ? null
                    : { objetivo: 'crear-producto', texto: 'Tocá acá para cargar tu primer producto' })
        return (
            <>
                <div role="status" style={{
                    display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                    padding: '9px 16px', fontSize: 13.5, lineHeight: 1.45, color: 'var(--color-text)',
                    background: 'var(--color-surface-alt)', borderBottom: '1px solid var(--color-border)',
                }}>
                    <span style={{ flex: '1 1 240px' }}>{primeros.texto}</span>
                    <EstilosAyuda />
                    {/* Sin cambios a medias, se puede seguir con la página como está. Con
                        cambios no se ofrece: salir de Apariencia los pierde sin avisar. */}
                    {primeros.paso === 'apariencia' && !conCambios && (
                        <button type="button" className="ayu-btn ayu-btn-txt" style={{ minHeight: 44, padding: '0 10px', fontSize: 13 }}
                            onClick={() => { setHojaAbierta(false); pasarA('cierre'); ir('dashboard') }}>
                            Dejarla como está
                        </button>
                    )}
                    {/* Solo en el modo prueba: los pasos avanzan solos al crear la categoría y el
                        producto de verdad (se cuentan); esto es solo para salir. */}
                    {ayuda.prueba && (
                        <span style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="ayu-btn ayu-btn-txt" style={{ minHeight: 32, padding: '0 10px', fontSize: 13 }}
                                onClick={() => { setHojaAbierta(false); actualizarAyuda(a => ({ ...terminarPasos(a), prueba: null, pruebaBase: null })) }}>
                                Salir de la prueba
                            </button>
                        </span>
                    )}
                </div>
                {foco && (
                    <Foco
                        key={foco.objetivo}
                        objetivo={foco.objetivo}
                        texto={foco.texto}
                        // Al tocar el botón señalado, la guía del formulario o de la ventana que se abre.
                        alTocar={() => {
                            if (!esTurismo) encadenar(primeros.paso === 'categoria' ? 'categorias/nueva' : 'catalogo/nuevo')
                        }}
                    />
                )}
                {recorridoNodo}
                {eleccionNodo}
                {novedadesNodo}
            </>
        )
    }
    if (primeros.tipo === 'modal') {
        const c = esTurismo
            ? COPY_PASO_TURISMO[(primeros.paso === 'apariencia' ? 'apariencia' : 'destino')]
            : (primeros.paso === 'producto' && seccion === 'categorias'
                ? COPY_PASO.productoTrasCategoria
                : COPY_PASO[primeros.paso])
        const nombresPasos = esTurismo ? NOMBRES_DE_PASOS_TURISMO : NOMBRES_DE_PASOS
        return (
            <>
                <EstilosAyuda />
                {!novedadesAbiertas && (
                    <Tarjeta
                        pasos={{ actual: c.numero, nombres: nombresPasos }}
                        etiqueta={`Paso ${c.numero} de ${nombresPasos.length}`}
                        titulo={c.titulo}
                        texto={c.texto}
                        boton={c.boton}
                        onBoton={() => {
                            const destino = esTurismo
                                ? DESTINO_DEL_PASO_TURISMO[(primeros.paso === 'apariencia' ? 'apariencia' : 'destino')]
                                : DESTINO_DEL_PASO[primeros.paso]
                            ir(destino.seccion, destino.query)
                            // En el formulario del producto y en Apariencia la guía arranca sola; en Categorías primero se señala el botón.
                            if (!esTurismo && primeros.paso === 'producto') encadenar('catalogo/nuevo')
                        }}
                        secundario={c.despues}
                        onSecundario={() => {
                            // Apariencia se saltea y sigue el cierre; lo demás se vuelve a pedir otro día.
                            if (primeros.paso === 'apariencia') { pasarA('cierre'); return }
                            setPospuesto(true)
                            actualizarAyuda(a => ({ ...a, pospuestoHasta: Date.now() + POSPONER_MS }))
                        }}
                    />
                )}
                {novedadesNodo}
            </>
        )
    }
    if (primeros.tipo === 'cierre') {
        const cerrar = () => actualizarAyuda(terminarPasos)
        const cierre = esTurismo ? COPY_CIERRE_TURISMO : COPY_CIERRE
        return (
            <>
                <EstilosAyuda />
                {!novedadesAbiertas && (
                    <Tarjeta
                        etiqueta="Listo"
                        titulo={cierre.titulo}
                        texto={cierre.texto}
                        puntos={cierre.puntos}
                        boton={cierre.boton}
                        onBoton={() => pasarA('orbi')}
                        secundario={cierre.despues}
                        onSecundario={cerrar}
                        cerrar={cerrar}
                    />
                )}
                {novedadesNodo}
            </>
        )
    }
    if (primeros.tipo === 'orbi') {
        return (
            <>
                <EstilosAyuda />
                {/* El foco no bloquea la pantalla: si tocó "Ver tutorial", primero eso. */}
                {!novedadesAbiertas && !orbiAbierto && !eligiendo && !hojaAbierta && (
                    <Recorrido recorrido={esTurismo ? RECORRIDO_ORBI_TURISMO : RECORRIDO_ORBI} onCerrar={() => pasarA('correo')} />
                )}
                {recorridoNodo}
                {eleccionNodo}
                {novedadesNodo}
            </>
        )
    }
    if (primeros.tipo === 'correo') {
        const cerrar = () => actualizarAyuda(terminarPasos)
        return (
            <>
                <EstilosAyuda />
                {/* Si abrió Orbi, espera a que lo cierre para no taparle el chat. */}
                {(correoPendiente || enPrueba) && !novedadesAbiertas && !orbiAbierto && (
                    <Tarjeta
                        etiqueta="Por último"
                        titulo="Verificá tu correo"
                        texto="Así podés recuperar tu cuenta si alguna vez perdés el acceso. Te mandamos un código y lo pegás en Mi perfil."
                        boton="Verificar mi correo"
                        onBoton={() => { cerrar(); ir('perfil') }}
                        secundario="Después"
                        onSecundario={cerrar}
                        cerrar={cerrar}
                    />
                )}
                {novedadesNodo}
            </>
        )
    }

    // ── Aviso por módulo, tutorial y sugerencias ──
    return (
        <>
            <EstilosAyuda />
            {avisoVisible && modulo && (
                <AvisoChico
                    region="Tutorial del módulo"
                    texto={modulo.pregunta ?? `¿Querés ver cómo funciona ${modulo.titulo}?`}
                    principal="Ver tutorial"
                    onPrincipal={() => {
                        setAvisoCerrado(true)
                        if (esTurismo) abrirRecorrido(clave)
                        else setEligiendo(clave)
                    }}
                    secundaria="Ahora no"
                    onSecundaria={() => setAvisoCerrado(true)}
                    onCerrar={() => setAvisoCerrado(true)}
                />
            )}
            {recorridoNodo}
            {eleccionNodo}
            {novedadesNodo}
            {sugerenciaVisible && (
                <AvisoChico
                    region="Sugerencia de tutorial"
                    texto={`¿Ya sabés ${sugerenciaVisible.accion}?`}
                    principal="No, mostrame"
                    onPrincipal={() => { respondida(); setConfirmando(sugerenciaVisible); setSugerencia(null) }}
                    secundaria="Sí, ya sé"
                    onSecundaria={() => {
                        respondida()
                        actualizarAyuda(a => ({ ...a, sabe: [...a.sabe, sugerenciaVisible.id] }))
                        setSugerencia(null)
                    }}
                    onCerrar={() => { descartada(sugerenciaVisible, POSPONER_SUGERENCIA_MS); setSugerencia(null) }}
                    onExpira={() => { descartada(sugerenciaVisible, POSPONER_IGNORADA_MS); setSugerencia(null) }}
                />
            )}
            {confirmando && (
                <Tarjeta
                    etiqueta="Tutorial"
                    titulo={`Aprendé a ${confirmando.accion}`}
                    texto="Te mostramos qué significa cada cosa y cómo se hace, en pantallas cortas. Lo podés omitir cuando quieras."
                    boton="Empezar"
                    onBoton={() => {
                        const s = confirmando
                        setConfirmando(null)
                        setPedida(claveDeSugerencia(s))
                        ir(s.seccion, s.vista ? { vista: s.vista } : undefined)
                    }}
                    secundario="Más tarde"
                    onSecundario={() => { posponerSugerencia(confirmando, POSPONER_SUGERENCIA_MS); setConfirmando(null) }}
                />
            )}
        </>
    )
}
