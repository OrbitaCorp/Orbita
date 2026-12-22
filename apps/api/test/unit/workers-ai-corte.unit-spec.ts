import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { WorkersAiAdapter } from '../../src/orbi/llm/workers-ai.adapter';

describe('Workers AI: una respuesta cortada por el tope de tokens', () => {
  const original = global.fetch;
  afterEach(() => { global.fetch = original; });

  const pedir = async (finish_reason: string) => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ finish_reason, message: { content: 'En Órbita pueden seguir usando su dominio y' } }] }) }) as unknown as typeof fetch;
    const adapter = new WorkersAiAdapter({ get: (k: string) => (k === 'CF_LLM_MODEL' ? undefined : 'x') } as unknown as ConfigService);
    let texto = '';
    for await (const ev of adapter.streamChat({ messages: [{ role: 'user', content: 'hola' }] })) if (ev.type === 'text') texto += ev.chunk;
    return texto;
  };

  it('no manda la frase a medias: falla para que conteste el siguiente proveedor', async () => {
    await expect(pedir('length')).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(pedir('stop')).resolves.toContain('Órbita');
  });
});
