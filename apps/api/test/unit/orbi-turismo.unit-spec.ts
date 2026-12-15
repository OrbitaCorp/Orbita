import 'reflect-metadata';
import { CambiarPlantillaTurismoTool, ListarTestimoniosTool, ModerarTestimonioTool } from '../../src/orbi/tools/definitions/turismo.tools';
import { OrbiSurface } from '../../src/orbi/dto/orbi-chat.dto';
import { aplicarCambios, borradorVacio, resumenDelBorrador } from '../../src/whatsapp/whatsapp-dueno-borrador';
import { esPedidoDeCarga } from '../../src/whatsapp/whatsapp-dueno-asistente';

describe('Orbi Turismo (tools + WhatsApp dueño)', () => {
  const ctx = {
    businessId: 'biz-turismo',
    userId: 'user-1',
    surface: OrbiSurface.PANEL,
    permissions: ['config.edit', 'catalog.view'],
  };

  it('CambiarPlantillaTurismoTool valida, describe y aplica la plantilla', async () => {
    const bizService = { setTurismoTemplate: jest.fn().mockResolvedValue({ homeTemplate: 'turismo-postal' }) };
    const tool = new CambiarPlantillaTurismoTool(bizService as never);

    expect((await tool.validarArgs({ template: 'vidriera' })).ok).toBe(false);
    expect((await tool.validarArgs({ template: 'turismo-postal' })).ok).toBe(true);
    expect(tool.describirAccion({ template: 'turismo-postal' })).toContain('Postal Inmersiva');

    const res = await tool.execute({ template: 'turismo-postal' }, ctx);
    expect(res.success).toBe(true);
    expect(bizService.setTurismoTemplate).toHaveBeenCalledWith('biz-turismo', { template: 'turismo-postal' });
  });

  it('ListarTestimoniosTool y ModerarTestimonioTool respetan aislamiento multi-tenant', async () => {
    const testService = {
      listForPanel: jest.fn().mockResolvedValue({
        items: [{ id: 't-1', authorName: 'Laura', authorOrigin: 'CABA', serviceName: 'Cataratas', rating: 5, text: 'Excelente', status: 'PENDING' }],
        counts: { PENDING: 1, APPROVED: 0, HIDDEN: 0 },
      }),
      updateStatus: jest.fn().mockResolvedValue({ id: 't-1', status: 'APPROVED' }),
    };
    const prismaMock = {
      testimonial: {
        findFirst: jest.fn().mockResolvedValue({ id: 't-1', authorName: 'Laura', rating: 5 }),
      },
    };

    const listar = new ListarTestimoniosTool(testService as never);
    const listRes = await listar.execute({ status: 'PENDING' }, ctx);
    expect(listRes.success).toBe(true);
    expect(testService.listForPanel).toHaveBeenCalledWith('biz-turismo', 'PENDING');

    const moderar = new ModerarTestimonioTool(testService as never, prismaMock as never);
    expect(await moderar.describirAccion({ testimonialId: 't-1', status: 'APPROVED' }, ctx)).toContain('Laura');
    const modRes = await moderar.execute({ testimonialId: 't-1', status: 'APPROVED' }, ctx);
    expect(modRes.success).toBe(true);
    expect(testService.updateStatus).toHaveBeenCalledWith('biz-turismo', 't-1', { status: 'APPROVED' });
  });

  it('borrador de WhatsApp en Turismo acepta precio 0 (A consultar) y lo resume bien', () => {
    const b0 = borradorVacio();
    const { borrador, errores } = aplicarCambios(
      b0,
      { nombre: 'Cataratas lado Argentino', precio: 0, descripcion: 'Traslado ida y vuelta desde el hotel.' },
      new Date(),
      { esTurismo: true },
    );
    expect(errores).toEqual([]);
    expect(borrador.precio).toBe(0);

    const resumen = resumenDelBorrador({ ...borrador, categoria: { id: 'c1', nombre: 'Argentina' } }, { esTurismo: true });
    expect(resumen).toContain('A consultar por WhatsApp');
    expect(resumen).toContain('Zona / Categoría: Argentina');
    expect(resumen).not.toContain('Stock');
  });

  it('esPedidoDeCarga detecta destinos y traslados además de productos', () => {
    expect(esPedidoDeCarga('quiero cargar un destino')).toBe(true);
    expect(esPedidoDeCarga('subir traslado al aeropuerto')).toBe(true);
    expect(esPedidoDeCarga('qué plantillas tenés')).toBe(false);
  });
});
