// Manejar la tienda hablándole a Orbi por WhatsApp es del plan Avanzado (decisión de Mateo, 19/12/2026; antes, por el número de
// Órbita, era para todos los planes). Los días de prueba son con el Avanzado, así que ahí anda todo. Con el plan normal (Base), o
// con la prueba vencida, Orbi contesta esto; pagar, entrar al panel, hablar con una persona y avisar de un error siguen andando.

export function mensajeSinAvanzado(p: { tienda: string; pruebaVencida: boolean; yaAvisado: boolean; esTurnos?: boolean }): string {
  if (p.esTurnos) return sinAvanzadoEnTurnos(p);
  if (p.pruebaVencida) {
    return [
      `Lo lamento, se terminaron los días de prueba de *${p.tienda}*, y con ellos las funciones avanzadas, como tenerme de asistente por acá.`,
      'Para seguir, escribime *quiero pagar* y te paso el link: elegí el plan *Avanzado* y me tenés de nuevo.',
    ].join('\n\n');
  }
  if (p.yaAvisado) {
    return 'Eso es del plan *Avanzado*, y tu tienda tiene el plan normal. Lo cambiás en tu panel, en Configuración → Suscripción. Si querés hablar con una persona del equipo, escribime *hablar con una persona*.';
  }
  return [
    `Lo lamento, *${p.tienda}* tiene el plan normal, y las funciones avanzadas, como tenerme de asistente por WhatsApp, son del plan *Avanzado*.`,
    'Con el Avanzado te cargo productos desde una foto, te armo la imagen para publicar, cambio precios y stock, creo descuentos y te cuento tus ventas, todo desde este chat.',
    'Lo cambiás en tu panel, en Configuración → Suscripción. Mientras tanto, tu tienda y tu panel siguen andando como siempre.',
  ].join('\n\n');
}

// En Turnos el Avanzado se suma a Independiente o a Equipo; Centro ya lo trae (planes-turnos.ts).
function sinAvanzadoEnTurnos(p: { tienda: string; pruebaVencida: boolean; yaAvisado: boolean }): string {
  if (p.pruebaVencida) {
    return [
      `Se terminaron los días de prueba de *${p.tienda}*, y con ellos el Avanzado, que me incluye como asistente por acá.`,
      'Para seguir, escribime *quiero pagar* y te paso el link: sumale el *Avanzado* a tu plan y me tenés de nuevo.',
    ].join('\n\n');
  }
  if (p.yaAvisado) {
    return 'Eso es del *Avanzado*, y tu plan no lo tiene. Lo sumás en tu panel, en Configuración → Suscripción. Si querés hablar con una persona del equipo, escribime *hablar con una persona*.';
  }
  return [
    `Tenerme de asistente por WhatsApp es del *Avanzado*, y el plan de *${p.tienda}* no lo tiene.`,
    'Con el Avanzado te cuento cómo viene tu agenda, la cierro cuando no trabajás, anoto y muevo turnos, cambio precios y anoto gastos, todo desde este chat.',
    'Lo sumás en tu panel, en Configuración → Suscripción. Mientras tanto, tu página de reservas y tu agenda siguen andando como siempre.',
  ].join('\n\n');
}
