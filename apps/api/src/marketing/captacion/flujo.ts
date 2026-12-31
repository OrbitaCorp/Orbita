import { mensajeDelAnalisis } from '../../weekly-reports/analisis-de-la-pagina';
import {
  BOTON_PAGAR_AHORA, NOMBRE_AVISO_TIENDA_POR_WHATSAPP, NOMBRE_PAGAR_PLAN, NOMBRE_PEDIDO_CON_BOTONES, NOMBRE_PEDIDO_NUEVO, NOMBRE_PRUEBA_VENCIDA, NOMBRE_PRUEBA_VENCIDA_TRASLADOS, NOMBRE_REPORTE_SEMANAL, NOMBRE_REPORTE_SEMANAL_POS, NOMBRE_REPORTE_SEMANAL_TRASLADOS, NOMBRE_VOLVER, NOMBRE_VOLVER_ANTERIOR,
  mensajeAvisoTiendaPorWhatsapp, nombreRecordatorio, nombreRecordatorioConBotones, plantillaAvisoTiendaPorWhatsapp, plantillaPagarPlan, plantillaPedidoConBotones, plantillaPedidoNuevo, plantillaPruebaVencida,
  plantillaRecordatorio, plantillaRecordatorioConBotones, plantillaReporteSemanal, plantillaVolver,
} from '../../whatsapp/plantillas';
import { OPCION, TITULO_OPCION } from '../instagram-ventas/contenido';
import { PIDE_LA_DUDA } from '../whatsapp-ventas/seguimiento';
import { BOTON_NO_PAGAR, BOTON_PAGAR } from '../whatsapp-ventas/alta/pago';
import { linkDelPanel } from '../../common/utils/links-de-la-tienda';
import { rutaDelPanel } from '../../orbi/navegacion/ruta';
import * as Pasos from '../../whatsapp/whatsapp-dueno-pasos';
import * as PasosTurnos from '../../whatsapp/whatsapp-dueno-pasos-turnos';
import { rubroTurnos } from '../../onboarding/rubros-turnos';
import { NO_CANCELAR, pedidoCambiado, preguntarSiCancela, type PedidoParaElDueno } from '../../whatsapp/whatsapp-dueno-pedidos';
import { BOTONES_LISTA, DIAS_DE_MUESTRA, FOTOS_MINIMAS, PIDE_FOTOS, conEjemplo, muestraLista, preguntarQueLesParecio, recordarFotos } from '../whatsapp-ventas/muestra/muestra';
import { DIAS_PARA_EL_SEGUNDO } from './algoritmo';
import { ETAPAS } from '../../platform/seguimiento/etapas';
import { ETAPAS_EN_EL_PANEL } from '../../platform/seguimiento/plantillas';
import { MENSAJES_SEGUIMIENTO, plantillaSeguimiento, respuestaDelSeguimiento, type AccionSeguimiento } from '../../whatsapp/plantillas-seguimiento';
import {
  BOTONES_CAPTACION, BOTONES_MISIONES, BOTONES_MUESTRA, CIERRE_DEMO, CIERRE_REAL, CONTAME_MAS, DEJARLA_FUNCIONANDO, DEJAR_QUE_VENZA, MUESTRAS, MUESTRAS_ANTERIORES, MUESTRA_SEGUNDO, MUESTRA_SEGUNDO_ANTERIOR, MUESTRA_VENCE, NAVIDAD, NO_ME_INTERESA,
  LES_MANDO_FOTOS, QUIERO_MI_TIENDA, QUIERO_PROBAR, SEGUNDOS, SI_ARMALA, TENGO_UNA_DUDA, VARIANTES, VARIANTES_ANTERIORES, VER_DEMO, VER_TIENDA_REAL, VER_UN_EJEMPLO, YA_TIENEN_WEB,
  bloquesDeLaDemo, bloquesDeTiendaReal, ejemploDe, type Variante,
} from './mensajes';

// Superadmin → Plantillas (pedido de Mateo, 23/12/2026): todas las plantillas de WhatsApp, qué botones tienen y a dónde lleva
// cada uno. Los textos y los botones salen de las mismas constantes que se mandan; lo que se escribe acá a mano son los hilos.
// Si cambia lo que hace un botón (whatsapp-ventas.service, muestra-whatsapp.service), hay que cambiarlo también acá.

/** sale: se manda. revision / rechazada / sin-pedir: depende de Meta. retirada: ya no se manda. */
export type UsoDePlantilla = 'sale' | 'revision' | 'rechazada' | 'sin-pedir' | 'retirada';

export interface PlantillaDelFlujo {
  id: string;
  nombre: string;
  titulo: string;
  texto: string;
  uso: UsoDePlantilla;
  enviadas: number;
}
export interface NodoDelFlujo {
  id: string;
  /** plantilla: la aprueba Meta y fuera de las 24 h se paga. mensaje: texto común, gratis. fin: en qué termina. */
  tipo: 'plantilla' | 'mensaje' | 'fin';
  columna: number;
  titulo: string;
  detalle?: string;
  texto?: string;
  plantillas?: PlantillaDelFlujo[];
  opciones: string[];
}
/** Con `opcion`, sale de ese botón. Sin ella, `cuando` dice qué lo dispara (el silencio, las fotos). */
export interface HiloDelFlujo {
  de: string;
  opcion?: string;
  a: string;
  cuando?: string;
}
export interface Flujo {
  id: string;
  titulo: string;
  detalle: string;
  nodos: NodoDelFlujo[];
  hilos: HiloDelFlujo[];
}

type Definicion = { name: string; components: { type: string; text?: string; example?: { body_text?: string[][] }; buttons?: { text: string }[] }[] };
interface Datos {
  /** Lo que dice Meta de cada plantilla, por nombre. */
  estados: Record<string, string | null>;
  enviadas: Record<string, number>;
  /** AAAA-MM-DD de Argentina. */
  fecha: string;
}

const usoDe = (estado: string | null | undefined): UsoDePlantilla =>
  estado === 'APPROVED' ? 'sale' : estado === 'PENDING' || estado === 'IN_APPEAL' ? 'revision' : estado ? 'rechazada' : 'sin-pedir';

/** El texto de una plantilla de Meta con sus datos de ejemplo. */
function textoDe(definicion: unknown): { texto: string; botones: string[] } {
  const { components } = definicion as Definicion;
  const cuerpo = components.find((c) => c.type === 'BODY');
  const valores = cuerpo?.example?.body_text?.[0] ?? [];
  return {
    texto: (cuerpo?.text ?? '').replace(/\{\{(\d+)\}\}/g, (_, n: string) => valores[Number(n) - 1] ?? ''),
    botones: (components.find((c) => c.type === 'BUTTONS')?.buttons ?? []).map((b) => b.text),
  };
}

const EJEMPLO = { negocio: 'Nébula Moda', url: 'https://muestra-nebula-moda-x7k2p9.orbita.site', dias: 25 };
/** Con qué se la distingue de las otras: todas empiezan con el mismo saludo. */
const DE_QUE_VA: Record<string, string> = {
  K2: 'Qué es Órbita', L2: '¿Le serviría una tienda?', M2: 'Todo desde el panel o WhatsApp', S2: 'Un link para la bio',
  Q: 'Qué es Órbita', R: 'Cómo funciona', T: 'Alcanza con 3 fotos', Z: 'Mañana vence',
  V: 'Descuento de Navidad', K: 'Qué es Órbita', L: '¿Le serviría una tienda?', M: 'Todo desde el panel', N: 'La corta', P: 'Según lo que vende',
  S: 'Un link para la bio', W: 'Qué suma Órbita', X: '¿Qué te pareció la demo?', Y: '¿Qué te pareció la tienda?',
  H: 'Qué es Órbita', I: '¿Le serviría una tienda?', J: 'Todo desde el panel', E: 'Qué es Órbita', F: '¿Le serviría una tienda?', G: 'Todo desde el panel',
  A: '¿Tienen página?', B: '¿Les preguntan precios?', C: 'Se arma solo', D: '¿Le serviría una tienda?',
};
const WEB = 'https://www.orbita.site';
const DEMO = 'https://demo-moda.orbita.site';

export function flujosDePlantillas({ estados, enviadas, fecha }: Datos): Flujo[] {
  // Lo mismo que decide CaptacionService.enviarTanda: salen solo MUESTRAS y MUESTRA_SEGUNDO (y la de quien ya tiene web).
  const plantilla = (v: Variante, retirada = false): PlantillaDelFlujo => ({
    id: v.id, nombre: v.nombre, titulo: `${v.id}. ${DE_QUE_VA[v.id] ?? 'Mensaje'}`, texto: ejemploDe(v), uso: retirada ? 'retirada' : usoDe(estados[v.nombre]), enviadas: enviadas[v.nombre] ?? 0,
  });
  const deMeta = (nombre: string, titulo: string, texto: string, retirada = false): PlantillaDelFlujo => ({
    id: nombre, nombre, titulo, texto, uso: retirada ? 'retirada' : usoDe(estados[nombre]), enviadas: enviadas[nombre] ?? 0,
  });
  const mensaje = (id: string, columna: number, titulo: string, o: Partial<NodoDelFlujo> = {}): NodoDelFlujo => ({ id, tipo: 'mensaje', columna, titulo, opciones: [], ...o });
  const fin = (id: string, columna: number, titulo: string, detalle?: string): NodoDelFlujo => ({ id, tipo: 'fin', columna, titulo, detalle, opciones: [] });
  const conPlantillas = (id: string, columna: number, titulo: string, plantillas: PlantillaDelFlujo[], opciones: readonly string[], detalle?: string): NodoDelFlujo =>
    ({ id, tipo: 'plantilla', columna, titulo, detalle, plantillas, opciones: [...opciones] });

  const cinco = `${DIAS_PARA_EL_SEGUNDO} días sin respuesta`;
  const muestra: Flujo = {
    id: 'muestra',
    titulo: 'Captación con muestra',
    detalle: 'Se le arma una tienda con sus fotos. Las tandas salen solo con estas, apenas Meta aprueba una. Mientras las revisa no sale ninguna.',
    nodos: [
      conPlantillas('primero', 0, 'Primer mensaje', [...MUESTRAS.map((v) => plantilla(v)), ...MUESTRAS_ANTERIORES.map((v) => plantilla(v, true))], BOTONES_MUESTRA, 'Salen parejo, una y una, de lunes a sábado. Cada 40 mensajes espera un día y sigue sola. Si mandan las fotos sin tocar nada, vale igual.'),
      conPlantillas('segundo', 0, 'Segundo y último mensaje', [plantilla(MUESTRA_SEGUNDO), plantilla(MUESTRA_SEGUNDO_ANTERIOR, true)], BOTONES_MUESTRA, 'Si tampoco contesta, no se le escribe más.'),
      mensaje('fotos', 1, 'Pide las fotos', { detalle: 'Si no sabemos el nombre del negocio, lo pregunta antes.', texto: PIDE_FOTOS }),
      mensaje('recordar', 1, 'Recuerda las fotos', { detalle: 'Una sola vez.', texto: recordarFotos({ tengo: 0, negocio: EJEMPLO.negocio }) }),
      mensaje('ejemplo', 1, 'Muestra una tienda de ejemplo', { detalle: 'Es la demo de su rubro. Después le pide las fotos.', texto: conEjemplo(DEMO).join('\n\n') }),
      mensaje('consulta', 1, 'Pide la duda y contesta Orbi', { detalle: 'Al contestar le recuerda que mande las fotos. Si no sigue, a las 4 h se la vuelve a ofrecer, una sola vez.', texto: PIDE_LA_DUDA }),
      fin('despide', 1, 'Se despide y no insiste', 'Aunque lo diga con sus palabras, por ejemplo una franquicia que no puede vender por internet. Si después manda un saludo, no se contesta. Si pide que no le escriban, no se le escribe nunca más.'),
      mensaje('lista', 2, 'Arma la tienda y manda el link', {
        detalle: 'Privada: la ve solo quien tiene el link. Le puede cambiar nombres y precios, o sumar fotos.',
        texto: muestraLista({ negocio: EJEMPLO.negocio, url: EJEMPLO.url, dias: EJEMPLO.dias, precio: 'desde $10.000 por mes los primeros 3 meses', vence: new Date(`${fecha}T12:00:00.000-03:00`), productos: [{ nombre: 'Remera básica', precio: 18000 }, { nombre: 'Jean recto', precio: 0 }] }).join('\n\n').replace(/vence el [^.]+\./, `vence a los ${DIAS_DE_MUESTRA} días.`),
        opciones: BOTONES_LISTA.map((b) => b.titulo),
      }),
      mensaje('parecio', 2, 'Pregunta qué les pareció', { detalle: 'Una sola vez.', texto: preguntarQueLesParecio(EJEMPLO), opciones: BOTONES_LISTA.map((b) => b.titulo) }),
      conPlantillas('vence', 2, 'Avisa que vence mañana', [plantilla(MUESTRA_VENCE)], [DEJARLA_FUNCIONANDO, DEJAR_QUE_VENZA], 'Si escribió en las últimas 24 h, sale como mensaje común, gratis.'),
      fin('alta', 3, 'La tienda queda funcionando', 'Elige la dirección, deja su email y acepta los términos. Pasan los productos de la muestra.'),
      mensaje('duda', 3, 'Pide la duda y contesta Orbi', { texto: PIDE_LA_DUDA }),
      fin('apagada', 3, 'Se apaga la muestra', `Sola, a los ${DIAS_DE_MUESTRA} días. Si vuelve a escribir, se prende de nuevo.`),
    ],
    hilos: [
      { de: 'primero', a: 'segundo', cuando: cinco },
      { de: 'primero', opcion: LES_MANDO_FOTOS, a: 'fotos' },
      { de: 'primero', opcion: VER_UN_EJEMPLO, a: 'ejemplo' },
      { de: 'segundo', opcion: LES_MANDO_FOTOS, a: 'fotos' },
      { de: 'segundo', opcion: VER_UN_EJEMPLO, a: 'ejemplo' },
      { de: 'primero', opcion: TENGO_UNA_DUDA, a: 'consulta' },
      { de: 'segundo', opcion: TENGO_UNA_DUDA, a: 'consulta' },
      { de: 'primero', a: 'despide', cuando: 'Dice que no o que no puede' },
      { de: 'segundo', a: 'despide', cuando: 'Dice que no o que no puede' },
      { de: 'fotos', a: 'recordar', cuando: '3 h sin fotos' },
      { de: 'ejemplo', a: 'lista', cuando: `${FOTOS_MINIMAS} fotos o más` },
      { de: 'fotos', a: 'lista', cuando: `${FOTOS_MINIMAS} fotos o más` },
      { de: 'recordar', a: 'lista', cuando: `${FOTOS_MINIMAS} fotos o más` },
      { de: 'lista', a: 'parecio', cuando: '1 h sin respuesta' },
      { de: 'parecio', a: 'vence', cuando: 'El día antes de vencer' },
      { de: 'lista', opcion: DEJARLA_FUNCIONANDO, a: 'alta' },
      { de: 'lista', opcion: TENGO_UNA_DUDA, a: 'duda' },
      { de: 'parecio', opcion: DEJARLA_FUNCIONANDO, a: 'alta' },
      { de: 'parecio', opcion: TENGO_UNA_DUDA, a: 'duda' },
      { de: 'vence', opcion: DEJARLA_FUNCIONANDO, a: 'alta' },
      { de: 'vence', opcion: DEJAR_QUE_VENZA, a: 'apagada' },
    ],
  };

  const [crear, precios, persona] = ['Crear mi tienda', TITULO_OPCION[OPCION.PRECIOS], TITULO_OPCION[OPCION.PERSONA]];
  const trasElEjemplo = [crear, precios, persona];
  const captacion: Flujo = {
    id: 'captacion',
    titulo: 'Captación anterior',
    detalle: 'Ya no salen: las reemplazó la muestra. Quien las recibió y contesta sigue este camino. La de quien ya tiene página web se sigue mandando.',
    nodos: [
      conPlantillas('primero', 0, 'Primer mensaje', [NAVIDAD, ...VARIANTES].map((v) => plantilla(v, true)), BOTONES_MISIONES, 'Salían parejo, la que menos había salido.'),
      conPlantillas('segundo', 0, 'Segundo y último mensaje', SEGUNDOS.map((v) => plantilla(v, true)), BOTONES_MISIONES),
      conPlantillas('web', 0, 'Si ya tiene página web', [plantilla(YA_TIENEN_WEB)], BOTONES_MISIONES, 'En lugar de los otros, una sola vez.'),
      fin('alta', 1, 'Crea su tienda por el chat', 'Orbi le hace unas preguntas y la deja publicada, con 25 días gratis.'),
      mensaje('demo', 1, 'Manda la demo', { detalle: 'La tienda de ejemplo de su rubro y el panel.', texto: bloquesDeLaDemo({ demoTienda: DEMO, demoPanel: `${WEB}/demo`, dias: EJEMPLO.dias }).join('\n\n'), opciones: trasElEjemplo }),
      conPlantillas('cierre-demo', 1, 'Cierre de la demo', [plantilla(CIERRE_DEMO)], [SI_ARMALA, TENGO_UNA_DUDA], 'Dentro de las 24 h sale como mensaje común, gratis. La plantilla, solo si ya pasaron.'),
      mensaje('real', 1, 'Manda una tienda real', { detalle: 'Una del directorio, primero las que tienen dominio propio.', texto: bloquesDeTiendaReal({ tienda: null, sitio: WEB, dias: EJEMPLO.dias }).join('\n\n'), opciones: trasElEjemplo }),
      conPlantillas('cierre-real', 1, 'Cierre de la tienda real', [plantilla(CIERRE_REAL)], [SI_ARMALA, TENGO_UNA_DUDA], 'Igual que el de la demo.'),
      fin('alta-2', 2, 'Crea su tienda por el chat', 'El mismo recorrido, con 25 días gratis.'),
      mensaje('precios', 2, 'Le pasa los precios de hoy'),
      mensaje('duda', 2, 'Pide la duda y contesta Orbi', { texto: PIDE_LA_DUDA }),
      fin('equipo', 2, 'La charla pasa al equipo', 'Orbi se calla en ese chat y llega un correo. Al volver a activarlo, sigue en el momento con lo que quedó pendiente.'),
    ],
    hilos: [
      { de: 'primero', a: 'segundo', cuando: cinco },
      ...['primero', 'segundo', 'web'].flatMap((de) => [
        { de, opcion: QUIERO_MI_TIENDA, a: 'alta' },
        { de, opcion: VER_DEMO, a: 'demo' },
        { de, opcion: VER_TIENDA_REAL, a: 'real' },
      ]),
      { de: 'demo', a: 'cierre-demo', cuando: '1 h sin respuesta' },
      { de: 'real', a: 'cierre-real', cuando: '1 h sin respuesta' },
      ...['demo', 'real'].flatMap((de) => [
        { de, opcion: crear, a: 'alta-2' },
        { de, opcion: precios, a: 'precios' },
        { de, opcion: persona, a: 'equipo' },
      ]),
      ...['cierre-demo', 'cierre-real'].flatMap((de) => [
        { de, opcion: SI_ARMALA, a: 'alta-2' },
        { de, opcion: TENGO_UNA_DUDA, a: 'duda' },
      ]),
    ],
  };

  // Los primeros pasos no usan plantillas: son mensajes comunes, gratis, dentro de las 24 h.
  const avance: Pasos.AvanceDeLaTienda = {
    nombre: EJEMPLO.negocio, portada: DEMO, subdominio: 'tutienda', turismo: false, modo: 'FULL', cargados: 0, email: 'maria@gmail.com', emailConfirmado: false, conDiseno: false, conCobros: false,
  };
  const paso = (id: Pasos.Paso, titulo: string, detalle?: string) => {
    const m = Pasos.mensajeDelPaso(id, avance);
    return mensaje(id, 0, titulo, { ...(detalle ? { detalle } : {}), texto: m.texto, opciones: m.botones.map((b) => b.titulo) });
  };
  const SALTEAR = Pasos.etiquetaDelPaso(`${Pasos.ID_PASO_SALTAR}email`);
  const primerosPasos: Flujo = {
    id: 'primeros-pasos',
    titulo: 'Primeros pasos',
    detalle: 'Lo que sigue apenas crea su tienda por WhatsApp, de a un paso. Si algo ya lo hizo desde el panel, se lo saltea. A quien deja de contestar, Orbi le escribe al día siguiente: le dice qué hizo ya y sigue con lo que falta, hasta dos veces por paso.',
    nodos: [
      paso('productos', '1. Cargar productos', 'Es el último mensaje del alta.'),
      paso('email', '2. Confirmar el email'),
      paso('diseno', '3. Elegir el diseño'),
      paso('cobros', '4. Cómo cobra', 'Solo con carrito.'),
      mensaje('por-aca', 1, 'Carga con fotos', { detalle: 'Con cada uno le dice cuántos van.', texto: Pasos.porAca(false) }),
      mensaje('panel', 1, 'Carga desde el panel', { texto: Pasos.desdeElPanel(false, linkDelPanel('tutienda', rutaDelPanel('catalogo'))) }),
      mensaje('luego', 1, 'Espera', { texto: Pasos.MAS_TARDE }),
      mensaje('codigo', 1, 'Manda el código', { detalle: 'Lo pega en el chat y queda confirmado.', texto: Pasos.codigoEnviado('maria@gmail.com') }),
      mensaje('disenos', 1, 'Manda 5 diseños con su link', { detalle: 'Cada link muestra su tienda con ese diseño. Elige uno de la lista y Orbi lo pone.' }),
      mensaje('alias', 1, 'Pide el alias', { detalle: 'Se lo muestra para que lo confirme antes de guardarlo.', texto: Pasos.PIDE_ALIAS }),
      mensaje('mp', 1, 'Le explica cómo conectarlo', { texto: Pasos.mercadoPagoEnElPanel(linkDelPanel('tutienda', rutaDelPanel('configuracion', 'pagos'))) }),
      fin('lista', 1, 'La tienda queda lista', 'Le pasa el link para compartir.'),
    ],
    hilos: [
      { de: 'productos', a: 'email', cuando: `${Pasos.PRODUCTOS_PARA_ARRANCAR} productos cargados` },
      { de: 'productos', opcion: 'Cargar por acá', a: 'por-aca' },
      { de: 'productos', opcion: 'Desde el panel', a: 'panel' },
      { de: 'productos', opcion: 'Más tarde', a: 'luego' },
      { de: 'email', opcion: 'Enviar código', a: 'codigo' },
      { de: 'email', opcion: SALTEAR, a: 'diseno' },
      { de: 'diseno', opcion: 'Ver diseños', a: 'disenos' },
      { de: 'diseno', opcion: SALTEAR, a: 'cobros' },
      { de: 'cobros', opcion: 'Transferencia', a: 'alias' },
      { de: 'cobros', opcion: 'Mercado Pago', a: 'mp' },
      { de: 'cobros', opcion: 'Dejarlo así', a: 'lista' },
    ],
  };

  // Los mismos, de un negocio de Turnos: con una barbería de hasta 5 que pide seña, que es la que pasa por todos.
  const barberia = rubroTurnos('barberia')!;
  const avanceTurnos: PasosTurnos.AvanceDeTurnos = {
    nombre: 'Barbería Lucho', portada: DEMO, subdominio: 'tuagenda', rubro: barberia, plan: 'equipo', servicios: barberia.servicios, agendas: 1,
    email: 'lucho@gmail.com', emailConfirmado: false, conSena: true, cobraOnline: false, conPagina: false,
  };
  const pasoTurnos = (id: PasosTurnos.PasoDeTurnos, titulo: string, detalle?: string) => {
    const m = PasosTurnos.mensajeDelPasoDeTurnos(id, avanceTurnos);
    return mensaje(id, 0, titulo, { ...(detalle ? { detalle } : {}), texto: m.texto, opciones: m.botones.map((b) => b.titulo) });
  };
  const primerosPasosTurnos: Flujo = {
    id: 'primeros-pasos-turnos',
    titulo: 'Primeros pasos de Turnos',
    detalle: 'Lo mismo, para quien crea su página de reservas por WhatsApp. Las palabras cambian con el rubro: barberos, cabinas o consultorios, clientes o pacientes. Lo que ya hizo desde el panel se lo saltea.',
    nodos: [
      pasoTurnos('servicios', '1. Revisar los servicios', 'Es el último mensaje del alta. Si los escribió él, este paso no va. Puede pedir un cambio ahí mismo y Orbi se lo muestra antes de guardarlo.'),
      pasoTurnos('email', '2. Confirmar el email'),
      pasoTurnos('equipo', '3. Sumar al equipo', 'Solo si dijo que son más de uno. En los rubros por cabina, sala o consultorio, pide cargar los demás.'),
      pasoTurnos('sena', '4. Cobrar la seña', 'Solo si pide seña.'),
      pasoTurnos('pagina', '5. Cómo se ve su página'),
      mensaje('panel', 1, 'Los cambia desde el panel', { texto: PasosTurnos.serviciosDesdeElPanel(avanceTurnos) }),
      mensaje('luego', 1, 'Espera', { texto: Pasos.MAS_TARDE }),
      mensaje('codigo', 1, 'Manda el código', { detalle: 'Lo pega en el chat y queda confirmado.', texto: Pasos.codigoEnviado('lucho@gmail.com') }),
      mensaje('lista', 1, 'La página queda lista', { detalle: 'Le pasa el link para compartir y qué le puede pedir a Orbi.', texto: PasosTurnos.todoListoEnTurnos(avanceTurnos) }),
    ],
    hilos: [
      { de: 'servicios', opcion: 'Están bien', a: 'email' },
      { de: 'servicios', opcion: 'Desde el panel', a: 'panel' },
      { de: 'servicios', opcion: 'Más tarde', a: 'luego' },
      { de: 'email', opcion: 'Enviar código', a: 'codigo' },
      { de: 'email', opcion: 'Saltear este paso', a: 'equipo' },
      { de: 'equipo', opcion: 'Ya está', a: 'sena' },
      { de: 'equipo', opcion: 'Saltear este paso', a: 'sena' },
      { de: 'sena', opcion: 'Ya está', a: 'pagina' },
      { de: 'sena', opcion: 'Saltear este paso', a: 'pagina' },
      { de: 'pagina', opcion: 'Ya está', a: 'lista' },
      { de: 'pagina', opcion: 'Dejarla como está', a: 'lista' },
    ],
  };

  const reporte = textoDe(plantillaReporteSemanal(WEB));
  const pedidos = (['DELIVERY', 'PICKUP'] as const).map((e) => ({ nombre: NOMBRE_PEDIDO_NUEVO[e], titulo: e === 'DELIVERY' ? 'Con envío' : 'Con retiro', ...textoDe(plantillaPedidoNuevo(e, WEB)) }));
  const conAcciones = (['DELIVERY', 'PICKUP'] as const).map((e) => ({ nombre: NOMBRE_PEDIDO_CON_BOTONES[e], titulo: e === 'DELIVERY' ? 'Con envío' : 'Con retiro', ...textoDe(plantillaPedidoConBotones(e, WEB)) }));
  const unPedido: PedidoParaElDueno = {
    numero: 1042, tienda: EJEMPLO.negocio, cliente: 'Ana', total: '$38.500', status: 'PENDING', channel: 'ONLINE', shippingMethod: 'DELIVERY', tieneCorreo: true, pagadoConMercadoPago: false, link: `${WEB}/ver-pedido/…`,
  };
  const confirmado = pedidoCambiado({ ...unPedido, status: 'CONFIRMED' });
  const siCancela = preguntarSiCancela(unPedido);
  const pagar = textoDe(plantillaPagarPlan(WEB));
  const vencida = textoDe(plantillaPruebaVencida([BOTON_PAGAR, BOTON_NO_PAGAR]));
  const aviso = textoDe(plantillaAvisoTiendaPorWhatsapp());
  const duenos: Flujo = {
    id: 'duenos',
    titulo: 'Dueños de tiendas',
    detalle: 'Las que les manda el número de Órbita a quienes ya tienen su tienda.',
    nodos: [
      conPlantillas('pedido', 0, 'Entró un pedido', pedidos.map((p) => deMeta(p.nombre, p.titulo, p.texto)), pedidos[0].botones, 'Los que ya entran pagados con Mercado Pago, y todos mientras Meta revisa la otra.'),
      conPlantillas('pedido-botones', 0, 'Entró un pedido pendiente', conAcciones.map((p) => deMeta(p.nombre, p.titulo, p.texto)), conAcciones[0].botones, 'Con cada pedido online sin pagar. Plan Avanzado o en prueba. Si es muy distinto de los de siempre, lo avisa.'),
      conPlantillas('reporte', 0, 'Reporte de la semana', [
        deMeta(NOMBRE_REPORTE_SEMANAL, 'Reporte semanal', reporte.texto),
        deMeta(NOMBRE_REPORTE_SEMANAL_TRASLADOS, 'De Traslados', textoDe(plantillaReporteSemanal(WEB, 'traslados')).texto),
        deMeta(NOMBRE_REPORTE_SEMANAL_POS, 'Del punto de venta', textoDe(plantillaReporteSemanal(WEB, 'pos')).texto),
      ], reporte.botones, 'Los lunes. A Traslados le sale la suya cuando Meta la aprueba. Al punto de venta le sale solo la suya, y no le llega por correo.'),
      conPlantillas('vence', 0, 'Se vence el plan', [deMeta(NOMBRE_PAGAR_PLAN, 'Pagar el plan', pagar.texto)], pagar.botones, 'Una vez, a quien paga a mano: el último día de la prueba o la cortesía, o apenas vence la suscripción sin débito automático.'),
      conPlantillas('vencida', 0, 'Terminó la prueba gratis', [
        deMeta(NOMBRE_PRUEBA_VENCIDA, 'Prueba vencida', vencida.texto),
        deMeta(NOMBRE_PRUEBA_VENCIDA_TRASLADOS, 'De Traslados', textoDe(plantillaPruebaVencida([BOTON_PAGAR, BOTON_NO_PAGAR], true)).texto),
      ], vencida.botones, 'Solo mientras Meta revisa la de «Pagar ahora», a quien creó su negocio por WhatsApp. A Traslados le sale la suya cuando Meta la aprueba.'),
      conPlantillas('aviso', 0, 'La tienda se maneja por WhatsApp', [deMeta(NOMBRE_AVISO_TIENDA_POR_WHATSAPP, 'Aviso a dueños', mensajeAvisoTiendaPorWhatsapp(EJEMPLO.negocio).texto, !!enviadas[NOMBRE_AVISO_TIENDA_POR_WHATSAPP])], aviso.botones, 'Fue un envío único.'),
      fin('ver-pedido', 1, 'Abre el pedido en el panel'),
      mensaje('confirmado', 1, 'Confirma el pedido', { detalle: 'Descuenta el stock y le manda el correo al cliente. Después lo va pasando de estado con los botones.', texto: confirmado.texto, opciones: confirmado.botones!.map((b) => b[1]) }),
      mensaje('si-cancela', 1, 'Pregunta si lo cancela', { detalle: 'Elige si al cliente le llega el correo.', texto: siCancela.texto, opciones: siCancela.botones!.map((b) => b[1]) }),
      fin('cambio-estado', 2, 'El pedido cambia de estado', 'Igual que en el panel, con el correo al cliente si está enviado o entregado.'),
      fin('cancelado', 2, 'El pedido queda cancelado', 'Si se había descontado stock, vuelve.'),
      fin('sigue-igual', 2, 'El pedido queda como estaba'),
      fin('ver-reporte', 1, 'Abre su reporte', 'Se ve sin iniciar sesión.'),
      fin('link-pago', 1, 'Abre su link de pago', 'Elige el plan y paga con Mercado Pago, sin iniciar sesión.'),
      mensaje('pagar', 1, 'Manda el link para activar el plan', { detalle: 'Elige el plan y paga con Mercado Pago.' }),
      mensaje('no-pagar', 1, 'Le avisa que no se le cobra nada', { detalle: 'La tienda queda en pausa después de la fecha del mensaje. No se borra nada.' }),
      mensaje('que-puedo', 1, 'Le cuenta qué puede pedirle a Orbi', { detalle: 'Cargar productos por foto, cambiar precios, ver pedidos.' }),
    ],
    hilos: [
      { de: 'pedido', opcion: pedidos[0].botones[0], a: 'ver-pedido' },
      ...['confirmado', 'si-cancela', 'ver-pedido'].map((a, i) => ({ de: 'pedido-botones', opcion: conAcciones[0].botones[i], a })),
      ...confirmado.botones!.map(([accion, opcion]) => ({ de: 'confirmado', opcion, a: accion === 'no' ? 'si-cancela' : 'cambio-estado' })),
      ...siCancela.botones!.map(([, opcion]) => ({ de: 'si-cancela', opcion, a: opcion === NO_CANCELAR ? 'sigue-igual' : 'cancelado' })),
      { de: 'reporte', opcion: reporte.botones[0], a: 'ver-reporte' },
      { de: 'vence', opcion: pagar.botones[0], a: 'link-pago' },
      { de: 'vencida', opcion: BOTON_PAGAR, a: 'pagar' },
      { de: 'vencida', opcion: BOTON_NO_PAGAR, a: 'no-pagar' },
      { de: 'aviso', opcion: aviso.botones[0], a: 'que-puedo' },
    ],
  };

  const conBotones = textoDe(plantillaRecordatorioConBotones('TURNOS'));
  const conLink = (['TURNOS', 'ALQUILERES', 'GIMNASIO'] as const).map((m) => ({ nombre: nombreRecordatorio(m), titulo: { TURNOS: 'Turno', ALQUILERES: 'Reserva', GIMNASIO: 'Clase' }[m], ...textoDe(plantillaRecordatorio(m, 'tu-negocio')) }));
  const volver = textoDe(plantillaVolver('tu-negocio'));
  const turnos: Flujo = {
    id: 'turnos',
    titulo: 'Clientes de Turnos',
    detalle: 'Las manda cada negocio desde su propio número, a sus clientes. Dice «Sale» si al menos un negocio la tiene aprobada.',
    nodos: [
      conPlantillas('recordatorio', 0, 'Recordatorio con botones', [deMeta(nombreRecordatorioConBotones('TURNOS'), 'Recordatorio de turno', conBotones.texto)], conBotones.botones, 'Antes del turno.'),
      conPlantillas('link', 0, 'Recordatorio con link', conLink.map((r) => deMeta(r.nombre, r.titulo, r.texto)), ['Ver mi turno, reserva o clase'], 'En Turnos sale solo mientras Meta revisa la de botones.'),
      conPlantillas('volver', 0, 'Te toca volver', [deMeta(NOMBRE_VOLVER, 'Te toca volver', volver.texto)], volver.botones, 'Cuando pasó el tiempo que el negocio puso para ese servicio.'),
      mensaje('confirma', 1, 'Queda anotado que va'),
      mensaje('cambia', 1, 'Muestra los horarios libres', { detalle: 'Elige el día y la hora en el mismo chat.' }),
      mensaje('cancela', 1, 'Cancela y libera el lugar', { detalle: 'Primero pide confirmarlo.' }),
      fin('ve', 1, 'Abre su reserva en la web', 'Desde ahí la cambia o la cancela.'),
      fin('reserva', 1, 'Abre la página para reservar'),
    ],
    hilos: [
      ...conBotones.botones.map((opcion, i) => ({ de: 'recordatorio', opcion, a: ['confirma', 'cambia', 'cancela'][i] })),
      { de: 'link', opcion: 'Ver mi turno, reserva o clase', a: 've' },
      { de: 'volver', opcion: volver.botones[0], a: 'reserva' },
    ],
  };

  // Superadmin → Seguimiento. Lo que contesta cada botón sale de las mismas respuestas que se mandan.
  const alTocar = (['cargar', 'publicar', 'ideas', 'analizar', 'reactivar', 'bien', 'sigue', 'ayuda', 'mejora', 'decidir', 'salida', 'motivo'] as const satisfies readonly AccionSeguimiento[]);
  const EJEMPLO_DEL_ANALISIS = mensajeDelAnalisis({
    productos: Array.from({ length: 12 }, (_, i) => ({ nombre: ['Remera lisa', 'Buzo canguro'][i] ?? `Producto ${i}`, fotos: i < 1 ? 0 : 3, descripcion: 'De algodón, del S al XL.', categoriaId: 'a' })),
    tieneLogo: true, bannerConFoto: true, categorias: 3, promosActivas: 0, tieneInstagram: true, esTurismo: false,
    carteles: [{ titulo: 'Nueva temporada', conFoto: true }, { titulo: 'Recién llegados', conFoto: false }], enOferta: 0, nombresDeCategorias: [], sinPagoOnline: true, panel: null,
  });
  const RESPUESTA: Record<(typeof alTocar)[number], [titulo: string, detalle?: string]> = {
    cargar: ['Le dice cómo cargar el primero', 'Con el Avanzado o en prueba, por el chat. Si no, le pasa el link del panel. A un negocio de Turnos o Alquileres, el link de su panel.'],
    publicar: ['Le explica cómo publicar'],
    ideas: ['Le manda ideas', 'Lo contesta Orbi solo.'],
    analizar: ['Mira la página y le da consejos', 'Lo contesta Orbi solo. Depende de cada página; este es un ejemplo.'],
    reactivar: ['Le explica cómo volver a abrir'],
    bien: ['Le agradece'],
    sigue: ['Le agradece y le dice cómo pagar', 'Si escribe «quiero pagar», le llega el link.'],
    ayuda: ['Le pregunta en qué ayudarlo', 'Lo que cuente queda en Soporte y les llega por correo. Orbi sigue contestando.'],
    mejora: ['Le pregunta qué mejoraría', 'Lo que cuente queda en Soporte y les llega por correo.'],
    decidir: ['Le pregunta qué le falta', 'Lo que cuente queda en Soporte y les llega por correo.'],
    salida: ['Le pregunta qué pasó', 'Lo que cuente queda en Soporte y les llega por correo.'],
    motivo: ['Le agradece', 'Queda en Soporte y les llega por correo.'],
  };
  const seguimiento: Flujo = {
    id: 'seguimiento',
    titulo: 'Seguimiento a clientes',
    detalle: 'Las mandan ustedes a mano, una por una, desde Seguimiento. Le llegan al dueño desde el número de Órbita.',
    nodos: [
      ...ETAPAS.map((e) => {
        const p = textoDe(plantillaSeguimiento(e, WEB));
        return conPlantillas(e, 0, ETAPAS_EN_EL_PANEL[e].nombre, [deMeta(MENSAJES_SEGUIMIENTO[e].plantilla, ETAPAS_EN_EL_PANEL[e].nombre, p.texto)], p.botones, ETAPAS_EN_EL_PANEL[e].cuando);
      }),
      fin('link-pago', 1, 'Abre su link de pago', 'Elige el plan y paga con Mercado Pago, sin iniciar sesión.'),
      ...alTocar.map((a) => mensaje(`al-${a}`, 1, RESPUESTA[a][0], { detalle: RESPUESTA[a][1], texto: a === 'analizar' ? EJEMPLO_DEL_ANALISIS : respuestaDelSeguimiento(a, 'tutienda') })),
    ],
    hilos: ETAPAS.flatMap((e) => [
      ...(MENSAJES_SEGUIMIENTO[e].pagar ? [{ de: e, opcion: BOTON_PAGAR_AHORA, a: 'link-pago' }] : []),
      ...MENSAJES_SEGUIMIENTO[e].botones.map(([opcion, accion]) => ({ de: e, opcion, a: `al-${accion}` })),
    ]),
  };

  const viejas = VARIANTES_ANTERIORES.map((v) => ({ v, p: plantilla(v, true) }));
  const retiradas: Flujo = {
    id: 'retiradas',
    titulo: 'Las primeras',
    detalle: 'De las tandas del 14 al 18 de diciembre. No salen más: siguen acá porque hay comercios que las recibieron y todavía pueden contestar.',
    nodos: [
      conPlantillas('con-botones', 0, 'Con botones', viejas.filter((x) => x.v.botones).map((x) => x.p), BOTONES_CAPTACION),
      conPlantillas('sin-botones', 0, 'Sin botones', viejas.filter((x) => !x.v.botones).map((x) => x.p), []),
      fin('alta', 1, 'Crea su tienda por el chat', 'Con 25 días gratis.'),
      mensaje('orbi', 1, 'Contesta Orbi'),
      fin('baja', 1, 'No se le escribe más'),
    ],
    hilos: [
      { de: 'con-botones', opcion: QUIERO_PROBAR, a: 'alta' },
      { de: 'con-botones', opcion: CONTAME_MAS, a: 'orbi' },
      { de: 'con-botones', opcion: NO_ME_INTERESA, a: 'baja' },
      { de: 'sin-botones', a: 'orbi', cuando: 'Contesta' },
    ],
  };

  return [muestra, captacion, primerosPasos, primerosPasosTurnos, seguimiento, duenos, turnos, retiradas];
}

/** Las plantillas que manda cada negocio desde su número (no el de Órbita). */
export const DE_LOS_NEGOCIOS = new Set([nombreRecordatorioConBotones('TURNOS'), nombreRecordatorio('TURNOS'), nombreRecordatorio('ALQUILERES'), nombreRecordatorio('GIMNASIO'), NOMBRE_VOLVER, NOMBRE_VOLVER_ANTERIOR]);
