// Pagos: primero lo que hay que cobrar hoy (las señas que faltan, sacadas de
// la agenda), y después cómo se cobra: Mercado Pago para señas y turnos online,
// y los medios de pago del local (eso no pasa por Órbita, pero se muestra en el
// sitio para que el cliente llegue sabiendo). Conectar/desconectar es visual:
// no hay OAuth.
//
// En un negocio real queda solo lo que es de verdad: las señas por cobrar
// (salen de su agenda y se registran en la API) y el cobro online de la seña
// (11/12): conectar la cuenta de Mercado Pago del negocio (la misma OAuth de la
// tienda) y prenderlo. Con eso el sitio ofrece pagar la seña al reservar y la
// seña paga se suma sola al turno (apps/api/src/reservas/reservas-sena.service.ts).
// Los medios de pago del local y los datos para transferir siguen siendo de la
// demo (no llegan al sitio), así que no se muestran.
import { Wallet, Store, Banknote, ArrowLeftRight, CreditCard, QrCode, Landmark, CircleCheck, Unplug, PlugZap, Copy, Check, Coins, CalendarCog } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { panelDisconnectMercadopago, panelGetMercadopagoConnectUrl, panelGetMercadopagoStatus } from '@/lib/api'
import { panel } from '@/lib/reservasApi/cliente'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { horaTxt, pesos, pideSena, senaDe as senaDePrecio, senaTxt } from '@/modules/turnos/datos'
import { Encabezado, SecCard, FilaSwitch, Campo, Dos, Selector, Chip, BotonBorde, Boton, type PropsTab } from './ui'
import { BarraGuardar, useBorrador } from '@/design-system/reservas/piezas'
import { subdominioDe, vozDe } from './datos'
import { cuandoTxt, type TurnoAgenda } from '../../datos/agenda'

const CSS = `
  .tuc-mp { display: flex; align-items: center; gap: 12px; padding: 14px; flex-wrap: wrap; margin-bottom: 16px; }
  .tuc-mp-ico { width: 40px; height: 40px; border-radius: 8px; display: grid; place-items: center; flex-shrink: 0; color: var(--color-primary); background: var(--color-primary-bg); }
  .tuc-mp > div { flex: 1 1 180px; min-width: 0; }
  .tuc-mp b { display: block; font-size: 14px; font-weight: 600; color: var(--color-text); }
  .tuc-mp small { display: block; font-size: 12.5px; color: var(--color-muted); line-height: 1.45; overflow: hidden; text-overflow: ellipsis; }
  .tuc-mp--conectar { border-style: dashed; border-color: var(--color-border-strong); background: var(--color-surface); }
  /* Las señas: una tabla del kit (tarjetas en celular); la fecha abre el turno y "Registrar" la cobra. */
  .tuc-senas { margin: 0 -4px; }
  .tuc-senas td:first-child > .tuc-link { padding: 0; }
  .tuc-senas-cliente { display: block; color: var(--color-text); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tuc-senas-serv { display: block; font-size: 12px; color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 768px) { .tuc-senas .rv-btn { width: 100%; } }
`

interface Props extends PropsTab {
  /** Los turnos que vienen y todavía no pagaron la seña (vacío si el negocio no pide seña). */
  senas: TurnoAgenda[]
  nombreDe: (clienteId: string) => string
  onAbrir: (t: TurnoAgenda) => void
  onRegistrar: (t: TurnoAgenda) => void
  onIr: (vista: string) => void
  /** Un negocio real: solo las señas por cobrar; lo demás es de la demo. */
  real?: boolean
}

export default function Pagos({ rubro, avisar, senas, nombreDe, onAbrir, onRegistrar, onIr, real = false }: Props) {
  const voz = vozDe(rubro)
  const t = temaDe(rubro)
  const b = useBorrador(() => ({
    conectado: pideSena(rubro), plazo: 'inmediato' as 'inmediato' | '10d' | '18d', cobroOnline: 'sena' as 'sena' | 'total' | 'elige',
    efectivo: true, transferencia: true, debito: true, credito: rubro.familia !== 'clases', qr: true,
    alias: `${subdominioDe(t.nombre).slice(0, 14)}.mp`, cbu: '0000003100012345678901', titular: t.nombre, mostrarDatos: true,
  }))
  const v = b.v
  const [copiado, setCopiado] = useState(false)
  const senaDe = (x: TurnoAgenda) => x.sena ?? senaDePrecio(x.precio, rubro)
  const totalSenas = senas.reduce((s, x) => s + senaDe(x), 0)

  return (
    <div className="rv-pagina rv-pagina--form">
      <style>{CSS}</style>
      <Encabezado
        rotulo="Reservas" titulo="Pagos" bajada={real ? `Las señas que te faltan cobrar de tus ${voz.clientes}.` : `Lo que falta cobrar y cómo te pagan tus ${voz.clientes}: online al reservar y en el local.`}
        acciones={pideSena(rubro) ? <span className="rv-chip rv-chip--aviso" role="status"><Coins size={13} aria-hidden /> <b className="rv-num">{senas.length}</b> seña{senas.length === 1 ? '' : 's'} por cobrar</span> : undefined}
      />
      <div className="rv-pila">

        {pideSena(rubro) ? (
          <SecCard titulo="Señas por cobrar" Icon={Coins} badge={totalSenas > 0 ? <Chip tono="aviso"><span className="rv-num">{pesos(totalSenas)}</span></Chip> : <Chip tono="ok"><CircleCheck size={12} aria-hidden />Al día</Chip>}
            bajada={`Los ${voz.turnos} de las próximas dos semanas que todavía no pagaron la seña ${senaTxt(rubro)}. Cuando te la pagan en el local o por transferencia, la registrás acá.`}>
            {senas.length === 0 ? (
              <p className="rv-ayuda" style={{ margin: 0 }}>Todas las señas de los próximos {voz.turnos} están pagas.</p>
            ) : (
              <div className="tuc-senas">
                <table className="rv-tabla">
                  <thead>
                    <tr>
                      <th scope="col">Cuándo</th>
                      <th scope="col">{rubro.cliente}</th>
                      <th scope="col">Seña</th>
                      <th scope="col"><span className="rv-sr">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {senas.map(x => (
                      <tr key={x.id}>
                        {/* data-label vacío: sin él, en celular la celda cae a la derecha (regla del kit para las celdas de acciones). */}
                        <td data-label=""><button type="button" className="tuc-link rv-num" onClick={() => onAbrir(x)} aria-label={`Ver el turno de ${nombreDe(x.clienteId)}, ${cuandoTxt(x.dia ?? 0).toLowerCase()} a las ${horaTxt(x.inicio)}`}>{cuandoTxt(x.dia ?? 0)} · {horaTxt(x.inicio)}</button></td>
                        <td data-label={rubro.cliente}><span style={{ minWidth: 0 }}><span className="tuc-senas-cliente">{nombreDe(x.clienteId)}</span><span className="tuc-senas-serv">{x.servicio}</span></span></td>
                        <td data-label="Seña"><span className="rv-num" style={{ color: 'var(--color-text)', fontWeight: 600 }}>{pesos(senaDe(x))}</span></td>
                        <td><button type="button" className="rv-btn rv-btn--sm" onClick={() => onRegistrar(x)}><Check size={14} aria-hidden /> Registrar</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SecCard>
        ) : (
          <SecCard titulo="Señas" Icon={Coins} badge={<Chip>No pedís seña</Chip>} bajada={`Hoy tus ${voz.clientes} reservan sin pagar nada por adelantado. Con seña, las ausencias bajan mucho.`}>
            <BotonBorde Icon={CalendarCog} onClick={() => onIr('reglas')}>Pedir seña desde Reglas de reserva</BotonBorde>
          </SecCard>
        )}

        {real ? <CobroOnline cliente={voz.cliente} turno={voz.turno} pideSena={pideSena(rubro)} avisar={avisar} onIr={onIr} /> : (<>
        <SecCard titulo="Mercado Pago" Icon={Wallet} badge={v.conectado ? <Chip tono="ok"><CircleCheck size={12} aria-hidden />Conectado</Chip> : <Chip tono="aviso">Sin conectar</Chip>}
          bajada="Lo necesitás para cobrar señas o el turno completo al reservar. La plata va directo a tu cuenta.">
          {v.conectado ? (
            <>
              <div className="tuc-renglon tuc-mp">
                <span aria-hidden className="tuc-mp-ico"><Wallet size={18} /></span>
                <div>
                  <b>{t.nombre}</b>
                  <small className="rv-num">hola@{subdominioDe(t.nombre)}.com.ar · conectada el 02/09/2026</small>
                </div>
                <BotonBorde Icon={Unplug} onClick={() => { b.set('conectado', false); avisar('Mercado Pago desconectado', 'Mientras tanto no se cobran señas online.') }}>Desconectar</BotonBorde>
              </div>
              <Dos>
                <Selector label="Qué se cobra online" valor={v.cobroOnline} onChange={x => b.set('cobroOnline', x)} opciones={[{ id: 'sena', label: 'Solo la seña' }, { id: 'total', label: `El ${voz.turno} completo` }, { id: 'elige', label: `Lo elige el ${voz.cliente}` }]} />
                <Selector label="Cuándo te acredita Mercado Pago" ayuda="Según tu plan en Mercado Pago." valor={v.plazo} onChange={x => b.set('plazo', x)} opciones={[{ id: 'inmediato', label: 'Al instante' }, { id: '10d', label: 'A 10 días' }, { id: '18d', label: 'A 18 días' }]} />
              </Dos>
            </>
          ) : (
            <div className="tuc-renglon tuc-mp tuc-mp--conectar" style={{ marginBottom: 0 }}>
              <span aria-hidden className="tuc-mp-ico"><PlugZap size={20} /></span>
              <div>
                <b>Conectá tu cuenta en 1 minuto</b>
                <small>Te lleva a Mercado Pago, aceptás y volvés. Sin seña, las ausencias no tienen costo para nadie.</small>
              </div>
              <Boton variant="primary" icon={<PlugZap size={15} aria-hidden />} onClick={() => { b.set('conectado', true); avisar('Mercado Pago conectado', 'Demo: no se conectó ninguna cuenta real.') }}>Conectar Mercado Pago</Boton>
            </div>
          )}
        </SecCard>

        <SecCard titulo="Medios de pago en el local" Icon={Store} bajada="Se muestran en tu sitio y en la confirmación, para que lleguen sabiendo cómo pagar.">
          <FilaSwitch Icon={Banknote} titulo="Efectivo" on={v.efectivo} onChange={x => b.set('efectivo', x)} />
          <FilaSwitch Icon={ArrowLeftRight} titulo="Transferencia" on={v.transferencia} onChange={x => b.set('transferencia', x)} />
          <FilaSwitch Icon={CreditCard} titulo="Tarjeta de débito" on={v.debito} onChange={x => b.set('debito', x)} />
          <FilaSwitch Icon={CreditCard} titulo="Tarjeta de crédito" on={v.credito} onChange={x => b.set('credito', x)} />
          <FilaSwitch Icon={QrCode} titulo="QR de Mercado Pago" on={v.qr} onChange={x => b.set('qr', x)} />
        </SecCard>

        {v.transferencia && (
          <SecCard titulo="Datos para transferir" Icon={Landmark} bajada="Lo que se le muestra a quien elige pagar por transferencia.">
            <Dos>
              <Campo label="Alias" value={v.alias} onChange={x => b.set('alias', x)} mono sufijo={
                <button type="button" aria-label="Copiar alias" onClick={() => { void navigator.clipboard?.writeText(v.alias).catch(() => undefined); setCopiado(true); setTimeout(() => setCopiado(false), 1600) }}
                  className="tuc-icono">
                  {copiado ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                </button>
              } />
              <Campo label="Titular" value={v.titular} onChange={x => b.set('titular', x)} />
            </Dos>
            <Campo label="CBU o CVU" value={v.cbu} onChange={x => b.set('cbu', x.replace(/\D/g, '').slice(0, 22))} mono ayuda={v.cbu.length === 22 ? undefined : `Tiene que tener 22 números (van ${v.cbu.length}).`} />
            <FilaSwitch titulo="Mandar estos datos en la confirmación" ayuda={`Así el ${voz.cliente} puede transferir la seña o el total antes de venir.`} on={v.mostrarDatos} onChange={x => b.set('mostrarDatos', x)} />
          </SecCard>
        )}
        </>)}
      </div>

      {!real && <BarraGuardar cambiado={b.cambiado} onDescartar={b.descartar} onGuardar={() => { b.guardar(); avisar('Pagos guardados', 'Es una demo: no se guardó nada de verdad.') }} />}
    </div>
  )
}

/**
 * El cobro online de la seña en un negocio real: la cuenta de Mercado Pago del
 * negocio (conectar, desconectar) y el interruptor que lo prende en el sitio.
 * Se guarda al tocarlo, sin barra: es una sola decisión.
 */
function CobroOnline({ cliente, turno, pideSena: conSena, avisar, onIr }: { cliente: string; turno: string; pideSena: boolean; avisar: PropsTab['avisar']; onIr: (vista: string) => void }) {
  const [mp, setMp] = useState<{ conectado: boolean; cuenta: string | null } | null>(null)
  const [online, setOnline] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<'conectar' | 'desconectar' | 'online' | null>(null)

  const cargar = useCallback(() => {
    setError(null)
    Promise.all([panelGetMercadopagoStatus(), panel.config('TURNOS')]).then(
      ([st, cfg]) => { setMp({ conectado: st.connected, cuenta: st.mpUserName }); setOnline(!!cfg?.senaOnline) },
      (e: unknown) => setError(e instanceof Error && e.message ? e.message : 'No pudimos ver tu cuenta de Mercado Pago.'),
    )
  }, [])
  useEffect(() => { cargar() }, [cargar])

  // De vuelta de Mercado Pago (?mp=connected): se avisa una vez y se limpia la URL.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('mp') !== 'connected') return
    q.delete('mp')
    window.history.replaceState(null, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}`)
    avisar('Mercado Pago conectado', 'Ya podés cobrar la seña online.')
  }, [avisar])

  const conectar = async () => {
    setOcupado('conectar')
    try {
      const { authUrl } = await panelGetMercadopagoConnectUrl()
      window.location.href = authUrl
    } catch (e) {
      setOcupado(null)
      avisar('No se pudo conectar', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    }
  }
  const desconectar = async () => {
    setOcupado('desconectar')
    try {
      await panelDisconnectMercadopago()
      setMp({ conectado: false, cuenta: null })
      avisar('Mercado Pago desconectado', online ? 'Mientras tanto, la seña se coordina con cada uno.' : '')
    } catch (e) {
      avisar('No se pudo desconectar', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally {
      setOcupado(null)
    }
  }
  const cambiarOnline = async (x: boolean) => {
    setOcupado('online')
    try {
      const cfg = await panel.guardarConfig({ modulo: 'TURNOS', senaOnline: x })
      setOnline(!!cfg?.senaOnline)
      avisar(x ? 'Cobro online prendido' : 'Cobro online apagado', x ? 'Tu sitio ofrece pagar la seña con Mercado Pago al reservar.' : `La seña vuelve a coordinarse con cada ${cliente}.`)
    } catch (e) {
      avisar('No se guardó', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally {
      setOcupado(null)
    }
  }

  const activo = !!mp?.conectado && online
  return (
    <SecCard titulo="Cobro online" Icon={Wallet}
      badge={mp ? (activo ? <Chip tono="ok"><CircleCheck size={12} aria-hidden />Activo</Chip> : mp.conectado ? <Chip>Apagado</Chip> : <Chip tono="aviso">Sin conectar</Chip>) : undefined}
      bajada={`La seña se paga con Mercado Pago al reservar y la plata va directo a tu cuenta. Cuando se paga, el ${turno} queda con la seña registrada.`}>
      {error ? (
        <div className="rv-pila" style={{ gap: 8 }}>
          <p role="alert" className="rv-ayuda" style={{ margin: 0 }}>{error}</p>
          <div><BotonBorde onClick={cargar}>Reintentar</BotonBorde></div>
        </div>
      ) : !mp ? (
        <p aria-busy="true" className="rv-ayuda" style={{ margin: 0 }}>Viendo tu cuenta de Mercado Pago…</p>
      ) : mp.conectado ? (
        <>
          <div className="tuc-renglon tuc-mp">
            <span aria-hidden className="tuc-mp-ico"><Wallet size={18} /></span>
            <div>
              <b>Mercado Pago conectado</b>
              <small>{mp.cuenta ?? 'Tu cuenta'}</small>
            </div>
            <BotonBorde Icon={Unplug} onClick={() => { if (ocupado === null) void desconectar() }}>{ocupado === 'desconectar' ? 'Desconectando…' : 'Desconectar'}</BotonBorde>
          </div>
          {conSena ? (
            <FilaSwitch titulo="Cobrar la seña online" ayuda={`Tu sitio ofrece pagarla al reservar. Si no la pagan, el ${turno} queda igual y lo cancelás vos si querés.`}
              on={online} onChange={x => { if (ocupado === null) void cambiarOnline(x) }} />
          ) : (
            <p className="rv-ayuda" style={{ margin: 0 }}>Para cobrar online primero pedí seña. <button type="button" className="tuc-link" onClick={() => onIr('reglas')}>Ir a Reglas de reserva</button></p>
          )}
        </>
      ) : (
        <div className="tuc-renglon tuc-mp tuc-mp--conectar" style={{ marginBottom: 0 }}>
          <span aria-hidden className="tuc-mp-ico"><PlugZap size={20} /></span>
          <div>
            <b>Conectá tu cuenta en 1 minuto</b>
            <small>Te lleva a Mercado Pago, aceptás y volvés. Es la misma cuenta para todo Órbita.</small>
          </div>
          <Boton variant="primary" icon={<PlugZap size={15} aria-hidden />} disabled={ocupado !== null} onClick={() => void conectar()}>{ocupado === 'conectar' ? 'Abriendo…' : 'Conectar Mercado Pago'}</Boton>
        </div>
      )}
    </SecCard>
  )
}
