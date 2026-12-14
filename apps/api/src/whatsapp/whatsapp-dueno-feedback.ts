// Lo que un dueño le cuenta a Orbi por WhatsApp sobre ÓRBITA (no sobre su tienda): un error que encontró o una idea para
// mejorar. Pedido de Mateo (14/12): que Orbi lo detecte, lo anote en el superadmin (bandeja de Soporte) y avise por mail.
//
// Es una lista de frases y no el modelo: tiene que ser barato (corre con cada mensaje) y predecible. Mejor que se escape
// un reporte (el dueño lo puede repetir más claro) a que una orden común ("poné la remera sin stock") abra una consulta.

const limpio = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

const ERROR = [
  /\b(error|errores|bug|bugs)\b/,
  /\b(falla|fallas|fallo|fallando)\b/,
  /\bno (me )?(anda|funciona|carga|abre|guarda|deja (entrar|cargar|subir|pagar|guardar|publicar|cambiar))\b/,
  /\b(anda|funciona) mal\b/,
  /\bse (rompio|trabo|colgo|cayo|tilda|tildo|congelo)\b/,
  /\b(tengo|hay|encontre) (un|algun) problema\b/,
  /\bquiero (reportar|avisar de) (un|algo)\b/,
  /\breporto (un|que)\b/,
];

const SUGERENCIA = [
  /\b(sugerencia|sugerencias|sugiero|les sugiero|te sugiero)\b/,
  /\bestaria (bueno|bien|genial|piola|bárbaro|barbaro) que\b/,
  /\bpodrian (agregar|sumar|poner|hacer que|incorporar)\b/,
  /\b(una idea|tengo una idea|propuesta de mejora|feedback)\b/,
  /\bme gustaria que (orbita|el panel|la app|la plataforma|puedan|se pueda|pudiera)\b/,
];

/** ¿Este mensaje cuenta un error o una sugerencia sobre Órbita? */
export function tipoDeFeedback(texto: string | undefined): 'error' | 'sugerencia' | null {
  if (!texto) return null;
  const t = limpio(texto);
  if (t.length < 12) return null; // "error" solo, o "no anda": sin nada que anotar
  if (SUGERENCIA.some((r) => r.test(t))) return 'sugerencia';
  if (ERROR.some((r) => r.test(t))) return 'error';
  return null;
}

export const gracias = (tipo: 'error' | 'sugerencia', numero: number) =>
  tipo === 'error'
    ? `Gracias por avisarnos. Lo anoté para el equipo de Órbita (consulta #${numero}) y lo vamos a revisar. Si necesitamos más datos, te escribimos.`
    : `¡Gracias por la idea! La anoté para el equipo de Órbita (consulta #${numero}).`;
