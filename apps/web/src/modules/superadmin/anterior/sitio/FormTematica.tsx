// El formulario de una temática: colores, efecto y adorno, anuncio (con cuenta
// regresiva) y los textos del hero mientras dure. Se usa en tres lugares con el
// mismo formulario: la temática del sitio (Diseño), una plantilla y una
// programación (EditorDeTematica).
//
// No guarda nada: recibe la temática y avisa cada cambio. Las tarjetas se abren
// de a una y eso lo decide quien lo usa (`abierta` / `onAbrir`), porque en
// Diseño comparten columna con las tarjetas del contenido.

import { useId, useState } from 'react'
import { Megaphone, Palette, Sparkles, Type } from 'lucide-react'
import { LIMITES } from '@/lib/sitio/defaults'
import { enlace as enlaceValido } from '@/lib/sitio/normalizar'
import type { ObjetivoPrevia } from '@/lib/sitio/previa'
import { NOMBRE_DE_ADORNO, NOMBRE_DE_EFECTO, NOMBRE_DE_ESTILO_ANUNCIO, NOMBRE_DE_INTENSIDAD } from '@/lib/sitio/tematicas'
import { ADORNOS, EFECTOS, ESTILOS_ANUNCIO, INTENSIDADES, type Tematica } from '@/lib/sitio/tipos'
import { inputStyle } from '../ui'
import { Campo, EntradaColor, Grupo, Interruptor, Plegable, Segmentado } from './piezas'

export type TarjetaDeTematica = 'colores' | 'efecto' | 'anuncio' | 'heroTematica'

// A dónde suele llevar el anuncio. "otra" abre una casilla para escribirla.
const DESTINOS: [string, string][] = [
    ['', 'Sin enlace'],
    ['/onboarding/rubro', 'Crear una cuenta'],
    ['/planes', 'Comparar los planes'],
    ['#precios', 'Los precios, en la portada'],
    ['/demo', 'La demo'],
]

// <input type="datetime-local"> habla en la hora de la computadora y sin zona;
// la temática guarda un instante.
const aLocal = (iso: string): string => {
    if (!iso) return ''
    const f = new Date(iso)
    if (Number.isNaN(f.getTime())) return ''
    const dos = (n: number) => String(n).padStart(2, '0')
    return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}T${dos(f.getHours())}:${dos(f.getMinutes())}`
}
const deLocal = (local: string): string => {
    const f = new Date(local)
    return Number.isNaN(f.getTime()) ? '' : f.toISOString()
}
// Afuera del componente: mirar el reloj no es parte de dibujar.
const yaPaso = (iso: string): boolean => Date.parse(iso) <= Date.now()

export function FormTematica({
    valor, onChange, abierta, onAbrir, soloLectura = false, onFoco, heroDelContenido,
}: {
    valor: Tematica
    onChange: (t: Tematica) => void
    abierta: string | null
    onAbrir: (id: TarjetaDeTematica | null) => void
    soloLectura?: boolean
    /** Para que la vista previa lleve la mirada a lo que se edita. */
    onFoco?: (objetivo: ObjetivoPrevia) => void
    /** Los textos del hero de siempre: se muestran de fondo en las casillas vacías. */
    heroDelContenido: { insignia: string; titulo: string; resalte: string; bajada: string }
}) {
    const t = valor
    // Puede haber dos formularios a la vez (el de Diseño y, encima, el de una plantilla).
    const id = useId()
    const cambiar = (cambios: Partial<Tematica>) => onChange({ ...t, ...cambios })
    const anuncio = (cambios: Partial<Tematica['anuncio']>) => cambiar({ anuncio: { ...t.anuncio, ...cambios } })
    const cuenta = (cambios: Partial<Tematica['cuenta']>) => cambiar({ cuenta: { ...t.cuenta, ...cambios } })
    const hero = (cambios: Partial<Tematica['hero']>) => cambiar({ hero: { ...t.hero, ...cambios } })
    const alternar = (id: TarjetaDeTematica, objetivo: ObjetivoPrevia) => () => {
        const abrir = abierta !== id
        onAbrir(abrir ? id : null)
        if (abrir) onFoco?.(objetivo)
    }

    // El destino del enlace: uno de la lista, u "otra" con su casilla.
    const esDeLaLista = DESTINOS.some(([url]) => url === t.anuncio.enlaceUrl)
    const [otra, setOtra] = useState(!esDeLaLista)
    const destino = otra || !esDeLaLista ? 'otra' : t.anuncio.enlaceUrl
    const urlInvalida = destino === 'otra' && t.anuncio.enlaceUrl.trim().length > 0 && enlaceValido(t.anuncio.enlaceUrl) === ''
    const faltaTextoDelEnlace = t.anuncio.enlaceUrl.trim().length > 0 && t.anuncio.enlaceTexto.trim().length === 0
    const cuentaVencida = t.cuenta.activa && t.cuenta.hasta.length > 0 && yaPaso(t.cuenta.hasta)

    const tieneHero = Object.values(t.hero).some(x => x.trim().length > 0)

    return (
        <>
            <Plegable
                titulo="Colores"
                Icono={Palette}
                abierta={abierta === 'colores'}
                onAlternar={alternar('colores', 'inicio')}
                resumen={t.color ? `${t.color}${t.escena ? ' · tiñe el planeta' : ''}` : 'El azul de Órbita'}
            >
                <EntradaColor
                    etiqueta="Color de acento"
                    valor={t.color}
                    onChange={color => cambiar({ color })}
                    vacio="Azul de Órbita"
                    deshabilitado={soloLectura}
                    ayuda="Tiñe los títulos resaltados, los enlaces y los detalles. Los tonos para claro y para oscuro se arman solos, siempre legibles."
                />
                <EntradaColor
                    etiqueta="Segundo color"
                    valor={t.color2}
                    onChange={color2 => cambiar({ color2 })}
                    vacio="Sale del acento"
                    deshabilitado={soloLectura}
                    ayuda="Para el degradé del anuncio, las luces, los banderines y el confeti."
                />
                <Interruptor
                    etiqueta="Teñir el planeta"
                    ayuda="El resplandor del planeta y los anillos toman el color de acento. Apagado, el fondo queda azul como siempre."
                    activo={t.escena}
                    onChange={escena => cambiar({ escena })}
                    deshabilitado={soloLectura || !t.color}
                />
            </Plegable>

            <Plegable
                titulo="Efecto y adorno"
                Icono={Sparkles}
                abierta={abierta === 'efecto'}
                onAlternar={alternar('efecto', 'inicio')}
                resumen={[
                    t.efecto === 'ninguno' ? 'Sin efecto' : `${NOMBRE_DE_EFECTO[t.efecto]} (${NOMBRE_DE_INTENSIDAD[t.intensidad].toLowerCase()})`,
                    NOMBRE_DE_ADORNO[t.adorno],
                    ...(t.panel ? ['con detalle en el panel'] : []),
                ].join(' · ')}
            >
                <Segmentado
                    etiqueta="Efecto de fondo"
                    opciones={EFECTOS.map(e => [e, NOMBRE_DE_EFECTO[e]] as const)}
                    valor={t.efecto}
                    onChange={efecto => cambiar({ efecto })}
                    deshabilitado={soloLectura}
                />
                {t.efecto !== 'ninguno' && (
                    <Segmentado
                        etiqueta="Cuánto"
                        opciones={INTENSIDADES.map(i => [i, NOMBRE_DE_INTENSIDAD[i]] as const)}
                        valor={t.intensidad}
                        onChange={intensidad => cambiar({ intensidad })}
                        deshabilitado={soloLectura}
                    />
                )}
                <Segmentado
                    etiqueta="Adorno debajo del menú"
                    opciones={ADORNOS.map(a => [a, NOMBRE_DE_ADORNO[a]] as const)}
                    valor={t.adorno}
                    onChange={adorno => cambiar({ adorno })}
                    deshabilitado={soloLectura}
                />
                <p style={{ margin: 0, fontSize: 11.5, color: 'var(--color-muted)', lineHeight: 1.5 }}>
                    El efecto va detrás del texto y no se dibuja para quien pidió menos movimiento en su sistema. En un celular usa la mitad de partículas.
                    También se ve en las demás pantallas de Órbita (la entrada, el alta, recuperar la contraseña), solo el efecto: sin adorno ni anuncio.
                </p>
                <Interruptor
                    etiqueta="Detalle en el panel de los negocios"
                    ayuda="Una tirita de esferas y estrellas en el borde de arriba del panel, quieta. El panel no lleva ni el efecto ni el anuncio: es donde la gente trabaja."
                    activo={t.panel}
                    onChange={panel => cambiar({ panel })}
                    deshabilitado={soloLectura}
                />
            </Plegable>

            <Plegable
                titulo="Anuncio"
                Icono={Megaphone}
                abierta={abierta === 'anuncio'}
                onAlternar={alternar('anuncio', 'anuncio')}
                resumen={t.anuncio.activo && t.anuncio.texto ? t.anuncio.texto : 'Apagado'}
                aviso={urlInvalida || faltaTextoDelEnlace || cuentaVencida}
            >
                <Interruptor
                    etiqueta="Mostrar el anuncio"
                    ayuda="Una línea arriba de todo, en todas las páginas de orbita.site."
                    activo={t.anuncio.activo}
                    onChange={activo => { anuncio({ activo }); if (activo) onFoco?.('anuncio') }}
                    deshabilitado={soloLectura}
                />
                <Campo
                    etiqueta="Texto"
                    valor={t.anuncio.texto}
                    onChange={texto => anuncio({ texto })}
                    max={LIMITES.anuncio}
                    lineas={2}
                    deshabilitado={soloLectura}
                    onFoco={() => onFoco?.('anuncio')}
                    error={t.anuncio.activo && t.anuncio.texto.trim().length === 0 ? 'Sin texto, el anuncio no se muestra.' : undefined}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label htmlFor={`${id}-destino`} style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Enlace</label>
                    <select
                        id={`${id}-destino`}
                        className="ds-field"
                        value={destino}
                        disabled={soloLectura}
                        onChange={e => {
                            const v = e.target.value
                            setOtra(v === 'otra')
                            if (v === 'otra') anuncio({ enlaceUrl: esDeLaLista ? '' : t.anuncio.enlaceUrl })
                            else anuncio({ enlaceUrl: v, enlaceTexto: v === '' ? '' : t.anuncio.enlaceTexto })
                        }}
                        style={{ ...inputStyle, width: '100%' }}
                    >
                        {DESTINOS.map(([url, nombre]) => <option key={url} value={url}>{nombre}</option>)}
                        <option value="otra">Otra dirección…</option>
                    </select>
                </div>
                {destino === 'otra' && (
                    <Campo
                        etiqueta="Dirección"
                        valor={t.anuncio.enlaceUrl}
                        onChange={enlaceUrl => anuncio({ enlaceUrl })}
                        max={LIMITES.enlaceUrl}
                        placeholder="https://… o /una-pagina"
                        deshabilitado={soloLectura}
                        error={urlInvalida ? 'Tiene que empezar con https://, con / (una página del sitio) o con # (una sección).' : undefined}
                    />
                )}
                {destino !== '' && (
                    <Campo
                        etiqueta="Texto del enlace"
                        valor={t.anuncio.enlaceTexto}
                        onChange={enlaceTexto => anuncio({ enlaceTexto })}
                        max={LIMITES.enlaceTexto}
                        placeholder="Ver planes"
                        deshabilitado={soloLectura}
                        error={faltaTextoDelEnlace ? 'Sin este texto, el enlace no se muestra.' : undefined}
                    />
                )}
                <Segmentado
                    etiqueta="Estilo"
                    opciones={ESTILOS_ANUNCIO.map(e => [e, NOMBRE_DE_ESTILO_ANUNCIO[e]] as const)}
                    valor={t.anuncio.estilo}
                    onChange={estilo => anuncio({ estilo })}
                    deshabilitado={soloLectura}
                />
                <Interruptor
                    etiqueta="Se puede cerrar"
                    ayuda="Quien lo cierra no lo vuelve a ver en esa visita. Si cambia el texto, vuelve a aparecer."
                    activo={t.anuncio.cerrable}
                    onChange={cerrable => anuncio({ cerrable })}
                    deshabilitado={soloLectura}
                />

                <Grupo titulo="Cuenta regresiva" ayuda="Va adentro del anuncio. Sirve para una oferta con fin o para los días que faltan para una fecha.">
                    <Interruptor
                        etiqueta="Mostrar la cuenta regresiva"
                        activo={t.cuenta.activa}
                        onChange={activa => cuenta({ activa })}
                        deshabilitado={soloLectura}
                    />
                    {t.cuenta.activa && (
                        <>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <label htmlFor={`${id}-hasta`} style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Cuenta hasta</label>
                                <input
                                    id={`${id}-hasta`}
                                    className="ds-field"
                                    type="datetime-local"
                                    value={aLocal(t.cuenta.hasta)}
                                    disabled={soloLectura}
                                    onChange={e => cuenta({ hasta: deLocal(e.target.value) })}
                                    style={{ ...inputStyle, width: '100%', ...(cuentaVencida || !t.cuenta.hasta ? { borderColor: 'var(--color-warning)' } : {}) }}
                                />
                                <span style={{ fontSize: 11.5, color: cuentaVencida || !t.cuenta.hasta ? 'var(--color-warning)' : 'var(--color-muted)', lineHeight: 1.45 }}>
                                    {!t.cuenta.hasta ? 'Falta la fecha: sin ella la cuenta no se muestra.'
                                        : cuentaVencida ? 'Ese momento ya pasó: la cuenta no se muestra.'
                                            : 'En la hora de tu computadora. Al llegar a cero deja de mostrarse sola.'}
                                </span>
                            </div>
                            <Campo
                                etiqueta="Texto antes de los números"
                                valor={t.cuenta.etiqueta}
                                onChange={etiqueta => cuenta({ etiqueta })}
                                max={LIMITES.etiquetaCuenta}
                                placeholder="Termina en"
                                deshabilitado={soloLectura}
                            />
                        </>
                    )}
                </Grupo>
            </Plegable>

            <Plegable
                titulo="Textos del hero mientras dure"
                Icono={Type}
                abierta={abierta === 'heroTematica'}
                onAlternar={alternar('heroTematica', 'hero')}
                resumen={tieneHero ? [t.hero.insignia, t.hero.titulo].filter(Boolean).join(' · ') : 'Usa los textos de siempre'}
            >
                <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.5 }}>
                    Lo que escribas acá reemplaza al texto de siempre solo mientras esta temática esté puesta. Vacío = queda el de siempre, que se ve de fondo en cada casilla.
                </p>
                <Campo etiqueta="Insignia" valor={t.hero.insignia} onChange={insignia => hero({ insignia })} max={LIMITES.insignia} placeholder={heroDelContenido.insignia} deshabilitado={soloLectura} onFoco={() => onFoco?.('hero')} />
                <Campo etiqueta="Título" valor={t.hero.titulo} onChange={titulo => hero({ titulo })} max={LIMITES.titulo} placeholder={heroDelContenido.titulo} deshabilitado={soloLectura} onFoco={() => onFoco?.('hero')} />
                <Campo
                    etiqueta="Título, parte en color"
                    valor={t.hero.resalte}
                    onChange={resalte => hero({ resalte })}
                    max={LIMITES.resalte}
                    placeholder={t.hero.titulo ? '' : heroDelContenido.resalte}
                    deshabilitado={soloLectura}
                    onFoco={() => onFoco?.('hero')}
                    ayuda={t.hero.titulo ? 'Con un título propio, esta parte es la tuya aunque quede vacía: no se mezcla con la de siempre.' : undefined}
                />
                <Campo etiqueta="Bajada" valor={t.hero.bajada} onChange={bajada => hero({ bajada })} max={LIMITES.bajada} lineas={3} placeholder={heroDelContenido.bajada} deshabilitado={soloLectura} onFoco={() => onFoco?.('hero')} />
            </Plegable>
        </>
    )
}
