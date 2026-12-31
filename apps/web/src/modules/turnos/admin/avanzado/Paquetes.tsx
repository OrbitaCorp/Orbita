// Paquetes y bonos: packs de sesiones que el cliente paga por adelantado y se
// van descontando solos con cada turno. La vista previa muestra el pack en
// venta y, abajo, cómo ve el cliente su pack en curso. Es una muestra: no guarda.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Barra } from '../piezasPanel'
import { pluralCliente } from '../Clientes'
import { Elegir, SiNo, Valor, con } from '../configuracion/opciones'
import { USOS_PAQUETE, ars, paquetesDe, redondear, serviciosVendibles, tiempoTxt, type Paquete } from './datosAvanzado'
import { BotonDibujado, Tramos } from './dibujos'
import { Bloque, Boton, CampoLibre, ShellFuncion, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

const venceTxt = (d: number) => (d === 0 ? 'No vence' : `Vence a los ${tiempoTxt(d)}`)

export default function Paquetes(p: PropsFuncion) {
  const { rubro } = p
  const vendibles = serviciosVendibles(rubro)
  const [paquetes, setPaquetes] = useState<Paquete[]>(() => paquetesDe(rubro))
  const [siguiente, setSiguiente] = useState(1)
  // Lo que se está armando. `verId` = 'borrador': es lo que se ve en grande.
  const [verId, setVerId] = useState('p1')
  const [nuevo, setNuevo] = useState({ servicio: vendibles[0].nombre, sesiones: 8, precio: '', vence: 90 })
  const [compartir, setCompartir] = useState(false)
  const [avisos, setAvisos] = useState(true)

  const precioServicio = (nombre: string) => vendibles.find(s => s.nombre === nombre)?.precio ?? vendibles[0].precio
  const sugerido = redondear(precioServicio(nuevo.servicio) * nuevo.sesiones * 0.88)
  const borrador: Paquete = { ...nuevo, id: 'borrador', precio: Number(nuevo.precio) || sugerido, vendidos: 0 }
  const visto = verId === 'borrador' ? borrador : paquetes.find(x => x.id === verId) ?? paquetes[0] ?? borrador
  const poner = (c: Partial<typeof nuevo>) => { setNuevo(x => ({ ...x, ...c })); setVerId('borrador') }
  const agregar = () => {
    const id = `n${siguiente}`
    setSiguiente(n => n + 1)
    setPaquetes(l => [...l, { ...borrador, id }])
    setVerId(id)
    setNuevo(x => ({ ...x, precio: '' }))
  }

  return (
    <ShellFuncion {...p} preview={<Preview p={visto} suelto={precioServicio(visto.servicio) * visto.sesiones} rubro={rubro} />}>
      <Bloque titulo="Tus paquetes" accion={paquetes.some(x => x.id === verId) && <Boton variant="ghost" size="sm" onClick={() => { setPaquetes(l => l.filter(x => x.id !== verId)); setVerId('') }}>Borrar el elegido</Boton>}>
        {paquetes.length === 0 ? <p>Todavía no armaste ninguno.</p> : (
          <div className="tua-lista">
            {paquetes.map(x => (
              <button key={x.id} type="button" className="tua-item" aria-pressed={verId === x.id} onClick={() => setVerId(x.id)}>
                <span className="tua-crece"><b>{x.sesiones} de {x.servicio}</b>{venceTxt(x.vence)}</span>
                <span className="rv-num">{ars(x.precio)}</span>
              </button>
            ))}
          </div>
        )}
      </Bloque>

      <Bloque titulo="Nuevo paquete">
        <Elegir nombre="Servicio" valor={nuevo.servicio} opciones={vendibles.map(s => ({ id: s.nombre, label: s.nombre }))} onChange={servicio => poner({ servicio })} />
        <Valor nombre="Sesiones" valor={nuevo.sesiones} opciones={con([4, 6, 8, 10], String)} unidades={[{ id: 1, label: 'sesiones' }]} min={2} max={50} onChange={sesiones => poner({ sesiones })} />
        <Elegir nombre="Vence" valor={nuevo.vence} opciones={con([60, 90, 120, 180, 0], d => (d ? tiempoTxt(d) : 'Nunca'))} onChange={vence => poner({ vence })} />
        <CampoLibre label="Precio del paquete" htmlFor="tua-paq-precio" ayuda={`Suelto serían ${ars(precioServicio(nuevo.servicio) * nuevo.sesiones)}.`} style={{ maxWidth: 260 }}>
          <span className="rv-con-prefijo"><i>$</i><input id="tua-paq-precio" className="rv-input rv-num" inputMode="numeric" placeholder={String(sugerido)} value={nuevo.precio} onChange={e => poner({ precio: e.target.value.replace(/\D/g, '').slice(0, 9) })} /></span>
        </CampoLibre>
        <div className="tua-acciones"><Boton variant="outline" icon={<Plus size={15} aria-hidden />} onClick={agregar}>Agregar paquete</Boton></div>
      </Bloque>

      <Bloque titulo={`${pluralCliente(rubro)} con un paquete`}>
        <ul className="tua-lista">
          {USOS_PAQUETE.map(u => {
            const pk = paquetesDe(rubro).find(x => x.id === u.paquete)!
            return (
              <li key={u.cliente} className="tua-item">
                <span className="tua-crece"><b>{u.cliente}</b>{pk.servicio}</span>
                <span style={{ flex: '0 1 150px', display: 'grid', gap: 7, paddingRight: 6 }}>Usó {u.usadas} de {pk.sesiones}<Barra valor={u.usadas / pk.sesiones} label={`Sesiones usadas por ${u.cliente}: ${u.usadas} de ${pk.sesiones}`} /></span>
              </li>
            )
          })}
        </ul>
      </Bloque>

      <Bloque><SiNo nombre="¿Se puede compartir?" ayuda="Por ejemplo, entre dos personas de la misma familia." on={compartir} onChange={setCompartir} /></Bloque>
      <Bloque><SiNo nombre="¿Les avisamos cuando se les termina?" ayuda="Un WhatsApp cuando quedan 2 sesiones, y otro 7 días antes de que venza." on={avisos} onChange={setAvisos} /></Bloque>
    </ShellFuncion>
  )
}

function Preview({ p, suelto, rubro }: { p: Paquete; suelto: number } & Pick<PropsFuncion, 'rubro'>) {
  const usadas = Math.min(3, p.sesiones - 1)
  return <>
    <VistaCliente rubro={rubro} titulo={`${p.sesiones} sesiones de ${p.servicio.toLowerCase()}`} bajada={`${venceTxt(p.vence)}${p.vence ? ' de la compra' : ''}`} nota={null}>
      <span className="tua-entre" style={{ marginBottom: 20 }}><span className="tua-monto" style={{ fontSize: 34, lineHeight: 1.1 }}>{ars(p.precio)}</span>{suelto > p.precio && <span>Ahorrás {ars(suelto - p.precio)}</span>}</span>
      <BotonDibujado>Comprar el paquete</BotonDibujado>
    </VistaCliente>
    <VistaCliente rubro={rubro} chica titulo="Tu paquete" bajada={`Te quedan ${p.sesiones - usadas} de ${p.sesiones}`}><Tramos total={p.sesiones} usados={usadas} /></VistaCliente>
  </>
}
