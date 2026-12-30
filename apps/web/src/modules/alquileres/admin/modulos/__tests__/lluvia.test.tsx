import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, HOY, type Reserva } from '../../../datos'
import { negocioDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import Lluvia, { afectadas, esTechada, mensajeDeLluvia } from '../Lluvia'

const r = (id: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId: 'u1', clienteId: 'k1', estado: 'confirmada', creada: HOY, fecha: HOY, inicio: 1200, fin: 1260, extras: [], total: 45000, sena: 20000, senaPagada: false, saldoPagado: false, pagado: 0, ...c })
const nada = () => Promise.resolve(null)

describe('a quiénes afecta', () => {
  it('las del día y esas canchas que terminan después de la hora, sin canceladas', () => {
    const l = [r('tarde', { inicio: 1300, fin: 1360 }), r('jugando', { inicio: 1140, fin: 1230 }), r('termino', { inicio: 1080, fin: 1200 }), r('otra', { unidadId: 'u2' }), r('maniana', { fecha: '2026-11-15' }), r('cancel', { estado: 'cancelada' }), r('pend', { estado: 'pendiente' })]
    expect(afectadas(l, HOY, 1200, ['u1']).map(x => x.id)).toEqual(['jugando', 'pend', 'tarde'])
    expect(afectadas(l, HOY, 1200, [])).toEqual([])
  })
  it('reconoce las techadas por su detalle', () => {
    const t = (detalle: string) => esTechada({ nombre: 'Cancha', detalle })
    expect([t('Pádel · techada'), t('Pádel TECHADO'), t('Fútbol 5 cubierta')]).toEqual([true, true, true])
    expect([t('Fútbol 5'), t('Tenis · descubierta'), t('No techada'), t('No está techada'), t('Sin techar')]).toEqual([false, false, false, false, false])
  })
})

describe('el mensaje', () => {
  const o = { nombre: 'Sofía Ramírez', unidad: 'Cancha 1', hoy: HOY, pagado: 20000 }
  it('antes de decidir pregunta y no promete devolver', () => {
    const m = mensajeDeLluvia({ nombre: 'La Cancha' }, r('a'), o)
    expect(m).toBe('Hola Sofía, te escribimos de La Cancha. Por la lluvia no se va a poder usar Cancha 1 hoy a las 20:00. ¿Querés pasarlo a otro día o preferís cancelar? Tenemos anotado que pagaste $20.000.')
    expect(mensajeDeLluvia({ nombre: 'x' }, r('a', { fecha: '2026-11-15' }), { ...o, pagado: 0 })).not.toMatch(/hoy|pagaste/)
  })
  it('cancelada, solo promete la devolución si se eligió', () => {
    expect(mensajeDeLluvia({ nombre: 'x' }, r('a'), { ...o, salida: 'devolver' })).toContain('Te vamos a devolver los $20.000')
    expect(mensajeDeLluvia({ nombre: 'x' }, r('a'), { ...o, salida: 'sindevolver' })).not.toContain('devolver')
  })
})

it('la pantalla lista a los de hoy, con WhatsApp y sin prometer nada solo', () => {
  const html = renderToStaticMarkup(<Lluvia negocio={negocioDeEjemplo('canchas')} reservas={[r('a', { pagado: 20000 })]} clientes={CLIENTES} real={false} modulo={infoDeModulo('canchas', 'lluvia')} registros={[]} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  expect(html).toContain('Suspender por lluvia')
  expect(html).toContain('Sofía Ramírez')
  expect(html).toContain('https://wa.me/549')
  expect(html).toContain('$20.000 ya pagados')
  expect(html).toContain('no se guarda')
})
