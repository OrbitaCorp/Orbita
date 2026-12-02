// Cuánto se paga con cada plan de Configuración → Suscripción y qué se le
// cobra a quien aprieta "Activar …". Es el espejo de activatePlan() en
// apps/api/src/subscriptions/subscriptions.service.ts:
//
// - Mercado Pago cobra el monto ENTERO del período (auto_recurring con
//   frequency 6 o 12 meses): un semestral es $ 88.000 cada 6 meses, no
//   $ 14.667 por mes. El "/mes" es solo para comparar, y se redondea; el total
//   no, porque es lo que se debita.
// - Un código de descuento rebaja solo el PRIMER cobro: el monto que vale es
//   `amountFinal` del preview (resolverDescuento, que redondea a centavos), y
//   desde el segundo vuelve a `amountBase`, el precio de lista.
// - El precio congelado de una campaña (los primeros comercios) vale solo para
//   el plan MENSUAL (congelamientoPendiente): con semestral o anual se cobra el
//   precio de lista y los cobros congelados quedan guardados para si vuelve al
//   mensual. No se combina con un código.

export type PrecioPlan = { monto: number; meses: number }
export type DescuentoAplicado = { code: string; percentOff: number; amountBase: number; amountFinal: number }
export type Congelado = { monto: number; cobros: number }

// Pesos argentinos: sin decimales si el monto es redondo y con los dos
// centavos si no. Un descuento puede dejar $ 124.800,50, y mostrar $ 124.801
// sería mostrar un monto que no es el que cobra Mercado Pago.
export function fmtMonto(n: number): string {
    const redondo = Math.abs(n - Math.round(n)) < 0.005
    return new Intl.NumberFormat('es-AR', {
        style: 'currency', currency: 'ARS',
        minimumFractionDigits: redondo ? 0 : 2,
        maximumFractionDigits: redondo ? 0 : 2,
    }).format(redondo ? Math.round(n) : n)
}

// Lo que acompaña a un monto del período: "$ 156.000 por año".
export function cadaCuanto(meses: number): string {
    if (meses === 1) return 'por mes'
    if (meses === 12) return 'por año'
    return `cada ${meses} meses`
}

// Para "se renueva cada año".
export function renovacion(meses: number): string {
    if (meses === 1) return 'cada mes'
    if (meses === 12) return 'cada año'
    return `cada ${meses} meses`
}

export function precioPorMes(p: PrecioPlan): number {
    return Math.round(p.monto / p.meses)
}

// El precio congelado se aplica solo al plan mensual y solo si de verdad
// rebaja la lista (si no, el backend cobra la lista).
export function congeladoQueAplica(p: PrecioPlan, montoCongelado: number | null | undefined): number | null {
    if (p.meses !== 1 || montoCongelado == null) return null
    return montoCongelado < p.monto ? montoCongelado : null
}

// Lo que se ve en cada fila del selector: el precio por mes para comparar y,
// debajo, cuánto se paga de verdad cada vez que se cobra. `tachado` es el
// precio de lista cuando el congelado lo rebaja, para que se vea el descuento
// justo donde se compara contra el semestral y el anual.
export function textosOpcion(p: PrecioPlan, montoCongelado?: number | null): { porMes: string; tachado?: string; detalle: string } {
    const congelado = congeladoQueAplica(p, montoCongelado)
    if (congelado !== null) return { porMes: `${fmtMonto(congelado)}/mes`, tachado: fmtMonto(p.monto), detalle: 'Precio congelado' }
    if (p.meses === 1) return { porMes: `${fmtMonto(p.monto)}/mes`, detalle: 'Sin compromiso' }
    return { porMes: `${fmtMonto(precioPorMes(p))}/mes`, detalle: `${fmtMonto(p.monto)} ${cadaCuanto(p.meses)}` }
}

export type ResumenCobro = {
    /** Lo que se cobra al autorizar en Mercado Pago. */
    primerCobro: number
    /** El precio de lista del período, el de los cobros siguientes. */
    lista: number
    meses: number
    motivo: 'lista' | 'codigo' | 'congelado'
    /** Debajo del monto: de dónde sale y qué pasa después. */
    detalle: string
}

export function resumenCobro({ precio, descuento, congelado }: {
    precio: PrecioPlan
    descuento?: DescuentoAplicado | null
    congelado?: Congelado | null
}): ResumenCobro {
    const montoCongelado = congelado && congelado.cobros > 0 ? congeladoQueAplica(precio, congelado.monto) : null
    if (congelado && montoCongelado !== null) {
        const cuando = congelado.cobros === 1 ? 'en este cobro' : `en tus próximos ${congelado.cobros} cobros`
        return {
            primerCobro: montoCongelado, lista: precio.monto, meses: precio.meses, motivo: 'congelado',
            detalle: `Precio congelado ${cuando}. Después, ${fmtMonto(precio.monto)} ${cadaCuanto(precio.meses)}.`,
        }
    }
    // Tiene cobros congelados pero eligió semestral o anual: se los decimos,
    // porque es justo el caso en que alguien cree que el congelado sigue.
    const sinCongelado = congelado && congelado.cobros > 0 && precio.meses !== 1
        ? ' Tu precio congelado vale solo para el plan mensual.'
        : ''
    if (descuento) {
        return {
            primerCobro: descuento.amountFinal, lista: descuento.amountBase, meses: precio.meses, motivo: 'codigo',
            detalle: `Con el código ${descuento.code}, solo en el primer cobro. Desde el segundo, ${fmtMonto(descuento.amountBase)} ${cadaCuanto(precio.meses)}.${sinCongelado}`,
        }
    }
    return {
        primerCobro: precio.monto, lista: precio.monto, meses: precio.meses, motivo: 'lista',
        detalle: `Débito automático en Mercado Pago: se renueva ${renovacion(precio.meses)} por el mismo monto.${sinCongelado}`,
    }
}
