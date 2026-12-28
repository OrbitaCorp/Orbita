import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { estaFrenada, leerFicha, reglaDeFaltas, type Persona } from './dominio/faltas-alquileres';

/** No dice por qué: cualquiera puede escribir el teléfono de otro, y las faltas de una persona no son para contarlas. */
export const MENSAJE_FRENADA = 'No pudimos tomar tu reserva por internet: escribile al negocio y lo coordinan.';

// Aplica el módulo «Faltas» de Alquileres (dominio/faltas-alquileres.ts) a lo que se reserva desde el sitio. Lo llama
// ReservasService con la persona ya identificada. Desde el panel no se aplica: ahí decide el negocio.
@Injectable()
export class ReservasFaltasService {
  constructor(private readonly prisma: PrismaService) {}

  /** 403 si esa persona juntó las faltas del tope o el negocio la bloqueó. */
  async exigirQuePueda(businessId: string, datosConfig: unknown, quien: Persona, ahora = new Date()): Promise<void> {
    const regla = reglaDeFaltas(datosConfig);
    if (!regla) return;
    const desde = new Date(ahora);
    desde.setUTCMonth(desde.getUTCMonth() - regla.meses);
    const [fichas, ausentes] = await Promise.all([
      this.prisma.alquilerRegistro.findMany({ where: { businessId, tipo: 'ficha' }, select: { datos: true } }),
      regla.tope === 0 ? [] : this.prisma.reserva.findMany({
        where: { businessId, modulo: 'ALQUILERES', estado: 'AUSENTE', inicio: { gte: desde } },
        select: { id: true, clienteId: true, clienteTelefono: true, clienteEmail: true },
      }),
    ]);
    const ausencias = ausentes.map((r) => ({ id: r.id, clienteId: r.clienteId, telefono: r.clienteTelefono, email: r.clienteEmail }));
    if (estaFrenada(regla, quien, ausencias, fichas.map((f) => leerFicha(f.datos)))) throw new ForbiddenException(MENSAJE_FRENADA);
  }
}
