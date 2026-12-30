// MUESTRA INTERNA — la página de un destino (en producción, solo superadmin).
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import { SoloEquipo } from '@/modules/alquileres/demo/SoloEquipo'
import { DestinoPagina } from '@/modules/turismo/storefront/DestinoPagina'
import { leerFlotaTurismo, obtenerPlantillaTurismo, tituloDestino } from '@/modules/turismo/tipos'
import { DESTINOS_DEMO, NEGOCIO_DEMO, NUMERO_DEMO, TESTIMONIOS_DEMO, configDemo } from '@/modules/turismo/demo'

interface Props { id: string; plantilla: string; vehiculos: number }

export const getServerSideProps: GetServerSideProps<Props> = async ({ query }) => {
  const id = String(query.destino)
  if (!DESTINOS_DEMO.some((d) => d.id === id)) return { notFound: true }
  return {
    props: {
      id,
      plantilla: obtenerPlantillaTurismo(String(query.plantilla ?? 'turismo-iguazu')).id,
      vehiculos: ['0', '1', '2'].includes(String(query.vehiculos)) ? Number(query.vehiculos) : 3,
    },
  }
}

export default function DestinoDemo({ id, plantilla, vehiculos }: Props) {
  const destino = DESTINOS_DEMO.find((d) => d.id === id)!
  const query = `?plantilla=${plantilla}&vehiculos=${vehiculos}`
  return (
    <SoloEquipo>
      <Head><title>{`${tituloDestino(destino.nombre)} | ${NEGOCIO_DEMO}`}</title></Head>
      <DestinoPagina
        key={id}
        tema={obtenerPlantillaTurismo(plantilla)}
        nombreNegocio={NEGOCIO_DEMO}
        numero={NUMERO_DEMO}
        destino={destino}
        flota={leerFlotaTurismo(configDemo(plantilla, vehiculos))}
        testimonios={TESTIMONIOS_DEMO}
        otros={DESTINOS_DEMO.filter((d) => d.id !== id).map((d) => ({ id: d.id, nombre: d.nombre, precio: d.precio, foto: d.fotos[0] ?? null, href: `/traslados-demo/${d.id}${query}` }))}
        hrefInicio={`/traslados-demo${query}`}
      />
    </SoloEquipo>
  )
}
