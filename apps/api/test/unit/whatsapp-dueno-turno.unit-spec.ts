import type { LlmEvent, LlmMessage } from '../../src/orbi/llm/llm-adapter.interface';
import { borradorVacio, type BorradorProducto } from '../../src/whatsapp/whatsapp-dueno-borrador';
import { HerramientasDelDueno } from '../../src/whatsapp/whatsapp-dueno-tools';
import { turnoDelDueno, type EntradaDelTurno } from '../../src/whatsapp/whatsapp-dueno-turno';

// El turno de Orbi con el dueño, en dos pasos: 1) EXTRAER los datos del mensaje con una sola herramienta, 2) si quedó completo el
// sistema muestra el resumen; si no, conversa la IA con los datos ya guardados.

const uso = (): LlmEvent => ({ type: 'usage', usage: { model: 'm', promptTokens: 1000, completionTokens: 100, provider: 'groq' } });
const llamada = (name: string, args: Record<string, unknown> = {}, id = `c-${name}`): LlmEvent => ({ type: 'tool_call', call: { id, name, arguments: args } });
const vuelta = (...e: LlmEvent[]): LlmEvent[] => [...e, uso(), { type: 'done' }];
const texto = (t: string) => vuelta({ type: 'text', chunk: t });

const CATEGORIAS = [{ id: 'cat-1', name: 'Calzado' }, { id: 'cat-2', name: 'Ropa' }];

function armar(o: { inicial?: BorradorProducto; vueltas: (LlmEvent[] | Error)[]; hayTexto?: boolean; historial?: LlmMessage[]; vidriera?: boolean }) {
  const herramientas = new HerramientasDelDueno(o.inicial ?? borradorVacio(), { categorias: async () => CATEGORIAS, crearCategoria: async (n) => ({ id: 'cat-n', name: n }), vidriera: !!o.vidriera });
  const pedidos: { tools: string[]; sistema: string; mensajes: LlmMessage[] }[] = [];
  const cola = [...o.vueltas];
  const llm: any = {
    streamChat: jest.fn().mockImplementation(async function* ({ messages, tools }: { messages: LlmMessage[]; tools?: { name: string }[] }) {
      pedidos.push({ tools: (tools ?? []).map((t) => t.name), sistema: messages[0].content, mensajes: messages.map((m) => ({ ...m })) });
      const siguiente = cola.shift() ?? texto('ok');
      if (siguiente instanceof Error) throw siguiente;
      for (const ev of siguiente) yield ev;
    }),
  };
  const entrada: EntradaDelTurno = {
    llm, herramientas, historial: o.historial ?? [{ role: 'user', content: 'zapatillas nike 45 mil' }], hayTexto: o.hayTexto ?? true,
    tienda: 'Rama', nombreDelDueno: 'Lucía', vidriera: !!o.vidriera, categorias: CATEGORIAS.map((c) => c.name), fotosNuevas: 0,
  };
  return { entrada, herramientas, llm, pedidos };
}

describe('turnoDelDueno', () => {
  it('si lo que dijo completa el producto, el sistema muestra el resumen y la IA no conversa', async () => {
    const t = armar({ vueltas: [vuelta(llamada('actualizar_borrador', { nombre: 'Zapatillas Nike', precio: 45000, categoria: 'calzado', stock: 3 }))] });
    const r = await turnoDelDueno(t.entrada);
    expect(r.texto).toBe('');
    expect(t.herramientas.pidioResumen).toBe(true);
    expect(t.herramientas.borrador).toMatchObject({ nombre: 'Zapatillas Nike', fase: 'CONFIRMANDO', categoria: { nombre: 'Calzado' } });
    expect(t.llm.streamChat).toHaveBeenCalledTimes(1);
    expect(r.metricas.rounds).toBe(1);
  });

  it('la extracción tiene UNA sola herramienta y un prompt que solo extrae; la conversación tiene todas', async () => {
    const t = armar({ vueltas: [vuelta(llamada('actualizar_borrador', { nombre: 'Zapatillas' })), texto('¿A qué precio?')] });
    await turnoDelDueno(t.entrada);
    expect(t.pedidos[0].tools).toEqual(['actualizar_borrador']);
    expect(t.pedidos[0].sistema).toContain('pasás lo que dijo a datos');
    expect(t.pedidos[1].tools).toEqual([
      'actualizar_borrador', 'ver_categorias', 'crear_categoria', 'quitar_foto', 'separar_fotos',
      'definir_variantes', 'cargar_variantes', 'asignar_foto', 'cargar_ficha_tecnica', 'fotos_para_producto_existente',
      'mostrar_resumen', 'descartar_borrador',
    ]);
    expect(t.pedidos[1].sistema).toContain('ya guardó los datos');
  });

  it('si falta algo, conversa la IA con los datos ya guardados en el estado', async () => {
    const t = armar({ vueltas: [vuelta(llamada('actualizar_borrador', { nombre: 'Remera lisa', precio: 9500, categoria: 'ropa' })), texto('¿Cuántas unidades tenés?')] });
    const r = await turnoDelDueno(t.entrada);
    expect(r.texto).toBe('¿Cuántas unidades tenés?');
    expect(t.herramientas.pidioResumen).toBe(false);
    expect(t.pedidos[1].sistema).toContain('"nombre":"Remera lisa"');
    expect(t.pedidos[1].sistema).toContain('el stock (cuántas unidades hay)');
  });

  it('el fallo típico de un modelo chico (entiende el número pero no lo guarda) se corrige con un segundo intento', async () => {
    const t = armar({ vueltas: [texto('Entendido'), vuelta(llamada('actualizar_borrador', { nombre: 'Zapatillas Nike', precio: 45000, categoria: 'Calzado', stock: 3 }))] });
    await turnoDelDueno(t.entrada);
    expect(t.herramientas.borrador.precio).toBe(45000);
    expect(t.pedidos[1].mensajes.at(-1)?.content).toContain('trae números');
    expect(t.herramientas.pidioResumen).toBe(true);
  });

  it('si el mensaje no trae números no se insiste', async () => {
    const t = armar({ historial: [{ role: 'user', content: 'hola' }], vueltas: [texto(''), texto('¡Hola! ¿Qué producto cargamos?')] });
    const r = await turnoDelDueno(t.entrada);
    expect(t.llm.streamChat).toHaveBeenCalledTimes(2); // extraer (sin nada) + conversar
    expect(r.texto).toBe('¡Hola! ¿Qué producto cargamos?');
  });

  it('con solo fotos (sin texto) no hay nada que extraer: conversa directo', async () => {
    const t = armar({ hayTexto: false, historial: [{ role: 'user', content: '[mandó 2 fotos]' }], vueltas: [texto('Recibí las fotos. ¿Cómo se llama?')] });
    const r = await turnoDelDueno(t.entrada);
    expect(t.llm.streamChat).toHaveBeenCalledTimes(1);
    expect(t.pedidos[0].tools).toContain('mostrar_resumen');
    expect(r.texto).toContain('¿Cómo se llama?');
  });

  it('si habló de variantes no muestra el resumen aunque los datos estén completos: lo explica la IA', async () => {
    const t = armar({
      vueltas: [vuelta(llamada('actualizar_borrador', { nombre: 'Remera', precio: 8000, categoria: 'ropa', stock: 5, menciona_variantes: true })), texto('Las variantes todavía no se cargan por acá.')],
    });
    const r = await turnoDelDueno(t.entrada);
    expect(t.herramientas.pidioResumen).toBe(false);
    expect(t.pedidos[1].sistema).toContain('habló de variantes');
    expect(r.texto).toContain('variantes');
  });

  it('una categoría que no existe no se guarda ni se muestra el resumen: la IA se entera del problema', async () => {
    const t = armar({ vueltas: [vuelta(llamada('actualizar_borrador', { nombre: 'Notebook', precio: 900000, stock: 2, categoria: 'Computación' })), texto('No tengo "Computación". ¿La creo?')] });
    await turnoDelDueno(t.entrada);
    expect(t.herramientas.borrador.categoria).toBeUndefined();
    expect(t.herramientas.pidioResumen).toBe(false);
    expect(t.pedidos[1].sistema).toContain('NO pudo guardar');
    expect(t.pedidos[1].sistema).toContain('No existe la categoría "Computación"');
  });

  it('si lo que dijo no cambia nada del producto, no se muestra el resumen de nuevo', async () => {
    const completo: BorradorProducto = { ...borradorVacio(), nombre: 'Zapatillas', precio: 45000, stock: 3, categoria: { id: 'cat-1', nombre: 'Calzado' } };
    const t = armar({ inicial: completo, historial: [{ role: 'user', content: '¿puedo cambiarlo después?' }], vueltas: [texto(''), texto('Sí, cuando quieras.')] });
    const r = await turnoDelDueno(t.entrada);
    expect(t.herramientas.pidioResumen).toBe(false);
    expect(r.texto).toBe('Sí, cuando quieras.');
  });

  it('un cambio sobre un producto completo vuelve a mostrar el resumen', async () => {
    const completo: BorradorProducto = { ...borradorVacio(), nombre: 'Zapatillas', precio: 45000, stock: 3, categoria: { id: 'cat-1', nombre: 'Calzado' }, fase: 'CONFIRMANDO' };
    const t = armar({ inicial: completo, historial: [{ role: 'user', content: 'cambiale el precio a 50 mil' }], vueltas: [vuelta(llamada('actualizar_borrador', { precio: 50000 }))] });
    await turnoDelDueno(t.entrada);
    expect(t.herramientas.borrador.precio).toBe(50000);
    expect(t.herramientas.pidioResumen).toBe(true);
  });

  it('el paso de extracción no puede usar otras herramientas aunque el modelo las pida', async () => {
    const t = armar({ vueltas: [vuelta(llamada('descartar_borrador')), texto('ok')], historial: [{ role: 'user', content: 'hola' }] });
    await turnoDelDueno(t.entrada);
    expect(t.herramientas.descartado).toBe(false);
  });

  it('si la extracción falla, la conversación sigue (no se pierde el turno)', async () => {
    const t = armar({ historial: [{ role: 'user', content: 'hola' }], vueltas: [new Error('429'), texto('¡Hola! ¿Qué cargamos?')] });
    const r = await turnoDelDueno(t.entrada);
    expect(r.texto).toBe('¡Hola! ¿Qué cargamos?');
  });

  it('si el proveedor rechaza la vuelta antes de empezar (una herramienta mal escrita), se reintenta una vez', async () => {
    const t = armar({ hayTexto: false, vueltas: [new Error('attempted to call tool descartar_borrario'), texto('Dale, ¿cómo se llama?')] });
    const r = await turnoDelDueno(t.entrada);
    expect(r.texto).toBe('Dale, ¿cómo se llama?');
    expect(t.llm.streamChat).toHaveBeenCalledTimes(2);
  });

  it('si el rechazo se repite, el error sube', async () => {
    const t = armar({ hayTexto: false, vueltas: [new Error('uno'), new Error('dos')] });
    await expect(turnoDelDueno(t.entrada)).rejects.toThrow('dos');
  });

  it('suma el consumo de todas las llamadas del turno', async () => {
    const t = armar({ vueltas: [vuelta(llamada('actualizar_borrador', { nombre: 'Zapatillas' })), texto('¿A qué precio?')] });
    const r = await turnoDelDueno(t.entrada);
    expect(r.metricas).toMatchObject({ rounds: 2, provider: 'groq', promptTokens: 2000, completionTokens: 200 });
    expect(r.metricas.toolsUsed).toEqual(['actualizar_borrador']);
  });
});
