// ─── Negocios de prueba del POS ──────────────────────────────────────────────
//
// Un negocio por cada uno de los 13 subrubros del punto de venta, todos con el mismo dueño (al entrar se elige cuál), para
// ver cómo queda cada uno con seis semanas de uso: productos con stock, ventas de todos los días con sus medios de pago,
// cajas cerradas y la de hoy abierta, compras, gastos, clientes y lo propio de cada función (fiado, vencimientos, desposte,
// encargos, presupuestos, talles, números de serie, bolsas que se abren, varias cajas, un depósito).
//
// Qué vende cada uno está en seed-pos-rubros.ts. Las direcciones son pos-<subrubro>. Las cuentas:
//   el dueño: TURNOS_PRUEBA_DUENO_EMAIL, la misma cuenta (y contraseña) de los negocios de prueba de Turnos
//   caja@pos-prueba.invalid: quien atiende, solo con permiso para vender. Su contraseña es TURNOS_PRUEBA_PASSWORD
//
// Las ventas no pasan por la API de a una (son miles y la base está lejos): cada una se arma igual que la arma la caja, se
// valida con el mismo lector (dominio/operaciones.ts), se le aplican las mismas promociones y se guarda con las mismas filas
// que deja PosOperacionesService. Si ese servicio cambia lo que guarda, acá también.
//
// Se puede correr las veces que haga falta: el negocio y sus cuentas se reusan, y todo lo demás se borra y se vuelve a armar
// alrededor de hoy. O sea que lo que se haya probado a mano en esos negocios se pierde. Solo toca los que creó: la dirección
// tiene que ser una de esas, del rubro pos, marcada de prueba (isTest) y de ese dueño. Si alguna es de otro, no toca ninguno.
//
// Solo corre contra la base de dev (lo mira antes de tocar nada, sin imprimir la URL). La única excepción es el piloto: con
// POS_PILOTO=1 corre solo contra producción y arma un único negocio, el kiosco del equipo (kiosco-piloto), oculto de Google y
// con un año de cortesía. Va por deploy/seed-piloto-pos-prod.sh. Si el correo ya es dueño de otro negocio, el kiosco se suma a
// esa cuenta y entra con su contraseña de siempre; si es nuevo, la elige con «¿Olvidaste tu contraseña?». Si ya existe no se
// toca, salvo con --rehacer.
//
// Uso, desde apps/api:
//   pnpm seed:pos-prueba                     los 13
//   pnpm seed:pos-prueba kiosco panaderia    solo esos

process.loadEnvFile?.();

import { randomBytes, randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { PERMISSIONS } from '../src/common/permisos/catalogo';
import { descuentoDelCupon } from '../src/pos/dominio/cupones';
import { costosPorKilo } from '../src/pos/dominio/desposte';
import { importeDe, milesimasDe, type Medida } from '../src/pos/dominio/medida';
import { leerOperacion, type Metodo, type OpDocumento, type OpVenta, type Renglon } from '../src/pos/dominio/operaciones';
import { aCentavos, aPesos, sumar } from '../src/pos/dominio/plata';
import { codigoPropio, escalasDe } from '../src/pos/dominio/producto';
import { aplicarPromos, estaVigente, type Promo } from '../src/pos/dominio/promos';
import { CLAVES_SUBRUBROS, modulosDe, type ModuloPos } from '../src/pos/dominio/subrubros';
import { quedaDeCada } from '../src/pos/dominio/vencimientos';
import { NEGOCIOS_POS, type Extras, type NegocioPos } from './seed-pos-rubros';

const DEV_REF = 'hhaqlzrcskmwnvhgydon';
const PROD_REF = 'dgergykdihtvsglfumsb';
const url = process.env.DATABASE_URL ?? '';
const PILOTO = process.env.POS_PILOTO === '1';
if (PILOTO ? !url.includes(PROD_REF) || url.includes(DEV_REF) : !url.includes(DEV_REF) || url.includes(PROD_REF)) {
  throw new Error(PILOTO ? 'El piloto solo corre contra producción, con deploy/seed-piloto-pos-prod.sh. No se tocó nada.' : 'Este seed solo corre contra la base de dev (el .env de apps/api). No se tocó nada.');
}

const prisma = new PrismaClient();
const DUENO = (PILOTO ? process.env.POS_PILOTO_EMAIL : process.env.TURNOS_PRUEBA_DUENO_EMAIL)?.trim().toLowerCase() ?? '';
const MOTIVO = 'Kiosco de prueba del equipo';
const CAJA = 'caja@pos-prueba.invalid';
const slugDe = (rubro: string) => (PILOTO ? `${rubro}-piloto` : `pos-${rubro}`);
/** Los que arma esta corrida. */
const LISTA = PILOTO ? NEGOCIOS_POS.filter((n) => n.rubro === 'kiosco') : NEGOCIOS_POS;

const DIAS_ATRAS = 42;
const A_LA_VEZ = 3;
/** Días en que no abre nadie. */
const FERIADOS = new Set(['12-25', '01-01']);

// ─── Fechas y azar ───────────────────────────────────────────────────────────

/** Azar con semilla: cada corrida del mismo día arma lo mismo. */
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
const hoyArgentina = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const sumarDias = (fecha: string, n: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const instante = (fecha: string, minuto: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + Math.round((minuto + 180) * 60_000));
const diaSemana = (fecha: string) => new Date(`${fecha}T12:00:00Z`).getUTCDay();
const comoFecha = (dia: string) => new Date(`${dia}T00:00:00.000Z`);
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const PILA = ['Marta', 'Rubén', 'Susana', 'Diego', 'Valentina', 'Tomás', 'Camila', 'Matías', 'Agustina', 'Franco', 'Julieta', 'Bruno', 'Martina', 'Joaquín', 'Lucía', 'Ignacio', 'Carolina', 'Emiliano'];
const APELLIDO = ['Pérez', 'Gómez', 'Fernández', 'López', 'Díaz', 'Romero', 'Sosa', 'Torres', 'Ruiz', 'Medina', 'Castro', 'Vera', 'Molina', 'Paz', 'Aguirre', 'Ramírez', 'Silva'];

// ─── El negocio y sus cuentas ────────────────────────────────────────────────

async function negocioPropio(direccion: string): Promise<string | null> {
  const b = await prisma.business.findUnique({
    where: { subdomain: direccion },
    select: { id: true, industry: true, isTest: true, members: { where: { email: DUENO, role: { name: 'owner' } }, select: { id: true } } },
  });
  if (!b) return null;
  if (b.industry !== 'pos' || !b.isTest || b.members.length !== 1) throw new Error(`La dirección ${direccion} es de otro negocio (${b.id}). No se tocó nada.`);
  return b.id;
}

/**
 * El hash con el que la cuenta ya entra a los demás negocios de prueba: dos espacios son de la misma persona si comparten
 * correo y hash (src/auth/espacios.ts), así que se copia. Con la contraseña en el .env, el que le corresponda.
 */
async function hashDe(email: string, password: string | undefined, falta: string): Promise<string> {
  const hay = await prisma.member.findMany({ where: { email, passwordHash: { not: null }, business: { deletedAt: null } }, orderBy: { createdAt: 'asc' }, select: { passwordHash: true, business: { select: { isTest: true, industry: true } } } });
  const distintos = [...new Set([...hay.filter((m) => m.business.isTest), ...hay].map((m) => m.passwordHash!))];
  if (!password) { if (distintos[0]) return distintos[0]; throw new Error(falta); }
  for (const h of distintos) if (await argon2.verify(h, password)) return h;
  return argon2.hash(password, { type: argon2.argon2id });
}

/** La misma regla que el alta desde Superadmin (platform/alta-directa.ts): solo se suma a una cuenta de dueño confirmada. */
async function hashDelPiloto(): Promise<string> {
  const suyas = await prisma.member.findMany({
    where: { email: { equals: DUENO, mode: 'insensitive' } }, orderBy: { createdAt: 'asc' },
    select: { passwordHash: true, emailVerified: true, hasTempPassword: true, status: true, readOnly: true, role: { select: { name: true } }, business: { select: { deletedAt: true } } },
  });
  const cuenta = suyas.find((m) => m.passwordHash && m.emailVerified && !m.hasTempPassword && m.status === 'ACTIVE' && !m.readOnly && m.role.name === 'owner' && !m.business.deletedAt);
  if (suyas.length && !cuenta) throw new Error('Ese correo ya está en un negocio, pero no como dueño confirmado: no se le puede sumar otro. No se tocó nada.');
  console.log(cuenta ? 'La cuenta ya existía: entra con su contraseña de siempre.' : 'La cuenta es nueva: elige su contraseña con «¿Olvidaste tu contraseña?».');
  return cuenta?.passwordHash ?? argon2.hash(randomBytes(32).toString('base64url'), { type: argon2.argon2id });
}

/** Un año de cortesía, como la barbería piloto de Turnos. */
async function cortesia(businessId: string) {
  const ahora = new Date();
  const datos = {
    origin: 'COMP' as const, status: 'ACTIVE' as const, planActive: true, plan: 'standard', nextPlan: null, amount: 0,
    currentPeriodStart: ahora, currentPeriodEnd: new Date(ahora.getFullYear() + 1, ahora.getMonth(), ahora.getDate()), grantReason: MOTIVO, cancelledAt: null,
  };
  await prisma.subscription.upsert({ where: { businessId }, update: datos, create: { businessId, ...datos } });
}

async function negocio(n: NegocioPos, hash: { dueno: string; caja: string | null }, permisos: Map<string, string>) {
  const direccion = slugDe(n.rubro);
  let businessId = await negocioPropio(direccion);
  if (!businessId) {
    businessId = await prisma.$transaction(async (tx) => {
      const nuevo = await tx.business.create({ data: { name: n.nombre, industry: 'pos', subrubros: [n.rubro], subdomain: direccion, mode: 'FULL', isActive: true, isTest: true, ...(PILOTO ? { hiddenFromSearch: true, hiddenFromSearchReason: MOTIVO } : {}) } });
      const rol = await tx.role.create({ data: { businessId: nuevo.id, name: 'owner', color: '#3B82F6', isDefault: true } });
      await tx.member.create({ data: { businessId: nuevo.id, name: n.equipo[0], email: DUENO, roleId: rol.id, status: 'ACTIVE', passwordHash: hash.dueno, emailVerified: true } });
      return nuevo.id;
    }, { timeout: 30_000 });
  }
  const id = businessId;
  await prisma.business.update({
    where: { id },
    data: { name: n.nombre, subrubros: [n.rubro], isActive: true, tutorial: { variante: 'checklist', fase: 'terminado', etapa: 2, paso: 0, hechas: [], minimizado: false } },
  });
  const principal = (await prisma.branch.findFirst({ where: { businessId: id, isDefault: true }, select: { id: true } }))
    ?? (await prisma.branch.create({ data: { businessId: id, name: 'Principal', isDefault: true }, select: { id: true } }));
  await prisma.branch.update({ where: { id: principal.id }, data: { address: n.direccion, isActive: true } });

  const miembros: { id: string; nombre: string }[] = [];
  for (const [i, nombre] of n.equipo.entries()) {
    const rol = i === 0 ? { name: 'owner', color: '#3B82F6', permisos: PERMISSIONS.map((p) => p.code) } : { name: 'empleado', color: '#10B981', permisos: ['pos.sell'] };
    const { id: roleId } = (await prisma.role.findFirst({ where: { businessId: id, name: rol.name }, select: { id: true } }))
      ?? (await prisma.role.create({ data: { businessId: id, name: rol.name, color: rol.color, isDefault: true }, select: { id: true } }));
    await prisma.rolePermission.createMany({ data: rol.permisos.flatMap((c) => (permisos.has(c) ? [{ roleId, permissionId: permisos.get(c)! }] : [])), skipDuplicates: true });
    // Entra con contraseña quien atiende primero; los demás están para que haya más de un nombre en los reportes.
    const email = i === 0 ? DUENO : i === 1 ? CAJA : `caja${i}@pos-prueba.invalid`;
    const datos = { name: nombre, roleId, status: 'ACTIVE' as const, passwordHash: i === 0 ? hash.dueno : i === 1 ? hash.caja : null, emailVerified: true, hasTempPassword: false };
    const m = await prisma.member.upsert({ where: { businessId_email: { businessId: id, email } }, update: datos, create: { businessId: id, email, ...datos }, select: { id: true } });
    miembros.push({ id: m.id, nombre });
  }
  await prisma.businessConfig.upsert({ where: { businessId: id }, update: {}, create: { businessId: id, acceptsMercadopago: false, acceptsCash: true, acceptsTransfer: true, acceptsPickup: false } });
  await prisma.storefrontConfig.upsert({ where: { businessId: id }, update: { storeName: n.nombre }, create: { businessId: id, storeName: n.nombre, colorMode: 'light' } });
  await prisma.notificationConfig.upsert({ where: { businessId: id }, update: {}, create: { businessId: id, matrix: {} } });
  if (PILOTO) await cortesia(id);
  return { id, principal: principal.id, miembros };
}

/** Deja el negocio como recién abierto. Las sucursales de más y las conexiones de cobro también se van. */
async function vaciar(businessId: string, principal: string) {
  const suyo = { where: { businessId } };
  await prisma.posConfig.updateMany({ ...suyo, data: { varianteLibreId: null } });
  await prisma.posCobro.deleteMany(suyo);
  await prisma.posDevolucion.deleteMany(suyo);
  await prisma.posDocumento.deleteMany(suyo);
  await prisma.posFiadoMovimiento.deleteMany(suyo);
  await prisma.posFiadoCuenta.deleteMany(suyo);
  await prisma.stockMovement.deleteMany(suyo);
  await prisma.posVenta.deleteMany(suyo);
  await prisma.order.deleteMany(suyo);
  await prisma.posCaja.deleteMany(suyo);
  await prisma.posLote.deleteMany(suyo);
  await prisma.posEntrada.deleteMany(suyo);
  await prisma.posGasto.deleteMany(suyo);
  await prisma.posPase.deleteMany(suyo);
  await prisma.posPromo.deleteMany(suyo);
  await prisma.posCupon.deleteMany(suyo);
  await prisma.product.deleteMany(suyo);
  await prisma.category.deleteMany(suyo);
  await prisma.supplier.deleteMany(suyo);
  await prisma.customer.deleteMany(suyo);
  await prisma.branch.deleteMany({ where: { businessId, id: { not: principal } } });
}

// ─── Seis semanas de uso ─────────────────────────────────────────────────────

interface Variante {
  id: string; productId: string; nombre: string; detalle: string | null; categoryId: string; categoria: string; proveedor: string | null;
  precio: number; costo: number; unidad: 'KG' | 'M' | null; x: Extras;
  /** En lo que se guarda: milésimas si va por kilo o por metro. null: no se le lleva. */
  stock: number | null; base: number; minimo: number;
  peso: number; lotes: { vence: string; cantidad: number }[];
  /** Se dejó de reponer: para que haya algo por debajo del mínimo. */
  olvidada: boolean;
}
interface CajaAbierta { id: string; puesto: string; efectivo: number; inicial: number }
interface Vendida { op: OpVenta; orderId: string; numero: number; items: { id: string; r: Renglon; variantId: string; concepto: boolean }[]; salen: Map<string, number>; vuelven: Map<string, number>; caja: CajaAbierta; tocada: boolean }

const UN_LOTE = 1000;

async function armar(n: NegocioPos, indice: number, b: { id: string; principal: string; miembros: { id: string; nombre: string }[] }) {
  const businessId = b.id;
  const modulos = modulosDe([n.rubro]);
  const tiene = (m: ModuloPos) => modulos.includes(m);
  const hoy = hoyArgentina();
  const ahora = Date.now();
  const r = azar(Math.floor(Date.parse(`${hoy}T00:00:00Z`) / 86_400_000) * 100 + indice);
  const uno = <T>(lista: readonly T[]): T => lista[Math.floor(r() * lista.length)];
  const dueno = b.miembros[0].id;

  const filas = {
    category: [] as Prisma.CategoryCreateManyInput[], supplier: [] as Prisma.SupplierCreateManyInput[], customer: [] as Prisma.CustomerCreateManyInput[],
    product: [] as Prisma.ProductCreateManyInput[], productOption: [] as Prisma.ProductOptionCreateManyInput[], productOptionValue: [] as Prisma.ProductOptionValueCreateManyInput[],
    productVariant: [] as Prisma.ProductVariantCreateManyInput[], variantOptionValue: [] as Prisma.VariantOptionValueCreateManyInput[], posVariante: [] as Prisma.PosVarianteCreateManyInput[],
    variantStock: [] as Prisma.VariantStockCreateManyInput[], posPromo: [] as Prisma.PosPromoCreateManyInput[], posCupon: [] as Prisma.PosCuponCreateManyInput[], posFiadoCuenta: [] as Prisma.PosFiadoCuentaCreateManyInput[],
    posCaja: [] as Prisma.PosCajaCreateManyInput[], posCajaMovimiento: [] as Prisma.PosCajaMovimientoCreateManyInput[], order: [] as Prisma.OrderCreateManyInput[], orderItem: [] as Prisma.OrderItemCreateManyInput[],
    payment: [] as Prisma.PaymentCreateManyInput[], orderStatusHistory: [] as Prisma.OrderStatusHistoryCreateManyInput[], posVenta: [] as Prisma.PosVentaCreateManyInput[], posFiadoMovimiento: [] as Prisma.PosFiadoMovimientoCreateManyInput[],
    posDocumento: [] as Prisma.PosDocumentoCreateManyInput[], posDevolucion: [] as Prisma.PosDevolucionCreateManyInput[], stockMovement: [] as Prisma.StockMovementCreateManyInput[], posLote: [] as Prisma.PosLoteCreateManyInput[],
    posEntrada: [] as Prisma.PosEntradaCreateManyInput[], posGasto: [] as Prisma.PosGastoCreateManyInput[], posPase: [] as Prisma.PosPaseCreateManyInput[],
  };

  // ── Lo que vende ──
  const primero = sumarDias(hoy, -DIAS_ATRAS);
  const apertura = instante(primero, 6 * 60);
  const proveedores = new Map<string, string>();
  const variantes: Variante[] = [];
  let codigo = 0;
  let enBalanza = 0;
  for (const [position, c] of n.categorias.entries()) {
    const categoryId = randomUUID();
    filas.category.push({ id: categoryId, businessId, name: c.nombre, slug: slug(c.nombre), position });
    if (c.proveedor && !proveedores.has(c.proveedor)) {
      const id = randomUUID();
      proveedores.set(c.proveedor, id);
      const k = proveedores.size;
      filas.supplier.push({ id, businessId, name: c.proveedor, contact: `${PILA[(indice * 3 + k) % PILA.length]} ${APELLIDO[(indice * 5 + k) % APELLIDO.length]}`, phone: `11 0000-9${String(indice).padStart(2, '0')}${k}` });
    }
    for (const [nombre, precio, costo, stock, x = {}] of c.productos) {
      const productId = randomUUID();
      const unidad = x.u ?? null;
      filas.product.push({ id: productId, businessId, name: nombre, basePrice: precio, cost: costo, status: 'DRAFT', categoryId, unidadMedida: unidad, createdAt: apertura });
      const opciones = ([['Talle', x.talles], ['Color', x.colores]] as const).flatMap(([name, valores], i) => {
        if (!valores) return [];
        const optionId = randomUUID();
        filas.productOption.push({ id: optionId, productId, name, position: i });
        return [valores.map((value, position) => { const id = randomUUID(); filas.productOptionValue.push({ id, optionId, value, position }); return { id, value }; })];
      });
      // Una variante por combinación de talle y color; sin ellos, una sola.
      const combinaciones = opciones.reduce<{ id: string; value: string }[][]>((t, valores) => t.flatMap((a) => valores.map((v) => [...a, v])), [[]]);
      for (const [i, combinacion] of combinaciones.entries()) {
        const id = randomUUID();
        const porBalanza = tiene('balanza') && unidad === 'KG';
        const base = stock === null ? 0 : stock * (unidad ? 1000 : 1);
        filas.productVariant.push({ id, productId, price: precio, cost: costo, isDefault: !combinacion.length, barcode: porBalanza ? String(++enBalanza) : codigoPropio(indice * 1000 + ++codigo), createdAt: new Date(apertura.getTime() + i) });
        for (const v of combinacion) filas.variantOptionValue.push({ variantId: id, optionValueId: v.id });
        variantes.push({
          id, productId, nombre, detalle: combinacion.map((v) => v.value).join(' / ') || null, categoryId, categoria: c.nombre, proveedor: c.proveedor, precio, costo, unidad, x,
          stock: stock === null ? null : 0, base, minimo: stock === null ? 0 : Math.max(1, Math.round(base * 0.25)), peso: (x.pop ?? 3) / combinaciones.length, lotes: [], olvidada: stock !== null && r() < 0.07,
        });
      }
    }
  }
  const porNombre = (nombre: string) => variantes.find((v) => v.nombre === nombre) ?? (() => { throw new Error(`${n.nombre}: no hay «${nombre}».`); })();
  const porId = new Map(variantes.map((v) => [v.id, v]));
  for (const { id, x } of variantes) {
    if (!x.mayor && !x.docena && !x.bulto && !x.envase && !x.serie && !x.suelto) continue;
    filas.posVariante.push({
      variantId: id, businessId, precioMayor: x.mayor ?? null, precioDocena: x.docena ?? null, bultoUnidades: x.bulto?.[0] ?? null, bultoPrecio: x.bulto?.[1] ?? null, envase: x.envase ?? null, pideSerie: x.serie ?? false,
      sueltoId: x.suelto ? porNombre(x.suelto[0]).id : null, sueltoMilesimas: x.suelto ? x.suelto[1] * 1000 : null,
    });
  }
  // La variante escondida de los renglones de importe libre, como la crea el servicio.
  const libre = { producto: randomUUID(), variante: randomUUID() };
  filas.product.push({ id: libre.producto, businessId, name: 'Importe libre', basePrice: 0, status: 'DRAFT', deletedAt: apertura });
  filas.productVariant.push({ id: libre.variante, productId: libre.producto, price: 0, isDefault: true, isActive: false });

  const promos: Promo[] = (n.promos ?? []).map((p) => ({
    id: randomUUID(), nombre: p.nombre, lleva: p.lleva, paga: p.paga, descuento: p.descuento ?? 100, combina: p.combina ?? false, desde: null, hasta: null, dias: p.dias ?? [], activa: true,
    variantes: (p.productos ?? []).map((x) => porNombre(x).id), categorias: (p.categorias ?? []).map((x) => filas.category.find((c) => c.name === x)!.id!),
  }));
  filas.posPromo.push(...promos.map(({ id, nombre, lleva, paga, descuento, combina, variantes: v, categorias, dias }) => ({ id, businessId, nombre, lleva, paga, descuento, combina, variantes: v, categorias, dias })));
  const cupon = n.cupon && { id: randomUUID(), codigo: n.cupon.codigo, porcentaje: n.cupon.porcentaje ?? null, monto: n.cupon.monto ?? null, minimo: n.cupon.minimo ?? 0 };
  if (cupon) filas.posCupon.push({ id: cupon.id, businessId, codigo: cupon.codigo, porcentaje: cupon.porcentaje, monto: cupon.monto, minimo: cupon.minimo || null });

  // ── Sus clientes ──
  const redondear = (monto: number, a: number) => Math.max(a, Math.round(monto / a) * a);
  const clientes = Array.from({ length: 14 }, (_, i) => {
    const k = i + indice * 5;
    const id = randomUUID();
    const [firstName, lastName] = [PILA[k % PILA.length], APELLIDO[k % APELLIDO.length]];
    filas.customer.push({ id, businessId, firstName, lastName, phone: `11 0000-${String(1000 + indice * 20 + i)}`, createdAt: apertura });
    const limite = tiene('fiado') && i < 6 ? [30_000, 50_000, 80_000, 100_000, 150_000, 200_000][i] : null;
    if (limite) filas.posFiadoCuenta.push({ customerId: id, businessId, limite });
    return { id, nombre: `${firstName} ${lastName}`, telefono: `11 0000-${String(1000 + indice * 20 + i)}`, limite, debe: 0 };
  });

  // ── El stock ──
  const mover = (v: Variante, cantidad: number, type: 'ENTRADA' | 'SALIDA' | 'AJUSTE', reason: string, createdAt: Date, mas: { orderId?: string; supplierId?: string; createdBy?: string; vence?: string } = {}) => {
    if (cantidad > 0 && type === 'ENTRADA' && v.stock !== null) v.lotes = quedaDeCada(v.stock, v.lotes.map((l, i) => ({ ...l, id: String(i) }))).filter((l) => l.queda > 0).map((l) => ({ vence: l.vence, cantidad: l.queda }));
    if (v.stock !== null) v.stock += cantidad;
    if (mas.vence) v.lotes.push({ vence: mas.vence, cantidad });
    filas.stockMovement.push({ businessId, branchId: b.principal, variantId: v.id, type, quantity: cantidad, reason: reason.slice(0, 160), orderId: mas.orderId, supplierId: mas.supplierId, createdBy: mas.createdBy ?? dueno, createdAt });
  };
  for (const v of variantes) {
    if (v.stock === null || !v.base) continue;
    mover(v, v.base, 'ENTRADA', 'Carga inicial', apertura, v.x.vence ? { vence: sumarDias(primero, Math.max(2, Math.round(v.x.vence * (0.5 + r() * 0.5)))) } : {});
  }
  const redondeoDe = (v: Variante) => (v.unidad === 'KG' ? 500 : v.unidad === 'M' ? 10_000 : v.x.bulto?.[0] ?? 1);

  // El depósito del súper: guarda lo pesado y una vez pasó mercadería al salón.
  const deposito = n.rubro === 'super' ? { id: randomUUID(), stock: new Map<string, number>() } : null;
  if (deposito) for (const v of variantes.filter((x) => x.categoria === 'Almacén' || x.categoria === 'Bebidas').slice(0, 9)) {
    deposito.stock.set(v.id, v.base * 2);
    filas.stockMovement.push({ businessId, branchId: deposito.id, variantId: v.id, type: 'ENTRADA', quantity: v.base * 2, reason: 'Carga inicial', createdBy: dueno, createdAt: apertura });
  }

  // ── Las operaciones ──
  let numero = 0;
  const vendidas: Vendida[] = [];
  const documentos: { op: OpDocumento; estado: 'PENDIENTE' | 'HECHO' | 'CANCELADO'; caja: CajaAbierta | null; cuando: number | null }[] = [];
  const pasar = <T>(cruda: unknown): T => leerOperacion(cruda) as T;

  /** Las filas que deja PosOperacionesService.venta(). */
  const guardar = (op: OpVenta, caja: CajaAbierta): Vendida => {
    const orderId = randomUUID();
    const num = ++numero;
    const salen = new Map<string, number>();
    const vuelven = new Map<string, number>();
    for (const x of op.renglones) if (x.varianteId && porId.get(x.varianteId)!.stock !== null) salen.set(x.varianteId, (salen.get(x.varianteId) ?? 0) + (x.medida?.milesimas ?? x.cantidad));
    for (const x of op.devueltos) if (x.varianteId && porId.get(x.varianteId)!.stock !== null) vuelven.set(x.varianteId, (vuelven.get(x.varianteId) ?? 0) + x.cantidad);
    const avisos = [...salen].some(([id, cuanto]) => porId.get(id)!.stock! < cuanto) ? ['stock'] : [];
    const memberId = op.miembroId!;
    filas.order.push({
      id: orderId, businessId, branchId: b.principal, customerId: op.clienteId, orderNumber: num, channel: 'POS', origin: 'MANUAL', status: 'COMPLETED', subtotal: op.subtotal,
      discountTotal: sumar(op.descuento, op.cupon?.monto ?? 0, ...op.promos.map((p) => p.monto)), total: op.total, createdAt: op.fecha,
    });
    const items = op.renglones.map((x) => ({ id: randomUUID(), r: x, variantId: x.varianteId ?? libre.variante, concepto: !x.varianteId }));
    filas.orderItem.push(...items.map(({ id, r: x, variantId, concepto }) => ({
      id, orderId, variantId, productName: x.nombre, variantLabel: x.detalle, quantity: x.cantidad, unitPrice: x.precio, discountAmount: x.promo, isConcept: concepto,
      medidaUnidad: x.medida?.unidad, medidaMilesimas: x.medida?.milesimas, medidaPrecio: x.medida?.precio, notes: x.serie,
    })));
    for (const p of op.pagos) {
      filas.payment.push({ businessId, orderId, method: p.metodo, status: 'APPROVED', amount: p.monto, channel: 'POS', paidAt: op.fecha, verifiedBy: memberId, verifiedAt: op.fecha, createdAt: op.fecha });
      if (p.metodo === 'CASH') caja.efectivo += aCentavos(p.monto);
    }
    filas.orderStatusHistory.push({ orderId, status: 'COMPLETED', createdAt: op.fecha });
    filas.posVenta.push({
      id: op.id, businessId, orderId, cajaId: caja.id, memberId, fecha: op.fecha, sinConexion: op.sinConexion, recibido: op.recibido, fiado: op.fiado, avisos, promos: op.promos.map((p) => ({ ...p })), sena: op.sena, cambio: op.cambio,
      devueltos: op.devueltos.map((d) => ({ ...d })), cuponId: op.cupon?.id ?? null, cuponCodigo: op.cupon?.codigo ?? null, cuponMonto: op.cupon?.monto ?? 0,
    });
    if (op.fiado > 0) {
      filas.posFiadoMovimiento.push({ id: randomUUID(), businessId, customerId: op.clienteId!, tipo: 'CARGO', monto: op.fiado, orderId, cajaId: caja.id, fecha: op.fecha, memberId });
      clientes.find((c) => c.id === op.clienteId)!.debe += aCentavos(op.fiado);
    }
    for (const [id, cuanto] of vuelven) mover(porId.get(id)!, cuanto, 'ENTRADA', `Cambio en la venta #${num}`, op.fecha, { orderId, createdBy: memberId });
    for (const [id, cuanto] of salen) mover(porId.get(id)!, -cuanto, 'SALIDA', `Venta #${num}`, op.fecha, { orderId, createdBy: memberId });
    const v: Vendida = { op, orderId, numero: num, items, salen, vuelven, caja, tocada: false };
    vendidas.push(v);
    return v;
  };

  /** Uno al azar, más seguido lo que más se vende. Solo de lo que hay. */
  const elegir = (sirve: (v: Variante) => boolean = () => true): Variante | null => {
    const hay = variantes.filter((v) => (v.stock === null || v.stock > 0) && sirve(v));
    let x = r() * hay.reduce((t, v) => t + v.peso, 0);
    for (const v of hay) if ((x -= v.peso) <= 0) return v;
    return hay[hay.length - 1] ?? null;
  };

  const renglonDe = (v: Variante, mayor: boolean): Renglon | null => {
    const precio = mayor && v.x.mayor ? v.x.mayor : v.precio;
    const base = { varianteId: v.id, nombre: v.nombre, detalle: v.detalle, promo: 0, medida: null as Medida | null, serie: null as string | null };
    if (v.unidad) {
      const pedido = uno(n.medidas ?? [1]) * (mayor ? 4 : 1) * 1000;
      // Lo que va por kilo casi nunca da justo, y a veces se pide por plata: «dame $5.000 de asado».
      const porImporte = v.unidad === 'KG' && !mayor && r() < 0.15 ? uno([2000, 3000, 5000, 8000, 10_000]) : 0;
      const milesimas = porImporte ? milesimasDe(porImporte, precio) : v.unidad === 'M' ? pedido : Math.round(pedido * (0.96 + r() * 0.08));
      if (v.stock !== null && v.stock < milesimas) return null;
      return { ...base, cantidad: 1, precio: porImporte || importeDe(precio, milesimas), medida: { unidad: v.unidad, milesimas, precio } };
    }
    const azarCantidad = r();
    let cantidad = v.x.serie || v.x.talles ? 1 : precio > 15_000 ? (azarCantidad < 0.92 ? 1 : 2) : azarCantidad < 0.62 ? 1 : azarCantidad < 0.87 ? 2 : azarCantidad < 0.95 ? 3 : 4;
    if (v.x.docena) cantidad = azarCantidad < 0.3 ? 12 : azarCantidad < 0.36 ? 24 : 1 + Math.floor(r() * 7);
    if (v.x.bulto && azarCantidad < 0.14) cantidad = v.x.bulto[0];
    if (v.base >= 500 && !v.unidad) cantidad = uno([10, 20, 30, 50, 100]);
    if (mayor && v.x.mayor) cantidad = Math.max(cantidad, 6);
    if (v.stock !== null) cantidad = Math.min(cantidad, v.stock);
    // El principio de un IMEI de verdad nunca son ceros: estos no son de ningún aparato.
    return cantidad < 1 ? null : { ...base, cantidad, precio, serie: v.x.serie ? `000000${String(Math.floor(r() * 1e9)).padStart(9, '0')}` : null };
  };

  const cobrar = (total: number, hora: number): { metodo: Metodo; monto: number }[] => {
    if (total <= 0) return [];
    const x = r();
    if (x > 0.97 && total > 6000) { const enMano = redondear(total * 0.4, 1000); return [{ metodo: 'CASH', monto: enMano }, { metodo: 'QR', monto: sumar(total, -enMano) }]; }
    const caro = total > 60_000 ? 0.25 : 0;
    const metodo: Metodo = x < 0.4 - caro ? 'CASH' : x < 0.62 - caro ? 'QR' : x < 0.8 ? 'DEBIT_CARD' : x < 0.9 + (hora > 18 ? 0.02 : 0) ? 'TRANSFER' : 'CREDIT_CARD';
    return [{ metodo, monto: total }];
  };
  /** Con qué billetes paga. */
  const conCuanto = (enMano: number): number | null => (enMano <= 0 || r() < 0.35 ? null : ([1000, 2000, 5000, 10_000, 20_000].map((x) => Math.ceil(enMano / x) * x).find(() => r() < 0.45) ?? Math.ceil(enMano / 20_000) * 20_000));

  const vender = (dia: string, minuto: number, caja: CajaAbierta) => {
    const fecha = instante(dia, minuto);
    const mayor = tiene('mayor') && r() < 0.07;
    let renglones: Renglon[] = [];
    const cuantos = Math.max(1, Math.round(n.renglones * (0.35 + r() * 1.4)));
    for (let i = 0; i < cuantos; i++) {
      const v = elegir((x) => !renglones.some((y) => y.varianteId === x.id) && (!mayor || !!x.x.mayor));
      const nuevo = v && renglonDe(v, mayor);
      if (nuevo) renglones.push(nuevo);
    }
    if (!renglones.length) return;
    const vigentes = promos.filter((p) => estaVigente(p, { fecha: dia, semana: diaSemana(dia) }));
    const escalas = renglones.flatMap(({ varianteId }) => { const { id, nombre, x } = porId.get(varianteId!)!; return escalasDe({ id, nombre, docena: x.docena, bulto: x.bulto && { unidades: x.bulto[0], precio: x.bulto[1] } }); });
    const hechas = mayor ? { porRenglon: renglones.map(() => 0), promos: [] } : aplicarPromos(renglones, vigentes, (id) => porId.get(id)?.categoryId ?? null, escalas);
    renglones = renglones.flatMap((x, i) => {
      const envase = tiene('envases') ? porId.get(x.varianteId!)!.x.envase : undefined;
      return [{ ...x, promo: hechas.porRenglon[i] }, ...(envase && r() < 0.35 ? [{ varianteId: null, nombre: `Envase de ${x.nombre}`, detalle: null, cantidad: x.cantidad, precio: envase, promo: 0, medida: null, serie: null }] : [])];
    });
    if (n.rubro === 'kiosco' && r() < 0.03) renglones.push({ varianteId: null, nombre: 'Carga virtual', detalle: null, cantidad: 1, precio: uno([1000, 2000, 5000]), promo: 0, medida: null, serie: null });

    const conPromos = sumar(...renglones.map((x) => aPesos(aCentavos(x.precio) * x.cantidad)), ...hechas.promos.map((p) => -p.monto));
    // El descuento a mano lo hace el dueño: quien solo vende no puede.
    const descuento = r() < 0.03 && conPromos > 4000 ? redondear(conPromos * uno([0.05, 0.1]), 100) : 0;
    const base = sumar(conPromos, -descuento);
    const usaCupon = cupon && !descuento && base >= cupon.minimo && r() < 0.05 ? { id: cupon.id, codigo: cupon.codigo, monto: descuentoDelCupon(cupon, base) } : null;
    const total = sumar(base, -(usaCupon?.monto ?? 0));

    let clienteId = r() < 0.18 ? uno(clientes).id : null;
    let fiado = 0;
    if (tiene('fiado') && !descuento && !usaCupon && r() < 0.09) {
      const fia = uno(clientes.filter((c) => c.limite));
      if (fia.debe + aCentavos(total) <= aCentavos(fia.limite!)) { clienteId = fia.id; fiado = total; }
    }
    // En ropa, a veces vienen a cambiar algo que se llevaron.
    let devueltos: { varianteId: string | null; nombre: string; detalle: string | null; cantidad: number; precio: number }[] = [];
    if (tiene('cambios') && !fiado && r() < 0.09) {
      const antes = vendidas.slice(-60).filter((v) => !v.tocada && !v.op.promos.length && !v.op.descuento && v.op.renglones[0].varianteId && v.op.renglones[0].cantidad === 1);
      if (antes.length) { const v = uno(antes); v.tocada = true; const { varianteId, nombre, detalle, precio } = v.op.renglones[0]; devueltos = [{ varianteId, nombre, detalle, cantidad: 1, precio }]; }
    }
    const vale = sumar(...devueltos.map((d) => d.precio));
    const cambio = Math.min(vale, total);
    const pagos = fiado ? [] : cobrar(sumar(total, -cambio), minuto / 60);
    const op = pasar<OpVenta>({
      tipo: 'venta', id: randomUUID(), fecha: fecha.toISOString(), miembroId: descuento ? dueno : uno(b.miembros).id, puesto: caja.puesto, cajaId: caja.id, sinConexion: r() < 0.02,
      clienteId, renglones, promos: hechas.promos, descuento, cupon: usaCupon, pagos, fiado, devueltos, cambio, recibido: conCuanto(pagos.find((p) => p.metodo === 'CASH')?.monto ?? 0),
    });
    guardar(op, caja);
    if (vale > cambio) deCaja(caja, 'RETIRO', sumar(vale, -cambio), 'Diferencia de un cambio', fecha, op.miembroId!);
  };

  const deCaja = (caja: CajaAbierta, tipo: 'INGRESO' | 'RETIRO', monto: number, concepto: string, fecha: Date, memberId = dueno) => {
    filas.posCajaMovimiento.push({ id: randomUUID(), businessId, cajaId: caja.id, tipo, monto, concepto, fecha, memberId });
    caja.efectivo += aCentavos(monto) * (tipo === 'INGRESO' ? 1 : -1);
  };

  /** Se anula entera, con la misma caja: las filas de PosService.anular(). */
  const anular = (v: Vendida, fecha: Date) => {
    if (v.tocada || v.op.documentoId || v.op.devueltos.length) return;
    v.tocada = true;
    Object.assign(filas.posVenta.find((x) => x.id === v.op.id)!, { anuladaEn: fecha, anuladaPorId: dueno, anuladaEnCajaId: v.caja.id });
    filas.order.find((o) => o.id === v.orderId)!.status = 'CANCELLED';
    filas.orderStatusHistory.push({ orderId: v.orderId, status: 'CANCELLED', createdAt: fecha });
    for (const p of filas.payment) if (p.orderId === v.orderId) { p.status = 'REFUNDED'; if (p.method === 'CASH') v.caja.efectivo -= aCentavos(Number(p.amount)); }
    for (const [id, cuanto] of v.salen) mover(porId.get(id)!, cuanto, 'ENTRADA', `Anulación de la venta #${v.numero}`, fecha, { orderId: v.orderId });
    if (v.op.fiado > 0) {
      filas.posFiadoMovimiento.push({ id: randomUUID(), businessId, customerId: v.op.clienteId!, tipo: 'ANULACION', monto: -v.op.fiado, orderId: v.orderId, cajaId: v.caja.id, fecha, memberId: dueno });
      clientes.find((c) => c.id === v.op.clienteId)!.debe -= aCentavos(v.op.fiado);
    }
  };

  /** Vuelve una unidad de una venta de días antes: las filas de PosDevolucionesService. */
  const devolver = (fecha: Date, caja: CajaAbierta) => {
    const sirven = vendidas.slice(-150, -20).filter((v) => !v.tocada && !v.op.fiado && !v.op.descuento && !v.op.cupon && !v.op.devueltos.length && !v.op.documentoId);
    if (!sirven.length) return;
    const v = uno(sirven);
    const item = v.items.find((i) => !i.concepto && !i.r.medida && !i.r.promo);
    if (!item || aCentavos(item.r.precio) > caja.efectivo) return;
    v.tocada = true;
    const x = porId.get(item.variantId)!;
    const repone = r() < 0.7;
    filas.posDevolucion.push({
      id: randomUUID(), businessId, ventaId: v.op.id, cajaId: caja.id, memberId: dueno, monto: item.r.precio, metodo: 'CASH', fiado: 0, repone, fecha,
      renglones: [{ itemId: item.id, varianteId: item.variantId, nombre: item.r.nombre, detalle: item.r.detalle, cantidad: 1, importe: item.r.precio, milesimas: null }],
    });
    caja.efectivo -= aCentavos(item.r.precio);
    if (x.stock === null) return;
    mover(x, 1, 'ENTRADA', `Devolución de la venta #${v.numero}`, fecha, { orderId: v.orderId });
    if (!repone) mover(x, -1, 'AJUSTE', `Merma: devolución de la venta #${v.numero}`, fecha);
  };

  // ── Encargos y presupuestos ──
  const documento = (clase: 'ENCARGO' | 'PRESUPUESTO', dia: string, minuto: number, caja: CajaAbierta) => {
    const c = uno(clientes);
    const deEncargo = ['Pastelería', 'Salado'];
    const renglones: Renglon[] = [];
    for (let i = 0; i < (clase === 'ENCARGO' ? 1 + Math.floor(r() * 2) : 2 + Math.floor(r() * 3)); i++) {
      const v = elegir((x) => !renglones.some((y) => y.varianteId === x.id) && (clase !== 'ENCARGO' || (deEncargo.includes(x.categoria) && !x.x.docena)) && !x.x.serie);
      const nuevo = v && renglonDe(v, false);
      if (nuevo && v.unidad === 'KG' && clase === 'ENCARGO') { const milesimas = uno([1000, 1500, 2000, 3000]); nuevo.precio = importeDe(v.precio, milesimas); nuevo.medida = { unidad: 'KG', milesimas, precio: v.precio }; }
      if (nuevo) renglones.push(nuevo);
    }
    if (!renglones.length) return;
    const total = sumar(...renglones.map((x) => aPesos(aCentavos(x.precio) * x.cantidad)));
    const enDias = 1 + Math.floor(r() * 5);
    const entrega = clase === 'ENCARGO' ? instante(sumarDias(dia, enDias), uno([11, 12, 17, 18, 19]) * 60) : null;
    const op = pasar<OpDocumento>({
      tipo: 'documento', id: randomUUID(), fecha: instante(dia, minuto).toISOString(), miembroId: uno(b.miembros).id, puesto: caja.puesto, cajaId: caja.id, clase, clienteId: c.id, nombre: c.nombre, telefono: c.telefono,
      nota: clase === 'ENCARGO' ? uno(['Sin azúcar', 'Escribir «Feliz cumple»', 'Lo retira la hermana', null, null]) : uno(['Precio de contado', 'Falta confirmar medidas', null, null]),
      renglones, descuento: 0, sena: clase === 'ENCARGO' && r() < 0.85 ? { metodo: uno(['CASH', 'TRANSFER', 'QR']), monto: redondear(total * 0.4, 500) } : null,
      entrega: entrega?.toISOString() ?? null, vence: clase === 'PRESUPUESTO' ? sumarDias(dia, 15) : null,
    });
    if (op.sena?.metodo === 'CASH') caja.efectivo += aCentavos(op.sena.monto);
    const x = r();
    // Qué va a pasar con él: casi todo encargo se retira; de los presupuestos, la mitad se concreta.
    const cuando = entrega ? entrega.getTime() : x < 0.5 ? instante(sumarDias(dia, 1 + Math.floor(r() * 6)), minuto).getTime() : null;
    documentos.push({ op, estado: clase === 'PRESUPUESTO' && x > 0.92 ? 'CANCELADO' : 'PENDIENTE', caja: op.sena ? caja : null, cuando });
  };
  const concretar = (desde: number, hasta: number, caja: CajaAbierta) => {
    for (const d of documentos) {
      if (d.estado !== 'PENDIENTE' || d.cuando === null || d.cuando < desde || d.cuando >= hasta) continue;
      if (d.op.renglones.some((x) => { const { stock } = porId.get(x.varianteId!)!; return stock !== null && stock < (x.medida?.milesimas ?? x.cantidad); })) continue;
      const sena = d.op.sena?.monto ?? 0;
      const pagos = cobrar(sumar(d.op.total, -sena), 12);
      const op = pasar<OpVenta>({
        tipo: 'venta', id: randomUUID(), fecha: new Date(d.cuando).toISOString(), miembroId: uno(b.miembros).id, puesto: caja.puesto, cajaId: caja.id, clienteId: d.op.clienteId, renglones: d.op.renglones, descuento: d.op.descuento,
        pagos, fiado: 0, documentoId: d.op.id, sena, recibido: null,
      });
      d.estado = 'HECHO';
      hechoEn.set(d.op.id, guardar(op, caja).orderId);
    }
  };
  const hechoEn = new Map<string, string>();

  // ── Lo que entra y lo que se pierde ──
  const entrada = (tipo: 'COMPRA' | 'DESPOSTE', dia: string, mas: Partial<Prisma.PosEntradaCreateManyInput>, renglones: Prisma.InputJsonValue, total: number, pagado: number, createdAt: Date) =>
    filas.posEntrada.push({ id: randomUUID(), businessId, branchId: b.principal, tipo, fecha: comoFecha(dia), total, pagado, renglones, memberId: dueno, createdAt, ...mas });

  const reponer = (dia: string, vuelta: number, cuando: Date) => {
    const faltanDias = Math.round((Date.parse(hoy) - Date.parse(dia)) / 86_400_000);
    for (const [k, [nombre, supplierId]] of [...proveedores].entries()) {
      if ((vuelta + k) % (n.rubro === 'verduleria' ? 2 : 3)) continue;
      const faltan = variantes.filter((v) => v.stock !== null && v.proveedor === nombre && v.stock < v.base * 0.6 && !(v.olvidada && faltanDias < 14));
      if (!faltan.length) continue;
      const renglones = faltan.map((v) => {
        const paso = redondeoDe(v);
        const cantidad = Math.max(paso, Math.ceil((v.base * 1.05 - v.stock!) / paso) * paso);
        const vence = v.x.vence ? sumarDias(dia, v.x.vence) : undefined;
        mover(v, cantidad, 'ENTRADA', `Compra a ${nombre}`, cuando, { supplierId, vence });
        return { varianteId: v.id, nombre: [v.nombre, v.detalle?.replace(' / ', ' ')].filter(Boolean).join(' '), unidad: v.unidad, cantidad: v.unidad ? cantidad / 1000 : cantidad, costo: v.costo, vence: vence ?? null };
      });
      const total = sumar(...renglones.map((x) => aPesos(Math.round(aCentavos(x.costo) * x.cantidad))));
      const x = r();
      const pagado = faltanDias > 12 || x < 0.6 ? total : x < 0.8 ? redondear(total / 2, 1000) : 0;
      entrada('COMPRA', dia, { supplierId, comprobante: `A 0001-${String(10_000 + Math.floor(r() * 80_000)).padStart(8, '0')}` }, renglones, total, Math.min(total, pagado), cuando);
    }
  };

  const despostar = (dia: string, cuando: Date) => {
    const d = n.desposte;
    if (!d) return;
    const suyas = variantes.filter((v) => v.categoria === d.categoria);
    if (suyas.reduce((t, v) => t + v.stock!, 0) > suyas.reduce((t, v) => t + v.base, 0) * 0.62) return;
    const kilos = Math.round(d.kilos * (0.94 + r() * 0.12) * 10) * 100;
    const cortes = Object.entries(d.rinde).map(([nombre, parte]) => ({ v: porNombre(nombre), milesimas: Math.round((kilos * parte * (0.95 + r() * 0.1)) / 50) * 50 }));
    const total = redondear((kilos / 1000) * d.costo, 100);
    const costos = costosPorKilo(total, cortes.map((c) => ({ milesimas: c.milesimas, precio: c.v.precio })));
    cortes.forEach((c, i) => { mover(c.v, c.milesimas, 'ENTRADA', `Desposte: ${d.nombre}`, cuando); c.v.costo = costos[i]; });
    entrada('DESPOSTE', dia, { nombre: d.nombre, milesimas: kilos }, cortes.map((c, i) => ({ varianteId: c.v.id, nombre: c.v.nombre, unidad: 'KG', cantidad: c.milesimas / 1000, costo: costos[i] })), total, total, cuando);
  };

  const abrirBolsas = (cuando: Date) => {
    for (const bolsa of variantes) {
      if (!bolsa.x.suelto || !bolsa.stock) continue;
      const suelto = porNombre(bolsa.x.suelto[0]);
      if (suelto.stock! > suelto.base * 0.35) continue;
      mover(bolsa, -1, 'AJUSTE', 'Se abrió para vender suelto', cuando);
      mover(suelto, bolsa.x.suelto[1] * 1000, 'ENTRADA', `Se abrió: ${bolsa.nombre}`, cuando);
    }
  };

  const tirarVencidos = (dia: string, cuando: Date) => {
    if (!tiene('venc') || dia >= sumarDias(hoy, -2)) return; // los de estos días quedan a la vista, para verlos en Vencimientos
    for (const v of variantes) {
      if (v.stock === null || !v.lotes.length) continue;
      const quedan = quedaDeCada(v.stock, v.lotes.map((l, i) => ({ ...l, id: String(i) })));
      const pasados = quedan.filter((l) => l.vence < dia && l.queda > 0).reduce((t, l) => t + l.queda, 0);
      v.lotes = quedan.filter((l) => l.vence >= dia && l.queda > 0).map((l) => ({ vence: l.vence, cantidad: l.queda }));
      if (pasados > 0) mover(v, -pasados, 'AJUSTE', 'Merma: Vencido', cuando);
    }
  };

  const mermar = (cuando: Date) => {
    if (!tiene('merma') || r() > 0.5) return;
    const v = elegir((x) => !x.x.serie && (x.unidad === 'KG' || x.precio < 6000) && x.categoria !== 'Bebidas');
    if (!v) return;
    const cantidad = v.unidad ? uno([200, 350, 500, 800, 1200]) : uno([1, 2, 3, 5]);
    if (v.stock !== null && v.stock < cantidad) return;
    mover(v, -cantidad, 'AJUSTE', `Merma: ${uno(n.mermas ?? ['Roto'])}`, cuando);
  };

  const gastar = (dia: string, cuando: Date) => {
    const delMes = Number(dia.slice(8));
    const fijos: [number, string, string, number][] = [
      [3, 'Sueldos', 'Sueldos del mes', (n.equipo.length - 1) * 850_000], [5, 'Alquiler', 'Local', n.alquiler], [10, 'Servicios', 'Internet', 42_000], [12, 'Servicios', 'Luz', redondear(n.alquiler * 0.22, 1000)], [20, 'Impuestos', 'Monotributo y tasas', redondear(n.alquiler * 0.3, 1000)],
    ];
    const suelto: [string, string, number] | null = r() < 0.16 ? uno<[string, string, number]>([['Insumos', 'Bolsas', 18_000], ['Insumos', 'Rollos para el ticket', 14_000], ['Limpieza', 'Artículos de limpieza', 16_000], ['Flete', 'Envío de mercadería', 25_000], ['Arreglos', 'Service de la heladera', 65_000]]) : null;
    for (const [categoria, detalle, monto] of [...fijos.filter(([d]) => d === delMes).map(([, ...x]) => x), ...(suelto ? [suelto] : [])]) if (monto) filas.posGasto.push({ businessId, fecha: comoFecha(dia), categoria, detalle, monto, memberId: dueno, createdAt: cuando });
  };

  // ── Día por día ──
  for (let i = 0; i <= DIAS_ATRAS; i++) {
    const dia = sumarDias(primero, i);
    const esHoy = dia === hoy;
    if (!esHoy && (n.cierra?.includes(diaSemana(dia)) || FERIADOS.has(dia.slice(5)))) continue;
    const abre = n.horario[0][0] * 60;
    const cierra = n.horario[n.horario.length - 1][1] * 60;
    const pasos: { minuto: number; hacer: () => void }[] = [];
    const en = (minuto: number, hacer: () => void) => pasos.push({ minuto, hacer });
    const cajas = new Map<string, CajaAbierta>();
    const caja = (puesto = '') => cajas.get(puesto) ?? cajas.get('')!;

    en(abre - 40, () => { tirarVencidos(dia, instante(dia, abre - 40)); });
    en(abre - 30, () => { if (i) reponer(dia, i, instante(dia, abre - 30)); });
    en(abre - 20, () => { despostar(dia, instante(dia, abre - 20)); });
    en(abre - 10, () => { abrirBolsas(instante(dia, abre - 10)); });
    en(abre + 90, () => { gastar(dia, instante(dia, abre + 90)); });
    for (const [k, puesto] of ['', ...(n.puestos ?? [])].entries()) {
      en(abre + k, () => {
        const c: CajaAbierta = { id: randomUUID(), puesto, efectivo: 0, inicial: uno([15_000, 20_000, 25_000, 30_000]) };
        c.efectivo = aCentavos(c.inicial);
        cajas.set(puesto, c);
        filas.posCaja.push({ id: c.id, businessId, branchId: b.principal, puesto, montoInicial: c.inicial, abiertaEn: instante(dia, abre + k), abiertaPorId: uno(b.miembros).id, createdAt: instante(dia, abre + k) });
      });
      if (r() < 0.45) en(cierra - 25 + k, () => {
        const c = cajas.get(puesto)!;
        const sobra = aPesos(c.efectivo) - c.inicial;
        if (sobra > 40_000) deCaja(c, 'RETIRO', Math.floor((sobra * 0.7) / 10_000) * 10_000, uno(['Retiro del dueño', 'Depósito en el banco', 'Pago a proveedor']), instante(dia, cierra - 25 + k));
      });
      if (r() < 0.08) en(abre + 60 + k, () => deCaja(cajas.get(puesto)!, 'INGRESO', 10_000, 'Cambio en billetes', instante(dia, abre + 60 + k)));
      // La de hoy queda abierta, para entrar y vender.
      if (!esHoy) en(cierra + 5 + k, () => {
        const c = cajas.get(puesto)!;
        const x = r();
        const falta = x < 0.78 ? 0 : x < 0.92 ? -uno([100, 200, 500, 1000, 1500]) : uno([100, 200, 500]);
        const cuando = instante(dia, cierra + 5 + k);
        Object.assign(filas.posCaja.find((f) => f.id === c.id)!, { cerradaEn: cuando, cerradaPorId: dueno, contado: Math.max(0, sumar(aPesos(c.efectivo), falta)), nota: falta <= -1000 ? 'Se dio mal un vuelto' : null });
      });
    }
    // Los viernes y sábados se vende más; hay días buenos y malos.
    const cuantas = Math.round(n.porDia * (0.8 + r() * 0.4) * ([5, 6].includes(diaSemana(dia)) ? 1.3 : 1));
    const minutosAbierto = n.horario.reduce((t, [a, z]) => t + (z - a) * 60, 0);
    for (let k = 0; k < cuantas; k++) {
      let m = Math.floor(r() * (minutosAbierto - 12)) + 6;
      const tramo = n.horario.find(([a, z]) => { if (m < (z - a) * 60) return true; m -= (z - a) * 60; return false; }) ?? n.horario[0];
      const minuto = tramo[0] * 60 + Math.min(m, (tramo[1] - tramo[0]) * 60 - 31) + r();
      const puesto = n.puestos && r() < 0.6 ? uno(n.puestos) : '';
      en(Math.max(minuto, abre + 5), () => {
        const antes = vendidas.length;
        vender(dia, Math.max(minuto, abre + 5), caja(puesto));
        if (vendidas.length > antes && r() < 0.012) anular(vendidas[vendidas.length - 1], instante(dia, Math.max(minuto, abre + 5) + 0.9));
      });
    }
    if (r() < 0.22) en(abre + 100, () => devolver(instante(dia, abre + 100), caja()));
    if (tiene('fiado')) en(abre + 130, () => {
      const deudores = clientes.filter((c) => c.debe > 0);
      if (!deudores.length || r() > (i > DIAS_ATRAS - 8 ? 0.2 : 0.4)) return;
      const c = uno(deudores);
      const monto = r() < 0.5 ? aPesos(c.debe) : Math.min(aPesos(c.debe), redondear(aPesos(c.debe) * 0.5, 1000));
      const metodo: Metodo = uno(['CASH', 'CASH', 'TRANSFER']);
      filas.posFiadoMovimiento.push({ id: randomUUID(), businessId, customerId: c.id, tipo: 'PAGO', monto: -monto, metodo, cajaId: caja().id, fecha: instante(dia, abre + 130), memberId: dueno });
      c.debe -= aCentavos(monto);
      if (metodo === 'CASH') caja().efectivo += aCentavos(monto);
    });
    if (tiene('encargos') && r() < 0.75) en(abre + 75, () => documento('ENCARGO', dia, abre + 75, caja()));
    if (tiene('presup') && r() < 0.4) en(abre + 85, () => documento('PRESUPUESTO', dia, abre + 85, caja()));
    if (tiene('encargos') || tiene('presup')) for (let h = Math.ceil(abre / 60); h * 60 < cierra - 60; h++) en(h * 60 + 59.9, () => concretar(instante(dia, h * 60).getTime(), instante(dia, h * 60 + 59.8).getTime(), caja()));
    if (deposito && i === DIAS_ATRAS - 5) en(abre + 45, () => {
      const cuando = instante(dia, abre + 45);
      const renglones = [...deposito.stock.keys()].slice(0, 4).map((id) => { const v = porId.get(id)!; const cantidad = Math.round(v.base / 2); return { varianteId: id, nombre: v.nombre, unidad: v.unidad, cantidad, lotes: [] }; });
      for (const x of renglones) {
        deposito.stock.set(x.varianteId, deposito.stock.get(x.varianteId)! - x.cantidad);
        filas.stockMovement.push({ businessId, branchId: deposito.id, variantId: x.varianteId, type: 'AJUSTE', quantity: -x.cantidad, reason: 'Pase a Principal', createdBy: dueno, createdAt: cuando });
        mover(porId.get(x.varianteId)!, x.cantidad, 'ENTRADA', 'Pase desde Depósito', cuando);
      }
      filas.posPase.push({ businessId, desdeId: deposito.id, hastaId: b.principal, nota: 'Reposición de góndola', memberId: dueno, renglones, createdAt: cuando });
    });
    en(cierra - 8, () => mermar(instante(dia, cierra - 8)));
    // Nada del futuro: lo que falta de hoy no pasó.
    for (const p of pasos.sort((x, y) => x.minuto - y.minuto)) if (instante(dia, p.minuto + 1).getTime() <= ahora) p.hacer();
  }

  // ── Cómo quedó ──
  for (const v of variantes) {
    if (v.stock === null) continue;
    filas.variantStock.push({ variantId: v.id, branchId: b.principal, quantity: v.stock, stockMin: v.minimo });
    for (const l of quedaDeCada(v.stock, v.lotes.map((x, i) => ({ ...x, id: String(i) })))) if (l.queda > 0 && tiene('venc')) filas.posLote.push({ businessId, branchId: b.principal, variantId: v.id, vence: comoFecha(l.vence), cantidad: l.queda });
    const suya = filas.productVariant.find((x) => x.id === v.id)!;
    if (Number(suya.cost) !== v.costo) { suya.cost = v.costo; filas.product.find((p) => p.id === v.productId)!.cost = v.costo; }
  }
  if (deposito) for (const [variantId, quantity] of deposito.stock) filas.variantStock.push({ variantId, branchId: deposito.id, quantity, stockMin: 0 });
  filas.posDocumento.push(...documentos.map(({ op, estado, caja }) => ({
    id: op.id, businessId, tipo: op.clase, estado, customerId: op.clienteId, nombre: op.nombre, telefono: op.telefono, nota: op.nota, renglones: op.renglones.map((x) => ({ ...x, medida: x.medida && { ...x.medida } })), descuento: op.descuento, total: op.total,
    sena: op.sena?.monto ?? 0, senaMetodo: op.sena?.metodo, cajaId: caja?.id ?? null, entrega: op.entrega, vence: op.vence ? comoFecha(op.vence) : null, orderId: hechoEn.get(op.id) ?? null, fecha: op.fecha, memberId: op.miembroId, createdAt: op.fecha,
  })));

  // ── A la base ──
  if (deposito) await prisma.branch.create({ data: { id: deposito.id, businessId, name: 'Depósito', address: 'Calle Falsa 1498', esDeposito: true } });
  const config = {
    modulos, puestos: n.puestos ?? [], leyendaTicket: n.leyenda, vista: null, anchoTicket: 80, mpUsuario: null, mpSucursal: null, mpPuestos: [], mpPosnets: {},
    balanza: tiene('balanza') ? [{ prefijo: '20', codigo: 5, dato: 'peso', decimales: 3 }] : [],
  } satisfies Omit<Prisma.PosConfigUncheckedCreateInput, 'businessId'>;
  await prisma.posConfig.upsert({ where: { businessId }, update: config, create: { businessId, ...config } });
  // En orden: cada tabla después de las que nombra. Un enum sin valor va sin poner y nunca en null: con null, Prisma hace una
  // consulta por fila y esto pasa de un minuto a una hora.
  for (const tabla of Object.keys(filas) as (keyof typeof filas)[]) {
    const suyas = filas[tabla];
    const modelo = prisma[tabla] as unknown as { createMany(x: { data: unknown[] }): Promise<unknown> };
    for (let i = 0; i < suyas.length; i += UN_LOTE) await modelo.createMany({ data: suyas.slice(i, i + UN_LOTE) });
  }
  await prisma.posConfig.update({ where: { businessId }, data: { varianteLibreId: libre.variante } });

  const vigentes = vendidas.filter((v) => filas.order[v.numero - 1].status === 'COMPLETED');
  return {
    direccion: slugDe(n.rubro), productos: filas.product.length - 1, ventas: vigentes.length, 'vendido (miles)': Math.round(vigentes.reduce((t, v) => t + v.op.total, 0) / 1000), hoy: vigentes.filter((v) => v.op.fecha >= instante(hoy, 0)).length,
    cierres: filas.posCaja.filter((c) => c.cerradaEn).length, compras: filas.posEntrada.length, 'por reponer': variantes.filter((v) => v.stock !== null && v.stock <= v.minimo).length, 'con fecha': filas.posLote.length,
    'deben (miles)': Math.round(clientes.reduce((t, c) => t + c.debe, 0) / 100_000), pendientes: documentos.filter((d) => d.estado === 'PENDIENTE').length,
  };
}

async function main() {
  if (!DUENO) throw new Error(PILOTO ? 'Falta POS_PILOTO_EMAIL: la cuenta de quien va a ser el dueño.' : 'Falta TURNOS_PRUEBA_DUENO_EMAIL en el .env: es la cuenta dueña de los negocios de prueba.');
  const rehacer = process.argv.includes('--rehacer');
  const pedidos = process.argv.slice(2).filter((a) => a !== '--' && a !== '--rehacer');
  if (PILOTO && pedidos.length) throw new Error('El piloto es un solo negocio: va sin rubros. No se tocó nada.');
  const desconocidos = pedidos.filter((p) => !NEGOCIOS_POS.some((n) => n.rubro === p));
  if (desconocidos.length) throw new Error(`No conozco: ${desconocidos.join(', ')}. Son: ${NEGOCIOS_POS.map((n) => n.rubro).join(', ')}.`);
  const faltan = CLAVES_SUBRUBROS.filter((s) => !NEGOCIOS_POS.some((n) => n.rubro === s));
  if (faltan.length) throw new Error(`Falta el negocio de prueba de: ${faltan.join(', ')} (seed-pos-rubros.ts).`);

  // Primero se miran todas las direcciones: si alguna es de otro negocio, se corta sin haber tocado nada.
  const propios = (await Promise.all(LISTA.map((n) => negocioPropio(slugDe(n.rubro))))).filter(Boolean);
  if (PILOTO && propios.length && !rehacer) throw new Error('El kiosco piloto ya existe. Con --rehacer se borra lo cargado y se arma de nuevo. No se tocó nada.');
  // En producción la cuenta de quien atiende está solo para que haya más de un nombre: sin contraseña, no entra nadie.
  const hash = PILOTO ? { dueno: await hashDelPiloto(), caja: null } : {
    dueno: await hashDe(DUENO, process.env.TURNOS_PRUEBA_DUENO_PASSWORD || process.env.TURNOS_PRUEBA_PASSWORD || undefined, 'Esa cuenta todavía no tiene contraseña: corré antes pnpm seed:turnos-prueba, o definí TURNOS_PRUEBA_DUENO_PASSWORD.'),
    caja: await hashDe(CAJA, process.env.TURNOS_PRUEBA_PASSWORD || undefined, 'Definí TURNOS_PRUEBA_PASSWORD en el .env: es la contraseña de quien atiende.'),
  };
  const permisos = new Map((await prisma.permission.findMany({ select: { id: true, code: true } })).map((p) => [p.code, p.id]));

  const cola = LISTA.map((n, i) => ({ n, i })).filter(({ n }) => !pedidos.length || pedidos.includes(n.rubro));
  const resumen: Awaited<ReturnType<typeof armar>>[] = [];
  await Promise.all(Array.from({ length: A_LA_VEZ }, async () => {
    for (let x = cola.shift(); x; x = cola.shift()) {
      const b = await negocio(x.n, hash, permisos);
      await vaciar(b.id, b.principal);
      resumen.push(await armar(x.n, x.i + 1, b));
      console.log(`${x.n.nombre}: listo (${PILOTO ? `https://${slugDe(x.n.rubro)}.orbita.site/panel` : slugDe(x.n.rubro)})`);
    }
  }));
  console.table(resumen.sort((a, b) => a.direccion.localeCompare(b.direccion)));
  if (!PILOTO) console.log(`Entrás con la cuenta de TURNOS_PRUEBA_DUENO_EMAIL y elegís el negocio, o con ${CAJA} para ver lo que ve quien atiende.`);
}

main()
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
