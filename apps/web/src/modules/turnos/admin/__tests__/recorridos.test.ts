import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RUBROS_TURNOS, esSalud, pideSena } from '../../datos'
import { funcionesDe } from '../avanzado/datosAvanzado'
import { SUBS_CONFIG } from '../configuracion/datos'
import { ESCENAS_AGENDA } from '../DibujosAgenda'
import { CLAVES_DE_FORMULARIO, DUENO, recorridoTurnosDe, type QuienMira } from '../recorridos'
import { seccionesVisibles } from '../secciones'

const SRC = fileURLToPath(new URL('../../../../', import.meta.url))
const archivosDe = (ruta: string): string[] => (statSync(ruta).isDirectory()
  ? readdirSync(ruta).filter(n => n !== '__tests__').flatMap(n => archivosDe(join(ruta, n)))
  : /\.tsx?$/.test(ruta) ? [ruta] : [])

// Las pantallas del panel de Turnos y las que comparte con Tienda. Los propios textos del tutorial no cuentan.
const PANTALLAS = ['modules/turnos/admin', 'modules/turnos/datos/equipo.ts', 'modules/ventas/panel/facturacion', 'components/facturacion', 'modules/ventas/panel/configuracion/Dominios.tsx']
const fuente = PANTALLAS.flatMap(p => archivosDe(join(SRC, p)))
  .filter(f => !/[\\/](recorridos\.ts|TutorialTurnos\.tsx|primerosPasos\.ts|PrimerosPasosTurnos\.tsx)$/.test(f))
  .map(f => readFileSync(f, 'utf8')).join('\n')

const MIRADAS: Record<string, QuienMira> = {
  dueño: DUENO,
  'atiende solo': { ...DUENO, sinInvitar: true, solo: true },
  've lo suyo': { ...DUENO, propiaAgenda: true, propiasGanancias: true, puedeLiquidar: false },
  'solo mira': { ...DUENO, puedeAgendar: false, puedeLiquidar: false },
}

const pantallasDe = (r: (typeof RUBROS_TURNOS)[number]) => [
  ...seccionesVisibles(r.modo, () => 'todo').filter(v => v !== 'configuracion'),
  ...SUBS_CONFIG.map(s => `configuracion/${s.id}`),
  ...funcionesDe(r, true).map(f => `avanzado/${f.id}`),
]

describe.each(RUBROS_TURNOS)('tutoriales de $key', r => {
  const claves = [...pantallasDe(r), ...CLAVES_DE_FORMULARIO]

  it('cada módulo, pestaña, función y formulario tiene el suyo', () => {
    expect(claves.filter(c => !recorridoTurnosDe(c, r))).toEqual([])
  })

  it.each(Object.entries(MIRADAS))('%s: pocos pasos, cortos y con las palabras del rubro', (_, quien) => {
    for (const clave of claves) {
      const t = recorridoTurnosDe(clave, r, quien)!
      expect(t.pasos.length, clave).toBeGreaterThan(0)
      expect(t.pasos.length, clave).toBeLessThanOrEqual(6)
      for (const p of t.pasos) {
        expect(p.titulo.length, `${clave}: ${p.titulo}`).toBeLessThanOrEqual(32)
        expect(p.texto.length, `${clave}: ${p.texto}`).toBeLessThanOrEqual(125)
        const dicho = `${p.titulo} ${p.texto}`
        expect(dicho, clave).not.toMatch(esSalud(r) ? /\bclientes?\b/i : /\bpacientes?\b/i)
        if (!pideSena(r) && clave !== 'reglas' && clave !== 'pagos' && clave !== 'avanzado/faltas') expect(dicho, clave).not.toMatch(/\bseñas?/i)
        if (p.alTocar) expect(CLAVES_DE_FORMULARIO as readonly string[], `${clave} → ${p.alTocar}`).toContain(p.alTocar)
      }
    }
  })
})

describe('el tutorial de la agenda se ve, no solo se lee', () => {
  const [peluqueria] = RUBROS_TURNOS
  it.each(Object.entries(MIRADAS))('%s: cada paso tiene su dibujo', (_, quien) => {
    const dibujos = recorridoTurnosDe('agenda', peluqueria, quien)!.pasos.map(p => p.dibujo)
    expect(dibujos.every(d => (ESCENAS_AGENDA as readonly (string | undefined)[]).includes(d))).toBe(true)
    expect(new Set(dibujos).size).toBe(dibujos.length)
  })
})

describe('lo que señalan existe en las pantallas', () => {
  const vistos = new Set<string>()
  for (const r of RUBROS_TURNOS) for (const quien of Object.values(MIRADAS)) for (const clave of [...pantallasDe(r), ...CLAVES_DE_FORMULARIO]) {
    for (const { donde } of recorridoTurnosDe(clave, r, quien)?.pasos ?? []) {
      if (donde) vistos.add('ayuda' in donde ? `data-ayuda="${donde.ayuda}"` : 'boton' in donde ? donde.boton : donde.texto)
    }
  }
  it.each([...vistos])('%s', v => { expect(fuente.includes(v) || fuente.includes(v.replace(/^data-ayuda="(.+)"$/, "'data-ayuda': '$1'")), `ninguna pantalla muestra «${v}»`).toBe(true) })
  it.each(CLAVES_DE_FORMULARIO)('el formulario %s ofrece su guía', c => { expect(fuente).toContain(`<VerTutorial clave="${c}" />`) })
})
