// Apariencia del sitio de reservas: el editor de la identidad del negocio.
//
// Arriba de todo, el riel con las cinco plantillas del rubro (cada una es una
// identidad completa, con miniatura fiel). Abajo, el editor a la izquierda y la vista previa en
// vivo a la derecha. Elegir una plantilla trae sus valores de fábrica (paleta,
// par tipográfico, bordes, botón y tipo de portada) y después cada cosa se
// ajusta por separado.
//
// Antes que todo eso va el tipo de página: sitio web completo o página simple
// (y, si es simple, cuál de sus cinco diseños).
//
// Qué se guarda de verdad y se ve en el sitio: el tipo de página, el diseño de la
// página simple y la plantilla con sus ajustes (acento, letra, bordes y foto). En
// la demo va al navegador (datos/negocio.ts); en un negocio real, a la config de
// reservas (origen.apariencia → negocioApi.ts), y la foto se sube al storage.
// Un negocio real muestra solo eso: su sitio es la página simple, y el nombre, la
// descripción y el logo se cargan en Datos del negocio. En la demo, el botón, el
// logo, las secciones y los textos siguen siendo de muestra, en memoria.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Sparkles, Droplets, Type, Square, Image as ImageIcon, LayoutTemplate, PanelsTopLeft, AlignLeft,
  Check, Upload, GripVertical, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Lock, Eye, X, Trash2, Info, RotateCcw,
  MonitorSmartphone, Smartphone, type LucideIcon,
} from 'lucide-react'
import { DISENOS_SIMPLE, useNegocioDemo, type AparienciaDemo, type DisenoSimple, type FormaSitio } from '@/modules/turnos/datos/negocio'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import type { AparienciaGuardada, EscrituraApariencia } from '@/modules/turnos/datos/origen/negocioApi'
import { SkeletonVista } from '@/design-system/reservas/skeleton'
import { achicarFoto } from '@/lib/achicarImagen'
import { temaDe } from '@/modules/turnos/storefront/tema'
import {
  cargarFuentesTurnos, plantillaEnUso, plantillasPara, temaConPlantilla, paletaCon,
  TIPOGRAFIAS, tipografiaPorId, RADIOS, radioDeTema, ESTILOS_BOTON, seccionesIniciales, fotosPara,
  botonesSugeridos, esHex, iniciales, subdominioDe, vozDe, type EstiloBoton, type Paleta, type PlantillaSitio,
} from './datos'
import { Encabezado, SecCard, Rotulo, Switch, Campo, Chip, Boton, Vacio, type PropsTab } from './ui'
import { BarraGuardar, useBorrador } from '@/design-system/reservas/piezas'
import VistaPrevia, { armarPisar, CSS_VISTA_PREVIA } from './VistaPrevia'
import { MiniSitio, TarjetaPlantilla, datosMini, CSS_MINI, CSS_PLANTILLA } from './MiniSitio'

/** Lo que SÍ se guarda de la apariencia: la plantilla y sus cuatro ajustes (datos/negocio.ts → AparienciaDemo). */
interface Vestido {
  plantilla: string
  color: string
  tipo: string
  /** Radio de los bordes, en px. */
  radio: number
  /** '' = la foto con la que viene la plantilla. */
  foto: string
}

/** El resto del editor: demo en memoria. null en botón y portada = lo que trae la plantilla. */
interface Ap {
  estiloBoton: EstiloBoton | null
  hero: 'sangre' | 'partido' | null
  logo: string | null
  monograma: boolean
  secciones: { id: string; on: boolean }[]
  nombre: string
  frase: string
  boton: string
}

const FORMAS: { id: FormaSitio; Icon: LucideIcon; titulo: string; texto: string }[] = [
  { id: 'web', Icon: PanelsTopLeft, titulo: 'Sitio web completo', texto: 'Portada, servicios y precios, equipo, nosotros, fotos y cómo llegar. El botón de reservar acompaña toda la página.' },
  { id: 'simple', Icon: Smartphone, titulo: 'Página simple', texto: 'Una sola pantalla: tu portada, tu logo, el nombre, una descripción corta y el botón. Se toca y se reserva, paso a paso.' },
]
// Lo que muestra la página simple, que no tiene secciones para ordenar.
const EN_SIMPLE = ['Foto de portada', 'Logo y nombre', 'Descripción corta', 'Botón de reservar', 'Dónde y cuándo atendés', 'Beneficios de la cuenta, si los ofrecés']

// Los cinco diseños de la página simple: mismo contenido, otra composición.
const DISENOS: { id: DisenoSimple; titulo: string; texto: string }[] = [
  { id: 'tarjeta', titulo: 'Tarjeta', texto: 'La foto arriba y una tarjeta con todo lo demás.' },
  { id: 'portada', titulo: 'Portada', texto: 'La foto ocupa la pantalla y el texto va encima.' },
  { id: 'partida', titulo: 'Partida', texto: 'Foto a un lado y texto al otro; en el celular, apilados.' },
  { id: 'editorial', titulo: 'Editorial', texto: 'El nombre bien grande y la foto como una lámina.' },
  { id: 'enlaces', titulo: 'Enlaces', texto: 'Logo al centro y botones uno debajo del otro.' },
]

/** Los valores de fábrica de una plantilla: lo que se pisa al elegirla. */
const deFabrica = (p: PlantillaSitio): Vestido => ({ plantilla: p.id, color: p.c.primary, tipo: p.tipo, radio: p.radio, foto: '' })

/** Un negocio real: lo guardado en la API y cómo escribirlo. */
interface ApReal { guardado: AparienciaGuardada; escritura: EscrituraApariencia; alGuardar: (a: AparienciaGuardada) => void }

/** `onGuardada`: la página quedó publicada (la guía de primeros pasos sigue). */
type PropsApariencia = PropsTab & { onGuardada?: () => void }

export default function Apariencia(props: PropsApariencia) {
  const origen = useOrigenTurnos()
  return origen.apariencia ? <AparienciaReal {...props} escritura={origen.apariencia} /> : <Editor {...props} />
}

/** Trae lo guardado antes de abrir el editor: sin eso, el editor arrancaría con la plantilla de fábrica. */
function AparienciaReal({ escritura, ...props }: PropsApariencia & { escritura: EscrituraApariencia }) {
  const [guardado, setGuardado] = useState<AparienciaGuardada | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => {
    let vigente = true
    escritura.leer().then(g => { if (vigente) setGuardado(g) }, e => { if (vigente) setError(e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.') })
    return () => { vigente = false }
  }, [escritura, vuelta])
  if (error) {
    return (
      <div className="rv-pagina">
        <Vacio Icon={Sparkles} titulo="No pudimos abrir la apariencia" accion={<Boton variant="outline" onClick={() => { setError(null); setVuelta(n => n + 1) }}>Reintentar</Boton>}>{error}</Vacio>
      </div>
    )
  }
  if (!guardado) return <SkeletonVista forma="formulario" nombre="Apariencia" />
  return <Editor {...props} real={{ guardado, escritura, alGuardar: setGuardado }} />
}

function Editor({ rubro, avisar, real, onGuardada }: PropsApariencia & { real?: ApReal }) {
  const voz = vozDe(rubro)
  const orden = useMemo(() => plantillasPara(rubro), [rubro])

  // Lo que se guarda en el negocio de la demo: el tipo de página, el diseño de la
  // página simple y la plantilla con sus ajustes. null = sin tocar: vale lo guardado
  // (que llega del navegador recién después de hidratar, por eso no se copia a un
  // estado al montar).
  const { demo, guardar: guardarDemo } = useNegocioDemo()
  // Un negocio real tiene, por ahora, la página simple (storefront/SitioReal.tsx).
  const base: { forma: FormaSitio; simple: DisenoSimple; apariencia: AparienciaDemo | null } = real
    ? { forma: 'simple', simple: real.guardado.simple ?? DISENOS_SIMPLE[0], apariencia: real.guardado.plantilla ? { rubro: rubro.key, ...real.guardado.plantilla } : null }
    : { forma: demo.forma, simple: demo.simple, apariencia: demo.apariencia }
  const [guardando, setGuardando] = useState(false)
  const [formaBorrador, setFormaBorrador] = useState<FormaSitio | null>(null)
  const forma = formaBorrador ?? base.forma
  const formaDirty = formaBorrador !== null && formaBorrador !== base.forma
  const simple = forma === 'simple'
  const [disenoBorrador, setDisenoBorrador] = useState<DisenoSimple | null>(null)
  const diseno = disenoBorrador ?? base.simple
  const disenoDirty = disenoBorrador !== null && disenoBorrador !== base.simple

  const guardado = useMemo<Vestido>(() => {
    const p = plantillaEnUso(rubro, base.apariencia)
    const g = base.apariencia?.rubro === rubro.key && base.apariencia.plantilla === p.id ? base.apariencia : null
    return g ? { plantilla: p.id, color: esHex(g.color) ? g.color : p.c.primary, tipo: g.tipo || p.tipo, radio: g.radio > 0 ? g.radio : p.radio, foto: g.foto } : deFabrica(p)
  }, [rubro, base.apariencia])
  const [vestidoBorrador, setVestidoBorrador] = useState<Vestido | null>(null)
  const vestido = vestidoBorrador ?? guardado
  const vestidoDirty = vestidoBorrador !== null && JSON.stringify(vestidoBorrador) !== JSON.stringify(guardado)
  const vestir = (cambio: Partial<Vestido>) => setVestidoBorrador({ ...vestido, ...cambio })

  const metaSecciones = useMemo(() => seccionesIniciales(rubro), [rubro])
  const b = useBorrador<Ap>(() => {
    const t = temaDe(rubro)
    return {
      estiloBoton: null, hero: null, logo: null, monograma: true,
      secciones: metaSecciones.map(s => ({ id: s.id, on: s.on })),
      nombre: t.nombre, frase: t.tagline, boton: botonesSugeridos(rubro)[0],
    }
  })
  const ap = b.v
  const plantilla = orden.find(p => p.id === vestido.plantilla) ?? orden[0]
  const estiloBoton = ap.estiloBoton ?? plantilla.boton
  const hero = ap.hero ?? plantilla.hero
  const tipo = tipografiaPorId(vestido.tipo)
  const radioPx = vestido.radio
  const color = esHex(vestido.color) ? vestido.color : plantilla.c.primary
  const foto = vestido.foto || plantilla.foto
  const paleta = useMemo(() => paletaCon(plantilla.c, color), [plantilla, color])
  const [previewAbierta, setPreviewAbierta] = useState(false)
  const [fotosSubidas, setFotosSubidas] = useState<string[]>([])
  const riel = useRef<HTMLDivElement>(null)
  // Sección que se está arrastrando (con mouse); en celular se ordena con las flechas.
  const [arrastra, setArrastra] = useState<string | null>(null)
  const soltarEn = (destino: number) => {
    const desde = ap.secciones.findIndex(s => s.id === arrastra)
    setArrastra(null)
    if (desde < 0 || desde === destino) return
    const lista = [...ap.secciones]
    const [movida] = lista.splice(desde, 1)
    lista.splice(destino, 0, movida)
    b.set('secciones', lista)
  }

  // Las letras de las plantillas para las muestras de tipografía y las miniaturas.
  useEffect(() => { cargarFuentesTurnos() }, [])

  const tocada = color.toLowerCase() !== plantilla.c.primary.toLowerCase() || tipo.id !== plantilla.tipo || radioPx !== plantilla.radio || estiloBoton !== plantilla.boton || hero !== plantilla.hero || vestido.foto !== ''
  // Elegir una plantilla trae todo lo suyo: también el botón y la portada.
  const elegir = (p: PlantillaSitio) => { setVestidoBorrador(deFabrica(p)); b.setV(v => ({ ...v, estiloBoton: null, hero: null })) }

  const ajustes = useMemo(() => ({ color, tipo: tipo.id, radio: radioPx, foto: vestido.foto }), [color, tipo.id, radioPx, vestido.foto])
  const pisar = useMemo(() => armarPisar(rubro, plantilla, ajustes), [rubro, plantilla, ajustes])

  // Lo que ve la miniatura de la plantilla en uso: el negocio con todos los ajustes del editor.
  const temaActual = useMemo(() => ({ ...temaConPlantilla(rubro, plantilla, ajustes), hero }), [rubro, plantilla, ajustes, hero])
  const datos = useMemo(() => datosMini(rubro, temaDe(rubro), { nombre: ap.nombre || 'Tu negocio', frase: ap.frase || 'Tu frase principal', boton: ap.boton || 'Reservar', foto, logo: ap.logo }), [rubro, ap.nombre, ap.frase, ap.boton, foto, ap.logo])

  const subdominio = subdominioDe(ap.nombre)
  const seAplica = formaDirty || disenoDirty || vestidoDirty
  const cambiado = b.cambiado || seAplica
  const guardar = () => {
    if (!esHex(vestido.color)) { avisar('Revisá el color de acento', 'Escribilo como #RRGGBB, por ejemplo #C9A36A.'); return }
    if (real) {
      if (guardando) return
      const nuevo: AparienciaGuardada = { plantilla: vestido, simple: diseno }
      setGuardando(true)
      real.escritura.guardar(nuevo).then(
        () => {
          real.alGuardar(nuevo)
          setDisenoBorrador(null); setVestidoBorrador(null)
          avisar('Apariencia guardada', `Tu página ya se ve con ${plantilla.nombre}.`)
          onGuardada?.()
        },
        (e: unknown) => avisar('No se guardó la apariencia', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.'),
      ).finally(() => setGuardando(false))
      return
    }
    b.guardar()
    if (seAplica) guardarDemo({ forma, simple: diseno, apariencia: { rubro: rubro.key, ...vestido } })
    setFormaBorrador(null); setDisenoBorrador(null); setVestidoBorrador(null)
    avisar('Apariencia guardada', seAplica
      ? `Tu ${simple ? 'página' : 'sitio'} ya se ve con ${plantilla.nombre}. El botón, el logo, los textos y las secciones son una demo.`
      : 'Es una demo: el botón, el logo, los textos y las secciones no cambian tu sitio de verdad.')
  }
  const descartar = () => { b.descartar(); setFormaBorrador(null); setDisenoBorrador(null); setVestidoBorrador(null) }
  const fotos = [...new Set([...fotosSubidas, ...(vestido.foto ? [vestido.foto] : []), plantilla.foto, ...fotosPara(temaDe(rubro))])]
  const subirFoto = (archivo: File | undefined) => {
    if (!archivo) return
    // Achicada y como data URL: así entra en el navegador y la ve también el sitio.
    const subida = real
      ? achicarFoto(archivo).then(async dato => real.escritura.subirFoto(await (await fetch(dato)).blob(), archivo.name || 'portada.jpg'))
      : achicarFoto(archivo)
    subida.then(url => { setFotosSubidas(s => [url, ...s]); vestir({ foto: url }) })
      .catch(() => avisar('No pudimos leer esa foto', 'Probá con un JPG o un PNG.'))
  }
  const correr = (d: -1 | 1) => {
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    riel.current?.scrollBy({ left: d * Math.max(280, riel.current.clientWidth * 0.8), behavior: quieto ? 'auto' : 'smooth' })
  }

  const preview = (alto: string, celular?: boolean) => (
    // key = forma: la página simple está pensada para el celular, así que al elegirla la vista previa arranca en celular.
    <VistaPrevia key={forma} rubroKey={rubro.key} probar={plantilla.id} diseno={diseno} pisar={pisar} alto={alto} subdominio={subdominio} forma={forma} dispositivoInicial={celular || simple ? 'celular' : 'escritorio'} />
  )
  const muestraBoton = (estilo: EstiloBoton, texto: string) => (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 38, padding: '0 18px', borderRadius: radioPx, fontFamily: tipo.fb, fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', boxSizing: 'border-box',
      transition: 'border-radius 240ms ease, background 200ms ease, color 200ms ease',
      ...(estilo === 'relleno' ? { background: paleta.primary, color: paleta.onPrimary } : estilo === 'borde' ? { border: `2px solid ${paleta.primary}`, color: paleta.primary } : { background: paleta.primaryBg, color: paleta.primary }),
    }}>{texto}</span>
  )

  return (
    // El editor es la única pantalla ancha de Configuración (editor + vista previa lado a lado): 1760 px, como el editor de Tienda.
    <div className="rv-pagina tuc-pagina--editor">
      {/* Las hojas de la miniatura, la tarjeta de plantilla y la vista previa viven en sus archivos; se montan acá, una vez. */}
      <style>{CSS_MINI + CSS_PLANTILLA + CSS_VISTA_PREVIA + CSS_APARIENCIA}</style>
      <Encabezado
        rotulo="Tu sitio"
        titulo="Apariencia"
        bajada="La identidad de tu sitio de reservas: elegí una plantilla y ajustala a tu marca. Cada cambio se ve al instante en la vista previa."
        acciones={<>
          <Chip tono={cambiado ? 'aviso' : 'ok'}>{cambiado ? 'Cambios sin guardar' : <><Check size={12} strokeWidth={3} aria-hidden />Publicado</>}</Chip>
          <span className="tuc-solo-angosto"><Boton variant="outline" icon={<Eye size={15} aria-hidden />} onClick={() => setPreviewAbierta(true)}>Ver vista previa</Boton></span>
          <span className="tuc-solo-ancho"><Boton variant="primary" disabled={!cambiado} onClick={guardar}>Guardar cambios</Boton></span>
        </>}
      />

      {/* ── Tipo de página (un negocio real, por ahora, tiene la página simple) ── */}
      {!real && <section aria-labelledby="tuc-forma-tit" className="tuc-forma-zona">
        <h2 id="tuc-forma-tit" className="rv-h2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><MonitorSmartphone size={16} aria-hidden style={{ color: 'var(--color-primary)' }} />Tipo de página</h2>
        <p className="tuc-card-bajada">Lo que ven tus {voz.clientes} al entrar a tu link. Las dos llevan tus colores y el botón de reservar, y en las dos se reserva sin registrarse.</p>
        <div role="radiogroup" aria-labelledby="tuc-forma-tit" className="tuc-grid-2 tuc-formas">
          {FORMAS.map(f => {
            const a = forma === f.id
            return (
              <button key={f.id} type="button" role="radio" aria-checked={a} onClick={() => setFormaBorrador(f.id)} className="tuc-opcion tuc-forma">
                <span className="tuc-opcion-tilde" aria-hidden><Check size={12} strokeWidth={3} /></span>
                <span className="tuc-forma-ico" aria-hidden><f.Icon size={19} strokeWidth={1.7} /></span>
                <span style={{ minWidth: 0 }}>
                  <span className="tuc-forma-tit">{f.titulo}</span>
                  <span className="tuc-forma-txt">{f.texto}</span>
                </span>
              </button>
            )
          })}
        </div>
      </section>}

      {/* ── Riel de plantillas ─────────────────────────────────────────────── */}
      <section aria-label="Plantilla" className="tuc-riel-zona">
        <div className="tuc-riel-cab">
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <h2 className="rv-h2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Sparkles size={16} aria-hidden style={{ color: 'var(--color-primary)' }} />Plantilla</h2>
            <p className="tuc-card-bajada">El punto de partida: {orden.length} identidades completas, pensadas para {rubro.label.toLowerCase()}. Elegí una y ajustala abajo.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {tocada && <button type="button" className="tuc-link" onClick={() => elegir(plantilla)}><RotateCcw size={13} aria-hidden />Volver a los valores de {plantilla.nombre}</button>}
            <span className="tuc-riel-flechas">
              <button type="button" className="rv-btn rv-btn--sm rv-btn--icono" aria-label="Plantillas anteriores" onClick={() => correr(-1)}><ChevronLeft size={16} aria-hidden /></button>
              <button type="button" className="rv-btn rv-btn--sm rv-btn--icono" aria-label="Plantillas siguientes" onClick={() => correr(1)}><ChevronRight size={16} aria-hidden /></button>
            </span>
          </div>
        </div>
        <div ref={riel} role="radiogroup" aria-label="Plantilla del sitio" className="tuc-riel">
          {orden.map((p, i) => {
            const activa = p.id === plantilla.id
            return (
              <div key={p.id} className="tuc-riel-item">
                <TarjetaPlantilla p={p} i={i} activa={activa} onClick={() => elegir(p)}
                  tema={activa ? temaActual : temaConPlantilla(rubro, p)} datos={activa ? datos : { ...datos, foto: p.foto }} boton={activa ? estiloBoton : p.boton} />
              </div>
            )
          })}
        </div>
      </section>

      <div className="tuc-ap-split">
        <div className="rv-pila">

          {/* El diseño de la página simple va acá, al lado de la vista previa: se elige viendo cómo queda. */}
          {simple && (
            <SecCard titulo="Diseño de la página simple" Icon={LayoutTemplate} bajada="El mismo contenido, compuesto de cinco formas. Tocá uno y miralo en la vista previa de al lado."
              badge={<Chip tono="primario">{DISENOS.find(d => d.id === diseno)?.titulo}</Chip>}>
              <div role="radiogroup" aria-label="Diseño de la página simple" className="tuc-disenos">
                {DISENOS.map(d => (
                  <button key={d.id} type="button" role="radio" aria-checked={diseno === d.id} onClick={() => setDisenoBorrador(d.id)} className="tuc-opcion tuc-diseno">
                    <span className="tuc-opcion-tilde" aria-hidden><Check size={12} strokeWidth={3} /></span>
                    <BocetoSimple diseno={d.id} c={paleta} radio={radioPx} />
                    <span className="tuc-forma-tit" style={{ marginTop: 10 }}>{d.titulo}</span>
                    <span className="tuc-forma-txt">{d.texto}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="tuc-link tuc-solo-angosto" style={{ marginTop: 10 }} onClick={() => setPreviewAbierta(true)}><Eye size={13} aria-hidden /> Ver cómo queda</button>
            </SecCard>
          )}

          <SecCard titulo="Colores" Icon={Droplets} bajada={`La paleta de ${plantilla.nombre}, con el acento que elijas para botones, links y detalles.`}>
            <div role="radiogroup" aria-label="Paleta de colores" className="tuc-paletas">
              {plantilla.acentos.map((c, i) => {
                const a = c.toLowerCase() === vestido.color.toLowerCase()
                const pl = paletaCon(plantilla.c, c)
                return (
                  <button key={c} type="button" role="radio" aria-checked={a} aria-label={`Paleta con acento ${c}${i === 0 ? ', la de fábrica' : ''}`} title={c} onClick={() => vestir({ color: c })} className="tuc-paleta">
                    <span aria-hidden className="tuc-paleta-muestra" style={{ background: pl.bg, borderColor: pl.border }}>
                      <span style={{ height: 5, width: '58%', borderRadius: 3, background: pl.text }} />
                      <span style={{ height: 4, width: '80%', borderRadius: 3, background: pl.muted, opacity: 0.7 }} />
                      <span style={{ display: 'flex', gap: 5, marginTop: 'auto', alignItems: 'center' }}>
                        <span style={{ height: 14, flex: '0 0 46%', borderRadius: Math.min(radioPx, 7), background: pl.primary }} />
                        <span style={{ height: 14, flex: 1, borderRadius: Math.min(radioPx, 7), background: pl.surfaceAlt }} />
                      </span>
                    </span>
                    <span className="tuc-paleta-pie"><span className="tuc-mono">{c}</span>{a && <Check size={12} strokeWidth={3} aria-hidden />}</span>
                  </button>
                )
              })}
            </div>
            <div className="tuc-color-fila" style={{ display: 'flex', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap', marginTop: 18 }}>
              <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                <Rotulo htmlFor="tuc-hex">Acento personalizado</Rotulo>
                <div className="tuc-field tuc-field--fila tuc-field--mono" style={{ paddingLeft: 7 }}>
                  <input type="color" aria-label="Elegir el color con el selector" value={color} onChange={e => vestir({ color: e.target.value.toUpperCase() })} className="tuc-color-pozo" />
                  <input id="tuc-hex" value={vestido.color} maxLength={7} spellCheck={false} onChange={e => vestir({ color: e.target.value.toUpperCase() })} aria-invalid={!esHex(vestido.color)} aria-describedby={esHex(vestido.color) ? undefined : 'tuc-hex-error'} />
                </div>
              </div>
              <div role="img" aria-label="Muestra del botón con este color" style={{ flex: '1 1 180px', display: 'flex', alignItems: 'center', justifyContent: 'center', height: 66, borderRadius: 12, background: paleta.bg, border: `1px solid ${paleta.border}`, padding: '0 12px', transition: 'background 240ms ease' }}>
                {muestraBoton(estiloBoton, ap.boton || 'Reservar')}
              </div>
            </div>
            {!esHex(vestido.color) && <div id="tuc-hex-error" role="alert" style={{ fontSize: 12, color: 'var(--color-error)', marginTop: 8 }}>Escribilo como #RRGGBB, por ejemplo #C9A36A. Mientras tanto se usa el color de la plantilla.</div>}
          </SecCard>

          <SecCard titulo="Tipografía" Icon={Type} bajada="Un par de letras: una para títulos y otra para textos. Cada muestra está escrita con su propia letra.">
            <div role="radiogroup" aria-label="Tipografía" className="tuc-grid-2">
              {TIPOGRAFIAS.map(t => {
                const a = t.id === tipo.id
                return (
                  <button key={t.id} type="button" role="radio" aria-checked={a} onClick={() => vestir({ tipo: t.id })} className="tuc-opcion" aria-label={`${t.nombre}: ${t.titulo} para títulos y ${t.texto} para textos`}>
                    <span className="tuc-opcion-tilde" aria-hidden><Check size={12} strokeWidth={3} /></span>
                    <span style={{ display: 'block', fontFamily: t.fh, fontSize: 23, fontWeight: t.peso, color: 'var(--color-text)', lineHeight: 1.1, textTransform: t.mayus ? 'uppercase' : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingRight: 24 }}>{ap.nombre || 'Tu negocio'}</span>
                    <span style={{ display: 'block', fontFamily: t.fb, fontSize: 12.5, color: 'var(--color-body)', marginTop: 7, lineHeight: 1.45 }}>Elegí día y horario en segundos, desde el celular.</span>
                    <span style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: a ? 'var(--chip-primary-fg)' : 'var(--color-text)' }}>{t.nombre}</span>
                      <span className="rv-rotulo" style={{ textTransform: 'none', letterSpacing: 0, fontSize: 11, color: 'var(--color-body)' }}>{t.titulo} + {t.texto}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </SecCard>

          <SecCard titulo="Bordes y botones" Icon={Square} bajada="Qué tan redondeados se ven botones, tarjetas y fotos, y cómo se dibuja el botón de reservar.">
            <Rotulo>Bordes</Rotulo>
            <div role="radiogroup" aria-label="Bordes" className="tuc-grid-4">
              {RADIOS.map(r => {
                const a = r.id === radioDeTema(radioPx)
                return (
                  <button key={r.id} type="button" role="radio" aria-checked={a} onClick={() => vestir({ radio: r.px })} className="tuc-opcion tuc-opcion--centro">
                    <span aria-hidden className="tuc-borde-muestra" style={{ borderRadius: Math.min(r.px * 0.9, 20), background: paleta.surface, borderColor: paleta.border }}>
                      <span style={{ height: 22, borderRadius: Math.min(r.px * 0.6, 12), background: paleta.surfaceAlt }} />
                      <span style={{ height: 12, width: '64%', borderRadius: Math.min(r.px, 6), background: paleta.primary }} />
                    </span>
                    <span style={{ fontSize: 12.5, fontWeight: a ? 700 : 500, color: a ? 'var(--chip-primary-fg)' : 'var(--color-body)' }}>{r.label}</span>
                  </button>
                )
              })}
            </div>
            {!real && <>
            <div style={{ height: 18 }} />
            <Rotulo>Estilo del botón</Rotulo>
            <div role="radiogroup" aria-label="Estilo del botón" className="tuc-grid-3">
              {ESTILOS_BOTON.map(e => {
                const a = e.id === estiloBoton
                return (
                  <button key={e.id} type="button" role="radio" aria-checked={a} onClick={() => b.set('estiloBoton', e.id)} className="tuc-opcion tuc-opcion--centro">
                    {/* El ancho va en la clase y no inline: en celular la muestra se angosta para dejarle lugar al texto. */}
                    <span aria-hidden className="tuc-boton-muestra" style={{ background: paleta.bg, border: `1px solid ${paleta.border}` }}>{muestraBoton(e.id, 'Reservar')}</span>
                    <span className="tuc-boton-txt">
                      <span style={{ display: 'block', fontSize: 12.5, fontWeight: a ? 700 : 600, color: a ? 'var(--chip-primary-fg)' : 'var(--color-text)' }}>{e.label}</span>
                      <span style={{ display: 'block', fontSize: 11.5, color: 'var(--color-body)' }}>{e.ayuda}</span>
                    </span>
                  </button>
                )
              })}
            </div>
            </>}
          </SecCard>

          {!real && <SecCard titulo="Logo" Icon={ImageIcon} bajada="Va en el encabezado del sitio y en los mensajes de WhatsApp.">
            <Logo ap={ap} tipoFh={tipo.fh} color={paleta.primary} sobre={paleta.onPrimary} onLogo={v => b.set('logo', v)} onMonograma={v => b.set('monograma', v)} />
          </SecCard>}

          <SecCard titulo="Portada" Icon={LayoutTemplate} bajada="Lo primero que ven al entrar: la foto grande y el botón para reservar.">
            {/* La página simple tiene una sola composición: la foto arriba y todo lo demás debajo. */}
            {!simple && <Rotulo>Diseño de la portada</Rotulo>}
            <div role="radiogroup" aria-label="Diseño de la portada" className="tuc-grid-2" style={{ marginBottom: 18, ...(simple ? { display: 'none' } : null) }}>
              {([['sangre', 'A sangre', 'Foto de fondo, texto encima'], ['partido', 'Partida', 'Texto a un lado, foto al otro']] as const).map(([id, titulo, ayuda]) => {
                const a = hero === id
                return (
                  <button key={id} type="button" role="radio" aria-checked={a} onClick={() => b.set('hero', id)} className="tuc-opcion tuc-opcion--mini">
                    <span className="tuc-opcion-tilde" aria-hidden><Check size={12} strokeWidth={3} /></span>
                    <span className="tuc-opcion-marco"><MiniSitio tema={{ ...temaActual, hero: id }} datos={datos} boton={estiloBoton} /></span>
                    <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: a ? 'var(--chip-primary-fg)' : 'var(--color-text)', marginTop: 10 }}>{titulo}</span>
                    <span style={{ display: 'block', fontSize: 11.5, color: 'var(--color-body)' }}>{ayuda}</span>
                  </button>
                )
              })}
            </div>
            <Rotulo ayuda="Horizontal y de al menos 1600 px de ancho se ve mejor.">Foto de portada</Rotulo>
            <div role="radiogroup" aria-label="Foto de portada" className="tuc-fotos">
              <label className="tuc-subir">
                <Upload size={17} aria-hidden />Subir foto
                <input type="file" accept="image/*" className="rv-sr" onChange={e => { subirFoto(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              {fotos.map((f, i) => {
                const a = f === foto
                return (
                  <button key={f} type="button" role="radio" aria-checked={a} aria-label={`Foto ${i + 1}`} onClick={() => vestir({ foto: f === plantilla.foto ? '' : f })} className="tuc-foto">
                    <img src={f} alt="" loading="lazy" />
                    <span className="tuc-foto-tilde" aria-hidden><Check size={12} strokeWidth={3} /></span>
                  </button>
                )
              })}
            </div>
          </SecCard>

          {simple && (
            <SecCard titulo="Qué muestra tu página" Icon={Smartphone} bajada="La página simple es una sola pantalla: no tiene secciones para prender ni ordenar.">
              <ul className="tuc-simple-lista">
                {EN_SIMPLE.map(x => <li key={x}><Check size={14} strokeWidth={2.6} aria-hidden />{x}</li>)}
              </ul>
            </SecCard>
          )}

          <SecCard titulo="Secciones de la página" Icon={PanelsTopLeft} bajada="Prendé, apagá y ordená lo que se muestra debajo de la portada: arrastrando o con las flechas." style={simple ? { display: 'none' } : undefined}
            badge={<Chip tono="primario"><span className="rv-num">{ap.secciones.filter(s => s.on).length}/{ap.secciones.length}</span> visibles</Chip>}>
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <li style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, background: 'var(--color-surface)', border: '1px dashed var(--color-border-strong)' }}>
                <Lock size={15} aria-hidden style={{ color: 'var(--color-subtle)', flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>Portada</div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>Siempre va primero</div>
                </div>
              </li>
              {ap.secciones.map((s, i) => {
                const m = metaSecciones.find(x => x.id === s.id)
                if (!m) return null
                const mover = (d: -1 | 1) => {
                  const lista = [...ap.secciones]
                  const j = i + d
                  if (j < 0 || j >= lista.length) return
                  ;[lista[i], lista[j]] = [lista[j], lista[i]]
                  b.set('secciones', lista)
                }
                return (
                  <li key={s.id} className="tuc-renglon tuc-seccion" data-on={s.on} data-arrastra={arrastra === s.id || undefined} draggable
                    onDragStart={e => { setArrastra(s.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id) }}
                    onDragOver={e => { if (arrastra) { e.preventDefault(); e.dataTransfer.dropEffect = 'move' } }}
                    onDrop={e => { e.preventDefault(); soltarEn(i) }}
                    onDragEnd={() => setArrastra(null)}>
                    <GripVertical size={16} aria-hidden style={{ color: 'var(--color-subtle)', flexShrink: 0 }} />
                    <span className="tuc-fila-ico" aria-hidden style={s.on ? { background: 'var(--color-primary-bg)', color: 'var(--color-primary)' } : undefined}><m.Icon size={15} strokeWidth={1.7} /></span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>{m.label}</div>
                      <div className="tuc-seccion-ayuda">{m.ayuda}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                      <BotonFlecha label={`Subir ${m.label}`} disabled={i === 0} onClick={() => mover(-1)}><ChevronUp size={15} /></BotonFlecha>
                      <BotonFlecha label={`Bajar ${m.label}`} disabled={i === ap.secciones.length - 1} onClick={() => mover(1)}><ChevronDown size={15} /></BotonFlecha>
                    </div>
                    <Switch on={s.on} label={`Mostrar ${m.label}`} onChange={v => b.set('secciones', ap.secciones.map(x => x.id === s.id ? { ...x, on: v } : x))} />
                  </li>
                )
              })}
            </ol>
          </SecCard>

          {real ? (
            <SecCard titulo="Nombre, descripción y logo" Icon={AlignLeft} bajada="Son los de tu negocio: se cambian en Configuración → Datos del negocio y se ven acá y en tu página.">
              <a className="tuc-link" href="?vista=configuracion&tab=negocio">Ir a Datos del negocio</a>
            </SecCard>
          ) : (
          <SecCard titulo="Textos" Icon={AlignLeft} bajada="Lo que dice la portada. Cortito se lee mejor en el celular.">
            <Campo label="Nombre visible" value={ap.nombre} onChange={v => b.set('nombre', v)} maxLength={40} ayuda="Puede ser distinto de la razón social." />
            <Campo label={simple ? 'Descripción corta' : 'Frase principal'} value={ap.frase} onChange={v => b.set('frase', v)} maxLength={90} area />
            <Campo label="Texto del botón principal" value={ap.boton} onChange={v => b.set('boton', v)} maxLength={24} style={{ marginBottom: 8 }} />
            <div role="group" aria-label="Textos sugeridos para el botón" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {botonesSugeridos(rubro).map(t => (
                <button key={t} type="button" aria-pressed={ap.boton === t} onClick={() => b.set('boton', t)} className="rv-chip rv-chip--borde">{t}</button>
              ))}
            </div>
          </SecCard>
          )}
        </div>

        <aside className="tuc-ap-preview" aria-label="Vista previa">
          {preview('calc(100vh - 170px)')}
          <NotaAproximada />
        </aside>
      </div>

      <BarraGuardar cambiado={cambiado} onDescartar={descartar} onGuardar={guardar} motivo={guardando ? 'Guardando…' : undefined} />

      {previewAbierta && (
        <div role="dialog" aria-modal="true" aria-label="Vista previa del sitio" className="tuc-velo" onClick={() => setPreviewAbierta(false)}
          onKeyDown={e => { if (e.key === 'Escape') setPreviewAbierta(false) }}
          style={{ display: 'flex', flexDirection: 'column', padding: 12, placeItems: 'stretch' }}>
          <div onClick={e => e.stopPropagation()} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 1100, width: '100%', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: '#fff' }}>Vista previa · {plantilla.nombre}</span>
              <button type="button" onClick={() => setPreviewAbierta(false)} aria-label="Cerrar vista previa" autoFocus className="tuc-cerrar-claro"><X size={18} aria-hidden /></button>
            </div>
            {preview('100%', true)}
          </div>
        </div>
      )}
    </div>
  )
}

/** Boceto de un diseño de la página simple, con los colores de la plantilla: se entiende la composición de un vistazo. */
function BocetoSimple({ diseno, c, radio }: { diseno: DisenoSimple; c: Paleta; radio: number }) {
  const r = Math.min(radio, 10)
  const foto = { background: `linear-gradient(135deg, ${c.surfaceAlt}, ${c.border})` }
  const linea = (w: string, color = c.muted, h = 4) => <span style={{ display: 'block', height: h, width: w, borderRadius: 3, background: color }} />
  const boton = (w = '70%') => <span style={{ display: 'block', height: 9, width: w, borderRadius: Math.min(r, 5), background: c.primary }} />
  const logo = <span style={{ display: 'block', width: 14, height: 14, borderRadius: '50%', background: c.primary, flexShrink: 0 }} />
  const texto = (centro?: boolean) => (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: centro ? 'center' : 'flex-start', width: '100%' }}>
      {linea('62%', c.text, 5)}{linea('84%')}{boton()}
    </span>
  )
  const cuerpo = {
    tarjeta: <>
      <span style={{ ...foto, position: 'absolute', inset: '0 0 52% 0' }} />
      <span style={{ position: 'absolute', inset: '34% 10% 8% 10%', borderRadius: r, background: c.surface, border: `1px solid ${c.border}`, padding: 7, display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'center' }}>{logo}{texto(true)}</span>
    </>,
    portada: <>
      <span style={{ ...foto, position: 'absolute', inset: 0 }} />
      <span style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,.72), transparent 70%)' }} />
      <span style={{ position: 'absolute', inset: 'auto 10% 9% 10%', display: 'flex', flexDirection: 'column', gap: 4 }}>{linea('62%', '#fff', 5)}{linea('84%', 'rgba(255,255,255,.7)')}{boton()}</span>
    </>,
    partida: <>
      <span style={{ ...foto, position: 'absolute', inset: '0 0 0 52%' }} />
      <span style={{ position: 'absolute', inset: '0 52% 0 0', padding: '0 7px', display: 'flex', flexDirection: 'column', gap: 5, justifyContent: 'center' }}>{logo}{texto()}</span>
    </>,
    editorial: <>
      <span style={{ position: 'absolute', inset: '9% 10% auto 10%', display: 'flex', flexDirection: 'column', gap: 4 }}>{linea('90%', c.text, 9)}{linea('56%', c.text, 9)}</span>
      <span style={{ ...foto, position: 'absolute', inset: '42% 10% 24% 10%', borderRadius: r }} />
      <span style={{ position: 'absolute', inset: 'auto 10% 8% 10%' }}>{boton('100%')}</span>
    </>,
    enlaces: <span style={{ position: 'absolute', inset: '9% 14%', display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'center' }}>
      <span style={{ ...foto, display: 'block', width: 22, height: 22, borderRadius: '50%', flexShrink: 0 }} />
      {linea('54%', c.text, 5)}
      {boton('100%')}
      {[0, 1, 2].map(i => <span key={i} style={{ display: 'block', height: 9, width: '100%', borderRadius: Math.min(r, 5), background: c.surface, border: `1px solid ${c.border}` }} />)}
    </span>,
  }[diseno]
  return <span aria-hidden className="tuc-boceto" style={{ background: c.bg, borderColor: c.border }}>{cuerpo}</span>
}

function NotaAproximada() {
  return (
    <p style={{ display: 'flex', gap: 7, alignItems: 'flex-start', fontSize: 12, color: 'var(--rv-tinta-fondo, var(--color-muted))', margin: '12px 2px 0', lineHeight: 1.5 }}>
      <Info size={13} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
      <span>La vista previa muestra tu sitio con la plantilla, el acento, la letra, los bordes y la foto que elegiste: es lo que se guarda. El diseño de la portada, el estilo del botón, los textos, el logo y el orden de las secciones se ven en las miniaturas.</span>
    </p>
  )
}

function BotonFlecha({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="tuc-icono">{children}</button>
}

function Logo({ ap, tipoFh, color, sobre, onLogo, onMonograma }: { ap: Ap; tipoFh: string; color: string; sobre: string; onLogo: (v: string | null) => void; onMonograma: (v: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="tuc-logo" style={{ display: 'flex', gap: 14, alignItems: 'stretch', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        {ap.logo ? (
          <div className="tuc-renglon" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12 }}>
            <img src={ap.logo} alt="Tu logo" style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: 10, background: 'var(--color-surface)' }} />
            <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--color-body)' }}>Logo cargado</div>
            <button type="button" onClick={() => input.current?.click()} className="tuc-link">Cambiar</button>
            <button type="button" aria-label="Quitar logo" title="Quitar logo" onClick={() => onLogo(null)} className="tuc-icono tuc-icono--peligro"><Trash2 size={15} aria-hidden /></button>
          </div>
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="tuc-subir" style={{ width: '100%', minHeight: 108, aspectRatio: 'auto' }}>
            <Upload size={18} aria-hidden />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Subí tu logo</span>
            <span style={{ fontSize: 11.5, fontWeight: 400 }}>PNG o SVG con fondo transparente, hasta 2 MB</span>
          </button>
        )}
        <input ref={input} type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" className="rv-sr" aria-label="Archivo del logo" tabIndex={-1}
          onChange={e => { const f = e.target.files?.[0]; if (f) onLogo(URL.createObjectURL(f)) }} />
      </div>
      <div className="tuc-renglon" style={{ flex: '1 1 200px', minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, padding: 14 }}>
        <span aria-hidden style={{ width: 50, height: 50, borderRadius: '50%', background: color, color: sobre, display: 'grid', placeItems: 'center', fontFamily: tipoFh, fontSize: 19, fontWeight: 700, flexShrink: 0, opacity: ap.monograma || ap.logo ? 1 : 0.4, transition: 'opacity 200ms ease, background 240ms ease' }}>{iniciales(ap.nombre)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Monograma</div>
          <div style={{ fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.4 }}>{ap.logo ? 'Se usa como ícono de la pestaña' : 'Mientras no tengas logo, tus iniciales'}</div>
        </div>
        <Switch on={ap.monograma} onChange={onMonograma} label="Usar monograma" />
      </div>
    </div>
  )
}

// Estilos propios de esta pantalla: la pantalla los monta junto con los de la
// miniatura, la tarjeta de plantilla y la vista previa (ver arriba).
export const CSS_APARIENCIA = `
  .tuc-pagina--editor { --rv-ancho: 1760px; }
  .tuc-forma-zona { margin: 0 0 26px; min-width: 0; }
  /* El subtítulo de cada zona queda suelto sobre el fondo de la página (en claro, donde baja la
     curva del horizonte del panel): tinta de fondo del kit. */
  .tuc-forma-zona > .tuc-card-bajada, .tuc-riel-cab .tuc-card-bajada { color: var(--rv-tinta-fondo, var(--color-muted)); }
  .tuc-formas { margin-top: 12px; max-width: 900px; }
  .tuc-forma { display: flex; align-items: flex-start; gap: 12px; text-align: left; padding: 14px 46px 14px 14px; }
  .tuc-forma-ico { width: 40px; height: 40px; border-radius: 11px; flex-shrink: 0; display: grid; place-items: center; color: var(--color-primary); background: var(--color-primary-bg); }
  .tuc-forma-tit { display: block; font-size: 14px; font-weight: 600; color: var(--color-text); transition: color 160ms ease; }
  .tuc-forma[aria-checked='true'] .tuc-forma-tit { color: var(--chip-primary-fg); }
  .tuc-forma-txt { display: block; margin-top: 3px; font-size: 12.5px; line-height: 1.5; color: var(--color-muted); }
  .tuc-forma[aria-checked='true'] .tuc-forma-txt { color: var(--color-body); }
  .tuc-disenos { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 10px; }
  .tuc-diseno { display: flex; flex-direction: column; text-align: left; padding: 10px 10px 12px; }
  .tuc-diseno .tuc-opcion-tilde { z-index: 2; top: 16px; right: 16px; }
  .tuc-boceto { position: relative; display: block; width: 100%; aspect-ratio: 9 / 13; border-radius: 10px; border: 1px solid; overflow: hidden; }
  .tuc-simple-lista { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; font-size: 13px; color: var(--color-body); }
  .tuc-simple-lista li { display: flex; align-items: flex-start; gap: 8px; line-height: 1.45; }
  .tuc-simple-lista svg { flex-shrink: 0; margin-top: 3px; color: var(--color-success); }
  .tuc-riel-zona { margin: 0 0 26px; min-width: 0; }
  .tuc-riel-cab { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
  .tuc-riel-flechas { display: inline-flex; gap: 6px; }
  /* El riel scrollea de costado adentro suyo: la página nunca. El padding de arriba deja lugar a la tarjeta que se eleva. */
  .tuc-riel { display: flex; gap: 16px; overflow-x: auto; overflow-y: hidden; padding: 8px 4px 20px; margin: 0 -4px; scroll-snap-type: x proximity; scroll-padding: 0 4px; scrollbar-width: thin;
    scrollbar-color: var(--color-border-strong) transparent; -webkit-overflow-scrolling: touch; }
  .tuc-riel-item { flex: 0 0 min(312px, 80%); scroll-snap-align: start; display: flex; min-width: 0; }
  .tuc-riel-item > .tuc-plantilla { width: 100%; }

  .tuc-ap-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 28px; align-items: start; }
  .tuc-ap-preview { position: sticky; top: 16px; min-width: 0; }
  .tuc-solo-angosto { display: none; }
  .tuc-solo-ancho { display: inline-flex; }
  .tuc-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .tuc-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .tuc-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .tuc-opcion--centro { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding: 12px 10px; }
  .tuc-boton-muestra { display: grid; place-items: center; width: 100%; min-height: 62px; border-radius: 10px; padding: 0 8px; box-sizing: border-box; }
  .tuc-boton-txt { min-width: 0; }
  .tuc-opcion--mini { padding: 8px 8px 12px; }
  .tuc-opcion-marco { display: block; border-radius: 9px; overflow: hidden; border: 1px solid var(--color-border); }
  .tuc-opcion--mini .tuc-opcion-tilde { z-index: 3; top: 14px; right: 14px; }
  .tuc-borde-muestra { width: 100%; max-width: 92px; box-sizing: border-box; padding: 8px; border: 1px solid; display: flex; flex-direction: column; gap: 7px; transition: border-radius 240ms ease; }

  .tuc-paletas { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }
  .tuc-paleta { padding: 6px 6px 8px; border-radius: 12px; border: 1px solid var(--color-border); background: var(--color-bg); cursor: pointer; font-family: inherit; color: var(--color-muted); min-width: 0; transition: border-color 160ms ease; }
  .tuc-paleta-muestra { display: flex; flex-direction: column; gap: 5px; height: 66px; box-sizing: border-box; padding: 9px; border-radius: 9px; border: 1px solid; }
  .tuc-paleta-pie { display: flex; align-items: center; justify-content: center; gap: 5px; margin-top: 7px; font-size: 11px; font-weight: 500; }
  .tuc-paleta[aria-checked='true'] { border-color: var(--color-primary); color: var(--chip-primary-fg); box-shadow: 0 0 0 1px var(--color-primary); }
  .tuc-paleta:focus-visible, .tuc-foto:focus-visible, .tuc-subir:focus-visible, .tuc-subir:focus-within, .tuc-cerrar-claro:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tuc-color-pozo { width: 30px; height: 30px; flex: none !important; border: none; padding: 0; background: transparent; cursor: pointer; border-radius: 8px; }

  .tuc-fotos { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
  .tuc-subir { aspect-ratio: 4 / 3; border-radius: 12px; border: 1px dashed var(--color-border-strong); background: var(--color-surface); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px;
    cursor: pointer; color: var(--color-muted); font-family: inherit; font-size: 11.5px; font-weight: 600; text-align: center; padding: 8px; box-sizing: border-box; transition: border-color 160ms ease, color 160ms ease, background 160ms ease; }
  .tuc-subir > svg { color: var(--color-primary); }
  .tuc-foto { position: relative; aspect-ratio: 4 / 3; border-radius: 12px; overflow: hidden; padding: 0; border: none; cursor: pointer; background: var(--color-surface-alt); transition: box-shadow 200ms ease; }
  .tuc-foto > img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .tuc-foto[aria-checked='true'] { box-shadow: 0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-primary); }
  .tuc-foto-tilde { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%; background: var(--color-primary); color: var(--color-on-primary); display: grid; place-items: center; opacity: 0; transition: opacity 180ms ease; }
  .tuc-foto[aria-checked='true'] .tuc-foto-tilde { opacity: 1; }

  .tuc-seccion { display: flex; align-items: center; gap: 10px; padding: 8px 10px 8px 8px; }
  .tuc-seccion > *, .tuc-seccion { transition: opacity 200ms ease, border-color 160ms ease, box-shadow 200ms ease; }
  .tuc-seccion[data-on='false'] > div:nth-of-type(1), .tuc-seccion[data-on='false'] > .tuc-fila-ico { opacity: 0.55; }
  .tuc-seccion[draggable='true'] { cursor: grab; }
  .tuc-seccion[data-arrastra='true'] { opacity: 0.5; border-style: dashed; border-color: var(--color-primary); }
  .tuc-seccion-ayuda { font-size: 12px; color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tuc-cerrar-claro { width: 44px; height: 44px; border-radius: 12px; background: rgba(255,255,255,0.14); border: none; color: #fff; cursor: pointer; display: grid; place-items: center; transition: background 150ms ease; }

  @media (hover: hover) {
    .tuc-paleta:not([aria-checked='true']):hover { border-color: var(--color-border-strong); }
    .tuc-subir:hover { border-color: var(--color-primary); color: var(--color-text); background: var(--color-primary-bg); }
    .tuc-cerrar-claro:hover { background: rgba(255,255,255,0.26); }
  }
  @media (max-width: 1100px) {
    .tuc-ap-split { grid-template-columns: minmax(0, 1fr); }
    .tuc-ap-preview { display: none; }
    .tuc-solo-angosto { display: inline-flex; }
  }
  @media (max-width: 768px) {
    .tuc-solo-ancho { display: none; }
    .tuc-riel-flechas { display: none; }
    .tuc-disenos { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tuc-seccion-ayuda { display: none; }
    .tuc-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 560px) {
    .tuc-simple-lista { grid-template-columns: minmax(0, 1fr); }
    .tuc-grid-2 { grid-template-columns: minmax(0, 1fr); }
    .tuc-grid-3 { grid-template-columns: minmax(0, 1fr); }
    .tuc-grid-3 > .tuc-opcion--centro { flex-direction: row; text-align: left; }
    .tuc-grid-3 > .tuc-opcion--centro > .tuc-boton-muestra { width: 132px; flex-shrink: 0; }
    .tuc-grid-3 > .tuc-opcion--centro > .tuc-boton-txt { flex: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .tuc-paleta, .tuc-foto-tilde, .tuc-borde-muestra { transition: none !important; }
    .tuc-riel { scroll-behavior: auto; }
  }
`
