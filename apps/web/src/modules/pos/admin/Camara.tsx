import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ScanBarcode } from 'lucide-react'
import { Modal } from '@/design-system/reservas/piezas'
import { porQueNo, prepararLector, unaVez } from '../datos/camara'
import { nombreCompleto } from '../datos/producto'
import { buscarCodigo, indexar } from '../datos/ticket'
import { usePos } from './usePos'

/** Celular o tablet. En la computadora se usa el lector: con la cámara de una notebook casi no se puede enfocar un código. */
const TACTIL = '(pointer: coarse)'
export const useTactil = () => useSyncExternalStore(
  avisar => { const m = window.matchMedia(TACTIL); m.addEventListener('change', avisar); return () => m.removeEventListener('change', avisar) },
  () => window.matchMedia(TACTIL).matches,
  () => false,
)

/** El botón que va adentro del campo donde se escribe un código. */
export function BotonCamara({ onClick }: { onClick: () => void }) {
  return <button type="button" className="pos-boton-camara" aria-label="Leer con la cámara" onClick={onClick}><ScanBarcode size={21} aria-hidden /></button>
}

/** Un toque corto, como el del lector: se sabe que leyó sin mirar la pantalla. */
function sonar(audio: AudioContext | null) {
  try { navigator.vibrate?.(50) } catch { /* sin vibración */ }
  if (!audio || audio.state !== 'running') return
  const [tono, volumen] = [audio.createOscillator(), audio.createGain()]
  tono.frequency.value = 1_800
  volumen.gain.setValueAtTime(0.12, audio.currentTime)
  volumen.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12)
  tono.connect(volumen).connect(audio.destination)
  tono.start()
  tono.stop(audio.currentTime + 0.12)
}

/** La cámara prendida, buscando un código. Queda abierta hasta que se cierra: quien la usa decide si sigue o no. */
export function LeerConCamara({ bajada = 'Apuntá al código de barras, a un palmo de distancia.', yaLeido = null, onCodigo, onCerrar, children, pie }: {
  /** El último que se contó, si la cámara vuelve después de otra ventana. */
  yaLeido?: string | null
  bajada?: string; onCodigo: (codigo: string) => void; onCerrar: () => void; children?: ReactNode; pie?: ReactNode
}) {
  const video = useRef<HTMLVideoElement>(null)
  const pista = useRef<MediaStreamTrack | null>(null)
  const [intento, setIntento] = useState(0)
  const [estado, setEstado] = useState<'prendiendo' | 'mirando'>('prendiendo')
  const [falla, setFalla] = useState('')
  const [luz, setLuz] = useState<boolean | null>(null)
  const leido = useEffectEvent((codigo: string) => onCodigo(codigo))
  const filtro = useEffectEvent(() => unaVez(yaLeido, Date.now()))
  useEffect(() => {
    let sigue = true
    let reloj: ReturnType<typeof setTimeout> | undefined
    let camara: MediaStream | null = null
    let audio: AudioContext | null = null
    const fallo = (e: unknown) => { if (sigue) setFalla(porQueNo(e)) }
    const empezar = async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'SinCamara' })
      try { audio = new AudioContext() } catch { /* sin sonido */ }
      // El decodificador se baja mientras se pide el permiso, para no esperar dos veces.
      const preparado = prepararLector()
      preparado.catch(() => { /* lo dice el await de abajo */ })
      camara = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
      if (!sigue) { camara.getTracks().forEach(t => t.stop()); return }
      const v = video.current!
      const p = camara.getVideoTracks()[0]
      pista.current = p
      // El teléfono la apaga si entra una llamada o se cambia de aplicación.
      p.addEventListener('ended', () => { if (sigue) setFalla('La cámara se apagó.') })
      v.srcObject = camara
      await v.play()
      const decodificar = await preparado
      if (!sigue) return
      if ((p.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setLuz(false)
      setEstado('mirando')
      const lienzo = document.createElement('canvas')
      const dibujo = lienzo.getContext('2d', { willReadFrequently: true })!
      const nuevo = filtro()
      const mirar = async () => {
        if (!sigue) return
        if (v.videoWidth && !document.hidden) {
          // Solo la franja del medio, que es la que se marca en la pantalla: es más rápido y no lee el código de al lado.
          const alto = Math.round(v.videoHeight * 0.5)
          const escala = Math.min(1, 1_000 / v.videoWidth)
          lienzo.width = Math.round(v.videoWidth * escala)
          lienzo.height = Math.round(alto * escala)
          dibujo.drawImage(v, 0, Math.round((v.videoHeight - alto) / 2), v.videoWidth, alto, 0, 0, lienzo.width, lienzo.height)
          const codigo = nuevo(await decodificar(dibujo.getImageData(0, 0, lienzo.width, lienzo.height)).catch(() => null), Date.now())
          if (codigo && sigue) { sonar(audio); leido(codigo) }
        }
        if (sigue) reloj = setTimeout(() => void mirar(), 90)
      }
      void mirar()
    }
    empezar().catch(fallo)
    return () => {
      sigue = false
      clearTimeout(reloj)
      pista.current = null
      camara?.getTracks().forEach(t => t.stop())
      void audio?.close().catch(() => { /* ya estaba cerrado */ })
    }
  }, [intento])
  const prenderLuz = async () => {
    try { await pista.current?.applyConstraints({ advanced: [{ torch: !luz } as MediaTrackConstraintSet] }); setLuz(!luz) } catch { setLuz(null) }
  }
  const otraVez = () => { setFalla(''); setEstado('prendiendo'); setLuz(null); setIntento(n => n + 1) }
  const ventana = (
    <Modal encima titulo="Leer con la cámara" bajada={falla ? undefined : bajada} onCerrar={onCerrar} ancho={460} pie={falla ? <button type="button" className="rv-btn rv-btn--primario" onClick={otraVez}>Probar de nuevo</button> : pie}
      accion={luz !== null && !falla ? <button type="button" className="rv-btn rv-btn--sm" aria-pressed={luz} onClick={() => void prenderLuz()}>{luz ? 'Apagar la luz' : 'Prender la luz'}</button> : undefined}>
      <div className="pos-pila">
        {falla ? <p role="alert" style={{ margin: 0 }}>{falla}</p> : (
          <div className="pos-camara" data-mirando={estado === 'mirando' || undefined}>
            <video ref={video} muted playsInline aria-label="Lo que ve la cámara" />
            {estado === 'prendiendo' && <span role="status">Prendiendo la cámara…</span>}
          </div>
        )}
        {children}
      </div>
    </Modal>
  )
  // Afuera de la ventana que la abrió: adentro de otra quedaría recortada.
  const raiz = typeof document === 'undefined' ? null : document.querySelector('.pos-app')
  return raiz ? createPortal(ventana, raiz) : ventana
}

/** La cámara para cargar un producto: lee uno y se cierra. Si ese código ya es de otro, avisa. */
export function CamaraDeUno({ salvo, onCodigo, onCerrar }: { salvo?: string; onCodigo: (codigo: string) => void; onCerrar: () => void }) {
  const { base, avisar } = usePos()
  return <LeerConCamara onCerrar={onCerrar} onCodigo={codigo => {
    const de = buscarCodigo(indexar(base.productos), codigo)
    if (de && de.id !== salvo) avisar('Ese código ya está cargado', `Es de ${nombreCompleto(de)}.`, 'error')
    onCodigo(codigo)
    onCerrar()
  }} />
}

/** El código de un producto: se escribe, se lee con el lector o, en el celular, con la cámara. */
export function CampoCodigo({ value, onChange, salvo }: { value: string; onChange: (v: string) => void; salvo?: string }) {
  const id = useId()
  const tactil = useTactil()
  const [abierta, setAbierta] = useState(false)
  return (
    <div className="rv-campo">
      <label htmlFor={id}>Código de barras</label>
      <span className="pos-con-camara">
        <input id={id} className="rv-input" value={value} onChange={e => onChange(e.target.value)} maxLength={64} autoComplete="off" aria-describedby={`${id}-a`} />
        {tactil && <BotonCamara onClick={() => setAbierta(true)} />}
      </span>
      <span id={`${id}-a`} className="rv-ayuda">{tactil ? 'Leelo con la cámara o escribilo.' : 'Tocá acá y leelo con el lector.'}</span>
      {abierta && <CamaraDeUno salvo={salvo} onCodigo={onChange} onCerrar={() => setAbierta(false)} />}
    </div>
  )
}
