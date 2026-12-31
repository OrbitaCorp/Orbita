import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Copy, ExternalLink } from 'lucide-react'
import { ApiError, crearCodigoPorOrbita, getWhatsappPorOrbita, type PorOrbitaEstado } from '@/lib/api'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Modal } from '@/design-system/components/Modal'
import { esTiendaDemo } from '@/lib/demo/modo'
import { IconoWhatsapp, VERDE } from '@/modules/landing/components/v2/whatsappOrbita'
import { SABIAS_QUE } from '../../whatsapp/SabiasQueAvanzado'

// Inicio → «Manejá tu tienda por WhatsApp»: el dueño le escribe al WhatsApp de ÓRBITA desde el celular que cargó en la
// tienda y lo reconoce solo (WhatsappDuenosService#vincularPorCelular); otro celular (un socio, un empleado) se suma con
// «Sumar otro número», que da el código «VINCULAR 123456». Desde ahí carga productos con fotos, cambia precios, stock, descuentos y cupones, ve pedidos e importa un Excel
// (apps/api/src/whatsapp/whatsapp-dueno-asistente.ts). Con el plan Avanzado (o en la prueba) y sin conectar
// nada; con el plan Base la tarjeta cuenta que es del Avanzado y lleva a Suscripción. Solo se muestra si el
// superadmin lo prendió (el número viene null si no) y a propietario o administrador (el resto recibe 403 y no ve nada).

interface Props {
  onToast: (m: string) => void
  /**
   * Abre Configuración → Suscripción (lo usa quien todavía no tiene el plan Avanzado). Sin esto, a quien no lo tiene
   * no se le muestra nada: es el caso de la app de celular, donde no se invita a pagar (lib/app/enApp.ts).
   */
  onVerPlan?: () => void
  /** En qué módulo está: Turnos la muestra en Recordatorios y mensajes y habla de la agenda, no de productos. */
  modulo?: 'tienda' | 'turnos'
  /** Celular (Inicio como app): una fila simple arriba de todo, sin la explicación larga. */
  compacto?: boolean
}

const TEXTOS = {
  tienda: {
    titulo: 'Manejá tu tienda por WhatsApp',
    sinPlan: SABIAS_QUE,
    queHace: 'Orbi es tu asistente: le mandás la foto de un producto y lo carga, te arma la imagen para publicar, cambia precios y stock, y te cuenta tus ventas.',
    desde: 'desde el celular que cargaste en tu tienda y te reconoce solo: mandale la foto de un producto y lo carga, pedile la imagen para publicar, cambiá precios, stock, descuentos y cupones, o mandale un Excel. Todo cambio te lo confirma antes de hacerlo.',
    para: 'para manejar tu tienda',
  },
  turnos: {
    titulo: 'Manejá tu agenda por WhatsApp',
    sinPlan: '¿Sabías que con el Avanzado podés manejar tu agenda por WhatsApp?',
    queHace: 'Orbi es tu asistente: le decís «el lunes no trabajo» y cierra el día, te cuenta qué turnos tenés, anota o mueve uno y cambia precios.',
    desde: 'desde el celular que cargaste en tu negocio y te reconoce solo: preguntale qué turnos tenés, decile «el lunes no trabajo», pedile que anote o mueva un turno, que cambie un precio o que anote un gasto. Todo cambio te lo confirma antes de hacerlo. Es el WhatsApp de Órbita: tus clientes no ven esta charla.',
    para: 'para manejar tu agenda',
  },
} as const

const digitos = (n: string) => n.replace(/\D/g, '')
const enlace = (numero: string, texto?: string) => `https://wa.me/${digitos(numero)}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function ManejaPorWhatsapp({ onToast, onVerPlan, modulo = 'tienda', compacto = false }: Props) {
  const txt = TEXTOS[modulo]
  const [estado, setEstado] = useState<PorOrbitaEstado | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [codigo, setCodigo] = useState<{ codigo: string; expiraAt: string; numero: string } | null>(null)
  const [generando, setGenerando] = useState(false)
  const [listo, setListo] = useState(false)
  const [ahora, setAhora] = useState(() => Date.now())

  const cargar = useCallback(async () => {
    try {
      setEstado(await getWhatsappPorOrbita())
    } catch {
      setEstado(null) // sin permiso o sin conexión: la tarjeta no se muestra
    }
  }, [])

  useEffect(() => {
    if (!esTiendaDemo()) void cargar()
  }, [cargar])

  // Con el código a la vista: cada 3 segundos se mira si el número ya se vinculó, y corre la cuenta regresiva.
  const antes = estado?.numeros.length ?? 0
  useEffect(() => {
    if (!abierto || !codigo || listo) return
    let activo = true
    const consulta = setInterval(async () => {
      try {
        const e = await getWhatsappPorOrbita()
        if (!activo) return
        setEstado(e)
        if (e.numeros.length > antes) setListo(true)
      } catch {
        /* se reintenta en el próximo ciclo */
      }
    }, 3000)
    const reloj = setInterval(() => setAhora(Date.now()), 1000)
    return () => { activo = false; clearInterval(consulta); clearInterval(reloj) }
  }, [abierto, codigo, listo]) // eslint-disable-line react-hooks/exhaustive-deps

  const generar = async () => {
    setGenerando(true)
    try {
      setCodigo(await crearCodigoPorOrbita())
      setAhora(Date.now())
    } catch (e) {
      onToast(e instanceof ApiError && e.status < 500 ? e.message : 'No se pudo generar el código')
    } finally {
      setGenerando(false)
    }
  }

  const abrir = () => {
    setAbierto(true)
    setListo(false)
    setCodigo(null)
    void generar()
  }

  const copiar = async () => {
    if (!codigo) return
    try {
      await navigator.clipboard.writeText(`VINCULAR ${codigo.codigo}`)
      onToast('Mensaje copiado')
    } catch {
      onToast('No se pudo copiar: escribilo a mano')
    }
  }

  if (!estado?.numero) return null
  const numero = estado.numero
  const faltan = codigo ? Math.max(0, Math.round((new Date(codigo.expiraAt).getTime() - ahora) / 1000)) : 0
  const vencio = !!codigo && faltan === 0 && !listo
  const lleno = estado.numeros.length >= estado.limite
  const sinPlan = estado.disponible === false

  const modal = (
    <>
      <Modal
        isOpen={abierto}
        onClose={() => { setAbierto(false); void cargar() }}
        title="Sumar otro número"
        variant={listo ? 'success' : 'default'}
        maxWidth={480}
        footer={<Button size="sm" variant={listo ? 'primary' : 'outline'} onClick={() => { setAbierto(false); void cargar() }}>{listo ? 'Listo' : 'Cerrar'}</Button>}
      >
        {listo ? (
          <p className="mpw-p">Tu número quedó vinculado. Ya le podés escribir a Orbi al <strong>{numero}</strong> {txt.para}.</p>
        ) : (
          <div className="mpw-modal">
            <p className="mpw-p">Desde el celular que querés sumar (el de un socio, un empleado u otro tuyo), mandá este mensaje al WhatsApp de Órbita (<strong>{numero}</strong>):</p>
            {generando && !codigo && <p className="mpw-p">Generando el código…</p>}
            {codigo && (
              <>
                <div className={`mpw-codigo${vencio ? ' mpw-vencido' : ''}`} aria-live="polite">VINCULAR {codigo.codigo.slice(0, 3)} {codigo.codigo.slice(3)}</div>
                <div className="mpw-fila">
                  {!vencio && <Button size="sm" onClick={() => window.open(enlace(codigo.numero, `VINCULAR ${codigo.codigo}`), '_blank', 'noreferrer')}><ExternalLink size={14} aria-hidden /> Abrir WhatsApp</Button>}
                  <Button size="sm" variant="outline" onClick={() => void copiar()} disabled={vencio}><Copy size={14} aria-hidden /> Copiar mensaje</Button>
                </div>
                {vencio
                  ? <p className="mpw-p">El código venció. <button type="button" className="mpw-boton-link" onClick={() => void generar()} disabled={generando}>Generar uno nuevo</button></p>
                  : <p className="mpw-nota">Esperando tu mensaje… el código vence en {mmss(faltan)} y sirve una sola vez.</p>}
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  )

  if (sinPlan && !onVerPlan) return null

  if (compacto && sinPlan) {
    return (
      <div className="mpw-c">
        <style>{CSS}</style>
        <button type="button" className="mpw-c-fila mpw-c-plan" onClick={onVerPlan}>
          <IconoWhatsapp size={22} color={VERDE} />
          <span className="mpw-c-txt">
            <span className="mpw-c-t">¿Sabías que podés manejar tu tienda por WhatsApp?</span>
            <span className="mpw-c-d">Con el plan Avanzado. Mirá qué incluye</span>
          </span>
          <ChevronRight size={18} aria-hidden className="mpw-c-chev" />
        </button>
      </div>
    )
  }

  if (compacto) {
    return (
      <div className="mpw-c">
        <style>{CSS}</style>
        <a className="mpw-c-fila" href={enlace(numero)} target="_blank" rel="noreferrer">
          <IconoWhatsapp size={22} color={VERDE} />
          <span className="mpw-c-txt">
            <span className="mpw-c-t">Manejá tu tienda por WhatsApp</span>
            <span className="mpw-c-d">Escribile a Orbi al {numero}</span>
          </span>
          <ChevronRight size={18} aria-hidden className="mpw-c-chev" />
        </a>
        {!lleno && (
          <button type="button" className="mpw-c-sumar" onClick={abrir}>Sumar otro número</button>
        )}
        {modal}
      </div>
    )
  }

  return (
    <Card
      padding="sm"
      // En Turnos es un bloque más de la pantalla: sin borde ni color propio.
      style={modulo === 'turnos' ? { padding: '20px 24px', background: 'var(--tuf-pieza)', border: '1px solid transparent', borderRadius: 18 } : {
        marginBottom: 16,
        background: `linear-gradient(135deg, color-mix(in srgb, ${VERDE} 7%, var(--color-surface)) 0%, var(--color-surface) 62%)`,
        border: `1px solid color-mix(in srgb, ${VERDE} 28%, var(--color-border))`,
        borderLeft: `3px solid ${VERDE}`,
      }}
    >
      <style>{CSS}</style>
      <div className="mpw">
        <div className="mpw-principal">
          <div className="mpw-icono" aria-hidden="true">
            <IconoWhatsapp size={20} color={VERDE} />
          </div>
          <div className="mpw-texto">
            <p className="mpw-titulo">{sinPlan ? txt.sinPlan : txt.titulo}</p>
            <p className="mpw-desc">
              {sinPlan
                ? txt.queHace
                : <>Escribile a Orbi al <strong>{numero}</strong> {txt.desde}</>}
            </p>
          </div>
        </div>
        <div className="mpw-acciones">
          {sinPlan ? <Button size="sm" onClick={onVerPlan}>Ver qué incluye</Button> : <a className="mpw-cta ds-hover" href={enlace(numero)} target="_blank" rel="noreferrer">
            <IconoWhatsapp size={15} color="currentColor" />
            Abrir el chat
            <ExternalLink size={13} aria-hidden style={{ opacity: 0.85 }} />
          </a>}
          {/* Otro celular (un socio, un empleado, o el tuyo si cargaste otro número en la tienda): ese sí necesita el código. */}
          {!sinPlan && !lleno && (
            <Button
              size="sm"
              variant="secondary"
              onClick={abrir}
              style={{
                height: 34,
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border-strong)',
                color: 'var(--color-text)',
              }}
            >
              Sumar otro número
            </Button>
          )}
        </div>
      </div>

      {modal}
    </Card>
  )
}

const CSS = `
.mpw { display: flex; align-items: center; justify-content: space-between; gap: 14px 16px; flex-wrap: wrap; }
.mpw-principal { display: flex; align-items: flex-start; gap: 14px; flex: 1 1 360px; min-width: 0; }
.mpw-icono { width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0; display: grid; place-items: center; background: color-mix(in srgb, ${VERDE} 14%, transparent); border: 1px solid color-mix(in srgb, ${VERDE} 24%, transparent); }
.mpw-texto { flex: 1; min-width: 0; }
.mpw-titulo { margin: 0; font-size: 14.5px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); }
.mpw-desc { margin: 4px 0 0; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
.mpw-desc strong { color: var(--color-text); font-weight: 600; }
.mpw-acciones { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.mpw-cta { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: 8px; background: #168740; color: #FFFFFF; font-size: 13px; font-weight: 600; text-decoration: none; white-space: nowrap; box-shadow: 0 1px 2px rgba(22, 135, 64, 0.22); transition: background 150ms ease, box-shadow 150ms ease; }
.mpw-cta:hover { background: #137437; }
.mpw-cta:focus-visible { outline: 2px solid ${VERDE}; outline-offset: 2px; }
@media (max-width: 560px) {
  .mpw-icono { width: 34px; height: 34px; border-radius: 8px; }
  .mpw-principal { gap: 10px; }
  .mpw-acciones { width: 100%; }
}
.mpw-c { display: flex; flex-direction: column; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; }
.mpw-c-fila { display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 10px 14px; text-decoration: none; color: var(--color-text); -webkit-tap-highlight-color: transparent; }
.mpw-c-fila:active { background: var(--color-surface-alt); }
.mpw-c-plan { width: 100%; border: none; background: transparent; font: inherit; text-align: left; cursor: pointer; }
.mpw-c-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mpw-c-t { font-size: 15px; font-weight: 600; }
.mpw-c-d { font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mpw-c-chev { color: var(--color-muted); flex-shrink: 0; }
.mpw-c-sumar { min-height: 44px; padding: 0 14px; border: none; border-top: 1px solid var(--color-border); background: transparent; color: var(--color-primary); font: inherit; font-size: 14px; font-weight: 500; text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.mpw-c-fila:focus-visible, .mpw-c-sumar:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
.mpw-modal { display: flex; flex-direction: column; gap: 12px; }
.mpw-p { margin: 0; font-size: 14px; line-height: 1.55; color: var(--color-body); }
.mpw-codigo { padding: 18px 12px; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-surface-alt); text-align: center; font-family: "Geist Mono", ui-monospace, monospace; font-size: 24px; font-weight: 600; letter-spacing: 0.04em; color: var(--color-text); }
.mpw-vencido { opacity: 0.45; text-decoration: line-through; }
.mpw-fila { display: flex; gap: 10px; flex-wrap: wrap; }
.mpw-nota { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--color-muted); }
.mpw-boton-link { padding: 0; border: none; background: none; cursor: pointer; font: inherit; color: inherit; text-decoration: underline; }
`
