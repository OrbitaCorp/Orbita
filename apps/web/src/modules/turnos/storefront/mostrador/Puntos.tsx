// "Mis puntos" en el mostrador: cuántos tiene, qué se puede llevar y pedir un premio. El premio lo entrega el negocio:
// acá se pide y en el panel se acepta, con el mismo número en las dos pantallas. Los puntos se restan al aceptarlo.
import { useCallback, useEffect, useState } from 'react'
import { Loader } from '@/design-system/components/Loader'
import { mostrador } from '@/lib/reservasApi/turnos'
import { puntosTxt, venceTxt } from '@/modules/turnos/datos/puntos'
import { Aviso, EnEspera, Identificarse, mensajeDe, usePedido, type Ctx } from './piezas'

export function Puntos(c: Ctx) {
  return c.memoria.sesion ? <MisPuntos {...c} /> : <Identificarse {...c} />
}

function MisPuntos({ slug, memoria, recordar, mio, releer }: Ctx) {
  const olvidar = useCallback(() => recordar({ canje: undefined }), [recordar])
  // El que quedó esperando en otro celular también aparece: lo manda la API con lo suyo.
  const token = memoria.canje ?? mio?.pedidos.find(p => p.tipo === 'CANJE')?.token
  const [pedido, setPedido] = usePedido(slug, token, olvidar)
  const [pidiendo, setPidiendo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cerrado = pedido?.estado === 'ACEPTADO' || pedido?.estado === 'RECHAZADO'
  useEffect(() => { if (cerrado) releer() }, [cerrado, releer])

  if (!mio) return <div role="status" aria-label="Buscando tus puntos"><Loader /></div>
  const p = mio.puntos
  if (!p) return <Aviso>Por ahora este negocio no está sumando puntos.</Aviso>

  const pedir = async (premioId: string) => {
    if (!memoria.sesion) return
    setPidiendo(premioId); setError(null)
    try {
      const nuevo = await mostrador(slug).premio(memoria.sesion, premioId)
      setPedido(nuevo); recordar({ canje: nuevo.token })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setError(mensajeDe(e, 'No pudimos pedirlo. Probá de nuevo.'))
    } finally {
      setPidiendo(null)
    }
  }
  const esperando = pedido?.estado === 'PENDIENTE' ? pedido : null

  return (
    <>
      {esperando && (
        <EnEspera slug={slug} pedido={esperando} titulo={`Pediste: ${esperando.que ?? 'tu premio'}`} onCancelado={() => { setPedido(null); olvidar(); releer() }}>
          <p>Mostrá este número en el mostrador y te lo dan.</p>
        </EnEspera>
      )}
      {pedido?.estado === 'ACEPTADO' && <Aviso>Listo: {pedido.que ?? 'tu premio'} es tuyo. Ya descontamos los puntos.</Aviso>}
      {pedido?.estado === 'RECHAZADO' && <Aviso malo>El negocio no confirmó el premio. Tus puntos siguen intactos.</Aviso>}
      {pedido?.estado === 'VENCIDO' && <Aviso malo>El pedido venció sin que lo confirmen. Tus puntos siguen intactos.</Aviso>}
      {error && <Aviso malo>{error}</Aviso>}

      <div className="tumo-bloque tumo-saldo">
        <p className="tumo-saldo-n tur-num">{p.saldo.toLocaleString('es-AR')}</p>
        <p className="tumo-txt">{p.saldo === 1 ? 'punto' : 'puntos'}{p.porVencer ? `. ${venceTxt(p.porVencer)}.` : ''}</p>
      </div>

      {p.premios.length > 0 && (
        <section aria-labelledby="tumo-premios">
          <h2 id="tumo-premios" className="tur-h tumo-sub">Tus premios</h2>
          <ul className="tumo-lista">
            {p.premios.map(x => {
              const alcanza = p.saldo >= x.puntos
              return (
                <li key={x.id} className="tumo-bloque tumo-premio">
                  <span><b>{x.nombre}</b><small>{puntosTxt(x.puntos)}{alcanza ? '' : `, te faltan ${(x.puntos - p.saldo).toLocaleString('es-AR')}`}</small></span>
                  {alcanza && !esperando && (
                    <button type="button" className="tur-btn tur-btn--chico" disabled={!!pidiendo} onClick={() => void pedir(x.id)} aria-label={`Pedir ${x.nombre}`}>{pidiendo === x.id ? 'Pidiendo…' : 'Lo quiero'}</button>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}
