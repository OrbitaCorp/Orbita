// Precios por horario: descuento en las franjas flojas (o recargo en las de
// pico) para repartir la demanda. El mapa de ocupación de ejemplo ayuda a ver
// dónde conviene; la vista previa muestra los horarios con su precio final. Es una muestra: no guarda.
import { useState, type CSSProperties } from 'react'
import { Plus } from 'lucide-react'
import { DIAS_CORTOS } from '@/modules/turnos/datos'
import { Elegir, con } from '../configuracion/opciones'
import { FRANJAS_INICIALES, FRANJAS_OCUPACION, OCUPACION, ars, type Franja } from './datosAvanzado'
import { BotonDibujado, servicioDe } from './dibujos'
import { Bloque, Boton, CampoLibre, ShellFuncion, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

const DIAS = ['Lun a vie', 'Lun a jue', 'Sábados', 'Todos los días']
const HORARIOS = ['09:00', '10:00', '11:00', '13:00', '14:30', '16:00', '18:00', '19:30']
const ajusteTxt = (n: number) => `${Math.abs(n)}% ${n < 0 ? 'menos' : 'más'}`
/** ¿La franja vale un lunes a esta hora? (la vista previa muestra un lunes) */
const valeLunes = (f: Franja, hora: string) => f.dias !== 'Sábados' && hora >= f.desde && hora < f.hasta

export default function PreciosHorario(p: PropsFuncion) {
  const [franjas, setFranjas] = useState<Franja[]>(FRANJAS_INICIALES)
  const [sel, setSel] = useState('f1')
  const [siguiente, setSiguiente] = useState(5)
  const base = servicioDe(p.rubro, [])
  const f = franjas.find(x => x.id === sel)
  const editar = (c: Partial<Franja>) => setFranjas(l => l.map(x => (x.id === sel ? { ...x, ...c } : x)))
  const agregar = () => {
    const id = `f${siguiente}`
    setSiguiente(n => n + 1)
    setFranjas(l => [...l, { id, dias: 'Lun a vie', desde: '12:00', hasta: '14:00', ajuste: -10 }])
    setSel(id)
  }

  return (
    <ShellFuncion {...p} preview={
      <VistaCliente rubro={p.rubro} titulo="Elegí el horario" bajada={`${base.nombre}, un lunes`}>
        <span className="tua-horas">
          {HORARIOS.map(h => {
            const ajuste = franjas.find(x => valeLunes(x, h))?.ajuste ?? 0
            return <span key={h} className="tua-hora" data-menos={ajuste < 0}><b className="rv-num">{h}</b><span className="rv-num">{ars(Math.round(base.precio * (1 + ajuste / 100) / 100) * 100)}</span></span>
          })}
        </span>
        <span style={{ display: 'block', marginTop: 20 }}><BotonDibujado>Reservar</BotonDibujado></span>
      </VistaCliente>
    }>
      <Bloque titulo="¿Dónde te sobra lugar?">
        <div style={{ overflowX: 'auto' }}>
          <table className="tua-mapa">
            <caption className="rv-sr">Ocupación por día y franja horaria, en porcentaje, con datos de ejemplo</caption>
            <thead><tr><th />{FRANJAS_OCUPACION.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>
              {OCUPACION.map((fila, d) => (
                <tr key={d}>
                  <th scope="row">{DIAS_CORTOS[d]}</th>
                  {fila.map((v, h) => <td key={h} style={{ ['--p' as string]: `${v * 0.55}%` } as CSSProperties}>{v === 0 ? '' : `${v}%`}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloque>

      <Bloque titulo="Horarios con otro precio" accion={<Boton variant="ghost" size="sm" icon={<Plus size={15} aria-hidden />} onClick={agregar}>Agregar</Boton>}>
        {franjas.length === 0 ? <p>Todos los horarios salen lo mismo.</p> : (
          <div className="tua-lista">
            {franjas.map(x => (
              <button key={x.id} type="button" className="tua-item" aria-pressed={x.id === sel} onClick={() => setSel(x.id)}>
                <span className="tua-crece"><b>{x.dias}</b>De {x.desde} a {x.hasta}</span><span className="rv-num">{ajusteTxt(x.ajuste)}</span>
              </button>
            ))}
          </div>
        )}
      </Bloque>

      {f && (
        <Bloque titulo="Cambiar horario" accion={<Boton variant="ghost" size="sm" onClick={() => setFranjas(l => l.filter(x => x.id !== f.id))}>Borrarlo</Boton>}>
          <Elegir nombre="Días" valor={f.dias} opciones={DIAS.map(d => ({ id: d, label: d }))} onChange={dias => editar({ dias })} />
          <div className="tua-2">
            <CampoLibre label="Desde" htmlFor="tua-ph-desde"><input id="tua-ph-desde" type="time" className="rv-input rv-num" value={f.desde} onChange={e => editar({ desde: e.target.value })} /></CampoLibre>
            <CampoLibre label="Hasta" htmlFor="tua-ph-hasta"><input id="tua-ph-hasta" type="time" className="rv-input rv-num" value={f.hasta} onChange={e => editar({ hasta: e.target.value })} /></CampoLibre>
          </div>
          {f.hasta <= f.desde && <p role="alert" className="rv-error">El “hasta” tiene que ser más tarde que el “desde”.</p>}
          <Elegir nombre="Precio" valor={f.ajuste} opciones={con([-25, -20, -15, -10, 10, 15, 20], ajusteTxt)} onChange={ajuste => editar({ ajuste })} />
        </Bloque>
      )}
    </ShellFuncion>
  )
}
