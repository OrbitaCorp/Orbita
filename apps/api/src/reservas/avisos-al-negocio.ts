import type { Reserva, ReservaModulo } from '@prisma/client';
import type { DispatchPayload } from '../notifications/notifications.service';
import { cuandoEs } from './dominio/tiempo';

// ─── Lo que se le avisa al negocio de una reserva hecha desde su sitio ───────
//
// Hasta acá el negocio no se enteraba de nada: los avisos de una reserva eran
// solo para quien reservó (reservas-avisos.service.ts, por email). Con la app
// de celular, al dueño le llega una notificación cuando alguien reserva,
// cancela o cambia el horario desde el sitio (no cuando lo hace él mismo desde
// el panel). Pasa por el motor de avisos de siempre (NotificationsService):
// mismos roles, misma configuración por evento. Por ahora solo al celular: los
// paneles de Turnos, Alquileres y Gimnasio no tienen campana (PREFS_POR_EVENTO).
// Turnos y Alquileres mandan además un correo a los dueños (TurnosAvisosService
// y ReservasAvisosService.correoDeAlquileres): la app quedó solo para el equipo
// de Órbita el 22/12, y sin el correo el dueño no se enteraba.
//
// Lógica pura, probada en test/unit/reservas-avisos-al-negocio.unit-spec.ts.

export type EventoDeReserva = 'reserva_nueva' | 'reserva_cancelada' | 'reserva_reprogramada';

/** La pantalla del panel de cada módulo donde se ve la reserva (las de apps/web/src/modules/<módulo>/admin). */
export function rutaDeLaReserva(modulo: ReservaModulo, fecha: string): string {
  switch (modulo) {
    case 'TURNOS':
      return '/panel/turnos?vista=agenda';
    case 'ALQUILERES':
      return '/panel/alquileres?vista=reservas';
    case 'GIMNASIO':
      return `/panel/gimnasio?vista=clases&dia=${encodeURIComponent(fecha)}`;
  }
}

/**
 * Subrubros de Turnos con datos de salud sensibles (mismo criterio que el email
 * al paciente, SERVICIO_RESERVADO en reservas-avisos.service.ts): la notificación
 * pasa por los servidores de Google y Apple y se ve en la pantalla bloqueada, así
 * que no lleva ni el nombre de quien reservó ni el servicio. Dice cuándo y con quién.
 */
const SIN_DATOS_DEL_PACIENTE: ReadonlySet<string> = new Set(['psico']);

const TITULO: Record<ReservaModulo, Record<EventoDeReserva | 'pendiente', string>> = {
  TURNOS: { reserva_nueva: 'Nuevo turno', pendiente: 'Turno para confirmar', reserva_cancelada: 'Cancelaron un turno', reserva_reprogramada: 'Cambiaron un turno' },
  ALQUILERES: { reserva_nueva: 'Nueva reserva', pendiente: 'Reserva para confirmar', reserva_cancelada: 'Cancelaron una reserva', reserva_reprogramada: 'Cambiaron una reserva' },
  GIMNASIO: { reserva_nueva: 'Reservaron un lugar', pendiente: 'Lugar para confirmar', reserva_cancelada: 'Liberaron un lugar', reserva_reprogramada: 'Cambiaron un lugar' },
};

const primeraMayuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

export interface DatosDelAviso {
  /** 'sena_pagada' (Alquileres) se manda con la configuración de avisos de 'reserva_nueva': no es un evento aparte para prender o apagar. */
  evento: EventoDeReserva | 'sena_pagada';
  reserva: Pick<Reserva, 'modulo' | 'estado' | 'inicio' | 'fin' | 'fecha' | 'clienteNombre' | 'servicio' | 'id'> & Partial<Pick<Reserva, 'canceladaPor'>>;
  recursoNombre: string;
  subrubros: readonly string[];
  /** El horario de antes, si se reprogramó. */
  antes?: { inicio: Date; fin: Date };
  /** Otro título que el del evento (lo que hizo alguien del negocio: "Te pasaron un turno"). */
  titulo?: string;
}

export function avisoAlNegocio(d: DatosDelAviso): DispatchPayload {
  const { reserva: r, evento } = d;
  const reservado = r.modulo === 'TURNOS' && d.subrubros.some((s) => SIN_DATOS_DEL_PACIENTE.has(s));
  const cliente = reservado ? '' : r.clienteNombre.replace(/\s+/g, ' ').trim();
  const servicio = r.servicio && typeof r.servicio === 'object' ? (r.servicio as { nombre?: unknown }).nombre : undefined;
  const que = reservado
    ? d.recursoNombre ? `Con ${d.recursoNombre}` : ''
    : typeof servicio === 'string' && servicio ? (d.recursoNombre ? `${servicio} con ${d.recursoNombre}` : servicio) : d.recursoNombre;

  const clave = evento === 'reserva_nueva' && r.estado === 'PENDIENTE' ? 'pendiente' : evento;
  // La canceló el sistema: venció el plazo de la seña (dominio/plazo-sena.ts).
  // La seña que llega cuando la reserva ya no está: el lugar pudo haberse ocupado y la plata la tiene el negocio.
  const pagoTarde = evento === 'sena_pagada' && r.estado !== 'PENDIENTE' && r.estado !== 'CONFIRMADA';
  const quePaso = clave === 'sena_pagada' ? (pagoTarde ? 'Pagaron una reserva que ya no está activa' : 'Pagaron la seña')
    : evento === 'reserva_cancelada' && r.canceladaPor === 'SISTEMA' ? 'Se liberó sin seña' : TITULO[r.modulo][clave];
  const titulo = `${d.titulo ?? quePaso}${cliente ? `: ${cliente}` : ''}`;
  const cuando = primeraMayuscula(cuandoEs(r)) + (evento === 'reserva_reprogramada' && d.antes ? ` (antes: ${cuandoEs(d.antes)})` : '');
  const cuerpo = [que, cuando].filter(Boolean).join(' · ') + (clave === 'pendiente' ? '. Confirmala desde el panel.' : pagoTarde ? '. Comunicate para devolverle la seña o volver a reservarle.' : '');

  return {
    title: titulo,
    body: cuerpo,
    resourceType: 'reserva',
    resourceId: r.id,
    celular: { titulo, cuerpo, ruta: rutaDeLaReserva(r.modulo, r.fecha) },
  };
}
