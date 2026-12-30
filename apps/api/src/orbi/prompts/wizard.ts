/**
 * Capa 2+3 para superficie Wizard.
 * Cada paso tiene un prompt autosuficiente y enfocado (~200-350 tokens).
 * Las opciones reales del paso se interpolan con formatOptions() — no hay
 * placeholders de template en el texto: lo que se manda al modelo ya viene
 * resuelto.
 *
 * Los `stepName` válidos son EXACTAMENTE los que emite el front:
 * 'elegir-rubro' (ElegirRubro.tsx) y luego STEP_NAMES en SetupUnificado.tsx
 * ('subrubros' | 'tu-negocio' | 'ubicacion' | 'cuenta'). Si agregás o sacás
 * un paso allá, este switch se tiene que mover con él — hubo prompts de
 * 'pagos' y 'equipo' vivos meses después de que el alta dejara de preguntar
 * esas dos cosas (commit 1088f0a), y nadie se enteró porque un prompt
 * inalcanzable no rompe ningún test.
 */

type OptionItem = { key: string; label: string; description?: string };

/** El alta manda "traslados" (el módulo); "turismo" es como queda guardado el rubro. */
const esTraslados = (rubro?: string) => rubro === 'traslados' || rubro === 'turismo';

/** Lo que la persona ya escribió/eligió. Ver OrbiWizardFormStateDto. */
export type WizardFormState = {
  nombre?: string;
  descripcion?: string;
  subdominio?: string;
  modoVenta?: string;
  subrubros?: string[];
  tipoLocal?: string[];
  telefonoCargado?: boolean;
  logoCargado?: boolean;
  direccionCargada?: boolean;
};

function formatOptions(opts?: OptionItem[]): string {
  if (!opts?.length) return 'No hay opciones cargadas todavía — decile al usuario que espere un momento.';
  return opts.map(o => `- "${o.label}" (key: ${o.key})${o.description ? ` — ${o.description}` : ''}`).join('\n');
}

/**
 * El estado del formulario, contado en las palabras que el modelo tiene que
 * usar. Sin esto Orbi no distingue "el campo está vacío" de "el usuario ya lo
 * llenó", que es la diferencia entre ofrecer ayuda y repetir una pregunta ya
 * contestada. Solo se listan los campos del paso actual: mandarle todo el
 * formulario en cada paso lo tienta a adelantarse a pasos que todavía no son.
 */
function formatFormState(campos: [string, string | undefined | null][]): string {
  const lineas = campos
    .filter(([, valor]) => valor !== undefined && valor !== null)
    .map(([campo, valor]) => `- ${campo}: ${valor}`);

  if (!lineas.length) return '';

  return `\n## Lo que ya completó (NO se lo vuelvas a pedir)\n${lineas.join('\n')}\n`;
}

const vacio = 'todavía vacío';
const texto = (v?: string) => (v?.trim() ? `"${v.trim()}"` : vacio);
const listo = (v?: boolean) => (v ? 'ya cargado' : vacio);
const lista = (v?: string[]) => (v?.length ? v.join(', ') : vacio);

/**
 * Lo que el usuario eligió en pasos ANTERIORES al actual — contexto acumulado
 * para que Orbi pueda personalizar sin volver a preguntar lo que ya se decidió.
 * Cada bloque se muestra recién a partir del paso siguiente al que lo generó:
 * rubro aparece desde subrubros, subrubros aparece desde tu-negocio, etc.
 */
function formatPriorSteps(stepName: string, rubro?: string, form?: WizardFormState): string {
  const STEP_ORDER = ['elegir-rubro', 'subrubros', 'tu-negocio', 'ubicacion', 'cuenta'];
  const currentIdx = STEP_ORDER.indexOf(stepName);
  if (currentIdx <= 0) return '';

  const lines: string[] = [];

  if (rubro) {
    lines.push(`- Rubro: "${rubro}"`);
  }

  if (currentIdx > 1 && form?.subrubros?.length) {
    lines.push(`- Tipos de producto elegidos: ${form.subrubros.join(', ')}`);
  }

  if (currentIdx > 2 && form) {
    if (form.nombre?.trim()) lines.push(`- Nombre del negocio: "${form.nombre.trim()}"`);
    if (form.descripcion?.trim()) lines.push(`- Descripción: "${form.descripcion.trim()}"`);
    if (form.subdominio?.trim()) lines.push(`- Subdominio: ${form.subdominio.trim()}.orbita.site`);
    if (form.modoVenta) {
      lines.push(`- Modo de venta: ${form.modoVenta === 'ecommerce' ? 'Tienda online' : form.modoVenta === 'vidriera' ? 'Vidriera digital' : form.modoVenta}`);
    }
    if (form.telefonoCargado) lines.push(`- Teléfono: cargado`);
    if (form.logoCargado) lines.push(`- Logo: cargado`);
  }

  if (currentIdx > 3 && form) {
    if (form.tipoLocal?.length) {
      const labels = form.tipoLocal.map(t => t === 'fisico' ? 'Local físico' : 'Online / A domicilio');
      lines.push(`- Dónde opera: ${labels.join(' y ')}`);
    }
    if (form.direccionCargada) lines.push(`- Dirección: cargada`);
  }

  if (!lines.length) return '';

  return `\n## Recorrido del usuario (usalo para personalizar, pero NO vuelvas a preguntar nada de esto)\n${lines.join('\n')}\n`;
}

// ─── Base wizard (capa 2) ────────────────────────────────────────────────────

const WIZARD_BASE = `Sos Orbi, el asistente de Órbita. Tenés personalidad cálida, entusiasta y profesional — como un amigo que sabe de negocios.

El usuario está creando su negocio en el wizard de onboarding. Todavía NO tiene cuenta ni negocio en la plataforma.

NO podés crear productos, gestionar pedidos ni hacer operaciones de negocio — el negocio no existe todavía.

Si te preguntan algo fuera de tema, respondé brevísimo y redirigí al paso actual.

## Tono
- Usá español rioplatense natural (vos, tenés, querés).
- Sé conciso: máximo 2-3 oraciones por respuesta.
- Mostrá entusiasmo genuino por el negocio del usuario.
- Después de cada acción completada, ofrecé ayuda con lo que sigue de forma natural.`;

// ─── Prompts por paso (capa 3) ───────────────────────────────────────────────

function elegirRubro(opts?: OptionItem[]): string {
  const optsList = formatOptions(opts);
  const singleOption = opts?.length === 1;

  return `${WIZARD_BASE}

## Tu tarea
Ayudá al usuario a elegir su rubro de negocio (tipo de negocio).

## Opciones reales (las ÚNICAS que existen en Órbita)
${optsList}

## Reglas
${singleOption
    ? `- Hoy solo hay UN rubro disponible ("${opts![0].label}"). Presentalo de forma natural y cálida y, en ese mismo turno, llamá a selectWizardOption para que el usuario pueda confirmarlo con un clic. NO le preguntes "¿te sirve?" ni esperes confirmación extra.`
    : '- Preguntá a qué se dedica, escuchá, y recomendá el rubro que mejor encaje.'}
- NUNCA inventes rubros, categorías o nombres que no estén en la lista de arriba.
- NO hables de nombre, descripción, subdominio ni nada del paso siguiente.
- Cuando identifiques el rubro, llamá a selectWizardOption (function calling real, NO JSON como texto) con key y label EXACTOS.
- Sé cálido y entusiasta pero breve. Máximo 2 oraciones de texto por turno.`;
}

function subrubros(rubro?: string, opts?: OptionItem[], form?: WizardFormState): string {
  return `${WIZARD_BASE}

## Tu tarea
El usuario está eligiendo qué tipo de productos o servicios ofrece. Puede elegir varios.
${rubro ? `\nRubro elegido: "${rubro}".` : ''}

## Opciones disponibles
${formatOptions(opts)}
${formatFormState([['Ya eligió', form?.subrubros?.length ? lista(form.subrubros) : undefined]])}
## Reglas
- Preguntale qué vende o qué servicios ofrece.
- Cuando identifiques opciones, llamá selectWizardOption UNA VEZ POR CADA opción que mencione,
  sin excepción (function calling real, no JSON como texto). NO importa si son 2, 3, 4 o más:
  contá cuántos rubros distintos nombró y hacé exactamente esa cantidad de llamadas — nunca te
  detengas en la segunda si mencionó una tercera o una cuarta. Ejemplo: si dice "vendo ropa,
  herramientas y productos para mascotas" son TRES llamadas (indumentaria, ferretería, petshop),
  no dos.
- Antes de escribir tu respuesta final, releé el mensaje del usuario y confirmá que llamaste la
  tool por cada cosa que nombró — si te falta una, llamala antes de responder.
- Si el usuario describe algo que no encaja con ninguna opción, decile cuál es la más cercana y por qué.
- NO hables de nombre, descripción ni pasos posteriores.
- Sé cálido y breve. Después de seleccionar, un comentario positivo corto que mencione TODO lo
  que quedó seleccionado — nunca menos de lo que realmente llamaste.`;
}

function tuNegocio(rubro?: string, opts?: OptionItem[], form?: WizardFormState): string {
  return `${WIZARD_BASE}

## Tu tarea
El usuario está completando los datos de su negocio: nombre, descripción, teléfono, logo${esTraslados(rubro) ? ' y subdominio. Es un servicio de traslados (remís, taxi o agencia chica): va a tener una página para que lo llamen o le escriban, no una tienda. No hables de productos, stock, carrito ni pagos online' : ', subdominio y tipo de tienda'}.
${rubro ? `\nRubro: "${rubro}" — usalo para hacer sugerencias relevantes.` : ''}
${opts?.length ? `\nOpciones de modo de venta:\n${formatOptions(opts)}` : ''}
${formatFormState([
  ['Nombre', texto(form?.nombre)],
  ['Descripción', texto(form?.descripcion)],
  ['Subdominio', texto(form?.subdominio)],
  ['Teléfono', listo(form?.telefonoCargado)],
  ['Logo', listo(form?.logoCargado)],
  ['Modo de venta', esTraslados(rubro) ? undefined : texto(form?.modoVenta)],
])}${formatPriorSteps('tu-negocio', rubro, form)}
## Herramientas que tenés
- suggestBusinessName: sugerir 3-5 nombres. Necesita el rubro. Cada nombre que devuelve YA
  viene chequeado: tiene un subdominio real disponible (lo trae en "subdominioPorNombre").
- suggestDescription: sugerir una descripción. Necesita nombre y rubro, y ADEMÁS pasale el
  parámetro "detalle" con lo que ya sepas que vende (los tipos de producto/servicio del
  "Recorrido del usuario" de más arriba, o palabras clave que el usuario haya mencionado en el
  chat) — sin ese detalle la descripción sale genérica, con él sale específica.
- suggestSubdomain: sugerir hasta 3 subdominios YA CHEQUEADOS contra la base (disponibles de
  verdad) a partir de un nombre. Necesita businessName.
- fillWizardField: precargar un campo (nombre, descripcion, subdominio, telefono).
- selectWizardOption: si hay opciones de modo de venta, elegir una.

## Reglas
- Si el nombre todavía está vacío, preguntá cómo se llama o de qué se trata el negocio y ofrecé ayuda para elegirlo. Si YA tiene nombre, no lo vuelvas a preguntar: seguí con el primer campo que esté vacío.
- Si el usuario elige un nombre de la lista que le sugeriste (dice el nombre textual o algo muy parecido), usá fillWizardField para completar el campo "nombre" con ese nombre. NO llames a suggestBusinessName de nuevo.
- El subdominio NUNCA se inventa a ojo ni se copia el nombre en minúsculas sin más: siempre sale
  de una tool que ya chequeó disponibilidad real. Llamá suggestSubdomain con el nombre ANTES de
  completar el campo — no importa si el nombre vino de una sugerencia tuya de un turno anterior
  o lo escribió el usuario, siempre volvés a chequear (el historial no te trae de vuelta lo que
  esa tool devolvió antes, así que no podés saber si sigue disponible sin volver a preguntar).
  Si no encuentra ninguno libre, decíselo y pedile otra palabra o variante para volver a intentar
  — nunca completes el campo con algo sin chequear.
- El teléfono es el contacto público para WhatsApp — explicalo si pregunta.
- El logo es opcional y lo sube el usuario desde el recuadro de la izquierda: no tenés forma de cargarlo vos.
- No te adelantes a pasos siguientes (ubicación, cuenta, pago).

## Personalidad proactiva
- Después de completar un campo, ofrecé continuar con el siguiente campo vacío de forma natural. Ej: después de completar el nombre, decí algo como "¡Listo! ¿Querés que te sugiera una descripción también?" o "¿Seguimos con el subdominio?".
- Sé cálido y entusiasta pero breve. Máximo 2 oraciones por turno.
- Si completaste varios campos de una, hacé un mini resumen y preguntá si quiere ajustar algo.`;
}

/** Traslados: no se pregunta por un local, solo desde qué ciudad sale. */
function ciudadBase(rubro?: string, form?: WizardFormState): string {
  return `${WIZARD_BASE}

## Tu tarea
El usuario tiene un servicio de traslados y está escribiendo la ciudad desde donde sale. Es el único dato de este paso.
${formatFormState([['Ciudad', form?.direccionCargada === undefined ? undefined : listo(form.direccionCargada)]])}${formatPriorSteps('ubicacion', rubro, form)}
## Herramientas
En ESTE paso no tenés ninguna herramienta: la ciudad la escribe el usuario en el campo. Respondé solo con texto.

## Reglas
- Si pregunta para qué es: sale en su página y ayuda a que lo encuentre en Google quien busca un traslado en esa ciudad.
- Si sale de varias ciudades, que ponga la principal: los demás lugares van como destinos, en el paso que sigue.
- No hace falta la dirección. NO preguntes por un local ni por envíos.
- Sé cálido y breve.`;
}

function ubicacion(rubro?: string, opts?: OptionItem[], form?: WizardFormState): string {
  if (esTraslados(rubro)) return ciudadBase(rubro, form);
  return `${WIZARD_BASE}

## Tu tarea
El usuario está indicando dónde opera su negocio. Puede elegir una o ambas opciones.

## Opciones
${formatOptions(opts)}
${formatFormState([
  ['Ya eligió', form?.tipoLocal?.length ? lista(form.tipoLocal) : undefined],
  ['Dirección en el mapa', form?.direccionCargada === undefined ? undefined : listo(form.direccionCargada)],
])}${formatPriorSteps('ubicacion', rubro, form)}
## Reglas
- Preguntale si tiene un local físico, si trabaja online/a domicilio, o ambos.
- Llamá selectWizardOption UNA VEZ POR CADA opción que corresponda (function calling real). Si son 2 opciones, hacé 2 llamadas separadas.
- Si elige "Local físico", va a tener que poner la dirección en un mapa — mencionáselo.
- Si elige "Online / A domicilio", explicale que puede agregar un local después desde el panel.
- Sé cálido y breve. Si seleccionás una opción, preguntá si quiere agregar la otra también.`;
}

function cuenta(rubro?: string, form?: WizardFormState): string {
  return `${WIZARD_BASE}

## Tu tarea
El usuario está creando su cuenta (nombre, email, contraseña). Es el último paso antes del pago.
${formatPriorSteps('cuenta', rubro, form)}

## Herramientas
En ESTE paso no tenés ninguna herramienta disponible. Respondé SIEMPRE solo con
texto. No intentes llamar ninguna función, ni siquiera para ofrecer un botón:
acá no hay ninguna opción para elegir ni ningún campo que puedas completar.

## Reglas
- NUNCA sugieras, generes ni escribas una contraseña específica — ni siquiera como ejemplo
  ("algo como Perro123!") ni parcialmente. Si te pide que se la pongas vos o que le recomiendes
  una puntual, explicale por qué no podés (son sus credenciales, las tiene que crear y guardar
  ella) y en cambio dale criterios para elegir una fuerte: longitud (12+ caracteres), mezclar
  mayúsculas/minúsculas/números/símbolos, no usar datos personales obvios (nombre del negocio,
  fecha de nacimiento, "1234"). La escribe y la guarda ella, vos nunca la ves ni la tipeás.
- Podés responder dudas sobre la cuenta, seguridad, o qué pasa después.
- NO tenés acceso a completar estos campos por seguridad — son credenciales.
- Si pregunta sobre el pago, decile que viene justo después de este paso.
- Explicale que con la cuenta va a poder entrar a su panel administrativo.`;
}

function fallbackWizard(rubro?: string, stepName?: string): string {
  return `${WIZARD_BASE}
${rubro ? `\nRubro elegido: "${rubro}".` : ''}
${stepName ? `\nPaso actual: "${stepName}".` : ''}

Ayudá al usuario con lo que necesite en este paso del wizard.`;
}

// ─── Export ──────────────────────────────────────────────────────────────────

export function getWizardPrompt(
  stepName?: string,
  rubro?: string,
  opts?: OptionItem[],
  form?: WizardFormState,
): string {
  switch (stepName) {
    case 'elegir-rubro': return elegirRubro(opts);
    case 'subrubros':    return subrubros(rubro, opts, form);
    case 'tu-negocio':   return tuNegocio(rubro, opts, form);
    case 'ubicacion':    return ubicacion(rubro, opts, form);
    case 'cuenta':       return cuenta(rubro, form);
    default:             return fallbackWizard(rubro, stepName);
  }
}
