import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  platformApi,
  type BorradorSeguimiento,
  type CasillaCorreo,
  type EtapaSeguimiento,
  type FilaSeguimiento,
  type PlantillaSeguimiento,
} from '@/lib/platform/api'
import { VentanaDeCorreo } from './Correo'
import {
  useFetch, Avatar, Buscador, Card, Quien, Solapas, Table, Chip, Loader, ErrorBox, Empty, ModalShell, PageHeader,
  btnGhost, btnGhostSm, btnPrimary,
} from './ui'

// Superadmin → Seguimiento: en qué etapa está cada tienda (la calcula la API
// con sus datos: productos, si está publicada, pedidos, último acceso del
// dueño, suscripción) y el correo de seguimiento de esa etapa, con un botón
// para que el dueño te escriba por WhatsApp al número de la casilla. Se manda
// uno por uno, revisándolo antes: no hay envío automático.

// Color solo donde el dato lo pide: rojo lo que corta la tienda, ámbar lo que
// está por cortarse o se frenó. El armado va en texto común y lo que ya vende,
// apagado: es a quien menos falta le hace un correo.
const TONO: Record<EtapaSeguimiento, 'red' | 'amber' | 'green' | 'gray'> = {
  baja: 'red',
  pago_pendiente: 'red',
  pausada: 'amber',
  por_vencer: 'amber',
  se_enfrio: 'amber',
  bienvenida: 'gray',
  sin_productos: 'gray',
  sin_publicar: 'gray',
  sin_ventas: 'gray',
  vendiendo: 'green',
}

function Etapa({ etapa, nombre }: { etapa: EtapaSeguimiento; nombre: string }) {
  const tono = TONO[etapa]
  return tono === 'red' || tono === 'amber'
    ? <Chip text={nombre} tone={tono} dot />
    : <span className="me-etapa" data-bien={tono === 'green' ? '' : undefined}>{nombre}</span>
}

type Filtro = 'pendientes' | 'todas' | EtapaSeguimiento

export function TabSeguimiento({ puedeEnviar, adminEmail }: { puedeEnviar: boolean; adminEmail: string }) {
  const [recarga, setRecarga] = useState(0)
  const { data: filas, error } = useFetch(() => platformApi.seguimiento(), [recarga])
  const { data: plantillas } = useFetch(() => platformApi.seguimientoPlantillas(), [])
  const { data: casillas } = useFetch(() => platformApi.correoCasillas(), [])
  const [filtro, setFiltro] = useState<Filtro>('pendientes')
  const [busqueda, setBusqueda] = useState('')
  const [escribiendo, setEscribiendo] = useState<FilaSeguimiento | null>(null)
  const [aviso, setAviso] = useState('')

  const nombreEtapa = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of plantillas ?? []) m.set(p.etapa, p.nombre)
    return (e: string | null) => (e ? m.get(e) ?? e : '')
  }, [plantillas])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return (filas ?? []).filter((f) => {
      if (filtro === 'pendientes' && !f.pendiente) return false
      if (filtro !== 'pendientes' && filtro !== 'todas' && f.etapa !== filtro) return false
      if (!q) return true
      return [f.name, f.subdomain, f.owner?.name ?? '', f.owner?.email ?? ''].some((t) => t.toLowerCase().includes(q))
    })
  }, [filas, filtro, busqueda])

  if (error || !filas || !plantillas) {
    return (
      <div className="sa-pantalla">
        <PageHeader title="Seguimiento" />
        <div className="me-bandeja">{error ? <ErrorBox msg="No se pudo cargar el seguimiento." /> : <Loader />}</div>
      </div>
    )
  }

  const cuenta = (e: EtapaSeguimiento) => filas.filter((f) => f.etapa === e).length
  const opciones: { id: Filtro; texto: string; n: number }[] = [
    { id: 'pendientes', texto: 'Pendientes', n: filas.filter((f) => f.pendiente).length },
    { id: 'todas', texto: 'Todas', n: filas.length },
    ...plantillas.map((p) => ({ id: p.etapa as Filtro, texto: p.nombre, n: cuenta(p.etapa) })).filter((o) => o.n > 0),
  ]
  const escribir = (f: FilaSeguimiento) => (
    <button
      key="b"
      type="button"
      onClick={() => { setAviso(''); setEscribiendo(f) }}
      disabled={!f.owner}
      title={f.owner ? undefined : 'Este negocio no tiene un dueño con email'}
      data-falta={f.pendiente ? '' : undefined}
      className="ds-hover me-escribirle"
      style={btnGhostSm}
    >
      Escribir
    </button>
  )

  return (
    <div className="sa-pantalla">
      <PageHeader
        title="Seguimiento"
        subtitle="Cada correo lleva un botón para que el dueño te escriba por WhatsApp."
      />

      {aviso && (
        <div role="status" className="sa-aviso" data-tono="green">{aviso}</div>
      )}

      <div className="sa-filtros">
        <Solapas etiqueta="Filtrar por etapa" valor={filtro} onCambiar={setFiltro} opciones={opciones.map((o, i) => ({ id: o.id, texto: o.texto, cuenta: o.n, aviso: o.id === 'pendientes' && o.n > 0 ? 'sin un correo por su etapa' : undefined, aparte: i === 2 }))} />
        <div className="sa-herramientas sa-con-aire">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Negocio, dirección web o dueño" etiqueta="Buscar" />
        </div>
      </div>

      <Card noPad>
        {visibles.length === 0 ? (
          <Empty text={filtro === 'pendientes' ? 'No hay seguimientos pendientes: a todas las tiendas ya les escribiste por su etapa actual.' : 'No hay tiendas con este filtro.'} />
        ) : (
          <Table
            head={['Negocio', 'Etapa', 'Avance', 'Último seguimiento', '']}
            alignRight={[4]}
            rows={visibles.map((f) => ({
              key: f.id,
              movil: {
                imagen: <Avatar nombre={f.name} size={42} />,
                titulo: f.name,
                detalle: [
                  <span key="e" className="me-tira"><Etapa etapa={f.etapa} nombre={nombreEtapa(f.etapa)} /><span>{f.owner?.name ?? 'Sin dueño con email'}</span></span>,
                  <span key="a" className="me-tira">
                    <span>{plural(f.productos, 'producto', 'productos')}</span>
                    <span>{plural(f.pedidos, 'pedido', 'pedidos')}</span>
                    {f.owner && <span>{f.owner.lastAccessAt ? `entró ${hace(f.owner.lastAccessAt)}` : 'nunca entró'}</span>}
                  </span>,
                ],
                alLado: true,
                // Lo que falta y el botón que lo resuelve, en el mismo renglón.
                pie: (
                  <>
                    <Ultimo fila={f} nombreEtapa={nombreEtapa} enLista />
                    {escribir(f)}
                  </>
                ),
              },
              cells: [
                <Quien key="n" nombre={f.name} detalle={f.owner ? `${f.owner.name} · ${f.owner.email}` : 'Sin dueño con email'} />,
                <Etapa key="e" etapa={f.etapa} nombre={nombreEtapa(f.etapa)} />,
                <span key="a" className="sa-dos">
                  <span style={{ whiteSpace: 'nowrap' }}>{plural(f.productos, 'producto', 'productos')} · {plural(f.pedidos, 'pedido', 'pedidos')}</span>
                  <small>{f.owner?.lastAccessAt ? `Entró ${hace(f.owner.lastAccessAt)}` : 'Nunca entró al panel'}</small>
                </span>,
                <Ultimo key="u" fila={f} nombreEtapa={nombreEtapa} />,
                escribir(f),
              ],
            }))}
          />
        )}
        <div className="sa-total">
          {visibles.length === 1 ? '1 tienda' : `${visibles.length} tiendas`}
          {filtro === 'pendientes' ? ' sin un correo por su etapa en los últimos 30 días' : ''}
        </div>
      </Card>

      {/* Es ayuda: queda a mano, plegada. */}
      <details className="me-ayuda">
        <summary>Cómo se elige la etapa <ChevronDown size={16} strokeWidth={2} aria-hidden="true" /></summary>
        <p className="sa-nota">Se mira en este orden y gana la primera que se cumple. La demo pública no aparece.</p>
        <ol className="sa-pasos sa-suelta">
          {plantillas.map((p) => <li key={p.etapa}><b>{p.nombre}:</b> {p.cuando}</li>)}
        </ol>
      </details>

      {escribiendo && (
        <EscribirSeguimiento
          fila={escribiendo}
          plantillas={plantillas}
          casillas={casillas ?? []}
          adminEmail={adminEmail}
          puedeEnviar={puedeEnviar}
          onClose={() => setEscribiendo(null)}
          onEnviado={(texto) => { setEscribiendo(null); setAviso(texto); setRecarga((k) => k + 1) }}
        />
      )}
    </div>
  )
}

/** El último correo que se le mandó. Si por su etapa de ahora todavía falta uno, se marca: es a quien hay que escribirle. En la lista no hay títulos de columna: se dice que es un correo. */
function Ultimo({ fila, nombreEtapa, enLista = false }: { fila: FilaSeguimiento; nombreEtapa: (e: string | null) => string; enLista?: boolean }) {
  const u = fila.ultimoSeguimiento
  const texto = u ? (enLista ? `Correo ${hace(u.fecha)}` : capitalizar(hace(u.fecha))) : enLista ? 'Sin correos todavía' : 'Nunca'
  return (
    <div className="me-ultimo">
      {fila.pendiente ? <Chip text={texto} tone="amber" dot title="Le falta un correo por su etapa" /> : texto}
      {u && <small>{nombreEtapa(u.etapa)}{u.cantidad > 1 ? ` · ${u.cantidad} en total` : ''}</small>}
    </div>
  )
}

function EscribirSeguimiento({ fila, plantillas, casillas, adminEmail, puedeEnviar, onClose, onEnviado }: {
  fila: FilaSeguimiento
  plantillas: PlantillaSeguimiento[]
  casillas: CasillaCorreo[]
  adminEmail: string
  puedeEnviar: boolean
  onClose: () => void
  onEnviado: (aviso: string) => void
}) {
  // Por defecto, la casilla de quien está usando el panel; si no tiene una, la
  // primera con WhatsApp cargado.
  const inicial = casillas.find((c) => c.email === adminEmail.toLowerCase()) ?? casillas.find((c) => c.whatsapp) ?? casillas[0]
  const [senderId, setSenderId] = useState(inicial?.id ?? '')
  const [etapa, setEtapa] = useState<EtapaSeguimiento>(fila.etapa)
  const [borrador, setBorrador] = useState<BorradorSeguimiento | null>(null)
  const [asunto, setAsunto] = useState('')
  const [cuerpo, setCuerpo] = useState('')
  const [html, setHtml] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Cambiar la etapa o la casilla vuelve a armar el borrador desde la plantilla.
  useEffect(() => {
    if (!senderId) return
    let vivo = true
    platformApi.seguimientoBorrador({ businessId: fila.id, etapa, senderId })
      .then((b) => { if (vivo) { setBorrador(b); setAsunto(b.subject); setCuerpo(b.body) } })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : 'No se pudo armar el correo.') })
    return () => { vivo = false }
  }, [fila.id, etapa, senderId])

  // Vista previa: espera a que se deje de escribir un momento.
  useEffect(() => {
    if (!senderId || !borrador) return
    let vivo = true
    const t = setTimeout(() => {
      platformApi.seguimientoVistaPrevia({ businessId: fila.id, etapa, senderId, body: cuerpo })
        .then((r) => { if (vivo) setHtml(r.html) })
        .catch(() => {})
    }, 400)
    return () => { vivo = false; clearTimeout(t) }
  }, [fila.id, etapa, senderId, cuerpo, borrador])

  async function enviar() {
    setError('')
    if (asunto.trim().length < 3) { setError('Escribí un asunto.'); return }
    if (cuerpo.trim().length < 10) { setError('El mensaje es muy corto.'); return }
    setEnviando(true)
    try {
      const r = await platformApi.enviarSeguimiento({ businessId: fila.id, etapa, senderId, subject: asunto.trim(), body: cuerpo })
      if (!r.sent) { setError(r.error ?? 'El proveedor de correo rechazó el envío.'); setEnviando(false); return }
      onEnviado(r.simulated
        ? `Correo a ${fila.name} registrado (en este entorno no sale de verdad).`
        : `Le escribiste a ${fila.owner?.name ?? fila.name} (${borrador?.to}).`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar.')
      setEnviando(false)
    }
  }

  const desde = casillas.find((c) => c.id === senderId)
  const sinWhatsapp = !!borrador && !borrador.whatsapp
  const sinCasillas = casillas.length === 0

  return (
    <ModalShell title={`Seguimiento a ${fila.name}`} onClose={onClose} cerrarAlClickAfuera={false} ancho={1040}>
      {sinCasillas ? (
        <ErrorBox msg="No hay casillas de correo. Creá una en Correo → Casillas, con su número de WhatsApp." />
      ) : (
        <div className="me-escribir">
          <div className="sa-redactar">
            <label className="sa-redactar-fila">
              <span>Desde</span>
              <select value={senderId} onChange={(e) => { setError(''); setSenderId(e.target.value) }}>
                {casillas.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}
              </select>
            </label>
            <label className="sa-redactar-fila">
              <span>Plantilla</span>
              <select value={etapa} onChange={(e) => { setError(''); setEtapa(e.target.value as EtapaSeguimiento) }}>
                {plantillas.map((p) => (
                  <option key={p.etapa} value={p.etapa}>{p.nombre}{p.etapa === fila.etapa ? ' (su etapa)' : ''}</option>
                ))}
              </select>
            </label>
            <label className="sa-redactar-fila">
              <span>Para</span>
              <input value={borrador?.to ?? fila.owner?.email ?? ''} readOnly />
            </label>
            <label className="sa-redactar-fila">
              <span>Asunto</span>
              <input value={asunto} onChange={(e) => setAsunto(e.target.value)} maxLength={200} />
            </label>
            <textarea aria-label="Mensaje" value={cuerpo} onChange={(e) => setCuerpo(e.target.value)} rows={11} />
            <p className="sa-nota">La firma de la casilla y el botón de WhatsApp se agregan solos. Una línea en blanco separa párrafos; «- » al principio arma una lista.</p>
          </div>

          <div className="me-escribir-pie">
            {error && <ErrorBox msg={error} />}
            {sinWhatsapp && (
              <ErrorBox msg="Esta casilla no tiene un número de WhatsApp ni un teléfono con código de país (por ejemplo +54 9 3757 123456), así que el correo no llevaría el botón. Cargalo en Correo → Casillas o elegí otra casilla." />
            )}
            {!puedeEnviar && (
              <p className="sa-nota">Podés ver el correo, pero enviarlo es de un superadmin.</p>
            )}
            <div className="sa-acciones">
              <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
              <button
                type="button"
                onClick={enviar}
                disabled={!puedeEnviar || enviando || !borrador || sinWhatsapp}
                className="ds-hover"
                style={btnPrimary}
              >
                {enviando ? 'Enviando…' : 'Enviar correo'}
              </button>
            </div>
          </div>

          <div className="me-escribir-vista">
            <h4>Vista previa</h4>
            <VentanaDeCorreo asunto={asunto.trim()} nombre={desde?.name ?? ''} email={desde?.email ?? ''} para={borrador?.to ?? fila.owner?.email ?? ''}>
              {html ? <iframe title="Vista previa del correo" srcDoc={html} className="sa-hoja" /> : <Loader />}
            </VentanaDeCorreo>
            {borrador?.whatsapp && (
              <p className="sa-nota">
                El botón «{borrador.whatsapp.texto}» abre un chat con +{borrador.whatsapp.numero} y le deja escrito: «{borrador.whatsapp.mensaje}»
              </p>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  )
}

function plural(n: number, uno: string, varios: string) {
  return `${n.toLocaleString('es-AR')} ${n === 1 ? uno : varios}`
}

function hace(iso: string) {
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / (24 * 60 * 60 * 1000))
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 60) return `hace ${dias} días`
  const meses = Math.floor(dias / 30)
  return `hace ${meses} meses`
}

function capitalizar(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1)
}
