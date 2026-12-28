// Equipo: quiénes entran al panel y con qué rol (dueño, encargado, recepción).
// Se suma y se quita gente al instante; en la demo no se manda ninguna
// invitación.
import { useState } from 'react'
import { Pencil, Trash2, UserPlus } from 'lucide-react'
import { Campo, EtiquetaDemo, Modal, Sigla } from '@/design-system/reservas/piezas'
import { ROLES, rolDe, type Persona, type RolEquipo } from '../../datos'
import { PaginaForm, idNuevo, type Form } from './comun'
import { BotonFinal, Facil } from '../facil'
import { Botones } from '../modulos/comunes'
import { BotonConfirmar } from '../piezas'

type Opcion = 'encargado' | 'encargada' | 'recepcion'
const OPCIONES: { id: Opcion; label: string; rol: RolEquipo; genero?: 'f' }[] = [
  { id: 'encargado', label: 'Encargado', rol: 'encargado' },
  { id: 'encargada', label: 'Encargada', rol: 'encargado', genero: 'f' },
  { id: 'recepcion', label: 'Recepción', rol: 'recepcion' },
]

const CSS = `
  /* Las credenciales, colgadas de su cinta. */
  .cre { list-style: none; margin: 30px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(158px, 1fr)); gap: 40px 14px; }
  .cre li { position: relative; padding: 30px 12px 14px; border-radius: 18px; background: var(--color-bg); color: var(--color-body); font-size: 14px; line-height: 1.35; text-align: center; display: flex; flex-direction: column; align-items: center; min-width: 0; } .dark .cre li { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .cre li::before { content: ''; position: absolute; top: -30px; left: 50%; width: 22px; height: 40px; margin-left: -11px; background: #3F7CC4; clip-path: polygon(0 0, 100% 0, 64% 100%, 36% 100%); } .cre li[data-rol='dueno']::before { background: #12275A; } .dark .cre li[data-rol='dueno']::before { background: #8EA9DF; }
  .cre li::after { content: ''; position: absolute; top: 9px; left: 50%; width: 34px; height: 8px; margin-left: -17px; border-radius: 4px; background: var(--color-surface-alt); box-shadow: inset 0 0 0 1px var(--color-border); }
  .cre b { margin-top: 10px; font-size: 17.5px; line-height: 1.2; color: var(--color-text); overflow-wrap: anywhere; } .cre strong { margin: 3px 0 5px; font-size: 14.5px; color: var(--color-text); } .cre li > span:not(.rv-sigla) { overflow-wrap: anywhere; } .cre .rv-btn { width: 100%; margin-top: 8px; } .cre li > span + .rv-btn { margin-top: auto; } .cre li > span:not(.rv-sigla) { margin-bottom: 10px; }
  .cre li:has(.cre-sumar) { padding: 0; background: none; } .cre li:has(.cre-sumar)::before, .cre li:has(.cre-sumar)::after { display: none; }
  .cre-sumar { appearance: none; width: 100%; flex: 1; min-height: 190px; border: 2px dashed var(--color-muted); border-radius: 18px; background: none; color: var(--color-text); font: inherit; font-size: 16px; font-weight: 700; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; } .cre-sumar:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
`

export default function Equipo({ negocio, onGuardar }: Form) {
  const [abrir, setAbrir] = useState(false)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [email, setEmail] = useState('')
  const [opcion, setOpcion] = useState<Opcion>('encargado')
  const [error, setError] = useState('')
  const [editado, setEditado] = useState<Persona | null>(null)
  const editar = (p: Persona) => { setEditado(p); setNombre(p.nombre); setTelefono(p.telefono ?? ''); setEmail(p.email ?? ''); setOpcion(OPCIONES.find(o => o.rol === p.rol && o.genero === p.genero)?.id ?? 'encargado'); setAbrir(true) }
  const cerrar = () => { setAbrir(false); setEditado(null); setNombre(''); setTelefono(''); setEmail(''); setOpcion('encargado'); setError('') }
  const sumar = () => {
    if (nombre.trim().length < 3) { setError('Escribí el nombre y el apellido.'); return }
    const o = OPCIONES.find(x => x.id === opcion) ?? OPCIONES[0]
    if (editado) {
      const suyo = editado.rol === 'dueno' ? { rol: editado.rol, genero: editado.genero } : { rol: o.rol, genero: o.genero }
      onGuardar({ equipo: negocio.equipo.map(x => (x.id === editado.id ? { ...x, ...suyo, nombre: nombre.trim(), telefono: telefono.trim(), email: email.trim() || undefined } : x)) }, 'Datos guardados')
      cerrar()
      return
    }
    const p: Persona = { id: idNuevo('e'), nombre: nombre.trim(), rol: o.rol, genero: o.genero, telefono: telefono.trim(), email: email.trim() || undefined }
    onGuardar({ equipo: [...negocio.equipo, p] }, `${p.nombre} ya está en el equipo`, 'Demo: no se mandó ninguna invitación.')
    cerrar()
  }
  const quitar = (p: Persona) => onGuardar({ equipo: negocio.equipo.filter(x => x.id !== p.id) }, `${p.nombre} ya no entra al panel`)
  const n = negocio.equipo.length
  return (
    <PaginaForm titulo="Equipo" conclusion={n === 1 ? 'Solo vos entrás al panel' : `Entran ${n} personas al panel`} bajada="Cada una con su cuenta, y ve lo que su rol le permite.">
      <style>{CSS}</style>
      <ul className="cre">
        {negocio.equipo.map((p, i) => (
          <li key={p.id} data-rol={p.rol}>
            <Sigla nombre={p.nombre} size={58} />
            <b>{p.nombre}</b><strong>{rolDe(p)}{i === 0 && ' · sos vos'}</strong>
            <span>{[p.telefono, p.email].filter(Boolean).join(' · ') || 'Sin contacto cargado'}</span>
            <button type="button" className="rv-btn" onClick={() => editar(p)} aria-label={`Cambiar los datos de ${p.nombre}`}><Pencil size={16} aria-hidden /> Cambiar</button>
            {p.rol !== 'dueno' && <BotonConfirmar pregunta={`¿Sacar a ${p.nombre.split(' ')[0]} del panel?`} si="Sí, sacar" onConfirmar={() => quitar(p)}><Trash2 size={16} aria-hidden /> Sacar</BotonConfirmar>}
          </li>
        ))}
        <li><button type="button" className="cre-sumar" onClick={() => setAbrir(true)}><UserPlus size={30} aria-hidden />Sumar a alguien</button></li>
      </ul>
      <h2>Qué puede cada uno</h2>
      <ul className="res-lista">{(Object.keys(ROLES) as RolEquipo[]).map(r => <li key={r} style={{ padding: '14px 16px', fontSize: 15, lineHeight: 1.4, color: 'var(--color-body)' }}><b style={{ display: 'block', fontSize: 17, color: 'var(--color-text)' }}>{ROLES[r].label[0]}</b>{ROLES[r].puede}</li>)}</ul>
      <p style={{ margin: '14px 0 0' }}><EtiquetaDemo>Demo: no se manda ninguna invitación</EtiquetaDemo></p>
      {abrir && (
        <Modal titulo={editado ? `Datos de ${editado.nombre.split(' ')[0]}` : 'Sumar a alguien'} onCerrar={cerrar}
          onEnviar={sumar} pie={<BotonFinal onClick={sumar}>{editado ? 'Guardar' : 'Sumar al equipo'}</BotonFinal>}>
          <button type="submit" hidden tabIndex={-1} aria-hidden />
          <Facil>
            <Campo label="Nombre y apellido" value={nombre} onChange={setNombre} autoComplete="off" />
            {editado?.rol !== 'dueno' && <><Botones titulo="¿Qué hace?" valor={opcion} onChange={setOpcion} opciones={OPCIONES.map(o => ({ id: o.id, label: o.label }))} />
            <p className="aln-guia" style={{ margin: 0 }}>{ROLES[OPCIONES.find(o => o.id === opcion)?.rol ?? 'encargado'].puede}</p></>}
            <div className="rv-dos">
              <Campo label="Celular" value={telefono} onChange={setTelefono} inputMode="tel" />
              <Campo label="Email (opcional)" value={email} onChange={setEmail} inputMode="email" />
            </div>
            {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
          </Facil>
        </Modal>
      )}
    </PaginaForm>
  )
}
