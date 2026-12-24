// El modo "Puntos y premios" de la tarjeta de fidelidad: cuántos puntos da cada
// turno, los premios por los que se cambian, la bienvenida y el vencimiento, y
// cómo lo ve el cliente en "Mi turno". Las reglas (y lo que se valida al
// guardar) están en datos/puntos.ts; lo aplica la API.
import { useState } from 'react'
import { Clock, Gift, Coins, Plus, Trash2 } from 'lucide-react'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import type { ServicioBase } from '@/modules/turnos/datos/agenda'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { ofreceCatalogo } from '@/modules/turnos/datos/catalogo'
import { LIMITES_PUNTOS, diaTxt, puntosTxt, turnosPara, type BorradorPuntos, type ConfigPuntos } from '@/modules/turnos/datos/puntos'
import { Boton, BotonIcono, BotonVista, CampoLibre, FilaSwitch, SecCard, Segmentado, VistaCliente } from './ui'

const VENCE: { id: ConfigPuntos['venceMeses']; label: string }[] = [{ id: 6, label: 'A los 6 meses' }, { id: 12, label: 'Al año' }, { id: 0, label: 'No vencen' }]
const soloNumeros = (t: string) => t.replace(/\D/g, '').slice(0, 7)
const num = (t: string) => Number(t) || 0
let vuelta = 0
/** Un id corto, único en la lista: `crypto.randomUUID` no existe en un subdominio por http (desarrollo). */
const idNuevo = () => `p${Date.now().toString(36)}${(vuelta++).toString(36)}`

function CampoPuntos({ id, value, onChange, placeholder, label, ancho = 130 }: { id?: string; value: string; onChange: (v: string) => void; placeholder?: string; label?: string; ancho?: number }) {
  return <input id={id} aria-label={label} className="rv-input rv-num" inputMode="numeric" value={value} placeholder={placeholder} onChange={e => onChange(soloNumeros(e.target.value))} style={{ width: ancho, maxWidth: '100%' }} />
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
      <SecCard titulo="Cuántos puntos da un turno" Icon={Coins} bajada="Se suman solos cuando marcás el turno como atendido. Una falta o un turno cancelado no suman.">
        <CampoLibre label="Puntos por turno" htmlFor="tua-pts-turno" style={{ marginBottom: 12 }}>
          <CampoPuntos id="tua-pts-turno" value={b.porTurno} onChange={v => poner({ porTurno: v })} placeholder="100" />
        </CampoLibre>
        <FilaSwitch titulo="Algunos servicios dan otra cantidad" ayuda="Por ejemplo, más puntos por un servicio más caro. Con 0, ese servicio no suma."
          on={b.servicios !== null} onChange={v => poner({ servicios: v ? {} : null })}>
          <div style={{ display: 'grid', gap: 8 }}>
            {servicios.map(s => (
              <label key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13.5, minHeight: 44 }}>
                <span style={{ minWidth: 0 }}>{s.nombre}</span>
                <CampoPuntos value={b.servicios?.[s.id] ?? ''} onChange={v => poner({ servicios: { ...b.servicios, [s.id]: v } })} placeholder={b.porTurno || '0'} ancho={110} />
              </label>
            ))}
            {servicios.length === 0 && <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no cargaste servicios.</p>}
          </div>
        </FilaSwitch>
      </SecCard>

      <SecCard titulo="Los premios" Icon={Gift} bajada="Los cambia tu equipo desde la ficha de cada cliente, cuando se los lleva.">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {b.premios.map((p, i) => {
            const turnos = turnosPara(num(p.puntos), num(b.porTurno))
            return (
              <div key={p.id} className="tua-item">
                <input className="rv-input" aria-label={`Nombre del premio ${i + 1}`} value={p.nombre} maxLength={LIMITES_PUNTOS.nombre} placeholder="Ej.: una pomada, un corte" onChange={e => cambiar(p.id, { nombre: e.target.value })} style={{ flex: '1 1 180px', width: 'auto', minWidth: 0 }} />
                <CampoPuntos label={`Puntos que cuesta el premio ${i + 1}`} value={p.puntos} onChange={v => cambiar(p.id, { puntos: v })} placeholder="Puntos" ancho={96} />
                <small className="rv-num" style={{ flex: '0 0 72px', fontSize: 12, color: 'var(--color-muted)' }}>{turnos ? `${turnos} ${turnos === 1 ? 'turno' : 'turnos'}` : ''}</small>
                <BotonIcono Icon={Trash2} peligro label={`Borrar el premio ${p.nombre || i + 1}`} onClick={() => poner({ premios: b.premios.filter(x => x.id !== p.id) })} />
              </div>
            )
          })}
          {b.premios.length === 0 && <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no cargaste premios.</p>}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <Boton variant="outline" icon={<Plus size={15} aria-hidden />} disabled={lleno} onClick={() => agregar()}>Agregar premio</Boton>
          {catalogo && !productos && <Boton variant="ghost" disabled={lleno} onClick={() => void traer()}>Traer del catálogo</Boton>}
          {productos && (libres.length > 0
            ? (
              <select className="rv-select" aria-label="Elegir un producto del catálogo" value="" disabled={lleno} onChange={e => { if (e.target.value) agregar(e.target.value) }} style={{ width: 'auto', maxWidth: '100%' }}>
                <option value="">Elegí un producto…</option>
                {libres.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            ) : <span className="rv-ayuda">Ya está todo tu catálogo en la lista.</span>)}
        </div>
        {lleno && <p className="rv-ayuda" style={{ margin: '10px 0 0' }}>Hasta {LIMITES_PUNTOS.premios} premios.</p>}
      </SecCard>

      <SecCard titulo="Bienvenida y vencimiento" Icon={Clock}>
        <CampoLibre label="Puntos de bienvenida" htmlFor="tua-pts-bienvenida" ayuda="De regalo, una sola vez, con el primer turno atendido. Dejalo vacío si no querés dar.">
          <CampoPuntos id="tua-pts-bienvenida" value={b.bienvenida} onChange={v => poner({ bienvenida: v })} placeholder="0" />
        </CampoLibre>
        <CampoLibre label="Cuándo vencen" style={{ marginBottom: 0 }}
          ayuda={b.venceMeses ? 'Un mes antes le avisamos por correo, si dejó su email. Un cambio acá vale para los puntos que se sumen de ahora en más.' : 'Quedan guardados hasta que los use.'}>
          <Segmentado label="Cuándo vencen los puntos" valor={b.venceMeses} onChange={v => poner({ venceMeses: v })} opciones={VENCE} />
        </CampoLibre>
      </SecCard>
    </>
  )
}

/** Cómo lo ve la persona en el enlace de su turno, con un saldo de ejemplo. */
export function PreviewPuntos({ b, rubro }: { b: BorradorPuntos; rubro: RubroTurnos }) {
  const porTurno = num(b.porTurno)
  const saldo = porTurno * 3
  const premios = b.premios.filter(p => p.nombre.trim() && num(p.puntos) > 0).map(p => ({ ...p, n: num(p.puntos) })).sort((x, y) => x.n - y.n).slice(0, 4)
  const anio = new Date().getFullYear() + 1
  return (
    <VistaCliente rubro={rubro} nota="Así se ve en el link de su turno. El saldo es de ejemplo.">
      <div>
        <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>Tus puntos</div>
        <div className="tua-titulo rv-num" style={{ fontSize: 30, marginTop: 2 }}>{saldo.toLocaleString('es-AR')}</div>
        <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 6, lineHeight: 1.5 }}>
          Con este turno sumás {puntosTxt(porTurno)}.{b.venceMeses > 0 && <> Los primeros vencen el {diaTxt(`${anio}-06-15`)}.</>}
        </div>
      </div>
      <div className="tua-tarjeta" style={{ display: 'grid', gap: 10 }}>
        {premios.length === 0 && <span style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>Acá aparecen tus premios.</span>}
        {premios.map(p => (
          <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, color: 'var(--color-text)' }}>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{p.nombre}</span>
            <span className="rv-num" style={{ flexShrink: 0, fontWeight: saldo >= p.n ? 700 : 400, color: saldo >= p.n ? 'var(--color-primary)' : 'var(--color-muted)' }}>
              {saldo >= p.n ? 'Te alcanza' : `Te faltan ${(p.n - saldo).toLocaleString('es-AR')}`}
            </span>
          </div>
        ))}
      </div>
      <BotonVista aviso="Demo: abre la página de reservas.">Reservar mi próximo turno</BotonVista>
    </VistaCliente>
  )
}
