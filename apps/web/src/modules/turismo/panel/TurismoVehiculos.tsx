// Panel → Vehículos, solo para el rubro Traslados: la flota que se ve en la página y en cada destino.
//
// Vive en las secciones de la página (`turismoVehiculo_0..11`), junto con lo de Mi Página. Por eso antes de guardar se
// vuelve a leer lo último: si no, guardar un auto pisaría lo que se cambió en otra pestaña o por WhatsApp con Orbi.

import { useEffect, useRef, useState } from 'react'
import { Car, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { panelGetAppearance, panelUpdateAppearance, panelUploadStorefrontImage } from '@/lib/api'
import { Cargando } from '@/design-system/reservas/Cargando'
import { MAX_VEHICULOS_TURISMO, leerFlotaDeSecciones, serializarFlotaTurismo, type VehiculoTurismo } from '../tipos'
import { traducirLoNuevo } from './PaginaEnIdiomas'

const campo: React.CSSProperties = {
  width: '100%', minHeight: 44, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)',
  background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 16, fontWeight: 400, fontFamily: 'inherit',
}
const etiqueta: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }
const primario: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 44, padding: '10px 18px', borderRadius: 10,
  border: 'none', background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14.5, fontWeight: 700, cursor: 'pointer',
}
const secundario: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, padding: '8px 14px', borderRadius: 10,
  border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
}

const nuevoVehiculo = (): VehiculoTurismo => ({
  id: `vehiculo-${Date.now()}`, nombre: '', foto: '', foto2: '', pasajeros: 4, valijas: 0, aire: false, detalle: '',
})

const resumen = (v: VehiculoTurismo) =>
  [
    v.pasajeros > 0 && `${v.pasajeros} ${v.pasajeros === 1 ? 'pasajero' : 'pasajeros'}`,
    v.valijas > 0 && `${v.valijas} ${v.valijas === 1 ? 'valija' : 'valijas'}`,
    v.aire && 'aire acondicionado',
  ].filter(Boolean).join(', ')

const texto = (e: unknown, si: string) => (e instanceof Error ? e.message : si)

export default function TurismoVehiculos() {
  const [flota, setFlota] = useState<VehiculoTurismo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<VehiculoTurismo | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    let cancelado = false
    panelGetAppearance()
      .then((a) => { if (!cancelado) setFlota(leerFlotaDeSecciones(a.homeTemplateData?.secciones)) })
      .catch((e) => { if (!cancelado) setError(texto(e, 'No pudimos cargar tus vehículos')) })
    return () => { cancelado = true }
  }, [])

  /** Aplica un cambio sobre lo último guardado. true si quedó publicado. */
  const guardar = async (cambio: (actual: VehiculoTurismo[]) => VehiculoTurismo[]): Promise<boolean> => {
    setGuardando(true)
    setError(null)
    try {
      const datos = (await panelGetAppearance()).homeTemplateData ?? {}
      const nueva = cambio(leerFlotaDeSecciones(datos.secciones))
      const guardada = await panelUpdateAppearance({
        homeTemplateData: { ...datos, secciones: serializarFlotaTurismo(datos.secciones, nueva) },
      })
      setFlota(leerFlotaDeSecciones(guardada.homeTemplateData?.secciones))
      traducirLoNuevo()
      return true
    } catch (e) {
      setError(texto(e, 'No se pudo guardar'))
      return false
    } finally {
      setGuardando(false)
    }
  }

  const guardarVehiculo = async (v: VehiculoTurismo) => {
    const ok = await guardar((actual) => (actual.some((x) => x.id === v.id) ? actual.map((x) => (x.id === v.id ? v : x)) : [...actual, v]))
    if (ok) setEditando(null)
  }

  const eliminar = async (v: VehiculoTurismo) => {
    if (!window.confirm(`¿Sacar "${v.nombre}" de tu página?`)) return
    await guardar((actual) => actual.filter((x) => x.id !== v.id))
  }

  const abrir = (v: VehiculoTurismo) => { setError(null); setEditando(v) }

  if (!flota) {
    return error
      ? <p role="alert" style={{ color: 'var(--chip-error-fg)' }}>{error}</p>
      : <Cargando forma="pagina" texto="Buscando tus vehículos" />
  }

  const lleno = flota.length >= MAX_VEHICULOS_TURISMO

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '8px 4px 40px', color: 'var(--color-text)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Vehículos</h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)' }}>Se ven en tu página y en cada destino.</p>
        </div>
        {flota.length > 0 && !lleno && (
          <button type="button" data-ayuda="turismo-nuevo-vehiculo" onClick={() => abrir(nuevoVehiculo())} style={primario}>
            <Plus size={17} aria-hidden="true" /> Agregar vehículo
          </button>
        )}
      </div>

      {error && !editando && (
        <p role="alert" style={{ margin: '0 0 16px', padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', color: 'var(--chip-error-fg)', fontSize: 14 }}>{error}</p>
      )}

      {flota.length === 0 ? (
        <div style={{ background: 'var(--color-surface)', border: '1px dashed var(--color-border-strong)', borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
          <Car size={32} aria-hidden="true" style={{ color: 'var(--color-muted)' }} />
          <p style={{ margin: '10px 0 0', fontWeight: 700, fontSize: 16 }}>Mostrá en qué viajan</p>
          <p style={{ margin: '6px auto 18px', maxWidth: 400, fontSize: 14, lineHeight: 1.5, color: 'var(--color-muted)' }}>
            Con una foto y cuántos entran alcanza. Si no cargás ninguno, esta parte no aparece en tu página.
          </p>
          <button type="button" data-ayuda="turismo-nuevo-vehiculo" onClick={() => abrir(nuevoVehiculo())} style={primario}>
            <Plus size={17} aria-hidden="true" /> Agregar vehículo
          </button>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 18 }}>
          {flota.map((v) => (
            <li key={v.id} style={{ display: 'flex', flexDirection: 'column', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 14, overflow: 'hidden' }}>
              <div style={{ aspectRatio: '4 / 3', background: 'var(--color-surface-alt)', display: 'grid', placeItems: 'center', color: 'var(--color-muted)' }}>
                {v.foto ? <img src={v.foto} alt={v.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <Car size={30} aria-hidden="true" />}
              </div>
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                <strong style={{ fontSize: 16.5 }}>{v.nombre}</strong>
                <span style={{ fontSize: 14, color: 'var(--color-muted)' }}>{resumen(v)}</span>
                <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 12 }}>
                  <button type="button" onClick={() => abrir(v)} style={{ ...secundario, flex: 1 }}><Pencil size={15} aria-hidden="true" /> Editar</button>
                  <button type="button" disabled={guardando} onClick={() => eliminar(v)} aria-label={`Sacar ${v.nombre}`} style={{ ...secundario, width: 44, padding: 0 }}><Trash2 size={16} aria-hidden="true" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {lleno && <p style={{ marginTop: 16, fontSize: 14, color: 'var(--color-muted)' }}>Llegaste a {MAX_VEHICULOS_TURISMO} vehículos, el máximo. Para sumar otro, sacá uno.</p>}

      {editando && (
        <Formulario
          key={editando.id}
          inicial={editando}
          esNuevo={!flota.some((x) => x.id === editando.id)}
          guardando={guardando}
          error={error}
          onError={setError}
          onGuardar={guardarVehiculo}
          onCerrar={() => { setError(null); setEditando(null) }}
        />
      )}
    </div>
  )
}

interface FormularioProps {
  inicial: VehiculoTurismo
  esNuevo: boolean
  guardando: boolean
  error: string | null
  onError: (e: string | null) => void
  onGuardar: (v: VehiculoTurismo) => void
  onCerrar: () => void
}

function Formulario({ inicial, esNuevo, guardando, error, onError, onGuardar, onCerrar }: FormularioProps) {
  const [v, setV] = useState(inicial)
  const [subiendo, setSubiendo] = useState<'foto' | 'foto2' | null>(null)
  const dialogo = useRef<HTMLDialogElement>(null)

  // <dialog> trae de fábrica el foco adentro y el cierre con Escape.
  useEffect(() => { dialogo.current?.showModal() }, [])

  const subir = async (file: File, cual: 'foto' | 'foto2') => {
    setSubiendo(cual)
    onError(null)
    try {
      const { url } = await panelUploadStorefrontImage(file, file.name)
      setV((prev) => ({ ...prev, [cual]: url }))
    } catch (e) {
      onError(texto(e, 'No se pudo subir la foto'))
    } finally {
      setSubiendo(null)
    }
  }

  const enviar = (e: React.FormEvent) => {
    e.preventDefault()
    if (!v.nombre.trim()) return onError('Escribí la marca y el modelo.')
    onGuardar(v)
  }

  const foto = (cual: 'foto' | 'foto2', titulo: string) => (
    <div>
      <span style={{ display: 'block', marginBottom: 6, fontSize: 14, fontWeight: 600 }}>{titulo}</span>
      <div style={{ position: 'relative' }}>
        <label className="veh-foto" style={{ display: 'grid', placeItems: 'center', aspectRatio: '4 / 3', borderRadius: 12, overflow: 'hidden', cursor: 'pointer', background: 'var(--color-surface-alt)', border: v[cual] ? '1px solid var(--color-border)' : '1.5px dashed var(--color-border-strong)', fontSize: 14, fontWeight: 600 }}>
          {subiendo === cual ? (
            <Cargando texto="Subiendo" />
          ) : v[cual] ? (
            <img src={v[cual]} alt={`${titulo}. Tocá para cambiarla`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><Upload size={16} aria-hidden="true" /> Subir foto</span>
          )}
          <input
            type="file"
            accept="image/*"
            aria-label={titulo}
            disabled={subiendo !== null}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void subir(f, cual); e.target.value = '' }}
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
          />
        </label>
        {v[cual] && subiendo !== cual && (
          <button type="button" aria-label={`Quitar ${titulo.toLowerCase()}`} onClick={() => setV({ ...v, [cual]: '' })} style={{ position: 'absolute', top: 6, right: 6, width: 36, height: 36, borderRadius: 999, border: 'none', background: 'rgba(0,0,0,0.68)', color: '#FFFFFF', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )

  const numero = (cual: 'pasajeros' | 'valijas', titulo: string, max: number) => (
    <label style={etiqueta}>
      {titulo}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={v[cual] || ''}
        onChange={(e) => setV({ ...v, [cual]: Math.min(max, Math.max(0, Math.trunc(Number(e.target.value)) || 0)) })}
        style={campo}
      />
    </label>
  )

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="veh-titulo"
      onCancel={(e) => { e.preventDefault(); if (!guardando) onCerrar() }}
      style={{ width: 'min(560px, calc(100vw - 24px))', maxHeight: '92dvh', margin: 'auto', padding: 22, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 18, background: 'var(--color-surface)', color: 'var(--color-text)' }}
    >
      <style>{`.veh-foto:focus-within { outline: 3px solid var(--color-primary); outline-offset: 2px; }`}</style>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 id="veh-titulo" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{esNuevo ? 'Nuevo vehículo' : 'Editar vehículo'}</h2>
        <button type="button" aria-label="Cerrar" disabled={guardando} onClick={onCerrar} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', border: 'none', background: 'none', color: 'inherit', cursor: 'pointer' }}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={enviar} style={{ display: 'grid', gap: 16 }}>
        <label style={etiqueta}>
          Marca y modelo
          <input value={v.nombre} maxLength={80} onChange={(e) => setV({ ...v, nombre: e.target.value })} placeholder="Chevrolet Spin" style={campo} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {foto('foto', 'Foto de afuera')}
          {foto('foto2', 'Foto de adentro')}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {numero('pasajeros', 'Pasajeros', 60)}
          {numero('valijas', 'Valijas', 60)}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={v.aire} onChange={(e) => setV({ ...v, aire: e.target.checked })} style={{ width: 20, height: 20 }} />
          Tiene aire acondicionado
        </label>
        <label style={etiqueta}>
          Algo más (opcional)
          <textarea rows={2} maxLength={200} value={v.detalle} onChange={(e) => setV({ ...v, detalle: e.target.value })} placeholder="Tiene butaca para chicos" style={{ ...campo, resize: 'vertical' }} />
        </label>
        {error && <p role="alert" style={{ margin: 0, fontSize: 14, color: 'var(--chip-error-fg)' }}>{error}</p>}
        <button type="submit" disabled={guardando || subiendo !== null} style={{ ...primario, opacity: guardando || subiendo ? 0.6 : 1 }}>
          {guardando ? 'Guardando' : 'Guardar vehículo'}
        </button>
      </form>
    </dialog>
  )
}
