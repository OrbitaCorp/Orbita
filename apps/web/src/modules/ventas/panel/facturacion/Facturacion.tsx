// Módulo Facturación: activar la facturación electrónica con ARCA (opcional) y ver lo emitido.
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { useRouter } from 'next/router'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Input } from '@/design-system/components/Input'
import { Skeleton } from '@/design-system/components/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { adminPath, currentSlug } from '@/lib/tenant'
import { fmtMoney } from '@/lib/utils'
import {
  ApiError,
  panelArcaDescargarPdf,
  panelArcaEstado,
  panelArcaGuardar,
  panelArcaListar,
  panelArcaVerificar,
  type ArcaCondicion,
  type ArcaEstado,
} from '@/lib/api'

type Fila = Awaited<ReturnType<typeof panelArcaListar>>[number]
type Activa = Extract<ArcaEstado, { disponible: true }>

const titulo: CSSProperties = { fontSize: 14, fontWeight: 600, color: 'var(--color-text)', marginBottom: 10 }
const texto: CSSProperties = { fontSize: 13.5, lineHeight: 1.6, color: 'var(--color-body)' }
const etiqueta: CSSProperties = { display: 'block', fontSize: 13, fontWeight: 500, color: 'var(--color-text)', marginBottom: 6 }
const select: CSSProperties = {
  width: '100%', height: 40, padding: '0 10px', borderRadius: 8, fontSize: 14, fontFamily: 'inherit',
  border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)',
}

const mensajeDe = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal. Probá de nuevo.')
const dia = (iso: string) => iso.split('-').reverse().join('/')
const cuitConGuiones = (c: string) => `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}`

function Pasos({ cuitOrbita, condicion }: { cuitOrbita: string; condicion?: ArcaCondicion }) {
  const sistema = condicion === 'RESPONSABLE_INSCRIPTO'
    ? 'RECE para aplicativo y web services'
    : 'Factura Electrónica - Monotributo - Web Services'
  return (
    <ol style={{ ...texto, margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <li>
        Entrá a ARCA con tu clave fiscal (nivel 3) y, en <strong>Administración de puntos de venta y domicilios</strong>,
        creá un punto de venta con el sistema <strong>{sistema}</strong>.
      </li>
      <li>
        En <strong>Administrador de Relaciones de Clave Fiscal</strong>: Nueva relación → Buscar → ARCA → Web Services →
        Facturación Electrónica. Como representante poné el CUIT de Órbita, <strong>{cuitConGuiones(cuitOrbita)}</strong>, y confirmá.
      </li>
      <li>Completá tus datos fiscales acá abajo. Revisamos la delegación y habilitamos tu CUIT.</li>
    </ol>
  )
}

function Formulario({ estado, onGuardado }: { estado: Activa; onGuardado: () => void }) {
  const c = estado.config
  const [f, setF] = useState({
    cuit: c?.cuit ?? estado.sugerido.cuit,
    condicionIva: (c?.condicionIva ?? 'MONOTRIBUTO') as ArcaCondicion,
    puntoVenta: c ? String(c.puntoVenta) : '',
    razonSocial: c?.razonSocial ?? estado.sugerido.razonSocial,
    domicilio: c?.domicilio ?? '',
    ingresosBrutos: c?.ingresosBrutos ?? '',
    inicioActividades: c?.inicioActividades ?? '',
    concepto: c?.concepto ?? 1,
  })
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const poner = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }))

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setAviso(null)
    try {
      await panelArcaGuardar({ ...f, puntoVenta: Number(f.puntoVenta), concepto: Number(f.concepto) })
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
      <Input label="Punto de venta (web services)" type="number" min={1} max={99998} value={f.puntoVenta} onChange={poner('puntoVenta')} required mono />
      <Input label="Nombre o razón social" value={f.razonSocial} onChange={poner('razonSocial')} required />
      <Input label="Domicilio comercial" value={f.domicilio} onChange={poner('domicilio')} required />
      <Input label="Ingresos Brutos" value={f.ingresosBrutos} onChange={poner('ingresosBrutos')} />
      <Input label="Inicio de actividades" type="date" value={f.inicioActividades} onChange={poner('inicioActividades')} />
      <label>
        <span style={etiqueta}>Qué vendés</span>
        <select style={select} value={f.concepto} onChange={(e) => setF((v) => ({ ...v, concepto: Number(e.target.value) }))}>
          <option value={1}>Productos</option>
          <option value={2}>Servicios</option>
          <option value={3}>Productos y servicios</option>
        </select>
      </label>
      <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 12 }}>
        <Button type="submit" variant="primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar datos'}</Button>
        {aviso && <span role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 13, color: aviso.ok ? 'var(--color-success)' : 'var(--color-error)' }}>{aviso.texto}</span>}
      </div>
    </form>
  )
}

function Verificacion() {
  const [res, setRes] = useState<Awaited<ReturnType<typeof panelArcaVerificar>> | null>(null)
  const [probando, setProbando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function probar() {
    setProbando(true)
    setError(null)
    try {
      setRes(await panelArcaVerificar())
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
          {res.listo && <li style={{ paddingTop: 6, fontWeight: 600 }}>Listo para facturar: abrí un pedido y tocá «Facturar».</li>}
        </ul>
      )}
    </div>
  )
}

export default function Facturacion() {
  const router = useRouter()
  const { user } = useAuth()
  const puedeConfigurar = user?.type === 'member' && (user.role === 'owner' || user.permissions.includes('config.edit'))
  const [estado, setEstado] = useState<ArcaEstado | null>(null)
  const [filas, setFilas] = useState<Fila[]>([])
  const [error, setError] = useState<string | null>(null)
  const [activando, setActivando] = useState(false)

  const cargar = useCallback(() => {
    panelArcaEstado()
      .then((e) => {
        setEstado(e)
        if (e.disponible && e.config) return panelArcaListar().then(setFilas)
      })
      .catch((e) => setError(mensajeDe(e)))
  }, [])
  useEffect(cargar, [cargar])

  const verPedido = (orderId: string) => {
    const negocioId = currentSlug() ?? (router.query.negocioId as string)
    void router.push({ pathname: adminPath(negocioId, 'ventas', 'pedidos'), query: { vista: 'detalle', id: orderId } })
  }

  let cuerpo
  if (error) {
    cuerpo = <Card><div role="alert" style={{ ...texto, color: 'var(--color-error)' }}>{error}</div></Card>
  } else if (!estado) {
    cuerpo = <Card><Skeleton height={120} /></Card>
  } else if (!estado.disponible) {
    cuerpo = <Card><div style={texto}>La facturación electrónica todavía no está disponible.</div></Card>
  } else if (!estado.config && !activando) {
    cuerpo = (
      <Card>
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-text)', marginBottom: 8 }}>¿Querés facturar con ARCA?</div>
        <div style={{ ...texto, marginBottom: 16, maxWidth: 560 }}>
          Emitís tus facturas desde cada pedido, con tu CUIT y con CAE, sin entrar a la página de ARCA. Se activa una sola vez.
        </div>
        {puedeConfigurar
          ? <Button variant="primary" onClick={() => setActivando(true)}>Quiero facturar</Button>
          : <div style={texto}>Pedile a quien administra la tienda que la active.</div>}
      </Card>
    )
  } else {
    cuerpo = (
      <>
        {estado.entorno !== 'produccion' && (
          <Card><div style={{ ...texto, color: 'var(--color-error)' }}>Modo de prueba: estos comprobantes no tienen validez fiscal.</div></Card>
        )}
        {puedeConfigurar && (
          <>
            {!estado.habilitada && (
              <Card>
                <div style={titulo}>En ARCA, una sola vez</div>
                <Pasos cuitOrbita={estado.cuitRepresentante} condicion={estado.config?.condicionIva} />
              </Card>
            )}
            <Card>
              <div style={titulo}>Tus datos fiscales</div>
              {estado.config && (
                <div style={{ ...texto, marginBottom: 14 }}>
                  {estado.habilitada ? 'Tu CUIT está habilitado.' : 'Falta que habilitemos tu CUIT. Cuando esté, vas a poder facturar.'}
                </div>
              )}
              <Formulario estado={estado} onGuardado={cargar} />
              {estado.config && <div style={{ marginTop: 18 }}><Verificacion /></div>}
            </Card>
          </>
        )}
        {estado.config && (
          <Card>
            <div style={titulo}>Comprobantes emitidos</div>
            {filas.length === 0 && <div style={texto}>Todavía no emitiste ninguno. Abrí un pedido y tocá «Facturar».</div>}
            {filas.map((c) => (
              <div key={c.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: '1px solid var(--color-border)', fontSize: 13.5 }}>
                <span style={{ color: 'var(--color-muted)', width: 82 }}>{dia(c.fecha)}</span>
                <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>
                  {c.esNotaDeCredito ? 'Nota de crédito' : 'Factura'} {c.letra} {c.numero ?? '(pendiente)'}
                </span>
                {c.anulada && <span style={{ color: 'var(--color-muted)' }}>anulada</span>}
                <button type="button" className="ds-link" onClick={() => verPedido(c.orderId)} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--color-primary)', font: 'inherit' }}>
                  Pedido #{c.orderNumber}
                </button>
                <span style={{ marginLeft: 'auto', color: 'var(--color-text)' }}>{fmtMoney(c.total)}</span>
                {c.estado === 'AUTORIZADA' && (
                  <Button variant="outline" size="sm" onClick={() => void panelArcaDescargarPdf(c).catch((e) => setError(mensajeDe(e)))}>PDF</Button>
                )}
              </div>
            ))}
          </Card>
        )}
      </>
    )
  }

  return (
    <div className="panel-page panel-page--form" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Facturación</h1>
      {cuerpo}
    </div>
  )
}
