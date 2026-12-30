// Las notificaciones de la app del equipo de Órbita (src/notificaciones-app,
// avisos-del-equipo.ts y NotificacionesEquipoService): a quién le llega cada
// aviso, adónde lleva, cuánto molesta, qué se ve con el teléfono bloqueado, qué
// eligió cada persona, su historial y que nada se avise de más.
import 'reflect-metadata';
import { createHash } from 'crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Reflector } from '@nestjs/core';
import { PlatformAdminGuard } from '../../src/common/guards/platform-admin.guard';
import {
  armarMensajeAlEquipo,
  citar,
  datosDelEvento,
  EVENTOS_DEL_EQUIPO,
  leCorrespondeAlRol,
  nombreParaElAviso,
  rolesDelAviso,
  rutaDelAviso,
  sigueALaVista,
  taparDatos,
  textoDelAviso,
  TIPOS_DE_AVISO,
  tiposDelRol,
  VIDA_DEL_REGISTRO_MS,
  type AvisoAlEquipo,
  type EventoDelEquipo,
  type TipoDeAviso,
} from '../../src/notificaciones-app/avisos-del-equipo';
import { AvisosDelEquipoController } from '../../src/notificaciones-app/avisos-del-equipo.controller';
import { ElegirAvisoDto } from '../../src/notificaciones-app/dto/elegir-aviso.dto';
import { NotificacionesEquipoService, TOPE_POR_HORA } from '../../src/notificaciones-app/notificaciones-equipo.service';
import { NotificacionesAppController } from '../../src/notificaciones-app/notificaciones-app.controller';

const TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';
const TOKEN_2 = 'ExponentPushToken[yyyyyyyyyyyyyyyyyyyyyy]';
const NEGOCIO = '3f0c1d2e-0000-4000-8000-000000000001';

describe('avisos al equipo (lógica pura)', () => {
  const eventos = Object.keys(EVENTOS_DEL_EQUIPO) as EventoDelEquipo[];
  // La misma cuenta que hacen la app (apps/mobile, aviso.ts) y la web (lib/app/destino.ts) antes de abrir algo.
  const LA_APP_LA_ABRE = /^\/superadmin(\/[A-Za-z0-9\-._~/]*)?(\?[A-Za-z0-9\-._~%&=+]*)?$/;

  it('todo aviso lleva a una pantalla del superadmin: es lo único que abre la app', () => {
    for (const e of eventos) expect(EVENTOS_DEL_EQUIPO[e].ruta).toMatch(LA_APP_LA_ABRE);
  });

  it('los canales de Android son tres y fijos (la app los crea con esos nombres)', () => {
    expect(new Set(eventos.map((e) => EVENTOS_DEL_EQUIPO[e].canal))).toEqual(new Set(['soporte', 'negocios', 'avisos']));
    expect(EVENTOS_DEL_EQUIPO.soporte_consulta.canal).toBe('soporte');
    expect(EVENTOS_DEL_EQUIPO.negocio_nuevo.canal).toBe('negocios');
    expect(EVENTOS_DEL_EQUIPO.cobro_para_revisar.canal).toBe('avisos');
  });

  it('cada aviso le llega a quien puede abrir su pantalla', () => {
    // Lo que ve marketing en el menú (apps/web, SuperAdminDashboard.tsx, SECCIONES_DE_MARKETING). '' es el Resumen, y
    // «negocios» le abre la cartera, que es lo que ve de los negocios (seccionDelRol).
    const DE_MARKETING = ['', 'negocios', 'marketing', 'correo'];
    for (const e of eventos) {
      const seccion = /seccion=([a-z]+)/.exec(EVENTOS_DEL_EQUIPO[e].ruta)?.[1] ?? '';
      if (leCorrespondeAlRol('MARKETING', e)) expect([e, DE_MARKETING.includes(seccion)]).toEqual([e, true]);
      // Las cuentas y los gastos los ve quien es socio.
      if (['costos', 'admins'].includes(seccion)) expect([e, leCorrespondeAlRol('OPERATOR', e)]).toEqual([e, false]);
    }
    expect(leCorrespondeAlRol('OPERATOR', 'soporte_respuesta')).toBe(true);
    expect(leCorrespondeAlRol('MARKETING', 'soporte_consulta')).toBe(false);
    // El WhatsApp de Órbita es de los socios (WhatsappVentasController): ni marketing ni el operador reciben quién
    // escribe ni cómo va la captación.
    for (const e of ['whatsapp_mensaje', 'interesado', 'captacion_lote', 'captacion_frenada', 'plantilla_rechazada', 'calidad_del_numero'] as const) {
      expect([e, leCorrespondeAlRol('SUPERADMIN', e), leCorrespondeAlRol('MARKETING', e), leCorrespondeAlRol('OPERATOR', e)]).toEqual([e, true, false, false]);
    }
    // Lo que toca plata, solo los socios.
    for (const e of eventos.filter((x) => ['pagos', 'resolver'].includes(datosDelEvento(x).tipo ?? ''))) {
      expect([e, leCorrespondeAlRol('SUPERADMIN', e), leCorrespondeAlRol('OPERATOR', e), leCorrespondeAlRol('MARKETING', e)]).toEqual([e, true, false, false]);
    }
  });

  it('lo que pasa en una charla de WhatsApp no le llega a marketing; lo de Instagram, sí', () => {
    const charla = (canal: string) => ({ evento: 'consulta_humana', en: { canal, charla: NEGOCIO } }) as const;
    expect(rolesDelAviso(charla('whatsapp'))).toEqual(['SUPERADMIN', 'OPERATOR']);
    expect(rolesDelAviso(charla('instagram'))).toEqual(['SUPERADMIN', 'OPERATOR', 'MARKETING']);
    // Todo lo que puede salir de una charla: pasa por los dos canales, o solo por WhatsApp.
    for (const evento of ['consulta_humana', 'orbi_no_supo', 'volvio_a_escribir', 'espera_respuesta', 'whatsapp_por_vencer', 'whatsapp_mensaje', 'interesado'] as const) {
      expect([evento, rolesDelAviso({ evento, en: { canal: 'whatsapp', charla: NEGOCIO } }).includes('MARKETING')]).toEqual([evento, false]);
    }
    // Sin charla (un negocio nuevo, la prueba) manda el evento, como siempre.
    expect(rolesDelAviso({ evento: 'negocio_nuevo' })).toEqual(['SUPERADMIN', 'OPERATOR', 'MARKETING']);
    expect(rolesDelAviso({ evento: 'soporte_consulta', en: { consulta: 42 } })).toEqual(['SUPERADMIN', 'OPERATOR']);
    // Devuelve una copia: quien la reciba no puede cambiar a quién le llega el evento.
    rolesDelAviso({ evento: 'negocio_nuevo' }).pop();
    expect(datosDelEvento('negocio_nuevo').roles).toHaveLength(3);
  });

  it('lo que ya está en el historial se deja de mostrar si esa persona ya no puede abrirlo', () => {
    const deWhatsapp = `/superadmin?seccion=marketing&canal=whatsapp&charla=${NEGOCIO}`;
    const deInstagram = `/superadmin?seccion=marketing&canal=instagram&charla=${NEGOCIO}`;
    expect(sigueALaVista('MARKETING', 'consulta_humana', deWhatsapp)).toBe(false);
    expect(sigueALaVista('MARKETING', 'consulta_humana', deInstagram)).toBe(true);
    expect(sigueALaVista('MARKETING', 'consulta_humana', '/superadmin?seccion=marketing')).toBe(true);
    // Los que eran de su rol y ya no: quién escribe y cómo va la captación.
    expect(sigueALaVista('MARKETING', 'whatsapp_mensaje', deWhatsapp)).toBe(false);
    expect(sigueALaVista('MARKETING', 'captacion_lote', '/superadmin?seccion=marketing&canal=whatsapp')).toBe(false);
    expect(sigueALaVista('MARKETING', 'negocio_nuevo', '/superadmin?seccion=negocios')).toBe(true);
    // A quien sí ve WhatsApp no se le esconde nada.
    for (const rol of ['SUPERADMIN', 'OPERATOR']) expect(sigueALaVista(rol, 'consulta_humana', deWhatsapp)).toBe(true);
    expect(sigueALaVista('SUPERADMIN', 'whatsapp_mensaje', deWhatsapp)).toBe(true);
    // Un aviso que ya no existe se muestra como estaba: no hay con qué decidir.
    expect(sigueALaVista('MARKETING', 'uno_viejo', deWhatsapp)).toBe(true);
  });

  it('cada persona elige solo entre los tipos que le corresponden a su rol', () => {
    expect(tiposDelRol('SUPERADMIN')).toEqual(Object.keys(TIPOS_DE_AVISO));
    expect(tiposDelRol('OPERATOR')).toEqual(['personas', 'soporte', 'altas', 'sistema', 'resumenes']);
    // Marketing: las conversaciones de Instagram y los negocios nuevos. Lo de WhatsApp y la captación es de los socios.
    expect(tiposDelRol('MARKETING')).toEqual(['personas', 'altas']);
    // La cuenta de demostración no recibe nada: a ella le contesta la web con un ejemplo.
    expect(tiposDelRol('REVISOR')).toEqual([]);
    expect(tiposDelRol(undefined)).toEqual([]);
  });

  it('todo aviso se puede apagar, menos la prueba; y no hay tipos de más', () => {
    const tipos = eventos.map((e) => datosDelEvento(e).tipo);
    expect(eventos.filter((e) => datosDelEvento(e).tipo === null)).toEqual(['prueba']);
    expect([...new Set(tipos.filter((t) => t !== null))].sort()).toEqual(Object.keys(TIPOS_DE_AVISO).sort());
    for (const { nombre, detalle } of Object.values(TIPOS_DE_AVISO)) {
      expect(nombre.length).toBeLessThanOrEqual(32);
      expect(detalle.length).toBeGreaterThan(10);
    }
  });

  it('un rol que no existe, o ninguno, no recibe nada', () => {
    for (const e of eventos) for (const rol of ['OWNER', null, undefined]) expect(leCorrespondeAlRol(rol, e)).toBe(false);
  });

  it('el mensaje para Expo: recortado, con su canal y la pantalla del superadmin', () => {
    const m = armarMensajeAlEquipo({ token: TOKEN, plataforma: 'android', rol: 'OPERATOR' }, { evento: 'soporte_consulta', titulo: 'x'.repeat(150), cuerpo: '  No puedo\n\n cobrar   con MP ' });
    expect(m.to).toBe(TOKEN);
    expect(m.title).toHaveLength(100);
    expect(m.title.endsWith('…')).toBe(true);
    expect(m.body).toBe('No puedo cobrar con MP');
    expect(m).toMatchObject({ channelId: 'soporte', sound: 'default', priority: 'high', data: { ir: '/superadmin?seccion=soporte', evento: 'soporte_consulta' } });
    expect(m.ttl).toBe(3 * 24 * 60 * 60);
    // No lleva nada de un negocio: la app no abre el panel de ninguno.
    expect(Object.keys(m.data)).toEqual(['ir', 'evento']);
    // Entra en el tope de Expo (4096 bytes) con holgura.
    expect(Buffer.byteLength(JSON.stringify(m))).toBeLessThan(1200);
  });

  describe('adónde lleva', () => {
    it('con el negocio a mano, quien puede ver su ficha va directo; marketing, a la sección', () => {
      const alta = { evento: 'negocio_nuevo', negocioId: NEGOCIO } as const;
      expect(rutaDelAviso(alta, 'SUPERADMIN')).toBe(`/superadmin/negocios/${NEGOCIO}`);
      expect(rutaDelAviso(alta, 'OPERATOR')).toBe(`/superadmin/negocios/${NEGOCIO}`);
      expect(rutaDelAviso(alta, 'MARKETING')).toBe('/superadmin?seccion=negocios');
      expect(rutaDelAviso(alta, undefined)).toBe('/superadmin?seccion=negocios');
      expect(rutaDelAviso({ evento: 'negocio_nuevo' }, 'SUPERADMIN')).toBe('/superadmin?seccion=negocios');
      // Un id raro no arma una dirección: va a la sección.
      expect(rutaDelAviso({ evento: 'negocio_nuevo', negocioId: '../../login?x=1' }, 'SUPERADMIN')).toBe('/superadmin?seccion=negocios');
    });

    it('va al lugar justo: la charla o la consulta', () => {
      expect(rutaDelAviso({ evento: 'soporte_consulta', en: { consulta: 42 } }, 'OPERATOR')).toBe('/superadmin?seccion=soporte&consulta=42');
      expect(rutaDelAviso({ evento: 'consulta_humana', en: { canal: 'instagram', charla: NEGOCIO } }, 'MARKETING')).toBe(`/superadmin?seccion=marketing&canal=instagram&charla=${NEGOCIO}`);
    });

    it('lo que no son letras, números ni guiones queda afuera de la dirección: la app siempre la abre', () => {
      const ir = rutaDelAviso({ evento: 'consulta_humana', en: { charla: '../../x?y=1', 'Mal Escrita': 'a', canal: 'instagram' } }, 'SUPERADMIN');
      expect(ir).toBe('/superadmin?seccion=marketing&canal=instagram');
      expect(ir).toMatch(LA_APP_LA_ABRE);
      const largo = Object.fromEntries(['uno', 'dos', 'tres', 'cuatro', 'cinco'].map((k) => [k, 'x'.repeat(64)]));
      expect(rutaDelAviso({ evento: 'soporte_consulta', en: largo }, 'SUPERADMIN')).toBe('/superadmin?seccion=soporte');
    });
  });

  describe('lo que se ve con el teléfono bloqueado no lleva datos de nadie', () => {
    it.each([
      ['mi mail es juana.perez+compras@ejemplo.com.ar gracias', 'mi mail es ••• gracias'],
      ['llamame al +54 9 376 455-5123', 'llamame al •••'],
      ['llamame al 3764555123.', 'llamame al •••.'],
      ['mi DNI es 30.555.123', 'mi DNI es •••'],
      ['CBU 0000003100055512345678', 'CBU •••'],
      ['mi contraseña es Pepito22 y no entra', 'mi contraseña es ••• y no entra'],
      ['el código: 483920', 'el código: •••'],
    ])('%s', (texto, esperado) => expect(taparDatos(texto)).toBe(esperado));

    it('lo que no es un dato personal queda como está: un precio, un pedido, una hora', () => {
      for (const t of ['¿Sale $16.500 por mes?', 'Consulta nueva #1234 · Tienda Uno', 'abro de 9:30 a 18:00', 'tengo 120 productos', 'Revisá el dominio mitienda.com.ar', 'no me acuerdo la contraseña']) {
        expect(taparDatos(t)).toBe(t);
      }
    });

    it('se tapa en el título y en el cuerpo del aviso', () => {
      const m = armarMensajeAlEquipo({ token: TOKEN }, { evento: 'soporte_consulta', titulo: 'Escribió 3764555123', cuerpo: 'soy juana@ejemplo.com' });
      expect(m.title).toBe('Escribió •••');
      expect(m.body).toBe('soy •••');
    });

    it('un texto larguísimo no traba el envío', () => {
      const antes = Date.now();
      const m = armarMensajeAlEquipo({ token: TOKEN }, { evento: 'soporte_consulta', titulo: 'x', cuerpo: citar(`${'1 '.repeat(50_000)}${'a'.repeat(50_000)}@`) });
      expect(m.body.length).toBeLessThanOrEqual(240);
      expect(Date.now() - antes).toBeLessThan(500);
    });

    it('un contacto que solo tiene teléfono no se nombra con el teléfono', () => {
      expect(nombreParaElAviso('Juana   Pérez ')).toBe('Juana Pérez');
      expect(nombreParaElAviso('+54 9 376 455-5123')).toBe('alguien');
      expect(nombreParaElAviso('Instagram 0123')).toBe('alguien');
      expect(nombreParaElAviso('🙂')).toBe('alguien');
      expect(nombreParaElAviso('', 'Alguien')).toBe('Alguien');
      expect(nombreParaElAviso(null)).toBe('alguien');
      expect(nombreParaElAviso('N'.repeat(90))).toHaveLength(40);
    });

    it('lo que escribió alguien va entre comillas, corto y sin las suyas', () => {
      expect(citar(' Hola,\n ¿me pueden   ayudar? ')).toBe('«Hola, ¿me pueden ayudar?»');
      expect(citar('dice «gratis» en la web')).toBe('«dice gratis en la web»');
      expect(citar('a'.repeat(300))).toHaveLength(142);
    });
  });

  describe('quien elige no ver montos ni mensajes', () => {
    it.each([
      [{ titulo: 'Consulta #42 de Tienda Sol', cuerpo: citar('¿Me ayudan con el pago?') }, 'Consulta #42 de Tienda Sol', 'Abrí la app para verlo.'],
      [{ titulo: 'Carla pide hablar con una persona', cuerpo: `Por WhatsApp: ${citar('¿Puedo cobrar en dólares?')}` }, 'Carla pide hablar con una persona', 'Por WhatsApp: •••'],
      [{ titulo: 'Mensaje nuevo de Carla', cuerpo: `Por WhatsApp: ${citar('Hola')}. Responde Orbi.` }, 'Mensaje nuevo de Carla', 'Por WhatsApp: •••. Responde Orbi.'],
      [{ titulo: 'Pago recibido: Tienda Sol', cuerpo: '$16.500 por el plan mensual. Es su primer pago.' }, 'Pago recibido: Tienda Sol', '$••• por el plan mensual. Es su primer pago.'],
      [{ titulo: 'El gasto del mes llegó al 80%', cuerpo: 'Van US$ 40,50 de USD 50 presupuestados.' }, 'El gasto del mes llegó al 80%', 'Van $••• de $••• presupuestados.'],
    ])('%j', (aviso, titulo, cuerpo) => {
      expect(textoDelAviso(aviso, true)).toEqual({ titulo, cuerpo });
      expect(textoDelAviso(aviso).cuerpo).toBe(aviso.cuerpo);
    });

    it('un mensaje cortado, sin la comilla que cierra, se tapa igual', () => {
      expect(textoDelAviso({ titulo: 'x', cuerpo: 'Motivo: «cierro el loc' }, true).cuerpo).toBe('Motivo: •••');
    });

    it('vale para el teléfono de esa persona', () => {
      const aviso: AvisoAlEquipo = { evento: 'pago_recibido', titulo: 'x', cuerpo: 'Plan anual: $99.000.' };
      expect(armarMensajeAlEquipo({ token: TOKEN, oculta: true }, aviso).body).toBe('Plan anual: $•••.');
      expect(armarMensajeAlEquipo({ token: TOKEN }, aviso).body).toBe('Plan anual: $99.000.');
    });
  });

  describe('lo propio del iPhone', () => {
    const DE_DIA = new Date('2026-12-28T15:00:00Z'); // 12:00 en Argentina
    const DE_NOCHE = new Date('2026-12-28T03:00:00Z'); // la medianoche, cuando corre el barrido
    const iphone = { token: TOKEN, plataforma: 'ios', rol: 'SUPERADMIN' };
    const cobro: AvisoAlEquipo = { evento: 'cobro_para_revisar', titulo: 'Un cobro para revisar', cuerpo: 'x', asunto: 'cobro:1' };
    const comoLlega = (evento: EventoDelEquipo, cuando: Date) => armarMensajeAlEquipo(iphone, { evento, titulo: 'x', cuerpo: 'y' }, cuando).interruptionLevel;

    it('suena, se apila con los de su tipo y reemplaza al anterior del mismo asunto', () => {
      const m = armarMensajeAlEquipo(iphone, { evento: 'whatsapp_mensaje', titulo: 'Mensaje nuevo de Juana', cuerpo: '«Hola»', asunto: 'wa:conv-1' }, DE_DIA);
      expect(m).toMatchObject({ sound: 'default', interruptionLevel: 'active', threadId: 'whatsapp', collapseId: 'wa:conv-1', priority: 'high' });
    });

    it('Apple acepta hasta 64 bytes en la clave: uno más largo va resumido, y siempre igual', () => {
      const largo = `cobro:${'ñ'.repeat(40)}`;
      const clave = () => armarMensajeAlEquipo(iphone, { ...cobro, asunto: largo }, DE_DIA).collapseId as string;
      expect(Buffer.byteLength(clave())).toBe(64);
      expect(clave()).toBe(clave());
    });

    it('urgente suena siempre; normal, de día; silencioso, nunca', () => {
      for (const e of eventos) {
        const { nivel } = datosDelEvento(e);
        expect([e, comoLlega(e, DE_DIA), comoLlega(e, DE_NOCHE)]).toEqual([e, nivel === 'silencioso' ? 'passive' : 'active', nivel === 'urgente' ? 'active' : 'passive']);
      }
      // Los urgentes son los de la lista de los socios, y la prueba, que la espera quien tocó el botón.
      expect(eventos.filter((e) => datosDelEvento(e).nivel === 'urgente').sort()).toEqual(['conexion_cortada', 'gasto_al_tope', 'ingreso_nuevo', 'orbi_apagado', 'orbita_caida', 'prueba']);
    });

    it('el que llega callado no lleva sonido', () => {
      expect(armarMensajeAlEquipo(iphone, cobro, DE_NOCHE)).not.toHaveProperty('sound');
      expect(armarMensajeAlEquipo(iphone, cobro, DE_DIA)).toHaveProperty('sound', 'default');
    });

    it.each([
      ['2026-12-28T00:59:00Z', 'active'], // 21:59
      ['2026-12-28T01:00:00Z', 'passive'], // 22:00
      ['2026-12-28T10:59:00Z', 'passive'], // 07:59
      ['2026-12-28T11:00:00Z', 'active'], // 08:00
    ])('la noche va de 22 a 8, hora argentina (%s)', (cuando, nivel) => {
      expect(comoLlega('cobro_para_revisar', new Date(cuando))).toBe(nivel);
    });

    it('la prueba no se apila ni reemplaza a nada', () => {
      const m = armarMensajeAlEquipo(iphone, { evento: 'prueba', titulo: 'x', cuerpo: 'y' }, DE_DIA);
      expect(m).not.toHaveProperty('threadId');
      expect(m).not.toHaveProperty('collapseId');
    });

    it('a un Android le llega como siempre, sin lo del iPhone y con su canal', () => {
      for (const plataforma of ['android', null, undefined]) {
        const m = armarMensajeAlEquipo({ token: TOKEN, plataforma, rol: 'SUPERADMIN' }, cobro, DE_NOCHE);
        expect(m).toMatchObject({ sound: 'default', channelId: 'avisos', priority: 'high' });
        for (const campo of ['interruptionLevel', 'threadId', 'collapseId']) expect(m).not.toHaveProperty(campo);
      }
    });
  });
});

// ─── Los teléfonos ───────────────────────────────────────────────────────────

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const REFRESH = 'r'.repeat(64);
const MINUTO = 60_000;
const HORA = 60 * MINUTO;

type Marca = { enviadoEn: Date; veces: number };
type Recibido = { platformAdminId: string; evento: string; titulo: string; cuerpo: string; ir: string; asunto: string | null; enviadoEn: Date };

function armar(op: {
  sesion?: Record<string, unknown> | null;
  adminActivo?: boolean;
  /** Los teléfonos de la persona `a-1`, si no se dan `personas`. */
  dispositivos?: Record<string, unknown>[];
  personas?: Record<string, unknown>[];
  tickets?: unknown[];
  recibos?: Record<string, unknown>;
  /** Cuándo salió el último aviso de cada clave. */
  enviados?: Map<string, Marca>;
  /** Lo que la persona ya tiene apagado. */
  apagados?: string[];
} = {}) {
  const enviados = op.enviados ?? new Map<string, Marca>();
  const historial: Recibido[] = [];
  const sesion = op.sesion === undefined
    ? { id: 'rt-1', tokenHash: hash(REFRESH), userId: 'a-1', userType: 'PLATFORM_ADMIN', businessId: null, revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) }
    : op.sesion;
  const personas = op.personas ?? [persona({ dispositivos: op.dispositivos ?? [] })];
  const prisma = {
    refreshToken: { findUnique: jest.fn().mockResolvedValue(sesion) },
    platformAdmin: {
      findFirst: jest.fn().mockResolvedValue(op.adminActivo === false ? null : { id: 'a-1' }),
      findMany: jest.fn().mockResolvedValue(personas),
    },
    dispositivoEquipo: {
      upsert: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn().mockResolvedValue(op.dispositivos?.[0] ?? null),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    // Como la tabla de verdad: la clave es única y el `updateMany` solo toca la fila si ya pasó la espera.
    avisoEquipoEnviado: {
      createMany: jest.fn(async ({ data }: { data: { asunto: string; enviadoEn: Date }[] }) => {
        const nuevas = data.filter((d) => !enviados.has(d.asunto));
        nuevas.forEach((d) => enviados.set(d.asunto, { enviadoEn: d.enviadoEn, veces: 1 }));
        return { count: nuevas.length };
      }),
      updateMany: jest.fn(async ({ where, data }: { where: { asunto: string; enviadoEn: { lte: Date } }; data: Marca }) => {
        const anterior = enviados.get(where.asunto);
        if (!anterior || anterior.enviadoEn > where.enviadoEn.lte) return { count: 0 };
        enviados.set(where.asunto, { ...data });
        return { count: 1 };
      }),
      update: jest.fn(async ({ where }: { where: { asunto: string } }) => {
        const fila = enviados.get(where.asunto) as Marca;
        fila.veces += 1;
        return { ...fila };
      }),
      deleteMany: jest.fn(async ({ where }: { where: { asunto?: string; enviadoEn: Date | { lt: Date } } }) => {
        const borrar = [...enviados].filter(([asunto, { enviadoEn }]) =>
          where.enviadoEn instanceof Date ? asunto === where.asunto && +enviadoEn === +where.enviadoEn : enviadoEn < where.enviadoEn.lt);
        borrar.forEach(([asunto]) => enviados.delete(asunto));
        return { count: borrar.length };
      }),
    },
    avisoEquipoRecibido: {
      createMany: jest.fn(async ({ data }: { data: Recibido[] }) => { historial.push(...data.map((d) => ({ ...d }))); return { count: data.length }; }),
      updateMany: jest.fn(async ({ where, data }: { where: { platformAdminId: { in: string[] }; evento: string; asunto: string | null; enviadoEn: { gte: Date } }; data: Partial<Recibido> }) => {
        const filas = historial.filter((h) => where.platformAdminId.in.includes(h.platformAdminId) && h.evento === where.evento && h.asunto === where.asunto && h.enviadoEn >= where.enviadoEn.gte);
        filas.forEach((h) => Object.assign(h, data));
        return { count: filas.length };
      }),
      deleteMany: jest.fn(async ({ where }: { where: { evento?: string; asunto?: string; enviadoEn?: { lt: Date } } }) => {
        const quedan = historial.filter((h) => (where.enviadoEn ? h.enviadoEn >= where.enviadoEn.lt : h.evento !== where.evento || h.asunto !== where.asunto));
        const count = historial.length - quedan.length;
        historial.splice(0, historial.length, ...quedan);
        return { count };
      }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    avisoEquipoApagado: {
      findMany: jest.fn().mockResolvedValue((op.apagados ?? []).map((tipo) => ({ tipo }))),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    // Si algo de acá tocara la tabla de los negocios, el test lo delata.
    dispositivoApp: { upsert: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
  };
  const expo = {
    enviar: jest.fn(async (mensajes: unknown[]) => op.tickets ?? mensajes.map((_, i) => ({ status: 'ok', id: `tk-${i}` }))),
    recibos: jest.fn().mockResolvedValue(op.recibos ?? {}),
  };
  const svc = new NotificacionesEquipoService(prisma as never, expo as never);
  /** Los mensajes de cada envío a Expo. */
  const envios = () => expo.enviar.mock.calls.map(([mensajes]) => mensajes as { to: string; title: string; body: string; sound?: string; interruptionLevel?: string; data: { ir: string } }[]);
  return { svc, prisma, expo, enviados, historial, envios };
}

const dispositivo = (over: Record<string, unknown> = {}) => ({ id: 'd-1', token: TOKEN, plataforma: 'android', ticketId: null, ticketEn: null, ...over });
const persona = (over: Record<string, unknown> = {}) => ({ id: 'a-1', role: 'SUPERADMIN', avisosApagados: [], dispositivos: [dispositivo()], ...over });
const iphone = (over: Record<string, unknown> = {}) => dispositivo({ plataforma: 'ios', ...over });
const aviso: AvisoAlEquipo = { evento: 'soporte_consulta', titulo: 'Consulta #12 de Tienda Uno', cuerpo: 'No puedo cobrar' };

describe('NotificacionesEquipoService: registrar', () => {
  it('ata el teléfono a la sesión del superadmin (la persona y su refresh token)', async () => {
    const { svc, prisma } = armar();
    await svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android', version: '1.0.0' });
    expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith({ where: { tokenHash: hash(REFRESH) } });
    expect(prisma.platformAdmin.findFirst).toHaveBeenCalledWith({ where: { id: 'a-1', isActive: true }, select: { id: true } });
    const fila = { plataforma: 'android', versionApp: '1.0.0', platformAdminId: 'a-1', refreshTokenId: 'rt-1' };
    expect(prisma.dispositivoEquipo.upsert).toHaveBeenCalledWith({ where: { token: TOKEN }, create: { token: TOKEN, ...fila }, update: fila });
  });

  it('la sesión de un negocio no registra nada: la app no es de los negocios', async () => {
    const { svc, prisma } = armar({ sesion: { id: 'rt-9', userId: 'm-1', userType: 'MEMBER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) } });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
    expect(prisma.dispositivoApp.upsert).not.toHaveBeenCalled();
  });

  it('tampoco la de un cliente de una tienda', async () => {
    const { svc, prisma } = armar({ sesion: { id: 'rt-9', userId: 'c-1', userType: 'CUSTOMER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) } });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'ios' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
  });

  it('un token que no es de Expo se rechaza sin tocar la base', async () => {
    const { svc, prisma } = armar();
    await expect(svc.registrar(REFRESH, { token: 'cualquier-cosa', plataforma: 'android' })).rejects.toThrow('no es válido');
    expect(prisma.refreshToken.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ['que no existe', null],
    ['revocada', { id: 'rt-1', userId: 'a-1', userType: 'PLATFORM_ADMIN', businessId: null, revokedAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000) }],
    ['vencida', { id: 'rt-1', userId: 'a-1', userType: 'PLATFORM_ADMIN', businessId: null, revokedAt: null, expiresAt: new Date(Date.now() - 1000) }],
  ])('con una sesión %s no registra', async (_nombre, sesion) => {
    const { svc, prisma } = armar({ sesion });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
  });

  it('a quien se desactivó en Admins no se le registra el teléfono, aunque su sesión siga viva', async () => {
    const { svc, prisma } = armar({ adminActivo: false });
    await expect(svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' })).rejects.toThrow('La sesión venció');
    expect(prisma.dispositivoEquipo.upsert).not.toHaveBeenCalled();
  });

  it('la versión de la app se recorta a lo que entra en la columna', async () => {
    const { svc, prisma } = armar();
    await svc.registrar(REFRESH, { token: TOKEN, plataforma: 'ios', version: '9'.repeat(80) });
    expect(prisma.dispositivoEquipo.upsert.mock.calls[0][0].create.versionApp).toHaveLength(32);
  });
});

describe('NotificacionesEquipoService: probar', () => {
  it('manda un aviso de prueba solo a ese teléfono, de esa persona', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
    expect(await svc.probar(REFRESH, TOKEN)).toEqual({ enviado: true });
    expect(prisma.dispositivoEquipo.findFirst).toHaveBeenCalledWith({ where: { token: TOKEN, platformAdminId: 'a-1' }, select: { id: true, token: true, plataforma: true } });
    const [mensajes] = expo.enviar.mock.calls[0];
    expect(mensajes).toHaveLength(1);
    expect(mensajes[0]).toMatchObject({ to: TOKEN, channelId: 'avisos', data: { ir: '/superadmin', evento: 'prueba' } });
  });

  it('si el teléfono no está registrado con esa persona, lo dice y no manda nada', async () => {
    const { svc, expo } = armar({ dispositivos: [] });
    expect(await svc.probar(REFRESH, TOKEN)).toEqual({ enviado: false, motivo: 'sin-registrar' });
    expect(expo.enviar).not.toHaveBeenCalled();
  });

  it('si Expo no lo recibe, lo dice', async () => {
    const { svc } = armar({ dispositivos: [dispositivo()], tickets: [null] });
    expect(await svc.probar(REFRESH, TOKEN)).toEqual({ enviado: false, motivo: 'no-llego' });
  });

  it('con la sesión de un negocio no prueba nada', async () => {
    const { svc, expo } = armar({ sesion: { id: 'rt-9', userId: 'm-1', userType: 'MEMBER', businessId: 'b-1', revokedAt: null, expiresAt: new Date(Date.now() + 86_400_000) } });
    await expect(svc.probar(REFRESH, TOKEN)).rejects.toThrow('La sesión venció');
    expect(expo.enviar).not.toHaveBeenCalled();
  });
});

describe('NotificacionesEquipoService: el teléfono sigue a la sesión', () => {
  it('cuando el refresh token rota, pasa a la sesión nueva', async () => {
    const { svc, prisma } = armar();
    await svc.seguirSesion('rt-1', 'rt-2');
    expect(prisma.dispositivoEquipo.updateMany).toHaveBeenCalledWith({ where: { refreshTokenId: 'rt-1' }, data: { refreshTokenId: 'rt-2' } });
  });

  it('al cerrar sesión se dan de baja los de esa sesión y el teléfono que mandó la web', async () => {
    const { svc, prisma } = armar();
    await svc.olvidarSesion({ id: 'rt-1', adminId: 'a-1' }, TOKEN);
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { OR: [{ refreshTokenId: 'rt-1' }, { token: TOKEN, platformAdminId: 'a-1' }] } });
  });

  it('sin el token del teléfono, solo los de la sesión', async () => {
    const { svc, prisma } = armar();
    await svc.olvidarSesion({ id: 'rt-1', adminId: 'a-1' });
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { OR: [{ refreshTokenId: 'rt-1' }] } });
  });

  it('si la base falla, cerrar sesión o renovarla no se cae por esto', async () => {
    const { svc, prisma } = armar();
    prisma.dispositivoEquipo.updateMany.mockRejectedValue(new Error('sin base'));
    prisma.dispositivoEquipo.deleteMany.mockRejectedValue(new Error('sin base'));
    await expect(svc.seguirSesion('rt-1', 'rt-2')).resolves.toBeUndefined();
    await expect(svc.olvidarSesion({ id: 'rt-1', adminId: 'a-1' }, TOKEN)).resolves.toBeUndefined();
  });
});

describe('NotificacionesEquipoService: avisar', () => {
  it('le llega a los teléfonos de quien está activo, tiene el rol, no lo apagó y tiene la sesión viva', async () => {
    const { svc, prisma, envios } = armar({ dispositivos: [dispositivo(), dispositivo({ id: 'd-2', token: TOKEN_2 })] });
    await svc.avisar(aviso);
    const { where, select } = prisma.platformAdmin.findMany.mock.calls[0][0];
    expect(where).toEqual({ isActive: true, role: { in: ['SUPERADMIN', 'OPERATOR'] }, avisosApagados: { none: { tipo: 'soporte' } } });
    const { is } = select.dispositivos.where.refreshToken;
    expect(is.expiresAt.gt).toBeInstanceOf(Date);
    expect(is.OR[0]).toEqual({ revokedAt: null });
    expect(envios()[0].map((m) => m.to)).toEqual([TOKEN, TOKEN_2]);
    expect(envios()[0][0]).toMatchObject({ title: 'Consulta #12 de Tienda Uno', body: 'No puedo cobrar', channelId: 'soporte', data: { ir: '/superadmin?seccion=soporte' } });
  });

  it('lo de cobros va solo a los socios; un negocio nuevo, a todo el equipo; y la prueba no se apaga', async () => {
    const { svc, prisma } = armar();
    const pide = async (evento: EventoDelEquipo) => {
      await svc.avisar({ evento, titulo: 'x', cuerpo: 'y' });
      return prisma.platformAdmin.findMany.mock.calls.at(-1)?.[0].where;
    };
    expect((await pide('cobro_para_revisar')).role).toEqual({ in: ['SUPERADMIN'] });
    expect((await pide('negocio_nuevo')).role).toEqual({ in: ['SUPERADMIN', 'OPERATOR', 'MARKETING'] });
    expect(await pide('prueba')).not.toHaveProperty('avisosApagados');
  });

  it('una charla de WhatsApp no se le manda a marketing; la misma por Instagram, sí', async () => {
    const { svc, prisma } = armar();
    const pide = async (canal: string) => {
      await svc.avisar({ evento: 'consulta_humana', titulo: 'Juana pide hablar con una persona', cuerpo: 'y', en: { canal, charla: NEGOCIO } });
      return prisma.platformAdmin.findMany.mock.calls.at(-1)?.[0].where.role;
    };
    expect(await pide('whatsapp')).toEqual({ in: ['SUPERADMIN', 'OPERATOR'] });
    expect(await pide('instagram')).toEqual({ in: ['SUPERADMIN', 'OPERATOR', 'MARKETING'] });
  });

  it('lo que hizo alguien del equipo no le llega a esa persona', async () => {
    const { svc, prisma } = armar();
    await svc.avisar({ evento: 'negocio_nuevo', titulo: 'x', cuerpo: 'y', salvo: 'a-9' });
    expect(prisma.platformAdmin.findMany.mock.calls[0][0].where).toMatchObject({ isActive: true, id: { not: 'a-9' } });
    await svc.avisar({ evento: 'negocio_nuevo', titulo: 'x', cuerpo: 'y' });
    expect(prisma.platformAdmin.findMany.mock.calls[1][0].where).not.toHaveProperty('id');
  });

  it('guarda el ticket de cada envío para mirar su recibo después', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar(aviso);
    expect(prisma.dispositivoEquipo.update).toHaveBeenCalledWith({ where: { id: 'd-1' }, data: { ticketId: 'tk-0', ticketEn: expect.any(Date) } });
  });

  it('si Expo dice que la app ya no está en ese teléfono, lo borra', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()], tickets: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }] });
    await svc.avisar(aviso);
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['d-1'] } } });
  });

  it('mira el recibo del envío anterior cuando ya pasaron 15 minutos, y borra el teléfono que ya no está', async () => {
    const viejo = dispositivo({ ticketId: 'tk-viejo', ticketEn: new Date(Date.now() - 20 * MINUTO) });
    const { svc, prisma, expo } = armar({ dispositivos: [viejo], recibos: { 'tk-viejo': { status: 'error', details: { error: 'DeviceNotRegistered' } } } });
    await svc.avisar(aviso);
    expect(expo.recibos).toHaveBeenCalledWith(['tk-viejo']);
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['d-1'] } } });
  });

  it('un recibo de hace menos de 15 minutos todavía no se mira', async () => {
    const reciente = dispositivo({ ticketId: 'tk-1', ticketEn: new Date(Date.now() - 2 * MINUTO) });
    const { svc, expo } = armar({ dispositivos: [reciente] });
    await svc.avisar(aviso);
    expect(expo.recibos).not.toHaveBeenCalled();
  });

  it('la misma novedad abre la ficha a quien puede verla y la sección a quien no', async () => {
    const { svc, envios } = armar({ personas: [persona(), persona({ id: 'a-2', role: 'MARKETING', dispositivos: [iphone({ id: 'd-2', token: TOKEN_2 })] })] });
    await svc.avisar({ evento: 'negocio_nuevo', titulo: 'Negocio nuevo: Tienda Uno', cuerpo: 'x', negocioId: 'b-1', asunto: 'alta:b-1' });
    const [mensajes] = envios();
    expect(mensajes.map((m) => m.data.ir)).toEqual(['/superadmin/negocios/b-1', '/superadmin?seccion=negocios']);
    // Lo del iPhone va solo al iPhone.
    expect(mensajes[0]).not.toHaveProperty('collapseId');
    expect(mensajes[1]).toMatchObject({ threadId: 'altas', collapseId: 'alta:b-1' });
  });

  it('a quien eligió no ver montos ni mensajes le llega tapado, y al resto no', async () => {
    const { svc, envios, historial } = armar({ personas: [persona({ avisosApagados: [{ tipo: 'detalle' }] }), persona({ id: 'a-2', dispositivos: [dispositivo({ id: 'd-2', token: TOKEN_2 })] })] });
    await svc.avisar({ evento: 'pago_recibido', titulo: 'Pago recibido: Tienda Uno', cuerpo: 'Plan mensual: $16.500.' });
    expect(envios()[0].map((m) => m.body)).toEqual(['Plan mensual: $•••.', 'Plan mensual: $16.500.']);
    // En el historial, detrás del bloqueo de la app, se lee entero.
    expect(historial.map((h) => h.cuerpo)).toEqual(['Plan mensual: $16.500.', 'Plan mensual: $16.500.']);
  });

  it('no toca la tabla de teléfonos de los negocios', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar(aviso);
    await svc.registrar(REFRESH, { token: TOKEN, plataforma: 'android' });
    for (const metodo of Object.values(prisma.dispositivoApp)) expect(metodo).not.toHaveBeenCalled();
  });
});

describe('NotificacionesEquipoService: un aviso que falla no rompe nada', () => {
  it('no tira ni con la base caída, ni con Expo caído, ni si no se puede guardar en el historial', async () => {
    const sinBase = armar({ dispositivos: [dispositivo()] });
    sinBase.prisma.platformAdmin.findMany.mockRejectedValue(new Error('sin base'));
    await expect(sinBase.svc.avisar(aviso)).resolves.toBeUndefined();

    const sinExpo = armar({ dispositivos: [dispositivo()] });
    sinExpo.expo.enviar.mockRejectedValue(new Error('ECONNRESET'));
    await expect(sinExpo.svc.avisar(aviso)).resolves.toBeUndefined();
    expect(sinExpo.historial).toHaveLength(1);

    const sinHistorial = armar({ dispositivos: [dispositivo()] });
    sinHistorial.prisma.avisoEquipoRecibido.createMany.mockRejectedValue(new Error('sin la tabla'));
    await expect(sinHistorial.svc.avisar(aviso)).resolves.toBeUndefined();
    expect(sinHistorial.expo.enviar).toHaveBeenCalledTimes(1);
  });

  it('si no se puede armar el texto (falta un dato, falla una lectura), tampoco: eso corre adentro', async () => {
    const { svc, expo } = armar({ dispositivos: [dispositivo()] });
    await expect(svc.avisar(() => { throw new TypeError('no hay nombre'); })).resolves.toBeUndefined();
    await expect(svc.avisar(() => Promise.reject(new Error('sin base')))).resolves.toBeUndefined();
    await expect(svc.avisar(() => null)).resolves.toBeUndefined();
    expect(expo.enviar).not.toHaveBeenCalled();
    await svc.avisar(async () => aviso);
    expect(expo.enviar).toHaveBeenCalledTimes(1);
  });

  it('si Expo no contesta, quien disparó el aviso espera cinco segundos como mucho', async () => {
    // A mano: con Node 26, los relojes falsos y el spyOn de jest dejan el archivo sin setTimeout al restaurarlo.
    const deVerdad = global.setTimeout;
    const reloj = jest.fn((listo: () => void, _ms: number) => { listo(); return 0; });
    global.setTimeout = reloj as never;
    try {
      const { svc, expo } = armar({ dispositivos: [dispositivo()] });
      expo.enviar.mockReturnValue(new Promise(() => undefined));
      await expect(svc.avisar(aviso)).resolves.toBeUndefined();
      expect(reloj).toHaveBeenCalledWith(expect.any(Function), 5_000);
    } finally {
      global.setTimeout = deVerdad;
    }
  });
});

describe('NotificacionesEquipoService: nada se avisa de más', () => {
  const rechazo: AvisoAlEquipo = { evento: 'pago_rechazado', titulo: 'Pago rechazado: Tienda Uno', cuerpo: 'x', asunto: 'pago:b-1', esperaMs: HORA };
  const CLAVE = 'pago_rechazado:pago:b-1';

  it('el mismo asunto no vuelve a salir hasta que pasa la espera', async () => {
    const { svc, expo, enviados } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar(rechazo);
    await svc.avisar(rechazo);
    expect(expo.enviar).toHaveBeenCalledTimes(1);
    // Otro negocio es otro asunto, y otro suceso del mismo negocio también cuenta aparte.
    await svc.avisar({ ...rechazo, asunto: 'pago:b-2' });
    await svc.avisar({ ...rechazo, evento: 'negocio_suspendido' });
    expect(expo.enviar).toHaveBeenCalledTimes(3);
    // Pasó la hora: sale, y vuelve a contar desde ahí.
    enviados.set(CLAVE, { enviadoEn: new Date(Date.now() - 61 * MINUTO), veces: 1 });
    await svc.avisar(rechazo);
    await svc.avisar(rechazo);
    expect(expo.enviar).toHaveBeenCalledTimes(4);
  });

  it('dos pedidos a la vez (el webhook y la vuelta del navegador) mandan uno solo', async () => {
    const { svc, expo, historial } = armar({ dispositivos: [dispositivo()] });
    await Promise.all([svc.avisar(rechazo), svc.avisar(rechazo), svc.avisar(rechazo)]);
    expect(expo.enviar).toHaveBeenCalledTimes(1);
    expect(historial).toHaveLength(1);
  });

  it('sin espera no lleva la cuenta: cada consulta de soporte es una novedad', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar({ ...aviso, asunto: 'soporte:12' });
    await svc.avisar({ ...aviso, asunto: 'soporte:12' });
    expect(expo.enviar).toHaveBeenCalledTimes(2);
    expect(prisma.avisoEquipoEnviado.createMany).not.toHaveBeenCalled();
  });

  it('si no puede ver si ya salió, sale igual: uno repetido molesta, uno perdido es peor', async () => {
    const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
    prisma.avisoEquipoEnviado.createMany.mockRejectedValue(new Error('sin la tabla'));
    await svc.avisar(rechazo);
    expect(expo.enviar).toHaveBeenCalledTimes(1);
  });

  it('si Expo no lo tomó para nadie no cuenta como avisado: el próximo sale', async () => {
    const { svc, expo, enviados } = armar({ dispositivos: [dispositivo()] });
    expo.enviar.mockResolvedValueOnce([null as never]);
    await svc.avisar(rechazo);
    expect(enviados.size).toBe(0);
    await svc.avisar(rechazo);
    expect(expo.enviar).toHaveBeenCalledTimes(2);
    expect(enviados.has(CLAVE)).toBe(true);
  });

  it('si le llegó a uno aunque a otro no, ya está avisado', async () => {
    const { svc, expo } = armar({ dispositivos: [dispositivo(), dispositivo({ id: 'd-2', token: TOKEN_2 })], tickets: [null, { status: 'ok', id: 'tk-2' }] });
    await svc.avisar(rechazo);
    await svc.avisar(rechazo);
    expect(expo.enviar).toHaveBeenCalledTimes(1);
  });

  describe('una sola vez (unaVez)', () => {
    const pago: AvisoAlEquipo = { evento: 'pago_recibido', titulo: 'Pago recibido: Tienda Uno', cuerpo: 'x', asunto: 'pago:b-1', unaVez: 'pago:123' };

    it('la misma clave no vuelve a salir, haya pasado lo que haya pasado; otra sí', async () => {
      const { svc, expo, enviados } = armar({ dispositivos: [dispositivo()] });
      await Promise.all([svc.avisar(pago), svc.avisar(pago)]);
      enviados.set('pago:123', { enviadoEn: new Date(Date.now() - 30 * 24 * HORA), veces: 1 });
      await svc.avisar(pago);
      expect(expo.enviar).toHaveBeenCalledTimes(1);
      await svc.avisar({ ...pago, unaVez: 'pago:124' });
      expect(expo.enviar).toHaveBeenCalledTimes(2);
    });

    it('si no se puede ver si ya salió no sale: quien lo revisa cada tanto vuelve a intentar', async () => {
      const { svc, prisma, expo } = armar({ dispositivos: [dispositivo()] });
      prisma.avisoEquipoEnviado.createMany.mockRejectedValueOnce(new Error('sin base'));
      await svc.avisar(pago);
      expect(expo.enviar).not.toHaveBeenCalled();
      await svc.avisar(pago);
      expect(expo.enviar).toHaveBeenCalledTimes(1);
    });

    it('si Expo falla, el próximo intento sale y en el historial queda uno solo', async () => {
      const { svc, expo, historial } = armar({ dispositivos: [dispositivo()] });
      expo.enviar.mockResolvedValueOnce([null as never]);
      await svc.avisar(pago);
      await svc.avisar(pago);
      expect(expo.enviar).toHaveBeenCalledTimes(2);
      expect(historial).toHaveLength(1);
    });
  });

  describe('los repetidos se juntan (agrupa)', () => {
    const mensaje = (texto: string): AvisoAlEquipo => ({ evento: 'volvio_a_escribir', titulo: 'Carla volvió a escribir', cuerpo: citar(texto), asunto: 'wa:c-1', esperaMs: HORA, agrupa: 'mensajes nuevos' });

    it('en el iPhone suena el primero y los que siguen lo actualizan sin sonar', async () => {
      const { svc, envios, historial } = armar({ dispositivos: [iphone()] });
      await svc.avisar(mensaje('Hola'));
      await svc.avisar(mensaje('¿Pudieron verlo?'));
      await svc.avisar(mensaje('¿Hay alguien?'));
      const todos = envios().map(([m]) => m);
      expect(todos.map((m) => m.body)).toEqual(['«Hola»', '2 mensajes nuevos. «¿Pudieron verlo?»', '3 mensajes nuevos. «¿Hay alguien?»']);
      for (const callado of todos.slice(1)) {
        expect(callado).not.toHaveProperty('sound');
        expect(callado).toMatchObject({ interruptionLevel: 'passive', collapseId: 'wa:c-1' });
      }
      // En el historial es una sola novedad, al día.
      expect(historial).toHaveLength(1);
      expect(historial[0].cuerpo).toBe('3 mensajes nuevos. «¿Hay alguien?»');
    });

    it('a un Android no le llega uno por mensaje: no se puede actualizar el que ya está', async () => {
      const { svc, expo } = armar({ dispositivos: [dispositivo()] });
      await svc.avisar(mensaje('Hola'));
      await svc.avisar(mensaje('¿Hay alguien?'));
      expect(expo.enviar).toHaveBeenCalledTimes(1);
    });

    it('si alguien manda treinta seguidos, pasados los diez se actualiza de diez en diez', async () => {
      const { svc, envios } = armar({ dispositivos: [iphone()] });
      for (let i = 1; i <= 30; i++) await svc.avisar(mensaje(`mensaje ${i}`));
      expect(envios()).toHaveLength(12); // el primero, del 2 al 10, el 20 y el 30
      expect(envios().at(-1)?.[0].body).toBe('30 mensajes nuevos. «mensaje 30»');
    });

    it('pasada la espera vuelve a sonar y empieza a contar de nuevo', async () => {
      const { svc, envios, enviados } = armar({ dispositivos: [iphone()] });
      await svc.avisar(mensaje('uno'));
      await svc.avisar(mensaje('dos'));
      enviados.set('volvio_a_escribir:wa:c-1', { enviadoEn: new Date(Date.now() - 2 * HORA), veces: 2 });
      await svc.avisar(mensaje('tres'));
      await svc.avisar(mensaje('cuatro'));
      expect(envios().map(([m]) => m.body)).toEqual(['«uno»', '2 mensajes nuevos. «dos»', '«tres»', '2 mensajes nuevos. «cuatro»']);
    });
  });

  it('nada en catarata: pasados doce de un tipo en una hora, uno avisa que hay más y el resto queda en el historial', async () => {
    const { svc, envios, historial } = armar({ dispositivos: [iphone()] });
    for (let i = 1; i <= 20; i++) await svc.avisar({ evento: 'whatsapp_mensaje', titulo: `Mensaje nuevo de ${i}`, cuerpo: 'x', asunto: `wa:${i}` });
    expect(envios()).toHaveLength(TOPE_POR_HORA + 1);
    expect(envios().at(-1)?.[0]).toMatchObject({ title: 'Más avisos: Mensajes de WhatsApp', body: expect.stringContaining('quedan en Notificaciones') });
    expect(historial).toHaveLength(20);
    // Es por tipo: un pago, en esa misma hora, suena igual.
    await svc.avisar({ evento: 'pago_recibido', titulo: 'Pago recibido: Tienda Uno', cuerpo: 'x' });
    expect(envios().at(-1)?.[0].title).toBe('Pago recibido: Tienda Uno');
  });

  it('los intentos que Expo rechaza no gastan ese tope: si falla un rato largo, el resumen queda pendiente y sale cuando vuelve', async () => {
    const { svc, expo, envios, enviados, historial } = armar({ dispositivos: [iphone()] });
    const resumen: AvisoAlEquipo = { evento: 'resumen_pendientes', titulo: 'Pendientes de hoy: 3', cuerpo: 'x', asunto: 'resumen-pendientes', unaVez: 'resumen-pendientes:2026-12-28' };
    const andando = expo.enviar.getMockImplementation() as (m: unknown[]) => Promise<never>;
    // Pasó el 28/12/2026: sin la clave de Apple, un intento cada 5 minutos. Al trece quedaba como mandado sin haber salido.
    expo.enviar.mockImplementation(async (mensajes) => mensajes.map(() => ({ status: 'error', details: { error: 'InvalidCredentials' } })) as never);
    for (let i = 0; i < TOPE_POR_HORA * 2; i++) {
      await svc.avisar(resumen);
      expect(enviados.has('resumen-pendientes:2026-12-28')).toBe(false);
    }
    expo.enviar.mockImplementation(andando);
    await svc.avisar(resumen);
    expect(envios().at(-1)?.[0].title).toBe('Pendientes de hoy: 3');
    expect(enviados.has('resumen-pendientes:2026-12-28')).toBe(true);
    expect(historial).toHaveLength(1);
  });
});

describe('NotificacionesEquipoService: el historial', () => {
  it('queda en el de cada persona aunque no tenga un teléfono registrado', async () => {
    const { svc, expo, historial } = armar({ personas: [persona({ dispositivos: [] }), persona({ id: 'a-2', role: 'OPERATOR', dispositivos: [] })] });
    await svc.avisar({ ...aviso, negocioId: 'b-1', asunto: 'soporte:12' });
    expect(expo.enviar).not.toHaveBeenCalled();
    expect(historial).toEqual(['a-1', 'a-2'].map((platformAdminId) => ({
      platformAdminId, evento: 'soporte_consulta', titulo: 'Consulta #12 de Tienda Uno', cuerpo: 'No puedo cobrar', ir: '/superadmin/negocios/b-1', asunto: 'soporte:12', enviadoEn: expect.any(Date),
    })));
  });

  it('no guarda correos ni teléfonos', async () => {
    const { svc, historial } = armar();
    await svc.avisar({ ...aviso, cuerpo: citar('escribime a juana@ejemplo.com o al 3764555123') });
    expect(historial[0].cuerpo).toBe('«escribime a ••• o al •••»');
  });

  it('muestra los últimos de esa persona, con su tipo; uno de un aviso que ya no existe no lo rompe', async () => {
    const { svc, prisma } = armar();
    const enviadoEn = new Date();
    prisma.avisoEquipoRecibido.findMany.mockResolvedValue([
      { id: 'r-1', evento: 'pago_recibido', titulo: 't', cuerpo: 'c', ir: '/superadmin', enviadoEn },
      { id: 'r-2', evento: 'uno_viejo', titulo: 't', cuerpo: 'c', ir: '/superadmin', enviadoEn },
    ]);
    const lista = await svc.recibidos('a-7', 'SUPERADMIN');
    expect(prisma.avisoEquipoRecibido.findMany.mock.calls[0][0]).toMatchObject({ where: { platformAdminId: 'a-7' }, orderBy: { enviadoEn: 'desc' }, take: 100 });
    expect(lista.map((r) => r.tipo)).toEqual(['pagos', null]);
  });

  it('a marketing no le muestra lo que le había llegado del WhatsApp de Órbita', async () => {
    const { svc, prisma } = armar();
    const enviadoEn = new Date();
    const fila = (id: string, evento: string, ir: string) => ({ id, evento, titulo: 't', cuerpo: 'c', ir, enviadoEn });
    prisma.avisoEquipoRecibido.findMany.mockResolvedValue([
      fila('r-1', 'consulta_humana', `/superadmin?seccion=marketing&canal=whatsapp&charla=${NEGOCIO}`),
      fila('r-2', 'consulta_humana', `/superadmin?seccion=marketing&canal=instagram&charla=${NEGOCIO}`),
      fila('r-3', 'whatsapp_mensaje', `/superadmin?seccion=marketing&canal=whatsapp&charla=${NEGOCIO}`),
      fila('r-4', 'interesado', `/superadmin?seccion=marketing&canal=whatsapp&charla=${NEGOCIO}`),
      fila('r-5', 'negocio_nuevo', '/superadmin?seccion=negocios'),
    ]);
    expect((await svc.recibidos('a-7', 'MARKETING')).map((r) => r.id)).toEqual(['r-2', 'r-5']);
    expect((await svc.recibidos('a-7', 'SUPERADMIN')).map((r) => r.id)).toEqual(['r-1', 'r-2', 'r-3', 'r-4', 'r-5']);
  });
});

describe('NotificacionesEquipoService: limpieza', () => {
  it('borra los teléfonos sin sesión y los de quien se desactivó, lo del historial de más de 30 días y las marcas de más de 90', async () => {
    const enviados = new Map<string, Marca>([
      ['vieja', { enviadoEn: new Date(Date.now() - VIDA_DEL_REGISTRO_MS - MINUTO), veces: 1 }],
      ['reciente', { enviadoEn: new Date(Date.now() - VIDA_DEL_REGISTRO_MS + MINUTO), veces: 1 }],
    ]);
    const { svc, prisma, historial } = armar({ dispositivos: [dispositivo()], enviados });
    historial.push({ platformAdminId: 'a-1', evento: 'prueba', titulo: 'viejo', cuerpo: '', ir: '', asunto: null, enviadoEn: new Date(Date.now() - 31 * 24 * HORA) });
    await svc.avisar(aviso);
    const limpieza = prisma.dispositivoEquipo.deleteMany.mock.calls.at(-1)?.[0].where.OR;
    expect(limpieza).toEqual(expect.arrayContaining([{ refreshTokenId: null }, { admin: { is: { isActive: false } } }]));
    expect([...enviados.keys()]).toEqual(['reciente']);
    expect(historial.map((h) => h.titulo)).toEqual([aviso.titulo]);
  });

  it('una vez por hora, no en cada aviso', async () => {
    const { svc, prisma } = armar({ dispositivos: [dispositivo()] });
    await svc.avisar(aviso);
    await svc.avisar(aviso);
    expect(prisma.dispositivoEquipo.deleteMany).toHaveBeenCalledTimes(1);
  });
});

describe('NotificacionesEquipoService: qué recibe cada persona', () => {
  it('muestra los de su rol, con lo que tiene apagado, y si ve los montos y los mensajes', async () => {
    // «whatsapp» lo había apagado cuando todavía era de su rol: ya no se le ofrece, y no molesta.
    const { svc, prisma } = armar({ apagados: ['personas', 'whatsapp', 'detalle', 'uno-que-ya-no-existe'] });
    const mios = await svc.misAvisos('a-1', 'MARKETING');
    expect(prisma.avisoEquipoApagado.findMany).toHaveBeenCalledWith({ where: { platformAdminId: 'a-1' }, select: { tipo: true } });
    expect(mios.tipos.map((a) => [a.tipo, a.recibe])).toEqual([['personas', false], ['altas', true]]);
    expect(mios.tipos[1]).toEqual({ tipo: 'altas', ...TIPOS_DE_AVISO.altas, recibe: true });
    expect(mios.detalle).toBe(false);
    // Quien nunca tocó nada recibe todo, entero.
    expect(await armar().svc.misAvisos('a-1', 'SUPERADMIN')).toMatchObject({ detalle: true });
  });

  it('apagar guarda solo ese tipo de esa persona, aunque lo toque dos veces; prender lo borra', async () => {
    const { svc, prisma } = armar();
    for (const tipo of ['pagos', 'detalle'] as const) {
      expect(await svc.elegirAviso('a-1', 'SUPERADMIN', tipo, false)).toEqual({ tipo, recibe: false });
      expect(prisma.avisoEquipoApagado.createMany).toHaveBeenLastCalledWith({ data: [{ platformAdminId: 'a-1', tipo }], skipDuplicates: true });
      expect(await svc.elegirAviso('a-1', 'SUPERADMIN', tipo, true)).toEqual({ tipo, recibe: true });
      expect(prisma.avisoEquipoApagado.deleteMany).toHaveBeenLastCalledWith({ where: { platformAdminId: 'a-1', tipo } });
    }
  });

  it('uno que no es de su rol no se toca; ocultar los montos lo puede hacer cualquiera', async () => {
    const { svc, prisma } = armar();
    await expect(svc.elegirAviso('a-1', 'MARKETING', 'pagos', false)).rejects.toThrow('no le corresponde');
    expect(prisma.avisoEquipoApagado.createMany).not.toHaveBeenCalled();
    await expect(svc.elegirAviso('a-1', 'MARKETING', 'detalle', false)).resolves.toEqual({ tipo: 'detalle', recibe: false });
  });
});

describe('los endpoints de «Notificaciones» (platform/me/avisos)', () => {
  it('cada persona ve y cambia solo lo suyo: sale de su sesión, no del pedido', async () => {
    const servicio = { misAvisos: jest.fn().mockResolvedValue({}), elegirAviso: jest.fn().mockResolvedValue({}), recibidos: jest.fn().mockResolvedValue([]) };
    const controlador = new AvisosDelEquipoController(servicio as never);
    const req = { user: { type: 'platform_admin', adminId: 'a-7', adminRole: 'OPERATOR' } } as never;
    await controlador.mios(req);
    expect(servicio.misAvisos).toHaveBeenCalledWith('a-7', 'OPERATOR');
    await controlador.recibidos(req);
    expect(servicio.recibidos).toHaveBeenCalledWith('a-7', 'OPERATOR');
    await controlador.elegir(req, { tipo: 'soporte', recibe: false });
    expect(servicio.elegirAviso).toHaveBeenCalledWith('a-7', 'OPERATOR', 'soporte', false);
  });

  it('entra todo el equipo, y no la cuenta de demostración ni la de un negocio', () => {
    const guarda = new PlatformAdminGuard(new Reflector());
    const metodos = ['mios', 'recibidos', 'elegir'] as const;
    const pasa = (user: unknown, metodo: (typeof metodos)[number]) =>
      guarda.canActivate({
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
        getHandler: () => AvisosDelEquipoController.prototype[metodo],
        getClass: () => AvisosDelEquipoController,
      } as never);
    for (const metodo of metodos) {
      for (const adminRole of ['SUPERADMIN', 'OPERATOR', 'MARKETING']) expect(pasa({ type: 'platform_admin', adminRole }, metodo)).toBe(true);
      expect(() => pasa({ type: 'platform_admin', adminRole: 'REVISOR' }, metodo)).toThrow('demostración');
      expect(() => pasa({ type: 'member', businessId: 'b-1' }, metodo)).toThrow('exclusivo');
    }
  });

  it.each([
    [{ tipo: 'altas', recibe: false }, 0],
    [{ tipo: 'detalle', recibe: false }, 0],
    [{ tipo: 'cualquiera', recibe: false }, 1],
    [{ tipo: 'altas', recibe: 'no' }, 1],
    [{}, 2],
  ])('valida lo que llega: %j', async (cuerpo, errores) => {
    expect(await validate(plainToInstance(ElegirAvisoDto, cuerpo as { tipo: TipoDeAviso; recibe: boolean }))).toHaveLength(errores);
  });
});

describe('los endpoints de la app (app/dispositivos)', () => {
  it('registran y prueban con el servicio del equipo, no con el de los negocios', async () => {
    const servicio = { registrar: jest.fn().mockResolvedValue({ ok: true }), probar: jest.fn().mockResolvedValue({ enviado: true }) };
    const controlador = new NotificacionesAppController(servicio as never);
    await controlador.registrar({ refreshToken: REFRESH, token: TOKEN, plataforma: 'android', version: '1.0.0' });
    expect(servicio.registrar).toHaveBeenCalledWith(REFRESH, { token: TOKEN, plataforma: 'android', version: '1.0.0' });
    await controlador.probar({ refreshToken: REFRESH, token: TOKEN });
    expect(servicio.probar).toHaveBeenCalledWith(REFRESH, TOKEN);
  });
});
