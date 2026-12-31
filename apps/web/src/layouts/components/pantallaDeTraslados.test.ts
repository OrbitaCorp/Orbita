import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pantallaDeTraslados } from './pantallaDeTraslados'

describe('la pantalla que va con cada comentario', () => {
    it('se llama igual que en el menú de Traslados', () => {
        const menu = readFileSync(join(__dirname, 'Sidebar.tsx'), 'utf8').split('const MODULOS_TURISMO')[1].split('\nconst ')[0]
        const items = [...menu.matchAll(/label: '([^']+)'[^{}]*?seccion: '([^']+)'(?:, vista: '([^']+)')?/g)]
            // Un módulo con submenú abre la primera de sus pantallas: el nombre que vale es el de ella.
            .filter(([, label]) => label !== 'Configuración' && label !== 'Lista de destinos')
        expect(items.length).toBeGreaterThan(10)
        for (const [, label, seccion, vista] of items) expect(pantallaDeTraslados(seccion, vista), label).toBe(label)
    })

    it('una pantalla que no conoce no queda sin nombre', () => {
        expect(pantallaDeTraslados('otra')).toBe('Panel')
        expect(pantallaDeTraslados('configuracion', 'otra')).toBe('Mi negocio y WhatsApp')
    })
})
