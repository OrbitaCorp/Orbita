// La factura de un turno: qué se ve en cada estado.
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ArcaComprobante } from '@/lib/api'
import { VistaFactura } from '../FacturaTurno'

type Props = ComponentProps<typeof VistaFactura>
const comp = (extra: Partial<ArcaComprobante> = {}): ArcaComprobante => ({
  id: 'c1', orderId: null, reservaId: 't1', letra: 'C', esNotaDeCredito: false, numero: '00002-00000001', estado: 'AUTORIZADA', anulada: false,
  asociadoId: null, fecha: '2026-12-24', total: 8000, receptorNombre: null, cae: '76500000000001', caeVencimiento: '2027-01-03', mensaje: null, dePrueba: false, ...extra,
})
const datos = (extra: Partial<Props['datos']> = {}): Props['datos'] => ({
  activa: true, habilitada: true, condicionEmisor: 'MONOTRIBUTO', topeConsumidorFinal: 10_000_000, total: 8000, nombreSugerido: 'Ana', comprobantes: [], ...extra,
})
const html = (p: Partial<Props>) => renderToStaticMarkup(createElement(VistaFactura, { id: 't1', estado: 'completado', datos: datos(), trabajando: false, error: null, hacer: async () => {}, pdf: () => {}, ...p }))

describe('la factura en el detalle del turno', () => {
  it('solo aparece en un turno atendido con precio, o si ya hay algo emitido', () => {
    expect(html({})).toContain('Facturar')
    for (const estado of ['pendiente', 'confirmado', 'ausente', 'cancelado'] as const) expect(html({ estado }), estado).toBe('')
    expect(html({ datos: datos({ total: 0 }) })).toBe('')
    expect(html({ estado: 'cancelado', datos: datos({ comprobantes: [comp()] }) })).toContain('la factura sigue vigente')
  })

  it('emitida: número, CAE, PDF y anular, y ya no se factura de nuevo', () => {
    const h = html({ datos: datos({ comprobantes: [comp()] }) })
    for (const s of ['Factura C', '00002-00000001', '76500000000001', 'Descargar PDF', 'Anular con nota de crédito']) expect(h).toContain(s)
    expect(h).not.toContain('>Facturar<')
    expect(h).not.toContain('sin validez')
    expect(html({ datos: datos({ comprobantes: [comp({ dePrueba: true })] }) })).toContain('sin validez fiscal')
  })

  it('anulada: se puede volver a facturar y lo anterior queda a mano', () => {
    const h = html({ datos: datos({ comprobantes: [comp({ id: 'c2', esNotaDeCredito: true, asociadoId: 'c1' }), comp({ anulada: true })] }) })
    expect(h).toContain('>Facturar<')
    expect(h).toContain('(anulada)')
  })

  it('pendiente se reintenta, y un rechazo dice por qué y deja probar otra vez', () => {
    const p = html({ datos: datos({ comprobantes: [comp({ estado: 'PENDIENTE', numero: null, mensaje: 'ARCA no respondió.' })] }) })
    expect(p).toContain('Reintentar')
    expect(p).not.toContain('>Facturar<')
    const r = html({ datos: datos({ comprobantes: [comp({ estado: 'RECHAZADA', numero: null, mensaje: 'ARCA rechazó el comprobante' })] }) })
    expect(r).toContain('ARCA rechazó el comprobante')
    expect(r).toContain('>Facturar<')
  })

  it('sin el CUIT habilitado lo dice; con un total alto obliga a identificar', () => {
    expect(html({ datos: datos({ habilitada: false }) })).toContain('Falta que habilitemos tu CUIT')
    const opcion = 'Consumidor final, sin identificar'
    expect(html({ pasoInicial: 'emitir' })).toContain(opcion)
    const alto = html({ pasoInicial: 'emitir', datos: datos({ total: 10_000_000 }) })
    expect(alto).not.toContain(opcion)
    expect(alto).toContain('DNI')
  })
})
