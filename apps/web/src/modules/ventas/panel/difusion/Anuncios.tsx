import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/router'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { Button } from '@/design-system/components/Button'
import { Input } from '@/design-system/components/Input'
import { SkeletonText } from '@/design-system/components/Skeleton'
import {
  ApiError,
  panelGetMetaPixel,
  panelGuardarClaveMeta,
  panelGuardarMetaPixel,
  panelQuitarClaveMeta,
  panelQuitarMetaPixel,
  type ApiMetaPixel,
} from '@/lib/api'
import { adminPath, currentSlug } from '@/lib/tenant'

// Difusión → Anuncios: el píxel de Meta PROPIO de la tienda (paquete Avanzado). No pide Instagram conectado: el píxel
// es de la cuenta publicitaria del dueño, no de su Instagram.
//
// Dos pasos, el segundo opcional:
//  1. El número del píxel: la tienda le cuenta a Meta visitas, productos vistos, carritos y compras desde el navegador
//     (lib/analytics/pixelTienda.ts).
//  2. La clave de la API de Conversiones: además, cada venta se avisa desde el servidor (apps/api/src/meta-pixel), y
//     cuentan las que el navegador pierde.
// Con Base la pantalla se ve igual de clara: qué es y que viene con Avanzado. Si deja Avanzado, el píxel deja de
// correr pero queda guardado.

const ADMINISTRADOR_DE_EVENTOS = 'https://business.facebook.com/events_manager2'

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

const mensaje = (e: unknown) => (e instanceof ApiError ? e.message : 'No se pudo guardar. Probá de nuevo en un momento.')

export function Anuncios() {
  const router = useRouter()
  const [datos, setDatos] = useState<ApiMetaPixel | null>(null)
  const [errorCarga, setErrorCarga] = useState(false)

  useEffect(() => {
    let vivo = true
    panelGetMetaPixel().then((d) => { if (vivo) setDatos(d) }).catch(() => { if (vivo) setErrorCarga(true) })
    return () => { vivo = false }
  }, [])

  const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
  const moduloPadre = (router.query.moduloPadre as string) ?? 'ventas'
  const irAAvanzado = () => router.push({ pathname: adminPath(negocioId, moduloPadre, 'avanzado') })

  return (
    <div className="anu">
      <style>{CSS}</style>
      <section className="dif-tarjeta anu-bloque" aria-labelledby="anu-titulo">
        <h2 id="anu-titulo" className="anu-titulo">Píxel de Meta</h2>
        <p className="anu-texto">
          Con tu píxel, Meta sabe quién visita tu tienda y quién compra. Así tus anuncios de Instagram y Facebook llegan a
          gente parecida a tus clientes, y ves cuántas ventas trajo cada anuncio.
        </p>

        {errorCarga ? (
          <p className="anu-error" role="alert">No se pudo cargar. Recargá la página.</p>
        ) : !datos ? (
          <div className="anu-cargando" aria-hidden="true">
            <SkeletonText width="60%" height={12} />
            <SkeletonText width="40%" height={12} delay={60} />
          </div>
        ) : !datos.tieneAvanzado ? (
          <div className="anu-avanzado">
            <p className="anu-texto">
              El píxel es parte del paquete Avanzado.
              {datos.pixelId ? ' El que cargaste quedó guardado: vuelve a funcionar apenas actives Avanzado.' : ''}
            </p>
            <Button variant="primary" onClick={irAAvanzado}>Ver Avanzado</Button>
          </div>
        ) : (
          <Pixel datos={datos} onCambio={setDatos} />
        )}
      </section>

      {datos?.tieneAvanzado && datos.pixelId && (
        <section className="dif-tarjeta anu-bloque" aria-labelledby="anu-servidor">
          <h2 id="anu-servidor" className="anu-titulo">Ventas avisadas desde Órbita</h2>
          <p className="anu-texto">
            Recomendado. Además del navegador, Órbita le avisa a Meta cada venta apenas se confirma (con Mercado Pago, cuando
            se aprueba el pago; también las que cierra Orbi por chat). Así cuentan las compras que el navegador pierde: quien
            usa un bloqueador, un iPhone, o cierra antes de volver de Mercado Pago.
          </p>
          <Clave datos={datos} onCambio={setDatos} />
        </section>
      )}

      {datos?.tieneAvanzado && (
        <p className="anu-nota">
          Solo corre en tu tienda, nunca en el panel ni en la vista previa. Quien elige «Solo necesarias» en el aviso de
          cookies no se mide, y las políticas de cookies y de privacidad de tu tienda lo cuentan solas.
        </p>
      )}
    </div>
  )
}

// ─── Paso 1: el número del píxel ───────────────────────────────────────────────

function Pixel({ datos, onCambio }: { datos: ApiMetaPixel; onCambio: (d: ApiMetaPixel) => void }) {
  const [editando, setEditando] = useState(!datos.pixelId)
  const [valor, setValor] = useState(datos.pixelId ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [quitando, setQuitando] = useState(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const limpio = valor.replace(/\s/g, '')
    if (!/^\d{10,20}$/.test(limpio)) { setError('Son solo números (entre 10 y 20). Copialo tal cual del Administrador de eventos.'); return }
    setGuardando(true)
    setError('')
    try {
      onCambio(await panelGuardarMetaPixel(limpio))
      setEditando(false)
    } catch (err) {
      setError(mensaje(err))
    } finally {
      setGuardando(false)
    }
  }

  const quitar = async () => {
    if (!window.confirm('¿Quitar el píxel? Tu tienda deja de mandarle datos a Meta.')) return
    setQuitando(true)
    try {
      onCambio(await panelQuitarMetaPixel())
      setValor('')
      setEditando(true)
    } catch (err) {
      setError(mensaje(err))
    } finally {
      setQuitando(false)
    }
  }

  if (!editando && datos.pixelId) {
    return (
      <div className="anu-estado">
        <div className="anu-estado-textos">
          <p className="anu-estado-nombre">Píxel <span className="anu-mono">{datos.pixelId}</span></p>
          <p className="anu-estado-linea">
            {datos.ultimoEventoEnMeta
              ? `Meta recibió datos de tu tienda por última vez el ${fecha(datos.ultimoEventoEnMeta)}.`
              : 'Tu tienda le manda a este píxel las visitas, los productos vistos, los carritos y las compras.'}
          </p>
          {error && <p className="anu-error" role="alert">{error}</p>}
        </div>
        <div className="anu-acciones">
          <Button variant="secondary" onClick={() => { setValor(datos.pixelId ?? ''); setError(''); setEditando(true) }}>Cambiar</Button>
          <Button variant="ghost" loading={quitando} onClick={quitar}>Quitar</Button>
        </div>
      </div>
    )
  }

  return (
    <form className="anu-form" onSubmit={guardar} noValidate>
      <div className="anu-fila">
        <div className="anu-campo">
          <Input
            id="anu-pixel"
            label="Número del píxel"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ej.: 123456789012345"
            mono
            value={valor}
            onChange={(e) => { setValor(e.target.value); if (error) setError('') }}
            error={error || undefined}
          />
        </div>
        <div className="anu-botones">
          {datos.pixelId && <Button type="button" variant="ghost" onClick={() => { setEditando(false); setError('') }}>Cancelar</Button>}
          <Button type="submit" variant="primary" loading={guardando}>Guardar</Button>
        </div>
      </div>
      <Ayuda titulo="¿Dónde lo encuentro?">
        <li>Entrá al <a href={ADMINISTRADOR_DE_EVENTOS} target="_blank" rel="noopener noreferrer">Administrador de eventos de Meta <ExternalLink size={12} strokeWidth={2} aria-hidden /></a> con la cuenta con la que hacés tus anuncios.</li>
        <li>Si no tenés ninguno, tocá «Conectar orígenes de datos» → «Web» y creá uno con el nombre de tu tienda.</li>
        <li>Elegí tu píxel (en Meta se llama «conjunto de datos») y copiá el número que dice «Identificador»: son solo números.</li>
      </Ayuda>
    </form>
  )
}

// ─── Paso 2: la clave de la API de Conversiones ───────────────────────────────

function Clave({ datos, onCambio }: { datos: ApiMetaPixel; onCambio: (d: ApiMetaPixel) => void }) {
  const [editando, setEditando] = useState(!datos.conClave)
  const [valor, setValor] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [quitando, setQuitando] = useState(false)

  // Si cambia de píxel, la clave del anterior se borra (meta-pixel.service.ts): se vuelve a pedir.
  useEffect(() => { if (!datos.conClave) setEditando(true) }, [datos.conClave])

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const limpio = valor.trim()
    if (limpio.length < 40) { setError('Pegá la clave entera: es un texto largo que empieza, casi siempre, con «EAA».'); return }
    setGuardando(true)
    setError('')
    try {
      onCambio(await panelGuardarClaveMeta(limpio))
      setValor('')
      setEditando(false)
    } catch (err) {
      setError(mensaje(err))
    } finally {
      setGuardando(false)
    }
  }

  const quitar = async () => {
    if (!window.confirm('¿Quitar la clave? Las ventas se van a contar solo desde el navegador.')) return
    setQuitando(true)
    try {
      onCambio(await panelQuitarClaveMeta())
    } catch (err) {
      setError(mensaje(err))
    } finally {
      setQuitando(false)
    }
  }

  if (!editando && datos.conClave) {
    const { avisadas30Dias, ultimaAvisadaAt, ultimoError } = datos.compras
    return (
      <div className="anu-estado">
        <div className="anu-estado-textos">
          <p className="anu-estado-nombre">Activo</p>
          <p className="anu-estado-linea">
            {avisadas30Dias === 0
              ? 'Todavía no hubo ventas para avisar. Se avisan solas apenas entra la primera.'
              : `${avisadas30Dias === 1 ? '1 venta avisada' : `${avisadas30Dias} ventas avisadas`} en los últimos 30 días${ultimaAvisadaAt ? `, la última el ${fecha(ultimaAvisadaAt)}` : ''}.`}
          </p>
          {ultimoError && <p className="anu-error" role="alert">{ultimoError.mensaje}</p>}
          {error && <p className="anu-error" role="alert">{error}</p>}
        </div>
        <div className="anu-acciones">
          <Button variant="secondary" onClick={() => { setError(''); setEditando(true) }}>Cambiar clave</Button>
          <Button variant="ghost" loading={quitando} onClick={quitar}>Quitar</Button>
        </div>
      </div>
    )
  }

  return (
    <form className="anu-form" onSubmit={guardar} noValidate>
      <div className="anu-fila">
        <div className="anu-campo">
          <Input
            id="anu-clave"
            label="Clave de la API de Conversiones"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="Pegá la clave que te da Meta"
            value={valor}
            onChange={(e) => { setValor(e.target.value); if (error) setError('') }}
            error={error || undefined}
          />
        </div>
        <div className="anu-botones">
          {datos.conClave && <Button type="button" variant="ghost" onClick={() => { setEditando(false); setValor(''); setError('') }}>Cancelar</Button>}
          <Button type="submit" variant="primary" loading={guardando}>Guardar</Button>
        </div>
      </div>
      <Ayuda titulo="¿Cómo la genero?">
        <li>En el <a href={ADMINISTRADOR_DE_EVENTOS} target="_blank" rel="noopener noreferrer">Administrador de eventos <ExternalLink size={12} strokeWidth={2} aria-hidden /></a>, elegí el mismo píxel y entrá a «Configuración».</li>
        <li>En «API de conversiones», tocá «Generar token de acceso» y copialo entero.</li>
        <li>Pegalo acá. Antes de guardarla, Órbita prueba con Meta que funcione con tu píxel. Queda guardada cifrada y no se vuelve a mostrar.</li>
      </Ayuda>
    </form>
  )
}

function Ayuda({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <div className="anu-ayuda">
      <button type="button" className="anu-ayuda-boton" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)}>
        {titulo}
        <ChevronDown size={14} strokeWidth={2} className={abierta ? 'anu-girada' : undefined} aria-hidden />
      </button>
      {abierta && <ol className="anu-pasos">{children}</ol>}
    </div>
  )
}

const CSS = `
.anu { display: flex; flex-direction: column; gap: 16px; }
.anu-bloque { padding: 20px 22px; }
.anu-titulo { margin: 0; font-size: 15px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); }
.anu-texto { margin: 6px 0 0; max-width: 640px; font-size: 13.5px; line-height: 1.55; color: var(--color-muted); }
.anu-nota { margin: 0; padding: 0 4px; font-size: 12.5px; line-height: 1.5; color: var(--color-muted); }
.anu-cargando { display: flex; flex-direction: column; gap: 8px; margin-top: 18px; }
.anu-avanzado { display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.anu-error { margin: 8px 0 0; font-size: 12.5px; line-height: 1.45; color: var(--color-error); }

.anu-form { margin-top: 18px; }
.anu-fila { display: flex; align-items: flex-end; gap: 10px; }
.anu-campo { flex: 1; min-width: 0; max-width: 420px; }
.anu-botones { display: flex; gap: 8px; }
.anu-botones > button { min-height: 44px; }

.anu-estado { display: flex; align-items: center; gap: 16px; margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--color-border); }
.anu-estado-textos { flex: 1; min-width: 0; }
.anu-estado-nombre { margin: 0; font-size: 14px; font-weight: 600; color: var(--color-text); }
.anu-estado-linea { margin: 3px 0 0; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
.anu-mono { font-family: "Geist Mono", ui-monospace, monospace; font-weight: 500; }
.anu-acciones { display: flex; gap: 8px; flex-shrink: 0; }
.anu-acciones > button { min-height: 44px; }

.anu-ayuda { margin-top: 10px; }
.anu-ayuda-boton { display: inline-flex; align-items: center; gap: 4px; min-height: 36px; padding: 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 500; color: var(--color-primary); cursor: pointer; }
.anu-ayuda-boton:hover { text-decoration: underline; text-underline-offset: 3px; }
.anu-ayuda-boton:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }
.anu-ayuda-boton svg { transition: transform 200ms; }
.anu-girada { transform: rotate(180deg); }
.anu-pasos { margin: 6px 0 0; padding-left: 20px; max-width: 620px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.55; color: var(--color-body); }
.anu-pasos a { color: var(--color-primary); font-weight: 500; text-decoration: none; display: inline-flex; align-items: center; gap: 3px; }
.anu-pasos a:hover { text-decoration: underline; text-underline-offset: 3px; }

@media (max-width: 640px) {
  .anu-bloque { padding: 16px; }
  .anu-fila { flex-direction: column; align-items: stretch; }
  .anu-campo { max-width: none; }
  .anu-botones > button { flex: 1; }
  .anu-estado { flex-direction: column; align-items: stretch; }
  .anu-acciones > button { flex: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .anu-ayuda-boton svg { transition: none; }
}
`
