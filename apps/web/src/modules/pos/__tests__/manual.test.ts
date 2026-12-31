// El manual contra las pantallas: cada [[botón]] que nombra existe con ese nombre.
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { botonesQueFaltan } from '@/lib/manual/contrato'
import { botonesDelManual, manualDeModuloParaOrbi } from '@/lib/manual/modulos'
import { MANUAL_POS } from '../manual'

const PANEL = fileURLToPath(new URL('../admin', import.meta.url))
const KIT = fileURLToPath(new URL('../../../design-system/reservas', import.meta.url))

describe('manual del punto de venta', () => {
  it('cada botón que nombra existe en el panel', () => {
    const botones = botonesDelManual(MANUAL_POS)
    expect(botones.length).toBeGreaterThan(15)
    expect(botonesQueFaltan(botones, [PANEL, KIT])).toEqual([])
    expect(botonesQueFaltan(['Un botón que no existe'], [PANEL, KIT])).toHaveLength(1)
  })
  it('para Orbi: un tema por id y en texto plano', () => {
    const { temas } = manualDeModuloParaOrbi(MANUAL_POS)
    expect(new Set(temas.map(t => t.id)).size).toBe(temas.length)
    for (const t of temas) expect(t.texto).not.toMatch(/\*\*|\[\[|\]\]/)
  })
})
