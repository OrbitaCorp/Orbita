// MUESTRA INTERNA — la portada de Traslados con los botones de contacto y la flota (en producción, solo superadmin).
// ?plantilla=turismo-iguazu cambia el diseño y ?vehiculos=1 muestra la flota de quien tiene un solo auto.
// ?destinos=1 a 12 cambia cuántos destinos hay cargados (por defecto, 4).
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import { SoloEquipo } from '@/modules/alquileres/demo/SoloEquipo'
import { TurismoHome } from '@/modules/turismo/storefront/TurismoHome'
import { obtenerPlantillaTurismo } from '@/modules/turismo/tipos'
import { NEGOCIO_DEMO, TESTIMONIOS_DEMO, configDemo, productosDemo } from '@/modules/turismo/demo'

interface Props { plantilla: string; vehiculos: number; cantidad: number }

export const getServerSideProps: GetServerSideProps<Props> = async ({ query }) => ({
  props: {
    plantilla: obtenerPlantillaTurismo(String(query.plantilla ?? 'turismo-iguazu')).id,
    vehiculos: ['0', '1', '2'].includes(String(query.vehiculos)) ? Number(query.vehiculos) : 3,
    cantidad: Math.min(12, Math.max(0, Number(query.destinos ?? 4) || 0)),
  },
})

export default function TrasladosDemo({ plantilla, vehiculos, cantidad }: Props) {
  return (
    <SoloEquipo>
      <Head><title>{`Traslados en Puerto Iguazú | ${NEGOCIO_DEMO}`}</title></Head>
      <TurismoHome
        key={plantilla}
        slug="demo"
        config={configDemo(plantilla, vehiculos)}
        categorias={[]}
        destinos={productosDemo(cantidad)}
        plantillaOverride={plantilla}
        testimoniosIniciales={TESTIMONIOS_DEMO}
        hrefDestino={(d) => `/traslados-demo/${d.id}?plantilla=${plantilla}&vehiculos=${vehiculos}`}
      />
    </SoloEquipo>
  )
}
