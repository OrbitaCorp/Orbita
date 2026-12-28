// Membresías y abonos: planes mensuales (N turnos por semana o pase libre)
// con renovación automática. Sirve para lo que se repite todas las semanas:
// sesiones de kinesio, de electroestimulación o de estética. Es una muestra: no guarda.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Elegir, SiNo, Valor, con } from '../configuracion/opciones'
import { ars, planesDe, type PlanMembresia } from './datosAvanzado'
import { BotonDibujado } from './dibujos'
import { Bloque, Boton, CampoLibre, ShellFuncion, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

const turnosTxt = (n: number) => (n === 0 ? 'Turnos sin límite' : `${n} ${n === 1 ? 'turno' : 'turnos'} por semana`)

export default function Membresias(p: PropsFuncion) {
  const { rubro } = p
  const [planes, setPlanes] = useState<PlanMembresia[]>(() => planesDe(rubro))
  const [sel, setSel] = useState('m2')
  const [siguiente, setSiguiente] = useState(4)
  const [renueva, setRenueva] = useState(true)
  const [diaCobro, setDiaCobro] = useState('1')
  const [pausa, setPausa] = useState(15)

  const plan = planes.find(x => x.id === sel) ?? planes[0]
  const editar = (c: Partial<PlanMembresia>) => setPlanes(l => l.map(x => (x.id === plan.id ? { ...x, ...c } : x)))
  const agregar = () => {
    const id = `m${siguiente}`
    setSiguiente(n => n + 1)
    setPlanes(l => [...l, { id, nombre: 'Plan nuevo', porSemana: 1, precio: 20000 }])
    setSel(id)
  }

  return (
    <ShellFuncion {...p} preview={
      <VistaCliente rubro={rubro} titulo="Elegí tu plan" bajada={renueva ? 'Se renueva solo y lo cancelás cuando quieras.' : 'Lo pagás mes a mes.'}>
        <span style={{ display: 'grid', gap: 10 }}>
          {planes.map(x => (
            <span key={x.id} className="tua-caja" style={x.id === plan.id ? { boxShadow: 'inset 0 0 0 2px var(--color-primary)' } : undefined}>
              <span className="tua-entre"><span><b style={{ display: 'block', fontSize: 16, overflowWrap: 'anywhere' }}>{x.nombre || 'Sin nombre'}</b>{turnosTxt(x.porSemana)}</span><span className="tua-monto">{ars(x.precio)}</span></span>
            </span>
          ))}
        </span>
        <span style={{ display: 'block', marginTop: 20 }}><BotonDibujado>Elegir este plan</BotonDibujado></span>
      </VistaCliente>
    }>
      <Bloque titulo="Tus planes" accion={<Boton variant="ghost" size="sm" icon={<Plus size={15} aria-hidden />} onClick={agregar}>Agregar</Boton>}>
        <div className="tua-lista">
          {planes.map(x => (
            <button key={x.id} type="button" className="tua-item" aria-pressed={x.id === plan.id} onClick={() => setSel(x.id)}>
              <span className="tua-crece"><b>{x.nombre || 'Sin nombre'}</b>{turnosTxt(x.porSemana)}</span><span className="rv-num">{ars(x.precio)}</span>
            </button>
          ))}
        </div>
      </Bloque>

      <Bloque titulo="Cambiar plan" accion={planes.length > 1 && <Boton variant="ghost" size="sm" onClick={() => setPlanes(l => l.filter(x => x.id !== plan.id))}>Borrarlo</Boton>}>
        <div className="tua-2">
          <CampoLibre label="Nombre" htmlFor="tua-mem-nombre"><input id="tua-mem-nombre" className="rv-input" value={plan.nombre} maxLength={40} onChange={e => editar({ nombre: e.target.value })} /></CampoLibre>
          <CampoLibre label="Precio por mes" htmlFor="tua-mem-precio">
            <span className="rv-con-prefijo"><i>$</i><input id="tua-mem-precio" className="rv-input rv-num" inputMode="numeric" value={plan.precio || ''} onChange={e => editar({ precio: Number(e.target.value.replace(/\D/g, '').slice(0, 9)) })} /></span>
          </CampoLibre>
        </div>
        <Elegir nombre="Turnos por semana" valor={plan.porSemana} opciones={con([1, 2, 3, 5, 0], n => (n ? String(n) : 'Sin límite'))} onChange={porSemana => editar({ porSemana })} />
      </Bloque>

      <Bloque><SiNo nombre="¿Se renueva solo?" on={renueva} onChange={setRenueva} /></Bloque>
      <Bloque><Elegir nombre="¿Qué día se cobra?" valor={diaCobro} opciones={[{ id: '1', label: 'El 1' }, { id: '10', label: 'El 10' }, { id: 'alta', label: 'El día que se anotó' }]} onChange={setDiaCobro} /></Bloque>
      <Bloque><Valor nombre="¿Lo pueden pausar?" ayuda="Por vacaciones o una lesión, sin perder lo pagado." valor={pausa} opciones={con([0, 7, 15, 30], n => (n ? `${n} días al año` : 'No'))} unidades={[{ id: 1, label: 'días' }]} min={1} max={180} onChange={setPausa} /></Bloque>
    </ShellFuncion>
  )
}
