import { useCallback, useEffect, useState } from 'react'
import { Plus, Copy, Check, Mail, Loader2, X } from 'lucide-react'
import {
  platformApi,
  type DiscountCodeEstado,
} from '@/lib/platform/api'
import { Toast, type ToastVariant } from '@/design-system/components/Toast'
import {
  useFetch, Card, Table, Chip, Loader, ErrorBox, Empty, PageHeader, Renglon,
  ModalShell, Field, ConfirmModal, money, date, dateTime,
  btnGhost, btnPrimary, inputStyle,
} from './ui'

// Códigos de descuento que Órbita le hace a un negocio sobre SU suscripción,
// para cerrar un trato puntual. El descuento se aplica en el checkout del
// wizard (ver subscriptions.service.ts) y queda registrado quién lo usó.

const TONO_ESTADO: Record<DiscountCodeEstado, 'green' | 'gray' | 'amber' | 'red'> = {
  ACTIVO: 'green',
  DESACTIVADO: 'gray',
  VENCIDO: 'gray',
  AGOTADO: 'gray',
}
const LABEL_ESTADO: Record<DiscountCodeEstado, string> = {
  ACTIVO: 'Activo',
  DESACTIVADO: 'Desactivado',
  VENCIDO: 'Vencido',
  AGOTADO: 'Agotado',
}

type Aviso = { variant: ToastVariant; title: string; description?: string }

export function TabDescuentos() {
  const [reloadKey, setReloadKey] = useState(0)
  const [creando, setCreando] = useState(false)
  const [detalleId, setDetalleId] = useState<string | null>(null)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const { data, error } = useFetch(() => platformApi.discountCodes(), [reloadKey])
  const recargar = useCallback(() => setReloadKey((k) => k + 1), [])

  // Los usos NO suben desde esta pantalla: suben cuando alguien canjea el
  // codigo en el alta. Sin esto, el contador quedaba clavado en lo que habia
  // al abrir la seccion y habia que recargar a mano para enterarse.
  //
  // Se refresca al volver a la pestaña y cada 30s, pero solo con la pestaña
  // visible: en segundo plano no hay nadie mirando y seria pegarle a la API al
  // pedo. `useFetch` no borra los datos viejos mientras recarga, asi que el
  // refresco es invisible (no parpadea la tabla).
  useEffect(() => {
    const refrescarSiVisible = () => {
      if (document.visibilityState === 'visible') recargar()
    }
    const timer = setInterval(refrescarSiVisible, 30_000)
    window.addEventListener('focus', refrescarSiVisible)
    document.addEventListener('visibilitychange', refrescarSiVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refrescarSiVisible)
      document.removeEventListener('visibilitychange', refrescarSiVisible)
    }
  }, [recargar])

  // Los avisos de exito se van solos; los de error se quedan hasta que el
  // admin los cierre, porque suelen pedir que haga algo.
  useEffect(() => {
    if (!aviso || aviso.variant === 'error') return
    const t = setTimeout(() => setAviso(null), 4500)
    return () => clearTimeout(t)
  }, [aviso])

  return (
    <div className="sa-pantalla">
      <PageHeader
        title="Códigos de descuento"
        accion="flota"
        subtitle="Rebajan la suscripción a Órbita. Se escriben al pagar, en el último paso del alta."
        action={
          <button onClick={() => setCreando(true)} className="ds-hover" style={btnPrimary}>
            <Plus size={16} strokeWidth={2} /> Nuevo código
          </button>
        }
      />

      {error ? (
        <ErrorBox msg="No se pudieron cargar los códigos de descuento." />
      ) : !data ? (
        <Loader />
      ) : data.length === 0 ? (
        <Card>
          <Empty text="Todavía no creaste ningún código. Con el botón de arriba armás el primero." />
        </Card>
      ) : (
        <div className="co-lista co-codigos">
          <Card noPad>
            <Table
              head={['Código', 'Descuento', 'Usos', 'Estado', 'Vence', 'Para qué', 'Creado por']}
              alignRight={[1, 2]}
              rows={data.map((c) => ({
                key: c.id,
                onClick: () => setDetalleId(c.id),
                movil: {
                  titulo: c.estado === 'ACTIVO' ? <span className="co-fila-codigo">{c.code}</span> : <span className="sa-varios"><span className="co-fila-codigo" data-quieto="">{c.code}</span><Chip text={LABEL_ESTADO[c.estado]} tone={TONO_ESTADO[c.estado]} dot /></span>,
                  detalle: [`${c.maxUses === null ? `${c.usedCount} ${c.usedCount === 1 ? 'uso' : 'usos'}, sin tope` : `${c.usedCount} de ${c.maxUses} ${c.maxUses === 1 ? 'uso' : 'usos'}`} · ${c.expiresAt ? `vence el ${date(c.expiresAt)}` : 'sin vencimiento'}`, c.note],
                  derecha: <strong className="sa-monto">{c.percentOff}%</strong>,
                },
                cells: [
                  <span key="c" className="co-codigo" data-quieto={c.estado === 'ACTIVO' ? undefined : ''}><b>{c.code}</b><CopiarEnLaFila code={c.code} /></span>,
                  <span key="p" className="co-rebaja">{c.percentOff}%</span>,
                  <Usos key="u" usados={c.usedCount} tope={c.maxUses} />,
                  <Chip key="e" text={LABEL_ESTADO[c.estado]} tone={TONO_ESTADO[c.estado]} dot />,
                  c.expiresAt ? date(c.expiresAt) : <span key="v" className="sa-apagado">Sin vencimiento</span>,
                  c.note ? <span key="n" className="sa-columna-texto">{c.note}</span> : <span key="n" className="sa-apagado">-</span>,
                  <span key="cb" style={{ whiteSpace: 'nowrap' }}>{c.createdBy ?? '-'}</span>,
                ],
              }))}
            />
          </Card>
        </div>
      )}

      {creando && (
        <ModalNuevoCodigo
          onClose={() => setCreando(false)}
          onCreado={(code) => {
            setCreando(false)
            recargar()
            setAviso({ variant: 'success', title: `Código ${code} creado` })
          }}
        />
      )}
      {detalleId && (
        <ModalDetalle
          id={detalleId}
          onClose={() => setDetalleId(null)}
          onCambio={recargar}
          onAviso={setAviso}
        />
      )}

      {aviso && (
        <div className="sa-flotante">
          <Toast variant={aviso.variant} title={aviso.title} description={aviso.description} onClose={() => setAviso(null)} />
        </div>
      )}
    </div>
  )
}

// "3 de 10" dice mucho más que un número suelto: se ve de una cuánto queda.
function Usos({ usados, tope }: { usados: number; tope: number | null }) {
  return (
    <span className="sa-numero" style={{ whiteSpace: 'nowrap' }}>
      {usados}
      <span className="sa-apagado">{tope === null ? ' / sin tope' : ` / ${tope}`}</span>
    </span>
  )
}

/** Copia el código y avisa por un momento que ya está. */
function useCopiar() {
  const [copiado, setCopiado] = useState(false)
  async function copiar(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1500)
    } catch {
      /* si el navegador lo bloquea, el código igual está a la vista */
    }
  }
  return { copiado, copiar }
}

// Copiar es lo que más se hace con un código: no hace falta abrirlo para eso.
function CopiarEnLaFila({ code }: { code: string }) {
  const { copiado, copiar } = useCopiar()
  return (
    <button
      type="button"
      className="co-copiar"
      data-hecho={copiado ? '' : undefined}
      title={copiado ? 'Copiado' : 'Copiar código'}
      aria-label={copiado ? `Código ${code} copiado` : `Copiar el código ${code}`}
      onClick={(e) => { e.stopPropagation(); void copiar(code) }}
    >
      {copiado ? <Check size={16} strokeWidth={2.2} aria-hidden="true" /> : <Copy size={15} strokeWidth={1.9} aria-hidden="true" />}
    </button>
  )
}

function ModalNuevoCodigo({ onClose, onCreado }: { onClose: () => void; onCreado: (code: string) => void }) {
  // Mercado Pago no cobra por debajo de un minimo, asi que hay un techo real
  // para el porcentaje. Se consulta para poder avisarlo MIENTRAS se escribe:
  // enterarse al guardar (o peor, cuando el dueño va a pagar) es tardisimo.
  const { data: limites } = useFetch(() => platformApi.discountLimits(), [])
  const [code, setCode] = useState('')
  const [percentOff, setPercentOff] = useState('20')
  const [sinTope, setSinTope] = useState(false)
  const [maxUses, setMaxUses] = useState('1')
  const [expiresAt, setExpiresAt] = useState('')
  const [includeAvanzado, setIncludeAvanzado] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Por default, un código del 100% también regala el paquete Avanzado — el
  // admin lo puede destildar a mano, pero cada vez que el descuento VUELVE a
  // ser 100% se vuelve a tildar solo (no persigue al admin si lo destildó y
  // se quedó en 100%, solo se resetea al pasar por otro valor primero).
  useEffect(() => {
    if (Number(percentOff) === 100) setIncludeAvanzado(true)
  }, [percentOff])

  // El 100% queda SIEMPRE permitido aunque el plan valga lo mismo que el
  // minimo: esa alta no pasa por MP, crea el negocio con una cortesia.
  const pctActual = Number(percentOff)
  const sinDescuentosParciales = !!limites && limites.maxPercentOff < 1
  const excedeTope = !!limites && pctActual !== 100 && Number.isInteger(pctActual) && pctActual > limites.maxPercentOff
  // null mientras no se sepa el precio, o si el porcentaje todavia no es un
  // numero usable: mejor no mostrar nada que mostrar "$NaN".
  const precioResultante = !limites || !Number.isInteger(pctActual) || pctActual < 1 || pctActual > 100
    ? null
    : {
        antes: money(limites.amountBase),
        despues: pctActual === 100 ? 'Gratis' : money(Math.round(limites.amountBase * (1 - pctActual / 100) * 100) / 100),
      }
  const mensajeTope = !limites
    ? ''
    : sinDescuentosParciales
      ? `El plan cuesta $${limites.amountBase} y Mercado Pago no cobra menos de $${limites.minAmount}, así que hoy ningún descuento parcial se puede cobrar. Solo se puede crear uno del 100%.`
      : `Con ${pctActual}% el plan queda en $${Math.round(limites.amountBase * (1 - pctActual / 100) * 100) / 100} y Mercado Pago no cobra menos de $${limites.minAmount}. El máximo es ${limites.maxPercentOff}%, o 100% para regalarlo.`

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const pct = Number(percentOff)
    if (!code.trim()) { setError('Escribí el código.'); return }
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) { setError('El descuento tiene que ser un número entero entre 1 y 100.'); return }
    if (excedeTope) { setError(mensajeTope); return }
    if (!sinTope && (!Number.isInteger(Number(maxUses)) || Number(maxUses) < 1)) { setError('La cantidad de usos tiene que ser 1 o más.'); return }
    // Un código del 100% deja una cuenta de cortesía: la fecha acá ES el
    // período que va a tener esa cortesía (ver confirmAndCreate en el
    // backend), así que sin fecha quedaría abierta para siempre.
    if (pct === 100 && !expiresAt) { setError('Un código del 100% regala una cuenta gratis: poné hasta cuándo dura.'); return }

    setGuardando(true)
    try {
      await platformApi.createDiscountCode({
        code: code.trim(),
        percentOff: pct,
        maxUses: sinTope ? null : Number(maxUses),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        includesAdvancedAddon: pct === 100 ? includeAvanzado : false,
        note: note.trim() || null,
      })
      onCreado(code.trim().toUpperCase())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el código.')
      setGuardando(false)
    }
  }

  return (
    <ModalShell onClose={onClose} title="Nuevo código de descuento" ancho={500}>
      <form onSubmit={guardar} className="sa-formulario">
        <Field label="Código" hint="Lo que va a tipear el cliente al pagar. Se guarda en mayúsculas.">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="AMIGOS2026"
            autoCapitalize="characters"
            spellCheck={false}
            className="ds-field co-campo-codigo"
            style={inputStyle}
          />
        </Field>

        <Field label="Descuento" hint="Porcentaje sobre el precio de la suscripción, en cada cobro.">
          <div className="co-linea">
            <input
              type="number" min={1} max={100}
              value={percentOff}
              onChange={(e) => setPercentOff(e.target.value)}
              className="ds-field"
              style={{ ...inputStyle, width: 96 }}
            />
            <span className="co-queda" style={{ marginLeft: -6 }}>% menos</span>
            {/* El precio resultante, al lado y en vivo: el porcentaje solo no
                dice nada, lo que importa es en cuanto le queda la suscripcion
                al negocio. */}
            {precioResultante && (
              <span className="co-queda" data-mal={excedeTope ? '' : undefined}>
                <s>{precioResultante.antes}</s><strong>{precioResultante.despues}</strong> por período
              </span>
            )}
          </div>
        </Field>

        {/* Se pasó del techo que Mercado Pago puede cobrar. Se avisa acá y se
            bloquea el botón: si no, el código se crea igual y el que se come el
            error es el dueño, recién al apretar Pagar. */}
        {excedeTope && (
          <div className="sa-aviso" data-tono="red"><span>{mensajeTope}</span></div>
        )}

        {/* El 100% no es "un descuento más grande": cambia el alta entera (no
            pasa por Mercado Pago y regala una cuenta). Se avisa mientras se
            está por crear el código, no después. */}
        {Number(percentOff) === 100 && (
          <div className="sa-aviso" data-tono="amber">
            <span>
              Con 100% el alta es <strong>gratis</strong>: no pasa por Mercado Pago y el negocio queda con
              una licencia de cortesía. Cada uso disponible de este código regala una cuenta, así que
              limitá bien los usos y a quién se lo pasás. La fecha de <strong>&quot;Vence el&quot;</strong> de acá
              abajo pasa a ser obligatoria: es el período que va a tener esa cortesía.
            </span>
          </div>
        )}

        <div className="co-al-lado">
          <Field label="Cuántas veces se puede usar">
            <div className="co-linea">
              <input
                type="number" min={1}
                value={maxUses}
                disabled={sinTope}
                onChange={(e) => setMaxUses(e.target.value)}
                className="ds-field"
                style={{ ...inputStyle, width: 96, opacity: sinTope ? 0.5 : 1 }}
              />
              <label className="sa-tilde">
                <input type="checkbox" checked={sinTope} onChange={(e) => setSinTope(e.target.checked)} />
                Sin límite
              </label>
            </div>
          </Field>

          <Field
            label={pctActual === 100 ? 'Vence el' : 'Vence el (opcional)'}
            hint={pctActual === 100 ? 'Obligatorio con 100%: es el período de la cuenta de cortesía.' : 'Si lo dejás vacío, no vence nunca.'}
          >
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="ds-field"
              style={{ ...inputStyle, width: '100%', ...(pctActual === 100 && !expiresAt ? { borderColor: 'var(--color-error)' } : {}) }}
            />
          </Field>
        </div>

        {/* Solo tiene sentido junto con el 100%: en cualquier otro caso el
            código no regala ninguna cuenta, así que no hay addon que otorgar. */}
        {pctActual === 100 && (
          <label className="sa-tilde">
            <input type="checkbox" checked={includeAvanzado} onChange={(e) => setIncludeAvanzado(e.target.checked)} />
            Incluir el paquete Avanzado durante la cortesía
          </label>
        )}

        <Field label="Para qué es (opcional)" hint="Queda a la vista del equipo, para acordarse del trato.">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej: canje por difusión en redes"
            className="ds-field"
            style={inputStyle}
          />
        </Field>

        <div className="co-firme">
          {error && <ErrorBox msg={error} />}
          <div className="sa-acciones">
            <button type="button" onClick={onClose} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button
              type="submit"
              disabled={guardando || excedeTope || (pctActual === 100 && !expiresAt)}
              className="ds-hover"
              style={{ ...btnPrimary, ...(excedeTope || (pctActual === 100 && !expiresAt) ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}
            >
              {guardando ? 'Creando…' : 'Crear código'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  )
}

function ModalDetalle({ id, onClose, onCambio, onAviso }: {
  id: string
  onClose: () => void
  onCambio: () => void
  onAviso: (a: Aviso) => void
}) {
  const [reloadKey, setReloadKey] = useState(0)
  const [confirmando, setConfirmando] = useState(false)
  const { copiado, copiar } = useCopiar()
  const { data, error } = useFetch(() => platformApi.discountCode(id), [id, reloadKey])

  return (
    <>
      <ModalShell onClose={onClose} title={data ? `Código ${data.code}` : 'Código'} ancho={500}>
        {error ? (
          <ErrorBox msg="No se pudo cargar el código." />
        ) : !data ? (
          <Loader />
        ) : (
          <div className="sa-formulario">
            <div className="co-trato">
              <div>
                <strong>{data.percentOff}%</strong>
                <span>de descuento <Chip text={LABEL_ESTADO[data.estado]} tone={TONO_ESTADO[data.estado]} dot /></span>
              </div>
              {/* Un código que ya no sirve se puede copiar igual, pero no es lo que hay que hacer. */}
              <button type="button" onClick={() => void copiar(data.code)} className="ds-hover" style={data.estado === 'ACTIVO' ? btnPrimary : btnGhost}>
                {copiado ? <><Check size={16} aria-hidden="true" /> Copiado</> : <><Copy size={16} aria-hidden="true" /> Copiar código</>}
              </button>
            </div>

            <dl className="sa-datos" style={{ marginTop: 4 }}>
              <Dato label="Veces usado" valor={data.maxUses === null ? `${data.usedCount} (sin tope)` : `${data.usedCount} de ${data.maxUses}`} />
              <Dato label="Vence" valor={data.expiresAt ? date(data.expiresAt) : 'No vence'} />
              <Dato label="Creado" valor={data.createdBy ? `${date(data.createdAt)}, por ${data.createdBy}` : date(data.createdAt)} />
              {data.percentOff === 100 && (
                <Dato label="Incluye Avanzado" valor={data.includesAdvancedAddon ? 'Sí' : 'No'} />
              )}
            </dl>

            {data.note && (
              <p className="sa-parrafo">{data.note}</p>
            )}

            <div>
              <h4 className="sa-subtitulo">Quién lo usó</h4>
              {data.redemptions.length === 0 ? (
                <p className="sa-nota">Todavía no lo usó nadie.</p>
              ) : data.redemptions.map((r) => (
                <Renglon
                  key={r.id}
                  titulo={r.businessName ?? r.email}
                  detalle={<span className="co-suelto">{r.businessName && <span>{r.email}</span>}<span>{dateTime(r.createdAt)}</span></span>}
                  derecha={<span className="sa-apilado"><strong className="sa-monto">{money(r.amountFinal)}</strong><s className="sa-hora">{money(r.amountBase)}</s></span>}
                />
              ))}
            </div>

            <EnviarPorMail id={id} code={data.code} onAviso={onAviso} />

            <div className="sa-acciones">
              <button onClick={onClose} className="ds-hover" style={btnGhost}>Cerrar</button>
              {data.isActive ? (
                <button onClick={() => setConfirmando(true)} className="ds-hover" style={{ ...btnGhost, color: 'var(--color-error)', }}>
                  Desactivar
                </button>
              ) : (
                <button
                  onClick={async () => {
                    try {
                      await platformApi.updateDiscountCode(id, { isActive: true })
                      setReloadKey((k) => k + 1)
                      onCambio()
                      onAviso({ variant: 'success', title: `Código ${data.code} reactivado` })
                    } catch (err) {
                      onAviso({ variant: 'error', title: 'No se pudo reactivar', description: err instanceof Error ? err.message : undefined })
                    }
                  }}
                  className="ds-hover"
                  style={btnPrimary}
                >
                  Reactivar
                </button>
              )}
            </div>
          </div>
        )}
      </ModalShell>

      {confirmando && data && (
        <ConfirmModal
          title={`¿Desactivar el código ${data.code}?`}
          body="Deja de funcionar al instante para altas nuevas. Los negocios que ya lo usaron mantienen su precio con descuento."
          confirmLabel="Desactivar"
          onCancel={() => setConfirmando(false)}
          onConfirm={async () => {
            try {
              await platformApi.updateDiscountCode(id, { isActive: false })
              setConfirmando(false)
              setReloadKey((k) => k + 1)
              onCambio()
              onAviso({ variant: 'success', title: `Código ${data.code} desactivado` })
            } catch (err) {
              setConfirmando(false)
              onAviso({ variant: 'error', title: 'No se pudo desactivar', description: err instanceof Error ? err.message : undefined })
            }
          }}
        />
      )}
    </>
  )
}

function Dato({ label, valor }: { label: string; valor: string }) {
  return <div><dt>{label}</dt><dd>{valor}</dd></div>
}

// ─── Ofrecer el código por mail ───────────────────────────────────────────────
//
// Manda la plantilla "Oferta de código de descuento" (se puede previsualizar en
// Emails) a las casillas que se carguen acá. Los mails van uno por uno del lado
// del backend: si una casilla falla, las demás salen igual, y el aviso dice
// cuántas llegaron.
function EnviarPorMail({ id, code, onAviso }: { id: string; code: string; onAviso: (a: Aviso) => void }) {
  const [emails, setEmails] = useState<string[]>([])
  const [borrador, setBorrador] = useState('')
  const [saludo, setSaludo] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Se aceptan varios de una: pegar una lista separada por comas, espacios o
  // saltos de linea es la forma natural de cargar destinatarios.
  function agregar(texto: string) {
    const nuevos = texto
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes('@') && e.length > 3)
    if (nuevos.length === 0) return
    setEmails((prev) => [...new Set([...prev, ...nuevos])].slice(0, 25))
    setBorrador('')
  }

  function alTeclear(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      e.preventDefault()
      agregar(borrador)
      return
    }
    // Backspace con el campo vacío borra el último chip: es lo que espera
    // cualquiera que haya cargado destinatarios en un cliente de mail.
    if (e.key === 'Backspace' && !borrador && emails.length > 0) {
      setEmails((prev) => prev.slice(0, -1))
    }
  }

  async function enviar() {
    // Lo que quedó tipeado sin confirmar cuenta igual: olvidarse de apretar
    // Enter no puede hacer que ese destinatario se pierda en silencio.
    const pendientes = borrador.trim() ? [...emails, borrador.trim().toLowerCase()] : emails
    const destinatarios = [...new Set(pendientes)]
    if (destinatarios.length === 0) {
      onAviso({ variant: 'warning', title: 'Cargá al menos un email' })
      return
    }
    setEnviando(true)
    try {
      const r = await platformApi.sendDiscountOffer(id, {
        emails: destinatarios,
        ...(destinatarios.length === 1 && saludo.trim() ? { saludo: saludo.trim() } : {}),
      })
      setEmails([])
      setBorrador('')
      setSaludo('')
      if (r.enviados === r.total) {
        onAviso({
          variant: 'success',
          title: r.total === 1 ? `Código ${code} enviado` : `Código ${code} enviado a ${r.total} personas`,
        })
      } else {
        const fallaron = r.resultados.filter((x) => !x.enviado).map((x) => x.email)
        onAviso({
          variant: 'warning',
          title: `Se enviaron ${r.enviados} de ${r.total}`,
          description: `No salieron: ${fallaron.join(', ')}`,
        })
      }
    } catch (err) {
      onAviso({
        variant: 'error',
        title: 'No se pudo enviar',
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setEnviando(false)
    }
  }

  const total = emails.length + (borrador.trim() ? 1 : 0)

  return (
    <div className="co-ofrecer">
      <h4 className="sa-subtitulo">Ofrecerlo por mail</h4>

      <div className="co-mails">
        {emails.map((e) => (
          <span key={e}>
            <span title={e}>{e}</span>
            <button type="button" onClick={() => setEmails((prev) => prev.filter((x) => x !== e))} aria-label={`Quitar ${e}`} className="ds-hover">
              <X size={14} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          value={borrador}
          onChange={(ev) => setBorrador(ev.target.value)}
          onKeyDown={alTeclear}
          onBlur={() => agregar(borrador)}
          onPaste={(ev) => { ev.preventDefault(); agregar(ev.clipboardData.getData('text')) }}
          placeholder={emails.length === 0 ? 'email@ejemplo.com' : 'Agregar otro…'}
          aria-label="Emails a los que se les ofrece el código"
          aria-describedby="nota-mails"
        />
      </div>

      {/* El saludo solo tiene sentido con un destinatario: mandarle "Hola
          Lorena" a diez personas seria peor que no saludar. */}
      {total === 1 && (
        <input
          value={saludo}
          onChange={(ev) => setSaludo(ev.target.value)}
          placeholder="Nombre para el saludo (opcional)"
          className="ds-field"
          style={inputStyle}
        />
      )}

      <div className="co-ofrecer-pie">
        <p id="nota-mails" className="sa-nota">Enter o coma para separar. Podés pegar una lista entera. Hasta 25 por envío.</p>
        <button
          type="button"
          onClick={() => void enviar()}
          disabled={enviando || total === 0}
          className="ds-hover"
          style={{ ...btnGhost, ...(enviando || total === 0 ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}
        >
          {enviando
            ? <><Loader2 size={14} style={{ animation: 'orbita-spin 1s linear infinite' }} /> Enviando…</>
            : <><Mail size={14} /> Enviar{total > 1 ? ` a ${total}` : ''}</>}
        </button>
      </div>
    </div>
  )
}
