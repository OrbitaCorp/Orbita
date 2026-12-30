import { describe, expect, it, vi } from 'vitest'
import type { EnvioANegocios, FilaDeCartera, ResultadoDeNegocio } from '@/lib/platform/api'
import {
  LO_DETUVISTE, NO_SE_LLEGO, POR_TANDA, SE_CORTO, VARIABLES,
  avisoDe, correoDe, enTandas, enviarEnTandas, ponerVariable, queFalta, resumenDe, salio, seReintenta, ultimoCorreo,
} from './correoANegocios'

// Escribirles a los negocios desde la cartera: lo que se decide en el panel. Que cada negocio reciba su correo, que no se
// repita y que el tope del día corte lo cuida la API (a-negocios.spec.ts); acá, que el panel mande de a poco, que no
// pierda a nadie por el camino y que diga la verdad de lo que salió.

const AHORA = new Date('2026-12-29T15:00:00.000Z')
const hace = (dias: number) => new Date(AHORA.getTime() - dias * 86_400_000).toISOString()
const ids = (n: number) => Array.from({ length: n }, (_, i) => `b${i + 1}`)
const r = (businessId: string, estado: ResultadoDeNegocio['estado'] = 'enviado', error: string | null = null): ResultadoDeNegocio =>
  ({ businessId, negocio: `Negocio ${businessId}`, to: `${businessId}@ejemplo.com`, estado, error })
const todoSale = (tanda: string[]): EnvioANegocios => ({ resultados: tanda.map((id) => r(id)), enviados: tanda.length, simulated: false })

describe('a qué dirección le sale', () => {
  const con = (owner: FilaDeCartera['owner'], email: string | null) => correoDe({ owner, contact: { email, whatsapp: null, instagram: null, tiktok: null, facebook: null } })

  it('la cuenta de su dueña o dueño; si no tiene, el email de contacto de su tienda; si no hay ninguno, a nadie', () => {
    expect(con({ name: 'Lorena', email: 'lorena@ejemplo.com' }, 'hola@ejemplo.com')).toBe('lorena@ejemplo.com')
    expect(con(null, 'hola@ejemplo.com')).toBe('hola@ejemplo.com')
    expect(con({ name: 'Lorena', email: '  ' }, ' hola@ejemplo.com ')).toBe('hola@ejemplo.com')
    expect(con(null, null)).toBeNull()
  })
})

describe('cuándo se le escribió por última vez', () => {
  it('lo dice en días, y si nunca se le escribió no dice nada', () => {
    expect(ultimoCorreo(null, AHORA)).toBeNull()
    expect(ultimoCorreo(hace(0.2), AHORA)).toBe('Se le escribió hoy')
    expect(ultimoCorreo(hace(1.5), AHORA)).toBe('Se le escribió ayer')
    expect(ultimoCorreo(hace(12), AHORA)).toBe('Se le escribió hace 12 días')
    expect(ultimoCorreo(hace(95), AHORA)).toBe('Se le escribió hace 3 meses')
  })
})

describe('lo que se completa solo', () => {
  it('son las variables que reemplaza la API', () => {
    expect(VARIABLES.map((v) => v.clave)).toEqual(['nombre', 'negocio', 'tienda'])
  })

  it('va donde está el cursor, o en lugar de lo seleccionado, y el cursor queda después', () => {
    expect(ponerVariable('Hola :', 5, 5, 'nombre')).toEqual({ texto: 'Hola {nombre}:', cursor: 13 })
    expect(ponerVariable('Hola AQUI:', 5, 9, 'nombre')).toEqual({ texto: 'Hola {nombre}:', cursor: 13 })
    expect(ponerVariable('', 0, 0, 'tienda')).toEqual({ texto: '{tienda}', cursor: 8 })
    // Un cursor fuera del texto (el campo cambió) no rompe nada: va al final.
    expect(ponerVariable('Hola', 99, 120, 'negocio')).toEqual({ texto: 'Hola{negocio}', cursor: 13 })
    expect(ponerVariable('Hola', -3, 2, 'negocio')).toEqual({ texto: '{negocio}la', cursor: 9 })
  })
})

describe('antes de mandar', () => {
  const bien = { elegidos: 3, asunto: 'Novedades', cuerpo: 'Un mensaje de más de diez letras.', quedan: 50 }

  it('con todo en orden no falta nada', () => {
    expect(queFalta(bien)).toBeNull()
    // Sin saber cuántos quedan hoy no se frena: el tope lo cuida la API.
    expect(queFalta({ ...bien, quedan: null })).toBeNull()
  })

  it('pide a quién, un asunto y un mensaje', () => {
    expect(queFalta({ ...bien, elegidos: 0 })).toBe('Elegí al menos un negocio.')
    expect(queFalta({ ...bien, asunto: '  a ' })).toBe('Escribí un asunto.')
    expect(queFalta({ ...bien, cuerpo: 'Hola  ' })).toBe('El mensaje es muy corto.')
  })

  it('no deja empezar un envío que no entra en lo que queda del día', () => {
    expect(queFalta({ ...bien, elegidos: 13, quedan: 12 })).toBe('Hoy se pueden mandar 12 correos más y elegiste 13. Sacá algunos de la lista o seguí mañana.')
    expect(queFalta({ ...bien, elegidos: 2, quedan: 1 })).toBe('Hoy se puede mandar 1 correo más y elegiste 2. Sacá algunos de la lista o seguí mañana.')
    expect(queFalta({ ...bien, elegidos: 1, quedan: 0 })).toBe('Hoy ya salió el máximo de correos del panel. Mañana se puede seguir.')
    expect(queFalta({ ...bien, elegidos: 12, quedan: 12 })).toBeNull()
  })
})

describe('el envío, de a tandas', () => {
  it('parte la lista en pedidos chicos, sin perder ni repetir a nadie', () => {
    expect(POR_TANDA).toBeLessThanOrEqual(10) // la API no acepta más de 10 por pedido
    expect(enTandas(ids(12), 5)).toEqual([ids(5), ['b6', 'b7', 'b8', 'b9', 'b10'], ['b11', 'b12']])
    expect(enTandas([], 5)).toEqual([])
    expect(enTandas(ids(23)).flat()).toEqual(ids(23))
  })

  it('manda todas las tandas en orden y va avisando cuántos salieron', async () => {
    const enviar = vi.fn(async (tanda: string[]) => todoSale(tanda))
    const avances: number[] = []
    const resultados = await enviarEnTandas({ ids: ids(12), enviar, alAvanzar: (h) => avances.push(h.length), porTanda: 5 })
    expect(enviar.mock.calls.map(([t]) => t.length)).toEqual([5, 5, 2])
    expect(avances).toEqual([5, 10, 12])
    expect(resultados.map((x) => x.businessId)).toEqual(ids(12))
    expect(resultados.every(salio)).toBe(true)
  })

  it('si se llega al tope del día no pide más: los que faltaban vuelven como tope', async () => {
    const enviar = vi.fn(async (tanda: string[]): Promise<EnvioANegocios> => ({
      resultados: tanda.map((id, i) => (i < 3 ? r(id) : r(id, 'tope', 'Se llegó al tope de 100 correos en 24 horas'))), enviados: 3, simulated: false,
    }))
    const resultados = await enviarEnTandas({ ids: ids(12), enviar, porTanda: 5 })
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(resultados.map((x) => x.estado)).toEqual(['enviado', 'enviado', 'enviado', ...Array(9).fill('tope')])
    expect(resultados[11]).toMatchObject({ businessId: 'b12', error: 'Se llegó al tope de 100 correos en 24 horas' })
    expect(resultados.filter(seReintenta)).toHaveLength(9)
  })

  it('si se corta la conexión en una tanda, para ahí: esa queda en duda y las siguientes, sin mandar', async () => {
    const enviar = vi.fn(async (tanda: string[]) => {
      if (tanda[0] === 'b6') throw new TypeError('Failed to fetch')
      return todoSale(tanda)
    })
    const resultados = await enviarEnTandas({ ids: ids(12), enviar, porTanda: 5 })
    expect(enviar).toHaveBeenCalledTimes(2)
    expect(resultados.slice(0, 5).every(salio)).toBe(true)
    expect(resultados.slice(5, 10).map((x) => x.error)).toEqual(Array(5).fill(SE_CORTO))
    expect(resultados.slice(10).map((x) => x.error)).toEqual(Array(2).fill(NO_SE_LLEGO))
    // Todos esos se pueden volver a intentar: la API no repite lo que ya había salido.
    expect(resultados.filter(seReintenta).map((x) => x.businessId)).toEqual(ids(12).slice(5))
  })

  it('un error que la API explica se muestra tal cual', async () => {
    const error = Object.assign(new Error('Esa casilla ya no existe'), { status: 404 })
    const resultados = await enviarEnTandas({ ids: ids(2), enviar: async () => { throw error } })
    expect(resultados.map((x) => x.error)).toEqual(['Esa casilla ya no existe', 'Esa casilla ya no existe'])
    // Uno del servidor (500) no dice nada útil: se trata como un corte.
    const caida = Object.assign(new Error('Platform API 500'), { status: 500 })
    expect((await enviarEnTandas({ ids: ids(1), enviar: async () => { throw caida } }))[0].error).toBe(SE_CORTO)
  })

  it('«Detener» corta antes de la tanda siguiente; lo que ya salió, salió', async () => {
    let seguir = true
    const enviar = vi.fn(async (tanda: string[]) => { seguir = false; return todoSale(tanda) })
    const resultados = await enviarEnTandas({ ids: ids(12), enviar, seguir: () => seguir, porTanda: 5 })
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(resultados.slice(0, 5).every(salio)).toBe(true)
    expect(resultados.slice(5).map((x) => x.error)).toEqual(Array(7).fill(LO_DETUVISTE))
    expect(resultados.map((x) => x.businessId)).toEqual(ids(12))
  })

  it('si la respuesta no trae a alguno, no se lo da por enviado', async () => {
    const enviar = async (tanda: string[]): Promise<EnvioANegocios> => ({ resultados: tanda.slice(1).map((id) => r(id)), enviados: tanda.length - 1, simulated: false })
    const resultados = await enviarEnTandas({ ids: ids(3), enviar })
    expect(resultados.map((x) => [x.businessId, x.estado])).toEqual([['b1', 'fallo'], ['b2', 'enviado'], ['b3', 'enviado']])
  })

  it('espera entre una tanda y la siguiente, y no antes de la primera', async () => {
    vi.useFakeTimers()
    try {
      const enviar = vi.fn(async (tanda: string[]) => todoSale(tanda))
      const promesa = enviarEnTandas({ ids: ids(7), enviar, pausaMs: 400, porTanda: 5 })
      await vi.advanceTimersByTimeAsync(0)
      expect(enviar).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(399)
      expect(enviar).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(enviar).toHaveBeenCalledTimes(2)
      expect((await promesa)).toHaveLength(7)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('cómo salió', () => {
  it('lo que ya le había salido cuenta como hecho; lo que falló o chocó con el tope se puede reintentar', () => {
    const estados: ResultadoDeNegocio['estado'][] = ['enviado', 'simulado', 'repetido', 'sin_email', 'no_esta', 'tope', 'fallo']
    expect(estados.filter((estado) => salio({ estado }))).toEqual(['enviado', 'simulado', 'repetido'])
    expect(estados.filter((estado) => seReintenta({ estado }))).toEqual(['tope', 'fallo'])
  })

  it('el resumen dice cuántos salieron de cuántos', () => {
    expect(resumenDe([r('b1'), r('b2')])).toEqual({ salieron: 2, total: 2, titulo: 'Salieron los 2 correos.' })
    expect(resumenDe([r('b1')]).titulo).toBe('El correo salió.')
    expect(resumenDe([r('b1', 'fallo')]).titulo).toBe('El correo no salió.')
    expect(resumenDe([r('b1', 'fallo'), r('b2', 'sin_email')]).titulo).toBe('No salió ningún correo.')
    expect(resumenDe([r('b1'), r('b2', 'fallo'), r('b3', 'tope')]).titulo).toBe('Salió 1 correo de 3.')
    expect(resumenDe([r('b1'), r('b2', 'repetido'), r('b3', 'fallo')]).titulo).toBe('Salieron 2 correos de 3.')
  })

  it('el aviso al cerrar no cuenta como mandado ahora lo que ya había salido', () => {
    expect(avisoDe([r('b1')], 'Lorena Paz')).toEqual({ texto: 'Le escribiste a Lorena Paz (b1@ejemplo.com).', tono: 'green' })
    expect(avisoDe([r('b1'), r('b2'), r('b3')])).toEqual({ texto: 'Salieron 3 correos, uno para cada negocio.', tono: 'green' })
    expect(avisoDe([r('b1'), r('b2'), r('b3', 'repetido')]).texto).toBe('Salieron 2 correos, uno para cada negocio. A 1 negocio ya le había salido hace unos minutos y no se repitió.')
    expect(avisoDe([r('b1', 'repetido'), r('b2', 'repetido')])).toEqual({ texto: 'Ese mismo correo ya les había salido hace unos minutos: no se mandó de nuevo.', tono: 'amber' })
    expect(avisoDe([r('b1', 'repetido')], 'Lorena Paz')).toEqual({ texto: 'Ese mismo correo ya le había salido hace unos minutos: no se mandó de nuevo.', tono: 'amber' })
    // En un entorno sin proveedor de correo queda dicho.
    expect(avisoDe([r('b1', 'simulado'), r('b2', 'simulado')]).texto).toBe('Salieron 2 correos, uno para cada negocio. En este entorno no salen de verdad.')
  })
})
