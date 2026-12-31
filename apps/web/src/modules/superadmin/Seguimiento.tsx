import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  platformApi,
  type EtapaSeguimiento,
  type FilaSeguimiento,
  type InfoDeEtapa,
  type MensajeSeguimiento,
} from '@/lib/platform/api'
import {
  useFetch, Avatar, Buscador, Card, Quien, Solapas, Table, Chip, Loader, ErrorBox, Empty, ModalShell, PageHeader,
  btnGhost, btnGhostSm, btnPrimary,
} from './ui'

// Superadmin → Seguimiento: en qué etapa está cada tienda (la calcula la API
// con sus datos: qué cargó, si está publicada, pedidos, último acceso del
// dueño, suscripción) y el mensaje de esa etapa. Sale del WhatsApp de Órbita al
// celular del dueño, uno por uno y mirándolo antes: no hay envío automático.
// El texto no se edita acá: es una plantilla que aprueba Meta
// (apps/api/src/whatsapp/plantillas-seguimiento.ts).

// Color solo donde el dato lo pide: rojo lo que corta la tienda, ámbar lo que
// está por cortarse o se frenó. El armado va en texto común y lo que ya vende,
// apagado: es a quien menos falta le hace un mensaje.
const TONO: Record<EtapaSeguimiento, 'red' | 'amber' | 'green' | 'gray'> = {
  baja: 'red',
  pago_pendiente: 'red',
  pausada: 'amber',
  por_vencer: 'amber',
  se_enfrio: 'amber',
  bienvenida: 'gray',
  sin_productos: 'gray',
  sin_publicar: 'gray',
  probando: 'gray',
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

export function TabSeguimiento({ puedeEnviar }: { puedeEnviar: boolean }) {
  const [recarga, setRecarga] = useState(0)
  const { data: filas, error } = useFetch(() => platformApi.seguimiento(), [recarga])
  const { data: etapas, error: sinEtapas } = useFetch(() => platformApi.seguimientoEtapas(), [])
  const [filtro, setFiltro] = useState<Filtro>('pendientes')
  const [busqueda, setBusqueda] = useState('')
  const [escribiendo, setEscribiendo] = useState<FilaSeguimiento | null>(null)
  const [aviso, setAviso] = useState('')

  const nombreEtapa = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of etapas ?? []) m.set(p.etapa, p.nombre)
    return (e: string | null) => (e ? m.get(e) ?? e : '')
  }, [etapas])

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return (filas ?? []).filter((f) => {
      if (filtro === 'pendientes' && !f.pendiente) return false
      if (filtro !== 'pendientes' && filtro !== 'todas' && f.etapa !== filtro) return false
      if (!q) return true
      return [f.name, f.subdomain, f.owner?.name ?? '', f.owner?.email ?? '', f.whatsapp ?? ''].some((t) => t.toLowerCase().includes(q))
    })
  }, [filas, filtro, busqueda])

  if (error || sinEtapas || !filas || !etapas) {
    return (
      <div className="sa-pantalla">
        <PageHeader title="Seguimiento" />
        <div className="me-bandeja">{error || sinEtapas ? <ErrorBox msg="No se pudo cargar el seguimiento." /> : <Loader />}</div>
      </div>
    )
  }

  const cuenta = (e: EtapaSeguimiento) => filas.filter((f) => f.etapa === e).length
  const opciones: { id: Filtro; texto: string; n: number }[] = [
    { id: 'pendientes', texto: 'Pendientes', n: filas.filter((f) => f.pendiente).length },
    { id: 'todas', texto: 'Todas', n: filas.length },
    ...etapas.map((p) => ({ id: p.etapa as Filtro, texto: p.nombre, n: cuenta(p.etapa) })).filter((o) => o.n > 0),
  ]
  const escribir = (f: FilaSeguimiento) => (
    <button
      key="b"
      type="button"
      onClick={() => { setAviso(''); setEscribiendo(f) }}
      disabled={!f.whatsapp}
      title={f.whatsapp ? undefined : 'Este negocio no tiene cargado un WhatsApp'}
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
        subtitle="Le llega al dueño por WhatsApp, desde el número de Órbita."
      />

      {aviso && (
        <div role="status" className="sa-aviso" data-tono="green">{aviso}</div>
      )}

      <div className="sa-filtros">
        <Solapas etiqueta="Filtrar por etapa" valor={filtro} onCambiar={setFiltro} opciones={opciones.map((o, i) => ({ id: o.id, texto: o.texto, cuenta: o.n, aviso: o.id === 'pendientes' && o.n > 0 ? 'sin un mensaje por su etapa' : undefined, aparte: i === 2 }))} />
        <div className="sa-herramientas sa-con-aire">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Negocio, dirección web o dueño" etiqueta="Buscar" />
        </div>
      </div>

      <Card noPad>
        {visibles.length === 0 ? (
          <Empty text={filtro === 'pendientes' ? 'No hay seguimientos pendientes: ya les escribiste a todos por su etapa actual.' : 'No hay negocios con este filtro.'} />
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
                  <span key="e" className="me-tira"><Etapa etapa={f.etapa} nombre={nombreEtapa(f.etapa)} /><span>{f.owner?.name ?? 'Sin dueño'}</span></span>,
                  <span key="a" className="me-tira">
                    {avance(f).map((t) => <span key={t}>{t}</span>)}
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
                <Quien key="n" nombre={f.name} detalle={[f.owner?.name, f.whatsapp ? `+${f.whatsapp}` : 'Sin WhatsApp'].filter(Boolean).join(' · ')} />,
                <Etapa key="e" etapa={f.etapa} nombre={nombreEtapa(f.etapa)} />,
                <span key="a" className="sa-dos">
                  <span style={{ whiteSpace: 'nowrap' }}>{avance(f).join(' · ')}</span>
                  <small>{f.owner?.lastAccessAt ? `Entró ${hace(f.owner.lastAccessAt)}` : 'Nunca entró al panel'}</small>
                </span>,
                <Ultimo key="u" fila={f} nombreEtapa={nombreEtapa} />,
                escribir(f),
              ],
            }))}
          />
        )}
        <div className="sa-total">
          {visibles.length === 1 ? '1 negocio' : `${visibles.length} negocios`}
          {filtro === 'pendientes' ? ' sin un mensaje por su etapa en los últimos 30 días' : ''}
        </div>
      </Card>

      {/* Es ayuda: queda a mano, plegada. */}
      <details className="me-ayuda">
        <summary>Cómo se elige la etapa <ChevronDown size={16} strokeWidth={2} aria-hidden="true" /></summary>
        <p className="sa-nota">Se mira en este orden y gana la primera que se cumple. La demo pública no aparece.</p>
        <ol className="sa-pasos sa-suelta">
          {etapas.map((p) => <li key={p.etapa}><b>{p.nombre}:</b> {p.cuando}</li>)}
        </ol>
      </details>

      {escribiendo && (
        <EscribirSeguimiento
          fila={escribiendo}
          etapas={etapas}
          puedeEnviar={puedeEnviar}
          onClose={() => setEscribiendo(null)}
          onEnviado={(texto) => { setEscribiendo(null); setAviso(texto); setRecarga((k) => k + 1) }}
        />
      )}
    </div>
  )
}

/** Cómo le fue al último mensaje. Los de antes eran correos. */
const COMO_LLEGO: Record<string, string> = { sent: 'enviado', delivered: 'entregado', read: 'leído', failed: 'no le llegó' }

/** El último mensaje que se le mandó. Si por su etapa de ahora todavía falta uno, se marca: es a quien hay que escribirle. */
function Ultimo({ fila, nombreEtapa, enLista = false }: { fila: FilaSeguimiento; nombreEtapa: (e: string | null) => string; enLista?: boolean }) {
  const u = fila.ultimoSeguimiento
  const texto = u ? (enLista ? `Mensaje ${hace(u.fecha)}` : capitalizar(hace(u.fecha))) : enLista ? 'Sin mensajes todavía' : 'Nunca'
  const como = u && (u.canal === 'correo' ? 'por correo' : COMO_LLEGO[u.estado ?? ''])
  return (
    <div className="me-ultimo">
      {fila.pendiente ? <Chip text={texto} tone="amber" dot title="Le falta un mensaje por su etapa" /> : texto}
      {u && <small>{[nombreEtapa(u.etapa), como, u.cantidad > 1 && `${u.cantidad} en total`].filter(Boolean).join(' · ')}</small>}
      {u?.respuesta && <small className="me-respondio">Respondió «{u.respuesta}»</small>}
    </div>
  )
}

function EscribirSeguimiento({ fila, etapas, puedeEnviar, onClose, onEnviado }: {
  fila: FilaSeguimiento
  etapas: InfoDeEtapa[]
  puedeEnviar: boolean
  onClose: () => void
  onEnviado: (aviso: string) => void
}) {
  const [etapa, setEtapa] = useState<EtapaSeguimiento>(fila.etapa)
  const [mensaje, setMensaje] = useState<MensajeSeguimiento | null>(null)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    let vivo = true
    platformApi.seguimientoMensaje({ businessId: fila.id, etapa })
      .then((m) => { if (vivo) setMensaje(m) })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : 'No se pudo armar el mensaje.') })
    return () => { vivo = false }
  }, [fila.id, etapa])

  async function enviar() {
    setError('')
    setEnviando(true)
    try {
      const r = await platformApi.enviarSeguimiento({ businessId: fila.id, etapa })
      onEnviado(`Le escribiste a ${fila.owner?.name ?? fila.name} por WhatsApp (+${r.numero}).`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar.')
      setEnviando(false)
    }
  }

  const numero = mensaje?.numero ?? fila.whatsapp
  return (
    <ModalShell title={`Seguimiento a ${fila.name}`} onClose={onClose} cerrarAlClickAfuera={false} ancho={900}>
      <div className="me-escribir">
        <div className="sa-redactar">
          <label className="sa-redactar-fila">
            <span>Mensaje</span>
            <select value={etapa} disabled={enviando} onChange={(e) => { setError(''); setMensaje(null); setEtapa(e.target.value as EtapaSeguimiento) }}>
              {etapas.map((p) => (
                <option key={p.etapa} value={p.etapa}>{p.nombre}{p.etapa === fila.etapa ? ' (su etapa)' : ''}</option>
              ))}
            </select>
          </label>
          <label className="sa-redactar-fila">
            <span>Para</span>
            <input value={[fila.owner?.name, numero ? `+${numero}` : 'sin WhatsApp'].filter(Boolean).join(' · ')} readOnly />
          </label>
          {mensaje && (
            <dl className="me-al-tocar">
              {mensaje.botones.map((b) => <div key={b.texto}><dt>{b.texto}</dt><dd>{b.hace}</dd></div>)}
            </dl>
          )}
        </div>

        <div className="me-escribir-pie">
          {error && <ErrorBox msg={error} />}
          {!error && mensaje?.impedimento && <p className="sa-nota" role="status">{mensaje.impedimento}</p>}
          {!puedeEnviar && <p className="sa-nota">Podés ver el mensaje, pero enviarlo es de un superadmin.</p>}
          <div className="sa-acciones">
            <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button type="button" onClick={enviar} disabled={!puedeEnviar || enviando || !mensaje || !!mensaje.impedimento} className="ds-hover" style={btnPrimary}>
              {enviando ? 'Enviando…' : 'Enviar por WhatsApp'}
            </button>
          </div>
        </div>

        <div className="me-escribir-vista">
          <h4>Así le llega</h4>
          <div className="me-wa">
            {mensaje ? (
              <div className="me-wa-globo">
                <p>{mensaje.texto}</p>
                <ul aria-label="Botones">{mensaje.botones.map((b) => <li key={b.texto}>{b.texto}</li>)}</ul>
              </div>
            ) : !error && <Loader />}
          </div>
        </div>
      </div>
    </ModalShell>
  )
}

/** Lo que cargó y lo que le entró, con el nombre que tiene en su módulo. */
function avance(f: FilaSeguimiento): [string, string] {
  if (f.esTraslados) return [plural(f.cargados, 'destino', 'destinos'), plural(f.pedidos, 'consulta', 'consultas')]
  if (f.modulo === 'TURNOS') return [plural(f.cargados, 'agenda', 'agendas'), plural(f.pedidos, 'turno', 'turnos')]
  if (f.modulo === 'TIENDA' || f.modulo === 'POS') return [plural(f.cargados, 'producto', 'productos'), plural(f.pedidos, 'pedido', 'pedidos')]
  return [plural(f.cargados, 'espacio', 'espacios'), plural(f.pedidos, 'reserva', 'reservas')]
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
