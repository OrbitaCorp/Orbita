// ─── «Notificaciones» en la demostración ────────────────────────────────────
//
// Lo que ve la cuenta de demostración al tocar «Notificaciones» en el menú: qué
// avisos se pueden prender y apagar, y los últimos que le habrían llegado. Salen
// de las mismas consultas y los mismos negocios de ejemplo (./datos.ts), así que
// al tocar uno se abre algo que está. Los interruptores andan, en memoria: al
// recargar la página vuelven al punto de partida.

import type { AvisoRecibido, MisAvisos } from '../api'
import { CONSULTAS_DE_EJEMPLO, NEGOCIOS_DE_EJEMPLO } from './datos'
import { negocioDeEjemplo } from './negocios'

const MINUTO = 60_000
const DIA = 24 * 60 * MINUTO
/** Lo que guarda la API (VIDA_DEL_HISTORIAL_MS). */
const DIAS_DEL_HISTORIAL = 30

// Los de las secciones que ve esta cuenta, con los textos de la API (TIPOS_DE_AVISO, en avisos-del-equipo.ts).
const TIPOS = [
  { tipo: 'soporte', nombre: 'Consultas de soporte', detalle: 'Las nuevas, las respuestas de los negocios y las que quedaron sin contestar.' },
  { tipo: 'altas', nombre: 'Clientes nuevos', detalle: 'Se registró alguien y creó su negocio.' },
] as const

const DETALLE = 'detalle'
const apagados = new Set<string>()

export const misAvisosDeEjemplo = (): MisAvisos => ({
  tipos: TIPOS.map((t) => ({ ...t, recibe: !apagados.has(t.tipo) })),
  detalle: !apagados.has(DETALLE),
})

/** null si no es uno de los de arriba. */
export function elegirAvisoDeEjemplo(tipo: unknown, recibe: unknown): { tipo: string; recibe: boolean } | null {
  if (typeof tipo !== 'string' || typeof recibe !== 'boolean') return null
  if (tipo !== DETALLE && !TIPOS.some((t) => t.tipo === tipo)) return null
  if (recibe) apagados.delete(tipo)
  else apagados.add(tipo)
  return { tipo, recibe }
}

/** Del más nuevo al más viejo, como la API. */
export function avisosDeEjemplo(ahora: Date): AvisoRecibido[] {
  const consultas = CONSULTAS_DE_EJEMPLO.map((c) => ({
    id: `aviso-${c.id}`,
    evento: 'soporte_consulta',
    tipo: 'soporte',
    titulo: `Consulta nueva #${c.numero} · ${(c.negocio && negocioDeEjemplo(c.negocio)?.nombre) || c.contacto?.nombre || 'Alguien'}`,
    cuerpo: `«${c.asunto}»`,
    ir: `/superadmin?seccion=soporte&consulta=${c.numero}`,
    hace: c.mensajes[0].hace * MINUTO,
  }))
  const altas = NEGOCIOS_DE_EJEMPLO.filter((n) => !n.dePrueba).map((n) => ({
    id: `aviso-${n.id}`,
    evento: 'negocio_nuevo',
    tipo: 'altas',
    titulo: `Negocio nuevo: ${n.nombre}`,
    cuerpo: `Vino por la web. ${n.modulo.charAt(0)}${n.modulo.slice(1).toLowerCase()}, con los 25 días gratis.`,
    ir: `/superadmin/negocios/${n.id}`,
    hace: n.creadoHace * DIA,
  }))
  return [...consultas, ...altas]
    .filter((a) => a.hace < DIAS_DEL_HISTORIAL * DIA)
    .sort((a, b) => a.hace - b.hace)
    .map(({ hace, ...a }) => ({ ...a, enviadoEn: new Date(ahora.getTime() - hace).toISOString() }))
}

/** Solo para los tests: vuelve al punto de partida, como al recargar la página. */
export function _reiniciarAvisosDeEjemplo(): void {
  apagados.clear()
}
