// Si en la pantalla hay un formulario con cambios sin guardar. Lo cuenta
// BarraGuardar (piezas.tsx) mientras está a la vista, y lo lee el panel antes
// de cambiar de sección. Es una cuenta y no un sí o no porque dos formularios
// pueden convivir un instante al pasar de uno a otro.
let abiertos = 0

/** Anota un formulario con cambios. Devuelve cómo sacarlo (al guardar, descartar o irse). */
export function anotarSinGuardar(): () => void {
  abiertos++
  let esta = true
  return () => { if (esta) { esta = false; abiertos-- } }
}

export const hayCambiosSinGuardar = () => abiertos > 0
