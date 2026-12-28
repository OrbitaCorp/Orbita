// Contratos y cobros: la pantalla de inicio de quien alquila por mes. Arriba,
// cómo viene el mes; después, quién debe, el que hace más que debe primero. Las
// cuotas no se guardan: salen del contrato (cuotasDe) menos lo que ya pagó.
import { useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import { Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, laUnidad, palabrasDe } from '../../datos'
import { deTipo } from '../../datos/registros'
import { CSS_RESUMEN, Titular } from '../resumen'
import type { PropsModulo } from './comunes'
import { BotonWhatsApp, CSS_CONTRATOS } from './contratoPiezas'
import { CambiarExpensas, CobrarMes, Ficha, FormularioContrato, Recibo, TerminarContrato } from './contratoVentanas'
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

  const debeDe = (c: Contrato) => deben.find(d => d.c.id === c.id)
  const filaContrato = (c: Contrato) => {
    const debe = debeDe(c)
    return (
      <li key={c.id}><button type="button" className="ing-debe" onClick={() => setAbierta({ que: 'ficha', id: c.id })} aria-label={`Ver el contrato de ${c.datos.inquilino}`}><span><b>{c.datos.inquilino}</b><small>{capital(lugarDe(c))}{c.datos.patente ? `, ${c.datos.patente}` : ''}. {c.estado === 'terminado' && c.datos.terminadoEl ? `Se fue el ${fechaTxt(c.datos.terminadoEl)}` : c.datos.inicio > HOY ? `Empieza el ${fechaTxt(c.datos.inicio)}` : c.datos.fin ? `Hasta el ${fechaTxt(c.datos.fin)}` : 'Sin fecha de fin'}</small></span><strong style={debe ? { color: 'var(--chip-error-fg)' } : undefined}>{debe ? `Debe ${pesos(debe.total)}` : pesos(precioActual(c.datos, HOY))}</strong></button></li>
    )
  }
  const nuevo = <button type="button" className="rv-btn rv-btn--primario res-grande" onClick={() => setAbierta({ que: 'contrato' })}><Plus size={20} aria-hidden /> Alquilarle a alguien</button>
  const partes = totalMes.cobrado + totalMes.falta

  if (!negocio.propiedades.length && !contratos.length) return (
    <div className="rv-pagina res"><style>{CSS_RESUMEN}</style>
      <h1 className="res-titular">{modulo.label}</h1>
      <Vacio titulo={`Todavía no cargaste ${palabras.genero === 'm' ? 'ningún' : 'ninguna'} ${palabras.unidad}`} texto={`Cargá primero ${laUnidad(palabras)} desde el menú. Después volvé acá a anotar quién alquila.`} />
    </div>
  )

  return (
    <div className="rv-pagina res ctr"><style>{CSS_RESUMEN + CSS_CONTRATOS + CSS}</style>
      <Titular bajada={contratos.length ? <>Cobrado este mes: <b>{pesos(esteMes.cobrado)}</b>.{esteMes.falta > 0 && <> Faltan {pesos(esteMes.falta)}.</>}</> : 'Anotá quién alquila, cuánto paga y qué día. Acá vas a ver quién debe cada mes.'}>
        <span className="rv-sr">{modulo.label}: </span>{!contratos.length ? 'Todavía no hay contratos' : vencido > 0 ? `Te deben ${pesos(vencido)}` : 'Nadie te debe nada'}
      </Titular>

      {deben.length > 0 && <ul className="ctr-deudas">{deben.map(d => (
        <li key={d.c.id}>
          <button type="button" className="ctr-quien" onClick={() => setAbierta({ que: 'ficha', id: d.c.id })} aria-label={`Ver el contrato de ${d.c.datos.inquilino}`}><span><b>{d.c.datos.inquilino}</b><small>{capital(lugarDe(d.c))}, {d.vencidas.map(x => periodoTxt(x.periodo)).join(', ')}. Venció hace {cuenta(d.dias, 'día', 'días')}{d.c.estado === 'terminado' ? '. Ya se fue' : ''}</small></span><strong>{pesos(d.total)}</strong></button>
          <div><button type="button" className="rv-btn aln-plata" onClick={() => setAbierta({ que: 'cobrar', id: d.c.id })} aria-label={`Cobré a ${d.c.datos.inquilino}`}>Me pagó</button><BotonWhatsApp className="rv-btn" telefono={d.c.datos.telefono} quien={d.c.datos.inquilino} texto={mensajeDeuda(negocio, d.c.datos, lugarDe(d.c), d.vencidas)}>Recordarle</BotonWhatsApp></div>
        </li>
      ))}</ul>}
      {vencen.length > 0 && <><h2>Para renovar o terminar</h2><ul className="res-lista">{vencen.map(c => <li key={c.id}><button type="button" className="ing-debe" onClick={() => setAbierta({ que: 'ficha', id: c.id })}><span><b>{c.datos.inquilino}</b><small>{capital(lugarDe(c))}. {plazoCumplido(c, HOY) ? 'Terminó' : 'Termina'} el {fechaTxt(c.datos.fin!)}</small></span><ChevronRight size={18} aria-hidden /></button></li>)}</ul></>}

      <h2>{capital(palabras.unidades)}{libres ? `: ${cuenta(libres, 'libre', 'libres')}` : ''}</h2>
      <ul className="ctr-puertas">{lugares.map(({ p, ocupa, sigue }) => {
        const debe = ocupa && debeDe(ocupa)
        return (
          <li key={p.id}><button type="button" data-estado={!ocupa ? 'libre' : debe ? 'debe' : 'aldia'} onClick={() => setAbierta(ocupa ? { que: 'ficha', id: ocupa.id } : { que: 'contrato', recursoId: p.id })} aria-label={`${p.nombre}: ${ocupa ? `${ocupa.datos.inquilino}, ${debe ? `debe ${pesos(debe.total)}` : 'al día'}` : 'libre, alquilarla'}`}>
            <small>{p.nombre}</small><b>{ocupa ? ocupa.datos.inquilino : 'Libre'}</b><span>{ocupa ? (debe ? `Debe ${pesos(debe.total)}` : plazoCumplido(ocupa, HOY) ? 'Terminó el plazo' : 'Al día') : sigue ? `Entra ${sigue.datos.inquilino} el ${fechaTxt(sigue.datos.inicio)}` : p.mensual ? `${pesos(p.mensual.precioMes)} por mes` : 'Tocá para alquilar'}</span>{ocupa?.datos.patente && <em>{ocupa.datos.patente}</em>}
          </button></li>
        )
      })}</ul>
      <div style={{ marginTop: 14 }}>{nuevo}</div>

      {contratos.length > 0 && <>
        <div className="ctr-cab"><button type="button" className="rv-btn" onClick={() => setMes(moverPeriodo(mes, -1))} aria-label="Mes anterior"><ChevronLeft size={20} aria-hidden /></button><h2 aria-live="polite">{capital(periodoTxt(mes))}</h2><button type="button" className="rv-btn" onClick={() => setMes(moverPeriodo(mes, 1))} aria-label="Mes siguiente"><ChevronRight size={20} aria-hidden /></button></div>
        {partes > 0 && <><div className="ctr-barra" role="img" aria-label={`Cobraste ${pesos(totalMes.cobrado)} de ${pesos(partes)}`}><i style={{ width: `${(totalMes.cobrado / partes) * 100}%` }} /></div><p className="res-sub" style={{ marginTop: 8 }}>Cobraste <b>{pesos(totalMes.cobrado)}</b> de {pesos(partes)}.</p></>}
        {delMes.length ? <ul className="res-lista">{delMes.map(({ c, q: cuota }) => (
          <li key={c.id} className="res-persona"><button type="button" onClick={() => setAbierta({ que: 'ficha', id: c.id })} aria-label={`Ver el contrato de ${c.datos.inquilino}`}><span><b>{c.datos.inquilino}</b><small>{capital(lugarDe(c))}. {cuota.falta === 0 ? 'Pagó' : cuota.pagado > 0 ? `Pagó ${pesos(cuota.pagado)} de ${pesos(cuota.monto)}` : `${cuota.estado === 'vencida' ? 'Venció' : 'Vence'} el ${fechaTxt(cuota.vence)}`}</small></span></button>
            {cuota.falta > 0 ? <button type="button" className="rv-btn aln-plata" onClick={() => setAbierta({ que: 'cobrar', id: c.id, periodo: mes })} aria-label={`Cobré ${periodoTxt(mes)} a ${c.datos.inquilino}`}>{pesos(cuota.falta)}</button> : <small style={{ paddingRight: 6, display: 'flex', alignItems: 'center', gap: 4 }}><Check size={17} aria-hidden style={{ color: '#15935D' }} />{pesos(cuota.pagado)}</small>}</li>
        ))}</ul> : <p className="res-sub">Ese mes no hay nada para cobrar.</p>}
      </>}

      {contratos.length > 5 || terminados.length > 0 ? <>
        <h2>Buscar</h2>
        <label className="rv-campo"><span className="rv-sr">Buscar un contrato</span><input className="rv-input" style={{ minHeight: 52, borderRadius: 14, fontSize: 16 }} type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={negocio.rubro === 'cochera' ? 'Patente, persona o lugar' : 'Persona, lugar o documento'} /></label>
        {q.trim() ? (encontrados.length ? <ul className="res-lista" style={{ marginTop: 10 }}>{encontrados.map(filaContrato)}</ul> : <Vacio titulo={`Nada coincide con “${q.trim()}”`} />)
          : terminados.length > 0 && <><button type="button" className="rv-btn" style={{ minHeight: 48, marginTop: 10, borderRadius: 14 }} aria-expanded={verTerminados} onClick={() => setVerTerminados(!verTerminados)}>{verTerminados ? 'Ocultar los terminados' : `Ver los terminados (${terminados.length})`}</button>{verTerminados && <ul className="res-lista" style={{ marginTop: 10 }}>{terminados.map(filaContrato)}</ul>}</>}
      </> : null}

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

const CSS = `
  .ctr { max-width: 860px; }
  .ctr-deudas { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .ctr-deudas > li { border-radius: 20px; background: #C8372D; color: #FFFFFF; padding: 6px 6px 12px; } .ctr-deudas > li > div { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; padding: 0 10px; } .ctr-deudas .rv-btn { min-height: 48px; border: 0; border-radius: 13px; font-size: 15.5px; } .ctr-deudas .rv-btn:not(.aln-plata) { background: #FFFFFF; color: #8E1F17; }
  .ctr-quien { appearance: none; width: 100%; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 12px 10px; border-radius: 14px; } .ctr-quien b { display: block; font-size: 19px; letter-spacing: -0.02em; } .ctr-quien small { display: block; margin-top: 2px; font-size: 14.5px; line-height: 1.35; color: #FFE1DD; } .ctr-quien strong { font-size: 23px; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
  .ctr-quien:focus-visible, .ctr-puertas button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  /* Las puertas: cada unidad con quién vive adentro. La libre, en línea de puntos. */
  .ctr-puertas { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(142px, 1fr)); gap: 10px; }
  .ctr-puertas button { appearance: none; position: relative; width: 100%; height: 100%; min-height: 128px; padding: 14px 26px 12px 14px; border: 0; border-radius: 14px 14px 4px 4px; background: #12275A; color: #FFFFFF; font: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 3px; }
  .ctr-puertas button::after { content: ''; position: absolute; right: 11px; top: 52%; width: 10px; height: 10px; border-radius: 50%; background: #FFC83D; }
  .ctr-puertas small { font-size: 14px; color: #C9D8F7; } .ctr-puertas b { font-size: 17px; line-height: 1.2; overflow-wrap: anywhere; } .ctr-puertas span { margin-top: auto; font-size: 14px; line-height: 1.3; } .ctr-puertas em { font-style: normal; font-size: 14px; font-weight: 700; letter-spacing: 0.04em; }
  .ctr-puertas button[data-estado='aldia'] span { color: #8FE8C6; } .ctr-puertas button[data-estado='debe'] { background: #8E1F17; } .ctr-puertas button[data-estado='debe'] small { color: #FFD9D4; }
  .ctr-puertas button[data-estado='libre'] { background: var(--color-bg); color: var(--color-text); border: 2px dashed var(--color-border-strong); } .ctr-puertas button[data-estado='libre'] :is(small, span) { color: var(--color-body); }
  .ctr-cab { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 30px 0 12px; } .res .ctr-cab h2 { margin: 0; } .ctr-cab .rv-btn { width: 48px; min-height: 48px; padding: 0; border-radius: 14px; }
  .ctr-barra { height: 16px; border-radius: 8px; background: color-mix(in srgb, var(--color-text) 12%, transparent); overflow: hidden; } .ctr-barra i { display: block; height: 100%; background: #35B07D; }
`
