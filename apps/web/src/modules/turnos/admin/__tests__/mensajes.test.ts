// Recordatorios y mensajes: el chat en orden, quién manda cada uno, y que cerrado no haya nada escrito de más.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { rubroPorKey, type Turno } from '../../datos'
import Mensajes from '../configuracion/Mensajes'

type Props = Parameters<typeof Mensajes>[0]
const ver = (o: Partial<Props> = {}) => renderToStaticMarkup(createElement(Mensajes, { rubro: rubroPorKey('barberia'), avisar: () => {}, turnosHoy: [], nombreDe: () => 'Ana', onAbrir: () => {}, ...o } as Props))
const real = {
  negocio: 'Mi barbería', plantillas: {}, enlaceReserva: () => 'https://x', onGuardar: async () => {}, recordatorio: { canal: 'NINGUNO', horas: 24 }, onRecordatorio: async () => {},
  avisos: { duenoSemana: false }, onAvisos: async () => {}, conEquipo: true, plantillaWhatsapp: async () => null,
} as unknown as Props['real']
const con = (canal: string, horas: number) => ver({ real: { ...real, recordatorio: { canal, horas } } as Props['real'] })
const momentos = (h: string) => [...h.matchAll(/class="tuc-chat-cuando">([^<]+)/g)].map(m => m[1])

it('en un negocio real, los mensajes van en el orden en que llegan', () => {
  expect(momentos(ver({ real }))).toEqual(['Cuando reserva', 'Antes del turno', 'Antes del turno, solo', 'Después del turno', 'Si no vino', 'Si se cancela'])
  expect(momentos(con('EMAIL', 24))[2]).toBe('24 horas antes')
  expect(momentos(con('WHATSAPP', 48))[2]).toBe('2 días antes')
  expect(momentos(con('EMAIL', 5))[2]).toBe('5 horas antes')
})
it('el recordatorio apagado se ve apagado', () => {
  expect(ver({ real }).match(/data-sale="false"/g)).toHaveLength(1)
  expect(con('EMAIL', 24)).not.toContain('data-sale="false"')
})
it('los correos: cada uno prendido o apagado, a la vista', () => {
  const h = ver({ real })
  expect(h.match(/class="tuc-aviso" aria-pressed="true"/g)).toHaveLength(8)
  expect(h.match(/class="tuc-aviso" aria-pressed="false"/g)).toHaveLength(2)
})
it('hasta tocar un globo no hay nada para completar; hoy, solo si falta confirmar', () => {
  for (const h of [ver(), ver({ real })]) { expect(h).not.toContain('<textarea'); expect(h).not.toContain('mensajes-hoy') }
  const t = { id: 't1', clienteId: 'c', estado: 'pendiente', inicio: 600 } as Turno
  expect(ver({ real, turnosHoy: [t] })).toContain('Hoy falta confirmar uno.')
})
