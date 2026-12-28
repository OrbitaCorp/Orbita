// Facturación ARCA de un negocio, para habilitar su CUIT. Solo aparece si cargó sus datos fiscales.
import { useCallback, useEffect, useState } from 'react'
import { platformApi } from '@/lib/platform/api'
import { Card, btnGhostSm } from './ui'

type Fila = Awaited<ReturnType<typeof platformApi.arcaList>>[number]

export function ArcaCard({ businessId }: { businessId: string }) {
  const [fila, setFila] = useState<Fila | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  const cargar = useCallback(() => {
    platformApi.arcaList()
      .then((filas) => setFila(filas.find((f) => f.businessId === businessId) ?? null))
      .catch(() => setFila(null))
  }, [businessId])
  useEffect(cargar, [cargar])

  if (!fila) return null

  async function cambiar(habilitar: boolean) {
    setGuardando(true)
    setError(null)
    setAviso(null)
    try {
      const r = await platformApi.arcaHabilitar(businessId, habilitar)
      setAviso(r.aviso)
      cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Card
      title="Facturación ARCA"
      subtitle={fila.habilitadaAt ? 'CUIT habilitado para emitir' : 'Pendiente: aceptá la delegación en ARCA y confirmá que el CUIT es de este negocio'}
      action={
        // Habilitar es lo que hay que hacer y es un botón; deshabilitar casi nunca hace falta y queda como texto.
        <button className={fila.habilitadaAt ? 'cl-texto' : 'ds-hover'} style={fila.habilitadaAt ? undefined : btnGhostSm} disabled={guardando} onClick={() => cambiar(!fila.habilitadaAt)}>
          {fila.habilitadaAt ? 'Deshabilitar' : guardando ? 'Comprobando en ARCA…' : 'Habilitar CUIT'}
        </button>
      }
    >
      <dl className="sa-datos">
        <div><dt>Razón social</dt><dd>{fila.razonSocial}</dd></div>
        <div><dt>CUIT</dt><dd>{fila.cuit}</dd></div>
        <div><dt>Punto de venta</dt><dd>{fila.puntoVenta}</dd></div>
      </dl>
      {aviso && <div role="status" className="sa-nota" style={{ marginTop: 10 }}>{aviso}</div>}
      {error && <div role="alert" className="sa-nota" style={{ marginTop: 10, color: 'var(--chip-error-fg)' }}>{error}</div>}
    </Card>
  )
}
