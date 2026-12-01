import type { MarketingLead } from '@/lib/platform/api'

export type TipoGuionTienda =
  | 'VAR_A'
  | 'VAR_B'
  | 'VAR_C_IGUAZU'
  | 'SOLO_IG'
  | 'SEG_D3_IG'
  | 'SEG_D3_WPP'
  | 'SEG_D7_CIERRE'
  | 'RESP_MENSAJE'
  | 'RESP_PRECIO'
  | 'RESP_TIEMPO'
  | 'RESP_EJEMPLO'

export type CategoriaGuion = 'PRIMER_TOQUE' | 'SEGUIMIENTO' | 'RESPUESTA'

export type SubrubroTienda = 'INDUMENTARIA' | 'CALZADO' | 'OTRO'

/** La tienda real de un cliente que se le muestra a un lead. Sale del directorio público (orbita.site/tiendas). */
export type TiendaEjemplo = { nombre: string; descripcion: string | null; url: string }

const WEB_ORBITA = 'https://www.orbita.site'
export const TIENDAS_ORBITA = `${WEB_ORBITA}/tiendas`
const INSTAGRAM_ORBITA = { mencion: '@orbita.site', enlace: 'https://www.instagram.com/orbita.site' }

export type GuionMeta = {
  tipo: TipoGuionTienda
  etiqueta: string
  etiquetaCorta: string
  descripcion: string
  categoria: CategoriaGuion
  canalSugerido: 'WPP' | 'IG'
}

export type GuionGenerado = {
  tipo: TipoGuionTienda
  etiqueta: string
  descripcion: string
  categoria: CategoriaGuion
  canalSugerido: 'WPP' | 'IG'
  bloques: string[]
}

export const CATALOGO_GUIONES_TIENDA: GuionMeta[] = [
  {
    tipo: 'VAR_A',
    etiqueta: 'Variante A · Conversacional',
    etiquetaCorta: 'Var A',
    descripcion: 'Abre charla con una pregunta simple y cuenta qué es Órbita al final.',
    categoria: 'PRIMER_TOQUE',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'VAR_B',
    etiqueta: 'Variante B · Directa',
    etiquetaCorta: 'Var B',
    descripcion: 'Presenta Órbita directo y ofrece mostrar cómo se ve.',
    categoria: 'PRIMER_TOQUE',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'VAR_C_IGUAZU',
    etiqueta: 'Variante C · Puerto Iguazú',
    etiquetaCorta: 'Var C',
    descripcion: 'Enfoque local de Iguazú con opción de charla o pasada.',
    categoria: 'PRIMER_TOQUE',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'SOLO_IG',
    etiqueta: 'Solo Instagram · DM',
    etiquetaCorta: 'Solo IG',
    descripcion: 'Para tiendas sin WhatsApp: primer toque corto por DM.',
    categoria: 'PRIMER_TOQUE',
    canalSugerido: 'IG',
  },
  {
    tipo: 'SEG_D3_IG',
    etiqueta: 'Día 3 · DM Instagram',
    etiquetaCorta: 'Seg IG',
    descripcion: 'Puente por DM cuando no respondieron el WhatsApp del Día 0.',
    categoria: 'SEGUIMIENTO',
    canalSugerido: 'IG',
  },
  {
    tipo: 'SEG_D3_WPP',
    etiqueta: 'Día 3 · WhatsApp (sin IG)',
    etiquetaCorta: 'Seg WPP',
    descripcion: 'Segundo toque liviano por WhatsApp para leads sin Instagram.',
    categoria: 'SEGUIMIENTO',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'SEG_D7_CIERRE',
    etiqueta: 'Día 7 · Cierre sin presión',
    etiquetaCorta: 'Cierre',
    descripcion: 'Último mensaje amable para cerrar el seguimiento.',
    categoria: 'SEGUIMIENTO',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'RESP_MENSAJE',
    etiqueta: 'Respondió "todo por mensaje"',
    etiquetaCorta: 'Resp mensaje',
    descripcion: 'Conecta el dolor de responder uno por uno con Órbita.',
    categoria: 'RESPUESTA',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'RESP_PRECIO',
    etiqueta: 'Preguntó "¿cuánto sale?"',
    etiquetaCorta: 'Resp precio',
    descripcion: 'Aclara abono sin comisión y ofrece mostrar qué incluye.',
    categoria: 'RESPUESTA',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'RESP_TIEMPO',
    etiqueta: 'Dijo "no tengo tiempo"',
    etiquetaCorta: 'Resp tiempo',
    descripcion: 'Explica carga desde Excel o celular y acompañamiento inicial.',
    categoria: 'RESPUESTA',
    canalSugerido: 'WPP',
  },
  {
    tipo: 'RESP_EJEMPLO',
    etiqueta: 'Tiene dudas o quiere ver un ejemplo',
    etiquetaCorta: 'Resp ejemplo',
    descripcion: 'Muestra la tienda real de un cliente para que se imagine la suya.',
    categoria: 'RESPUESTA',
    canalSugerido: 'WPP',
  },
]

const META_POR_TIPO: Record<TipoGuionTienda, GuionMeta> = Object.fromEntries(
  CATALOGO_GUIONES_TIENDA.map((g) => [g.tipo, g]),
) as Record<TipoGuionTienda, GuionMeta>

function normalizarTexto(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Devuelve true cuando la localidad corresponde a Puerto Iguazú. */
export function esIguazuLead(localidad: string): boolean {
  return normalizarTexto(localidad) === 'puerto iguazu'
}

/** Clasifica un lead de tienda en CALZADO, INDUMENTARIA u OTRO según subrubro y nombre. */
export function detectarSubrubroTienda(subrubro: string, negocio = ''): SubrubroTienda {
  const texto = normalizarTexto(`${subrubro} ${negocio}`)
  if (/zapater|calzad|zapatill|shoe|bota|sandali/.test(texto)) return 'CALZADO'
  if (/ropa|indumentar|boutique|moda|showroom|lencer|talle|infantil|deportiv|outfit|prenda|bebe|kids/.test(texto)) {
    return 'INDUMENTARIA'
  }
  return 'OTRO'
}

/** Elige el guion inicial recomendado según el estado y canales del lead. */
export function guionRecomendadoParaLead(lead: MarketingLead): TipoGuionTienda {
  if (lead.contactado) {
    if (lead.estado === 'RESPONDIO') return 'RESP_MENSAJE'
    return lead.instagram ? 'SEG_D3_IG' : 'SEG_D3_WPP'
  }
  if (!lead.whatsappUrl && lead.instagram) return 'SOLO_IG'
  if (esIguazuLead(lead.localidad)) return 'VAR_C_IGUAZU'
  return 'VAR_A'
}

/**
 * La tienda del directorio más parecida al rubro del lead, o null si ninguna lo dice en su nombre o descripción
 * (muchas no cargaron descripción). Calzado cae en indumentaria, que es lo más cercano.
 */
export function tiendaRecomendadaParaLead(lead: MarketingLead, tiendas: TiendaEjemplo[]): TiendaEjemplo | null {
  const subrubro = detectarSubrubroTienda(lead.subrubro, lead.negocio)
  if (subrubro === 'OTRO') return null
  const delRubro = (buscado: SubrubroTienda) =>
    tiendas.find((t) => detectarSubrubroTienda(t.descripcion ?? '', t.nombre) === buscado)
  return delRubro(subrubro) ?? delRubro('INDUMENTARIA') ?? null
}

type Cierre = {
  /** Qué se puede hacer con Órbita, para despertar curiosidad. */
  gancho: string
  /** Cómo le habla el guion al negocio: "les" (andan, tienen) o "te" (querés, tenés). */
  trato: 'les' | 'te'
  /** Ofrece mostrar la tienda de un cliente. No hace falta en los guiones que ya lo hacen en el cuerpo. */
  ofreceEjemplo: boolean
}

// Tres versiones del gancho: con presentación (el guion todavía no dijo quién escribe), completo, y corto para los
// guiones que ya hablaron del link de tienda.
const GANCHO_CON_PRESENTACION =
  'Soy Mateo, de Órbita. Es una plataforma que les permite tener su link público para compartir con sus clientes y crear descuentos, cupones, promos, juegos y más'
const GANCHO_COMPLETO =
  'Con Órbita tenés tu link público para compartir con tus clientes y podés crear descuentos, cupones, promos, juegos y más'
const GANCHO_CORTO = 'Además del link, podés crear descuentos, cupones, promos, juegos y más'

const CIERRE_POR_TIPO: Record<TipoGuionTienda, Cierre> = {
  VAR_A: { gancho: GANCHO_CON_PRESENTACION, trato: 'les', ofreceEjemplo: true },
  VAR_B: { gancho: GANCHO_CORTO, trato: 'te', ofreceEjemplo: true },
  // Esta variante dice el precio del plan Base, y los juegos son del paquete Avanzado: sin la aclaración parecería
  // que entran en ese precio.
  VAR_C_IGUAZU: {
    gancho: 'Además del link, podés crear descuentos, cupones y promos, y con el paquete Avanzado también juegos con premio y más',
    trato: 'te',
    ofreceEjemplo: true,
  },
  SOLO_IG: { gancho: GANCHO_CON_PRESENTACION, trato: 'les', ofreceEjemplo: true },
  SEG_D3_IG: { gancho: GANCHO_CON_PRESENTACION, trato: 'les', ofreceEjemplo: true },
  SEG_D3_WPP: { gancho: GANCHO_CORTO, trato: 'te', ofreceEjemplo: false },
  SEG_D7_CIERRE: {
    gancho: 'Con Órbita pueden tener su link público para compartir con sus clientes y crear descuentos, cupones, promos, juegos y más',
    trato: 'les',
    ofreceEjemplo: true,
  },
  RESP_MENSAJE: { gancho: GANCHO_CORTO, trato: 'te', ofreceEjemplo: false },
  RESP_PRECIO: { gancho: GANCHO_COMPLETO, trato: 'te', ofreceEjemplo: true },
  RESP_TIEMPO: { gancho: GANCHO_COMPLETO, trato: 'te', ofreceEjemplo: false },
  RESP_EJEMPLO: { gancho: GANCHO_COMPLETO, trato: 'te', ofreceEjemplo: false },
}

/** El último bloque de todos los guiones: el gancho, el Instagram y la web de Órbita y la oferta de ver un cliente. */
function bloqueDeCierre(lead: MarketingLead, tipo: TipoGuionTienda): string {
  const { gancho, trato, ofreceEjemplo } = CIERRE_POR_TIPO[tipo]
  const plural = trato === 'les'
  // En los mensajes directos de Instagram la mención abre el perfil; en WhatsApp hace falta el enlace entero.
  const porInstagram = META_POR_TIPO[tipo].canalSugerido === 'IG' || !lead.whatsappUrl
  const instagram = porInstagram ? INSTAGRAM_ORBITA.mencion : INSTAGRAM_ORBITA.enlace

  const lineas = [
    gancho,
    '',
    `${plural ? 'Les dejo nuestro Instagram por si quieren seguirnos' : 'Te dejo nuestro Instagram por si querés seguirnos'}: ${instagram}`,
    `${plural ? 'Y si quieren ver más, nuestra web' : 'Y si querés ver más, nuestra web'}: ${WEB_ORBITA}`,
  ]
  if (ofreceEjemplo) {
    lineas.push(
      '',
      plural
        ? 'Si les queda alguna duda, les muestro la tienda de un cliente nuestro para que se imaginen la suya'
        : 'Si te queda alguna duda, te muestro la tienda de un cliente nuestro para que te imagines la tuya',
    )
  }
  return lineas.join('\n')
}

function bloquesPorTipo(lead: MarketingLead, tipo: TipoGuionTienda, ejemplo: TiendaEjemplo | null): string[] {
  const subrubro = detectarSubrubroTienda(lead.subrubro, lead.negocio)

  switch (tipo) {
    case 'VAR_A': {
      const bloque2 = lead.instagram
        ? `Estaba viendo el Instagram de ${lead.negocio}, muy lindo lo que suben`
        : `Estaba viendo ${lead.negocio} en ${lead.localidad}`
      const bloque3 =
        subrubro === 'CALZADO'
          ? 'Una consulta rápida: hoy los pedidos y consultas de numeración/precios los manejan todo por mensaje o ya tienen un link con el catálogo?'
          : subrubro === 'INDUMENTARIA'
            ? 'Una consulta rápida: hoy los pedidos y consultas de talles/precios los manejan todo por mensaje o ya tienen un link con el catálogo?'
            : 'Te consulto rápido: hoy tienen un catálogo online donde la gente vea precios y stock, o pasan todo por mensaje?'
      return ['Hola! Cómo andan?', bloque2, bloque3]
    }
    case 'VAR_B':
      return [
        'Hola! Cómo va? Soy Mateo, de acá de Misiones',
        `Estaba viendo ${lead.negocio} y noté que todavía venden por redes, sin tienda web`,
        'Con un equipo de acá creamos Órbita, una plataforma bien simple para que subas tus productos y tengas tu link de tienda listo para tus redes en minutos, con stock real y tus propios medios de pago. Si querés te muestro cómo se ve, te interesa?',
      ]
    case 'VAR_C_IGUAZU': {
      const bloque2 = lead.instagram
        ? `Vi el Instagram de ${lead.negocio} y que todavía venden sin tienda web`
        : `Vi el local de ${lead.negocio} acá en Iguazú y que todavía no tienen tienda web`
      const detalle =
        subrubro === 'CALZADO'
          ? 'con precios, numeración y stock al día'
          : subrubro === 'INDUMENTARIA'
            ? 'con precios, talles y stock al día'
            : 'con precios y stock al día'
      return [
        'Hola! Cómo andan? Soy Mateo',
        bloque2,
        `Creamos Órbita, una plataforma bien simple donde subís tus productos y ya tenés tu link de tienda listo para dejar en redes (${detalle}). Si te sirve te muestro un ejemplo rápido por acá o podemos coordinar, básicamente podés tener una página web súper rápido pagando 10k mensuales y ofreciéndote muchas herramientas que pueden ayudar a crecer el negocio o el público.`,
      ]
    }
    case 'SOLO_IG':
      return [
        `Hola! Cómo andan? Qué lindo el perfil de ${lead.negocio}`,
        'Consulta rápida: ¿tienen link con catálogo y stock o toman los pedidos directo por acá / WhatsApp?',
      ]
    case 'SEG_D3_IG':
      return [
        'Hola! Cómo andan?',
        `Les dejé un mensajito por WhatsApp hace unos días por ${lead.negocio}, les escribo por acá por si se perdió entre chats`,
        'Era solo para consultar si manejan catálogo online o venden todo por mensaje',
      ]
    case 'SEG_D3_WPP':
      return [
        'Hola! Cómo va? Te retomo esto por si quedó abajo',
        `Si te sirve ver cómo funciona Órbita para tener el link de tienda de ${lead.negocio} avisame y te paso la tienda de un cliente nuestro`,
      ]
    case 'SEG_D7_CIERRE':
      return [
        'Hola! Último mensajito y no molesto más',
        `Si ahora están a mil cero drama, queda mi contacto por si más adelante quieren probar Órbita para tener la tienda online de ${lead.negocio}. ¡Éxitos con las ventas!`,
      ]
    case 'RESP_MENSAJE':
      return [
        'Me imaginaba, a casi todos los locales les pasa y te come el día contestando precios y stock',
        'Te preguntaba porque con un equipo de acá de Misiones creamos Órbita: es una plataforma bien simple donde subís tus productos y ya tenés tu link público listo para la bio o WhatsApp, con stock real y tus propios medios de pago',
        'Si querés te paso la tienda de un cliente nuestro (o un videito de 30 seg) para que veas cómo queda, te va?',
      ]
    case 'RESP_PRECIO':
      return [
        'Es un abono mensual pensado para comercios chicos, sin cobrarte comisión por venta',
        'Antes de tirarte un número al aire, ¿querés que te muestre en 1 minuto qué incluye y ahí te paso el valor exacto?',
      ]
    case 'RESP_TIEMPO':
      return [
        'Re entendible, es lo primero que nos dicen todos',
        'Se puede subir desde un Excel o ir cargando de a poco desde el celu, y al arrancar te damos una mano para dejarla lista',
        '¿Te muestro la tienda de un cliente nuestro y la evaluás tranqui?',
      ]
    case 'RESP_EJEMPLO':
      return ejemplo
        ? [
            `Dale! Te paso la tienda de un cliente nuestro para que te imagines cómo podría quedar la de ${lead.negocio}`,
            `${ejemplo.nombre}: ${ejemplo.url}`,
            'Entrá desde el celu y recorrela como si fueras a comprar. La tuya iría con tu logo, tus colores y tus productos. Cualquier duda que te surja, decime y la vemos por acá',
          ]
        : [
            `Dale! Te paso tiendas de clientes nuestros para que te imagines cómo podría quedar la de ${lead.negocio}`,
            TIENDAS_ORBITA,
            'Entrá desde el celu a la que más te guste y recorrela como si fueras a comprar. La tuya iría con tu logo, tus colores y tus productos. Cualquier duda que te surja, decime y la vemos por acá',
          ]
  }
}

/**
 * Genera los bloques personalizados del guion elegido para un lead. `ejemplo` es la tienda que muestra
 * RESP_EJEMPLO; sin ella, ese guion manda el directorio completo.
 */
export function generarBloquesTienda(
  lead: MarketingLead,
  tipo: TipoGuionTienda,
  ejemplo: TiendaEjemplo | null = null,
): GuionGenerado {
  const meta = META_POR_TIPO[tipo]
  return {
    tipo,
    etiqueta: meta.etiqueta,
    descripcion: meta.descripcion,
    categoria: meta.categoria,
    canalSugerido: meta.canalSugerido,
    bloques: [...bloquesPorTipo(lead, tipo, ejemplo), bloqueDeCierre(lead, tipo)],
  }
}

/** Agrega ?text= (o &text=) a una URL de WhatsApp con el mensaje codificado. */
export function whatsappConTexto(whatsappUrl: string | null, texto: string): string | null {
  if (!whatsappUrl) return null
  const sep = whatsappUrl.includes('?') ? '&' : '?'
  return `${whatsappUrl}${sep}text=${encodeURIComponent(texto)}`
}

function formatearDDMM(fecha: Date): string {
  const dd = String(fecha.getDate()).padStart(2, '0')
  const mm = String(fecha.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}`
}

function sumarDias(fecha: Date, dias: number): Date {
  const copia = new Date(fecha.getTime())
  copia.setDate(copia.getDate() + dias)
  return copia
}

/** Arma la nota de seguimiento con fecha DD/MM para poder filtrarla desde el buscador. */
export function armarNotaSeguimiento(lead: MarketingLead, tipo: TipoGuionTienda, ahora = new Date()): string {
  const meta = META_POR_TIPO[tipo]
  let nuevaLinea: string

  if (meta.categoria === 'PRIMER_TOQUE') {
    const fechaSeg = formatearDDMM(sumarDias(ahora, 3))
    const canalSig = tipo === 'SOLO_IG' || lead.instagram ? 'IG' : 'WPP'
    nuevaLinea = `${fechaSeg} ${canalSig} · ${meta.etiquetaCorta}`
  } else if (tipo === 'SEG_D3_IG' || tipo === 'SEG_D3_WPP') {
    const fechaCierre = formatearDDMM(sumarDias(ahora, 4))
    nuevaLinea = `${fechaCierre} cierre`
  } else if (tipo === 'SEG_D7_CIERRE') {
    nuevaLinea = `Sin respuesta · cerrado ${formatearDDMM(ahora)}`
  } else {
    nuevaLinea = `Respondió ${formatearDDMM(ahora)}`
  }

  const previa = lead.notas?.trim()
  if (!previa || previa === nuevaLinea) return nuevaLinea
  return `${nuevaLinea}\n${previa}`
}

/** Selecciona hasta `limite` leads visibles sin contactar que tengan WhatsApp o Instagram. */
export function seleccionarTandaDelDia(visibles: MarketingLead[], limite = 10): MarketingLead[] {
  return visibles
    .filter((l) => !l.contactado && l.estado !== 'DESCARTADO' && l.estado !== 'NO_CONTACTAR' && Boolean(l.whatsappUrl || l.instagram))
    .slice(0, limite)
}
