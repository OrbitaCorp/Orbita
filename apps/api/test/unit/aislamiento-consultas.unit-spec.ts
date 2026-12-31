import { readFileSync, readdirSync, statSync } from 'fs';
import { join, sep } from 'path';

// Red de seguridad del aislamiento entre negocios (auditoría interna
// 2026-09-09, ítem `api.prisma`).
//
// 40 de los 66 modelos llevan `businessId`, y que los datos de un negocio no
// se mezclen con los de otro no lo garantiza ninguna capa: lo garantiza cada
// consulta, una por una, ~440 veces. Alcanza con que UNA salga sin el filtro
// para abrir un agujero — que es exactamente lo que pasó dos veces en la
// misma semana con Orbi (el contexto del prompt y la conversación del panel).
//
// Este test recorre las consultas a Prisma de `src/` y falla cuando aparece
// una nueva sin filtro de negocio en un lugar que no está justificado acá
// abajo. NO dice que el código sea correcto: dice "esto es nuevo, miralo".
//
// Cómo se arregla cuando falla:
//   1. Si la consulta debería filtrar por negocio → agregale `businessId` al
//      where. Es el caso normal y es el motivo por el que existe el test.
//   2. Si de verdad no corresponde (un token que se busca por su hash, el
//      perfil propio con el id del token, algo cross-tenant del super admin),
//      sumá el archivo a EXCEPCIONES con el motivo, o subile el número.

const RAIZ = join(__dirname, '..', '..');
const SRC = join(RAIZ, 'src');

// Archivos donde hay consultas sin filtro de negocio POR UN MOTIVO, con
// cuántas hay hoy. El número es un techo: si sube, el test falla y hay que
// mirar la que se agregó.
const EXCEPCIONES: Record<string, { max: number; motivo: string }> = {
  'src/arca/arca.service.ts': { max: 1, motivo: 'habilitarPendientes, la corrida automática (Cloud Scheduler, cada 5 minutos): toma los negocios de TODA la plataforma que esperan su habilitación. Cada uno se comprueba y se habilita por su businessId; lo demás del service filtra por el negocio del token o va detrás de PlatformAdminGuard' },
  'src/auth/auth.service.ts': { max: 22, motivo: 'Los espacios de una misma cuenta (src/auth/espacios.ts): cruzan negocios a propósito, siempre por email + el MISMO hash de contraseña (nunca el email solo) o por los ids de un ticket firmado. Tokens buscados por su hash (único global), sesiones por userId+tipo, el perfil propio con el id del token, y los códigos de recuperación por email/id (el email puede tener cuenta en varios negocios: el código, no el negocio, decide cuál)' },
  'src/notificaciones-app/notificaciones-app.service.ts': { max: 1, motivo: 'La sesión del panel se busca por el hash de su refresh token (único global), como en auth.service; todo lo demás filtra por el negocio de esa sesión' },
  'src/notificaciones-app/notificaciones-equipo.service.ts': { max: 1, motivo: 'La sesión del superadmin se busca por el hash de su refresh token (único global), como en auth.service, y se exige que sea de un admin de plataforma; lo demás son tablas de la plataforma (platform_admins, dispositivos_equipo), que no son de ningún negocio' },
  'src/notificaciones-app/vigilancia/resumenes.service.ts': { max: 5, motivo: 'Los resúmenes a hora fija para el teléfono del equipo: consultas abiertas, pagos vencidos, pruebas que vencen y altas por WhatsApp de toda la plataforma, como el overview del super panel. Cross-tenant por diseño y de solo lectura: salen totales, nunca datos de un negocio. La quinta son las charlas de la empresa, que sí filtran por su businessId, pero adentro de charlasConClientes (vigilancia/empresa.ts), donde este barrido no mira' },
  'src/notificaciones-app/vigilancia/vigilancia.service.ts': { max: 2, motivo: 'Las suscripciones vencidas de toda la plataforma, de solo lectura, para los avisos al equipo (Cloud Scheduler, cada 5 minutos): cuáles son, con el nombre del negocio, y cuántas quedaron sin revisar si falló el mantenimiento de la noche. Le llegan solo a los superadmin, que las ven en Negocios' },
  'src/me/me.service.ts': { max: 5, motivo: 'Perfil del cliente: el id sale del token, no de la URL; al cambiar la contraseña se revocan sus sesiones por userId+tipo (como auth.service)' },
  'src/member-profile/member-profile.service.ts': { max: 5, motivo: 'Perfil del miembro: el id sale del token; al cambiar la contraseña se revocan sus sesiones por userId+tipo (como auth.service), sin filtrar por businessId porque refresh_tokens.business_id puede venir null' },
  'src/member-profile/email-verification.service.ts': { max: 5, motivo: 'Confirmar el email vale para todos los espacios de la cuenta (email + mismo hash, src/auth/espacios.ts). Verificar el email propio (memberId del token) y barrido nocturno de recordatorios para members activos sin verificar' },
  'src/platform/platform.service.ts': { max: 9, motivo: 'Super admin: es cross-tenant por diseño, detrás de PlatformAdminGuard; incluye restablecer la contraseña de un admin de plataforma y reactivarlo, que cierran sus sesiones por userId+tipo PLATFORM_ADMIN (identidad global, sin negocio)' },
  'src/support/support.service.ts': { max: 3, motivo: 'Soporte del super admin (adminSummary y adminGet): cross-tenant por diseño, detrás de PlatformAdminGuard en support-admin.controller.ts; todo lo del panel filtra por el businessId del token. Más sendPublic (formulario público de la landing): busca el email entre los miembros de todos los negocios para marcar "con cuenta / sin cuenta", y lo único que hace con el resultado es guardar el businessId para que lo vea el superadmin' },
  'src/subscriptions/subscriptions.service.ts': { max: 8, motivo: 'El tope diario de pruebas gratis del alta web (cuenta las de todos los negocios creadas en el día). Crons de reconciliación y de avisos del ciclo de vida: recorren las suscripciones de todos los negocios (incluye el barrido de descuentos de activación a medias y el de links de activación pendientes, que listan y vencen las filas de todos los negocios). Además, la confirmación/webhook de MP busca el negocio por los ids que manda Mercado Pago (el link del plan o ref PLAN-, la suscripción de un cobro): justamente no traen businessId, y el negocio sale de esa fila' },
  'src/onboarding/onboarding.service.ts': { max: 3, motivo: 'Alta: todavía no hay negocio, y se mira si el email ya tiene cuenta en la plataforma; al sumarle un espacio se lee esa cuenta por el id que se comprobó con su contraseña' },
  'src/platform/alta-directa.ts': { max: 1, motivo: 'Alta de un negocio de Alquileres o de Turnos desde Superadmin (detrás de PlatformAdminGuard + SoloSuperadmin): todavía no hay negocio, y el email del dueño es único en toda la plataforma, el mismo chequeo que hace onboarding.service.ts' },
  'src/reservas/calendarios/reservas-calendarios.service.ts': { max: 1, motivo: 'sincronizarVencidos, la corrida automática (Cloud Scheduler, cada 5 minutos): toma los calendarios externos de TODOS los negocios que toca volver a bajar. Cada uno se procesa después con su businessId en cada consulta (sincronizarUno); lo demás del service filtra por el negocio del token' },
  'src/reservas/reservas-mantenimiento.service.ts': { max: 2, motivo: 'borrarPedidosViejos, la purga diaria por antigüedad de los pedidos del mostrador de Turnos, para todos los negocios a la vez; y liberarSinSena, la corrida automática (Cloud Scheduler, cada 5 minutos): busca las reservas de Alquileres por vencer sin la seña de TODOS los negocios. Cada una se reclama y se cancela después con su businessId' },
  'src/reservas/turnos-pendientes.service.ts': { max: 2, motivo: 'La corrida automática (Cloud Scheduler, cada 5 minutos): busca los turnos sin confirmar por empezar y las señas sin pagar de TODOS los negocios. Cada uno se reclama con su businessId y el correo sale con los datos de ese negocio' },
  'src/alquileres/alquileres-series.service.ts': { max: 1, motivo: 'extenderPendientes, la corrida automática (Cloud Scheduler, cada 5 minutos): toma los turnos fijos activos de TODOS los negocios que hoy no se revisaron. Cada uno se reclama, se le crean las reservas y se guarda con su propio businessId' },
  'src/domains/domain-purchase.service.ts': { max: 3, motivo: 'Webhook de pago: la orden se identifica por el id que mandó Mercado Pago; y el checkout mira si el dominio ya está vinculado en CUALQUIER negocio (custom_domains.domain es único global)' },
  'src/pos-cobros/pos-cobros.service.ts': { max: 1, motivo: 'avisado, el aviso de un posnet (Nave): una sola dirección para todos los negocios, así que el cobro se busca por su id (uuid único global) y el negocio sale de esa fila. Lo que trae el aviso no se cree: se le pregunta al proveedor con las credenciales de ESE negocio y tiene que ser de ese cobro. Todo lo demás del service filtra por businessId' },
  'src/reviews/reviews.service.ts': { max: 2, motivo: 'Reseñas públicas de un producto: el producto es la unidad, no el negocio' },
  'src/games/games-play.service.ts': { max: 1, motivo: 'El juego se resuelve desde una sesión que el caller ya verificó' },
  'src/weekly-reports/weekly-reports.service.ts': { max: 1, motivo: 'El envío de los lunes lee los números de WhatsApp conectados de TODOS los negocios (solo displayPhone) para no mandarle el reporte de la empresa a un número que tiene a Orbi atendiendo: los dos bots se contestarían' },
  'src/internal-cron/retencion-logs.service.ts': { max: 9, motivo: 'Purga por antigüedad de audit_logs, email_logs (hallazgo logs-sin-retencion), orbi_pending_actions y orbi_turns (Orbi fase 1, spec §3.11; las dos últimas tienen businessId), y las sesiones de Orbi archivadas sin actividad en 180 días (fase 3), más usage_events, orbi_conversation_access (retención de 400 y 365 días) y las sesiones sin archivar inactivas (apagada por defecto) de la medición y cupos (spec 2026-10-03), y meta_compras (lo del navegador de las compras avisadas a Meta, 30 días): borra por fecha para todos los negocios a la vez, nunca por negocio, entidad ni acción' },
  'src/products/product-image-search.service.ts': { max: 1, motivo: 'Anti-repetición del aviso a soporte@orbita.site cuando Serper/Tavily fallan: mira en email_logs si ya salió ese mail en las últimas 12 h. Es un aviso de plataforma, no de un negocio (la búsqueda de fotos no pasa por ninguno)' },
  'src/orbi/orbi-turn.service.ts': { max: 1, motivo: 'contarDesenlace: el id del turno sale de la acción pendiente que el controller ya consumió o rechazó filtrando por negocio y persona (turn_id lo escribe el servidor al proponerla, nunca el cliente); no hay forma de nombrar el turno de otro negocio' },
  'src/instagram/instagram-publicaciones.service.ts': { max: 2, motivo: 'Disparo periódico (Cloud Scheduler, cada 5 minutos): lanza las publicaciones programadas que ya llegaron a su hora y sigue las que están procesándose, de TODOS los negocios. Cada fila se toma con un candado propio (updateMany con id + businessId + status) y todo lo que se hace después filtra por el businessId de la fila' },
  'src/storefront/storefront.service.ts': { max: 1, motivo: 'Helper que recibe el where ya armado por quien lo llama' },
  'src/search-console/search-console.service.ts': { max: 8, motivo: 'Verificación en Google de los dominios propios: se busca/actualiza cada dominio por su id (que sale de la fila, no de una URL) y la corrida nocturna recorre los dominios de TODAS las tiendas para reintentar; los datos que se leen y escriben son del propio dominio (token de Google, estado, fecha del sitemap). Los endpoints del superadmin que la usan están detrás de PlatformAdminGuard' },
  'src/marketing/whatsapp-ventas/whatsapp-ventas.service.ts': { max: 1, motivo: 'El aviso único a los dueños (superadmin, 14/12) lee los números de WhatsApp conectados de TODOS los negocios (solo displayPhone) para no mandárselo a un número con Orbi atendiendo, igual que el reporte semanal' },
  'src/marketing/whatsapp-ventas/datos-internos.ts': { max: 4, motivo: 'Lo que Orbi les contesta a los SOCIOS por el WhatsApp de la empresa: las métricas de suscripciones de toda la plataforma, como el overview del super panel. Cross-tenant por diseño y de solo lectura; solo responde a los números que cargó un superadmin (la lista de socios no la puede cambiar el rol MARKETING)' },
  'src/platform/costs/costs.service.ts': { max: 4, motivo: 'Uso mensual de Groq, envíos de email (email_logs) y consumo de IA por función (getAiUsageByFeature) agregados desde usage_events para el Super Admin: cross-tenant por diseño, detrás de PlatformAdminGuard en costs.controller' },
  'src/main.ts': { max: 1, motivo: 'CORS de los dominios propios: se busca el dominio por el host del Origin (custom_domains.domain es único global) y solo se devuelve si existe y está activo, para dejar pasar o no la request; no se lee ni se escribe nada de ningún negocio' },
  'src/platform/correo/correo.service.ts': { max: 2, motivo: 'Enviados del Correo del super panel: lista todos los correos que mandó el equipo (desde que platform_outbound_mails anota a qué negocio va un seguimiento, la tabla tiene business_id). Y el tope diario (enviadosEnElDia): cuenta los correos que salieron del panel en 24 horas sin importar a qué negocio fueron, porque el freno es uno solo para todo el equipo. Cross-tenant por diseño, detrás de PlatformAdminGuard' },
  'src/platform/costs/adapters/internal.adapter.ts': { max: 1, motivo: 'Agrega usage_events por proveedor para el Super Admin: cross-tenant por diseño, detrás de PlatformAdminGuard en costs.controller' },
};

const OPS = ['findMany', 'findFirst', 'findUnique', 'findUniqueOrThrow', 'findFirstOrThrow', 'count', 'aggregate', 'groupBy', 'updateMany', 'deleteMany', 'update', 'delete'];

function modelosConNegocio(): Set<string> {
  const schema = readFileSync(join(RAIZ, 'prisma', 'schema.prisma'), 'utf8');
  const conNegocio = new Set<string>();
  for (const m of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    if (/^\s*businessId\s/m.test(m[2])) {
      conNegocio.add(m[1].charAt(0).toLowerCase() + m[1].slice(1)); // como se accede desde el cliente
    }
  }
  return conNegocio;
}

function archivosTs(dir: string): string[] {
  const salida: string[] = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) salida.push(...archivosTs(p));
    else if (p.endsWith('.ts') && !p.includes('.spec.')) salida.push(p);
  }
  return salida;
}

interface Consulta { file: string; linea: number; modelo: string; op: string }

// Firma de método a nivel clase (dos espacios de indentación).
const FIRMA = /^ {2}(?:(?:private|public|protected|static|async|\*)\s+)*[A-Za-z_$][\w$]*\s*[(<]/;

function consultasSinFiltro(): Consulta[] {
  const conNegocio = modelosConNegocio();
  const re = new RegExp('(?:prisma|tx)[.](\\w+)[.](' + OPS.join('|') + ')[(]', 'g');
  const salida: Consulta[] = [];

  for (const abs of archivosTs(SRC)) {
    const src = readFileSync(abs, 'utf8');
    const lineas = src.split('\n');
    const file = abs.slice(RAIZ.length + 1).split(sep).join('/');

    for (const m of src.matchAll(re)) {
      const [, acceso, op] = m;
      if (!conNegocio.has(acceso)) continue;

      // Argumento balanceado de la llamada.
      let i = (m.index ?? 0) + m[0].length;
      let prof = 1;
      let arg = '';
      while (i < src.length && prof > 0) {
        const c = src[i];
        if (c === '(') prof++;
        else if (c === ')') prof--;
        if (prof > 0) arg += c;
        i++;
      }
      if (/businessId|business_id|business:\s*\{/.test(arg)) continue;

      // Segunda oportunidad: si el método que la contiene ya usó businessId
      // antes (el patrón updateMany({id, businessId}) + findUnique({id})),
      // la llamada por id es segura.
      const linea = src.slice(0, m.index).split('\n').length;
      let ini = 0;
      for (let j = linea - 1; j >= 0; j--) {
        if (FIRMA.test(lineas[j])) { ini = j; break; }
      }
      if (/businessId/.test(lineas.slice(ini, linea).join('\n'))) continue;

      salida.push({ file, linea, modelo: acceso, op });
    }
  }
  return salida;
}

describe('Aislamiento entre negocios — consultas a Prisma', () => {
  const sinFiltro = consultasSinFiltro();

  it('no hay consultas sin filtro de negocio en archivos no justificados', () => {
    const nuevas = sinFiltro.filter((c) => !EXCEPCIONES[c.file]);
    const detalle = nuevas.map((c) => `${c.file}:${c.linea} ${c.modelo}.${c.op}`).join('\n');
    expect(detalle).toBe('');
  });

  it('ningún archivo justificado sumó consultas nuevas sin filtro', () => {
    const cuenta: Record<string, number> = {};
    for (const c of sinFiltro) cuenta[c.file] = (cuenta[c.file] ?? 0) + 1;

    const excedidos = Object.entries(EXCEPCIONES)
      .filter(([file, { max }]) => (cuenta[file] ?? 0) > max)
      .map(([file, { max }]) => `${file}: ${cuenta[file]} > ${max} permitidas`);
    expect(excedidos).toEqual([]);
  });

  it('la lista de excepciones no tiene entradas de más', () => {
    const cuenta: Record<string, number> = {};
    for (const c of sinFiltro) cuenta[c.file] = (cuenta[c.file] ?? 0) + 1;

    // Si un archivo bajó su número o dejó de tener consultas sin filtro, se
    // ajusta acá: la lista tiene que reflejar la realidad, no un histórico.
    const sobrantes = Object.keys(EXCEPCIONES).filter((f) => (cuenta[f] ?? 0) === 0);
    expect(sobrantes).toEqual([]);
  });

  it('el barrido encuentra consultas (si no, el test no está mirando nada)', () => {
    expect(sinFiltro.length).toBeGreaterThan(20);
  });
});
