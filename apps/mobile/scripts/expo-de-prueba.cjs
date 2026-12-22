// Hace de servicio de notificaciones de Expo en esta computadora, para probar la
// app de Órbita en un emulador sin cuenta de Expo ni Firebase (README, § Probar
// las notificaciones). Solo para probar: no lo usa la app publicada.
//
//   node scripts/expo-de-prueba.cjs     (desde apps/mobile; puerto 3999, o PUERTO=…)
//
// La API local manda acá (EXPO_PUSH_API=http://localhost:3999) lo mismo que
// mandaría a https://exp.host/--/api/v2/push: /send y /getReceipts responden
// como Expo. La app de prueba (EXPO_PUBLIC_ORBITA_PUSH_PRUEBA) busca cada 2 s
// lo que le llegó a su token en /prueba/pendientes y lo muestra como una
// notificación del sistema, con el mismo título, texto, datos y canal.
//
// Para las pruebas:
//   GET  /prueba/registro            todo lo recibido (con la hora), sin borrar nada
//   POST /prueba/dar-de-baja?token=  ese token pasa a responder DeviceNotRegistered
//   POST /prueba/caido?segundos=     responde 503 un rato (para ver los reintentos)
//   POST /prueba/limpiar             vacía el registro
const http = require('http')

const PUERTO = Number(process.env.PUERTO || 3999)

const pendientes = new Map() // token → mensajes que la app todavía no buscó
const registro = [] // todo lo recibido
const dadosDeBaja = new Set()
const recibos = new Map() // id de ticket → recibo
let caidoHasta = 0
let n = 0

const anotar = linea => console.log(`${new Date().toISOString()} ${linea}`)

function leerCuerpo(req) {
  return new Promise(resolve => {
    let datos = ''
    req.on('data', c => { datos += c })
    req.on('end', () => {
      try { resolve(datos ? JSON.parse(datos) : null) } catch { resolve(undefined) }
    })
  })
}

function responder(res, estado, cuerpo) {
  res.writeHead(estado, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(cuerpo))
}

const TOKEN = /^Expo(nent)?PushToken\[[^\]\s]{6,200}\]$/

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PUERTO}`)
  const ruta = url.pathname.replace(/^\/--\/api\/v2\/push/, '')

  if (req.method === 'POST' && (ruta === '/send' || ruta === '/getReceipts') && Date.now() < caidoHasta) {
    anotar(`${ruta} → 503 (caído a propósito)`)
    return responder(res, 503, { errors: [{ code: 'INTERNAL_SERVER_ERROR', message: 'caído a propósito' }] })
  }

  if (req.method === 'POST' && ruta === '/send') {
    const cuerpo = await leerCuerpo(req)
    if (cuerpo === undefined) return responder(res, 400, { errors: [{ code: 'VALIDATION_ERROR', message: 'JSON inválido' }] })
    const mensajes = Array.isArray(cuerpo) ? cuerpo : [cuerpo]
    if (mensajes.length > 100) return responder(res, 400, { errors: [{ code: 'PUSH_TOO_MANY_NOTIFICATIONS', message: 'más de 100' }] })
    const data = mensajes.map(m => {
      if (!m || typeof m.to !== 'string' || !TOKEN.test(m.to)) {
        return { status: 'error', message: `"${m && m.to}" is not a valid Expo push token`, details: { error: 'DeviceNotRegistered' } }
      }
      const id = `ticket-${++n}`
      if (dadosDeBaja.has(m.to)) {
        anotar(`/send ${m.to} → DeviceNotRegistered`)
        recibos.set(id, { status: 'error', message: 'dado de baja', details: { error: 'DeviceNotRegistered' } })
        return { status: 'error', message: `"${m.to}" is not a registered push notification recipient`, details: { error: 'DeviceNotRegistered' } }
      }
      const llegada = { ...m, ticket: id, recibido: new Date().toISOString() }
      registro.push(llegada)
      if (!pendientes.has(m.to)) pendientes.set(m.to, [])
      pendientes.get(m.to).push(m)
      recibos.set(id, { status: 'ok' })
      anotar(`/send ${m.to} [${m.channelId}] "${m.title}" — "${m.body}" ${JSON.stringify(m.data)}`)
      return { status: 'ok', id }
    })
    // Como Expo: con un solo mensaje (objeto suelto) devuelve el ticket suelto.
    return responder(res, 200, { data: Array.isArray(cuerpo) ? data : data[0] })
  }

  if (req.method === 'POST' && ruta === '/getReceipts') {
    const cuerpo = await leerCuerpo(req)
    const ids = cuerpo && Array.isArray(cuerpo.ids) ? cuerpo.ids : []
    const data = {}
    for (const id of ids) if (recibos.has(id)) data[id] = recibos.get(id)
    anotar(`/getReceipts ${ids.length} ids → ${Object.keys(data).length} recibos`)
    return responder(res, 200, { data })
  }

  if (req.method === 'GET' && url.pathname === '/prueba/pendientes') {
    const token = url.searchParams.get('token') || ''
    const avisos = pendientes.get(token) || []
    pendientes.delete(token)
    if (avisos.length) anotar(`la app de ${token} buscó ${avisos.length} aviso(s)`)
    return responder(res, 200, { avisos })
  }

  if (req.method === 'GET' && url.pathname === '/prueba/registro') return responder(res, 200, { registro, dadosDeBaja: [...dadosDeBaja] })

  if (req.method === 'POST' && url.pathname === '/prueba/dar-de-baja') {
    const token = url.searchParams.get('token') || ''
    dadosDeBaja.add(token)
    anotar(`${token} queda dado de baja`)
    return responder(res, 200, { ok: true })
  }

  if (req.method === 'POST' && url.pathname === '/prueba/caido') {
    caidoHasta = Date.now() + 1000 * Number(url.searchParams.get('segundos') || 10)
    return responder(res, 200, { ok: true })
  }

  if (req.method === 'POST' && url.pathname === '/prueba/limpiar') {
    registro.length = 0
    pendientes.clear()
    return responder(res, 200, { ok: true })
  }

  responder(res, 404, { errors: [{ code: 'NOT_FOUND', message: ruta }] })
}).listen(PUERTO, () => {
  anotar(`Expo de prueba escuchando en http://localhost:${PUERTO} (README, § Probar las notificaciones)`)
})
