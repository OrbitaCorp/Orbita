import { useCallback, useEffect, useMemo, useState } from 'react'
import { platformApi, PlatformApiError, type WaBotEmpresa, type WaSocio } from '@/lib/platform/api'
import { useConexionIntegrada } from '@/modules/ventas/panel/mensajes/whatsapp/useConexionIntegrada'
import { Card, Chip, ConfirmModal, Loader, ErrorBox, btnGhost, btnGhostSm, btnPrimary, inputStyle } from './ui'
import { AVISO_RETOMO, BandejaWhatsapp } from './BandejaWhatsapp'
import { CaptacionWhatsapp } from './CaptacionWhatsapp'
import { Cuenta } from './contenidoUi'
import type { CharlaPedida } from './avisos/datos'

// Marketing → WhatsApp: el número de WhatsApp de Órbita y Orbi atendiéndolo (apps/api/src/marketing/whatsapp-ventas).
//
// - El número se conecta desde acá con la incorporación de Meta, con coexistencia: sigue andando en la app WhatsApp
//   Business del celular, y lo que el equipo escribe desde ahí calla al bot en esa charla.
// - A los clientes les contesta igual que el bot de ventas de Instagram (mismos textos).
// - A los socios (su número en la lista) les contesta con los datos internos de Órbita. Meta no deja sumar el número a
//   un grupo que ya existe, así que cada socio le escribe por privado.
// - Con «Crear tiendas por WhatsApp» (altaActiva) cualquiera arma su tienda en la charla, con días de prueba gratis
//   (docs/producto/ALTA-POR-WHATSAPP.md). Necesita la atención a clientes prendida.

type Form = { activo: boolean; usarIa: boolean; altaActiva: boolean; duenosActivo: boolean; correosAviso: string; sociosActivo: boolean; socios: WaSocio[]; numerosTurismo: WaSocio[] }

const aForm = (b: WaBotEmpresa): Form => ({
  activo: b.activo,
  usarIa: b.usarIa,
  altaActiva: b.altaActiva ?? false,
  duenosActivo: b.duenosActivo ?? false,
  correosAviso: b.correosAviso.join(', '),
  sociosActivo: b.sociosActivo,
  socios: b.socios.map((s) => ({ ...s, numero: `+${s.numero}` })),
  numerosTurismo: (b.numerosTurismo ?? []).map((s) => ({ ...s, numero: `+${s.numero}` })),
})
const fecha = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dia = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })

/** En qué anda la tienda: pagó, sigue en la prueba (hasta cuándo) o ya se le venció sin pagar (lo único que pide mirar). */
function estadoDeTienda(t: { pago: boolean; venceAt: string | null; estado: string | null }): { texto: string; tono: 'green' | 'amber' | 'gray' } {
  if (t.pago) return { texto: 'Pagó', tono: 'green' }
  if (t.estado === 'SUSPENDED' || t.estado === 'CANCELED') return { texto: 'Pausada, no pagó', tono: 'amber' }
  if (!t.venceAt) return { texto: 'Sin suscripción', tono: 'gray' }
  return new Date(t.venceAt).getTime() < Date.now() ? { texto: `Prueba vencida el ${dia(t.venceAt)}`, tono: 'amber' } : { texto: `En prueba hasta el ${dia(t.venceAt)}`, tono: 'gray' }
}

function Interruptor({ marcado, onChange, texto, detalle, deshabilitado }: { marcado: boolean; onChange: (v: boolean) => void; texto: string; detalle?: string; deshabilitado?: boolean }) {
  return (
    <label className="mk-ajuste" data-apagado={deshabilitado ? '' : undefined}>
      <span><b>{texto}</b>{detalle && <small>{detalle}</small>}</span>
      <input type="checkbox" checked={marcado} disabled={deshabilitado} onChange={(e) => onChange(e.target.checked)} className="mk-llave" />
    </label>
  )
}

export function WhatsappEmpresa({ permitido, puedeEditarSocios, pedida = null }: { permitido: boolean; puedeEditarSocios: boolean; pedida?: CharlaPedida | null }) {
  const [bot, setBot] = useState<WaBotEmpresa | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)
  const [desconectar, setDesconectar] = useState(false)
  const [reactivando, setReactivando] = useState<string | null>(null)

  const cargar = useCallback(() => {
    platformApi.waBot()
      .then((b) => { if (b) { setBot(b); setForm(aForm(b)) } else setError('No se encontró el negocio de la empresa.') })
      .catch((e) => setError(e instanceof PlatformApiError ? e.message : 'No se pudo cargar WhatsApp.'))
  }, [])
  useEffect(cargar, [cargar])

  const conexion = useConexionIntegrada({
    activo: !!bot && !bot.conexion.conectado && permitido,
    guardar: (r) => platformApi.waConectar(r),
    onConectado: () => { setMensaje({ ok: true, texto: 'Número conectado. Sigue andando en la app del celular.' }); cargar() },
  })

  const hayCambios = useMemo(() => !!bot && !!form && JSON.stringify(aForm(bot)) !== JSON.stringify(form), [bot, form])
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f))
  const setTurismo = (i: number, cambio: Partial<WaSocio>) => setForm((f) => (f ? { ...f, numerosTurismo: f.numerosTurismo.map((s, j) => (j === i ? { ...s, ...cambio } : s)) } : f))
  const setSocio = (i: number, cambio: Partial<WaSocio>) => setForm((f) => (f ? { ...f, socios: f.socios.map((s, j) => (j === i ? { ...s, ...cambio } : s)) } : f))

  async function guardar() {
    if (!form || guardando) return
    setGuardando(true)
    setMensaje(null)
    try {
      const b = await platformApi.waGuardarBot({
        activo: form.activo,
        usarIa: form.usarIa,
        // Sin la atención a clientes no hay quién arme la tienda: se guarda apagado.
        altaActiva: form.activo && form.altaActiva,
        ...(bot?.duenosActivo !== undefined ? { duenosActivo: form.duenosActivo } : {}),
        correosAviso: form.correosAviso.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean),
        sociosActivo: form.sociosActivo,
        socios: form.socios.filter((s) => s.numero.trim()).map((s) => ({ nombre: s.nombre.trim(), numero: s.numero.trim() })),
        // Una API anterior a la lista de turismo no la manda: sin ella no se guarda.
        ...(bot?.numerosTurismo !== undefined
          ? { numerosTurismo: form.numerosTurismo.filter((s) => s.numero.trim()).map((s) => ({ nombre: s.nombre.trim(), numero: s.numero.trim() })) }
          : {}),
      })
      setBot(b)
      setForm(aForm(b))
      const partes = [b.activo && 'atiende a los clientes', b.altaActiva && 'crea tiendas', b.duenosActivo && 'atiende a los dueños', b.sociosActivo && 'contesta a los socios'].filter(Boolean)
      setMensaje({ ok: true, texto: partes.length ? `Guardado. Orbi ${partes.join(' y ')}.` : 'Guardado. Orbi está apagado en este número.' })
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof PlatformApiError ? e.message : 'No se pudo guardar.' })
    } finally {
      setGuardando(false)
    }
  }

  async function reactivar(id: string) {
    setReactivando(id)
    try {
      const { retomo } = await platformApi.waReactivarBot(id)
      if (retomo) setMensaje({ ok: retomo !== 'fallo', texto: AVISO_RETOMO[retomo] })
      setBot((b) => (b ? { ...b, charlasDelEquipo: b.charlasDelEquipo.filter((c) => c.id !== id) } : b))
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof PlatformApiError ? e.message : 'No se pudo volver a poner a Orbi.' })
    } finally {
      setReactivando(null)
    }
  }

  if (error) return <Card title="WhatsApp"><ErrorBox msg={error} /></Card>
  if (!bot || !form) return <Card title="WhatsApp"><Loader /></Card>

  const deshabilitado = !permitido
  // Los socios ven cobros e ingresos: esa parte la cambia solo un superadmin (la API también lo controla).
  const sociosBloqueados = !permitido || !puedeEditarSocios
  const conectado = bot.conexion.conectado

  return (
    <>
      {bot.conexion.conectado ? (
        <Cuenta
          titulo="Número de la empresa"
          nombre={bot.conexion.numero ?? 'Número conectado'}
          acciones={permitido && <button type="button" onClick={() => setDesconectar(true)} className="ds-hover" style={btnGhostSm}>Desconectar</button>}
        >
          <p>Conectado el {fecha(bot.conexion.desde)} · sigue andando en la app del celular</p>
        </Cuenta>
      ) : (
        <Card title="Número de la empresa">
          <div className="sa-formulario mk-angosta">
            <p className="sa-parrafo">
              Conectá el número con la cuenta de Facebook que administra el WhatsApp Business de la empresa. En la ventana de Meta elegí
              «Conectar la app WhatsApp Business existente»: el número sigue andando en el celular y lo que escriban desde ahí también se ve acá.
            </p>
            {permitido && (
              <div className="sa-varios">
                <button type="button" onClick={conexion.conectar} disabled={conexion.estado !== 'libre'} style={btnPrimary}>
                  {conexion.estado === 'meta' ? 'Esperando a Meta…' : conexion.estado === 'guardando' ? 'Conectando…' : 'Conectar el número'}
                </button>
                {conexion.estado === 'meta' && <button type="button" onClick={conexion.cancelar} className="ds-hover" style={btnGhost}>Cancelar</button>}
              </div>
            )}
            {conexion.error && <ErrorBox msg={conexion.error} />}
            {conexion.aviso && <div role="status" className="sa-aviso" data-tono="amber"><span>{conexion.aviso}</span></div>}
          </div>
        </Card>
      )}

      {/* La bandeja tiene las charlas de los socios (datos internos): solo superadmin, igual que la lista de socios. */}
      {conectado && puedeEditarSocios && <BandejaWhatsapp onCambioBot={cargar} pedida={pedida} />}

      {conectado && (
        <Card title="Charlas en manos del equipo" subtitle="Se responden desde la app del celular. Orbi vuelve solo si la persona escribe 12 horas después del último mensaje del equipo (es otra consulta), o antes si tocás «Volver a Orbi».">
          {bot.charlasDelEquipo.length === 0 ? (
            <p className="sa-nota">Ninguna.</p>
          ) : (
            <div role="list" className="sa-renglones">
              {bot.charlasDelEquipo.map((c) => (
                <div key={c.id} role="listitem" className="sa-renglon mk-renglon mk-del-equipo">
                  <div>
                    <b>{c.nombre}{c.telefono && <span> · +{c.telefono}</span>}</b>
                    {c.ultimoMensaje && <p>«{c.ultimoMensaje}»</p>}
                    <small>
                      {c.estado === 'DERIVADO' ? 'Espera al equipo' : c.estado === 'OFF' ? 'IA pausada manualmente' : 'Contestó alguien del equipo'}{c.motivo ? ` · ${c.motivo}` : ''}{c.desde ? ` · ${fecha(c.desde)}` : ''}
                    </small>
                  </div>
                  {permitido && (
                    <button type="button" onClick={() => reactivar(c.id)} disabled={reactivando === c.id} className="ds-hover" style={btnGhostSm}>
                      {reactivando === c.id ? 'Volviendo…' : 'Volver a Orbi'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {conectado && (
        <Card title="Orbi en este número">
          <div className="mk-ajustes">
            <div>
              <h3 className="sa-subtitulo">Clientes</h3>
              <Interruptor
                marcado={form.activo} onChange={(v) => set('activo', v)} deshabilitado={deshabilitado}
                texto="Atender a quien escribe"
                detalle="Igual que en Instagram: cómo funciona, precios, la demo, empezar y hablar con alguien, con botones. Si alguien del equipo contesta desde el celular, Orbi se calla en esa charla."
              />
              {form.activo && (
                <div className="mk-dentro">
                  <Interruptor
                    marcado={form.usarIa} onChange={(v) => set('usarIa', v)} deshabilitado={deshabilitado}
                    texto="Contestar las preguntas sueltas con IA"
                    detalle="Solo con lo que dice la web de Órbita. Si no sabe, no inventa: le avisa al equipo."
                  />
                  {/* Una API anterior al alta por WhatsApp no manda `alta`: sin ella el interruptor no se guardaría. */}
                  {bot.alta !== undefined && <Interruptor
                    marcado={form.altaActiva} onChange={(v) => set('altaActiva', v)} deshabilitado={deshabilitado}
                    texto="Crear tiendas por WhatsApp"
                    detalle={`Quien escribe «crear mi tienda» (o lo elige del menú) la arma en la charla: nombre, link, rubro, carrito o catálogo y email. Queda publicada con ${bot.alta?.dias ?? 25} días gratis, sin tarjeta; desde el primer mensaje se le dice cuánto sale después. Recibe el link para elegir su contraseña: nunca se escribe en el chat.`}
                  />}
                </div>
              )}
              {bot.duenosActivo !== undefined && <Interruptor
                marcado={form.duenosActivo} onChange={(v) => set('duenosActivo', v)} deshabilitado={deshabilitado}
                texto="Los dueños manejan su tienda por acá"
                detalle="Quien vinculó su número (desde el Inicio del panel, o al crear su tienda por WhatsApp) le escribe a este número para cargar productos con fotos, cambiar precios, stock, descuentos y cupones, ver pedidos o importar un Excel. Cada cambio lo confirma con un botón. Solo con el plan Avanzado o en los días de prueba: al resto Orbi le explica que es del Avanzado. Un socio con una tienda vinculada habla con su tienda, no con las respuestas de socios."
              />}
              <p className="sa-nota">
                En los últimos 7 días respondió {bot.resumen.respuestasUltimos7Dias} {bot.resumen.respuestasUltimos7Dias === 1 ? 'mensaje' : 'mensajes'} a clientes
              </p>
              {(bot.activo || bot.sociosActivo || bot.duenosActivo) && bot.prendidoConOtroNumero && (
                <div role="status" className="sa-aviso" data-tono="amber"><span>Lo prendiste con otro número, así que no está contestando en el conectado. Guardá para que lo atienda.</span></div>
              )}
            </div>

            {bot.numerosTurismo !== undefined && (
              <div>
                <h3 className="sa-subtitulo">Traslados</h3>
                <p className="sa-nota">
                  Cuando escribe uno de estos números, Orbi no le ofrece una tienda: le presenta la página de traslados (destinos con fotos y consulta por WhatsApp) y se la arma en la charla. No hace falta cargar a todos: a quien nombra «traslados», «taxi», «remís», «chofer», «combi» o «excursiones» lo reconoce solo. Necesita «Crear tiendas por WhatsApp» prendido y Traslados habilitado en el alta (Wizard); si no, el pedido pasa al equipo.
                </p>
                <div className="mk-numeros-lista">
                  {form.numerosTurismo.map((s, i) => (
                    <div key={i} className="mk-numero">
                      <input aria-label={`Nombre del contacto de turismo ${i + 1}`} placeholder="Agencia o persona" value={s.nombre} onChange={(e) => setTurismo(i, { nombre: e.target.value.slice(0, 60) })} disabled={deshabilitado} className="ds-field" style={inputStyle} />
                      <input aria-label={`Número de turismo ${i + 1}`} placeholder="+54 9 3757 123456" inputMode="tel" value={s.numero} onChange={(e) => setTurismo(i, { numero: e.target.value.slice(0, 30) })} disabled={deshabilitado} className="ds-field" style={inputStyle} />
                      {!deshabilitado && <button type="button" onClick={() => set('numerosTurismo', form.numerosTurismo.filter((_, j) => j !== i))} className="mk-texto">Quitar</button>}
                    </div>
                  ))}
                  {!deshabilitado && form.numerosTurismo.length < 50 && (
                    <button type="button" onClick={() => set('numerosTurismo', [...form.numerosTurismo, { nombre: '', numero: '' }])} className="ds-hover" style={btnGhostSm}>Agregar número</button>
                  )}
                </div>
              </div>
            )}

            <div>
              <h3 className="sa-subtitulo">Socios</h3>
              <Interruptor
                marcado={form.sociosActivo} onChange={(v) => set('sociosActivo', v)} deshabilitado={sociosBloqueados}
                texto="Contestarles con los datos de Órbita"
                detalle="Cuando escribe uno de estos números, Orbi responde con métricas, negocios registrados, suscripciones y cobros, los datos de una tienda y las charlas del bot. Solo lee: no cambia nada."
              />
              <div className="mk-numeros-lista">
                {form.socios.map((s, i) => (
                  <div key={i} className="mk-numero">
                    <input aria-label={`Nombre del socio ${i + 1}`} placeholder="Nombre" value={s.nombre} onChange={(e) => setSocio(i, { nombre: e.target.value.slice(0, 60) })} disabled={sociosBloqueados} className="ds-field" style={inputStyle} />
                    <input aria-label={`Número del socio ${i + 1}`} placeholder="+54 9 3757 123456" inputMode="tel" value={s.numero} onChange={(e) => setSocio(i, { numero: e.target.value.slice(0, 30) })} disabled={sociosBloqueados} className="ds-field" style={inputStyle} />
                    {!sociosBloqueados && <button type="button" onClick={() => set('socios', form.socios.filter((_, j) => j !== i))} className="mk-texto">Quitar</button>}
                  </div>
                ))}
                {!sociosBloqueados && form.socios.length < 10 && (
                  <button type="button" onClick={() => set('socios', [...form.socios, { nombre: '', numero: '' }])} className="ds-hover" style={btnGhostSm}>Agregar socio</button>
                )}
              </div>
              {permitido && !puedeEditarSocios && <p className="sa-nota" style={{ marginTop: 10 }}>Solo un superadmin puede cambiar esta parte.</p>}
              <p className="sa-nota" style={{ marginTop: 10 }}>
                Con código de país, como figura en WhatsApp. Le escriben por privado al número de la empresa: WhatsApp no deja sumar un número conectado a un grupo que ya existe.
              </p>
            </div>

            <div>
              <h3 className="sa-subtitulo">Aviso al equipo</h3>
              <label className="mk-campo">
                <span>Correos que reciben un aviso cuando un cliente pide una persona o Orbi no sabe qué responder</span>
                <input value={form.correosAviso} onChange={(e) => set('correosAviso', e.target.value)} disabled={deshabilitado} placeholder="nombre@orbita-corp.com" className="ds-field" style={{ ...inputStyle, width: '100%' }} />
              </label>
            </div>

            {permitido && (
              <div className="mk-guardar">
                <button type="button" onClick={guardar} disabled={!hayCambios || guardando} style={btnPrimary}>
                  {guardando ? 'Guardando…' : 'Guardar'}
                </button>
                {hayCambios && !guardando && <span data-tono="amber">Tenés cambios sin guardar</span>}
                {mensaje && <span role="status" data-tono={mensaje.ok ? 'green' : 'red'}>{mensaje.texto}</span>}
              </div>
            )}
          </div>
        </Card>
      )}

      {conectado && bot.alta && (bot.altaActiva || bot.alta.tiendas.length > 0) && (
        <Card
          title="Tiendas creadas por WhatsApp"
          subtitle={`Últimos 30 días: ${bot.alta.ultimos30Dias.empezadas} ${bot.alta.ultimos30Dias.empezadas === 1 ? 'empezó' : 'empezaron'}, ${bot.alta.ultimos30Dias.creadas} ${bot.alta.ultimos30Dias.creadas === 1 ? 'creada' : 'creadas'}, ${bot.alta.ultimos30Dias.canceladas} ${bot.alta.ultimos30Dias.canceladas === 1 ? 'dejó' : 'dejaron'} a mitad${bot.alta.ultimos30Dias.enCurso ? `, ${bot.alta.ultimos30Dias.enCurso} en curso` : ''}.`}
        >
          {bot.alta.tiendas.length === 0 ? (
            <p className="sa-nota">Todavía ninguna.</p>
          ) : (
            <div role="list" className="sa-renglones">
              {bot.alta.tiendas.map((t, i) => {
                const e = estadoDeTienda(t)
                return (
                <div key={`${t.telefono}-${i}`} role="listitem" className="sa-renglon mk-renglon mk-tienda-wa">
                  <div>
                    <b>{t.nombre || 'Sin nombre'}</b>
                    <small>
                      {t.url && <><a href={t.url} target="_blank" rel="noreferrer" className="sa-link">{t.url.replace(/^https:\/\//, '')}</a> · </>}
                      +{t.telefono}{t.creadaAt ? ` · creada el ${dia(t.creadaAt)}` : ''}
                    </small>
                  </div>
                  <Chip text={e.texto} tone={e.tono} dot />
                </div>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {conectado && puedeEditarSocios && <CaptacionWhatsapp />}

      {desconectar && (
        <ConfirmModal
          title="Desconectar el número"
          body="Orbi deja de atender el WhatsApp de la empresa y se borra el acceso guardado. El número sigue andando normal en la app del celular."
          confirmLabel="Desconectar"
          onCancel={() => setDesconectar(false)}
          onConfirm={async () => { await platformApi.waDesconectar(); setDesconectar(false); cargar() }}
        />
      )}
    </>
  )
}
