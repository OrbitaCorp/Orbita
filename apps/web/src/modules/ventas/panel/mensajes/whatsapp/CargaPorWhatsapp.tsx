import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Copy, ExternalLink, Trash2 } from 'lucide-react'
import { ApiError, crearCodigoDuenos, getWhatsappDuenos, quitarNumeroDueno, type DuenosEstado } from '@/lib/api'
import { Button } from '@/design-system/components/Button'
import { Modal } from '@/design-system/components/Modal'
import { FlujoCargaProductos } from './FlujoCargaProductos'

// Mensajes → WhatsApp → Orbi en WhatsApp → "Cargar productos desde tu WhatsApp": acá el dueño vincula los OTROS números de WhatsApp
// (su celular personal, el de un socio o un empleado) desde los que le escribe al número del negocio para cargar productos. El
// número del negocio no puede escribirse a sí mismo, por eso hace falta otro. Se vincula con un código de un solo uso que se manda
// por WhatsApp desde el número a vincular. Va dentro del panel de Orbi (usa sus estilos orb-* y los colores --wa-*).

interface Props {
  /** Paquete Avanzado y WhatsApp conectado: sin eso se ve la explicación pero no se puede vincular. */
  habilitado: boolean
  onToast: (m: string) => void
}

interface CodigoVigente { codigo: string; expiraAt: string }

const formatoDelCodigo = (c: string) => `${c.slice(0, 3)} ${c.slice(3)}`
const numeroLegible = (waId: string) => `+${waId}`

function segundosHasta(iso: string, ahora: number): number {
  return Math.max(0, Math.round((new Date(iso).getTime() - ahora) / 1000))
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function CargaPorWhatsapp({ habilitado, onToast }: Props) {
  const [estado, setEstado] = useState<DuenosEstado | null>(null)
  const [error, setError] = useState(false)
  const [vinculando, setVinculando] = useState(false)
  const [codigo, setCodigo] = useState<CodigoVigente | null>(null)
  const [generando, setGenerando] = useState(false)
  const [nuevo, setNuevo] = useState<string | null>(null) // el número que se acaba de vincular
  const [ahora, setAhora] = useState(() => Date.now())
  const [porQuitar, setPorQuitar] = useState<{ id: string; texto: string } | null>(null)
  const [quitando, setQuitando] = useState(false)

  const cargar = useCallback(async () => {
    try {
      setEstado(await getWhatsappDuenos())
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  // Con el modal abierto y un código a la vista: se mira cada 3 segundos si el número ya se vinculó, y corre la cuenta regresiva.
  const cantidadAntes = estado?.numeros.length ?? 0
  useEffect(() => {
    if (!vinculando || !codigo || nuevo) return
    let activo = true
    const base = cantidadAntes
    const consulta = setInterval(async () => {
      try {
        const e = await getWhatsappDuenos()
        if (!activo) return
        setEstado(e)
        if (e.numeros.length > base) {
          const ultimo = [...e.numeros].sort((a, b) => a.vinculadoAt.localeCompare(b.vinculadoAt)).at(-1)
          setNuevo(ultimo ? (ultimo.nombre ?? numeroLegible(ultimo.waId)) : 'Tu número')
        }
      } catch {
        /* se reintenta en el próximo ciclo */
      }
    }, 3000)
    const reloj = setInterval(() => setAhora(Date.now()), 1000)
    return () => { activo = false; clearInterval(consulta); clearInterval(reloj) }
  }, [vinculando, codigo, nuevo]) // eslint-disable-line react-hooks/exhaustive-deps

  const generar = async () => {
    setGenerando(true)
    try {
      setCodigo(await crearCodigoDuenos())
      setNuevo(null)
      setAhora(Date.now())
    } catch (e) {
      onToast(e instanceof ApiError && e.status < 500 ? e.message : 'No se pudo generar el código')
    } finally {
      setGenerando(false)
    }
  }

  const abrir = () => {
    setVinculando(true)
    setCodigo(null)
    setNuevo(null)
    void generar()
  }
  const cerrar = () => {
    setVinculando(false)
    setCodigo(null)
    void cargar()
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

  const quitar = async () => {
    if (!porQuitar) return
    setQuitando(true)
    try {
      setEstado(await quitarNumeroDueno(porQuitar.id))
      onToast('Número desvinculado')
      setPorQuitar(null)
    } catch (e) {
      onToast(e instanceof ApiError && e.status < 500 ? e.message : 'No se pudo quitar el número')
    } finally {
      setQuitando(false)
    }
  }

  const numeros = estado?.numeros ?? []
  const limite = estado?.limite ?? 5
  const llegoAlLimite = numeros.length >= limite
  const faltan = codigo ? segundosHasta(codigo.expiraAt, ahora) : 0
  const venció = !!codigo && faltan === 0 && !nuevo
  const digitosDelNegocio = estado?.numeroDelNegocio?.replace(/\D/g, '') ?? ''
  const enlace = codigo && digitosDelNegocio ? `https://wa.me/${digitosDelNegocio}?text=${encodeURIComponent(`VINCULAR ${codigo.codigo}`)}` : null

  return (
    <section className="orb-bloque">
      <style>{CSS}</style>
      <p className="orb-titulo">Cargar productos desde tu WhatsApp</p>
      <p className="orb-ayuda">
        Mandá fotos y un mensaje al WhatsApp del negocio y Orbi arma el producto: te pregunta lo que falte (precio, categoría, stock), te muestra cómo quedaría con botones y lo publicás o lo guardás como borrador con un toque. Por ahora son productos <strong>sin variantes</strong> (talles o colores): esos se cargan desde Productos.
      </p>

      <FlujoCargaProductos />

      <div className="orb-aviso" role="note">
        <AlertTriangle size={16} aria-hidden />
        <span>
          Necesitás <strong>otro número de WhatsApp</strong> además del de tu negocio: tu celular personal, el de un socio o el de un empleado. WhatsApp no deja que un número se escriba a sí mismo. Si tenés un solo número, cargá tus productos con el formulario de <strong>Productos</strong>.
        </span>
      </div>

      <div className="orb-fila">
        <p className="orb-titulo orb-chico">Números vinculados ({numeros.length} de {limite})</p>
        <button type="button" className="orb-guardar cpw-vincular" disabled={!habilitado || llegoAlLimite || !estado || error} onClick={abrir}>Vincular un número</button>
      </div>
      {!habilitado && <p className="orb-ayuda">Para vincular números hace falta el paquete Avanzado y tener tu WhatsApp Business conectado.</p>}
      {error && <p className="orb-error" role="alert">No se pudieron cargar los números vinculados. <button type="button" className="cpw-link" onClick={() => void cargar()}>Reintentar</button></p>}
      {!error && estado && numeros.length === 0 && <p className="orb-ayuda">Todavía no vinculaste ningún número.</p>}
      {numeros.length > 0 && (
        <ul className="cpw-lista">
          {numeros.map((n) => (
            <li key={n.id}>
              <span className="cpw-num">
                <strong>{numeroLegible(n.waId)}</strong>
                {n.nombre && <small>{n.nombre}</small>}
              </span>
              <button type="button" className="cpw-quitar" aria-label={`Quitar ${numeroLegible(n.waId)}`} onClick={() => setPorQuitar({ id: n.id, texto: numeroLegible(n.waId) })}>
                <Trash2 size={15} aria-hidden /> Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={vinculando}
        onClose={cerrar}
        title="Vincular un número"
        variant={nuevo ? 'success' : 'default'}
        maxWidth={480}
        footer={nuevo
          ? <Button size="sm" onClick={cerrar}>Listo</Button>
          : <Button variant="outline" size="sm" onClick={cerrar}>Cerrar</Button>}
      >
        {nuevo ? (
          <p className="cpw-modal-p"><strong>{nuevo}</strong> quedó vinculado. Desde ese número ya le podés escribir al WhatsApp del negocio para cargar productos.</p>
        ) : (
          <div className="cpw-modal">
            <ol className="cpw-pasos">
              <li>Abrí WhatsApp en el celular que querés vincular. <strong>No</strong> en el del negocio.</li>
              <li>Mandá este mensaje al WhatsApp del negocio{estado?.numeroDelNegocio ? <> (<strong>{estado.numeroDelNegocio}</strong>)</> : null}:</li>
            </ol>
            {generando && !codigo && <p className="cpw-modal-p">Generando el código…</p>}
            {codigo && (
              <>
                <div className={`cpw-codigo${venció ? ' cpw-codigo-vencido' : ''}`} aria-live="polite">
                  <span>VINCULAR {formatoDelCodigo(codigo.codigo)}</span>
                </div>
                <div className="cpw-acciones">
                  <Button variant="outline" size="sm" onClick={() => void copiar()} disabled={venció}><Copy size={14} aria-hidden /> Copiar mensaje</Button>
                  {enlace && !venció && <a className="cpw-abrir" href={enlace} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden /> Abrir WhatsApp</a>}
                </div>
                {venció ? (
                  <p className="cpw-modal-p">El código venció. <button type="button" className="cpw-link" onClick={() => void generar()} disabled={generando}>Generar uno nuevo</button></p>
                ) : (
                  <p className="cpw-espera"><i aria-hidden /> Esperando tu mensaje… el código vence en {mmss(faltan)}.</p>
                )}
              </>
            )}
            <p className="cpw-nota">El código sirve una sola vez. Si lo escribís mal varias veces se anula y hay que generar otro.</p>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={porQuitar !== null}
        onClose={() => { if (!quitando) setPorQuitar(null) }}
        title="Quitar número"
        variant="danger"
        maxWidth={420}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPorQuitar(null)} disabled={quitando}>Cancelar</Button>
            <Button variant="danger" size="sm" loading={quitando} onClick={() => void quitar()}>Quitar</Button>
          </>
        }
      >
        <p className="cpw-modal-p">Vas a desvincular <strong>{porQuitar?.texto}</strong>. Desde ese número ya no se podrán cargar productos: si le escribe al negocio, Orbi lo atiende como a cualquier cliente. Podés volver a vincularlo cuando quieras.</p>
      </Modal>
    </section>
  )
}

const CSS = `
.cpw-vincular { height: 36px; padding: 0 18px; font-size: 14px; }
.cpw-lista { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; border: 1px solid var(--wa-borde); border-radius: 8px; }
.cpw-lista li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; }
.cpw-lista li + li { border-top: 1px solid var(--wa-borde); }
.cpw-num { display: flex; flex-direction: column; min-width: 0; }
.cpw-num strong { font-size: 14px; font-weight: 500; color: var(--wa-texto); }
.cpw-num small { font-size: 12.5px; color: var(--wa-texto-2); }
.cpw-quitar { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: none; border-radius: 6px; background: none; cursor: pointer; font: inherit; font-size: 13px; color: var(--wa-error); }
.cpw-quitar:hover { background: color-mix(in srgb, var(--wa-error) 10%, transparent); }
.cpw-link { padding: 0; border: none; background: none; cursor: pointer; font: inherit; color: inherit; text-decoration: underline; }
.cpw-modal { display: flex; flex-direction: column; gap: 12px; }
.cpw-modal-p { margin: 0; font-size: 14px; line-height: 1.55; color: var(--color-body); }
.cpw-pasos { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; font-size: 14px; line-height: 1.5; color: var(--color-body); }
.cpw-codigo { display: flex; align-items: center; justify-content: center; padding: 18px 12px; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-surface-alt); font-family: "Geist Mono", ui-monospace, monospace; font-size: 24px; font-weight: 600; letter-spacing: 0.04em; color: var(--color-text); }
.cpw-codigo-vencido { opacity: 0.45; text-decoration: line-through; }
.cpw-acciones { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.cpw-abrir { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; color: var(--color-primary); text-decoration: none; }
.cpw-abrir:hover { text-decoration: underline; }
.cpw-espera { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--color-muted); }
.cpw-espera i { width: 8px; height: 8px; border-radius: 50%; background: var(--color-primary); animation: cpw-latido 1.4s ease-in-out infinite; }
.cpw-nota { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--color-muted); }
@keyframes cpw-latido { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .cpw-espera i { animation: none; } }
`
