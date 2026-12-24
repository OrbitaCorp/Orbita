import type { LlmToolDefinition, LlmUsage } from '../llm/llm-adapter.interface';
import type { OrbiSurface } from '../dto/orbi-chat.dto';
import type { ResultadoDeValidacion } from './acciones/validar-args';

export interface ToolExecutionContext {
  businessId: string;
  userId: string;
  surface: OrbiSurface;
  permissions: string[];
  /**
   * El rol de quien pregunta (del JWT). Lo usan las tools que muestran algo
   * que por HTTP es solo de propietario/admin (`@Roles('owner','admin')`),
   * como el estado de la suscripción. Opcional: el wizard no tiene rol.
   */
  roleName?: string;
  /**
   * Las opciones reales del paso actual del wizard. Van acá para que
   * selectWizardOption pueda RECHAZAR un key que no exista, en vez de confiar
   * en que el modelo no invente uno.
   *
   * Es la diferencia entre pedirle al prompt que acierte y hacer que fallar
   * sea imposible: un key inventado llegaba hasta el front como un botón que
   * no hacía nada, y el usuario no tenía forma de saber por qué.
   */
  availableOptions?: { key: string; label: string; description?: string }[];
  /** El turno de Orbi que corre la tool (para atribuirle la IA que dispare). */
  turnId?: string;
}

export interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  label: string;
  /** Algo que la persona tiene que saber después de confirmar (quedaron turnos en el día que cerró). Lo suma el chat de WhatsApp. */
  aviso?: string;
  /** Consumo de IA que hizo la tool (ej. generateDescription). Solo para la ficha del turno: el motor lo saca antes de mandarle el resultado al modelo. */
  consumo?: LlmUsage;
}

export interface OrbiTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  surfaces: OrbiSurface[];
  /** De un módulo que no es la tienda: no se ofrece salvo que se pida ese módulo (ver ToolRegistryService#getTools). */
  modulo?: 'turnos';
  requiredPermissions: string[];
  /**
   * Restringe la tool a determinados pasos del wizard (stepName de
   * OrbiContextDto). Si no se define, está disponible en todos los pasos de
   * las surfaces donde aplica. Evita que el LLM llame una tool fuera de
   * contexto (ej. sugerir nombre de negocio en la pantalla de elegir rubro)
   * confiando solo en la instrucción del prompt — el modelo del wizard es
   * chico y no siempre la respeta si la tool sigue disponible.
   */
  steps?: string[];
  /**
   * La tool ESCRIBE en la base, así que no se ejecuta sola: se propone y la
   * persona confirma con un clic (ver PendingActionService y POST /orbi/confirm).
   *
   * Es la defensa contra la inyección indirecta de RBT-695. Un texto malicioso
   * guardado en el nombre de un cliente puede convencer al modelo de pedir un
   * cupón del 100%, pero no puede hacer clic por el dueño del negocio. Los
   * permisos y el gating por surface siguen aplicando igual — esto es una capa
   * más, no un reemplazo.
   *
   * Regla para tools nuevas: si cambia algo en la base, va con confirmación.
   * Leer no, generar texto con IA tampoco (no persiste nada).
   */
  requiresConfirmation?: boolean;
  /**
   * Cómo contarle a la persona lo que está por pasar, en su idioma y con los
   * valores concretos. Sale en el botón: "Crear cupón VERANO de 20% off".
   *
   * Sin esto el botón diría el nombre de la función, que es justo lo que no
   * tiene que ver — y además le impediría revisar si los argumentos que armó
   * el modelo son los que ella quería.
   *
   * Tiene que mostrar CADA valor que se va a escribir (invariante 4 del
   * catálogo): lo que la tarjeta no muestra, la persona lo confirma sin verlo.
   * Recibe el ctx y puede ser async para resolver datos legibles de la base
   * (número de pedido, cliente, nombre de categoría), SIEMPRE acotados a
   * ctx.businessId. Si el dato no existe, tira AccionInvalida.
   */
  describirAccion?(args: Record<string, unknown>, ctx: ToolExecutionContext): string | Promise<string>;
  /**
   * Valida los argumentos con el DTO del endpoint HTTP equivalente y, si el
   * service tiene reglas que dependen de la base, con esas también, acotadas
   * a ctx.businessId (ver acciones/validar-args.ts). Corre en proponer(),
   * antes de armar la tarjeta: si no pasa, no se propone y el modelo recibe
   * el motivo, con lo que falta y lo que no sirve (`faltan`, `invalidos`)
   * para preguntarle todo junto a la persona (ver acciones/requisitos.ts).
   */
  validarArgs?(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ResultadoDeValidacion>;
  execute(args: Record<string, unknown>, ctx: ToolExecutionContext): Promise<ToolResult>;
  toLlmDefinition(): LlmToolDefinition;
}
