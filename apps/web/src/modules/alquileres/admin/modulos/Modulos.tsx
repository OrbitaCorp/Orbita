// "Módulos": qué pantallas extra usa este negocio. Vienen prendidas las que su
// subrubro necesita; las demás se prenden con un toque. Apagar uno lo saca de
// la barra: lo que tenía anotado no se borra.
import { FilaSwitch, BarraGuardar } from '@/design-system/reservas/piezas'
import { useState } from 'react'
import { rubroPorKey } from '../../datos'
import { deFabrica, modulosOfrecidos, type ModuloId } from '../../datos/modulos'
import { PaginaForm, igual, type Form } from '../configuracion/comun'
import type { Vista } from '../navegacion'

export default function Modulos({ negocio, onGuardar }: Form & { onIr: (v: Vista) => void }) {
  const todos = modulosOfrecidos(negocio.rubro)
  const origen = Object.fromEntries(todos.map(m => [m.id, negocio.modulos?.[m.id] ?? deFabrica(negocio.rubro, m.id)])) as Record<ModuloId, boolean>
  const [v, setV] = useState(origen)
  const grupo = (titulo: string, lista: typeof todos) => lista.length > 0 && (
    <section className="rv-card rv-card--pad">
      <h2 className="rv-h2" style={{ marginBottom: 4 }}>{titulo}</h2>
      {lista.map(m => <FilaSwitch key={m.id} titulo={m.label} ayuda={m.para} on={v[m.id]} onChange={on => setV({ ...v, [m.id]: on })} />)}
    </section>
  )
  return (
    <PaginaForm rotulo={rubroPorKey(negocio.rubro).label} titulo="Módulos" bajada="Prendé solo lo que usás. Si apagás uno, deja de verse, pero lo que anotaste queda guardado.">
      <div className="rv-pila">
        {grupo('Los de tu rubro', todos.filter(m => deFabrica(negocio.rubro, m.id)))}
        {grupo('También podés sumar', todos.filter(m => !deFabrica(negocio.rubro, m.id)))}
      </div>
      <BarraGuardar cambiado={!igual(v, origen)} onDescartar={() => setV(origen)} onGuardar={() => onGuardar({ modulos: v }, 'Módulos guardados')} />
    </PaginaForm>
  )
}
