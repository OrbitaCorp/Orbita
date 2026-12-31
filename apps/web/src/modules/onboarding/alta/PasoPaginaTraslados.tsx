// "Tu página" en Traslados: uno de los diez diseños (los mismos de Mi Página, en el panel) y, si quiere, su propia foto
// de portada. Al costado, un celular la muestra con lo que ya cargó: nombre, destinos y vehículos.
//
// La vista previa es una ilustración (aria-hidden + inert), como la de los otros módulos (PasoPaginaReservas.tsx), pero
// respeta las formas y el orden de cada diseño: lo que se elige acá es lo que después sale publicado.
// Trae los diseños de modules/turismo: el alta lo baja recién al llegar a este paso (next/dynamic en Alta.tsx).
import { useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react'
import { Check, MessageCircle, Phone, Upload } from 'lucide-react'
import { achicarFoto } from '@/lib/achicarImagen'
import { PLANTILLAS_TURISMO, fondoFuerte, formatearPesosTurismo, obtenerPlantillaTurismo, type BloqueTurismo } from '@/modules/turismo/tipos'
import { CSS_MINIATURA, MiniaturaDiseno } from '@/modules/turismo/MiniaturaDiseno'
import { FUENTE_TITULOS } from '@/modules/turismo/storefront/piezas'
import { MensajeError, type PropsPaso } from './campos'
import { CSS_TRASLADOS } from './estiloTraslados'
import { iniciales, type DatosAlta } from './modelo'

export function PasoPaginaTraslados({ d, poner }: Pick<PropsPaso, 'd' | 'poner'>) {
  const elegida = obtenerPlantillaTurismo(d.plantilla)
  const archivo = useRef<HTMLInputElement>(null)
  const [cargando, setCargando] = useState(false)
  const [fallo, setFallo] = useState(false)

  const elegirFoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setCargando(true)
    setFallo(false)
    try { poner('fotoPortada', await achicarFoto(f)) } catch { setFallo(true) } finally { setCargando(false) }
  }

  return (
    <div className="tuob-ancho">
      <style>{CSS_MINIATURA + CSS_TRASLADOS}</style>
      <div className="tuob-pagina">
        <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
          <div className="tuob-form">
            <fieldset className="tuob-campo">
              <legend className="tuob-leyenda">Diseño</legend>
              <div className="tuob-disenos">
                {PLANTILLAS_TURISMO.map(p => {
                  const sel = p.id === elegida.id
                  return (
                    <label key={p.id} className="tuob-diseno">
                      <span className="tuob-portada" data-elegido={sel}>
                        <input type="radio" name="tuob-diseno" value={p.id} checked={sel} onChange={() => poner('plantilla', p.id)} aria-label={p.nombre} />
                        <MiniaturaDiseno p={p} />
                        <i className="tuob-marca-opcion" aria-hidden><Check size={12} strokeWidth={3.2} /></i>
                      </span>
                      <span className="tuob-diseno-nombre">{p.nombre}</span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </div>

          <div className="tuob-form">
            <div className="tuob-campo">
              <span className="tuob-leyenda">Foto de portada <small>opcional</small></span>
              <p className="tuob-ayuda">{d.fotoPortada ? 'Tu foto va arriba de todo, en cualquier diseño.' : 'Cada diseño ya trae la suya. Si tenés una buena foto tuya o de tu auto, usala.'}</p>
              <input ref={archivo} type="file" accept="image/*" onChange={elegirFoto} hidden tabIndex={-1} aria-hidden />
              <div className="tuob-logo-botones">
                <button type="button" className="tuo-btn tuo-btn--sm" onClick={() => archivo.current?.click()} disabled={cargando}>
                  <Upload size={14} aria-hidden /> {cargando ? 'Preparando…' : d.fotoPortada ? 'Cambiar la foto' : 'Subir una foto mía'}
                </button>
                {d.fotoPortada && <button type="button" className="tuo-btn tuo-btn--sm tuo-btn--fantasma" onClick={() => poner('fotoPortada', '')}>Usar la del diseño</button>}
              </div>
              {fallo && <MensajeError id="tuob-portada-error">No pudimos leer esa foto. Probá con un JPG o un PNG.</MensajeError>}
            </div>
          </div>
        </div>

        <aside id="tuob-previa" className="tuob-pagina-vista" aria-label="Vista previa de tu página">
          <div className="tuo-eyebrow">Así la ven tus pasajeros</div>
          <Vista d={d} />
          <p className="tuob-ayuda" style={{ textAlign: 'center', maxWidth: 280 }}>Los botones para llamarte y escribirte acompañan toda la página.</p>
        </aside>
      </div>
    </div>
  )
}

function Vista({ d }: { d: DatosAlta }) {
  const tema = obtenerPlantillaTurismo(d.plantilla)
  const { diseno } = tema
  const nombre = d.negocio.trim() || 'Tu negocio'
  const portada = d.fotoPortada || tema.heroDefaultImg
  const destinos = d.destinos.filter(x => x.nombre.trim())
  const flota = d.flota.filter(v => v.nombre.trim())
  const redonda = destinos.find(x => x.foto)?.foto || tema.sobreDefaultImg
  const estilo = {
    '--ms-bg': tema.bg, '--ms-surface': tema.surface, '--ms-alt': tema.surfaceSoft, '--ms-border': tema.border,
    '--ms-text': tema.text, '--ms-body': tema.muted, '--ms-muted': tema.muted, '--ms-primary': tema.primary, '--ms-on': tema.onPrimary,
    '--ms-fh': tema.fontHeading, '--ms-fb': tema.fontBody, '--ms-peso': '700', '--ms-rbtn': `${Math.min(diseno.radioBoton, 99)}px`, '--ms-r': `${Math.round(tema.radius / 2)}px`,
    '--tr-fuerte': fondoFuerte(tema), '--tr-accent': tema.accent, '--tr-velo': tema.heroOverlay,
  } as CSSProperties
  const conFormulario = diseno.portada === 'formulario' || diseno.portada === 'marco'
  const formulario = <div className="tuob-tr-form"><i /><i /><span className="tuob-tr-por-bot">Pedir precio</span></div>

  const secciones: Partial<Record<BloqueTurismo, ReactNode>> = {
    cotizador: <div className="tuob-ms-sec">{formulario}</div>,
    destinos: destinos.length > 0 && (
      <div className="tuob-ms-sec">
        <strong className="tuob-tr-tit">A dónde te llevamos</strong>
        <div className="tuob-tr-des" data-forma={diseno.destinos}>
          {destinos.slice(0, 5).map(x => <Pieza key={x.id} foto={x.foto} titulo={x.nombre} dato={x.precio ? `Desde ${formatearPesosTurismo(x.precio)}` : 'A consultar'} />)}
        </div>
      </div>
    ),
    vehiculos: flota.length > 0 && (
      <div className="tuob-ms-sec tuob-tr-veh" data-forma={diseno.vehiculos}>
        <strong className="tuob-tr-tit">En qué viajás</strong>
        <div className="tuob-tr-des">
          {flota.map(v => (
            <Pieza key={v.id} foto={v.foto} titulo={v.nombre}
              dato={[v.pasajeros > 0 && `${v.pasajeros} pasajeros`, v.valijas > 0 && `${v.valijas} valijas`, v.aire && 'aire'].filter(Boolean).join(' · ')} />
          ))}
        </div>
      </div>
    ),
    nosotros: d.descripcion.trim() && (
      <div className="tuob-ms-sec tuob-tr-nos" data-forma={diseno.nosotros}>
        {/* eslint-disable-next-line @next/next/no-img-element -- fotos de /public */}
        <img src={tema.sobreDefaultImg} alt="" />
        <strong className="tuob-tr-tit">Sobre nosotros</strong>
        <p>{d.descripcion.trim()}</p>
      </div>
    ),
  }

  return (
    <div className="tuob-tel" aria-hidden inert>
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${FUENTE_TITULOS[tema.id] ?? 'Playfair+Display:wght@700;800&family=Plus+Jakarta+Sans:wght@700;800'}&display=swap`} />
      <span className="tuob-tel-isla" />
      {/* key: al elegir otro diseño la pantalla entra de nuevo. */}
      <div key={tema.id} className="tuob-tel-pantalla tuob-ms tuob-tr" data-forma="web" data-cabecera={diseno.cabecera} style={estilo}>
        <div className="tuob-ms-rollo">
          <div className="tuob-ms-cab">
            <span className="tuob-ms-avatar tuob-ms-avatar--chico" style={diseno.cabecera === 'fuerte' ? { background: '#fff', color: fondoFuerte(tema) } : undefined}>
              {d.logo
                // eslint-disable-next-line @next/next/no-img-element -- data URL del logo recién subido
                ? <img src={d.logo} alt="" />
                : iniciales(nombre)}
            </span>
            <b>{nombre}</b>
          </div>
          <div className="tuob-tr-por" data-forma={diseno.portada}>
            {/* eslint-disable-next-line @next/next/no-img-element -- foto de /public o data URL propia */}
            <img src={portada} alt="" />
            {/* eslint-disable-next-line @next/next/no-img-element -- foto de /public o data URL propia */}
            {diseno.portada === 'collage' && <img src={redonda} alt="" className="tuob-tr-redonda" />}
            <div className="tuob-tr-por-txt">
              <strong className="tuob-ms-h">Viajá con {nombre}</strong>
              {diseno.portada === 'boleto' && <span className="tuob-tr-corte" />}
              {!conFormulario && diseno.portada !== 'afiche' && <span className="tuob-tr-por-bot">Consultar</span>}
            </div>
            {diseno.portada === 'afiche' && <div className="tuob-tr-franja"><span className="tuob-tr-por-bot">Consultar</span></div>}
            {conFormulario && formulario}
          </div>
          {diseno.orden.map(b => secciones[b] ? <div key={b}>{secciones[b]}</div> : null)}
          <div className="tuob-ms-sello">Hecho con Órbita</div>
        </div>
        <div className="tuob-ms-cta tuob-ms-cta--doble">
          <span className="tuob-ms-btn"><Phone size={12} /> Llamar</span>
          <span className="tuob-ms-btn" data-wa><MessageCircle size={12} /> WhatsApp</span>
        </div>
      </div>
    </div>
  )
}

function Pieza({ foto, titulo, dato }: { foto: string; titulo: string; dato: string }) {
  return (
    <div className="tuob-tr-x">
      {foto
        // eslint-disable-next-line @next/next/no-img-element -- foto del catálogo o data URL recién achicada
        ? <img src={foto} alt="" />
        : <i className="tuob-tr-sinfoto" />}
      <span><b>{titulo}</b><small>{dato}</small></span>
    </div>
  )
}
