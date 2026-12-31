// Lo primero que ve quien administra: cómo viene el día y qué hay para hacer. Quien solo vende entra directo a Vender.
import { useState } from 'react'
import { Banknote, CalendarRange, Check, ChevronRight, CircleAlert, NotebookPen, Receipt } from 'lucide-react'
import { Barras, Encabezado, Kpi, Seccion } from '@/design-system/reservas/piezas'
import { posApi, type Reporte } from '../datos/api'
import { nombreMedio, pesos, sumar } from '../datos/plata'
import type { Base } from '../datos/tipos'
import { porVencer } from '../datos/mercaderia'
import { stockEnTexto } from '../datos/medida'
import { nombreCompleto } from '../datos/producto'
import { AbrirCaja } from './Caja'
import { paraHoy } from './Documentos'
import { leFalta } from './Productos'
import { barrasDe, fechasDe } from './Reportes'
import { Partes } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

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

const enBarra = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')
const cuantos = (p: Reporte['productos'][number]) => (p.unidad ? stockEnTexto(p.cantidad, p.unidad) : `${p.cantidad} u.`)

export default function Inicio({ ir }: { ir: (vista: string) => void }) {
  const { base, tiene, quien, puede } = usePos()
  const { desde: primero, hasta: dia } = fechasDe('semana')
  const { datos, error } = useTraer(() => posApi.ventas(dia, 1), `${dia}:${base.servidor}`)
  const semana = useTraer(() => posApi.reporte(primero, dia), `${primero}:${dia}:${base.servidor}`)
  const conVencimientos = tiene('venc') && puede('productos')
  const vencen = useTraer(() => (conVencimientos ? posApi.vencimientos() : Promise.resolve([])), `${conVencimientos}:${base.servidor}`).datos
  const pronto = porVencer(vencen ?? []).length
  const encargos = paraHoy(base.documentos)
  const [abrir, setAbrir] = useState(false)
  const pasos = primerosPasos(base)
  const empezando = pasos.some(p => !p.hecho)
  const faltan = base.productos.filter(leFalta).length
  const deben = base.clientes.filter(c => c.saldo > 0)
  const r = semana.datos
  const barras = r ? barrasDe(r) : []
  const dias = r ? barras.map((b, i) => { const d = new Date(`${r.desde}T12:00:00`); d.setDate(d.getDate() + i); return { ...b, rotulo: i === barras.length - 1 ? 'hoy' : enBarra(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`) } }) : []
  const ayer = barras.at(-2)?.valor
  const filas = [
    ...(encargos ? [{ a: 'encargos', titulo: 'Encargos para hoy', texto: encargos === 1 ? 'Hay uno para entregar' : `Hay ${encargos} para entregar` }] : []),
    ...(pronto ? [{ a: 'vencimientos', titulo: 'Vence pronto', texto: pronto === 1 ? 'Un producto está por vencer' : `${pronto} productos están por vencer` }] : []),
    ...(faltan && puede('productos') ? [{ a: 'stock', titulo: 'Para reponer', texto: faltan === 1 ? 'Un producto llegó al mínimo' : `${faltan} productos llegaron al mínimo` }] : []),
    ...(deben.length ? [{ a: 'clientes', titulo: 'Te deben', texto: `${pesos(sumar(...deben.map(c => c.saldo)))}, ${deben.length === 1 ? deben[0].nombre : `entre ${deben.length} clientes`}` }] : []),
  ]
  const espera = error ? '—' : '…'
  return (
    <div className="rv-pagina">
      <Encabezado titulo={quien.nombre ? `Hola, ${quien.nombre.split(' ')[0]}` : 'Inicio'} bajada={new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, l => l.toUpperCase())}
        acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => ir('vender')}>Vender</button>} />
      <div className="rv-pila">
        {empezando && (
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
        {error && !datos && <p className="rv-bajada" role="status" style={{ margin: 0 }}>Los números se ven cuando vuelva internet. Mientras, podés vender igual.</p>}
        <div className="rv-kpis">
          <Kpi label="Vendido hoy" valor={datos ? pesos(datos.resumen.total) : espera} Icon={Banknote} nota={ayer === undefined ? undefined : `Ayer, ${pesos(ayer)}`} />
          <Kpi label="Ventas de hoy" valor={datos ? datos.resumen.ventas : espera} Icon={Receipt} nota={datos?.resumen.ventas ? `${pesos(datos.resumen.total / datos.resumen.ventas)} cada una` : undefined} i={1} />
          <Kpi label="Últimos 7 días" valor={r ? pesos(r.total) : semana.error ? '—' : '…'} Icon={CalendarRange} nota={r?.ganancia ? `Ganaste ${pesos(r.ganancia)}` : undefined} i={2} />
          {deben.length > 0 ? <Kpi label="Te deben" valor={pesos(sumar(...deben.map(c => c.saldo)))} Icon={NotebookPen} tono="aviso" nota={deben.length === 1 ? deben[0].nombre : `${deben.length} clientes`} i={3} />
            : <Kpi label="Para reponer" valor={faltan} Icon={CircleAlert} tono={faltan ? 'aviso' : 'ok'} nota={faltan ? 'llegaron al mínimo' : 'no falta nada'} i={3} />}
        </div>
        <div className="pos-dos-cols">
          <div className="rv-pila">
            <Seccion titulo="Cómo viene la semana" acciones={<button type="button" className="rv-btn rv-btn--sm" onClick={() => ir('reportes')}>Ver reportes</button>}>
              {r ? r.total > 0 ? <Barras datos={dias} formato={pesos} label="Vendido en cada día" /> : <p className="rv-bajada" style={{ margin: 0 }}>Cuando vendas, acá se ve cuánto entró cada día.</p>
                : <p className="rv-bajada" role="status" style={{ margin: 0 }}>{semana.error ? 'Se ve con internet.' : 'Sumando las ventas…'}</p>}
            </Seccion>
            {r && r.productos.length > 0 && (
              <Seccion titulo="Lo que más se vende" bajada="En los últimos 7 días.">
                <Partes formato={pesos} partes={r.productos.slice(0, 6).map(p => ({ nombre: nombreCompleto(p), total: p.total, nota: cuantos(p) }))} />
              </Seccion>
            )}
          </div>
          <div className="rv-pila">
            <Seccion titulo="Caja" bajada={base.caja ? `Abierta desde el ${desde(base.caja.abiertaEn)}${base.caja.abiertaPor ? `, por ${base.caja.abiertaPor}` : ''}.` : 'Está cerrada.'}
              acciones={base.caja ? <button type="button" className="rv-btn rv-btn--sm" onClick={() => ir('caja')}>Ver caja</button> : <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbrir(true)}>Abrir caja</button>}>{null}</Seccion>
            {filas.length > 0 && (
              <Seccion titulo="Para mirar">
                <div className="rv-lista">
                  {filas.map(f => <button key={f.a} type="button" className="pos-fila" onClick={() => ir(f.a)}><b>{f.titulo}</b><small>{f.texto}</small><span className="pos-der"><ChevronRight size={17} aria-hidden /></span></button>)}
                </div>
              </Seccion>
            )}
            {datos && datos.resumen.ventas > 0 && (
              <Seccion titulo="Cómo pagaron hoy" acciones={<button type="button" className="rv-btn rv-btn--sm" onClick={() => ir('ventas')}>Ver ventas</button>}>
                <Partes formato={pesos} partes={[...datos.resumen.porMedio.map(m => ({ nombre: nombreMedio(m.metodo), total: m.monto })), ...(datos.resumen.fiado > 0 ? [{ nombre: 'Fiado', total: datos.resumen.fiado }] : [])]} />
              </Seccion>
            )}
          </div>
        </div>
      </div>
      {abrir && <AbrirCaja onCerrar={() => setAbrir(false)} onAbierta={() => setAbrir(false)} />}
    </div>
  )
}
