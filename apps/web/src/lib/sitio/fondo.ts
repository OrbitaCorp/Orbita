// ¿El fondo de la pantalla es oscuro o claro?
//
// El efecto de una temática (la nieve) se dibuja distinto según dónde caiga: un
// copo blanco no se ve sobre un fondo claro. En las páginas que arma PaginaV2 eso
// lo dice su propio tema; en las demás pantallas de Órbita (la entrada, el alta,
// recuperar la contraseña) cada una tiene su diseño y no hay un tema común que
// consultar: unas son siempre oscuras, otras siguen el tema del panel. Así que
// se mira lo que de verdad hay pintado.

/**
 * Si un color de CSS, tal como lo devuelve getComputedStyle, es oscuro.
 * null = transparente (o casi) o un formato que no se entiende: hay que seguir
 * mirando lo que hay detrás.
 */
export function esColorOscuro(css: string): boolean | null {
    const m = /^([a-z-]+)\((.*)\)$/.exec(css.trim().toLowerCase())
    if (!m) return null
    const [, funcion, adentro] = m
    const [canales, alfaAparte] = adentro.split('/')
    const partes = canales.trim().split(/[\s,]+/).filter(Boolean)
    // Un valor puede venir como número o como porcentaje de su escala.
    const numero = (texto: string, escala: number) => (texto.endsWith('%') ? (parseFloat(texto) / 100) * escala : parseFloat(texto))

    let alfa = alfaAparte !== undefined ? numero(alfaAparte.trim(), 1) : 1
    let luz: number // de 0 (negro) a 1 (blanco)
    if (funcion === 'rgb' || funcion === 'rgba') {
        // La forma vieja trae el alfa como cuarto valor: rgba(8, 11, 19, 0.72).
        if (alfaAparte === undefined && partes.length >= 4) alfa = numero(partes[3], 1)
        const [r, g, b] = partes.slice(0, 3).map(p => numero(p, 255))
        luz = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    } else if (funcion === 'color') {
        // color(srgb 0.03 0.04 0.07): lo primero es el espacio de color.
        const [r, g, b] = partes.slice(1, 4).map(p => numero(p, 1))
        luz = 0.2126 * r + 0.7152 * g + 0.0722 * b
    } else if (funcion === 'oklch' || funcion === 'oklab') {
        luz = numero(partes[0] ?? '', 1)
    } else if (funcion === 'lab' || funcion === 'lch') {
        luz = numero(partes[0] ?? '', 100) / 100
    } else {
        return null
    }
    if (!Number.isFinite(luz) || !Number.isFinite(alfa) || alfa < 0.5) return null
    return luz < 0.45
}

/**
 * Si lo que se ve detrás del centro de la pantalla es oscuro: el primer fondo
 * con color, desde lo que está adelante hacia atrás. Sin ninguno pintado manda
 * el tema del documento (la clase `dark` de <html>).
 */
export function fondoOscuroEnPantalla(): boolean {
    let el: Element | null = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
    while (el) {
        const oscuro = esColorOscuro(window.getComputedStyle(el).backgroundColor)
        if (oscuro !== null) return oscuro
        el = el.parentElement
    }
    return document.documentElement.classList.contains('dark')
}
