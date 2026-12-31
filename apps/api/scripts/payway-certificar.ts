// Los 8 casos que Payway pide para certificar "Terminal integrada vía API", con el mismo código que usa la caja (src/pos-cobros/payway.api.ts).
// Se corren contra homologación, donde el posnet lo simula Payway: no mueve plata. El portal los marca solo, a medida que llegan.
//   pnpm exec ts-node --transpile-only scripts/payway-certificar.ts 1        → un caso, o varios: 1 2 3
//   … --monto=87000 --cuotas=1 --cuit=20-16689006-4 --terminal=38010897                → los datos que muestra el portal en ese caso
// Las claves de prueba salen de PAYWAY_PRUEBA_PUBLICA y PAYWAY_PRUEBA_SECRETA (.env, sin commitear). Nunca se imprimen.
import 'dotenv/config';
import { randomUUID } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { limpiarCuit } from '../src/common/utils/cuit';
import { payway, PaywayError, type ClavesPayway } from '../src/pos-cobros/payway.api';

process.env.PAYWAY_AMBIENTE = 'homologacion';
const args = process.argv.slice(2);
const opcion = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const casos = args.filter((a) => /^\d$/.test(a)).map(Number);
const terminal = opcion('terminal') ?? '38010897';
const { PAYWAY_PRUEBA_PUBLICA: publica = '', PAYWAY_PRUEBA_SECRETA: secreta = '' } = process.env;
const claves: ClavesPayway = { cuit: limpiarCuit(opcion('cuit') ?? '20-16689006-4'), publica, secreta };
const cuotas = Number(opcion('cuotas') ?? 1);
const centavos = Math.round(Number(opcion('monto') ?? '87000') * 100);

// Las devoluciones necesitan el pago de un caso anterior: se acuerda entre una corrida y la otra.
const ARCHIVO = join(tmpdir(), 'payway-certificar.json');
const pagos: Record<string, string> = existsSync(ARCHIVO) ? JSON.parse(readFileSync(ARCHIVO, 'utf8')) : {};
const guardar = (caso: number, pago: string) => { pagos[caso] = pago; writeFileSync(ARCHIVO, JSON.stringify(pagos)); };

const espera = (ms: number) => new Promise((listo) => { setTimeout(listo, ms); });
/** Pregunta cada 5 segundos, como pide Payway, hasta que termine. */
async function seguir(ver: () => Promise<string>, finales: string[]) {
  let antes = '';
  for (let i = 0; i < 24; i++) {
    const estado = await ver();
    if (estado !== antes) console.log(`   ${estado}`);
    antes = estado;
    if (finales.includes(estado)) return estado;
    await espera(5_000);
  }
  return `${antes} (sin terminar después de 2 minutos)`;
}
async function pagar(caso: number, qr: boolean) {
  const p = await payway.crear(claves, { id: randomUUID(), terminal, centavos, texto: 'Orbita prueba', cuotas, qr });
  guardar(caso, p.payment_id);
  console.log(`   pago ${p.payment_id}: ${p.payment_status}`);
  return p.payment_id;
}
const hastaElFinal = (pago: string) => seguir(async () => (await payway.ver(claves, pago)).payment_status, ['CONFIRMED', 'DECLINED', 'UNDONE', 'ERROR']);
async function anular(caso: number) {
  const pago = pagos[caso];
  if (!pago) throw new Error(`Primero hay que correr el caso ${caso}.`);
  // Solo se devuelve un pago aprobado, y el simulador de Payway lo va cambiando con cada consulta.
  await hastaElFinal(pago);
  await payway.anular(claves, { pago, id: randomUUID(), terminal, texto: 'Devolver prueba' });
  await seguir(async () => (await payway.verAnulacion(claves, pago))?.reversal_status ?? 'todavía no figura', ['REVERSED', 'REVERSAL_DECLINED', 'REVERSAL_ERROR', 'REVERSAL_UNDONE']);
}

const CASOS: Record<number, [string, () => Promise<unknown>]> = {
  1: ['Pago con tarjeta', () => pagar(1, false)],
  2: ['Cancelar un pago que nadie tomó', async () => {
    const pago = opcion('pago') ?? pagos[1] ?? (await pagar(2, false));
    await payway.cancelar(claves, pago);
    await hastaElFinal(pago);
  }],
  3: ['Pago con tarjeta hasta que se cobra', async () => hastaElFinal(await pagar(3, false))],
  4: ['Anular el pago del caso 3', () => anular(3)],
  5: ['Pago con QR hasta que se cobra', async () => hastaElFinal(await pagar(5, true))],
  6: ['Otro pago con QR hasta que se cobra', async () => hastaElFinal(await pagar(6, true))],
  7: ['Cierre de lote', async () => {
    const c = await payway.cerrarLote(claves, terminal);
    console.log(`   cierre ${c.settlement_id}: ${c.settlement_status}`);
    await seguir(async () => (await payway.verLote(claves, c.settlement_id)).settlement_status, ['CONFIRMED', 'DECLINED', 'ERROR']);
  }],
  8: ['Devolver el pago del caso 5, con el lote cerrado', () => anular(5)],
};

async function correr() {
  if (!publica || !secreta) throw new Error('Faltan PAYWAY_PRUEBA_PUBLICA y PAYWAY_PRUEBA_SECRETA en el .env.');
  await payway.probar(claves);
  console.log('Payway aceptó las claves de prueba.');
  for (const n of casos) {
    if (!CASOS[n]) throw new Error(`No hay caso ${n}: van del 1 al 8.`);
    console.log(`${n}. ${CASOS[n][0]}`);
    await CASOS[n][1]();
  }
}
correr().catch((e: unknown) => {
  console.error(e instanceof PaywayError ? `Payway dijo que no: ${e.status} ${e.codigo} ${e.message}` : e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
