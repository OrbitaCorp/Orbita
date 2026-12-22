// ─── Las notificaciones del negocio, en el armazón ──────────────────────────
//
// Lo usa Armazon.tsx. Junta lo del teléfono (telefono.ts) con lo que pasa en
// la app: cuenta a la página cómo están (cada vez que cambian), atiende lo que
// la página pide, abre la pantalla de la notificación tocada e invita a
// activarlas la primera vez que se ve el panel de un negocio.

import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as Notifications from 'expo-notifications'
import { conRechazo, corresponderInvitar, type EstadoDelTelefono } from './aviso'
import {
  DISPONIBLE, PRUEBA, abrirAjustes, configurar, guardarRecuerdo, leerEstado, leerRecuerdoGuardado, mostrarAvisoDePrueba,
  olvidarToken, pedirPermiso, traerAvisosDePrueba, urlDeLaRespuesta,
} from './telefono'

// Cuánto tiene que estar el panel a la vista sin ningún cuadro de la página
// abierto antes de invitar: que la persona vea dónde está, y que la web abra
// antes lo suyo. Novedades se abre sola entre 1 y 4 segundos después de entrar a
// Inicio (cuando la web termina de cargar lo suyo): con 2,5 s la invitación le
// ganaba y quedaban las dos encima (visto en el emulador el 07/12). Cada cuadro
// que se abre vuelve a empezar la cuenta.
const DEMORA_DE_LA_INVITACION_MS = 6000
// Solo al probar en una computadora (ver aviso.ts): cada cuánto se buscan avisos nuevos.
const CADA_CUANTO_PRUEBA_MS = 2000

export interface Telefono {
  /** Si está la invitación a activarlas encima del panel. */
  invitando: boolean
  /** La página pidió algo (mensaje 'notificaciones' del puente). */
  atender: (accion: 'estado' | 'pedir' | 'ajustes') => void
  /** Qué se ve: true si es el panel de un negocio. Es donde se invita. */
  enElPanel: (siONo: boolean) => void
  /** Si la página tiene un cuadro abierto: mientras tanto no se invita (nada de un cuadro encima de otro). */
  conCuadro: (siONo: boolean) => void
  aceptar: () => void
  rechazar: () => void
}

function useUltimo<T>(valor: T) {
  const ref = useRef(valor)
  useEffect(() => {
    ref.current = valor
  }, [valor])
  return ref
}

export function useTelefono({ alTocar, contar }: {
  /** Tocaron una notificación: abrir esta página. */
  alTocar: (url: string) => void
  /** Hay un estado nuevo para contarle a la página. */
  contar: (estado: EstadoDelTelefono) => void
}): Telefono {
  const [estado, setEstado] = useState<EstadoDelTelefono | null>(null)
  const [enPanel, setEnPanel] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [invitando, setInvitando] = useState(false)
  // Una invitación por vez que se abre la app, como mucho.
  const yaInvito = useRef(false)
  const alTocarRef = useUltimo(alTocar)
  const contarRef = useUltimo(contar)

  const publicar = useCallback((nuevo: EstadoDelTelefono) => {
    setEstado(nuevo)
    contarRef.current(nuevo)
  }, [contarRef])

  const actualizar = useCallback(async () => {
    publicar(await leerEstado())
  }, [publicar])

  // Al arrancar: canales y qué hacer con lo que llega con la app abierta, y cómo está el permiso.
  useEffect(() => {
    configurar()
    void actualizar()
  }, [actualizar])

  // Tocaron una notificación con la app abierta o en segundo plano. (La que abrió
  // la app la resuelve Armazon al arrancar con urlDeArranque.)
  useEffect(() => {
    const suscripcion = Notifications.addNotificationResponseReceivedListener(respuesta => {
      const url = urlDeLaRespuesta(respuesta)
      if (url) alTocarRef.current(url)
    })
    return () => suscripcion.remove()
  }, [alTocarRef])

  // El sistema cambió el token del teléfono (pasa, por ejemplo, al restaurarlo).
  useEffect(() => {
    if (!DISPONIBLE) return
    const suscripcion = Notifications.addPushTokenListener(() => {
      olvidarToken()
      void actualizar()
    })
    return () => suscripcion.remove()
  }, [actualizar])

  // Al volver a la app el permiso puede ser otro (lo cambió en los ajustes).
  useEffect(() => {
    let anterior = AppState.currentState
    const suscripcion = AppState.addEventListener('change', ahora => {
      if (ahora === 'active' && anterior !== 'active') void actualizar()
      anterior = ahora
    })
    return () => suscripcion.remove()
  }, [actualizar])

  // Solo al probar en una computadora: los avisos que la API mandó a este teléfono.
  const token = estado?.token ?? null
  useEffect(() => {
    if (!PRUEBA || !token) return
    const intervalo = setInterval(() => {
      void traerAvisosDePrueba(token).then(avisos => {
        for (const aviso of avisos) void mostrarAvisoDePrueba(aviso).catch(() => {})
      })
    }, CADA_CUANTO_PRUEBA_MS)
    return () => clearInterval(intervalo)
  }, [token])

  const pedir = useCallback(async () => {
    const despues = await pedirPermiso()
    // Dijo que no en el pedido del sistema: cuenta como un "Ahora no".
    if (despues.disponible && despues.permiso !== 'concedido') await guardarRecuerdo(conRechazo(leerRecuerdoGuardado(), Date.now()))
    publicar(despues)
  }, [publicar])

  const atender = useCallback((accion: 'estado' | 'pedir' | 'ajustes') => {
    if (accion === 'pedir') {
      setInvitando(false)
      void pedir()
    } else if (accion === 'ajustes') {
      abrirAjustes()
    } else {
      void actualizar()
    }
  }, [actualizar, pedir])

  // La invitación: con el panel de un negocio a la vista y sin un cuadro de la
  // página abierto, si todavía no dijo que sí ni que no (o dijo "Ahora no" hace
  // más de una semana).
  useEffect(() => {
    if (!enPanel || ocupado || !estado || yaInvito.current) return
    if (!corresponderInvitar(estado, leerRecuerdoGuardado(), Date.now())) return
    const espera = setTimeout(() => {
      yaInvito.current = true
      setInvitando(true)
    }, DEMORA_DE_LA_INVITACION_MS)
    return () => clearTimeout(espera)
  }, [enPanel, ocupado, estado])

  const enElPanel = useCallback((siONo: boolean) => {
    setEnPanel(siONo)
    // Se fue del panel (cerró sesión): la invitación no queda encima de la entrada.
    if (!siONo) setInvitando(false)
  }, [])

  const conCuadro = useCallback((siONo: boolean) => setOcupado(siONo), [])

  const aceptar = useCallback(() => {
    setInvitando(false)
    void pedir()
  }, [pedir])

  const rechazar = useCallback(() => {
    setInvitando(false)
    void guardarRecuerdo(conRechazo(leerRecuerdoGuardado(), Date.now()))
  }, [])

  return { invitando, atender, enElPanel, conCuadro, aceptar, rechazar }
}
