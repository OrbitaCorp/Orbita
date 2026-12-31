// Crear un negocio de Turnos desde Superadmin (Negocios).
//
// Es la entrada de los pilotos mientras el alta pública de Turnos siga cerrada
// (Superadmin → Wizard): el negocio nace publicado, con la agenda, el horario y
// los servicios sugeridos de su rubro, y con una cortesía hasta la fecha que se
// elija acá. Después se extiende o se corta desde la ficha del negocio.
import { useState, type FormEvent } from 'react'
import { Check, Copy } from 'lucide-react'
import { platformApi } from '@/lib/platform/api'
import { tenantUrl } from '@/lib/tenant'
import { ErrorBox, Field, ModalShell, btnGhost, btnPrimary, date, inputStyle } from './ui'
import { aSubdominio } from './negocioAlquileres'
import { RUBROS_POR_FAMILIA, TAMANOS, erroresDeTurnos, finDeCortesia, hastaSugerido, type FormTurnos } from './negocioTurnos'

const vacio = (): FormTurnos => ({ nombre: '', subdominio: '', rubro: 'barberia', plan: 'equipo', duenoNombre: '', duenoEmail: '', contrasena: '', hasta: hastaSugerido(), motivo: 'Piloto de Turnos' })

interface Creado { subdomain: string; name: string; email: string; cuentaExistente: boolean; hasta: string }

export default function CrearNegocioTurnos({ onCerrar }: { onCerrar: () => void }) {
  const [f, setF] = useState<FormTurnos>(vacio)
  // El subdominio sigue al nombre hasta que alguien lo toca a mano.
  const [subTocado, setSubTocado] = useState(false)
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [falla, setFalla] = useState('')
  const [creado, setCreado] = useState<Creado | null>(null)
  const [copiado, setCopiado] = useState(false)

  const errores = erroresDeTurnos(f)
  const ver = (k: keyof FormTurnos) => (intentado ? errores[k] : undefined)
  const set = (c: Partial<FormTurnos>) => setF(prev => ({ ...prev, ...c }))

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setIntentado(true)
    if (Object.keys(errores).length > 0 || enviando) return
    setEnviando(true)
    setFalla('')
    try {
      const r = await platformApi.createTurnosBusiness({
        nombre: f.nombre.trim(), subdominio: f.subdominio, rubro: f.rubro, plan: f.plan,
        duenoNombre: f.duenoNombre.trim(), duenoEmail: f.duenoEmail.trim(), contrasena: f.contrasena,
        cortesiaHasta: finDeCortesia(f.hasta), motivo: f.motivo.trim(),
      })
      setCreado({ subdomain: r.business.subdomain, name: r.business.name, email: r.owner.email, cuentaExistente: r.owner.cuentaExistente, hasta: r.cortesiaHasta })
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
          <p className="sa-parrafo"><b className="sa-fuerte">{creado.name}</b> ya existe y puede recibir turnos. No paga hasta el {date(creado.hasta)}.</p>
          <div className="sa-pasos" data-solos=""><ol>
            <li>Pasale el link del panel: <a href={panel} className="sa-link">{panel.replace(/^https?:\/\//, '')}</a>.</li>
            <li>Entra con <b>{creado.email}</b> y {creado.cuentaExistente ? 'su contraseña de siempre' : 'la contraseña que elegiste'}.</li>
            <li>Que revise los precios, los servicios y el horario: vienen los sugeridos de su rubro.</li>
          </ol></div>
          <p className="sa-nota">Su página es {sitio.replace(/^https?:\/\//, '').replace(/\/$/, '')}. Para probarlo vos, abrí una ventana privada: el dueño y el superadmin usan la misma sesión del navegador.</p>
          <div className="sa-acciones">
            <button type="button" onClick={copiar} className="ds-hover" style={btnGhost}>{copiado ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copiado ? 'Link copiado' : 'Copiar el link del panel'}</button>
            <button type="button" onClick={onCerrar} className="ds-hover" style={btnPrimary}>Listo</button>
          </div>
        </div>
      </ModalShell>
    )
  }

  return (
    <ModalShell title="Crear negocio de Turnos" onClose={onCerrar} cerrarAlClickAfuera={false} ancho={600}>
      <form onSubmit={enviar} noValidate className="sa-formulario">
        <p className="sa-parrafo">Nace listo para recibir turnos y no paga hasta la fecha que elijas. Funciona aunque el alta de Turnos esté cerrada.</p>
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
          <div className="sa-campos">
            <Field label="Rubro">
              <select className="ds-field" style={inputStyle} value={f.rubro} onChange={e => set({ rubro: e.target.value })}>
                {RUBROS_POR_FAMILIA.map(g => <optgroup key={g.label} label={g.label}>{g.rubros.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}</optgroup>)}
              </select>
              {ver('rubro') && <span role="alert" className="sa-error">{ver('rubro')}</span>}
            </Field>
            <Field label="Tamaño" hint="Es el plan que se le ofrece cuando termina la cortesía.">
              <select className="ds-field" style={inputStyle} value={f.plan} onChange={e => set({ plan: e.target.value as FormTurnos['plan'] })}>
                {TAMANOS(f.rubro).map(t => <option key={t.plan} value={t.plan}>{t.label}</option>)}
              </select>
            </Field>
          </div>
        </fieldset>
        <fieldset className="sa-grupo-campos cl-grupo">
          <legend>El dueño</legend>
          <div className="sa-campos">
            <Field label="Nombre del dueño">
              <input className="ds-field" style={inputStyle} value={f.duenoNombre} maxLength={80} autoComplete="off" aria-invalid={!!ver('duenoNombre')} onChange={e => set({ duenoNombre: e.target.value })} />
              {ver('duenoNombre') && <span role="alert" className="sa-error">{ver('duenoNombre')}</span>}
            </Field>
            <Field label="Email del dueño">
              <input className="ds-field" style={inputStyle} type="email" inputMode="email" value={f.duenoEmail} maxLength={160} autoComplete="off" autoCapitalize="none" aria-invalid={!!ver('duenoEmail')} aria-describedby="tur-email" onChange={e => set({ duenoEmail: e.target.value })} />
              {ver('duenoEmail') && <span role="alert" className="sa-error">{ver('duenoEmail')}</span>}
            </Field>
          </div>
          <p id="tur-email" className="sa-nota">Con este email entra al panel. Si ya es dueño de otro negocio de Órbita, este se suma a su cuenta.</p>
          <Field label="Contraseña del dueño" hint="10 caracteres o más. Anotala: no se vuelve a mostrar. Si ya tiene cuenta, entra con la de siempre y esta no se usa.">
            <input className="ds-field" style={inputStyle} type="text" value={f.contrasena} maxLength={72} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!!ver('contrasena')} onChange={e => set({ contrasena: e.target.value })} />
            {ver('contrasena') && <span role="alert" className="sa-error">{ver('contrasena')}</span>}
          </Field>
        </fieldset>
        <fieldset className="sa-grupo-campos cl-grupo">
          <legend>La cortesía</legend>
          <div className="sa-campos">
            <Field label="No paga hasta" hint="Mientras dura tiene todo: el plan Centro con el Avanzado.">
              <input type="date" className="ds-field" style={inputStyle} value={f.hasta} aria-invalid={!!ver('hasta')} onChange={e => set({ hasta: e.target.value })} />
              {ver('hasta') && <span role="alert" className="sa-error">{ver('hasta')}</span>}
            </Field>
            <Field label="Motivo" hint="Lo ve solo el equipo.">
              <input className="ds-field" style={inputStyle} value={f.motivo} maxLength={300} aria-invalid={!!ver('motivo')} onChange={e => set({ motivo: e.target.value })} />
              {ver('motivo') && <span role="alert" className="sa-error">{ver('motivo')}</span>}
            </Field>
          </div>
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
