// ─── OrbitaLogo ──────────────────────────────────────────────────────────────
// El logo de Órbita de verdad: el planeta con su anillo y el satélite dando
// la vuelta — el mismo dibujo de la pantalla de carga, que es la identidad
// original de la marca. Antes cada pantalla tenía su propio logo estático y
// distinto (un circulito recortado en el login, un cuadradito azul en el
// sidebar) y ninguno se parecía al de verdad.
//
// `animated` viene prendido: el satélite gira suave. Se puede apagar donde el
// movimiento moleste (impresiones, emails renderizados a imagen, etc.). Adentro
// de la app de Órbita no gira: es un giro que no termina nunca y hace que el
// teléfono redibuje la pantalla todo el tiempo, que es batería.
//
// Quieto, el satélite va inclinado a la derecha, como en el ícono de la marca
// (public/icon-512.png): nunca arriba en el medio.

import type { CSSProperties } from 'react'
import { useEnApp } from '@/lib/app/enApp'

/** Dónde está el satélite, en grados desde arriba hacia la derecha: medido sobre public/icon-512.png. */
const INCLINACION = 40

export function OrbitaLogo({ size = 40, animated = true, style }: { size?: number; animated?: boolean; style?: CSSProperties }) {
  const enLaApp = useEnApp()
  const gira = animated && !enLaApp
  const anillo = Math.max(1, Math.round(size * 0.035))
  // Más chico que en el header (26px) se achica parejo: con un mínimo fijo, el
  // satélite quedaba tan grande como el planeta y parecía otro logo.
  const sat = size < 26 ? (size * 5) / 26 : Math.max(5, Math.round(size * 0.17))
  return (
    <span aria-hidden="true" style={{ position: 'relative', width: size, height: size, display: 'inline-block', flexShrink: 0, ...style }}>
      <style>{`@keyframes orbitaLogoSpin { from { transform: rotate(${INCLINACION}deg); } to { transform: rotate(${INCLINACION + 360}deg); } }`}</style>
      {/* Anillo de la órbita */}
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `${anillo}px solid rgba(59,130,246,0.4)`, boxSizing: 'border-box' }} />
      {/* Planeta */}
      <span style={{
        position: 'absolute', left: '50%', top: '50%',
        width: size * 0.34, height: size * 0.34, borderRadius: '50%',
        background: 'var(--color-primary, #3b82f6)', transform: 'translate(-50%,-50%)',
        boxShadow: `0 0 ${Math.round(size * 0.3)}px rgba(59,130,246,0.45)`,
      }} />
      {/* Satélite en órbita */}
      <span style={{ position: 'absolute', inset: 0, transform: `rotate(${INCLINACION}deg)`, animation: gira ? 'orbitaLogoSpin 3.2s linear infinite' : undefined }}>
        <span style={{
          position: 'absolute', top: -Math.round(sat / 2 - anillo / 2), left: '50%',
          width: sat, height: sat, borderRadius: '50%',
          background: '#93c5fd', transform: 'translateX(-50%)',
          boxShadow: '0 0 8px rgba(147,197,253,0.8)',
        }} />
      </span>
    </span>
  )
}
