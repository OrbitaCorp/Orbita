import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Minus, Plus, Search, Trash2 } from 'lucide-react'
import { Modal, Segmentado } from '@/design-system/reservas/piezas'
import { posApi } from '../datos/api'
import { leerEtiqueta, medirEtiqueta, pareceEtiqueta } from '../datos/balanza'
import { UNIDADES, enTexto, stockEnTexto, type Medida } from '../datos/medida'
import { estadoDeCupon } from '../datos/cupones'
import { nuevoId } from '../datos/motor'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { agrupar, nombreCompleto, type Ficha } from '../datos/producto'
import { diaDeHoy } from '../datos/promos'
import { VACIO, agregar, agregarLibre, agregarMedida, agregarSerie, buscar, buscarCodigo, cambiarCantidad, cambiarLista, indexar, leerEntrada, pareceCodigo, ponerEnvase, quitar, totalRenglon, type Renglon } from '../datos/ticket'
import type { ClaseDocumento, Documento, OpVenta, Producto } from '../datos/tipos'
import { Miniatura, VerComo, useForma } from './Cabeza'
import { BotonCamara, LeerConCamara, useTactil } from './Camara'
import { AbrirCaja } from './Caja'
import { ElegirCliente } from './Clientes'
import { Cobrar, VentaHecha } from './Cobrar'
import { GuardarDocumento, VerDocumento } from './Documentos'
import { Cambio, ElegirTalle, PedirSerie } from './Extras'
import { UsarCupon } from './Cupones'
import { Importe } from './Importe'
import { Medir } from './Medir'
import { FormProducto, leFalta } from './Productos'
import { usePos } from './usePos'

const A_LA_VISTA = 80
const FORMAS = ['fotos', 'botones', 'lista'] as const
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
/** Con mouse o teclado físico, el cursor vuelve solo al buscador. En una pantalla táctil abriría el teclado encima de todo. */
const conTeclado = () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches

type Ventana =
  | { es: 'cobrar' } | { es: 'cliente' } | { es: 'libre'; nombre: string } | { es: 'descuento' } | { es: 'cupon' } | { es: 'espera' } | { es: 'abrir'; luego: Ventana | null }
  | { es: 'hecha'; venta: OpVenta; aFavor: number } | { es: 'desconocido'; codigo: string; cantidad: number } | { es: 'producto'; codigo: string; cantidad: number }
  | { es: 'medir'; producto: Producto; clave: string; medida: Medida | null; sugerida: number }
  | { es: 'talle'; ficha: Ficha; cantidad: number } | { es: 'serie'; producto: Producto; clave: string; serie: string | null } | { es: 'cambio' } | { es: 'documento'; clase: ClaseDocumento } | { es: 'guardado'; documento: Documento }

export default function Vender() {
  const { base, puede, gestiona, tiene, vista, mostrador, setMostrador, setTicket, avisar, cuentaDe, ofertasDe } = usePos()
  const carga = puede('productos')
  const { ticket, espera } = mostrador
  const [texto, setTexto] = useState('')
  const [categoria, setCategoria] = useState<string | null>(null)
  const [cursor, setCursor] = useState(0)
  const [ventana, setVentana] = useState<Ventana | null>(null)
  const [ver, setVer] = useState(false)
  /** La cámara, si está abierta, con el último código que leyó. Mientras hay otra ventana se apaga, y después vuelve sola. */
  const [camara, setCamara] = useState<{ leido: string | null } | null>(null)
  const tactil = useTactil()
  const [ultimo, setUltimo] = useState<{ clave: string; vez: number } | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const listaRenglones = useRef<HTMLUListElement>(null)
  // La que eligió esta persona; si no, la del negocio; si no, con fotos cuando las hay.
  const porDefecto = !base.config.vista && base.productos.some(p => p.foto) ? 'fotos' : vista
  const forma = useForma(FORMAS, porDefecto)

  const indice = useMemo(() => indexar(base.productos, new Map(base.categorias.map(c => [c.id, c.nombre]))), [base.productos, base.categorias])
  const ordenados = useMemo(() => {
    const puesto = new Map(base.masVendidos.map((id, i) => [id, i]))
    return [...base.productos].sort((a, b) => (puesto.get(a.id) ?? 1e9) - (puesto.get(b.id) ?? 1e9) || a.nombre.localeCompare(b.nombre, 'es'))
  }, [base.productos, base.masVendidos])
  const entrada = leerEntrada(texto)
  const buscando = entrada.texto !== ''
  const hallados = buscando ? buscar(indice, entrada.texto, A_LA_VISTA + 1) : ordenados.filter(p => !categoria || p.categoriaId === categoria)
  // Con talles y colores, cada producto se ve una sola vez.
  const fichas: Ficha[] = tiene('variantes') ? agrupar(hallados, base.productos) : hallados.map(p => ({ producto: p, variantes: [p] }))
  const visibles = fichas.slice(0, A_LA_VISTA)
  const conProductos = new Set(base.productos.map(p => p.categoriaId))
  const { aCobrar, aFavor, sena, cambio, envases, subtotal, promos, porRenglon, descuento, cupon, cuponNo, unidades } = cuentaDe(ticket)
  const hayCupones = !ticket.documento && (!!ticket.cupon || (base.cupones ?? []).some(c => estadoDeCupon(c, diaDeHoy().fecha) === 'activo'))
  const devueltos = ticket.devueltos ?? []
  /** Cuánto de cada producto ya está en la venta, para verlo en la lista. */
  const lleva = new Map<string, number>()
  for (const r of ticket.renglones) if (r.varianteId) lleva.set(r.varianteId, (lleva.get(r.varianteId) ?? 0) + (r.medida ? 1 : r.cantidad))
  const vacio = !ticket.renglones.length && !devueltos.length
  const recien = ultimo && ticket.renglones.find(r => r.clave === ultimo.clave)
  const cliente = base.clientes.find(c => c.id === ticket.clienteId) ?? null

  const volver = () => { if (conTeclado()) campo.current?.focus() }
  const cerrar = () => { setVentana(null); setTimeout(volver, 0) }
  const marcar = (clave: string) => {
    setUltimo(u => ({ clave, vez: (u?.vez ?? 0) + 1 }))
    setTimeout(() => listaRenglones.current?.querySelector('[data-nuevo="true"]')?.scrollIntoView({ block: 'nearest' }), 0)
  }
  const limpiar = () => { setTexto(''); setCursor(0) }
  const ponerMedida = (p: Producto, clave: string, medida: Medida, importe: number) => {
    setTicket(t => agregarMedida(t, clave, p, medida, importe))
    marcar(clave)
    limpiar()
  }
  /** El producto como se cobra en esta venta: con el precio de la lista elegida y con el envase, si se cobra. */
  const comoSale = (p: Producto): Producto => ({ ...p, precio: ticket.mayor && p.mayor ? p.mayor : p.precio, envase: tiene('envases') ? p.envase : null })
  const sumar = (crudo: Producto, cantidad: number) => {
    const p = comoSale(crudo)
    // Por kilo o por metro hay que decir cuánto. "2*asado" ya lo dice: son dos kilos.
    if (p.unidad) { setVentana({ es: 'medir', producto: p, clave: nuevoId(), medida: null, sugerida: cantidad > 1 ? cantidad : 0 }); limpiar(); return }
    if (p.pideSerie && tiene('serie')) { setVentana({ es: 'serie', producto: p, clave: nuevoId(), serie: null }); limpiar(); return }
    setTicket(t => agregar(t, p, cantidad))
    marcar(`${p.id}:${p.precio}`)
    limpiar()
  }
  /** Tocó un producto: si tiene varios talles y no quedó uno solo en la búsqueda, hay que elegir. */
  const tocar = (f: Ficha, cantidad: number) => {
    if (f.variantes.length > 1 && (!buscando || hallados.filter(p => p.productoId === f.producto.productoId).length > 1)) { setVentana({ es: 'talle', ficha: f, cantidad }); limpiar(); return }
    sumar(f.producto, cantidad)
  }
  /** Si lo leído es una etiqueta de la balanza, la resuelve (o dice qué le falta) y devuelve true. */
  const deBalanza = (codigo: string, cantidad: number): boolean => {
    if (!tiene('balanza') || !pareceEtiqueta(codigo)) return false
    const e = leerEtiqueta(codigo, base.config.balanza ?? [])
    const falla = (titulo: string, detalle: string) => { avisar(titulo, detalle, 'error'); limpiar(); return true }
    if (!e) return falla('Falta enseñarle esa etiqueta', gestiona ? 'Se hace una sola vez, en Configuración, en «Balanza e impresora».' : 'Lo hace quien administra, en Configuración.')
    if (cantidad > 1) return falla('Las etiquetas se leen de a una', 'Leé la de cada paquete.')
    const hallado = buscarCodigo(indice, e.numero)
    const p = hallado && comoSale(hallado)
    if (!p) return falla(`El producto ${e.numero} de la balanza no está cargado`, carga ? 'Cargalo en Productos con ese número como código.' : 'Avisale a quien administra. Mientras, cobralo con «Otro importe».')
    if (!p.unidad) return falla(`${p.nombre} está cargado por unidad`, carga ? 'Pasalo a por kilo en Productos.' : 'Avisale a quien administra. Mientras, cobralo con «Otro importe».')
    const m = medirEtiqueta(e, p)
    if (!m) return falla('La etiqueta no trae un peso válido', 'Volvé a pesarlo, o buscalo por el nombre.')
    ponerMedida(p, nuevoId(), m.medida, m.importe)
    return true
  }
  /** Un código leído, del modo que sea. false: no parece un código. */
  const porCodigo = (codigo: string, cantidad: number): boolean => {
    const exacto = buscarCodigo(indice, codigo)
    if (exacto) { sumar(exacto, cantidad); return true }
    if (deBalanza(codigo, cantidad)) return true
    if (!pareceCodigo(codigo)) return false
    setVentana({ es: 'desconocido', codigo: codigo.replace(/\s+/g, ''), cantidad })
    setTexto('')
    return true
  }
  const conLaCamara = (codigo: string) => {
    setCamara({ leido: codigo })
    if (!porCodigo(codigo, 1)) setVentana({ es: 'desconocido', codigo, cantidad: 1 })
  }
  // Lo que se escribe o llega del lector (que es un teclado que termina con Enter).
  const alEnter = () => {
    if (!entrada.texto) return
    if (porCodigo(entrada.texto, entrada.cantidad)) return
    const elegido = visibles[cursor]
    if (elegido) tocar(elegido, entrada.cantidad)
    else if (carga) document.querySelector<HTMLInputElement>('.pos-al-paso .rv-con-prefijo input')?.focus()
    else avisar('No encontramos ese producto', 'Podés cobrarlo con «Otro importe».', 'error')
  }
  /** Lo que mueve plata necesita la caja abierta: si no lo está, primero se abre. */
  const conCaja = (v: Ventana) => setVentana(base.caja ? v : { es: 'abrir', luego: v })
  const irACobrar = () => {
    if (vacio) { volver(); return }
    conCaja({ es: 'cobrar' })
  }
  const dejarEnEspera = () => {
    if (vacio) return
    setMostrador(m => ({ ticket: VACIO, espera: [...m.espera, { id: nuevoId(), nombre: ticket.documento?.nombre ?? cliente?.nombre ?? '', desde: new Date().toISOString(), ticket: m.ticket }] }))
    setVer(false)
    avisar('Venta en espera', 'La retomás desde «En espera», arriba de la venta.')
    volver()
  }
  const retomar = (id: string) => {
    setMostrador(m => {
      const e = m.espera.find(x => x.id === id)
      if (!e) return m
      const resto = m.espera.filter(x => x.id !== id)
      // Si había una a medio armar, pasa ella a la espera: no se pierde ninguna.
      return { ticket: e.ticket, espera: m.ticket.renglones.length || m.ticket.devueltos?.length ? [...resto, { id: nuevoId(), nombre: '', desde: new Date().toISOString(), ticket: m.ticket }] : resto }
    })
    cerrar()
  }

  const tecla = useEffectEvent((e: KeyboardEvent) => {
    if (ventana || document.querySelector('[role="dialog"]')) return
    if (e.key === 'F2') { e.preventDefault(); campo.current?.focus(); campo.current?.select(); return }
    if (e.key === 'F4') { e.preventDefault(); irACobrar(); return }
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
            <div className={tactil ? 'pos-con-camara' : undefined}>
              <Search size={19} aria-hidden />
              <input ref={campo} className="rv-input" value={texto} aria-label="Leer un código o buscar un producto" placeholder="Buscá por nombre o pasá el lector" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={80}
                onChange={e => { setTexto(e.target.value); setCursor(0) }}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); alEnter() }
                  else if (e.key === 'Escape') setTexto('')
                  else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, visibles.length - 1)) }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)) }
                }} />
              {tactil && <BotonCamara onClick={() => setCamara({ leido: null })} />}
            </div>
            <VerComo opciones={FORMAS} porDefecto={porDefecto} />
          </div>
          <div className="pos-cats" role="group" aria-label="Categorías">
            {base.categorias.some(c => conProductos.has(c.id)) && <>
              <button type="button" aria-pressed={!categoria && !buscando} onClick={() => { setCategoria(null); setTexto('') }}>Más vendidos</button>
              {base.categorias.filter(c => conProductos.has(c.id)).map(c => <button key={c.id} type="button" aria-pressed={categoria === c.id && !buscando} onClick={() => { setCategoria(c.id); setTexto('') }}>{c.nombre}</button>)}
            </>}
          </div>
          <ul className="pos-lista" data-vista={forma} aria-label={buscando ? 'Resultados' : 'Productos'}>
            {visibles.map((f, i) => {
              const p = f.producto
              const varios = f.variantes.length > 1
              const cuentan = f.variantes.filter(v => v.stock !== null)
              const enVenta = f.variantes.reduce((t, v) => t + (lleva.get(v.id) ?? 0), 0)
              const stock = cuentan.length ? cuentan.reduce((t, v) => t + v.stock!, 0) : null
              return (
                <li key={p.id}>
                  <button type="button" className="pos-prod" data-lleva={enVenta > 0 || undefined} data-cursor={buscando && i === cursor} onClick={() => { tocar(f, entrada.cantidad); if (!p.unidad && !varios && !p.pideSerie) volver() }}>
                    {forma === 'fotos' && <Miniatura foto={p.foto} nombre={p.nombre} />}
                    <b>{p.nombre}</b>{enVenta > 0 && <span className="pos-lleva pos-n"><span className="rv-sr">Ya van </span>{enVenta}</span>}<strong className="pos-n">{pesos(comoSale(p).precio)}{p.unidad && <i>/{UNIDADES[p.unidad].corto}</i>}</strong>
                    <small>{!ticket.mayor && ofertasDe(p.id).map(x => <em key={x}>{x}</em>)}{[varios ? `${f.variantes.length} opciones` : p.detalle, stock === null || (forma !== 'lista' && !f.variantes.some(leFalta)) ? null : stock > 0 ? `Quedan ${stockEnTexto(stock, p.unidad)}` : 'Sin stock'].filter(Boolean).join(' · ') || ' '}</small>
                  </button>
                </li>
              )
            })}
            {fichas.length > A_LA_VISTA && <li className="pos-pie-lista">Hay más. Escribí parte del nombre para encontrarlos.</li>}
            {!visibles.length && (
              <li className="pos-no-esta">
                <b>{buscando ? `No está «${entrada.texto}»` : 'Todavía no hay productos'}</b>
                <span>{!carga ? (buscando ? 'Cobralo con «Otro importe» y avisale a quien administra para que lo cargue.' : 'Los carga quien administra el negocio.') : buscando ? 'Cargalo ahora con el precio y seguí vendiendo. El resto lo completás después.' : 'Pasá el lector por uno, o escribí su nombre, y lo cargás acá mismo.'}</span>
                {carga && buscando && <CargarYSumar key={entrada.texto} nombre={entrada.texto} onListo={p => { sumar(p, entrada.cantidad); volver() }} />}
              </li>
            )}
          </ul>
          {!vacio && <button type="button" className="pos-ver" onClick={() => setVer(true)}><span>Ver la venta ({unidades})</span><span className="pos-n">{pesos(aCobrar)}</span></button>}
        </section>

        <section className="pos-ticket" aria-label="Venta">
          <header>
            <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono pos-volver" aria-label="Volver a los productos" onClick={() => setVer(false)}><ArrowLeft size={18} /></button>
            <button type="button" className="pos-cliente" onClick={() => setVentana({ es: 'cliente' })}><span>{cliente?.nombre ?? 'Consumidor final'}</span><ChevronRight size={16} aria-hidden /></button>
            {espera.length > 0 && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setVentana({ es: 'espera' })}>En espera ({espera.length})</button>}
          </header>
          {!vacio ? (
            <ul ref={listaRenglones} className="pos-renglones">
              {ticket.renglones.map((r, i) => <FilaRenglon key={`${r.clave}:${ultimo?.clave === r.clave ? ultimo.vez : 0}`} r={r} promo={porRenglon[i]} ofertas={r.varianteId && !r.medida && !ticket.mayor && !ticket.documento ? ofertasDe(r.varianteId) : []} nuevo={ultimo?.clave === r.clave}
                onMedir={() => { const p = base.productos.find(x => x.id === r.varianteId); if (p && r.medida) setVentana({ es: 'medir', producto: { ...p, precio: r.medida.precio, unidad: r.medida.unidad }, clave: r.clave, medida: r.medida, sugerida: 0 }) }}
                onSerie={() => { const p = base.productos.find(x => x.id === r.varianteId); if (p) setVentana({ es: 'serie', producto: p, clave: r.clave, serie: r.serie ?? null }) }}
                envase={(tiene('envases') && base.productos.find(p => p.id === r.varianteId)?.envase) || null} onEnvase={e => setTicket(t => ponerEnvase(t, r.clave, e))}
                onCantidad={n => setTicket(t => cambiarCantidad(t, r.clave, n))} onQuitar={() => { setTicket(t => quitar(t, r.clave)); volver() }} />)}
              {devueltos.map(d => (
                <li key={d.clave}>
                  <div><b>{d.nombre}</b><small><em>Devuelve</em>{d.detalle}</small></div>
                  <span className="pos-importe pos-n">{pesos(-totalRenglon(d))}</span>
                  <div className="pos-cant"><button type="button" aria-label={`Quitar ${nombreCompleto(d)}`} onClick={() => setTicket(t => ({ ...t, devueltos: devueltos.filter(x => x.clave !== d.clave) }))}><Trash2 size={16} /></button></div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pos-sin-nada">
              {base.caja ? <span>Tocá un producto o pasá el lector para empezar.</span>
                : <><b>La caja está cerrada</b><span>Abrila para empezar a cobrar.</span><button type="button" className="rv-btn rv-btn--primario" style={{ justifySelf: 'center', marginTop: 8 }} onClick={() => setVentana({ es: 'abrir', luego: null })}>Abrir la caja</button></>}
            </div>
          )}
          <footer>
            {ticket.documento && <p className="pos-aviso">{ticket.documento.clase === 'ENCARGO' ? 'Encargo' : 'Presupuesto'} de <b>{ticket.documento.nombre}</b>, con los precios que se le dijeron.</p>}
            {cuponNo && <p className="pos-aviso" role="status">{cuponNo} <button type="button" className="rv-link" onClick={() => setTicket(t => ({ ...t, cupon: null }))}>Quitar cupón</button></p>}
            {(descuento > 0 || cupon || promos.length > 0 || envases > 0 || sena > 0 || cambio > 0) && <div className="pos-lineas">
              <div className="pos-linea"><span>Subtotal</span><span className="pos-n">{pesos(subtotal)}</span></div>
              {promos.map(p => <div key={`${p.id}${p.nombre}`} className="pos-linea"><span>{p.nombre}</span><span className="pos-n">{pesos(-p.monto)}</span></div>)}
              {descuento > 0 && <div className="pos-linea"><span>Descuento</span><span className="pos-n">{pesos(-descuento)}</span></div>}
              {cupon && <div className="pos-linea"><span>Cupón {cupon.codigo}</span><span className="pos-n">{pesos(-cupon.monto)}</span></div>}
              {envases > 0 && <div className="pos-linea"><span>Envases</span><span className="pos-n">{pesos(envases)}</span></div>}
              {cambio > 0 && <div className="pos-linea"><span>Con lo que devuelve</span><span className="pos-n">{pesos(-cambio)}</span></div>}
              {sena > 0 && <div className="pos-linea"><span>Seña</span><span className="pos-n">{pesos(-sena)}</span></div>}
            </div>}
            <div className="pos-total"><span>{aFavor > 0 ? 'A devolverle' : 'Total'}{unidades > 0 && <small> · {unidades} {unidades === 1 ? 'producto' : 'productos'}</small>}</span><strong className="pos-n">{pesos(aFavor > 0 ? aFavor : aCobrar)}</strong></div>
            <button type="button" className="rv-btn rv-btn--primario rv-btn--ancho pos-cobrar" disabled={vacio} onClick={irACobrar}>Cobrar <kbd>F4</kbd></button>
            <div className="pos-enlaces">
              {puede('descuentos') && <button type="button" className="pos-enlace" disabled={!ticket.renglones.length} onClick={() => setVentana({ es: 'descuento' })}>Descuento</button>}
              <button type="button" className="pos-enlace" disabled={vacio} onClick={dejarEnEspera}>En espera</button>
              <button type="button" className="pos-enlace" onClick={() => setVentana({ es: 'libre', nombre: '' })}>Otro importe</button>
              {!ticket.documento && <>
                {tiene('mayor') && <button type="button" className="pos-enlace" aria-pressed={!!ticket.mayor} onClick={() => { setTicket(t => cambiarLista(t, !t.mayor, base.productos)); volver() }}>Mayorista</button>}
                {tiene('cambios') && <button type="button" className="pos-enlace" onClick={() => setVentana({ es: 'cambio' })}>Cambio</button>}
                {hayCupones && <button type="button" className="pos-enlace" aria-pressed={!!ticket.cupon} disabled={!ticket.renglones.length} onClick={() => setVentana({ es: 'cupon' })}>Cupón</button>}
                {tiene('encargos') && <button type="button" className="pos-enlace" disabled={!ticket.renglones.length || devueltos.length > 0} onClick={() => conCaja({ es: 'documento', clase: 'ENCARGO' })}>Encargo</button>}
                {tiene('presup') && <button type="button" className="pos-enlace" disabled={!ticket.renglones.length || devueltos.length > 0} onClick={() => setVentana({ es: 'documento', clase: 'PRESUPUESTO' })}>Presupuesto</button>}
              </>}
              <button type="button" className="pos-enlace" disabled={vacio && !ticket.clienteId && !ticket.mayor && !ticket.cupon} onClick={() => { setTicket(() => VACIO); setVer(false); volver() }}>Vaciar</button>
            </div>
          </footer>
        </section>
      </div>

      {camara && !ventana && (
        <LeerConCamara yaLeido={camara.leido} bajada="Apuntá al código, a un palmo de distancia. Para sumar otro igual, alejalo y mostralo de nuevo." onCodigo={conLaCamara} onCerrar={() => setCamara(null)}
          pie={vacio ? undefined : <button type="button" className="rv-btn rv-btn--primario" onClick={() => { setCamara(null); setVer(true) }}>Ver la venta</button>}>
          {!vacio && <div className="pos-camara-van" role="status">
            {recien && <div className="pos-linea"><b>{recien.nombre}{recien.medida ? `, ${enTexto(recien.medida)}` : recien.cantidad > 1 ? ` x ${recien.cantidad}` : ''}</b><span className="pos-n">{pesos(totalRenglon(recien))}</span></div>}
            <div className="pos-linea"><span>Total · {unidades} {unidades === 1 ? 'producto' : 'productos'}</span><strong className="pos-n">{pesos(aCobrar)}</strong></div>
          </div>}
        </LeerConCamara>
      )}
      {ventana?.es === 'cobrar' && <Cobrar onCerrar={cerrar} onListo={(venta, favor) => { setVer(false); setVentana({ es: 'hecha', venta, aFavor: favor }) }} />}
      {ventana?.es === 'hecha' && <VentaHecha venta={ventana.venta} aFavor={ventana.aFavor} onCerrar={cerrar} />}
      {ventana?.es === 'abrir' && <AbrirCaja onCerrar={cerrar} onAbierta={() => (ventana.luego ? setVentana(ventana.luego) : cerrar())} />}
      {ventana?.es === 'cliente' && <ElegirCliente onCerrar={cerrar} onElegir={id => { setTicket(t => ({ ...t, clienteId: id })); cerrar() }} />}
      {ventana?.es === 'libre' && <ImporteLibre nombre={ventana.nombre} onCerrar={cerrar} onListo={(nombre, precio, cantidad) => { const clave = nuevoId(); setTicket(t => agregarLibre(t, clave, nombre, precio, cantidad)); marcar(clave); cerrar() }} />}
      {ventana?.es === 'medir' && <Medir producto={ventana.producto} medida={ventana.medida} sugerida={ventana.sugerida} onCerrar={cerrar} onListo={(m, importe) => { ponerMedida(ventana.producto, ventana.clave, m, importe); cerrar() }} />}
      {ventana?.es === 'talle' && <ElegirTalle ficha={ventana.ficha} onCerrar={cerrar} onElegir={p => { cerrar(); sumar(p, ventana.cantidad) }} />}
      {ventana?.es === 'serie' && <PedirSerie producto={ventana.producto} serie={ventana.serie} onCerrar={cerrar} onListo={serie => { setTicket(t => agregarSerie(t, ventana.clave, ventana.producto, serie)); marcar(ventana.clave); cerrar() }} />}
      {ventana?.es === 'cupon' && <UsarCupon onCerrar={cerrar} />}
      {ventana?.es === 'cambio' && <Cambio devueltos={devueltos} onCerrar={cerrar} onCambio={d => setTicket(t => ({ ...t, devueltos: d }))} />}
      {ventana?.es === 'documento' && <GuardarDocumento clase={ventana.clase} onCerrar={cerrar} onListo={d => { setVer(false); setVentana({ es: 'guardado', documento: d }) }} />}
      {ventana?.es === 'guardado' && <VerDocumento documento={ventana.documento} titulo={ventana.documento.clase === 'ENCARGO' ? 'Encargo guardado' : 'Presupuesto guardado'} onCerrar={cerrar} />}
      {ventana?.es === 'descuento' && <Descuento onCerrar={cerrar} />}
      {ventana?.es === 'espera' && (
        <Modal titulo="Ventas en espera" onCerrar={cerrar}>
          <div className="rv-lista">
            {espera.map(e => {
              const t = cuentaDe(e.ticket)
              return <button key={e.id} type="button" className="pos-fila" onClick={() => retomar(e.id)}><b>{e.nombre || e.ticket.renglones.map(r => r.nombre).join(', ')}</b><small>{hora(e.desde)} · {t.unidades} {t.unidades === 1 ? 'producto' : 'productos'}</small><span className="pos-der pos-n">{pesos(t.aCobrar)}</span></button>
            })}
          </div>
        </Modal>
      )}
      {ventana?.es === 'desconocido' && (
        <Modal titulo="Ese código no está cargado" bajada={<span className="pos-n">{ventana.codigo}</span>} onCerrar={cerrar} ancho={460}>
          <div className="pos-pila">
            <p className="rv-bajada" style={{ margin: 0 }}>{carga ? 'Cargalo ahora con el precio y seguí vendiendo. El resto lo completás después.' : 'Cobralo con «Otro importe» y avisale a quien administra para que lo cargue.'}</p>
            {carga && <CargarYSumar codigo={ventana.codigo} onListo={p => { cerrar(); sumar(p, ventana.cantidad) }} />}
            <div className="pos-enlaces">
              {carga && <button type="button" className="pos-enlace" onClick={() => setVentana({ es: 'producto', codigo: ventana.codigo, cantidad: ventana.cantidad })}>Cargarlo con todos los datos</button>}
              <button type="button" className="pos-enlace" onClick={() => setVentana({ es: 'libre', nombre: '' })}>Otro importe</button>
            </div>
          </div>
        </Modal>
      )}
      {ventana?.es === 'producto' && <FormProducto codigo={ventana.codigo} onCerrar={cerrar} onGuardado={p => { if (!p.unidad) cerrar(); sumar(p, ventana.cantidad) }} />}
    </div>
  )
}

function FilaRenglon({ r, promo, ofertas, nuevo, envase, onMedir, onSerie, onEnvase, onCantidad, onQuitar }: {
  r: Renglon; promo: number; ofertas: string[]; nuevo: boolean
  /** Lo que vale su envase, si lleva. */
  envase: number | null
  onMedir: () => void; onSerie: () => void; onEnvase: (e: number | null) => void; onCantidad: (n: number) => void; onQuitar: () => void
}) {
  const [texto, setTexto] = useState<string | null>(null)
  const aceptar = () => { const n = Number(texto); if (texto !== null && texto !== '' && Number.isInteger(n) && n > 0) onCantidad(n); setTexto(null) }
  return (
    <li data-nuevo={nuevo}>
      <div><b>{r.nombre}</b><small>{ofertas.map(x => <em key={x}>{x}</em>)}{[r.detalle, r.medida ? `${pesos(r.medida.precio)} el ${UNIDADES[r.medida.unidad].nombre}` : `${pesos(r.precio)} c/u`].filter(Boolean).join(' · ')}</small></div>
      <span className="pos-importe pos-n">{pesos(totalRenglon(r))}{promo > 0 && <small>{pesos(-promo)}</small>}</span>
      {r.medida ? <div className="pos-cant">
        <button type="button" aria-label={`Quitar ${r.nombre}`} onClick={onQuitar}><Trash2 size={16} /></button>
        <button type="button" className="pos-medida pos-n" aria-label={`Cambiar ${enTexto(r.medida)} de ${r.nombre}`} onClick={onMedir}>{enTexto(r.medida)}</button>
      </div> : r.serie !== undefined ? <div className="pos-cant">
        <button type="button" aria-label={`Quitar ${r.nombre}`} onClick={onQuitar}><Trash2 size={16} /></button>
        <button type="button" className="pos-medida" aria-label={`Cambiar el número de serie de ${r.nombre}`} onClick={onSerie}>{r.serie ?? 'Poner serie'}</button>
      </div> : <div className="pos-cant">
        <button type="button" aria-label={r.cantidad > 1 ? `Uno menos de ${r.nombre}` : `Quitar ${r.nombre}`} onClick={() => (r.cantidad > 1 ? onCantidad(r.cantidad - 1) : onQuitar())}>{r.cantidad > 1 ? <Minus size={17} /> : <Trash2 size={16} />}</button>
        <input inputMode="numeric" aria-label={`Cantidad de ${r.nombre}`} value={texto ?? String(r.cantidad)} maxLength={4} onFocus={e => e.target.select()}
          onChange={e => setTexto(e.target.value.replace(/\D/g, ''))} onBlur={aceptar} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        <button type="button" aria-label={`Uno más de ${r.nombre}`} onClick={() => onCantidad(r.cantidad + 1)}><Plus size={17} /></button>
      </div>}
      {envase !== null && <button type="button" className="pos-envase" aria-pressed={!r.envase} onClick={() => onEnvase(r.envase ? null : envase)}>{r.envase ? `+ envase ${pesos(envase)}` : 'Trajo el envase'}</button>}
    </li>
  )
}

/** Cargar en el momento lo que no estaba, con lo justo para venderlo. */
function CargarYSumar({ nombre: inicial = '', codigo, onListo }: { nombre?: string; codigo?: string; onListo: (p: Producto) => void }) {
  const { motor } = usePos()
  const [nombre, setNombre] = useState(inicial)
  const [precio, setPrecio] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (guardando) return
    const p = leerImporte(precio)
    if (!nombre.trim() || !p) { setError(nombre.trim() ? 'Poné el precio.' : 'Poné el nombre.'); return }
    setGuardando(true)
    try {
      const { id } = await posApi.crearProducto({ nombre: nombre.trim(), precio: p, costo: null, codigo: codigo ?? null, categoria: null, stockMin: 0, stock: null })
      await motor.refrescar()
      const quedo = motor.leer().base?.productos.find(x => x.id === id)
      if (quedo) onListo(quedo); else { setError('Quedó cargado. Buscalo de nuevo para sumarlo.'); setGuardando(false) }
    } catch (e) { setError((e as Error).message); setGuardando(false) }
  }
  return (
    <form className="pos-al-paso" onSubmit={e => { e.preventDefault(); e.stopPropagation(); void guardar() }}>
      <div className="rv-campo"><label htmlFor="pos-paso-nombre">Nombre</label><input id="pos-paso-nombre" className="rv-input" value={nombre} onChange={e => { setNombre(e.target.value); setError('') }} maxLength={120} autoComplete="off" /></div>
      <Importe grande={false} label="Precio" value={precio} onChange={v => { setPrecio(v); setError('') }} />
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Cargando…' : 'Cargar y sumar'}</button>
      {error && <p className="rv-error" role="alert">{error}</p>}
    </form>
  )
}

function ImporteLibre({ nombre: inicial, onCerrar, onListo }: { nombre: string; onCerrar: () => void; onListo: (nombre: string, precio: number, cantidad: number) => void }) {
  const [precio, setPrecio] = useState('')
  const [nombre, setNombre] = useState(inicial)
  const [error, setError] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const enviar = () => { const p = leerImporte(precio); if (!p) { setError('Poné cuánto cobrás.'); return } onListo(nombre, p, 1) }
  return (
    <Modal titulo="Otro importe" bajada="Para lo que no está cargado: pan suelto, un caramelo, un arreglo." onCerrar={onCerrar} onEnviar={enviar} foco={campo} ancho={420}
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
