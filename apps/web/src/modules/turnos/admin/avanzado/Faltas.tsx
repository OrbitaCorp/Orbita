// Regla para quien falta: a la persona que faltó sin avisar, el próximo turno
// que reserve por la página le queda a confirmar y con seña; con varias faltas,
// ya no reserva sola y tiene que escribirle al negocio. Las faltas se cuentan
// desde la última vez que vino. La aplica la API (reservas-avanzado.service.ts).
import { useState } from 'react'
import { UserX, Wallet, Ban, CircleAlert } from 'lucide-react'
import { ShellFuncion, SecCard, Segmentado, VistaCliente, BotonVista } from './ui'
import { ars, servicioBase } from './datosAvanzado'
import { useAvanzadoReal } from './avanzadoReal'
import { AVANZADO_DE_FABRICA, type Ausencias } from '@/modules/turnos/datos/avanzado'
import type { PropsFuncion } from './tipos'

const SENAS = [{ id: 30, label: '30%' }, { id: 50, label: '50%' }, { id: 100, label: 'Todo' }]
const TOPES = [{ id: 0, label: 'Nunca' }, { id: 2, label: 'Con 2' }, { id: 3, label: 'Con 3' }, { id: 5, label: 'Con 5' }]

export default function Faltas(p: PropsFuncion) {
  const real = useAvanzadoReal()
  const [a, setA] = useState<Ausencias>(() => real.config?.ausencias ?? AVANZADO_DE_FABRICA.ausencias)
  const [verBloqueo, setVerBloqueo] = useState(false)
  const poner = (c: Partial<Ausencias>) => setA(x => ({ ...x, ...c }))

  const guardar = async () => {
    try {
      await real.guardar({ ausencias: { ...a, activa: real.config?.ausencias.activa ?? false } })
      p.avisar?.('Cambios guardados', real.deVerdad ? 'La regla ya corre en tu página.' : 'Es una demo: quedan solo en esta pantalla.')
    } catch (e) {
      p.avisar?.('No se pudo guardar', e instanceof Error ? e.message : 'Probá de nuevo en un rato.')
    }
  }

  return (
    <ShellFuncion
      {...p}
      bajada="Quien faltó sin avisar no reserva igual que los demás: su próximo turno queda a confirmar y con seña. Si vuelve y lo atendés, arranca de cero."
      textoOn="Se aplica a lo que se reserva por tu página. Lo que cargás vos desde el panel no cambia."
      onGuardar={guardar}
      guardando={real.guardando}
      preview={<Preview {...p} a={a} bloqueo={verBloqueo && a.bloquearTras > 0} onBloqueo={setVerBloqueo} />}
    >
      <SecCard titulo="Cómo se cuenta una falta" Icon={UserX}>
        <p className="rv-ayuda" style={{ margin: 0 }}>
          Una falta es un turno que marcaste como <b>Ausente</b> en la agenda. Se cuentan las faltas desde la última vez que vino: si
          después lo atendiste, no cuentan más.
        </p>
      </SecCard>

      <SecCard titulo="Con una falta" Icon={Wallet} bajada="El turno queda a confirmar por vos, y para reservar paga una seña.">
        <Segmentado label="Seña que se le pide" valor={a.senaPct} onChange={v => poner({ senaPct: v })} opciones={SENAS} />
        <p className="rv-ayuda" style={{ margin: '10px 0 0' }}>Si tu seña de siempre es más alta, queda la tuya.</p>
      </SecCard>

      <SecCard titulo="Cuándo ya no reserva sola" Icon={Ban} bajada="Con tantas faltas, la página no le toma el turno y le pide que te escriba.">
        <Segmentado label="Con cuántas faltas" valor={a.bloquearTras} onChange={v => poner({ bloquearTras: v })} opciones={TOPES} />
      </SecCard>
    </ShellFuncion>
  )
}

function Preview({ rubro, a, bloqueo, onBloqueo }: PropsFuncion & { a: Ausencias; bloqueo: boolean; onBloqueo: (v: boolean) => void }) {
  const base = servicioBase(rubro)
  const sena = Math.round(base.precio * a.senaPct / 100)
  return (
    <VistaCliente rubro={rubro} nota="Lo que ve al reservar alguien que faltó la última vez.">
      {a.bloquearTras > 0 && (
        <Segmentado label="Ver como" valor={bloqueo ? 'tope' : 'una'} onChange={v => onBloqueo(v === 'tope')} lleno
          opciones={[{ id: 'una', label: '1 falta' }, { id: 'tope', label: `${a.bloquearTras} faltas` }]} />
      )}
      {bloqueo ? (
        <>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <CircleAlert size={18} aria-hidden style={{ color: 'var(--color-text)', flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 13.5, color: 'var(--color-text)' }}>No pudimos tomar tu turno por internet: escribile al negocio y lo coordinan.</div>
          </div>
          <BotonVista aviso="Demo: abre el WhatsApp del negocio.">Escribir por WhatsApp</BotonVista>
        </>
      ) : (
        <>
          <div>
            <div className="tua-titulo" style={{ fontSize: 19 }}>Confirmá tu turno</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2 }}>{base.nombre} · jueves 10:00</div>
          </div>
          <div style={{ display: 'grid', gap: 6, fontSize: 13, color: 'var(--color-body)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Precio</span><b>{ars(base.precio)}</b></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Seña para reservar</span><b>{ars(sena)}</b></div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>El negocio te confirma el turno.</div>
          <BotonVista aviso="Demo: sigue con el pago de la seña.">Reservar y pagar la seña</BotonVista>
        </>
      )}
    </VistaCliente>
  )
}
