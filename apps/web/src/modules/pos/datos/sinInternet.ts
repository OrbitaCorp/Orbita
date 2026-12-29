// Para abrir la caja sin internet, la página tiene que estar guardada en el navegador: de eso se ocupa public/pos-sw.js.
// Acá se lo prende y se le pasa la lista de archivos que la página ya bajó (los bajó antes de que él existiera).

/** true si en este navegador la caja puede abrirse sin internet: hace falta https (o localhost). */
export const puedeAbrirSinInternet = (): boolean => typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator

export async function prepararSinInternet(): Promise<void> {
  if (!puedeAbrirSinInternet()) return
  try {
    const dev = process.env.NODE_ENV === 'production' ? '' : '?dev=1'
    await navigator.serviceWorker.register(`/pos-sw.js${dev}`, { scope: '/panel/pos' })
    const listo = await navigator.serviceWorker.ready
    const mandar = () => {
      const propios = performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith(window.location.origin) && !new URL(u).pathname.startsWith('/api/'))
      listo.active?.postMessage({ tipo: 'guardar', pagina: '/panel/pos', archivos: [...new Set(propios)] })
    }
    // Un momento después: para que estén también los que la pantalla pide al dibujarse.
    if (document.readyState === 'complete') setTimeout(mandar, 3_000)
    else window.addEventListener('load', () => setTimeout(mandar, 3_000), { once: true })
  } catch { /* sin esto se vende igual con la página abierta; solo no se puede volver a abrir sin internet */ }
}
