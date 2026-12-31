import { Fragment, useState } from 'react'
import { useRouter } from 'next/router'
import { ArrowUpRight, Mail } from 'lucide-react'
import { platformApi, type FilaDeCartera } from '@/lib/platform/api'
import { ROOT_DOMAIN, tenantUrl } from '@/lib/tenant'
import { useFetch, Avatar, Buscador, Card, Empty, ErrorBox, Loader, ModalShell, PageHeader, Solapas, Table, btnGhost, btnPrimary, conMayuscula, date } from './ui'
import { EscribirANegocios } from './EscribirANegocios'
import { correoDe, ultimoCorreo } from './correoANegocios'
import {
  FILTROS_DE_CARTERA, NOMBRE_DE_MODULO, QUE_MIRA,
  armadoDe, canalesDe, cargadoDe, coincide, cuentasDe, entraEn, equipoDe, pagoDe, planDe, ultimoIngreso, ventaDe,
  type FiltroDeCartera,
} from './carteraFilas'

// Superadmin → Clientes (29/12/2026, para marketing y para todo el equipo): los negocios reales, uno por
// uno. Qué plan tienen, si pagan y si renovaron, cómo vienen armando, cómo venden, de qué tamaño son y por dónde
// escribirles. Es lo que ve de los negocios el rol MARKETING, y no trae plata: ni lo que paga cada uno ni lo que vende
// (GET /platform/cartera, apps/api/src/platform/cartera.ts). Los que abandonaron antes de crear su negocio no están
// acá: esos se ven en Wizard. En pantalla la sección se llama «Clientes»; en el código, la cartera (de clientes).
//
// En la compu es una tabla para recorrer y comparar. En el teléfono, una lista. Tocar un negocio abre su detalle, con
// el contacto completo; quien puede ver la ficha de siempre (superadmin y operador) la abre desde ahí.
//
// Desde acá se les escribe, sin copiar direcciones: «Escribirles» les manda un correo a los que se están viendo (el
// grupo elegido, lo que se buscó) y «Escribirle», en el detalle, a ese negocio. Cada uno recibe el suyo
// (EscribirANegocios.tsx). Lo usan quienes pueden mandar correos desde el panel: superadmin y marketing.

const dominioDe = (f: FilaDeCartera) => f.store.customDomains[0] ?? `${f.store.subdomain}.${ROOT_DOMAIN}`
const urlDe = (f: FilaDeCartera) => (f.store.customDomains[0] ? `https://${f.store.customDomains[0]}` : tenantUrl(f.store.subdomain))
/**
 * La dirección de la tienda, que se abre en otra pestaña. Si no entra en un renglón sigue abajo después del primer
 * punto, y la flecha va pegada al final: no queda sola en un renglón.
 */
function Web({ f }: { f: FilaDeCartera }) {
  const dominio = dominioDe(f)
  const punto = dominio.indexOf('.') < 0 ? dominio.length : dominio.indexOf('.')
  return (
    <a className="ca-web" href={urlDe(f)} target="_blank" rel="noreferrer" onClick={sinAbrirLaFila}>
      {dominio.slice(0, punto)}<wbr /><span>{dominio.slice(punto)}<ArrowUpRight size={13} strokeWidth={2} aria-hidden="true" /></span>
      <span className="sa-oculto"> (se abre en otra pestaña)</span>
    </a>
  )
}

/** El rubro como lo escribió el negocio y, si no es una tienda, de qué módulo es. */
const rubroDe = (f: FilaDeCartera) => [conMayuscula(f.industry.trim() || 'Sin rubro'), f.modulo !== 'TIENDA' && f.industry.trim().toLowerCase() !== NOMBRE_DE_MODULO[f.modulo].toLowerCase() && NOMBRE_DE_MODULO[f.modulo]].filter(Boolean).join(' · ')

/** Un enlace adentro de una fila que se toca entera: abre lo suyo sin abrir además el detalle. */
const sinAbrirLaFila = (e: React.MouseEvent) => e.stopPropagation()

/** Cómo está el pago: en palabras, y con color solo si hay algo para mirar. */
function Pago({ f }: { f: FilaDeCartera }) {
  const p = pagoDe(f)
  return (
    <span className="ca-pago" data-tono={p.tono ?? undefined}>
      {p.tono && <i aria-hidden="true" />}
      <span>{p.estado}</span>
      {p.detalle && <>, {p.detalle}</>}
    </span>
  )
}

function Armado({ f }: { f: FilaDeCartera }) {
  const a = armadoDe(f)
  return <span className="ca-armado" data-ojo={a.ojo ? '' : undefined}>{a.ojo && <i aria-hidden="true" />}{a.texto}</span>
}

export function TabCartera({ conFicha, puedeEscribir, adminEmail, onVerWizard }: {
  /** Superadmin y operador ven la ficha completa de cada negocio; marketing, no (la API se la niega). */
  conFicha: boolean
  /** Superadmin y marketing mandan correos desde el panel; el operador, no (la API se lo niega). */
  puedeEscribir: boolean
  /** De quien está usando el panel: su casilla es la que queda elegida para escribir. */
  adminEmail: string
  /** Si esa persona ve Wizard, cómo ir: ahí están los que abandonaron antes de crear su negocio. */
  onVerWizard?: () => void
}) {
  const router = useRouter()
  const [intento, setIntento] = useState(0)
  const { data, error, status } = useFetch(() => platformApi.cartera(), [intento])
  const [filtro, setFiltro] = useState<FiltroDeCartera>('todos')
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState<FilaDeCartera | null>(null)
  const [escribiendo, setEscribiendo] = useState<FilaDeCartera[] | null>(null)
  const [aviso, setAviso] = useState<{ texto: string; tono: 'green' | 'amber' } | null>(null)

  const filas = data?.data ?? []
  const cuentas = cuentasDe(filas)
  const visibles = filas.filter((f) => entraEn(f, filtro) && coincide(f, busqueda))
  const ahora = new Date()

  function escribir(a: FilaDeCartera[]) {
    setAviso(null)
    setAbierto(null)
    setEscribiendo(a)
  }

  return (
    <div className="sa-pantalla cl cl-cartera">
      <PageHeader
        title="Clientes"
        accion="flota"
        action={puedeEscribir && data ? (
          <button type="button" onClick={() => escribir(visibles)} disabled={!visibles.some((f) => correoDe(f))} className="ds-hover" style={btnPrimary}>
            <Mail size={16} strokeWidth={2} aria-hidden="true" /> {visibles.length === 1 ? 'Escribirle' : 'Escribirles'}
          </button>
        ) : undefined}
      />
      {aviso && <div role="status" className="sa-aviso" data-tono={aviso.tono}>{aviso.texto}</div>}

      <div className="sa-filtros">
        <Solapas
          etiqueta="Qué negocios ver"
          valor={filtro}
          onCambiar={setFiltro}
          opciones={FILTROS_DE_CARTERA.map((o) => ({ id: o.id, texto: o.texto, cuenta: data ? cuentas[o.id] : undefined, aparte: o.id === 'a_medio_armar' }))}
        />
        <div className="sa-herramientas sa-con-aire">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Nombre, rubro, dirección web o dueño" etiqueta="Buscar un negocio" />
        </div>
      </div>

      {error ? (
        <ErrorBox
          // Una API que todavía no tiene esta parte contesta 404: la web se publica sola y sale primero.
          msg={status === 404 ? 'Esta parte se está actualizando. Probá de nuevo en unos minutos.' : 'No se pudieron cargar los negocios.'}
          action={<button type="button" className="ds-hover" style={btnGhost} onClick={() => setIntento((n) => n + 1)}>Reintentar</button>}
        />
      ) : !data ? (
        <Loader />
      ) : (
        <Card noPad>
          {visibles.length === 0 ? (
            <Empty text={busqueda.trim() ? 'Ningún negocio coincide con la búsqueda.' : 'No hay negocios en este grupo.'} />
          ) : (
            <Table
              head={['Negocio', 'Plan y pago', 'Armado', 'Cómo vende', 'Tamaño', 'Contacto']}
              alignRight={[]}
              rows={visibles.map((f) => {
                const armado = armadoDe(f)
                const venta = ventaDe(f)
                const canales = canalesDe(f.contact)
                const leEscribieron = ultimoCorreo(f.ultimoCorreo, ahora)
                return {
                  key: f.id,
                  onClick: () => setAbierto(f),
                  // En el teléfono: quién es, qué plan tiene y cómo viene. Lo que hay para mirar va con su color, en su
                  // renglón: a la derecha le sacaba lugar al nombre y cortaba lo demás.
                  movil: {
                    imagen: <Avatar nombre={f.name} estado={f.pausada ? 'paused' : undefined} size={42} />,
                    titulo: f.name,
                    detalle: [
                      `${rubroDe(f)} · ${cargadoDe(f)}`,
                      <Fragment key="p">{planDe(f)}{f.pago && <> · <Pago f={f} /></>}</Fragment>,
                      armado.ojo && <Armado key="a" f={f} />,
                    ],
                  },
                  cells: [
                    <div key="n" className="sa-quien" data-entera="">
                      <Avatar nombre={f.name} estado={f.pausada ? 'paused' : undefined} />
                      <div>
                        <b>{f.name}</b>
                        <small>{rubroDe(f)}</small>
                        <small><Web f={f} /></small>
                      </div>
                    </div>,
                    <div key="p" className="sa-dos" data-entera=""><b>{planDe(f)}</b>{f.pago && <small><Pago f={f} /></small>}</div>,
                    <div key="a" className="sa-dos" data-entera=""><b><Armado f={f} /></b><small>{ultimoIngreso(f.ultimoAcceso, ahora)}</small></div>,
                    <div key="v" className="sa-dos"><b>{venta.modo}</b>{venta.local && <small>{venta.local}</small>}</div>,
                    <div key="t" className="sa-dos"><b>{cargadoDe(f)}</b><small>{equipoDe(f)}</small></div>,
                    // Debajo, si el equipo ya le escribió un correo desde el panel y cuándo: a quién falta escribirle se ve de un vistazo.
                    <div key="c" className="sa-dos" data-entera="">
                      {canales.length > 0 ? (
                        <span className="ca-canales">
                          {canales.slice(0, 3).map((c, i) => (
                            <Fragment key={c.nombre}>
                              {i > 0 && <i aria-hidden="true">·</i>}
                              <a href={c.url} title={c.texto} data-principal={c.principal ? '' : undefined} {...(!c.url.startsWith('mailto:') && { target: '_blank', rel: 'noreferrer' })} onClick={sinAbrirLaFila}>{c.nombre}</a>
                            </Fragment>
                          ))}
                        </span>
                      ) : <span className="sa-apagado">Sin datos</span>}
                      {leEscribieron && <small>{leEscribieron}</small>}
                    </div>,
                  ],
                }
              })}
            />
          )}
          <p className="sa-nota sa-total">
            <b>{visibles.length === 1 ? '1 negocio' : `${visibles.length.toLocaleString('es-AR')} negocios`}.</b> {QUE_MIRA[filtro]}
            {filtro === 'a_medio_armar' && onVerWizard && <> Los que abandonaron antes de crearlo están en <button type="button" className="cl-texto ca-ir" onClick={onVerWizard}>Wizard</button>.</>}
          </p>
        </Card>
      )}

      {abierto && (
        <Detalle
          f={abierto}
          ahora={ahora}
          onCerrar={() => setAbierto(null)}
          onAbrirFicha={conFicha ? () => void router.push(`/superadmin/negocios/${abierto.id}`) : undefined}
          onEscribir={puedeEscribir && correoDe(abierto) ? () => escribir([abierto]) : undefined}
        />
      )}

      {escribiendo && (
        <EscribirANegocios
          candidatos={escribiendo}
          adminEmail={adminEmail}
          onCerrar={() => setEscribiendo(null)}
          onEnviado={(listo) => {
            // Salió al menos uno: la lista vuelve a pedirse para que diga a quién se le escribió hoy.
            setIntento((n) => n + 1)
            if (listo) { setAviso(listo); setEscribiendo(null) }
          }}
        />
      )}
    </div>
  )
}

/** Todo lo de un negocio, con el contacto completo. En el teléfono sube desde abajo, como el resto de los cuadros. */
function Detalle({ f, ahora, onCerrar, onAbrirFicha, onEscribir }: { f: FilaDeCartera; ahora: Date; onCerrar: () => void; onAbrirFicha?: () => void; onEscribir?: () => void }) {
  const venta = ventaDe(f)
  const canales = canalesDe(f.contact)
  const p = f.pago
  const leEscribieron = ultimoCorreo(f.ultimoCorreo, ahora)
  return (
    <ModalShell title={f.name} onClose={onCerrar} ancho={520}>
      <div className="ca-detalle">
        <p className="sa-nota">{[rubroDe(f), ...f.subrubros.filter((s) => s.toLowerCase() !== f.industry.trim().toLowerCase()).map(conMayuscula)].join(' · ')}</p>

        <dl className="sa-datos">
          <div>
            <dt>Plan</dt>
            <dd>
              {planDe(f)}
              {p && <small><Pago f={f} /></small>}
              {/* En una prueba o una cortesía al día la fecha ya está dicha. */}
              {p?.estado === 'al_dia' && p.tipo === 'paga' && <small>{p.renuevaSolo ? `Se renueva solo el ${date(p.hasta)}` : `Tiene pago hasta el ${date(p.hasta)}`}</small>}
              {p && p.estado !== 'al_dia' && p.estado !== 'baja' && <small>Su período terminó el {date(p.hasta)}</small>}
            </dd>
          </div>
          <div><dt>Armado</dt><dd><Armado f={f} />{f.pausada && <small>La tienda está en pausa</small>}<small>{ultimoIngreso(f.ultimoAcceso, ahora)}</small></dd></div>
          <div><dt>Cómo vende</dt><dd>{venta.modo}{venta.local && <small>{venta.local}</small>}</dd></div>
          <div><dt>Tamaño</dt><dd>{cargadoDe(f)}<small>{equipoDe(f)}</small></dd></div>
          <div><dt>Alta</dt><dd>{date(f.createdAt)}</dd></div>
          {leEscribieron && <div><dt>Correo</dt><dd>{leEscribieron}<small>Desde el panel, el {date(f.ultimoCorreo!)}</small></dd></div>}
        </dl>

        <h4>Contacto</h4>
        <div className="cl-canales">
          <Canal nombre="Tienda" url={tenantUrl(f.store.subdomain)} texto={`${f.store.subdomain}.${ROOT_DOMAIN}`} />
          {f.store.customDomains.map((d) => <Canal key={d} nombre="Dominio" url={`https://${d}`} texto={d} />)}
          {f.owner
            // Quien puede escribir desde el panel le escribe desde acá: no hace falta copiar la dirección.
            ? <Canal nombre="Dueño/a" url={`mailto:${f.owner.email}`} persona={f.owner.name} texto={f.owner.email} onClick={onEscribir} />
            : <span className="cl-canal"><span>Dueño/a</span><b>Sin datos</b></span>}
          {canales.map((c) => <Canal key={c.nombre} nombre={c.nombre} url={c.url} texto={c.texto} principal={c.principal} />)}
        </div>
        {canales.length === 0 && <p className="sa-nota">No cargó WhatsApp, redes ni un email de contacto en su tienda.</p>}

        {(onAbrirFicha || onEscribir) && (
          <div className="sa-acciones">
            {onAbrirFicha && <button type="button" className="ds-hover" style={btnGhost} onClick={onAbrirFicha}>Abrir la ficha</button>}
            {onEscribir && (
              <button type="button" className="ds-hover" style={btnPrimary} onClick={onEscribir}>
                <Mail size={16} strokeWidth={2} aria-hidden="true" /> Escribirle
              </button>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  )
}

/**
 * Por dónde escribirle o adónde entrar: el nombre del canal y el enlace, alineados. Se toca el renglón entero. Si no
 * entra en uno, sigue abajo después de la arroba o de la barra, y no por la mitad de una palabra. Con `onClick`, en
 * vez de salir del panel hace eso (escribirle desde acá).
 */
function Canal({ nombre, url, principal, persona, texto, onClick }: { nombre: string; url: string; principal?: boolean; persona?: string; texto: string; onClick?: () => void }) {
  const adentro = (
    <>
      <span>{nombre} </span>
      <b>
        {persona && <em>{persona} </em>}
        {(texto.match(/[^@/]+[@/]*|[@/]+/g) ?? []).map((parte, i) => <Fragment key={i}>{i > 0 && <wbr />}{parte}</Fragment>)}
      </b>
    </>
  )
  if (onClick) return <button type="button" className="cl-canal" title="Escribirle un correo" onClick={onClick}>{adentro}</button>
  return (
    <a href={url} {...(!url.startsWith('mailto:') && { target: '_blank', rel: 'noreferrer' })} className="cl-canal" data-principal={principal ? '' : undefined}>
      {adentro}
    </a>
  )
}
