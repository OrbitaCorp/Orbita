import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EmailSendStatus, PlatformMailSender, Prisma } from '@prisma/client';
import sharp from 'sharp';
import { PrismaService } from '../../prisma/prisma.service';
import { esDestinatarioUnico, MailService } from '../../mail/mail.service';
import { extraerDestinatarios, MAX_DESTINATARIOS_DIRECTO, normalizarWhatsapp, type BotonWhatsapp } from '../../mail/correo-directo';
import { SupabaseService } from '../../supabase/supabase.service';
import { ENTRADA_IMAGEN } from '../../common/utils/subida-imagen';
import { FILTRO_CARTERA } from '../cartera';
import { claveDeCorreo, completar, destinatarioDe, MINUTOS_SIN_REPETIR, salio, SELECT_PARA_ESCRIBIR, variablesDeNegocio, type NegocioParaEscribir, type ResultadoDeNegocio } from './a-negocios';
import { EnviarANegociosDto, EnviarCorreoDto, UpsertCasillaDto, VistaPreviaANegocioDto, VistaPreviaCorreoDto } from './correo.dto';
import { esEmailDeCeo, listarRecibidosZoho, obtenerContenidoRecibidoZoho } from './zoho-ceo';

// Mismo bucket público que los logos de los negocios, con prefijo propio.
const BUCKET = 'business-logos';
// Es una herramienta para escribir correos uno por uno, no para campañas: un
// tope diario entre todos los admins frena un error (o una sesión robada)
// antes de que queme la reputación de los dominios de Órbita.
const TOPE_DIARIO = 100;
// Un GIF se sube tal cual (recodificarlo pierde la animación), así que el tope
// de peso lo pone esto: es lo que descarga quien abre el correo.
const MAX_GIF_BYTES = 2 * 1024 * 1024;
const ACCION_LOG = 'send_direct_mail';
// Entre un correo y el siguiente de un envío a varios negocios: el proveedor acepta dos pedidos por segundo.
const PAUSA_ENTRE_ENVIOS_MS = 550;

// Correo del super panel: casillas desde las que escribe el equipo (cada una
// con su firma), vista previa con la plantilla de Órbita, envío y enviados.
@Injectable()
export class CorreoPlataformaService {
  private readonly logger = new Logger(CorreoPlataformaService.name);
  /** Las pruebas la ponen en 0: no hay proveedor que cuidar. */
  pausaEntreEnviosMs = PAUSA_ENTRE_ENVIOS_MS;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly supabase: SupabaseService,
  ) {}

  // `verified`: si el dominio de la casilla está verificado en Resend. null =
  // no se pudo consultar (el panel no afirma nada en ese caso).
  async casillas() {
    const [casillas, dominios] = await Promise.all([
      this.prisma.platformMailSender.findMany({ orderBy: { createdAt: 'asc' } }),
      this.mail.dominiosDeEnvio(),
    ]);
    return casillas.map((c) => {
      const dominio = c.email.split('@')[1]?.toLowerCase() ?? '';
      return { ...this.serializar(c), verified: dominios ? dominios.get(dominio) === true : null };
    });
  }

  async crearCasilla(dto: UpsertCasillaDto) {
    try {
      return this.serializar(await this.prisma.platformMailSender.create({ data: this.datos(dto) }));
    } catch (e) {
      throw this.traducir(e);
    }
  }

  async editarCasilla(id: string, dto: UpsertCasillaDto) {
    try {
      return this.serializar(await this.prisma.platformMailSender.update({ where: { id }, data: this.datos(dto) }));
    } catch (e) {
      throw this.traducir(e);
    }
  }

  async borrarCasilla(id: string) {
    try {
      await this.prisma.platformMailSender.delete({ where: { id } });
    } catch (e) {
      throw this.traducir(e);
    }
    return { ok: true };
  }

  // Imagen de la firma: un logo chico al lado del texto, o una tarjeta que es
  // la firma completa. PNG para conservar la transparencia y porque Outlook de
  // escritorio no muestra webp; hasta 1120 px de ancho, que es la tarjeta al
  // doble de los 460 px a los que se muestra. Un GIF va sin tocar: sharp lo
  // valida, pero recodificarlo se queda con el primer cuadro.
  async subirImagenFirma(file: { buffer: Buffer }) {
    let salida: Buffer;
    let esGif = false;
    try {
      const imagen = sharp(file.buffer, ENTRADA_IMAGEN);
      esGif = (await imagen.metadata()).format === 'gif';
      salida = esGif
        ? file.buffer
        : await imagen.rotate().resize({ width: 1120, height: 600, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    } catch {
      throw new BadRequestException('El archivo no es una imagen válida');
    }
    if (esGif && salida.length > MAX_GIF_BYTES) {
      throw new BadRequestException('El GIF pesa más de 2 MB: es mucho para una firma de correo');
    }
    const path = `plataforma/firmas/${randomUUID()}.${esGif ? 'gif' : 'png'}`;
    const { error } = await this.supabase.adminClient.storage
      .from(BUCKET)
      .upload(path, salida, { contentType: esGif ? 'image/gif' : 'image/png', upsert: false });
    if (error) {
      this.logger.error(`Subida de la imagen de firma a ${BUCKET} falló: ${error.message}`);
      throw new ServiceUnavailableException('No se pudo subir la imagen: el almacenamiento no respondió, probá de nuevo en un rato');
    }
    return { url: this.supabase.adminClient.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
  }

  async vistaPrevia(dto: VistaPreviaCorreoDto) {
    const casilla = await this.casilla(dto.senderId);
    return { html: this.mail.directoHtml(dto.body, this.firma(casilla)) };
  }

  async enviar(adminId: string, dto: EnviarCorreoDto) {
    const casilla = await this.casilla(dto.senderId);
    return this.enviarDesde(adminId, casilla, { to: dto.to, subject: dto.subject, body: dto.body });
  }

  // El envío de verdad, compartido con Seguimiento (que suma el botón de
  // WhatsApp y anota a qué negocio y etapa corresponde): mismo tope diario,
  // mismo registro en Enviados y en Actividad.
  async enviarDesde(
    adminId: string,
    casilla: PlatformMailSender,
    e: { to: string; subject: string; body: string; whatsapp?: BotonWhatsapp; businessId?: string; followUpStage?: string },
  ) {
    const enviadosHoy = await this.enviadosEnElDia();
    if (enviadosHoy >= TOPE_DIARIO) {
      throw new HttpException(`Ya salieron ${TOPE_DIARIO} correos en las últimas 24 horas. Probá más tarde.`, HttpStatus.TOO_MANY_REQUESTS);
    }

    const destinatarios = extraerDestinatarios(e.to);
    if (destinatarios.length === 0) {
      throw new BadRequestException('Escribí al menos un email de destino');
    }
    const invalido = destinatarios.find((d) => !esDestinatarioUnico(d));
    if (invalido) {
      throw new BadRequestException(
        destinatarios.length === 1
          ? 'El destinatario no es un email válido'
          : `"${invalido}" no es un email válido`,
      );
    }
    if (destinatarios.length > MAX_DESTINATARIOS_DIRECTO) {
      throw new BadRequestException(`Podés enviar a hasta ${MAX_DESTINATARIOS_DIRECTO} destinatarios por correo`);
    }
    const to = destinatarios.join(', ');
    const subject = e.subject.trim();
    const { status, error } = await this.mail.sendDirecto({ to, subject, cuerpo: e.body, firma: this.firma(casilla), whatsapp: e.whatsapp });

    const fila = await this.prisma.platformOutboundMail.create({
      data: {
        adminId, fromEmail: casilla.email, fromName: casilla.name, to, subject, body: e.body, status, error: error ?? null,
        businessId: e.businessId ?? null, followUpStage: e.followUpStage ?? null,
      },
    });
    // El registro de actividad nunca rompe un envío que ya salió.
    await this.prisma.platformAdminLog
      .create({ data: { adminId, action: ACCION_LOG, targetType: 'outbound_mail', targetId: fila.id, details: { from: casilla.email, to, subject, status, ...(e.followUpStage ? { seguimiento: e.followUpStage } : {}) } } })
      .catch((err) => this.logger.warn(`No se pudo registrar el correo ${fila.id} en platform_admin_logs: ${err}`));

    return { sent: status !== EmailSendStatus.FAILED, simulated: status === EmailSendStatus.SIMULATED, error: error ?? null };
  }

  /** Cuántos correos salieron en las últimas 24 horas, entre todos: lo que se compara con el tope. */
  private enviadosEnElDia(): Promise<number> {
    return this.prisma.platformOutboundMail.count({
      where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, status: { not: EmailSendStatus.FAILED } },
    });
  }

  // ── Escribirle a los negocios de la cartera (las reglas están en a-negocios.ts) ──

  /** Cuántos correos se pueden mandar todavía hoy. El panel lo muestra antes de escribirle a un grupo. */
  async cupo() {
    return { tope: TOPE_DIARIO, quedan: Math.max(0, TOPE_DIARIO - (await this.enviadosEnElDia())) };
  }

  /** De los negocios pedidos, los que son de la cartera (reales y sin borrar). */
  private async negociosParaEscribir(ids: string[]): Promise<Map<string, NegocioParaEscribir>> {
    const filas = await this.prisma.business.findMany({ where: { ...FILTRO_CARTERA, id: { in: ids } }, select: SELECT_PARA_ESCRIBIR });
    return new Map(filas.map((f) => [f.id, f]));
  }

  /** Lo que ya les salió a esos negocios en los últimos minutos, para no repetirlo. */
  private async reciente(ids: string[]): Promise<Set<string>> {
    const filas = await this.prisma.platformOutboundMail.findMany({
      where: { businessId: { in: ids }, createdAt: { gte: new Date(Date.now() - MINUTOS_SIN_REPETIR * 60 * 1000) }, status: { not: EmailSendStatus.FAILED } },
      select: { businessId: true, subject: true, body: true },
    });
    return new Set(filas.map((f) => claveDeCorreo(f.businessId ?? '', f.subject, f.body)));
  }

  /** Cómo le llega a ese negocio: su dirección, y el asunto y el mensaje con sus datos ya completados. */
  async vistaPreviaANegocio(dto: VistaPreviaANegocioDto) {
    const casilla = await this.casilla(dto.senderId);
    const negocio = (await this.negociosParaEscribir([dto.businessId])).get(dto.businessId);
    if (!negocio) throw new NotFoundException('Ese negocio ya no está en la lista');
    const v = variablesDeNegocio(negocio, casilla);
    return { to: destinatarioDe(negocio), subject: completar(dto.subject, v), html: this.mail.directoHtml(completar(dto.body, v), this.firma(casilla)) };
  }

  /**
   * Un correo para cada negocio, uno por uno, con sus datos completados. Devuelve cómo le fue a cada uno, en el orden
   * en que se pidieron: lo que le pase a uno no frena a los demás (ver ResultadoDeNegocio). Si se llega al tope del
   * día, los que faltan vuelven como `tope` y no sale ninguno más.
   */
  async enviarANegocios(adminId: string, dto: EnviarANegociosDto) {
    const casilla = await this.casilla(dto.senderId);
    const [negocios, yaSalio, enviadosHoy] = await Promise.all([this.negociosParaEscribir(dto.businessIds), this.reciente(dto.businessIds), this.enviadosEnElDia()]);
    const sinLugar = `Se llegó al tope de ${TOPE_DIARIO} correos en 24 horas`;
    let quedan = Math.max(0, TOPE_DIARIO - enviadosHoy);
    let mandados = 0;

    const resultados: ResultadoDeNegocio[] = [];
    for (const id of dto.businessIds) {
      const n = negocios.get(id);
      if (!n) {
        resultados.push({ businessId: id, negocio: null, to: null, estado: 'no_esta', error: 'Ya no está en la lista' });
        continue;
      }
      const fila = { businessId: n.id, negocio: n.name, to: destinatarioDe(n) };
      if (!fila.to) {
        resultados.push({ ...fila, estado: 'sin_email', error: 'No tiene un email cargado' });
        continue;
      }
      const v = variablesDeNegocio(n, casilla);
      const subject = completar(dto.subject, v);
      const body = completar(dto.body, v);
      if (yaSalio.has(claveDeCorreo(n.id, subject, body))) {
        resultados.push({ ...fila, estado: 'repetido', error: 'Ese mismo correo ya le salió hace unos minutos' });
        continue;
      }
      if (quedan <= 0) {
        resultados.push({ ...fila, estado: 'tope', error: sinLugar });
        continue;
      }
      if (mandados++ > 0 && this.pausaEntreEnviosMs > 0) await new Promise((r) => setTimeout(r, this.pausaEntreEnviosMs));
      try {
        const r = await this.enviarDesde(adminId, casilla, { to: fila.to, subject, body, businessId: n.id });
        if (r.sent) quedan--;
        resultados.push({ ...fila, estado: !r.sent ? 'fallo' : r.simulated ? 'simulado' : 'enviado', error: r.sent ? null : (r.error ?? 'El proveedor de correo lo rechazó') });
      } catch (e) {
        // Otra persona puede haber gastado el lugar que quedaba mientras salían estos.
        const tope = e instanceof HttpException && e.getStatus() === HttpStatus.TOO_MANY_REQUESTS;
        if (tope) quedan = 0;
        else this.logger.error(`No se pudo enviar el correo al negocio ${n.id}: ${e}`);
        resultados.push({ ...fila, estado: tope ? 'tope' : 'fallo', error: tope ? sinLugar : 'No se pudo enviar' });
      }
    }
    return { resultados, enviados: resultados.filter(salio).length, simulated: resultados.some((r) => r.estado === 'simulado') };
  }

  async enviados() {
    const filas = await this.prisma.platformOutboundMail.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { admin: { select: { name: true } } },
    });
    return filas.map((f) => ({
      id: f.id,
      fromEmail: f.fromEmail,
      fromName: f.fromName,
      to: f.to,
      subject: f.subject,
      body: f.body,
      status: f.status,
      error: f.error,
      adminName: f.admin.name,
      createdAt: f.createdAt.toISOString(),
    }));
  }

  async recibidos(adminId: string) {
    await this.exigirCeo(adminId);
    return listarRecibidosZoho();
  }

  async recibidoDetalle(adminId: string, folderId: string, messageId: string) {
    await this.exigirCeo(adminId);
    return obtenerContenidoRecibidoZoho(folderId, messageId);
  }

  private async exigirCeo(adminId: string) {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { id: adminId }, select: { email: true } });
    if (!admin || !esEmailDeCeo(admin.email)) {
      throw new ForbiddenException('La bandeja de recibidos es exclusiva de la cuenta de CEO');
    }
  }

  async casilla(id: string): Promise<PlatformMailSender> {
    const casilla = await this.prisma.platformMailSender.findUnique({ where: { id } });
    if (!casilla) throw new NotFoundException('Esa casilla ya no existe');
    return casilla;
  }

  firma(c: PlatformMailSender) {
    return { name: c.name, email: c.email, jobTitle: c.jobTitle, phone: c.phone, imageUrl: c.signatureImageUrl, banner: c.signatureBanner };
  }

  private datos(dto: UpsertCasillaDto) {
    return {
      email: dto.email.trim().toLowerCase(),
      name: dto.name.trim(),
      jobTitle: dto.jobTitle?.trim() || null,
      phone: dto.phone?.trim() || null,
      // Sin el campo no se toca: una pantalla vieja que no lo manda no lo borra.
      ...(dto.whatsapp !== undefined ? { whatsapp: this.whatsapp(dto.whatsapp) } : {}),
      signatureImageUrl: dto.signatureImageUrl?.trim() || null,
      // Sin imagen no hay firma completa que mostrar.
      signatureBanner: !!dto.signatureBanner && !!dto.signatureImageUrl?.trim(),
    };
  }

  private whatsapp(raw: string | null | undefined): string | null {
    if (!raw?.trim()) return null;
    const numero = normalizarWhatsapp(raw);
    if (!numero) throw new BadRequestException('El WhatsApp tiene que llevar el código de país: por ejemplo +54 9 3757 123456');
    return numero;
  }

  private serializar(c: PlatformMailSender) {
    return { id: c.id, email: c.email, name: c.name, jobTitle: c.jobTitle, phone: c.phone, whatsapp: c.whatsapp, signatureImageUrl: c.signatureImageUrl, signatureBanner: c.signatureBanner };
  }

  private traducir(e: unknown): unknown {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') return new ConflictException('Ya hay una casilla con ese email');
      if (e.code === 'P2025') return new NotFoundException('Esa casilla ya no existe');
    }
    return e;
  }
}
