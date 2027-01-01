import { useRef, useState } from 'react'
import { Modal, Nota, Segmentado, Selector } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { htmlDeEtiquetas, type Etiqueta, type Papel } from '../datos/etiquetas'
import { ElegirProductos } from './BuscarProducto'
import { Hoja, type PapelRef } from './Papel'
import { usePos } from './usePos'

const TOPE = 600

/** Etiquetas con el precio y el código de barras, para la góndola o para colgar en la prenda. */
/** `de`: abre con ese producto ya elegido. */
export function EtiquetasPrecio({ de, onCerrar }: { de?: string; onCerrar: () => void }) {
  const { base, motor, avisar } = usePos()
  const [por, setPor] = useState<'productos' | 'categoria'>('productos')
  const [elegidos, setElegidos] = useState<string[]>(de ? [de] : [])
  const [categoria, setCategoria] = useState('')
  const [copias, setCopias] = useState<'una' | 'stock'>('una')
  const [papel, setPapel] = useState<Papel>('a4')
  const [poniendo, setPoniendo] = useState(false)
  const hoja = useRef<PapelRef>(null)
  const productos = base.productos.filter(p => (por === 'productos' ? elegidos.includes(p.id) : !categoria || p.categoriaId === categoria))
  const pedidas = productos.map(p => ({ producto: p, copias: copias === 'una' || p.unidad ? 1 : Math.max(0, p.stock ?? 1) })).filter(x => x.copias > 0)
  const etiquetas = pedidas.reduce<{ lista: Etiqueta[]; van: number }>((r, x) => {
    const n = Math.min(TOPE - r.van, x.copias)
    return n > 0 ? { lista: [...r.lista, { ...x, copias: n }], van: r.van + n } : r
  }, { lista: [], van: 0 }).lista
  const total = etiquetas.reduce((t, x) => t + x.copias, 0)
  const sinCodigo = productos.filter(p => !p.codigo && !p.unidad)
  const ponerles = async () => {
    setPoniendo(true)
    try {
      await posApi.ponerCodigos(sinCodigo.slice(0, 500).map(p => p.id))
      await motor.refrescar()
      avisar('Listo, ya tienen código', 'Se venden leyendo la etiqueta.')
    } catch (e) { avisar('No se pudo', (e as Error).message, 'error') }
    setPoniendo(false)
  }
  return (
    <Modal titulo="Etiquetas de precio" encima={!!de} onCerrar={onCerrar} ancho={600} pie={<button type="button" className="rv-btn rv-btn--primario" disabled={!total} onClick={() => hoja.current?.imprimir()}>{total ? `Imprimir ${total} ${total === 1 ? 'etiqueta' : 'etiquetas'}` : 'Imprimir'}</button>}>
      <div className="pos-pila">
        <Segmentado label="De qué productos" valor={por} onChange={setPor} lleno opciones={[{ id: 'productos', label: 'Elegir productos' }, { id: 'categoria', label: 'Una categoría' }]} />
        {por === 'productos' ? <ElegirProductos label="Buscar un producto para la etiqueta" elegidos={elegidos} onCambio={setElegidos} />
          : <Selector label="Categoría" valor={categoria} onChange={setCategoria} opciones={[{ id: '', label: 'Todos los productos' }, ...base.categorias.filter(c => base.productos.some(p => p.categoriaId === c.id)).map(c => ({ id: c.id, label: c.nombre }))]} />}
        <div className="pos-form">
          <div className="rv-campo"><span className="pos-rotulo">Cuántas</span><Segmentado label="Cuántas" valor={copias} onChange={setCopias} lleno opciones={[{ id: 'una', label: 'Una de cada uno' }, { id: 'stock', label: 'Una por unidad' }]} /></div>
          <div className="rv-campo"><span className="pos-rotulo">Dónde se imprimen</span><Segmentado label="Dónde se imprimen" valor={papel} onChange={setPapel} lleno opciones={[{ id: 'a4', label: 'Hoja A4' }, { id: 'rollo', label: 'Rollo de tickets' }]} /></div>
        </div>
        {sinCodigo.length > 0 && <Nota tono="info">{sinCodigo.length === 1 ? 'Uno no tiene código de barras: sale solo con el precio.' : `${sinCodigo.length} no tienen código de barras: salen solo con el precio.`} <button type="button" className="rv-link" disabled={poniendo} onClick={() => void ponerles()}>{poniendo ? 'Poniéndoles…' : 'Ponerles uno'}</button></Nota>}
        {pedidas.reduce((t, x) => t + x.copias, 0) > TOPE && <Nota tono="aviso">Salen de a {TOPE} por vez.</Nota>}
        {total > 0 && <Hoja ref={hoja} titulo="Etiquetas de precio" ancho={papel === 'a4' ? '100%' : undefined} html={htmlDeEtiquetas(etiquetas, papel, base.config.anchoTicket)} />}
      </div>
    </Modal>
  )
}
