// Orbi en WhatsApp en un negocio de Turnos: lo que se ve en cada estado.
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { WhatsappBotEstado } from '@/lib/api'
import { TarjetaOrbi } from '../configuracion/OrbiTurnos'

const bot = (extra: Partial<WhatsappBotEstado> = {}) => ({
  disponible: true, conectado: true, enabled: false, modo: 'TODOS', instrucciones: null, topeCreditos: null,
  tomaPedidos: false, maxUnidades: 10, maxMonto: 200000, pedidos: { disponible: false },
  cupo: { mes: '2026-12', usados: 120, total: 2000, limite: 2000, porcentaje: 6 },
  modalidad: 'CONVERSACIONAL', menuEstilo: 'LISTA', bienvenida: null, bienvenidaPorDefecto: '', menuOpciones: [], ...extra,
}) as WhatsappBotEstado

type Props = ComponentProps<typeof TarjetaOrbi>
const nada = () => {}
const html = (p: Partial<Props>) => renderToStaticMarkup(createElement(TarjetaOrbi, {
  estado: { caso: 'listo', bot: bot() }, instrucciones: '', guardando: false, onPrender: nada, onInstrucciones: nada, onGuardarInstrucciones: nada, onReintentar: nada, ...p,
}))
const texto = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Orbi en WhatsApp en Turnos', () => {
  it('apagado: se puede prender, dice qué hace y qué no, y cuánto cupo va', () => {
    const h = html({})
    const t = texto(h)
    expect(t).toContain('Apagado')
    expect(h).toMatch(/role="switch" aria-checked="false"/)
    for (const s of ['Saca el turno él mismo', 'solo los turnos que esa persona sacó por WhatsApp', 'notas de voz', 'te avisa por email', 'app WhatsApp Business', 'Usaste 120 de 2.000 créditos (6%)']) expect(t).toContain(s)
  })

  it('prendido: lo dice y el interruptor está prendido', () => {
    const h = html({ estado: { caso: 'listo', bot: bot({ enabled: true }) } })
    expect(texto(h)).toContain('Contestando')
    expect(h).toMatch(/role="switch" aria-checked="true"/)
  })

  it('sin el Avanzado no se puede prender, y dice dónde sumarlo', () => {
    const h = html({ estado: { caso: 'listo', bot: bot({ disponible: false }) } })
    expect(texto(h)).toContain('es del Avanzado, que se suma a cualquier plan')
    expect(h).not.toContain('role="switch"')
  })

  it('las indicaciones se guardan solo si cambiaron', () => {
    expect(texto(html({ instrucciones: '' }))).not.toContain('Guardar indicaciones')
    expect(texto(html({ instrucciones: 'Los sábados solo con turno.' }))).toContain('Guardar indicaciones')
    expect(texto(html({ estado: { caso: 'listo', bot: bot({ instrucciones: 'Hola' }) }, instrucciones: 'Hola' }))).not.toContain('Guardar indicaciones')
  })

  it('cargando o con error: lo dice, y el error se puede reintentar', () => {
    expect(html({ estado: { caso: 'cargando' } })).toContain('aria-busy="true"')
    const t = texto(html({ estado: { caso: 'error', mensaje: 'Sin conexión.' } }))
    expect(t).toContain('Sin conexión.')
    expect(t).toContain('Reintentar')
  })
})
