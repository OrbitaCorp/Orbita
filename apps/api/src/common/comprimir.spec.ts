import express from 'express';
import request from 'supertest';
import { comprimirReservas, seComprime } from './comprimir';

const app = express();
app.use(comprimirReservas());
const muchos = Array.from({ length: 300 }, (_, i) => ({ id: i, clienteNombre: 'Ana Ruiz', estado: 'CONFIRMADA' }));
app.use((_req, res) => { res.json(muchos); });

describe('comprimirReservas', () => {
  it('la agenda viaja comprimida y llega igual', async () => {
    const r = await request(app).get('/api/v1/reservas?modulo=TURNOS').set('Accept-Encoding', 'gzip');
    expect(r.headers['content-encoding']).toBe('gzip');
    expect(r.body).toEqual(muchos);
  });

  it('a quien no lo entiende le llega sin comprimir', async () => {
    const r = await request(app).get('/api/v1/reservas').set('Accept-Encoding', 'identity');
    expect(r.headers['content-encoding']).toBeUndefined();
    expect(r.body).toEqual(muchos);
  });

  it('lo demás no se toca', async () => {
    const r = await request(app).get('/api/v1/orbi/chat').set('Accept-Encoding', 'gzip');
    expect(r.headers['content-encoding']).toBeUndefined();
    expect(seComprime({ method: 'POST', path: '/api/v1/reservas' })).toBe(false);
    expect(seComprime({ method: 'GET', path: '/api/v1/reservas-otra' })).toBe(false);
    expect(seComprime({ method: 'GET', path: '/api/v1/reservas/clientes' })).toBe(true);
  });
});
