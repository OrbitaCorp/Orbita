// "Vine sin turno": avisa en el panel que hay alguien esperando. No reserva ni promete un horario: lo decide el negocio,
// que lo atiende y lo anota, o le da un turno.
import { useCallback, useState } from 'react'
import { mostrador } from '@/lib/reservasApi/turnos'
import { Loader } from '@/design-system/components/Loader'
import { teclasRadio } from '../reserva/acciones'
import { BotonCarga } from '../reserva/piezas'
import { Aviso, EnEspera, QuienEs, mensajeDe, usePedido, type Ctx } from './piezas'

export function Llegada({ slug, t, pagina, memoria, recordar, mio }: Ctx) {
  const olvidar = useCallback(() => recordar({ llegada: undefined }), [recordar])
  const [pedido, setPedido] = usePedido(slug, memoria.llegada, olvidar)
  const [servicioId, setServicioId] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const servicios = pagina.llegada?.servicios ?? []

  const avisar = async (quien: { sesion?: string; nombre?: string; telefono?: string }) => {
    const p = await mostrador(slug).llegada({ ...quien, ...(servicioId ? { servicioId } : {}) })
    setPedido(p); recordar({ llegada: p.token })
    window.scrollTo({ top: 0 })
  }

  if (memoria.llegada && !pedido) return <div role="status" aria-label="Abriendo"><Loader /></div>
  if (pedido?.estado === 'PENDIENTE') {
    return (
      <EnEspera slug={slug} pedido={pedido} titulo="Ya saben que estás" cancelar="Me tengo que ir" onCancelado={() => { setPedido(null); olvidar() }}>
        <p>Te llaman por tu nombre o por este número{pedido.que ? `. Pediste ${pedido.que}` : ''}.</p>
      </EnEspera>
    )
  }

  const queSeHace = servicios.length > 0 && (
    <fieldset className="tumo-elegir">
      <legend>¿Qué te hacés? <span>(opcional)</span></legend>
      <div role="radiogroup" aria-label="Servicio" onKeyDown={teclasRadio}>
        {servicios.map((s, i) => (
          <button key={s.id} type="button" role="radio" aria-checked={servicioId === s.id} tabIndex={servicioId === s.id || (!servicioId && i === 0) ? 0 : -1} className="tumo-chip" onClick={() => setServicioId(v => (v === s.id ? null : s.id))}>{s.nombre}</button>
        ))}
      </div>
    </fieldset>
  )

  return (
    <>
      {pedido?.estado === 'ACEPTADO' && <Aviso>Listo: {t.nombre} ya te anotó.</Aviso>}
      {pedido?.estado === 'RECHAZADO' && <Aviso malo>Ahora no te pueden atender sin turno. Consultá en el mostrador o reservá uno.</Aviso>}
      {pedido?.estado === 'VENCIDO' && <Aviso malo>El aviso venció. Si seguís en el local, avisá de nuevo.</Aviso>}
      <div className="tumo-bloque">
        {memoria.sesion && mio ? (
          <>
            {queSeHace}
            {error && <p role="alert" className="tumo-error">{error}</p>}
            <BotonCarga cargando={enviando} textoCargando="Avisando…" className="tur-btn--ancho" onClick={() => {
              setEnviando(true); setError(null)
              avisar({ sesion: memoria.sesion }).catch((e: unknown) => setError(mensajeDe(e, 'No pudimos avisar. Probá de nuevo.'))).finally(() => setEnviando(false))
            }}>Avisar que llegué</BotonCarga>
          </>
        ) : <QuienEs boton="Avisar que llegué" enviar={avisar}>{queSeHace}</QuienEs>}
      </div>
    </>
  )
}
