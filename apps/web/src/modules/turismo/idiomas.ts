// El sitio de Traslados en inglés y portugués (plan Avanzado). Dos fuentes:
//  - Lo fijo de la página (botones, títulos de sección): este diccionario. La clave es la frase en español, tal cual está
//    en el código; una frase nueva sin traducir no compila.
//  - Lo que escribió el dueño (destinos, portada, flota): lo traduce la API y llega como «texto en español → traducido».
//    Lo que todavía no está traducido se ve en español.

export const IDIOMAS_DEL_SITIO = ['es', 'en', 'pt'] as const
export type Idioma = (typeof IDIOMAS_DEL_SITIO)[number]
export type OtroIdioma = Exclude<Idioma, 'es'>
export type TextosDelDueno = Record<string, string>

/** Cómo se llama cada idioma en su propio idioma. */
export const NOMBRE_IDIOMA: Record<Idioma, string> = { es: 'Español', en: 'English', pt: 'Português' }
/** Para `og:locale`. */
export const LOCALE_IDIOMA: Record<Idioma, string> = { es: 'es_AR', en: 'en_US', pt: 'pt_BR' }

/** Español → [inglés, portugués de Brasil]. */
const FRASES = {
  // Menú y pie
  'Navegación principal': ['Main menu', 'Menu principal'],
  'Abrir menú': ['Open menu', 'Abrir menu'],
  'Idioma': ['Language', 'Idioma'],
  'Destinos': ['Destinations', 'Destinos'],
  'Vehículos': ['Vehicles', 'Veículos'],
  'Choferes': ['Drivers', 'Motoristas'],
  'Chofer': ['Driver', 'Motorista'],
  'Nosotros': ['About us', 'Sobre nós'],
  'Sobre nosotros': ['About us', 'Sobre nós'],
  'Testimonios': ['Reviews', 'Avaliações'],
  'Contacto': ['Contact', 'Contato'],
  'Accesos': ['Links', 'Links'],
  'Página creada con': ['Website made with', 'Site feito com'],
  '¿Querés tu página?': ['Want your own website?', 'Quer ter o seu site?'],
  'Creala acá': ['Create it here', 'Crie aqui'],
  'Volver a la página de': ['Back to the website of', 'Voltar ao site de'],
  'Legales': ['Legal', 'Informações legais'],
  'Términos y condiciones': ['Terms and conditions', 'Termos e condições'],
  'Política de privacidad': ['Privacy policy', 'Política de privacidade'],
  'Política de cookies': ['Cookie policy', 'Política de cookies'],
  'Preferencias de cookies': ['Cookie preferences', 'Preferências de cookies'],
  'Inicio': ['Home', 'Início'],

  // Contacto
  'Llamar': ['Call', 'Ligar'],
  'Consultar': ['Ask', 'Consultar'],
  'Consultar por WhatsApp': ['Ask on WhatsApp', 'Consultar pelo WhatsApp'],
  'Consultar disponibilidad': ['Check availability', 'Consultar disponibilidade'],
  'Consultar disponibilidad por WhatsApp': ['Check availability on WhatsApp', 'Consultar disponibilidade pelo WhatsApp'],

  // Precios
  'Desde {precio}': ['From {precio}', 'A partir de {precio}'],
  'Desde {precio} est.': ['From {precio} approx.', 'A partir de {precio} aprox.'],
  'Consultá el precio': ['Ask for the price', 'Consulte o preço'],
  'A consultar por WhatsApp': ['Ask on WhatsApp', 'A consultar pelo WhatsApp'],
  'Precio estimado': ['Estimated price', 'Preço estimado'],
  'Tarifa': ['Price', 'Preço'],
  'Precio estimado de referencia': ['Estimated price', 'Preço estimado'],
  'Cotización personalizada': ['Custom quote', 'Orçamento personalizado'],

  // Portada
  'Ver destinos': ['See destinations', 'Ver destinos'],
  'Explorar destinos': ['See destinations', 'Ver destinos'],
  'Destinos y traslados': ['Destinations and transfers', 'Destinos e traslados'],
  'A dónde te llevamos': ['Where we take you', 'Aonde levamos você'],
  'Filtrar destinos por zona': ['Filter destinations by area', 'Filtrar destinos por região'],
  'Todos ({n})': ['All ({n})', 'Todos ({n})'],
  'Cerrar': ['Close', 'Fechar'],
  'Foto anterior': ['Previous photo', 'Foto anterior'],
  'Foto siguiente': ['Next photo', 'Próxima foto'],
  'Consultar este destino por WhatsApp': ['Ask about this destination on WhatsApp', 'Consultar este destino pelo WhatsApp'],

  // Pedir el precio
  'Respuesta rápida por WhatsApp': ['Quick reply on WhatsApp', 'Resposta rápida pelo WhatsApp'],
  'Destino o servicio': ['Destination or service', 'Destino ou serviço'],
  'Elegí un destino...': ['Choose a destination...', 'Escolha um destino...'],
  'Otro destino / A medida': ['Another destination / Custom', 'Outro destino / Sob medida'],
  'Ej: Cataratas, Aeropuerto...': ['E.g. Iguazu Falls, Airport...', 'Ex.: Cataratas, Aeroporto...'],
  'Desde dónde salís': ['Where you leave from', 'De onde você sai'],
  'Hotel, aeropuerto o ciudad': ['Hotel, airport or city', 'Hotel, aeroporto ou cidade'],
  'Fecha estimada': ['Approximate date', 'Data estimada'],
  'Pasajeros': ['Passengers', 'Passageiros'],
  '1 persona': ['1 person', '1 pessoa'],
  '2 personas': ['2 people', '2 pessoas'],
  '3 a 4 personas': ['3 to 4 people', '3 a 4 pessoas'],
  '5 a 6 personas': ['5 to 6 people', '5 a 6 pessoas'],
  'Grupo (7+ personas)': ['Group (7+ people)', 'Grupo (7+ pessoas)'],
  'Pedí este traslado': ['Request this transfer', 'Peça este traslado'],
  'Completá lo que sepas y te respondemos por WhatsApp.': ["Fill in what you know and we'll reply on WhatsApp.", 'Preencha o que souber e respondemos pelo WhatsApp.'],
  '¿Dónde te buscamos?': ['Where do we pick you up?', 'Onde buscamos você?'],
  'Hotel, aeropuerto o dirección': ['Hotel, airport or address', 'Hotel, aeroporto ou endereço'],
  'Día': ['Date', 'Dia'],
  'Hora': ['Time', 'Hora'],
  'Más de 8': ['More than 8', 'Mais de 8'],
  'Valijas': ['Suitcases', 'Malas'],
  'Sin valijas': ['No suitcases', 'Sem malas'],
  'Más de 6': ['More than 6', 'Mais de 6'],
  'Elegí...': ['Choose...', 'Escolha...'],
  'Algo más (opcional)': ['Anything else (optional)', 'Algo mais (opcional)'],
  'Número de vuelo, silla de bebé...': ['Flight number, baby seat...', 'Número do voo, cadeirinha...'],
  'Tipo de viaje': ['Type of trip', 'Tipo de viagem'],
  'Ida y vuelta': ['Round trip', 'Ida e volta'],
  'Solo ida': ['One way', 'Somente ida'],
  'Enviar por WhatsApp': ['Send on WhatsApp', 'Enviar pelo WhatsApp'],

  // Página de un destino
  'Traslado a {destino}': ['Transfer to {destino}', 'Traslado para {destino}'],
  'Foto {n} de {total}': ['Photo {n} of {total}', 'Foto {n} de {total}'],
  'Distancia': ['Distance', 'Distância'],
  'Tiempo de viaje': ['Travel time', 'Tempo de viagem'],
  'Qué incluye': ["What's included", 'O que inclui'],
  'Antes de viajar': ['Before you travel', 'Antes de viajar'],
  'Lo que cuentan los pasajeros': ['What passengers say', 'O que contam os passageiros'],
  'Otros traslados': ['Other transfers', 'Outros traslados'],
  '{n} de 5 estrellas': ['{n} out of 5 stars', '{n} de 5 estrelas'],

  // Vehículos
  'El vehículo en el que viajás': ['The vehicle you travel in', 'O veículo em que você viaja'],
  'Los vehículos en los que viajás': ['The vehicles you travel in', 'Os veículos em que você viaja'],
  '1 pasajero': ['1 passenger', '1 passageiro'],
  'Hasta {n} pasajeros': ['Up to {n} passengers', 'Até {n} passageiros'],
  '1 valija': ['1 suitcase', '1 mala'],
  '{n} valijas': ['{n} suitcases', '{n} malas'],
  'Aire acondicionado': ['Air conditioning', 'Ar-condicionado'],
  '{nombre}, por dentro': ['{nombre}, inside', '{nombre}, por dentro'],
  'Ver el vehículo por fuera': ['See the outside of the vehicle', 'Ver o veículo por fora'],
  'Ver el vehículo por dentro': ['See the inside of the vehicle', 'Ver o veículo por dentro'],
  'Consultar por este vehículo': ['Ask about this vehicle', 'Consultar sobre este veículo'],

  // Testimonios
  'Lo que dicen nuestros pasajeros': ['What our passengers say', 'O que dizem nossos passageiros'],
  '(1 testimonio)': ['(1 review)', '(1 avaliação)'],
  '({n} testimonios)': ['({n} reviews)', '({n} avaliações)'],
  'Dejá tu testimonio': ['Leave a review', 'Deixe sua avaliação'],
  '¿Cómo fue tu viaje con {nombre}?': ['How was your trip with {nombre}?', 'Como foi sua viagem com {nombre}?'],
  '¿Ya viajaste con {nombre}?': ['Have you travelled with {nombre}?', 'Já viajou com {nombre}?'],
  'Sé el primero en contar cómo fue tu traslado para ayudar a otros viajeros.': ['Be the first to tell other travellers how your transfer went.', 'Seja o primeiro a contar como foi seu traslado e ajude outros viajantes.'],
  'Escribir un testimonio': ['Write a review', 'Escrever uma avaliação'],
  'Contanos cómo fue tu viaje': ['Tell us about your trip', 'Conte como foi sua viagem'],
  'Tu experiencia ayuda a otros pasajeros a elegir con confianza.': ['Your experience helps other passengers choose.', 'Sua experiência ajuda outros passageiros a escolher.'],
  '¡Muchas gracias!': ['Thank you!', 'Muito obrigado!'],
  'Recibimos tu testimonio. En breve {nombre} lo va a aprobar para que aparezca publicado en la página.': ['We got your review. It will appear on this page once {nombre} approves it.', 'Recebemos sua avaliação. Ela vai aparecer no site quando {nombre} aprovar.'],
  'Volver a la página': ['Back to the page', 'Voltar à página'],
  'Tu calificación': ['Your rating', 'Sua nota'],
  '{n} estrellas': ['{n} stars', '{n} estrelas'],
  'Tu nombre *': ['Your name *', 'Seu nome *'],
  'Ej: Laura Gómez': ['E.g. Laura Smith', 'Ex.: Laura Silva'],
  'De dónde sos (opcional)': ['Where you are from (optional)', 'De onde você é (opcional)'],
  'Ej: Buenos Aires': ['E.g. London', 'Ex.: São Paulo'],
  'Traslado / destino': ['Transfer / destination', 'Traslado / destino'],
  'Elegir (opcional)': ['Choose (optional)', 'Escolher (opcional)'],
  'Ej: Cataratas': ['E.g. Iguazu Falls', 'Ex.: Cataratas'],
  'Contanos tu experiencia *': ['Tell us about your experience *', 'Conte sua experiência *'],
  '¿Cómo estuvo el viaje, la puntualidad y la atención?': ['How was the trip? Was the driver on time?', 'Como foi a viagem, a pontualidade e o atendimento?'],
  'Enviando...': ['Sending...', 'Enviando...'],
  'Enviar testimonio': ['Send review', 'Enviar avaliação'],
  'No pudimos enviar tu testimonio. Intentá de nuevo.': ["We couldn't send your review. Please try again.", 'Não conseguimos enviar sua avaliação. Tente de novo.'],

  // Cuando la página no carga
  'No pudimos cargar esta página.': ["We couldn't load this page.", 'Não conseguimos carregar esta página.'],
  'Probar de nuevo': ['Try again', 'Tentar de novo'],

  // Lo que dice la página mientras el dueño no escribió lo suyo (ver leerConfigTurismo en tipos.ts)
  'Traslados': ['Transfers', 'Traslados'],
  'Viajá con {nombre}': ['Travel with {nombre}', 'Viaje com {nombre}'],
  'Conocé {nombre}': ['About {nombre}', 'Conheça {nombre}'],
  'Contanos a dónde vas y te pasamos el precio por WhatsApp.': ["Tell us where you're going and we'll send you the price on WhatsApp.", 'Conte aonde você vai e enviamos o preço pelo WhatsApp.'],
  'Pedí el precio de tu traslado': ['Get the price of your transfer', 'Peça o preço do seu traslado'],
  'Hacemos traslados. Contanos a dónde vas, qué día y cuántos son, y te respondemos por WhatsApp.': ["We do private transfers. Tell us where you're going, what day and how many of you, and we'll reply on WhatsApp.", 'Fazemos traslados. Conte aonde você vai, em que dia e quantas pessoas são, e respondemos pelo WhatsApp.'],
  'Nuestro equipo de choferes': ['Our drivers', 'Nossa equipe de motoristas'],
  'Conocé a quienes manejan.': ['Meet the people who drive.', 'Conheça quem dirige.'],
  'Hablás con nosotros': ['You talk to us', 'Você fala com a gente'],
  'Escribinos por WhatsApp o llamanos y coordinamos el viaje.': ["Message us on WhatsApp or call us and we'll arrange the trip.", 'Escreva pelo WhatsApp ou ligue e combinamos a viagem.'],
  'Decinos a dónde vas': ["Tell us where you're going", 'Diga aonde você vai'],
  'Contanos desde dónde salís, qué día y a qué hora.': ['Tell us where you leave from, what day and what time.', 'Conte de onde você sai, em que dia e a que horas.'],
  'Cuántos viajan': ['How many of you', 'Quantos viajam'],
  'Avisanos cuántos son y cuántas valijas llevan.': ['Let us know how many people and suitcases.', 'Avise quantas pessoas são e quantas malas levam.'],
  'El precio, antes de viajar': ['The price, before you travel', 'O preço, antes de viajar'],
  'Pedinos el precio de tu traslado y lo confirmamos por mensaje.': ["Ask for the price of your transfer and we'll confirm it by message.", 'Peça o preço do seu traslado e confirmamos por mensagem.'],

  // Los mensajes que el pasajero manda por WhatsApp
  '¡Hola! Quiero consultar por el traslado/servicio: *{destino}*': ["Hi! I'd like to ask about this transfer/service: *{destino}*", 'Olá! Quero consultar sobre este traslado/serviço: *{destino}*'],
  'Opción: {opcion}': ['Option: {opcion}', 'Opção: {opcion}'],
  '(vi el precio estimado desde {precio})': ['(I saw the estimated price from {precio})', '(vi o preço estimado a partir de {precio})'],
  '¿Me pasás disponibilidad y detalles?': ['Could you send me availability and details?', 'Pode me passar a disponibilidade e os detalhes?'],
  '¡Hola {nombre}! Quiero consultar por un traslado / servicio.': ["Hi {nombre}! I'd like to ask about a transfer.", 'Olá, {nombre}! Quero consultar sobre um traslado.'],
  '¡Hola! Quiero consultar por un traslado en *{vehiculo}*.': ["Hi! I'd like to ask about a transfer in *{vehiculo}*.", 'Olá! Quero consultar sobre um traslado em *{vehiculo}*.'],
  'uno de sus vehículos': ['one of your vehicles', 'um dos seus veículos'],
  '¡Hola! Quiero cotizar un traslado:': ["Hi! I'd like a price for a transfer:", 'Olá! Quero o preço de um traslado:'],
  '• Origen / Hotel: {x}': ['• From / Hotel: {x}', '• Origem / Hotel: {x}'],
  '• Destino: {x}': ['• To: {x}', '• Destino: {x}'],
  '• Fecha estimada: {x}': ['• Date (day/month/year): {x}', '• Data estimada: {x}'],
  '• Hora: {x}': ['• Time: {x}', '• Hora: {x}'],
  '• Viaje: ida y vuelta': ['• Trip: round trip', '• Viagem: ida e volta'],
  '• Viaje: solo ida': ['• Trip: one way', '• Viagem: somente ida'],
  '• Pasajeros: {x}': ['• Passengers: {x}', '• Passageiros: {x}'],
  '• Valijas: {x}': ['• Suitcases: {x}', '• Malas: {x}'],
  '• Detalle: {x}': ['• Details: {x}', '• Detalhes: {x}'],
  '¡Hola! Quiero consultar disponibilidad para un traslado con *{chofer}*.': ["Hi! I'd like to check availability for a transfer with *{chofer}*.", 'Olá! Quero consultar a disponibilidade para um traslado com *{chofer}*.'],

  // Lo que lee Google
  'Traslados en {ciudad}': ['Transfers in {ciudad}', 'Traslados em {ciudad}'],
  'Pedí el precio por teléfono o WhatsApp.': ['Ask for the price by phone or WhatsApp.', 'Peça o preço por telefone ou WhatsApp.'],
  '{titulo} con {nombre}': ['{titulo} with {nombre}', '{titulo} com {nombre}'],
} as const satisfies Record<string, readonly [string, string]>

export type Frase = keyof typeof FRASES

export interface Traductor {
  idioma: Idioma
  /** Una frase fija de la página. */
  t: (frase: Frase, valores?: Record<string, string | number>) => string
  /** Algo que escribió el dueño. Sin traducción, queda como está. */
  d: (texto: string) => string
}

const completar = (frase: string, valores?: Record<string, string | number>) =>
  valores ? frase.replace(/\{(\w+)\}/g, (hueco, clave: string) => String(valores[clave] ?? hueco)) : frase

export function crearTraductor(idioma: Idioma, textos: TextosDelDueno = {}): Traductor {
  if (idioma === 'es') return { idioma, t: completar, d: (texto) => texto }
  const cual = idioma === 'en' ? 0 : 1
  const fija = (texto: string): string | undefined => (Object.hasOwn(FRASES, texto) ? FRASES[texto as Frase][cual] : undefined)
  return {
    idioma,
    t: (frase, valores) => completar(fija(frase) ?? frase, valores),
    // «Guardar cambios» de Mi Página graba también los textos de fábrica: esos ya están en el diccionario.
    d: (texto) => { const x = texto.trim(); return fija(x) ?? (Object.hasOwn(textos, x) ? textos[x] : texto) },
  }
}

export const EN_ESPANOL: Traductor = crearTraductor('es')

/** La portada en español está en la raíz; las otras, en /en y /pt. */
export const prefijoDeIdioma = (idioma: Idioma): string => (idioma === 'es' ? '' : `/${idioma}`)

/** De todos los textos del negocio, los que esta página dibuja: los demás harían pesada la página sin servir para nada. */
export function textosUsados(textos: TextosDelDueno, datos: unknown): TextosDelDueno {
  const usados: TextosDelDueno = {}
  const mirar = (x: unknown): void => {
    if (typeof x === 'string') { const k = x.trim(); if (Object.hasOwn(textos, k)) usados[k] = textos[k] }
    else if (x && typeof x === 'object') Object.values(x).forEach(mirar)
  }
  mirar(datos)
  return usados
}
