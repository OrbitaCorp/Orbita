// Topes diarios que comparten más de un módulo. Viven acá y no en el
// controller que los usó primero: product.tools.ts (Orbi) importaba el tope
// desde products.controller.ts, y con eso arrastraba el controller entero
// (decoradores, DTOs, interceptores) a las tools solo por una constante.

// Cada ayuda de IA es una llamada paga al modelo, y solo tenía el throttle de
// 20 por minuto: sin tope por día (auditoría interna 10/09, ítem trans.gasto-ia).
// Mismo criterio que los topes de Orbi: contador compartido en Postgres
// (CuotaService), por negocio; las tres ayudas de products.controller.ts y la
// tool de Orbi que genera contenido suman al mismo `ai-assist:<negocio>`.
export const AI_ASSIST_DIA_NEGOCIO = 100;

// Fotos sugeridas de la web en Importar Excel (paso Fotos): una búsqueda paga
// de Serper por producto que se mira (US$ 0,001 cada una después de las 2.500
// gratis). Exclusivo del paquete Avanzado, con este tope por negocio y por día
// para que una importación grande no se coma el cupo.
export const FOTOS_WEB_DIA_NEGOCIO = 300;

// La página de Traslados en inglés y portugués (src/idiomas): tandas de hasta 30 textos. Un sitio entero con 40 destinos
// son unas 30 por los dos idiomas, y cada texto se traduce una sola vez. La puede disparar un visitante: por eso el tope.
export const TRADUCCIONES_DIA_NEGOCIO = 80;
