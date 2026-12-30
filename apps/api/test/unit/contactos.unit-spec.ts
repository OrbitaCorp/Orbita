import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ContactosService } from '../../src/contactos/contactos.service';
import { leerConversion } from '../../src/contactos/conversion-google';
import { RegistrarContactoDto } from '../../src/contactos/dto/contactos.dto';

const DESTINO = '11111111-2222-3333-4444-555555555555';
const FRAGMENTO = `<!-- Event snippet for Contacto conversion page -->
<script>
function gtag_report_conversion(url) {
  gtag('event', 'conversion', {
      'send_to': 'AW-123456789/AbC-D_efG-h12_34-567',
      'event_callback': callback
  });
  return false;
}
</script>`;

function armar({ industry = 'turismo', esDelNegocio = true } = {}) {
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ id: 'b1', industry, deletedAt: null }) },
    product: {
      findFirst: jest.fn().mockResolvedValue(esDelNegocio ? { id: DESTINO } : null),
      findMany: jest.fn().mockResolvedValue([{ id: DESTINO, name: 'Aeropuerto' }]),
    },
    storeVisit: { count: jest.fn().mockResolvedValue(200) },
    contactTapDaily: { groupBy: jest.fn().mockResolvedValue([]), aggregate: jest.fn().mockResolvedValue({ _sum: { taps: null } }) },
    googleAdsTag: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn(), deleteMany: jest.fn() },
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  // Los valores del INSERT, en orden: negocio, día, botón, lugar, si vino de un anuncio.
  const guardado = () => prisma.$executeRaw.mock.calls.map((c) => c.slice(1));
  return { prisma, guardado, svc: new ContactosService(prisma as never) };
}

describe('contactos del sitio de Traslados', () => {
  it('suma uno al destino, con el día de Argentina y si vino de un anuncio', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-29T01:30:00Z') });
    const { svc, guardado } = armar();
    expect(await svc.registrar('viajes', { canal: 'llamar', lugar: DESTINO, deAnuncio: true })).toEqual({ ok: true });
    await svc.registrar('viajes', { canal: 'whatsapp', lugar: 'blog' });
    expect(guardado()).toEqual([['b1', '2026-12-28', 'llamar', DESTINO, true], ['b1', '2026-12-28', 'whatsapp', 'blog', false]]);
    jest.useRealTimers();
  });

  it('un destino ajeno o inventado cuenta para la página de inicio', async () => {
    const { svc, guardado } = armar({ esDelNegocio: false });
    await svc.registrar('viajes', { canal: 'llamar', lugar: DESTINO });
    await svc.registrar('viajes', { canal: 'llamar', lugar: '<script>' });
    expect(guardado().map((g) => g[3])).toEqual(['inicio', 'inicio']);
  });

  it('no cuenta para una tienda, y si la base falla el visitante no se entera', async () => {
    const tienda = armar({ industry: 'indumentaria' });
    expect(await tienda.svc.registrar('ropa', { canal: 'llamar', lugar: 'inicio' })).toEqual({ ok: false });
    expect(tienda.guardado()).toEqual([]);
    const caida = armar();
    caida.prisma.$executeRaw.mockRejectedValue(new Error('no existe la tabla'));
    expect(await caida.svc.registrar('viajes', { canal: 'llamar', lugar: 'inicio' })).toEqual({ ok: false });
  });

  it('solo acepta los dos botones', () => {
    const errores = (d: object) => validateSync(plainToInstance(RegistrarContactoDto, d)).map((e) => e.property);
    expect(errores({ canal: 'whatsapp', lugar: 'inicio', deAnuncio: false })).toEqual([]);
    expect(errores({ canal: 'email', lugar: 'x'.repeat(41), deAnuncio: 'si' })).toEqual(['canal', 'lugar', 'deAnuncio']);
  });

  it('el resumen suma por botón, por anuncio y por lugar, de mayor a menor', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-28T15:00:00Z') });
    const { svc, prisma } = armar();
    const f = (channel: string, place: string, fromAds: boolean, taps: number) => ({ channel, place, fromAds, _sum: { taps } });
    prisma.contactTapDaily.groupBy.mockResolvedValue([f('llamar', 'inicio', false, 3), f('whatsapp', DESTINO, true, 5), f('llamar', DESTINO, false, 1), f('whatsapp', '99999999-2222-3333-4444-555555555555', false, 1)]);
    prisma.contactTapDaily.aggregate.mockResolvedValue({ _sum: { taps: 4 } });
    expect(await svc.resumen('b1')).toEqual({
      dias: 30, total: 10, totalAnterior: 4, llamadas: 4, whatsapp: 6, deAnuncios: 5, visitas: 200,
      lugares: [
        { id: DESTINO, nombre: 'Aeropuerto', contactos: 6 },
        { id: 'inicio', nombre: 'Página de inicio', contactos: 3 },
        { id: '99999999-2222-3333-4444-555555555555', nombre: 'Un destino que borraste', contactos: 1 },
      ],
    });
    // 30 días con hoy adentro, y los 30 de antes sin pisarse.
    const dia = (d: Date) => d.toISOString().slice(0, 10);
    expect(dia(prisma.contactTapDaily.groupBy.mock.calls[0][0].where.day.gte)).toBe('2026-11-29');
    const antes = prisma.contactTapDaily.aggregate.mock.calls[0][0].where.day;
    expect([dia(antes.gte), dia(antes.lt)]).toEqual(['2026-10-30', '2026-11-29']);
    jest.useRealTimers();
  });

  it('saca la conversión del fragmento entero de Google o del código suelto', () => {
    const esperado = { conversionId: 'AW-123456789', label: 'AbC-D_efG-h12_34-567' };
    expect(leerConversion(FRAGMENTO)).toEqual(esperado);
    expect(leerConversion('  aw-123456789/AbC-D_efG-h12_34-567 ')).toEqual(esperado);
    expect(leerConversion("gtag('config', 'AW-123456789');")).toBeNull();
    expect(leerConversion('G-ABC123')).toBeNull();
  });

  it('guarda el código, y si falta la parte de la conversión lo explica', async () => {
    const { svc, prisma } = armar();
    expect(await svc.guardarConversion('b1', FRAGMENTO)).toEqual({ conversion: { conversionId: 'AW-123456789', label: 'AbC-D_efG-h12_34-567' } });
    expect(prisma.googleAdsTag.upsert).toHaveBeenCalledTimes(1);
    await expect(svc.guardarConversion('b1', "gtag('config', 'AW-123456789')")).rejects.toThrow('Falta el de la conversión');
    await expect(svc.guardarConversion('b1', 'hola')).rejects.toThrow('No encontramos el código');
    await expect(armar({ industry: 'indumentaria' }).svc.guardarConversion('b1', FRAGMENTO)).rejects.toThrow('Traslados');
  });
});
