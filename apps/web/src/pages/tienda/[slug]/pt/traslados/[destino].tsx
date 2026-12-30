import type { ComponentProps } from 'react'
import PaginaDestino from '@/modules/turismo/storefront/PaginaDestino'

export default function Page(props: ComponentProps<typeof PaginaDestino>) {
  return <PaginaDestino {...props} idioma="pt" />
}

export { getServerSidePropsDestinoPt as getServerSideProps } from '@/lib/storefront/forceSSR'
