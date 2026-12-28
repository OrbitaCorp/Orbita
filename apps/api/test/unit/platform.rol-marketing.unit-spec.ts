import 'reflect-metadata';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PlatformAdminGuard } from '../../src/common/guards/platform-admin.guard';
import { PLATFORM_ROLE_KEY } from '../../src/common/decorators/platform-role.decorator';
import { ArcaPlataformaController } from '../../src/arca/arca-plataforma.controller';
import { InstagramBandejaController } from '../../src/marketing/instagram-bandeja.controller';
import { InstagramContenidoController } from '../../src/marketing/instagram-contenido.controller';
import { InstagramVentasController } from '../../src/marketing/instagram-ventas/instagram-ventas.controller';
import { WhatsappVentasController } from '../../src/marketing/whatsapp-ventas/whatsapp-ventas.controller';
import { LeadsController } from '../../src/marketing/leads/leads.controller';
import { CaptacionController } from '../../src/marketing/captacion/captacion.controller';
import { MarketingController } from '../../src/marketing/marketing.controller';
import { McpConsentimientoController } from '../../src/marketing/prospeccion/mcp/mcp.controller';
import { ProspeccionController } from '../../src/marketing/prospeccion/prospeccion.controller';
import { AvisosDelEquipoController } from '../../src/notificaciones-app/avisos-del-equipo.controller';
import { TiktokController } from '../../src/marketing/tiktok/tiktok.controller';
import { TutorialesController, VideosController } from '../../src/marketing/videos/videos.controller';
import { PlatformAuditController } from '../../src/platform/audit/platform-audit.controller';
import { CorreoPlataformaController } from '../../src/platform/correo/correo.controller';
import { CostsController } from '../../src/platform/costs/costs.controller';
import { OrbiSaludController } from '../../src/platform/orbi-salud.controller';
import { ConversacionesPlataformaController } from '../../src/platform/orbi-uso/conversaciones.controller';
import { OrbiUsoPlataformaController } from '../../src/platform/orbi-uso/orbi-uso.controller';
import { PlatformController } from '../../src/platform/platform.controller';
import { SeguimientoController } from '../../src/platform/seguimiento/seguimiento.controller';
import { SitioPlataformaController } from '../../src/sitio/sitio-plataforma.controller';
import { SupportAdminController } from '../../src/support/support-admin.controller';

// Rol MARKETING (por ejemplo, Milagros): ve y usa SOLO lo que se le habilitó a propósito. Lo que no la nombra le queda cerrado,
// también la lectura (a diferencia del OPERATOR, que lee todo). Este archivo fija la lista exacta de lo que sí puede: si alguien
// habilita un endpoint más (o se le cierra uno), este test se rompe y obliga a decidirlo a conciencia.

const CONTROLADORES = [
  InstagramBandejaController, InstagramContenidoController, InstagramVentasController, WhatsappVentasController, LeadsController, CaptacionController, MarketingController, McpConsentimientoController,
  ProspeccionController, TiktokController, VideosController, TutorialesController, PlatformAuditController, CorreoPlataformaController,
  CostsController, OrbiSaludController, ConversacionesPlataformaController, OrbiUsoPlataformaController, PlatformController, SupportAdminController,
  SeguimientoController, SitioPlataformaController, ArcaPlataformaController, AvisosDelEquipoController,
];

type Clase = { name: string; prototype: object };

// Los roles que el guard mira para una ruta: los del método, y si no tiene, los de la clase.
const rolesDe = (clase: Clase, metodo: string): string[] | undefined => {
  const handler = (clase.prototype as Record<string, unknown>)[metodo];
  return (Reflect.getMetadata(PLATFORM_ROLE_KEY, handler as object) ?? Reflect.getMetadata(PLATFORM_ROLE_KEY, clase)) as string[] | undefined;
};
const rutasDe = (clase: Clase) =>
  Object.getOwnPropertyNames(clase.prototype).filter((m) => m !== 'constructor' && typeof (clase.prototype as Record<string, unknown>)[m] === 'function' && Reflect.getMetadata('path', (clase.prototype as Record<string, unknown>)[m] as object) !== undefined);

function contexto(rol: 'SUPERADMIN' | 'OPERATOR' | 'MARKETING', clase: Clase, metodo: string, permisos?: string[]): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user: { type: 'platform_admin', adminId: 'a-1', adminRole: rol, permisos } }) }),
    getHandler: () => (clase.prototype as Record<string, unknown>)[metodo],
    getClass: () => clase,
  } as unknown as ExecutionContext;
}

const guard = new PlatformAdminGuard(new Reflector());

// Todo lo que un MARKETING puede llamar hoy, ni más ni menos.
const ABIERTO_A_MARKETING = [
  // Resumen (sin plata: overview le saca la facturación) y canales
  'PlatformController.overview', 'PlatformController.growthSeries', 'MarketingController.estadoDeLosCanales',
  // Negocios: solo contacto y dirección de la tienda (contactos-negocios.ts); la lista completa y la ficha siguen cerradas
  'PlatformController.listBusinessContacts',
  // Correo: ver casillas y lo enviado, vista previa y enviar (tocar las casillas sigue siendo solo de superadmin)
  'CorreoPlataformaController.casillas', 'CorreoPlataformaController.vistaPrevia', 'CorreoPlataformaController.enviar', 'CorreoPlataformaController.enviados',
  // Conector de Claude (prospección y cola de videos)
  'McpConsentimientoController.solicitud', 'McpConsentimientoController.resolver', 'McpConsentimientoController.estado', 'McpConsentimientoController.desconectar',
  // Sus notificaciones del teléfono: cuáles recibe (solo entre las de su rol) y las que ya le llegaron. Son de cada persona:
  // el adminId sale de la sesión.
  'AvisosDelEquipoController.mios', 'AvisosDelEquipoController.recibidos', 'AvisosDelEquipoController.elegir',
  // Prospección
  'ProspeccionController.criterio', 'ProspeccionController.consultar', 'ProspeccionController.lotes', 'ProspeccionController.lote', 'ProspeccionController.guardarAnalisis', 'ProspeccionController.prospectos', 'ProspeccionController.actualizar',
].sort();

describe('Rol MARKETING — acceso por lista cerrada', () => {
  const abiertas = CONTROLADORES.flatMap((c) => rutasDe(c).filter((m) => rolesDe(c, m)?.includes('MARKETING')).map((m) => `${c.name}.${m}`)).sort();

  it('un endpoint que no nombra a MARKETING le queda cerrado, y el guard lo rechaza', () => {
    for (const c of CONTROLADORES) {
      for (const m of rutasDe(c)) {
        if (rolesDe(c, m)?.includes('MARKETING')) continue;
        expect(() => guard.canActivate(contexto('MARKETING', c, m))).toThrow(ForbiddenException);
      }
    }
  });

  it('lo que sí puede es exactamente la lista de lo habilitado (redes, videos, correo, prospección, conector, resumen)', () => {
    // Los de videos, tutoriales, TikTok e Instagram contenido se listan aparte por tamaño; el resto está pinchado arriba.
    const aparte = abiertas.filter((n) => /^(VideosController|TutorialesController|TiktokController|InstagramContenidoController|InstagramBandejaController|InstagramVentasController|WhatsappVentasController)\./.test(n));
    expect(abiertas.filter((n) => !aparte.includes(n))).toEqual(ABIERTO_A_MARKETING);
    expect(aparte.filter((n) => n.startsWith('VideosController.'))).toEqual(
      rutasDe(VideosController).map((m) => `VideosController.${m}`).sort(),
    );
    expect(aparte.filter((n) => n.startsWith('TutorialesController.')).length).toBe(rutasDe(TutorialesController).length);
    expect(aparte.filter((n) => n.startsWith('InstagramContenidoController.')).length).toBe(rutasDe(InstagramContenidoController).length);
    // Las redes de la empresa (TikTok e Instagram, con la conexión de la cuenta y los mensajes directos) las maneja marketing.
    expect(aparte.filter((n) => n.startsWith('TiktokController.')).length).toBe(rutasDe(TiktokController).length);
    expect(aparte.filter((n) => n.startsWith('InstagramBandejaController.')).length).toBe(rutasDe(InstagramBandejaController).length);
    // Las respuestas automáticas de la cuenta de la empresa (bot de ventas): mismo criterio que la bandeja.
    expect(aparte.filter((n) => n.startsWith('InstagramVentasController.')).length).toBe(rutasDe(InstagramVentasController).length);
    // El WhatsApp de la empresa (conexión y Orbi atendiendo a los clientes), igual que Instagram. La lista de socios, que da
    // acceso a los datos internos (cobros incluidos), solo la cambia un superadmin: lo controla el servicio. La bandeja
    // (tiene las charlas de los socios) es solo del superadmin.
    const soloSuperadmin = ['bandeja', 'charla', 'cambiarBotDeCharla'];
    expect(aparte.filter((n) => n.startsWith('WhatsappVentasController.')).length).toBe(rutasDe(WhatsappVentasController).length - soloSuperadmin.length);
    for (const m of soloSuperadmin) expect(aparte).not.toContain(`WhatsappVentasController.${m}`);
  });

  it('nunca le abre lo que toca plata, accesos o cuentas de la empresa', () => {
    const cerrado: [Clase, string][] = [
      [PlatformController, 'suspend'], [PlatformController, 'grantComp'], [PlatformController, 'updateComp'], [PlatformController, 'createAdmin'], [PlatformController, 'updateAdmin'], [PlatformController, 'removeAdmin'],
      [PlatformController, 'revenueSeries'], [PlatformController, 'listSubscriptions'], [PlatformController, 'listBusinesses'], [PlatformController, 'getBusiness'], [PlatformController, 'businessSeries'], [PlatformController, 'listOwners'], [PlatformController, 'listAdmins'], [PlatformController, 'listLogs'],
      [CostsController, 'overview'],
      [CorreoPlataformaController, 'crearCasilla'], [CorreoPlataformaController, 'borrarCasilla'],
      [CaptacionController, 'estado'], [CaptacionController, 'guardar'],
      [LeadsController, 'listar'], [LeadsController, 'buscarMas'], [LeadsController, 'crear'], [LeadsController, 'actualizar'], [LeadsController, 'eliminar'],
    ];
    for (const [c, m] of cerrado) {
      expect(typeof (c.prototype as Record<string, unknown>)[m]).toBe('function'); // atrapa un método renombrado
      expect(() => guard.canActivate(contexto('MARKETING', c, m))).toThrow(ForbiddenException);
    }
  });

  it('un OPERATOR sigue leyendo todo el panel, pero no entra a videos ni a Instagram contenido', () => {
    expect(guard.canActivate(contexto('OPERATOR', PlatformController, 'listBusinesses'))).toBe(true);
    expect(guard.canActivate(contexto('OPERATOR', PlatformController, 'overview'))).toBe(true);
    expect(() => guard.canActivate(contexto('OPERATOR', VideosController, 'listar'))).toThrow(ForbiddenException);
    expect(guard.canActivate(contexto('OPERATOR', TiktokController, 'estado'))).toBe(true); // la lectura de TikTok sigue abierta
    // El sitio web: lo mira, pero no lo cambia.
    expect(guard.canActivate(contexto('OPERATOR', SitioPlataformaController, 'estado'))).toBe(true);
    for (const m of ['guardarBorrador', 'publicar', 'crearPlantilla', 'crearProgramacion', 'borrarProgramacion']) {
      expect(() => guard.canActivate(contexto('OPERATOR', SitioPlataformaController, m))).toThrow(ForbiddenException);
    }
    expect(() => guard.canActivate(contexto('OPERATOR', InstagramContenidoController, 'publicar' in InstagramContenidoController.prototype ? 'publicar' : rutasDe(InstagramContenidoController)[0]))).toThrow(ForbiddenException);
  });

  // El sitio web (Superadmin → Sitio web, 29/11): por rol es de superadmin (el OPERATOR solo mira y marketing ni
  // eso). Un superadmin le puede habilitar el permiso «sitio» a una persona puntual desde Admins (por ejemplo a Mili,
  // de marketing): con él entra a todo el sitio, y a nada más.
  it('el permiso «sitio» le abre el sitio web a quien lo tenga, y nada más', () => {
    for (const m of rutasDe(SitioPlataformaController)) {
      expect(() => guard.canActivate(contexto('MARKETING', SitioPlataformaController, m))).toThrow(ForbiddenException);
      expect(guard.canActivate(contexto('MARKETING', SitioPlataformaController, m, ['sitio']))).toBe(true);
      expect(guard.canActivate(contexto('OPERATOR', SitioPlataformaController, m, ['sitio']))).toBe(true);
      expect(guard.canActivate(contexto('SUPERADMIN', SitioPlataformaController, m))).toBe(true);
    }
    // No se derrama a otras secciones, ni un permiso que no es el de la ruta abre nada.
    expect(() => guard.canActivate(contexto('MARKETING', PlatformController, 'listBusinesses', ['sitio']))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(contexto('OPERATOR', PlatformController, 'suspend', ['sitio']))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(contexto('MARKETING', SitioPlataformaController, 'publicar', ['otro']))).toThrow(ForbiddenException);
  });

  it('un SUPERADMIN pasa por todo lo que pasa MARKETING', () => {
    for (const nombre of abiertas) {
      const [clase, metodo] = nombre.split('.');
      const c = CONTROLADORES.find((x) => x.name === clase)!;
      expect(guard.canActivate(contexto('SUPERADMIN', c, metodo))).toBe(true);
    }
  });

  it('no hay un controlador del panel de plataforma que falte en esta lista (un controlador nuevo tiene que sumarse acá)', () => {
    const raiz = join(__dirname, '../../src');
    const archivos: string[] = [];
    const recorrer = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (f.endsWith('.controller.ts')) archivos.push(p);
      }
    };
    recorrer(raiz);
    const conGuard = archivos.filter((p) => /UseGuards\([^)]*PlatformAdminGuard/.test(readFileSync(p, 'utf8')));
    const clases = conGuard.flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/export class (\w+Controller)\b/g)].map((m) => m[1]));
    const conocidas = new Set(CONTROLADORES.map((c) => c.name));
    // Las clases sin guard (el callback de TikTok, el OAuth del conector) son públicas a propósito y no cuentan.
    const guardadas = clases.filter((n) => {
      const src = conGuard.map((p) => readFileSync(p, 'utf8')).join('\n');
      return new RegExp(`UseGuards\\([^)]*PlatformAdminGuard[^)]*\\)[\\s\\S]{0,160}export class ${n}\\b`).test(src);
    });
    expect(guardadas.filter((n) => !conocidas.has(n))).toEqual([]);
  });
});
