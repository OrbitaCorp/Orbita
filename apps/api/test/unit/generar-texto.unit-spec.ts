import type { ConfigService } from '@nestjs/config';
import * as gemini from '../../src/orbi/llm/gemini-client';
import * as groq from '../../src/orbi/llm/groq-client';
import { generarTexto } from '../../src/orbi/llm/text-generation';

const config = { get: (k: string) => (k === 'GROQ_API_KEY' ? 'k' : undefined) } as unknown as ConfigService;
const opts = { system: 's', user: 'u', maxTokens: 10, geminiModel: 'g' };

describe('generarTexto', () => {
  const generateContent = jest.fn();
  const create = jest.fn();
  beforeEach(() => {
    jest.spyOn(gemini, 'createGeminiClient').mockReturnValue({ models: { generateContent } } as never);
    jest.spyOn(groq, 'createGroqClient').mockReturnValue({ chat: { completions: { create } } } as never);
    generateContent.mockReset().mockResolvedValue({ text: 'de gemini' });
    create.mockReset().mockResolvedValue({ choices: [{ message: { content: 'de groq' } }] });
  });
  afterEach(() => jest.restoreAllMocks());

  it('si Gemini pasa la espera, contesta Groq con el modelo pedido', async () => {
    generateContent.mockReturnValue(new Promise(() => undefined));
    await expect(generarTexto(config, { ...opts, esperaMs: 20, groqModel: 'grande' })).resolves.toMatchObject({ text: 'de groq', model: 'grande' });
  });

  it('sin espera ni pedido directo, todo sigue igual: primero Gemini y Groq con el modelo chico', async () => {
    await expect(generarTexto(config, opts)).resolves.toMatchObject({ text: 'de gemini', viaFallback: false });
    generateContent.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    await expect(generarTexto(config, opts)).resolves.toMatchObject({ model: groq.GROQ_AUX_MODEL });
    generateContent.mockRejectedValue(Object.assign(new Error('x'), { status: 400 }));
    await expect(generarTexto(config, opts)).rejects.toThrow('x');
  });

  it('directo a Groq no toca Gemini, salvo que Groq no esté configurado', async () => {
    await expect(generarTexto(config, { ...opts, directoAGroq: true })).resolves.toMatchObject({ text: 'de groq' });
    expect(generateContent).not.toHaveBeenCalled();
    await expect(generarTexto({ get: () => undefined } as never, { ...opts, directoAGroq: true })).resolves.toMatchObject({ text: 'de gemini' });
  });
});
