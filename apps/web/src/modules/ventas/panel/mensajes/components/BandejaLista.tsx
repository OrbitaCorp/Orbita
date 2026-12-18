import { useState } from 'react'
import { Search, MessageCircle } from 'lucide-react'
import type { Conversacion, FiltroBandeja } from '../mock/mensajes.mock'
import { ConversacionItem } from './ConversacionItem'
// Conectar WhatsApp se hace desde el selector de arriba (Mensajes → WhatsApp), y Instagram vive en Difusión → Mensajes.
import { OrbiPetVacio } from '@/components/orbi/pet/OrbiPetVacio'

interface Props {
  conversaciones: Conversacion[]
  activaId:       string | null
  onSelect:       (id: string) => void
  onArchivar:     (id: string) => void
}

const FILTROS: { id: FiltroBandeja; label: string }[] = [
  { id: 'todos',      label: 'Todos'     },
  { id: 'sin_leer',   label: 'Sin leer'  },
  { id: 'archivados', label: 'Archivados'},
]

// En el celular (≤768 px) la bandeja es una lista de chats como en una app: sin
// título (ya está en el encabezado), buscador grande, filtros como chips y cada
// conversación como una fila de 72 px dentro de una tarjeta.
const CSS = `
.bl-cuenta-movil { display: none; }
@media (max-width: 768px) {
  .bl-raiz { height: auto !important; border-right: 0 !important; }
  .bl-cab { padding: 0 !important; border-bottom: 0 !important; }
  .bl-titulo { display: none !important; }
  .bl-buscar { height: 48px !important; padding-left: 44px !important; border-radius: 12px !important; font-size: 16px !important; background: var(--color-surface) !important; border-color: var(--color-border-strong) !important; }
  .bl-buscar-ic { left: 14px !important; width: 20px; height: 20px; }
  .bl-filtros { overflow-x: auto; margin: 0 -16px 12px; padding: 0 16px 4px; gap: 8px !important; scrollbar-width: none; }
  .bl-filtros::-webkit-scrollbar { display: none; }
  .bl-filtro { flex: none; height: 36px !important; padding: 0 14px !important; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--color-border-strong) !important; background: transparent !important; color: var(--color-body) !important; font-size: 14px !important; font-weight: 500 !important; }
  .bl-filtro[aria-pressed="true"] { background: var(--color-text) !important; border-color: var(--color-text) !important; color: var(--color-bg) !important; font-weight: 600 !important; }
  .bl-cuenta-movil { display: inline; color: var(--color-primary); font-family: "Geist Mono", monospace; font-weight: 600; }
  .bl-filtro[aria-pressed="true"] .bl-cuenta-movil { color: inherit; }
  .bl-lista { flex: none !important; overflow: hidden !important; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; }
  .ci-fila { min-height: 72px; box-sizing: border-box; align-items: center; gap: 12px !important; padding: 10px 12px 10px 14px !important; border-left: 0 !important; background: transparent !important; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .ci-fila:last-child { border-bottom: 0 !important; }
  .ci-fila:active { background: var(--color-surface-alt) !important; }
  .ci-fila .msg-av { width: 44px !important; height: 44px !important; font-size: 15px !important; font-weight: 600 !important; background: var(--color-surface-alt) !important; color: var(--color-body) !important; border: 1px solid var(--color-border-strong); box-sizing: border-box; }
  .ci-nombre { font-size: 15px !important; font-weight: 500 !important; }
  .ci-nueva .ci-nombre { font-weight: 700 !important; }
  .ci-hora { font-size: 12px !important; }
  .ci-nueva .ci-hora { color: var(--color-primary) !important; }
  .ci-prev { font-size: 13px !important; margin-top: 4px !important; }
  .ci-nueva .ci-prev { color: var(--color-body) !important; }
  .ci-der { align-self: center; padding-top: 0 !important; }
  .ci-punto { width: 10px !important; height: 10px !important; margin-top: 0 !important; }
}
`

export function BandejaLista({ conversaciones, activaId, onSelect, onArchivar }: Props) {
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<FiltroBandeja>('todos')

  const sinLeerCount = conversaciones.filter((cv) => !cv.archivado && cv.unread).length

  const filtradas = conversaciones
    .filter((cv) => {
      if (filtro === 'sin_leer')   return !cv.archivado && cv.unread
      if (filtro === 'archivados') return cv.archivado
      return !cv.archivado
    })
    .filter((cv) => {
      const q = busqueda.trim().toLowerCase()
      if (!q) return true
      return cv.cliente.toLowerCase().includes(q) || (cv.pedido ?? '').includes(q)
    })

  return (
    <div className="bl-raiz" style={{ display: 'flex', flexDirection: 'column', height: '100%', borderRight: '1px solid var(--color-border)' }}>
      <style>{CSS}</style>
      {/* Header */}
      <div className="bl-cab" style={{ padding: '14px 16px 10px', borderBottom: '1px solid var(--color-border)', flexShrink: 0 }}>
        <div className="bl-titulo" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Mensajes</span>
          {sinLeerCount > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px', borderRadius: 9999, background: 'var(--color-primary-bg)', color: 'var(--color-primary)', fontSize: 11, fontWeight: 600 }}>
              {sinLeerCount} sin leer
            </span>
          )}
        </div>

        {/* Buscador */}
        <div style={{ position: 'relative', marginBottom: 10 }}>
          <Search size={13} className="bl-buscar-ic" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted)', pointerEvents: 'none' }} />
          <input
            className="ds-field bl-buscar"
            aria-label="Buscar una conversación"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o nº de pedido..."
            style={{
              width: '100%', boxSizing: 'border-box',
              height: 34, paddingLeft: 30, paddingRight: 10,
              border: '1px solid var(--color-border)', borderRadius: 8,
              background: 'var(--color-surface-alt)',
              fontSize: 12.5, color: 'var(--color-text)', fontFamily: 'inherit',
              outline: 'none',
            }}
          />
        </div>

        {/* Filtro pills */}
        <div className="bl-filtros" role="group" aria-label="Filtrar conversaciones" style={{ display: 'flex', gap: 6 }}>
          {FILTROS.map((f) => (
            <button
              key={f.id}
              className="ds-hover bl-filtro"
              aria-pressed={filtro === f.id}
              onClick={() => setFiltro(f.id)}
              style={{
                height: 26, padding: '0 10px', borderRadius: 9999,
                border: `1.5px solid ${filtro === f.id ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: filtro === f.id ? 'var(--color-primary-bg)' : 'transparent',
                color: filtro === f.id ? 'var(--color-primary)' : 'var(--color-muted)',
                fontSize: 11.5, fontWeight: filtro === f.id ? 600 : 500,
                cursor: 'pointer', fontFamily: 'inherit',
                transition: 'all 150ms ease',
              }}
            >
              {f.label}
              {f.id === 'sin_leer' && sinLeerCount > 0 && <span className="bl-cuenta-movil">{sinLeerCount}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      <div className="bl-lista" style={{ flex: 1, overflowY: 'auto' }}>
        {filtradas.length === 0 && !busqueda && filtro === 'todos' ? (
          <OrbiPetVacio
            modulo="mensajes"
            titulo="No hay mensajes todavía"
            descripcion="Cuando un cliente te escriba, la conversación aparece acá."
          />
        ) : filtradas.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '48px 24px', color: 'var(--color-muted)' }}>
            <MessageCircle size={28} strokeWidth={1.5} />
            <p style={{ margin: 0, fontSize: 13, textAlign: 'center', lineHeight: 1.5 }}>
              {busqueda ? 'Sin resultados para esa búsqueda.' : filtro === 'archivados' ? 'No hay conversaciones archivadas.' : 'No hay mensajes todavía.'}
            </p>
          </div>
        ) : (
          filtradas.map((cv) => (
            <ConversacionItem
              key={cv.id}
              cv={cv}
              activa={activaId === cv.id}
              onSelect={() => onSelect(cv.id)}
              onArchivar={() => onArchivar(cv.id)}
            />
          ))
        )}
      </div>
    </div>
  )
}
