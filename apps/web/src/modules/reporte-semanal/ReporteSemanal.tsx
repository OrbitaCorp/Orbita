// El reporte semanal del dueño, tal como lo abre desde el link de WhatsApp
// (orbita.site/reporte/<token>). Pensado para el celular y para alguien que no
// es de mirar tableros: frases cortas, un número grande arriba y listas con
// foto. Jerarquía por tipografía y aire; el azul solo en lo que se toca, y el
// verde o rojo solo donde ES el dato (si la semana fue mejor o peor).

import type { ReactNode } from 'react'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import type { ProductoDelReporte, ReporteSemanalData } from './tipos'
import { nombreMedio } from '@/modules/pos/datos/plata'
import { cantidad, plata, plural, rangoDeSemana, variacion } from './formato'

export function ReporteSemanal({ data }: { data: ReporteSemanalData }) {
  if (data.pos) return <ReporteDelPos data={data} pos={data.pos} />
  return <ReporteDelSitio data={data} />
}

/** La cabecera, los consejos y el pie: iguales en todos. */
function Hoja({ data, children }: { data: ReporteSemanalData; children: ReactNode }) {
  const { negocio } = data
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <main className="mx-auto max-w-xl px-5 pb-16 pt-8">
        <header className="flex items-center gap-3">
          {negocio.logoUrl ? (
            <img src={negocio.logoUrl} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-base font-semibold text-slate-600">
              {negocio.nombre.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{negocio.nombre}</p>
            <p className="text-sm text-slate-600">{rangoDeSemana(data.semana.desde, data.semana.hasta)}</p>
          </div>
        </header>

        {children}

        <footer className="mt-16 flex items-center gap-2 border-t border-slate-200 pt-6 text-sm text-slate-600">
          <OrbitaLogo size={20} animated={false} />
          <span>
            Reporte hecho por <strong className="font-black tracking-[-0.02em] text-slate-900">Órbita</strong>
          </span>
        </footer>
      </main>
    </div>
  )
}

function ReporteDelSitio({ data }: { data: ReporteSemanalData }) {
  const { negocio, ventas } = data
  const cambioVentas = variacion(ventas.total, ventas.anterior.total)
  // Traslados no vende online: el número grande son los contactos, y no hay pedidos, stock ni clientes que mostrar.
  const traslados = data.traslados
  const sitio = traslados ? 'página' : 'tienda'
  const textoCompartir = traslados ? `Mirá mis traslados y destinos: ${negocio.urlTienda}` : `Pasá por mi tienda online: ${negocio.urlTienda}`

  return (
    <Hoja data={data}>
        {traslados ? (
          <section className="mt-10" aria-labelledby="titulo-contactos">
            <h1 id="titulo-contactos" className="text-base text-slate-600">Tocaron Llamar o WhatsApp</h1>
            <p className="mt-1 text-5xl font-bold tracking-tight tabular-nums">{cantidad(traslados.contactos)}</p>
            <p className="mt-3 text-base text-slate-600">{plural(traslados.contactos, 'vez', 'veces')} esta semana, desde tu página</p>
            <Variacion valor={variacion(traslados.contactos, traslados.anterior)} className="mt-1 text-base" />
          </section>
        ) : (
        <section className="mt-10" aria-labelledby="titulo-ventas">
          <h1 id="titulo-ventas" className="text-base text-slate-600">Vendiste esta semana</h1>
          <p className="mt-1 text-5xl font-bold tracking-tight tabular-nums">{plata(ventas.total)}</p>
          <p className="mt-3 text-base text-slate-600">
            {plural(ventas.pedidos, 'pedido', 'pedidos')}
            {ventas.ticketPromedio !== null && <> · {plata(ventas.ticketPromedio)} por pedido en promedio</>}
          </p>
          <Variacion valor={cambioVentas} className="mt-1 text-base" />
          {data.mejorDia && (
            <p className="mt-4 text-base">
              Tu mejor día fue el <strong className="font-semibold">{data.mejorDia.nombre}</strong>, con {plural(data.mejorDia.pedidos, 'pedido', 'pedidos')}.
            </p>
          )}
        </section>
        )}

        <dl className={`mt-8 grid ${traslados ? 'grid-cols-2' : 'grid-cols-3'} divide-x divide-slate-200 border-y border-slate-200`}>
          <Dato titulo="Visitas" valor={data.visitas.total} anterior={data.visitas.anterior} />
          <Dato titulo={traslados ? 'Destinos vistos' : 'Productos vistos'} valor={data.vistasProductos.total} anterior={data.vistasProductos.anterior} />
          {!traslados && <Dato titulo="Clientes nuevos" valor={data.clientesNuevos} />}
        </dl>
        {!traslados && data.conversion !== null && (
          <p className="mt-3 text-sm text-slate-600">
            De cada 100 personas que entraron a tu tienda, {cantidad(data.conversion)} {data.conversion === 1 ? 'compró' : 'compraron'}.
          </p>
        )}

        {data.masVistos.length > 0 && (
          <Seccion titulo="Lo que más miraron">
            {data.masVistos.map((p) => (
              <FilaProducto key={p.id} producto={p} detalle={`${plural(p.vistas, 'visita', 'visitas')}${traslados ? '' : ` · ${plural(p.vendidos, 'vendido', 'vendidos')}`}`} />
            ))}
          </Seccion>
        )}

        {!traslados && data.masVendidos.length > 0 && (
          <Seccion titulo="Lo que más se vendió">
            {data.masVendidos.map((p) => (
              <FilaProducto key={p.id} producto={p} detalle={`${plural(p.unidades, 'unidad', 'unidades')} · ${plata(p.importe)}`} />
            ))}
          </Seccion>
        )}

        {data.miranNoCompran.length > 0 && (
          <Seccion titulo="Lo miran, pero no lo compran" bajada="Puede ser la foto, el precio o que falte información. Vale la pena revisarlos.">
            {data.miranNoCompran.map((p) => (
              <FilaProducto key={p.id} producto={p} detalle={`${plural(p.vistas, 'visita', 'visitas')} · ${plata(p.precio)}`} />
            ))}
          </Seccion>
        )}

        {data.sinStockConVistas.length > 0 && (
          <Seccion titulo="Sin stock, y los siguen buscando" bajada="Si los reponés, son ventas que hoy se están perdiendo.">
            {data.sinStockConVistas.map((p) => (
              <FilaProducto key={p.id} producto={p} detalle={plural(p.vistas, 'visita', 'visitas')} />
            ))}
          </Seccion>
        )}

        <Consejos consejos={data.consejos} />

        {data.mejoras && data.mejoras.length > 0 && (
          <section className="mt-12" aria-labelledby="titulo-mejoras">
            <h2 id="titulo-mejoras" className="text-xl font-semibold">Para mejorar tu {sitio}</h2>
            <ol className="mt-4 space-y-4">
              {data.mejoras.map((m, i) => (
                <li key={i} className="flex gap-3 text-base leading-relaxed">
                  <span className="w-4 shrink-0 text-slate-400 tabular-nums">{i + 1}.</span>
                  <span>{m}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="mt-12 flex flex-col items-start gap-4">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(textoCompartir)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-blue-600 px-5 text-base font-semibold text-white transition-colors duration-200 hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:w-auto"
          >
            Compartir mi {sitio} por WhatsApp
          </a>
          <a
            href={negocio.urlTienda}
            target="_blank"
            rel="noopener noreferrer"
            className="text-base font-medium text-blue-600 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Abrir mi {sitio}
          </a>
        </div>
    </Hoja>
  )
}

/** El punto de venta no tiene tienda online: en vez de visitas, cuánto ganó, cómo le pagaron y qué se vendió. */
function ReporteDelPos({ data, pos }: { data: ReporteSemanalData; pos: NonNullable<ReporteSemanalData['pos']> }) {
  const { ventas, negocio } = data
  return (
    <Hoja data={data}>
      <section className="mt-10" aria-labelledby="titulo-ventas">
        <h1 id="titulo-ventas" className="text-base text-slate-600">Vendiste esta semana</h1>
        <p className="mt-1 text-5xl font-bold tracking-tight tabular-nums">{plata(ventas.total)}</p>
        <p className="mt-3 text-base text-slate-600">
          {plural(ventas.pedidos, 'venta', 'ventas')}
          {ventas.ticketPromedio !== null && <> · {plata(ventas.ticketPromedio)} cada una, en promedio</>}
        </p>
        <Variacion valor={variacion(ventas.total, ventas.anterior.total)} className="mt-1 text-base" />
        {data.mejorDia && (
          <p className="mt-4 text-base">
            Tu mejor día fue el <strong className="font-semibold">{data.mejorDia.nombre}</strong>, con {plural(data.mejorDia.pedidos, 'venta', 'ventas')}.
          </p>
        )}
      </section>

      {ventas.pedidos > 0 && (
        <section className="mt-10 border-t border-slate-200 pt-6" aria-labelledby="titulo-ganancia">
          <h2 id="titulo-ganancia" className="text-base text-slate-600">{pos.ganancia !== null && pos.ganancia < 0 ? 'Perdiste' : 'Ganaste'}</h2>
          {pos.ganancia === null ? (
            <p className="mt-1 text-base">Todavía no se puede saber: falta cargar cuánto te cuestan los productos.</p>
          ) : (
            <>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{plata(Math.abs(pos.ganancia))}</p>
              <p className="mt-2 text-base text-slate-600">
                Lo que vendiste menos lo que te costó{pos.gastos > 0 && <>, sin restar {plata(pos.gastos)} de gastos</>}.
                {pos.sinCosto > 0 && <> No cuenta {plata(pos.sinCosto)} de productos sin costo cargado.</>}
              </p>
            </>
          )}
        </section>
      )}

      {(pos.medios.length > 0 || pos.fiado > 0) && (
        <Seccion titulo="Cómo te pagaron">
          {pos.medios.map((m) => <Renglon key={m.metodo} nombre={nombreMedio(m.metodo)} valor={plata(m.monto)} />)}
          {pos.fiado > 0 && <Renglon nombre="Fiado" valor={plata(pos.fiado)} />}
        </Seccion>
      )}

      {pos.masVendidos.length > 0 && (
        <Seccion titulo="Lo que más se vendió">
          {pos.masVendidos.map((p, i) => <Renglon key={i} nombre={p.nombre} detalle={p.unidad ? `${cantidad(p.cantidad)} ${p.unidad.toLowerCase()}` : plural(p.cantidad, 'unidad', 'unidades')} valor={plata(p.total)} />)}
        </Seccion>
      )}

      <Consejos consejos={data.consejos} />

      <div className="mt-12">
        <a
          href={negocio.urlTienda}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-blue-600 px-5 text-base font-semibold text-white transition-colors duration-200 hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:w-auto"
        >
          Abrir mi punto de venta
        </a>
      </div>
    </Hoja>
  )
}

function Renglon({ nombre, detalle, valor }: { nombre: string; detalle?: string; valor: string }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-3 text-base">
      <span className="min-w-0">
        <span className="block truncate">{nombre}</span>
        {detalle && <span className="block text-sm text-slate-600 tabular-nums">{detalle}</span>}
      </span>
      <span className="shrink-0 font-medium tabular-nums">{valor}</span>
    </li>
  )
}

function Consejos({ consejos }: { consejos: string[] }) {
  return (
    <section className="mt-12" aria-labelledby="titulo-consejos">
      <h2 id="titulo-consejos" className="text-xl font-semibold">Para esta semana</h2>
      <ol className="mt-4 space-y-4">
        {consejos.map((c, i) => (
          <li key={i} className="flex gap-3 text-base leading-relaxed">
            <span className="w-4 shrink-0 text-slate-400 tabular-nums">{i + 1}.</span>
            <span>{c}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Variacion({ valor, className = '' }: { valor: number | null; className?: string }) {
  if (valor === null) return null
  if (valor === 0) return <p className={`${className} text-slate-600`}>Igual que la semana anterior</p>
  const sube = valor > 0
  return (
    <p className={`${className} ${sube ? 'text-green-700' : 'text-red-700'}`}>
      {sube ? '+' : '−'}
      {Math.abs(valor)} % que la semana anterior
    </p>
  )
}

function Dato({ titulo, valor, anterior }: { titulo: string; valor: number; anterior?: number }) {
  const cambio = anterior === undefined ? null : variacion(valor, anterior)
  return (
    <div className="px-3 py-4 first:pl-0 last:pr-0">
      <dt className="text-sm text-slate-600">{titulo}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">{cantidad(valor)}</dd>
      {cambio !== null && cambio !== 0 && (
        <dd className={`text-sm tabular-nums ${cambio > 0 ? 'text-green-700' : 'text-red-700'}`}>
          {cambio > 0 ? '+' : '−'}
          {Math.abs(cambio)} %
        </dd>
      )}
    </div>
  )
}

function Seccion({ titulo, bajada, children }: { titulo: string; bajada?: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold">{titulo}</h2>
      {bajada && <p className="mt-1 text-base text-slate-600">{bajada}</p>}
      <ul className="mt-3 divide-y divide-slate-200">{children}</ul>
    </section>
  )
}

function FilaProducto({ producto, detalle }: { producto: ProductoDelReporte; detalle: string }) {
  return (
    <li className="flex items-center gap-4 py-3">
      {producto.foto ? (
        <img
          src={producto.foto}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-14 w-14 shrink-0 rounded-lg bg-slate-100 object-cover"
        />
      ) : (
        <span aria-hidden="true" className="h-14 w-14 shrink-0 rounded-lg bg-slate-100" />
      )}
      <div className="min-w-0">
        <p className="truncate text-base font-medium">{producto.nombre}</p>
        <p className="text-sm text-slate-600 tabular-nums">{detalle}</p>
      </div>
    </li>
  )
}
