import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Minus, Plus, Search, Trash2, User } from 'lucide-react'
import { Modal, Segmentado } from '@/design-system/reservas/piezas'
import { nuevoId } from '../datos/motor'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { VACIO, agregar, agregarLibre, buscar, buscarCodigo, cambiarCantidad, indexar, leerEntrada, pareceCodigo, quitar, totalRenglon, type Renglon } from '../datos/ticket'
import { terminosDe, type Promo } from '../datos/promos'
import type { OpVenta, Producto } from '../datos/tipos'
import { AbrirCaja } from './Caja'
import { ElegirCliente } from './Clientes'
import { Cobrar, VentaHecha } from './Cobrar'
import { Importe } from './Importe'
import { FormProducto } from './Productos'
import { usePos } from './usePos'

const A_LA_VISTA = 80
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
/** Con mouse o teclado físico, el cursor vuelve solo al buscador. En una pantalla táctil abriría el teclado encima de todo. */
const conTeclado = () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches

type Ventana =
  | { es: 'cobrar' } | { es: 'cliente' } | { es: 'libre'; nombre: string } | { es: 'descuento' } | { es: 'espera' } | { es: 'abrir'; seguir: boolean }
  | { es: 'hecha'; venta: OpVenta } | { es: 'desconocido'; codigo: string; cantidad: number } | { es: 'producto'; codigo: string; cantidad: number }

export default function Vender() {
  const { base, gestiona, vista, mostrador, setMostrador, setTicket, avisar, cuentaDe, promosDe } = usePos()
  const { ticket, espera } = mostrador
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState<string | null>(null)
  const [cursor, setCursor] = useState(0)
  const [ventana, setVentana] = useState<Ventana | null>(null)
  const [ver, setVer] = useState(false)
  const [ultimo, setUltimo] = useState<{ clave: string; vez: number } | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const listaRenglones = useRef<HTMLUListElement>(null)

  const indice = useMemo(() => indexar(base.productos, new Map(base.categorias.map(c => [c.id, c.nombre]))), [base.productos, base.categorias])
  const ordenados = useMemo(() => {
    const puesto = new Map(base.masVendidos.map((id, i) => [id, i]))
    return [...base.productos].sort((a, b) => (puesto.get(a.id) ?? 1e9) - (puesto.get(b.id) ?? 1e9) || a.nombre.localeCompare(b.nombre, 'es'))
  }, [base.productos, base.masVendidos])
  const entrada = leerEntrada(texto)
  const buscando = entrada.texto !== ''
  const hallados = buscando ? buscar(indice, entrada.texto, A_LA_VISTA + 1) : ordenados.filter(p => !categoria || p.categoriaId === categoria)
  const visibles = hallados.slice(0, A_LA_VISTA)
  const conProductos = new Set(base.productos.map(p => p.categoriaId))
  const { total, subtotal, promos, porRenglon, descuento, unidades } = cuentaDe(ticket)
  const cliente = base.clientes.find(c => c.id === ticket.clienteId) ?? null

  const volver = () => { if (conTeclado()) campo.current?.focus() }
  const cerrar = () => { setVentana(null); setTimeout(volver, 0) }
  const marcar = (clave: string) => {
    setUltimo(u => ({ clave, vez: (u?.vez ?? 0) + 1 }))
    setTimeout(() => listaRenglones.current?.querySelector('[data-nuevo="true"]')?.scrollIntoView({ block: 'nearest' }), 0)
  }
  const sumar = (p: Producto, cantidad: number) => {
    setTicket(t => agregar(t, p, cantidad))
    marcar(`${p.id}:${p.precio}`)
    setTexto('')
    setCursor(0)
  }
  // Lo que se escribe o llega del lector (que es un teclado que termina con Enter).
  const alEnter = () => {
    if (!entrada.texto) return
    const exacto = buscarCodigo(indice, entrada.texto)
    if (exacto) { sumar(exacto, entrada.cantidad); return }
    if (pareceCodigo(entrada.texto)) { setVentana({ es: 'desconocido', codigo: entrada.texto.replace(/\s+/g, ''), cantidad: entrada.cantidad }); setTexto(''); return }
    const elegido = visibles[cursor]
    if (elegido) sumar(elegido, entrada.cantidad)
    else avisar('No encontramos ese producto', gestiona ? 'Podés cobrarlo con Importe libre o cargarlo en Productos.' : 'Podés cobrarlo con Importe libre.', 'error')
  }
  const irACobrar = () => {
    if (!ticket.renglones.length) { volver(); return }
    setVentana(base.caja ? { es: 'cobrar' } : { es: 'abrir', seguir: true })
  }
  const dejarEnEspera = () => {
    if (!ticket.renglones.length) { if (espera.length) setVentana({ es: 'espera' }); return }
    setMostrador(m => ({ ticket: VACIO, espera: [...m.espera, { id: nuevoId(), nombre: cliente?.nombre ?? '', desde: new Date().toISOString(), ticket: m.ticket }] }))
    setVer(false)
    avisar('Venta en espera', 'La retomás con F4 o desde En espera.')
    volver()
  }
  const retomar = (id: string) => {
    setMostrador(m => {
      const e = m.espera.find(x => x.id === id)
      if (!e) return m
      const resto = m.espera.filter(x => x.id !== id)
      // Si había una a medio armar, pasa ella a la espera: no se pierde ninguna.
      return { ticket: e.ticket, espera: m.ticket.renglones.length ? [...resto, { id: nuevoId(), nombre: '', desde: new Date().toISOString(), ticket: m.ticket }] : resto }
    })
    cerrar()
  }

  const tecla = useEffectEvent((e: KeyboardEvent) => {
    if (ventana || document.querySelector('[role="dialog"]')) return
    if (e.key === 'F2') { e.preventDefault(); irACobrar(); return }
    if (e.key === 'F4') { e.preventDefault(); dejarEnEspera(); return }
    const en = e.target instanceof HTMLElement ? e.target : null
    if (en && /^(INPUT|TEXTAREA|SELECT)$/.test(en.tagName)) return
    // El lector escribe donde esté el cursor: si quedó en un botón, lo que lee tiene que ir igual al buscador.
    if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) campo.current?.focus()
  })
  useEffect(() => {
    if (conTeclado()) campo.current?.focus()
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  return (
    <div className="pos-vender">
      <h1 className="rv-sr">Vender</h1>
      <div className="pos-cuerpo" data-ver={ver}>
        <section className="pos-izq" aria-label="Productos">
          <div className="pos-buscar">
            <div>
              <Search size={19} aria-hidden />
              <input ref={campo} className="rv-input" value={texto} aria-label="Leer un código o buscar un producto" placeholder="Leé un código o buscá" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={80}
                onChange={e => { setTexto(e.target.value); setCursor(0) }}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); alEnter() }
                  else if (e.key === 'Escape') setTexto('')
                  else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, visibles.length - 1)) }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)) }
                }} />
            </div>
            <button type="button" className="rv-btn" onClick={() => setVentana({ es: 'libre', nombre: '' })}>Importe libre</button>
          </div>
          <div className="pos-cats" role="group" aria-label="Categorías">
            {base.categorias.some(c => conProductos.has(c.id)) && <>
              <button type="button" aria-pressed={!categoria && !buscando} onClick={() => { setCategoria(null); setTexto('') }}>Más vendidos</button>
              {base.categorias.filter(c => conProductos.has(c.id)).map(c => <button key={c.id} type="button" aria-pressed={categoria === c.id && !buscando} onClick={() => { setCategoria(c.id); setTexto('') }}>{c.nombre}</button>)}
            </>}
          </div>
          <ul className="pos-lista" data-vista={vista} aria-label={buscando ? 'Resultados' : 'Productos'}>
            {visibles.map((p, i) => (
              <li key={p.id}>
                <button type="button" className="pos-prod" data-cursor={buscando && i === cursor} onClick={() => { sumar(p, entrada.cantidad); volver() }}>
                  <b>{p.nombre}</b><strong className="pos-n">{pesos(p.precio)}</strong>
                  <small>{promosDe(p.id).map(x => <em key={x.id}>{terminosDe(x)}</em>)}{[p.detalle, p.stock === null ? null : p.stock > 0 ? `Quedan ${p.stock}` : 'Sin stock'].filter(Boolean).join(' · ') || ' '}</small>
                </button>
              </li>
            ))}
            {hallados.length > A_LA_VISTA && <li className="pos-pie-lista">Hay más. Escribí parte del nombre para encontrarlos.</li>}
            {!visibles.length && (
              <li className="pos-sin-nada">
                <b>{buscando ? `Nada coincide con “${entrada.texto}”` : 'Todavía no hay productos'}</b>
                <span>{buscando ? 'Probá con otra palabra, o cobralo con Importe libre.' : gestiona ? 'Leé el código de uno y te ofrecemos cargarlo.' : 'Los carga quien administra el negocio.'}</span>
              </li>
            )}
          </ul>
          {ticket.renglones.length > 0 && <button type="button" className="pos-ver" onClick={() => setVer(true)}><span>Ver la venta ({unidades})</span><span className="pos-n">{pesos(total)}</span></button>}
        </section>

        <section className="pos-ticket" aria-label="Venta">
          <header>
            <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono pos-volver" aria-label="Volver a los productos" onClick={() => setVer(false)}><ArrowLeft size={18} /></button>
            <button type="button" className="pos-cliente" onClick={() => setVentana({ es: 'cliente' })}><User size={17} aria-hidden /><span>{cliente?.nombre ?? 'Consumidor final'}</span><ChevronRight size={16} aria-hidden /></button>
            {espera.length > 0 && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setVentana({ es: 'espera' })}>En espera ({espera.length})</button>}
          </header>
          {ticket.renglones.length ? (
            <ul ref={listaRenglones} className="pos-renglones">
              {ticket.renglones.map((r, i) => <FilaRenglon key={`${r.clave}:${ultimo?.clave === r.clave ? ultimo.vez : 0}`} r={r} promo={porRenglon[i]} promos={r.varianteId ? promosDe(r.varianteId) : []} nuevo={ultimo?.clave === r.clave}
                onCantidad={n => setTicket(t => cambiarCantidad(t, r.clave, n))} onQuitar={() => { setTicket(t => quitar(t, r.clave)); volver() }} />)}
            </ul>
          ) : (
            <div className="pos-sin-nada">
              {base.caja ? <><b>Venta nueva</b><span>Leé un código, buscá o tocá un producto.</span></>
                : <><b>La caja está cerrada</b><span>Abrila para empezar a cobrar.</span><button type="button" className="rv-btn rv-btn--primario" style={{ justifySelf: 'center', marginTop: 8 }} onClick={() => setVentana({ es: 'abrir', seguir: false })}>Abrir caja</button></>}
            </div>
          )}
          <footer>
            {(descuento > 0 || promos.length > 0) && <div className="pos-lineas">
              <div className="pos-linea"><span>Subtotal</span><span className="pos-n">{pesos(subtotal)}</span></div>
              {promos.map(p => <div key={p.id} className="pos-linea"><span>{p.nombre}</span><span className="pos-n">{pesos(-p.monto)}</span></div>)}
              {descuento > 0 && <div className="pos-linea"><span>Descuento</span><span className="pos-n">{pesos(-descuento)}</span></div>}
            </div>}
            <div className="pos-total"><span>Total</span><strong className="pos-n">{pesos(total)}</strong></div>
            <button type="button" className="rv-btn rv-btn--primario rv-btn--ancho pos-cobrar" disabled={!ticket.renglones.length} onClick={irACobrar}>Cobrar <kbd>F2</kbd></button>
            <div className="pos-acciones">
              <button type="button" className="rv-btn" disabled={!ticket.renglones.length} onClick={dejarEnEspera}>En espera <kbd>F4</kbd></button>
              {gestiona && <button type="button" className="rv-btn" disabled={!ticket.renglones.length} onClick={() => setVentana({ es: 'descuento' })}>Descuento</button>}
              <button type="button" className="rv-btn" disabled={!ticket.renglones.length && !ticket.clienteId} onClick={() => { setTicket(() => VACIO); setVer(false); volver() }}>Vaciar</button>
            </div>
          </footer>
        </section>
      </div>

      {ventana?.es === 'cobrar' && <Cobrar onCerrar={cerrar} onListo={venta => { setVer(false); setVentana({ es: 'hecha', venta }) }} />}
      {ventana?.es === 'hecha' && <VentaHecha venta={ventana.venta} onCerrar={cerrar} />}
      {ventana?.es === 'abrir' && <AbrirCaja onCerrar={cerrar} onAbierta={() => (ventana.seguir ? setVentana({ es: 'cobrar' }) : cerrar())} />}
      {ventana?.es === 'cliente' && <ElegirCliente onCerrar={cerrar} onElegir={id => { setTicket(t => ({ ...t, clienteId: id })); cerrar() }} />}
      {ventana?.es === 'libre' && <ImporteLibre nombre={ventana.nombre} onCerrar={cerrar} onListo={(nombre, precio, cantidad) => { const clave = nuevoId(); setTicket(t => agregarLibre(t, clave, nombre, precio, cantidad)); marcar(clave); cerrar() }} />}
      {ventana?.es === 'descuento' && <Descuento onCerrar={cerrar} />}
      {ventana?.es === 'espera' && (
        <Modal titulo="Ventas en espera" onCerrar={cerrar}>
          <div className="rv-lista">
            {espera.map(e => {
              const t = cuentaDe(e.ticket)
              return <button key={e.id} type="button" className="pos-fila" onClick={() => retomar(e.id)}><b>{e.nombre || e.ticket.renglones.map(r => r.nombre).join(', ')}</b><small>{hora(e.desde)} · {t.unidades} {t.unidades === 1 ? 'producto' : 'productos'}</small><span className="pos-der pos-n">{pesos(t.total)}</span></button>
            })}
          </div>
        </Modal>
      )}
      {ventana?.es === 'desconocido' && (
        <Modal titulo="Ese código no está cargado" bajada={<span className="pos-n">{ventana.codigo}</span>} onCerrar={cerrar} pie={<>
          <button type="button" className="rv-btn" onClick={() => setVentana({ es: 'libre', nombre: '' })}>Cobrar un importe libre</button>
          {gestiona && <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ es: 'producto', codigo: ventana.codigo, cantidad: ventana.cantidad })}>Cargar el producto</button>}
        </>}>
          <p className="rv-bajada" style={{ margin: 0 }}>{gestiona ? 'Cargalo ahora con su nombre y su precio: la próxima vez entra solo.' : 'Cobralo con un importe libre y avisale a quien administra el negocio para que lo cargue.'}</p>
        </Modal>
      )}
      {ventana?.es === 'producto' && <FormProducto codigo={ventana.codigo} onCerrar={cerrar} onGuardado={p => { sumar(p, ventana.cantidad); cerrar() }} />}
    </div>
  )
}

function FilaRenglon({ r, promo, promos, nuevo, onCantidad, onQuitar }: { r: Renglon; promo: number; promos: Promo[]; nuevo: boolean; onCantidad: (n: number) => void; onQuitar: () => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  const aceptar = () => { const n = Number(texto); if (texto !== null && texto !== '' && Number.isInteger(n) && n > 0) onCantidad(n); setTexto(null) }
  return (
    <li data-nuevo={nuevo}>
      <div><b>{r.nombre}</b><small>{promos.map(x => <em key={x.id}>{terminosDe(x)}</em>)}{[r.detalle, `${pesos(r.precio)} c/u`].filter(Boolean).join(' · ')}</small></div>
      <span className="pos-importe pos-n">{pesos(totalRenglon(r))}{promo > 0 && <small>{pesos(-promo)}</small>}</span>
      <div className="pos-cant">
        <button type="button" aria-label={r.cantidad > 1 ? `Uno menos de ${r.nombre}` : `Quitar ${r.nombre}`} onClick={() => (r.cantidad > 1 ? onCantidad(r.cantidad - 1) : onQuitar())}>{r.cantidad > 1 ? <Minus size={17} /> : <Trash2 size={16} />}</button>
        <input inputMode="numeric" aria-label={`Cantidad de ${r.nombre}`} value={texto ?? String(r.cantidad)} maxLength={4} onFocus={e => e.target.select()}
          onChange={e => setTexto(e.target.value.replace(/\D/g, ''))} onBlur={aceptar} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        <button type="button" aria-label={`Uno más de ${r.nombre}`} onClick={() => onCantidad(r.cantidad + 1)}><Plus size={17} /></button>
      </div>
    </li>
  )
}

function ImporteLibre({ nombre: inicial, onCerrar, onListo }: { nombre: string; onCerrar: () => void; onListo: (nombre: string, precio: number, cantidad: number) => void }) {
  const [precio, setPrecio] = useState('')
  const [nombre, setNombre] = useState(inicial)
  const [error, setError] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const enviar = () => { const p = leerImporte(precio); if (!p) { setError('Poné cuánto cobrás.'); return } onListo(nombre, p, 1) }
  return (
    <Modal titulo="Importe libre" bajada="Para lo que no está cargado: pan suelto, un caramelo, un arreglo." onCerrar={onCerrar} onEnviar={enviar} foco={campo} ancho={420}
      pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho">Agregar a la venta</button>}>
      <div className="pos-pila">
        <Importe ref={campo} label="Importe" value={precio} onChange={v => { setPrecio(v); setError('') }} error={error} />
        <div className="rv-campo"><label htmlFor="pos-libre">Qué es (opcional)</label><input id="pos-libre" className="rv-input" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Varios" maxLength={60} autoComplete="off" /></div>
      </div>
    </Modal>
  )
}

function Descuento({ onCerrar }: { onCerrar: () => void }) {
  const { mostrador, setTicket, cuentaDe } = usePos()
  const actual = mostrador.ticket.descuento
  const { conPromos } = cuentaDe(mostrador.ticket)
  const [tipo, setTipo] = useState<'porciento' | 'monto'>(actual?.tipo ?? 'porciento')
  const [texto, setTexto] = useState(actual ? paraCampo(actual.valor) : '')
  const campo = useRef<HTMLInputElement>(null)
  const n = leerImporte(texto)
  const mal = n !== null && n > (tipo === 'porciento' ? 100 : conPromos)
  const queda = cuentaDe({ ...mostrador.ticket, descuento: n && !mal ? { tipo, valor: n } : null })
  return (
    <Modal titulo="Descuento" onCerrar={onCerrar} foco={campo} ancho={420} onEnviar={() => { if (mal) return; setTicket(t => ({ ...t, descuento: n ? { tipo, valor: n } : null })); onCerrar() }}
      pie={<>
        {actual && <button type="button" className="rv-btn" onClick={() => { setTicket(t => ({ ...t, descuento: null })); onCerrar() }}>Quitar descuento</button>}
        <button type="submit" className="rv-btn rv-btn--primario" disabled={!n || mal}>Aplicar</button>
      </>}>
      <div className="pos-pila">
        <Segmentado label="Tipo de descuento" valor={tipo} onChange={t => { setTipo(t); setTexto('') }} lleno opciones={[{ id: 'porciento', label: 'Porcentaje' }, { id: 'monto', label: 'Pesos' }]} />
        <div className="rv-campo pos-plata">
          <label htmlFor="pos-desc">{tipo === 'porciento' ? 'Cuánto por ciento' : 'Cuántos pesos'}</label>
          <input ref={campo} id="pos-desc" className="rv-input" inputMode="decimal" autoComplete="off" value={texto} onChange={e => setTexto(e.target.value)} aria-invalid={mal || undefined} />
          {mal && <span className="rv-error" role="alert">{tipo === 'porciento' ? 'No puede pasar de 100.' : 'Es más que la venta.'}</span>}
        </div>
        <div className="pos-total"><span>Queda en</span><strong className="pos-n" style={{ fontSize: 26 }}>{pesos(queda.total)}</strong></div>
      </div>
    </Modal>
  )
}
