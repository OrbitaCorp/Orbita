import { useState } from 'react'
import { X } from 'lucide-react'
import { Campo, Seccion } from '@/design-system/reservas/piezas'
import { aprender, leerEtiqueta, medirEtiqueta, pareceEtiqueta, type FormatoBalanza } from '../datos/balanza'
import { enTexto } from '../datos/medida'
import { pesos } from '../datos/plata'
import { buscarCodigo, indexar } from '../datos/ticket'
import type { Producto } from '../datos/tipos'
import { usePos } from './usePos'

/**
 * Enseñarle a la caja cómo son las etiquetas de la balanza: se lee una y se copia lo que dice impreso. La misma casilla
 * sirve para probar otra, que es como se confirma que quedó bien.
 */
export function Balanza({ formatos, onCambio }: { formatos: FormatoBalanza[]; onCambio: (f: FormatoBalanza[]) => void }) {
  const { base } = usePos()
  const [codigo, setCodigo] = useState('')
  const [impreso, setImpreso] = useState({ numero: '', peso: '', importe: '' })
  const [error, setError] = useState('')
  const c = codigo.replace(/\s+/g, '')
  const entera = c.length >= 13
  const esEtiqueta = pareceEtiqueta(c)
  const falta = esEtiqueta && !formatos.some(f => f.prefijo === c.slice(0, 2))
  const poner = (k: keyof typeof impreso) => (v: string) => { setImpreso(i => ({ ...i, [k]: v })); setError('') }
  const ensenar = () => {
    const f = aprender(c, impreso)
    if (!f) { setError('No coincide con lo que se leyó. Revisá que el número, el peso y el importe sean los de esa misma etiqueta.'); return }
    onCambio([...formatos, f].sort((a, b) => a.prefijo.localeCompare(b.prefijo)))
    setImpreso({ numero: '', peso: '', importe: '' })
    setError('')
  }
  return (
    <Seccion titulo="Balanza" bajada="Para cobrar leyendo la etiqueta que imprime. Se enseña una sola vez, con una etiqueta en la mano.">
      <div className="pos-pila">
        <Campo label="Leé una etiqueta" value={codigo} onChange={v => { setCodigo(v); setError('') }} inputMode="numeric" maxLength={20} autoComplete="off"
          error={entera && !esEtiqueta ? c.startsWith('2') && c.length === 13 ? 'No se leyó bien. Probá otra vez.' : 'Ese no es de una balanza: los de una balanza tienen 13 números y empiezan con 2.' : undefined}
          ayuda={esEtiqueta && !falta ? undefined : 'Tocá acá y leela con el lector.'} />
        {esEtiqueta && !falta && <p className="rv-bajada" role="status" style={{ margin: 0 }}>{loQueDice(c, formatos, base.productos)}</p>}
        {falta && <>
          <p className="rv-bajada" style={{ margin: 0 }}>Es la primera de ese tipo. Copiá lo que dice impreso, con el peso o el importe alcanza:</p>
          <div className="pos-form">
            <div className="pos-entero"><Campo label="Número del producto" value={impreso.numero} onChange={poner('numero')} inputMode="numeric" maxLength={6} autoComplete="off" ayuda="El que se marca en la balanza para pesarlo." /></div>
            <Campo label="Peso en kilos" value={impreso.peso} onChange={poner('peso')} inputMode="decimal" placeholder="1,250" maxLength={9} autoComplete="off" />
            <Campo label="Importe" value={impreso.importe} onChange={poner('importe')} inputMode="decimal" maxLength={14} autoComplete="off" />
          </div>
          {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
          <button type="button" className="rv-btn" disabled={!impreso.numero.trim() || !(impreso.peso.trim() || impreso.importe.trim())} onClick={ensenar}>Aprender esta etiqueta</button>
        </>}
        {formatos.length > 0 && (
          <ul className="pos-camino">
            {formatos.map(f => (
              <li key={f.prefijo} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ flex: 1 }}><b>Las que empiezan con {f.prefijo}</b><br />Traen el número del producto y {f.dato === 'peso' ? 'el peso: se cobra con el precio cargado acá.' : 'el importe: se cobra lo que dice la etiqueta.'}</span>
                <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Olvidar las que empiezan con ${f.prefijo}`} onClick={() => onCambio(formatos.filter(x => x !== f))}><X size={17} /></button>
              </li>
            ))}
          </ul>
        )}
        <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>Cada producto que se pesa va cargado por kilo, con el mismo número que tiene en la balanza.</p>
      </div>
    </Seccion>
  )
}

/** Lo que entendió de una etiqueta, para comparar con lo que tiene impreso. */
export function loQueDice(codigo: string, formatos: FormatoBalanza[], productos: Producto[]): string {
  const e = leerEtiqueta(codigo, formatos)
  if (!e) return ''
  const p = buscarCodigo(indexar(productos), e.numero)
  const dato = e.dato === 'peso' ? enTexto({ unidad: 'KG', milesimas: Math.round(e.valor * 1000) }) : pesos(e.valor)
  if (!p) return `Producto ${e.numero}, ${dato}. Ese número todavía no lo tiene ningún producto.`
  if (!p.unidad) return `${p.nombre}, ${dato}. Está cargado por unidad: pasalo a por kilo en Productos.`
  const m = medirEtiqueta(e, p)
  return m ? `${p.nombre}, ${enTexto(m.medida)}: se cobra ${pesos(m.importe)}. ¿Es lo que dice la etiqueta?` : `${p.nombre}: la etiqueta dice cero.`
}
