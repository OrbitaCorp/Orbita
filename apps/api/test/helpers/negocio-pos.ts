import request from 'supertest';
import * as argon2 from 'argon2';
import { INestApplication } from '@nestjs/common';
import { createTestApp, closeTestApp } from './test-app';
import { limpiarNegocios } from './limpiar-negocio';
import { PrismaService } from '../../src/prisma/prisma.service';
import { PERMISSIONS } from '../../src/common/permisos/catalogo';

// Un negocio de punto de venta para un e2e, con su dueño y su cajero. Cada archivo crea el suyo y lo borra al terminar:
// así pueden correr a la vez.

export const uuid = () => crypto.randomUUID();
/** El día de hoy en Argentina (AAAA-MM-DD), más tantos días. */
export const dia = (mas: number) => new Date(Date.now() - 3 * 3_600_000 + mas * 86_400_000).toISOString().slice(0, 10);

export interface Resultado { id: string; estado: string; motivo?: string; numero?: number; cajaId?: string | null; avisos?: string[] }
export interface Producto { id: string; productoId: string; nombre: string; detalle: string | null; codigo: string | null; precio: number; costo: number | null; stock: number | null; mayor: number | null }
type Metodo = 'get' | 'post' | 'put' | 'delete';

export class NegocioPos {
  app!: INestApplication;
  prisma!: PrismaService;
  businessId = '';
  owner = '';
  cajero = '';
  readonly marca = uuid().slice(0, 8);
  readonly caja = uuid();
  /** nombre → id de la variante */
  readonly p: Record<string, string> = {};

  /** Desde qué sucursal pide la computadora. Vacío: la principal. */
  sucursal = '';
  /** Suma a alguien al equipo con esos permisos y devuelve su sesión. */
  entrar!: (name: string, codigos: string[]) => Promise<string>;

  async crear(): Promise<void> {
    this.app = await createTestApp();
    this.prisma = this.app.get(PrismaService);
    const clave = `e2e-${uuid()}`;
    const passwordHash = await argon2.hash(clave, { type: argon2.argon2id });
    this.businessId = (await this.prisma.business.create({ data: { name: 'POS e2e', industry: 'pos', subrubros: ['super'], subdomain: `e2e-pos-${this.marca}`, mode: 'FULL', isActive: true, isTest: true } })).id;
    const { businessId } = this;
    await this.prisma.branch.create({ data: { businessId, name: 'Principal', isDefault: true } });
    await this.prisma.posConfig.create({ data: { businessId } });
    this.entrar = async (name: string, codigos: string[]): Promise<string> => {
      const rol = await this.prisma.role.create({ data: { businessId, name, color: '#3B82F6', isDefault: true } });
      const permisos = await this.prisma.permission.findMany({ where: { code: { in: codigos } }, select: { id: true } });
      await this.prisma.rolePermission.createMany({ data: permisos.map((x) => ({ roleId: rol.id, permissionId: x.id })) });
      const email = `${name}@e2e-pos-${this.marca}.test`;
      await this.prisma.member.create({ data: { businessId, name, email, roleId: rol.id, status: 'ACTIVE', hasTempPassword: false, passwordHash, emailVerified: true } });
      const { body } = await this.http().post('/api/v1/auth/login').send({ email, password: clave });
      if (!body.token) throw new Error(`No pudo entrar ${name}: ${JSON.stringify(body)}`);
      return body.token;
    };
    this.owner = await this.entrar('owner', PERMISSIONS.map((x) => x.code));
    this.cajero = await this.entrar('empleado', ['pos.sell']);
  }

  async borrar(): Promise<void> {
    try {
      if (!this.businessId) return;
      await limpiarNegocios(this.prisma, [this.businessId]);
      if (await this.prisma.business.count({ where: { id: this.businessId } })) throw new Error('Quedó sin borrar el negocio de la prueba.');
    } finally {
      await closeTestApp();
    }
  }

  http() { return request(this.app.getHttpServer()); }
  async pedir(metodo: Metodo, ruta: string, cuerpo?: object, token = this.owner) {
    const r = await this.http()[metodo](`/api/v1/pos${ruta}`).set({ Authorization: `Bearer ${token}`, ...(this.sucursal ? { 'x-pos-sucursal': this.sucursal } : {}) }).send(cuerpo);
    return { status: r.status, body: r.body };
  }
  /** Lo mismo, esperando que ande. */
  async ok(metodo: Metodo, ruta: string, cuerpo?: object, token = this.owner) {
    const r = await this.pedir(metodo, ruta, cuerpo, token);
    if (r.status >= 300) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body;
  }
  async mandar(operaciones: Record<string, unknown>[]): Promise<Resultado[]> {
    return (await this.ok('post', '/sincronizar', { operaciones: operaciones.map((o) => ({ id: uuid(), fecha: new Date().toISOString(), ...o })) }, this.cajero)).resultados;
  }
  async cargar(nombre: string, datos: object): Promise<void> { this.p[nombre] = (await this.ok('post', '/productos', { nombre, ...datos })).id; }
  renglon(nombre: string, cantidad: number, precio: number, mas: object = {}) { return { varianteId: this.p[nombre], nombre, cantidad, precio, ...mas }; }
  arranque(token = this.owner, puesto = '') { return this.ok('get', `/arranque${puesto ? `?puesto=${encodeURIComponent(puesto)}` : ''}`, undefined, token); }
  async producto(nombre: string): Promise<Producto> { return (await this.arranque()).productos.find((x: Producto) => x.id === this.p[nombre]); }
  async stock(nombre: string): Promise<number | null> { return (await this.producto(nombre)).stock; }
}
