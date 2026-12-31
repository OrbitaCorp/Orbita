// Tarjeta de fidelidad: una tarjeta de sellos virtual. Cada turno atendido de
// un servicio que suma es un sello; con la tarjeta llena, el próximo turno sale
// gratis (o con el descuento elegido) solo, al reservar. La aplica la API
// (reservas-avanzado.service.ts); la persona la ve en "Mi turno".
//
// En los rubros donde sirve (ofrecePuntos) se puede elegir el otro modo: puntos
// que se cambian por premios (PuntosConfig.tsx). Es uno o el otro. Lo cargado
// en el que no se usa queda guardado, por si vuelve.
import { useState } from 'react'
import { AVANZADO_DE_FABRICA, LIMITES, type Fidelidad as Config } from '@/modules/turnos/datos/avanzado'
import { borradorDe, deBorrador, ofrecePuntos } from '@/modules/turnos/datos/puntos'
import { pluralCliente } from '../Clientes'
import { Elegir, Valor, con } from '../configuracion/opciones'
import { useAvanzadoReal, useGuardarParte } from './avanzadoReal'
import { BotonDibujado, Sellos, sellosDeEjemplo } from './dibujos'
import { PreviewPuntos, PuntosConfig } from './PuntosConfig'
import { Bloque, Boton, Pastillas, ShellFuncion, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

export default function Fidelidad(p: PropsFuncion) {
  const real = useAvanzadoReal()
  const guardarParte = useGuardarParte(p.avisar)
  const [f, setF] = useState<Config>(() => real.config?.fidelidad ?? AVANZADO_DE_FABRICA.fidelidad)
  const [puntos, setPuntos] = useState(() => borradorDe(f.puntos))
  const conPuntos = f.modo === 'puntos'
  const servicios = real.servicios.filter(s => !s.pausado)
  const suma = (id: string) => f.servicios === null || f.servicios.includes(id)
  const poner = (c: Partial<Config>) => setF(x => ({ ...x, ...c }))
  const alternar = (id: string) => {
    const lista = servicios.map(s => s.id).filter(x => (x === id ? !suma(x) : suma(x)))
    poner({ servicios: lista.length === servicios.length ? null : lista })
  }
  const clientes = pluralCliente(p.rubro).toLowerCase()

  /** Encender también guarda lo que está en pantalla: lo que se ve es lo que corre. */
  const guardar = async (encender = false) => {
    // Los pausados también cuentan: al volver, dan lo que daban.
    const listos = conPuntos ? deBorrador(puntos, real.servicios.map(s => s.id)) : { config: f.puntos }
    if ('error' in listos) return p.avisar?.('Falta un dato', listos.error)
    if (!conPuntos && servicios.length > 0 && !servicios.some(s => suma(s.id))) return p.avisar?.('Elegí al menos un servicio', 'O dejá que sumen todos.')
    await guardarParte({ fidelidad: { ...f, puntos: listos.config, activa: encender || (real.config?.fidelidad.activa ?? false) } },
      encender ? 'Tarjeta encendida' : 'Cambios guardados', encender ? `Tus ${clientes} ya la ven en el link de su turno.` : 'Los próximos turnos atendidos ya suman así.')
  }

  return (
    <ShellFuncion {...p} onActivo={v => (v ? void guardar(true) : p.onActivo(false))} onGuardar={() => guardar()} guardando={real.guardando}
      preview={conPuntos ? <PreviewPuntos b={puntos} rubro={p.rubro} /> : <Preview {...p} f={f} />}>
      {(ofrecePuntos(p.rubro) || conPuntos) && (
        <Bloque>
          <Elegir nombre="¿Cómo premiás?" valor={f.modo} opciones={[{ id: 'sellos', label: 'Con sellos' }, { id: 'puntos', label: 'Con puntos' }]} onChange={modo => poner({ modo })}
            ayuda={real.config && f.modo !== real.config.fidelidad.modo ? 'Lo que ya juntaron no se pasa de uno al otro.' : undefined} />
        </Bloque>
      )}
      {conPuntos ? <PuntosConfig b={puntos} poner={c => setPuntos(x => ({ ...x, ...c }))} servicios={servicios} rubro={p.rubro} avisar={p.avisar} /> : <>
        <Bloque>
          <Valor nombre="¿Qué turno es el de regalo?" valor={f.cada} opciones={con([5, 6, 7, 8, 10], n => `El ${n}.º`)} unidades={[{ id: 1, label: 'turnos' }]} min={LIMITES.cada[0]} max={LIMITES.cada[1]} onChange={cada => poner({ cada })} />
        </Bloque>
        <Bloque>
          <Valor nombre="¿Cuál es el regalo?" valor={f.premio} opciones={con([100, 50, 30, 20], n => (n === 100 ? 'Gratis' : `${n}% menos`))} unidades={[{ id: 1, label: '% menos' }]} min={LIMITES.premio[0]} max={LIMITES.premio[1]} onChange={premio => poner({ premio })} />
        </Bloque>
        {servicios.length > 0 && (
          <Bloque titulo="¿Qué servicios suman?" accion={servicios.length > 6 && <Boton variant="ghost" size="sm" onClick={() => poner({ servicios: f.servicios === null ? [] : null })}>{f.servicios === null ? 'Sacar todos' : 'Elegir todos'}</Boton>}>
            <Pastillas nombre="Servicios que suman sellos" opciones={servicios.map(s => ({ id: s.id, label: s.nombre }))} elegidas={suma} onTocar={alternar} />
          </Bloque>
        )}
      </>}
    </ShellFuncion>
  )
}

function Preview({ rubro, f }: PropsFuncion & { f: Config }) {
  const falta = f.cada - 1 - sellosDeEjemplo(f.cada)
  return (
    <VistaCliente rubro={rubro} titulo={<>Te {falta === 1 ? 'falta 1 turno' : `faltan ${falta} turnos`} para el {f.premio === 100 ? 'gratis' : `de ${f.premio}% menos`}</>}
      nota={`La ven en el link de su turno. Suman los que marcás como atendidos, y el regalo se aplica solo.`}>
      <Sellos cada={f.cada} Icon={rubro.Icon} grande />
      <span style={{ display: 'block', marginTop: 28 }}><BotonDibujado>Reservar mi próximo turno</BotonDibujado></span>
    </VistaCliente>
  )
}
