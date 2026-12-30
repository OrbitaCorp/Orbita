/** El código de una conversión de Google Ads: la cuenta (AW-…) y la etiqueta de esa conversión. */
export interface ConversionGoogle {
  conversionId: string;
  label: string;
}

/**
 * Lee lo que el dueño pegó: el fragmento entero que da Google o solo el «AW-123456789/AbCdEf». En el fragmento viene como
 * `'send_to': 'AW-123456789/AbCdEf'`. Devuelve null si no está completo.
 */
export function leerConversion(pegado: string): ConversionGoogle | null {
  const m = pegado.match(/\b(AW-\d{6,15})\s*\/\s*([\w-]{6,80})(?![\w-])/i);
  return m && { conversionId: m[1].toUpperCase(), label: m[2] };
}
