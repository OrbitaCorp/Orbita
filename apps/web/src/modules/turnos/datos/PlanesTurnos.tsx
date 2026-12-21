// Los planes de Turnos: en el último paso del alta (pages/onboarding/plan.tsx) y en
// Configuración → Suscripción del panel de Turnos (SuscripcionTurnos.tsx),
// en lugar de las tarjetas Base / Base + Avanzado de Tienda.
//
// Una fila por plan con lo que el dueño ya sabe de su negocio (cuántos son,
// con las palabras de su rubro: "Hasta 5 barberos") y el precio a la derecha.
// Abajo, solo lo que suma el plan elegido: tres líneas en vez de tres listas,
// así entra todo sin scroll. Lo que tienen todos los planes va una sola vez.
// En el alta se pregunta solo el tamaño: el Avanzado se prueba gratis y se
// decide después, así que acá se lo nombra con su precio y nada más
// (`conAvanzado`). En Suscripción tiene su propia tarjeta.
// Mismos bordes, radios y colores que las tarjetas de Tienda de esa pantalla.
import { Check } from 'lucide-react'
import type { RubroTurnos } from '@/modules/turnos/datos'
import {
  INCLUYE_TODOS, NOMBRE_PLAN, PLANES_TURNOS, agendasTxt, avanzadoIncluido, grupoDeFamilia, paraQuien, planRecomendado, sumaDelPlan,
  type PlanTurnos, type PreciosTurnos,
} from '@/modules/turnos/datos/planes'

const fmt = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)

export function precioTurnos(rubro: RubroTurnos, precios: PreciosTurnos, plan: PlanTurnos): number {
  return precios[grupoDeFamilia(rubro.familia)][plan]
}

export function PlanesTurnos({ rubro, precios, elegido, onElegir, conRecomendado = true, conAvanzado = true, disabled = false }: {
  rubro: RubroTurnos
  precios: PreciosTurnos
  elegido: PlanTurnos
  onElegir: (p: PlanTurnos) => void
  /** En el panel (Suscripción) el negocio ya eligió: no hace falta marcar el recomendado. */
  conRecomendado?: boolean
  /** Contar abajo qué es el Avanzado y cuánto suma. */
  conAvanzado?: boolean
  disabled?: boolean
}) {
  const recomendado = conRecomendado ? planRecomendado(rubro) : null
  const anterior = PLANES_TURNOS[PLANES_TURNOS.indexOf(elegido) - 1]
  return (
    <>
      <div role="radiogroup" aria-label="Elegí tu plan" style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
        {PLANES_TURNOS.map(p => {
          const activo = p === elegido
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => onElegir(p)}
              disabled={disabled}
              className="ds-hover"
              style={{
                position: 'relative', display: 'flex', alignItems: 'center', gap: 12, width: '100%',
                textAlign: 'left', cursor: disabled ? 'default' : 'pointer', fontFamily: 'inherit',
                opacity: disabled && !activo ? 0.55 : 1,
                padding: '12px 14px', borderRadius: 14,
                border: `1.5px solid ${activo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: activo ? 'var(--color-primary-bg)' : 'var(--color-bg)',
              }}
            >
              {p === recomendado && (
                <span style={{
                  position: 'absolute', top: -9, right: 10,
                  fontSize: 9.5, fontWeight: 700, color: 'white',
                  background: 'var(--color-primary)', borderRadius: 999,
                  padding: '2px 8px', textTransform: 'uppercase', letterSpacing: '0.04em',
                }}>
                  Recomendado
                </span>
              )}
              <span aria-hidden style={{
                width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
                border: `1.5px solid ${activo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                display: 'grid', placeItems: 'center',
              }}>
                {activo && <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--color-primary)' }} />}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: 'var(--color-text)' }}>
                  {NOMBRE_PLAN[p]} <span style={{ fontWeight: 500, color: 'var(--color-body)' }}>· {agendasTxt(rubro, p)}</span>
                </span>
                <span style={{ display: 'block', fontSize: 11.5, color: 'var(--color-subtle)', marginTop: 2 }}>{paraQuien(rubro, p)}</span>
              </span>
              <span style={{ textAlign: 'right', flexShrink: 0 }}>
                <span style={{ display: 'block', fontSize: 17, fontWeight: 800, color: 'var(--color-text)' }}>{fmt(precioTurnos(rubro, precios, p))}</span>
                <span style={{ display: 'block', fontSize: 10.5, color: 'var(--color-subtle)' }}>por mes</span>
              </span>
            </button>
          )
        })}
      </div>

      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-body)', marginBottom: 7 }}>
        {anterior ? `Todo lo de ${NOMBRE_PLAN[anterior]}, y además:` : `Con ${NOMBRE_PLAN[elegido]} tenés:`}
      </div>
      <ul style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 12 }}>
        {sumaDelPlan(rubro, elegido).map(t => (
          <li key={t} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--color-body)' }}>
            <Check size={12} strokeWidth={2.5} color="#10B981" style={{ flexShrink: 0 }} />
            {t}
          </li>
        ))}
      </ul>
      <p style={{ fontSize: 11.5, color: 'var(--color-subtle)', margin: '0 0 16px', lineHeight: 1.5 }}>
        {INCLUYE_TODOS}
        {conAvanzado && !avanzadoIncluido(elegido) && <> El Avanzado (Orbi contestando tu WhatsApp y más) lo tenés en la prueba y después decidís si lo sumás, por {fmt(precios.avanzado)} más.</>}
      </p>
    </>
  )
}
