import { aCentavos, aPesos } from './plata';

// Cuánto tendría que haber en el cajón. Se calcula cada vez y no se guarda: una venta hecha sin internet puede llegar
// después de que la caja se cerró, y el resultado tiene que ser el mismo que si hubiera llegado a tiempo.

export interface MovimientosDeCaja {
  montoInicial: number;
  /** Los pagos de todas las ventas de la caja, también las anuladas: esa plata entró, y si se devolvió está en `devoluciones`. */
  pagos: { metodo: string; monto: number }[];
  /** Lo que la gente pagó de su fiado. */
  cobrosFiado: { metodo: string; monto: number }[];
  /** Las señas de encargos que se tomaron con esta caja. */
  senas?: { metodo: string; monto: number }[];
  /** Los pagos de las ventas que se anularon con esta caja abierta (aunque la venta fuera de otra). */
  devoluciones: { metodo: string; monto: number }[];
  ingresos: number[];
  retiros: number[];
}

export interface ResumenCaja {
  porMedio: { metodo: string; monto: number }[];
  efectivoVentas: number;
  efectivoFiado: number;
  efectivoSenas: number;
  devueltoEfectivo: number;
  ingresos: number;
  retiros: number;
  /** El efectivo que tendría que haber en el cajón. */
  esperado: number;
}

const total = (montos: number[]) => montos.reduce((t, m) => t + aCentavos(m), 0);
const enEfectivo = (pagos: { metodo: string; monto: number }[]) => total(pagos.filter((p) => p.metodo === 'CASH').map((p) => p.monto));

export function resumirCaja(m: MovimientosDeCaja): ResumenCaja {
  // Por medio de pago: lo que quedó después de las devoluciones, que es lo que se compara con el posnet y el banco.
  const medios = new Map<string, number>();
  const anotar = (pagos: { metodo: string; monto: number }[], signo: 1 | -1) => {
    for (const p of pagos) medios.set(p.metodo, (medios.get(p.metodo) ?? 0) + signo * aCentavos(p.monto));
  };
  anotar(m.pagos, 1);
  anotar(m.cobrosFiado, 1);
  anotar(m.senas ?? [], 1);
  anotar(m.devoluciones, -1);

  const efectivoVentas = enEfectivo(m.pagos);
  const efectivoFiado = enEfectivo(m.cobrosFiado);
  const efectivoSenas = enEfectivo(m.senas ?? []);
  const devuelto = enEfectivo(m.devoluciones);
  const ingresos = total(m.ingresos);
  const retiros = total(m.retiros);
  return {
    porMedio: [...medios].filter(([, c]) => c !== 0).map(([metodo, c]) => ({ metodo, monto: aPesos(c) })).sort((a, b) => b.monto - a.monto),
    efectivoVentas: aPesos(efectivoVentas),
    efectivoFiado: aPesos(efectivoFiado),
    efectivoSenas: aPesos(efectivoSenas),
    devueltoEfectivo: aPesos(devuelto),
    ingresos: aPesos(ingresos),
    retiros: aPesos(retiros),
    esperado: aPesos(aCentavos(m.montoInicial) + efectivoVentas + efectivoFiado + efectivoSenas - devuelto + ingresos - retiros),
  };
}
