import { useEffect, useState } from 'react'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { platformApi } from '@/lib/platform/api'
import {
  useFetch, Card, Table, PageHeader, Loader, ErrorBox, ModalShell, Field, Solapas,
  btnGhost, btnPrimary, inputStyle, dateTime,
} from './ui'
import { OrbiUso } from './OrbiUso'

// Estado de Orbi (IA) — apex orbita.site/superadmin?seccion=orbi.
// Si el proveedor de IA falla de forma sostenida (o se agota el saldo), Orbi se
// apaga solo para TODOS los negocios y se avisa por mail a los admins. No se
// enciende solo: se rehabilita desde acá, y antes de reabrir se hace una
// llamada de prueba real al proveedor.

/** Cómo se lee cada causa. Las que no se arreglan solas llevan el enlace a donde se resuelven. */
export const MOTIVOS: Record<string, { label: string; ayuda?: { texto: string; url: string } }> = {
  PROVIDER_CREDITS: {
    label: 'Se agotó el saldo de la cuenta de Gemini',
    ayuda: { texto: 'Recargá el saldo en AI Studio', url: 'https://aistudio.google.com/billing' },
  },
  PROVIDER_AUTH: {
    label: 'Gemini rechazó la clave (inválida, revocada o sin permiso)',
    ayuda: { texto: 'Revisá la clave en AI Studio', url: 'https://aistudio.google.com/app/apikey' },
  },
  MODEL_NOT_FOUND: { label: 'El modelo de IA configurado ya no existe en Gemini' },
  PROVIDER_QUOTA: { label: 'Gemini está limitando las llamadas (cuota)' },
  PROVIDER_DOWN: { label: 'Gemini no responde (caída o problema de red)' },
  REQUEST_INVALID: { label: 'Gemini rechaza las consultas de Orbi' },
  INTERNAL: { label: 'Orbi falla por un error interno' },
  MANUAL: { label: 'Un administrador lo puso en mantenimiento' },
}
const motivoDe = (c: string | null) => (c ? MOTIVOS[c]?.label ?? c : '—')
const DONDE: Record<string, string> = { panel: 'Panel', wizard: 'Alta de negocio' }

// Dos vistas: Estado (si Orbi anda, y rehabilitarlo) y Uso (cuánto se usó y
// cuánto costó, en OrbiUso.tsx). La de Estado se refresca sola cada 30 s solo
// mientras está a la vista: al pasar a Uso se desmonta y deja de pedir.
type Vista = 'estado' | 'uso'
const VISTAS: { id: Vista; texto: string }[] = [
  { id: 'estado', texto: 'Estado' },
  { id: 'uso', texto: 'Uso' },
]

export function TabOrbi() {
  const [vista, setVista] = useState<Vista>('estado')
  // Las solapas van debajo del título de cada vista, y en el celular (donde el
  // título está en la barra) son lo primero: por eso las dibuja cada una.
  const solapas = <div className="co-vistas"><Solapas etiqueta="Vista de Orbi" valor={vista} onCambiar={setVista} opciones={VISTAS} /></div>
  return vista === 'estado' ? <EstadoDeOrbi solapas={solapas} /> : <OrbiUso solapas={solapas} />
}

function EstadoDeOrbi({ solapas }: { solapas: React.ReactNode }) {
  const [tick, setTick] = useState(0)
  const refrescar = () => setTick((k) => k + 1)
  // Se vuelve a pedir cada 30 s con la pestaña visible: si otro admin lo
  // rehabilita, o se apaga solo, la pantalla no se queda mostrando lo viejo.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') refrescar()
    }, 30_000)
    return () => clearInterval(t)
  }, [])
  const { data, error, loading } = useFetch(() => platformApi.orbiEstado(), [tick])

  const [rehabilitando, setRehabilitando] = useState(false)
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null)
  const [pidiendoMantenimiento, setPidiendoMantenimiento] = useState(false)

  async function rehabilitar() {
    setRehabilitando(true)
    setResultado(null)
    try {
      const r = await platformApi.orbiRehabilitar()
      setResultado(
        r.ok
          ? { ok: true, texto: 'Orbi volvió a estar activo. La llamada de prueba a Gemini salió bien.' }
          : { ok: false, texto: `Sigue en mantenimiento: ${motivoDe(r.categoria)}. ${r.detalle}` },
      )
      refrescar()
    } catch (e) {
      setResultado({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo rehabilitar. Probá de nuevo.' })
    } finally {
      setRehabilitando(false)
    }
  }

  if (loading && !data) return <div className="sa-pantalla"><PageHeader title="Orbi" />{solapas}<Loader /></div>
  if (error || !data) {
    return (
      <div className="sa-pantalla">
        <PageHeader title="Orbi" />
        {solapas}
        <ErrorBox msg="No se pudo cargar el estado de Orbi." action={<button type="button" className="ds-hover" style={btnGhost} onClick={refrescar}>Reintentar</button>} />
      </div>
    )
  }

  const { estado, fallasUltimaHora, ultimasFallas } = data
  const enMantenimiento = estado.status === 'MAINTENANCE'
  const ayuda = estado.reason ? MOTIVOS[estado.reason]?.ayuda : undefined

  return (
    <div className="sa-pantalla">
      <PageHeader
        title="Orbi"
        subtitle="Si Gemini falla seguido, se apaga para todos los negocios y se avisa por mail a los admins."
        accion="final"
        action={
          <button type="button" className="ds-hover" style={btnGhost} onClick={refrescar} aria-label="Actualizar el estado">
            <RefreshCw size={15} aria-hidden /> Actualizar
          </button>
        }
      />

      {solapas}

      {/* Andando es un renglón. En mantenimiento ocupa la pantalla: es lo único que hay que resolver acá. */}
      <section className="co-orbi" data-mal={enMantenimiento ? '' : undefined} aria-label="Estado de Orbi">
        <div className="co-orbi-que">
          <h2>{enMantenimiento ? 'En mantenimiento' : 'Activo'}</h2>
          {enMantenimiento ? (
            <>
              <p>Los negocios ven un aviso.</p>
              <dl className="co-orbi-datos">
                <div><dt>Qué pasó</dt><dd>{motivoDe(estado.reason)}</dd></div>
                <div><dt>Desde</dt><dd>{estado.trippedAt ? dateTime(estado.trippedAt) : '—'}</dd></div>
                <div><dt>Quién</dt><dd>{estado.trippedBy === 'auto' ? 'Se apagó solo' : 'Lo puso un administrador'}</dd></div>
              </dl>
              {estado.detail && <p>{estado.detail}</p>}
              {ayuda && (
                <a href={ayuda.url} target="_blank" rel="noreferrer" className="co-orbi-ayuda">
                  {ayuda.texto} <ExternalLink size={15} aria-hidden />
                </a>
              )}
            </>
          ) : (
            <p className="sa-nota">Última respuesta buena de Gemini: {estado.lastOkAt ? dateTime(estado.lastOkAt) : 'sin registro todavía'}</p>
          )}
        </div>

        <div className="co-orbi-hacer">
          {enMantenimiento ? (
            <button type="button" className="ds-hover" disabled={rehabilitando} style={{ ...btnPrimary, background: 'var(--color-on-primary)', color: 'var(--color-error)' }} onClick={() => void rehabilitar()}>
              {rehabilitando ? 'Probando con Gemini…' : 'Rehabilitar Orbi'}
            </button>
          ) : (
            <button type="button" className="ds-hover" style={btnGhost} onClick={() => setPidiendoMantenimiento(true)}>
              Poner en mantenimiento
            </button>
          )}
          {enMantenimiento && (
            <p className="sa-nota">
              Al rehabilitar se hace una llamada real a Gemini. Si no contesta, Orbi sigue en mantenimiento y acá ves el motivo. No se rehabilita solo.
            </p>
          )}
        </div>
      </section>

      {/* aria-live: el resultado de rehabilitar tiene que anunciarse, no solo aparecer. */}
      <div role="status" aria-live="polite" className="co-orbi-resultado">
        {resultado && (resultado.ok
          ? <div className="sa-aviso" data-tono="green">{resultado.texto}</div>
          : <ErrorBox msg={resultado.texto} />)}
      </div>

      <Card
        title="Últimas fallas del proveedor"
        subtitle={`${fallasUltimaHora} en la última hora · solo se guardan 30 días, sin texto de las personas`}
        noPad
      >
        <Table
          head={['Cuándo', 'Dónde', 'Qué pasó', 'Detalle']}
          rows={ultimasFallas.map((f, i) => ({
            key: `${f.createdAt}-${i}`,
            movil: { titulo: <span className="co-entero">{motivoDe(f.category)}</span>, detalle: [`${dateTime(f.createdAt)} · ${DONDE[f.surface] ?? f.surface}${f.httpStatus ? ` · ${f.httpStatus}` : ''}`, f.detail && <span key="d" className="co-entero">{f.detail}</span>] },
            cells: [
              dateTime(f.createdAt),
              DONDE[f.surface] ?? f.surface,
              <span key="m" className="sa-fuerte">{motivoDe(f.category)}{f.httpStatus ? <span className="sa-apagado"> · {f.httpStatus}</span> : null}</span>,
              <span key="d" className="sa-detalle-log" style={{ overflowWrap: 'anywhere' }}>{f.detail}</span>,
            ],
          }))}
          alignRight={[]}
          vacio="Ninguna falla guardada."
        />
      </Card>

      {pidiendoMantenimiento && (
        <PonerEnMantenimiento
          onCerrar={() => setPidiendoMantenimiento(false)}
          onHecho={() => {
            setPidiendoMantenimiento(false)
            setResultado(null)
            refrescar()
          }}
        />
      )}
    </div>
  )
}

function PonerEnMantenimiento({ onCerrar, onHecho }: { onCerrar: () => void; onHecho: () => void }) {
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  return (
    <ModalShell title="Poner a Orbi en mantenimiento" onClose={onCerrar}>
      <div className="sa-formulario">
      <p className="sa-parrafo">
        Ningún negocio va a poder usar a Orbi (ni el panel ni el alta de negocios) hasta que lo rehabilites. Se avisa por mail a todos los admins.
      </p>
      <Field label="Motivo (opcional)" hint="Lo ven los admins en el mail y en esta pantalla.">
        <input
          className="ds-field"
          style={{ ...inputStyle, width: '100%' }}
          value={motivo}
          maxLength={200}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej.: cambio de modelo de IA"
        />
      </Field>
      {error && <ErrorBox msg={error} />}
      <div className="sa-acciones">
        <button type="button" className="ds-hover" style={btnGhost} onClick={onCerrar}>Cancelar</button>
        <button
          type="button"
          className="ds-hover"
          disabled={enviando}
          style={{ ...btnPrimary, background: 'var(--color-error)' }}
          onClick={async () => {
            setEnviando(true)
            setError('')
            try {
              await platformApi.orbiMantenimiento(motivo.trim() || undefined)
              onHecho()
            } catch (e) {
              setError(e instanceof Error ? e.message : 'No se pudo poner en mantenimiento.')
              setEnviando(false)
            }
          }}
        >
          {enviando ? 'Poniendo…' : 'Poner en mantenimiento'}
        </button>
      </div>
      </div>
    </ModalShell>
  )
}
