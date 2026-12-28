// Las funciones del Avanzado que aplica la API (tarjeta de fidelidad, membresías, QR
// del mostrador, regla para quien falta y "te toca volver"): su configuración, compartida entre el hub
// (que muestra cuáles están prendidas) y cada pantalla (que la edita).
//
// Con la API se lee y se guarda en la config de Turnos (origen.avanzado →
// datos.turnos.avanzado). En la demo vive en memoria: arranca de fábrica y
// "Guardar" solo avisa.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import { AVANZADO_DE_FABRICA, type AvanzadoGuardado } from '@/modules/turnos/datos/avanzado'
import { slugDe } from './datosAvanzado'
import type { Recurso } from '@/modules/turnos/datos'
import type { ServicioBase } from '@/modules/turnos/datos/agenda'

export interface AvanzadoReal {
  /** null mientras carga. */
  config: AvanzadoGuardado | null
  /** true con la API: lo que se guarda llega al sitio y a WhatsApp. */
  deVerdad: boolean
  error: string | null
  guardando: boolean
  /** Guarda una parte (la de una función) y la deja en el estado. Con la API tira si falla. */
  guardar: (parte: Partial<AvanzadoGuardado>) => Promise<void>
  /** Los servicios del negocio (para elegir cuáles suman y cada cuánto se vuelve). */
  servicios: ServicioBase[]
  /** Las personas que atienden o los espacios: con quién vale una membresía. */
  recursos: Pick<Recurso, 'id' | 'nombre'>[]
}

const Ctx = createContext<AvanzadoReal>({
  config: AVANZADO_DE_FABRICA, deVerdad: false, error: null, guardando: false, guardar: async () => {}, servicios: [], recursos: [],
})

export const useAvanzadoReal = () => useContext(Ctx)

/** Guarda una parte y lo dice. Devuelve si se pudo. */
export function useGuardarParte(avisar?: (titulo: string, descripcion?: string) => void) {
  const { guardar, deVerdad } = useAvanzadoReal()
  return async (parte: Partial<AvanzadoGuardado>, titulo: string, queda: string): Promise<boolean> => {
    try {
      await guardar(parte)
      avisar?.(titulo, deVerdad ? queda : 'Es una demo: queda solo en esta pantalla.')
      return true
    } catch (e) {
      avisar?.('No se pudo guardar', e instanceof Error ? e.message : 'Probá de nuevo en un rato.')
      return false
    }
  }
}

/** A dónde lleva el QR del mostrador: la página del negocio. En la demo, un ejemplo. */
export function useLinkDelMostrador(negocio: string): string {
  const { deVerdad } = useAvanzadoReal()
  return deVerdad && typeof window !== 'undefined' ? `${window.location.origin}/mostrador` : `https://${slugDe(negocio)}.orbita.site/mostrador`
}

export function AvanzadoRealProvider({ servicios, recursos, children }: { servicios: ServicioBase[]; recursos: AvanzadoReal['recursos']; children: ReactNode }) {
  const origen = useOrigenTurnos()
  const escritura = origen.tipo === 'api' ? origen.avanzado : undefined
  const [config, setConfig] = useState<AvanzadoGuardado | null>(escritura ? null : AVANZADO_DE_FABRICA)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!escritura) return
    let vivo = true
    escritura.leer().then(c => { if (vivo) setConfig(c) }, e => { if (vivo) { setError(e instanceof Error ? e.message : 'No pudimos leer la configuración.'); setConfig(AVANZADO_DE_FABRICA) } })
    return () => { vivo = false }
  }, [escritura])

  const guardar = useCallback(async (parte: Partial<AvanzadoGuardado>) => {
    const nueva = { ...(config ?? AVANZADO_DE_FABRICA), ...parte }
    if (!escritura) { setConfig(nueva); return }
    setGuardando(true)
    try {
      await escritura.guardar(nueva)
      setConfig(nueva)
    } finally {
      setGuardando(false)
    }
  }, [config, escritura])

  return <Ctx.Provider value={{ config, deVerdad: !!escritura, error, guardando, guardar, servicios, recursos }}>{children}</Ctx.Provider>
}
