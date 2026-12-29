// Facturas: activar la facturación electrónica con ARCA (opcional) y ver lo emitido. PantallaFacturas es la de los dos
// módulos (Tienda y Turnos): cambian las llamadas, las palabras y qué se vende. El default es la de Tienda.
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/router'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Input } from '@/design-system/components/Input'
import { Modal } from '@/design-system/components/Modal'
import { Skeleton } from '@/design-system/components/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { adminPath, currentSlug } from '@/lib/tenant'
import { fmtMoney } from '@/lib/utils'
import { arcaPedidos, type ArcaApi, type ArcaComprobante, type ArcaCondicion, type ArcaEstado, type ArcaFila, type ArcaIvaServicios } from '@/lib/api'
import { mensajeDe, nombreDe } from './useFactura'

type Activa = Extract<ArcaEstado, { disponible: true }>

const titulo: CSSProperties = { fontSize: 14, fontWeight: 600, color: 'var(--color-text)', marginBottom: 10 }
const texto: CSSProperties = { fontSize: 13.5, lineHeight: 1.6, color: 'var(--color-body)' }
const etiqueta: CSSProperties = { display: 'block', fontSize: 13, fontWeight: 500, color: 'var(--color-text)', marginBottom: 6 }
const select: CSSProperties = {
  width: '100%', height: 40, padding: '0 10px', borderRadius: 8, fontSize: 14, fontFamily: 'inherit',
  border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)',
}

const dia = (iso: string) => iso.split('-').reverse().join('/')
const cuitConGuiones = (c: string) => `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}`

function Pasos({ cuitOrbita, condicion, puntoVenta }: { cuitOrbita: string; condicion?: ArcaCondicion; puntoVenta?: number }) {
  const sistema = condicion === 'RESPONSABLE_INSCRIPTO'
    ? 'RECE para aplicativo y web services'
    : 'Factura Electrónica - Monotributo - Web Services'
  return (
    <ol style={{ ...texto, margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <li>
        Entrá a ARCA con tu clave fiscal (nivel 3) y, en <strong>Administración de puntos de venta y domicilios</strong>,
        creá {puntoVenta ? <>el punto de venta número <strong>{puntoVenta}</strong></> : 'un punto de venta'} con el sistema <strong>{sistema}</strong>.
      </li>
      <li>
        En <strong>Administrador de Relaciones de Clave Fiscal</strong>: Nueva relación → Buscar → ARCA → Web Services →
        Facturación Electrónica. Como representante poné el CUIT de Órbita, <strong>{cuitConGuiones(cuitOrbita)}</strong>, y confirmá.
      </li>
      <li>Completá tus datos fiscales acá abajo. Cuando ARCA confirme todo, se habilita solo y te avisamos por correo.</li>
    </ol>
  )
}

function Formulario({ api, estado, servicios, onGuardado }: { api: ArcaApi; estado: Activa; servicios: boolean; onGuardado: () => void }) {
  const c = estado.config
  // Hasta que se habilita, el punto de venta es el asignado: es la prueba de que el CUIT es de este negocio.
  const fijo = estado.habilitada ? undefined : estado.puntoVentaAsignado
  const [f, setF] = useState({
    cuit: c?.cuit ?? estado.sugerido.cuit,
    condicionIva: (c?.condicionIva ?? 'MONOTRIBUTO') as ArcaCondicion,
    puntoVenta: String(fijo ?? c?.puntoVenta ?? ''),
    razonSocial: c?.razonSocial ?? estado.sugerido.razonSocial,
    domicilio: c?.domicilio ?? '',
    ingresosBrutos: c?.ingresosBrutos ?? '',
    inicioActividades: c?.inicioActividades ?? '',
    concepto: c?.concepto ?? (servicios ? 2 : 1),
    ivaServicios: (c?.ivaServicios ?? '21') as ArcaIvaServicios,
  })
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const poner = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }))

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setAviso(null)
    try {
      await api.guardar({ ...f, puntoVenta: Number(f.puntoVenta), concepto: Number(f.concepto) })
      setAviso({ ok: true, texto: 'Guardado' })
      onGuardado()
    } catch (err) {
      setAviso({ ok: false, texto: mensajeDe(err) })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
      <Input label="CUIT que factura" value={f.cuit} onChange={poner('cuit')} inputMode="numeric" required mono />
      <label>
        <span style={etiqueta}>Condición frente al IVA</span>
        <select style={select} value={f.condicionIva} onChange={poner('condicionIva')}>
          <option value="MONOTRIBUTO">Monotributo</option>
          <option value="RESPONSABLE_INSCRIPTO">Responsable inscripto</option>
        </select>
      </label>
      <Input label="Punto de venta (web services)" type="number" min={1} max={99998} value={f.puntoVenta} onChange={poner('puntoVenta')} readOnly={!!fijo} required mono />
      <Input label="Nombre o razón social" value={f.razonSocial} onChange={poner('razonSocial')} required />
      <Input label="Domicilio comercial" value={f.domicilio} onChange={poner('domicilio')} required />
      <Input label="Ingresos Brutos" value={f.ingresosBrutos} onChange={poner('ingresosBrutos')} />
      <Input label="Inicio de actividades" type="date" value={f.inicioActividades} onChange={poner('inicioActividades')} />
      {!servicios && (
        <label>
          <span style={etiqueta}>Qué vendés</span>
          <select style={select} value={f.concepto} onChange={(e) => setF((v) => ({ ...v, concepto: Number(e.target.value) }))}>
            <option value={1}>Productos</option>
            <option value={2}>Servicios</option>
            <option value={3}>Productos y servicios</option>
          </select>
        </label>
      )}
      {servicios && f.condicionIva === 'RESPONSABLE_INSCRIPTO' && (
        <label>
          <span style={etiqueta}>IVA de tus servicios</span>
          <select style={select} value={f.ivaServicios} onChange={(e) => setF((v) => ({ ...v, ivaServicios: e.target.value as ArcaIvaServicios }))}>
            <option value="21">21%</option>
            <option value="10.5">10,5%</option>
            <option value="EXENTO">Exento</option>
          </select>
        </label>
      )}
      <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 12 }}>
        <Button type="submit" variant="primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar datos'}</Button>
        {aviso && <span role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 13, color: aviso.ok ? 'var(--color-success)' : 'var(--color-error)' }}>{aviso.texto}</span>}
      </div>
    </form>
  )
}

function Verificacion({ api, listo, onVerificado }: { api: ArcaApi; listo: string; onVerificado: () => void }) {
  const [res, setRes] = useState<Awaited<ReturnType<ArcaApi['verificar']>> | null>(null)
  const [probando, setProbando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function probar() {
    setProbando(true)
    setError(null)
    try {
      setRes(await api.verificar())
      onVerificado()
    } catch (e) {
      setError(mensajeDe(e))
    } finally {
      setProbando(false)
    }
  }

  return (
    <div>
      <Button variant="outline" onClick={() => void probar()} disabled={probando}>
        {probando ? 'Probando…' : 'Probar conexión con ARCA'}
      </Button>
      {error && <div role="alert" style={{ ...texto, color: 'var(--color-error)', marginTop: 10 }}>{error}</div>}
      {res && (
        <ul role="status" style={{ ...texto, listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
          {res.pasos.map((p) => (
            <li key={p.clave} style={{ padding: '4px 0' }}>
              <span style={{ color: p.ok ? 'var(--color-success)' : 'var(--color-error)', fontWeight: 600 }}>{p.ok ? '✓' : '✕'}</span> {p.titulo}
              {p.detalle && <div style={{ color: 'var(--color-muted)', paddingLeft: 18 }}>{p.detalle}</div>}
            </li>
          ))}
          {res.listo && <li style={{ paddingTop: 6, fontWeight: 600 }}>Listo para facturar: {listo}</li>}
        </ul>
      )}
    </div>
  )
}

interface Palabras {
  /** Desde dónde se factura: "Emitís tus facturas desde cada pedido…". */
  desde: string
  /** Cómo se factura: "abrí un pedido y tocá «Facturar».". */
  como: string
  /** A quién pedirle que la active, si quien mira no puede. */
  negocio: string
}

export function PantallaFacturas({ api, puedeConfigurar, puedeAnular, servicios = false, palabras, venta, cargando }: {
  api: ArcaApi
  puedeConfigurar: boolean
  /** Puede facturar: anular y reintentar desde la lista. */
  puedeAnular: boolean
  /** Vende servicios (Turnos): no se pregunta qué vende, y un responsable inscripto elige su IVA. */
  servicios?: boolean
  palabras: Palabras
  /** De qué es cada comprobante, en la lista. */
  venta: (c: ArcaFila) => ReactNode
  cargando: ReactNode
}) {
  const [estado, setEstado] = useState<ArcaEstado | null>(null)
  const [filas, setFilas] = useState<ArcaFila[]>([])
  const [error, setError] = useState<string | null>(null)
  const [activando, setActivando] = useState(false)

  const cargar = useCallback(() => {
    api.estado()
      .then((e) => {
        setEstado(e)
        if (e.disponible && e.config) return api.listar().then(setFilas)
      })
      .catch((e) => setError(mensajeDe(e)))
  }, [api])
  useEffect(cargar, [cargar])

  if (error) {
    return <Card><div role="alert" style={{ ...texto, color: 'var(--color-error)' }}>{error}</div></Card>
  }
  if (!estado) return <>{cargando}</>
  if (!estado.disponible) {
    return <Card><div style={texto}>La facturación electrónica todavía no está disponible.</div></Card>
  }
  if (!estado.config && !activando) {
    return (
      <Card>
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-text)', marginBottom: 8 }}>¿Querés facturar con ARCA?</div>
        <div style={{ ...texto, marginBottom: 16, maxWidth: 560 }}>
          Emitís tus facturas desde {palabras.desde}, con tu CUIT y con CAE, sin entrar a la página de ARCA. Se activa una sola vez.
        </div>
        {puedeConfigurar
          ? <Button variant="primary" onClick={() => setActivando(true)}>Quiero facturar</Button>
          : <div style={texto}>Pedile a quien administra {palabras.negocio} que la active.</div>}
      </Card>
    )
  }
  return (
      <>
        {estado.entorno !== 'produccion' && (
          <Card><div style={{ ...texto, color: 'var(--color-error)' }}>Modo de prueba: estos comprobantes no tienen validez fiscal.</div></Card>
        )}
        {puedeConfigurar && (
          <>
            {!estado.habilitada && (
              <Card>
                <div style={titulo}>En ARCA, una sola vez</div>
                <Pasos cuitOrbita={estado.cuitRepresentante} condicion={estado.config?.condicionIva} puntoVenta={estado.puntoVentaAsignado} />
              </Card>
            )}
            <Card>
              <div style={titulo}>Tus datos fiscales</div>
              {estado.config && (
                <div style={{ ...texto, marginBottom: 14 }}>
                  {estado.habilitada ? 'Tu CUIT está habilitado.' : 'Todavía falta que ARCA lo confirme. Se habilita solo, puede demorar unas horas, y te avisamos por correo.'}
                </div>
              )}
              <Formulario api={api} estado={estado} servicios={servicios} onGuardado={cargar} />
              {estado.config && <div style={{ marginTop: 18 }}><Verificacion api={api} listo={palabras.como} onVerificado={cargar} /></div>}
            </Card>
          </>
        )}
        {estado.config && <Emitidos api={api} filas={filas} palabras={palabras} venta={venta} puedeAnular={puedeAnular} onCambio={cargar} />}
      </>
  )
}

function Emitidos({ api, filas, palabras, venta, puedeAnular, onCambio }: {
  api: ArcaApi; filas: ArcaFila[]; palabras: Palabras; venta: (c: ArcaFila) => ReactNode; puedeAnular: boolean; onCambio: () => void
}) {
  const [anulando, setAnulando] = useState<ArcaFila | null>(null)
  const [trabajando, setTrabajando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function hacer(id: string, accion: () => Promise<ArcaComprobante>) {
    setTrabajando(id)
    setError(null)
    try {
      // Rechazado o sin respuesta: ARCA dice por qué, y un rechazado no queda en la lista.
      const c = await accion()
      if (c.estado !== 'AUTORIZADA') setError(c.mensaje)
    } catch (e) {
      setError(mensajeDe(e))
    }
    setAnulando(null)
    setTrabajando(null)
    onCambio()
  }

  return (
    <Card>
      <div style={titulo}>Comprobantes emitidos</div>
      {error && <div role="alert" style={{ ...texto, color: 'var(--color-error)', marginBottom: 8 }}>{error}</div>}
      {filas.length === 0 && <div style={texto}>Todavía no emitiste ninguno. Para facturar, {palabras.como}</div>}
      {filas.map((c) => (
        <div key={c.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: '1px solid var(--color-border)', fontSize: 13.5 }}>
          <span style={{ color: 'var(--color-muted)', width: 82 }}>{dia(c.fecha)}</span>
          <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>{nombreDe(c)} {c.numero ?? '(pendiente)'}</span>
          {c.anulada && <span style={{ color: 'var(--color-muted)' }}>anulada</span>}
          {venta(c)}
          <span style={{ marginLeft: 'auto', color: 'var(--color-text)' }}>{fmtMoney(c.total)}</span>
          {puedeAnular && c.estado === 'AUTORIZADA' && !c.esNotaDeCredito && !c.anulada && (
            <Button variant="secondary" size="sm" disabled={!!trabajando} onClick={() => setAnulando(c)}>Anular</Button>
          )}
          {puedeAnular && c.estado === 'PENDIENTE' && (
            <Button variant="outline" size="sm" disabled={!!trabajando} onClick={() => void hacer(c.id, () => api.reintentar(c.id))}>{trabajando === c.id ? 'Probando…' : 'Reintentar'}</Button>
          )}
          {c.estado === 'AUTORIZADA' && (
            <Button variant="outline" size="sm" onClick={() => void api.descargarPdf(c).catch((e) => setError(mensajeDe(e)))}>PDF</Button>
          )}
        </div>
      ))}
      {anulando && (
        <Modal
          isOpen
          onClose={() => setAnulando(null)}
          title={`¿Anular la ${nombreDe(anulando)} ${anulando.numero}?`}
          maxWidth={420}
          footer={
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Button variant="secondary" onClick={() => setAnulando(null)} disabled={!!trabajando}>Volver</Button>
              <Button variant="primary" disabled={!!trabajando} onClick={() => void hacer(anulando.id, () => api.anular(anulando.id))}>
                {trabajando ? 'Emitiendo…' : 'Emitir nota de crédito'}
              </Button>
            </div>
          }
        >
          <div style={texto}>Se emite una nota de crédito ante ARCA por el total. No se puede deshacer.</div>
        </Modal>
      )}
    </Card>
  )
}

export default function Facturacion() {
  const router = useRouter()
  const { user } = useAuth()
  const puede = (permiso: string) => user?.type === 'member' && (user.role === 'owner' || user.permissions.includes(permiso))
  const verPedido = (orderId: string) => {
    const negocioId = currentSlug() ?? (router.query.negocioId as string)
    void router.push({ pathname: adminPath(negocioId, 'ventas', 'pedidos'), query: { vista: 'detalle', id: orderId } })
  }
  return (
    <div className="panel-page panel-page--form" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Facturas</h1>
      <PantallaFacturas
        api={arcaPedidos}
        puedeConfigurar={puede('config.edit')}
        puedeAnular={puede('orders.manage')}
        palabras={{ desde: 'cada pedido', como: 'abrí un pedido y tocá «Facturar».', negocio: 'la tienda' }}
        cargando={<Card><Skeleton height={120} /></Card>}
        venta={(c) => c.orderId && (
          <button type="button" className="ds-link" onClick={() => verPedido(c.orderId!)} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--color-primary)', font: 'inherit' }}>
            Pedido #{c.orderNumber}
          </button>
        )}
      />
    </div>
  )
}
