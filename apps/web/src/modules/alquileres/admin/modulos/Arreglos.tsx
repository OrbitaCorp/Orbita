import { Encabezado } from '@/design-system/reservas/piezas'
import type { PropsModulo } from './comunes'

export default function Arreglos({ modulo }: PropsModulo) {
  return <div className="rv-pagina"><Encabezado titulo={modulo.label} bajada={modulo.para} /></div>
}
