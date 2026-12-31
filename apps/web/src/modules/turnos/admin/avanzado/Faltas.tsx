// Regla para quien falta: a la persona que faltó sin avisar, el próximo turno
// que reserve por la página le queda a confirmar y con seña; con varias faltas,
// ya no reserva sola y tiene que escribirle al negocio. Las faltas se cuentan
// desde la última vez que vino. La aplica la API (reservas-avanzado.service.ts).
import { useState } from 'react'
import { AVANZADO_DE_FABRICA, LIMITES, type Ausencias } from '@/modules/turnos/datos/avanzado'
import { Valor, con } from '../configuracion/opciones'
import { useAvanzadoReal, useGuardarParte } from './avanzadoReal'
import { BotonDibujado, Sena, servicioDe } from './dibujos'
import { Bloque, ShellFuncion, VistaCliente } from './ui'
import type { PropsFuncion } from './tipos'

export default function Faltas(p: PropsFuncion) {
  const real = useAvanzadoReal()
  const guardarParte = useGuardarParte(p.avisar)
  const [a, setA] = useState<Ausencias>(() => real.config?.ausencias ?? AVANZADO_DE_FABRICA.ausencias)
  const poner = (c: Partial<Ausencias>) => setA(x => ({ ...x, ...c }))
  const base = servicioDe(p.rubro, real.servicios.filter(s => !s.pausado))

  /** Encender también guarda lo que está en pantalla. */
  const guardar = (encender = false) => guardarParte({ ausencias: { ...a, activa: encender || (real.config?.ausencias.activa ?? false) } },
    encender ? 'Regla encendida' : 'Cambios guardados', 'La regla ya corre en tu página.')

  return (
    <ShellFuncion {...p} onActivo={v => (v ? void guardar(true) : p.onActivo(false))} onGuardar={() => guardar()} guardando={real.guardando}
      preview={<>
        <VistaCliente rubro={p.rubro} titulo="Confirmá tu turno" bajada="El negocio te lo confirma después de la seña." nota={null}>
          <Sena servicio={base.nombre} precio={base.precio} pct={a.senaPct} />
        </VistaCliente>
        {a.bloquearTras > 0 && (
          <VistaCliente rubro={p.rubro} chica titulo={`Con ${a.bloquearTras} ${a.bloquearTras === 1 ? 'falta' : 'faltas'}`} bajada="No pudimos tomar tu turno por internet: escribile al negocio y lo coordinan." nota={null}>
            <BotonDibujado>Escribir por WhatsApp</BotonDibujado>
          </VistaCliente>
        )}
        <p className="tua-nota">Así lo ve quien faltó. Los turnos que cargás vos no cambian.</p>
      </>}>
      <Bloque>
        <Valor nombre="Con una falta, ¿cuánta seña deja?" valor={a.senaPct} opciones={con([30, 50, 100], n => (n === 100 ? 'Todo' : `${n}%`))} unidades={[{ id: 1, label: '%' }]} min={LIMITES.senaPct[0]} max={LIMITES.senaPct[1]} onChange={senaPct => poner({ senaPct })}
          ayuda="Es una falta cada turno que marcás como ausente. Si tu seña de siempre es más alta, vale esa." />
      </Bloque>
      <Bloque>
        <Valor nombre="¿Cuándo ya no reserva solo?" valor={a.bloquearTras} opciones={con([0, 2, 3, 5], n => (n ? `Con ${n} faltas` : 'Nunca'))} unidades={[{ id: 1, label: 'faltas' }]} min={1} max={LIMITES.bloquearTras[1]} onChange={bloquearTras => poner({ bloquearTras })}
          ayuda="Si vuelve y lo atendés, arranca de cero." />
      </Bloque>
    </ShellFuncion>
  )
}
