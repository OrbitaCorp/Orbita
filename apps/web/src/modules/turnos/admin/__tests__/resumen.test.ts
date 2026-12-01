// La pantalla del Resumen: con los indicadores, mientras llegan, si fallan, y según quién mira.
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { rubroPorKey, type Recurso, type Turno } from '../../datos'
import type { Indicadores, Resumenes } from '../../datos/resumen'
import { fijarReloj, type Tramo } from '../../horario'
import ResumenDia from '../KPIs'

beforeEach(() => fijarReloj({ hoy: '2026-12-01', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))

const ind = (turnos: number, minutos: number, abiertos: number, ingresos: number, ausentes = 0): Indicadores => ({ turnos, minutos, abiertos, ingresos, ausentes })
const INDICADORES: Resumenes = {
  hoy: { a: ind(4, 120, 480, 40000, 1), b: ind(2, 60, 240, 22000) },
  mismoDiaPasado: { a: ind(3, 90, 480, 30000) },
  semana: { a: ind(21, 900, 1800, 210000, 2), b: ind(10, 300, 1200, 98000) },
  semanaPasada: { a: ind(17, 600, 1800, 171000) },
}
const recursos = [{ id: 'a', nombre: 'Martín', color: '#3B82F6' }, { id: 'b', nombre: 'Lucía', color: '#22C55E' }] as Recurso[]

const PARTIDO: Tramo[] = [[540, 780], [960, 1200]]

type Props = ComponentProps<typeof ResumenDia>
const html = (p: Partial<Props> = {}) => renderToStaticMarkup(createElement(ResumenDia, {
  negocio: 'Barbería Norte', saludo: 'Barbería Norte', rubro: rubroPorKey('barberia'), turnos: [] as Turno[], indicadores: INDICADORES, error: null,
  onReintentar: () => {}, enlaceReserva: () => 'https://norte.example/reserva', clientes: [], recursos, jornada: () => PARTIDO,
  duraciones: [30], puedeAgendar: true, verNumeros: true, onAbrir: () => {}, onIr: () => {}, onNuevo: () => {}, onCompartir: () => {}, ...p,
}))
/** El texto que se ve, sin etiquetas ni estilos. */
const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ')

describe('el Resumen', () => {
  it('muestra hoy y la semana sumando las agendas, y la ocupación de cada una', () => {
    const t = texto(html())
    expect(t).toContain('Semana del 30 de noviembre al 6 de diciembre')
    expect(t).toMatch(/Ocupación de hoy\s+25%/) // 180 de 720
    expect(t).toContain('3 h de 12 h')
    expect(t).toMatch(/Turnos 31 17/)
    expect(t).toMatch(/Ocupación 40% 33%/)
    expect(t).toMatch(/Ausencias 2 0/)
    expect(t).toMatch(/Ingresos estimados \$ ?308\.000 \$ ?171\.000/)
    expect(html()).toContain('Ocupación de Martín: 25%')
  })

  it('quien ve solo su agenda ve solo sus números; sin permiso, nada de plata', () => {
    const t = texto(html({ recursos: [recursos[1]], verNumeros: false }))
    expect(t).toMatch(/Turnos 10 0/)
    expect(t).toContain('Lucía')
    expect(t).not.toContain('Martín')
    expect(t).not.toMatch(/Ingresos|\$/)
  })

  it('mientras llegan no inventa ceros', () => {
    const h = html({ indicadores: null })
    expect(h).toContain('aria-busy="true"')
    expect(h).toContain('skel')
    expect(texto(h)).not.toMatch(/0%|Turnos 0|\$ ?0/)
    expect(texto(h)).not.toContain('Reintentar')
  })

  it('si fallan lo dice, ofrece reintentar y deja la raya en cada número', () => {
    const h = html({ indicadores: null, error: 'Sin conexión.' })
    expect(h).toContain('role="alert"')
    expect(texto(h)).toMatch(/No pudimos traer los indicadores\. Sin conexión\.\s+Reintentar/)
    expect(texto(h)).toMatch(/Turnos — —/)
    expect(h).not.toContain('aria-busy="true"')
    expect(texto(h)).not.toMatch(/0%/)
  })

  it('un día sin atención lo dice y no ofrece horarios', () => {
    const cerrado = { ...INDICADORES, hoy: { a: ind(0, 0, 0, 0), b: ind(0, 0, 0, 0) } }
    const t = texto(html({ indicadores: cerrado, jornada: () => [] }))
    expect(t).toContain('hoy no hay atención')
    expect(t).toContain('Hoy no atiende')
    expect(t).toContain('No queda tiempo libre')
    expect(t).not.toContain('Completo')
  })

  it('la tabla de la semana tiene título, columnas y filas para un lector de pantalla', () => {
    const h = html()
    expect(h).toContain('aria-labelledby="tu-res-semana"')
    expect(h.match(/scope="row"/g)).toHaveLength(4)
    expect(h.match(/scope="col"/g)).toHaveLength(3)
  })
})
