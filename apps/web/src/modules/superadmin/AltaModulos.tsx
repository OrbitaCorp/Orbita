// Qué se puede crear desde el alta (14/12): un interruptor por módulo. Apagado,
// el alta lo muestra como "Próximamente" y la API no deja crear un negocio de
// ese tipo (src/onboarding/modulos-alta.ts). Lo cambia solo un superadmin y
// rige al instante para quien entre al alta.
//
// Un módulo cuya alta todavía no crea su negocio de verdad (hoy Alquileres y
// Gimnasio: el alta real los mandaría como una tienda) se ve con el
// interruptor bloqueado y el motivo, en vez de dejar prenderlo y que se
// creen negocios rotos.
import { useState } from 'react'
import { platformApi, type AltaModuloFila } from '@/lib/platform/api'
import { useFetch, Card, Loader, ErrorBox, date } from './ui'

const NOMBRE: Record<AltaModuloFila['modulo'], string> = {
  tienda: 'Tienda online', turnos: 'Turnos', alquileres: 'Alquileres', gimnasio: 'Gimnasio', traslados: 'Traslados',
}

export function AltaModulos() {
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
    <Card title="Qué se puede crear" subtitle="Los módulos que el alta deja elegir. Apagado, se ve como «Próximamente» y no se puede crear un negocio de ese tipo.">
      {error ? <ErrorBox msg="No se pudo leer qué módulos están abiertos." /> : !lista ? <Loader /> : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {lista.map((f, i) => (
            <label
              key={f.modulo}
              style={{
                display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0',
                borderTop: i ? '1px solid var(--color-border)' : 'none',
                cursor: f.listo ? 'pointer' : 'default',
              }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>{NOMBRE[f.modulo]}</span>
                <span style={{ display: 'block', fontSize: 12, color: 'var(--color-muted)', marginTop: 2 }}>
                  {!f.listo
                    ? 'Su alta todavía no crea el negocio: se puede abrir cuando esté terminada.'
                    : f.activo ? 'Abierto: cualquiera lo puede crear.' : 'Cerrado: se ve como «Próximamente».'}
                  {f.updatedAt ? ` Último cambio: ${date(f.updatedAt)}.` : ''}
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={f.activo}
                disabled={!f.listo || guardando !== null}
                onChange={() => void cambiar(f)}
                aria-label={`${NOMBRE[f.modulo]}: ${f.activo ? 'abierto' : 'cerrado'}`}
                style={{ width: 18, height: 18, cursor: f.listo ? 'pointer' : 'not-allowed', accentColor: 'var(--color-primary)' }}
              />
            </label>
          ))}
          {aviso && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--color-error)' }}>{aviso}</p>}
        </div>
      )}
    </Card>
  )
}
