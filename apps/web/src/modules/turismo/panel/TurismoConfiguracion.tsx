// Panel Admin → Configuración compacta exclusiva para el rubro Turismo.
// Reemplaza las 12 pantallas de e-commerce por una sola pantalla clara con lo
// esencial: nombre, logo, número de WhatsApp para consultas, ciudad base,
// horario e Instagram.

import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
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
import { horarioDelNegocio, limpiarTelefonoWhatsapp, telefonoCompleto, telefonoLegible } from '../tipos'
import { ANCLA_GOOGLE_ADS, ConversionGoogle } from './ConversionGoogle'

const AVISO_TELEFONO = 'Revisá el número de WhatsApp: escribilo con el código de área (por ejemplo 3757 61-4539). Si no es de Argentina, empezá con + y el código del país.'

export default function TurismoConfiguracion() {
  const vieneDeResultados = useRouter().asPath.endsWith(`#${ANCLA_GOOGLE_ADS}`)
  const [nombre, setNombre] = useState('')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [whatsapp, setWhatsapp] = useState('')
  const [ciudad, setCiudad] = useState('')
  const [branchId, setBranchId] = useState<string | null>(null)
  const [horario, setHorario] = useState('')
  const [instagram, setInstagram] = useState('')
  const [cargando, setCargando] = useState(true)
  const [falloCarga, setFalloCarga] = useState(false)
  const [intento, setIntento] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [subiendoLogo, setSubiendoLogo] = useState(false)
  const [guardadoOk, setGuardadoOk] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const telefonoRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let cancelado = false
    Promise.all([
      panelGetBusiness(),
      panelGetBusinessConfig(),
      panelGetAppearance(),
      panelListBranches(),
    ])
      .then(([biz, cfg, app, branches]) => {
        if (cancelado) return
        setNombre(app?.storeName || biz?.name || '')
        setLogoUrl(app?.logoUrl ?? null)
        setWhatsapp(cfg?.whatsapp ?? '')
        setHorario(horarioDelNegocio(cfg?.scheduleText))
        setInstagram(cfg?.instagram ?? '')
        const principal = branches.find((b) => b.isDefault) ?? branches[0] ?? null
        if (principal) {
          setBranchId(principal.id)
          setCiudad(principal.address ?? '')
        }
      })
      // Con los campos vacíos, guardar borraría el teléfono y el horario que ya estaban.
      .catch(() => { if (!cancelado) setFalloCarga(true) })
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [intento])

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
    if (!telefonoCompleto(whatsapp)) {
      setError(AVISO_TELEFONO)
      telefonoRef.current?.focus()
      return
    }
    setGuardando(true)
    setError(null)
    setGuardadoOk(false)
    try {
      const limpioNombre = nombre.trim()
      const numero = limpiarTelefonoWhatsapp(whatsapp)
      // El «+» deja claro que ya tiene el código de país.
      const telefono = numero.startsWith('549') ? numero : `+${numero}`
      await Promise.all([
        limpioNombre ? updateBusiness({ name: limpioNombre }) : Promise.resolve(),
        limpioNombre ? panelUpdateAppearance({ storeName: limpioNombre }) : Promise.resolve(),
        panelUpdateBusinessConfig({
          whatsapp: telefono,
          scheduleText: horario.trim(),
          instagram: instagram.trim(),
        }),
        branchId ? panelUpdateBranch(branchId, { address: ciudad.trim() }) : Promise.resolve(),
      ])
      setWhatsapp(telefono)
      setGuardadoOk(true)
      setTimeout(() => setGuardadoOk(false), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar los cambios')
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) {
    return <Cargando forma="pagina" texto="Buscando tus datos" />
  }
  if (falloCarga) {
    return (
      <div role="alert" style={{ maxWidth: 740, margin: '0 auto', padding: '40px 20px', textAlign: 'center', color: 'var(--color-text)' }}>
        <p style={{ margin: '0 0 16px', fontSize: 16 }}>No pudimos cargar tus datos.</p>
        <button
          type="button"
          onClick={() => { setFalloCarga(false); setCargando(true); setIntento((n) => n + 1) }}
          style={{ minHeight: 44, padding: '0 20px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: 14.5, fontWeight: 600, cursor: 'pointer' }}
        >
          Probar de nuevo
        </button>
      </div>
    )
  }

  const numeroIncompleto = whatsapp.trim() !== '' && !telefonoCompleto(whatsapp)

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
              ref={telefonoRef}
              required
              type="tel"
              maxLength={30}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Ej: 3757 61-4539"
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14.5 }}
            />
            <span style={{ fontSize: 13, fontWeight: 400, lineHeight: 1.5, color: numeroIncompleto ? 'var(--chip-error-fg)' : 'var(--color-muted)' }}>
              {numeroIncompleto
                ? 'Falta algo: escribilo con el código de área. Si no es de Argentina, empezá con + y el código del país.'
                : whatsapp.trim()
                  ? `En tu página se ve: ${telefonoLegible(whatsapp)}. Todos los botones abren este chat.`
                  : 'Escribilo con el código de área, como lo dirías por teléfono. Todos los botones abren este chat.'}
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
              placeholder="Ej: Todos los días de 6 a 22"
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

      <ConversionGoogle abierta={vieneDeResultados} />
    </div>
  )
}
