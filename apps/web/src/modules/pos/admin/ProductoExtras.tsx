import { useState } from 'react'
import { Campo, Modal, Vacio } from '@/design-system/reservas/piezas'
import { posApi, type VarianteNueva } from '../datos/api'
import { stockEnTexto } from '../datos/medida'
import { nombreCompleto } from '../datos/producto'
import type { Producto } from '../datos/tipos'
import { usePos } from './usePos'

/** "S, M , l" → ["S", "M", "l"], sin vacíos ni repetidos. */
export function listaDe(texto: string): string[] {
  const vistos = new Set<string>()
  return texto.split(/[,;\n]/).map(t => t.trim().slice(0, 40)).filter(t => t && !vistos.has(t.toLowerCase()) && vistos.add(t.toLowerCase()))
}
/** Cada talle con cada color. */
export function combinar(talles: string[], colores: string[]): Omit<VarianteNueva, 'stock'>[] {
  if (!talles.length) return colores.map(color => ({ talle: null, color }))
  return talles.flatMap((talle): Omit<VarianteNueva, 'stock'>[] => (colores.length ? colores.map(color => ({ talle, color })) : [{ talle, color: null }]))
}

/** Sumar talles o colores a un producto que ya los tiene. */
export function SumarTalles({ producto, onCerrar, onListo }: { producto: Producto; onCerrar: () => void; onListo: () => void }) {
  const { base, motor, avisar } = usePos()
  const [talles, setTalles] = useState('')
  const [colores, setColores] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const tiene = base.productos.filter(p => p.productoId === producto.productoId)
  const nuevas = combinar(listaDe(talles), listaDe(colores))
  const guardar = async () => {
    if (guardando) return
    if (!nuevas.length) { setError('Escribí los talles o los colores.'); return }
    setGuardando(true)
    try {
      await posApi.agregarVariantes(producto.productoId, nuevas.map(v => ({ ...v, stock: producto.stock === null ? null : 0 })))
      await motor.refrescar()
      avisar('Talles sumados', producto.nombre)
      onListo()
    } catch (e) { setError((e as Error).message); setGuardando(false) }
  }
  return (
    <Modal titulo={`Sumar a ${producto.nombre}`} bajada={`Ya tiene ${tiene.map(p => p.detalle).filter(Boolean).join(', ')}.`} encima onCerrar={onCerrar} onEnviar={() => void guardar()} ancho={460}
      pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{nuevas.length > 1 ? `Sumar ${nuevas.length}` : 'Sumar'}</button>}>
      <div className="pos-pila">
        <Campo label="Talles" value={talles} onChange={v => { setTalles(v); setError('') }} placeholder="XL, XXL" maxLength={200} autoComplete="off" />
        <Campo label="Colores" value={colores} onChange={v => { setColores(v); setError('') }} placeholder="Negro, Blanco" ayuda="Si se vende por talle y color, poné los dos. Lo que ya está no se repite." maxLength={300} autoComplete="off" />
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}

/** Se terminó el suelto: se abre una bolsa y sus kilos pasan a venderse sueltos. */
export function AbrirBolsa({ onCerrar }: { onCerrar: () => void }) {
  const { base, motor, avisar } = usePos()
  const [abriendo, setAbriendo] = useState(false)
  const porId = new Map(base.productos.map(p => [p.id, p]))
  const bolsas = base.productos.flatMap(p => { const suelto = p.suelto && porId.get(p.suelto.id); return suelto ? [{ p, suelto, trae: p.suelto!.trae }] : [] })
  const abrir = async (p: Producto, suelto: Producto, trae: number) => {
    if (abriendo) return
    setAbriendo(true)
    try {
      await posApi.abrirBolsa(p.id, 1)
      await motor.refrescar()
      avisar('Bolsa abierta', `Se sumaron ${stockEnTexto(trae, suelto.unidad)} a ${nombreCompleto(suelto)}.`)
      onCerrar()
    } catch (e) { avisar('No se pudo abrir', (e as Error).message, 'error'); setAbriendo(false) }
  }
  return (
    <Modal titulo="¿Qué bolsa abrís?" onCerrar={onCerrar} ancho={480}>
      {!bolsas.length ? <Vacio titulo="No hay bolsas para abrir" texto="En el producto de la bolsa, elegí a cuál pasa cuando se abre." /> : (
        <div className="rv-lista">
          {bolsas.map(({ p, suelto, trae }) => (
            <button key={p.id} type="button" className="pos-fila" disabled={abriendo || p.stock === 0} onClick={() => void abrir(p, suelto, trae)}>
              <b>{nombreCompleto(p)}</b><small>Suma {stockEnTexto(trae, suelto.unidad)} a {nombreCompleto(suelto)}{suelto.stock !== null && ` (hay ${stockEnTexto(suelto.stock, suelto.unidad)})`}</small>
              <span className="pos-der">{p.stock === null ? null : p.stock > 0 ? `Quedan ${p.stock}` : 'Sin stock'}</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}
