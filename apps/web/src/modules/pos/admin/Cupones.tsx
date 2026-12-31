// Los cupones: un código que se dice en la caja y descuenta. Acá se arman; en Vender se usan.
import { useRef, useState } from 'react'
import { Campo, Chip, FilaSwitch, Modal, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { buscarCupon, codigoDeCupon, estadoDeCupon, queDescuenta, type Cupon, type EstadoCupon } from '../datos/cupones'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { diaDeHoy } from '../datos/promos'
import { Importe } from './Importe'
import { dia, useGuardar } from './Mercaderia'
import { Barra, Tabla } from './Tabla'
import { usePos } from './usePos'
import { Encabezado } from './Cabeza'

const ESTADOS: Record<EstadoCupon, { texto: string; tono: 'ok' | 'gris' | 'aviso' }> = {
  activo: { texto: 'Activo', tono: 'ok' }, por_empezar: { texto: 'Por empezar', tono: 'aviso' }, pausado: { texto: 'Pausado', tono: 'gris' }, vencido: { texto: 'Venció', tono: 'gris' }, agotado: { texto: 'Se terminó', tono: 'gris' },
}
const cuandoVale = (c: Pick<Cupon, 'desde' | 'hasta'>) => (c.desde && c.hasta ? `Del ${dia(c.desde)} al ${dia(c.hasta)}` : c.desde ? `Desde el ${dia(c.desde)}` : c.hasta ? `Hasta el ${dia(c.hasta)}` : 'Siempre')
const usos = (c: Cupon) => (c.usosMax === null ? String(c.usos) : `${c.usos} de ${c.usosMax}`)

export default function Cupones() {
  const { base } = usePos()
  const [abierto, setAbierto] = useState<Cupon | 'nuevo' | null>(null)
  const hoy = diaDeHoy().fecha
  const orden: EstadoCupon[] = ['activo', 'por_empezar', 'pausado', 'agotado', 'vencido']
  const lista = (base.cupones ?? []).map(c => ({ c, estado: estadoDeCupon(c, hoy) })).sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado) || a.c.codigo.localeCompare(b.c.codigo))
  const boton = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierto('nuevo')}>Cupón nuevo</button>
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Cupones" bajada="El cliente dice el código y la caja le descuenta." acciones={lista.length ? boton : undefined} />
      {!lista.length ? <Vacio titulo="Todavía no hay cupones" texto="Armá uno para un cliente que vuelve, un volante o tus redes. Podés ponerle fecha y cuántas veces se usa." accion={boton} /> : (
        <section className="pos-caja-lista">
          <Barra />
          <Tabla comoVer label="Cupones" filas={lista} clave={x => x.c.id} onAbrir={x => setAbierto(x.c)} bajo={({ c }) => `${queDescuenta(c)} de descuento · ${cuandoVale(c)}`} columnas={[
            { titulo: 'Código', de: ({ c }) => <b>{c.codigo}</b> },
            { titulo: 'Descuenta', de: ({ c }) => queDescuenta(c) },
            { titulo: 'Desde cuánto', de: ({ c }) => (c.minimo ? pesos(c.minimo) : '—') },
            { titulo: 'Cuándo vale', de: ({ c }) => cuandoVale(c) },
            { titulo: 'Veces usado', de: ({ c }) => usos(c), der: true, movil: 'lado2' },
            { titulo: 'Estado', de: ({ estado }) => <Chip tono={ESTADOS[estado].tono}>{ESTADOS[estado].texto}</Chip>, movil: 'lado' },
          ]} />
        </section>
      )}
      {abierto && <FormCupon key={abierto === 'nuevo' ? 'nuevo' : abierto.id} cupon={abierto === 'nuevo' ? undefined : abierto} onCerrar={() => setAbierto(null)} />}
    </div>
  )
}

export function FormCupon({ cupon, onCerrar }: { cupon?: Cupon; onCerrar: () => void }) {
  const { base, motor, avisar } = usePos()
  const [codigo, setCodigo] = useState(cupon?.codigo ?? '')
  const [tipo, setTipo] = useState<'porciento' | 'monto'>(cupon?.monto != null ? 'monto' : 'porciento')
  const [valor, setValor] = useState(cupon ? paraCampo(cupon.monto ?? cupon.porcentaje ?? 0) : '')
  const [minimo, setMinimo] = useState(cupon?.minimo ? paraCampo(cupon.minimo) : '')
  const [desde, setDesde] = useState(cupon?.desde ?? '')
  const [hasta, setHasta] = useState(cupon?.hasta ?? '')
  const [veces, setVeces] = useState(cupon?.usosMax ? String(cupon.usosMax) : '')
  const [activo, setActivo] = useState(cupon?.activo ?? true)
  const [borrar, setBorrar] = useState(false)
  const [mal, setMal] = useState<{ codigo?: string; valor?: string; minimo?: string; fechas?: string }>({})
  const { guardando, error, setError, guardar } = useGuardar()
  const enviar = async () => {
    const limpio = codigoDeCupon(codigo)
    const n = leerImporte(valor)
    const min = minimo.trim() ? leerImporte(minimo) : null
    const otro = buscarCupon(base.cupones ?? [], limpio)
    const e = {
      ...(!/^[\p{L}\p{N}_-]{2,30}$/u.test(limpio) ? { codigo: 'Usá letras y números, entre 2 y 30.' } : otro && otro.id !== cupon?.id ? { codigo: 'Ya hay un cupón con ese código.' } : {}),
      ...((!n || (tipo === 'porciento' && n > 100)) && { valor: tipo === 'porciento' ? 'Poné un número de 1 a 100.' : 'Poné cuánto descuenta.' }),
      ...(minimo.trim() && !min && { minimo: 'No es un importe.' }), ...(desde && hasta && hasta < desde && { fechas: 'Termina antes de empezar.' }),
    }
    setMal(e)
    if (Object.keys(e).length) return
    // Se espera a tenerlo en la lista: si no, por un momento parece que no se guardó.
    if (await guardar(async () => { await posApi.guardarCupon(cupon?.id ?? null, { codigo: limpio, porcentaje: tipo === 'porciento' ? n : null, monto: tipo === 'monto' ? n : null, minimo: min, desde: desde || null, hasta: hasta || null, usosMax: Number(veces) || null, activo }); await motor.refrescar() })) { avisar('Cupón guardado', limpio); onCerrar() }
  }
  const cambio = <T,>(f: (v: T) => void) => (v: T) => { f(v); setMal({}); setError('') }
  return (
    <>
      <Modal lateral={!!cupon} titulo={cupon ? `Cupón ${cupon.codigo}` : 'Cupón nuevo'} bajada={cupon ? `Se usó ${cupon.usos === 1 ? 'una vez' : `${cupon.usos} veces`}` : undefined} onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={520} pie={<>
        {cupon && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>}
        <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </>}>
        <div className="pos-pila">
          <Campo label="Código" value={codigo} onChange={cambio(v => setCodigo(v.toUpperCase().replace(/\s/g, '')))} error={mal.codigo} placeholder="VUELVO10" ayuda="Lo que dice el cliente. Corto y fácil de escribir." maxLength={30} autoComplete="off" />
          <Segmentado label="Qué descuenta" valor={tipo} onChange={cambio(t => { setTipo(t); setValor('') })} lleno opciones={[{ id: 'porciento', label: 'Porcentaje' }, { id: 'monto', label: 'Pesos' }]} />
          <div className="pos-form">
            {tipo === 'porciento' ? <Campo label="Cuánto por ciento" value={valor} onChange={cambio(v => setValor(v.replace(/[^\d,.]/g, '')))} error={mal.valor} inputMode="decimal" maxLength={5} autoComplete="off" /> : <Importe grande={false} label="Cuántos pesos" value={valor} onChange={cambio(setValor)} error={mal.valor} />}
            <Importe grande={false} label="Compra mínima (opcional)" value={minimo} onChange={cambio(setMinimo)} error={mal.minimo} />
            <Campo label="Desde (opcional)" type="date" value={desde} onChange={cambio(setDesde)} />
            <Campo label="Hasta (opcional)" type="date" value={hasta} onChange={cambio(setHasta)} min={desde || undefined} error={mal.fechas} />
            <Campo label="Cuántas veces se puede usar (opcional)" value={veces} onChange={v => setVeces(v.replace(/\D/g, ''))} inputMode="numeric" ayuda="Entre todos los clientes." maxLength={6} autoComplete="off" />
          </div>
          {cupon && <FilaSwitch titulo="Activo" ayuda={activo ? undefined : 'Pausado: la caja no lo toma.'} on={activo} onChange={setActivo} />}
          {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
        </div>
      </Modal>
      {borrar && (
        <Modal titulo={`¿Borrar ${cupon!.codigo}?`} encima onCerrar={() => setBorrar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setBorrar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void guardar(() => posApi.borrarCupon(cupon!.id)).then(ok => { if (ok) { avisar('Cupón borrado', cupon!.codigo); onCerrar() } })}>Borrar cupón</button>
        </>}><p className="rv-bajada" style={{ margin: 0 }}>No se va a poder usar más. Las ventas que ya se hicieron quedan como están.</p></Modal>
      )}
    </>
  )
}

/** En la venta: se escribe el código y se ve cuánto queda antes de aplicarlo. */
export function UsarCupon({ onCerrar }: { onCerrar: () => void }) {
  const { base, mostrador, setTicket, cuentaDe } = usePos()
  const [codigo, setCodigo] = useState(mostrador.ticket.cupon ?? '')
  const [error, setError] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const cupon = buscarCupon(base.cupones ?? [], codigo)
  const con = cuentaDe({ ...mostrador.ticket, cupon: cupon?.codigo ?? null })
  const aplicar = () => {
    if (!codigo.trim()) { setError('Escribí el código.'); return }
    if (!cupon) { setError('No hay ningún cupón con ese código.'); return }
    if (con.cuponNo) { setError(con.cuponNo); return }
    setTicket(t => ({ ...t, cupon: cupon.codigo }))
    onCerrar()
  }
  return (
    <Modal titulo="Cupón" onCerrar={onCerrar} onEnviar={aplicar} foco={campo} ancho={420} pie={<>
      {mostrador.ticket.cupon && <button type="button" className="rv-btn" onClick={() => { setTicket(t => ({ ...t, cupon: null })); onCerrar() }}>Quitar cupón</button>}
      <button type="submit" className="rv-btn rv-btn--primario">Aplicar</button>
    </>}>
      <div className="pos-pila">
        <div className="rv-campo"><label htmlFor="pos-cupon">Código</label>
          <input ref={campo} id="pos-cupon" className="rv-input" value={codigo} onChange={e => { setCodigo(e.target.value.toUpperCase()); setError('') }} aria-invalid={error ? true : undefined} maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          {error && <span className="rv-error" role="alert">{error}</span>}</div>
        {con.cupon && <><div className="pos-linea" role="status"><span>Descuenta {cupon && queDescuenta(cupon)}</span><span className="pos-n">{pesos(-con.cupon.monto)}</span></div>
          <div className="pos-total"><span>Queda en</span><strong className="pos-n" style={{ fontSize: 26 }}>{pesos(con.total)}</strong></div></>}
      </div>
    </Modal>
  )
}
