// Tarjeta de fidelidad: una tarjeta de sellos virtual. Cada turno atendido de
// un servicio que suma es un sello; con la tarjeta llena, el próximo turno sale
// gratis (o con el descuento elegido) solo, al reservar. La aplica la API
// (reservas-avanzado.service.ts); la persona la ve en "Mi turno".
//
// En los rubros donde sirve (ofrecePuntos) se puede elegir el otro modo: puntos
// que se cambian por premios (PuntosConfig.tsx). Es uno o el otro. Lo cargado
// en el que no se usa queda guardado, por si vuelve.
import { useState } from 'react'
import { Stamp, Gift } from 'lucide-react'
import { OpcionTarjeta } from '../configuracion/ui'
import { ShellFuncion, SecCard, Segmentado, FilaSwitch, VistaCliente, BotonVista } from './ui'
import { ars, servicioBase } from './datosAvanzado'
import { useAvanzadoReal } from './avanzadoReal'
import { PreviewPuntos, PuntosConfig } from './PuntosConfig'
import { borradorDe, deBorrador, ofrecePuntos } from '@/modules/turnos/datos/puntos'
import { AVANZADO_DE_FABRICA, type Fidelidad as Config } from '@/modules/turnos/datos/avanzado'
import type { PropsFuncion } from './tipos'
import { pluralCliente } from '../Clientes'

const CADA = [5, 6, 7, 8, 10]
const PREMIOS = [{ id: 100, label: 'Gratis' }, { id: 50, label: '50% off' }, { id: 30, label: '30% off' }, { id: 20, label: '20% off' }]
const ordinal = (n: number) => `${n}.º`

export default function Fidelidad(p: PropsFuncion) {
  const real = useAvanzadoReal()
  const [f, setF] = useState<Config>(() => real.config?.fidelidad ?? AVANZADO_DE_FABRICA.fidelidad)
  const [puntos, setPuntos] = useState(() => borradorDe(f.puntos))
  const conPuntos = f.modo === 'puntos'
  const servicios = real.servicios.filter(s => !s.pausado)
  const todos = f.servicios === null
  const poner = (c: Partial<Config>) => setF(x => ({ ...x, ...c }))
  const alternar = (id: string) => {
    const actual = f.servicios ?? servicios.map(s => s.id)
    const lista = actual.includes(id) ? actual.filter(x => x !== id) : [...actual, id]
    poner({ servicios: lista.length === servicios.length ? null : lista })
  }

  const guardar = async () => {
    // Los pausados también cuentan: al volver, dan lo que daban.
    const listos = conPuntos ? deBorrador(puntos, real.servicios.map(s => s.id)) : { config: f.puntos }
    if ('error' in listos) return p.avisar?.('Falta un dato', listos.error)
    if (!conPuntos && !todos && (f.servicios ?? []).length === 0) return p.avisar?.('Elegí al menos un servicio', 'O dejá que sumen todos.')
    try {
      await real.guardar({ fidelidad: { ...f, puntos: listos.config, activa: real.config?.fidelidad.activa ?? false } })
      p.avisar?.('Cambios guardados', real.deVerdad ? (conPuntos ? 'Los próximos turnos atendidos ya suman así.' : 'La tarjeta ya cuenta así en tu página.') : 'Es una demo: quedan solo en esta pantalla.')
    } catch (e) {
      p.avisar?.('No se pudo guardar', e instanceof Error ? e.message : 'Probá de nuevo en un rato.')
    }
  }

  const clientes = pluralCliente(p.rubro).toLowerCase()
  // Prender guarda sobre lo último guardado: si recién eligió el otro modo, prendería el que no es.
  const prender = (v: boolean) => (v && real.config && f.modo !== real.config.fidelidad.modo
    ? p.avisar?.('Guardá los cambios primero', 'Después la prendés con lo que elegiste.') : p.onActivo(v))
  const selector = (ofrecePuntos(p.rubro) || conPuntos) && (
    <SecCard titulo="Cómo premiás" bajada="Si después cambiás, lo que ya juntaron no se pasa de uno al otro.">
      <div role="radiogroup" aria-label="Cómo premiás" className="tua-2">
        <OpcionTarjeta activa={!conPuntos} onClick={() => poner({ modo: 'sellos' })} titulo="Sellos" ayuda="Cada tantos turnos, uno gratis o con descuento." />
        <OpcionTarjeta activa={conPuntos} onClick={() => poner({ modo: 'puntos' })} titulo="Puntos y premios" ayuda="Cada turno da puntos y los cambian por premios." />
      </div>
    </SecCard>
  )

  if (conPuntos) return (
    <ShellFuncion
      {...p}
      onActivo={prender}
      bajada="Cada turno atendido da puntos, y se cambian por premios."
      textoOn={`Tus ${clientes} ven sus puntos en el link de cada turno. Los canjeás vos, desde su ficha.`}
      onGuardar={guardar}
      guardando={real.guardando}
      preview={<PreviewPuntos b={puntos} rubro={p.rubro} />}
    >
      {selector}
      <PuntosConfig b={puntos} poner={c => setPuntos(x => ({ ...x, ...c }))} servicios={servicios} rubro={p.rubro} avisar={p.avisar} />
    </ShellFuncion>
  )

  const premioTxt = f.premio === 100 ? 'gratis' : `con ${f.premio}% de descuento`
  return (
    <ShellFuncion
      {...p}
      onActivo={prender}
      bajada={`Cada turno atendido suma un sello y el ${ordinal(f.cada)} sale ${premioTxt}. Se aplica solo al reservar.`}
      textoOn={`Tus ${clientes} ven su tarjeta en el link de cada turno.`}
      onGuardar={guardar}
      guardando={real.guardando}
      preview={<Preview {...p} f={f} />}
    >
      {selector}
      <SecCard titulo="Cada cuántos turnos" bajada="Suman solo los turnos que marcás como atendidos.">
        <Segmentado label="Qué turno es el de premio" valor={f.cada} onChange={v => poner({ cada: v })} opciones={CADA.map(n => ({ id: n, label: `El ${ordinal(n)}` }))} />
      </SecCard>

      <SecCard titulo="El premio" bajada="Si cobrás seña, baja en la misma proporción.">
        <Segmentado label="Premio" valor={f.premio} onChange={v => poner({ premio: v })} opciones={PREMIOS} />
      </SecCard>

      <SecCard titulo="Qué servicios suman">
        <FilaSwitch titulo="Todos" on={todos} onChange={v => poner({ servicios: v ? null : servicios.map(s => s.id) })} />
        {!todos && (
          <fieldset style={{ border: 0, padding: 0, margin: '12px 0 0', display: 'grid', gap: 8 }}>
            <legend className="rv-sr">Servicios que suman sellos</legend>
            {servicios.map(s => (
              <label key={s.id} className="rv-check" style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 36 }}>
                <input type="checkbox" checked={(f.servicios ?? []).includes(s.id)} onChange={() => alternar(s.id)} />
                <span>{s.nombre}</span>
              </label>
            ))}
            {servicios.length === 0 && <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no cargaste servicios.</p>}
          </fieldset>
        )}
      </SecCard>
    </ShellFuncion>
  )
}

function Preview({ rubro, f }: PropsFuncion & { f: Config }) {
  const base = servicioBase(rubro)
  const meta = f.cada - 1
  const sellos = Math.min(meta - 1, Math.max(1, meta - 2))
  const falta = meta - sellos
  return (
    <VistaCliente rubro={rubro} nota="En el link de su turno, con sellos de ejemplo.">
      <div>
        <div className="tua-titulo" style={{ fontSize: 19 }}>Tu tarjeta</div>
        <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2 }}>
          Te {falta === 1 ? 'falta 1 turno' : `faltan ${falta} turnos`} para tu turno {f.premio === 100 ? 'gratis' : `con ${f.premio}% off`}.
        </div>
      </div>
      <div role="img" aria-label={`${sellos} de ${meta} sellos`} style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(meta + 1, 5)}, 1fr)`, gap: 8 }}>
        {Array.from({ length: meta + 1 }, (_, i) => {
          const lleno = i < sellos
          const premio = i === meta
          return (
            <span key={i} style={{
              aspectRatio: '1', borderRadius: 999, display: 'grid', placeItems: 'center',
              border: `1.5px ${lleno ? 'solid' : 'dashed'} ${lleno || premio ? 'var(--color-primary)' : 'var(--color-border)'}`,
              background: lleno ? 'var(--color-primary)' : premio ? 'var(--color-primary-bg)' : 'transparent',
              color: lleno ? 'var(--color-on-primary)' : 'var(--color-primary)',
            }}>
              {lleno ? <Stamp size={15} aria-hidden /> : premio ? <Gift size={15} aria-hidden /> : null}
            </span>
          )
        })}
      </div>
      <div style={{ fontSize: 12, color: 'var(--color-body)' }}>
        {base.nombre}: {ars(base.precio)} · el turno de premio, {f.premio === 100 ? ars(0) : ars(Math.round(base.precio * (100 - f.premio) / 100))}
      </div>
      <BotonVista aviso="Demo: abre la página de reservas.">Reservar mi próximo turno</BotonVista>
    </VistaCliente>
  )
}
