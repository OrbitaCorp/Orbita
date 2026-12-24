// Los planes de Turnos en Configuración → Suscripción del panel de Turnos
// (SuscripcionTurnos.tsx), en lugar de las tarjetas Base / Base + Avanzado de
// Tienda. El Avanzado tiene su propia tarjeta ahí. En el alta el plan se elige
// con PlanDelAlta.tsx.
//
// Una fila por plan que arranca con lo que el dueño ya sabe de su negocio
// (cuántos atienden, con las palabras de su rubro: "Hasta 5 barberos"); el
// nombre del plan va abajo, chico.
import { Check } from 'lucide-react'
import type { RubroTurnos } from '@/modules/turnos/datos'
import {
  INCLUYE_TODOS, NOMBRE_PLAN, PLANES_TURNOS, grupoDeFamilia, sumaDelPlan, tamanoTxt, type PlanTurnos, type PreciosTurnos,
} from '@/modules/turnos/datos/planes'

const fmt = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n)

export function precioTurnos(rubro: RubroTurnos, precios: PreciosTurnos, plan: PlanTurnos): number {
  return precios[grupoDeFamilia(rubro.familia)][plan]
}

export function PlanesTurnos({ rubro, precios, elegido, onElegir, disabled = false }: {
  rubro: RubroTurnos
  precios: PreciosTurnos
  elegido: PlanTurnos
  onElegir: (p: PlanTurnos) => void
  disabled?: boolean
}) {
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
                display: 'flex', alignItems: 'center', gap: 12, width: '100%',
                textAlign: 'left', cursor: disabled ? 'default' : 'pointer', fontFamily: 'inherit',
                opacity: disabled && !activo ? 0.55 : 1,
                padding: '12px 14px', borderRadius: 14,
                border: `1.5px solid ${activo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: activo ? 'var(--color-primary-bg)' : 'var(--color-bg)',
              }}
            >
              <span aria-hidden style={{
                width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
                border: `1.5px solid ${activo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                display: 'grid', placeItems: 'center',
              }}>
                {activo && <span style={{ width: 9, height: 9, borderRadius: '50%', background: 'var(--color-primary)' }} />}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, color: 'var(--color-text)' }}>{tamanoTxt(rubro, p)}</span>
                <span style={{ display: 'block', fontSize: 12.5, lineHeight: 1.45, color: 'var(--color-body)', marginTop: 2 }}>
                  Plan {NOMBRE_PLAN[p]}
                </span>
              </span>
              <span style={{ textAlign: 'right', flexShrink: 0 }}>
                <span style={{ display: 'block', fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--color-text)' }}>{fmt(precioTurnos(rubro, precios, p))}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--color-body)' }}>por mes</span>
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
      <p style={{ fontSize: 11.5, color: 'var(--color-subtle)', margin: '0 0 16px', lineHeight: 1.5 }}>{INCLUYE_TODOS}</p>
    </>
  )
}
