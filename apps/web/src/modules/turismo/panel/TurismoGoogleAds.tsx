// Panel → Google Ads, solo para Traslados con Avanzado: el dueño conecta su cuenta y maneja sus anuncios sin entrar a Google.
// La plata se la paga él a Google con su tarjeta: por eso cada pantalla que hace gastar dice cuánto, antes de tocar el botón.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { Plus } from 'lucide-react'
import {
  panelAnunciosGoogle, panelCambiarAnuncioGoogle, panelConectarGoogleAds, panelCuentasGoogleAds, panelDesconectarGoogleAds, panelElegirCuentaGoogleAds,
  panelEstadoGoogleAds, panelTerminarGoogleAds, type ApiAnuncioGoogle, type ApiCuentaGoogleAds, type ApiEstadoGoogleAds,
} from '@/lib/api'
import { adminPath, currentSlug } from '@/lib/tenant'
import { Cargando } from '@/design-system/reservas/Cargando'
import { URL_PRIVACIDAD } from '@/components/orbi/avisoPrivacidad'
import { GUIA_DE_GOOGLE, leerMonto, plata, topeDelMes } from '../googleAds'
import { NuevoAnuncio } from './NuevoAnuncio'
import { aviso, campo, primario, secundario, suave, tarjeta } from './estilosGoogleAds'

const texto = (e: unknown, si: string) => (e instanceof Error ? e.message : si)
const enlace: React.CSSProperties = { color: 'inherit', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 }
const plano: React.CSSProperties = { ...enlace, minHeight: 44, padding: 0, border: 'none', background: 'none', font: 'inherit', fontWeight: 600, cursor: 'pointer' }
const CREAR_CUENTA = 'https://ads.google.com/home/'
const QUE_DATOS_USAMOS = `${URL_PRIVACIDAD}#google-ads`

export default function TurismoGoogleAds() {
  const router = useRouter()
  const [estado, setEstado] = useState<ApiEstadoGoogleAds | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nota, setNota] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const empezo = useRef(false)

  const cargar = useCallback(() => panelEstadoGoogleAds().then(setEstado).catch((e) => setError(texto(e, 'No pudimos cargar esta pantalla'))), [])

  useEffect(() => {
    if (!router.isReady || empezo.current) return
    empezo.current = true
    const { code, state, google } = router.query
    // Al volver de Google el código viene en la dirección: se usa una vez y se saca, para que recargar no lo repita.
    if (code || google) {
      const limpia = new URL(window.location.href)
      for (const k of ['code', 'state', 'google']) limpia.searchParams.delete(k)
      void router.replace(limpia.pathname + limpia.search, undefined, { shallow: true })
    }
    if (typeof code === 'string' && typeof state === 'string') {
      panelTerminarGoogleAds(code, state).then(setEstado).catch((e) => { setError(texto(e, 'No se pudo conectar')); void cargar() })
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la respuesta de Google viene en la dirección, que recién se conoce acá
    if (google) setError('No se conectó: cancelaste el permiso en Google.')
    void cargar()
  }, [router, cargar])

  const conectar = async () => {
    setOcupado(true)
    setError(null)
    try {
      window.location.assign((await panelConectarGoogleAds()).authUrl)
    } catch (e) {
      setError(texto(e, 'No se pudo abrir Google'))
      setOcupado(false)
    }
  }

  const desconectar = async () => {
    if (!window.confirm('Vamos a pausar los anuncios que creaste acá y a cortar el permiso. En tu cuenta de Google no se borra nada. ¿Seguimos?')) return
    setOcupado(true)
    setError(null)
    try {
      const { pausados } = await panelDesconectarGoogleAds()
      setNota(pausados ? 'Listo. Tus anuncios quedaron pausados.' : null)
      if (!pausados) setError('Desconectamos la cuenta, pero Google no nos dejó pausar tus anuncios. Entrá a Google Ads y pausalos: pueden seguir gastando.')
      await cargar()
    } catch (e) {
      setError(texto(e, 'No se pudo desconectar'))
    } finally {
      setOcupado(false)
    }
  }

  if (!estado) {
    return error ? <p role="alert" style={{ color: 'var(--chip-error-fg)' }}>{error}</p> : <Cargando forma="pagina" texto="Buscando tus anuncios" />
  }

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '8px 4px 40px', color: 'var(--color-text)' }}>
      {error && <p role="alert" style={aviso}>{error}</p>}
      {nota && <p role="status" style={{ ...suave, margin: '0 0 16px' }}>{nota}</p>}
      {estado.cuenta ? (
        <Anuncios key={estado.cuenta.customerId} moneda={estado.cuenta.moneda} disponible={estado.disponible} />
      ) : (
        <>
          <Titulo />
          {estado.conectado ? <ElegirCuenta onElegida={setEstado} /> : <Presentacion estado={estado} ocupado={ocupado} onConectar={conectar} />}
        </>
      )}
      {estado.conectado && (
        <p style={{ ...suave, marginTop: 28 }}>
          {estado.cuenta && <>Cuenta de Google Ads: {estado.cuenta.nombre ?? estado.cuenta.customerId}. </>}
          <button type="button" disabled={ocupado} onClick={conectar} style={plano}>{estado.cuenta ? 'Cambiar de cuenta' : 'Conectar con otro correo'}</button>
          {' · '}
          <button type="button" disabled={ocupado} onClick={desconectar} style={plano}>Desconectar</button>
          {' · '}
          <a href={QUE_DATOS_USAMOS} target="_blank" rel="noreferrer" style={enlace}>Tus datos y cómo borrarlos</a>
          {' · '}
          <a href={GUIA_DE_GOOGLE} target="_blank" rel="noreferrer" style={enlace}>Guía de Google para anunciantes</a>
        </p>
      )}
    </div>
  )
}

function Titulo({ children }: { children?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 20 }}>
      <div>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Google Ads</h1>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)' }}>Aparecé en Google cuando alguien busca un viaje como los tuyos.</p>
      </div>
      {children}
    </div>
  )
}

// ── Antes de conectar ────────────────────────────────────────────────────────

export function Presentacion({ estado, ocupado, onConectar }: { estado: ApiEstadoGoogleAds; ocupado: boolean; onConectar: () => void }) {
  const slug = currentSlug()
  return (
    <section style={{ ...tarjeta, maxWidth: 640 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Anunciá un destino sin entrar a Google Ads</h2>
      <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.6 }}>
        Elegís el destino y cuánto gastar por día. Orbi escribe el anuncio, vos lo revisás, y quien lo toca llega a la página de ese destino con tus botones de Llamar y WhatsApp.
      </p>
      <p style={{ ...suave, margin: '12px 0 0' }}>Los anuncios se los pagás directo a Google, con tu tarjeta. Los pausás cuando quieras.</p>
      {!estado.disponible ? (
        <>
          <p style={{ margin: '18px 0 0', fontSize: 15, fontWeight: 600 }}>Viene con el plan Avanzado.</p>
          <a href={`${adminPath(slug ?? '', 'ventas', 'configuracion')}?vista=suscripcion`} style={{ ...primario, marginTop: 12, textDecoration: 'none' }}>Ver el plan Avanzado</a>
        </>
      ) : !estado.configurado ? (
        <p style={{ margin: '18px 0 0', fontSize: 15, fontWeight: 600 }}>Todavía no se puede usar: falta que Google habilite a Órbita.</p>
      ) : (
        <>
          {/* Antes del botón y a la vista: Google exige decir acá qué datos se ven y para qué. */}
          <h3 style={{ margin: '20px 0 0', fontSize: 15, fontWeight: 700 }}>Qué vamos a ver de tu cuenta</h3>
          <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.6 }}>
            El nombre y la moneda de tus cuentas de Google Ads, y el gasto, las vistas y los toques de los anuncios que crees acá. Los usamos solo para crear, cambiar y pausar esos anuncios y mostrarte cómo van. No tocamos tus otros anuncios ni vendemos tus datos.
          </p>
          <p style={{ ...suave, margin: '8px 0 0' }}>
            Desconectás cuando quieras. <a href={QUE_DATOS_USAMOS} target="_blank" rel="noreferrer" style={enlace}>Tus datos y cómo borrarlos</a> · <a href={GUIA_DE_GOOGLE} target="_blank" rel="noreferrer" style={enlace}>Guía de Google para anunciantes</a>
          </p>
          <button type="button" data-ayuda="turismo-conectar-google" disabled={ocupado} onClick={onConectar} style={{ ...primario, marginTop: 18, opacity: ocupado ? 0.6 : 1 }}>
            {ocupado ? 'Abriendo Google' : 'Conectar con Google'}
          </button>
          <p style={{ ...suave, margin: '14px 0 0' }}>
            Necesitás una cuenta de Google Ads con tu forma de pago cargada. Si no tenés, <a href={CREAR_CUENTA} target="_blank" rel="noreferrer" style={enlace}>creala en Google</a> y volvé.
          </p>
        </>
      )}
    </section>
  )
}

function ElegirCuenta({ onElegida }: { onElegida: (e: ApiEstadoGoogleAds) => void }) {
  const [cuentas, setCuentas] = useState<ApiCuentaGoogleAds[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [eligiendo, setEligiendo] = useState(false)

  const buscar = useCallback(() => panelCuentasGoogleAds().then((c) => { setError(null); setCuentas(c) }).catch((e) => setError(texto(e, 'No pudimos buscar tus cuentas'))), [])
  useEffect(() => { void buscar() }, [buscar])

  const elegir = async (id: string) => {
    setEligiendo(true)
    try { onElegida(await panelElegirCuentaGoogleAds(id)) } catch (e) { setError(texto(e, 'No se pudo elegir')); setEligiendo(false) }
  }

  if (!cuentas && !error) return <Cargando forma="pagina" texto="Buscando tus cuentas" />
  return (
    <section style={{ ...tarjeta, maxWidth: 640 }}>
      {error && <p role="alert" style={aviso}>{error}</p>}
      {cuentas && cuentas.length > 0 ? (
        <>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>¿Con qué cuenta vas a anunciar?</h2>
          <ul style={{ listStyle: 'none', margin: '14px 0 0', padding: 0, display: 'grid', gap: 10 }}>
            {cuentas.map((c) => (
              <li key={c.customerId}>
                <button type="button" disabled={eligiendo} onClick={() => elegir(c.customerId)} style={{ ...secundario, width: '100%', justifyContent: 'space-between', textAlign: 'left', padding: '12px 16px' }}>
                  <span style={{ overflowWrap: 'anywhere' }}>{c.nombre}</span>
                  <span style={{ ...suave, whiteSpace: 'nowrap' }}>{c.dePrueba ? 'de prueba, ' : ''}{c.moneda}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {cuentas && (
            <>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Ese correo no tiene una cuenta de Google Ads activa</h2>
              <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.6 }}>
                <a href={CREAR_CUENTA} target="_blank" rel="noreferrer" style={enlace}>Creala en Google</a>, cargá tu forma de pago y volvé acá.
              </p>
            </>
          )}
          <button type="button" onClick={() => { setCuentas(null); setError(null); void buscar() }} style={{ ...primario, marginTop: 16 }}>Buscar de nuevo</button>
        </>
      )}
    </section>
  )
}

// ── Los anuncios ─────────────────────────────────────────────────────────────

function Anuncios({ moneda, disponible }: { moneda: string; disponible: boolean }) {
  const [anuncios, setAnuncios] = useState<ApiAnuncioGoogle[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)

  const cargar = useCallback(
    () => panelAnunciosGoogle().then((r) => { setError(null); setAnuncios(r.anuncios) }).catch((e) => setError(texto(e, 'No pudimos cargar tus anuncios'))),
    [],
  )
  useEffect(() => { void cargar() }, [cargar])

  const nuevo = disponible && (
    <button type="button" data-ayuda="turismo-nuevo-anuncio" onClick={() => setCreando(true)} style={primario}>
      <Plus size={17} aria-hidden="true" /> Crear anuncio
    </button>
  )

  return (
    <>
      <Titulo>{!!anuncios?.length && nuevo}</Titulo>
      {!disponible && <p style={{ ...suave, margin: '0 0 16px' }}>Sin el plan Avanzado podés pausar tus anuncios, pero no crear ni reanudar.</p>}
      {error && (
        <p role="alert" style={aviso}>{error} <button type="button" onClick={() => void cargar()} style={{ ...plano, minHeight: 0 }}>Reintentar</button></p>
      )}
      {!anuncios ? (
        !error && <Cargando forma="pagina" texto="Buscando tus anuncios" />
      ) : anuncios.length === 0 ? (
        <div style={{ background: 'var(--color-surface)', border: '1px dashed var(--color-border-strong)', borderRadius: 16, padding: '48px 24px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: 16 }}>Empezá por el destino que más te piden</p>
          <p style={{ ...suave, margin: '6px auto 18px', maxWidth: 420 }}>Un anuncio por destino rinde más que uno para todo: quien busca ese viaje cae justo en esa página.</p>
          {nuevo}
        </div>
      ) : (
        <>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 14 }}>
            {anuncios.map((a) => <Anuncio key={a.id} a={a} moneda={moneda} disponible={disponible} onCambio={cargar} />)}
          </ul>
          <p style={{ ...suave, marginTop: 14, fontSize: 13 }}>
            Son los últimos 30 días. Google puede tardar unas horas en sumar lo de hoy. Un contacto es quien llegó por un anuncio y tocó Llamar o WhatsApp.
          </p>
        </>
      )}
      {creando && <NuevoAnuncio moneda={moneda} conAnuncio={(anuncios ?? []).map((a) => a.productId)} onCerrar={() => setCreando(false)} onCreado={() => { setCreando(false); void cargar() }} />}
    </>
  )
}

function Anuncio({ a, moneda, disponible, onCambio }: { a: ApiAnuncioGoogle; moneda: string; disponible: boolean; onCambio: () => Promise<void> }) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [monto, setMonto] = useState<string | null>(null)
  const prendido = a.estado === 'prendido'
  const nuevo = monto === null ? null : leerMonto(monto)

  const cambiar = async (cambio: { estado?: 'prendido' | 'pausado'; presupuestoDiario?: number }) => {
    setGuardando(true)
    setError(null)
    try {
      await panelCambiarAnuncioGoogle(a.id, cambio)
      await onCambio()
      setMonto(null)
    } catch (e) {
      setError(texto(e, 'No se pudo cambiar'))
    } finally {
      setGuardando(false)
    }
  }

  const datos = [
    ['Gastaste', plata(a.gasto, moneda)], ['Lo vieron', a.vistas.toLocaleString('es-AR')], ['Lo tocaron', a.clics.toLocaleString('es-AR')], ['Contactos', a.contactos.toLocaleString('es-AR')],
    ...(a.contactos > 0 && a.gasto > 0 ? [['Cada contacto', plata(a.gasto / a.contactos, moneda)]] : []),
  ]
  const alerta = a.aviso ?? (!a.publicado && prendido ? 'Este destino ya no está en tu página, y el anuncio sigue gastando. Pausalo.' : null)

  return (
    <li style={tarjeta}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, overflowWrap: 'anywhere' }}>{a.destino}</h2>
          <p style={{ ...suave, margin: '2px 0 0' }}>{prendido ? `Prendido, ${plata(a.presupuestoDiario, moneda)} por día` : 'Pausado, no gasta'}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {disponible && monto === null && <button type="button" disabled={guardando} onClick={() => setMonto(String(a.presupuestoDiario))} style={secundario}>Cambiar presupuesto</button>}
          {(prendido || disponible) && (
            <button type="button" disabled={guardando} onClick={() => cambiar({ estado: prendido ? 'pausado' : 'prendido' })} style={secundario}>{prendido ? 'Pausar' : 'Reanudar'}</button>
          )}
        </div>
      </div>

      {monto !== null && (
        <form onSubmit={(e) => { e.preventDefault(); if (nuevo) void cambiar({ presupuestoDiario: nuevo }) }} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 14 }}>
          <input aria-label="Presupuesto por día" inputMode="numeric" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} style={{ ...campo, width: 150 }} />
          <button type="submit" disabled={guardando || !nuevo} style={{ ...primario, opacity: guardando || !nuevo ? 0.6 : 1 }}>{guardando ? 'Guardando' : 'Guardar'}</button>
          <button type="button" disabled={guardando} onClick={() => setMonto(null)} style={secundario}>Cancelar</button>
          {nuevo && <span style={suave}>Hasta {plata(topeDelMes(nuevo), moneda)} por mes.</span>}
        </form>
      )}

      {alerta && <p style={{ margin: '12px 0 0', fontSize: 14.5, lineHeight: 1.5 }}>{alerta}</p>}
      {error && <p role="alert" style={{ margin: '12px 0 0', fontSize: 14, color: 'var(--chip-error-fg)' }}>{error}</p>}

      <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 14, margin: '16px 0 0', paddingTop: 14, borderTop: '1px solid var(--color-border)' }}>
        {datos.map(([nombre, valor]) => (
          <div key={nombre}>
            <dt style={{ ...suave, fontSize: 13 }}>{nombre}</dt>
            <dd style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{valor}</dd>
          </div>
        ))}
      </dl>
    </li>
  )
}
