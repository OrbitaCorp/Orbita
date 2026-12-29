import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PlatformAdminGuard } from '../common/guards/platform-admin.guard';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';
import { FILTRO_CARTERA, SELECT_CARTERA, aFilaDeCartera, armadoDe, pagoDe, type NegocioDeCartera } from './cartera';

// El «CRM» (la cartera): lo que ve de los negocios el rol MARKETING y, con ese rol, todo el equipo. Estas pruebas cuidan
// las dos mitades del corte: qué endpoints le abre el guard y qué datos salen de la lectura (nada de plata), y que lo
// que se cuenta de cada negocio (si paga, si renovó, cómo viene armando) sea lo que dice.

const guard = new PlatformAdminGuard(new Reflector());
const contexto = (rol: string, handler: keyof PlatformController) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user: { type: 'platform_admin', adminId: 'a1', adminRole: rol } }) }),
    getHandler: () => PlatformController.prototype[handler],
    getClass: () => PlatformController,
  }) as unknown as ExecutionContext;

const DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date('2026-12-29T15:00:00.000Z');
const hace = (dias: number) => new Date(AHORA.getTime() - dias * DIA);

type Suscripcion = NonNullable<NegocioDeCartera['subscription']>;
const suscripcion = (extra: Partial<Suscripcion> = {}): Suscripcion => ({
  status: 'ACTIVE',
  origin: 'PAID',
  plan: 'mensualAvanzado',
  turnosPlan: null,
  turnosAvanzado: false,
  esPrueba: false,
  currentPeriodEnd: new Date('2027-01-20T03:00:00.000Z'),
  mpPreapprovalId: 'pre-1',
  _count: { payments: 3 },
  ...extra,
});

const negocio = (extra: Partial<NegocioDeCartera> = {}): NegocioDeCartera => ({
  id: 'b1',
  name: 'Rama Indumentaria',
  industry: 'Indumentaria',
  subrubros: ['indumentaria', 'calzado'],
  subdomain: 'rama',
  mode: 'FULL',
  isActive: true,
  isPaused: false,
  cancelledAt: null,
  createdAt: hace(120),
  operatesPhysical: true,
  operatesOnline: true,
  members: [
    { name: 'Lorena', email: 'lorena@rama.com', status: 'ACTIVE', lastAccessAt: hace(1), role: { name: 'owner' } },
    { name: 'Tomi', email: 'tomi@rama.com', status: 'ACTIVE', lastAccessAt: null, role: { name: 'empleado' } },
    { name: 'Invitada', email: 'invitada@rama.com', status: 'PENDING', lastAccessAt: null, role: { name: 'empleado' } },
  ],
  businessConfig: { email: 'hola@rama.com', whatsapp: '5493757000000', instagram: '@rama', tiktok: null, facebook: '  ' },
  customDomains: [{ domain: 'rama.com.ar' }],
  reservasConfig: [],
  subscription: suscripcion(),
  _count: { products: 37, orders: 12, reservasRecursos: 0, reservas: 0 },
  ...extra,
});

describe('CRM: la cartera (lo que ve de los negocios el rol MARKETING)', () => {
  describe('guard', () => {
    it.each(['MARKETING', 'SUPERADMIN', 'OPERATOR'])('%s entra a la cartera', (rol) => {
      expect(guard.canActivate(contexto(rol, 'cartera'))).toBe(true);
    });

    it.each([
      'listBusinesses',
      'getBusiness',
      'businessSeries',
      'businessProducts',
      'businessReviews',
      'listDomains',
      'listOwners',
      'listSubscriptions',
      'revenueSeries',
    ] as const)('a MARKETING le sigue cerrado %s', (handler) => {
      expect(PlatformController.prototype[handler]).toBeDefined();
      expect(() => guard.canActivate(contexto('MARKETING', handler))).toThrow(ForbiddenException);
    });
  });

  describe('lectura', () => {
    it('lee de la base lo que hace falta y nada de plata', () => {
      expect(Object.keys(SELECT_CARTERA).sort()).toEqual(
        [
          '_count', 'businessConfig', 'cancelledAt', 'createdAt', 'customDomains', 'id', 'industry', 'isActive', 'isPaused', 'members',
          'mode', 'name', 'operatesOnline', 'operatesPhysical', 'reservasConfig', 'subdomain', 'subrubros', 'subscription',
        ].sort(),
      );
      // De la suscripción: qué plan, de dónde sale y cómo está. Ni el monto ni el precio congelado.
      expect(Object.keys(SELECT_CARTERA.subscription.select).sort()).toEqual(
        ['_count', 'currentPeriodEnd', 'esPrueba', 'mpPreapprovalId', 'origin', 'plan', 'status', 'turnosAvanzado', 'turnosPlan'].sort(),
      );
      expect(SELECT_CARTERA.subscription.select).not.toHaveProperty('amount');
      expect(SELECT_CARTERA.subscription.select).not.toHaveProperty('frozenAmount');
      expect(SELECT_CARTERA.subscription.select).not.toHaveProperty('payments');
      // De los cobros, cuántos se aprobaron: es lo que dice si renovó.
      expect(SELECT_CARTERA.subscription.select._count).toEqual({ select: { payments: { where: { status: 'APPROVED' } } } });
      // Cuánto tiene cargado y si ya vendió o tuvo reservas: cuentas, nunca importes ni clientes.
      expect(Object.keys(SELECT_CARTERA._count.select).sort()).toEqual(['orders', 'products', 'reservas', 'reservasRecursos']);
      expect(SELECT_CARTERA._count.select).not.toHaveProperty('customers');
      expect(Object.keys(SELECT_CARTERA.businessConfig.select).sort()).toEqual(['email', 'facebook', 'instagram', 'tiktok', 'whatsapp']);
      expect(Object.keys(SELECT_CARTERA.members.select).sort()).toEqual(['email', 'lastAccessAt', 'name', 'role', 'status']);
      expect(SELECT_CARTERA.members.where).toEqual({ readOnly: false });
      expect(SELECT_CARTERA.customDomains.where).toEqual({ status: 'ACTIVE' });
    });

    it('solo los negocios reales: ni los de prueba, ni la demo, ni los borrados', () => {
      expect(FILTRO_CARTERA).toEqual({ isTest: false, isDemo: false, deletedAt: null });
    });

    it('el servicio usa ese select (sin include) y ese filtro, y devuelve todos, del más nuevo al más viejo', async () => {
      const findMany = jest.fn().mockResolvedValue([negocio(), negocio({ id: 'b2', name: 'Otra' })]);
      const groupBy = jest.fn().mockResolvedValue([{ businessId: 'b2', _max: { createdAt: hace(3) } }, { businessId: 'borrado', _max: { createdAt: hace(1) } }]);
      const service = new PlatformService({ business: { findMany }, platformOutboundMail: { groupBy } } as never, {} as never, {} as never, {} as never);

      const r = await service.cartera();

      const args = findMany.mock.calls[0][0];
      expect(args.select).toBe(SELECT_CARTERA);
      expect(args.include).toBeUndefined();
      expect(args.where).toBe(FILTRO_CARTERA);
      expect(args.orderBy).toEqual({ createdAt: 'desc' });
      expect(args.take).toBeUndefined();
      expect(r.total).toBe(2);
      expect(r.data.map((f) => f.id)).toEqual(['b1', 'b2']);
      // La última vez que se le escribió a cada uno: los correos que no salieron no cuentan.
      expect(groupBy.mock.calls[0][0]).toEqual({ by: ['businessId'], where: { businessId: { not: null }, status: { not: 'FAILED' } }, _max: { createdAt: true } });
      expect(r.data.map((f) => f.ultimoCorreo)).toEqual([null, hace(3).toISOString()]);
    });
  });

  describe('aFilaDeCartera', () => {
    it('arma la fila entera de una tienda que paga', () => {
      expect(aFilaDeCartera(negocio(), AHORA)).toEqual({
        id: 'b1',
        name: 'Rama Indumentaria',
        industry: 'Indumentaria',
        subrubros: ['indumentaria', 'calzado'],
        modulo: 'TIENDA',
        createdAt: hace(120).toISOString(),
        mode: 'FULL',
        localFisico: true,
        cargado: 37,
        equipo: 2,
        plan: { clave: 'mensualAvanzado', turnos: null, turnosAvanzado: false },
        pago: { tipo: 'paga', estado: 'al_dia', pagos: 3, vinoDePrueba: false, hasta: '2027-01-20T03:00:00.000Z', renuevaSolo: true },
        armado: 'vendiendo',
        pausada: false,
        ultimoAcceso: hace(1).toISOString(),
        ultimoCorreo: null,
        owner: { name: 'Lorena', email: 'lorena@rama.com' },
        contact: { email: 'hola@rama.com', whatsapp: '5493757000000', instagram: '@rama', tiktok: null, facebook: null },
        store: { subdomain: 'rama', customDomains: ['rama.com.ar'] },
      });
    });

    it('no deja pasar campos que no nombra, aunque vengan en la fila', () => {
      const conDeMas = {
        ...negocio(),
        subscription: { ...suscripcion(), amount: 98765, frozenAmount: 43210 },
        _count: { products: 37, orders: 12, reservasRecursos: 0, reservas: 0, customers: 80 },
        salesAllTime: 777111,
      } as unknown as NegocioDeCartera;
      const r = aFilaDeCartera(conDeMas, AHORA) as unknown as Record<string, unknown>;
      expect(Object.keys(r).sort()).toEqual(
        ['armado', 'cargado', 'contact', 'createdAt', 'equipo', 'id', 'industry', 'localFisico', 'mode', 'modulo', 'name', 'owner', 'pago', 'pausada', 'plan', 'store', 'subrubros', 'ultimoAcceso', 'ultimoCorreo'].sort(),
      );
      expect(Object.keys(r.pago as object).sort()).toEqual(['estado', 'hasta', 'pagos', 'renuevaSolo', 'tipo', 'vinoDePrueba']);
      expect(Object.keys(r.plan as object).sort()).toEqual(['clave', 'turnos', 'turnosAvanzado']);
      // Ni un importe en toda la fila: lo que se cobra y lo que se vende no viaja.
      expect(JSON.stringify(r)).not.toMatch(/98765|43210|777111|amount|customers|orders/);
    });

    it('sin dueño/a, sin configuración y sin suscripción quedan en null', () => {
      const r = aFilaDeCartera(negocio({ members: [], businessConfig: null, customDomains: [], subscription: null }), AHORA);
      expect(r.owner).toBeNull();
      expect(r.ultimoAcceso).toBeNull();
      expect(r.contact).toEqual({ email: null, whatsapp: null, instagram: null, tiktok: null, facebook: null });
      expect(r.store).toEqual({ subdomain: 'rama', customDomains: [] });
      expect(r.plan).toBeNull();
      expect(r.pago).toBeNull();
      // Alguien lo creó: nunca es un equipo de cero.
      expect(r.equipo).toBe(1);
    });

    it('el equipo son las personas que entran al panel: una invitación sin aceptar no cuenta', () => {
      const sola = negocio({ members: [{ name: 'Lorena', email: 'l@r.com', status: 'ACTIVE', lastAccessAt: null, role: { name: 'owner' } }] });
      expect(aFilaDeCartera(sola, AHORA).equipo).toBe(1);
      expect(aFilaDeCartera(negocio(), AHORA).equipo).toBe(2);
      // La dueña es quien tiene ese rol, aunque no sea la primera de la lista.
      const admin = { name: 'Ana', email: 'ana@r.com', status: 'ACTIVE' as const, lastAccessAt: hace(3), role: { name: 'admin' } };
      const r = aFilaDeCartera(negocio({ members: [admin, ...negocio().members] }), AHORA);
      expect(r.owner).toEqual({ name: 'Lorena', email: 'lorena@rama.com' });
      expect(r.ultimoAcceso).toBe(hace(1).toISOString());
      expect(r.equipo).toBe(3);
    });

    it('si tiene local: lo que dijo en el alta, y si no dijo nada no se inventa', () => {
      const con = (operatesPhysical: boolean, operatesOnline: boolean) => aFilaDeCartera(negocio({ operatesPhysical, operatesOnline }), AHORA).localFisico;
      expect(con(true, true)).toBe(true);
      expect(con(true, false)).toBe(true);
      expect(con(false, true)).toBe(false);
      expect(con(false, false)).toBeNull();
    });

    it('tienda online o vidriera, tal cual', () => {
      expect(aFilaDeCartera(negocio({ mode: 'SHOWCASE' }), AHORA).mode).toBe('SHOWCASE');
    });

    it('un negocio de Turnos: su plan es el tamaño que eligió, y lo cargado es su agenda, no productos', () => {
      const r = aFilaDeCartera(
        negocio({
          reservasConfig: [{ modulo: 'TURNOS' }],
          subscription: suscripcion({ plan: 'mensual', turnosPlan: 'equipo', turnosAvanzado: true }),
          _count: { products: 0, orders: 0, reservasRecursos: 4, reservas: 60 },
        }),
        AHORA,
      );
      expect(r.modulo).toBe('TURNOS');
      expect(r.plan).toEqual({ clave: 'mensual', turnos: 'equipo', turnosAvanzado: true });
      expect(r.cargado).toBe(4);
      expect(r.armado).toBe('vendiendo');
    });
  });

  describe('pagoDe: si paga, si renovó y cómo está', () => {
    const de = (s: Partial<Suscripcion> | null, cancelledAt: Date | null = null) => pagoDe({ cancelledAt, subscription: s && suscripcion(s) });

    it('sin suscripción no hay nada que decir', () => {
      expect(de(null)).toBeNull();
    });

    it('la paga el negocio, es la prueba gratis o una cortesía del equipo', () => {
      expect(de({ origin: 'PAID' })?.tipo).toBe('paga');
      expect(de({ origin: 'COMP', esPrueba: true })?.tipo).toBe('prueba');
      expect(de({ origin: 'COMP', esPrueba: false })?.tipo).toBe('cortesia');
    });

    it('quien entró por la prueba gratis y pagó, paga; y queda dicho por dónde vino', () => {
      expect(de({ origin: 'PAID', esPrueba: true })).toMatchObject({ tipo: 'paga', vinoDePrueba: true });
      expect(de({ origin: 'PAID', esPrueba: false })?.vinoDePrueba).toBe(false);
      expect(de({ origin: 'COMP', esPrueba: true })?.vinoDePrueba).toBe(false);
    });

    it('al día, con el pago vencido, suspendida o de baja', () => {
      expect(de({ status: 'ACTIVE' })?.estado).toBe('al_dia');
      expect(de({ status: 'PAST_DUE' })?.estado).toBe('vencido');
      expect(de({ status: 'SUSPENDED' })?.estado).toBe('suspendida');
      expect(de({ status: 'CANCELLED' })?.estado).toBe('baja');
      // Pidió la baja y el período todavía corre: ya se sabe que no sigue.
      expect(de({ status: 'ACTIVE' }, hace(2))?.estado).toBe('baja');
    });

    it('cuenta los cobros aprobados (con dos, renovó) y si se renueva solo', () => {
      expect(de({ _count: { payments: 1 } })?.pagos).toBe(1);
      expect(de({ _count: { payments: 4 } })?.pagos).toBe(4);
      expect(de({ mpPreapprovalId: 'pre-1' })?.renuevaSolo).toBe(true);
      expect(de({ mpPreapprovalId: null })?.renuevaSolo).toBe(false);
      expect(de({})?.hasta).toBe('2027-01-20T03:00:00.000Z');
    });
  });

  describe('armadoDe: en qué quedó el armado', () => {
    const de = (extra: Partial<NegocioDeCartera>) => armadoDe(negocio(extra), AHORA);
    const cuenta = (products: number, orders: number) => ({ products, orders, reservasRecursos: 0, reservas: 0 });

    it('recién creada, sin productos, sin publicar, se enfrió, sin ventas o vendiendo', () => {
      expect(de({ createdAt: hace(1), _count: cuenta(0, 0) })).toBe('bienvenida');
      expect(de({ createdAt: hace(10), _count: cuenta(0, 0) })).toBe('sin_productos');
      expect(de({ isActive: false, _count: cuenta(5, 0) })).toBe('sin_publicar');
      expect(de({ members: [{ name: 'L', email: 'l@r.com', status: 'ACTIVE', lastAccessAt: hace(20), role: { name: 'owner' } }] })).toBe('se_enfrio');
      expect(de({ _count: cuenta(5, 0) })).toBe('sin_ventas');
      expect(de({ _count: cuenta(5, 2) })).toBe('vendiendo');
    });

    it('no mira el pago: un negocio suspendido, de baja o pausado sigue diciendo cómo quedó armado', () => {
      const armado = de({ _count: cuenta(0, 0) });
      expect(armado).toBe('sin_productos');
      expect(de({ _count: cuenta(0, 0), subscription: suscripcion({ status: 'SUSPENDED' }) })).toBe(armado);
      expect(de({ _count: cuenta(0, 0), subscription: suscripcion({ status: 'CANCELLED' }), cancelledAt: hace(3) })).toBe(armado);
      expect(de({ _count: cuenta(0, 0), isPaused: true })).toBe(armado);
      expect(de({ _count: cuenta(0, 0), subscription: null })).toBe(armado);
    });

    it('en Turnos, Alquileres y Gimnasio cuenta la agenda y las reservas, no productos ni pedidos', () => {
      const turnos = (reservasRecursos: number, reservas: number) => de({ reservasConfig: [{ modulo: 'TURNOS' }], _count: { products: 0, orders: 0, reservasRecursos, reservas } });
      expect(turnos(0, 0)).toBe('sin_productos');
      expect(turnos(3, 0)).toBe('sin_ventas');
      expect(turnos(3, 9)).toBe('vendiendo');
      // Y al revés: los productos de una tienda no arman un gimnasio.
      expect(de({ reservasConfig: [{ modulo: 'GIMNASIO' }], _count: { products: 20, orders: 5, reservasRecursos: 0, reservas: 0 } })).toBe('sin_productos');
    });

    it('siempre es una de las seis etapas del armado', () => {
      const etapas = new Set<string>();
      for (const isActive of [true, false]) {
        for (const dias of [1, 10]) {
          for (const acceso of [null, hace(1), hace(30)]) {
            for (const [products, orders] of [[0, 0], [3, 0], [3, 4]]) {
              etapas.add(de({ isActive, createdAt: hace(dias), _count: cuenta(products, orders), members: [{ name: 'L', email: 'l@r.com', status: 'ACTIVE', lastAccessAt: acceso, role: { name: 'owner' } }] }));
            }
          }
        }
      }
      expect([...etapas].sort()).toEqual(['bienvenida', 'se_enfrio', 'sin_productos', 'sin_publicar', 'sin_ventas', 'vendiendo']);
    });
  });
});
