import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/design-system/components/Button'
import { Anuncios } from './Anuncios'
import { Calendario } from './Calendario'
import { Comentarios } from './Comentarios'
import { Estadisticas } from './Estadisticas'
import { Mensajes } from './Mensajes'
import { Publicaciones } from './Publicaciones'
import { Sugeridas } from './Sugeridas'
import { Tablero } from './Tablero'
import { InstagramModal, Marca } from '../mensajes/components/InstagramModal'
import { useInstagramEstado } from '../mensajes/components/InstagramConexion'
import type { InstagramEstado } from '@/lib/api'
import { esVisitanteDemo } from '@/lib/demo/modo'
import { SoloConTienda, VideoDeFuncion } from '@/modules/demo/SoloConTienda'

// Difusión: darle a conocer el negocio en redes (mensajes directos, publicaciones, sugeridas por
// Orbi, calendario, comentarios y estadísticas de Instagram). Cada pantalla es una ?vista=
// (ver Sidebar.tsx).
//
// Sin conectar, la pantalla principal muestra el video de cómo funciona Difusión (el de la demo) y
// el modal de Instagram se abre solo al entrar para conectar la cuenta profesional en un paso.
//
// Anuncios (el píxel de Meta de la tienda, paquete Avanzado) es la excepción: no usa Instagram, así que no pasa por
// la conexión ni abre el modal.

type Vista = 'instagram' | 'mensajes' | 'publicaciones' | 'sugeridas' | 'calendario' | 'comentarios' | 'estadisticas' | 'anuncios'
type Funcion = Exclude<Vista, 'instagram' | 'anuncios'>

// Chips del celular: las mismas pantallas que el menú lateral de la compu.
const CHIPS: { vista: Vista; label: string }[] = [
  { vista: 'instagram', label: 'Inicio' },
  { vista: 'mensajes', label: 'Mensajes' },
  { vista: 'publicaciones', label: 'Publicaciones' },
  { vista: 'sugeridas', label: 'Sugeridas' },
  { vista: 'calendario', label: 'Calendario' },
  { vista: 'comentarios', label: 'Comentarios' },
  { vista: 'estadisticas', label: 'Estadísticas' },
  { vista: 'anuncios', label: 'Anuncios' },
]

// Lo que se puede hacer con Instagram conectado: la lista de la presentación (cada una abre su pantalla).
const FUNCIONES: Record<Funcion, { titulo: string; texto: string }> = {
  mensajes: { titulo: 'Mensajes', texto: 'Respondé los mensajes directos, con fotos, como en la app.' },
  publicaciones: { titulo: 'Publicaciones', texto: 'Subí un producto a tu Instagram sin salir de Órbita.' },
  sugeridas: { titulo: 'Sugeridas por Orbi', texto: 'Orbi arma tus próximas publicaciones; vos las revisás.' },
  calendario: { titulo: 'Calendario', texto: 'Lo publicado y lo programado de cada mes.' },
  comentarios: { titulo: 'Comentarios', texto: 'Respondé u ocultá los comentarios de tus publicaciones.' },
  estadisticas: { titulo: 'Estadísticas', texto: 'Cuánta gente vio lo que publicaste y qué funcionó mejor.' },
}

function esVista(v: unknown): v is Vista {
  return v === 'instagram' || v === 'mensajes' || v === 'publicaciones' || v === 'sugeridas' || v === 'calendario' || v === 'comentarios' || v === 'estadisticas' || v === 'anuncios'
}

export default function Difusion() {
  const router = useRouter()
  const vista: Vista = esVista(router.query.vista) ? router.query.vista : 'instagram'
  const { estado, visible, cargar } = useInstagramEstado()
  const [abierto, setAbierto] = useState(false)
  const [yaSeOfrecio, setYaSeOfrecio] = useState(false)
  const [resultadoIg, setResultadoIg] = useState<string | null>(null)

  // Al entrar a Difusión sin la conexión lista, el modal se abre solo. Si se cierra, no vuelve a
  // abrirse hasta volver a entrar al módulo o tocar el botón.
  // Demo pública: Difusión pide la cuenta de Instagram del negocio; se explica en vez de ofrecer conectar.
  const demo = esVisitanteDemo()
  useEffect(() => {
    if (demo || vista === 'anuncios') return
    if (visible && estado && !estado.connected && !yaSeOfrecio) {
      setAbierto(true)
      setYaSeOfrecio(true)
    }
  }, [demo, vista, visible, estado, yaSeOfrecio])

  // Al volver del login de Instagram la API manda ?ig=conectado | sin-suscripcion | error (se vuelve a
  // la pantalla desde la que se pidió la conexión): se abre el modal con el resultado, se refresca el
  // estado y se limpia la dirección para no repetirlo al recargar.
  const resultado = typeof router.query.ig === 'string' ? router.query.ig : null
  useEffect(() => {
    if (!resultado) return
    setYaSeOfrecio(true)
    cargar()
    // Si se volvió a Publicaciones, Comentarios o Estadísticas con los permisos ya concedidos, no hay nada que
    // mostrar en el modal: se sigue en la pantalla. Cualquier otro resultado (o desde el tablero) sí abre el modal.
    if (!(resultado === 'conectado' && vista !== 'instagram')) {
      setResultadoIg(resultado)
      setAbierto(true)
    }
    const { ig: _ig, ...resto } = router.query
    router.replace({ pathname: router.pathname, query: resto }, undefined, { shallow: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultado])

  const conectado = !demo && visible && estado?.connected === true
  // Celular: las pantallas de Difusión como chips arriba (en la compu están en
  // el menú lateral). Se limpian los datos de la pantalla anterior (producto
  // elegido, charla abierta) para que cada chip abra su pantalla limpia.
  const irAVista = (v: Vista) => {
    const { vista: _v, producto: _p, nombre: _n, sugerida: _s, retomar: _r, cuando: _c, charla: _ch, ...resto } = router.query
    router.push({ query: v === 'instagram' ? resto : { ...resto, vista: v } })
  }

  return (
    <div className="dif-pagina">
      <style>{CSS}</style>
      {(conectado || (!demo && vista === 'anuncios')) && (
        <nav className="dif-chips" aria-label="Pantallas de Difusión">
          {CHIPS.map((c) => (
            <button
              key={c.vista}
              type="button"
              className="dif-chip"
              aria-current={vista === c.vista ? 'page' : undefined}
              onClick={() => irAVista(c.vista)}
            >
              {c.label}
            </button>
          ))}
        </nav>
      )}
      <h1 className="dif-titulo">Difusión</h1>
      <p className="dif-bajada">Mostrá tus productos en redes y respondé a quienes te escriben, desde un solo lugar.</p>

      {demo ? (
        <SoloConTienda funcion="difusion" />
      ) : vista === 'anuncios' ? (
        <Anuncios />
      ) : !visible ? (
        <div className="dif-tarjeta dif-aviso">Instagram todavía no está disponible para tu negocio.</div>
      ) : (
        <>
          <EstadoInstagram estado={estado} onAbrir={() => setAbierto(true)} enSubpantalla={vista !== 'instagram'} />
          {estado && !estado.connected ? (
            // Sin conectar, todas las pantallas de Difusión muestran lo mismo: el video y la lista. Las
            // pantallas de cada función no tienen nada que mostrar hasta conectar. Con el estado sin
            // cargar no se muestra (a quien ya conectó no le tiene que parpadear).
            <Presentacion
              actual={vista === 'instagram' ? null : vista}
              onAbrir={(f) => router.push({ query: { ...router.query, vista: f } })}
            />
          ) : vista === 'instagram' ? (
            estado && <Tablero estado={estado} />
          ) : vista === 'mensajes' ? (
            <Mensajes estado={estado} onAbrirConexion={() => setAbierto(true)} />
          ) : vista === 'publicaciones' ? (
            <Publicaciones estado={estado} onAbrirConexion={() => setAbierto(true)} />
          ) : vista === 'sugeridas' ? (
            <Sugeridas estado={estado} onAbrirConexion={() => setAbierto(true)} />
          ) : vista === 'calendario' ? (
            <Calendario estado={estado} onAbrirConexion={() => setAbierto(true)} />
          ) : vista === 'comentarios' ? (
            <Comentarios estado={estado} onAbrirConexion={() => setAbierto(true)} />
          ) : (
            <Estadisticas estado={estado} onAbrirConexion={() => setAbierto(true)} />
          )}
        </>
      )}

      {abierto && <InstagramModal estado={estado} resultado={resultadoIg} desde="difusion" onCerrar={() => setAbierto(false)} onCambio={cargar} />}
    </div>
  )
}

// ─── Estado de la conexión ─────────────────────────────────────────────────────

function EstadoInstagram({ estado, onAbrir, enSubpantalla }: { estado: InstagramEstado | null; onAbrir: () => void; enSubpantalla: boolean }) {
  const conectado = estado?.connected === true
  const usuario = estado?.connected ? estado.username : null

  const linea =
    estado === null ? 'Cargando…'
      : conectado ? `Conectado${usuario ? ` · @${usuario}` : ''}`
        : 'Sin conectar'
  const boton = conectado ? 'Administrar' : 'Conectar Instagram'

  return (
    // En el celular, con la cuenta conectada, la tarjeta va solo en el inicio
    // de Difusión: en las demás pantallas le come lugar a la lista o al chat.
    <section className={`dif-tarjeta dif-estado${enSubpantalla && conectado ? ' dif-estado-sub' : ''}`} aria-label="Estado de Instagram">
      <Marca size={44} />
      <div className="dif-estado-texto">
        <p className="dif-estado-nombre">Instagram</p>
        <p className="dif-estado-linea">
          {conectado && <span className="dif-punto" aria-hidden />}
          {linea}
        </p>
      </div>
      <Button size="md" variant={conectado ? 'secondary' : 'primary'} disabled={estado === null} onClick={onAbrir}>{boton}</Button>
    </section>
  )
}

// ─── Presentación (sin conectar) ───────────────────────────────────────────────

// Un solo bloque: a la izquierda el video de cómo funciona Difusión (el de la demo), a la derecha
// lo que se puede hacer, como lista corta. Si se entró por una función (desde el menú), esa fila
// queda marcada; las demás cambian de pantalla.
function Presentacion({ actual, onAbrir }: { actual: Funcion | null; onAbrir: (f: Funcion) => void }) {
  return (
    <section className="dif-tarjeta dif-presentacion" aria-labelledby="dif-que-podes">
      <div className="dif-presentacion-video"><VideoDeFuncion funcion="difusion" /></div>
      <div className="dif-presentacion-lista">
        <h2 id="dif-que-podes" className="dif-presentacion-titulo">Qué vas a poder hacer</h2>
        <ul className="dif-funciones">
          {(Object.keys(FUNCIONES) as Funcion[]).map((f) => (
            <li key={f}>
              <button
                type="button"
                className={`dif-funcion${f === actual ? ' dif-funcion-actual' : ''}`}
                aria-current={f === actual ? 'page' : undefined}
                onClick={() => onAbrir(f)}
              >
                <span className="dif-funcion-textos">
                  <span className="dif-funcion-titulo">{FUNCIONES[f].titulo}</span>
                  <span className="dif-funcion-texto">{FUNCIONES[f].texto}</span>
                </span>
                <ChevronRight size={16} strokeWidth={2} className="dif-funcion-flecha" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

// ─── Estilos ───────────────────────────────────────────────────────────────────

const CSS = `
.dif-pagina { padding: 32px 32px 64px; max-width: 980px; margin: 0 auto; }
.dif-titulo { margin: 0 0 6px; text-align: center; font-size: 26px; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); }
.dif-bajada { margin: 0 auto 26px; max-width: 560px; text-align: center; font-size: 13.5px; line-height: 1.5; color: var(--color-muted); }
.dif-tarjeta { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; box-shadow: var(--shadow-card); }
.dif-aviso { padding: 20px; font-size: 13px; color: var(--color-muted); }

.dif-estado { display: flex; align-items: center; gap: 16px; padding: 18px 20px; }
.dif-estado-texto { flex: 1; min-width: 0; }
.dif-estado-nombre { margin: 0; font-size: 15px; font-weight: 600; color: var(--color-text); }
.dif-estado-linea { display: flex; align-items: center; gap: 7px; margin: 2px 0 0; font-size: 13px; color: var(--color-muted); }
.dif-punto { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: var(--color-success); box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.16); }

.dif-presentacion { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 24px; align-items: center; margin-top: 16px; padding: 18px; }
.dif-presentacion-video .sct-video { margin-top: 0; box-shadow: none; border: 1px solid var(--color-border); }
.dif-presentacion-titulo { margin: 0 0 8px; padding: 0 10px; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); }
.dif-funciones { list-style: none; margin: 0; padding: 0; }
.dif-funciones li + li { border-top: 1px solid var(--color-border); }
.dif-funcion { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 9px 10px; border: 0; border-radius: 10px; background: none; font: inherit; text-align: left; cursor: pointer; transition: background-color 150ms; }
.dif-funcion:hover, .dif-funcion-actual { background: var(--color-surface-alt); }
.dif-funcion:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
.dif-funcion-textos { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dif-funcion-titulo { font-size: 13.5px; font-weight: 600; color: var(--color-text); }
.dif-funcion-texto { font-size: 12.5px; line-height: 1.45; color: var(--color-muted); }
.dif-funcion-flecha { flex-shrink: 0; color: var(--color-muted); transition: color 150ms, transform 150ms; }
.dif-funcion:hover .dif-funcion-flecha { color: var(--color-primary); transform: translateX(2px); }

@media (max-width: 900px) {
  .dif-presentacion { grid-template-columns: minmax(0, 1fr); gap: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .dif-funcion, .dif-funcion-flecha { transition: none; }
}

@media (max-width: 640px) {
  .dif-presentacion { padding: 12px; }
  .dif-pagina { padding: 16px 14px 48px; }
  .dif-estado { flex-wrap: wrap; }
  .dif-estado-texto { flex-basis: calc(100% - 64px); }
  .dif-estado > button { width: 100%; height: 44px; }
}

/* Panel como app (celular): el encabezado de arriba ya dice "Difusión"; las
   pantallas van como chips que se deslizan y la tarjeta de la cuenta queda
   en una sola línea. */
.dif-chips { display: none; }
@media (max-width: 768px) {
  .dif-pagina { padding: 12px 16px 24px; }
  .dif-titulo, .dif-bajada { display: none; }
  .dif-chips { display: flex; gap: 8px; overflow-x: auto; margin: -12px -16px 4px; padding: 12px 16px; scrollbar-width: none; }
  .dif-chips::-webkit-scrollbar { display: none; }
  .dif-chip { flex: none; min-height: 40px; padding: 0 14px; border-radius: 20px; border: 1px solid var(--color-border); background: var(--color-surface); color: var(--color-body); font: inherit; font-size: 14px; font-weight: 500; white-space: nowrap; cursor: pointer; }
  .dif-chip[aria-current="page"] { background: var(--color-text); border-color: var(--color-text); color: var(--color-bg); font-weight: 600; }
  .dif-chip:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .dif-estado { flex-wrap: nowrap; gap: 12px; padding: 12px 14px; box-shadow: none; }
  .dif-estado-texto { flex-basis: auto; }
  .dif-estado > button { width: auto; min-height: 44px; height: 44px; flex: none; }
  .dif-estado-sub { display: none; }
  .dif-tarjeta { box-shadow: none; }
  .dif-funcion { min-height: 56px; }
}
`
