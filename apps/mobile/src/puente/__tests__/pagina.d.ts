// Lo que la vista web y el guion dejan en la página. Solo para las pruebas:
// la app nunca toca `window` (el guion corre adentro de la página, no en la app).
export {}

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (datos: string) => void }
    __orbitaApp?: { puente?: number; version?: string; plataforma?: string; atras?: () => void; reanudar?: () => void }
  }
}
