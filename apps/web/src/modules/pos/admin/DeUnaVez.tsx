// Muchos productos de una vez, sin salir de la pantalla: la planilla de precios, la carga rápida y bajar todo en Excel.
import { useEffect, useRef, useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import { posApi, type FilaProducto } from '../datos/api'
import { armarExcel, bajar } from '../datos/excel'
import { UNIDADES } from '../datos/medida'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { TANDA, hojaDeProductos, revisar } from '../datos/planilla'
import { nombreCompleto } from '../datos/producto'
import { diaDeHoy } from '../datos/promos'
import type { Producto } from '../datos/tipos'
import { BotonCamara, CamaraDeUno, useTactil } from './Camara'
import { usePos } from './usePos'

/** Escribir arriba del número y seguir con Tab: cada uno se guarda al salir de su casilla. */
export function PlanillaDePrecios({ productos }: { productos: Producto[] }) {
  const { motor, avisar } = usePos()
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [van, setVan] = useState({ guardando: 0, hechos: 0 })
  // Traer todo de nuevo por cada casilla sería mucho: se trae cuando para de escribir, o al irse.
  useEffect(() => () => { if (espera.current) { clearTimeout(espera.current); void motor.refrescar() } }, [motor])
  const guardar = async (p: Producto, precio: number, costo: number | null) => {
    setVan(v => ({ ...v, guardando: v.guardando + 1 }))
    try {
      await posApi.cambiarPrecios([{ id: p.id, precio, ...(costo !== null && { costo }) }])
      if (espera.current) clearTimeout(espera.current)
      espera.current = setTimeout(() => { espera.current = null; void motor.refrescar() }, 2_000)
      setVan(v => ({ guardando: v.guardando - 1, hechos: v.hechos + 1 }))
      return true
    } catch (e) {
      setVan(v => ({ ...v, guardando: v.guardando - 1 }))
      avisar(`No se guardó el precio de ${nombreCompleto(p)}`, (e as Error).message, 'error')
      return false
    }
  }
  return (
    <div className="pos-pila">
      <p className="rv-bajada" role="status">{van.guardando ? 'Guardando…' : van.hechos ? 'Guardado. ' : ''}{!van.guardando && 'Escribí arriba del número y pasá al siguiente con Tab. Se guarda solo.'}</p>
      <div className="pos-planilla-caja">
        <table className="pos-planilla" aria-label="Planilla de precios">
          <thead><tr><th scope="col">Producto</th><th scope="col">Costo</th><th scope="col">Precio</th><th scope="col" data-der>Ganás</th></tr></thead>
          <tbody>{productos.map(p => <Renglon key={p.id} p={p} onGuardar={guardar} />)}</tbody>
        </table>
      </div>
    </div>
  )
}

function Renglon({ p, onGuardar }: { p: Producto; onGuardar: (p: Producto, precio: number, costo: number | null) => Promise<boolean> }) {
  const [quedo, setQuedo] = useState({ precio: p.precio, costo: p.costo })
  const [precio, setPrecio] = useState(paraCampo(p.precio))
  const [costo, setCosto] = useState(p.costo === null ? '' : paraCampo(p.costo))
  const [mal, setMal] = useState<'precio' | 'costo' | null>(null)
  const n = leerImporte(precio)
  const c = costo.trim() ? leerImporte(costo) : null
  const salir = async () => {
    // Vaciar una casilla no borra: vuelve a lo que había.
    if (!precio.trim()) setPrecio(paraCampo(quedo.precio))
    if (!costo.trim() && quedo.costo !== null) setCosto(paraCampo(quedo.costo))
    const nuevo = { precio: precio.trim() ? n : quedo.precio, costo: costo.trim() ? c : quedo.costo }
    if (!nuevo.precio) { setMal('precio'); return }
    if (costo.trim() && c === null) { setMal('costo'); return }
    setMal(null)
    if (nuevo.precio === quedo.precio && nuevo.costo === quedo.costo) return
    if (await onGuardar(p, nuevo.precio, nuevo.costo)) setQuedo({ precio: nuevo.precio, costo: nuevo.costo })
  }
  const casilla = (que: 'Precio' | 'Costo', valor: string, poner: (v: string) => void) => (
    <span className="rv-con-prefijo"><i>$</i><input className="rv-input" inputMode="decimal" autoComplete="off" maxLength={14} aria-label={`${que} de ${nombreCompleto(p)}`} aria-invalid={mal === que.toLowerCase() || undefined}
      value={valor} onFocus={e => e.target.select()} onChange={e => { poner(e.target.value); setMal(null) }} onBlur={() => void salir()} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></span>
  )
  return (
    <tr>
      <th scope="row">{nombreCompleto(p)}{p.unidad && <small> por {UNIDADES[p.unidad].nombre}</small>}</th>
      <td>{casilla('Costo', costo, setCosto)}</td>
      <td>{casilla('Precio', precio, setPrecio)}</td>
      <td data-der style={n && c && n < c ? { color: 'var(--chip-error-fg)' } : undefined}>{n && c ? `${Math.round((n / c - 1) * 100)} %` : '—'}</td>
    </tr>
  )
}

const VACIA = { nombre: '', codigo: '', costo: '', precio: '', stock: '' }
type Fila = typeof VACIA
const CASILLAS = [['nombre', 'Nombre'], ['codigo', 'Código'], ['costo', 'Costo'], ['precio', 'Precio'], ['stock', 'Stock']] as const

/** Un renglón por producto, para cargar muchos seguidos con el lector en la mano. */
export function CargaRapida({ onCerrar }: { onCerrar: () => void }) {
  const { base, motor, avisar } = usePos()
  const [filas, setFilas] = useState<Fila[]>(() => Array.from({ length: 6 }, () => ({ ...VACIA })))
  const [mal, setMal] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const tactil = useTactil()
  /** El renglón que está leyendo su código con la cámara. */
  const [leyendo, setLeyendo] = useState<number | null>(null)
  const caja = useRef<HTMLDivElement>(null)
  const llenas = filas.map((f, i) => ({ f, i })).filter(({ f }) => Object.values(f).some(v => v.trim()))
  const poner = (i: number, k: keyof Fila, v: string) => {
    setFilas(l => {
      const nuevas = l.map((f, j) => (j === i ? { ...f, [k]: v } : f))
      return i === l.length - 1 && v.trim() ? [...nuevas, { ...VACIA }] : nuevas
    })
    setMal(m => { const { [i]: _, ...resto } = m; return resto })
    setError('')
  }
  // El lector termina con Enter: acá pasa a la casilla que sigue.
  const seguir = (de: HTMLInputElement) => { const todas = [...caja.current!.querySelectorAll('input')]; todas[todas.indexOf(de) + 1]?.focus() }
  const guardar = async () => {
    if (guardando) return
    if (!llenas.length) { setError('Escribí al menos un producto.'); return }
    const errores: Record<number, string> = {}
    const leidas = llenas.flatMap(({ f, i }) => {
      const precio = leerImporte(f.precio), costo = f.costo.trim() ? leerImporte(f.costo) : null
      const falla = !f.nombre.trim() ? 'Falta el nombre.' : !precio ? 'Falta el precio.' : f.costo.trim() && costo === null ? 'El costo no es un importe.' : null
      if (falla) { errores[i] = falla; return [] }
      const datos: FilaProducto = { nombre: f.nombre.trim(), precio, costo, codigo: f.codigo.trim() || null, categoria: null, marca: null, unidad: null, stock: f.stock.trim() ? Number(f.stock) : null, stockMin: null }
      return [{ fila: i, datos }]
    })
    const r = revisar(leidas, base.productos)
    for (const p of r.problemas) errores[p.fila] = p.motivo.replace('en la planilla', 'acá')
    for (const c of r.cambian) errores[c.fila] = 'Ese producto ya está cargado.'
    if (Object.keys(errores).length) { setMal(errores); setError('Revisá los marcados. Todavía no se guardó ninguno.'); return }
    setGuardando(true)
    try {
      let creados = 0
      const quedaron: Record<number, string> = {}
      for (let i = 0; i < r.nuevos.length; i += TANDA) {
        const tanda = r.nuevos.slice(i, i + TANDA)
        const x = await posApi.importarProductos(tanda.map(f => f.datos))
        creados += x.creados
        for (const e of x.errores) quedaron[tanda[e.fila].fila] = e.motivo
      }
      await motor.refrescar()
      if (creados) avisar('Productos cargados', creados === 1 ? 'Uno nuevo' : `${creados} nuevos`)
      const faltan = Object.keys(quedaron).map(Number)
      if (!faltan.length) { onCerrar(); return }
      setFilas([...faltan.map(i => filas[i]), { ...VACIA }])
      setMal(Object.fromEntries(faltan.map((i, j) => [j, quedaron[i]])))
      setError('Estos no se pudieron cargar. Los demás ya están.')
    } catch (e) { setError((e as Error).message) }
    setGuardando(false)
  }
  return (
    <Modal titulo="Carga rápida" bajada={`Un renglón por producto. ${tactil ? 'El código se lee con la cámara' : 'Pasá el lector en Código'}, o dejalo vacío.`} onCerrar={onCerrar} ancho={960} pie={<button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar los productos'}</button>}>
      <div className="pos-pila">
        <div ref={caja} className="pos-rapida">
          <div aria-hidden>{CASILLAS.map(([k, t]) => <span key={k}>{t}</span>)}</div>
          {filas.map((f, i) => (
            <div key={i} role="group" aria-label={`Producto ${i + 1}`}>
              {CASILLAS.map(([k, t]) => {
                const casilla = <input key={k} className="rv-input" data-casilla={k} aria-label={t} placeholder={t} value={f[k]} autoComplete="off" maxLength={k === 'nombre' ? 120 : k === 'codigo' ? 60 : 12} inputMode={k === 'nombre' || k === 'codigo' ? undefined : k === 'stock' ? 'numeric' : 'decimal'}
                  aria-invalid={mal[i] ? true : undefined} onChange={e => poner(i, k, k === 'stock' ? e.target.value.replace(/\D/g, '') : e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); seguir(e.currentTarget) } }} />
                return k === 'codigo' && tactil ? <span key={k} className="pos-con-camara">{casilla}<BotonCamara onClick={() => setLeyendo(i)} /></span> : casilla
              })}
              {mal[i] && <small className="rv-error">{mal[i]}</small>}
            </div>
          ))}
        </div>
        {error && <p className="rv-error" role="alert">{error}</p>}
      </div>
      {leyendo !== null && <CamaraDeUno onCodigo={c => poner(leyendo, 'codigo', c)} onCerrar={() => setLeyendo(null)} />}
    </Modal>
  )
}

/** Cómo va a salir el Excel, y bajarlo. */
export function BajarProductos({ onCerrar }: { onCerrar: () => void }) {
  const { base, avisar } = usePos()
  const [armando, setArmando] = useState(false)
  const hoja = hojaDeProductos(base.productos, base.categorias)
  const ir = async () => {
    setArmando(true)
    try {
      bajar(await armarExcel([hoja]), `productos-${diaDeHoy().fecha}.xlsx`)
      avisar('Excel bajado', 'Está en las descargas de este dispositivo.')
      onCerrar()
    } catch { avisar('No se pudo armar el Excel', 'Probá de nuevo.', 'error'); setArmando(false) }
  }
  return (
    <Modal titulo="Bajar Excel" bajada="Así queda. Podés cambiar precios ahí y volver a importarlo." onCerrar={onCerrar} ancho={960} pie={<button type="button" className="rv-btn rv-btn--primario" disabled={armando} onClick={() => void ir()}>{armando ? 'Armando…' : 'Bajar'}</button>}>
      <div className="pos-hoja" tabIndex={0} role="region" aria-label="Vista previa del Excel">
        <table>
          <thead><tr>{hoja.columnas.map(c => <th key={c.titulo} scope="col" data-der={c.es === 'texto' ? undefined : true}>{c.titulo}</th>)}</tr></thead>
          <tbody>{hoja.filas.slice(0, 7).map((f, i) => <tr key={i}>{f.map((v, j) => { const { es } = hoja.columnas[j]; return <td key={j} data-der={es === 'texto' ? undefined : true}>{v === null ? '' : es === 'plata' ? pesos(Number(v)) : typeof v === 'number' ? v.toLocaleString('es-AR') : v}</td> })}</tr>)}</tbody>
        </table>
      </div>
      {hoja.filas.length > 7 && <p className="rv-bajada" style={{ marginTop: 12 }}>Y {(hoja.filas.length - 7).toLocaleString('es-AR')} más.</p>}
    </Modal>
  )
}
