import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, HOY, type Reserva } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { NuevaSerie } from '../../../datos/registros'
import Fijos, { alTerminar, desdeQueSirve, horariosPara, motivoDeSerie, precioDeLista, proximosDe } from '../Fijos'
import type { PropsModulo } from '../comunes'

const n = negocioDeEjemplo('canchas')
const s: NuevaSerie = { recursoId: 'u1', clienteNombre: 'Los de Nico', telefono: '', dia: 1, inicio: 21 * 60, fin: 22 * 60, desde: HOY }
const r = (id: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId: 'u1', clienteId: 'k1', estado: 'confirmada', creada: HOY, fecha: '2026-11-17', inicio: 1260, fin: 1320, extras: [], total: 45000, sena: 0, senaPagada: false, saldoPagado: false, pagado: 0, ...c })
const nada = () => Promise.resolve(null)
const props = (rubro: string, c: Partial<PropsModulo> = {}): PropsModulo => ({ negocio: negocioDeEjemplo(rubro), reservas: reservasDeEjemplo(rubro), clientes: CLIENTES, real: false, modulo: infoDeModulo(rubro, 'fijos'), registros: registrosDeEjemplo(rubro), crear: nada, cambiar: nada, borrar: nada, crearSerie: nada, terminarSerie: nada, onCambiarReserva: nada, onVerReserva: () => {}, ...c })

describe('las fechas de un fijo', () => {
  const turnos = [{ fecha: '2026-11-10', reservaId: 'vieja' }, { fecha: '2026-11-17', reservaId: 'a' }, { fecha: '2026-11-24', reservaId: 'b' }, { fecha: '2026-12-01', reservaId: 'c' }, { fecha: '2026-12-08', motivo: 'Ese horario ya está tomado.' }, { fecha: '2026-12-15', reservaId: 'no-esta' }]
  const reservas = [r('vieja'), r('a'), r('b', { pagado: 10000 }), r('c', { estado: 'cancelada' })]
  it('dice qué pasó con cada una y no muestra las que ya fueron', () => {
    expect(proximosDe({ inicio: 1260, turnos }, reservas, HOY, 600).map(t => t.estado)).toEqual(['agendado', 'pagado', 'salteado', 'nose', 'sinreserva'])
  })
  it('la de hoy se ve hasta que empieza', () => {
    expect(proximosDe({ inicio: 1260, turnos }, reservas, '2026-11-17', 1200)[0].fecha).toBe('2026-11-17')
    expect(proximosDe({ inicio: 1260, turnos }, reservas, '2026-11-17', 1260)[0].fecha).toBe('2026-11-24')
  })
  it('al terminar se cancelan las impagas de mañana en adelante', () => {
    expect(alTerminar(proximosDe({ inicio: 1260, turnos }, reservas, HOY, 600), HOY)).toEqual({ cancela: 1, quedan: 1 })
    expect(alTerminar(proximosDe({ inicio: 1260, turnos }, reservas, '2026-11-17', 600), '2026-11-17')).toEqual({ cancela: 0, quedan: 2 })
  })
})

describe('agregar un fijo', () => {
  const motivo = (c: Partial<NuevaSerie>) => motivoDeSerie(n, [], { ...s, ...c }, HOY)
  it('entra en el horario de apertura', () => {
    expect(motivo({})).toBeNull()
    expect(motivo({ inicio: 23 * 60, fin: 24 * 60 })).toBeNull()
    expect(motivo({ inicio: 23 * 60, fin: 25 * 60 })).toMatch(/abrís de 09:00 a 24:00/)
    expect(motivoDeSerie({ ...n, apertura: { ...n.apertura, dias: [0] } }, [], s, HOY)).toBe('Los martes no abrís.')
  })
  it('pide quién, y fechas que sirvan', () => {
    expect(motivo({ clienteNombre: ' ' })).toMatch(/nombre/)
    expect(motivo({ desde: '2026-11-01' })).toMatch(/ya pasó/)
    expect(motivo({ hasta: '2026-11-15' })).toMatch(/no cae ningún martes/)
  })
  it('una fecha ocupada no frena; todas, sí', () => {
    expect(motivoDeSerie(n, [r('x')], s, HOY)).toBeNull()
    expect(motivoDeSerie(n, [r('x')], { ...s, hasta: '2026-11-20' }, HOY)).toMatch(/no está libre/)
  })
  it('si hoy ya pasó la hora, arranca la semana que viene', () => {
    expect(desdeQueSirve(HOY, 5, 9 * 60, HOY, 640)).toBe('2026-11-15')
    expect(desdeQueSirve(HOY, 5, 20 * 60, HOY, 640)).toBe(HOY)
    expect(desdeQueSirve(HOY, 1, 9 * 60, HOY, 640)).toBe(HOY)
  })
  it('los horarios y el precio salen del negocio', () => {
    expect(horariosPara(n, 'u1')[0]).toEqual({ inicio: 540, fin: 600 })
    expect(horariosPara(n, 'u1').at(-1)?.fin).toBe(1440)
    expect(precioDeLista({ ...n, reglasPrecio: [] }, { ...s, fin: 23 * 60 })).toBe(90000)
  })
})

describe('la pantalla', () => {
  it('se llama como en cada subrubro y agrupa por día', () => {
    expect(renderToStaticMarkup(<Fijos {...props('canchas')} />)).toContain('Turnos fijos')
    const sala = renderToStaticMarkup(<Fijos {...props('salas-ensayo')} />)
    expect(sala).toContain('Bandas fijas')
    expect(sala).toContain('Los Nísperos')
    expect(sala).toContain('Miércoles')
    expect(sala).toContain('no se pudo')
    expect(renderToStaticMarkup(<Fijos {...props('boxes')} />)).toContain('Horarios fijos')
  })
  it('sin ninguno, invita a agregar; las terminadas no se ven', () => {
    const registros = registrosDeEjemplo('canchas').map(x => (x.tipo === 'serie' ? { ...x, estado: 'terminada' as const } : x))
    expect(renderToStaticMarkup(<Fijos {...props('canchas', { registros })} />)).toContain('Todavía no hay nadie')
  })
})
