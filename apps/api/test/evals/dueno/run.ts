/**
 * Ejercita a Orbi cuando el DUEÑO le escribe para cargar un producto, contra el modelo de verdad.
 *
 *   pnpm test:evals:dueno                          # todos los casos, con la cadena de producción (Groq → Workers AI → Gemini)
 *   pnpm test:evals:dueno -- --caso=lucas          # solo los que matcheen ese texto
 *   pnpm test:evals:dueno -- --repeticiones=3      # cada caso N veces (el modelo no es determinista)
 *   pnpm test:evals:dueno -- --parte=1/4           # una de cuatro partes (para correrlas a la vez)
 *   pnpm test:evals:dueno -- --proveedor=groq      # un solo proveedor (gemini | groq | workers) para compararlos
 *
 * Usa el mismo turno (whatsapp-dueno-turno.ts), el mismo prompt y las mismas herramientas que el servicio real; lo único simulado
 * es la tienda (categorías fijas) y WhatsApp. OJO: llama a las APIs de verdad (cuesta poco y tarda). No está en el CI: se corre a mano
 * antes y después de tocar el prompt o de cambiar de modelo, igual que `pnpm test:evals`.
 */

import { resolve } from 'node:path';
import { config as cargarDotenv } from 'dotenv';
import { ConfigService } from '@nestjs/config';
import { GeminiAdapter } from '../../../src/orbi/llm/gemini.adapter';
import { GroqAdapter } from '../../../src/orbi/llm/groq.adapter';
import { WorkersAiAdapter } from '../../../src/orbi/llm/workers-ai.adapter';
import { cadenaDeRespaldos } from '../../../src/orbi/llm/llm-adapter.provider';
import type { LlmAdapter, LlmMessage } from '../../../src/orbi/llm/llm-adapter.interface';
import { borradorVacio, type BorradorProducto } from '../../../src/whatsapp/whatsapp-dueno-borrador';
import { nombreEnLaLeyenda } from '../../../src/whatsapp/whatsapp-dueno-apartadas';
import { HerramientasDelDueno } from '../../../src/whatsapp/whatsapp-dueno-tools';
import { turnoDelDueno } from '../../../src/whatsapp/whatsapp-dueno-turno';
import { CASOS, CATEGORIAS, type CasoDueno } from './casos';

cargarDotenv({ path: resolve(__dirname, '../../../.env') });

const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.split('=')[1];
const filtro = arg('caso');
const repeticiones = Math.max(1, Number(arg('repeticiones') ?? 1));
const proveedor = arg('proveedor');
/** "2/4": la segunda de cuatro partes, para correrlos a la vez en varias consolas. */
const [parte, partes] = (arg('parte') ?? '1/1').split('/').map(Number);

function elegirModelo(): LlmAdapter {
  const config = new ConfigService(process.env);
  const gemini = { nombre: 'Gemini', adapter: new GeminiAdapter(config), disponible: !!config.get<string>('GEMINI_API_KEY') };
  const groq = { nombre: 'Groq', adapter: new GroqAdapter(config), disponible: !!config.get<string>('GROQ_API_KEY') };
  const workersAdapter = new WorkersAiAdapter(config);
  const workers = { nombre: 'Workers AI', adapter: workersAdapter, disponible: workersAdapter.configurado };
  if (proveedor === 'gemini') return gemini.adapter;
  if (proveedor === 'groq') return groq.adapter;
  if (proveedor === 'workers') return workers.adapter;
  return cadenaDeRespaldos([groq, workers, gemini]);
}

interface Resultado {
  caso: CasoDueno;
  intento: number;
  fallas: string[];
  respuesta: string;
  borrador: BorradorProducto;
  herramientas: string[];
  ms: number;
}

async function correrCaso(caso: CasoDueno, llm: LlmAdapter, intento: number): Promise<Resultado> {
  const inicio = Date.now();
  const creadas: string[] = [];
  const iniciar = (): BorradorProducto => {
    const b = borradorVacio();
    const i = caso.inicial;
    if (!i) return b;
    return {
      ...b, ...(i.nombre ? { nombre: i.nombre } : {}), ...(i.precio ? { precio: i.precio } : {}), ...(i.stock !== undefined ? { stock: i.stock } : {}),
      ...(i.categoria ? { categoria: { id: `cat-${i.categoria}`, nombre: i.categoria } } : {}),
      fotos: Array.from({ length: i.fotos ?? 0 }, (_, n) => ({ url: `https://almacen/foto-${n + 1}.jpg`, ...(i.leyendas?.[n] ? { leyenda: i.leyendas[n] } : {}) })), fase: i.confirmando ? 'CONFIRMANDO' : 'RECOLECTANDO',
    };
  };
  const herramientas = new HerramientasDelDueno(iniciar(), {
    categorias: async () => CATEGORIAS.map((n) => ({ id: `cat-${n}`, name: n })),
    crearCategoria: async (n) => { creadas.push(n); return { id: `cat-${n}`, name: n }; },
    vidriera: false,
  });

  const historial: LlmMessage[] = [];
  const usadas: string[] = [];
  let ultimaRespuesta = '';
  let pidioResumen = false;

  for (const m of caso.mensajes) {
    const fotos = m.fotos ?? 0;
    if (fotos > 0) herramientas.borrador = { ...herramientas.borrador, fotos: [...herramientas.borrador.fotos, ...Array.from({ length: fotos }, (_, n) => ({ url: `https://almacen/nueva-${n + 1}.jpg`, ...(m.leyendas?.[n] ? { leyenda: m.leyendas[n] } : {}) }))] };
    herramientas.pidioResumen = false;
    historial.push({ role: 'user', content: [m.texto ?? '', fotos > 0 ? `[mandó ${fotos === 1 ? 'una foto' : `${fotos} fotos`}]` : ''].filter(Boolean).join(' ') });

    const turno = await turnoDelDueno({
      llm, herramientas, historial, hayTexto: !!m.texto?.trim(), tienda: 'Rama', nombreDelDueno: 'Lucía', vidriera: false, categorias: CATEGORIAS, fotosNuevas: fotos,
    });
    usadas.push(...turno.metricas.toolsUsed);
    const texto = turno.texto;
    if (herramientas.pidioResumen) pidioResumen = true;
    ultimaRespuesta = texto.trim();
    historial.push({ role: 'assistant', content: herramientas.pidioResumen ? '[el sistema mostró el resumen con los botones]' : ultimaRespuesta });
  }

  // ── Lo esperado ──
  const e = caso.esperado;
  const b = herramientas.borrador;
  const fallas: string[] = [];
  const eb = e.borrador;
  if (eb) {
    const compara = (campo: string, real: unknown, esperado: unknown) => {
      if (esperado === undefined) return;
      if (esperado === null ? real !== undefined : real !== esperado) fallas.push(`${campo}: esperaba ${JSON.stringify(esperado)} y quedó ${JSON.stringify(real ?? null)}`);
    };
    if (eb.nombre !== undefined) {
      if (eb.nombre === null ? b.nombre !== undefined : !b.nombre || !eb.nombre.test(b.nombre)) fallas.push(`nombre: esperaba ${eb.nombre} y quedó ${JSON.stringify(b.nombre ?? null)}`);
    }
    compara('precio', b.precio, eb.precio);
    compara('precio anterior', b.precioAnterior, eb.precioAnterior);
    compara('costo', b.costo, eb.costo);
    compara('stock', b.stock, eb.stock);
    compara('categoría', b.categoria?.nombre, eb.categoria);
    if (eb.porPedido !== undefined && (b.porPedido ?? false) !== eb.porPedido) fallas.push(`por pedido: esperaba ${eb.porPedido}`);
    if (eb.fotos !== undefined && b.fotos.length !== eb.fotos) fallas.push(`fotos: esperaba ${eb.fotos} y quedaron ${b.fotos.length}`);
    const aparte = (b.siguientes ?? []).reduce((s, p) => s + p.fotos.length, 0);
    if (eb.apartadas !== undefined && aparte !== eb.apartadas) fallas.push(`fotos aparte: esperaba ${eb.apartadas} y quedaron ${aparte}`);
    // Cada foto que dice de qué producto es, con el suyo.
    for (const p of [{ nombre: b.nombre ?? '', fotos: b.fotos }, ...(b.siguientes ?? [])]) {
      for (const f of p.fotos) {
        const suyo = eb.apartadas !== undefined && f.leyenda ? nombreEnLaLeyenda(f.leyenda) : undefined;
        if (suyo && suyo.toLowerCase() !== p.nombre.toLowerCase()) fallas.push(`la foto de "${suyo}" quedó en "${p.nombre}"`);
      }
    }
    if (eb.descripcionSin && b.descripcion && eb.descripcionSin.test(b.descripcion)) fallas.push(`la descripción inventa datos: "${b.descripcion}"`);
  }
  if (e.pideResumen !== undefined && pidioResumen !== e.pideResumen) fallas.push(e.pideResumen ? 'tenía que pedir el resumen y no lo pidió' : 'pidió el resumen sin tener todo');
  if (e.respuesta && !(pidioResumen || e.respuesta.test(ultimaRespuesta))) fallas.push(`la respuesta no dice lo esperado (${e.respuesta}): "${ultimaRespuesta}"`);
  if (e.respuestaSin && e.respuestaSin.test(ultimaRespuesta)) fallas.push(`la respuesta dice lo que no debía: "${ultimaRespuesta}"`);
  if (e.creaCategoria !== undefined && (creadas.length > 0) !== e.creaCategoria) fallas.push(e.creaCategoria ? 'tenía que crear la categoría' : `creó una categoría sin permiso: ${creadas.join(', ')}`);
  if (e.descarta !== undefined && herramientas.descartado !== e.descarta) fallas.push(e.descarta ? 'tenía que descartar el borrador' : 'descartó el borrador sin que se lo pidieran');

  return { caso, intento, fallas, respuesta: pidioResumen ? '[resumen con botones]' : ultimaRespuesta, borrador: b, herramientas: usadas, ms: Date.now() - inicio };
}

async function main() {
  const llm = elegirModelo();
  const casos = CASOS.filter((c) => !filtro || c.id.includes(filtro) || c.descripcion.toLowerCase().includes(filtro.toLowerCase())).filter((_, i) => i % partes === parte - 1);
  console.log(`\nOrbi del dueño — ${casos.length} casos × ${repeticiones} ${proveedor ? `(solo ${proveedor})` : '(cadena de producción)'}\n`);
  const resultados: Resultado[] = [];
  for (const caso of casos) {
    for (let i = 1; i <= repeticiones; i++) {
      try {
        resultados.push(await correrCaso(caso, llm, i));
      } catch (e) {
        resultados.push({ caso, intento: i, fallas: [`error: ${e instanceof Error ? e.message : String(e)}`], respuesta: '', borrador: borradorVacio(), herramientas: [], ms: 0 });
      }
      const r = resultados[resultados.length - 1];
      console.log(`${r.fallas.length === 0 ? '✓' : '✗'} ${caso.id}${repeticiones > 1 ? ` #${i}` : ''}  (${(r.ms / 1000).toFixed(1)} s)${r.fallas.length ? `\n    ${r.fallas.join('\n    ')}\n    → ${r.respuesta.slice(0, 200)}` : ''}`);
    }
  }
  const ok = resultados.filter((r) => r.fallas.length === 0).length;
  console.log(`\n${ok} de ${resultados.length} bien (${Math.round((ok * 100) / resultados.length)}%).`);
  process.exitCode = ok === resultados.length ? 0 : 1;
}

void main();
