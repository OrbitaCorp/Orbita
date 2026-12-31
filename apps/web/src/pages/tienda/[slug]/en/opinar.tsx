import type { ComponentProps } from 'react'
import PaginaOpinar from '@/modules/turismo/storefront/PaginaOpinar'

export default function Page(props: ComponentProps<typeof PaginaOpinar>) {
  return <PaginaOpinar {...props} idioma="en" />
}

export { getServerSidePropsOpinarEn as getServerSideProps } from '@/lib/storefront/forceSSR'
