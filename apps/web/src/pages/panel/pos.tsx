// La caja de un negocio de mostrador (kiosco, almacén): <slug>.orbita.site/panel/pos.
//
// Va bajo /panel por lo mismo que Turnos y Gimnasio: ahí el subdominio usa la sesión del equipo. Se llega desde /panel,
// que manda acá a los negocios de mostrador (lib/reservas/destinoPanel.ts).
//
// Es estática a propósito (sin getServerSideProps, a diferencia de los otros paneles): es la única que tiene que abrir
// sin internet, así que el navegador guarda la página entera (public/pos-sw.js). Nada de acá puede depender del servidor.
import Head from 'next/head'
import Entrada from '@/modules/pos/admin/Entrada'

export default function Page() {
  return (
    <>
      <Head>
        <title>Caja · Órbita</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <Entrada />
    </>
  )
}
