import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { datosAlojamiento, ReservasCatalogoService } from '../reservas/reservas-catalogo.service';
import { telefonoComparable } from '../reservas/dominio/faltas-alquileres';
import { diasEntre, fechaYMinutos, instante } from '../reservas/dominio/tiempo';
import { conHuecos, normalizarDatos } from './dominio/registros';
import type { PedirAvisoDto } from './dto/espera.dto';

/** Pedidos en pie de un mismo teléfono en un negocio. */
export const MAXIMO_POR_TELEFONO = 5;
/** En pie por negocio, para que nadie llene la tabla desde el sitio. */
export const MAXIMO_POR_NEGOCIO = 2_000;
const DIAS_ADELANTE = 365;

// «Avisame si se libera»: alguien quiere un lugar que está ocupado y deja su teléfono, sin cuenta. Queda un registro
// `espera` que el panel muestra primero en Llenar huecos cuando ese lugar se libera. Acá no se avisa nada solo: escribe
// el negocio. Lo que se contesta no dice si ese teléfono ya estaba anotado ni quién tiene el lugar.
@Injectable()
export class AlquileresEsperaService {
  constructor(private readonly prisma: PrismaService, private readonly catalogo: ReservasCatalogoService) {}

  /** Si el negocio usa Llenar huecos: si no, nadie miraría el pedido y el sitio no lo ofrece. */
  async abierta(businessId: string): Promise<boolean> {
    const [config, negocio] = await Promise.all([
      this.prisma.reservaConfig.findFirst({ where: { businessId, modulo: 'ALQUILERES' }, select: { datos: true, activo: true } }),
      this.prisma.business.findUnique({ where: { id: businessId }, select: { subrubros: true } }),
    ]);
    return !!config?.activo && conHuecos(config.datos, negocio?.subrubros ?? []);
  }

  async pedir(businessId: string, p: PedirAvisoDto, ahora = new Date()): Promise<{ ok: true }> {
    if (!(await this.abierta(businessId))) throw new NotFoundException('Este negocio no toma pedidos de aviso.');
    const recurso = await this.catalogo.recurso(businessId, p.recursoId);
    if (recurso.modulo !== 'ALQUILERES' || !recurso.activo) throw new NotFoundException('Eso ya no se alquila.');
    const estadia = recurso.tipo === 'ALOJAMIENTO';
    if (estadia !== !!p.salida) throw new BadRequestException(estadia ? 'Elegí qué día te irías.' : 'Elegí el horario.');
    const { fecha: hoy } = fechaYMinutos(ahora);
    if (diasEntre(hoy, p.fecha) > DIAS_ADELANTE) throw new BadRequestException('Es muy lejos: probá con una fecha dentro del año.');
    if (estadia && (p.salida! <= p.fecha || diasEntre(p.fecha, p.salida!) > 60)) throw new BadRequestException('Revisá el día de salida.');

    const datos = normalizarDatos('espera', { ...(estadia ? { salida: p.salida } : { inicio: p.inicio, fin: p.fin }), nombre: p.nombre, telefono: p.telefono });
    if (!datos.ok) throw new BadRequestException(datos.motivo);
    const horas = estadia ? datosAlojamiento(recurso.datos) : null;
    const inicio = instante(p.fecha, horas ? horas.checkIn : p.inicio!);
    const fin = horas ? instante(p.salida!, horas.checkOut) : instante(p.fecha, p.fin!);
    if (inicio <= ahora) throw new BadRequestException('Eso ya pasó.');

    const tomado = { recursoId: recurso.id, inicio: { lt: fin }, fin: { gt: inicio } };
    const [reserva, bloqueo] = await Promise.all([
      this.prisma.reserva.findFirst({ where: { businessId, ...tomado, OR: [{ estado: { in: ['PENDIENTE', 'CONFIRMADA'] } }, { estado: 'RETENIDA', retenidaHasta: { gte: ahora } }] }, select: { id: true } }),
      this.prisma.reservaBloqueo.findFirst({ where: { businessId, modulo: 'ALQUILERES', inicio: { lt: fin }, fin: { gt: inicio }, OR: [{ recursoId: null }, { recursoId: recurso.id }] }, select: { id: true } }),
    ]);
    if (!reserva && !bloqueo) throw new ConflictException('¡Está libre! Actualizá la página y reservalo.');

    const tel = telefonoComparable(p.telefono)!;
    const enPie = { businessId, tipo: 'espera', estado: 'esperando', fecha: { gte: hoy } };
    const clave = `${recurso.id}:${p.fecha}:${p.salida ?? p.inicio}:${tel}`;
    const [suyos, todos] = await Promise.all([
      this.prisma.alquilerRegistro.count({ where: { ...enPie, clave: { endsWith: `:${tel}` } } }),
      this.prisma.alquilerRegistro.count({ where: enPie }),
    ]);
    if (suyos >= MAXIMO_POR_TELEFONO || todos >= MAXIMO_POR_NEGOCIO) throw new HttpException('Ya tenés varios avisos pedidos. Escribile al negocio y lo coordinan.', HttpStatus.TOO_MANY_REQUESTS);
    try {
      await this.prisma.alquilerRegistro.create({ data: { businessId, tipo: 'espera', estado: 'esperando', recursoId: recurso.id, fecha: p.fecha, clave, datos: datos.valor as Prisma.InputJsonValue } });
    } catch (e) {
      // Ya lo había pedido: vuelve a quedar en pie, con lo que escribió ahora.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      await this.prisma.alquilerRegistro.updateMany({ where: { businessId, tipo: 'espera', clave }, data: { estado: 'esperando', datos: datos.valor as Prisma.InputJsonValue, version: { increment: 1 } } });
    }
    return { ok: true };
  }
}
