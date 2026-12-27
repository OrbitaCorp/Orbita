// Arrastrar un turno en la agenda con el mouse o con el dedo.
//
// Con el mouse arranca al correrlo unos píxeles; con el dedo, manteniéndolo
// apretado, así deslizar la agenda sigue deslizando. Escape lo deja donde
// estaba. Apretar y soltar sin mover abre el turno, como un toque.
//
// Con el teclado no se arrastra: para eso está "Mover" en el detalle.
import { useEffect, useRef, useState, type PointerEvent as PunteroReact, type RefObject } from 'react'
import type { TurnoAgenda } from '../datos/agenda'
import type { Destino } from '../datos/arrastre'

const ESPERA_DEDO = 350
const CORRE_MOUSE = 5
const CORRE_DEDO = 10
/** A esta distancia del borde de la grilla, la grilla se corre sola. */
const BORDE = 44

export interface Arrastre { turno: TurnoAgenda; destino: Destino | null }

interface Opciones {
  /** La pantalla entera: ahí se frena el deslizar mientras se arrastra. */
  raiz: RefObject<HTMLElement | null>
  /** La grilla que se corre sola al llegar al borde (en el mes no hay). */
  marco: RefObject<HTMLElement | null>
  /** Lo que sigue al puntero (en el mes). */
  flotante: RefObject<HTMLElement | null>
  /** Dónde cae con el puntero ahí. `agarre`: a cuántos píxeles del borde de arriba del turno se lo tomó. */
  destinoEn: (t: TurnoAgenda, x: number, y: number, agarre: number) => Destino | null
  onSoltar: (t: TurnoAgenda, d: Destino) => void
  onTocar: (t: TurnoAgenda) => void
}

const igual = (a: Destino | null, b: Destino | null) => a === b || (!!a && !!b && a.dia === b.dia && a.recursoId === b.recursoId && a.inicio === b.inicio && a.libre === b.libre)

export function useArrastre({ raiz, marco, flotante, destinoEn, onSoltar, onTocar }: Opciones) {
  const [arrastre, setArrastre] = useState<Arrastre | null>(null)
  const activo = useRef(false)
  const terminar = useRef<(() => void) | null>(null)
  // El clic que el navegador manda al soltar no es un toque: si no, abriría "Nuevo turno" donde cayó.
  const comerClic = useRef(false)

  useEffect(() => {
    const el = raiz.current
    // Puestos de entrada y sin `passive`: agregados al empezar a arrastrar, el celular ya decidió deslizar.
    const frenar = (e: Event) => { if (activo.current && e.cancelable) e.preventDefault() }
    const sinMenu = (e: Event) => { if (terminar.current) e.preventDefault() }
    el?.addEventListener('touchmove', frenar, { passive: false })
    el?.addEventListener('touchend', frenar, { passive: false })
    el?.addEventListener('contextmenu', sinMenu)
    return () => {
      el?.removeEventListener('touchmove', frenar)
      el?.removeEventListener('touchend', frenar)
      el?.removeEventListener('contextmenu', sinMenu)
      terminar.current?.()
    }
  }, [raiz])

  const agarrar = (e: PunteroReact<HTMLElement>, turno: TurnoAgenda, soloMouse = false) => {
    if (e.button !== 0 || !e.isPrimary || terminar.current) return
    const conMouse = e.pointerType === 'mouse'
    if (soloMouse && !conMouse) return
    const puntero = e.pointerId
    const x0 = e.clientX, y0 = e.clientY
    const agarre = y0 - e.currentTarget.getBoundingClientRect().top
    let x = x0, y = y0
    let destino: Destino | null = null
    let seMovio = false
    let cuadro = 0

    const seguir = () => {
      if (flotante.current) flotante.current.style.transform = `translate(${x + 12}px, ${y + 12}px)`
      const nuevo = destinoEn(turno, x, y, agarre)
      if (igual(nuevo, destino)) return
      destino = nuevo
      setArrastre({ turno, destino })
    }
    const correr = () => {
      const m = marco.current
      if (m && seMovio) {
        const r = m.getBoundingClientRect()
        const paso = (p: number, a: number, b: number) => (p < a + BORDE ? -8 : p > b - BORDE ? 8 : 0)
        const antes = [m.scrollLeft, m.scrollTop]
        m.scrollBy(paso(x, r.left, r.right), paso(y, r.top, r.bottom))
        if (m.scrollLeft !== antes[0] || m.scrollTop !== antes[1]) seguir()
      }
      cuadro = requestAnimationFrame(correr)
    }
    const empezar = () => {
      activo.current = true
      if (!conMouse) navigator.vibrate?.(10)
      destino = destinoEn(turno, x, y, agarre)
      setArrastre({ turno, destino })
      cuadro = requestAnimationFrame(correr)
    }
    const espera = conMouse ? 0 : window.setTimeout(empezar, ESPERA_DEDO)

    const cerrar = () => {
      window.clearTimeout(espera)
      cancelAnimationFrame(cuadro)
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', cancelar)
      window.removeEventListener('blur', cerrar)
      window.removeEventListener('keydown', tecla, true)
      terminar.current = null
      if (!activo.current) return
      comerClic.current = true
      // El touchend llega después de soltar: recién ahí se deja de frenar.
      window.setTimeout(() => { activo.current = false; comerClic.current = false }, 60)
      setArrastre(null)
    }
    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== puntero) return
      x = ev.clientX; y = ev.clientY
      const lejos = Math.hypot(x - x0, y - y0) > (conMouse ? CORRE_MOUSE : CORRE_DEDO)
      if (!activo.current) {
        if (!lejos) return
        // El dedo se corrió antes de tiempo: está deslizando la agenda.
        if (!conMouse) { cerrar(); return }
        empezar()
      }
      if (lejos) seMovio = true
      if (seMovio) seguir()
    }
    const soltar = (ev: PointerEvent) => {
      if (ev.pointerId !== puntero) return
      const arrastrado = activo.current
      cerrar()
      if (!arrastrado) return
      if (!seMovio) onTocar(turno)
      else if (destino) onSoltar(turno, destino)
    }
    const cancelar = (ev: PointerEvent) => { if (ev.pointerId === puntero) cerrar() }
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !activo.current) return
      ev.preventDefault(); ev.stopPropagation()
      cerrar()
    }
    terminar.current = cerrar
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', cancelar)
    window.addEventListener('blur', cerrar)
    window.addEventListener('keydown', tecla, true)
  }

  return {
    arrastre,
    agarrar,
    /** Para el onClickCapture de la pantalla. */
    alClic: (e: { preventDefault: () => void; stopPropagation: () => void }) => { if (comerClic.current) { e.preventDefault(); e.stopPropagation() } },
  }
}
