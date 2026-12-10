import { useCallback, useEffect, useState } from 'react'
import { Copy, ExternalLink } from 'lucide-react'
import { ApiError, crearCodigoPorOrbita, getWhatsappPorOrbita, type PorOrbitaEstado } from '@/lib/api'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Modal } from '@/design-system/components/Modal'
import { esTiendaDemo } from '@/lib/demo/modo'

// Inicio → «Manejá tu tienda por WhatsApp»: el dueño vincula su celular escribiéndole «VINCULAR 123456» al WhatsApp de
// ÓRBITA, y desde ahí carga productos con fotos, cambia precios, stock, descuentos y cupones, ve pedidos e importa un Excel
// (apps/api/src/whatsapp/whatsapp-dueno-asistente.ts). Para todos los planes y sin conectar nada. Solo se muestra si el
// superadmin lo prendió (el número viene null si no) y a propietario o administrador (el resto recibe 403 y no ve nada).

interface Props {
  onToast: (m: string) => void
}

const digitos = (n: string) => n.replace(/\D/g, '')
const enlace = (numero: string, texto?: string) => `https://wa.me/${digitos(numero)}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function ManejaPorWhatsapp({ onToast }: Props) {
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
  const vinculados = estado.numeros.length
  const faltan = codigo ? Math.max(0, Math.round((new Date(codigo.expiraAt).getTime() - ahora) / 1000)) : 0
  const vencio = !!codigo && faltan === 0 && !listo
  const lleno = vinculados >= estado.limite

  return (
    <Card padding="sm" style={{ marginBottom: 16 }}>
      <style>{CSS}</style>
      <div className="mpw">
        <div className="mpw-texto">
          <p className="mpw-titulo">Manejá tu tienda por WhatsApp</p>
          <p className="mpw-desc">
            {vinculados > 0
              ? <>Tenés {vinculados === 1 ? 'un número vinculado' : `${vinculados} números vinculados`}. Escribile a Orbi al <strong>{numero}</strong>: cargá productos con una foto, cambiá precios, stock, descuentos y cupones, o mandale un Excel.</>
              : <>Cargá productos con una foto, cambiá precios, stock, descuentos y cupones, o mandá un Excel, escribiéndole a Orbi desde tu celular. Todo cambio te lo confirma antes de hacerlo.</>}
          </p>
        </div>
        <div className="mpw-acciones">
          {vinculados > 0 && (
            <a className="mpw-link" href={enlace(numero)} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden /> Abrir el chat</a>
          )}
          {!lleno && (
            <Button size="sm" variant={vinculados > 0 ? 'outline' : 'primary'} onClick={abrir}>
              {vinculados > 0 ? 'Vincular otro número' : 'Vincular mi WhatsApp'}
            </Button>
          )}
        </div>
      </div>

      <Modal
        isOpen={abierto}
        onClose={() => { setAbierto(false); void cargar() }}
        title="Vincular tu WhatsApp"
        variant={listo ? 'success' : 'default'}
        maxWidth={480}
        footer={<Button size="sm" variant={listo ? 'primary' : 'outline'} onClick={() => { setAbierto(false); void cargar() }}>{listo ? 'Listo' : 'Cerrar'}</Button>}
      >
        {listo ? (
          <p className="mpw-p">Tu número quedó vinculado. Ya le podés escribir a Orbi al <strong>{numero}</strong> para manejar tu tienda.</p>
        ) : (
          <div className="mpw-modal">
            <p className="mpw-p">Desde el celular con el que querés manejar la tienda, mandá este mensaje al WhatsApp de Órbita (<strong>{numero}</strong>):</p>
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
    </Card>
  )
}

const CSS = `
.mpw { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.mpw-texto { flex: 1 1 320px; min-width: 0; }
.mpw-titulo { margin: 0; font-size: 14px; font-weight: 600; color: var(--color-text); }
.mpw-desc { margin: 4px 0 0; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
.mpw-acciones { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.mpw-link { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--color-primary); text-decoration: none; }
.mpw-link:hover { text-decoration: underline; }
.mpw-modal { display: flex; flex-direction: column; gap: 12px; }
.mpw-p { margin: 0; font-size: 14px; line-height: 1.55; color: var(--color-body); }
.mpw-codigo { padding: 18px 12px; border: 1px solid var(--color-border); border-radius: 10px; background: var(--color-surface-alt); text-align: center; font-family: "Geist Mono", ui-monospace, monospace; font-size: 24px; font-weight: 600; letter-spacing: 0.04em; color: var(--color-text); }
.mpw-vencido { opacity: 0.45; text-decoration: line-through; }
.mpw-fila { display: flex; gap: 10px; flex-wrap: wrap; }
.mpw-nota { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--color-muted); }
.mpw-boton-link { padding: 0; border: none; background: none; cursor: pointer; font: inherit; color: inherit; text-decoration: underline; }
`
