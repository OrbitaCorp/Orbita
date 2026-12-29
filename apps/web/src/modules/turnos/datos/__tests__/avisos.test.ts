import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AVISOS_DE_FABRICA, conAviso, gruposDeAvisos, leerAvisos } from '../avisos'
import { conCambios, leerDatos } from '../origen/datosConfig'

const voz = { turno: 'turno', turnos: 'turnos', cliente: 'cliente', clientes: 'clientes' }

describe('avisos de Turnos', () => {
  it('es la misma lista, con los mismos valores de fábrica, que aplica la API', () => {
    const api = readFileSync(resolve(process.cwd(), '../api/src/reservas/dominio/avisos-turnos.ts'), 'utf8')
    const deLaApi = Object.fromEntries([...api.matchAll(/^ {2}(\w+): (true|false),$/gm)].map(m => [m[1], m[2] === 'true']))
    expect(deLaApi).toEqual(AVISOS_DE_FABRICA)
  })

  it('cada aviso está una vez en la pantalla; sin equipo, ese grupo no va', () => {
    const ids = gruposDeAvisos(voz, true).flatMap(g => g.avisos.map(a => a.id))
    expect([...ids].sort()).toEqual(Object.keys(AVISOS_DE_FABRICA).sort())
    expect(gruposDeAvisos(voz, false).map(g => g.id)).toEqual(['cliente', 'dueno'])
  })

  it('lo guardado vuelve igual y lo que no sirve queda afuera', () => {
    const datos = conCambios({ turnos: { grilla: 15 } }, { turnos: { avisos: { duenoDia: false } } })
    expect(leerDatos(datos).turnos).toEqual({ grilla: 15, avisos: { duenoDia: false } })
    expect(leerAvisos({ duenoDia: 'no', otro: true, equipoDia: false })).toEqual({ equipoDia: false })
    expect(leerAvisos(null)).toBeUndefined()
  })

  it('los dos del dueño: quien ya había apagado el de antes no recibe los confirmados, y ahora se apagan por separado', () => {
    expect(leerAvisos({ duenoTurnos: false })).toEqual({ duenoTurnos: false, duenoConfirmados: false })
    expect(leerAvisos({ duenoTurnos: false, duenoConfirmados: true })).toEqual({ duenoTurnos: false, duenoConfirmados: true })
    expect(leerAvisos(conAviso({}, 'duenoTurnos', false))).toEqual({ duenoTurnos: false, duenoConfirmados: true })
    expect(leerAvisos(conAviso({ duenoDia: false }, 'duenoConfirmados', false))).toEqual({ duenoDia: false, duenoTurnos: true, duenoConfirmados: false })
  })
})
