// El modo "con puntos" de la tarjeta de fidelidad: cuántos puntos da cada
// turno, los premios por los que se cambian, la bienvenida y el vencimiento, y
// cómo lo ve el cliente en "Mi turno". Las reglas (y lo que se valida al
// guardar) están en datos/puntos.ts; lo aplica la API.
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import type { ServicioBase } from '@/modules/turnos/datos/agenda'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { ofreceCatalogo } from '@/modules/turnos/datos/catalogo'
import { LIMITES_PUNTOS, diaTxt, puntosTxt, turnosPara, type BorradorPuntos } from '@/modules/turnos/datos/puntos'
import { Elegir, SiNo, Valor, con } from '../configuracion/opciones'
import { Desplegable } from '../configuracion/ui'
import { BotonDibujado } from './dibujos'
import { Bloque, Boton, BotonIcono, VistaCliente } from './ui'

const soloNumeros = (t: string) => t.replace(/\D/g, '').slice(0, 7)
const num = (t: string) => Number(t) || 0
const PUNTOS = [{ id: 1, label: 'puntos' }]
let vuelta = 0
/** Un id corto, único en la lista: `crypto.randomUUID` no existe en un subdominio por http (desarrollo). */
const idNuevo = () => `p${Date.now().toString(36)}${(vuelta++).toString(36)}`

function CampoPuntos({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string }) {
  return <input aria-label={label} className="rv-input rv-num" inputMode="numeric" value={value} placeholder={placeholder} onChange={e => onChange(soloNumeros(e.target.value))} style={{ width: 104, flex: 'none' }} />
}

export function PuntosConfig({ b, poner, servicios, rubro, avisar }: {
  b: BorradorPuntos; poner: (c: Partial<BorradorPuntos>) => void; servicios: ServicioBase[]; rubro: RubroTurnos
  avisar?: (titulo: string, descripcion?: string) => void
}) {
  const origen = useOrigenTurnos()
  const catalogo = origen.tipo === 'api' && ofreceCatalogo(rubro) ? origen.catalogo : undefined
  const [productos, setProductos] = useState<string[] | null>(null)
  const lleno = b.premios.length >= LIMITES_PUNTOS.premios
  const cambiar = (id: string, c: Partial<BorradorPuntos['premios'][number]>) => poner({ premios: b.premios.map(p => (p.id === id ? { ...p, ...c } : p)) })
  const agregar = (nombre = '') => poner({ premios: [...b.premios, { id: idNuevo(), nombre: nombre.slice(0, LIMITES_PUNTOS.nombre), puntos: '' }] })
  const traer = async () => {
    try {
      const lista = (await catalogo!.leer()).productos.map(p => p.nombre)
      if (!lista.length) return avisar?.('Tu catálogo está vacío', 'Cargá los productos en Avanzado → Catálogo online, o escribí el premio a mano.')
      setProductos(lista)
    } catch (e) {
      avisar?.('No pudimos leer tu catálogo', e instanceof Error ? e.message : 'Probá de nuevo en un rato.')
    }
  }
  const libres = (productos ?? []).filter(n => !b.premios.some(p => p.nombre.trim().toLowerCase() === n.trim().toLowerCase()))

  return (
    <>
      <Bloque>
        <Valor nombre="¿Cuántos puntos da un turno?" valor={num(b.porTurno)} opciones={con([50, 100, 200], String)} unidades={PUNTOS} min={0} max={LIMITES_PUNTOS.porTurno[1]} onChange={n => poner({ porTurno: String(n) })} />
        {servicios.length > 0 && <>
          <SiNo nombre="¿Algún servicio da otra cantidad?" on={b.servicios !== null} onChange={v => poner({ servicios: v ? {} : null })} ayuda={b.servicios !== null ? 'Con 0, ese servicio no suma.' : undefined} />
          <Desplegable abierto={b.servicios !== null}>
            <ul className="tua-lista">
              {servicios.map(s => (
                <li key={s.id} className="tua-item">
                  <b className="tua-crece">{s.nombre}</b>
                  <CampoPuntos label={`Puntos de ${s.nombre}`} value={b.servicios?.[s.id] ?? ''} onChange={v => poner({ servicios: { ...b.servicios, [s.id]: v } })} placeholder={b.porTurno || '0'} />
                </li>
              ))}
            </ul>
          </Desplegable>
        </>}
      </Bloque>

      <Bloque titulo="¿Por qué los cambian?">
        {b.premios.length > 0 && (
          <ul className="tua-lista">
            {b.premios.map((p, i) => {
              const turnos = turnosPara(num(p.puntos), num(b.porTurno))
              return (
                <li key={p.id} className="tua-item" style={{ paddingLeft: 10 }}>
                  <input className="rv-input tua-crece" aria-label={`Nombre del premio ${i + 1}`} value={p.nombre} maxLength={LIMITES_PUNTOS.nombre} placeholder="Ej.: una pomada, un corte" onChange={e => cambiar(p.id, { nombre: e.target.value })} style={{ width: 'auto' }} />
                  <CampoPuntos label={`Puntos que cuesta el premio ${i + 1}`} value={p.puntos} onChange={v => cambiar(p.id, { puntos: v })} placeholder="Puntos" />
                  <span style={{ minWidth: 62 }}>{turnos ? `${turnos} ${turnos === 1 ? 'turno' : 'turnos'}` : ''}</span>
                  <BotonIcono Icon={Trash2} peligro label={`Borrar el premio ${p.nombre || i + 1}`} onClick={() => poner({ premios: b.premios.filter(x => x.id !== p.id) })} />
                </li>
              )
            })}
          </ul>
        )}
        {productos && !lleno && (libres.length > 0
          ? <div className="tur-ops" role="group" aria-label="Elegir un producto del catálogo">{libres.map(n => <button key={n} type="button" className="tur-op" onClick={() => agregar(n)}>{n}</button>)}</div>
          : <p>Ya está todo tu catálogo en la lista.</p>)}
        <div className="tua-acciones">
          <Boton variant="outline" icon={<Plus size={15} aria-hidden />} disabled={lleno} onClick={() => agregar()}>Agregar premio</Boton>
          {catalogo && !productos && <Boton variant="ghost" disabled={lleno} onClick={() => void traer()}>Traer del catálogo</Boton>}
        </div>
        <p>{lleno ? `Hasta ${LIMITES_PUNTOS.premios} premios.` : 'Los canjeás vos, desde la ficha de cada persona.'}</p>
      </Bloque>

      <Bloque>
        <Valor nombre="¿Les regalás puntos de bienvenida?" valor={num(b.bienvenida)} opciones={con([0, 50, 100], n => (n ? String(n) : 'No'))} unidades={PUNTOS} min={1} max={LIMITES_PUNTOS.bienvenida[1]} onChange={n => poner({ bienvenida: n ? String(n) : '' })}
          ayuda={num(b.bienvenida) ? 'Una sola vez, con el primer turno atendido.' : undefined} />
      </Bloque>
      <Bloque>
        <Elegir nombre="¿Cuándo vencen?" valor={b.venceMeses} opciones={[{ id: 6, label: 'A los 6 meses' }, { id: 12, label: 'Al año' }, { id: 0, label: 'Nunca' }]} onChange={v => poner({ venceMeses: v })}
          ayuda={b.venceMeses ? 'Un mes antes le avisamos por correo.' : undefined} />
      </Bloque>
    </>
  )
}

/** Cómo lo ve la persona en el enlace de su turno, con un saldo de ejemplo. */
export function PreviewPuntos({ b, rubro }: { b: BorradorPuntos; rubro: RubroTurnos }) {
  const porTurno = num(b.porTurno)
  const saldo = porTurno * 3
  const premios = b.premios.filter(p => p.nombre.trim() && num(p.puntos) > 0).map(p => ({ ...p, n: num(p.puntos) })).sort((x, y) => x.n - y.n).slice(0, 4)
  return (
    <VistaCliente rubro={rubro} titulo={<span className="rv-num">Tenés {saldo.toLocaleString('es-AR')} puntos</span>}
      bajada={<>Con este turno sumás {puntosTxt(porTurno)}.{b.venceMeses > 0 && <> Los primeros vencen el {diaTxt(`${new Date().getFullYear() + 1}-06-15`)}.</>}</>}
      nota="Lo ven en el link de su turno, con su saldo. Suman los que marcás como atendidos.">
      <span style={{ display: 'grid', gap: 8 }}>
        {premios.length === 0 && <span className="tua-caja">Acá aparecen tus premios.</span>}
        {premios.map(p => (
          <span key={p.id} className="tua-caja">
            <span className="tua-entre"><b style={{ overflowWrap: 'anywhere' }}>{p.nombre}</b>
              {saldo >= p.n ? <span style={{ fontWeight: 600, color: 'var(--chip-primary-fg)' }}>Te alcanza</span> : <span className="rv-num">Te faltan {(p.n - saldo).toLocaleString('es-AR')}</span>}</span>
          </span>
        ))}
      </span>
      <span style={{ display: 'block', marginTop: 20 }}><BotonDibujado>Reservar mi próximo turno</BotonDibujado></span>
    </VistaCliente>
  )
}
