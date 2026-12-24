// Los primeros pasos del panel de Turnos, en pantalla. Mismas piezas y mismo comportamiento que en Tienda
// (ventas/panel/ayuda): una tarjeta pide cada paso con su barra de avance, una franja acompaña en la pantalla del paso y
// un foco señala el botón. Qué se muestra y qué dice sale de primerosPasos.ts.
//
// La monta PanelTurnos solo para el dueño o un administrador de un negocio real, en su propio panel. Para volver a verla
// en un negocio que ya está andando: ?ayuda=probar (solo en ese navegador, sin tocar datos) y ?ayuda=salir.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { useAuth } from '@/hooks/useAuth'
import { panelEstadoVerificacionEmail } from '@/lib/api'
import { comandoDeQuery } from '@/modules/ventas/panel/ayuda/acceso'
import Foco from '@/modules/ventas/panel/ayuda/Foco'
import { EstilosAyuda, Tarjeta } from '@/modules/ventas/panel/ayuda/piezas'
import { enlaceDeOrbi, useNumeroDeOrbi } from '@/modules/ventas/panel/whatsapp/orbiPorWhatsapp'
import type { RubroTurnos } from '../datos'
import type { PlanTurnos } from '../datos/planes'
import {
  DONDE, GUIA_VACIA, POSPONER_GUIA_MS, copyDelCierre, copyDelPaso, copyDeOrbi, decidirGuia, guardarGuia, leerGuia, pasosDe,
  type EstadoGuia, type PasoTurnos, type VistaGuia,
} from './primerosPasos'
import type { Vista } from './secciones'

interface Entrada {
  /** Si corresponde: negocio real, con su dueño mirando su panel y todo cargado. */
  activa: boolean
  rubro: RubroTurnos
  elegido: PlanTurnos | null
  vista: Vista
  tab?: string
  agendas: number
  hayTurnos: boolean
  hayClientes: boolean
  onIr: (vista: Vista, tab?: string) => void
  /** Abre el turno nuevo. */
  onAgendar: () => void
  enlaceReserva: () => string
}

export interface GuiaTurnos {
  /** Hay algo de la guía en pantalla: las novedades esperan. */
  enCurso: boolean
  /** Hizo algo en la pantalla de un paso. */
  toco: (paso: PasoTurnos) => void
  /** Terminó un paso: el que sigue se ofrece ahí mismo. */
  hizo: (paso: PasoTurnos) => void
  franja: React.ReactNode
  encima: React.ReactNode
}

const sumar = (lista: PasoTurnos[], p: PasoTurnos) => (lista.includes(p) ? lista : [...lista, p])

export function usePrimerosPasosTurnos(e: Entrada): GuiaTurnos {
  const router = useRouter()
  const { user } = useAuth()
  const negocioId = user?.type === 'member' && (user.role === 'owner' || user.role === 'admin') ? user.business.id : null
  // Qué se guardó en este dispositivo, junto con de qué negocio es: al cambiar de espacio se lee el del otro.
  const [memoria, setMemoria] = useState<{ de: string | null; estado: EstadoGuia }>(() => ({ de: negocioId, estado: negocioId && typeof window !== 'undefined' ? leerGuia(negocioId) : GUIA_VACIA }))
  if (memoria.de !== negocioId) setMemoria({ de: negocioId, estado: negocioId ? leerGuia(negocioId) : GUIA_VACIA })
  const estado = memoria.estado
  const [recien, setRecien] = useState<PasoTurnos | null>(null)
  // La hora con la que se decide si «Más tarde» ya pasó: alcanza con la de cuando se abrió el panel.
  const [ahora] = useState(() => Date.now())
  const [copiado, setCopiado] = useState(false)
  // El paso cuyo foco ya cumplió: se va con el primer toque, no hace falta acertarle al botón.
  const [focoVisto, setFocoVisto] = useState<PasoTurnos | null>(null)

  const cambiar = useCallback((cambio: (x: EstadoGuia) => EstadoGuia) => {
    setMemoria(m => {
      const nuevo = cambio(m.estado)
      if (m.de) guardarGuia(m.de, nuevo)
      return { ...m, estado: nuevo }
    })
  }, [])

  const activa = e.activa && !!negocioId
  const pasos = useMemo(() => pasosDe(e.rubro, e.elegido), [e.rubro, e.elegido])
  const que: VistaGuia = activa
    ? decidirGuia({ estado, pasos, vista: e.vista, tab: e.tab, agendas: e.agendas, hayTurnos: e.hayTurnos, hayClientes: e.hayClientes, recien, ahora })
    : { tipo: 'nada' }

  // ── ?ayuda=probar | reiniciar | salir ──
  const comando = activa ? comandoDeQuery(router.query.ayuda) : null
  useEffect(() => {
    if (!comando) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cambiar(() => (comando === 'salir' ? { ...GUIA_VACIA, tramo: 'fin' } : { ...GUIA_VACIA, enCurso: true, probando: true }))
    const { ayuda: _quitar, ...resto } = router.query
    void _quitar
    // La orden se consume: recargar la página no vuelve a empezar.
    void router.replace({ pathname: router.pathname, query: resto }, undefined, { shallow: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comando])

  // Quien llegó a verla la sigue, aunque en el medio le entre su primer turno.
  const visible = que.tipo !== 'nada'
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (visible && !estado.enCurso) cambiar(x => ({ ...x, enCurso: true }))
  }, [visible, estado.enCurso, cambiar])

  const conFoco = que.tipo === 'tira' ? que.paso : null
  useEffect(() => {
    if (!conFoco) return
    const alTocar = () => setFocoVisto(conFoco)
    window.addEventListener('pointerdown', alTocar)
    return () => window.removeEventListener('pointerdown', alTocar)
  }, [conFoco])

  // ── Lo último: confirmar el email, si falta. Sin respuesta no se pide nada: no se puede comprobar. ──
  const [sinConfirmar, setSinConfirmar] = useState(false)
  const tocaCorreo = que.tipo === 'correo'
  const terminar = useCallback(() => cambiar(x => ({ ...x, tramo: 'fin', probando: false })), [cambiar])
  useEffect(() => {
    if (!tocaCorreo) return
    let vigente = true
    panelEstadoVerificacionEmail().then(
      r => { if (!vigente) return; if (r.emailVerified) terminar(); else setSinConfirmar(true) },
      () => { if (vigente) terminar() },
    )
    return () => { vigente = false }
  }, [tocaCorreo, terminar])

  // El número se pide recién con la guía en pantalla. Sin número (apagado, o sin el Avanzado) ese paso no va.
  const numeroOrbi = useNumeroDeOrbi(activa && visible)

  const toco = (paso: PasoTurnos) => { if (activa && estado.enCurso) cambiar(x => ({ ...x, tocados: sumar(x.tocados, paso) })) }
  const hizo = (paso: PasoTurnos) => {
    if (!activa || !estado.enCurso || estado.tramo !== 'pasos') return
    cambiar(x => ({ ...x, hechos: sumar(x.hechos, paso) }))
    // Si hizo otra cosa que la que tocaba, no se la interrumpe: queda hecha y sigue en el Resumen.
    if (que.tipo === 'tira' && que.paso === paso) setRecien(paso)
  }
  const pasarA = (tramo: EstadoGuia['tramo']) => cambiar(x => ({ ...x, tramo }))
  // Lo que sigue al cierre va en el Resumen: si terminó en otra pantalla, se la lleva.
  const seguirEnInicio = (tramo: EstadoGuia['tramo']) => { pasarA(tramo); if (e.vista !== 'resumen') e.onIr('resumen') }

  let franja: React.ReactNode = null
  let encima: React.ReactNode = null
  const numeroDe = (p: PasoTurnos) => pasos.indexOf(p) + 1

  if (que.tipo === 'tira') {
    const c = copyDelPaso(que.paso, e.rubro)
    franja = (
      <div role="status" className="tu-guia">
        <EstilosAyuda />
        <style>{CSS}</style>
        <span><b>Paso {numeroDe(que.paso)} de {pasos.length}</b> · {c.tira}</span>
        <button type="button" className="ayu-btn ayu-btn-txt" onClick={() => hizo(que.paso)}>{c.seguir}</button>
        {estado.probando && <button type="button" className="ayu-btn ayu-btn-txt" onClick={terminar}>Salir de la prueba</button>}
      </div>
    )
    encima = c.foco && focoVisto !== que.paso ? <Foco key={c.foco.objetivo} objetivo={c.foco.objetivo} texto={c.foco.texto} /> : null
  } else if (que.tipo === 'modal') {
    const paso = que.paso
    const c = copyDelPaso(paso, e.rubro)
    encima = (
      <Tarjeta
        key={paso}
        pasos={{ actual: numeroDe(paso), nombres: pasos.map(p => copyDelPaso(p, e.rubro).nombre) }}
        etiqueta={`Paso ${numeroDe(paso)} de ${pasos.length}`}
        titulo={c.titulo} texto={c.texto} boton={c.boton}
        onBoton={() => {
          setRecien(null)
          e.onIr(DONDE[paso].vista, DONDE[paso].tab)
          if (paso === 'turno') { setFocoVisto(paso); e.onAgendar() }
        }}
        secundario={c.despues}
        onSecundario={() => {
          // Los servicios hay que mirarlos: se vuelven a pedir otro día. Lo demás se puede saltear.
          if (paso === 'servicios') { setRecien(null); cambiar(x => ({ ...x, pospuestoHasta: Date.now() + POSPONER_GUIA_MS })) }
          else cambiar(x => ({ ...x, hechos: sumar(x.hechos, paso) }))
        }}
      />
    )
  } else if (que.tipo === 'cierre') {
    const c = copyDelCierre(e.rubro, e.elegido)
    encima = (
      <Tarjeta
        etiqueta="Listo" titulo={c.titulo} texto={c.texto} puntos={c.puntos}
        boton={copiado ? 'Link copiado' : 'Copiar mi link de reservas'}
        onBoton={() => { void navigator.clipboard?.writeText(e.enlaceReserva()).then(() => setCopiado(true), () => {}) }}
        secundario={numeroOrbi ? 'Seguir' : 'Terminar'}
        onSecundario={() => seguirEnInicio(numeroOrbi ? 'orbi' : 'correo')}
        cerrar={() => seguirEnInicio('correo')}
      />
    )
  } else if (que.tipo === 'orbi' && numeroOrbi) {
    const c = copyDeOrbi(e.rubro)
    encima = (
      <Tarjeta
        etiqueta="Orbi" titulo={c.titulo} texto={c.texto} puntos={c.puntos}
        boton="Escribirle a Orbi"
        onBoton={() => { window.open(enlaceDeOrbi(numeroOrbi), '_blank', 'noopener,noreferrer'); pasarA('correo') }}
        secundario="Después" onSecundario={() => pasarA('correo')} cerrar={() => pasarA('correo')}
      />
    )
  } else if (que.tipo === 'correo' && sinConfirmar) {
    encima = (
      <Tarjeta
        etiqueta="Por último" titulo="Confirmá tu email"
        texto="Así podés recuperar tu cuenta si alguna vez perdés el acceso. Te mandamos un código y lo pegás en Datos del negocio."
        boton="Confirmar mi email"
        onBoton={() => { terminar(); e.onIr('configuracion', 'negocio') }}
        secundario="Después" onSecundario={terminar} cerrar={terminar}
      />
    )
  }

  return { enCurso: visible && !(que.tipo === 'orbi' && !numeroOrbi), toco, hizo, franja, encima: encima && <><EstilosAyuda />{encima}</> }
}

const CSS = `
  .tu-guia { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; padding: 6px 16px; font-size: 13.5px; line-height: 1.45; color: var(--color-text); background: var(--color-surface-alt); border-bottom: 1px solid var(--color-border); }
  .tu-guia > span { flex: 1 1 240px; }
  .tu-guia > .ayu-btn { min-height: 44px; padding: 0 10px; font-size: 13.5px; }
`
