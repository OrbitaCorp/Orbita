// ─── Los datos de «Notificaciones» ──────────────────────────────────────────
//
// Qué avisos recibe quien está usando el superadmin, si muestran los montos y
// los mensajes, y los que ya le llegaron (apps/api/src/notificaciones-app). Acá
// no se dibuja nada: eso está en Avisos.tsx.

import { useRef, useState } from 'react'
import { platformApi, PlatformApiError, type AvisoRecibido } from '@/lib/platform/api'
import { rutaDeAviso } from '@/lib/app/destino'
import { useFetch } from '../ui'

/** Con este nombre se guarda si el aviso muestra los montos y los mensajes. */
export const DETALLE = 'detalle'

/** Una API que todavía no tiene esto contesta 404: la web sale primero (se publica sola con el push a main). */
const noSePudo = (status: number | null, texto: string) => (status === 404 ? 'Esta parte todavía no está disponible.' : texto)

// ── Elegir ──────────────────────────────────────────────────────────────────

/** Cambia uno: se ve al toque y, si no se pudo guardar, vuelve a como estaba. Devuelve qué decir, o null si salió bien. */
export async function cambiarAviso(
  tipo: string,
  recibe: boolean,
  { poner, guardar }: { poner: (tipo: string, recibe: boolean) => void; guardar: (tipo: string, recibe: boolean) => Promise<unknown> },
): Promise<string | null> {
  poner(tipo, recibe)
  try {
    await guardar(tipo, recibe)
    return null
  } catch (e) {
    poner(tipo, !recibe)
    return e instanceof PlatformApiError && e.status === 400 ? e.message : 'No se pudo guardar el cambio. Revisá la conexión y probá de nuevo.'
  }
}

export function useAjustesDeAvisos() {
  const [intento, setIntento] = useState(0)
  const { data, status, error, loading } = useFetch(() => platformApi.misAvisos(), [intento])
  // Lo que se tocó acá, encima de lo que contestó la API.
  const [cambios, setCambios] = useState<Record<string, boolean>>({})
  const [fallo, setFallo] = useState<{ tipo: string; texto: string } | null>(null)
  // Uno que se está guardando no se vuelve a mandar: si los dos pedidos llegaran cruzados, quedaría al revés de lo que se ve.
  const guardando = useRef(new Set<string>())

  const elegir = async (tipo: string, recibe: boolean) => {
    if (guardando.current.has(tipo)) return
    guardando.current.add(tipo)
    setFallo(null)
    const texto = await cambiarAviso(tipo, recibe, { poner: (t, r) => setCambios((c) => ({ ...c, [t]: r })), guardar: platformApi.elegirAviso })
    guardando.current.delete(tipo)
    if (texto) setFallo({ tipo, texto })
  }

  return {
    cargando: loading,
    error: error ? noSePudo(status, 'No se pudo cargar qué avisos recibís.') : null,
    reintentar: () => setIntento((n) => n + 1),
    tipos: (data?.tipos ?? []).map((t) => ({ ...t, recibe: cambios[t.tipo] ?? t.recibe })),
    ocultaElDetalle: !(cambios[DETALLE] ?? data?.detalle ?? true),
    elegir,
    ocultarElDetalle: (oculta: boolean) => elegir(DETALLE, !oculta),
    /** Por qué no se guardó el último cambio, y cuál fue: se dice al lado de ese interruptor. */
    fallo,
  }
}

// ── Los que ya llegaron ─────────────────────────────────────────────────────

/** La charla que pide un aviso (?charla=…). Es un objeto nuevo cada vez: tocar de nuevo el mismo aviso la vuelve a abrir. */
export type CharlaPedida = { charla: string }

const ZONA = 'America/Argentina/Buenos_Aires'
const diaDe = (fecha: Date) => fecha.toLocaleDateString('en-CA', { timeZone: ZONA })

export interface AvisoALaVista { id: string; titulo: string; cuerpo: string; hora: string; ir: string }
export interface DiaDeAvisos { dia: string; nombre: string; avisos: AvisoALaVista[] }

/** Los avisos separados por día, en la hora de Argentina: «Hoy», «Ayer», «Sábado 26 de diciembre». */
export function porDia(recibidos: AvisoRecibido[], ahora: Date): DiaDeAvisos[] {
  const hoy = diaDe(ahora)
  const ayer = diaDe(new Date(ahora.getTime() - 86_400_000))
  const dias: DiaDeAvisos[] = []
  for (const r of recibidos) {
    const cuando = new Date(r.enviadoEn)
    const dia = diaDe(cuando)
    let grupo = dias.find((d) => d.dia === dia)
    if (!grupo) {
      const largo = cuando.toLocaleDateString('es-AR', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
      grupo = { dia, nombre: dia === hoy ? 'Hoy' : dia === ayer ? 'Ayer' : largo.charAt(0).toUpperCase() + largo.slice(1), avisos: [] }
      dias.push(grupo)
    }
    grupo.avisos.push({
      id: r.id,
      titulo: r.titulo,
      cuerpo: r.cuerpo,
      hora: cuando.toLocaleTimeString('es-AR', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false }),
      // Solo pantallas del superadmin, igual que al tocar la notificación.
      ir: rutaDeAviso(r.ir) ?? '/superadmin',
    })
  }
  return dias
}

export function useAvisosRecibidos() {
  const [intento, setIntento] = useState(0)
  const { data, status, error, loading } = useFetch(() => platformApi.avisosRecibidos(), [intento])
  return {
    cargando: loading,
    error: error ? noSePudo(status, 'No se pudieron cargar tus notificaciones.') : null,
    reintentar: () => setIntento((n) => n + 1),
    dias: data ? porDia(data, new Date()) : [],
  }
}
