import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import type { AuditArea, AuditItemRow, AuditListado, AuditSeveridad } from '@/lib/platform/api'
import { MarkdownInforme, MD_CSS } from './MarkdownInforme'

// Documento imprimible de la auditoría: "Cómo está construida Órbita".
//
// Junta todos los ítems (o solo los que ya tienen informe) en un documento
// largo con portada, índice y una sección por área → grupo → módulo, con las
// verificaciones tildadas y el informe en Markdown de cada uno. Se abre como
// capa sobre el panel y se guarda en PDF con la impresión del navegador
// (Ctrl+P → Guardar como PDF): en @media print se oculta todo lo demás.
//
// Paleta fija clara a propósito: un PDF se lee en papel o en pantalla ajena,
// no debe depender del tema del panel.

const AREA_ORDEN: AuditArea[] = ['BACKEND', 'FRONTEND', 'TRANSVERSAL', 'HALLAZGO']
const AREA_TITULO: Record<AuditArea, string> = {
  BACKEND: 'Backend · API',
  FRONTEND: 'Frontend · panel y tienda',
  TRANSVERSAL: 'Revisiones transversales',
  HALLAZGO: 'Hallazgos de auditorías anteriores',
}
const ESTADO_LABEL = { PENDIENTE: 'Pendiente', EN_CURSO: 'En curso', HECHO: 'Auditado' } as const

export const SEV_LABEL: Record<AuditSeveridad, string> = { CRITICA: 'Crítica', ALTA: 'Alta', MEDIA: 'Media', BAJA: 'Baja', INFO: 'Info' }
const SEV_NIVEL: Record<AuditSeveridad, number> = { CRITICA: 4, ALTA: 3, MEDIA: 2, BAJA: 1, INFO: 0 }

// La gravedad se cuenta en barritas (la crítica las llena todas y va en
// negativo): «Crítica» y «Alta» no se confunden aunque no se distinga el color.
export function Severidad({ valor, antes, cuantas }: { valor: AuditSeveridad; antes?: string; cuantas?: number }) {
  const nombre = SEV_LABEL[valor]
  return (
    <span className="pr-sev" data-sev={valor.toLowerCase()}>
      <i aria-hidden="true">{[1, 2, 3, 4].map((n) => <b key={n} data-llena={n <= SEV_NIVEL[valor] ? '' : undefined} />)}</i>
      {cuantas === undefined ? `${antes ? `${antes} ` : ''}${nombre}` : `${cuantas} ${nombre.toLowerCase()}${cuantas === 1 ? '' : 's'}`}
    </span>
  )
}

const fechaLarga = (d: Date | string) => new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })

export function DocumentoAuditoria({ data, onClose }: { data: AuditListado; onClose: () => void }) {
  const [soloConInforme, setSoloConInforme] = useState(true)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const items = useMemo(() => (soloConInforme ? data.items.filter((i) => i.informe) : data.items), [data.items, soloConInforme])
  const conInforme = data.items.filter((i) => i.informe).length

  // área → grupo → ítems, respetando el orden del seed.
  const secciones = useMemo(() => {
    return AREA_ORDEN.map((area) => {
      const grupos: { nombre: string; items: AuditItemRow[] }[] = []
      for (const it of items) {
        if (it.area !== area) continue
        const g = grupos.find((x) => x.nombre === it.grupo)
        if (g) g.items.push(it)
        else grupos.push({ nombre: it.grupo, items: [it] })
      }
      return { area, grupos }
    }).filter((s) => s.grupos.length > 0)
  }, [items])

  const responsables = useMemo(() => {
    const set = new Map<string, string>()
    for (const it of items) {
      if (it.responsable) set.set(it.responsable.id, it.responsable.name)
      if (it.hechoPor) set.set(it.hechoPor.id, it.hechoPor.name)
    }
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b, 'es'))
  }, [items])

  const ultimaEdicion = useMemo(() => items.reduce<string | null>((max, it) => (!max || it.updatedAt > max ? it.updatedAt : max), null), [items])
  const auditados = items.filter((i) => i.estado === 'HECHO').length
  const totalChecks = items.reduce((n, i) => n + i.checks.length, 0)
  const checksHechos = items.reduce((n, i) => n + i.checksHechos, 0)

  const doc = (
    <div className="au-doc-root" role="dialog" aria-modal="true" aria-label="Documento de la auditoría">
      <style>{MD_CSS}</style>
      <style>{DOC_CSS}</style>

      <div className="au-doc-toolbar">
        <div className="au-doc-toolbar-in">
          <div className="au-doc-que">
            <b>Documento del sistema</b>
            <span>{items.length} {items.length === 1 ? 'ítem' : 'ítems'} · se guarda en PDF con la impresión del navegador</span>
          </div>
          <div className="au-doc-seg" role="tablist" aria-label="Qué incluir">
            <button role="tab" aria-selected={soloConInforme} onClick={() => setSoloConInforme(true)}>Solo con informe ({conInforme})</button>
            <button role="tab" aria-selected={!soloConInforme} onClick={() => setSoloConInforme(false)}>Todo el inventario ({data.items.length})</button>
          </div>
          <div className="au-doc-botones">
            <button className="au-doc-btn primary" onClick={() => window.print()}>
              <Printer size={17} strokeWidth={1.9} aria-hidden /> <span>Guardar como PDF</span>
            </button>
            <button className="au-doc-btn" onClick={onClose} aria-label="Cerrar documento">
              <X size={17} strokeWidth={1.9} aria-hidden /> <span>Cerrar</span>
            </button>
          </div>
        </div>
      </div>

      <div className="au-doc-scroll">
        <article className="au-doc-paper">
          {/* Portada */}
          <header className="au-doc-portada">
            <div className="au-doc-marca">Órbita</div>
            <h1>Cómo está construido el sistema</h1>
            <p className="au-doc-sub">Documentación técnica y auditoría interna, módulo por módulo: qué hace cada parte, cómo está hecha, qué se verificó y qué quedó pendiente.</p>
            <dl className="au-doc-datos">
              <div><dt>Emitido</dt><dd>{fechaLarga(new Date())}</dd></div>
              <div><dt>Última edición</dt><dd>{ultimaEdicion ? fechaLarga(ultimaEdicion) : '—'}</dd></div>
              <div><dt>Módulos auditados</dt><dd>{auditados} de {items.length}</dd></div>
              <div><dt>Verificaciones</dt><dd>{checksHechos} de {totalChecks}</dd></div>
            </dl>
            {responsables.length > 0 && (
              <p className="au-doc-equipo"><strong>Equipo:</strong> {responsables.join(' · ')}</p>
            )}
            <p className="au-doc-aviso">Documento interno de Orbita Corp. Contiene detalles de arquitectura y seguridad: no compartir fuera del equipo.</p>
          </header>

          {/* Índice */}
          <section className="au-doc-indice">
            <h2>Índice</h2>
            {secciones.map((s) => (
              <div key={s.area} className="au-doc-indice-area">
                <div className="au-doc-indice-titulo">{AREA_TITULO[s.area]}</div>
                {s.grupos.map((g) => (
                  <div key={g.nombre} className="au-doc-indice-grupo">
                    <div className="au-doc-indice-grupo-nombre">{g.nombre}</div>
                    <ul>
                      {g.items.map((it) => (
                        <li key={it.id}>
                          <a href={`#au-doc-${it.id}`}>{it.titulo}</a>
                          <span className={`au-doc-estado ${it.estado.toLowerCase()}`}>{ESTADO_LABEL[it.estado]}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
            {secciones.length === 0 && <p className="au-doc-vacio">Todavía no hay ningún ítem con informe. Escribí el primero desde la pestaña Auditoría o cambiá a &ldquo;Todo el inventario&rdquo;.</p>}
          </section>

          {/* Cuerpo */}
          {secciones.map((s, si) => (
            <section key={s.area} className="au-doc-area">
              <div className="au-doc-area-num">Parte {si + 1}</div>
              <h2 className="au-doc-area-titulo">{AREA_TITULO[s.area]}</h2>
              {s.grupos.map((g) => (
                <div key={g.nombre} className="au-doc-grupo">
                  <h3 className="au-doc-grupo-titulo">{g.nombre}</h3>
                  {g.items.map((it) => <ItemDoc key={it.id} item={it} />)}
                </div>
              ))}
            </section>
          ))}
        </article>
      </div>
    </div>
  )

  return createPortal(doc, document.body)
}

function ItemDoc({ item }: { item: AuditItemRow }) {
  return (
    <section id={`au-doc-${item.id}`} className="au-doc-item">
      <div className="au-doc-item-cab">
        <h4>{item.titulo}</h4>
        <span className={`au-doc-estado ${item.estado.toLowerCase()}`}>{ESTADO_LABEL[item.estado]}</span>
        {item.severidad && <Severidad valor={item.severidad} antes="Severidad" />}
      </div>
      {item.ruta && <div className="au-doc-ruta">{item.ruta}</div>}
      <p className="au-doc-foco">{item.foco}</p>
      <div className="au-doc-meta">
        {item.responsable && <span>Responsable: <strong>{item.responsable.name}</strong></span>}
        {item.hechoPor && item.hechoAt && <span>Auditado por <strong>{item.hechoPor.name}</strong> el {fechaLarga(item.hechoAt)}</span>}
        {!item.hechoPor && item.actualizadoPor && <span>Última edición: {item.actualizadoPor.name}, {fechaLarga(item.updatedAt)}</span>}
      </div>

      {item.checks.length > 0 && (
        <div className="au-doc-checks">
          <div className="au-doc-rotulo">Verificaciones · {item.checksHechos} de {item.checks.length}</div>
          <ul>
            {item.checks.map((c) => (
              <li key={c.id} className={c.hecho ? 'ok' : ''}>
                <span className="au-doc-tick" aria-hidden>{c.hecho ? '✓' : '○'}</span>
                <span>{c.texto}</span>
                <span className="au-doc-sr">{c.hecho ? ' (verificado)' : ' (pendiente)'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {item.informe ? (
        <div className="au-doc-informe">
          <div className="au-doc-rotulo">Informe</div>
          <MarkdownInforme texto={item.informe} />
        </div>
      ) : (
        <p className="au-doc-vacio">Sin informe todavía.</p>
      )}

      {item.notas && (
        <div className="au-doc-notas">
          <div className="au-doc-rotulo">Notas</div>
          <p>{item.notas}</p>
        </div>
      )}
    </section>
  )
}

const DOC_CSS = `
  .au-doc-root { position: fixed; inset: 0; z-index: 100; background: #EEF1F5; color: #101828; display: flex; flex-direction: column; font-family: inherit; font-variant-numeric: tabular-nums;
    --md-letra: 15.5px; --md-fg: #344054; --md-strong: #101828; --md-muted: #5B6472; --md-border: #E4E7EC; --md-raya: #A9B2C0; --md-accent: #1D4ED8; --md-quote-bg: #F7F8FA; --md-code-bg: #F1F3F6;
    --color-bg: #fff; --color-body: #344054; --color-muted: #5B6472; --color-error: #C42B31; --chip-error-fg: #A4262B; --chip-warning-fg: #8D4B06; }
  .au-doc-toolbar { background: #fff; border-bottom: 1px solid #E4E7EC; flex-shrink: 0; padding-top: env(safe-area-inset-top, 0px); }
  .au-doc-toolbar-in { max-width: 1080px; margin: 0 auto; padding: 12px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; }
  .au-doc-que { min-width: 0; }
  .au-doc-que b { display: block; font-size: 16px; font-weight: 750; letter-spacing: -0.03em; color: #101828; }
  .au-doc-que span { font-size: 13px; color: #5B6472; }
  .au-doc-seg { display: inline-flex; background: #EEF0F3; border-radius: 10px; padding: 3px; gap: 2px; }
  .au-doc-seg button { height: 30px; padding: 0 12px; border-radius: 7px; border: none; background: transparent; color: #5B6472; font: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer; white-space: nowrap; }
  .au-doc-seg button[aria-selected="true"] { background: #fff; color: #101828; font-weight: 600; box-shadow: 0 1px 2px rgba(15,19,26,0.12); }
  .au-doc-seg button:focus-visible, .au-doc-btn:focus-visible, .au-doc-paper a:focus-visible { outline: 2px solid #2563EB; outline-offset: 2px; }
  .au-doc-botones { display: flex; gap: 8px; }
  .au-doc-btn { height: 36px; padding: 0 14px; border-radius: 9px; border: 1px solid #D3D8E0; background: #fff; color: #101828; font: inherit; font-size: 14px; font-weight: 550; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; }
  .au-doc-btn:hover { background: #F7F8FA; }
  .au-doc-btn.primary { background: #2563EB; color: #fff; border-color: #2563EB; }
  .au-doc-btn.primary:hover { background: #1D4ED8; }
  .au-doc-scroll { flex: 1; overflow-y: auto; padding: 32px 16px 64px; }
  .au-doc-paper { max-width: 800px; margin: 0 auto; background: #fff; border-radius: 3px; box-shadow: 0 1px 2px rgba(15,19,26,0.06), 0 12px 32px rgba(15,19,26,0.08); padding: 72px 96px 96px; font-size: 15.5px; line-height: 1.6; color: #344054; }
  .au-doc-paper h1, .au-doc-paper h2, .au-doc-paper h3, .au-doc-paper h4 { color: #101828; margin: 0; text-wrap: balance; }

  .au-doc-portada { min-height: 560px; display: flex; flex-direction: column; justify-content: center; border-bottom: 1px solid #CBD2DC; padding-bottom: 48px; margin-bottom: 56px; break-after: page; }
  .au-doc-marca { font-size: 20px; font-weight: 800; letter-spacing: -0.045em; color: #1D4ED8; margin-bottom: 18px; }
  .au-doc-portada h1 { font-size: 54px; font-weight: 800; line-height: 1; letter-spacing: -0.058em; max-width: 14ch; }
  .au-doc-sub { font-size: 17px; line-height: 1.55; color: #475467; margin: 24px 0 48px; max-width: 52ch; text-wrap: pretty; }
  .au-doc-datos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 36px; margin: 0; }
  .au-doc-datos > div { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 11px 0; border-top: 1px solid #E4E7EC; }
  .au-doc-datos dt { font-size: 14px; color: #5B6472; }
  .au-doc-datos dd { margin: 0; font-size: 14px; font-weight: 600; color: #101828; text-align: right; }
  .au-doc-equipo { margin: 28px 0 0; font-size: 14px; color: #475467; }
  .au-doc-equipo strong { font-weight: 600; color: #101828; }
  .au-doc-aviso { margin: 8px 0 0; font-size: 13px; color: #5B6472; }

  .au-doc-indice { break-after: page; margin-bottom: 64px; }
  .au-doc-indice h2, .au-doc-area-titulo { font-size: 36px; font-weight: 800; line-height: 1.08; letter-spacing: -0.052em; }
  .au-doc-indice h2 { margin-bottom: 26px !important; }
  .au-doc-indice-area { margin-bottom: 34px; }
  .au-doc-indice-titulo { font-size: 18px; font-weight: 750; letter-spacing: -0.032em; color: #101828; padding-bottom: 8px; border-bottom: 1px solid #A9B2C0; break-after: avoid; }
  .au-doc-indice-grupo { display: grid; grid-template-columns: 176px minmax(0, 1fr); gap: 0 20px; padding: 10px 0; border-bottom: 1px solid #E4E7EC; break-inside: avoid; }
  .au-doc-indice-grupo-nombre { font-size: 14px; line-height: 1.5; color: #5B6472; padding: 3px 0; }
  .au-doc-indice ul { list-style: none; margin: 0; padding: 0; }
  .au-doc-indice li { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 3px 0; font-size: 14px; line-height: 1.5; }
  .au-doc-indice li a { min-width: 0; color: #101828; text-decoration: none; }
  .au-doc-indice li a:hover { color: #1D4ED8; text-decoration: underline; text-underline-offset: 3px; }

  .au-doc-area { break-before: page; margin-bottom: 56px; }
  .au-doc-area-num { font-size: 15px; font-weight: 600; color: #1D4ED8; margin-bottom: 4px; }
  .au-doc-area-titulo { padding-bottom: 20px !important; border-bottom: 1px solid #A9B2C0; }
  .au-doc-grupo-titulo { font-size: 24px; font-weight: 800; line-height: 1.2; letter-spacing: -0.042em; margin: 44px 0 6px !important; break-after: avoid; }

  .au-doc-item { padding: 24px 0 32px; scroll-margin-top: 12px; }
  .au-doc-item + .au-doc-item { border-top: 1px solid #E4E7EC; }
  .au-doc-item-cab { display: flex; align-items: baseline; gap: 2px 16px; flex-wrap: wrap; break-after: avoid; }
  .au-doc-item-cab h4 { flex: 1 1 240px; font-size: 19px; font-weight: 750; line-height: 1.3; letter-spacing: -0.034em; }
  /* Lo auditado y lo pendiente van en texto común; el punto queda para lo que está en curso. */
  .au-doc-estado { flex: none; display: inline-flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 500; color: #5B6472; white-space: nowrap; }
  .au-doc-estado.hecho { color: #344054; }
  .au-doc-estado.en_curso { color: #1D4ED8; }
  .au-doc-estado.en_curso::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: #2563EB; }
  .au-doc-ruta { margin-top: 2px; font-size: 13.5px; color: #5B6472; overflow-wrap: anywhere; }
  .au-doc-foco { margin: 10px 0 8px; color: #344054; }
  .au-doc-meta { display: flex; gap: 2px 18px; flex-wrap: wrap; font-size: 13.5px; color: #5B6472; margin-bottom: 14px; }
  .au-doc-meta strong { font-weight: 600; color: #344054; }
  .au-doc-rotulo { font-size: 15.5px; font-weight: 700; letter-spacing: -0.02em; color: #101828; margin: 24px 0 6px; break-after: avoid; }
  .au-doc-checks ul { list-style: none; margin: 0; padding: 0; }
  .au-doc-checks li { display: flex; gap: 9px; align-items: flex-start; padding: 3px 0; font-size: 15px; line-height: 1.55; color: #475467; break-inside: avoid; }
  .au-doc-checks li.ok { color: #344054; }
  .au-doc-tick { width: 16px; flex-shrink: 0; font-weight: 700; color: #5B6472; text-align: center; }
  .au-doc-checks li.ok .au-doc-tick { color: #1D4ED8; }
  .au-doc-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .au-doc-informe { margin-top: 6px; }
  .au-doc-notas p { margin: 0; white-space: pre-wrap; color: #344054; }
  .au-doc-vacio { color: #5B6472; margin: 10px 0 0; }

  @media (max-width: 768px) {
    .au-doc-toolbar-in { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 12px; padding: 8px 16px 12px; }
    .au-doc-que span { display: none; }
    .au-doc-que b { font-size: 17px; }
    .au-doc-botones { grid-column: 2; grid-row: 1; }
    /* El título y los dos botones en un renglón: se ve el ícono y el nombre lo lee el lector de pantalla. */
    .au-doc-btn { width: 44px; height: 44px; padding: 0; border-radius: 12px; }
    .au-doc-btn[aria-label] { border-color: transparent; }
    .au-doc-btn span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .au-doc-seg { grid-column: 1 / -1; display: flex; border-radius: 12px; }
    .au-doc-seg button { flex: 1; min-width: 0; height: 44px; padding: 0 4px; border-radius: 9px; font-size: 14px; }
    .au-doc-scroll { padding: 0; background: #fff; }
    .au-doc-paper { border-radius: 0; box-shadow: none; padding: 32px 20px calc(48px + env(safe-area-inset-bottom, 0px)); font-size: 16px; }
    .au-doc-root { --md-letra: 16px; }
    .au-doc-portada { min-height: 0; padding: 12px 0 32px; margin-bottom: 36px; }
    .au-doc-portada h1 { font-size: 42px; }
    .au-doc-sub { margin: 16px 0 28px; font-size: 16px; }
    .au-doc-datos { grid-template-columns: minmax(0, 1fr); }
    .au-doc-datos dt, .au-doc-datos dd { font-size: 15px; }
    .au-doc-indice h2, .au-doc-area-titulo { font-size: 29px; }
    .au-doc-grupo-titulo { font-size: 22px; }
    .au-doc-indice-grupo { grid-template-columns: minmax(0, 1fr); padding: 12px 0 4px; }
    .au-doc-indice li { padding: 0; font-size: 15px; }
    .au-doc-indice li a { flex: 1; padding: 11px 0; }
    .au-doc-area { margin-bottom: 40px; }
  }

  @media print {
    @page { size: A4; margin: 18mm 16mm 20mm; }
    html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
    body > *:not(.au-doc-root) { display: none !important; }
    .au-doc-root { position: static !important; inset: auto !important; display: block !important; background: #fff !important; height: auto !important; overflow: visible !important; --md-letra: 12.5px; }
    .au-doc-toolbar { display: none !important; }
    .au-doc-scroll { overflow: visible !important; padding: 0 !important; }
    .au-doc-paper { max-width: none !important; box-shadow: none !important; border-radius: 0 !important; padding: 0 !important; font-size: 12.5px; }
    .au-doc-paper :is(.au-doc-checks li, .au-doc-indice li, .au-doc-indice-grupo-nombre, .au-doc-meta, .au-doc-ruta, .au-doc-estado, .pr-sev, .au-doc-datos dt, .au-doc-datos dd) { font-size: 12px; }
    .au-doc-paper .au-doc-rotulo { font-size: 13px; }
    .au-doc-portada { min-height: 70vh; border-bottom: 0; }
    .au-doc-item { break-inside: auto; }
    .au-doc-item-cab, .au-doc-ruta, .au-doc-foco, .au-doc-meta, .au-doc-rotulo, .au-doc-grupo-titulo { break-after: avoid-page; }
    .au-doc-estado::before, .pr-sev, .pr-sev * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .au-doc-portada h1 { font-size: 46px; }
    .au-doc-indice h2, .au-doc-area-titulo { font-size: 28px; }
    .au-doc-grupo-titulo { font-size: 19px; }
    .au-doc-item-cab h4 { font-size: 16px; }
    .md-informe .md-table-wrap, .md-informe pre { overflow: visible !important; }
    .md-informe pre { white-space: pre-wrap !important; }
    a { color: inherit; text-decoration: none; }
  }
`
