import { useState } from 'react'
import { Campo, Modal, Segmentado, Selector } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { UNIDADES } from '../datos/medida'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { REDONDEOS, nombreCompleto, precioNuevo } from '../datos/producto'
import { usePos } from './usePos'

const A_LA_VISTA = 200
const POR_VEZ = 1_000

/** El precio del día: de a uno, escribiéndolo, o todos juntos con un porcentaje. Nada cambia hasta guardar. */
export function CambiarPrecios({ onCerrar }: { onCerrar: () => void }) {
  const { base, motor, avisar } = usePos()
  const [categoria, setCategoria] = useState('')
  const [porciento, setPorciento] = useState('')
  const [redondeo, setRedondeo] = useState<number>(10)
  const [nuevos, setNuevos] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const lista = base.productos.filter(p => !categoria || p.categoriaId === categoria)
  const cambian = base.productos.flatMap(p => {
    const escrito = nuevos[p.id]
    if (escrito === undefined || !escrito.trim()) return []
    const precio = leerImporte(escrito)
    return precio === p.precio ? [] : [{ p, precio }]
  })
  const mal = cambian.find(c => !c.precio)
  const pct = /^-?\d{1,3}([.,]\d{1,2})?$/.test(porciento.trim()) ? Number(porciento.trim().replace(',', '.')) : null
  const aplicar = () => {
    if (pct === null || pct === 0 || pct <= -100) { setError('Poné un porcentaje: 10 para subir, -10 para bajar.'); return }
    setError('')
    setNuevos(n => ({ ...n, ...Object.fromEntries(lista.map(p => [p.id, paraCampo(precioNuevo(p.precio, pct, redondeo))])) }))
  }
  const guardar = async () => {
    if (guardando || !cambian.length) return
    if (mal) { setError(`El precio de ${nombreCompleto(mal.p)} no es válido.`); return }
    setGuardando(true)
    try {
      const precios = cambian.map(c => ({ id: c.p.id, precio: c.precio! }))
      for (let i = 0; i < precios.length; i += POR_VEZ) await posApi.cambiarPrecios(precios.slice(i, i + POR_VEZ))
      await motor.refrescar()
      avisar('Precios cambiados', precios.length === 1 ? 'Un producto' : `${precios.length} productos`)
      onCerrar()
    } catch (e) { setError((e as Error).message); setGuardando(false) }
  }
  return (
    <Modal titulo="Cambiar precios" onCerrar={onCerrar} onEnviar={() => void guardar()} ancho={600} pie={<>
      {Object.keys(nuevos).length > 0 && <button type="button" className="rv-btn rv-modal-izq" onClick={() => setNuevos({})}>Empezar de nuevo</button>}
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando || !cambian.length}>{guardando ? 'Guardando…' : cambian.length ? `Guardar ${cambian.length} ${cambian.length === 1 ? 'precio' : 'precios'}` : 'Guardar'}</button>
    </>}>
      <div className="pos-pila">
        <div className="pos-form">
          <Selector label="Cuáles" valor={categoria} onChange={setCategoria} opciones={[{ id: '', label: 'Todos los productos' }, ...base.categorias.filter(c => base.productos.some(p => p.categoriaId === c.id)).map(c => ({ id: c.id, label: c.nombre }))]} />
          <Campo label="Subir o bajar (%)" value={porciento} onChange={v => { setPorciento(v.replace(/[^\d.,-]/g, '')); setError('') }} inputMode="text" placeholder="10 o -10" maxLength={6} autoComplete="off" />
          <div className="rv-campo pos-entero"><span className="pos-rotulo">Redondear a</span><Segmentado label="Redondear a" valor={redondeo} onChange={setRedondeo} lleno opciones={REDONDEOS.map(r => ({ id: r as number, label: pesos(r) }))} /></div>
          <button type="button" className="rv-btn pos-entero" onClick={aplicar}>Calcular los precios nuevos</button>
        </div>
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
        <div className="rv-lista">
          {lista.slice(0, A_LA_VISTA).map(p => (
            <label key={p.id} className="pos-precio">
              <span><b>{nombreCompleto(p)}</b><small className="pos-n">Ahora {pesos(p.precio)}{p.unidad && ` el ${UNIDADES[p.unidad].nombre}`}</small></span>
              <input className="rv-input pos-n" inputMode="decimal" autoComplete="off" maxLength={14} placeholder={paraCampo(p.precio)} value={nuevos[p.id] ?? ''} onChange={e => setNuevos(n => ({ ...n, [p.id]: e.target.value }))} aria-label={`Precio nuevo de ${nombreCompleto(p)}`} />
            </label>
          ))}
        </div>
        {lista.length > A_LA_VISTA && <p className="rv-bajada" style={{ margin: 0 }}>Se ven los primeros {A_LA_VISTA}. El porcentaje va a los {lista.length}.</p>}
      </div>
    </Modal>
  )
}
