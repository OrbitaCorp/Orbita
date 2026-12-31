import type { Etapa } from './etapas';

// Cómo se llama cada etapa en el panel y qué la dispara. El mensaje de WhatsApp de cada una, con sus botones y lo que hacen, está
// en src/whatsapp/plantillas-seguimiento.ts: es una plantilla de Meta y lo que se toca vuelve por ahí.

export const ETAPAS_EN_EL_PANEL: Record<Etapa, { nombre: string; cuando: string }> = {
  bienvenida: { nombre: 'Recién creada', cuando: 'Se creó hace menos de 3 días y todavía no cargó lo que ofrece.' },
  sin_productos: { nombre: 'Sin cargar', cuando: 'Tiene 3 días o más y todavía no cargó nada (productos, destinos, agendas o espacios).' },
  sin_publicar: { nombre: 'Sin publicar', cuando: 'Ya cargó lo que ofrece pero la página sigue en borrador.' },
  sin_ventas: { nombre: 'Publicada sin clientes', cuando: 'Está publicada y todavía no recibió ningún pedido, reserva ni consulta.' },
  probando: { nombre: 'Probando', cuando: 'Está publicada hace una semana o más y todavía no hizo ningún pago: para saber qué le parece y si va a seguir.' },
  vendiendo: { nombre: 'Vendiendo', cuando: 'Ya recibió pedidos, reservas o consultas y el dueño entra seguido al panel.' },
  se_enfrio: { nombre: 'Se enfrió', cuando: 'Está publicada pero el dueño no entra al panel hace más de 14 días.' },
  por_vencer: { nombre: 'Por vencer', cuando: 'El período termina en 5 días o menos y no se renueva solo (cortesía o prueba).' },
  pago_pendiente: { nombre: 'Pago pendiente', cuando: 'Un cobro falló o la suscripción quedó suspendida.' },
  pausada: { nombre: 'Pausada', cuando: 'El dueño la pausó: nadie la ve ni le compra.' },
  baja: { nombre: 'Dada de baja', cuando: 'El dueño canceló la cuenta (se puede reactivar durante 60 días).' },
};

export function nombreDePila(nombreCompleto: string | null | undefined): string {
  return (nombreCompleto ?? '').trim().split(/\s+/)[0] ?? '';
}
