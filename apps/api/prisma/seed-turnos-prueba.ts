// ─── Negocios de prueba de Turnos, en la base de DEV ────────────────────────
//
// Un negocio por cada rubro de Turnos (23), para ver cómo queda cada uno y
// probar los módulos contra la API de reservas: servicios y precios del rubro,
// agendas o cabinas, equipo con roles y formas de cobro distintas, clientes con
// historial, turnos entre cinco semanas atrás y dos adelante en todos los
// estados, señas, pagos al equipo, lista de espera y bloqueos.
//
// Qué trae cada negocio (plan, horario, equipo) está en seed-turnos-rubros.ts;
// los roles, en seed-turnos-equipo.ts. Los planes, para probar los límites:
//
//   Independiente               estilista, consulta, psico, fono
//   Independiente + Avanzado    maquillaje, nutricion, clases
//   Equipo                      unas (lleno: 5 agendas de 5), pestanas, depilacion, kinesio, podologia
//   Equipo + Avanzado           peluqueria, tatuajes, odonto, medicina-alternativa
//   Centro (trae el Avanzado)   estetica, spa, centro-medico, clinica, medicina-estetica
//   Prueba gratis de 25 días    electro   (vale Centro)
//   Cortesía sin vencimiento    barberia  (vale Centro)
//
// Los pagos están como si pagaran (origin PAID, sin suscripción de Mercado
// Pago): es lo que hace regir el plan, porque una cortesía siempre vale Centro.
//
// Direcciones: turnos-<rubro>, salvo la barbería, que es turnos-prueba. Cuentas,
// con la misma contraseña en todos los negocios:
//   dueno@turnos-prueba.invalid        el dueño, en los 23 (al entrar se elige cuál). Con TURNOS_PRUEBA_DUENO_EMAIL y
//                                      TURNOS_PRUEBA_DUENO_PASSWORD en el .env, el dueño es esa cuenta
//   profesional@turnos-prueba.invalid  alguien que atiende, donde el plan deja tener equipo
//   recepcion@turnos-prueba.invalid    la recepción, donde hay
//
// Se puede correr las veces que haga falta: los negocios y las cuentas se crean
// la primera vez y se reusan; las agendas, los servicios, los turnos y el equipo
// se borran y se vuelven a armar alrededor de hoy, así "hoy" siempre tiene
// turnos (si el negocio abre). Solo toca los negocios que creó: la dirección
// tiene que ser una de las de arriba, estar marcado de prueba (isTest) Y su dueño
// tiene que ser dueno@turnos-prueba.invalid o el del .env. Si una dirección es de
// otro negocio, no se toca ninguno. Los demás espacios de la cuenta del .env no se tocan.
//
// Solo corre contra la base de dev (lo chequea antes de tocar nada, sin
// imprimir la URL). La única excepción es el piloto: con TURNOS_PILOTO=1 corre
// SOLO contra producción y arma un único negocio, la barbería de
// barberia-piloto.orbita.site, para que el equipo la pruebe. Se corre con
// deploy/seed-piloto-turnos-prod.sh, que explica qué necesita. En el piloto:
//   - si el negocio ya existe no toca nada, salvo con --rehacer (borra lo que
//     se haya cargado y lo arma de nuevo);
//   - el dueño es TURNOS_PRUEBA_DUENO_EMAIL. Si ya tiene una cuenta de dueño,
//     entra con su contraseña de siempre; si no, nace con TURNOS_PILOTO_PASSWORD
//     o, sin ella, con una al azar que nadie conoce (se elige con «¿Olvidaste tu
//     contraseña?»);
//   - el equipo no tiene cuentas y los clientes no tienen email: no sale ningún
//     mail a una dirección inventada.
//
// Uso (desde apps/api, con el .env de dev):
//   pnpm seed:turnos-prueba                 todos los rubros
//   pnpm seed:turnos-prueba psico odonto    solo esos
//
// La contraseña sale de TURNOS_PRUEBA_PASSWORD (del .env o de la consola, 10+
// caracteres). Hace falta la primera vez; si cambia, la próxima corrida la
// cambia en todos los negocios. No se imprime.
// Panel: <dirección>.orbita.local:3001/panel/turnos.

process.loadEnvFile?.();

import { randomBytes, randomUUID } from 'node:crypto';
import { Prisma, PrismaClient, type ReservaEstado, type ReservaServicio } from '@prisma/client';
import * as argon2 from 'argon2';
import { primerEspacioDe, RUBROS_TURNOS, type RubroTurnosApi } from '../src/onboarding/rubros-turnos';
import { avanzadoIncluido, grupoDeRubro, montoDeTurnos, preciosDelAvanzado, PRECIOS_TURNOS_POR_DEFECTO, type PlanTurnos } from '../src/subscriptions/planes-turnos';
import { nombreDeCuenta, permisosDeCuenta, rolesDe, type Rol } from './seed-turnos-equipo';
import { NEGOCIOS, type Horario, type HorarioPropio, type NegocioDePrueba, type PersonaDePrueba } from './seed-turnos-rubros';

const DEV_REF = 'hhaqlzrcskmwnvhgydon';
const PROD_REF = 'dgergykdihtvsglfumsb';
const PILOTO = process.env.TURNOS_PILOTO === '1';
const url = process.env.DATABASE_URL ?? '';
if (PILOTO ? !url.includes(PROD_REF) || url.includes(DEV_REF) : !url.includes(DEV_REF) || url.includes(PROD_REF)) {
  throw new Error(PILOTO ? 'El piloto solo corre contra producción, con deploy/seed-piloto-turnos-prod.sh. No se tocó nada.' : 'Este seed solo corre contra la base de dev (el .env de apps/api). No se tocó nada.');
}

const prisma = new PrismaClient();

const MODULO = 'TURNOS' as const;
const MOTIVO = PILOTO ? 'Barbería de prueba del equipo' : 'Negocio de prueba de Turnos (dev)';
// Dominio .invalid (RFC 2606): ningún mail sale. El del dueño puede ser uno real, si el .env lo dice.
const DUENO_DE_FABRICA = 'dueno@turnos-prueba.invalid';
const EMAIL = {
  dueno: process.env.TURNOS_PRUEBA_DUENO_EMAIL?.trim().toLowerCase() || DUENO_DE_FABRICA,
  profesional: 'profesional@turnos-prueba.invalid',
  recepcion: 'recepcion@turnos-prueba.invalid',
};
const slugDe = (rubro: string) => (PILOTO ? 'barberia-piloto' : rubro === 'barberia' ? 'turnos-prueba' : `turnos-${rubro}`);

/** Los negocios de esta corrida. El del piloto es la barbería, sin cuentas para el equipo. */
const LISTA: readonly NegocioDePrueba[] = PILOTO
  ? NEGOCIOS.filter((n) => n.rubro === 'barberia').map((n) => ({ ...n, nombre: 'Barbería Piloto', personas: n.personas.map((p) => ({ ...p, cuenta: undefined })) }))
  : NEGOCIOS;

const DIAS_ATRAS = 35;
const DIAS_ADELANTE = 14;
const COLORES = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#EF4444'];

// ─── Fechas y azar ───────────────────────────────────────────────────────────

/** Azar con semilla: cada corrida del mismo día arma la misma agenda. */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hoy en Argentina (UTC−3, sin horario de verano), como AAAA-MM-DD. */
const hoyArgentina = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const sumarDias = (fecha: string, n: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
/** El instante UTC de un minuto del día de Argentina. */
const instante = (fecha: string, minuto: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + (minuto + 180) * 60_000);
const diaSemana = (fecha: string) => new Date(`${fecha}T12:00:00Z`).getUTCDay();
const sinTildes = (t: string) => t.normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase();

/** El horario propio de una agenda, a partir del negocio (el motor lo recorta al del negocio). null = el del negocio. */
function horarioPropio(negocio: Horario, tipo: HorarioPropio | undefined): Horario | null {
  if (!tipo) return null;
  const dias = Object.keys(negocio);
  if (tipo === 'tres-dias') return Object.fromEntries(dias.filter((_, i) => i % 2 === 0).slice(0, 3).map((d) => [d, [[0, 1440]]]));
  return Object.fromEntries(dias.map((d) => {
    const tramos = negocio[d];
    if (tramos.length > 1) return [d, [tipo === 'tarde' ? tramos[tramos.length - 1] : tramos[0]]];
    const [desde, hasta] = tramos[0];
    const medio = Math.round((desde + hasta) / 2 / 60) * 60;
    return [d, [tipo === 'tarde' ? [medio, hasta] : [desde, medio]]];
  }));
}
const tramosDe = (negocio: Horario, propio: Horario | null, dow: number): number[][] => {
  const base = negocio[String(dow)] ?? [];
  if (!propio) return base;
  return base.flatMap(([a, b]) => (propio[String(dow)] ?? []).map(([c, d]) => [Math.max(a, c), Math.min(b, d)])).filter(([a, b]) => a < b);
};

// ─── Clientes ────────────────────────────────────────────────────────────────

const PILA = ['Juan', 'Sofía', 'Diego', 'Valentina', 'Tomás', 'Camila', 'Matías', 'Agustina', 'Franco', 'Julieta', 'Bruno', 'Martina', 'Joaquín', 'Lucía', 'Ignacio', 'Carolina', 'Emiliano', 'Rocío', 'Lautaro', 'Daniela'];
const APELLIDO = ['Pérez', 'Gómez', 'Fernández', 'López', 'Díaz', 'Romero', 'Sosa', 'Torres', 'Ruiz', 'Medina', 'Castro', 'Vera', 'Molina', 'Paz', 'Aguirre', 'Ramírez', 'Silva', 'Acuña', 'Ibáñez'];
const COBERTURAS = ['OSDE 210', 'Particular', 'Swiss Medical', 'Galeno', 'Particular', 'IOMA', 'Particular', 'OSDE 310'];

interface ClienteDePrueba { id: string; nombre: string; telefono: string; email: string | null; cobertura: string }

/** Las fichas de clientes. Los teléfonos empiezan con 0000 para que no sean de nadie. Las que ya están se reusan. */
async function clientes(businessId: string, cuantos: number, corrimiento: number): Promise<ClienteDePrueba[]> {
  const lista = Array.from({ length: cuantos }, (_, i) => {
    const k = i + corrimiento;
    const pila = PILA[k % PILA.length];
    // 20 y 19 no tienen divisores en común: la combinación recién se repite a los 380.
    const apellido = APELLIDO[k % APELLIDO.length];
    return {
      firstName: pila, lastName: apellido, phone: `11 0000-${String(100 + i).padStart(4, '0')}`,
      email: !PILOTO && i % 3 === 0 ? `${sinTildes(pila)}.${sinTildes(apellido)}.${100 + i}@ejemplo.invalid` : null,
    };
  });
  const hay = new Map((await prisma.customer.findMany({
    where: { businessId, phone: { in: lista.map((c) => c.phone) }, deletedAt: null }, select: { id: true, phone: true, firstName: true, lastName: true, email: true },
  })).map((c) => [c.phone, c]));
  const nuevas = lista.filter((c) => !hay.has(c.phone)).map((c) => ({ id: randomUUID(), businessId, ...c }));
  if (nuevas.length) await prisma.customer.createMany({ data: nuevas });
  const ids = new Map([...[...hay.values()].map((c) => [c.phone, c.id] as const), ...nuevas.map((c) => [c.phone, c.id] as const)]);
  return lista.map((c, i) => {
    const ya = hay.get(c.phone);
    const quien = ya ?? c;
    return {
      id: ids.get(c.phone)!, nombre: [quien.firstName, quien.lastName].filter(Boolean).join(' '), telefono: c.phone, email: quien.email,
      cobertura: COBERTURAS[i % COBERTURAS.length],
    };
  });
}

// ─── El negocio, sus cuentas y su plan ───────────────────────────────────────

/** El negocio de esa dirección si es de este seed, null si está libre. Tira si es de otro. */
async function negocioPropio(slug: string) {
  const b = await prisma.business.findUnique({
    where: { subdomain: slug },
    select: { id: true, industry: true, isTest: true, members: { where: { email: { in: [EMAIL.dueno, DUENO_DE_FABRICA] }, role: { name: 'owner' } }, select: { id: true } } },
  });
  if (!b) return null;
  if (b.industry !== 'turnos' || !b.isTest || b.members.length !== 1) throw new Error(`La dirección ${slug} es de otro negocio (${b.id}). No se tocó nada.`);
  return { id: b.id, duenoId: b.members[0].id };
}

/**
 * El hash de cada cuenta. Es el mismo en todos los negocios: dos espacios son de la misma cuenta si comparten email y
 * hash (src/auth/espacios.ts). Se reusa el que ya hay si sirve con la contraseña; si no, uno nuevo, que se pone en todos.
 */
async function hashes(propios: string[]): Promise<Record<keyof typeof EMAIL, string>> {
  if (PILOTO) {
    // La misma regla que el alta desde Superadmin (platform/alta-directa.ts): solo se suma a una cuenta de dueño confirmada.
    const suyas = await prisma.member.findMany({
      where: { email: { equals: EMAIL.dueno, mode: 'insensitive' } }, orderBy: { createdAt: 'asc' },
      select: { passwordHash: true, emailVerified: true, hasTempPassword: true, status: true, readOnly: true, role: { select: { name: true } }, business: { select: { deletedAt: true } } },
    });
    const cuenta = suyas.find((m) => m.passwordHash && m.emailVerified && !m.hasTempPassword && m.status === 'ACTIVE' && !m.readOnly && m.role.name === 'owner' && !m.business.deletedAt);
    if (suyas.length && !cuenta) throw new Error('Ese email ya está en un negocio, pero no como dueño confirmado: no se le puede sumar otro. No se tocó nada.');
    // Variable propia, no la del .env de dev: acá la contraseña va solo si se la pide a propósito.
    const pedida = process.env.TURNOS_PILOTO_PASSWORD || undefined;
    if (pedida !== undefined && pedida.length < 8) throw new Error('TURNOS_PILOTO_PASSWORD: 8 caracteres o más (lo que pide el login). No se tocó nada.');
    console.log(cuenta ? 'La cuenta del dueño ya existía: entra con su contraseña de siempre.' : pedida ? 'La cuenta del dueño es nueva: entra con la contraseña pedida.' : 'La cuenta del dueño es nueva: elige su contraseña con «¿Olvidaste tu contraseña?».');
    const dueno = cuenta?.passwordHash ?? (await argon2.hash(pedida ?? randomBytes(32).toString('base64url'), { type: argon2.argon2id }));
    return { dueno, profesional: '', recepcion: '' };
  }
  const deTodos = process.env.TURNOS_PRUEBA_PASSWORD || undefined;
  const delDueno = process.env.TURNOS_PRUEBA_DUENO_PASSWORD || undefined;
  if (deTodos !== undefined && deTodos.length < 10) throw new Error('TURNOS_PRUEBA_PASSWORD: 10 caracteres o más.');
  if (delDueno !== undefined && delDueno.length < 8) throw new Error('TURNOS_PRUEBA_DUENO_PASSWORD: 8 caracteres o más (lo que pide el login).');
  // El dueño cambió en el .env: la misma cuenta de cada negocio pasa al correo nuevo.
  if (EMAIL.dueno !== DUENO_DE_FABRICA) await prisma.member.updateMany({ where: { email: DUENO_DE_FABRICA, businessId: { in: propios } }, data: { email: EMAIL.dueno } });
  const out = {} as Record<keyof typeof EMAIL, string>;
  for (const cuenta of Object.keys(EMAIL) as (keyof typeof EMAIL)[]) {
    const password = cuenta === 'dueno' ? delDueno ?? deTodos : deTodos;
    const donde = { email: EMAIL[cuenta], businessId: { in: propios } };
    // Se miran todos los espacios de esa cuenta: si en otro ya usa esta contraseña, con el mismo hash salen juntos al entrar.
    const hay = [...new Set((await prisma.member.findMany({ where: { email: EMAIL[cuenta] }, orderBy: { createdAt: 'asc' }, select: { passwordHash: true } })).map((m) => m.passwordHash).filter((x): x is string => !!x))];
    let hash: string | undefined;
    if (!password) hash = hay[0];
    else for (const x of hay) if (await argon2.verify(x, password)) { hash = x; break; }
    if (!hash) {
      if (!password) throw new Error('Definí TURNOS_PRUEBA_PASSWORD (10+ caracteres) en el .env: es la contraseña de las cuentas de prueba.');
      hash = await argon2.hash(password, { type: argon2.argon2id });
      if (hay.length) console.log(`Contraseña de ${EMAIL[cuenta]} actualizada.`);
    }
    await prisma.member.updateMany({ where: donde, data: { passwordHash: hash, failedLoginAttempts: 0, lockedUntil: null } });
    out[cuenta] = hash;
  }
  return out;
}

async function negocio(n: NegocioDePrueba, slug: string, hash: Record<keyof typeof EMAIL, string>, permisos: Map<string, string>) {
  const dueno = n.personas[0];
  let b = await negocioPropio(slug);
  if (!b) {
    b = await prisma.$transaction(async (tx) => {
      const nuevo = await tx.business.create({
        data: { name: n.nombre, industry: 'turnos', subrubros: [n.rubro], subdomain: slug, mode: 'FULL', isActive: true, operatesOnline: true, isTest: true, ...(PILOTO ? { hiddenFromSearch: true, hiddenFromSearchReason: MOTIVO } : {}) },
      });
      await tx.branch.create({ data: { businessId: nuevo.id, name: 'Principal', isDefault: true } });
      const owner = await tx.role.create({ data: { businessId: nuevo.id, name: 'owner', color: '#3B82F6', isDefault: true } });
      const m = await tx.member.create({
        data: { businessId: nuevo.id, name: dueno.nombre, email: EMAIL.dueno, roleId: owner.id, status: 'ACTIVE', passwordHash: hash.dueno, emailVerified: true },
      });
      await tx.businessConfig.create({ data: { businessId: nuevo.id, acceptsMercadopago: false, acceptsCash: true, acceptsTransfer: true, acceptsPickup: false } });
      await tx.storefrontConfig.create({ data: { businessId: nuevo.id, storeName: n.nombre, colorMode: 'light' } });
      return { id: nuevo.id, duenoId: m.id };
    }, { timeout: 30000 });
  }
  const businessId = b.id;
  // El rubro como quedó decidido (industry + subrubros) y sin tutorial de primeros pasos.
  await prisma.business.update({
    where: { id: businessId },
    data: { industry: 'turnos', subrubros: [n.rubro], isTest: true, tutorial: { variante: 'checklist', fase: 'terminado', etapa: 2, paso: 0, hechas: [], minimizado: false } },
  });
  // El dueño tiene todos los permisos que existen, también los que se sumaron después de crearlo.
  const owner = await prisma.role.findFirstOrThrow({ where: { businessId, name: 'owner' }, select: { id: true } });
  await prisma.rolePermission.createMany({ data: [...permisos.values()].map((permissionId) => ({ roleId: owner.id, permissionId })), skipDuplicates: true });

  await plan(businessId, n);
  return b;
}

async function plan(businessId: string, n: NegocioDePrueba) {
  const ahora = new Date();
  const enDias = (d: number) => new Date(ahora.getTime() + d * 86400_000);
  const cortesia = n.plan === 'cortesia' || n.plan === 'prueba';
  const elegido: PlanTurnos = n.plan === 'cortesia' || n.plan === 'prueba' ? 'equipo' : n.plan;
  const precios = PRECIOS_TURNOS_POR_DEFECTO;
  const datos = {
    origin: cortesia ? 'COMP' as const : 'PAID' as const, status: 'ACTIVE' as const, planActive: true, plan: cortesia ? 'standard' : 'mensual', nextPlan: null,
    amount: cortesia ? 0 : montoDeTurnos(precios[grupoDeRubro(n.rubro)], preciosDelAvanzado(precios), elegido, n.avanzado === true),
    currentPeriodStart: ahora, currentPeriodEnd: n.plan === 'cortesia' ? new Date(ahora.getFullYear() + (PILOTO ? 1 : 20), PILOTO ? ahora.getMonth() : 0, PILOTO ? ahora.getDate() : 1) : enDias(n.plan === 'prueba' ? 25 : 30),
    turnosPlan: elegido, turnosAvanzado: n.avanzado === true, esPrueba: n.plan === 'prueba', grantReason: MOTIVO, cancelledAt: null,
  };
  await prisma.subscription.upsert({ where: { businessId }, update: datos, create: { businessId, ...datos } });
}

/** Los roles del rubro y las cuentas del equipo, como los deja la invitación del panel (cuentasApi.ts). */
async function cuentas(businessId: string, n: NegocioDePrueba, rubro: RubroTurnosApi, hash: Record<keyof typeof EMAIL, string>, permisos: Map<string, string>) {
  const roles = rolesDe(rubro);
  const miembros = new Map<PersonaDePrueba, string>();
  for (const p of n.personas) {
    if (!p.cuenta) continue;
    const rol = roles.find((r) => r.id === p.rolId);
    if (!rol) throw new Error(`${n.rubro}: no existe el rol ${p.rolId}.`);
    rol.cuentaRolId ??= await rolDelNegocio(businessId, rol, permisos);
    const datos = { name: p.nombre, roleId: rol.cuentaRolId, status: 'ACTIVE' as const, passwordHash: hash[p.cuenta], emailVerified: true, hasTempPassword: false };
    const m = await prisma.member.upsert({
      where: { businessId_email: { businessId, email: EMAIL[p.cuenta] } }, update: datos, create: { businessId, email: EMAIL[p.cuenta], ...datos }, select: { id: true },
    });
    miembros.set(p, m.id);
  }
  return { roles, miembros };
}

async function rolDelNegocio(businessId: string, rol: Rol, permisos: Map<string, string>): Promise<string> {
  const name = nombreDeCuenta(rol);
  const hay = await prisma.role.findFirst({ where: { businessId, name }, select: { id: true } });
  const { id } = hay ?? await prisma.role.create({ data: { businessId, name, description: `Rol de Turnos: ${rol.descripcion}`.slice(0, 200) }, select: { id: true } });
  const codigos = permisosDeCuenta(rol).map((c) => {
    const p = permisos.get(c);
    if (!p) throw new Error(`Falta el permiso ${c} en la base: corré las migraciones de dev.`);
    return p;
  });
  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId: id } }),
    prisma.rolePermission.createMany({ data: codigos.map((permissionId) => ({ roleId: id, permissionId })) }),
  ]);
  return id;
}

// ─── Turnos ──────────────────────────────────────────────────────────────────

/** "Volver cada", los mismos días que sugiere el panel (datos/avanzado.ts → diasSugeridos), para lo más común. */
function volverCada(nombre: string): number | null {
  const n = nombre.toLowerCase();
  if (/(service|mantenimiento|pesta|extensi|lifting|uñas|semi|kapping)/.test(n)) return 21;
  if (/(corte|barba|perfilado)/.test(n)) return 28;
  if (/(cejas|depila|cera|facial|peeling|masaje)/.test(n)) return 30;
  if (/(color|mechas|balayage|alisado|keratina)/.test(n)) return 45;
  return null;
}

interface Agenda { id: string; persona: PersonaDePrueba | null; propio: Horario | null; hace?: number[] }

async function turnos(businessId: string, duenoId: string, n: NegocioDePrueba, rubro: RubroTurnosApi, indice: number, equipo: { roles: Rol[]; miembros: Map<PersonaDePrueba, string> }) {
  // De cero: lo de Turnos de este negocio se borra y se arma de nuevo alrededor de hoy.
  const donde = { businessId, modulo: MODULO };
  await prisma.$transaction([
    prisma.reserva.deleteMany({ where: donde }), // el historial se va en cascada
    prisma.reservaEspera.deleteMany({ where: donde }),
    prisma.reservaBloqueo.deleteMany({ where: donde }),
    prisma.reservaMovimiento.deleteMany({ where: donde }),
    prisma.reservaServicio.deleteMany({ where: donde }),
    prisma.reservaRecurso.deleteMany({ where: donde }),
  ]);

  const hoy = hoyArgentina();
  const ahora = Date.now();
  const salud = rubro.familia === 'salud';

  // Las agendas: las personas que atienden, o los espacios con quien trabaja en cada uno.
  const agendas: Agenda[] = [];
  const recursoDe = new Map<PersonaDePrueba, string>();
  if (rubro.modo === 'profesional') {
    for (const [i, p] of n.personas.entries()) {
      if (p.agenda !== true) continue;
      const propio = horarioPropio(n.horario, p.horario);
      const rol = equipo.roles.find((r) => r.id === p.rolId);
      const r = await prisma.reservaRecurso.create({
        data: {
          ...donde, tipo: 'PROFESIONAL', nombre: p.nombre, orden: agendas.length, cupo: 1, ...(propio ? { horario: propio } : {}),
          // rolId: el rol del equipo que el panel guarda en la agenda.
          datos: { rol: rol && !rol.fijo ? rol.nombre : rubro.profesional, color: COLORES[i % COLORES.length], rolId: p.rolId },
          memberId: p.rolId === 'dueno' ? duenoId : equipo.miembros.get(p) ?? null,
        },
      });
      recursoDe.set(p, r.id);
      agendas.push({ id: r.id, persona: p, propio, hace: p.hace });
    }
  } else {
    const espacios = n.espacios ?? [{ nombre: primerEspacioDe(rubro) }];
    for (const [i, e] of espacios.entries()) {
      const r = await prisma.reservaRecurso.create({
        data: { ...donde, tipo: 'ESPACIO', nombre: e.nombre, orden: i, cupo: 1, datos: { rol: 'Espacio', color: COLORES[i % COLORES.length] } },
      });
      const persona = n.personas.find((p) => p.agenda === i) ?? null;
      if (persona) recursoDe.set(persona, r.id);
      agendas.push({ id: r.id, persona, propio: null, hace: (e as { hace?: number[] }).hace });
    }
  }

  const servicios: ReservaServicio[] = [];
  for (const [i, s] of rubro.servicios.entries()) {
    const quienes = agendas.filter((a) => !a.hace || a.hace.includes(i)).map((a) => a.id);
    if (!quienes.length) throw new Error(`${n.rubro}: nadie hace "${s.nombre}".`);
    servicios.push(await prisma.reservaServicio.create({
      data: { ...donde, nombre: s.nombre, duracionMinutos: s.duracion, precio: s.precio, orden: i, recursoIds: quienes.length === agendas.length ? [] : quienes },
    }));
  }

  // Dos bloqueos: un día que cierra todo el negocio y una tarde de una sola agenda.
  const abre = (fecha: string) => !!n.horario[String(diaSemana(fecha))];
  const proximo = (desde: number) => { let d = desde; while (!abre(sumarDias(hoy, d))) d++; return sumarDias(hoy, d); };
  const cierre = proximo(9);
  const media = proximo(4);
  const ultimoTramo = n.horario[String(diaSemana(media))].at(-1)!;
  const desdeMedia = Math.max(ultimoTramo[0], ultimoTramo[1] - 240);
  const agendaBloqueada = agendas[Math.min(1, agendas.length - 1)];
  await prisma.reservaBloqueo.createMany({ data: [
    { ...donde, inicio: instante(cierre, 0), fin: instante(cierre, 1440), motivo: 'Capacitación', creadoPorMemberId: duenoId },
    { ...donde, recursoId: agendaBloqueada.id, inicio: instante(media, desdeMedia), fin: instante(media, ultimoTramo[1]), motivo: 'Trámite personal', creadoPorMemberId: duenoId },
  ] });

  const gente = await clientes(businessId, Math.min(130, agendas.length * 16 + 14), indice * 7);
  const codigos = new Set<string>();
  const filas: Prisma.ReservaCreateManyInput[] = [];
  const historial: Prisma.ReservaHistorialCreateManyInput[] = [];
  // Cuánto se llena cada agenda: un centro con muchas, menos cada una.
  const llenado = agendas.length > 3 ? 0.62 : 0.85;

  for (let d = -DIAS_ATRAS; d <= DIAS_ADELANTE; d++) {
    const fecha = sumarDias(hoy, d);
    if (fecha === cierre) continue;
    const dow = diaSemana(fecha);
    const vinieron = new Set<string>(); // nadie saca dos turnos el mismo día
    for (const [ri, a] of agendas.entries()) {
      const r = azar(Number(fecha.replace(/-/g, '')) * 100 + indice * 10 + ri);
      const elegibles = servicios.filter((_, i) => !a.hace || a.hace.includes(i));
      // Más lleno cerca de hoy que lejos en el futuro, como una agenda de verdad.
      const ocupacion = llenado * (d > 7 ? 0.45 : d > 2 ? 0.65 : 0.85);
      for (const [desde, hasta] of tramosDe(n.horario, a.propio, dow)) {
        let t = desde;
        while (t < hasta) {
          let s = elegibles[Math.floor(r() * elegibles.length)];
          // Si lo que tocó no entra en lo que queda del tramo, lo más corto que haga.
          if (t + s.duracionMinutos > hasta) s = elegibles.reduce((x, y) => (y.duracionMinutos < x.duracionMinutos ? y : x));
          const fin = t + s.duracionMinutos;
          if (fin > hasta) break;
          const bloqueado = a === agendaBloqueada && fecha === media && fin > desdeMedia;
          let cliente: ClienteDePrueba | undefined;
          // Los primeros de la lista vienen más seguido: clientes habituales y otros de una vez.
          for (let x = 0; x < 6 && !cliente; x++) { const c = gente[Math.floor(r() ** 1.5 * gente.length)]; if (!vinieron.has(c.id)) cliente = c; }
          if (r() < ocupacion && !bloqueado && cliente) {
            vinieron.add(cliente.id);
            reserva({ a, s, cliente, fecha, inicio: instante(fecha, t), termina: instante(fecha, fin), r });
          }
          // Entre turno y turno, a veces un rato libre; siempre en punto, y cuarto, y media o menos cuarto.
          t = Math.ceil((fin + [0, 0, 5, 15][Math.floor(r() * 4)]) / 15) * 15;
        }
      }
    }
  }

  function reserva({ a, s, cliente, fecha, inicio, termina, r }: { a: Agenda; s: (typeof servicios)[number]; cliente: ClienteDePrueba; fecha: string; inicio: Date; termina: Date; r: () => number }) {
    const pasado = termina.getTime() <= ahora;
    const enCurso = inicio.getTime() <= ahora && !pasado;
    const p = r();
    const estado: ReservaEstado = enCurso ? 'CONFIRMADA'
      : pasado ? (p < 0.85 ? 'COMPLETADA' : p < 0.93 ? 'AUSENTE' : 'CANCELADA')
        : (p < (n.manual ? 0.5 : 0.8) ? 'CONFIRMADA' : p < 0.92 ? 'PENDIENTE' : 'CANCELADA');
    let codigo = '';
    do codigo = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(r() * 24)]).join(''); while (codigos.has(codigo));
    codigos.add(codigo);
    const precio = Number(s.precio);
    const sena = precio > 0 ? Math.round((precio * rubro.sena) / 100) : 0;
    const q = r();
    const senaPagada = sena > 0 && q < 0.85;
    // Lo atendido se cobró entero, salvo alguno que quedó debiendo (el resto o todo).
    const total = precio > 0 && estado === 'COMPLETADA' && q >= 0.07;
    const pagado = total ? precio : estado === 'PENDIENTE' ? 0 : senaPagada && estado !== 'CANCELADA' ? sena : 0;
    const metodo = pagado === 0 ? undefined : !total ? (r() < 0.6 ? 'TRANSFERENCIA' : 'MERCADOPAGO') : ['EFECTIVO', 'EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'MERCADOPAGO'][Math.floor(r() * 5)];
    const origen = r() < 0.7 ? 'TIENDA' as const : 'PANEL' as const;
    const creada = new Date(Math.min(inicio.getTime() - (1 + Math.floor(r() * 6)) * 86400_000, ahora - Math.floor(r() * 48 * 60 + 5) * 60_000));
    const porElNegocio = r() < 0.25;
    const cancelada = new Date(Math.max(creada.getTime() + 60_000, Math.min(inicio.getTime() - 3600_000, ahora - 60_000)));
    const motivo = porElNegocio ? 'Se complicó la agenda, te ofrecemos otro día' : ['No llego', 'Me surgió un imprevisto', 'Estoy con fiebre'][Math.floor(r() * 3)];
    const id = randomUUID();
    filas.push({
      id, ...donde, recursoId: a.id, servicioId: s.id, codigo, tokenAcceso: randomBytes(24).toString('base64url'),
      estado, origen, inicio, fin: termina, fecha, cantidad: 1, exclusivo: true,
      clienteId: cliente.id, clienteNombre: cliente.nombre, clienteTelefono: cliente.telefono, clienteEmail: cliente.email,
      notas: salud ? cliente.cobertura : null,
      servicio: { id: s.id, nombre: s.nombre, duracionMinutos: s.duracionMinutos, precio },
      precio, sena, pagado, pagoMetodo: metodo,
      confirmadaEn: estado === 'PENDIENTE' || estado === 'CANCELADA' ? null : creada,
      completadaEn: estado === 'COMPLETADA' ? termina : null,
      canceladaEn: estado === 'CANCELADA' ? cancelada : null,
      canceladaPor: estado === 'CANCELADA' ? (porElNegocio ? 'NEGOCIO' : 'CLIENTE') : undefined,
      motivoCancelacion: estado === 'CANCELADA' ? motivo : null,
      createdAt: creada,
    });
    const nacio: ReservaEstado = estado === 'PENDIENTE' ? 'PENDIENTE' : 'CONFIRMADA';
    const quien = origen === 'TIENDA' ? 'CLIENTE' as const : 'NEGOCIO' as const;
    historial.push({ businessId, reservaId: id, a: nacio, quien, memberId: quien === 'NEGOCIO' ? duenoId : null, createdAt: creada });
    if (estado === 'CANCELADA') historial.push({ businessId, reservaId: id, de: nacio, a: estado, quien: porElNegocio ? 'NEGOCIO' : 'CLIENTE', memberId: porElNegocio ? duenoId : null, motivo, createdAt: cancelada });
    else if (estado === 'COMPLETADA' || estado === 'AUSENTE') historial.push({ businessId, reservaId: id, de: nacio, a: estado, quien: 'NEGOCIO', memberId: duenoId, createdAt: termina });
  }

  // Los enums sin valor van sin poner (undefined), nunca en null: en un createMany, Prisma hace una consulta por cada enum
  // en null y mil filas pasan de un segundo a más de un minuto.
  for (let i = 0; i < filas.length; i += 500) await prisma.reserva.createMany({ data: filas.slice(i, i + 500) });
  for (let i = 0; i < historial.length; i += 1000) await prisma.reservaHistorial.createMany({ data: historial.slice(i, i + 1000) });

  // Lista de espera: gente que quiere un horario ya tomado de los próximos días.
  const tomados = filas.filter((f) => f.estado === 'CONFIRMADA' && (f.fecha as string) > hoy).slice(0, 12).filter((_, i) => i % 5 === 0);
  await prisma.reservaEspera.createMany({ data: tomados.map((f, i) => {
    const otros = gente.filter((c) => c.id !== f.clienteId);
    const c = otros[otros.length - 1 - i];
    return {
      ...donde, recursoId: f.recursoId, inicio: f.inicio, fin: f.fin, servicioId: f.servicioId, clienteId: c.id,
      clienteNombre: c.nombre, clienteTelefono: c.telefono, clienteEmail: c.email, tokenAcceso: randomBytes(24).toString('base64url'),
    };
  }) });

  // El equipo, sus pagos y las reglas, en la config. Cada corrida deja todo como de fábrica: lo que se probó antes no se arrastra.
  const personas = n.personas.map((p, i) => ({
    id: `p${i + 1}`, nombre: p.nombre, rolId: p.rolId, email: p.cuenta ? EMAIL[p.cuenta] : '', telefono: p.rolId === 'dueno' ? '' : `11 0000-9${String(100 + i)}`,
    color: COLORES[i % COLORES.length], pago: p.pago, ...(recursoDe.has(p) ? { recursoId: recursoDe.get(p) } : {}), ...(equipo.miembros.has(p) ? { memberId: equipo.miembros.get(p) } : {}),
  }));
  const conAvanzado = n.plan === 'cortesia' || n.plan === 'prueba' || avanzadoIncluido(n.plan) || n.avanzado === true;
  const dias = Object.fromEntries(servicios.flatMap((s) => { const v = volverCada(s.nombre); return v ? [[s.id, v]] : []; }));
  const datos = {
    publico: {
      elegirRecurso: true, cualquiera: true, tolerancia: 10, senaFueraDePlazo: 'se-pierde',
      ...(salud ? { campos: { obraSocial: true, dni: true, motivo: n.rubro !== 'psico' } } : {}),
    },
    turnos: {
      equipo: { personas, roles: equipo.roles },
      pagosEquipo: pagosAlEquipo(personas, filas, hoy),
      avanzado: {
        // La tarjeta no va en salud, salvo medicina alternativa (datos/avanzado.ts → ofreceFidelidad).
        fidelidad: { activa: conAvanzado && (!salud || n.rubro === 'medicina-alternativa'), cada: 6, premio: 100, servicios: null },
        ausencias: { activa: indice % 2 === 0, senaPct: 50, bloquearTras: 3 },
        mantenimiento: { activa: conAvanzado && Object.keys(dias).length > 0, dias },
      },
    },
  };
  const reglas = {
    activo: true, horario: n.horario, confirmacion: n.manual ? 'MANUAL' as const : 'AUTOMATICA' as const, retencionMinutos: 10, anticipacionMinimaMinutos: 60, anticipacionMaximaDias: 60,
    cancelacionHastaHoras: 24, reprogramacionHastaHoras: 24, reprogramacionesMaximas: 2, senaPorcentaje: rubro.sena, senaMonto: 0, senaReembolsable: true, senaOnline: false,
    maximoActivasPorCliente: 2, listaDeEspera: true, margenMinutos: 0, recordatorioCanal: 'NINGUNO' as const, recordatorioHoras: 24, datos: datos as unknown as Prisma.InputJsonValue,
  };
  await prisma.reservaConfig.upsert({ where: { businessId_modulo: donde }, update: reglas, create: { ...donde, ...reglas } });
  await prisma.reservaMovimiento.createMany({ data: movimientos(personas, salud, hoy).map((m) => ({ ...donde, creadoPorMemberId: duenoId, ...m })) });
}

/**
 * Gastos y adelantos (pantalla Ganancias): los del negocio en el último mes, un adelanto de esta semana a la primera
 * persona que cobra (queda por descontar en su próxima liquidación) y lo que gasta cada uno que tiene cuenta.
 */
function movimientos(personas: { id: string; rolId: string; pago: PersonaDePrueba['pago']; memberId?: string }[], salud: boolean, hoy: string) {
  const negocio: [number, string, number][] = [
    [0, 'Café y agua para la espera', 6_500], [3, salud ? 'Guantes y descartables' : 'Insumos', 48_000], [6, 'Limpieza', 22_000],
    [12, 'Luz', 61_500], [20, 'Alquiler del local', 380_000], [26, 'Internet', 27_900],
  ];
  const adelantado = personas.find((p) => p.rolId !== 'dueno' && p.pago && p.pago.forma !== 'alquiler');
  return [
    ...negocio.map(([atras, concepto, monto]) => ({ tipo: 'GASTO_NEGOCIO' as const, personaId: null, fecha: sumarDias(hoy, -atras), concepto, monto })),
    ...(adelantado ? [{ tipo: 'ADELANTO' as const, personaId: adelantado.id, fecha: hoy, concepto: 'Adelanto', monto: 15_000 }] : []),
    // El de cada uno lo anota esa persona: lo ve solo ella.
    ...personas.filter((p) => p.memberId && p.pago).flatMap((p) => [
      { tipo: 'GASTO_PROPIO' as const, personaId: p.id, fecha: sumarDias(hoy, -1), concepto: 'Nafta', monto: 12_000, creadoPorMemberId: p.memberId },
      { tipo: 'GASTO_PROPIO' as const, personaId: p.id, fecha: sumarDias(hoy, -8), concepto: 'Herramientas', monto: 35_000, creadoPorMemberId: p.memberId },
    ]),
  ];
}

/**
 * Lo que ya se le pagó a cada uno (o le cobró el negocio, si alquila): los dos últimos cierres según cada cuánto cobra.
 * Lo que va del período actual queda pendiente, para probar la liquidación.
 */
function pagosAlEquipo(personas: { id: string; pago: PersonaDePrueba['pago']; recursoId?: string }[], filas: Prisma.ReservaCreateManyInput[], hoy: string) {
  const primero = sumarDias(hoy, -DIAS_ATRAS);
  const [anio, mes, dia] = hoy.split('-').map(Number);
  const finDeMes = (atras: number) => new Date(Date.UTC(anio, mes - atras, 0)).toISOString().slice(0, 10); // atras 1 = el último del mes pasado
  const lunes = sumarDias(hoy, -((diaSemana(hoy) + 6) % 7));
  const cierres = {
    semana: [sumarDias(lunes, -8), sumarDias(lunes, -1)],
    quincena: dia > 15 ? [finDeMes(1), `${hoy.slice(0, 8)}15`] : [`${finDeMes(1).slice(0, 8)}15`, finDeMes(1)],
    mes: [finDeMes(1)],
  };
  return personas.flatMap(({ id, pago, recursoId }) => {
    if (!pago) return [];
    return cierres[pago.cada].map((hasta, i, todos) => {
      const desde = i > 0 ? sumarDias(todos[i - 1], 1) : pago.cada === 'semana' ? sumarDias(hasta, -6) : pago.cada === 'mes' ? `${hasta.slice(0, 8)}01` : hasta.endsWith('-15') ? `${hasta.slice(0, 8)}01` : `${hasta.slice(0, 8)}16`;
      const hechos = filas.filter((f) => f.recursoId === recursoId && f.estado === 'COMPLETADA' && f.fecha >= desde && f.fecha <= hasta && f.fecha >= primero);
      const porTurnos = Math.round(hechos.reduce((t, f) => t + Number(f.precio), 0) * pago.comision / 100);
      const monto = pago.forma === 'comision' ? porTurnos : pago.forma === 'sueldo' ? pago.sueldo : pago.forma === 'mixto' ? pago.sueldo + porTurnos : pago.alquiler;
      return { id: `pago-${id}-${hasta}`, personaId: id, monto, hasta };
    });
  });
}

// ─── Todo junto ──────────────────────────────────────────────────────────────

async function resumen(businessId: string, slug: string, n: NegocioDePrueba) {
  const donde = { businessId, modulo: MODULO };
  const [servicios, agendas, porEstado, hoy, espera, bloqueos, miembros] = await Promise.all([
    prisma.reservaServicio.count({ where: donde }),
    prisma.reservaRecurso.count({ where: donde }),
    prisma.reserva.groupBy({ by: ['estado'], where: donde, _count: { _all: true } }),
    prisma.reserva.count({ where: { ...donde, fecha: hoyArgentina() } }),
    prisma.reservaEspera.count({ where: donde }),
    prisma.reservaBloqueo.count({ where: donde }),
    prisma.member.findMany({ where: { businessId }, select: { email: true } }),
  ]);
  const de = (e: ReservaEstado) => porEstado.find((x) => x.estado === e)?._count._all ?? 0;
  const ajenas = miembros.filter((m) => !Object.values(EMAIL).includes(m.email)).length;
  return {
    direccion: slug, plan: `${n.plan}${n.avanzado ? ' + avanzado' : ''}`, servicios, agendas, hoy, atendidos: de('COMPLETADA'), ausentes: de('AUSENTE'), cancelados: de('CANCELADA'),
    confirmados: de('CONFIRMADA'), pendientes: de('PENDIENTE'), espera, bloqueos, cuentas: miembros.length, ...(ajenas ? { 'cuentas sumadas a mano': ajenas } : {}),
  };
}

async function main() {
  const rehacer = process.argv.includes('--rehacer');
  const pedidos = process.argv.slice(2).filter((a) => a !== '--' && a !== '--rehacer');
  if (PILOTO && (pedidos.length || EMAIL.dueno === DUENO_DE_FABRICA)) throw new Error('El piloto es un solo negocio: va sin rubros y con TURNOS_PRUEBA_DUENO_EMAIL. No se tocó nada.');
  const desconocidos = pedidos.filter((p) => !NEGOCIOS.some((n) => n.rubro === p));
  if (desconocidos.length) throw new Error(`No conozco: ${desconocidos.join(', ')}. Los rubros son: ${NEGOCIOS.map((n) => n.rubro).join(', ')}.`);
  const faltan = RUBROS_TURNOS.filter((r) => !NEGOCIOS.some((n) => n.rubro === r.key));
  if (faltan.length) throw new Error(`Falta el negocio de prueba de: ${faltan.map((r) => r.key).join(', ')} (seed-turnos-rubros.ts).`);

  // Primero se miran todas las direcciones: si alguna es de otro negocio, se corta sin haber tocado nada.
  const propios: string[] = [];
  for (const n of LISTA) { const b = await negocioPropio(slugDe(n.rubro)); if (b) propios.push(b.id); }
  if (PILOTO && propios.length && !rehacer) throw new Error('La barbería piloto ya existe. Con --rehacer se borra lo cargado y se arma de nuevo. No se tocó nada.');
  const hash = await hashes(propios);
  const permisos = new Map((await prisma.permission.findMany({ select: { id: true, code: true } })).map((p) => [p.code, p.id]));

  const filas = [];
  for (const [i, n] of LISTA.entries()) {
    if (pedidos.length && !pedidos.includes(n.rubro)) continue;
    const rubro = RUBROS_TURNOS.find((r) => r.key === n.rubro)!;
    const slug = slugDe(n.rubro);
    const b = await negocio(n, slug, hash, permisos);
    const equipo = await cuentas(b.id, n, rubro, hash, permisos);
    await turnos(b.id, b.duenoId, n, rubro, i, equipo);
    filas.push(await resumen(b.id, slug, n));
    console.log(`${n.nombre}: listo (${PILOTO ? `https://${slug}.orbita.site/panel` : `http://${slug}.orbita.local:3001/panel/turnos`})`);
  }
  console.table(filas);
  if (!PILOTO) console.log(`Entrás con ${EMAIL.dueno}, ${EMAIL.profesional} o ${EMAIL.recepcion} y su contraseña del .env (TURNOS_PRUEBA_DUENO_PASSWORD la del dueño, si está; TURNOS_PRUEBA_PASSWORD las otras).`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
