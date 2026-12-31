// «Sobre nosotros» y los cuatro diferenciales, en las cuatro formas que usan las plantillas. Todas muestran la foto, el
// cartelito de experiencia y los textos que carga el dueño.
import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'
import type { ConfigTurismo, PlantillaTurismoDef } from '../tipos'

export function NosotrosDiseno({ tema, cfg, foto, fondo }: { tema: PlantillaTurismoDef; cfg: ConfigTurismo; foto: string; fondo: string }) {
  const forma = tema.diseno.nosotros
  const sobreFoto = forma === 'fondo'
  const apagado = sobreFoto ? 'rgba(255,255,255,0.88)' : tema.muted

  const imagen = (estilo?: CSSProperties) => (
    <div style={{ position: 'relative' }}>
      <img src={foto} alt={cfg.sobreTitulo} loading="lazy" style={{ display: 'block', width: '100%', objectFit: 'cover', borderRadius: tema.radius, ...estilo }} />
      {insignia({ position: 'absolute', left: 16, bottom: 16 })}
    </div>
  )
  const insignia = (estilo?: CSSProperties) => cfg.experienciaBadge
    ? <p style={{ margin: 0, padding: '9px 16px', borderRadius: Math.min(tema.radius, 12), background: tema.primary, color: tema.onPrimary, fontSize: 14, fontWeight: 700, ...estilo }}>{cfg.experienciaBadge}</p>
    : null
  const subtitulo = <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: sobreFoto ? apagado : tema.accent }}>{cfg.sobreSubtitulo}</p>
  const titulo = <h2 className="tur-titulo" style={{ margin: '6px 0 14px', fontFamily: tema.fontHeading }}>{cfg.sobreTitulo}</h2>
  const texto = <p style={{ margin: 0, maxWidth: 680, fontSize: 16, lineHeight: 1.7, color: apagado, whiteSpace: 'pre-line' }}>{cfg.sobreTexto}</p>

  // Un tilde para los cuatro: el texto lo escribe el dueño, y un escudo o un reloj prometerían por él.
  const diferenciales = (clase: string, conCaja: boolean) => (
    <ul className={clase}>
      {cfg.diferenciales.map((d, i) => (
        <li key={i} style={conCaja ? { background: tema.surface, border: `1px solid ${tema.border}`, borderRadius: Math.min(tema.radius, 16), padding: 16 } : undefined}>
          <Check size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2, color: sobreFoto ? '#FFFFFF' : tema.oscuro ? tema.accent : tema.primary }} />
          <div>
            <strong style={{ display: 'block', fontSize: 15 }}>{d.titulo}</strong>
            <span style={{ display: 'block', marginTop: 4, fontSize: 14, lineHeight: 1.5, color: apagado }}>{d.texto}</span>
          </div>
        </li>
      ))}
    </ul>
  )

  if (sobreFoto) {
    return (
      <section id="sobre-nosotros" style={{ padding: 'clamp(64px, 9vw, 120px) 0', background: `linear-gradient(90deg, rgba(10,11,12,0.84), rgba(10,11,12,0.66)), url(${foto}) center / cover no-repeat`, color: '#FFFFFF' }}>
        <div className="tur-container">
          {subtitulo}{titulo}{texto}
          {cfg.experienciaBadge && <div style={{ display: 'flex', marginTop: 20 }}>{insignia()}</div>}
          {diferenciales('tur-dif tur-dif--4', false)}
        </div>
      </section>
    )
  }

  if (forma === 'columnas') {
    return (
      <section id="sobre-nosotros" style={{ padding: '72px 0', background: fondo }}>
        <div className="tur-container">
          <div className="tur-nos-columnas"><div>{subtitulo}{titulo}</div>{texto}</div>
          <div style={{ marginTop: 32 }}>{imagen({ height: 'clamp(200px, 30vw, 360px)' })}</div>
          {diferenciales('tur-dif tur-dif--4', false)}
        </div>
      </section>
    )
  }

  const derecha = forma === 'fotoDerecha'
  return (
    <section id="sobre-nosotros" style={{ padding: '72px 0', background: fondo }}>
      <div className={derecha ? 'tur-container tur-nos tur-nos--derecha' : 'tur-container tur-nos'}>
        {imagen({ aspectRatio: derecha ? '1 / 1' : '4 / 3', maxHeight: 520 })}
        <div>{subtitulo}{titulo}{texto}{diferenciales(derecha ? 'tur-dif' : 'tur-dif tur-dif--2', !derecha)}</div>
      </div>
    </section>
  )
}

export const CSS_NOSOTROS = `
  .tur-nos { display: grid; grid-template-columns: 1fr 1.1fr; gap: 44px; align-items: center; }
  .tur-nos--derecha { grid-template-columns: 1.1fr 1fr; gap: clamp(32px, 6vw, 80px); }
  .tur-nos--derecha > div:first-child { order: 2; }
  .tur-nos-columnas { display: grid; grid-template-columns: 1fr 1.2fr; gap: 20px 56px; align-items: end; }
  .tur-dif { display: grid; gap: 16px; margin: 26px 0 0; padding: 0; list-style: none; }
  .tur-dif > li { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
  .tur-dif--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .tur-dif--4 { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 24px; margin-top: 36px; }
  @media (max-width: 960px) {
    .tur-nos, .tur-nos--derecha, .tur-nos-columnas { grid-template-columns: 1fr; gap: 24px; }
    .tur-nos--derecha > div:first-child { order: 0; }
    .tur-nos--derecha img { aspect-ratio: 4 / 3 !important; }
    .tur-dif--4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 640px) { .tur-dif--2, .tur-dif--4 { grid-template-columns: 1fr; gap: 16px; } }
`
