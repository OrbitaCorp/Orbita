import DocumentoLegal from '@/modules/ventas/cliente/legales/DocumentoLegal'

// Política de Cookies del Comercio (footer de la tienda y aviso de cookies).
export default function CookiesPage({ __industry }: { __industry?: string | null }) {
  return <DocumentoLegal tipo="cookies" industry={__industry} />
}

export { getServerSideProps } from '@/lib/storefront/forceSSR'
