import { HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessesService } from '../businesses/businesses.service';
import { EmailVerificationService } from '../member-profile/email-verification.service';
import { describeError } from '../common/utils/describe-error.util';
import { SELECT_DIRECCION_DE_LA_TIENDA, linkDelPanel, linksDeLaTienda } from '../common/utils/links-de-la-tienda';
import { rutaDelPanel } from '../orbi/navegacion/ruta';
import { esConfirmacion } from './whatsapp-dueno-borrador';
import * as P from './whatsapp-dueno-pasos';
import * as PT from './whatsapp-dueno-pasos-turnos';
import { rubroTurnos } from '../onboarding/rubros-turnos';
import { esPlanTurnos } from '../subscriptions/planes-turnos';

/** El dueño con el que se habla: su tienda, su número y su cuenta (el miembro con que se creó la tienda). */
export interface DuenoEnLaGuia {
  businessId: string;
  numeroId: string;
  memberId: string | null;
}
/** Cómo se le escribe: lo pone el asistente, que guarda cada mensaje en la charla. `opcionId` marca los de la guía. */
export interface HablarleAlDueno {
  texto(t: string, opcionId?: string): Promise<void>;
  botones(t: string, botones: P.Boton[], opcionId: string): Promise<void>;
}

/** Los primeros pasos del dueño, de a uno: en qué va, qué contesta a cada botón y cuándo pasa al siguiente (whatsapp-dueno-pasos.ts). */
@Injectable()
export class WhatsappPrimerosPasosService {
  private readonly logger = new Logger(WhatsappPrimerosPasosService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly negocios?: BusinessesService,
    @Optional() private readonly verificacion?: EmailVerificationService,
  ) {}

  async leer(d: DuenoEnLaGuia): Promise<P.PrimerosPasos | null> {
    const fila = await this.prisma.whatsappOwnerNumber.findFirst({ where: { id: d.numeroId, businessId: d.businessId }, select: { primerosPasos: true } });
    return P.leerPrimerosPasos(fila?.primerosPasos);
  }

  private async guardar(d: DuenoEnLaGuia, g: P.PrimerosPasos): Promise<void> {
    // Pasa por JSON para sacar los campos undefined, que Prisma no acepta adentro de un Json.
    const primerosPasos = JSON.parse(JSON.stringify(g)) as Prisma.InputJsonValue;
    await this.prisma.whatsappOwnerNumber.updateMany({ where: { id: d.numeroId, businessId: d.businessId }, data: { primerosPasos } });
  }

  async avance(businessId: string, memberId: string | null): Promise<P.AvanceDeLaTienda | null> {
    const [n, cargados, cfg, miembro] = await Promise.all([
      this.prisma.business.findFirst({
        where: { id: businessId, deletedAt: null },
        select: { name: true, industry: true, subrubros: true, mode: true, storefrontConfig: { select: { homeTemplate: true } }, ...SELECT_DIRECCION_DE_LA_TIENDA },
      }),
      this.prisma.product.count({ where: { businessId, deletedAt: null } }),
      this.prisma.businessConfig.findUnique({ where: { businessId }, select: { acceptsMercadopago: true, acceptsCash: true, acceptsTransfer: true, acceptsCard: true } }),
      memberId ? this.prisma.member.findFirst({ where: { id: memberId, businessId }, select: { email: true, emailVerified: true } }) : null,
    ]);
    if (!n?.subdomain) return null;
    return {
      nombre: n.name,
      portada: linksDeLaTienda(n).portada,
      subdominio: n.subdomain,
      turismo: (n.industry ?? '').toLowerCase() === 'turismo',
      modo: n.mode === 'SHOWCASE' ? 'SHOWCASE' : 'FULL',
      cargados,
      email: miembro?.email ?? null,
      emailConfirmado: !!miembro?.emailVerified,
      conDiseno: !!n.storefrontConfig?.homeTemplate,
      conCobros: !!cfg && (cfg.acceptsMercadopago || cfg.acceptsCash || cfg.acceptsTransfer || cfg.acceptsCard),
      ...(n.industry === 'turnos'
        ? {
            turnos: await this.avanceDeTurnos(businessId, {
              nombre: n.name, portada: linksDeLaTienda(n).portada, subdominio: n.subdomain, rubro: n.subrubros?.[0], email: miembro?.email ?? null, emailConfirmado: !!miembro?.emailVerified,
            }),
          }
        : {}),
    };
  }

  /** Lo mismo, de un negocio de Turnos: sus servicios, cuántas agendas tiene, la seña y su página. */
  private async avanceDeTurnos(businessId: string, n: Pick<PT.AvanceDeTurnos, 'nombre' | 'portada' | 'subdominio' | 'email' | 'emailConfirmado'> & { rubro?: string }): Promise<PT.AvanceDeTurnos> {
    const deTurnos = { businessId, modulo: 'TURNOS' as const, activo: true, eliminadoEn: null };
    const [cfg, servicios, agendas, sub, mp] = await Promise.all([
      this.prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } }, select: { senaPorcentaje: true, senaMonto: true, senaOnline: true, datos: true } }),
      this.prisma.reservaServicio.findMany({ where: deTurnos, orderBy: { orden: 'asc' }, take: 40, select: { nombre: true, duracionMinutos: true, precio: true } }),
      this.prisma.reservaRecurso.count({ where: deTurnos }),
      this.prisma.subscription.findUnique({ where: { businessId }, select: { turnosPlan: true } }),
      this.prisma.mpCredentials.findUnique({ where: { businessId }, select: { isActive: true } }),
    ]);
    // Lo que se elige en Configuración → Apariencia (apps/web, datosConfig.ts).
    const publico = (cfg?.datos as { publico?: { apariencia?: unknown; simple?: unknown } } | null)?.publico;
    return {
      ...n,
      rubro: rubroTurnos(n.rubro) ?? rubroTurnos('barberia')!,
      plan: esPlanTurnos(sub?.turnosPlan) ? sub.turnosPlan : null,
      servicios: servicios.map((s) => ({ nombre: s.nombre, duracion: s.duracionMinutos, precio: Number(s.precio) })),
      agendas,
      conSena: !!cfg && (cfg.senaPorcentaje > 0 || cfg.senaMonto > 0),
      cobraOnline: !!cfg?.senaOnline && !!mp?.isActive,
      conPagina: !!publico?.apariencia || !!publico?.simple,
    };
  }

  /**
   * Si el paso en el que estaba ya está hecho, manda el siguiente (o el cierre). Con `forzar` (pidió seguir, o es el
   * recordatorio) lo manda aunque siga siendo el mismo. Devuelve si le escribió.
   */
  async avanzar(d: DuenoEnLaGuia, h: HablarleAlDueno, o: { forzar?: boolean; saludo?: string } = {}): Promise<boolean> {
    const g = await this.leer(d);
    if (!g || g.terminado) return false;
    const a = await this.avance(d.businessId, d.memberId);
    if (!a) return false;
    const falta = P.pasoQueFalta(a, g.salteados);
    if (!falta) {
      await this.guardar(d, { ...g, espera: 'paso', terminado: true });
      // El recordatorio a quien ya hizo todo desde el panel no tiene nada para decirle.
      if (o.saludo) return false;
      await h.texto(P.todoListo(a));
      return true;
    }
    if (falta === g.paso && !o.forzar) return false;
    const avisos = g.avisos ?? [];
    if (o.saludo && avisos.filter((p) => p === falta).length >= P.MAX_AVISOS_POR_PASO) return false;
    // Se guarda antes de escribir: `pedidoAt` queda antes del mensaje.
    const ahora = new Date().toISOString();
    await this.guardar(d, {
      paso: falta, salteados: g.salteados, pedidoAt: ahora, espera: 'paso',
      ...(o.saludo ? { avisadoAt: ahora, avisos: [...avisos, falta] } : { avisadoAt: g.avisadoAt, avisos: g.avisos }),
    });
    const m = o.saludo ? P.recordatorioDelPaso(falta, a, o.saludo) : P.mensajeDelPaso(falta, a);
    await h.botones(m.texto, m.botones, P.ID_PASO_PREGUNTA);
    return true;
  }

  /**
   * Se cargó un producto. null: no está en ese paso (la charla sigue como siempre). Texto: cuántos van. '': ya llegó, y lo que
   * sigue es `avanzar`.
   */
  async trasCargar(d: DuenoEnLaGuia): Promise<string | null> {
    const g = await this.leer(d);
    if (!g || g.terminado || g.paso !== 'productos') return null;
    const a = await this.avance(d.businessId, d.memberId);
    if (!a) return null;
    return a.cargados >= P.PRODUCTOS_PARA_ARRANCAR ? '' : P.vanCargados(a);
  }

  private async saltear(d: DuenoEnLaGuia, paso: P.Paso, h: HablarleAlDueno): Promise<void> {
    const g = await this.leer(d);
    if (!g || g.terminado) return h.texto(P.MAS_TARDE);
    await this.guardar(d, { ...g, espera: 'paso', salteados: [...new Set([...g.salteados, paso])] });
    // Tocó el botón de un paso viejo: no hay nada nuevo que mandarle.
    if (!(await this.avanzar(d, h))) await h.texto(P.MAS_TARDE);
  }

  /** «Más tarde» de la oferta de diseños: si es el paso en el que está, sigue con el próximo. */
  async saltearDiseno(d: DuenoEnLaGuia, h: HablarleAlDueno): Promise<boolean> {
    const g = await this.leer(d);
    if (!g || g.terminado || g.paso !== 'diseno') return false;
    await this.saltear(d, 'diseno', h);
    return true;
  }

  /** Turnos: cambió algo con Orbi mientras revisaba sus servicios. Se le ofrece cambiar otro, o seguir. */
  async trasCambio(d: DuenoEnLaGuia, h: HablarleAlDueno): Promise<void> {
    const g = await this.leer(d);
    if (!g || g.terminado || g.paso !== 'servicios') return;
    await this.guardar(d, { ...g, espera: 'paso', pedidoAt: new Date().toISOString() });
    await h.botones(PT.otroServicio.texto, PT.otroServicio.botones, P.ID_PASO_PREGUNTA);
  }

  /** Turnos: «Ya está». Si no se ve hecho, se le dice qué falta en vez de repetirle el paso entero. */
  private async yaEsta(d: DuenoEnLaGuia, h: HablarleAlDueno): Promise<void> {
    const g = await this.leer(d);
    if (!g || g.terminado) return h.texto(P.MAS_TARDE);
    const a = (await this.avance(d.businessId, d.memberId))?.turnos;
    const paso = PT.PASOS_DE_TURNOS.find((p) => p === g.paso);
    const falta = a && paso ? PT.todaviaNo(paso, a) : null;
    if (falta && paso) {
      await this.guardar(d, { ...g, espera: 'paso', pedidoAt: new Date().toISOString() });
      return h.botones(falta, PT.botonesDeTodaviaNo(paso), P.ID_PASO_PREGUNTA);
    }
    // La página pudo dejarla como estaba: también es una elección.
    return this.saltear(d, g.paso, h);
  }

  async boton(d: DuenoEnLaGuia, id: string, h: HablarleAlDueno): Promise<void> {
    if (id.startsWith(P.ID_PASO_SALTAR)) return this.saltear(d, id.slice(P.ID_PASO_SALTAR.length) as P.Paso, h);
    switch (id) {
      case P.ID_PASO_POR_ACA:
      case P.ID_PASO_PANEL: {
        const a = await this.avance(d.businessId, d.memberId);
        if (!a) return h.texto(P.MAS_TARDE);
        // «listo» después de este mensaje es la respuesta al paso: por eso va marcado.
        if (a.turnos) return h.texto(PT.serviciosDesdeElPanel(a.turnos), P.ID_PASO_PANEL);
        return h.texto(id === P.ID_PASO_POR_ACA ? P.porAca(a.turismo) : P.desdeElPanel(a.turismo, linkDelPanel(a.subdominio, rutaDelPanel('catalogo'))));
      }
      case P.ID_PASO_SERVICIOS_OK:
        return this.saltear(d, 'servicios', h);
      case P.ID_PASO_YA_ESTA:
        return this.yaEsta(d, h);
      case P.ID_PASO_CODIGO:
        return this.enviarCodigo(d, h);
      case P.ID_PASO_ALIAS:
        await this.esperar(d, { espera: 'alias', paso: 'cobros' });
        return h.texto(P.PIDE_ALIAS, P.ID_PASO_ALIAS);
      case P.ID_PASO_ALIAS_OK:
        return this.guardarAlias(d, h);
      case P.ID_PASO_MP: {
        const a = await this.avance(d.businessId, d.memberId);
        if (!a) return h.texto(P.MAS_TARDE);
        await h.texto(P.mercadoPagoEnElPanel(linkDelPanel(a.subdominio, rutaDelPanel('configuracion', 'pagos'))));
        return this.saltearCallado(d, 'cobros', h);
      }
      default:
        return h.texto(P.MAS_TARDE);
    }
  }

  /** Como saltear, pero lo que se le contestó ya alcanza: si no hay paso siguiente, no agrega nada. */
  private async saltearCallado(d: DuenoEnLaGuia, paso: P.Paso, h: HablarleAlDueno): Promise<void> {
    const g = await this.leer(d);
    if (!g || g.terminado) return;
    await this.guardar(d, { ...g, espera: 'paso', salteados: [...new Set([...g.salteados, paso])] });
    await this.avanzar(d, h);
  }

  /** Queda esperando una respuesta escrita. Sirve también para quien ya terminó la guía o nunca la tuvo ("enviame el código"). */
  private async esperar(d: DuenoEnLaGuia, que: Pick<P.PrimerosPasos, 'espera' | 'paso'> & { alias?: string; titular?: string }): Promise<void> {
    const g = await this.leer(d);
    const base = g ?? { ...P.guiaNueva(que.paso), terminado: true };
    await this.guardar(d, { ...base, alias: que.alias, titular: que.titular, espera: que.espera, ...(base.terminado ? { paso: que.paso } : {}), pedidoAt: new Date().toISOString() });
  }

  /**
   * Lo que escribe el dueño, si contesta a la guía. `enMedio`: tiene un producto o una importación a medio hacer, y entonces solo
   * cuenta lo que contesta al último mensaje de la guía. Devuelve si ya se lo atendió.
   */
  async escrito(d: DuenoEnLaGuia, texto: string, h: HablarleAlDueno, enMedio: boolean): Promise<boolean> {
    if (!texto.trim() || texto.length > 300) return false;
    if (P.esPedidoDeCodigo(texto)) {
      await this.enviarCodigo(d, h);
      return true;
    }
    const g = await this.leer(d);
    if (!g) return false;
    const eraEso = await this.esLoUltimoQueSeLeDijo(d, g);

    if (g.espera === 'codigo' && (eraEso || !enMedio)) {
      const codigo = P.codigoEscrito(texto);
      if (codigo) {
        await this.confirmarCodigo(d, codigo, h);
        return true;
      }
      if (eraEso && P.noLeLlego(texto)) {
        await this.enviarCodigo(d, h);
        return true;
      }
    }
    if (eraEso && (g.espera === 'alias' || g.espera === 'alias-ok')) {
      if (g.espera === 'alias-ok' && esConfirmacion(texto)) {
        await this.guardarAlias(d, h);
        return true;
      }
      if (g.espera === 'alias-ok' && P.esLuego(texto)) {
        await this.boton(d, P.ID_PASO_ALIAS, h);
        return true;
      }
      if (await this.leerAlias(d, texto, h)) return true;
      if (P.noSabeElAlias(texto)) {
        await h.texto(P.DONDE_ESTA_EL_ALIAS, P.ID_PASO_ALIAS);
        return true;
      }
    }
    if (g.terminado) return false;
    if (eraEso && g.espera === 'paso') {
      if (g.paso === 'servicios') {
        // Se le preguntó si están bien: «no» es que quiere cambiar algo, no que lo deja para después.
        if (/^\s*no\s*[.!]*\s*$/i.test(texto)) return this.hecho(h.texto(PT.QUE_SERVICIO_CAMBIA, P.ID_PASO_PREGUNTA));
        if (P.esMasTarde(texto)) return this.hecho(h.texto(P.MAS_TARDE));
        if (P.estaBien(texto) || P.esSeguir(texto) || esConfirmacion(texto)) return this.hecho(this.boton(d, P.ID_PASO_SERVICIOS_OK, h));
      }
      if ((g.paso === 'equipo' || g.paso === 'sena' || g.paso === 'pagina') && !P.esLuego(texto) && (P.esSeguir(texto) || P.estaBien(texto))) {
        return this.hecho(this.boton(d, P.ID_PASO_YA_ESTA, h));
      }
      if (g.paso === 'cobros') {
        if (/mercado\s*pago/i.test(texto)) return this.hecho(this.boton(d, P.ID_PASO_MP, h));
        if (/transfer|\balias\b/i.test(texto)) return (await this.leerAlias(d, texto, h)) || this.hecho(this.boton(d, P.ID_PASO_ALIAS, h));
      }
      if (P.esLuego(texto)) return this.hecho(g.paso === 'productos' ? h.texto(P.MAS_TARDE) : this.saltear(d, g.paso, h));
      // "Listo" en el primer paso es que ya los cargó, no "dale".
      if (esConfirmacion(texto) && !(g.paso === 'productos' && P.esSeguir(texto))) {
        if (g.paso === 'productos') return this.hecho(this.boton(d, P.ID_PASO_POR_ACA, h));
        if (g.paso === 'email') return this.hecho(this.enviarCodigo(d, h));
        // Los diseños los manda el asistente, y en los cobros hay que elegir.
        if (g.paso !== 'diseno') return this.avanzar(d, h, { forzar: true });
      }
    }
    if (!enMedio && P.esSeguir(texto)) return this.avanzar(d, h, { forzar: true });
    return false;
  }

  /** ¿Contestó "sí" a ver los diseños? Los manda el asistente. */
  async aceptaVerDisenos(d: DuenoEnLaGuia, texto: string): Promise<boolean> {
    if (!esConfirmacion(texto)) return false;
    const g = await this.leer(d);
    return !!g && !g.terminado && g.paso === 'diseno' && g.espera === 'paso' && (await this.esLoUltimoQueSeLeDijo(d, g));
  }

  private async hecho(p: Promise<void>): Promise<true> {
    await p;
    return true;
  }

  /** El primer mensaje de la guía lo manda el alta, que no se guarda en esta charla: por eso también vale si no hay nada posterior. */
  private async esLoUltimoQueSeLeDijo(d: DuenoEnLaGuia, g: P.PrimerosPasos): Promise<boolean> {
    const ultimo = await this.prisma.whatsappOwnerMessage.findFirst({
      where: { businessId: d.businessId, ownerNumberId: d.numeroId, direction: 'OUT' },
      orderBy: { createdAt: 'desc' },
      select: { opcionId: true, createdAt: true },
    });
    return !ultimo || ultimo.createdAt < new Date(g.pedidoAt) || !!ultimo.opcionId?.startsWith(P.ID_PASO);
  }

  // ── El email ──────────────────────────────────────────────────────────────

  private async enviarCodigo(d: DuenoEnLaGuia, h: HablarleAlDueno): Promise<void> {
    if (!d.memberId || !this.verificacion) return h.texto(P.SIN_CUENTA);
    try {
      const { email } = await this.verificacion.enviarCodigo(d.memberId);
      await this.esperar(d, { espera: 'codigo', paso: 'email' });
      await h.texto(P.codigoEnviado(email), P.ID_PASO_CODIGO);
    } catch (e) {
      await h.texto(this.motivo(e), P.ID_PASO_CODIGO);
      await this.avanzar(d, h); // ya estaba confirmado: sigue
    }
  }

  private async confirmarCodigo(d: DuenoEnLaGuia, codigo: string, h: HablarleAlDueno): Promise<void> {
    if (!d.memberId || !this.verificacion) return h.texto(P.SIN_CUENTA);
    try {
      await this.verificacion.confirmar(d.memberId, codigo);
    } catch (e) {
      return h.botones(this.motivo(e), [{ id: P.ID_PASO_CODIGO, titulo: 'Enviar otro código' }], P.ID_PASO_CODIGO);
    }
    const g = await this.leer(d);
    if (g) await this.guardar(d, { ...g, espera: 'paso' });
    await h.texto(P.EMAIL_CONFIRMADO);
    await this.avanzar(d, h);
  }

  // ── Cómo cobra ────────────────────────────────────────────────────────────

  /** Si escribió un alias, se lo muestra para que lo confirme: ahí le va a llegar la plata. */
  private async leerAlias(d: DuenoEnLaGuia, texto: string, h: HablarleAlDueno): Promise<boolean> {
    const r = P.aliasEscrito(texto);
    if (!r) return false;
    if ('cbu' in r) {
      await this.esperar(d, { espera: 'alias', paso: 'cobros' });
      await h.texto(P.ES_UN_CBU, P.ID_PASO_ALIAS);
      return true;
    }
    await this.esperar(d, { espera: 'alias-ok', paso: 'cobros', alias: r.alias, titular: r.titular });
    await h.botones(P.confirmaAlias(r.alias, r.titular), [{ id: P.ID_PASO_ALIAS_OK, titulo: 'Sí, está bien' }, { id: P.ID_PASO_ALIAS, titulo: 'Corregir' }], P.ID_PASO_ALIAS_OK);
    return true;
  }

  private async guardarAlias(d: DuenoEnLaGuia, h: HablarleAlDueno): Promise<void> {
    const g = await this.leer(d);
    if (!g?.alias || g.espera !== 'alias-ok' || !this.negocios) return h.texto(P.PIDE_ALIAS, P.ID_PASO_ALIAS);
    try {
      // Con «pagar más tarde» prendido (como nace la tienda) el checkout no muestra ningún medio de pago: se apaga.
      await this.negocios.updateConfig(d.businessId, { acceptsTransfer: true, acceptsCoordinateLater: false, transferAlias: g.alias, ...(g.titular ? { transferHolder: g.titular } : {}) });
    } catch (e) {
      this.logger.warn(`No se guardó el alias de ${d.businessId}: ${describeError(e)}`);
      return h.texto('Uy, no pude guardarlo por un problema de nuestro lado. Probá de nuevo en un rato.');
    }
    await this.guardar(d, { ...g, espera: 'paso', alias: undefined, titular: undefined });
    await h.texto(P.COBRO_GUARDADO);
    await this.avanzar(d, h);
  }

  /** Los mensajes de la verificación ya están escritos para la persona ("Código incorrecto. Te quedan 3 intentos."). */
  private motivo(e: unknown): string {
    if (e instanceof HttpException && e.getStatus() < 500) return e.message;
    this.logger.warn(`Confirmar el email por WhatsApp: ${describeError(e)}`);
    return 'Uy, no pude hacerlo por un problema de nuestro lado. Probá de nuevo en un rato.';
  }
}
