// El mismo celular se escribe de muchas formas: "3757 55-0101", "03757 15 550101", "+54 9 3757 550101" o el número con
// que llega un WhatsApp. Para saber si dos son de la misma persona se comparan así, nunca por el texto.

/**
 * El número sin lo que cambia según quién lo escriba. Argentina: diez dígitos (código de área y número). De otro país
 * (empieza con + o 00 y no es 54): todos sus dígitos. null si es muy corto para saber de quién es.
 */
export function telefonoCanonico(telefono: string | null | undefined): string | null {
  const crudo = (telefono ?? '').trim();
  const internacional = /^(\+|00)/.test(crudo);
  let n = crudo.replace(/\D/g, '');
  if (n.startsWith('00')) n = n.slice(2);
  if (n.length < 8) return null;
  if (internacional && !n.startsWith('54')) return n;
  if (n.startsWith('54') && n.length >= 12) n = n.slice(2);
  if (n.startsWith('9') && n.length >= 11) n = n.slice(1);
  if (n.startsWith('0')) n = n.slice(1);
  // El 15 va después del código de área, que tiene de 2 a 4 dígitos.
  if (n.length === 12) {
    const area = [2, 3, 4].find((a) => n.slice(a, a + 2) === '15');
    if (area) n = n.slice(0, area) + n.slice(area + 2);
  }
  return n;
}

export function mismoTelefono(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = telefonoCanonico(a);
  return !!x && x === telefonoCanonico(b);
}

/** Los dos últimos dígitos: para traer de la base solo a los que pueden ser el mismo (nadie los separa al escribirlo). */
export const finalDelTelefono = (telefono: string): string => telefono.replace(/\D/g, '').slice(-2);
