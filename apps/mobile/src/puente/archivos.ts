// ─── Nombre y tipo de un archivo que baja de la página ──────────────────────
//
// El nombre lo propone la página (el atributo download del link). Antes de
// escribirlo en el teléfono se limpia: sin carpetas, sin caracteres raros, y
// con una extensión que el teléfono reconozca para ofrecer con qué abrirlo.
// Lógica pura, probada en __tests__/archivos.test.ts.

const EXTENSION_POR_TIPO: Record<string, string> = {
  'text/csv': 'csv',
  'text/plain': 'txt',
  'text/calendar': 'ics',
  'text/html': 'html',
  'application/json': 'json',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
}

const TIPO_POR_EXTENSION: Record<string, string> = Object.fromEntries(
  Object.entries(EXTENSION_POR_TIPO).map(([tipo, extension]) => [extension, tipo]),
)
TIPO_POR_EXTENSION.jpeg = 'image/jpeg'

const LARGO_MAXIMO = 100

/** El nombre con el que se guarda: solo el nombre (nunca una ruta), limpio y con extensión. */
export function nombreDeArchivo(propuesto: string, tipo: string): string {
  // Lo que venga después de la última barra: "../../algo" se queda en "algo".
  const sinCarpetas = propuesto.split(/[\\/]/).pop() ?? ''
  let nombre = sinCarpetas
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .trim()

  if (!nombre) nombre = 'archivo'

  const punto = nombre.lastIndexOf('.')
  const tieneExtension = punto > 0 && /^[a-z0-9]{1,8}$/i.test(nombre.slice(punto + 1))
  const extension = tieneExtension ? '' : EXTENSION_POR_TIPO[tipo.toLowerCase()] ?? ''

  const base = tieneExtension ? nombre.slice(0, punto) : nombre
  const final = tieneExtension ? nombre.slice(punto) : extension ? `.${extension}` : ''
  return `${base.slice(0, LARGO_MAXIMO - final.length)}${final}`
}

/** El tipo del archivo: el que dijo la página o, si no dijo, el de la extensión. */
export function tipoDeArchivo(nombre: string, tipo: string): string {
  if (tipo) return tipo.toLowerCase()
  const extension = nombre.slice(nombre.lastIndexOf('.') + 1).toLowerCase()
  return TIPO_POR_EXTENSION[extension] ?? 'application/octet-stream'
}
