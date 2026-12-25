// Las cinco portadas de un alojamiento (ver catalogo.ts). Comparten las piezas
// y los datos; lo que cambia de una a otra es la composición. Todas llevan a lo
// mismo: elegir fechas y reservar.
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { capital, esMensual, palabrasDe, rubroPorKey, todasLasUnidades, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'
import { useSitio } from '../rutas'
import type { PlantillaId } from './catalogo'
import { Buscador, Comodidades, Disponibilidad, Donde, Fichas, Foto, ID_PROPIEDADES, Precio, Preguntas, Seccion, Tarjeta, Tira, fotosDe, useBusqueda, useHrefDe, type Busqueda } from './piezas'

interface P { negocio: NegocioAlquiler; reservas: Reserva[] }
interface PB extends P { b: Busqueda }

export default function Portada({ negocio: n, reservas, plantilla }: P & { plantilla: PlantillaId }) {
  // Lo que el dueño cargó para su portada, encima de lo del negocio.
  const negocio = { ...n, fotoPortada: n.apariencia?.foto || n.fotoPortada, descripcion: n.apariencia?.texto || n.descripcion }
  const b = useBusqueda(negocio, reservas)
  const Cual = PORTADAS[plantilla]
  return <Cual negocio={negocio} reservas={reservas} b={b} />
}

const tituloDe = (n: NegocioAlquiler) => n.apariencia?.titulo || n.nombre
const unaSola = (n: NegocioAlquiler) => (n.propiedades.length === 1 ? n.propiedades[0] : null)
/** "Nuestras cabañas"; con una sola, su nombre. */
const tituloDeLista = (n: NegocioAlquiler) => unaSola(n)?.nombre ?? capital(todasLasUnidades(palabrasDe(n)))
const hayNoches = (n: NegocioAlquiler) => n.propiedades.some(p => !esMensual(p))
const donde = (n: NegocioAlquiler) => n.ciudad || rubroPorKey(n.rubro).label

/** Con las fechas elegidas, qué tan lleno está. */
function bajadaDeLista(n: NegocioAlquiler, b: Busqueda): string | undefined {
  if (!b.buscando || n.propiedades.length < 2) return undefined
  const libres = n.propiedades.filter(p => b.resultado(p).estado === 'libre').length
  return libres === 0 ? 'No queda nada libre en esas fechas. Probá con otras.' : libres === 1 ? 'Hay una libre en tus fechas.' : `Hay ${libres} libres en tus fechas.`
}

// ─── Horizonte ───────────────────────────────────────────────────────────────

function Horizonte({ negocio, reservas, b }: PB) {
  const una = unaSola(negocio)
  const fotos = fotosDe(negocio)
  return (
    <>
      <section className="alp-hz-hero" data-sin-foto={!negocio.fotoPortada || undefined}>
        {negocio.fotoPortada && <img src={negocio.fotoPortada} alt="" fetchPriority="high" />}
        <div className="als-cont">
          <h1>{tituloDe(negocio)}</h1>
          {negocio.descripcion && <p>{negocio.descripcion}</p>}
          <Buscador negocio={negocio} reservas={reservas} b={b} />
        </div>
      </section>
      <div className="als-cont">
        <Seccion id={ID_PROPIEDADES} titulo={tituloDeLista(negocio)} bajada={bajadaDeLista(negocio, b) ?? una?.descripcion}>
          {una ? <Ficha p={una} b={b} /> : <div className="alp-hz-grilla">{b.lista.map(p => <Tarjeta key={p.id} p={p} b={b} estilo="sobre" />)}</div>}
        </Seccion>
        <Seccion id="comodidades" titulo="Lo que te espera"><Comodidades propiedades={negocio.propiedades} /></Seccion>
      </div>
      <Tira fotos={fotos} etiqueta="Fotos del lugar" />
      {hayNoches(negocio) && (
        <div className="alp-banda">
          <div className="als-cont alp-dos">
            <Seccion id="fechas" titulo="Mirá qué fechas quedan" bajada="Tocá el día de entrada y después el de salida: te mostramos el total." />
            <Disponibilidad negocio={negocio} reservas={reservas} b={b} />
          </div>
        </div>
      )}
      <div className="als-cont alp-dos alp-dos--arriba">
        <Seccion id="preguntas" titulo="Antes de venir"><Preguntas negocio={negocio} /></Seccion>
        <Seccion id="donde" titulo="Cómo llegar"><Donde negocio={negocio} /></Seccion>
      </div>
    </>
  )
}

/** Una sola propiedad: sus fotos grandes, sus números y el botón, en vez de una tarjeta suelta. */
function Ficha({ p, b }: { p: Propiedad; b: Busqueda }) {
  const { ruta } = useSitio()
  const r = b.resultado(p)
  return (
    <div className="alp-ficha">
      <Link href={ruta('inicio', 'estadia', { propiedad: p.id })} className="alp-ficha-foto" aria-label={`Ver ${p.nombre}`}><Foto p={p} i={1} /></Link>
      <div className="alp-ficha-txt">
        <Fichas p={p} />
        <Precio p={p} r={r} />
        <Link href={ruta('inicio', 'estadia', { propiedad: p.id })} className="rv-btn rv-btn--lg">Ver fotos y detalles <ArrowRight size={16} aria-hidden /></Link>
      </div>
    </div>
  )
}

// ─── Agencia ─────────────────────────────────────────────────────────────────

function Agencia({ negocio, reservas, b }: PB) {
  const [tipo, setTipo] = useState<string | null>(null)
  const tipos = [...new Set(negocio.propiedades.map(p => p.tipo))]
  const lista = b.lista.filter(p => !tipo || p.tipo === tipo)
  return (
    <>
      <div className="als-cont alp-ag-cab">
        <section className="alp-ag-hero" data-sin-foto={!negocio.fotoPortada || undefined}>
          {negocio.fotoPortada && <img src={negocio.fotoPortada} alt="" fetchPriority="high" />}
          <div><h1>{tituloDe(negocio)}</h1>{negocio.descripcion && <p>{negocio.descripcion}</p>}</div>
        </section>
        {hayNoches(negocio) && <div className="alp-ag-panel"><h2>¿Cuándo venís?</h2><Buscador negocio={negocio} reservas={reservas} b={b} estilo="panel" /></div>}
      </div>
      <div className="als-cont">
        <Seccion id={ID_PROPIEDADES} titulo={negocio.propiedades.length === 1 ? 'Dónde te vas a quedar' : tituloDeLista(negocio)} bajada={bajadaDeLista(negocio, b)}>
          {tipos.length > 1 && (
            <div className="alp-pest" role="group" aria-label="Filtrar por tipo">
              <button type="button" aria-pressed={!tipo} onClick={() => setTipo(null)}>Todo</button>
              {tipos.map(t => <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)}>{t}</button>)}
            </div>
          )}
          {lista.length === 1 ? <Ficha p={lista[0]} b={b} /> : <div className="alp-ag-grilla">{lista.map(p => <Tarjeta key={p.id} p={p} b={b} />)}</div>}
        </Seccion>
        <Seccion id="comodidades" titulo="Qué incluyen" clase="alp-ag-caja"><Comodidades propiedades={negocio.propiedades} /></Seccion>
        <div className="alp-dos alp-dos--arriba">
          <Seccion id="donde" titulo="Dónde estamos"><Donde negocio={negocio} /></Seccion>
          <Seccion id="preguntas" titulo="Preguntas frecuentes"><Preguntas negocio={negocio} /></Seccion>
        </div>
      </div>
    </>
  )
}

// ─── Casona ──────────────────────────────────────────────────────────────────

function Casona({ negocio, reservas, b }: PB) {
  const href = useHrefDe(b)
  const fotos = fotosDe(negocio)
  return (
    <>
      <div className="als-cont">
        <section className="alp-cs-hero" data-sin-foto={!fotos.length || undefined}>
          <div>
            <h1>{tituloDe(negocio)}</h1>
            {negocio.descripcion && <p>{negocio.descripcion}</p>}
            <Buscador negocio={negocio} reservas={reservas} b={b} estilo="linea" />
          </div>
          {fotos.length > 0 && <div className="alp-cs-fotos"><img src={fotos[0]} alt="" fetchPriority="high" />{fotos[1] && <img src={fotos[1]} alt="" />}</div>}
        </section>
        <Seccion id={ID_PROPIEDADES} titulo={negocio.propiedades.length === 1 ? 'La casa' : tituloDeLista(negocio)} bajada={bajadaDeLista(negocio, b)} clase="alp-cs-lista">
          {b.lista.map(p => {
            const r = b.resultado(p)
            return (
              <article key={p.id} className="alp-cs-fila" data-no={r.estado === 'no' || undefined}>
                <Link href={href(p)} className="alp-cs-fila-foto" aria-label={`Ver ${p.nombre}`}><Foto p={p} /></Link>
                <div>
                  <h3>{p.nombre}</h3>
                  {p.descripcion && <p>{p.descripcion}</p>}
                  <Fichas p={p} />
                  <Precio p={p} r={r} />
                  <Link href={href(p)} className="alp-cs-link">{r.estado === 'libre' ? 'Reservar estas fechas' : `Conocer ${p.nombre}`} <ArrowRight size={16} aria-hidden /></Link>
                </div>
              </article>
            )
          })}
        </Seccion>
      </div>
      {hayNoches(negocio) && (
        <div className="alp-banda">
          <div className="als-cont alp-dos">
            <Seccion id="fechas" titulo="Elegí tus días" bajada="El primer toque marca la entrada; el segundo, la salida."><Comodidades propiedades={negocio.propiedades} /></Seccion>
            <Disponibilidad negocio={negocio} reservas={reservas} b={b} />
          </div>
        </div>
      )}
      <Tira fotos={fotos} etiqueta="Fotos del lugar" />
      <div className="als-cont alp-dos alp-dos--arriba">
        <Seccion id="donde" titulo={`En ${donde(negocio)}`}><Donde negocio={negocio} /></Seccion>
        <Seccion id="preguntas" titulo="Para tener en cuenta"><Preguntas negocio={negocio} /></Seccion>
      </div>
    </>
  )
}

// ─── Agenda ──────────────────────────────────────────────────────────────────

function Agenda({ negocio, reservas, b }: PB) {
  const fotos = fotosDe(negocio)
  const href = useHrefDe(b)
  const varias = negocio.propiedades.length > 1
  return (
    <>
      <div className="alp-gd-cab">
        <div className="als-cont alp-gd-hero" data-solo={!hayNoches(negocio) || undefined}>
          <div className="alp-gd-txt">
            <h1>{tituloDe(negocio)}</h1>
            {negocio.descripcion && <p>{negocio.descripcion}</p>}
            {fotos.length > 0 && <div className="alp-gd-fotos" data-n={Math.min(3, fotos.length)}>{fotos.slice(0, 3).map(f => <img key={f} src={f} alt="" />)}</div>}
          </div>
          {hayNoches(negocio) && <div className="alp-gd-cal" id="fechas"><h2>Elegí tus fechas</h2><Disponibilidad negocio={negocio} reservas={reservas} b={b} /></div>}
        </div>
      </div>
      <div className="als-cont">
        <Seccion id={ID_PROPIEDADES} titulo={varias ? tituloDeLista(negocio) : 'El lugar'}>
          {varias ? (
            <div className="alp-gd-lista">
              {b.lista.map(p => (
                <Link key={p.id} href={href(p)} className="alp-gd-fila" data-no={b.resultado(p).estado === 'no' || undefined}>
                  <div className="alp-gd-fila-foto"><Foto p={p} /></div>
                  <div><h3>{p.nombre}</h3>{p.descripcion && <p>{p.descripcion}</p>}<Fichas p={p} /></div>
                  <div className="alp-gd-fila-precio"><Precio p={p} r={b.resultado(p)} /><ArrowRight size={20} aria-hidden /></div>
                </Link>
              ))}
            </div>
          ) : <Ficha p={negocio.propiedades[0]} b={b} />}
        </Seccion>
        <Seccion id="comodidades" titulo="Qué vas a encontrar"><Comodidades propiedades={negocio.propiedades} /></Seccion>
        <div className="alp-dos alp-dos--arriba">
          <Seccion id="preguntas" titulo="Lo que nos preguntan"><Preguntas negocio={negocio} /></Seccion>
          <Seccion id="donde" titulo="Dónde queda"><Donde negocio={negocio} /></Seccion>
        </div>
      </div>
    </>
  )
}

// ─── Refugio ─────────────────────────────────────────────────────────────────

function Refugio({ negocio, reservas, b }: PB) {
  const href = useHrefDe(b)
  return (
    <>
      <section className="alp-rf-hero" data-sin-foto={!negocio.fotoPortada || undefined}>
        {negocio.fotoPortada && <img src={negocio.fotoPortada} alt="" fetchPriority="high" />}
        <div className="als-cont"><h1>{tituloDe(negocio)}</h1>{negocio.descripcion && <p>{negocio.descripcion}</p>}</div>
      </section>
      <div className="als-cont alp-rf-busca"><Buscador negocio={negocio} reservas={reservas} b={b} estilo="panel" /></div>
      <div id={ID_PROPIEDADES} className="alp-rf-lista">
        {b.lista.map(p => {
          const r = b.resultado(p)
          return (
            <section key={p.id} className="alp-rf-lugar" data-no={r.estado === 'no' || undefined} aria-labelledby={`rf-${p.id}`}>
              <div className="als-cont alp-rf-lugar-txt">
                <h2 id={`rf-${p.id}`}>{p.nombre}</h2>
                <div>{p.descripcion && <p>{p.descripcion}</p>}<Fichas p={p} /></div>
                <div className="alp-rf-lugar-ir"><Precio p={p} r={r} /><Link href={href(p)} className="rv-btn rv-btn--primario rv-btn--lg">{r.estado === 'libre' ? 'Reservar' : 'Conocerla'} <ArrowRight size={16} aria-hidden /></Link></div>
              </div>
              {p.fotos.length > 1 ? <Tira fotos={p.fotos} etiqueta={`Fotos de ${p.nombre}`} /> : <div className="als-cont"><div className="alp-rf-foto"><Foto p={p} /></div></div>}
            </section>
          )
        })}
      </div>
      <div className="als-cont">
        <Seccion id="comodidades" titulo="Todo lo que hace falta"><Comodidades propiedades={negocio.propiedades} /></Seccion>
        {hayNoches(negocio) && (
          <div className="alp-dos alp-rf-fechas">
            <Seccion id="fechas" titulo="Las noches que quedan" bajada="Elegí la entrada y la salida para ver el total."><Preguntas negocio={negocio} /></Seccion>
            <Disponibilidad negocio={negocio} reservas={reservas} b={b} />
          </div>
        )}
        <Seccion id="donde" titulo={`En ${donde(negocio)}`}><Donde negocio={negocio} /></Seccion>
      </div>
    </>
  )
}

const PORTADAS: Record<PlantillaId, (p: PB) => ReactNode> = { horizonte: Horizonte, agencia: Agencia, casona: Casona, agenda: Agenda, refugio: Refugio }
