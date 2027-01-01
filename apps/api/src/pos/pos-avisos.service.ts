import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { describeError } from '../common/utils/describe-error.util';
import { diaYHoraArgentina, fechaArgentina, inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import { fmtPesos } from '../common/utils/pesos';
import {
  asuntoDeLaManana, avisosPosibles, cortar, cuantos, DIAS_VENCE, fiadoParaMirar, hayDiferencia, HITOS_VENCE, quedoAbierta, recienFalta,
  type AvisoPos, type Fila, type Parte,
} from './dominio/avisos';
import { aMostrar } from './dominio/medida';
import { puede } from './dominio/permisos';
import type { MiembroPos } from './dominio/sucursal';
import { sumar } from './dominio/plata';
import { PosMercaderiaService } from './pos-mercaderia.service';
import { PosProveedoresService } from './pos-proveedores.service';
import { PosService } from './pos.service';

// Los correos del punto de venta para la gente del negocio (dominio/avisos.ts dice cuáles y a quién):
//
// - Uno por persona a la mañana, con todo junto y solo si hay algo nuevo. Nunca uno por producto.
// - Uno en el momento, si una caja cierra con diferencia.
//
// A cada quien le llega lo que su rol le deja ver, y nadie recibe un aviso de lo que hizo. Nada de esto tira: un correo
// que no sale se anota y la caja sigue.

const DIA = 24 * 60 * 60_000;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const n = (d: Prisma.Decimal | null | undefined): number => Number(d ?? 0);
const fechaCorta = (f: string) => `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;
const cuandoFue = (d: Date) => { const { dia, hhmm } = diaYHoraArgentina(d); return `${DIAS[dia]} ${fechaCorta(fechaArgentina(d))} a las ${hhmm}`; };
const cantidad = (guardado: number, unidad: string | null) => `${aMostrar(guardado, unidad).toLocaleString('es-AR', { maximumFractionDigits: 3 })}${unidad ? ` ${unidad.toLowerCase()}` : ''}`;
const nombreDeCaja = (puesto: string) => puesto || 'Caja principal';

interface Persona { id: string; email: string; avisos: AvisoPos[]; veCierres: boolean }
interface Negocio { nombre: string; panel: string; modulos: string[]; personas: Persona[] }
/** `de`: quién lo hizo (o abrió la caja). En las anulaciones no se le cuenta; en la caja abierta, justamente a esa persona sí. */
type FilaDe = Fila & { de: string | null };

@Injectable()
export class PosAvisosService {
  private readonly logger = new Logger(PosAvisosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly pos: PosService,
    private readonly mercaderia: PosMercaderiaService,
    private readonly proveedores: PosProveedoresService,
  ) {}

  // ─── Qué recibe cada persona ───────────────────────────────────────────────

  /** Los que esta persona puede recibir, y cuáles apagó. */
  async mios(m: MiembroPos): Promise<{ id: AvisoPos; prendido: boolean }[]> {
    const { config } = await this.pos.contexto(m);
    const yo = await this.prisma.member.findFirstOrThrow({ where: { id: m.memberId, businessId: m.businessId }, select: { posAvisosApagados: true } });
    return avisosPosibles(m, config.avisosApagados).map((id) => ({ id, prendido: !yo.posAvisosApagados.includes(id) }));
  }

  async elegir(m: MiembroPos, apagados: AvisoPos[]) {
    await this.pos.contexto(m);
    await this.prisma.member.updateMany({ where: { id: m.memberId, businessId: m.businessId }, data: { posAvisosApagados: apagados } });
    return this.mios(m);
  }

  /** null: no es de POS, no está activo o es la demo. */
  private async negocio(businessId: string): Promise<Negocio | null> {
    const [negocio, miembros] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: businessId },
        select: { name: true, subdomain: true, isActive: true, deletedAt: true, isDemo: true, posConfig: { select: { modulos: true, avisosApagados: true } } },
      }),
      this.prisma.member.findMany({
        where: { businessId, status: 'ACTIVE', bajaEn: null, readOnly: false },
        select: { id: true, email: true, posAvisosApagados: true, role: { select: { name: true, rolePermissions: { select: { permission: { select: { code: true } } } } } } },
      }),
    ]);
    if (!negocio?.posConfig || !negocio.isActive || negocio.deletedAt || negocio.isDemo) return null;
    const { modulos, avisosApagados } = negocio.posConfig;
    return {
      nombre: negocio.name, panel: `https://${negocio.subdomain}.orbita.site/panel/pos`, modulos,
      personas: miembros.map((m) => {
        const quien = { roleName: m.role.name, permissions: m.role.rolePermissions.map((r) => r.permission.code) };
        return { id: m.id, email: m.email, avisos: avisosPosibles(quien, avisosApagados).filter((a) => !m.posAvisosApagados.includes(a)), veCierres: puede(quien, 'reportes') };
      }),
    };
  }

  // ─── A la mañana ───────────────────────────────────────────────────────────

  /** Todos los negocios de POS. Uno que falla no frena a los demás. */
  async aLaManana(ahora = new Date()): Promise<{ enviados: number }> {
    const negocios = await this.prisma.posConfig.findMany({ where: { business: { isActive: true, isDemo: false, deletedAt: null } }, select: { businessId: true } });
    let enviados = 0;
    for (const { businessId } of negocios) {
      try {
        enviados += await this.deLaManana(businessId, ahora);
      } catch (e) {
        this.logger.warn(`El correo de la mañana del punto de venta (negocio ${businessId}) no salió: ${describeError(e)}`);
      }
    }
    return { enviados };
  }

  /** Lo de un negocio: a cada persona, sus partes en un solo correo. */
  async deLaManana(businessId: string, ahora = new Date()): Promise<number> {
    const negocio = await this.negocio(businessId);
    if (!negocio?.personas.length) return 0;
    const armar = await this.partes(businessId, negocio, ahora);
    let enviados = 0;
    for (const p of negocio.personas) {
      const partes = armar(p);
      if (!partes.length) continue;
      if (await this.mandar(() => this.mail.sendPosManana(
        p.email, { asunto: asuntoDeLaManana(negocio.nombre, partes), negocio: negocio.nombre, partes: partes.map((x) => ({ ...x, url: `${negocio.panel}?vista=${x.vista}` })), cuentaUrl: `${negocio.panel}?vista=cuenta` },
        { businessId, memberId: p.id },
      ), businessId)) enviados++;
    }
    return enviados;
  }

  private async partes(businessId: string, negocio: Negocio, ahora: Date): Promise<(p: Persona) => Parte[]> {
    const alguien = (a: AvisoPos) => negocio.personas.some((p) => p.avisos.includes(a));
    const hoy = fechaArgentina(ahora);
    const desdeHoy = inicioDeDiaArgentina(hoy);
    const esLunes = diaYHoraArgentina(ahora).dia === 1;
    const sucursales = await this.prisma.branch.findMany({ where: { businessId, isActive: true }, select: { id: true, name: true } });
    /** El nombre de la sucursal, si hay más de una. */
    const en = (id: string) => (sucursales.length > 1 ? sucursales.find((s) => s.id === id)?.name ?? '' : '');
    const [abiertas, cobros, encargos, vencen, faltan, anuladas, fiado, deudas] = await Promise.all([
      alguien('caja') ? this.abiertas(businessId, ahora, en) : [],
      alguien('cobros') ? this.cobros(businessId, ahora) : [],
      alguien('encargos') ? this.encargos(businessId, desdeHoy) : null,
      alguien('vencimientos') && negocio.modulos.includes('venc') ? this.vencen(businessId, sucursales.map((s) => s.id), hoy, en) : null,
      alguien('reponer') ? this.faltan(businessId, ahora, en) : null,
      alguien('anulaciones') ? this.anuladas(businessId, desdeHoy) : [],
      esLunes && alguien('fiado') ? this.fiado(businessId, ahora) : null,
      esLunes && alguien('proveedores') ? this.deudas(businessId) : null,
    ]);
    const sinDe = (l: FilaDe[]): Fila[] => l.map(({ nombre, dato }) => ({ nombre, dato }));
    return (p) => {
      const partes: Parte[] = [];
      const sumarParte = (parte: Parte | null) => { if (parte && p.avisos.includes(parte.aviso)) partes.push(parte); };
      const suyas = p.veCierres ? abiertas : abiertas.filter((a) => a.de === p.id);
      if (suyas.length) {
        sumarParte({
          aviso: 'caja', corto: cuantos(suyas.length, 'caja sin cerrar', 'cajas sin cerrar'), titulo: suyas.length === 1 ? 'Quedó una caja sin cerrar' : 'Quedaron cajas sin cerrar',
          ...cortar(sinDe(suyas)), vista: 'caja', boton: 'Ir a Caja',
        });
      }
      if (cobros.length) sumarParte({ aviso: 'cobros', corto: cuantos(cobros.length, 'cobro para revisar', 'cobros para revisar'), titulo: 'Cobros para revisar', ...cortar(cobros), vista: 'vender', boton: 'Ir a Vender' });
      sumarParte(encargos);
      sumarParte(vencen);
      sumarParte(faltan);
      const deOtros = anuladas.filter((a) => a.de !== p.id);
      if (deOtros.length) sumarParte({ aviso: 'anulaciones', corto: cuantos(deOtros.length, 'venta anulada o devuelta', 'ventas anuladas o devueltas'), titulo: 'Lo que se anuló o devolvió ayer', ...cortar(sinDe(deOtros)), vista: 'ventas', boton: 'Ver las ventas' });
      sumarParte(fiado);
      sumarParte(deudas);
      return partes;
    };
  }

  private async abiertas(businessId: string, ahora: Date, en: (id: string) => string): Promise<FilaDe[]> {
    const cajas = await this.prisma.posCaja.findMany({ where: { businessId, cerradaEn: null }, orderBy: { abiertaEn: 'asc' }, select: { puesto: true, branchId: true, abiertaEn: true, abiertaPorId: true, abiertaPor: { select: { name: true } } } });
    return cajas.filter((c) => quedoAbierta(c.abiertaEn, ahora)).map((c) => ({
      nombre: [nombreDeCaja(c.puesto), en(c.branchId)].filter(Boolean).join(' · '), dato: `desde el ${cuandoFue(c.abiertaEn)}${c.abiertaPor ? `, la abrió ${c.abiertaPor.name}` : ''}`, de: c.abiertaPorId,
    }));
  }

  /** Plata que entró en el último día y quedó sin venta, y el Clover que se desconectó. */
  private async cobros(businessId: string, ahora: Date): Promise<Fila[]> {
    const ayer = new Date(ahora.getTime() - DIA);
    const [sueltos, clover] = await Promise.all([
      this.prisma.posCobro.findMany({ where: { businessId, estado: 'PAGADO', ventaId: null, devolviendo: false, pagadoEn: { gte: ayer, lt: ahora } }, orderBy: { pagadoEn: 'asc' }, select: { monto: true, pagadoEn: true, posnet: true } }),
      this.prisma.posClover.findFirst({ where: { businessId, caida: true, updatedAt: { gte: ayer } }, select: { businessId: true } }),
    ]);
    return [
      ...sueltos.map((c) => ({ nombre: `${fmtPesos(n(c.monto))} ${c.posnet ? 'en el posnet' : 'con QR'}`, dato: `se cobró el ${cuandoFue(c.pagadoEn!)} y no tiene venta` })),
      ...(clover ? [{ nombre: 'Clover se desconectó', dato: 'volvé a conectarlo en Configuración' }] : []),
    ];
  }

  private async encargos(businessId: string, desdeHoy: Date): Promise<Parte | null> {
    const lista = await this.prisma.posDocumento.findMany({
      where: { businessId, tipo: 'ENCARGO', estado: 'PENDIENTE', entrega: { lt: new Date(desdeHoy.getTime() + DIA) } }, orderBy: { entrega: 'asc' }, select: { nombre: true, entrega: true, total: true, sena: true },
    });
    // Los atrasados van con los de hoy. Solos, se avisan un día y después se ven en el panel.
    if (!lista.some((d) => d.entrega! >= new Date(desdeHoy.getTime() - DIA))) return null;
    return {
      aviso: 'encargos', corto: cuantos(lista.length, 'encargo', 'encargos'), titulo: 'Para entregar hoy', vista: 'encargos', boton: 'Ver los encargos',
      ...cortar(lista.map((d) => ({
        nombre: d.nombre,
        dato: [d.entrega! < desdeHoy ? `era para el ${fechaCorta(fechaArgentina(d.entrega!))}` : `a las ${diaYHoraArgentina(d.entrega!).hhmm}`, `falta cobrar ${fmtPesos(Math.max(0, sumar(n(d.total), -n(d.sena))))}`].join(' · '),
      }))),
    };
  }

  private async vencen(businessId: string, sucursales: string[], hoy: string, en: (id: string) => string): Promise<Parte | null> {
    const dias = (vence: string) => Math.round((Date.parse(vence) - Date.parse(hoy)) / DIA);
    const todos = (await Promise.all(sucursales.map(async (sucursalId) => (await this.mercaderia.vencimientos({ businessId, sucursalId })).map((v) => ({ ...v, donde: en(sucursalId), faltan: dias(v.vence) })))))
      .flat().filter((v) => v.faltan <= DIAS_VENCE).sort((a, b) => a.faltan - b.faltan);
    if (!todos.some((v) => HITOS_VENCE.includes(v.faltan))) return null;
    const cuando = (d: number, vence: string) => (d < 0 ? `venció el ${fechaCorta(vence)}` : d === 0 ? 'vence hoy' : d === 1 ? 'vence mañana' : `vence el ${fechaCorta(vence)}, en ${d} días`);
    return {
      aviso: 'vencimientos', corto: cuantos(todos.length, 'producto por vencer', 'productos por vencer'), titulo: 'Por vencer', vista: 'vencimientos', boton: 'Ver los vencimientos',
      ...cortar(todos.map((v) => ({ nombre: v.nombre, dato: [cuando(v.faltan, v.vence), `quedan ${v.queda.toLocaleString('es-AR', { maximumFractionDigits: 3 })}${v.unidad ? ` ${v.unidad.toLowerCase()}` : ''}`, v.donde].filter(Boolean).join(' · ') }))),
    };
  }

  private async faltan(businessId: string, ahora: Date, en: (id: string) => string): Promise<Parte | null> {
    const filas = await this.prisma.$queryRaw<{ nombre: string; unidad: string | null; hay: number; minimo: number; sucursal: string; movio: number }[]>`
      SELECT p."name" AS nombre, p."unidad_medida"::text AS unidad, s."quantity" AS hay, s."stock_min" AS minimo, s."branch_id" AS sucursal, COALESCE(x.movio, 0)::int AS movio
      FROM "variant_stock" s JOIN "product_variants" v ON v."id" = s."variant_id" JOIN "products" p ON p."id" = v."product_id" JOIN "branches" b ON b."id" = s."branch_id"
      LEFT JOIN (SELECT "variant_id", "branch_id", SUM("quantity") AS movio FROM "stock_movements" WHERE "business_id" = ${businessId} AND "created_at" >= ${new Date(ahora.getTime() - DIA)} GROUP BY 1, 2) x
        ON x."variant_id" = s."variant_id" AND x."branch_id" = s."branch_id"
      WHERE p."business_id" = ${businessId} AND p."deleted_at" IS NULL AND v."deleted_at" IS NULL AND v."is_active" AND b."is_active" AND s."quantity" <= s."stock_min"
      ORDER BY p."name"`;
    const nuevos = filas.filter(recienFalta);
    if (!nuevos.length) return null;
    const { filas: suyas, mas } = cortar(nuevos.map((f) => ({ nombre: f.nombre, dato: [f.hay > 0 ? `quedan ${cantidad(f.hay, f.unidad)}` : 'sin stock', en(f.sucursal)].filter(Boolean).join(' · ') })));
    return {
      aviso: 'reponer', corto: cuantos(nuevos.length, 'producto para reponer', 'productos para reponer'), titulo: 'Para reponer', filas: suyas,
      // Con los que ya venían de antes: el botón los muestra todos.
      mas: mas + filas.length - nuevos.length, vista: 'stock', boton: 'Ver qué falta',
    };
  }

  /** De ayer. */
  private async anuladas(businessId: string, desdeHoy: Date): Promise<FilaDe[]> {
    const fecha = { gte: new Date(desdeHoy.getTime() - DIA), lt: desdeHoy };
    const [ventas, partes] = await Promise.all([
      this.prisma.posVenta.findMany({ where: { businessId, anuladaEn: fecha }, orderBy: { anuladaEn: 'asc' }, select: { anuladaPorId: true, anuladaPor: { select: { name: true } }, order: { select: { orderNumber: true, total: true } } } }),
      this.prisma.posDevolucion.findMany({ where: { businessId, fecha }, orderBy: { fecha: 'asc' }, select: { memberId: true, monto: true, member: { select: { name: true } }, venta: { select: { order: { select: { orderNumber: true } } } } } }),
    ]);
    return [
      ...ventas.map((v) => ({ nombre: `Venta #${v.order.orderNumber}`, dato: `${fmtPesos(n(v.order.total))}, anulada${v.anuladaPor ? ` por ${v.anuladaPor.name}` : ''}`, de: v.anuladaPorId })),
      ...partes.map((d) => ({ nombre: `Venta #${d.venta.order.orderNumber}`, dato: `se devolvieron ${fmtPesos(n(d.monto))}${d.member ? `, lo hizo ${d.member.name}` : ''}`, de: d.memberId })),
    ];
  }

  private async fiado(businessId: string, ahora: Date): Promise<Parte | null> {
    const lista = (await this.pos.clientes(businessId)).flatMap((c) => { const por = fiadoParaMirar(c, ahora); return por ? [{ ...c, por }] : []; }).sort((a, b) => b.saldo - a.saldo);
    if (!lista.length) return null;
    return {
      aviso: 'fiado', corto: cuantos(lista.length, 'cuenta de fiado para mirar', 'cuentas de fiado para mirar'), titulo: 'Fiado para mirar', vista: 'clientes', boton: 'Ver los clientes',
      ...cortar(lista.map((c) => ({ nombre: c.nombre, dato: `debe ${fmtPesos(c.saldo)}, ${c.por}` }))),
    };
  }

  private async deudas(businessId: string): Promise<Parte | null> {
    const lista = (await this.proveedores.lista(businessId)).filter((p) => p.debe > 0).sort((a, b) => b.debe - a.debe);
    if (!lista.length) return null;
    const total = fmtPesos(sumar(...lista.map((p) => p.debe)));
    return {
      aviso: 'proveedores', corto: `${total} a proveedores`, titulo: `Les debés ${total} a tus proveedores`, vista: 'proveedores', boton: 'Ver los proveedores',
      ...cortar(lista.map((p) => ({ nombre: p.nombre, dato: fmtPesos(p.debe) }))),
    };
  }

  // ─── En el momento ─────────────────────────────────────────────────────────

  /** Una caja se cerró: si no coincide, a quien ve los cierres y no la cerró. */
  async cierre(businessId: string, cajaId: string, cerro: string | null): Promise<void> {
    try {
      const caja = await this.pos.caja(businessId, cajaId);
      if (!hayDiferencia(caja.diferencia) || caja.contado === null || !caja.cerradaEn) return;
      const negocio = await this.negocio(businessId);
      if (!negocio) return;
      const varias = (await this.prisma.branch.count({ where: { businessId, isActive: true } })) > 1;
      const monto = fmtPesos(Math.abs(caja.diferencia));
      const datos = {
        negocio: negocio.nombre, falta: caja.diferencia < 0, monto, caja: [nombreDeCaja(caja.puesto), varias ? caja.sucursal : ''].filter(Boolean).join(' · '),
        cerro: caja.cerradaPor, cuando: cuandoFue(caja.cerradaEn), esperado: fmtPesos(caja.esperado), contado: fmtPesos(caja.contado), nota: caja.nota,
        url: `${negocio.panel}?vista=caja`, cuentaUrl: `${negocio.panel}?vista=cuenta`,
      };
      for (const p of negocio.personas) {
        if (p.id === cerro || !p.veCierres || !p.avisos.includes('caja')) continue;
        await this.mandar(() => this.mail.sendPosCierreConDiferencia(p.email, datos, { businessId, memberId: p.id }), businessId);
      }
    } catch (e) {
      this.logger.warn(`No se pudo avisar un cierre con diferencia (negocio ${businessId}): ${describeError(e)}`);
    }
  }

  private async mandar(envio: () => Promise<boolean>, businessId: string): Promise<boolean> {
    try {
      return await envio();
    } catch (e) {
      this.logger.warn(`No se pudo mandar un correo del punto de venta (negocio ${businessId}): ${describeError(e)}`);
      return false;
    }
  }
}
