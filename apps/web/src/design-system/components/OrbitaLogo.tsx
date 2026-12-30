// ─── OrbitaLogo ──────────────────────────────────────────────────────────────
// El logo de Órbita, el del home: el planeta con su anillo y el satélite dando
// la vuelta. Es el ÚNICO dibujo del logo: lo usan el menú, las pantallas de
// carga (PageLoader, Loader, Cargando) y el comprobante, y es el que se copia en
// los correos (mail.service.ts), en public/logo.svg y en los videos. No dibujar
// otro ni una variante: si hace falta en otro color, sumar un `tono` acá.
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

/** `tema`: con los colores de la tienda (nunca azul de Órbita en el sitio de un negocio). `blanco`: sobre un fondo de color. */
type Tono = 'marca' | 'tema' | 'blanco'
const COLORES: Record<Tono, { anillo: string; planeta: string; brillo: string; satelite: string; brilloSatelite: string }> = {
  marca: { anillo: 'rgba(59,130,246,0.4)', planeta: 'var(--color-primary, #3b82f6)', brillo: 'rgba(59,130,246,0.45)', satelite: '#93c5fd', brilloSatelite: 'rgba(147,197,253,0.8)' },
  tema: {
    anillo: 'color-mix(in srgb, var(--color-primary) 40%, transparent)', planeta: 'var(--color-primary)', brillo: 'color-mix(in srgb, var(--color-primary) 45%, transparent)',
    satelite: 'color-mix(in srgb, var(--color-primary) 55%, var(--color-bg))', brilloSatelite: 'color-mix(in srgb, var(--color-primary) 40%, transparent)',
  },
  blanco: { anillo: 'rgba(255,255,255,0.55)', planeta: '#fff', brillo: 'transparent', satelite: '#fff', brilloSatelite: 'transparent' },
}

/** Dónde está el satélite, en grados desde arriba hacia la derecha: medido sobre public/icon-512.png. */
const INCLINACION = 40

/** `cargando`: es una espera, así que gira también adentro de la app (termina sola, no gasta batería). */
export function OrbitaLogo({ size = 40, animated = true, tono = 'marca', cargando = false, style }: { size?: number; animated?: boolean; tono?: Tono; cargando?: boolean; style?: CSSProperties }) {
  const enLaApp = useEnApp()
  const gira = animated && (cargando || !enLaApp)
  const c = COLORES[tono]
  const anillo = Math.max(1, Math.round(size * 0.035))
  // Más chico que en el header (26px) se achica parejo: con un mínimo fijo, el
  // satélite quedaba tan grande como el planeta y parecía otro logo.
  const sat = size < 26 ? (size * 5) / 26 : Math.max(5, Math.round(size * 0.17))
  return (
    <span aria-hidden="true" style={{ position: 'relative', width: size, height: size, display: 'inline-block', flexShrink: 0, ...style }}>
      <style>{`@keyframes orbitaLogoSpin { from { transform: rotate(${INCLINACION}deg); } to { transform: rotate(${INCLINACION + 360}deg); } }`}</style>
      {/* Anillo de la órbita */}
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `${anillo}px solid ${c.anillo}`, boxSizing: 'border-box' }} />
      {/* Planeta */}
      <span style={{
        position: 'absolute', left: '50%', top: '50%',
        width: size * 0.34, height: size * 0.34, borderRadius: '50%',
        background: c.planeta, transform: 'translate(-50%,-50%)',
        boxShadow: `0 0 ${Math.round(size * 0.3)}px ${c.brillo}`,
      }} />
      {/* Satélite en órbita */}
      <span style={{ position: 'absolute', inset: 0, transform: `rotate(${INCLINACION}deg)`, animation: gira ? 'orbitaLogoSpin 3.2s linear infinite' : undefined }}>
        <span style={{
          position: 'absolute', top: -Math.round(sat / 2 - anillo / 2), left: '50%',
          width: sat, height: sat, borderRadius: '50%',
          background: c.satelite, transform: 'translateX(-50%)',
          boxShadow: `0 0 8px ${c.brilloSatelite}`,
        }} />
      </span>
    </span>
  )
}
