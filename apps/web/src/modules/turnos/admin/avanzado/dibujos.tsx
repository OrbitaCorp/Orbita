// Los dibujos del Avanzado: lo que le llega al cliente con cada función (la tarjeta de sellos, el mensaje de
// WhatsApp, la seña, los productos). Los mismos en la entrada, chicos, y adentro de cada función, grandes: así se
// ve de una qué hace cada una y cómo queda lo que se elige. Van con <span> porque en la entrada viven en un botón.
import type { CSSProperties, ReactNode } from 'react'
import { Gift, type LucideIcon } from 'lucide-react'
import type { RubroTurnos } from '@/modules/turnos/datos'
import type { ServicioBase } from '@/modules/turnos/datos/agenda'
import type { AvanzadoGuardado } from '@/modules/turnos/datos/avanzado'
import { deQueEs, letraChica, planNuevo, vecesTxt, type PlanMembresia } from '@/modules/turnos/datos/membresias'
import { ejemplosCatalogo, precioCatalogo, type ProductoCatalogo } from '@/modules/turnos/datos/catalogo'
import { QR } from '@/modules/turnos/_shared/components/QR'
import { ars, paquetesDe, redondear, servicioBase, tiempoTxt, type FuncionId } from './datosAvanzado'

export const CSS_DIBUJOS = `
  .tua-dib, .tua-dib span { box-sizing: border-box; }
  .tua-dib { display: block; width: 100%; font-size: 14px; line-height: 1.45; color: var(--color-body); text-align: left; }
  .tua-dib b { font-weight: 600; color: var(--color-text); }
  .tua-boton { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 14px; border-radius: 12px; background: var(--tuf-lleno); color: var(--color-on-primary); font-size: 14.5px; font-weight: 600; line-height: 1.3; text-align: center; }
  .tua-entre { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; }

  .tua-sellos { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--aire); width: 100%; max-width: calc(var(--col) * var(--lado) + (var(--col) - 1) * var(--aire) + 2px); margin: 0 auto; }
  .tua-sello { flex: none; display: grid; place-items: center; width: min(var(--lado), calc((100% - (var(--col) - 1) * var(--aire)) / var(--col) - 0.2px)); aspect-ratio: 1; border: 2px dashed var(--color-border-strong); border-radius: 50%; transition: background 200ms ease, border-color 200ms ease; }
  .tua-sello > svg { width: 42%; height: 42%; }
  .tua-sello[data-es='lleno'] { border: 0; background: var(--tuf-lleno); color: var(--color-on-primary); }
  .tua-sello[data-es='regalo'] { border: 2px solid var(--color-primary); color: var(--chip-primary-fg); }

  .tua-mensaje { display: block; border-radius: 18px 18px 18px 5px; background: color-mix(in srgb, var(--color-primary) 14%, var(--tuf-pieza)); color: var(--color-text); overflow: hidden; }
  .tua-mensaje > span { display: block; padding: 14px 16px; }
  .tua-mensaje > span + span { padding: 12px 16px; border-top: 1px solid color-mix(in srgb, var(--color-primary) 35%, transparent); font-weight: 600; text-align: center; color: var(--chip-primary-fg); }

  .tua-caja { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; border-radius: 16px; background: var(--tuf-pieza); }
  .tua-monto { font-size: 20px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--chip-primary-fg); }

  .tua-estante { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .tua-estante[data-grande='true'] { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .tua-producto { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; padding: 14px 8px; border-radius: 14px; background: var(--tuf-pieza); font-size: 13px; line-height: 1.35; text-align: center; overflow-wrap: anywhere; }
  .tua-producto > img, .tua-producto > svg { width: 64px; height: 64px; border-radius: 10px; object-fit: cover; }
  .tua-producto > b:last-of-type { margin-top: auto; font-size: 14px; font-variant-numeric: tabular-nums; }
  .tua-estante[data-grande='true'] .tua-producto { padding: 18px 12px; font-size: 14px; }
  .tua-estante[data-grande='true'] :is(img, svg) { width: 92px; height: 92px; }

  .tua-tramos { display: grid; gap: 5px; }
  .tua-tramos > i { height: 10px; border-radius: 5px; background: var(--tuf-lleno); }
  .tua-tramos > i[data-usado='true'] { background: var(--color-border-strong); }
  .tua-incluye { display: grid; gap: 4px; font-size: 14px; }
  .tua-caja[data-elegido='true'] { box-shadow: inset 0 0 0 2px var(--color-primary); }
  .tua-cartel { display: grid; justify-items: center; gap: 14px; max-width: 260px; margin: 0 auto; padding: 24px 22px; border-radius: 16px; background: #fff; color: #333; text-align: center; }
  .tua-dib .tua-cartel b { color: #111; font-size: 17px; line-height: 1.25; overflow-wrap: anywhere; }
  .tua-horas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .tua-hora { display: block; padding: 12px 14px; border: 1px solid transparent; border-radius: 13px; background: var(--tuf-pieza); }
  .tua-hora[data-menos='true'] { border-color: var(--color-primary); }
  .tua-hora > b { display: block; font-size: 16px; }
  .tua-hora[data-menos='true'] > span { font-weight: 600; color: var(--chip-primary-fg); }
  @media (prefers-reduced-motion: reduce) { .tua-sello { transition: none; } }
`

const Dib = ({ ancho, children }: { ancho?: number; children: ReactNode }) => <span className="tua-dib" style={ancho ? { maxWidth: ancho } : undefined}>{children}</span>

/** Lo que se toca en el sitio o en el mensaje. Acá es un dibujo: no lleva a ningún lado. */
export const BotonDibujado = ({ children }: { children: ReactNode }) => <span className="tua-boton">{children}</span>

// ─── La tarjeta de sellos ─────────────────────────────────────────────────────

/** Cuántos sellos lleva la persona del ejemplo: casi llena, para que se vea que falta poco. */
export const sellosDeEjemplo = (cada: number) => Math.min(cada - 2, Math.max(1, cada - 3))
const columnas = (n: number) => (n <= 5 ? n : n <= 12 ? Math.ceil(n / 2) : n <= 18 ? 6 : 8)

export function Sellos({ cada, Icon, grande }: { cada: number; Icon: LucideIcon; grande?: boolean }) {
  const llenos = sellosDeEjemplo(cada)
  const col = columnas(cada)
  const filas = Math.ceil(cada / col)
  const aire = grande ? (col <= 4 ? 28 : 16) : filas > 2 ? 9 : 14
  const lado = grande ? 100 : Math.min(60, Math.floor((206 - (filas - 1) * aire) / filas))
  return (
    <span className="tua-sellos" role="img" aria-label={`${llenos} sellos de ${cada - 1}`} style={{ '--col': col, '--lado': `${lado}px`, '--aire': `${aire}px` } as CSSProperties}>
      {Array.from({ length: cada }, (_, i) => {
        const es = i === cada - 1 ? 'regalo' : i < llenos ? 'lleno' : 'falta'
        return <span key={i} className="tua-sello" data-es={es}>{es === 'regalo' ? <Gift strokeWidth={1.8} aria-hidden /> : es === 'lleno' ? <Icon strokeWidth={1.8} aria-hidden /> : null}</span>
      })}
    </span>
  )
}

// ─── El mensaje, la seña y los productos ──────────────────────────────────────

export const Mensaje = ({ children, boton }: { children: ReactNode; boton: string }) => <span className="tua-mensaje"><span>{children}</span><span>{boton}</span></span>

/** En psicología no se nombra el servicio, igual que en lo que manda la API (SERVICIO_RESERVADO). */
export const textoVolver = (rubro: RubroTurnos, nombre: string, dias: number, servicio: string, negocio?: string) =>
  `Hola ${nombre}, ya hace ${tiempoTxt(dias)} de tu última visita (${rubro.key === 'psico' ? 'sesión' : servicio.toLowerCase()})${negocio ? ` a ${negocio}` : ''}. ¿Reservamos la próxima?`

export function Sena({ servicio, precio, pct }: { servicio: string; precio: number; pct: number }) {
  return (
    <span className="tua-caja">
      <span className="tua-entre"><b>{servicio}</b><span className="rv-num">{ars(precio)}</span></span>
      <span className="tua-entre"><b>Seña para reservar</b><span className="tua-monto">{ars(precio * pct / 100)}</span></span>
      <BotonDibujado>Reservar y pagar la seña</BotonDibujado>
    </span>
  )
}

// Sin foto, un dibujo parecido a lo que es: un pote, un frasco con gotero, una botella o una caja.
type Forma = [x: number, y: number, ancho: number, alto: number, radio: number][]
const POTE: Forma = [[14, 30, 44, 26, 5], [11, 20, 50, 13, 4], [24, 39, 24, 8, 2]]
const GOTERO: Forma = [[22, 26, 28, 36, 6], [30, 10, 12, 17, 3], [27, 38, 18, 12, 2]]
const BOTELLA: Forma = [[20, 20, 32, 44, 8], [29, 9, 14, 12, 3], [25, 34, 22, 16, 2]]
const CAJA: Forma = [[13, 22, 46, 38, 5], [13, 22, 46, 11, 5], [29, 41, 14, 10, 2]]
/** El cuerpo, la tapa y la etiqueta. */
const TINTAS = ['color-mix(in srgb, var(--color-text) 20%, var(--tuf-pieza))', 'color-mix(in srgb, var(--color-primary) 55%, var(--tuf-pieza))', 'var(--color-primary)']
const formaDe = (nombre: string): Forma => (/crema|pomada|exfoliante|m[áa]scara|sales|vela/i.test(nombre) ? POTE
  : /aceite|s[ée]rum|esmalte|labial|fijador/i.test(nombre) ? GOTERO : /shampoo|protector|bebida|jab[óo]n/i.test(nombre) ? BOTELLA : CAJA)

export function FotoProducto({ p }: { p: Pick<ProductoCatalogo, 'nombre' | 'foto'> }) {
  // eslint-disable-next-line @next/next/no-img-element -- foto subida por el negocio
  if (p.foto) return <img src={p.foto} alt="" />
  return <svg viewBox="0 0 72 72" aria-hidden>{formaDe(p.nombre).map(([x, y, width, height, rx], i) => <rect key={i} {...{ x, y, width, height, rx }} style={{ fill: TINTAS[i] }} />)}</svg>
}

export function Estante({ productos, grande }: { productos: ProductoCatalogo[]; grande?: boolean }) {
  return (
    <span className="tua-estante" data-grande={!!grande}>
      {productos.map(p => <span key={p.id} className="tua-producto"><FotoProducto p={p} /><span>{p.nombre || 'Sin nombre'}</span><b>{p.precio > 0 ? precioCatalogo(p.precio) : 'Sin precio'}</b></span>)}
    </span>
  )
}

export const Tramos = ({ total, usados }: { total: number; usados: number }) => (
  <span className="tua-tramos" aria-hidden style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>{Array.from({ length: total }, (_, i) => <i key={i} data-usado={i < usados} />)}</span>
)

// ─── La membresía y el cartel del mostrador ──────────────────────────────────

type ConNombre = { id: string; nombre: string }
/** Un plan como lo lee quien lo va a pedir: cuánto sale, qué incluye y la letra chica. */
export function PlanDibujado({ plan, servicios, recursos, elegido, corto }: { plan: PlanMembresia; servicios: ConNombre[]; recursos: ConNombre[]; elegido?: boolean; corto?: boolean }) {
  return (
    <span className="tua-caja" data-elegido={!!elegido}>
      <span className="tua-entre"><b style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{plan.nombre || 'Sin nombre'}</b><span className="tua-monto">{ars(plan.precio)}</span></span>
      <span className="tua-incluye">
        {plan.incluye.map(r => <span key={r.id} className="tua-entre"><span>{deQueEs(r.servicios, servicios)}</span><b className="rv-num">{vecesTxt(r.cantidad)}</b></span>)}
        {!corto && letraChica(plan, recursos).map(t => <span key={t}>{t}</span>)}
      </span>
    </span>
  )
}

/** El cartel con el QR. Siempre en blanco y negro, como sale de la impresora. */
export const Cartel = ({ negocio, link, que, lado = 132 }: { negocio: string; link: string; que: string[]; lado?: number }) => (
  <span className="tua-cartel"><b>{negocio}</b><QR texto={link} size={lado} titulo={`QR de ${link.replace('https://', '')}`} /><span>{que.join(' · ')}</span></span>
)

// ─── El de cada función, para la entrada ──────────────────────────────────────

export interface DatosDibujo { rubro: RubroTurnos; negocio: string; config: AvanzadoGuardado; productos: ProductoCatalogo[]; servicios: ServicioBase[]; /** A dónde lleva el QR del mostrador. */ link: string }

/** Uno del negocio, con precio; si no hay, el típico del rubro. */
export const servicioDe = (rubro: RubroTurnos, servicios: ServicioBase[]) => servicios.find(s => s.precio > 0) ?? servicioBase(rubro)

/** El servicio con tiempo para volver que sale en el ejemplo, o el típico del rubro. */
export function ejemploVolver({ rubro, config, servicios }: Pick<DatosDibujo, 'rubro' | 'config' | 'servicios'>) {
  const s = servicios.find(x => config.mantenimiento.dias[x.id])
  return { servicio: s?.nombre ?? servicioDe(rubro, servicios).nombre, dias: s ? config.mantenimiento.dias[s.id] : 28 }
}

export function Dibujo({ id, ...d }: DatosDibujo & { id: FuncionId }) {
  const { rubro, config } = d
  const base = servicioDe(rubro, d.servicios)
  switch (id) {
    case 'fidelidad': {
      const { modo, cada, puntos } = config.fidelidad
      if (modo === 'sellos') return <Dib><Sellos cada={cada} Icon={rubro.Icon} /></Dib>
      const [premio] = puntos.premios
      return <Dib ancho={330}><span className="tua-caja">Tus puntos<b className="rv-num" style={{ fontSize: 38, lineHeight: 1 }}>{(puntos.porTurno * 3).toLocaleString('es-AR')}</b>{premio && <span className="tua-entre"><b>{premio.nombre}</b><span className="rv-num">{premio.puntos.toLocaleString('es-AR')} puntos</span></span>}</span></Dib>
    }
    case 'volver': {
      const e = ejemploVolver(d)
      return <Dib ancho={350}><Mensaje boton="Reservar mi turno">{textoVolver(rubro, 'Ana', e.dias, e.servicio, d.negocio)}</Mensaje></Dib>
    }
    case 'faltas': return <Dib ancho={330}><Sena servicio={base.nombre} precio={base.precio} pct={config.ausencias.senaPct} /></Dib>
    case 'catalogo': {
      const visibles = d.productos.filter(p => p.disponible)
      return <Dib ancho={440}><Estante productos={(visibles.length ? visibles : ejemplosCatalogo(rubro)).slice(0, 3)} /></Dib>
    }
    case 'paquetes': {
      const [p] = paquetesDe(rubro)
      return <Dib ancho={330}><span className="tua-caja"><span><b style={{ display: 'block', fontSize: 17 }}>Tu pack de {p.sesiones}</b>{p.servicio}</span><Tramos total={p.sesiones} usados={3} />Te quedan {p.sesiones - 3} sesiones</span></Dib>
    }
    case 'membresias': {
      const activos = config.membresias.planes.filter(p => p.activo).slice(0, 2)
      const planes = activos.length ? activos : [planNuevo(rubro, d.servicios, 'Mensual')]
      return <Dib ancho={350}><span style={{ display: 'grid', gap: 8 }}>{planes.map(p => <PlanDibujado key={p.id} corto plan={p} servicios={d.servicios} recursos={[]} />)}</span></Dib>
    }
    case 'mostrador': return <Dib><Cartel negocio={d.negocio} link={d.link} que={['Escaneame con la cámara']} /></Dib>
    case 'precios-horario': return (
      <Dib ancho={350}><span className="tua-horas">{([['10:00', true], ['15:00', true], ['18:00', false], ['19:30', false]] as const).map(([h, menos]) => <span key={h} className="tua-hora" data-menos={menos}><b className="rv-num">{h}</b><span className="rv-num">{ars(menos ? redondear(base.precio * 0.85) : base.precio)}</span></span>)}</span></Dib>
    )
  }
}
