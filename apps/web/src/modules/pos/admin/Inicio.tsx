// Lo primero que ve quien administra: cómo viene el día y qué hay para hacer. Quien solo vende entra directo a Vender.
import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { Seccion } from '@/design-system/reservas/piezas'
import { posApi, type Reporte } from '../datos/api'
import { pesos, sumar } from '../datos/plata'
import type { Base } from '../datos/tipos'
import { porVencer } from '../datos/mercaderia'
import { stockEnTexto } from '../datos/medida'
import { nombreCompleto } from '../datos/producto'
import { diaDeHoy } from '../datos/promos'
import { AbrirCaja } from './Caja'
import { paraHoy } from './Documentos'
import { leFalta } from './Productos'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { Cifras, Encabezado, Miniatura } from './Cabeza'

/** «desde las 8:02», o «desde el lunes a las 8:02» si quedó de otro día. */
const desde = (iso: string) => {
  const d = new Date(iso)
  const hora = d.toLocaleTimeString('es-AR', { hour: 'numeric', minute: '2-digit', hour12: false })
  return d.toDateString() === new Date().toDateString() ? `desde las ${hora}` : `desde el ${d.toLocaleDateString('es-AR', { weekday: 'long' })} a las ${hora}`
}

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

const cuantos = (p: Reporte['productos'][number]) => (p.unidad ? stockEnTexto(p.cantidad, p.unidad) : `${p.cantidad} u.`)

/** De la primera hora con ventas a la última, sin saltear las que no vendieron. */
export function horasDe(horas: { hora: number; total: number }[]): { hora: number; total: number }[] {
  const con = horas.filter(h => h.total > 0).map(h => h.hora)
  if (!con.length) return []
  const [de, a] = [Math.min(...con), Math.max(...con)]
  const total = new Map(horas.map(h => [h.hora, h.total]))
  return Array.from({ length: a - de + 1 }, (_, i) => ({ hora: de + i, total: total.get(de + i) ?? 0 }))
}
/** Cuánto más o menos se vendió que el mismo día de la semana pasada, hasta esta misma hora. `hora` va con los minutos: 16,5 es 16:30, y de las 16 cuenta la mitad. null: no hay con qué comparar. */
export function contraLaSemanaPasada(hoy: number, pasada: Reporte | null | undefined, hora: number): number | null {
  const antes = sumar(...(pasada?.horas ?? []).map(h => h.total * Math.min(1, Math.max(0, hora - h.hora))))
  return antes > 0 && hoy > 0 ? Math.round((hoy / antes - 1) * 100) : null
}

export default function Inicio({ ir }: { ir: (vista: string) => void }) {
  const { base, tiene, quien, puede } = usePos()
  const ahora = new Date()
  const dia = diaDeHoy(ahora).fecha
  const semana = new Date(ahora)
  semana.setDate(semana.getDate() - 7)
  const pasado = diaDeHoy(semana).fecha
  const { datos: r, error } = useTraer(() => posApi.reporte(dia, dia), `${dia}:${base.servidor}`)
  const anterior = useTraer(() => posApi.reporte(pasado, pasado), pasado).datos
  const conVencimientos = tiene('venc') && puede('productos')
  const vencen = useTraer(() => (conVencimientos ? posApi.vencimientos() : Promise.resolve([])), `${conVencimientos}:${base.servidor}`).datos
  const pronto = porVencer(vencen ?? [])
  const encargos = paraHoy(base.documentos)
  const [abrir, setAbrir] = useState(false)
  const pasos = primerosPasos(base)
  const empezando = pasos.some(p => !p.hecho)
  const faltan = base.productos.filter(leFalta)
  const deben = base.clientes.filter(c => c.saldo > 0)
  const nombres = (l: string[]) => (l.length <= 2 ? l.join(' y ') : `${l.slice(0, 2).join(', ')} y ${l.length - 2} más`)
  const tareas = [
    ...(!base.caja && !empezando ? [{ a: 'caja', titulo: 'Abrir la caja', texto: 'Está cerrada.', b: 'Abrir', hacer: () => setAbrir(true) }] : []),
    ...(encargos ? [{ a: 'encargos', titulo: encargos === 1 ? 'Entregar un encargo' : `Entregar ${encargos} encargos`, texto: 'Son para hoy.' }] : []),
    ...(pronto.length ? [{ a: 'vencimientos', titulo: 'Mirar lo que vence pronto', texto: `${nombres(pronto.map(v => v.nombre))}.` }] : []),
    ...(faltan.length && puede('productos') ? [{ a: 'stock', titulo: faltan.length === 1 ? 'Reponer un producto' : `Reponer ${faltan.length} productos`, texto: `${nombres(faltan.map(nombreCompleto))}.` }] : []),
    ...(deben.length ? [{ a: 'clientes', titulo: 'Cobrar lo fiado', texto: `Te deben ${pesos(sumar(...deben.map(c => c.saldo)))}${deben.length === 1 ? `: ${deben[0].nombre}.` : ` entre ${deben.length} clientes.`}` }] : []),
  ]
  const contra = r ? contraLaSemanaPasada(r.total, anterior, ahora.getHours() + ahora.getMinutes() / 60) : null
  const horas = horasDe(r?.horas ?? [])
  const mejor = horas.reduce<{ hora: number; total: number } | null>((m, h) => (!m || h.total > m.total ? h : m), null)
  const fecha = ahora.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, l => l.toUpperCase())
  return (
    <div className="rv-pagina">
      <Encabezado titulo={quien.nombre ? `Hola, ${quien.nombre.split(' ')[0]}` : 'Inicio'} bajada={`${fecha}. La caja está ${base.caja ? `abierta ${desde(base.caja.abiertaEn)}` : 'cerrada'}.`}
        acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => ir('vender')}>Vender</button>} />
      <div className="rv-pila">
        {empezando && (
          <Seccion titulo="Para empezar">
            <ol className="pos-pasos">
              {pasos.map(p => (
                <li key={p.a}>
                  <button type="button" className="pos-fila" onClick={() => (p.a === 'caja' && !p.hecho ? setAbrir(true) : ir(p.a))} data-hecho={p.hecho}>
                    <span><b>{p.titulo}</b><small>{p.hecho ? 'Listo' : p.texto}</small></span>
                    {p.hecho ? <Check size={18} aria-hidden /> : <ChevronRight size={17} aria-hidden />}
                  </button>
                </li>
              ))}
            </ol>
          </Seccion>
        )}
        {error && !r ? <p className="rv-bajada" role="status" style={{ margin: 0 }}>Los números se ven cuando vuelva internet. Mientras, podés vender igual.</p> : (
          <Cifras de={[
            { valor: r ? pesos(r.total) : '…', que: !r ? 'vendiste hoy' : r.ventas ? `vendiste hoy, en ${r.ventas} ${r.ventas === 1 ? 'venta' : 'ventas'}` : 'Hoy todavía no vendiste' },
            !!r?.ventas && r.ganancia !== null && { valor: pesos(r.ganancia), que: 'ganaste, antes de los gastos' },
            contra !== null && { valor: contra ? `${contra > 0 ? '+' : ''}${contra} %` : 'Igual', que: `que el ${semana.toLocaleDateString('es-AR', { weekday: 'long' })} pasado a esta hora` },
          ]} />
        )}
        <div className="pos-mitades">
          <Seccion titulo="Para hacer hoy">
            {tareas.length ? (
              <div className="rv-lista">
                {tareas.map(t => <button key={t.a} type="button" className="pos-fila" onClick={() => ('hacer' in t && t.hacer ? t.hacer() : ir(t.a))}><b>{t.titulo}</b><small>{t.texto}</small><span className="pos-der pos-enlace-texto">{'b' in t ? t.b : 'Ver'}</span></button>)}
              </div>
            ) : <p className="rv-bajada" style={{ margin: 0 }}>Nada pendiente.</p>}
          </Seccion>
          {!!r?.ventas && <div className="rv-pila">
            {horas.length > 1 && mejor && (
              <Seccion titulo="Ventas por hora" acciones={<button type="button" className="pos-enlace" onClick={() => ir('reportes')}>Ver reportes</button>}>
                <div className="pos-horas" role="img" aria-label={`La hora con más ventas fue las ${mejor.hora}, con ${pesos(mejor.total)}`}>
                  {horas.map(h => <i key={h.hora} data-mas={h === mejor || undefined} style={{ height: `${(h.total / mejor.total) * 100}%` }} title={`${h.hora} h: ${pesos(h.total)}`} />)}
                </div>
                <div className="pos-horas-pie"><span>{horas[0].hora} h</span><b>A las {mejor.hora} vendiste más: {pesos(mejor.total)}</b><span>{horas.at(-1)!.hora} h</span></div>
              </Seccion>
            )}
            {r.productos.length > 0 && (
              <Seccion titulo="Lo que más salió">
                <ul className="pos-top">
                  {r.productos.slice(0, 5).map((p, i) => <li key={i}><Miniatura foto={base.productos.find(x => x.id === p.id)?.foto} nombre={p.nombre} /><span>{nombreCompleto(p)}</span><small className="pos-n">{cuantos(p)}</small></li>)}
                </ul>
              </Seccion>
            )}
          </div>}
        </div>
      </div>
      {abrir && <AbrirCaja onCerrar={() => setAbrir(false)} onAbierta={() => setAbrir(false)} />}
    </div>
  )
}
