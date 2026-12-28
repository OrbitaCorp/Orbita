import type { AlquilerRegistro } from '@prisma/client';
import type { Datos, TipoRegistro } from './dominio/registros';

/** Un registro como lo ve el panel: con `null` en lo que no tiene. */
export interface RegistroDto {
  id: string;
  tipo: TipoRegistro;
  estado: string;
  recursoId: string | null;
  reservaId: string | null;
  fecha: string | null;
  datos: Datos;
  version: number;
  creado: string;
}

export const registroDto = (r: AlquilerRegistro): RegistroDto => ({
  id: r.id, tipo: r.tipo as TipoRegistro, estado: r.estado, recursoId: r.recursoId, reservaId: r.reservaId, fecha: r.fecha,
  datos: r.datos as Datos, version: r.version, creado: r.createdAt.toISOString(),
});

/** Una reserva que ya pasó, para contar visitas y faltas. */
export interface VisitaDto {
  id: string;
  falto: boolean;
  fecha: string;
  /** 0 en lo que se alquila por hora. */
  noches: number;
  clienteId: string | null;
  clienteNombre: string;
  clienteTelefono: string | null;
  clienteEmail: string | null;
}
