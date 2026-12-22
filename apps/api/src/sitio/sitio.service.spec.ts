import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { HISTORIAL_MAX, PLANTILLAS_MAX, SitioService } from './sitio.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { PlatformAdminLogService } from '../platform/platform-admin-log.service';

// Base de mentira en memoria, con lo justo de Prisma que usa el service. No
// prueba SQL: prueba las reglas (candado, historial, vigencia, qué sale por la
// parte pública).

type Fila = Record<string, unknown> & { id: string };

function baseFalsa() {
  let sitio: Fila | null = null;
  const versiones: Fila[] = [];
  const plantillas: Fila[] = [];
  const programaciones: Fila[] = [];
  let correlativo = 0;
  const nuevoId = (p: string) => `${p}-${++correlativo}`;
  const sinDbNull = (d: Record<string, unknown>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === Prisma.DbNull ? null : v]));

  const db = {
    platformAdmin: {
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === 'admin-ale' ? { name: 'Ale' } : where.id === 'admin-mati' ? { name: 'Mati' } : null),
    },
    sitioPublicacion: {
      findUnique: async () => (sitio ? { ...sitio } : null),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (sitio) throw new Prisma.PrismaClientKnownRequestError('duplicada', { code: 'P2002', clientVersion: 'test' });
        sitio = { publicado: null, borrador: null, publicadoAt: null, publicadoPor: null, borradorAt: null, borradorPor: null, ...sinDbNull(data) } as unknown as Fila;
        return sitio;
      },
      updateMany: async ({ where, data }: { where: { version: number }; data: Record<string, unknown> }) => {
        if (!sitio || sitio.version !== where.version) return { count: 0 };
        const { version: _v, ...resto } = data;
        sitio = { ...sitio, ...sinDbNull(resto), version: (sitio.version as number) + 1 };
        return { count: 1 };
      },
    },
    sitioVersion: {
      aggregate: async () => ({ _max: { numero: versiones.length ? Math.max(...versiones.map((v) => v.numero as number)) : null } }),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const v = { id: nuevoId('ver'), createdAt: new Date('2026-11-29T12:00:00Z'), ...data } as Fila;
        versiones.push(v);
        return v;
      },
      findMany: async ({ skip = 0, take, select }: { skip?: number; take?: number; select?: Record<string, boolean> }) => {
        const ordenadas = [...versiones].sort((a, b) => (b.numero as number) - (a.numero as number));
        const pagina = ordenadas.slice(skip, take === undefined ? undefined : skip + take);
        // Con `select`, solo esas columnas: es lo que deja la config afuera de la lista.
        return select ? pagina.map((v) => Object.fromEntries(Object.keys(select).map((k) => [k, v[k]]))) : pagina;
      },
      findUnique: async ({ where }: { where: { id: string } }) => versiones.find((v) => v.id === where.id) ?? null,
      deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => {
        for (const id of where.id.in) versiones.splice(versiones.findIndex((v) => v.id === id), 1);
        return { count: where.id.in.length };
      },
    },
    sitioPlantilla: {
      count: async () => plantillas.length,
      findMany: async () => [...plantillas],
      findUnique: async ({ where }: { where: { id: string } }) => plantillas.find((p) => p.id === where.id) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: nuevoId('pla'), createdAt: new Date(), updatedAt: new Date(), ...data } as Fila;
        plantillas.push(p);
        return p;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => Object.assign(plantillas.find((p) => p.id === where.id) as Fila, data),
      delete: async ({ where }: { where: { id: string } }) => plantillas.splice(plantillas.findIndex((p) => p.id === where.id), 1)[0],
    },
    sitioProgramacion: {
      count: async () => programaciones.length,
      // El service filtra de más con programacionVigente: acá alcanza con devolver todas.
      findMany: async () => [...programaciones],
      findUnique: async ({ where }: { where: { id: string } }) => programaciones.find((p) => p.id === where.id) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: nuevoId('pro'), createdAt: new Date('2026-11-29T12:00:00Z'), updatedAt: new Date('2026-11-29T12:00:00Z'), ...data } as Fila;
        programaciones.push(p);
        return p;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => Object.assign(programaciones.find((p) => p.id === where.id) as Fila, data, { updatedAt: new Date('2026-11-30T12:00:00Z') }),
      delete: async ({ where }: { where: { id: string } }) => programaciones.splice(programaciones.findIndex((p) => p.id === where.id), 1)[0],
    },
    $transaction: async <T,>(fn: (tx: unknown) => Promise<T>) => fn(db),
  };
  return { db, versiones, plantillas, programaciones };
}

function armar() {
  const base = baseFalsa();
  const registro = { sitio: jest.fn(async (_e: { accion: string }) => undefined) };
  const service = new SitioService(base.db as unknown as PrismaService, registro as unknown as PlatformAdminLogService);
  return { ...base, registro, service };
}

const NAVIDAD = { base: 'navidad', color: '#ef4444', efecto: 'nieve' };
const config = (titulo: string, tematica: Record<string, unknown> = {}) => ({ contenido: { hero: { titulo } }, tematica });
const dia = (d: string) => `${d}T00:00:00-03:00`;
const EL_10 = new Date('2026-12-10T15:00:00-03:00');
const EL_30 = new Date('2026-12-30T15:00:00-03:00');

describe('SitioService: borrador y publicación', () => {
  it('sin nada guardado el sitio va como viene en el código', async () => {
    const { service } = armar();
    expect(await service.publico()).toEqual({ config: null, revision: '0.base' });
    expect(await service.estado()).toMatchObject({ version: 0, publicado: null, borrador: null, programacionVigente: null });
  });

  it('guardar el borrador no cambia lo que se ve', async () => {
    const { service, registro } = armar();
    const estado = await service.guardarBorrador('admin-ale', { config: config('Borrador'), version: 0 });
    expect(estado).toMatchObject({ version: 1, publicado: null, borrador: config('Borrador'), borradorPor: 'Ale' });
    expect((await service.publico()).config).toBeNull();
    expect(registro.sitio).toHaveBeenCalledWith(expect.objectContaining({ accion: 'borrador_guardado', adminId: 'admin-ale' }));
  });

  it('publicar deja lo publicado, borra el borrador y suma una versión al historial', async () => {
    const { service, versiones, registro } = armar();
    await service.guardarBorrador('admin-ale', { config: config('Borrador'), version: 0 });
    const estado = await service.publicar('admin-mati', { config: config('Publicado'), version: 1, nota: '  Cambio de título  ' });

    expect(estado).toMatchObject({ version: 2, publicado: config('Publicado'), publicadoPor: 'Mati', borrador: null, borradorPor: null });
    expect((await service.publico()).config).toEqual(config('Publicado'));
    expect(versiones).toHaveLength(1);
    expect(versiones[0]).toMatchObject({ numero: 1, nota: 'Cambio de título', autor: 'Mati', config: config('Publicado') });
    expect(registro.sitio).toHaveBeenCalledWith(expect.objectContaining({ accion: 'publicado', detalle: { numero: 1, nota: 'Cambio de título' } }));
  });

  it('con una versión vieja contesta 409 y no pisa nada', async () => {
    const { service, versiones } = armar();
    await service.publicar('admin-ale', { config: config('De Ale'), version: 0 });
    // Mati tenía abierto el editor desde antes de que Ale publicara.
    await expect(service.publicar('admin-mati', { config: config('De Mati'), version: 0 })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.guardarBorrador('admin-mati', { config: config('De Mati'), version: 0 })).rejects.toBeInstanceOf(ConflictException);
    expect((await service.estado()).publicado).toEqual(config('De Ale'));
    expect(versiones).toHaveLength(1);
  });

  it('descartar borra el borrador y, si no había, no hace nada', async () => {
    const { service } = armar();
    expect(await service.descartarBorrador('admin-ale', { version: 0 })).toMatchObject({ version: 0, borrador: null });
    await service.guardarBorrador('admin-ale', { config: config('Borrador'), version: 0 });
    expect(await service.descartarBorrador('admin-ale', { version: 1 })).toMatchObject({ version: 2, borrador: null, borradorPor: null });
  });

  it('un documento inválido es un 400 con el motivo, no un 500', async () => {
    const { service } = armar();
    await expect(service.publicar('admin-ale', { config: { contenido: {}, otra: {} }, version: 0 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.publicar('admin-ale', { config: { contenido: { t: 'x'.repeat(5000) } }, version: 0 })).rejects.toThrow(/demasiado largo/);
  });

  it(`el historial conserva las últimas ${HISTORIAL_MAX} publicaciones`, async () => {
    const { service, versiones } = armar();
    for (let i = 0; i < HISTORIAL_MAX + 3; i++) await service.publicar('admin-ale', { config: config(`v${i + 1}`), version: i });
    expect(versiones).toHaveLength(HISTORIAL_MAX);
    const numeros = (await service.versiones()).map((v) => v.numero);
    expect(numeros[0]).toBe(HISTORIAL_MAX + 3);
    expect(numeros[numeros.length - 1]).toBe(4);
    // La lista no trae la config (pesa); el detalle sí.
    expect(await service.versiones()).not.toContainEqual(expect.objectContaining({ config: expect.anything() }));
    expect((await service.version(versiones[0].id)).config).toBeDefined();
    await expect(service.version('no-existe')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('si quien publica ya no está entre los admins, igual queda un nombre', async () => {
    const { service, versiones } = armar();
    await service.publicar('admin-borrado', { config: config('x'), version: 0 });
    expect(versiones[0].autor).toBe('Equipo de Órbita');
  });
});

describe('SitioService: programaciones', () => {
  const navidad = { nombre: 'Navidad', tematica: NAVIDAD, desde: dia('2026-12-08'), hasta: dia('2026-12-26') };

  it('mientras dura, su temática reemplaza a la publicada y el contenido no cambia', async () => {
    const { service } = armar();
    await service.publicar('admin-ale', { config: config('Título de siempre', { base: 'original' }), version: 0 });
    await service.crearProgramacion('admin-ale', navidad, new Date('2026-11-29T12:00:00-03:00'));

    const antes = await service.publico(new Date('2026-12-07T23:59:00-03:00'));
    expect(antes.config).toEqual(config('Título de siempre', { base: 'original' }));

    const durante = await service.publico(EL_10);
    expect(durante.config).toEqual(config('Título de siempre', NAVIDAD));
    expect(durante.revision).not.toBe(antes.revision);

    expect((await service.publico(EL_30)).config).toEqual(config('Título de siempre', { base: 'original' }));
    expect(await service.estado(EL_10)).toMatchObject({ programacionVigente: { nombre: 'Navidad' } });
  });

  it('se ve aunque nunca se haya publicado nada', async () => {
    const { service } = armar();
    await service.crearProgramacion('admin-ale', navidad, new Date('2026-11-29T12:00:00-03:00'));
    expect((await service.publico(EL_10)).config).toEqual({ contenido: {}, tematica: NAVIDAD });
  });

  it('la respuesta pública no se guarda en memoria más allá del próximo cambio', async () => {
    const { service } = armar();
    await service.crearProgramacion('admin-ale', navidad, new Date('2026-11-29T12:00:00-03:00'));
    // Dos segundos antes de que empiece: todavía sin temática...
    expect((await service.publico(new Date('2026-12-07T23:59:58-03:00'))).config).toBeNull();
    // ...y apenas empieza ya se ve, sin esperar los quince segundos de memoria.
    expect((await service.publico(new Date('2026-12-08T00:00:00-03:00'))).config).toEqual({ contenido: {}, tematica: NAVIDAD });
  });

  it('publicar, programar y borrar una programación vacían la memoria', async () => {
    const { service } = armar();
    const t = new Date('2026-12-10T15:00:00-03:00');
    expect((await service.publico(t)).config).toBeNull();
    await service.publicar('admin-ale', { config: config('Nuevo'), version: 0 });
    expect((await service.publico(t)).config).toEqual(config('Nuevo'));
    const creada = await service.crearProgramacion('admin-ale', navidad, t);
    expect((await service.publico(t)).config).toEqual(config('Nuevo', NAVIDAD));
    await service.borrarProgramacion('admin-ale', creada.id);
    expect((await service.publico(t)).config).toEqual(config('Nuevo'));
  });

  it('valida las fechas', async () => {
    const { service } = armar();
    await expect(service.crearProgramacion('admin-ale', { ...navidad, desde: dia('2026-12-26'), hasta: dia('2026-12-08') }, EL_10)).rejects.toThrow(/posterior/);
    await expect(service.crearProgramacion('admin-ale', navidad, new Date('2027-01-05T12:00:00-03:00'))).rejects.toThrow(/ya pasó/);
  });

  it('una que ya terminó se puede apagar o renombrar, pero no estirar hacia atrás', async () => {
    const { service } = armar();
    const creada = await service.crearProgramacion('admin-ale', navidad, new Date('2026-11-29T12:00:00-03:00'));
    const despues = new Date('2027-01-05T12:00:00-03:00');
    const editada = await service.editarProgramacion('admin-ale', creada.id, { ...navidad, nombre: 'Navidad 2026', activa: false }, despues);
    expect(editada).toMatchObject({ nombre: 'Navidad 2026', activa: false, estado: 'apagada' });
    await expect(service.editarProgramacion('admin-ale', creada.id, { ...navidad, hasta: dia('2026-12-30') }, despues)).rejects.toThrow(/ya pasó/);
    await expect(service.editarProgramacion('admin-ale', 'no-existe', navidad, despues)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('la lista dice en qué anda cada una', async () => {
    const { service } = armar();
    const creacion = new Date('2026-11-29T12:00:00-03:00');
    await service.crearProgramacion('admin-ale', { ...navidad, nombre: 'Diciembre', desde: dia('2026-12-01'), hasta: dia('2027-01-01') }, creacion);
    await service.crearProgramacion('admin-ale', navidad, creacion);
    await service.crearProgramacion('admin-ale', { ...navidad, nombre: 'Reyes', desde: dia('2027-01-02'), hasta: dia('2027-01-07') }, creacion);
    await service.crearProgramacion('admin-ale', { ...navidad, nombre: 'Apagada', activa: false }, creacion);
    const estados = Object.fromEntries((await service.programaciones(EL_10)).map((p) => [p.nombre, p.estado]));
    expect(estados).toEqual({ Diciembre: 'tapada', Navidad: 'en_curso', Reyes: 'programada', Apagada: 'apagada' });
    const despues = Object.fromEntries((await service.programaciones(new Date('2027-01-03T12:00:00-03:00'))).map((p) => [p.nombre, p.estado]));
    expect(despues).toMatchObject({ Diciembre: 'terminada', Navidad: 'terminada', Reyes: 'en_curso' });
  });
});

describe('SitioService: plantillas', () => {
  it('crea, edita y borra, y registra cada cosa', async () => {
    const { service, registro, plantillas } = armar();
    const creada = await service.crearPlantilla('admin-ale', { nombre: '  Navidad 2026 ', descripcion: ' ', tematica: NAVIDAD });
    expect(creada).toMatchObject({ nombre: 'Navidad 2026', descripcion: null, tematica: NAVIDAD, autor: 'Ale' });

    const editada = await service.editarPlantilla('admin-mati', creada.id, { nombre: 'Navidad', descripcion: 'Roja con nieve', tematica: { ...NAVIDAD, efecto: 'ninguno' } });
    expect(editada).toMatchObject({ nombre: 'Navidad', descripcion: 'Roja con nieve', tematica: { efecto: 'ninguno' }, autor: 'Ale' });

    expect(await service.borrarPlantilla('admin-ale', creada.id)).toEqual({ ok: true });
    expect(plantillas).toHaveLength(0);
    await expect(service.borrarPlantilla('admin-ale', creada.id)).rejects.toBeInstanceOf(NotFoundException);
    expect(registro.sitio.mock.calls.map(([e]) => e.accion)).toEqual(['plantilla_creada', 'plantilla_editada', 'plantilla_borrada']);
  });

  it('una temática inválida no se guarda y hay un tope de plantillas', async () => {
    const { service, plantillas } = armar();
    await expect(service.crearPlantilla('admin-ale', { nombre: 'Mala', tematica: { constructor: 1 } })).rejects.toBeInstanceOf(BadRequestException);
    expect(plantillas).toHaveLength(0);
    for (let i = 0; i < PLANTILLAS_MAX; i++) await service.crearPlantilla('admin-ale', { nombre: `P${i}`, tematica: NAVIDAD });
    await expect(service.crearPlantilla('admin-ale', { nombre: 'Una más', tematica: NAVIDAD })).rejects.toThrow(/Ya hay/);
  });
});
