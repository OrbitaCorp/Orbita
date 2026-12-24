// Las novedades del panel de Turnos: el botón del encabezado (con un punto si hay algo sin leer) y el modal. Son el
// mismo botón, el mismo modal y las mismas reglas que en Tienda (modules/ventas/panel/ayuda), con la lista de Turnos
// (./novedades.ts). Lo monta PanelTurnos solo para el dueño o un administrador de un negocio real, en su propio panel.
//
// Al entrar al Resumen se abre solo si hay algo sin leer, una vez por visita. A quien recién crea su negocio no
// (`abrirSolo` en falso, todavía sin clientes): ahí todo es nuevo, y tiene el botón.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { guardarAyuda, leerAyuda } from '@/modules/ventas/panel/ayuda/almacen'
import ModalNovedades from '@/modules/ventas/panel/ayuda/ModalNovedades'
import { BotonDeNovedades, useNovedades } from '@/modules/ventas/panel/ayuda/NovedadesBoton'
import { conNovedadLeida, indiceInicialNovedades, novedadesVigentes, type Novedad } from '@/modules/ventas/panel/ayuda/novedades'
import { NOVEDADES_TURNOS } from './novedades'
import type { Vista } from './secciones'

// En el celular el encabezado no da para otro botón al lado del título: va solo en el Resumen, que es donde se entra.
const CSS = `
  @media (max-width: 480px) { .tu-nov:not([data-inicio='true']) { display: none; } }
  @media (max-width: 360px) { .tu-nov { display: none; } }
`

interface Props {
  /** Está en el Resumen. */
  enInicio: boolean
  /** Si se puede abrir solo: con los datos ya cargados y un negocio que ya venía andando. */
  abrirSolo: boolean
  onIr: (vista: Vista, tab?: string) => void
}

export default function NovedadesTurnos({ enInicio, abrirSolo, onIr }: Props) {
  const { user } = useAuth()
  const negocioId = user?.type === 'member' && (user.role === 'owner' || user.role === 'admin') ? user.business.id : null
  const { sinVer, vigentes } = useNovedades(negocioId, NOVEDADES_TURNOS)
  // Las que había al abrir: quedan fijas mientras el modal está a la vista.
  const [abiertas, setAbiertas] = useState<{ lista: readonly Novedad<Vista>[]; desde: number } | null>(null)
  const yaSeAbrio = useRef(false)

  const abrir = useCallback(() => {
    if (!negocioId) return
    const a = leerAyuda(negocioId)
    const lista = novedadesVigentes(a, Date.now(), NOVEDADES_TURNOS)
    yaSeAbrio.current = true
    if (lista.length) setAbiertas({ lista, desde: indiceInicialNovedades(a.novedadesVistas, lista) })
  }, [negocioId])

  const solo = enInicio && abrirSolo && sinVer > 0
  useEffect(() => {
    if (!solo || yaSeAbrio.current) return
    abrir()
  }, [solo, abrir])

  if (!negocioId || (vigentes === 0 && !abiertas)) return null

  return (
    <>
      <style>{CSS}</style>
      <span className="tu-nov" data-inicio={enInicio}>
        <BotonDeNovedades sinVer={sinVer} onAbrir={abrir} className="ds-hover rvp-ico" />
      </span>
      {abiertas && (
        <ModalNovedades
          novedades={abiertas.lista}
          indiceInicial={abiertas.desde}
          onLeida={id => guardarAyuda(negocioId, conNovedadLeida(leerAyuda(negocioId), id, Date.now()))}
          onCerrar={() => setAbiertas(null)}
          onIrA={(vista, query) => { setAbiertas(null); onIr(vista, query?.tab) }}
        />
      )}
    </>
  )
}
