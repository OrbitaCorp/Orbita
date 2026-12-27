// Entradas: quien entra sin reserva (el chico del pelotero, el visitante de día
// del camping). Muestra quién está adentro ahora y cuánto le queda, y lo que
// entró hoy. Cada ingreso queda guardado en su día.
import { useEffect, useState } from 'react'
import { Banknote, LogIn, LogOut, MessageCircle, Plus, Trash2, Users } from 'lucide-react'
import { duracionTxt, fechaCorta, fechaLarga, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, FilaSwitch, Kpi, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, METODOS_DE_PAGO, ahoraEnArgentina, cuenta, type MetodoDePago } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { CSS_FILAS, Formulario } from './Consumos'
import { Cobrar, type PropsModulo } from './comunes'

type Entrada = Registro<'entrada'>
const ULTIMO_MINUTO = 24 * 60 - 1

// ─── Las cuentas ─────────────────────────────────────────────────────────────
const diaDe = (e: Entrada): ISO => e.fecha ?? e.creado.slice(0, 10)
/** Los minutos que le quedan (negativo si se pasó), o null si entró sin límite. */
export const restanteDe = (d: Pick<DatosDe['entrada'], 'ingreso' | 'duracionMin'>, ahora: number) => (d.duracionMin ? d.ingreso + d.duracionMin - ahora : null)
export const restanteTxt = (min: number) => (min === 0 ? 'Se cumple ahora' : min > 0 ? `${min === 1 ? 'Le queda' : 'Le quedan'} ${duracionTxt(min)}` : `Se pasó ${duracionTxt(-min)}`)

/** Los que están adentro ese día: primero el que antes se pasa; al final los que no tienen límite, por orden de llegada. */
export function adentroAhora(entradas: Entrada[], hoy: ISO, ahora: number): Entrada[] {
  const clave = (e: Entrada) => restanteDe(e.datos, ahora) ?? Infinity
  return entradas.filter(e => e.estado === 'adentro' && diaDe(e) === hoy)
    .sort((a, b) => { const x = clave(a), y = clave(b); return x === y ? a.datos.ingreso - b.datos.ingreso : x < y ? -1 : 1 })
}
export function resumenDelDia(entradas: Entrada[], dia: ISO): { ingresos: number; personas: number; recaudado: number; sinCobrar: number } {
  const suyas = entradas.filter(e => diaDe(e) === dia)
  const plata = (pagado: boolean) => suyas.filter(e => e.datos.pagado === pagado).reduce((s, e) => s + e.datos.precio, 0)
  return { ingresos: suyas.length, personas: suyas.reduce((s, e) => s + e.datos.cantidad, 0), recaudado: plata(true), sinCobrar: plata(false) }
}
/** De otros días: alguien a quien no se le marcó la salida, o que se fue sin pagar. */
export const pendientesDeAntes = (entradas: Entrada[], hoy: ISO) =>
  entradas.filter(e => diaDe(e) < hoy && (e.estado === 'adentro' || !e.datos.pagado)).sort((a, b) => diaDe(b).localeCompare(diaDe(a)) || a.datos.ingreso - b.datos.ingreso)
/** A qué hora salió: ahora, o si es de otro día, cuando se le cumplía (sin límite, al final de ese día). */
export const salidaDe = (e: Entrada, hoy: ISO, ahora: number) =>
  diaDe(e) === hoy ? Math.max(e.datos.ingreso, ahora) : Math.min(ULTIMO_MINUTO, e.datos.duracionMin ? e.datos.ingreso + e.datos.duracionMin : ULTIMO_MINUTO)
/** Lo que costó cada persona la última vez: se propone en el ingreso siguiente. */
export const precioPorPersona = (entradas: Entrada[]) => {
  const ultima = [...entradas].sort((a, b) => diaDe(b).localeCompare(diaDe(a)) || b.datos.ingreso - a.datos.ingreso).find(e => e.datos.precio > 0 && e.datos.cantidad > 0)
  return ultima ? Math.round(ultima.datos.precio / ultima.datos.cantidad) : 0
}

/** El día y la hora de ahora. En la demo son fijos; en un negocio real se vuelven a mirar cada minuto (AHORA es de cuando se abrió el panel). */
function useReloj(real: boolean): [ISO, number] {
  const [reloj, setReloj] = useState<[ISO, number] | null>(() => (real ? ahoraEnArgentina() : null))
  useEffect(() => {
    if (!real) return
    const id = setInterval(() => setReloj(ahoraEnArgentina()), 60_000)
    return () => clearInterval(id)
  }, [real])
  return reloj ?? [HOY, AHORA]
}
const instante = (real: boolean): [ISO, number] => (real ? ahoraEnArgentina() : [HOY, AHORA])

// ─── La pantalla ─────────────────────────────────────────────────────────────
export default function Entradas({ negocio, modulo, registros, real, crear, cambiar, borrar }: PropsModulo) {
  const [hoy, ahora] = useReloj(real)
  const [nueva, setNueva] = useState(false)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const [ocupada, setOcupada] = useState<string | null>(null)
  // En un camping vienen a pasar el día: sin minutos, y la nota es para la patente.
  const porDia = negocio.tipo === 'estadia'
  const entradas = deTipo(registros, 'entrada')
  const adentro = adentroAhora(entradas, hoy, ahora)
  const salieron = entradas.filter(e => diaDe(e) === hoy && e.estado === 'salio').sort((a, b) => (b.datos.salida ?? 0) - (a.datos.salida ?? 0))
  const antes = pendientesDeAntes(entradas, hoy)
  const r = resumenDelDia(entradas, hoy)
  const pasados = adentro.filter(e => (restanteDe(e.datos, ahora) ?? 0) < 0).length
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, -(i + 1))).map(dia => ({ dia, ...resumenDelDia(entradas, dia) })).filter(d => d.ingresos > 0)
  const enCobro = cobrando ? entradas.find(e => e.id === cobrando) : undefined

  const hacer = async (e: Entrada, accion: () => Promise<string | null>) => { if (ocupada) return; setOcupada(e.id); await accion(); setOcupada(null) }
  const salir = (e: Entrada) => hacer(e, () => { const [d, m] = instante(real); return cambiar(e, { estado: 'salio', datos: { ...e.datos, salida: salidaDe(e, d, m) } }, `Salió ${e.datos.nombre}`) })
  const volver = (e: Entrada) => hacer(e, () => { const { salida: _s, ...datos } = e.datos; void _s; return cambiar(e, { estado: 'adentro', datos }, `${e.datos.nombre} sigue adentro`) })

  const fila = (e: Entrada, deAntes = false) => {
    const d = e.datos
    const resta = !deAntes && e.estado === 'adentro' ? restanteDe(d, ahora) : null
    const wa = resta !== null && d.telefono ? linkWhatsApp(d.telefono, `Hola, te escribimos de ${negocio.nombre}. ${resta > 0 ? `A ${d.nombre} le quedan ${duracionTxt(resta)}.` : `Ya se cumplió el tiempo de ${d.nombre}.`}`) : null
    return (
      <div key={e.id} className="alm-fila">
        <span className="rv-item-cuerpo">
          <span className="rv-item-titulo">{d.nombre}{d.cantidad > 1 ? ` · ${d.cantidad} personas` : ''}</span>
          <span className="rv-item-sub">{deAntes ? `${fechaCorta(diaDe(e))}, entró` : 'Entró'} {hhmm(d.ingreso)}{d.salida !== undefined ? `, salió ${hhmm(d.salida)}` : d.duracionMin ? `, hasta las ${hhmm(d.ingreso + d.duracionMin)}` : ''} · {pesos(d.precio)}</span>
          {(d.nota || d.telefono) && <span className="rv-item-sub">{[d.nota, d.telefono].filter(Boolean).join(' · ')}</span>}
        </span>
        <span className="alm-acciones">
          {resta !== null && <Chip tono={resta < 0 ? 'error' : resta <= 10 ? 'aviso' : 'ok'}>{restanteTxt(resta)}</Chip>}
          {!d.pagado && <Chip tono="aviso">Sin pagar</Chip>}
          {wa && <a className="rv-btn rv-btn--sm" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribir por WhatsApp por ${d.nombre}`}><MessageCircle size={15} aria-hidden /></a>}
          {!d.pagado && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setCobrando(e.id)} aria-label={`Cobrarle a ${d.nombre}`}>Cobrar</button>}
          {e.estado === 'adentro'
            ? <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" disabled={ocupada !== null} onClick={() => { void salir(e) }} aria-label={`Marcar la salida de ${d.nombre}`}><LogOut size={14} aria-hidden /> Salió</button>
            : !deAntes && <button type="button" className="rv-btn rv-btn--sm" disabled={ocupada !== null} onClick={() => { void volver(e) }} aria-label={`Deshacer la salida de ${d.nombre}`}>Deshacer</button>}
          <BotonConfirmar pregunta={d.pagado && d.precio > 0 ? `¿Borrarlo? Resta ${pesos(d.precio)}` : '¿Borrarlo?'} si="Sí, borrar" onConfirmar={() => { void hacer(e, () => borrar(e, 'Ingreso borrado')) }}><Trash2 size={14} aria-hidden /><span className="rv-sr">Borrar el ingreso de {d.nombre}</span></BotonConfirmar>
        </span>
      </div>
    )
  }

  return (
    <div className="rv-pagina">
      <style>{CSS_FILAS}</style>
      <Encabezado rotulo={`${fechaLarga(hoy)} · ${hhmm(ahora)}`} titulo={modulo.label} bajada={porDia ? 'Quién vino a pasar el día, sin alojarse, y cuánto pagó.' : modulo.para}
        acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva(true)}><Plus size={16} aria-hidden /> Registrar ingreso</button>} />
      <div className="rv-kpis rv-kpis--3" style={{ marginBottom: 16 }}>
        <Kpi i={0} label="Adentro ahora" Icon={LogIn} tono={pasados ? 'error' : undefined} valor={adentro.reduce((s, e) => s + e.datos.cantidad, 0)} nota={pasados ? `${cuenta(pasados, 'ingreso pasado', 'ingresos pasados')} de hora` : 'personas'} />
        <Kpi i={1} label="Recaudado hoy" Icon={Banknote} tono="ok" valor={pesos(r.recaudado)} nota={r.sinCobrar > 0 ? <span className="alm-falta">faltan {pesos(r.sinCobrar)}</span> : 'todo cobrado'} />
        <Kpi i={2} label="Vinieron hoy" Icon={Users} valor={r.personas} nota={`personas, en ${cuenta(r.ingresos, 'ingreso', 'ingresos')}`} />
      </div>
      <div className="rv-pila">
        {antes.length > 0 && <Seccion titulo="Quedó pendiente de otros días" bajada="Sin marcar la salida o sin cobrar."><div className="rv-lista">{antes.map(e => fila(e, true))}</div></Seccion>}
        <Seccion titulo="Adentro ahora" bajada={porDia || !adentro.length ? undefined : 'Arriba, quien se pasa antes.'}>
          {adentro.length ? <div className="rv-lista">{adentro.map(e => fila(e))}</div> : <Vacio titulo="No hay nadie adentro" texto={porDia ? 'Registrá a quien venga a pasar el día.' : 'Registrá a quien entre sin reserva.'} />}
        </Seccion>
        {salieron.length > 0 && <Seccion titulo="Ya salieron hoy"><div className="rv-lista">{salieron.map(e => fila(e))}</div></Seccion>}
        <Seccion titulo="Los últimos días" bajada="Cada ingreso queda guardado en su día. A medianoche, esta pantalla arranca de cero.">
          {dias.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Sin ingresos en los siete días anteriores.</p> : (
            <table className="rv-tabla">
              <thead><tr><th>Día</th><th>Personas</th><th>Recaudado</th><th>Sin cobrar</th></tr></thead>
              <tbody>{dias.map(d => <tr key={d.dia}><td>{fechaCorta(d.dia)}</td><td data-label="Personas" className="rv-num">{d.personas}</td><td data-label="Recaudado" className="rv-num">{pesos(d.recaudado)}</td><td data-label="Sin cobrar" className="rv-num">{pesos(d.sinCobrar)}</td></tr>)}</tbody>
            </table>
          )}
        </Seccion>
      </div>

      {nueva && <FormEntrada porDia={porDia} sugerido={precioPorPersona(entradas)} onCerrar={() => setNueva(false)}
        onGuardar={datos => { const [fecha, ingreso] = instante(real); return crear({ tipo: 'entrada', fecha, datos: { ...datos, ingreso } }, `Entró ${datos.nombre}`) }} />}
      {enCobro && <Cobrar titulo={`Cobrarle a ${enCobro.datos.nombre}`} bajada={cuenta(enCobro.datos.cantidad, 'persona', 'personas')} monto={enCobro.datos.precio} onCerrar={() => setCobrando(null)}
        onCobrar={async metodo => (enCobro.datos.pagado ? null : cambiar(enCobro, { datos: { ...enCobro.datos, pagado: true, metodo } }, `Cobraste ${pesos(enCobro.datos.precio)}`))} />}
    </div>
  )
}

function FormEntrada({ porDia, sugerido, onGuardar, onCerrar }: { porDia: boolean; sugerido: number; onGuardar: (d: Omit<DatosDe['entrada'], 'ingreso'>) => Promise<string | null>; onCerrar: () => void }) {
  const [nombre, setNombre] = useState('')
  const [cantidad, setCantidad] = useState(1)
  // Lo escrito a mano; null = lo de la última vez por cada persona.
  const [aMano, setAMano] = useState<number | null>(null)
  const [duracion, setDuracion] = useState(60)
  const [pagado, setPagado] = useState(true)
  const [metodo, setMetodo] = useState<MetodoDePago>('EFECTIVO')
  const [telefono, setTelefono] = useState('')
  const [nota, setNota] = useState('')
  const precio = aMano ?? sugerido * cantidad
  return (
    <Formulario titulo="Registrar ingreso" bajada="Entra ahora." boton={pagado && precio > 0 ? `Entró y pagó ${pesos(precio)}` : 'Entró'} onCerrar={onCerrar}
      falta={nombre.trim() ? null : 'Escribí el nombre.'}
      onGuardar={() => onGuardar({
        nombre: nombre.trim(), cantidad, precio, pagado: pagado || precio === 0, ...(pagado && precio > 0 ? { metodo } : {}), ...(!porDia && duracion > 0 ? { duracionMin: duracion } : {}),
        ...(telefono.trim() ? { telefono: telefono.trim() } : {}), ...(nota.trim() ? { nota: nota.trim() } : {}),
      })}>
      <Campo label="Nombre" value={nombre} maxLength={80} onChange={setNombre} placeholder={porDia ? 'Familia Rojas' : 'Benja y Lola'} />
      <div className="rv-dos">
        <CampoNumero label="Cuántas personas" valor={cantidad} min={1} onValor={setCantidad} />
        <CampoNumero label="Total a cobrar" plata valor={precio} onValor={setAMano} ayuda={aMano === null && sugerido > 0 ? `${pesos(sugerido)} por persona, como la última vez.` : 'Por todos.'} />
      </div>
      {!porDia && <Selector label="Cuánto tiempo" valor={duracion} onChange={setDuracion} opciones={[30, 60, 90, 120, 180].map(m => ({ id: m, label: duracionTxt(m) })).concat({ id: 0, label: 'Sin límite' })} />}
      {precio > 0 && <FilaSwitch titulo="Ya pagó" on={pagado} onChange={setPagado} />}
      {precio > 0 && pagado && <Selector label="¿Cómo pagó?" valor={metodo} onChange={setMetodo} opciones={METODOS_DE_PAGO} />}
      <div className="rv-dos">
        <Campo label={porDia ? 'Patente o nota (opcional)' : 'Nota (opcional)'} value={nota} maxLength={120} onChange={setNota} placeholder={porDia ? 'Auto AC 456 EF' : 'Mamá: Carla'} />
        <Campo label="Teléfono (opcional)" type="tel" inputMode="tel" value={telefono} maxLength={40} onChange={setTelefono} />
      </div>
    </Formulario>
  )
}
