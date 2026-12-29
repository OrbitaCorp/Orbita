import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import { Check, AlertTriangle, ArrowRight } from 'lucide-react'
import { tenantUrl, sesionViajaASubdominios } from '@/lib/tenant'
import { esDePos } from '@/lib/reservas/destinoPanel'
import { useOnboardingStore } from '@/modules/onboarding/useOnboardingStore'
import { borrarAlta } from '@/modules/onboarding/alta/estadoAlta'
import { pixelEvento } from '@/lib/analytics/metaPixel'

// Pantalla a la que MercadoPago devuelve al dueño después de pagar (o no) el
// beneficio de bienvenida — un Checkout Pro de pago único (ver
// SubscriptionsService.startCheckoutPending), NO una preapproval.
//
// La URL trae `external_reference` (nuestra propia referencia PEND-..., la
// misma que se le puso a la Preference al crearla), pero NO se toma como
// prueba de pago: se manda al BFF /api/onboarding/confirm-payment, que llama
// al backend server-a-server — el backend busca el pago real por esa
// referencia y, recién si está aprobado, crea la cuenta (Business+Member) y
// publica el negocio (ver SubscriptionsService.confirmAndCreate). Pasa por un
// BFF (no por lib/api.ts directo) porque en este punto todavía no existe
// ninguna sesión: el backend devuelve un refreshToken nuevo que solo un
// server puede convertir en cookie httpOnly — el mismo patrón que
// /api/auth/google/exchange.
//
// OJO: esta pantalla es SOLO para el alta nueva (confirma un PendingSignup).
// La vuelta de "activar mi plan" desde el panel usa pages/onboarding/plan-
// activado.tsx, que confirma una preapproval — no un PendingSignup, que ahí
// no existe (el negocio ya existe).

type Estado = 'verificando' | 'ok' | 'creada' | 'pendiente' | 'error'

export default function PagoRetornoPage() {
  const router = useRouter()
  const resetWizard = useOnboardingStore(s => s.resetWizard)
  const [estado, setEstado] = useState<Estado>('verificando')
  const [mensaje, setMensaje] = useState('')
  const [subdominio, setSubdominio] = useState('')
  const [gratis, setGratis] = useState(false)
  // Los días gratis del alta (sin código): la pantalla dice hasta cuándo, no que hubo un código.
  const [prueba, setPrueba] = useState<{ dias: number; vence: string } | null>(null)
  const [businessId, setBusinessId] = useState('')
  const [esPos, setEsPos] = useState(false)
  // La confirmación borra el PendingSignup al consumirlo — un segundo llamado
  // con el mismo preapprovalId ya no encuentra nada que confirmar y devuelve
  // "no activado", que se vería como que el pago "no se confirma nunca". Este
  // guard evita disparar el fetch dos veces para el mismo id (p. ej. si
  // router.query cambia de referencia entre renders sin cambiar de valor).
  const confirmado = useRef<string | null>(null)

  useEffect(() => {
    if (!router.isReady) return

    // `external_reference` es lo que devuelve un Checkout Pro (el pago real
    // del beneficio de bienvenida) — es nuestra propia referencia PEND-...,
    // la misma que startCheckoutPending le puso a la Preference. Los otros
    // dos nombres son el link SINTÉTICO que arma el propio backend para un
    // alta gratis por código del 100% (nunca pasa por MP, así que no hay
    // ningún external_reference que MP pueda agregar — ver
    // SubscriptionsService.startCheckoutPending).
    const q = router.query
    const preapprovalId =
      (q.external_reference as string) ?? (q.preapproval_id as string) ?? (q.preapprovalId as string) ?? (q.id as string) ?? ''

    if (!preapprovalId) {
      setEstado('error')
      setMensaje('No recibimos la confirmación de MercadoPago. Si ya pagaste, escribinos y lo activamos a mano.')
      return
    }
    if (confirmado.current === preapprovalId) return
    confirmado.current = preapprovalId

    // Un alta gratis por código del 100% nunca pasa por MercadoPago (ver el
    // comentario de arriba de esta misma función) — se sabe desde el prefijo
    // del id SIN esperar la respuesta del backend, así que la pantalla de
    // "verificando" ya arranca con el texto correcto en vez de mostrar
    // "Confirmando con MercadoPago" para algo que nunca le pidió nada a MP.
    // Pedido explícito: para ese caso no hay nada que "confirmar".
    if (preapprovalId.startsWith('FREE-')) setGratis(true)

    ;(async () => {
      try {
        const res = await fetch('/api/onboarding/confirm-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preapprovalId }),
        })
        const data = (await res.json().catch(() => null)) as
          | { activated: boolean; subdomain?: string; businessId?: string; status?: string; free?: boolean; prueba?: { dias: number; vence: string } | null }
          | { error: string; message?: string }
          | null

        if (!res.ok || !data) {
          setEstado('error')
          setMensaje('No pudimos verificar el pago.')
          return
        }
        if ('error' in data) {
          setEstado('error')
          setMensaje(data.message ?? 'No pudimos verificar el pago.')
          return
        }
        if (data.activated) {
          setSubdominio(data.subdomain ?? '')
          setBusinessId(data.businessId ?? '')
          // Un alta con código del 100% no configura ningún débito: contarlo
          // como si lo hubiera hecho confunde y suena a que va a llegar un cobro.
          setGratis(!!data.free)
          if (data.prueba) setPrueba(data.prueba)
          setEstado('ok')
          // Alta completa: la conversión que miran los anuncios (metaPixel.ts).
          pixelEvento('CompleteRegistration', preapprovalId)
          const { rubro, subrubros } = useOnboardingStore.getState().wizard
          setEsPos(esDePos(rubro, subrubros))
          // Recién ACÁ, con el pago confirmado de verdad y la cuenta ya
          // creada, se limpia el wizard — antes se limpiaba en plan.tsx justo
          // antes de salir a MercadoPago (optimista, sin saber si iba a
          // pagar), y quien decidía no pagar y volvía con "atrás" perdía todo
          // lo cargado (ver el comentario en plan.tsx#pagar).
          resetWizard()
          borrarAlta()
        } else if (data.status === 'ya_creada') {
          // El webhook de MP llegó antes que el navegador y ya creó la cuenta;
          // acá no hay sesión que devolver (se la llevó el webhook). El pago
          // está acreditado: solo falta que entre con el mail y la contraseña
          // que eligió en el alta.
          setEstado('creada')
          pixelEvento('CompleteRegistration', preapprovalId)
          resetWizard()
          borrarAlta()
        } else if (preapprovalId.startsWith('FREE-')) {
          // No hay MercadoPago de por medio en este caso — si no se activó es
          // que el PendingSignup ya no estaba (doble click, o la pestaña
          // quedó abierta después de confirmarse en otra), no que un pago
          // esté "pendiente".
          setEstado('pendiente')
          setMensaje('No pudimos terminar de crear tu cuenta. Volvé a intentar desde el botón de abajo.')
        } else {
          // MP puede tardar en pasar de "pending" a "authorized".
          setEstado('pendiente')
          setMensaje(
            data.status === 'already_consumed_or_unknown' || data.status === 'unknown'
              ? 'No encontramos tu pago todavía. Si ya pagaste, escribinos y lo activamos a mano.'
              : `MercadoPago todavía no confirmó la suscripción (estado: ${data.status}).`,
          )
        }
      } catch {
        setEstado('error')
        setMensaje('No pudimos verificar el pago.')
      }
    })()
  }, [router.isReady, router.query])

  function irAlPanel() {
    // El panel vive en el subdominio de la tienda, pero solo se puede entrar
    // ahi si la sesion recien creada viaja hasta ese host. Donde no viaja (dev
    // con ROOT_DOMAIN=localhost) se usa la ruta legacy por id, en el mismo
    // host: mandarlo al subdominio ahi terminaba en la pantalla de login,
    // justo despues de haberse registrado.
    if (subdominio && sesionViajaASubdominios()) {
      window.location.href = tenantUrl(subdominio, '/panel')
      return
    }
    window.location.href = esPos ? '/panel/pos' : businessId ? `/admin/${businessId}/ventas/dashboard` : '/admin'
  }

  return (
    <div style={{
      minHeight: '100vh', background: 'var(--color-surface)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: 24, fontFamily: 'inherit',
    }}>
      <style>{`
        @keyframes prSpin  { to { transform: rotate(360deg) } }
        @keyframes prScale { from { opacity:0;transform:scale(0.5) } to { opacity:1;transform:scale(1) } }
      `}</style>

      <div style={{
        width: '100%', maxWidth: 440, padding: 36,
        background: 'var(--color-bg)', border: '1px solid var(--color-border)',
        borderRadius: 16, textAlign: 'center',
        boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
      }}>
        {estado === 'verificando' && (
          <>
            {/* El celeste de MP (#009EE3) es a propósito en el flujo pago: es
                literalmente lo que se está esperando. En un alta gratis no
                hay ningún MercadoPago de por medio (ver el comentario de
                arriba, startsWith('FREE-')) — usa el color propio del sitio
                para no insinuar una marca que no tiene nada que ver acá.
                Pedido explícito: para este caso no hay nada que "confirmar
                con MercadoPago", así que tampoco lo dice el texto de abajo. */}
            <div style={{
              width: 56, height: 56, margin: '0 auto 20px', borderRadius: '50%',
              border: `3px solid ${gratis ? 'var(--color-primary-bg)' : 'rgba(0,158,227,0.15)'}`,
              borderTopColor: gratis ? 'var(--color-primary)' : '#009EE3',
              animation: 'prSpin 0.85s linear infinite',
            }} />
            <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-text)', margin: '0 0 8px' }}>
              {gratis ? 'Creando tu espacio' : 'Verificando tu pago'}
            </h1>
            <p style={{ fontSize: 14, color: 'var(--color-muted)', margin: 0 }}>
              {gratis
                ? 'Estamos terminando de armar tu cuenta. No cierres esta ventana.'
                : 'Estamos confirmando la suscripción con MercadoPago. No cierres esta ventana.'}
            </p>
          </>
        )}

        {estado === 'ok' && (
          <>
            <div style={{
              width: 72, height: 72, margin: '0 auto 20px', borderRadius: '50%',
              background: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 8px 32px rgba(16,185,129,0.35)',
              animation: 'prScale 0.55s cubic-bezier(0.34,1.56,0.64,1)',
            }}>
              <Check size={36} color="white" strokeWidth={2.5} />
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-text)', margin: '0 0 8px' }}>
              {gratis ? '¡Tu espacio está listo!' : '¡Suscripción activa!'}
            </h1>
            <p style={{ fontSize: 14, color: 'var(--color-muted)', margin: '0 0 28px', lineHeight: 1.5 }}>
              {prueba
                ? `${esPos ? 'Ya podés abrir la caja.' : 'Ya está publicado.'} Tenés ${prueba.dias} días gratis, hasta el ${new Date(prueba.vence).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}. Antes te avisamos por mail.`
                : gratis
                ? 'Ya está publicado. Con tu código no se cobra nada, así que no hay ningún débito agendado.'
                : 'Tu espacio ya está publicado y el débito automático quedó configurado.'}
            </p>
            <button
              onClick={irAlPanel}
              className="ds-hover"
              style={{
                width: '100%', height: 50, borderRadius: 12, border: 'none',
                background: 'var(--color-primary)', color: 'white',
                fontSize: 15, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                boxShadow: '0 4px 16px rgba(37,99,235,0.30)',
              }}
            >
              Continuar al panel
              <ArrowRight size={16} strokeWidth={2} />
            </button>
          </>
        )}

        {estado === 'creada' && (
          <>
            <div style={{
              width: 72, height: 72, margin: '0 auto 20px', borderRadius: '50%',
              background: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 8px 32px rgba(16,185,129,0.35)',
              animation: 'prScale 0.55s cubic-bezier(0.34,1.56,0.64,1)',
            }}>
              <Check size={36} color="white" strokeWidth={2.5} />
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-text)', margin: '0 0 8px' }}>
              ¡Pago confirmado!
            </h1>
            <p style={{ fontSize: 14, color: 'var(--color-muted)', margin: '0 0 28px', lineHeight: 1.5 }}>
              Tu cuenta ya está creada y publicada. Iniciá sesión con el mail y la contraseña que elegiste para entrar a tu panel.
            </p>
            <button
              onClick={() => { window.location.href = '/login' }}
              className="ds-hover"
              style={{
                width: '100%', height: 50, borderRadius: 12, border: 'none',
                background: 'var(--color-primary)', color: 'white',
                fontSize: 15, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                boxShadow: '0 4px 16px rgba(37,99,235,0.30)',
              }}
            >
              Iniciar sesión
              <ArrowRight size={16} strokeWidth={2} />
            </button>
          </>
        )}

        {(estado === 'pendiente' || estado === 'error') && (
          <>
            <div style={{
              width: 64, height: 64, margin: '0 auto 20px', borderRadius: '50%',
              background: 'rgba(245,158,11,0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <AlertTriangle size={30} color="#D97706" strokeWidth={2} />
            </div>
            <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-text)', margin: '0 0 8px' }}>
              {estado === 'pendiente' ? 'Pago pendiente' : 'No pudimos confirmar el pago'}
            </h1>
            <p style={{ fontSize: 14, color: 'var(--color-muted)', margin: '0 0 28px', lineHeight: 1.5 }}>
              {mensaje}
            </p>
            <button
              onClick={() => router.reload()}
              className="ds-hover"
              style={{
                width: '100%', height: 46, borderRadius: 10,
                border: '1.5px solid var(--color-border)', background: 'var(--color-bg)',
                color: 'var(--color-text)', fontSize: 14, fontWeight: 600,
              }}
            >
              Volver a verificar
            </button>
          </>
        )}
      </div>
    </div>
  )
}
