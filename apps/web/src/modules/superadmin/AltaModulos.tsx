// Qué se puede crear desde el alta (14/12): un interruptor por módulo. Apagado,
// el alta lo muestra como "Próximamente" y la API no deja crear un negocio de
// ese tipo (src/onboarding/modulos-alta.ts). Lo cambia solo un superadmin y
// rige al instante para quien entre al alta. El resto del equipo ve cómo está,
// con los interruptores quietos (`puedeCambiar`).
//
// Un módulo cuya alta todavía no crea su negocio de verdad (hoy Alquileres y
// Gimnasio: el alta real los mandaría como una tienda) se ve con el
// interruptor bloqueado y el motivo, en vez de dejar prenderlo y que se
// creen negocios rotos.
import { useState } from 'react'
import { platformApi, type AltaModuloFila } from '@/lib/platform/api'
import { useFetch, Card, Loader, ErrorBox, date } from './ui'

const NOMBRE: Record<AltaModuloFila['modulo'], string> = {
  tienda: 'Tienda online', turnos: 'Turnos', alquileres: 'Alquileres', gimnasio: 'Gimnasio', traslados: 'Traslados', pos: 'Punto de venta',
}

export function AltaModulos({ puedeCambiar = true }: { puedeCambiar?: boolean }) {
  const [recarga, setRecarga] = useState(0)
  const { data, error } = useFetch(() => platformApi.altaModulos(), [recarga])
  const [filas, setFilas] = useState<AltaModuloFila[] | null>(null)
  const [guardando, setGuardando] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const lista = filas ?? data

  async function cambiar(f: AltaModuloFila) {
    setAviso('')
    setGuardando(f.modulo)
    try {
      setFilas(await platformApi.setAltaModulo(f.modulo, !f.activo))
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo guardar.')
      setFilas(null)
      setRecarga((k) => k + 1)
    } finally {
      setGuardando(null)
    }
  }

  return (
    <Card title="Qué se puede crear" subtitle={puedeCambiar ? 'El cambio rige al instante para quien entre al alta.' : 'Lo que hoy se puede dar de alta. Abrirlo o cerrarlo es de un superadmin.'}>
      {error ? <ErrorBox msg="No se pudo leer qué módulos están abiertos." /> : !lista ? <Loader /> : (
        <div className="co-modulos">
          {lista.map((f) => {
            const adentro = (
              <>
                <b>{NOMBRE[f.modulo]}</b>
                <em data-cerrado={f.activo ? undefined : ''}>{f.activo ? 'Abierto' : 'Cerrado'}</em>
                {puedeCambiar && (
                  <input
                    type="checkbox"
                    role="switch"
                    className="co-llave"
                    checked={f.activo}
                    disabled={!f.listo || guardando !== null}
                    onChange={() => void cambiar(f)}
                    aria-label={`${NOMBRE[f.modulo]}: ${f.activo ? 'abierto' : 'cerrado'}`}
                  />
                )}
                <small>
                  {!f.listo
                    ? 'Su alta todavía no crea el negocio: se puede abrir cuando esté terminada.'
                    : f.activo ? 'Cualquiera lo puede crear.' : 'En el alta se ve como «Próximamente» y no se puede crear.'}
                  {f.updatedAt ? ` Último cambio: ${date(f.updatedAt)}.` : ''}
                </small>
              </>
            )
            // Quien solo mira no tiene interruptor: una llave que no se puede mover parece rota.
            return puedeCambiar
              ? <label key={f.modulo} data-trabado={f.listo ? undefined : ''}>{adentro}</label>
              : <div key={f.modulo} className="co-quieto">{adentro}</div>
          })}
          {aviso && <div style={{ marginTop: 10 }}><ErrorBox msg={aviso} /></div>}
        </div>
      )}
    </Card>
  )
}
