// Los emails de una reserva (reservas-avisos.service.ts): concordancia, la seña
// según la config y el servicio que no se nombra en psicología (Turnos, 25/11).
import { ReservasAvisosService, sinEnlaces } from '../../src/reservas/reservas-avisos.service';
import { fmtPesos } from '../../src/common/utils/pesos';

const reserva = (over: Record<string, unknown> = {}) => ({
  id: 'r1', businessId: 'b1', modulo: 'TURNOS', clienteEmail: 'ana@ejemplo.invalid', clienteNombre: 'Ana', clienteId: null,
  tokenAcceso: 't'.repeat(32), codigo: 'ABCDEF', inicio: new Date('2026-11-30T13:00:00Z'), fin: new Date('2026-11-30T13:30:00Z'),
  servicio: { nombre: 'Sesión individual' }, precio: 30000, sena: 9000, pagado: 0, canceladaPor: null, motivoCancelacion: null, ...over,
}) as never;

function armar(negocio: Record<string, unknown> = {}, config: Record<string, unknown> | null = { senaReembolsable: true, cancelacionHastaHoras: 24 }, direccion: string | null = null) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', name: 'Consultorio Norte', subdomain: 'norte', industry: 'turnos', subrubros: ['consulta'], ...negocio }) },
    reservaConfig: { findUnique: jest.fn().mockResolvedValue(config) },
    branch: { findFirst: jest.fn().mockResolvedValue({ address: direccion }) },
    businessConfig: { findUnique: jest.fn().mockResolvedValue({ whatsapp: '3757 40-0000' }) },
  };
  const mail = { sendCustomEmail: jest.fn().mockResolvedValue(undefined) };
  const svc = new ReservasAvisosService(prisma as never, mail as never);
  const enviado = () => { const [para, asunto, html] = mail.sendCustomEmail.mock.calls[0]; return { para, asunto, html: html as string }; };
  return { svc, prisma, mail, enviado };
}

describe('ReservasAvisosService', () => {
  it('Turnos: confirmado, con el servicio, la seña a pagar y cuándo se devuelve', async () => {
    const { svc, enviado } = armar();
    await svc.confirmada(reserva(), 'Dra. Paz');
    const { para, asunto, html } = enviado();
    expect(para).toBe('ana@ejemplo.invalid');
    expect(asunto).toBe('Tu turno en Consultorio Norte está confirmado');
    expect(html).toContain('Sesión individual con Dra. Paz');
    expect(html).toContain('(a pagar: la coordinás con el negocio). Si cancelás hasta 24 horas antes, la seña se devuelve.');
    expect(html).toContain('https://norte.orbita.site/mi-turno/');
  });

  it('psicología: el email no nombra el servicio', async () => {
    const { svc, enviado } = armar({ subrubros: ['psico'] });
    await svc.confirmada(reserva(), 'Lic. Sosa');
    expect(enviado().html).toContain('Turno con Lic. Sosa');
    expect(enviado().html).not.toContain('Sesión individual');
  });

  it('Turnos: la confirmación y el recordatorio dicen dónde, con el mapa y el calendario', async () => {
    for (const cual of ['confirmada', 'recordatorio'] as const) {
      const { svc, enviado } = armar({ operatesPhysical: true }, undefined, 'Av. Brasil 100 <b>');
      await svc[cual](reserva(), 'Dra. Paz');
      expect(enviado().html).toContain('Av. Brasil 100 &lt;b&gt;<br><a href="https://www.google.com/maps/search/?api=1&amp;query=Av.%20Brasil%20100');
      expect(enviado().html).toContain('https://calendar.google.com/calendar/render?action=TEMPLATE&amp;');
      expect(enviado().html).toContain('20261130T130000Z%2F20261130T133000Z');
    }
  });

  it('sin local, a domicilio o si no se puede leer: no se dice la dirección del negocio y el correo sale igual', async () => {
    const online = armar({ operatesPhysical: false }, undefined, 'Mi casa 123');
    await online.svc.confirmada(reserva(), 'Dra. Paz');
    expect(online.enviado().html).not.toContain('Mi casa');
    const domicilio = armar({ operatesPhysical: true }, undefined, 'Av. Brasil 100');
    await domicilio.svc.confirmada(reserva({ notas: 'A domicilio: Córdoba 200' }), 'Dra. Paz');
    expect(domicilio.enviado().html).toContain('Es a domicilio');
    expect(domicilio.enviado().html).not.toContain('Brasil');
    const roto = armar({ operatesPhysical: true });
    roto.prisma.branch.findFirst.mockRejectedValue(new Error('sin base'));
    await roto.svc.confirmada(reserva(), 'Dra. Paz');
    expect(roto.enviado().asunto).toContain('está confirmado');
  });

  it('psicología: el evento del calendario tampoco nombra el servicio; Alquileres no lleva nada de esto', async () => {
    const psico = armar({ subrubros: ['psico'] });
    await psico.svc.confirmada(reserva(), 'Lic. Sosa');
    expect(decodeURIComponent(psico.enviado().html)).not.toMatch(/Sesión.individual/);
    const alq = armar({ industry: 'alquileres', subrubros: [], operatesPhysical: true }, undefined, 'Av. Brasil 100');
    await alq.svc.confirmada(reserva({ modulo: 'ALQUILERES', servicio: null }), 'Cabaña 1');
    expect(alq.enviado().html).not.toMatch(/Brasil|calendar\.google/);
  });

  it('la seña de un turno que no entró: cuánto es, y no dice que el lugar se libera', async () => {
    const { svc, enviado } = armar();
    await svc.faltaLaSenaDelTurno(reserva(), 'Dra. Paz');
    expect(enviado().asunto).toBe('Falta la seña de tu turno en Consultorio Norte');
    expect(enviado().html).toContain(fmtPesos(9000));
    expect(enviado().html).not.toMatch(/liber/);
  });

  it('nadie lo confirmó: que se comunique antes de ir, con el WhatsApp del negocio', async () => {
    const { svc, enviado } = armar();
    await svc.nadieConfirmo(reserva(), 'Dra. Paz');
    expect(enviado().asunto).toBe('Tu turno en Consultorio Norte sigue sin confirmar');
    expect(enviado().html).toContain('https://wa.me/5493757400000');
  });

  it('una seña pagada que no se devuelve lo dice así', async () => {
    const { svc, enviado } = armar({}, { senaReembolsable: false, cancelacionHastaHoras: 24 });
    await svc.pendiente(reserva({ pagado: 9000 }), 'Dra. Paz');
    expect(enviado().html).toContain(`Seña: ${fmtPesos(9000)} (pagada). La seña no se devuelve si cancelás.`);
  });

  it('Alquileres: "tu reserva está confirmada" y "fue cancelada"', async () => {
    const a = armar({ industry: 'alquileres', subrubros: [] });
    await a.svc.confirmada(reserva({ modulo: 'ALQUILERES', servicio: null, sena: 0 }), 'Cabaña 1');
    expect(a.enviado().asunto).toBe('Tu reserva en Consultorio Norte está confirmada');
    const b = armar({ industry: 'alquileres', subrubros: [] });
    await b.svc.cancelada(reserva({ modulo: 'ALQUILERES', servicio: null }), 'Cabaña 1', 'SIN_SENA');
    expect(b.enviado().asunto).toBe('Tu reserva en Consultorio Norte fue cancelada');
  });

  it('Gimnasio: el enlace personal es /mi-clase y dice lo que se puede hacer (ver o cancelar: no se reprograma)', async () => {
    const { svc, enviado } = armar({ industry: 'gimnasio', subrubros: ['crossfit'] });
    await svc.confirmada(reserva({ modulo: 'GIMNASIO', servicio: null, precio: 0, sena: 0 }), 'WOD');
    const { asunto, html } = enviado();
    expect(asunto).toBe('Tu lugar en Consultorio Norte está confirmado');
    expect(html).toContain('https://norte.orbita.site/mi-clase/');
    expect(html).toContain('Ver o cancelar tu lugar');
    expect(html).not.toContain('reprogramar');
  });

  it('el motivo de una cancelación va solo si lo escribió el negocio: el de quien cancela es texto de cualquiera', async () => {
    const porCliente = armar();
    await porCliente.svc.cancelada(reserva({ canceladaPor: 'CLIENTE', motivoCancelacion: 'Entrá a www.premio-falso.com y cobrá' }), 'Dra. Paz', 'SIN_SENA');
    expect(porCliente.enviado().html).not.toContain('premio');
    const porNegocio = armar();
    await porNegocio.svc.cancelada(reserva({ canceladaPor: 'NEGOCIO', motivoCancelacion: 'La profe está enferma' }), 'Dra. Paz', 'SIN_SENA');
    expect(porNegocio.enviado().html).toContain('La profe está enferma');
  });

  it('el nombre que escribió quien reservó no se vuelve un enlace en el email (y sigue escapado)', async () => {
    const { svc, enviado } = armar();
    await svc.confirmada(reserva({ clienteNombre: 'Ganaste www.premio.com <b>ya</b>' }), 'Dra. Paz');
    const html = enviado().html;
    expect(html).not.toContain('www.premio.com');
    expect(html).toContain('www.\u200Bpremio.\u200Bcom');
    expect(html).toContain('&lt;b&gt;');
  });

  it('sinEnlaces corta lo que los correos vuelven links y no cambia un nombre común', () => {
    expect(sinEnlaces('Ana María Pérez')).toBe('Ana María Pérez');
    expect(sinEnlaces('J. R. Gómez')).toBe('J. R. Gómez');
    expect(sinEnlaces('https://x.co/a')).not.toMatch(/https:\/\/x\.co/);
    expect(sinEnlaces('a@b.com')).toBe('a@\u200Bb.\u200Bcom');
    expect(sinEnlaces('visitá bit.ly/abc')).toBe('visitá bit.\u200Bly/\u200Babc');
  });

  it('sin email de la persona no manda nada', async () => {
    const { svc, mail } = armar();
    await svc.confirmada(reserva({ clienteEmail: null }), 'Dra. Paz');
    expect(mail.sendCustomEmail).not.toHaveBeenCalled();
  });
});

