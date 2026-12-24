// ¿El pedido que entró es distinto de los de siempre? Pedido de Mateo (24/12/2026), por uno de 40 productos que parecía de un
// bot. No se bloquea ni se dice "es spam": una compra grande puede ser de un revendedor. Se le cuentan los hechos al dueño en el
// aviso, para que le escriba al cliente antes de confirmar. Como el stock se descuenta recién al confirmar, no hay apuro.

export interface PedidoAnterior {
  status: string;
  total: number;
  createdAt: Date;
  email: string | null;
  telefono: string | null;
}

const MINIMO_PARA_COMPARAR = 5;
const VECES_MAS_GRANDE = 4;
const RAFAGA = { pedidos: 5, minutos: 10 };
const SIN_CONFIRMAR = 2;

const digitos = (t: string | null) => (t ?? '').replace(/\D/g, '').slice(-8);
const correo = (t: string | null) => (t ?? '').trim().toLowerCase();

/** "Ojo: …" para sumar al final del aviso, o '' si es un pedido normal. `anteriores`: los últimos online, sin este. */
export function avisoDePedidoInusual(p: Omit<PedidoAnterior, 'status'>, anteriores: PedidoAnterior[]): string {
  const razones: string[] = [];
  const totales = anteriores.filter((a) => a.status !== 'CANCELLED' && a.total > 0).map((a) => a.total).sort((a, b) => a - b);
  if (totales.length >= MINIMO_PARA_COMPARAR && p.total >= totales[Math.floor(totales.length / 2)] * VECES_MAS_GRANDE) {
    razones.push('es mucho más grande que tus pedidos habituales');
  }
  const seguidos = 1 + anteriores.filter((a) => Math.abs(p.createdAt.getTime() - a.createdAt.getTime()) <= RAFAGA.minutos * 60_000).length;
  if (seguidos >= RAFAGA.pedidos) razones.push(`entraron ${seguidos} pedidos en ${RAFAGA.minutos} minutos`);

  const suyos = anteriores.filter((a) => (!!correo(p.email) && correo(a.email) === correo(p.email)) || (digitos(p.telefono).length === 8 && digitos(a.telefono) === digitos(p.telefono)));
  const pendientes = suyos.filter((a) => a.status === 'PENDING').length;
  if (pendientes >= SIN_CONFIRMAR) razones.push(`esta persona tiene otros ${pendientes} pedidos sin confirmar`);
  if (razones.length === 0) return '';

  const yaCompro = suyos.some((a) => a.status !== 'PENDING' && a.status !== 'CANCELLED');
  const lista = razones.length === 1 ? razones[0] : `${razones.slice(0, -1).join(', ')} y ${razones[razones.length - 1]}`;
  return `Ojo: ${lista}${yaCompro ? ' (ya te compró antes)' : ''}. Escribile antes de confirmarlo`;
}
