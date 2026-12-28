// Recordatorios y mensajes: las tres partes de la pantalla, y que lo cerrado no esté escrito de más.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { rubroPorKey } from '../../datos'
import Mensajes from '../configuracion/Mensajes'

type Props = Parameters<typeof Mensajes>[0]
const ver = (o: Partial<Props> = {}) => renderToStaticMarkup(createElement(Mensajes, { rubro: rubroPorKey('barberia'), avisar: () => {}, turnosHoy: [], nombreDe: () => 'Ana', onAbrir: () => {}, ...o } as Props))
const real = {
  negocio: 'Mi barbería', plantillas: {}, enlaceReserva: () => 'https://x', onGuardar: async () => {}, recordatorio: { canal: 'NINGUNO', horas: 24 }, onRecordatorio: async () => {},
  avisos: {}, onAvisos: async () => {}, conEquipo: true, plantillaWhatsapp: async () => null,
} as unknown as Props['real']

it('en un negocio real: lo que sale solo, lo que mandás vos y tu número, cada uno aparte', () => {
  const h = ver({ real })
  const partes = [...h.matchAll(/class="tuc-parte" aria-label="([^"]+)"/g)].map(m => m[1])
  expect(partes).toEqual(['Avisos automáticos', 'Mensajes por WhatsApp', 'Tu WhatsApp'])
  expect(h.indexOf('Antes del turno')).toBeLessThan(h.indexOf('Pedir que confirme'))
  expect(h.indexOf('Después del turno')).toBeLessThan(h.indexOf('Gracias por venir</b>'))
  expect(h).toContain('A vos<small>3 de 3</small>')
})
it('cerrado, un mensaje no muestra su texto; sin recordatorio no se pregunta cuándo sale', () => {
  for (const h of [ver(), ver({ real })]) expect(h).not.toContain('<textarea')
  expect(ver({ real })).not.toContain('Cuándo sale')
  expect(ver({ real: { ...real, recordatorio: { canal: 'EMAIL', horas: 24 } } as Props['real'] })).toContain('Cuándo sale')
})
