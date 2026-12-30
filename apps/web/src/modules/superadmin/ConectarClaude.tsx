import { useState } from 'react'
import { platformApi } from '@/lib/platform/api'
import type { ToastVariant } from '@/design-system/components/Toast'
import { btnGhostSm, btnPrimary, Chip, ConfirmModal, useFetch } from './ui'

// Conectar el Claude de cada persona a Órbita para generar videos y gestionar tutoriales. Se agrega una vez en Claude,
// se autoriza con la cuenta de la organización y vale para todo el equipo. Servidor del conector:
// apps/api/src/marketing/prospeccion/mcp/.
//
// Sin conectar tiene que verse: va en azul, con los pasos ya abiertos para que no haya que buscar nada. Conectado es un
// renglón callado al lado del título (en el celular, al final). El estado es el de ESTA persona (GET /platform/mcp/estado).

type Aviso = { variant: ToastVariant; title: string; description?: string }

export const URL_CONECTOR = 'https://api.orbita.site/api/v1/mcp'

export function ConectarClaude({ puedeEditar, setAviso }: { puedeEditar: boolean; setAviso: (a: Aviso) => void }) {
  const [tick, setTick] = useState(0)
  const { data, loading } = useFetch(() => platformApi.mcpEstado(), [tick])
  // null = según el estado (abierto si todavía no está conectado); true/false = lo que eligió la persona.
  const [manual, setManual] = useState<boolean | null>(null)
  const [desconectar, setDesconectar] = useState(false)

  const conectado = data?.conectado === true
  const sabe = data !== null
  const abierto = manual ?? (sabe && !conectado)

  const copiar = async (texto: string, que: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      setAviso({ variant: 'success', title: `${que} copiado` })
    } catch {
      setAviso({ variant: 'error', title: 'No se pudo copiar', description: 'Seleccionalo y copialo a mano.' })
    }
  }

  const falta = sabe && !conectado
  const paraQue = 'Un solo conector para generar videos y actualizar tutoriales con el Claude que ya usás. Se conecta una vez por persona, y todo lo que haga queda para que lo revise el equipo.'

  return (
    <>
      <section aria-label="Conectar Claude a Órbita" className={falta ? 'mk-claude sa-conexion' : 'mk-claude'} data-falta={falta ? '' : undefined}>
        <div className={falta ? 'sa-conexion-fila' : 'mk-claude-fila'}>
          <div>
            <h2>Conectá tu Claude a Órbita</h2>
            <Chip dot tone={loading || !sabe ? 'gray' : conectado ? 'green' : 'amber'} text={loading ? 'Verificando…' : !sabe ? 'Claude' : conectado ? 'Tu Claude está conectado' : 'Tu Claude todavía no está conectado'} />
            {falta && <p>{paraQue}</p>}
          </div>
          <div className="sa-varios">
            <button type="button" onClick={() => setManual(!abierto)} aria-expanded={abierto} className={falta ? 'ds-hover' : 'mk-quieto'} style={falta ? (abierto ? btnGhostSm : btnPrimary) : undefined}>
              {abierto ? 'Ocultar los pasos' : conectado ? 'Ver cómo se conecta' : 'Conectar Claude'}
            </button>
            {conectado && puedeEditar && (
              <button type="button" onClick={() => setDesconectar(true)} className="mk-quieto">Desconectar</button>
            )}
          </div>
        </div>

        {abierto && (
          <div className="sa-pasos">
            {!falta && <p>{paraQue}</p>}
            <ol>
              <li>En Claude, abrí <b>Configuración → Conectores</b> y elegí <b>«Agregar conector personalizado»</b>.</li>
              <li>Llamalo «Órbita» y pegá esta dirección:</li>
              <li>Claude te manda a una pantalla del panel: iniciá sesión con tu cuenta de la organización y tocá <b>Autorizar</b>.</li>
            </ol>
            <div className="sa-direccion">
              <code>{URL_CONECTOR}</code>
              <button type="button" onClick={() => copiar(URL_CONECTOR, 'La dirección')} className="ds-hover" style={btnGhostSm}>Copiar dirección</button>
              <button type="button" onClick={() => { setManual(null); setTick((n) => n + 1) }} className="ds-hover" style={btnGhostSm}>Ya lo conecté: verificar</button>
            </div>
            <p>
              <b>Para generar videos</b> usá el mismo conector desde <b>Claude Code</b> en tu computadora (aparece solo si entrás con la misma cuenta) y pedile «generame 3 videos». La primera vez Claude baja solo las herramientas de videos y te pide permiso. Para buscar clientes, comentar o leer videos alcanza con el chat de Claude.
            </p>
            <p className="sa-nota">
              Pueden conectarlo los superadmins con correo del equipo (@orbita.site o @orbita-corp.com). Claude no puede enviar mensajes, publicar ni aprobar: eso siempre lo hace una persona.
            </p>
          </div>
        )}
      </section>

      {desconectar && (
        <ConfirmModal
          title="Desconectar Claude"
          body="Se corta el acceso de todos los Claude conectados con tu usuario. Lo ya guardado (análisis y videos) no se toca. Para volver a usarlo hay que autorizar la conexión otra vez desde Claude."
          confirmLabel="Desconectar"
          onCancel={() => setDesconectar(false)}
          onConfirm={async () => {
            const r = await platformApi.mcpDesconectar()
            setDesconectar(false)
            setAviso({ variant: 'success', title: r.revocados ? 'Claude desconectado' : 'No había conexiones activas' })
            setTick((n) => n + 1)
          }}
        />
      )}
    </>
  )
}
