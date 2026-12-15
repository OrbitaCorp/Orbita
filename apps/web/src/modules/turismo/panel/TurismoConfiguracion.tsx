// Panel Admin → Configuración compacta exclusiva para el rubro Turismo.
// Reemplaza las 12 pantallas de e-commerce por una sola pantalla clara con lo
// esencial: nombre, logo, número de WhatsApp para consultas, ciudad base,
// horario e Instagram.

import { useEffect, useState } from 'react'
import { CheckCircle2, MapPin, MessageCircle, Save, Upload } from 'lucide-react'
import {
  panelGetBusiness,
  panelGetBusinessConfig,
  panelGetAppearance,
  panelListBranches,
  updateBusiness,
  panelUpdateBusinessConfig,
  panelUpdateAppearance,
  panelUpdateBranch,
  uploadLogo,
} from '@/lib/api'

export default function TurismoConfiguracion() {
  const [nombre, setNombre] = useState('')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [whatsapp, setWhatsapp] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [branchId, setBranchId] = useState<string | null>(null)
  const [horario, setHorario] = useState('')
  const [instagram, setInstagram] = useState('')
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [subiendoLogo, setSubiendoLogo] = useState(false)
  const [guardadoOk, setGuardadoOk] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false
    Promise.all([
      panelGetBusiness().catch(() => null),
      panelGetBusinessConfig().catch(() => null),
      panelGetAppearance().catch(() => null),
      panelListBranches().catch(() => []),
    ])
      .then(([biz, cfg, app, branches]) => {
        if (cancelado) return
        setNombre(app?.storeName || biz?.name || '')
        setLogoUrl(app?.logoUrl ?? null)
        setWhatsapp(cfg?.whatsapp ?? '')
        setHorario(cfg?.scheduleText ?? 'Todos los días · 24 hs')
        setInstagram(cfg?.instagram ?? '')
        const principal = branches.find((b) => b.isDefault) ?? branches[0] ?? null
        if (principal) {
          setBranchId(principal.id)
          setCiudad(principal.address ?? '')
        }
      })
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [])

  const handleSubirLogo = async (file: File) => {
    setSubiendoLogo(true)
    setError(null)
    try {
      const res = await uploadLogo(file, file.name)
      setLogoUrl(res.logoUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos subir el logo')
    } finally {
      setSubiendoLogo(false)
    }
  }

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    setError(null)
    setGuardadoOk(false)
    try {
      const limpioNombre = nombre.trim()
      await Promise.all([
        limpioNombre ? updateBusiness({ name: limpioNombre }) : Promise.resolve(),
        limpioNombre ? panelUpdateAppearance({ storeName: limpioNombre }) : Promise.resolve(),
        panelUpdateBusinessConfig({
          whatsapp: whatsapp.trim(),
          scheduleText: horario.trim(),
          instagram: instagram.trim(),
        }),
        branchId ? panelUpdateBranch(branchId, { address: ciudad.trim() }) : Promise.resolve(),
      ])
      setGuardadoOk(true)
      setTimeout(() => setGuardadoOk(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar los cambios')
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) {
    return <div style={{ padding: 24, color: 'var(--color-muted)' }}>Cargando configuración...</div>
  }

  return (
    <div style={{ maxWidth: 740, margin: '0 auto', padding: '8px 4px 40px', color: 'var(--color-text)' }}>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Mi negocio y WhatsApp</h1>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)' }}>
          Solo los datos esenciales que aparecen en tu página y adonde llegan las consultas de tus pasajeros.
        </p>
      </div>

      {error && (
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', border: '1px solid var(--color-error)', color: 'var(--chip-error-fg)', fontSize: 13.5, marginBottom: 16 }}>
          {error}
        </div>
      )}
      {guardadoOk && (
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', color: 'var(--chip-success-fg)', fontSize: 13.5, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} /> Cambios guardados correctamente.
        </div>
      )}

      <form onSubmit={handleGuardar} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Identidad */}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-card)', borderRadius: 14, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <strong style={{ fontSize: 15.5 }}>Identidad visible</strong>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" style={{ width: 64, height: 64, borderRadius: 14, objectFit: 'cover', border: '1px solid var(--color-border)' }} />
            ) : (
              <div style={{ width: 64, height: 64, borderRadius: 14, background: 'var(--color-primary)', color: 'var(--color-on-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 20 }}>
                {(nombre || 'TU').slice(0, 2).toUpperCase()}
              </div>
            )}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 14px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <Upload size={15} />
              <span>{subiendoLogo ? 'Subiendo...' : logoUrl ? 'Cambiar logo' : 'Subir logo (opcional)'}</span>
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleSubirLogo(f); e.target.value = '' }}
              />
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, fontWeight: 600 }}>
            Nombre de tu servicio *
            <input
              required
              maxLength={80}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej: Destino Iguazú"
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14.5 }}
            />
          </label>
        </div>

        {/* Contacto directo */}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-card)', borderRadius: 14, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <strong style={{ fontSize: 15.5 }}>WhatsApp y ubicación</strong>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, fontWeight: 600 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <MessageCircle size={15} style={{ color: 'var(--color-success)' }} /> Número de WhatsApp para consultas *
            </span>
            <input
              required
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Ej: 5493757614539"
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14.5 }}
            />
            <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--color-muted)' }}>
              Incluí código de país y área (ej. 5493757...). Todos los botones y el cotizador abren este chat.
            </span>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, fontWeight: 600 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <MapPin size={14} /> Ciudad / Zona base
              </span>
              <input
                value={ciudad}
                onChange={(e) => setCiudad(e.target.value)}
                placeholder="Ej: Puerto Iguazú, Misiones"
                style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, fontWeight: 600 }}>
              Instagram (opcional)
              <input
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="Ej: @destino.iguazu"
                style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }}
              />
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, fontWeight: 600 }}>
            Disponibilidad / Horario (opcional)
            <input
              value={horario}
              onChange={(e) => setHorario(e.target.value)}
              placeholder="Ej: Atención 24/7 con reserva previa"
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }}
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={guardando}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '12px 22px', borderRadius: 10, border: 'none',
              background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            <Save size={16} />
            <span>{guardando ? 'Guardando...' : 'Guardar cambios'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
