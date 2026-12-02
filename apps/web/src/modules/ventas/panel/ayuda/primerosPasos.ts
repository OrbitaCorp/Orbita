// ─── Primeros pasos: del primer producto a conocer el resto de Órbita ────────
//
// Lógica pura (sin React): qué hay que mostrarle a quien acaba de entrar al
// panel, en orden: categoría → producto → apariencia → cierre en Inicio
// (qué más hace Órbita) → Orbi → verificar el correo.
//
// Los dos primeros pasos los da por hechos la base. `cumplidas` son los ids que
// deduce la API (GET /business/tutorial: 'categorias' si hay alguna, 'producto'
// si hay alguno sin borrar): el paso termina cuando el dato existe de verdad.
//
// Desde ahí manda el `tramo`, que se recuerda en el dispositivo (almacen.ts). No
// alcanza con lo que diga la base: Apariencia nace con valores por defecto, y
// haber visto el cierre o a Orbi no deja rastro. Solo lo recorre quien venía
// haciendo los pasos (`enCurso`).

export type PasoInicial = 'categoria' | 'producto' | 'listo'

/** Los pasos que pide la guía (los tres de la barra de avance). */
export type PasoGuia = 'categoria' | 'producto' | 'apariencia'

/** En qué anda quien ya creó su primer producto. */
export const TRAMOS = ['apariencia', 'cierre', 'orbi', 'correo'] as const
export type Tramo = (typeof TRAMOS)[number]

export function pasoInicial(cumplidas: readonly string[]): PasoInicial {
    if (cumplidas.includes('producto')) return 'listo'
    // Con producto no hace falta categoría (es opcional): el paso 1 solo
    // existe para quien todavía no tiene ninguna ni producto.
    return cumplidas.includes('categorias') ? 'producto' : 'categoria'
}

/** Está haciendo la guía y todavía no tiene su primer producto (ver guiaPrimerProducto.ts). */
export function guiandoPrimerProducto(cumplidas: readonly string[] | null, enCurso: boolean): boolean {
    return enCurso && cumplidas !== null && pasoInicial(cumplidas) !== 'listo'
}

/** Dónde se hace cada paso. */
export const DESTINO_DEL_PASO: Record<PasoGuia, { seccion: string; query?: Record<string, string> }> = {
    categoria: { seccion: 'categorias' },
    producto: { seccion: 'catalogo', query: { vista: 'nuevo' } },
    apariencia: { seccion: 'configuracion', query: { vista: 'apariencia' } },
}

export const NOMBRES_DE_PASOS = ['Categoría', 'Producto', 'Apariencia'] as const

export const COPY_PASO = {
    categoria: {
        numero: 1,
        titulo: 'Creá tu primer producto',
        texto: 'Empezamos por una categoría: es el lugar donde va a vivir, por ejemplo "Remeras" o "Zapatillas". Con una alcanza, y después sumás las que quieras.',
        boton: 'Crear categoría',
        despues: 'Más tarde',
    },
    producto: {
        numero: 2,
        titulo: 'Ahora sí, tu primer producto',
        texto: 'Poné el nombre, una foto, el precio y el stock. El resto lo podés completar después.',
        boton: 'Crear producto',
        despues: 'Más tarde',
    },
    /** Al volver de crear la categoría, que es justo cuando toca este paso. */
    productoTrasCategoria: {
        numero: 2,
        titulo: '¡Categoría creada! Ahora tu producto',
        texto: 'Poné el nombre, una foto, el precio y el stock. El resto lo podés completar después.',
        boton: 'Crear producto',
        despues: 'Más tarde',
    },
    apariencia: {
        numero: 3,
        titulo: '¡Producto creado! Ahora, cómo se ve tu página',
        texto: 'En Apariencia elegís los colores, las letras y la portada que ven tus clientes. No hace falta tocar todo: empezá con una plantilla ya armada.',
        boton: 'Elegir una plantilla',
        despues: 'Ahora no',
    },
} as const

/**
 * El cierre, en Inicio. Los nombres son los del menú tal cual (lo comprueba un
 * test) y todos existen también en una vidriera digital: por eso no se nombran
 * cupones ni devoluciones (ver vidriera.ts).
 */
export const COPY_CIERRE = {
    titulo: 'Ya tenés lo principal',
    texto: 'Esto es lo que más vas a usar de acá en adelante. Lo encontrás en el menú.',
    puntos: [
        { nombre: 'Pedidos', texto: 'Seguí cada venta hasta que la entregás.' },
        { nombre: 'Clientes', texto: 'Quién te compra, con su historial.' },
        { nombre: 'Mensajes', texto: 'Respondé a tus clientes desde el panel.' },
        { nombre: 'Difusión', texto: 'Publicá en Instagram y programá lo que viene.' },
        { nombre: 'Descuentos', texto: 'Armá promos para vender más.' },
        { nombre: 'Configuración', texto: 'Cobros, envíos, dominio propio y tu equipo.' },
    ],
    boton: 'Conocer a Orbi',
    despues: 'Terminar',
} as const

/** Frase corta de la tira que acompaña mientras la persona hace el paso. */
export function textoDeTira(
    paso: PasoGuia,
    vista: string | undefined,
    { conCambios = false, creandoProducto = false }: { conCambios?: boolean; creandoProducto?: boolean } = {},
): string {
    if (paso === 'categoria') return 'Paso 1 de 3 · Tocá "Nueva categoría" y ponele un nombre.'
    if (paso === 'producto') {
        // Se crea en segundo plano: ya está en la lista y pedirle que lo cree
        // otra vez parecía que no se había guardado.
        if (creandoProducto && vista !== 'nuevo') return 'Paso 2 de 3 · Estamos creando tu producto. Enseguida seguimos con el paso 3.'
        return vista === 'nuevo'
            ? 'Paso 2 de 3 · Completá nombre, foto, precio y stock, y tocá "Publicar".'
            : 'Paso 2 de 3 · Tocá "Crear producto".'
    }
    return conCambios
        ? 'Paso 3 de 3 · ¿Te gusta cómo queda? Tocá "Guardar cambios" para publicarla.'
        : 'Paso 3 de 3 · Elegí una de las "Plantillas por defecto".'
}

export type VistaPrimerosPasos =
    | { tipo: 'nada' }
    /** Tarjeta que pide empezar (aparece fuera de la pantalla del paso). */
    | { tipo: 'modal'; paso: PasoGuia }
    /** Tira fina dentro de la pantalla del paso. */
    | { tipo: 'tira'; paso: PasoGuia; texto: string }
    /** En Inicio: qué más hace Órbita. */
    | { tipo: 'cierre' }
    /** En Inicio: el foco sobre el botón de Orbi. */
    | { tipo: 'orbi' }
    /** En Inicio: si falta, verificar el correo. Es lo último. */
    | { tipo: 'correo' }

export interface EntradaPrimerosPasos {
    /** null = todavía no se sabe (cargando o la API falló). */
    cumplidas: readonly string[] | null
    seccion: string
    vista?: string
    /** Tocó "Más tarde" hace poco. */
    pospuesto: boolean
    /** Ya vio el modal o la tira alguna vez: lo que sigue al producto es solo para quien los vio. */
    enCurso: boolean
    /** Por dónde va después del producto. */
    tramo: Tramo
    /** Apariencia tiene algo elegido sin guardar. */
    conCambios?: boolean
    /** Hay un producto creándose en segundo plano. */
    creandoProducto?: boolean
}

export function decidirPrimerosPasos(e: EntradaPrimerosPasos): VistaPrimerosPasos {
    if (!e.cumplidas) return { tipo: 'nada' }
    const paso = pasoInicial(e.cumplidas)
    if (paso === 'listo') return e.enCurso ? decidirTramo(e) : { tipo: 'nada' }
    // En la pantalla del paso, la tira acompaña aunque haya dicho "Más tarde":
    // si llegó solo hasta acá, guiarlo es lo que quiere.
    if (e.seccion === DESTINO_DEL_PASO[paso].seccion) return { tipo: 'tira', paso, texto: textoDeTira(paso, e.vista, e) }
    // El pedido de empezar sale en el Inicio ("apenas entrás al panel") y en un
    // solo lugar más: al volver de crear la categoría, que es justo cuando toca
    // el segundo paso. En el resto del panel no se interrumpe a nadie (puede
    // estar verificando su correo, atendiendo un pedido…).
    const alEntrar = e.seccion === 'dashboard'
    const recienCreoCategoria = paso === 'producto' && e.seccion === 'categorias'
    if (!alEntrar && !recienCreoCategoria) return { tipo: 'nada' }
    if (alEntrar && e.pospuesto) return { tipo: 'nada' }
    return { tipo: 'modal', paso }
}

function decidirTramo(e: EntradaPrimerosPasos): VistaPrimerosPasos {
    const enInicio = e.seccion === 'dashboard'
    if (e.tramo !== 'apariencia') return enInicio ? { tipo: e.tramo } : { tipo: 'nada' }
    if (e.seccion === 'configuracion' && e.vista === 'apariencia') {
        return { tipo: 'tira', paso: 'apariencia', texto: textoDeTira('apariencia', e.vista, e) }
    }
    // Al volver a la lista de productos, que es a donde lleva "Publicar". En el
    // formulario no: puede estar cargando otro, y la tarjeta se lo taparía.
    const enLaLista = e.seccion === 'catalogo' && e.vista !== 'nuevo'
    return enInicio || enLaLista ? { tipo: 'modal', paso: 'apariencia' } : { tipo: 'nada' }
}
