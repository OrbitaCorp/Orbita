// Las novedades del panel de Turnos (el botón de la estrella en el encabezado, NovedadesTurnos.tsx).
//
// Para publicar una: guardá su imagen (16:9, svg o png) en apps/web/public/novedades/ y sumá la entrada ARRIBA, con un
// `id` que no se haya usado. Al dueño y a los administradores se les abre sola al entrar al Resumen, dura hasta que la
// leen y 3 días más. Lo mismo que en Tienda, que tiene su propia lista (ventas/panel/ayuda/novedades.ts).
//
// `irA.seccion` es una vista del panel (?vista=) y `irA.query.tab`, una pestaña de Configuración.
import type { Novedad } from '@/modules/ventas/panel/ayuda/novedades'
import type { Vista } from './secciones'

export const NOVEDADES_TURNOS: readonly Novedad<Vista>[] = [
  {
    id: 'turnos-membresias-qr',
    etiqueta: 'Nuevo',
    modulo: 'Turnos',
    titulo: 'Membresías por mes y un QR para tu mostrador',
    descripcion: 'Quien viene seguido te paga una vez por mes. Y con un solo cartel ven sus puntos, avisan que llegaron o te dejan una reseña.',
    puntos: [
      'Vos elegís el precio, los servicios y cuántas veces por mes',
      'Cobrás como quieras y anotás el pago: no hace falta Mercado Pago',
      'Cada turno se descuenta solo, y avisamos antes de que venza',
      'El QR se imprime una vez y no cambia. Lo que piden, lo aceptás vos',
      'Incluido en el Avanzado y en los días de prueba',
    ],
    imagenes: [{ src: '/novedades/turnos-membresias-qr.svg', epigrafe: 'Una membresía con sus pagos, y el cartel del mostrador' }],
    irA: { texto: 'Ir a Avanzado', seccion: 'avanzado' },
  },
  {
    id: 'turnos-correos',
    etiqueta: 'Nuevo',
    modulo: 'Turnos',
    titulo: 'Correos para vos, tu equipo y tus clientes',
    descripcion: 'Órbita les avisa a los tres lo que pasa con los turnos, sin costo. Vos elegís cuáles salen.',
    puntos: [
      'A la mañana, los turnos de hoy; los lunes, cómo fue la semana',
      'Cada persona del equipo recibe los de su agenda, y un aviso cuando le registrás un pago',
      'A tus clientes, el comprobante de la seña y un gracias al día siguiente',
    ],
    imagenes: [{ src: '/novedades/turnos-correos.svg', epigrafe: 'El correo de la mañana, con los turnos de hoy' }],
    irA: { texto: 'Elegir qué correos salen', seccion: 'mensajes' },
  },
  {
    id: 'turnos-orbi-dueno',
    etiqueta: 'Nuevo',
    modulo: 'Turnos',
    titulo: 'Manejá tu negocio por WhatsApp',
    descripcion: 'Escribile a Orbi, el asistente de Órbita, como le escribirías a un empleado. Lo atiende el WhatsApp de Órbita y no el de tu negocio, así que tus clientes no ven nada.',
    puntos: [
      'Preguntale cómo viene tu agenda',
      'Pedile que cambie el precio de un servicio',
      'Avisale que un día no trabajás y lo cierra en tu agenda',
      'Antes de cambiar algo te lo muestra y espera tu confirmación',
      'Incluido en el Avanzado y en los días de prueba',
    ],
    imagenes: [{ src: '/novedades/turnos-orbi-dueno.svg', epigrafe: 'Le avisás que no trabajás y Orbi cierra el día' }],
    irA: { texto: 'Abrir el WhatsApp de Orbi', textoSinWhatsapp: 'Ver los planes', seccion: 'configuracion', query: { tab: 'suscripcion' }, whatsappOrbi: true },
  },
  {
    id: 'turnos-gastos-metricas',
    etiqueta: 'Nuevo',
    modulo: 'Turnos',
    titulo: 'Gastos, adelantos y métricas de cada uno',
    descripcion: 'En Ganancias podés anotar los gastos y los adelantos, y ver cómo le fue a cada persona del equipo.',
    puntos: [
      'Los gastos se anotan en el momento, con su monto',
      'Los adelantos se descuentan de lo que le toca cobrar a esa persona',
      'Cada uno, con su cuenta, ve solo lo suyo',
    ],
    imagenes: [{ src: '/novedades/turnos-gastos-metricas.svg', epigrafe: 'Lo que facturó, lo que adelantaste y lo que le queda por cobrar' }],
    irA: { texto: 'Ir a Ganancias', seccion: 'ganancias' },
  },
  {
    id: 'turnos-costo-whatsapp',
    etiqueta: 'Mejora',
    modulo: 'Turnos',
    titulo: 'Cuánto gastás en recordatorios por WhatsApp',
    descripcion: 'Meta cobra los recordatorios que salen por WhatsApp. Ahora ves el precio de cada uno y cuánto sería por mes, antes de conectar tu número.',
    puntos: [
      'Una tabla con el costo por mes, de 100 a 1.000 recordatorios',
      'Qué mensajes son gratis y cuáles no',
      'Se paga directo a Meta: Órbita no te cobra los mensajes',
    ],
    imagenes: [{ src: '/novedades/turnos-costo-whatsapp.svg', epigrafe: 'El costo por mes, según cuántos recordatorios salen' }],
    irA: { texto: 'Ver los costos', seccion: 'mensajes' },
  },
  {
    id: 'turnos-whatsapp-formulario',
    etiqueta: 'Nuevo',
    modulo: 'Turnos',
    titulo: 'Tus clientes sacan turno sin salir de WhatsApp',
    descripcion: 'Cuando alguien te escribe para pedir un turno, Orbi le manda un formulario que se abre dentro del chat. Elige, confirma y el turno queda en tu agenda.',
    puntos: [
      'Elige el servicio, con quién, el día y la hora',
      'Solo aparecen los horarios que tenés libres',
      'Hace falta tu WhatsApp Business conectado y Orbi prendido',
      'Es del Avanzado, que Centro y los días de prueba ya traen',
    ],
    imagenes: [{ src: '/novedades/turnos-whatsapp-formulario.svg', epigrafe: 'El formulario se abre adentro del chat' }],
    irA: { texto: 'Ir a Recordatorios y mensajes', seccion: 'mensajes' },
  },
  {
    id: 'turnos-cambiar-espacio',
    etiqueta: 'Nuevo',
    modulo: 'Turnos',
    titulo: 'Cambiá entre tus negocios desde el menú',
    descripcion: 'Si tenés más de un negocio con el mismo email, pasás de uno a otro sin cerrar la sesión.',
    puntos: [
      'Tocá el nombre de tu negocio, arriba en la barra lateral',
      'Elegí a cuál querés entrar',
      'Desde ahí también creás otro, con su agenda y su plan',
    ],
    imagenes: [{ src: '/novedades/turnos-cambiar-espacio.svg', epigrafe: 'Tus negocios, desde la barra lateral' }],
  },
  {
    id: 'turnos-fidelidad-faltas-volver',
    etiqueta: 'Nuevo',
    modulo: 'Turnos',
    titulo: 'Que vuelvan y que no falten',
    descripcion: 'Tres funciones para tener la agenda más llena. Las prendés de a una, según lo que le sirva a tu rubro.',
    puntos: [
      'Tarjeta de fidelidad: cada tantos turnos, uno gratis o con descuento',
      'Te toca volver: un WhatsApp cuando se cumple el tiempo de su próximo turno',
      'Regla para quien falta: quien faltó sin avisar reserva con seña. Está en todos los planes',
      'Las otras dos son del Avanzado',
    ],
    imagenes: [{ src: '/novedades/turnos-fidelidad-faltas-volver.svg', epigrafe: 'La tarjeta de sellos y el aviso para volver' }],
    irA: { texto: 'Ir a Avanzado', seccion: 'avanzado' },
  },
]
