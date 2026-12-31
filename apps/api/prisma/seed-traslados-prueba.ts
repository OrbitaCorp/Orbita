// ─── Negocio de prueba de Traslados ──────────────────────────────────────────
//
// Un negocio de traslados de Puerto Iguazú con la página armada y dos meses de uso, para que el equipo lo pruebe: destinos
// con fotos y datos del viaje, flota, choferes, testimonios (uno sin aprobar), notas del blog (una en borrador), visitas y
// toques en Llamar y WhatsApp. El negocio, las personas y el teléfono son inventados.
//
// La dirección es traslados-piloto. Con TRASLADOS_PILOTO=1 corre solo contra producción (va por
// deploy/seed-piloto-traslados-prod.sh); sin eso, solo contra dev, para verlo antes. Lo mira antes de tocar nada, sin
// imprimir la URL. El dueño es TRASLADOS_PILOTO_EMAIL (en dev, si falta, TURNOS_PRUEBA_DUENO_EMAIL). Si ese correo ya es
// dueño de otro negocio, este se suma a su cuenta y entra con su contraseña de siempre; si es nuevo, la elige con
// «¿Olvidaste tu contraseña?». Queda oculto de Google, marcado de prueba y con un año de cortesía.
//
// Si ya existe no se toca, salvo con --rehacer, que BORRA lo que se haya cargado y lo arma de nuevo. Nunca toca otro negocio:
// la dirección tiene que ser del rubro, de prueba (isTest) y de ese dueño.
//
// Uso, desde apps/api: pnpm seed:traslados-prueba [--rehacer]

process.loadEnvFile?.();

import { randomBytes, randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { PERMISSIONS } from '../src/common/permisos/catalogo';

const DEV_REF = 'hhaqlzrcskmwnvhgydon';
const PROD_REF = 'dgergykdihtvsglfumsb';
const url = process.env.DATABASE_URL ?? '';
const PILOTO = process.env.TRASLADOS_PILOTO === '1';
if (PILOTO ? !url.includes(PROD_REF) || url.includes(DEV_REF) : !url.includes(DEV_REF) || url.includes(PROD_REF)) {
  throw new Error(PILOTO ? 'El piloto solo corre contra producción, con deploy/seed-piloto-traslados-prod.sh. No se tocó nada.' : 'Este seed solo corre contra la base de dev (el .env de apps/api). No se tocó nada.');
}

const prisma = new PrismaClient();
const DUENO = (process.env.TRASLADOS_PILOTO_EMAIL || (PILOTO ? '' : process.env.TURNOS_PRUEBA_DUENO_EMAIL) || '').trim().toLowerCase();
const DIRECCION = 'traslados-piloto';
const NOMBRE = 'Traslados Tierra Colorada';
const MOTIVO = 'Negocio de prueba del equipo';
/** El mismo número inventado de la muestra (apps/web/src/modules/turismo/demo.ts). */
const TELEFONO = '5493757000000';

// Las fotos del catálogo del alta y de los diseños, ya publicadas en el sitio (origen: apps/web/public/destinos/FUENTES.md).
const SITIO = 'https://www.orbita.site';
const lugar = (archivo: string) => `${SITIO}/destinos/${archivo}.jpg`;
const foto = (archivo: string) => `${SITIO}/plantillas-turismo/${archivo}.jpg`;

interface Destino {
  zona: string;
  nombre: string;
  /** 0 = «A consultar por WhatsApp». */
  precio: number;
  fotos: string[];
  texto: string;
  distancia?: string;
  tiempo?: string;
  incluye?: string[];
  antes?: string[];
  borrador?: boolean;
  /** Qué parte de los contactos se lleva. */
  peso: number;
}

const DESTINOS: Destino[] = [
  {
    zona: 'Puerto Iguazú', nombre: 'Cataratas del Iguazú, lado argentino', precio: 45000, peso: 8,
    fotos: [lugar('cataratas-argentina'), foto('mis-pasarelas'), foto('mis-coati')],
    texto: 'Te buscamos en tu hotel, te dejamos en la entrada del parque y coordinamos la hora para volver. Podés quedarte todo el día.',
    distancia: '18 km', tiempo: '25 minutos', incluye: ['Búsqueda en tu hotel', 'Ida y vuelta', 'Estacionamiento'],
    antes: ['La entrada al parque se paga aparte.', 'Llevá calzado cómodo y algo para la lluvia.'],
  },
  {
    zona: 'Puerto Iguazú', nombre: 'Traslado del aeropuerto al hotel', precio: 25000, peso: 9, fotos: [lugar('aeropuerto')],
    texto: 'Te esperamos a la salida con un cartel con tu nombre. Pasanos el número de vuelo: si se atrasa, te esperamos igual.',
    distancia: '22 km', tiempo: '25 minutos', incluye: ['Espera a la salida', 'Ayuda con las valijas'], antes: ['Mandanos el número de vuelo.'],
  },
  {
    zona: 'Puerto Iguazú', nombre: 'Hito Tres Fronteras', precio: 12000, peso: 3, fotos: [lugar('hito-tres-fronteras'), lugar('puerto-iguazu')],
    texto: 'El punto donde se juntan Argentina, Brasil y Paraguay. Al atardecer es cuando más se disfruta.',
    tiempo: '10 minutos', incluye: ['Búsqueda en tu hotel', 'Ida y vuelta'],
  },
  {
    zona: 'Puerto Iguazú', nombre: 'La Aripuca y Güirá Oga', precio: 18000, peso: 2, fotos: [lugar('la-aripuca'), lugar('guira-oga')],
    texto: 'Dos paseos cerca del centro para hacer en una mañana, ideales con chicos.',
    tiempo: 'Medio día', incluye: ['Búsqueda en tu hotel', 'Espera entre un paseo y otro'], antes: ['Las entradas se pagan aparte.'],
  },
  {
    zona: 'Brasil y Paraguay', nombre: 'Cataratas, lado brasileño', precio: 60000, peso: 6, fotos: [lugar('cataratas-brasil')],
    texto: 'La vista panorámica de los saltos. Cruzamos la frontera con vos y te esperamos para volver.',
    distancia: '30 km', tiempo: '50 minutos', incluye: ['Ida y vuelta', 'Espera en migraciones'],
    antes: ['Llevá el DNI o pasaporte de todos.', 'La entrada al parque se paga aparte.'],
  },
  {
    zona: 'Brasil y Paraguay', nombre: 'Parque das Aves', precio: 55000, peso: 2, fotos: [lugar('parque-das-aves')],
    texto: 'Tucanes, guacamayos y flamencos a pocos metros. Queda enfrente de las Cataratas brasileñas: se pueden hacer juntos.',
    tiempo: '45 minutos', incluye: ['Ida y vuelta'], antes: ['Llevá el DNI o pasaporte de todos.'],
  },
  {
    zona: 'Brasil y Paraguay', nombre: 'Compras en Ciudad del Este', precio: 70000, peso: 5, fotos: [lugar('ciudad-del-este')],
    texto: 'Salimos temprano, te dejamos en la zona de compras y te buscamos a la hora que digas.',
    tiempo: 'Día completo', incluye: ['Ida y vuelta', 'Lugar para las bolsas'], antes: ['Llevá el DNI o pasaporte de todos.', 'Conviene ir de lunes a viernes.'],
  },
  {
    zona: 'Brasil y Paraguay', nombre: 'Represa de Itaipú', precio: 0, peso: 1, fotos: [lugar('itaipu')],
    texto: 'Una de las represas más grandes del mundo, con visita guiada.', antes: ['Hay que reservar la visita con anticipación.'],
  },
  {
    zona: 'Misiones', nombre: 'Ruinas de San Ignacio y Minas de Wanda', precio: 190000, peso: 3, fotos: [lugar('san-ignacio'), lugar('minas-de-wanda')],
    texto: 'Un día por la Ruta 12 hasta las ruinas jesuíticas, con parada en las minas de piedras preciosas.',
    distancia: '250 km', tiempo: 'Día completo', incluye: ['Búsqueda en tu hotel', 'Ida y vuelta', 'Paradas para comer'], antes: ['Las entradas se pagan aparte.'],
  },
  {
    zona: 'Misiones', nombre: 'Posadas', precio: 0, peso: 1, fotos: [lugar('posadas')],
    texto: 'Traslado directo a la terminal, al aeropuerto o a donde necesites.', distancia: '300 km', tiempo: '4 horas',
  },
  { zona: 'Misiones', nombre: 'Salto Encantado', precio: 0, peso: 0, borrador: true, fotos: [lugar('salto-encantado')], texto: 'Falta confirmar el precio antes de publicarlo.' },
];

const SECCIONES: Record<string, Record<string, string>> = {
  turismoHero: {
    etiqueta: 'Puerto Iguazú, Misiones', titulo: 'Te buscamos en el aeropuerto y te llevamos a las Cataratas',
    subtitulo: 'Traslados en Puerto Iguazú, Foz do Iguaçu y Ciudad del Este.', cta: 'Consultar por WhatsApp', imagen: foto('cataratas-hero'),
  },
  turismoCotizador: { activo: 'true', titulo: 'Pedí el precio de tu traslado' },
  turismoSobreMi: {
    subtitulo: 'Sobre nosotros', titulo: 'Vivimos acá y conocemos el camino', imagen: foto('mis-tierra-colorada'), badge: '',
    texto: 'Hacemos traslados todos los días entre el aeropuerto, los hoteles y los paseos de la zona. Te esperamos el tiempo que necesites y te traemos de vuelta.',
  },
  turismoDiferenciales: {
    t0: 'Te esperamos en el aeropuerto', d0: 'Con un cartel con tu nombre.', t1: 'Paseás a tu ritmo', d1: 'Coordinamos la vuelta cuando quieras.',
    t2: 'Lugar para las valijas', d2: 'Elegimos el vehículo según cuántos sean.', t3: 'Hablás con quien maneja', d3: 'Sin intermediarios.',
  },
  turismoChoferes: { activo: 'true', titulo: 'Quiénes manejan', subtitulo: 'Conocé a quienes te van a buscar.', cantidad: '2' },
  turismoChofer_0: { id: 'chofer-1', nombre: 'Ramiro', vehiculo: 'Auto ejecutivo', descripcion: 'Hace los traslados del aeropuerto y los paseos cortos.', foto: '', whatsapp: '', idiomas: 'Español y portugués' },
  turismoChofer_1: { id: 'chofer-2', nombre: 'Nadia', vehiculo: 'Citroën Jumpy', descripcion: 'Lleva a los grupos y hace los viajes a Brasil y Paraguay.', foto: '', whatsapp: '', idiomas: 'Español, portugués e inglés' },
  turismoVehiculo_0: { id: 'vehiculo-1', nombre: 'Auto ejecutivo', foto: foto('traslado-ejecutivo'), foto2: '', pasajeros: '4', valijas: '2', aire: 'true', detalle: 'Para parejas y familias chicas.' },
  turismoVehiculo_1: { id: 'vehiculo-2', nombre: 'Chevrolet Spin', foto: '', foto2: '', pasajeros: '6', valijas: '4', aire: 'true', detalle: 'Más lugar para las valijas del aeropuerto.' },
  turismoVehiculo_2: { id: 'vehiculo-3', nombre: 'Citroën Jumpy', foto: '', foto2: '', pasajeros: '8', valijas: '8', aire: 'true', detalle: 'Para grupos que quieren viajar juntos.' },
};

const TESTIMONIOS: [quien: string, de: string, servicio: string, puntos: number, estado: 'APPROVED' | 'PENDING', haceDias: number, texto: string][] = [
  ['Laura', 'Rosario', 'Cataratas del Iguazú, lado argentino', 5, 'APPROVED', 12, 'Nos pasó a buscar puntual por el hotel y nos esperó hasta la tarde. Muy buena onda con los chicos.'],
  ['Martín', 'Córdoba', 'Traslado del aeropuerto al hotel', 5, 'APPROVED', 20, 'El vuelo llegó dos horas tarde y estaba ahí con el cartel. Nos sacó un peso de encima.'],
  ['Silvia', 'Montevideo', 'Cataratas, lado brasileño', 4, 'APPROVED', 33, 'Viajamos ocho en la misma camioneta, cómodos y con aire. Volveríamos a llamarlos.'],
  ['Diego', 'Buenos Aires', 'Compras en Ciudad del Este', 5, 'APPROVED', 41, 'Nos dejó en la puerta y nos buscó a la hora que dijimos. Entraron todas las bolsas.'],
  ['Carla', 'Asunción', 'Ruinas de San Ignacio y Minas de Wanda', 5, 'PENDING', 1, 'Un día largo pero muy lindo. Paramos a comer donde nos recomendaron.'],
];

const NOTAS = [
  {
    slug: 'que-llevar-a-las-cataratas', titulo: 'Qué llevar para pasar el día en las Cataratas', destino: 'Cataratas del Iguazú, lado argentino', haceDias: 18, foto: foto('mis-pasarelas'),
    bajada: 'Lo que conviene tener a mano para caminar tranquilo y no volver empapado.',
    partes: [
      { titulo: '', texto: 'Se camina bastante y casi todo el recorrido es al aire libre. Con pocas cosas bien elegidas el día se disfruta mucho más.' },
      { titulo: 'En la mochila', texto: '- Agua, sobre todo en verano\n- Calzado cómodo que se pueda mojar\n- Una muda de ropa y una bolsa para la mojada\n- Protector solar y repelente' },
      { titulo: 'Para volver', texto: 'Coordinamos la hora antes de que entres. Si se te hace tarde, nos escribís y te esperamos.' },
    ],
  },
  {
    slug: 'cruzar-a-brasil', titulo: 'Qué necesitás para cruzar a Brasil', destino: 'Cataratas, lado brasileño', haceDias: 35, foto: lugar('cataratas-brasil'),
    bajada: 'Los documentos y el tiempo que conviene calcular para ir y volver en el día.',
    partes: [
      { titulo: '', texto: 'Cruzar es simple si tenés todo a mano. Te acompañamos en el paso y te esperamos del otro lado.' },
      { titulo: 'Documentos', texto: 'Llevá el DNI o el pasaporte de cada persona. Si viajan menores, consultá antes qué papeles hacen falta.' },
    ],
  },
  { slug: 'cuando-conviene-venir', titulo: 'Cuándo conviene venir a Iguazú', destino: null, haceDias: null, foto: lugar('puerto-iguazu'), bajada: 'Una guía corta por época del año.', partes: [{ titulo: '', texto: 'Borrador: falta completar con cada estación.' }] },
];

const DIA = 86_400_000;
const hace = (dias: number, hora = 15) => new Date(new Date(Date.now() - dias * DIA).setUTCHours(hora, 0, 0, 0));
/** El día de Argentina de hace `dias`, como lo guarda una columna DATE. */
const fecha = (dias: number) => new Date(new Date(Date.now() - 3 * 3600_000 - dias * DIA).toISOString().slice(0, 10));

/** Azar con semilla: siempre arma lo mismo. */
function azar(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function negocioPropio(): Promise<string | null> {
  const b = await prisma.business.findUnique({
    where: { subdomain: DIRECCION },
    select: { id: true, industry: true, isTest: true, members: { where: { email: DUENO, role: { name: 'owner' } }, select: { id: true } } },
  });
  if (!b) return null;
  if (b.industry !== 'turismo' || !b.isTest || b.members.length !== 1) throw new Error(`La dirección ${DIRECCION} es de otro negocio (${b.id}). No se tocó nada.`);
  return b.id;
}

/** La misma regla que el alta desde Superadmin (platform/alta-directa.ts): solo se suma a una cuenta de dueño confirmada. */
async function hashDelDueno(): Promise<string> {
  const suyas = await prisma.member.findMany({
    where: { email: { equals: DUENO, mode: 'insensitive' } }, orderBy: { createdAt: 'asc' },
    select: { passwordHash: true, emailVerified: true, hasTempPassword: true, status: true, readOnly: true, role: { select: { name: true } }, business: { select: { deletedAt: true } } },
  });
  const cuenta = suyas.find((m) => m.passwordHash && m.emailVerified && !m.hasTempPassword && m.status === 'ACTIVE' && !m.readOnly && m.role.name === 'owner' && !m.business.deletedAt);
  if (suyas.length && !cuenta) throw new Error('Ese correo ya está en un negocio, pero no como dueño confirmado: no se le puede sumar otro. No se tocó nada.');
  console.log(cuenta ? 'La cuenta ya existía: entra con su contraseña de siempre.' : 'La cuenta es nueva: elige su contraseña con «¿Olvidaste tu contraseña?».');
  return cuenta?.passwordHash ?? argon2.hash(randomBytes(32).toString('base64url'), { type: argon2.argon2id });
}

async function crear(tx: Prisma.TransactionClient, hash: string): Promise<string> {
  const { id } = await tx.business.create({
    data: { name: NOMBRE, industry: 'turismo', subdomain: DIRECCION, mode: 'SHOWCASE', isActive: true, isTest: true, hiddenFromSearch: true, hiddenFromSearchReason: MOTIVO },
    select: { id: true },
  });
  await tx.branch.create({ data: { businessId: id, name: 'Principal', isDefault: true, address: 'Puerto Iguazú, Misiones' } });
  const rol = await tx.role.create({ data: { businessId: id, name: 'owner', color: '#3B82F6', isDefault: true } });
  const permisos = await tx.permission.findMany({ where: { code: { in: PERMISSIONS.map((p) => p.code) } }, select: { id: true } });
  await tx.rolePermission.createMany({ data: permisos.map((p) => ({ roleId: rol.id, permissionId: p.id })) });
  await tx.member.create({ data: { businessId: id, name: 'Equipo Órbita', email: DUENO, roleId: rol.id, status: 'ACTIVE', passwordHash: hash, emailVerified: true } });
  await tx.businessConfig.create({ data: { businessId: id, whatsapp: TELEFONO, scheduleText: 'Todos los días, de 6 a 23', acceptsMercadopago: false, acceptsCash: true, acceptsTransfer: true, acceptsPickup: false } });
  await tx.storefrontConfig.create({ data: { businessId: id, storeName: NOMBRE, colorMode: 'light' } });
  await tx.notificationConfig.create({ data: { businessId: id, matrix: {} } });
  const ahora = new Date();
  const vence = new Date(ahora.getFullYear() + 1, ahora.getMonth(), ahora.getDate());
  await tx.subscription.create({ data: { businessId: id, origin: 'COMP', status: 'ACTIVE', planActive: true, plan: 'standard', amount: 0, currentPeriodStart: ahora, currentPeriodEnd: vence, grantReason: MOTIVO } });
  await tx.businessAddon.create({ data: { businessId: id, type: 'ADVANCED', isActive: true, expiresAt: vence } });
  return id;
}

async function vaciar(tx: Prisma.TransactionClient, businessId: string) {
  const suyo = { where: { businessId } };
  await tx.contactTapDaily.deleteMany(suyo);
  await tx.storeVisit.deleteMany(suyo);
  await tx.testimonial.deleteMany(suyo);
  await tx.blogPost.deleteMany(suyo);
  await tx.product.deleteMany(suyo);
  await tx.category.deleteMany(suyo);
}

async function armar(tx: Prisma.TransactionClient, businessId: string) {
  const sucursal = await tx.branch.findFirstOrThrow({ where: { businessId, isDefault: true }, select: { id: true } });
  await tx.storefrontConfig.update({ where: { businessId }, data: { storeName: NOMBRE, homeTemplate: 'turismo-selva', homeTemplateData: { secciones: SECCIONES } } });

  const zonas = new Map<string, string>();
  for (const [position, nombre] of [...new Set(DESTINOS.map((d) => d.zona))].entries()) {
    const slug = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    zonas.set(nombre, (await tx.category.create({ data: { businessId, name: nombre, slug, position }, select: { id: true } })).id);
  }
  // Como OnboardingService.sembrarTraslados: cada destino es un producto por pedido, sin stock. Los datos del viaje van en
  // las características, con los rótulos que lee leerDatosDestino (apps/web/src/modules/turismo/tipos.ts).
  // La página muestra primero lo último que se cargó: con un minuto entre uno y otro, salen en el orden de la lista.
  const ahora = Date.now();
  const destinos = DESTINOS.map((d, i) => ({ ...d, id: randomUUID(), variante: randomUUID(), cargado: new Date(ahora - i * 60_000) }));
  await tx.product.createMany({
    data: destinos.map((d, position) => ({
      id: d.id, businessId, categoryId: zonas.get(d.zona), name: d.nombre, description: d.texto, basePrice: d.precio, status: d.borrador ? 'DRAFT' as const : 'PUBLISHED' as const, byOrder: true, position, createdAt: d.cargado,
      specs: [
        ...(d.distancia ? [{ label: 'Distancia', value: d.distancia }] : []),
        ...(d.tiempo ? [{ label: 'Tiempo de viaje', value: d.tiempo }] : []),
        ...(d.incluye ?? []).map((value) => ({ label: 'Incluye', value })),
        ...(d.antes ?? []).map((value) => ({ label: 'Antes de viajar', value })),
      ],
    })),
  });
  await tx.productVariant.createMany({ data: destinos.map((d) => ({ id: d.variante, productId: d.id, price: d.precio, isDefault: true, showStock: false })) });
  await tx.variantStock.createMany({ data: destinos.map((d) => ({ variantId: d.variante, branchId: sucursal.id, quantity: 0 })) });
  await tx.productImage.createMany({ data: destinos.flatMap((d) => d.fotos.map((u, position) => ({ productId: d.id, url: u, position, isPrimary: position === 0 }))) });

  await tx.testimonial.createMany({
    data: TESTIMONIOS.map(([authorName, authorOrigin, serviceName, rating, status, dias, text]) => ({ businessId, authorName, authorOrigin, serviceName, rating, status, text, createdAt: hace(dias) })),
  });
  await tx.blogPost.createMany({
    data: NOTAS.map((n) => ({
      businessId, slug: n.slug, title: n.titulo, excerpt: n.bajada, sections: n.partes, imageUrl: n.foto, productId: destinos.find((d) => d.nombre === n.destino)?.id ?? null,
      status: n.haceDias === null ? 'DRAFT' as const : 'PUBLISHED' as const, publishedAt: n.haceDias === null ? null : hace(n.haceDias), createdAt: hace(n.haceDias ?? 2),
    })),
  });

  // Dos meses de visitas y contactos, creciendo de a poco: Inicio compara los últimos 30 días con los 30 anteriores.
  const r = azar(12);
  const lugares = [{ id: 'inicio', peso: 12 }, { id: 'blog', peso: 2 }, ...destinos];
  const total = lugares.reduce((n, l) => n + l.peso, 0);
  const toques = new Map<string, Prisma.ContactTapDailyCreateManyInput>();
  const visitas: Prisma.StoreVisitCreateManyInput[] = [];
  for (let d = 59; d >= 0; d--) {
    const nivel = 1 + (59 - d) / 59;
    for (let i = Math.round(nivel * (6 + r() * 8)); i > 0; i--) visitas.push({ businessId, domain: `${DIRECCION}.orbita.site`, path: '/', createdAt: hace(d, 12 + Math.floor(r() * 3)) });
    for (let i = Math.round(nivel * r() * 3); i > 0; i--) {
      let tiro = r() * total;
      const place = (lugares.find((l) => (tiro -= l.peso) < 0) ?? lugares[0]).id;
      const channel = r() < 0.78 ? 'whatsapp' : 'llamar';
      const clave = `${d}|${channel}|${place}`;
      const fila = toques.get(clave) ?? { businessId, day: fecha(d), channel, place, fromAds: false, taps: 0 };
      toques.set(clave, { ...fila, taps: (fila.taps ?? 0) + 1 });
    }
  }
  await tx.storeVisit.createMany({ data: visitas });
  await tx.contactTapDaily.createMany({ data: [...toques.values()] });
}

async function main() {
  if (!DUENO) throw new Error('Falta TRASLADOS_PILOTO_EMAIL: la cuenta de quien va a ser el dueño.');
  const rehacer = process.argv.includes('--rehacer');
  const existente = await negocioPropio();
  if (existente && !rehacer) throw new Error('El negocio ya existe. Con --rehacer se borra lo cargado y se arma de nuevo. No se tocó nada.');
  const hash = existente ? '' : await hashDelDueno();
  // Todo o nada: si algo falla, no queda un negocio a medio armar.
  await prisma.$transaction(async (tx) => {
    const id = existente ?? (await crear(tx, hash));
    if (existente) await vaciar(tx, id);
    await armar(tx, id);
  }, { timeout: 120_000, maxWait: 20_000 });
  console.log(PILOTO ? `${NOMBRE}: listo. Página: https://${DIRECCION}.orbita.site  Panel: https://${DIRECCION}.orbita.site/panel` : `${NOMBRE}: listo (${DIRECCION}).`);
}

main()
  .catch((e: unknown) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
