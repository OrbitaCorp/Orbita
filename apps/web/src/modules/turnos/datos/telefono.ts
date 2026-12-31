// El celular que escribe quien reserva, en el sitio y en el panel. Se acepta como lo escriba (con el 0, el 15, el
// +54 9, espacios o guiones) y se manda siempre igual. La misma cuenta la hace la API para reconocer a la persona:
// apps/api/src/reservas/dominio/telefono.ts. Si cambia una, cambia la otra.

/** Diez dígitos de Argentina, o todos los de un número de otro país (escrito con + adelante). '' si no hay nada. */
export function digitosDelCelular(telefono: string): string {
  const crudo = telefono.trim()
  let n = crudo.replace(/\D/g, '')
  const internacional = /^(\+|00)/.test(crudo)
  if (n.startsWith('00')) n = n.slice(2)
  if (internacional && !n.startsWith('54')) return n
  if (n.startsWith('54') && n.length >= 12) n = n.slice(2)
  if (n.startsWith('9') && n.length >= 11) n = n.slice(1)
  if (n.startsWith('0')) n = n.slice(1)
  if (n.length === 12) {
    const area = [2, 3, 4].find(a => n.slice(a, a + 2) === '15')
    if (area) n = n.slice(0, area) + n.slice(area + 2)
  }
  return n
}

export const esDeOtroPais = (telefono: string): boolean => /^\s*(\+|00)/.test(telefono) && !/^\s*(\+|00)\s*54/.test(telefono)

/** Qué le falta al celular, o undefined si está bien. */
export function errorDeCelular(telefono: string): string | undefined {
  const n = digitosDelCelular(telefono)
  if (!n) return 'Escribí tu celular, así el negocio puede avisarte.'
  if (esDeOtroPais(telefono)) return n.length < 8 || n.length > 15 ? 'Revisá el número: va con el código del país.' : undefined
  if (n.length < 10) return `Faltan dígitos: son 10 con el código de área (llevás ${n.length}).`
  if (n.length > 10) return 'Sobran dígitos. Si es de otro país, empezá con + y el código.'
  return undefined
}

/** Como se manda a la API: siempre con la misma forma, así es la misma persona la próxima vez. */
export const celularParaMandar = (telefono: string): string => (esDeOtroPais(telefono) ? `+${digitosDelCelular(telefono)}` : digitosDelCelular(telefono))
