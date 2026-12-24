/** Las iniciales de un negocio o una persona (hasta dos), para su recuadro en el panel. */
export const siglas = (nombre: string) => nombre.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()
