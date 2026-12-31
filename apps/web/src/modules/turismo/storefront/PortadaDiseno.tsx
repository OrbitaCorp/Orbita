// La portada de Traslados. Cada plantilla usa una de estas diez formas; todas muestran la etiqueta, el título, la bajada,
// el botón y la foto que carga el dueño en Mi Página.
import type { CSSProperties, ReactNode } from 'react'
import { ArrowRight, MapPin } from 'lucide-react'
import { fondoFuerte, type ConfigTurismo, type PlantillaTurismoDef } from '../tipos'
import { useTraductor } from './IdiomaDelSitio'
import { IconoWhatsapp } from './piezas'

interface Props {
  tema: PlantillaTurismoDef
  cfg: ConfigTurismo
  foto: string
  /** Para la portada con varias fotos: las de sus destinos o, si no tiene, la de «Sobre nosotros». */
  otrasFotos: string[]
  ciudad: string
  urlWhatsapp: string | null
  esPreview: boolean
  /** El cotizador, para la portada que lo lleva adentro. */
  formulario: ReactNode
}

export function PortadaDiseno({ tema, cfg, foto, otrasFotos, ciudad, urlWhatsapp, esPreview, formulario }: Props) {
  const { t } = useTraductor()
  const forma = tema.diseno.portada
  const radio = tema.diseno.radioBoton
  const conVelo: CSSProperties = { background: `${tema.heroOverlay}, url(${foto}) center / cover no-repeat`, color: '#FFFFFF' }

  const etiqueta = (color: string) => <p className="tur-por-etiqueta" style={{ color }}>{cfg.heroEtiqueta}</p>
  const titulo = (color?: string, clase = '') => (
    <h1 className={`tur-por-titulo ${clase}`} style={{ fontFamily: tema.fontHeading, color }}>{cfg.heroTitulo}</h1>
  )
  const bajada = (color: string) => <p className="tur-por-bajada" style={{ color }}>{cfg.heroSubtitulo}</p>
  // `sobre`: el botón va sobre un fondo oscuro (una foto con velo o una franja) o sobre el fondo de la página.
  const botones = (sobre: 'oscuro' | 'claro') => {
    const claro = sobre === 'claro'
    const lleno = tema.oscuro
      ? { background: tema.accent, color: tema.onAccent }
      : claro ? { background: tema.primary, color: tema.onPrimary } : { background: '#FFFFFF', color: fondoFuerte(tema) }
    return (
      <div className="tur-por-botones">
        {urlWhatsapp && (
          <a href={esPreview ? undefined : urlWhatsapp} target="_blank" rel="noopener noreferrer" className="tur-btn-primary" style={{ ...lleno, borderRadius: radio }}>
            <IconoWhatsapp size={18} /> <span>{cfg.heroCta}</span>
          </a>
        )}
        <a href="#destinos" className="tur-btn-outline" style={{ border: `1px solid ${claro ? tema.border : 'rgba(255,255,255,0.45)'}`, color: claro ? tema.text : '#FFFFFF', borderRadius: radio }}>
          {t('Explorar destinos')} <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>
    )
  }

  if (forma === 'formulario') {
    return (
      <section id="inicio" style={{ ...conVelo, padding: '64px 0 72px' }}>
        <div className={formulario ? 'tur-container tur-por-formulario' : 'tur-container'}>
          <div>
            {etiqueta('rgba(255,255,255,0.9)')}
            {titulo()}
            {bajada('rgba(255,255,255,0.88)')}
            {/* Con el formulario al lado, el WhatsApp ya está ahí. */}
            {formulario ? (
              <div className="tur-por-botones">
                <a href="#destinos" className="tur-btn-outline" style={{ border: '1px solid rgba(255,255,255,0.45)', color: '#FFFFFF', borderRadius: radio }}>
                  {t('Ver destinos')} <ArrowRight size={16} aria-hidden="true" />
                </a>
                {ciudad && <span className="tur-por-ciudad"><MapPin size={15} aria-hidden="true" /> {ciudad}</span>}
              </div>
            ) : botones('oscuro')}
          </div>
          {formulario}
        </div>
      </section>
    )
  }

  if (forma === 'marco') {
    return (
      <section id="inicio" style={{ background: tema.bg, padding: 'clamp(32px, 5vw, 60px) 0' }}>
        <div className="tur-container">
          {etiqueta(tema.accent)}
          {titulo(tema.text, tamanoGigante(cfg.heroTitulo))}
          <div className="tur-por-marco-pie">{bajada(tema.muted)}{botones('claro')}</div>
          <div className={formulario ? 'tur-por-marco' : undefined}>
            <img src={foto} alt="" style={{ borderRadius: tema.radius }} />
            {formulario}
          </div>
        </div>
      </section>
    )
  }

  if (forma === 'dosColumnas') {
    return (
      <section id="inicio" style={{ background: tema.bg, padding: 'clamp(28px, 5vw, 64px) 0' }}>
        <div className="tur-container tur-por-dos">
          <div>
            {etiqueta(tema.accent)}
            {titulo(tema.text)}
            {bajada(tema.muted)}
            {botones('claro')}
          </div>
          <img src={foto} alt="" className="tur-por-dos-foto" style={{ borderRadius: tema.radius + 8 }} />
        </div>
      </section>
    )
  }

  if (forma === 'panel') {
    return (
      <section id="inicio" className="tur-por-panel" style={{ background: tema.bg }}>
        <div className="tur-por-panel-texto">
          {etiqueta(tema.accent)}
          {titulo(tema.text)}
          {bajada(tema.muted)}
          {botones('claro')}
        </div>
        <img src={foto} alt="" />
      </section>
    )
  }

  if (forma === 'afiche') {
    return (
      <section id="inicio">
        <div className="tur-por-afiche" style={{ backgroundImage: `linear-gradient(180deg, rgba(8,10,6,0.10) 0%, rgba(8,10,6,0.30) 45%, rgba(8,10,6,0.88) 100%), url(${foto})` }}>
          <div className="tur-container">
            {etiqueta('#FFFFFF')}
            {titulo('#FFFFFF', tamanoGigante(cfg.heroTitulo))}
          </div>
        </div>
        <div style={{ background: tema.accent, color: tema.onAccent }}>
          <div className="tur-container tur-por-afiche-pie">
            {bajada('inherit')}
            {botones('oscuro')}
          </div>
        </div>
      </section>
    )
  }

  if (forma === 'lamina') {
    return (
      <section id="inicio" style={{ background: tema.bg }}>
        <img src={foto} alt="" className="tur-por-lamina-foto" />
        <div className="tur-container">
          <div className="tur-por-lamina" style={{ background: tema.surface, border: `1px solid ${tema.border}`, borderRadius: tema.radius }}>
            {etiqueta(tema.accent)}
            {titulo(tema.text)}
            {bajada(tema.muted)}
            {botones('claro')}
          </div>
        </div>
      </section>
    )
  }

  if (forma === 'collage') {
    const fondo = fondoFuerte(tema)
    return (
      <section id="inicio" style={{ background: fondo, color: '#FFFFFF', padding: 'clamp(32px, 5vw, 64px) 0', overflow: 'hidden' }}>
        <div className="tur-container tur-por-dos">
          <div>
            {etiqueta('rgba(255,255,255,0.9)')}
            {titulo()}
            {bajada('rgba(255,255,255,0.9)')}
            {botones('oscuro')}
          </div>
          <div className="tur-por-collage" data-fotos={Math.min(otrasFotos.length, 2)}>
            <img src={foto} alt="" />
            {otrasFotos.slice(0, 2).map((f) => <img key={f} src={f} alt="" style={{ borderColor: fondo }} />)}
          </div>
        </div>
      </section>
    )
  }

  if (forma === 'boleto') {
    return (
      <section id="inicio" className="tur-por-boleto" style={{ backgroundImage: `url(${foto})` }}>
        <div className="tur-container">
          <div className="tur-boleto">
            <div className="tur-boleto-arriba" style={{ background: tema.surface }}>
              {etiqueta(tema.accent)}
              {titulo(tema.text)}
              {bajada(tema.muted)}
            </div>
            <div className="tur-boleto-abajo" style={{ background: tema.surface }}>
              <div style={{ borderTop: `2px dashed ${tema.border}`, paddingTop: 20 }}>
                {ciudad && <p className="tur-por-ciudad" style={{ margin: '0 0 16px', color: tema.text }}><MapPin size={15} aria-hidden="true" /> {ciudad}</p>}
                {botones('claro')}
              </div>
            </div>
          </div>
        </div>
      </section>
    )
  }

  const centrada = forma === 'centrada'
  return (
    <section id="inicio" style={{ ...conVelo, padding: centrada ? '110px 0 120px' : '84px 0 96px' }}>
      <div className="tur-container">
        <div className={centrada ? 'tur-por-centrada' : undefined} style={{ maxWidth: centrada ? 760 : 680 }}>
          {etiqueta('rgba(255,255,255,0.92)')}
          {titulo()}
          {bajada('rgba(255,255,255,0.9)')}
          {botones('oscuro')}
        </div>
      </div>
    </section>
  )
}

/** En las portadas de título gigante, uno largo baja de tamaño para no comerse la pantalla. */
function tamanoGigante(titulo: string): string {
  return titulo.length <= 26 ? 'tur-por-titulo--xl' : titulo.length <= 46 ? 'tur-por-titulo--l' : 'tur-por-titulo--m'
}

export const CSS_PORTADA = `
  .tur-por-etiqueta { margin: 0 0 14px; font-size: 14px; font-weight: 700; letter-spacing: 0.01em; }
  .tur-por-titulo { margin: 0; font-size: clamp(32px, 4.8vw, 56px); line-height: 1.08; font-weight: 800; letter-spacing: -0.02em; text-wrap: balance; overflow-wrap: break-word; }
  .tur-por-bajada { margin: 18px 0 28px; max-width: 600px; font-size: clamp(16px, 1.6vw, 18px); line-height: 1.6; }
  .tur-por-botones { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .tur-por-ciudad { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; }
  .tur-por-centrada { margin: 0 auto; text-align: center; }
  .tur-por-centrada .tur-por-bajada { margin-left: auto; margin-right: auto; }
  .tur-por-centrada .tur-por-botones { justify-content: center; }
  .tur-por-formulario { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 36px; align-items: center; }
  .tur-por-dos { display: grid; grid-template-columns: 1fr 1fr; gap: clamp(28px, 5vw, 64px); align-items: center; }
  .tur-por-dos-foto { display: block; width: 100%; height: clamp(380px, 44vw, 540px); object-fit: cover; }
  .tur-por-panel { display: grid; grid-template-columns: 46% 54%; min-height: min(660px, 82vh); }
  .tur-por-panel > img { display: block; width: 100%; height: 100%; min-height: 100%; object-fit: cover; }
  .tur-por-panel-texto { display: flex; flex-direction: column; justify-content: center; padding: 64px 48px 64px max(20px, calc(50vw - 570px)); }
  .tur-por-afiche { display: flex; align-items: flex-end; min-height: min(680px, 80vh); padding: 120px 0 28px; background-size: cover; background-position: center; }
  .tur-por-afiche > .tur-container { width: 100%; }
  .tur-por-titulo:is(.tur-por-titulo--xl, .tur-por-titulo--l, .tur-por-titulo--m) { text-transform: uppercase; line-height: 0.96; letter-spacing: -0.03em; }
  .tur-por-titulo--xl { font-size: clamp(46px, 9.4vw, 116px); }
  .tur-por-titulo--l { font-size: clamp(40px, 7vw, 84px); }
  .tur-por-titulo--m { font-size: clamp(34px, 5.4vw, 64px); }
  .tur-por-afiche-pie { display: flex; align-items: center; justify-content: space-between; gap: 20px 40px; padding-top: 22px; padding-bottom: 22px; }
  .tur-por-afiche-pie .tur-por-bajada { margin: 0; font-weight: 600; }
  .tur-por-afiche-pie .tur-por-botones { flex-shrink: 0; }
  .tur-por-marco-pie { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px 40px; margin: 20px 0 28px; }
  .tur-por-marco-pie .tur-por-bajada { margin: 0; }
  .tur-por-marco { display: grid; grid-template-columns: 1.7fr 1fr; gap: 20px; align-items: stretch; }
  .tur-por-marco-pie + div > img { display: block; width: 100%; height: 100%; min-height: 240px; max-height: 620px; object-fit: cover; }
  .tur-por-lamina-foto { display: block; width: 100%; height: clamp(250px, 42vw, 520px); object-fit: cover; }
  .tur-por-lamina { position: relative; max-width: 860px; margin: clamp(-120px, -9vw, -48px) auto 0; padding: clamp(26px, 4.4vw, 52px) clamp(20px, 5vw, 64px); text-align: center; }
  .tur-por-lamina .tur-por-bajada { margin-left: auto; margin-right: auto; }
  .tur-por-lamina .tur-por-botones { justify-content: center; }
  .tur-por-collage { position: relative; height: clamp(340px, 42vw, 520px); }
  .tur-por-collage > img { position: absolute; object-fit: cover; display: block; }
  .tur-por-collage > img:nth-child(1) { inset: 0 0 0 auto; width: 74%; height: 100%; border-radius: 999px 999px 28px 28px; }
  .tur-por-collage > img:nth-child(2) { left: 0; bottom: 6%; width: 42%; aspect-ratio: 1; border-radius: 50%; border: 8px solid; }
  .tur-por-collage > img:nth-child(3) { left: 6%; top: 8%; width: 27%; aspect-ratio: 1; border-radius: 50%; border: 8px solid; }
  .tur-por-collage[data-fotos='0'] > img:nth-child(1) { width: 100%; }
  .tur-por-boleto { display: flex; align-items: center; min-height: min(700px, 86vh); padding: 48px 0; background-size: cover; background-position: center; }
  .tur-por-boleto > .tur-container { width: 100%; }
  .tur-boleto { width: min(100%, 500px); filter: drop-shadow(0 18px 40px rgba(20,14,8,0.28)); }
  .tur-boleto .tur-por-titulo { font-size: clamp(29px, 3.6vw, 42px); }
  .tur-boleto .tur-por-bajada { margin-bottom: 0; font-size: 16px; }
  .tur-boleto .tur-por-botones > a { flex: 1 1 auto; }
  .tur-boleto-arriba { padding: 32px 32px 26px; border-radius: 18px 18px 0 0;
    -webkit-mask: radial-gradient(circle 13px at 0 100%, #0000 97%, #000) 0 0 / 51% 100% no-repeat, radial-gradient(circle 13px at 100% 100%, #0000 97%, #000) 100% 0 / 51% 100% no-repeat;
    mask: radial-gradient(circle 13px at 0 100%, #0000 97%, #000) 0 0 / 51% 100% no-repeat, radial-gradient(circle 13px at 100% 100%, #0000 97%, #000) 100% 0 / 51% 100% no-repeat; }
  .tur-boleto-abajo { padding: 0 32px 30px; border-radius: 0 0 18px 18px;
    -webkit-mask: radial-gradient(circle 13px at 0 0, #0000 97%, #000) 0 0 / 51% 100% no-repeat, radial-gradient(circle 13px at 100% 0, #0000 97%, #000) 100% 0 / 51% 100% no-repeat;
    mask: radial-gradient(circle 13px at 0 0, #0000 97%, #000) 0 0 / 51% 100% no-repeat, radial-gradient(circle 13px at 100% 0, #0000 97%, #000) 100% 0 / 51% 100% no-repeat; }
  @media (max-width: 960px) {
    .tur-por-formulario, .tur-por-marco { grid-template-columns: 1fr; }
    .tur-por-marco > img { height: clamp(240px, 46vw, 400px); }
    .tur-por-panel-texto { padding: 44px 28px 44px 20px; }
    .tur-por-afiche-pie { flex-direction: column; align-items: flex-start; }
  }
  @media (max-width: 767px) {
    .tur-por-dos { grid-template-columns: 1fr; }
    .tur-por-dos-foto { height: 270px; }
    .tur-por-collage { height: 320px; }
    .tur-por-panel { display: flex; flex-direction: column-reverse; min-height: 0; }
    .tur-por-panel > img { height: 270px; min-height: 0; }
    .tur-por-panel-texto { padding: 32px 20px 40px; }
    .tur-por-afiche { min-height: 460px; }
    .tur-por-afiche-pie .tur-por-botones { flex-shrink: 1; }
    .tur-por-boleto { min-height: 0; padding: 150px 0 28px; }
    .tur-boleto-arriba { padding: 24px 22px 22px; }
    .tur-boleto-abajo { padding: 0 22px 22px; }
  }
`
