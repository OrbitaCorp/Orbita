// Lo primero que ve quien administra: cómo viene el día y qué hay para hacer. Quien solo vende entra directo a Vender.
import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Encabezado, Seccion } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { nombreMedio, pesos, sumar } from '../datos/plata'
import type { Base } from '../datos/tipos'
import { porVencer } from '../datos/mercaderia'
import { AbrirCaja } from './Caja'
import { paraHoy } from './Documentos'
import { leFalta } from './Productos'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const desde = (iso: string) => new Date(iso).toLocaleString('es-AR', { weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false })

export interface Paso { titulo: string; texto: string; hecho: boolean; a: string }
/** Lo mínimo para empezar a vender. Sale de lo que ya hay cargado: no se tilda a mano. */
export function primerosPasos(base: Base): Paso[] {
  const vendio = base.masVendidos.length > 0 || (base.caja?.ventas.cantidad ?? 0) > 0
  return [
    { titulo: 'Cargá tus productos', texto: 'Con el nombre y el precio alcanza.', hecho: base.productos.length > 0, a: 'productos' },
    { titulo: 'Abrí la caja', texto: 'Con el cambio que tenés para empezar.', hecho: vendio || base.caja !== null, a: 'caja' },
    { titulo: 'Hacé tu primera venta', texto: 'Puede ser de prueba: después se anula.', hecho: vendio, a: 'vender' },
  ]
}

export default function Inicio({ ir }: { ir: (vista: string) => void }) {
  const { base, tiene } = usePos()
  const dia = hoy()
  const { datos, error } = useTraer(() => posApi.ventas(dia, 1), `${dia}:${base.servidor}`)
  const conVencimientos = tiene('venc')
  const vencen = useTraer(() => (conVencimientos ? posApi.vencimientos() : Promise.resolve([])), `${conVencimientos}:${base.servidor}`).datos
  const pronto = porVencer(vencen ?? []).length
  const encargos = paraHoy(base.documentos)
  const [abrir, setAbrir] = useState(false)
  const pasos = primerosPasos(base)
  const faltan = base.productos.filter(leFalta).length
  const deben = base.clientes.filter(c => c.saldo > 0)
  const filas = [
    ...(encargos ? [{ a: 'encargos', titulo: 'Encargos para hoy', texto: encargos === 1 ? 'Hay uno para entregar' : `Hay ${encargos} para entregar`, dato: null }] : []),
    ...(pronto ? [{ a: 'mercaderia', titulo: 'Vence pronto', texto: pronto === 1 ? 'Un producto está por vencer' : `${pronto} productos están por vencer`, dato: null }] : []),
    ...(faltan ? [{ a: 'productos', titulo: 'Para reponer', texto: faltan === 1 ? 'Un producto llegó al mínimo' : `${faltan} productos llegaron al mínimo`, dato: null }] : []),
    ...(deben.length && tiene('fiado') ? [{ a: 'fiado', titulo: 'Te deben', texto: deben.length === 1 ? deben[0].nombre : `${deben.length} clientes`, dato: pesos(sumar(...deben.map(c => c.saldo))) }] : []),
  ]
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Inicio" acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => ir('vender')}>Vender</button>} />
      <div className="rv-pila">
        {pasos.some(p => !p.hecho) && (
          <Seccion titulo="Para empezar">
            <ol className="pos-pasos">
              {pasos.map((p, i) => (
                <li key={p.a}>
                  <button type="button" className="pos-fila" onClick={() => ir(p.a)} data-hecho={p.hecho}>
                    <i aria-hidden>{p.hecho ? <Check size={15} strokeWidth={3} /> : i + 1}</i>
                    <span><b>{p.titulo}</b><small>{p.hecho ? 'Listo' : p.texto}</small></span>
                    <ChevronRight size={17} aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          </Seccion>
        )}
        <Seccion titulo="Hoy" acciones={<button type="button" className="rv-btn rv-btn--sm" onClick={() => ir('ventas')}>Ver ventas</button>}>
          {datos ? (
            <dl className="pos-cifras">
              <div><dt>Vendido</dt><dd className="pos-n">{pesos(datos.resumen.total)}</dd></div>
              <div><dt>Ventas</dt><dd className="pos-n">{datos.resumen.ventas}</dd></div>
              {datos.resumen.porMedio.map(m => <div key={m.metodo}><dt>{nombreMedio(m.metodo)}</dt><dd className="pos-n">{pesos(m.monto)}</dd></div>)}
              {datos.resumen.fiado > 0 && <div><dt>Fiado</dt><dd className="pos-n">{pesos(datos.resumen.fiado)}</dd></div>}
            </dl>
          ) : <p className="rv-bajada" role="status" style={{ margin: 0 }}>{error ? 'Lo de hoy se ve cuando vuelva internet. Mientras, podés vender igual.' : 'Sumando las ventas…'}</p>}
        </Seccion>
        <Seccion titulo="Caja" bajada={base.caja ? `Abierta desde el ${desde(base.caja.abiertaEn)}${base.caja.abiertaPor ? `, por ${base.caja.abiertaPor}` : ''}.` : 'Está cerrada.'}
          acciones={base.caja ? <button type="button" className="rv-btn rv-btn--sm" onClick={() => ir('caja')}>Ver caja</button> : <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbrir(true)}>Abrir caja</button>}>{null}</Seccion>
        {filas.length > 0 && (
          <Seccion titulo="Para mirar">
            <div className="rv-lista">
              {filas.map(f => <button key={f.a} type="button" className="pos-fila" onClick={() => ir(f.a)}><b>{f.titulo}</b><small>{f.texto}</small><span className="pos-der pos-n">{f.dato ?? <ChevronRight size={17} aria-hidden />}</span></button>)}
            </div>
          </Seccion>
        )}
      </div>
      {abrir && <AbrirCaja onCerrar={() => setAbrir(false)} onAbierta={() => setAbrir(false)} />}
    </div>
  )
}
