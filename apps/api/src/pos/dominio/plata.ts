// La plata del POS se suma en centavos enteros: con decimales de JavaScript, 0.1 + 0.2 no da 0.3 y una caja que tendría
// que cerrar justa aparece con un centavo de diferencia.

export const aCentavos = (monto: number): number => Math.round(monto * 100);
export const aPesos = (centavos: number): number => centavos / 100;
export const sumar = (...montos: number[]): number => aPesos(montos.reduce((t, m) => t + aCentavos(m), 0));
