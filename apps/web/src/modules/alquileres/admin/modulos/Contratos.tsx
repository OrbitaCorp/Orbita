// Contratos y cobros: la pantalla de inicio de quien alquila por mes. Arriba,
// cómo viene el mes; después, quién debe, el que hace más que debe primero. Las
// cuotas no se guardan: salen del contrato (cuotasDe) menos lo que ya pagó.
import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, CircleAlert, Hourglass, Plus, Search, Wallet } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import { Chip, Encabezado, Kpi, Nota, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, laUnidad, palabrasDe } from '../../datos'
import { deTipo } from '../../datos/registros'
import type { PropsModulo } from './comunes'
import { BotonWhatsApp, CSS_CONTRATOS } from './contratoPiezas'
import { CUOTA, CambiarExpensas, CobrarMes, Ficha, FormularioContrato, Recibo, TerminarContrato } from './contratoVentanas'
import {
  coincide, cuotasDelMes, deudores, estadoDeLugar, fechaTxt, mensajeDeuda, mesDe, moverPeriodo, periodoTxt, plazoCumplido, porVencer, precioActual, totalesDelMes, type Contrato, type DatosContrato,
} from './contratoCuentas'

type Abierta =
  | { que: 'cobrar'; id: string; periodo?: string; deFicha?: boolean }
  | { que: 'recibo'; id: string; datos: DatosContrato; pagoId: string; recien?: boolean; deFicha?: boolean }
  | { que: 'contrato'; id?: string; recursoId?: string; deFicha?: boolean }
  | { que: 'terminar' | 'expensas' | 'ficha'; id: string; deFicha?: boolean }

export default function Contratos({ negocio, modulo, registros, crear, cambiar, borrar }: PropsModulo) {
  const actual = mesDe(HOY)
  const palabras = palabrasDe(negocio)
  const contratos = deTipo(registros, 'contrato')
  const [tab, setTab] = useState<'cobros' | 'contratos' | 'lugares'>('cobros')
  const [mes, setMes] = useState(actual)
  const [q, setQ] = useState('')
  const [verTerminados, setVerTerminados] = useState(false)
  const [abierta, setAbierta] = useState<Abierta | null>(null)

  const lugarDe = (c: Contrato) => negocio.propiedades.find(p => p.id === c.recursoId)?.nombre ?? 'un lugar que ya no está'
  const esteMes = totalesDelMes(cuotasDelMes(contratos, HOY, actual))
  const deben = deudores(contratos, HOY)
  const vencido = deben.reduce((s, d) => s + d.total, 0)
  const vencen = porVencer(contratos, HOY)
  const delMes = cuotasDelMes(contratos, HOY, mes)
  const totalMes = totalesDelMes(delMes)
  const vigentes = contratos.filter(c => c.estado === 'vigente').sort((a, b) => lugarDe(a).localeCompare(lugarDe(b), 'es', { numeric: true }))
  const terminados = contratos.filter(c => c.estado === 'terminado').sort((a, b) => (b.datos.terminadoEl ?? '').localeCompare(a.datos.terminadoEl ?? ''))
  const encontrados = q.trim() ? [...vigentes, ...terminados].filter(c => coincide(c, lugarDe(c), q)) : []
  const lugares = negocio.propiedades.map(p => ({ p, ...estadoDeLugar(contratos, p.id, HOY) }))
  const libres = lugares.filter(l => !l.ocupa).length

  const cerrar = () => setAbierta(a => (a?.deFicha && a.que !== 'ficha' && a.id ? { que: 'ficha', id: a.id } : null))
  const elegido = abierta?.id ? contratos.find(c => c.id === abierta.id) : undefined

  const verFicha = (c: Contrato) => <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierta({ que: 'ficha', id: c.id })} aria-label={`Ver el contrato de ${c.datos.inquilino}`}>Ver</button>
  const filaContrato = (c: Contrato) => {
    const debe = deben.find(d => d.c.id === c.id)
    return (
      <Fila key={c.id} titulo={<>{c.datos.inquilino} {c.estado === 'terminado' ? <Chip tono="gris">Terminado</Chip> : plazoCumplido(c, HOY) ? <Chip tono="aviso">Plazo cumplido</Chip> : c.datos.inicio > HOY ? <Chip tono="gris">Empieza el {fechaTxt(c.datos.inicio)}</Chip> : null} {debe ? <Chip tono="error">Debe {pesos(debe.total)}</Chip> : c.estado === 'vigente' && c.datos.inicio <= HOY ? <Chip tono="ok">Al día</Chip> : null}</>}
        sub={`${capital(lugarDe(c))}${c.datos.patente ? ` · ${c.datos.patente}` : ''} · ${pesos(precioActual(c.datos, HOY))} por mes · ${c.estado === 'terminado' && c.datos.terminadoEl ? `se fue el ${fechaTxt(c.datos.terminadoEl)}` : c.datos.fin ? `hasta el ${fechaTxt(c.datos.fin)}` : 'sin fecha de fin'}`}>
        {verFicha(c)}
      </Fila>
    )
  }

  if (!negocio.propiedades.length && !contratos.length) return (
    <div className="rv-pagina">
      <Encabezado titulo={modulo.label} bajada={modulo.para} />
      <Vacio titulo={`Todavía no cargaste ${palabras.genero === 'm' ? 'ningún' : 'ninguna'} ${palabras.unidad}`} texto={`Cargá primero ${laUnidad(palabras)} desde el menú. Después volvé acá a anotar quién alquila.`} />
    </div>
  )

  return (
    <div className="rv-pagina">
      <style>{CSS_CONTRATOS}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierta({ que: 'contrato' })}><Plus size={15} aria-hidden /> Nuevo contrato</button>} />
      <div className="rv-kpis rv-kpis--3" style={{ marginBottom: 16 }}>
        <Kpi i={0} label="Cobrado este mes" Icon={Wallet} tono="ok" valor={pesos(esteMes.cobrado)} nota={`de ${periodoTxt(actual)}`} />
        <Kpi i={1} label="Falta este mes" Icon={Hourglass} valor={pesos(esteMes.falta)} nota={`de ${periodoTxt(actual)}`} />
        <Kpi i={2} label="Vencido" Icon={CircleAlert} tono={vencido > 0 ? 'error' : 'ok'} valor={pesos(vencido)} nota={deben.length ? `${cuenta(deben.length, 'te debe', 'te deben')}, contando otros meses` : 'nadie te debe'} />
      </div>
      {vencen.length > 0 && (
        <div style={{ marginBottom: 16 }}><Nota tono="aviso">
          <b>{vencen.length === 1 ? 'Un contrato para renovar o terminar' : `${vencen.length} contratos para renovar o terminar`}</b>
          {vencen.map(c => (
            <span key={c.id} className="rv-fila" style={{ marginTop: 6 }}>
              <span>{c.datos.inquilino}, {lugarDe(c)}: {plazoCumplido(c, HOY) ? 'terminó' : 'termina'} el {fechaTxt(c.datos.fin!)}</span>{verFicha(c)}
            </span>
          ))}
        </Nota></div>
      )}
      <label className="rv-campo" style={{ maxWidth: 440, marginBottom: 14 }}>
        <span className="rv-sr">Buscar un contrato</span>
        <span className="rv-con-prefijo"><i><Search size={15} aria-hidden /></i><input className="rv-input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={negocio.rubro === 'cochera' ? 'Buscar por patente, persona o lugar' : 'Buscar por persona, lugar o documento'} style={{ paddingLeft: 36 }} /></span>
      </label>

      {q.trim() ? (
        encontrados.length ? <Tarjeta>{encontrados.map(filaContrato)}</Tarjeta> : <Vacio titulo={`Nada coincide con “${q.trim()}”`} />
      ) : <>
        <div style={{ marginBottom: 14 }}>
          <Segmentado label="Qué ver" valor={tab} onChange={setTab} opciones={[{ id: 'cobros', label: 'Cobros' }, { id: 'contratos', label: `Contratos (${vigentes.length})` }, { id: 'lugares', label: `${capital(palabras.unidades)}${libres ? ` (${libres} ${libres === 1 ? 'libre' : 'libres'})` : ''}` }]} />
        </div>
        {tab === 'cobros' && (contratos.length === 0 ? <Vacio titulo="Todavía no hay contratos" texto="Anotá quién alquila, cuánto paga y qué día. Acá vas a ver quién debe cada mes." accion={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierta({ que: 'contrato' })}>Cargar el primero</button>} /> : (
          <div className="rv-pila">
            {deben.length > 0 && (
              <Tarjeta titulo="Te deben" ayuda="WhatsApp abre el mensaje escrito. No se manda solo.">
                {deben.map(d => (
                  <Fila key={d.c.id} titulo={<>{d.c.datos.inquilino} {d.c.estado === 'terminado' && <Chip tono="gris">Ya se fue</Chip>}</>} monto={pesos(d.total)}
                    sub={`${capital(lugarDe(d.c))} · ${d.vencidas.map(x => periodoTxt(x.periodo)).join(', ')} · venció hace ${cuenta(d.dias, 'día', 'días')}`}>
                    <BotonWhatsApp telefono={d.c.datos.telefono} quien={d.c.datos.inquilino} texto={mensajeDeuda(negocio, d.c.datos, lugarDe(d.c), d.vencidas)}>Avisar por WhatsApp</BotonWhatsApp>
                    <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => setAbierta({ que: 'cobrar', id: d.c.id })} aria-label={`Cobré a ${d.c.datos.inquilino}`}>Cobré</button>
                  </Fila>
                ))}
              </Tarjeta>
            )}
            <Tarjeta titulo={capital(periodoTxt(mes))} ayuda={`Cobraste ${pesos(totalMes.cobrado)}. Faltan ${pesos(totalMes.falta)}.`} acciones={
              <div className="rv-fila" style={{ gap: 6 }}>
                {mes !== actual && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setMes(actual)}>Este mes</button>}
                <button type="button" className="rv-btn rv-btn--sm rv-btn--icono" onClick={() => setMes(moverPeriodo(mes, -1))} aria-label="Mes anterior"><ChevronLeft size={16} /></button>
                <button type="button" className="rv-btn rv-btn--sm rv-btn--icono" onClick={() => setMes(moverPeriodo(mes, 1))} aria-label="Mes siguiente"><ChevronRight size={16} /></button>
              </div>}>
              {delMes.map(({ c, q: cuota }) => (
                <Fila key={c.id} titulo={<>{c.datos.inquilino} <Chip tono={CUOTA[cuota.estado].tono}>{CUOTA[cuota.estado].label}</Chip></>} monto={pesos(cuota.falta || cuota.pagado)}
                  sub={`${capital(lugarDe(c))} · ${cuota.falta === 0 ? 'cobrado' : cuota.pagado > 0 ? `pagó ${pesos(cuota.pagado)} de ${pesos(cuota.monto)}` : `${cuota.estado === 'vencida' ? 'venció' : 'vence'} el ${fechaTxt(cuota.vence)}`}`}>
                  {verFicha(c)}
                  {cuota.falta > 0 && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierta({ que: 'cobrar', id: c.id, periodo: mes })} aria-label={`Cobré ${periodoTxt(mes)} a ${c.datos.inquilino}`}>Cobré</button>}
                </Fila>
              ))}
              {delMes.length === 0 && <p className="rv-ayuda" style={{ margin: '12px 0' }}>Ese mes no hay nada para cobrar.</p>}
            </Tarjeta>
          </div>
        ))}
        {tab === 'contratos' && (
          <div className="rv-pila">
            {vigentes.length ? <Tarjeta>{vigentes.map(filaContrato)}</Tarjeta> : <Vacio titulo="No hay contratos vigentes" accion={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierta({ que: 'contrato' })}>Nuevo contrato</button>} />}
            {terminados.length > 0 && <div><button type="button" className="rv-btn rv-btn--sm" aria-expanded={verTerminados} onClick={() => setVerTerminados(!verTerminados)}>{verTerminados ? 'Ocultar los terminados' : `Ver los terminados (${terminados.length})`}</button></div>}
            {verTerminados && terminados.length > 0 && <Tarjeta titulo="Terminados">{terminados.map(filaContrato)}</Tarjeta>}
          </div>
        )}
        {tab === 'lugares' && (
          <Tarjeta>
            {lugares.map(({ p, ocupa, sigue }) => (
              <Fila key={p.id} titulo={<>{p.nombre} <Chip tono={ocupa ? 'gris' : 'ok'}>{ocupa ? 'Ocupado' : 'Libre'}</Chip></>}
                sub={[ocupa ? `${ocupa.datos.inquilino}${ocupa.datos.patente ? ` · ${ocupa.datos.patente}` : ''} · ${plazoCumplido(ocupa, HOY) ? `su plazo terminó el ${fechaTxt(ocupa.datos.fin!)}` : ocupa.datos.fin && ocupa.estado === 'vigente' ? `hasta el ${fechaTxt(ocupa.datos.fin)}` : 'sin fecha de fin'}` : p.mensual ? `${pesos(p.mensual.precioMes)} por mes` : '', sigue ? `Desde el ${fechaTxt(sigue.datos.inicio)} entra ${sigue.datos.inquilino}` : ''].filter(Boolean).join('. ')}>
                {ocupa ? verFicha(ocupa) : <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierta({ que: 'contrato', recursoId: p.id })} aria-label={`Cargar un contrato en ${p.nombre}`}>Alquilar</button>}
              </Fila>
            ))}
          </Tarjeta>
        )}
      </>}

      {abierta?.que === 'contrato' && <FormularioContrato negocio={negocio} contratos={contratos} contrato={elegido} recursoId={abierta.recursoId} onCerrar={cerrar} crear={crear} cambiar={cambiar} />}
      {abierta?.que === 'cobrar' && elegido && <CobrarMes negocio={negocio} contrato={elegido} lugar={lugarDe(elegido)} periodo={abierta.periodo} cambiar={cambiar} onCerrar={cerrar} onCobrado={(datos, pagoId) => setAbierta({ que: 'recibo', id: elegido.id, datos, pagoId, recien: true, deFicha: abierta.deFicha })} />}
      {abierta?.que === 'recibo' && elegido && <Recibo negocio={negocio} lugar={lugarDe(elegido)} datos={abierta.datos} pagoId={abierta.pagoId} recien={abierta.recien} onCerrar={cerrar} />}
      {abierta?.que === 'terminar' && elegido && <TerminarContrato negocio={negocio} contrato={elegido} lugar={lugarDe(elegido)} cambiar={cambiar} onCerrar={cerrar} />}
      {abierta?.que === 'expensas' && elegido && <CambiarExpensas negocio={negocio} contrato={elegido} lugar={lugarDe(elegido)} cambiar={cambiar} onCerrar={cerrar} />}
      {abierta?.que === 'ficha' && elegido && (
        <Ficha negocio={negocio} contrato={elegido} contratos={contratos} lugar={capital(lugarDe(elegido))} cambiar={cambiar} borrar={borrar} onCerrar={cerrar}
          onCobrar={periodo => setAbierta({ que: 'cobrar', id: elegido.id, periodo, deFicha: true })} onRecibo={pagoId => setAbierta({ que: 'recibo', id: elegido.id, datos: elegido.datos, pagoId, deFicha: true })}
          onEditar={() => setAbierta({ que: 'contrato', id: elegido.id, deFicha: true })} onExpensas={() => setAbierta({ que: 'expensas', id: elegido.id, deFicha: true })} onTerminar={() => setAbierta({ que: 'terminar', id: elegido.id, deFicha: true })} />
      )}
    </div>
  )
}

function Tarjeta({ titulo, ayuda, acciones, children }: { titulo?: string; ayuda?: string; acciones?: ReactNode; children: ReactNode }) {
  return (
    <section className="rv-card" style={{ padding: '4px 16px' }}>
      {titulo && <div className="rv-entre" style={{ padding: '12px 0 4px' }}><div style={{ minWidth: 0 }}><h2 className="rv-h2">{titulo}</h2>{ayuda && <p className="rv-ayuda" style={{ margin: '3px 0 0' }}>{ayuda}</p>}</div>{acciones}</div>}
      <div className="rv-lista">{children}</div>
    </section>
  )
}
function Fila({ titulo, sub, monto, children }: { titulo: ReactNode; sub: string; monto?: string; children?: ReactNode }) {
  return (
    <div className="alct-fila">
      <div className="alct-cuerpo"><span className="alct-titulo">{titulo}</span>{sub && <p className="alct-sub">{sub}</p>}</div>
      {monto && <span className="alct-monto">{monto}</span>}
      <div className="alct-acciones">{children}</div>
    </div>
  )
}
