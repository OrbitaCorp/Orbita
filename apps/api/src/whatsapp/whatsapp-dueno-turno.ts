import { costoDelTurno } from '../orbi/turno/costo-del-turno';
import { nuevoProgresoDelTurno, sumarConsumo } from '../orbi/turno/motor-de-turno';
import { vueltaDeTools } from '../orbi/turno/vuelta';
import type { LlmAdapter, LlmMessage } from '../orbi/llm/llm-adapter.interface';
import { faltantes, normal, type BorradorProducto } from './whatsapp-dueno-borrador';
import { HERRAMIENTAS_DEL_DUENO, HERRAMIENTA_ACTUALIZAR, HerramientasDelDueno } from './whatsapp-dueno-tools';
import { promptDeExtraccion, promptDelDueno } from './whatsapp-dueno-prompt';

// Un turno de Orbi con el dueño: lo que pasa entre que llegan sus mensajes y lo que se le contesta. Lo comparten el servicio real y
// la evaluación (test/evals/dueno/run.ts), así lo que se mide es exactamente lo que corre.
//
// Son dos pasos, y es a propósito:
//  1. EXTRAER. Una llamada a la IA con un solo trabajo y una sola herramienta: pasar lo que dijo el dueño a datos del producto. Con
//     un trabajo tan acotado hasta los modelos más chicos lo hacen bien. Antes esto lo hacía la misma IA que conversaba, y a veces
//     "entendía" el dato y lo decía en voz alta, pero no lo guardaba: el sistema se quedaba sin el dato.
//  2. CONTESTAR. Si el borrador quedó completo, el SISTEMA muestra el resumen con botones (no hace falta la IA). Si falta algo, o el
//     dueño pidió otra cosa (variantes, sacar una foto, cancelar, una pregunta), conversa la IA, ya con los datos guardados.

const VUELTAS_MAX = 6;
const TIEMPO_MAX_MS = 90_000;

export interface EntradaDelTurno {
  llm: Pick<LlmAdapter, 'streamChat'>;
  modelo?: string;
  herramientas: HerramientasDelDueno;
  /** La charla reciente; termina con lo último que dijo el dueño. */
  historial: LlmMessage[];
  /** Lo último que dijo el dueño trae texto (no son solo fotos o un botón): hay algo para extraer. */
  hayTexto: boolean;
  tienda: string;
  nombreDelDueno: string | null;
  vidriera: boolean;
  esTurismo?: boolean;
  /** En Turismo: todos sus destinos previos están "a consultar" (precio 0), así que asumimos 0 si no da un monto. */
  prefiereConsultar?: boolean;
  /** Nombres de las categorías de la tienda. */
  categorias: string[];
  fotosNuevas: number;
}

export interface MetricasDelTurno {
  rounds: number;
  toolsUsed: string[];
  model?: string;
  provider?: string;
  promptTokens?: number;
  completionTokens?: number;
  costUsd?: number;
  credits?: number;
}

export interface ResultadoDelTurno {
  /** Lo que dijo la IA para el dueño ('' si el sistema mostró el resumen). */
  texto: string;
  metricas: MetricasDelTurno;
}

/** Solo los datos del producto (no las fotos ni la fase): sirve para saber si el último mensaje cambió algo. */
const datosDe = (b: BorradorProducto) => JSON.stringify([b.nombre, b.precio, b.precioAnterior, b.costo, b.descripcion, b.categoria?.id, b.stock, b.porPedido, b.opciones, b.variantes, b.caracteristicas]);

/** "Es otro producto", "son dos productos", "van aparte": hay que separar algo, así que conversa la IA aunque el borrador esté completo. */
const hablaDeOtroProducto = (t: string) =>
  /\b(otr[oa]s? (producto|articulo|prenda|modelo)s?|(es|son|va|van) (otr[oa]s?|aparte|distint[oa]s?|diferentes?|un producto)|(dos|tres|\d) productos|productos? (distint|diferent)\w*|separ[aeo]\w*|mezcl\w*)\b/.test(normal(t));

export async function turnoDelDueno(e: EntradaDelTurno): Promise<ResultadoDelTurno> {
  const progreso = nuevoProgresoDelTurno();
  const corte = AbortSignal.timeout(TIEMPO_MAX_MS);
  const opciones = { vidriera: e.vidriera, esTurismo: e.esTurismo };

  // 1. Extraer los datos del último mensaje.
  let cambio = false;
  const problemas: string[] = [];
  if (e.hayTexto) {
    const antes = datosDe(e.herramientas.borrador);
    e.herramientas.mencionoVariantes = false;
    const mensajes: LlmMessage[] = [{ role: 'system', content: promptDeExtraccion({ borrador: e.herramientas.estado(), categorias: e.categorias, fotosNuevas: e.fotosNuevas, esTurismo: e.esTurismo }) }, ...e.historial];
    let llamoLaHerramienta = false;
    const intento = async (extra?: string) => {
      progreso.llamadasAlModelo++;
      const msgs = extra ? [...mensajes, { role: 'user' as const, content: extra }] : mensajes;
      for await (const ev of e.llm.streamChat({ messages: msgs, tools: [HERRAMIENTA_ACTUALIZAR], model: e.modelo, signal: corte })) {
        if (ev.type === 'usage') {
          sumarConsumo(progreso.consumo, ev.usage);
          progreso.modeloReportado = ev.usage.model;
        } else if (ev.type === 'tool_call' && ev.call.name === HERRAMIENTA_ACTUALIZAR.name) {
          llamoLaHerramienta = true;
          progreso.toolsPedidas.push(ev.call.name);
          const r = await e.herramientas.ejecutar(ev.call.name, ev.call.arguments);
          if (!r.ok) problemas.push(r.error);
        }
      }
    };
    try {
      await intento();
    } catch (err) {
      // Si la extracción falla, conversa la IA igual: el turno no se pierde por esto.
      if (corte.aborted) throw err;
    }
    // Si el mensaje trae números y el modelo no guardó nada, se lo pide de nuevo una vez: es el fallo típico de los modelos chicos.
    if (!llamoLaHerramienta && datosDe(e.herramientas.borrador) === antes && /\d/.test(ultimoTexto(e.historial))) {
      try {
        await intento('Ese mensaje trae números. Si son el precio, el stock u otro dato del producto, guardalos ahora con actualizar_borrador.');
      } catch (err) {
        if (corte.aborted) throw err;
      }
    }
    cambio = datosDe(e.herramientas.borrador) !== antes;
  }

  // En Turismo, si sus destinos anteriores van todos "a consultar" (precio 0) y no mencionó un monto, lo completamos solo.
  if (e.esTurismo && e.prefiereConsultar && !e.herramientas.borrador.destino && e.herramientas.borrador.nombre && e.herramientas.borrador.categoria && e.herramientas.borrador.precio === undefined) {
    e.herramientas.borrador = { ...e.herramientas.borrador, precio: 0 };
    cambio = true;
  }

  // 2a. Si quedó completo, el sistema muestra el resumen. No hace falta que converse la IA.
  const b = e.herramientas.borrador;
  if (cambio && !b.destino && !(b.fotos.length > 1 && hablaDeOtroProducto(ultimoTexto(e.historial))) && problemas.length === 0 && !e.herramientas.mencionoVariantes && faltantes(b, opciones).length === 0) {
    e.herramientas.borrador = { ...b, fase: 'CONFIRMANDO', actualizadoEn: new Date().toISOString() };
    e.herramientas.pidioResumen = true;
    return { texto: '', metricas: metricas(progreso) };
  }

  // 2b. Si falta algo o pidió otra cosa, conversa la IA, con los datos ya guardados.
  const mensajes: LlmMessage[] = [
    { role: 'system', content: promptDelDueno({ tienda: e.tienda, nombreDelDueno: e.nombreDelDueno, borrador: e.herramientas.estado(), fotosNuevas: e.fotosNuevas, vidriera: e.vidriera, esTurismo: e.esTurismo, prefiereConsultar: e.prefiereConsultar, problemas, mencionoVariantes: e.herramientas.mencionoVariantes }) },
    ...e.historial,
  ];
  let texto = '';
  for (let vuelta = 1; vuelta <= VUELTAS_MAX; vuelta++) {
    progreso.llamadasAlModelo++;
    const v = vueltaDeTools();
    let textoVuelta = '';
    let pidioTools = false;
    for (let intento = 1; ; intento++) {
      let huboEventos = false;
      try {
        for await (const ev of e.llm.streamChat({ messages: mensajes, tools: HERRAMIENTAS_DEL_DUENO, model: e.modelo, signal: corte })) {
          huboEventos = true;
          if (ev.type === 'text') textoVuelta += ev.chunk;
          else if (ev.type === 'usage') {
            sumarConsumo(progreso.consumo, ev.usage);
            progreso.modeloReportado = ev.usage.model;
          } else if (ev.type === 'tool_call') {
            pidioTools = true;
            progreso.toolsPedidas.push(ev.call.name);
            v.responder(ev.call, JSON.stringify(await e.herramientas.ejecutar(ev.call.name, ev.call.arguments)));
          }
        }
        break;
      } catch (err) {
        // Un rechazo del proveedor antes de que haya salido nada (una llamada a una herramienta mal escrita, por ejemplo) se reintenta una vez.
        if (intento >= 2 || huboEventos || corte.aborted) throw err;
      }
    }
    texto = textoVuelta;
    if (!pidioTools) break;
    v.volcarEn(mensajes);
  }
  return { texto, metricas: metricas(progreso) };
}

function ultimoTexto(historial: LlmMessage[]): string {
  for (let i = historial.length - 1; i >= 0; i--) if (historial[i].role === 'user') return historial[i].content;
  return '';
}

export function metricas(progreso: ReturnType<typeof nuevoProgresoDelTurno>): MetricasDelTurno {
  const costo = costoDelTurno(progreso.consumo, new Map(), new Date());
  const proveedores = [...progreso.consumo.keys()];
  let promptTokens = 0;
  let completionTokens = 0;
  for (const c of progreso.consumo.values()) {
    promptTokens += c.promptTokens;
    completionTokens += c.completionTokens;
  }
  return {
    rounds: progreso.llamadasAlModelo,
    toolsUsed: progreso.toolsPedidas,
    model: progreso.modeloReportado,
    provider: proveedores.length === 0 ? undefined : proveedores.length === 1 ? proveedores[0] : 'mixto',
    promptTokens: promptTokens || undefined,
    completionTokens: completionTokens || undefined,
    costUsd: costo.costUsd,
    credits: costo.credits,
  };
}
