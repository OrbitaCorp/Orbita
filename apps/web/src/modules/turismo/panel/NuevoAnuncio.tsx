// Crear un anuncio de Google para un destino: qué, cómo dice, dónde se ve y cuánto por día. Al publicarlo empieza a gastar.
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { panelBorradorAnuncioGoogle, panelCrearAnuncioGoogle, panelListProducts, panelLugaresGoogle, type ApiBorradorAnuncio } from '@/lib/api'
import { Cargando } from '@/design-system/reservas/Cargando'
import { ARGENTINA, DESCRIPCIONES, MAX_DESCRIPCION, MAX_TITULO, PALABRAS, TITULOS, leerMonto, plata, topeDelMes } from '../googleAds'
import { campo, primario, secundario, suave } from './estilosGoogleAds'

const texto = (e: unknown, si: string) => (e instanceof Error ? e.message : si)
const etiqueta: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }
/** Una columna que no se ensancha con un texto largo: en el celular se saldría del recuadro. */
const columna: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }
const llenos = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean)
type Lugar = { id: string; nombre: string }

export function NuevoAnuncio({ moneda, conAnuncio, onCerrar, onCreado }: { moneda: string; conAnuncio: string[]; onCerrar: () => void; onCreado: () => void }) {
  // Uno por formulario: si se corta internet y se vuelve a tocar Publicar, no se crean dos.
  const [id] = useState(() => crypto.randomUUID())
  const [destinos, setDestinos] = useState<{ id: string; nombre: string }[] | null>(null)
  const [destino, setDestino] = useState('')
  const [borrador, setBorrador] = useState<ApiBorradorAnuncio | null>(null)
  const [lugares, setLugares] = useState<Lugar[]>([])
  const [monto, setMonto] = useState('')
  const [estado, setEstado] = useState<'' | 'escribiendo' | 'publicando'>('')
  const [error, setError] = useState<string | null>(null)
  const dialogo = useRef<HTMLDialogElement>(null)

  useEffect(() => { dialogo.current?.showModal() }, [])
  useEffect(() => {
    let cancelado = false
    panelListProducts({ limit: 100 })
      .then((r) => { if (!cancelado) setDestinos(r.data.filter((p) => p.status !== 'DRAFT').map((p) => ({ id: p.id, nombre: p.name }))) })
      .catch((e) => { if (!cancelado) setError(texto(e, 'No pudimos cargar tus destinos')) })
    return () => { cancelado = true }
  }, [])

  const elegirDestino = async (productId: string) => {
    setDestino(productId)
    setBorrador(null)
    setError(null)
    if (!productId) return
    setEstado('escribiendo')
    try {
      setBorrador(await panelBorradorAnuncioGoogle(productId))
    } catch (e) {
      setDestino('')
      setError(texto(e, 'No pudimos armar el anuncio'))
    } finally {
      setEstado('')
    }
  }

  const porDia = leerMonto(monto)

  const publicar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!borrador) return setError('Elegí un destino.')
    if (llenos(borrador.titulos).length < TITULOS.min) return setError(`Escribí al menos ${TITULOS.min} títulos.`)
    if (llenos(borrador.descripciones).length < DESCRIPCIONES.min) return setError(`Escribí al menos ${DESCRIPCIONES.min} descripciones.`)
    if (llenos(borrador.palabras).length === 0) return setError('Escribí al menos una búsqueda.')
    if (lugares.length === 0) return setError('Elegí dónde se muestra.')
    if (!porDia) return setError('Escribí cuánto querés gastar por día.')
    setEstado('publicando')
    setError(null)
    try {
      await panelCrearAnuncioGoogle({
        id, productId: destino, titulos: llenos(borrador.titulos), descripciones: llenos(borrador.descripciones),
        palabras: llenos(borrador.palabras), lugares: lugares.map((l) => l.id), presupuestoDiario: porDia,
      })
      onCreado()
    } catch (err) {
      setError(texto(err, 'No se pudo publicar'))
      setEstado('')
    }
  }

  const renglones = (cual: 'titulos' | 'descripciones', nombre: string, max: number, cantidad: { max: number }) => borrador && (
    <fieldset style={{ margin: 0, padding: 0, border: 'none', minWidth: 0, ...columna, gap: 8 }}>
      <legend style={{ marginBottom: 8, padding: 0, fontSize: 14, fontWeight: 600 }}>{nombre}</legend>
      {borrador[cual].map((t, i) => (
        <div key={i} style={{ position: 'relative' }}>
          <input
            aria-label={`${nombre} ${i + 1}`} value={t} maxLength={max} style={{ ...campo, paddingRight: 64 }}
            onChange={(e) => setBorrador({ ...borrador, [cual]: borrador[cual].map((x, j) => (j === i ? e.target.value : x)) })}
          />
          <span aria-hidden="true" style={{ position: 'absolute', right: 12, top: 13, fontSize: 12.5, color: 'var(--color-muted)', fontVariantNumeric: 'tabular-nums' }}>{t.length}/{max}</span>
        </div>
      ))}
      {borrador[cual].length < cantidad.max && (
        <button type="button" onClick={() => setBorrador({ ...borrador, [cual]: [...borrador[cual], ''] })} style={{ ...secundario, justifySelf: 'start' }}>Agregar otro</button>
      )}
    </fieldset>
  )

  return (
    <dialog
      ref={dialogo} aria-labelledby="ads-titulo" onCancel={(e) => { e.preventDefault(); if (estado !== 'publicando') onCerrar() }}
      style={{ width: 'min(620px, calc(100vw - 24px))', maxHeight: '92dvh', margin: 'auto', padding: 22, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 18, background: 'var(--color-surface)', color: 'var(--color-text)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 id="ads-titulo" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Nuevo anuncio</h2>
        <button type="button" aria-label="Cerrar" disabled={estado === 'publicando'} onClick={onCerrar} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', border: 'none', background: 'none', color: 'inherit', cursor: 'pointer' }}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={publicar} style={{ ...columna, gap: 22 }}>
        <label style={etiqueta}>
          ¿Qué destino querés anunciar?
          <select value={destino} disabled={!destinos || estado !== ''} onChange={(e) => void elegirDestino(e.target.value)} style={campo}>
            <option value="">{destinos ? 'Elegí uno' : 'Buscando tus destinos'}</option>
            {destinos?.map((d) => <option key={d.id} value={d.id}>{d.nombre}{conAnuncio.includes(d.id) ? ' (ya tiene un anuncio)' : ''}</option>)}
          </select>
          {destinos?.length === 0 && <span style={suave}>Primero publicá un destino.</span>}
        </label>

        {estado === 'escribiendo' && <Cargando texto="Orbi está escribiendo tu anuncio" />}

        {borrador && (
          <>
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 600 }}>Así se ve en Google</p>
              <VistaPrevia borrador={borrador} />
              <details style={{ marginTop: 10 }}>
                <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', gap: 6, fontSize: 14.5, fontWeight: 600 }}><ChevronDown size={17} aria-hidden="true" /> Cambiar los textos y las búsquedas</summary>
                <div style={{ ...columna, gap: 18, paddingTop: 8 }}>
                  <p style={{ ...suave, margin: 0 }}>Google combina estos textos y se queda con los que más funcionan. Revisá que todo sea cierto.</p>
                  {renglones('titulos', 'Títulos', MAX_TITULO, TITULOS)}
                  {renglones('descripciones', 'Descripciones', MAX_DESCRIPCION, DESCRIPCIONES)}
                  <label style={etiqueta}>
                    Búsquedas en las que aparece, una por renglón
                    <textarea rows={7} value={borrador.palabras.join('\n')} onChange={(e) => setBorrador({ ...borrador, palabras: e.target.value.split('\n').slice(0, PALABRAS.max) })} style={{ ...campo, resize: 'vertical', lineHeight: 1.6 }} />
                  </label>
                </div>
              </details>
            </div>

            <Lugares elegidos={lugares} onCambio={(l) => { setLugares(l); setError(null) }} sugerido={borrador.ciudad} />

            <label style={etiqueta}>
              ¿Cuánto querés gastar por día?
              <input inputMode="numeric" value={monto} onChange={(e) => { setMonto(e.target.value); setError(null) }} placeholder="5.000" style={{ ...campo, maxWidth: 200 }} />
              <span style={{ ...suave, fontWeight: 400 }}>
                {porDia
                  ? `Google te cobra hasta ${plata(topeDelMes(porDia), moneda)} por mes. Algún día puede gastar más y otro menos.`
                  : `En ${moneda === 'ARS' ? 'pesos' : moneda}. Lo cambiás o lo pausás cuando quieras.`}
              </span>
            </label>
          </>
        )}

        {error && <p role="alert" style={{ margin: 0, fontSize: 14, color: 'var(--chip-error-fg)' }}>{error}</p>}

        {borrador && (
          <div>
            <button type="submit" disabled={estado !== ''} style={{ ...primario, width: '100%', opacity: estado ? 0.6 : 1 }}>
              {estado === 'publicando' ? 'Publicando' : porDia ? `Publicar con ${plata(porDia, moneda)} por día` : 'Publicar'}
            </button>
            <p style={{ ...suave, margin: '8px 0 0', fontSize: 13 }}>Google lo revisa antes de mostrarlo. La plata la cobra Google, no Órbita.</p>
          </div>
        )}
      </form>
    </dialog>
  )
}

function VistaPrevia({ borrador }: { borrador: ApiBorradorAnuncio }) {
  const direccion = borrador.url.replace(/^https?:\/\//, '')
  return (
    <div style={{ padding: 16, borderRadius: 12, border: '1px solid var(--color-border)', background: 'var(--color-bg)' }}>
      <p style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>Patrocinado</p>
      <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{direccion}</p>
      <p style={{ margin: '4px 0 0', fontSize: 18, lineHeight: 1.35, fontWeight: 600, color: 'var(--chip-primary-fg)', overflowWrap: 'anywhere' }}>{llenos(borrador.titulos).slice(0, 2).join(' | ')}</p>
      <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.5, overflowWrap: 'anywhere' }}>{llenos(borrador.descripciones).slice(0, 2).join(' ')}</p>
    </div>
  )
}

function Lugares({ elegidos, onCambio, sugerido }: { elegidos: Lugar[]; onCambio: (l: Lugar[]) => void; sugerido: string | null }) {
  const [buscado, setBuscado] = useState(sugerido ?? '')
  const [resultado, setResultado] = useState<{ para: string; lugares: Lugar[]; error: string | null } | null>(null)
  const limpio = buscado.trim()

  useEffect(() => {
    if (limpio.length < 3) return
    let cancelado = false
    const reloj = setTimeout(() => {
      panelLugaresGoogle(limpio)
        .then((lugares) => { if (!cancelado) setResultado({ para: limpio, lugares, error: null }) })
        .catch((e) => { if (!cancelado) setResultado({ para: limpio, lugares: [], error: texto(e, 'No pudimos buscar') }) })
    }, 400)
    return () => { cancelado = true; clearTimeout(reloj) }
  }, [limpio])

  const agregar = (l: Lugar) => { onCambio([...elegidos, l]); setBuscado('') }
  const listo = resultado?.para === limpio && limpio.length >= 3 ? resultado : null
  const opciones = [...(listo?.lugares ?? []), ARGENTINA].filter((l) => !elegidos.some((x) => x.id === l.id))

  return (
    <div style={{ ...columna, gap: 10 }}>
      <label style={etiqueta}>
        ¿Dónde está la gente que te busca?
        <input value={buscado} onChange={(e) => setBuscado(e.target.value)} placeholder="Una ciudad, provincia o país" style={campo} />
        <span style={{ ...suave, fontWeight: 400 }}>También lo ven quienes buscan sobre ese lugar, como un turista que planea el viaje.</span>
      </label>
      {elegidos.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {elegidos.map((l) => (
            <li key={l.id}>
              <button type="button" aria-label={`Sacar ${l.nombre}`} onClick={() => onCambio(elegidos.filter((x) => x.id !== l.id))} style={{ ...secundario, background: 'var(--color-primary-bg)', color: 'var(--chip-primary-fg)' }}>
                {l.nombre} <X size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {elegidos.length < 10 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {opciones.map((l) => <button key={l.id} type="button" onClick={() => agregar(l)} style={secundario}>{l.nombre}</button>)}
        </div>
      )}
      <p role="status" style={{ ...suave, margin: 0 }}>{listo?.error ?? (listo && listo.lugares.length === 0 ? 'Google no conoce ese lugar. Probá con la ciudad más cercana.' : '')}</p>
    </div>
  )
}
