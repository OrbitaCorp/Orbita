import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ComentariosPilotoDto } from '../../src/reservas/dto/comentarios-piloto.dto';
import { DESTINO_COMENTARIOS, juntaComentarios, TurnosComentariosController } from '../../src/reservas/turnos-comentarios.controller';

// Los comentarios del piloto: solo en los negocios de la lista, y siempre a la misma casilla.

const ctx = { type: 'member', memberId: 'm1', businessId: 'b1', roleName: 'owner', permissions: [] } as any;
const NOTAS = [{ pantalla: 'Agenda', texto: 'El botón queda tapado' }];

function armar(subdomain = 'piloto', salio: () => Promise<boolean> = async () => true) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ name: 'Barbería', subdomain }) },
    member: { findFirst: jest.fn().mockResolvedValue({ name: 'Ana', email: 'ana@ejemplo.invalid' }) },
  };
  const mail = { sendPilotComments: jest.fn(salio) };
  return { prisma, mail, c: new TurnosComentariosController(prisma as any, mail as any) };
}

describe('comentarios del piloto de Turnos', () => {
  const antes = process.env.TURNOS_COMENTARIOS_NEGOCIOS;
  beforeEach(() => { process.env.TURNOS_COMENTARIOS_NEGOCIOS = 'piloto'; });
  afterAll(() => { if (antes === undefined) delete process.env.TURNOS_COMENTARIOS_NEGOCIOS; else process.env.TURNOS_COMENTARIOS_NEGOCIOS = antes; });

  it('solo en los subdominios de la lista; sin lista, en ninguno', () => {
    expect(juntaComentarios('piloto', ' Piloto , otro')).toBe(true);
    expect(juntaComentarios('pilo', 'piloto')).toBe(false);
    expect(juntaComentarios('piloto', '')).toBe(false);
    delete process.env.TURNOS_COMENTARIOS_NEGOCIOS;
    expect(juntaComentarios('piloto')).toBe(false);
  });

  it('el panel de otro negocio no lo muestra ni puede enviar', async () => {
    const { c, mail } = armar('otra-barberia');
    expect(await c.estado(ctx)).toEqual({ activo: false });
    await expect(c.enviar(ctx, { notas: NOTAS })).rejects.toThrow(ForbiddenException);
    expect(mail.sendPilotComments).not.toHaveBeenCalled();
  });

  it('manda todas las notas juntas a la casilla fija, con quién las escribió', async () => {
    const { c, mail, prisma } = armar();
    expect(await c.estado(ctx)).toEqual({ activo: true });
    await c.enviar(ctx, { quien: 'Sol', notas: NOTAS });
    expect(mail.sendPilotComments).toHaveBeenCalledWith(DESTINO_COMENTARIOS, expect.objectContaining({ quien: 'Sol', email: 'ana@ejemplo.invalid', notas: NOTAS }), { businessId: 'b1' });
    expect(prisma.member.findFirst.mock.calls[0][0].where).toEqual({ id: 'm1', businessId: 'b1' });
    await c.enviar(ctx, { notas: NOTAS });
    expect(mail.sendPilotComments.mock.calls[1]).toEqual([DESTINO_COMENTARIOS, expect.objectContaining({ quien: 'Ana' }), expect.anything()]);
  });

  it('si el correo no salió, lo dice', async () => {
    await expect(armar('piloto', async () => false).c.enviar(ctx, { notas: NOTAS })).rejects.toThrow(ServiceUnavailableException);
    await expect(armar('piloto', async () => { throw new Error('sin red'); }).c.enviar(ctx, { notas: NOTAS })).rejects.toThrow(ServiceUnavailableException);
  });

  it('no acepta un envío sin notas ni una nota en blanco', () => {
    const malo = (d: object) => validateSync(plainToInstance(ComentariosPilotoDto, d)).length > 0;
    expect(malo({ notas: [] })).toBe(true);
    expect(malo({ notas: [{ pantalla: 'Agenda', texto: '   ' }] })).toBe(true);
    expect(malo({ quien: 'Sol', notas: NOTAS })).toBe(false);
  });
});
