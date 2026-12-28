import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Check } from 'lucide-react'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { platformApi, type McpSolicitud } from '@/lib/platform/api'
import { guardarConexionPendiente, olvidarConexionPendiente } from '@/lib/platform/conexionClaude'
import { OrbitLogo, btnGhost, btnPrimary } from '@/modules/superadmin/ui'
import { ESTILO } from '@/modules/superadmin/estilo'
import { Consentimiento as ConsentimientoAnterior } from '@/modules/superadmin/anterior/Consentimiento'
import { SegunElEquipo } from '@/modules/superadmin/SegunElEquipo'

// Pantalla donde un superadmin autoriza que SU Claude se conecte a Órbita (Marketing: prospección y videos, con un solo conector).
//
// Claude abre `api.orbita.site/api/v1/mcp/oauth/authorize`, la API valida el pedido y manda a la persona acá con `req`
// (la solicitud firmada). Acá se ve a qué se está dando acceso y se aprueba o se cancela; la API devuelve la dirección
// de Claude a la que volver. Servidor del conector: apps/api/src/marketing/prospeccion/mcp/.
//
// Si todavía no hay sesión, RequireAuth manda al login y se pierde la dirección: por eso `req` se guarda en la pestaña
// y, al entrar al panel, pages/superadmin/index.tsx vuelve acá (ver RetomarConexionPendiente).

export default function ConectarClaudePage() {
  const router = useRouter()
  const req = typeof router.query.req === 'string' ? router.query.req : ''
  useEffect(() => { if (req) guardarConexionPendiente(req) }, [req])
  return (
    <RequireAuth type="platform_admin">
      <SegunElEquipo
        nuevo={<Consentimiento req={req} listo={router.isReady} />}
        anterior={<ConsentimientoAnterior req={req} listo={router.isReady} />}
      />
    </RequireAuth>
  )
}

const ancho: React.CSSProperties = { width: '100%', height: 48, fontSize: 15, textDecoration: 'none' }

function Consentimiento({ req, listo }: { req: string; listo: boolean }) {
  const [datos, setDatos] = useState<McpSolicitud | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState<'aprobar' | 'cancelar' | null>(null)
  // Después de decidir se muestra un resultado en Órbita y, un instante más tarde, se vuelve a Claude (no un salto en seco).
  const [hecho, setHecho] = useState<{ aprobo: boolean; redirect: string } | null>(null)

  useEffect(() => {
    if (!hecho) return
    const t = window.setTimeout(() => window.location.assign(hecho.redirect), 2200)
    return () => window.clearTimeout(t)
  }, [hecho])

  useEffect(() => {
    if (!listo) return
    if (!req) { setError('Falta la solicitud de conexión. Volvé a agregar el conector desde Claude.'); return }
    let cancelado = false
    platformApi.mcpSolicitud(req)
      .then((d) => { if (!cancelado) setDatos(d) })
      .catch((e: unknown) => {
        if (cancelado) return
        olvidarConexionPendiente()
        setError(e instanceof Error ? e.message : 'No se pudo leer la solicitud')
      })
    return () => { cancelado = true }
  }, [listo, req])

  const resolver = async (decision: 'aprobar' | 'cancelar') => {
    setEnviando(decision)
    try {
      const { redirect } = await platformApi.mcpResolver(req, decision)
      olvidarConexionPendiente()
      setHecho({ aprobo: decision === 'aprobar', redirect })
    } catch (e) {
      olvidarConexionPendiente()
      setError(e instanceof Error ? e.message : 'No se pudo completar la conexión')
      setEnviando(null)
    }
  }

  return (
    <div className="sa-panel">
    <style dangerouslySetInnerHTML={{ __html: ESTILO }} />
    <main className="mk-permiso">
      <div>
        <OrbitLogo />
        <h1>Conectar Claude a Órbita</h1>

        {hecho ? (
          <>
            <div role="status">
              <h2>{hecho.aprobo ? 'Listo: Claude quedó conectado a Órbita' : 'Conexión cancelada'}</h2>
              <p>
                {hecho.aprobo
                  ? 'Ya podés pedirle a tu Claude que genere videos para la cola de aprobación o que analice cuentas. Todo lo que haga queda para que lo revise una persona.'
                  : 'No se conectó nada. Podés volver a intentarlo desde Claude cuando quieras.'}
              </p>
              <p className="sa-nota">Volviendo a Claude…</p>
            </div>
            <a href={hecho.redirect} className="ds-hover" style={{ ...btnPrimary, ...ancho }}>Volver a Claude ahora</a>
          </>
        ) : error ? (
          <>
            <div role="alert" className="sa-aviso" data-tono="amber"><span>{error}</span></div>
            <a href="/superadmin?seccion=marketing" className="ds-hover" style={{ ...btnGhost, ...ancho }}>Volver al panel</a>
          </>
        ) : !datos ? (
          <p>Leyendo la solicitud…</p>
        ) : (
          <>
            <p>
              <b>{datos.cliente}</b> ({datos.retorno}) pide acceso en tu nombre, con la cuenta <b>{datos.usuario}</b>.
            </p>
            <div>
              <h2>Qué podrá hacer</h2>
              <ul>
                {datos.permisos.map((p) => <li key={p}><Check size={17} strokeWidth={2.2} aria-hidden="true" /><span>{p}</span></li>)}
              </ul>
            </div>
            <p className="sa-nota">
              No puede enviar mensajes, contactar a nadie, publicar ni borrar datos: todo mensaje y todo video lo revisa y lo aprueba una persona.
              El acceso se puede cortar cuando quieras desde Marketing → «Desconectar Claude».
            </p>
            <div className="mk-permiso-botones">
              <button type="button" onClick={() => resolver('aprobar')} disabled={enviando !== null} className="ds-hover" style={{ ...btnPrimary, ...ancho }}>
                {enviando === 'aprobar' ? 'Conectando…' : 'Autorizar'}
              </button>
              <button type="button" onClick={() => resolver('cancelar')} disabled={enviando !== null} className="ds-hover" style={{ ...btnGhost, ...ancho }}>Cancelar</button>
            </div>
          </>
        )}
      </div>
    </main>
    </div>
  )
}
