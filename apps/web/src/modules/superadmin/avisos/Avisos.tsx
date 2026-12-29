import { Fragment } from 'react'
import { useDatosDeApp } from '@/lib/app/enApp'
import { Empty, ErrorBox, Loader, btnGhostSm } from '../ui'
import { Interruptor } from '../sitio/piezas'
import { DETALLE, useAjustesDeAvisos, useAvisosRecibidos } from './datos'

// Las dos partes de «Notificaciones» (EsteTelefono.tsx): elegir cuáles llegan y las que ya llegaron. Solo el dibujo: qué
// se pide, qué se guarda y cómo se agrupa está en datos.ts.

const Reintentar = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="ds-hover" style={btnGhostSm} onClick={onClick}>Reintentar</button>
)

/** Qué tipos de aviso recibe esta persona y si muestran los montos y los mensajes. Vale para todos sus teléfonos. */
export function AjustesDeAvisos() {
  const a = useAjustesDeAvisos()
  const enIphone = useDatosDeApp()?.plataforma === 'ios'
  if (a.cargando) return <Loader />
  if (a.error) return <ErrorBox msg={a.error} action={<Reintentar onClick={a.reintentar} />} />
  // Pegado al interruptor que no se guardó: la lista es larga y abajo de todo no se ve.
  const fallo = (tipo: string) => a.fallo?.tipo === tipo && <ErrorBox msg={a.fallo.texto} />
  return (
    <>
      <section className="sa-avisos">
        <h4>Cuáles recibir</h4>
        {a.tipos.map((t) => (
          <Fragment key={t.tipo}>
            <Interruptor etiqueta={t.nombre} ayuda={t.detalle} activo={t.recibe} onChange={(v) => void a.elegir(t.tipo, v)} />
            {fallo(t.tipo)}
          </Fragment>
        ))}
      </section>
      <section className="sa-avisos">
        <h4>Qué se lee en la notificación</h4>
        <Interruptor
          etiqueta="Ocultar montos y mensajes"
          ayuda="La notificación dice de quién es, sin el monto ni el mensaje: con el teléfono bloqueado, nadie los lee. En «Recibidas» se ven completos."
          activo={a.ocultaElDetalle}
          onChange={(v) => void a.ocultarElDetalle(v)}
        />
        {fallo(DETALLE)}
        {/* En Android el sonido lo decide el teléfono. */}
        {enIphone && <p className="sa-nota">De 22 a 8 solo suena lo urgente. El resto queda en la pantalla, sin sonido.</p>}
      </section>
    </>
  )
}

/** Las que ya llegaron, por día. Tocar una abre lo mismo que la notificación. */
export function AvisosRecibidos({ onAbrir }: { onAbrir: (ir: string) => void }) {
  const { cargando, error, reintentar, dias } = useAvisosRecibidos()
  if (cargando) return <Loader />
  if (error) return <ErrorBox msg={error} action={<Reintentar onClick={reintentar} />} />
  if (dias.length === 0) return <Empty text="Todavía no recibiste ninguna. Quedan acá durante 30 días, aunque las borres del teléfono." />
  return dias.map((d) => (
    <section key={d.dia} className="sa-avisos">
      <h4>{d.nombre}</h4>
      {d.avisos.map((a) => (
        <button key={a.id} type="button" className="sa-recibido" onClick={() => onAbrir(a.ir)}>
          <b>{a.titulo}</b>
          <span>{a.cuerpo}</span>
          <time>{a.hora}</time>
        </button>
      ))}
    </section>
  ))
}
