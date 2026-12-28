// Crear un negocio de Alquileres desde Superadmin (Módulos → Alquileres).
//
// El alta pública tiene Alquileres en "Próximamente": mientras tanto esta es la
// forma de tener un negocio real para probar el panel y el sitio en
// producción. El negocio nace oculto de buscadores, con cortesía y con la
// contraseña del dueño que se elige acá. Por ahora, alojamiento por noche y alquiler por hora; los salones vienen después (planes: docs/superpowers/plans/2026-11-23-alquileres-en-produccion.md y 2026-11-28-alquileres-canchas-c1.md).
import { useState, type FormEvent } from 'react'
import { Check, Copy } from 'lucide-react'
import { platformApi } from '@/lib/platform/api'
import { tenantUrl } from '@/lib/tenant'
import { ErrorBox, Field, ModalShell, btnGhost, btnPrimary, inputStyle } from './ui'
import { RUBROS_PARA_CREAR, aSubdominio, erroresDeNegocio, type FormNegocio } from './negocioAlquileres'

const VACIO: FormNegocio = { nombre: '', subdominio: '', rubro: 'cabana', duenoNombre: '', duenoEmail: '', contrasena: '' }

interface Creado { subdomain: string; name: string; email: string }

export default function CrearNegocioAlquileres({ onCerrar }: { onCerrar: () => void }) {
  const [f, setF] = useState<FormNegocio>(VACIO)
  // El subdominio sigue al nombre hasta que alguien lo toca a mano.
  const [subTocado, setSubTocado] = useState(false)
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [falla, setFalla] = useState('')
  const [creado, setCreado] = useState<Creado | null>(null)
  const [copiado, setCopiado] = useState(false)

  const errores = erroresDeNegocio(f)
  const ver = (k: keyof FormNegocio) => (intentado ? errores[k] : undefined)
  const set = (c: Partial<FormNegocio>) => setF(prev => ({ ...prev, ...c }))

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setIntentado(true)
    if (Object.keys(errores).length > 0 || enviando) return
    setEnviando(true)
    setFalla('')
    try {
      const r = await platformApi.createAlquileresBusiness({ ...f, nombre: f.nombre.trim(), duenoNombre: f.duenoNombre.trim(), duenoEmail: f.duenoEmail.trim() })
      setCreado({ subdomain: r.business.subdomain, name: r.business.name, email: r.owner.email })
    } catch (err) {
      setFalla(err instanceof Error && err.message ? err.message : 'No se pudo crear el negocio. Probá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  if (creado) {
    const panel = tenantUrl(creado.subdomain, '/panel')
    const sitio = tenantUrl(creado.subdomain, '/')
    const copiar = () => { void navigator.clipboard?.writeText(panel).then(() => setCopiado(true)) }
    return (
      <ModalShell title="Negocio creado" onClose={onCerrar} cerrarAlClickAfuera={false} ancho={520}>
        <div className="sa-formulario">
          <p className="sa-parrafo"><b className="sa-fuerte">{creado.name}</b> ya existe. Está oculto de buscadores y no se le cobra.</p>
          <div className="sa-pasos" data-solos=""><ol>
            <li>Cerrá tu sesión de superadmin o abrí una ventana privada: el dueño y el superadmin usan la misma sesión del navegador.</li>
            <li>Entrá con <b>{creado.email}</b> y la contraseña que elegiste.</li>
            <li>El panel está en <a href={panel} className="sa-link">{panel.replace(/^https?:\/\//, '')}</a>.</li>
          </ol></div>
          <p className="sa-nota">El sitio público ({sitio.replace(/^https?:\/\//, '').replace(/\/$/, '')}) se ve completo apenas cargues la primera propiedad o cancha. Cómo se ve se elige en el panel, en «Tu sitio» (alojamientos).</p>
          <div className="sa-acciones">
            <button type="button" onClick={copiar} className="ds-hover" style={btnGhost}>{copiado ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copiado ? 'Link copiado' : 'Copiar el link del panel'}</button>
            <button type="button" onClick={onCerrar} className="ds-hover" style={btnPrimary}>Listo</button>
          </div>
        </div>
      </ModalShell>
    )
  }

  return (
    <ModalShell title="Crear negocio de Alquileres" onClose={onCerrar} cerrarAlClickAfuera={false} ancho={600}>
      <form onSubmit={enviar} noValidate className="sa-formulario">
        <p className="sa-parrafo">Nace oculto de buscadores y con cortesía. Por ahora, alojamiento por noche o alquiler por hora.</p>
        <fieldset className="sa-grupo-campos cl-grupo">
          <legend>El negocio</legend>
          <div className="sa-campos">
            <Field label="Nombre del negocio">
              <input className="ds-field" style={inputStyle} value={f.nombre} maxLength={80} autoFocus aria-invalid={!!ver('nombre')}
                onChange={e => set({ nombre: e.target.value, ...(subTocado ? {} : { subdominio: aSubdominio(e.target.value) }) })} />
              {ver('nombre') && <span role="alert" className="sa-error">{ver('nombre')}</span>}
            </Field>
            <Field label="Subdominio" hint={f.subdominio ? `Va a quedar en ${tenantUrl(f.subdominio, '/').replace(/^https?:\/\//, '').replace(/\/$/, '')}` : 'La dirección del negocio.'}>
              <input className="ds-field" style={inputStyle} value={f.subdominio} maxLength={63} autoCapitalize="none" spellCheck={false} aria-invalid={!!ver('subdominio')}
                onChange={e => { setSubTocado(true); set({ subdominio: e.target.value.toLowerCase() }) }} />
              {ver('subdominio') && <span role="alert" className="sa-error">{ver('subdominio')}</span>}
            </Field>
          </div>
          <Field label="Qué alquila">
            <select className="ds-field" style={inputStyle} value={f.rubro} onChange={e => set({ rubro: e.target.value })}>
              {RUBROS_PARA_CREAR.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
            {ver('rubro') && <span role="alert" className="sa-error">{ver('rubro')}</span>}
          </Field>
        </fieldset>
        <fieldset className="sa-grupo-campos cl-grupo">
          <legend>El dueño</legend>
          <div className="sa-campos">
            <Field label="Nombre del dueño">
              <input className="ds-field" style={inputStyle} value={f.duenoNombre} maxLength={80} autoComplete="off" aria-invalid={!!ver('duenoNombre')} onChange={e => set({ duenoNombre: e.target.value })} />
              {ver('duenoNombre') && <span role="alert" className="sa-error">{ver('duenoNombre')}</span>}
            </Field>
            <Field label="Email del dueño">
              <input className="ds-field" style={inputStyle} type="email" inputMode="email" value={f.duenoEmail} maxLength={160} autoComplete="off" autoCapitalize="none" aria-invalid={!!ver('duenoEmail')} aria-describedby="alq-email" onChange={e => set({ duenoEmail: e.target.value })} />
              {ver('duenoEmail') && <span role="alert" className="sa-error">{ver('duenoEmail')}</span>}
            </Field>
          </div>
          <p id="alq-email" className="sa-nota">Con este email entra al panel. Si ya es dueño de otro negocio de Órbita, este se suma a su cuenta.</p>
          <Field label="Contraseña del dueño" hint="10 caracteres o más. Anotala: no se vuelve a mostrar. Si ya tiene cuenta, entra con la de siempre y esta no se usa.">
            <input className="ds-field" style={inputStyle} type="text" value={f.contrasena} maxLength={72} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!!ver('contrasena')} onChange={e => set({ contrasena: e.target.value })} />
            {ver('contrasena') && <span role="alert" className="sa-error">{ver('contrasena')}</span>}
          </Field>
        </fieldset>
        {falla && <ErrorBox msg={falla} />}
        <div className="sa-acciones">
          <button type="button" onClick={onCerrar} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="submit" disabled={enviando} aria-busy={enviando} className="ds-hover" style={{ ...btnPrimary, opacity: enviando ? 0.7 : 1 }}>{enviando ? 'Creando…' : 'Crear negocio'}</button>
        </div>
      </form>
    </ModalShell>
  )
}
