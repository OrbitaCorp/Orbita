// La caja (/panel/pos) abre aunque no haya internet. Solo guarda la página y sus archivos: los datos (productos, ventas
// sin mandar) los guarda la caja en IndexedDB (modules/pos/datos/local.ts) y a la API este archivo no la toca nunca.
const GUARDADO = 'orbita-pos-v1'
const PAGINA = '/panel/pos'
const EN_DESARROLLO = new URL(self.location.href).searchParams.has('dev')
const MAXIMO = 400
// Las fotos de los productos: se guardan a medida que se ven, para que la caja las siga mostrando sin internet.
const FOTOS = 'orbita-pos-fotos'
const MAXIMO_FOTOS = 1500
const esFoto = u => u.hostname.endsWith('.supabase.co') && u.pathname.startsWith('/storage/v1/object/public/product-images/')

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('orbita-pos-') && n !== GUARDADO && n !== FOTOS) await caches.delete(n)
  await self.clients.claim()
})()))

const esArchivo = u => u.origin === self.location.origin && (u.pathname.startsWith('/_next/static/') || u.pathname.startsWith('/fonts/') || /^\/(favicon|icon|apple-touch-icon)/.test(u.pathname))
async function guardar(pedido, respuesta) {
  if (!respuesta.ok || respuesta.redirected || respuesta.type === 'opaque') return
  const c = await caches.open(GUARDADO)
  await c.put(pedido, respuesta)
}

self.addEventListener('message', e => {
  if (e.data?.tipo !== 'guardar') return
  e.waitUntil((async () => {
    const c = await caches.open(GUARDADO)
    const archivos = e.data.archivos.map(a => new URL(a)).filter(esArchivo)
    await Promise.all(archivos.map(async u => {
      try { if (!(await c.match(u.href))) await guardar(u.href, await fetch(u.href)) } catch { /* la próxima vez */ }
    }))
    try { await guardar(PAGINA, await fetch(PAGINA, { credentials: 'same-origin' })) } catch { /* sin internet: queda la que había */ }
    // Cada versión nueva suma archivos con otro nombre: los más viejos se van.
    const claves = await c.keys()
    const sobran = claves.length - MAXIMO
    if (sobran > 0) await Promise.all(claves.filter(k => new URL(k.url).pathname !== PAGINA).slice(0, sobran).map(k => c.delete(k)))
  })())
})

async function conTope(pedido, ms) {
  const corte = new AbortController()
  const reloj = setTimeout(() => corte.abort(), ms)
  try { return await fetch(pedido, { signal: corte.signal }) } finally { clearTimeout(reloj) }
}

self.addEventListener('fetch', e => {
  const { request } = e
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate') {
    if (url.pathname !== PAGINA) return
    // Primero internet, para tener siempre la última versión. Si no contesta en 5 segundos (o contesta mal), la guardada.
    e.respondWith((async () => {
      const guardada = () => caches.match(PAGINA, { ignoreSearch: true })
      try {
        const r = await conTope(request.url, 5_000)
        if (r.ok) { if (!r.redirected) e.waitUntil(guardar(PAGINA, r.clone())); return r }
        return (r.status >= 500 && (await guardada())) || r
      } catch { return (await guardada()) ?? Response.error() }
    })())
    return
  }
  if (esFoto(url)) {
    e.respondWith((async () => {
      // La dirección de una foto cambia si cambia la foto: la guardada sirve siempre.
      const c = await caches.open(FOTOS)
      const guardada = await c.match(url.href)
      if (guardada) return guardada
      // Con cors: sin eso el navegador no deja saber si llegó bien.
      const r = await fetch(url.href, { mode: 'cors', credentials: 'omit' }).catch(() => null)
      if (!r) return Response.error()
      if (r.ok) {
        const copia = r.clone()
        e.waitUntil((async () => {
          await c.put(url.href, copia)
          const claves = await c.keys()
          if (claves.length > MAXIMO_FOTOS) await Promise.all(claves.slice(0, claves.length - MAXIMO_FOTOS).map(k => c.delete(k)))
        })().catch(() => { /* sin lugar: la foto se ve igual */ }))
      }
      return r
    })())
    return
  }
  if (!esArchivo(url)) return
  e.respondWith((async () => {
    const guardado = await caches.match(request.url)
    // El nombre de cada archivo cambia con su contenido, así que el guardado sirve siempre. En desarrollo no cambia.
    if (guardado && !EN_DESARROLLO) return guardado
    try {
      const r = await fetch(request)
      e.waitUntil(guardar(request.url, r.clone()))
      return r
    } catch { return guardado ?? Response.error() }
  })())
})
