// ─── Los íconos del panel ─────────────────────────────────────────────────────
//
// Salen del logo de Órbita: un trazo que se abre y un satélite arriba a la derecha. Las reglas del juego:
//
//  · Todos llevan el mismo satélite, en el mismo lugar. Es un círculo aparte, con la clase `sa-sat`, para que el
//    estilo lo encienda en azul cuando la sección está abierta.
//  · El dibujo se corta a 4,5 de su centro: el aire queda siempre igual, como en el aro del logo.
//  · Lo de afuera va de 3,45 a 20,55 y las rectas caen cerca del medio de un píxel a 17 y a 18 px, que es como se ven
//    en el menú de la compu.
//
// Se usan igual que los de lucide: `<IconoSoporte size={18} strokeWidth={1.75} aria-hidden="true" />`.

import { forwardRef, type ForwardRefExoticComponent, type ReactNode, type RefAttributes, type SVGProps } from 'react'

export interface PropsDeIcono extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  size?: string | number
}
export type IconoOrbita = ForwardRefExoticComponent<PropsDeIcono & RefAttributes<SVGSVGElement>>

function icono(nombre: string, trazos: ReactNode): IconoOrbita {
  const Icono = forwardRef<SVGSVGElement, PropsDeIcono>(({ size = 24, strokeWidth = 1.75, children, ...resto }, ref) => (
    <svg
      ref={ref} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={children || resto.role || resto['aria-label'] || resto['aria-labelledby'] ? undefined : true} {...resto}
    >
      {trazos}
      <circle className="sa-sat" cx={19.1} cy={4.9} r={2.1} fill="currentColor" stroke="none" />
      {children}
    </svg>
  ))
  Icono.displayName = nombre
  return Icono
}

/** El tablero, con las barras del mes. */
export const IconoResumen = icono('IconoResumen', <>
  <path d="M14.84 3.45H6.3A2.85 2.85 0 0 0 3.45 6.3v11.4a2.85 2.85 0 0 0 2.85 2.85h11.4a2.85 2.85 0 0 0 2.85-2.85V9.16" />
  <path d="M7.55 13.6v2.7M12 9.1v7.2M16.45 11.9v4.4" />
</>)

/** El local, con el toldo. */
export const IconoNegocios = icono('IconoNegocios', <>
  <path d="M14.6 4.85H7.4a2 2 0 0 0-1.75 1.03L3.45 9.16a2.85 2.85 0 0 0 5.7 0a2.85 2.85 0 0 0 5.7 0a2.85 2.85 0 0 0 5.7 0" />
  <path d="M4.85 11.7v6.85a2 2 0 0 0 2 2h10.3a2 2 0 0 0 2-2V11.7" />
  <path d="M8.95 20.55v-2.4a3.05 3.05 0 0 1 6.1 0v2.4" />
</>)

/** El portafolio: los clientes que llevamos. */
export const IconoCartera = icono('IconoCartera', <>
  <path d="M15.8 8H6.3a2.85 2.85 0 0 0-2.85 2.85v6.85a2.85 2.85 0 0 0 2.85 2.85h11.4a2.85 2.85 0 0 0 2.85-2.85V9.16" />
  <path d="M8.6 8V6.25a1.8 1.8 0 0 1 1.8-1.8h1.5a1.8 1.8 0 0 1 1.8 1.8V8" />
  <path d="M3.45 13.6h17.1" />
</>)

/** Una consulta. */
export const IconoSoporte = icono('IconoSoporte', <>
  <path d="M20.11 9.29A8.55 8.55 0 0 1 12 20.55H5.45a2 2 0 0 1-2-2V12A8.55 8.55 0 0 1 14.71 3.89" />
  <path d="M9.15 9.4a2.85 2.85 0 1 1 4.6 2.25c-1.05.85-1.75 1.35-1.75 2.45M12 17.15h.01" />
</>)

/** El recorrido de una tienda, de etapa en etapa. */
export const IconoSeguimiento = icono('IconoSeguimiento', <>
  <circle cx={6.2} cy={17.8} r={2.75} />
  <path d="M8.95 17.8h8.35a3.24 3.24 0 0 0 0-6.48H6.7a3.24 3.24 0 0 1 0-6.47h7.9" />
</>)

/** Dos personas; la cabeza de la segunda es el satélite. */
export const IconoDuenos = icono('IconoDuenos', <>
  <circle cx={9} cy={7.1} r={2.9} />
  <path d="M3.45 20.55v-1a5.55 5.55 0 0 1 11.1 0v1" />
  <path d="M17.55 9.75a4.5 4.5 0 0 1 3 4.25v2.3" />
</>)

/** El mundo. */
export const IconoDominios = icono('IconoDominios', <>
  <path d="M20.11 9.29A8.55 8.55 0 1 1 14.71 3.89" />
  <path d="M12 3.45c-2.2 2.35-3.3 5.2-3.3 8.55s1.1 6.2 3.3 8.55c2.2-2.35 3.3-5.2 3.3-8.55S14.2 5.8 12 3.45ZM3.45 12h17.1" />
</>)

/** El signo de porcentaje. */
export const IconoDescuentos = icono('IconoDescuentos', <>
  <circle cx={7} cy={7} r={3.55} />
  <circle cx={17} cy={17} r={3.55} />
  <path d="M4.6 19.4L15.92 8.08" />
</>)

/** La etiqueta del precio; el satélite es el agujero. */
export const IconoCampanias = icono('IconoCampanias', <>
  <path d="M14.84 3.45L12.39 3.45A2.4 2.4 0 0 0 10.7 4.15L3.82 11.03A2.4 2.4 0 0 0 3.82 14.42L9.58 20.18A2.4 2.4 0 0 0 12.97 20.18L19.85 13.3A2.4 2.4 0 0 0 20.55 11.61L20.55 9.16" />
</>)

/** La billetera, y la moneda que sale. */
export const IconoCostos = icono('IconoCostos', <>
  <path d="M14.6 4.85H5.68a2.23 2.23 0 0 0 0 4.46h12.6a2.27 2.27 0 0 1 2.27 2.27v5.35a2.27 2.27 0 0 1-2.27 2.27H6.3a2.85 2.85 0 0 1-2.85-2.85V7.1" />
  <path d="M20.55 12.4h-2.9a1.85 1.85 0 0 0 0 3.7h2.9" />
</>)

/** El megáfono. */
export const IconoMarketing = icono('IconoMarketing', <>
  <path d="M13.05 5.58A1.1 1.1 0 0 1 14.8 6.07L17.85 15.24A1.1 1.1 0 0 1 16.75 16.69L9.1 16.29A0.6 0.6 0 0 0 8.88 16.32L6.25 17.2A2.1 2.1 0 0 1 3.59 15.87L3.01 14.13A2.1 2.1 0 0 1 4.34 11.47L6.98 10.6A0.6 0.6 0 0 0 7.17 10.49Z" />
  <path d="M7.08 10.56L8.99 16.28" />
  <path d="M6.62 17.07L8.38 20.15A1.5 1.5 0 0 0 10.16 20.83L10.48 20.72A1.5 1.5 0 0 0 11.26 18.46L10.59 17.45" />
</>)

/** El mensaje y a dónde lleva cada botón. */
export const IconoPlantillas = icono('IconoPlantillas', <>
  <path d="M5.45 9h1.5a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-1.5a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Z" />
  <path d="M14.6 4.85H13.9a2.2 2.2 0 0 0-2.2 2.2v8.55a2.2 2.2 0 0 0 2.2 2.2h2.05M8.95 12h2.75" />
  <circle cx={18.25} cy={17.8} r={2.3} />
</>)

/** El sobre. */
export const IconoCorreo = icono('IconoCorreo', <>
  <path d="M14.6 4.85H6.3A2.85 2.85 0 0 0 3.45 7.7v8.65A2.85 2.85 0 0 0 6.3 19.2h11.4a2.85 2.85 0 0 0 2.85-2.85V9.16" />
  <path d="M4.35 6.6l6.4 5.65a1.9 1.9 0 0 0 2.5 0L17.3 9.02" />
</>)

/** La página y el lápiz. */
export const IconoSitio = icono('IconoSitio', <>
  <path d="M14.6 4.85H6.3A2.85 2.85 0 0 0 3.45 7.7v8.65A2.85 2.85 0 0 0 6.3 19.2h2.65M3.45 9.3h11.3" />
  <path d="M12.1 20.55l.6-3.2 5.05-5.05a1.84 1.84 0 0 1 2.6 2.6L15.3 19.95Z" />
</>)

/** Tres piezas armadas, y la que viene. */
export const IconoModulos = icono('IconoModulos', <>
  <path d="M12 12V5.45a2 2 0 0 0-2-2H5.45a2 2 0 0 0-2 2v13.1a2 2 0 0 0 2 2h13.1a2 2 0 0 0 2-2V14a2 2 0 0 0-2-2H3.45M12 12v8.55" />
</>)

/** Los pasos. */
export const IconoWizard = icono('IconoWizard', <>
  <path d="M14.85 6.38V12.4H9.15v4.1h-5.7v2.85a1.2 1.2 0 0 0 1.2 1.2h14.7a1.2 1.2 0 0 0 1.2-1.2V9.16" />
</>)

/** El planeta del logo con los ojos de Orbi, que miran al satélite. */
export const IconoOrbi = icono('IconoOrbi', <>
  <path d="M20.11 9.29A8.55 8.55 0 1 1 14.71 3.89" />
  <path d="M10.3 9.2v2.1M15.05 9.2v2.1" />
</>)

/** La planilla de lo hecho. */
export const IconoAuditoria = icono('IconoAuditoria', <>
  <path d="M7.55 4.85H6.3A2.85 2.85 0 0 0 3.45 7.7v10a2.85 2.85 0 0 0 2.85 2.85h8.65a2.85 2.85 0 0 0 2.85-2.85V9.21" />
  <path d="M8.65 3.45h3.95a1.1 1.1 0 0 1 1.1 1.1v.6a1.1 1.1 0 0 1-1.1 1.1H8.65a1.1 1.1 0 0 1-1.1-1.1v-.6a1.1 1.1 0 0 1 1.1-1.1Z" />
  <path d="M7.55 13.4l2.25 2.25 4-4.5" />
</>)

/** El escudo con la cerradura. */
export const IconoAdmins = icono('IconoAdmins', <>
  <path d="M14.84 3.45H6.35a1.5 1.5 0 0 0-1.5 1.5v6.6c0 4.45 2.75 7.3 7.15 9 4.4-1.7 7.15-4.55 7.15-9V9.4" />
  <path d="M12 10.2v4.3" />
  <circle cx={12} cy={9.5} r={1.75} fill="currentColor" stroke="none" />
</>)

/** El pulso. */
export const IconoLogs = icono('IconoLogs', <>
  <path d="M2.9 12.3L5.42 12.3A0.8 0.8 0 0 0 6.18 11.75L8.19 5.54A0.7 0.7 0 0 1 9.54 5.59L12.75 18.7A0.7 0.7 0 0 0 14.09 18.77L17.57 9.13" />
</>)

/** El matraz, y la burbuja. */
export const IconoTesteo = icono('IconoTesteo', <>
  <path d="M7.8 3.45h7.04M8.95 3.45v5.4a2 2 0 0 1-.28 1.02L4.1 17.5a2 2 0 0 0 1.7 3.05h11.05a2 2 0 0 0 1.7-3.05l-4.57-7.63a2 2 0 0 1-.28-1.02v-5.4" />
  <path d="M6.15 15.05h10.35" />
</>)

/** El menú. */
export const IconoMas = icono('IconoMas', <>
  <path d="M3.45 4.85h11.15M3.45 12h17.1M3.45 19.15h17.1" />
</>)

/** La campana. */
export const IconoNotificaciones = icono('IconoNotificaciones', <>
  <path d="M14.63 4.36A5.65 5.65 0 0 0 5.9 9.1c0 3.95-1.2 5.25-2.25 6.35a.95.95 0 0 0 .7 1.6h14.4a.95.95 0 0 0 .7-1.6c-1.05-1.1-2.25-2.4-2.25-6.35" />
  <path d="M9.75 19.95a2.05 2.05 0 0 0 3.6 0" />
</>)

/** La cara que reconoce el teléfono. */
export const IconoRostro = icono('IconoRostro', <>
  <path d="M8.6 3.45H6.3A2.85 2.85 0 0 0 3.45 6.3v2.3M3.45 15.4v2.3a2.85 2.85 0 0 0 2.85 2.85h2.3M15.4 20.55h2.3a2.85 2.85 0 0 0 2.85-2.85v-2.3" />
  <path d="M8.95 9.2v1.2M15.05 9.2v1.2M12 9.2v3.35h-.95M8.95 15.2a4.4 4.4 0 0 0 6.1 0" />
</>)

/** El aro del logo, hecho reloj. */
export const IconoReloj = icono('IconoReloj', <>
  <path d="M20.11 9.29A8.55 8.55 0 1 1 14.71 3.89" />
  <path d="M12 7.3V12l3.1 2.1" />
</>)

/** El logo entero, con el planeta: el arranque de la app. */
export const IconoArranque = icono('IconoArranque', <>
  <path d="M20.11 9.29A8.55 8.55 0 1 1 14.71 3.89" />
  <circle cx={12} cy={12} r={2.95} fill="currentColor" stroke="none" />
</>)

/** Por id de sección (los de `NAV`), más `mas` y `notificaciones`. */
export const ICONOS: Record<string, IconoOrbita> = {
  resumen: IconoResumen,
  negocios: IconoNegocios,
  cartera: IconoCartera,
  soporte: IconoSoporte,
  seguimiento: IconoSeguimiento,
  duenos: IconoDuenos,
  dominios: IconoDominios,
  descuentos: IconoDescuentos,
  campanias: IconoCampanias,
  costos: IconoCostos,
  marketing: IconoMarketing,
  plantillas: IconoPlantillas,
  correo: IconoCorreo,
  sitio: IconoSitio,
  modulos: IconoModulos,
  wizard: IconoWizard,
  orbi: IconoOrbi,
  auditoria: IconoAuditoria,
  admins: IconoAdmins,
  logs: IconoLogs,
  testeo: IconoTesteo,
  mas: IconoMas,
  notificaciones: IconoNotificaciones,
}
