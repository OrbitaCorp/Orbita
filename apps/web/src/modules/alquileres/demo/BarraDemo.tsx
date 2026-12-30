// DEMO INTERNA — tira fija arriba de cada pantalla de /alquileres-demo: avisa
// que es una vista previa local, deja cambiar de modo (canchas, salón,
// estadía; en el alta no) y saltar entre pantallas. No forma parte del producto.
//
// Mide 40 px de alto y es siempre oscura, así se lee como una herramienta
// aparte y no como parte del negocio que se está mirando.
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { RotateCcw, X } from 'lucide-react'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import { RUBROS_ALQUILERES, TIPOS, TIPOS_ORDEN, rubrosDe, type TipoAlquiler } from '../datos'
import { negocioDe, useDemoAlquiler } from '../datos/negocio'

export const PANTALLAS = [
  { href: '/alquileres-demo', label: 'Índice' },
  { href: '/alquileres-demo/onboarding', label: 'Alta' },
  { href: '/alquileres-demo/panel', label: 'Panel' },
  { href: '/alquileres-demo/negocio', label: 'Sitio' },
  { href: '/alquileres-demo/reserva', label: 'Reserva' },
  { href: '/alquileres-demo/mis-reservas', label: 'Mis reservas' },
]

export const TIPO_DEFAULT: TipoAlquiler = 'cancha'

/** El modo activo de la demo: viaja en ?tipo= para que cada link lo conserve. */
export function useTipoDemo(): [TipoAlquiler, (t: TipoAlquiler) => void] {
  const router = useRouter()
  const q = router.query.tipo
  const tipo: TipoAlquiler = typeof q === 'string' && (TIPOS_ORDEN as string[]).includes(q) ? (q as TipoAlquiler) : TIPO_DEFAULT
  const set = (t: TipoAlquiler) => router.replace({ pathname: router.pathname, query: { ...router.query, tipo: t } }, undefined, { shallow: true, scroll: false })
  return [tipo, set]
}

const CSS = `
  .ald-barra { --color-bg: #0B101D; --color-border: rgba(147,197,253,0.18); --color-text: #F1F5FD; --color-muted: #8794B2; --color-primary: #60A5FA;
    position: sticky; top: 0; z-index: 120; box-sizing: border-box; height: 40px; display: flex; align-items: center; gap: 10px; padding: 0 12px 0 14px; font-size: 12px; color: #B6C2DA; background: #05080F; border-bottom: 1px solid rgba(147,197,253,0.2); }
  .ald-marca { display: inline-flex; align-items: center; gap: 8px; height: 40px; flex-shrink: 0; color: #F1F5FD; text-decoration: none; }
  .ald-marca b { font-size: 13px; font-weight: 700; letter-spacing: -0.01em; }
  .ald-marca i { font-style: normal; color: #8794B2; font-weight: 500; }
  .ald-pildora { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 999px; flex-shrink: 0; font-family: "Geist Mono", ui-monospace, monospace; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; white-space: nowrap; color: #FCD34D; background: rgba(251,191,36,0.10); border: 1px solid rgba(251,191,36,0.26); }
  .ald-barra nav { display: flex; align-items: stretch; gap: 2px; height: 40px; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 0 6px; }
  .ald-barra nav::-webkit-scrollbar { display: none; }
  .ald-barra nav a { display: inline-flex; align-items: center; height: 40px; padding: 0 10px; flex-shrink: 0; color: #9AA8C7; font-weight: 500; text-decoration: none; white-space: nowrap; border-bottom: 2px solid transparent; }
  .ald-barra nav a[aria-current='page'] { color: #F1F5FD; font-weight: 600; border-bottom-color: #60A5FA; }
  .ald-barra nav a:focus-visible, .ald-marca:focus-visible { outline: 2px solid #60A5FA; outline-offset: -3px; }
  .ald-sel:focus-visible, .ald-alta:focus-visible { outline: 2px solid #60A5FA; outline-offset: 2px; }
  .ald-alta { display: inline-flex; align-items: center; gap: 6px; height: 24px; max-width: 200px; padding: 0 4px 0 10px; flex-shrink: 0; border-radius: 999px; border: 1px solid rgba(96,165,250,0.4); background: rgba(59,130,246,0.14); color: #DBEAFE; font: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer; }
  .ald-alta > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ald-sel { height: 28px; border-radius: 999px; border: 1px solid rgba(147,197,253,0.3); background: rgba(147,197,253,0.08); color: #F1F5FD; font: inherit; font-size: 12px; font-weight: 600; padding: 0 10px; flex-shrink: 0; max-width: 180px; }
  .ald-flota { position: fixed; right: 0; top: 42%; z-index: 120; display: flex; align-items: flex-start; font-size: 14px; color: #B6C2DA; }
  .ald-pestana { appearance: none; order: 0; width: 24px; min-height: 64px; padding: 8px 0; border: 0; border-radius: 10px 0 0 10px; background: #05080F; color: #F1F5FD; font: inherit; font-size: 12.5px; font-weight: 600; writing-mode: vertical-rl; display: grid; place-items: center; cursor: pointer; }
  .ald-flota[data-abierta='true'] .ald-pestana { width: 40px; min-height: 44px; }
  .ald-caja { width: 230px; display: flex; flex-direction: column; gap: 4px; padding: 14px; background: #05080F; border-radius: 0 0 0 14px; }
  .ald-caja > b { font-size: 15px; color: #F1F5FD; }
  .ald-caja .ald-sel { width: 100%; max-width: none; height: 44px; margin: 8px 0; font-size: 16px; }
  .ald-caja .ald-sel option, .ald-caja .ald-sel optgroup { color: #0B101D; background: #FFFFFF; }
  .ald-caja nav { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
  .ald-caja nav a, .ald-caja > button { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 10px; border: 0; border-radius: 10px; background: none; color: #DBEAFE; font: inherit; font-weight: 600; text-decoration: none; cursor: pointer; text-align: left; }
  .ald-caja nav a[aria-current='page'] { background: rgba(96,165,250,0.22); }
  .ald-flota :is(a, button, select):focus-visible { outline: 2px solid #60A5FA; outline-offset: -2px; }
  @media (max-width: 1080px) { .ald-pildora { display: none; } }
  @media (max-width: 860px) { .ald-alta { display: none; } }
  @media (max-width: 640px) { .ald-barra { gap: 4px; padding: 0 8px 0 10px; } .ald-marca b, .ald-marca i { display: none; } .ald-barra nav a { padding: 0 9px; font-size: 13px; } .ald-sel { font-size: 16px; max-width: 120px; } }
`

/** `flotante`: en el panel, que ya tiene su propia barra, va como una pestaña al costado que se abre: dos barras juntas parecían un error. */
export function BarraDemo({ flotante = false }: { flotante?: boolean }) {
  const [abierta, setAbierta] = useState(false)
  const router = useRouter()
  const [tipo, setTipo] = useTipoDemo()
  const { demo, reiniciar, verRubro } = useDemoAlquiler()
  const rubro = negocioDe(demo, tipo).rubro
  const elegir = (key: string) => {
    const r = RUBROS_ALQUILERES.find(x => x.key === key)
    if (!r) return
    verRubro(r.tipo, r.key)
    if (r.tipo !== tipo) setTipo(r.tipo)
  }
  // Un link con ?rubro=camping abre ese subrubro; la dirección queda sin él, así el selector manda.
  const pedido = router.query.rubro
  const alLlegar = useEffectEvent((key: string) => {
    const r = RUBROS_ALQUILERES.find(x => x.key === key)
    if (r) verRubro(r.tipo, r.key)
    const { rubro: _r, ...resto } = router.query
    void _r
    void router.replace({ pathname: router.pathname, query: { ...resto, ...(r ? { tipo: r.tipo } : {}) } }, undefined, { shallow: true, scroll: false })
  })
  useEffect(() => { if (typeof pedido === 'string') alLlegar(pedido) }, [pedido])
  const navRef = useRef<HTMLElement>(null)
  // En el alta no va el selector de modo: ahí lo que se alquila se elige en su primer
  // paso, y la tira seguía diciendo "Canchas" aunque en el alta se eligiera otra cosa.
  const enAlta = router.pathname === '/alquileres-demo/onboarding'

  useEffect(() => {
    const nav = navRef.current
    const activa = nav?.querySelector<HTMLElement>('a[aria-current="page"]')
    if (!nav || !activa) return
    nav.scrollLeft = Math.max(0, activa.offsetLeft - (nav.clientWidth - activa.offsetWidth) / 2)
  }, [router.pathname])

  const hayCambios = Object.values(demo.negocios).some(Boolean) || Object.keys(demo.registros).length > 0 || Object.keys(demo.cambios).length > 0 || Object.values(demo.reservas).some(l => l && l.length)
  const selector = !enAlta && (
    <select className="ald-sel" aria-label="Subrubro de ejemplo" value={rubro} onChange={e => elegir(e.target.value)}>
      {TIPOS_ORDEN.map(t => <optgroup key={t} label={TIPOS[t].label}>{rubrosDe(t).map(r => <option key={r.key} value={r.key}>{r.label}</option>)}</optgroup>)}
    </select>
  )
  if (flotante) {
    return (
      <div className="ald-flota" role="region" aria-label="Opciones de la demo de Alquileres" data-abierta={abierta} onKeyDown={e => { if (e.key === 'Escape') setAbierta(false) }}>
        <style>{CSS}</style>
        <button type="button" className="ald-pestana" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>{abierta ? <X size={16} aria-label="Cerrar" /> : 'Demo'}</button>
        {abierta && (
          <div className="ald-caja">
            <b>Esto es solo de la demo</b>
            <span>Tu negocio no lo ve.</span>
            {selector}
            <nav aria-label="Pantallas de la demo">{PANTALLAS.map(p => <Link key={p.href} href={{ pathname: p.href, query: { tipo } }} aria-current={router.pathname === p.href ? 'page' : undefined}>{p.label}</Link>)}</nav>
            {hayCambios && <button type="button" onClick={reiniciar}><RotateCcw size={15} aria-hidden /> Volver a los datos de ejemplo</button>}
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="ald-barra" role="region" aria-label="Barra de la demo de Alquileres">
      <style>{CSS}</style>
      <Link href={{ pathname: '/alquileres-demo', query: { tipo } }} className="ald-marca" aria-label="Órbita Alquileres: ir al índice de la demo">
        <OrbitaLogo size={18} />
        <b>Órbita <i>Alquileres</i></b>
      </Link>
      {hayCambios
        ? <button type="button" className="ald-alta" onClick={reiniciar} title="Borrar lo cargado en la demo y volver a los datos de ejemplo"><span>Con cambios tuyos</span><X size={14} aria-hidden /></button>
        : <span className="ald-pildora">Vista previa interna</span>}
      <nav ref={navRef} aria-label="Pantallas de la demo">
        {PANTALLAS.map(p => (
          <Link key={p.href} href={{ pathname: p.href, query: { tipo } }} aria-current={router.pathname === p.href ? 'page' : undefined}>{p.label}</Link>
        ))}
      </nav>
      {selector}
    </div>
  )
}
